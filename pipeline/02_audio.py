#!/usr/bin/env python3
"""
TechPulse Studio — Pipeline 02: Tight Human-Cadence Audio Master + Procedural SFX
Primary TTS:  Auto cascade — Kokoro-82M (if enabled/available) or Gemini TTS
              (gemini-3.8-flash-tts -> gemini-3.8-flash-lite-tts, 60s scene limit)
              or edge-tts >= 7.4.3 (en-US-AndrewMultilingualNeural at brisk +4% default).
Fallback:     Deterministic silence track (only if a scene has no text or CI smoke tests).

Audio Mastering:
  Each spoken chunk passes through a gentle broadcast voice chain (72Hz high-pass,
  180Hz proximity warmth, 2.8kHz presence, 6.8kHz soft de-essing, light vocal
  compression, and 15ms/40ms anti-click fades) with natural trailing breath room
  before final -14 LUFS loudness normalization.
"""
import argparse
import base64
import hashlib
import json
import multiprocessing
import os
import re
import subprocess
import sys
import time
import wave
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

AUDIO_PIPELINE_REV = "v9-gemini-noclip"
GEMINI_SCENE_TIMEOUT = 60
DEFAULT_EDGE_RATE = os.environ.get("EDGE_TTS_RATE", "+4%").strip() or "+4%"
DEFAULT_KOKORO_SPEED = float(os.environ.get("KOKORO_SPEED", "1.03"))
DEFAULT_KOKORO_VOICE = os.environ.get("KOKORO_VOICE", "af_heart").strip() or "af_heart"
DEFAULT_TAIL_GAP = float(os.environ.get("SCENE_TAIL_GAP", "0.36"))
DEFAULT_QUESTION_GAP = float(os.environ.get("QUESTION_TAIL_GAP", "0.44"))
DEFAULT_BUMPER_GAP = float(os.environ.get("BUMPER_TAIL_GAP", "0.20"))
GEMINI_TIMEOUT_RESERVE = 0.5

KOKORO_TO_EDGE = {
    "af_heart": "en-US-AvaMultilingualNeural",
    "af_bella": "en-US-AriaNeural",
    "af_nicole": "en-US-AvaMultilingualNeural",
    "af_sarah": "en-US-AriaNeural",
    "bf_emma": "en-GB-SoniaNeural",
    "bf_isabella": "en-GB-SoniaNeural",
    "am_michael": "en-US-AndrewMultilingualNeural",
    "am_puck": "en-US-GuyNeural",
    "am_fenrir": "en-US-AndrewMultilingualNeural",
    "am_adam": "en-US-GuyNeural",
    "bm_george": "en-GB-RyanNeural",
    "bm_lewis": "en-GB-RyanNeural",
}

GEMINI_VOICES = {"Charon", "Fenrir", "Puck", "Kore", "Aoede", "Leda", "Zephyr", "Orus"}

HUMAN_BASE_STYLE = (
    "Natural human creator speaking calmly and thoughtfully close to a studio microphone — "
    "warm chest resonance, subtle conversational pauses, relaxed emphasis on key numbers, "
    "zero radio-announcer stiffness or robotic cadence"
)


def resolve_voices(requested_voice: str, fallback_gemini: str = "Charon") -> dict[str, str]:
    """Map one simple voice name (Kokoro, Edge-TTS, or Gemini) cleanly across all engines."""
    v = (requested_voice or "").strip()
    if not v or v.lower() == "auto":
        v = DEFAULT_KOKORO_VOICE

    if v in KOKORO_TO_EDGE:
        return {
            "kokoro": v,
            "edge": KOKORO_TO_EDGE[v],
            "gemini": fallback_gemini,
        }

    # Explicit Edge-TTS neural voice name (e.g. en-US-GuyNeural, en-GB-SoniaNeural)
    if re.match(r"^[a-z]{2}-[A-Z]{2}-.+Neural$", v):
        is_uk = v.startswith("en-GB-")
        is_female = any(k in v for k in ("Ava", "Aria", "Sonia", "Libby", "Emma", "Jenny", "Michelle"))
        if is_uk:
            kokoro = "bf_emma" if is_female else "bm_george"
        else:
            kokoro = "af_heart" if is_female else "am_michael"
        return {
            "kokoro": kokoro,
            "edge": v,
            "gemini": fallback_gemini,
        }

    # Explicit Gemini voice name (e.g. Charon, Fenrir, Puck, Kore, Aoede)
    if v in GEMINI_VOICES:
        is_female = v in {"Kore", "Aoede", "Leda", "Zephyr"}
        return {
            "kokoro": "af_heart" if is_female else "am_michael",
            "edge": "en-US-AvaMultilingualNeural" if is_female else "en-US-AndrewMultilingualNeural",
            "gemini": v,
        }

    # Unknown Kokoro-style voice (af_*, bf_*, am_*, bm_*)
    if v.startswith(("af_", "bf_")):
        edge = "en-GB-SoniaNeural" if v.startswith("bf_") else "en-US-AvaMultilingualNeural"
        return {"kokoro": v, "edge": edge, "gemini": fallback_gemini}
    if v.startswith(("am_", "bm_")):
        edge = "en-GB-RyanNeural" if v.startswith("bm_") else "en-US-AndrewMultilingualNeural"
        return {"kokoro": v, "edge": edge, "gemini": fallback_gemini}

    return {
        "kokoro": DEFAULT_KOKORO_VOICE,
        "edge": KOKORO_TO_EDGE.get(DEFAULT_KOKORO_VOICE, "en-US-AndrewMultilingualNeural"),
        "gemini": fallback_gemini,
    }


def run(cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def ffprobe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)


def clean_for_spoken_words(raw: str) -> str:
    """Normalize shorthand units, ranges, and punctuation so any TTS speaks naturally."""
    t = " ".join((raw or "").split())
    if not t:
        return ""
    t = re.sub(r"(\d+)\s*-\s*DoF\b", r"\1 degree-of-freedom", t, flags=re.IGNORECASE)
    t = re.sub(r"\bDoF\b", "degrees of freedom", t)
    t = re.sub(
        r"\$(\d+(?:\.\d+)?)K\s*[–-]\s*\$?(\d+(?:\.\d+)?)K\b",
        r"\1 to \2 thousand dollars",
        t,
        flags=re.IGNORECASE,
    )
    t = re.sub(r"\$(\d+(?:\.\d+)?)K\b", r"\1 thousand dollars", t, flags=re.IGNORECASE)
    t = re.sub(r"\bkWh\b", "kilowatt-hour", t)
    t = re.sub(r"\bkW\b", "kilowatt", t)
    t = re.sub(r"\bkg\b", "kilograms", t)
    t = re.sub(r"\bcm\b", "centimeters", t)
    t = re.sub(r"\bfps\b", "frames per second", t, flags=re.IGNORECASE)
    t = re.sub(r"~(\d+)", r"roughly \1", t)
    # Convert hard dashes and ellipses into natural breath punctuation both Kokoro & Edge pause on.
    t = re.sub(r"\s+[—–-]{1,2}\s+", ", ", t)
    t = re.sub(r"\.{3,}", ". ", t)
    return " ".join(t.split())


