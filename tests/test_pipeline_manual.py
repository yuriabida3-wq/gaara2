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


class FormatClonerTests(unittest.TestCase):
    def test_clones_synthetic_mp4_offline(self):
        import subprocess

        cloner = load_module("clone_format", "pipeline/00b_clone_format.py")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            video = root / "sample.mp4"
            out_dir = root / "formats"
            # Build 6s MP4 with 3 high-contrast color segments (2s each) so scene cuts are unambiguous
            cmd = [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-f",
                "lavfi",
                "-i",
                "color=c=#FAF8F3:s=320x180:d=2:r=10",
                "-f",
                "lavfi",
                "-i",
                "color=c=#E04832:s=320x180:d=2:r=10",
                "-f",
                "lavfi",
                "-i",
                "color=c=#1E40AF:s=320x180:d=2:r=10",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=440:duration=2",
                "-f",
                "lavfi",
                "-i",
                "anullsrc=r=44100:cl=mono:d=1",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=520:duration=3",
                "-filter_complex",
                "[0:v][1:v][2:v]concat=n=3:v=1:a=0[v];[3:a][4:a][5:a]concat=n=3:v=0:a=1[a]",
                "-map",
                "[v]",
                "-map",
                "[a]",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                str(video),
            ]
            subprocess.run(cmd, check=True, timeout=30)

            with patch(
                "sys.argv",
                ["00b_clone_format.py", str(video), "--name", "Test Format", "--out", str(out_dir)],
            ):
                rc = cloner.main()
            self.assertEqual(rc, 0)
            json_file = out_dir / "test-format.json"
            md_file = out_dir / "test-format.prompt.md"
            self.assertTrue(json_file.exists())
            self.assertTrue(md_file.exists())

            bp = json.loads(json_file.read_text(encoding="utf-8"))
            self.assertEqual(bp["id"], "test-format")
            self.assertGreaterEqual(bp["pacing"]["cut_count"], 2)
            self.assertIn(bp["visual_engine"], ("stickman", "whiteboard", "kinetic", "cards"))
            self.assertTrue(bp["theme"]["bg"].startswith("#"))
            self.assertGreaterEqual(bp["audio"]["silence_count"], 1)
            self.assertIn("Copy everything below", md_file.read_text(encoding="utf-8"))


class AudioTailAndVoiceTests(unittest.TestCase):
    def test_trim_chunk_silence_keeps_soft_consonant_ending(self):
        import subprocess

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src = root / "src.wav"
            trimmed = root / "trimmed.wav"
            # 0.05s lead silence + 0.80s speech (0.4 amp) + 0.40s soft consonant tail (-48dB = 0.004) + 0.40s silence
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-loglevel",
                    "error",
                    "-f",
                    "lavfi",
                    "-i",
                    r"aevalsrc=0.4*sin(2*PI*220*t)*between(t\,0.05\,0.85)+0.004*sin(2*PI*3000*t)*between(t\,0.85\,1.25):s=48000:d=1.65",
                    "-ar",
                    "48000",
                    "-ac",
                    "2",
                    str(src),
                ],
                check=True,
                timeout=20,
            )
            self.assertTrue(audio.trim_chunk_silence(src, trimmed))
            dur = audio.ffprobe_duration(trimmed)
            # Active speech + soft consonant tail is 1.20s; must NOT clip back to ~0.80s!
            self.assertGreaterEqual(dur, 1.18)

    def test_resolve_voices_maps_kokoro_edge_and_gemini(self):
        k = audio.resolve_voices("am_puck")
        self.assertEqual(k["kokoro"], "am_puck")
        self.assertEqual(k["edge"], "en-US-GuyNeural")

        uk = audio.resolve_voices("bf_emma")
        self.assertEqual(uk["kokoro"], "bf_emma")
        self.assertEqual(uk["edge"], "en-GB-SoniaNeural")

        e = audio.resolve_voices("en-GB-RyanNeural")
        self.assertEqual(e["edge"], "en-GB-RyanNeural")
        self.assertEqual(e["kokoro"], "bm_george")

        g = audio.resolve_voices("Kore")
        self.assertEqual(g["gemini"], "Kore")
        self.assertEqual(g["kokoro"], "af_heart")

    def test_prosody_emotion_arc_natural_speeds(self):
        hook = audio.infer_prosody(voice_style="curious, upbeat hook", scene_type="hook_slam")
        tense = audio.infer_prosody(voice_style="tense warning", scene_type="headline_zoom")
        warm = audio.infer_prosody(voice_style="warm closing verdict", scene_type="timeline_node")
        self.assertGreater(hook["kokoro_speed"], warm["kokoro_speed"])
        self.assertGreater(warm["kokoro_speed"], tense["kokoro_speed"])
        self.assertLessEqual(hook["kokoro_speed"], 1.12)
        self.assertGreaterEqual(tense["kokoro_speed"], 0.95)


if __name__ == "__main__":
    unittest.main()
