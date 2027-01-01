import json
import importlib.util
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]


def load_module(name, relative_path):
    spec = importlib.util.spec_from_file_location(name, ROOT / relative_path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


audio = load_module("audio_pipeline", "pipeline/02_audio.py")
footage = load_module("footage_pipeline", "pipeline/02b_ingest_broll.py")


class GeminiAudioSuccessTests(unittest.TestCase):
    def test_generate_content_success_returns_model_and_no_error(self):
        pcm = b"\x00\x01" * 2048
        inline_data = types.SimpleNamespace(data=pcm)
        response = types.SimpleNamespace(
            candidates=[
                types.SimpleNamespace(
                    content=types.SimpleNamespace(
                        parts=[types.SimpleNamespace(inline_data=inline_data)]
                    )
                )
            ]
        )
        client = types.SimpleNamespace(
            models=types.SimpleNamespace(
                generate_content=lambda **_kwargs: response
            )
        )

        class FakeConfig:
            def __init__(self, **_kwargs):
                pass

        fake_genai = types.ModuleType("google.genai")
        fake_genai.Client = lambda **_kwargs: client
        fake_types = types.ModuleType("google.genai.types")
        fake_types.GenerateContentConfig = FakeConfig
        fake_types.SpeechConfig = FakeConfig
        fake_types.VoiceConfig = FakeConfig
        fake_types.PrebuiltVoiceConfig = FakeConfig
        fake_google = types.ModuleType("google")
        fake_google.genai = fake_genai
        fake_google.genai.types = fake_types

        with tempfile.TemporaryDirectory() as temp_dir:
            output = Path(temp_dir) / "speech.wav"
            with (
                patch.dict(
                    sys.modules,
                    {
                        "google": fake_google,
                        "google.genai": fake_genai,
                        "google.genai.types": fake_types,
                    },
                ),
                patch.dict("os.environ", {"GEMINI_API_KEY": "test-key"}),
            ):
                result = audio._synth_gemini_attempts(
                    "A short spoken sentence.",
                    "",
                    output,
                    "gemini-2.5-flash-preview-tts",
                    "Charon",
                )
                self.assertTrue(output.exists())

        self.assertEqual(result, ("gemini-2.5-flash-preview-tts", None))


class ManualFootageTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.temp_dir.name)
        self.episode_dir = self.root / "episode"
        self.source_dir = self.episode_dir / "assets" / "sources"
        self.source_dir.mkdir(parents=True)
        (self.source_dir / "videoplayback.mp4").write_bytes(b"test source")
        self.episode_path = self.episode_dir / "episode.json"
        self.episode_path.write_text(
            json.dumps(
                {
                    "id": "test-episode",
                    "scenes": [
                        {
                            "id": f"scene-{index}",
                            "footage_clip": {
                                "source_file": "videoplayback.mp4",
                                "start_sec": index * 4,
                                "end_sec": index * 4 + 3.5,
                            },
                        }
                        for index in range(5)
                    ],
                }
            ),
            encoding="utf-8",
        )

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_manual_only_slices_explicit_clips_without_gemini_for_both_aspects(self):
        def fake_slice(_src, dest, start, end, aspect, muted, crop_focus):
            dest.write_bytes(b"mocked sliced video")
            return {
                "local_file": dest.name,
                "start_sec": start,
                "end_sec": end,
                "duration": end - start,
                "muted": muted,
                "crop_focus": crop_focus,
            }

        for aspect in ("16:9", "9:16"):
            output = self.root / aspect.replace(":", "x")
            cache = self.root / f"cache-{output.name}"
            with (
                patch(
                    "sys.argv",
                    [
                        "02b_ingest_broll.py",
                        str(self.episode_path),
                        "--out",
                        str(output),
                        "--aspect",
                        aspect,
                        "--mode",
                        "manual_only",
                        "--cache",
                        str(cache),
                    ],
                ),
                patch.object(footage, "slice_clip", side_effect=fake_slice),
                patch.object(footage, "generate_gemini_edl") as gemini,
            ):
                footage.main()

            gemini.assert_not_called()
            manifest = json.loads((output / "manifest.json").read_text(encoding="utf-8"))
            self.assertEqual(len(manifest["scenes"]), 5)

    def test_manual_only_with_no_valid_clips_fails_clearly(self):
        episode = json.loads(self.episode_path.read_text(encoding="utf-8"))
        episode["scenes"] = [{"id": "without-clip"}]
        self.episode_path.write_text(json.dumps(episode), encoding="utf-8")
        output = self.root / "empty"

        with (
            patch(
                "sys.argv",
                [
                    "02b_ingest_broll.py",
                    str(self.episode_path),
                    "--out",
                    str(output),
                    "--mode",
                    "manual_only",
                    "--cache",
                    str(self.root / "cache"),
                ],
            ),
            patch.object(footage, "generate_gemini_edl") as gemini,
            self.assertRaisesRegex(SystemExit, "No footage clips were made"),
        ):
            footage.main()

        gemini.assert_not_called()


class PacingAndConfigTests(unittest.TestCase):
    def test_narrated_scene_ignores_bloated_min_duration(self):
        # 8.2s spoken audio inside a bloated 30s scene must NOT pad 21.8s of silence
        dur = audio.compute_scene_duration(raw_dur=8.2, min_dur=30.0, scene_type="bench_race", has_speech=True)
        self.assertLess(dur, 8.6)
        self.assertGreaterEqual(dur, 8.2)

    def test_silent_scene_keeps_planned_duration(self):
        dur = audio.compute_scene_duration(raw_dur=0.0, min_dur=3.5, scene_type="chapter_bumper", has_speech=False)
        self.assertEqual(dur, 3.5)

    def test_default_edge_rate_is_not_slowed_down(self):
        self.assertNotEqual(audio.DEFAULT_EDGE_RATE, "-3%")
        self.assertTrue(audio.DEFAULT_EDGE_RATE.startswith("+"))

    def test_breaths_do_not_inject_artificial_tags(self):
        line = "Two robots. One ball. Tesla says nobody is controlling them."
        self.assertNotIn("<breath>", audio.inject_natural_breaths(line))


if __name__ == "__main__":
    unittest.main()