def _parse_rate_pct(rate_str: str, default: int = 2) -> int:
    m = re.match(r"^\s*([+-]?\d+)\s*%\s*$", str(rate_str or ""))
    return int(m.group(1)) if m else default


def infer_prosody(
    voice_style: str = "",
    stickman_pose: str = "",
    scene_type: str = "",
    base_edge_rate: str = DEFAULT_EDGE_RATE,
) -> dict[str, object]:
    """Derive natural human storytelling pace and pitch per scene from emotion cues."""
    style_lc = f"{voice_style}".lower()
    cue = f"{voice_style} {stickman_pose} {scene_type}".lower()
    base_pct = _parse_rate_pct(base_edge_rate, 4)

    has_excited_style = bool(re.search(r"\b(?:excit|urgent|energ|amaz|celebrat|breakthrough|eureka|wow|punchy|fast|curious|upbeat|playful|momentum)\w*", style_lc))
    has_tense_style = bool(re.search(r"\b(?:deadly|fatal|tragic|crash|disast|explode|burst|whisper|tense|suspense|scary|brutal|warning|catch|silent|slow)\w*", style_lc))
    has_warm_style = bool(re.search(r"\b(?:warm|calm|gentle|soft|thoughtful|reflective|verdict|closing|final|friendly|smile|relief|relaxed)\w*", style_lc))

    if has_tense_style and not has_excited_style:
        mood = "tense"
        edge_pct = base_pct - 5
        edge_pitch = "-1Hz"
        kokoro_speed = 0.97
    elif has_warm_style and not re.search(r"\b(?:excit|urgent|energ|punchy|upbeat|playful|breakthrough|celebrat|momentum)\w*", style_lc):
        mood = "warm"
        edge_pct = base_pct - 2
        edge_pitch = "-1Hz"
        kokoro_speed = 1.00
    elif has_excited_style or (scene_type == "hook_slam" and not has_tense_style and not has_warm_style):
        mood = "excited"
        edge_pct = base_pct + 4
        edge_pitch = "+2Hz"
        kokoro_speed = 1.09
    elif re.search(r"\b(?:deadly|fatal|tragic|crash|disast|whisper|tense|scary|brutal)\w*", cue):
        mood = "tense"
        edge_pct = base_pct - 5
        edge_pitch = "-1Hz"
        kokoro_speed = 0.97
    else:
        mood = "natural"
        edge_pct = base_pct
        edge_pitch = "+0Hz"
        kokoro_speed = DEFAULT_KOKORO_SPEED

    edge_pct = max(-10, min(16, edge_pct))
    return {
        "mood": mood,
        "edge_rate": f"{edge_pct:+d}%",
        "edge_pitch": edge_pitch,
        "kokoro_speed": round(max(0.92, min(1.16, kokoro_speed)), 2),
    }


def inject_natural_breaths(spoken: str) -> str:
    """Keep spoken text clean without artificial <breath> tags that insert sluggish pauses."""
    return spoken


def build_voice_style(scene_style: str) -> str:
    extra = (scene_style or "").strip()
    if not extra:
        return HUMAN_BASE_STYLE
    return f"{HUMAN_BASE_STYLE}. Beat direction: {extra}"


def _redact_gemini_key(value: str) -> str:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    return value.replace(api_key, "[redacted]") if api_key else value


def generate_sfx(sfx_dir: Path):
    sfx_dir.mkdir(parents=True, exist_ok=True)
    specs = {
        "impact": [
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=52:duration=0.45",
            "-f", "lavfi", "-i", "anoisesrc=color=pink:duration=0.22:amplitude=0.4",
            "-filter_complex",
            "[0:a]afade=t=in:ss=0:d=0.01,afade=t=out:st=0.08:d=0.37,volume=0.85[sub];"
            "[1:a]lowpass=f=420,afade=t=out:st=0.04:d=0.18,volume=0.45[hit];"
            "[sub][hit]amix=inputs=2:duration=longest,aformat=sample_rates=48000:channel_layouts=stereo",
            str(sfx_dir / "impact.wav"),
        ],
        "whoosh": [
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "anoisesrc=color=white:duration=0.38:amplitude=0.32",
            "-af",
            "bandpass=f=900:width_type=h:w=1100,afade=t=in:ss=0:d=0.14,afade=t=out:st=0.16:d=0.22,"
            "volume=0.6,aformat=sample_rates=48000:channel_layouts=stereo",
            str(sfx_dir / "whoosh.wav"),
        ],
        "riser": [
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "aevalsrc=0.25*sin(2*PI*(180+620*t*t)*t):s=48000:d=0.75",
            "-af",
            "afade=t=in:ss=0:d=0.55,afade=t=out:st=0.68:d=0.07,"
            "lowpass=f=2200,aformat=sample_rates=48000:channel_layouts=stereo",
            str(sfx_dir / "riser.wav"),
        ],
        "ping": [
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=1320:duration=0.22",
            "-af",
            "afade=t=in:ss=0:d=0.004,afade=t=out:st=0.03:d=0.19,"
            "volume=0.35,aformat=sample_rates=48000:channel_layouts=stereo",
            str(sfx_dir / "ping.wav"),
        ],
        "pop": [
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "aevalsrc=0.4*sin(2*PI*(320+480*(1-t/0.12))*t):s=48000:d=0.12",
            "-af",
            "afade=t=in:ss=0:d=0.003,afade=t=out:st=0.02:d=0.10,"
            "volume=0.55,aformat=sample_rates=48000:channel_layouts=stereo",
            str(sfx_dir / "pop.wav"),
        ],
        "tick": [
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=2100:duration=0.055",
            "-af",
            "afade=t=in:ss=0:d=0.002,afade=t=out:st=0.008:d=0.047,"
            "volume=0.38,aformat=sample_rates=48000:channel_layouts=stereo",
            str(sfx_dir / "tick.wav"),
        ],
        "paper": [
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "anoisesrc=color=white:duration=0.28:amplitude=0.28",
            "-af",
            "highpass=f=1800,lowpass=f=5200,afade=t=in:ss=0:d=0.03,afade=t=out:st=0.10:d=0.18,"
            "volume=0.48,aformat=sample_rates=48000:channel_layouts=stereo",
            str(sfx_dir / "paper.wav"),
        ],
        "chime": [
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "aevalsrc=0.25*sin(2*PI*880*t)+0.18*sin(2*PI*1320*t):s=48000:d=0.55",
            "-af",
            "afade=t=in:ss=0:d=0.008,afade=t=out:st=0.08:d=0.47,"
            "volume=0.42,aformat=sample_rates=48000:channel_layouts=stereo",
            str(sfx_dir / "chime.wav"),
        ],
    }
    for name, cmd in specs.items():
        target = sfx_dir / f"{name}.wav"
        custom = Path("assets/sfx") / f"{name}.wav"
        if custom.exists():
            run(["ffmpeg", "-y", "-i", str(custom), "-ar", "48000", "-ac", "2", str(target)])
        elif not target.exists():
            run(cmd)


def _post_v1beta_interaction(api_key: str, payload: dict) -> bytes | None:
    req = Request(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
            "User-Agent": "aistudio-build",
        },
        method="POST",
    )
    with urlopen(req, timeout=45) as resp:
        body = json.loads(resp.read().decode("utf-8"))
    b64 = (body.get("output_audio") or {}).get("data")
    if not b64:
        for step in body.get("steps") or []:
            if step.get("type") == "model_output":
                for item in step.get("content") or []:
                    if item.get("type") == "audio" and item.get("data"):
                        b64 = item["data"]
                        break
    return base64.b64decode(b64) if b64 else None


def _synth_gemini_attempts(
    text: str, style: str, out_wav: Path, model_name: str, voice: str
) -> tuple[str | None, str | None]:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None, "GEMINI_API_KEY is not set"

    try:
        from google import genai
        from google.genai import types
    except ImportError:
        genai = None
        types = None

    spoken = clean_for_spoken_words(text)
    if not spoken:
        return None, "scene has no spoken text"

    voice_style = build_voice_style(style)
    candidates = []
    for m in (model_name, "gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"):
        if m and m not in candidates:
            candidates.append(m)

    v1beta_client = None
    default_client = None
    if genai is not None and types is not None:
        try:
            v1beta_client = genai.Client(
                api_key=api_key,
                http_options=types.HttpOptions(
                    api_version="v1beta",
                    headers={"User-Agent": "aistudio-build"},
                ),
            )
        except Exception:
            v1beta_client = genai.Client(api_key=api_key)
        default_client = genai.Client(api_key=api_key)

    last_error = "all Gemini models failed"
    for cand_model in candidates:
        cand_text = inject_natural_breaths(spoken) if cand_model == "gemini-3.8-flash-tts" else spoken
        for attempt in range(3):
            try:
                if cand_model.startswith("gemini-3.8-"):
                    payload = {
                        "model": cand_model,
                        "input": [
                            {
                                "type": "text",
                                "text": cand_text,
                                "annotations": [{"type": "speech_metadata", "style": voice_style}],
                            }
                        ],
                        "response_format": {"type": "audio"},
                        "generation_config": {"speech_config": [{"language": "en-US", "voice": voice}]},
                        "store": False,
                    }
                    raw_audio: bytes | None = None
                    if v1beta_client is not None and hasattr(v1beta_client, "interactions"):
                        try:
                            inter = v1beta_client.interactions.create(**payload)
                            audio = getattr(inter, "output_audio", None)
                            if audio and getattr(audio, "data", None):
                                d = audio.data
                                raw_audio = d if isinstance(d, (bytes, bytearray)) else base64.b64decode(d)
                        except Exception as sdk_exc:
                            if "429" in str(sdk_exc) or "RESOURCE_EXHAUSTED" in str(sdk_exc):
                                raise
                            raw_audio = _post_v1beta_interaction(api_key, payload)
                    else:
                        raw_audio = _post_v1beta_interaction(api_key, payload)

                    if raw_audio and len(raw_audio) > 1024:
                        if raw_audio[:4] == b"RIFF":
                            out_wav.write_bytes(raw_audio)
                        else:
                            with wave.open(str(out_wav), "wb") as wf:
                                wf.setnchannels(1)
                                wf.setsampwidth(2)
                                wf.setframerate(24000)
                                wf.writeframes(raw_audio)
                        return cand_model, None

                elif default_client is not None and types is not None:
                    # Standard models.generate_content path for gemini-2.5-flash-preview-tts
                    prompt = f"Read aloud naturally in this voice — {voice_style}:\n\n{spoken}"
                    resp = default_client.models.generate_content(
                        model=cand_model,
                        contents=prompt,
                        config=types.GenerateContentConfig(
                            response_modalities=["AUDIO"],
                            speech_config=types.SpeechConfig(
                                voice_config=types.VoiceConfig(
                                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice)
                                )
                            ),
                        ),
                    )
                    parts = resp.candidates[0].content.parts
                    for p in parts:
                        inline = getattr(p, "inline_data", None)
                        if inline and inline.data:
                            pcm = (
                                inline.data
                                if isinstance(inline.data, (bytes, bytearray))
                                else base64.b64decode(inline.data)
                            )
                            if pcm[:4] == b"RIFF":
                                out_wav.write_bytes(pcm)
                            else:
                                with wave.open(str(out_wav), "wb") as wf:
                                    wf.setnchannels(1)
                                    wf.setsampwidth(2)
                                    wf.setframerate(24000)
                                    wf.writeframes(pcm)
                            if out_wav.stat().st_size > 1024:
                                return cand_model, None
            except HTTPError as http_err:
                body = ""
                try:
                    body = http_err.read().decode("utf-8", errors="ignore")
                except Exception:
                    pass
                if http_err.code == 429 or "RESOURCE_EXHAUSTED" in body:
                    return None, f"Gemini {cand_model} returned HTTP {http_err.code} / RESOURCE_EXHAUSTED"
                body_txt = _redact_gemini_key(body[:180])
                last_error = f"Gemini {cand_model} returned HTTP {http_err.code}"
                print(f"[audio] Gemini REST error ({cand_model} {http_err.code}): {body_txt}", file=sys.stderr)
                break
            except (URLError, Exception) as exc:
                err_s = str(exc)
                if "429" in err_s or "RESOURCE_EXHAUSTED" in err_s:
                    return None, f"Gemini {cand_model} returned 429 / RESOURCE_EXHAUSTED"
                safe_error = _redact_gemini_key(str(exc))
                last_error = f"Gemini {cand_model} failed: {safe_error}"
                print(f"[audio] Gemini TTS error ({cand_model}): {safe_error}", file=sys.stderr)
                break
    return None, last_error


def _gemini_process(text: str, style: str, out_path: str, model_name: str, voice: str, result):
    try:
        result.send(_synth_gemini_attempts(text, style, Path(out_path), model_name, voice))
    except BaseException as exc:
        result.send((None, f"Gemini failed: {type(exc).__name__}"))
    finally:
        result.close()


def synth_gemini(
    text: str, style: str, out_wav: Path, model_name: str, voice: str
) -> tuple[str | None, str | None]:
    if not os.environ.get("GEMINI_API_KEY", "").strip():
        return None, "GEMINI_API_KEY is not set"

    ctx = multiprocessing.get_context("spawn")
    receive, send = ctx.Pipe(duplex=False)
    process = ctx.Process(
        target=_gemini_process,
        args=(text, style, str(out_wav), model_name, voice, send),
        daemon=True,
    )
    started = time.monotonic()
    try:
        process.start()
    except Exception as exc:
        receive.close()
        send.close()
        return None, f"Gemini worker could not start: {type(exc).__name__}"
    send.close()
    process.join(max(
        0,
        GEMINI_SCENE_TIMEOUT - GEMINI_TIMEOUT_RESERVE - (time.monotonic() - started),
    ))
    if process.is_alive():
        process.terminate()
        process.join(0.2)
        if process.is_alive():
            process.kill()
            process.join(0.1)
        receive.close()
        return None, f"Gemini exceeded the {GEMINI_SCENE_TIMEOUT}-second scene limit"
    if receive.poll(0.2):
        try:
            result = receive.recv()
        except (EOFError, OSError):
            result = (None, "Gemini worker exited without a result")
        receive.close()
        return result
    receive.close()
    return None, "Gemini worker exited without a result"


def synth_edge_tts(
    text: str,
    out_wav: Path,
    voice: str = "en-US-AndrewMultilingualNeural",
    rate: str | None = None,
    pitch: str = "+0Hz",
) -> tuple[bool, list[dict]]:
    tmp_mp3 = out_wav.with_suffix(".edge.mp3")
    words_out: list[dict] = []
    effective_rate = (rate or DEFAULT_EDGE_RATE or "+2%").strip()
    effective_pitch = (pitch or "+0Hz").strip()
    try:
        import importlib.metadata
        ver = importlib.metadata.version("edge-tts")
        parts = tuple(int(x) for x in ver.split(".")[:3] if x.isdigit())
        if parts < (7, 4, 3):
            print(
                f"[audio] WARNING: edge-tts {ver} < 7.4.3 (broken HTTP 403 Sec-MS-GEC v2). Upgrade!",
                file=sys.stderr,
            )
            return False, []
    except Exception:
        return False, []

    spoken = clean_for_spoken_words(text)
    if not spoken:
        return False, []

    try:
        import asyncio
        import edge_tts

        async def _run_edge(selected_voice: str):
            comm = edge_tts.Communicate(
                spoken,
                selected_voice,
                rate=effective_rate,
                pitch=effective_pitch,
                boundary="WordBoundary",
            )
            audio_buf = bytearray()
            local_words: list[dict] = []
            async for chunk in comm.stream():
                ctype = chunk.get("type")
                if ctype == "audio":
                    audio_buf.extend(chunk["data"])
                elif ctype == "WordBoundary":
                    w_start = float(chunk.get("offset", 0)) / 10_000_000.0
                    w_dur = float(chunk.get("duration", 0)) / 10_000_000.0
                    w_txt = str(chunk.get("text") or "").strip()
                    if w_txt:
                        local_words.append({
                            "word": w_txt,
                            "start": round(w_start, 3),
                            "end": round(w_start + max(0.04, w_dur), 3),
                        })
            tmp_mp3.write_bytes(bytes(audio_buf))
            return local_words

        if voice.startswith("en-GB-"):
            fallback_voice = "en-GB-SoniaNeural" if "Sonia" in voice else "en-GB-RyanNeural"
        elif any(k in voice for k in ("Ava", "Aria", "Jenny", "Michelle")):
            fallback_voice = "en-US-AriaNeural" if "Aria" not in voice else "en-US-AvaMultilingualNeural"
        else:
            fallback_voice = "en-US-AndrewNeural" if "Andrew" not in voice else "en-US-GuyNeural"
        for edge_voice in (voice, fallback_voice):
            try:
                words_out = asyncio.run(_run_edge(edge_voice))
                if tmp_mp3.exists() and tmp_mp3.stat().st_size >= 1500:
                    break
            except TypeError:
                run(["edge-tts", "--voice", edge_voice, f"--rate={effective_rate}", f"--pitch={effective_pitch}", "--text", spoken, "--write-media", str(tmp_mp3)])
                words_out = []
                if tmp_mp3.exists() and tmp_mp3.stat().st_size >= 1500:
                    break
            except Exception:
                continue

        if not tmp_mp3.exists() or tmp_mp3.stat().st_size < 1500:
            print(f"[audio] edge-tts produced empty/tiny MP3 ({tmp_mp3.stat().st_size if tmp_mp3.exists() else 0} bytes)", file=sys.stderr)
            return False, []
        run(["ffmpeg", "-y", "-i", str(tmp_mp3), "-ar", "48000", "-ac", "2", str(out_wav)])
        tmp_mp3.unlink(missing_ok=True)
        return (out_wav.exists() and out_wav.stat().st_size > 2048), words_out
    except Exception as exc:
        print(f"[audio] edge-tts fallback error: {exc}", file=sys.stderr)
        tmp_mp3.unlink(missing_ok=True)
        return False, []


def align_whisper(wav_path: Path, scene_start: float, model_size: str = "base.en") -> list[dict]:
    """Optional exact word-level timestamp alignment using faster-whisper on CPU."""
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        return []
    try:
        global _WHISPER_CACHE
        if "_WHISPER_CACHE" not in globals():
            _WHISPER_CACHE = WhisperModel(model_size, device="cpu", compute_type="int8")
        segments, _ = _WHISPER_CACHE.transcribe(
            str(wav_path),
            word_timestamps=True,
            vad_filter=True,
            beam_size=1,
        )
        words = []
        for seg in segments:
            for w in (seg.words or []):
                wt = (w.word or "").strip()
                if wt:
                    words.append({
                        "word": wt,
                        "start": round(scene_start + float(w.start), 3),
                        "end": round(scene_start + float(w.end), 3),
                    })
        return words
    except Exception as exc:
        print(f"[audio] whisper alignment skipped: {exc}", file=sys.stderr)
        return []


def synth_kokoro(text: str, out_wav: Path, voice: str = DEFAULT_KOKORO_VOICE, speed: float | None = None) -> bool:
    model_path = os.environ.get("KOKORO_MODEL_PATH", "")
    voices_path = os.environ.get("KOKORO_VOICES_PATH", "")
    if not (model_path and voices_path and Path(model_path).exists() and Path(voices_path).exists()):
        return False
    try:
        import soundfile as sf
        from kokoro_onnx import Kokoro

        global _KOKORO_CACHE
        if "_KOKORO_CACHE" not in globals():
            _KOKORO_CACHE = {}
        ckey = f"{model_path}|{voices_path}"
        kokoro = _KOKORO_CACHE.get(ckey)
        if kokoro is None:
            kokoro = Kokoro(model_path, voices_path)
            _KOKORO_CACHE[ckey] = kokoro
        effective_speed = float(speed if speed is not None else DEFAULT_KOKORO_SPEED)
        selected_voice = (voice or DEFAULT_KOKORO_VOICE or "af_heart").strip()
        samples, sr = kokoro.create(
            clean_for_spoken_words(text),
            voice=selected_voice,
            speed=effective_speed,
            lang="en-us",
        )
        sf.write(str(out_wav), samples, sr)
        return out_wav.exists() and out_wav.stat().st_size > 2048
    except Exception as exc:
        print(f"[audio] Kokoro-82M fallback error: {exc}", file=sys.stderr)
        return False


def trim_chunk_silence(src_wav: Path, dest_wav: Path, preserve_leading: bool = False) -> bool:
    """Conservatively trim only true dead air (-66dB) while keeping generous trailing breath room
    so soft final consonants (-s, -t, -d, -k, -f) and dramatic mid-sentence pauses are NEVER clipped."""
    try:
        lead_filter = (
            ""
            if preserve_leading
            else "silenceremove=start_periods=1:start_duration=0.03:start_threshold=-64dB,"
        )
        af = (
            f"{lead_filter}"
            "areverse,"
            "silenceremove=start_periods=1:start_duration=0.22:start_threshold=-66dB,"
            "areverse,"
            "apad=pad_dur=0.14"
        )
        run(["ffmpeg", "-y", "-i", str(src_wav), "-af", af, "-ar", "48000", "-ac", "2", str(dest_wav)])
        return dest_wav.exists() and dest_wav.stat().st_size > 2048
    except Exception:
        return False


def detect_silence_midpoints(wav_path: Path, noise_db: str = "-42dB", min_dur: float = 0.45) -> list[tuple[float, float]]:
    """Detect silence intervals [(start, end), ...] in an audio file using FFmpeg silencedetect."""
    try:
        proc = subprocess.run(
            [
                "ffmpeg", "-hide_banner", "-i", str(wav_path),
                "-af", f"silencedetect=noise={noise_db}:d={min_dur}",
                "-f", "null", "-",
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        stderr = proc.stderr or ""
        starts = [float(x) for x in re.findall(r"silence_start:\s*([\d.]+)", stderr)]
        ends = [float(x) for x in re.findall(r"silence_end:\s*([\d.]+)", stderr)]
        intervals: list[tuple[float, float]] = []
        for i, s in enumerate(starts):
            e = ends[i] if i < len(ends) else s + min_dur
            intervals.append((s, e))
        return intervals
    except Exception:
        return []


def synth_gemini_batched_episode(
    scenes: list[dict],
    chunks_dir: Path,
    model_name: str,
    voice: str,
) -> list[Path] | None:
    """Synthesize all narrated scenes in 1 Gemini request separated by long pauses, then split
    at detected silence gaps closest to word-count-proportional timestamps (termux-reel-studio style)."""
    spoken_indices = [i for i, sc in enumerate(scenes) if (sc.get("narration") or "").strip()]
    if len(spoken_indices) < 2 or len(spoken_indices) > 14:
        return None
    parts = []
    word_counts = []
    for idx in spoken_indices:
        cleaned = clean_for_spoken_words(scenes[idx].get("narration") or "")
        parts.append(cleaned)
        word_counts.append(max(2, len(cleaned.split())))

    total_words = sum(word_counts)
    if total_words > 420:
        return None

    joined = "\n\n... ... ...\n\n".join(parts)
    master_batch_wav = chunks_dir / "_gemini_batch.wav"
    used_model, err = synth_gemini(
        joined,
        "Clear, steady human narrator with a full 1.2-second silent pause between paragraphs",
        master_batch_wav,
        model_name,
        voice,
    )
    if not used_model or not master_batch_wav.exists():
        print(f"[audio] Batch Gemini request skipped ({err}); falling back to per-scene Gemini.", file=sys.stderr)
        return None

    total_dur = ffprobe_duration(master_batch_wav)
    if total_dur <= 1.0:
        return None

    silences = detect_silence_midpoints(master_batch_wav, noise_db="-40dB", min_dur=0.45)
    if len(silences) < len(spoken_indices) - 1:
        return None

    mids = [(s + e) * 0.5 for (s, e) in silences]
    cuts = [0.0]
    cum_words = 0
    for k in range(len(spoken_indices) - 1):
        cum_words += word_counts[k]
        expected_t = (cum_words / total_words) * total_dur
        candidates = [m for m in mids if m > cuts[-1] + 0.6 and m < total_dur - 0.6]
        if not candidates:
            return None
        best = min(candidates, key=lambda m: abs(m - expected_t))
        cuts.append(best)
    cuts.append(total_dur)

    # Sanity check each slice against speaking rate (avoid collapsed/merged slices)
    out_paths: list[Path] = []
    for k, wc in enumerate(word_counts):
        slice_dur = cuts[k + 1] - cuts[k]
        min_expected = max(0.7, wc * 0.16)
        if slice_dur < min_expected:
            return None
        dest = chunks_dir / f"_batch_{k:03d}.wav"
        run([
            "ffmpeg", "-y", "-i", str(master_batch_wav),
            "-ss", f"{cuts[k]:.3f}", "-to", f"{cuts[k + 1]:.3f}",
            "-ar", "48000", "-ac", "2", str(dest),
        ])
        out_paths.append(dest)
    print(f"[audio] Batch Gemini succeeded in 1 API request ({len(out_paths)} slices, {total_dur:.2f}s) via {used_model}")
    return out_paths


def load_episode_or_html(input_path: Path) -> dict:
    """Load scenes from either episode.json or a standalone HTML reel declaring window.SCENES."""
    raw = input_path.read_text(encoding="utf-8")
    if input_path.suffix.lower() in (".html", ".htm") or raw.lstrip().startswith("<"):
        node_script = r"""
const fs = require('fs');
const vm = require('vm');
const html = fs.readFileSync(process.argv[1], 'utf8');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const sandbox = {
  window: {},
  document: {
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    createElement: () => ({ style: {}, setAttribute: () => {}, appendChild: () => {}, getContext: () => null }),
    documentElement: { style: {} },
    body: null,
  },
  console,
  Math,
  Date,
  setTimeout: () => 0,
  clearTimeout: () => {},
  requestAnimationFrame: () => 0,
};
sandbox.window = sandbox;
sandbox.self = sandbox;
for (const code of scripts) {
  try { vm.runInNewContext(code, sandbox, { timeout: 400 }); } catch {}
}
const scenes = Array.isArray(sandbox.SCENES) ? sandbox.SCENES : [];
const meta = {
  id: process.argv[2],
  voice_profile: sandbox.VOICE_PROFILE || (sandbox.TTS_VOICE ? { engine: 'gemini', voice_id: sandbox.TTS_VOICE } : { engine: 'gemini', voice_id: 'Charon' }),
  scenes: scenes.map((s, idx) => ({
    id: String(s.id || `scene_${idx + 1}`),
    type: String(s.type || 'hook_slam'),
    narration: String(s.narration || s.say || s.text || ''),
    voice_style: String(s.voice_style || s.style || ''),
    duration_sec: Number(s.dur || s.duration || s.duration_sec || 4.5),
    sfx: String(s.sfx || 'whoosh'),
    chapter: String(s.chapter || ''),
    export_short: Boolean(s.export_short),
  })),
};
process.stdout.write(JSON.stringify(meta));
"""
        ep_id = input_path.parent.name if input_path.parent.name != "episodes" else input_path.stem
        out = subprocess.check_output(["node", "-e", node_script, str(input_path), ep_id], text=True)
        return json.loads(out)
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        cleaner = (
            "import fs from 'fs'; "
            "import { sanitizeJsonText } from './pipeline/01_validate.mjs'; "
            "const { text } = sanitizeJsonText(fs.readFileSync(process.argv[1], 'utf8')); "
            "process.stdout.write(text);"
        )
        cleaned = subprocess.check_output(
            ["node", "--input-type=module", "-e", cleaner, str(input_path)],
            text=True,
        )
        return json.loads(cleaned)


def compute_scene_duration(
    raw_dur: float,
    min_dur: float,
    scene_type: str,
    has_speech: bool,
    text: str = "",
) -> float:
    """Drive narrated scene length strictly from actual spoken audio + a natural human breath.
    Prevents bloated episode.json duration_sec values from injecting dead silence between scenes.
    """
    if not has_speech:
        return max(1.5, float(min_dur or 3.0))
    if scene_type == "chapter_bumper":
        gap = DEFAULT_BUMPER_GAP
    elif (text or "").strip().endswith("?"):
        gap = DEFAULT_QUESTION_GAP
    elif scene_type == "hook_slam":
        gap = 0.22
    else:
        gap = DEFAULT_TAIL_GAP
    return max(1.5, round(raw_dur + gap, 3))


def build_word_timings(text: str, start: float, duration: float):
    words = [w for w in text.strip().split() if w]
    if not words:
        return []
    weights = [max(2, len(w) + (2 if w[-1] in ",.;:!?" else 0)) for w in words]
    total_w = sum(weights)
    cursor = start
    out = []
    for w, wt in zip(words, weights):
        wd = (wt / total_w) * duration
        out.append({"word": w, "start": round(cursor, 3), "end": round(cursor + wd, 3)})
        cursor += wd
    return out


def master_chunk(src_wav: Path, dest_wav: Path, raw_dur: float, final_dur: float, is_silence: bool):
    if is_silence:
        run([
            "ffmpeg", "-y", "-i", str(src_wav),
            "-af", f"apad=whole_dur={final_dur:.3f}",
            "-t", f"{final_dur:.3f}",
            "-ar", "48000", "-ac", "2",
            str(dest_wav),
        ])
        return

    # Fade out only at the very end of the padded silence tail so the final spoken word is NEVER faded or clipped.
    fade_out_st = max(0.05, final_dur - 0.03)
    af = (
        "highpass=f=72,"
        "equalizer=f=180:t=q:w=1.2:g=1.8,"
        "equalizer=f=3000:t=q:w=1.2:g=1.4,"
        "equalizer=f=6800:t=q:w=1.8:g=-1.5,"
        "acompressor=threshold=-18dB:ratio=2.0:attack=15:release=180:makeup=1.5,"
        f"afade=t=in:ss=0:d=0.012,"
        f"apad=whole_dur={final_dur:.3f},"
        f"afade=t=out:st={fade_out_st:.3f}:d=0.03"
    )
    run([
        "ffmpeg", "-y", "-i", str(src_wav),
        "-af", af,
        "-t", f"{final_dur:.3f}",
        "-ar", "48000", "-ac", "2",
        str(dest_wav),
    ])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("episode_json", help="Path to episode.json or standalone HTML reel")
    parser.add_argument("--out", required=True)
    parser.add_argument("--cache", default=".cache/tts")
    parser.add_argument("--voice", default=os.environ.get("GEMINI_TTS_VOICE", "Charon"))
    parser.add_argument("--model", default=os.environ.get("GEMINI_TTS_MODEL", "gemini-3.8-flash-tts"))
    parser.add_argument("--edge-fallback", action="store_true", default=True)
    parser.add_argument("--strict-engine", action="store_true", default=False, help="Fail loudly instead of falling back to another engine")
    parser.add_argument("--batch-gemini", action="store_true", default=os.environ.get("BATCH_GEMINI_TTS", "0") == "1")
    parser.add_argument("--whisper", action="store_true", default=os.environ.get("ENABLE_WHISPER", "0") == "1")
    parser.add_argument("--whisper-model", default=os.environ.get("WHISPER_MODEL", "base.en"))
    parser.add_argument("--tts-engine", default=os.environ.get("TTS_ENGINE", "auto"), choices=["auto", "kokoro", "edge", "gemini"])
    parser.add_argument("--tts-voice", default=os.environ.get("TTS_VOICE", "auto"))
    parser.add_argument("--edge-rate", default=DEFAULT_EDGE_RATE)
    args = parser.parse_args()

    episode = load_episode_or_html(Path(args.episode_json))
    out_dir = Path(args.out)
    cache_dir = Path(args.cache)
    chunks_dir = out_dir / "chunks"
    sfx_dir = out_dir / "sfx"
    out_dir.mkdir(parents=True, exist_ok=True)
    cache_dir.mkdir(parents=True, exist_ok=True)
    chunks_dir.mkdir(parents=True, exist_ok=True)

    generate_sfx(sfx_dir)

    gemini_key_present = bool(os.environ.get("GEMINI_API_KEY", "").strip())
    kokoro_ready = bool(
        os.environ.get("KOKORO_MODEL_PATH", "")
        and os.environ.get("KOKORO_VOICES_PATH", "")
        and Path(os.environ.get("KOKORO_MODEL_PATH", "")).exists()
        and Path(os.environ.get("KOKORO_VOICES_PATH", "")).exists()
    )
    vp = episode.get("voice_profile") if isinstance(episode.get("voice_profile"), dict) else {}
    vp_engine = str(vp.get("engine") or "").strip().lower()
    vp_voice = str(vp.get("voice_id") or "").strip()

    preferred_engine = (args.tts_engine or "auto").lower()
    if preferred_engine == "auto":
        if vp_engine == "gemini" and gemini_key_present:
            preferred_engine = "gemini"
        elif gemini_key_present and vp_engine not in ("edge", "kokoro"):
            preferred_engine = "gemini"
        elif vp_engine in ("edge", "kokoro", "gemini"):
            preferred_engine = vp_engine
        elif kokoro_ready:
            preferred_engine = "kokoro"
        else:
            preferred_engine = "edge"

    cli_voice = (args.tts_voice or "").strip()
    requested_voice = (
        cli_voice
        if cli_voice and cli_voice.lower() != "auto"
        else (vp_voice or str(episode.get("tts_voice") or args.voice).strip())
    )
    voices = resolve_voices(requested_voice, fallback_gemini=args.voice)
    episode_kokoro_voice = voices["kokoro"]
    episode_edge_voice = voices["edge"]
    episode_gemini_voice = voices["gemini"]

    if preferred_engine in ("gemini", "kokoro") and not args.whisper:
        # Auto-attempt faster-whisper if installed so Gemini/Kokoro get exact word sync
        try:
            import faster_whisper  # noqa: F401
            args.whisper = True
        except ImportError:
            if preferred_engine == "kokoro":
                print("[audio] WARN: Kokoro selected without faster-whisper; captions use proportional timings.")

    print(
        f"[audio] Locked voice setup: engine={preferred_engine} | requested={requested_voice} "
        f"| gemini={episode_gemini_voice} (key={gemini_key_present}) | kokoro={episode_kokoro_voice} (ready={kokoro_ready}) | edge={episode_edge_voice}"
    )

    batched_gemini_paths: dict[int, Path] = {}
    if args.batch_gemini and preferred_engine == "gemini" and gemini_key_present:
        spoken_idxs = [i for i, sc in enumerate(episode.get("scenes") or []) if (sc.get("narration") or "").strip()]
        batch_slices = synth_gemini_batched_episode(episode.get("scenes") or [], chunks_dir, args.model, episode_gemini_voice)
        if batch_slices and len(batch_slices) == len(spoken_idxs):
            for idx_pos, slice_path in zip(spoken_idxs, batch_slices):
                batched_gemini_paths[idx_pos] = slice_path

    audio_jobs = []
    edge_mode = preferred_engine == "edge"
    fallback_reason = "TTS_ENGINE=edge selected" if edge_mode else ""
    for idx, scene in enumerate(episode["scenes"]):
        text = (scene.get("narration") or "").strip()
        style = (scene.get("voice_style") or "").strip()
        prosody = infer_prosody(
            voice_style=style,
            stickman_pose=str(scene.get("stickman_pose") or ""),
            scene_type=str(scene.get("type") or ""),
            base_edge_rate=args.edge_rate,
        )
        cache_key = hashlib.sha256(
            f"{AUDIO_PIPELINE_REV}|{preferred_engine}|{prosody['edge_rate']}|{prosody['edge_pitch']}|{prosody['kokoro_speed']}|{episode_kokoro_voice}|{episode_edge_voice}|{args.model}|{episode_gemini_voice}|{style}|{text}".encode("utf-8")
        ).hexdigest()[:20]
        cached_wav = cache_dir / f"{cache_key}.wav"
        cached_words_file = cache_dir / f"{cache_key}.words.json"
        engine_file = cache_dir / f"{cache_key}.engine.json"
        provider = ""
        scene_fallback_reason = ""

        if idx in batched_gemini_paths and batched_gemini_paths[idx].exists():
            cached_wav.write_bytes(batched_gemini_paths[idx].read_bytes())
            provider = f"gemini:{args.model}:batched"
            cached_words_file.unlink(missing_ok=True)
        elif cached_wav.exists() and cached_wav.stat().st_size >= 2048 and engine_file.exists():
            try:
                cached_engine = json.loads(engine_file.read_text(encoding="utf-8"))
                if isinstance(cached_engine, dict):
                    provider = cached_engine.get("provider", "")
                    scene_fallback_reason = cached_engine.get("fallback_reason", "")
                if not isinstance(provider, str):
                    provider = ""
                if not isinstance(scene_fallback_reason, str):
                    scene_fallback_reason = ""
            except (OSError, json.JSONDecodeError):
                provider = ""

        if provider.startswith("edge-tts"):
            edge_mode = True
            fallback_reason = fallback_reason or scene_fallback_reason or "cached edge-tts audio requires a uniform voice"
        elif not provider and text and not edge_mode:
            if preferred_engine == "kokoro":
                if synth_kokoro(text, cached_wav, voice=episode_kokoro_voice, speed=float(prosody["kokoro_speed"])):
                    provider = f"kokoro:{episode_kokoro_voice}"
                elif args.strict_engine:
                    raise RuntimeError(f"Kokoro TTS failed for scene {scene.get('id')} in --strict-engine mode")
                else:
                    edge_mode = True
                    fallback_reason = "Kokoro-82M unavailable; switched uniformly to edge-tts"
                    scene_fallback_reason = fallback_reason
            elif preferred_engine == "gemini":
                used_gemini, reason = synth_gemini(text, style, cached_wav, args.model, episode_gemini_voice)
                if used_gemini:
                    provider = f"gemini:{used_gemini}"
                elif args.strict_engine:
                    raise RuntimeError(f"Gemini TTS failed for scene {scene.get('id')}: {reason}")
                elif kokoro_ready and synth_kokoro(text, cached_wav, voice=episode_kokoro_voice, speed=float(prosody["kokoro_speed"])):
                    provider = f"kokoro:{episode_kokoro_voice}"
                    scene_fallback_reason = reason or "Gemini failed; used Kokoro-82M"
                else:
                    edge_mode = True
                    fallback_reason = reason or "Gemini failed; switched uniformly to edge-tts"
                    scene_fallback_reason = fallback_reason
        elif not provider and not text:
            provider = "silence"

        audio_jobs.append({
            "text": text,
            "style": style,
            "prosody": prosody,
            "cached_wav": cached_wav,
            "cached_words_file": cached_words_file,
            "engine_file": engine_file,
            "provider": provider,
            "fallback_reason": scene_fallback_reason,
        })

    if edge_mode and all(
        not job["text"] or job["provider"].startswith("edge-tts")
        for job in audio_jobs
    ):
        edge_mode = False

    if edge_mode:
        for idx, job in enumerate(audio_jobs):
            text = job["text"]
            cached_wav = job["cached_wav"]
            prosody = job["prosody"]
            if text and job["provider"].startswith("edge-tts") and cached_wav.exists() and cached_wav.stat().st_size >= 2048:
                continue
            job["cached_words_file"].unlink(missing_ok=True)
            provider = "silence"
            rel_words: list[dict] = []
            if text:
                ok_edge, rel_words = synth_edge_tts(
                    text,
                    cached_wav,
                    voice=episode_edge_voice,
                    rate=str(prosody["edge_rate"]),
                    pitch=str(prosody["edge_pitch"]),
                )
                if ok_edge:
                    provider = f"edge-tts:{episode_edge_voice}"
                else:
                    raise RuntimeError(
                        f"edge-tts failed for scene {episode['scenes'][idx]['id']} after fallback"
                    )
            if provider == "silence":
                min_dur = float(episode["scenes"][idx].get("duration_sec") or 4.0)
                run([
                    "ffmpeg", "-y", "-f", "lavfi",
                    "-i", f"anullsrc=r=48000:cl=stereo:d={min_dur:.3f}",
                    str(cached_wav),
                ])
            job["provider"] = provider
            job["fallback_reason"] = fallback_reason
            if rel_words:
                job["cached_words_file"].write_text(json.dumps(rel_words), encoding="utf-8")
            job["engine_file"].write_text(
                json.dumps({"provider": provider, "fallback_reason": fallback_reason}),
                encoding="utf-8",
            )
    else:
        for idx, job in enumerate(audio_jobs):
            if not job["provider"]:
                job["provider"] = "silence"
            job["engine_file"].write_text(
                json.dumps({
                    "provider": job["provider"],
                    "fallback_reason": job["fallback_reason"],
                }),
                encoding="utf-8",
            )
            if job["provider"] == "silence":
                min_dur = float(episode["scenes"][idx].get("duration_sec") or 4.0)
                run([
                    "ffmpeg", "-y", "-f", "lavfi",
                    "-i", f"anullsrc=r=48000:cl=stereo:d={min_dur:.3f}",
                    str(job["cached_wav"]),
                ])

    concat_list = []
    timings = []
    durations_list = []
    cursor = 0.0
    planned_total = 0.0

    for idx, scene in enumerate(episode["scenes"]):
        sid = scene["id"]
        text = (scene.get("narration") or "").strip()
        min_dur = float(scene.get("duration_sec") or 4.0)
        planned_total += min_dur

        job = audio_jobs[idx]
        cached_wav = job["cached_wav"]
        cached_words_file = job["cached_words_file"]
        provider = job["provider"]
        rel_words: list[dict] = []

        if cached_words_file.exists():
            try:
                rel_words = json.loads(cached_words_file.read_text(encoding="utf-8"))
            except Exception:
                rel_words = []

        has_speech = bool(text) and provider != "silence"
        play_wav = cached_wav
        if has_speech:
            trimmed_wav = chunks_dir / f"{idx:03d}_{sid}.trim.wav"
            is_edge_provider = provider.startswith("edge-tts")
            if is_edge_provider and rel_words:
                try:
                    run([
                        "ffmpeg", "-y", "-i", str(cached_wav),
                        "-af", "areverse,silenceremove=start_periods=1:start_duration=0.20:start_threshold=-64dB,areverse,apad=pad_dur=0.10",
                        "-ar", "48000", "-ac", "2", str(trimmed_wav),
                    ])
                    if trimmed_wav.exists() and trimmed_wav.stat().st_size > 2048:
                        play_wav = trimmed_wav
                except Exception:
                    pass
            elif trim_chunk_silence(cached_wav, trimmed_wav, preserve_leading=bool(rel_words)):
                # Guarantee trimmed audio didn't lose speech energy; fall back to untrimmed if >0.9s shorter
                untrimmed_d = ffprobe_duration(cached_wav)
                trimmed_d = ffprobe_duration(trimmed_wav)
                if trimmed_d + 0.90 >= untrimmed_d:
                    play_wav = trimmed_wav

        raw_dur = ffprobe_duration(play_wav)
        if has_speech and rel_words:
            last_word_end = max(float(w.get("end", 0.0)) for w in rel_words)
            if raw_dur < last_word_end + 0.12 and ffprobe_duration(cached_wav) >= last_word_end:
                play_wav = cached_wav
                raw_dur = ffprobe_duration(play_wav)
        final_dur = compute_scene_duration(raw_dur, min_dur, scene.get("type", ""), has_speech, text=text)
        if has_speech and rel_words:
            last_word_end = max(float(w.get("end", 0.0)) for w in rel_words)
            final_dur = max(final_dur, round(last_word_end + DEFAULT_TAIL_GAP, 3))

        norm_wav = chunks_dir / f"{idx:03d}_{sid}.wav"
        master_chunk(play_wav, norm_wav, raw_dur, final_dur, is_silence=(not has_speech))

        timing_source = "weighted-estimate"
        words: list[dict] = []
        if rel_words:
            words = [
                {
                    "word": w["word"],
                    "start": round(cursor + float(w["start"]), 3),
                    "end": round(cursor + min(final_dur, float(w["end"])), 3),
                }
                for w in rel_words
            ]
            timing_source = "edge-word-boundary" if provider.startswith("edge-tts") else "whisper-cached"
        elif args.whisper and text and provider != "silence":
            whisper_words = align_whisper(play_wav, cursor, args.whisper_model)
            if whisper_words:
                words = whisper_words
                timing_source = f"whisper:{args.whisper_model}"
                rel_save = [
                    {
                        "word": w["word"],
                        "start": round(max(0.0, w["start"] - cursor), 3),
                        "end": round(max(0.0, w["end"] - cursor), 3),
                    }
                    for w in whisper_words
                ]
                cached_words_file.write_text(json.dumps(rel_save), encoding="utf-8")

        if not words:
            words = build_word_timings(text, cursor, max(0.2, min(raw_dur, final_dur) - 0.06))

        concat_list.append(norm_wav)
        durations_list.append(round(final_dur, 3))
        timings.append({
            "index": idx,
            "id": sid,
            "type": scene["type"],
            "chapter": scene.get("chapter", ""),
            "sfx": scene.get("sfx", "whoosh"),
            "export_short": bool(scene.get("export_short", False)),
            "provider": provider,
            "timing_source": timing_source,
            "start": round(cursor, 3),
            "duration": round(final_dur, 3),
            "speech_duration": round(min(raw_dur, final_dur), 3),
            "words": words,
        })
        cursor += final_dur
        voice_log = f"voice_engine={provider}"
        if job["fallback_reason"]:
            voice_log += f", fallback_reason={job['fallback_reason']}"
        print(
            f"[audio] {idx+1:02d}/{len(episode['scenes'])} {sid}: "
            f"{final_dur:.2f}s ({provider}, {timing_source}; {voice_log})"
        )

    list_file = out_dir / "concat_audio.txt"
    escaped_lines = [
        "file '" + str(p.resolve()).replace("'", "'\\''") + "'"
        for p in concat_list
    ]
    list_file.write_text("\n".join(escaped_lines) + "\n", encoding="utf-8")

    raw_master = out_dir / "voice_raw.wav"
    voice_master = out_dir / "voice_master.wav"
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(list_file), "-c", "copy", str(raw_master)])
    run([
        "ffmpeg", "-y", "-i", str(raw_master),
        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
        "-ar", "48000", "-ac", "2",
        str(voice_master),
    ])
    raw_master.unlink(missing_ok=True)

    saved_sec = round(max(0.0, planned_total - cursor), 2)
    print(
        f"[audio] Tight pacing complete: actual={cursor:.2f}s vs planned={planned_total:.2f}s "
        f"(removed {saved_sec:.2f}s of dead air; edge_rate={args.edge_rate}, tts_engine={preferred_engine})"
    )

    meta = {
        "episode_id": episode["id"],
        "total_duration": round(cursor, 3),
        "planned_duration": round(planned_total, 3),
        "dead_air_removed_sec": saved_sec,
        "voice": episode_gemini_voice if preferred_engine == "gemini" else requested_voice,
        "model": args.model,
        "durations": durations_list,
        "scenes": timings,
    }
    (out_dir / "timings.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[audio] Master complete: {voice_master} ({cursor:.2f}s total)")


if __name__ == "__main__":
    main()
