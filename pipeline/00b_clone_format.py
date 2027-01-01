#!/usr/bin/env python3
"""TechPulse Studio — Pipeline 00b: Zero-API YouTube Format Cloner.

Extracts editing rhythm, cut pacing, dominant color palette, audio cadence,
and optional WPM from any YouTube video or local MP4 using only FFmpeg/FFprobe
and Python stdlib (no paid VLM API credits, no heavy ML installs).

Outputs:
  formats/<slug>.json       — reusable visual/pacing blueprint for the studio
  formats/<slug>.prompt.md  — copy-pasteable prompt for any free AI on a phone

Usage:
  python3 pipeline/00b_clone_format.py <youtube_url_or_mp4> --name my-format [--out formats] [--max-duration 180]
"""

from __future__ import annotations

import argparse
import base64
import colorsys
import json
import math
import os
import re
import statistics
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

_PIPELINE_DIR = str(Path(__file__).resolve().parent)
if _PIPELINE_DIR not in sys.path:
    sys.path.insert(0, _PIPELINE_DIR)

from yt_helper import (  # noqa: E402
    download_youtube_thumbnail,
    download_youtube_video,
    extract_youtube_id,
    fetch_youtube_oembed,
    fetch_youtube_subs_only,
    is_youtube_url,
    normalize_url,
)

MAX_REMOTE_BYTES = 180 * 1024 * 1024  # 180 MB safety cap


def slugify(raw: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9]+", "-", (raw or "").strip().lower()).strip("-")
    return clean[:48] or "cloned-format"


def run_cmd(cmd: list[str], timeout: int = 180) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, text=True, capture_output=True, timeout=timeout, check=False)


def probe_media(media_path: Path) -> dict[str, Any]:
    proc = run_cmd(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration:stream=codec_type,width,height,r_frame_rate",
            "-of",
            "json",
            str(media_path),
        ],
        timeout=30,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {proc.stderr.strip()}")
    data = json.loads(proc.stdout or "{}")
    duration = float(data.get("format", {}).get("duration") or 0.0)
    width = 0
    height = 0
    fps = 30.0
    has_audio = False
    for st in data.get("streams", []):
        if st.get("codec_type") == "video" and not width:
            width = int(st.get("width") or 0)
            height = int(st.get("height") or 0)
            rate = str(st.get("r_frame_rate") or "30/1")
            if "/" in rate:
                num, den = rate.split("/", 1)
                try:
                    fps = float(num) / max(1.0, float(den))
                except ValueError:
                    fps = 30.0
        elif st.get("codec_type") == "audio":
            has_audio = True
    aspect = "9:16" if height > width and height > 0 else "16:9"
    return {
        "duration_sec": round(duration, 2),
        "width": width,
        "height": height,
        "fps": round(fps, 2),
        "aspect_ratio": aspect,
        "has_audio": has_audio,
    }


def detect_cuts(media_path: Path, duration: float, threshold: float = 0.30) -> dict[str, Any]:
    proc = run_cmd(
        [
            "ffmpeg",
            "-hide_banner",
            "-i",
            str(media_path),
            "-vf",
            f"select='gt(scene,{threshold})',showinfo",
            "-vsync",
            "vfr",
            "-f",
            "null",
            "-",
        ],
        timeout=180,
    )
    cut_times: list[float] = []
    for line in proc.stderr.splitlines():
        if "pts_time:" not in line:
            continue
        m = re.search(r"pts_time:([0-9]+(?:\.[0-9]+)?)", line)
        if m:
            t = round(float(m.group(1)), 2)
            if t > 0.25 and (not cut_times or t - cut_times[-1] >= 0.35):
                cut_times.append(t)

    boundaries = [0.0] + [t for t in cut_times if t < max(0.5, duration - 0.2)] + [max(0.5, duration)]
    shots = [round(boundaries[i + 1] - boundaries[i], 2) for i in range(len(boundaries) - 1)]
    shots = [s for s in shots if s > 0.1] or [round(max(0.5, duration), 2)]
    avg_shot = round(sum(shots) / len(shots), 2)
    med_shot = round(statistics.median(shots), 2)
    hook_cuts = len([t for t in cut_times if t <= 10.0])
    cuts_per_min = round((len(cut_times) / max(1.0, duration)) * 60.0, 1)

    if avg_shot < 2.2:
        pacing = "rapid"
    elif avg_shot < 4.5:
        pacing = "fast"
    elif avg_shot < 8.5:
        pacing = "balanced"
    else:
        pacing = "calm"

    return {
        "cut_count": len(cut_times),
        "shot_count": len(shots),
        "avg_shot_sec": avg_shot,
        "median_shot_sec": med_shot,
        "min_shot_sec": round(min(shots), 2),
        "max_shot_sec": round(max(shots), 2),
        "hook_cuts_first_10s": hook_cuts,
        "cuts_per_minute": cuts_per_min,
        "pacing": pacing,
        "sample_cut_timestamps": cut_times[:24],
    }


def rgb_to_hex(rgb: tuple[int, int, int]) -> str:
    return "#{:02X}{:02X}{:02X}".format(
        max(0, min(255, int(rgb[0]))),
        max(0, min(255, int(rgb[1]))),
        max(0, min(255, int(rgb[2]))),
    )


def luminance(rgb: tuple[int, int, int]) -> float:
    r, g, b = rgb[0] / 255.0, rgb[1] / 255.0, rgb[2] / 255.0
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def color_dist(a: tuple[int, int, int], b: tuple[int, int, int]) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def extract_palette(media_path: Path, duration: float, sample_frames: int = 12) -> dict[str, Any]:
    w, h = 48, 27
    fps_val = max(0.05, min(2.0, sample_frames / max(1.0, duration)))
    proc = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(media_path),
            "-vf",
            f"fps={fps_val:.4f},scale={w}:{h}:flags=area",
            "-frames:v",
            str(sample_frames),
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-",
        ],
        capture_output=True,
        timeout=90,
        check=False,
    )
    raw = proc.stdout or b""
    if len(raw) < 300:
        return {
            "mode": "light",
            "bg": "#FAF8F3",
            "surface": "#EFECE2",
            "text": "#1D2126",
            "muted": "#5C636E",
            "accent": "#E04832",
            "accent2": "#2A7B6F",
            "avg_brightness": 0.9,
        }

    # Quantize RGB into coarse buckets (step 24) to find dominant background + saturated accent.
    buckets: dict[tuple[int, int, int], list[int]] = {}
    lum_sum = 0.0
    px_count = 0
    for i in range(0, len(raw) - 2, 3):
        r, g, b = raw[i], raw[i + 1], raw[i + 2]
        lum_sum += luminance((r, g, b))
        px_count += 1
        key = (r // 24, g // 24, b // 24)
        entry = buckets.get(key)
        if entry is None:
            buckets[key] = [1, r, g, b]
        else:
            entry[0] += 1
            entry[1] += r
            entry[2] += g
            entry[3] += b

    ranked = sorted(buckets.values(), key=lambda item: item[0], reverse=True)
    avg_colors = [(int(v[1] / v[0]), int(v[2] / v[0]), int(v[3] / v[0]), v[0]) for v in ranked[:40]]
    bg_rgb = avg_colors[0][:3]
    avg_lum = lum_sum / max(1, px_count)
    mode = "light" if luminance(bg_rgb) >= 0.48 else "dark"

    # Surface shifts slightly away from bg for cards.
    if mode == "light":
        surf_rgb = (max(0, bg_rgb[0] - 14), max(0, bg_rgb[1] - 14), max(0, bg_rgb[2] - 14))
        text_rgb = (24, 28, 34)
        muted_rgb = (92, 99, 110)
    else:
        surf_rgb = (min(255, bg_rgb[0] + 18), min(255, bg_rgb[1] + 22), min(255, bg_rgb[2] + 28))
        text_rgb = (238, 243, 251)
        muted_rgb = (154, 169, 194)

    # Pick most vivid saturated color clearly distinct from background as accent.
    accent_candidates: list[tuple[float, tuple[int, int, int]]] = []
    for r, g, b, cnt in avg_colors:
        _, sat, val = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
        dist = color_dist((r, g, b), bg_rgb)
        if sat >= 0.25 and val >= 0.25 and dist >= 45:
            score = sat * val * math.log1p(cnt)
            accent_candidates.append((score, (r, g, b)))
    accent_candidates.sort(key=lambda item: item[0], reverse=True)

    if accent_candidates:
        accent_rgb = accent_candidates[0][1]
    else:
        accent_rgb = (224, 72, 50) if mode == "light" else (56, 189, 248)

    accent2_rgb = (42, 123, 111) if mode == "light" else (167, 139, 250)
    for _, cand in accent_candidates[1:]:
        if color_dist(cand, accent_rgb) >= 75:
            accent2_rgb = cand
            break

    return {
        "mode": mode,
        "bg": rgb_to_hex(bg_rgb),
        "surface": rgb_to_hex(surf_rgb),
        "text": rgb_to_hex(text_rgb),
        "muted": rgb_to_hex(muted_rgb),
        "accent": rgb_to_hex(accent_rgb),
        "accent2": rgb_to_hex(accent2_rgb),
        "avg_brightness": round(avg_lum, 3),
    }


def analyze_audio_rhythm(media_path: Path, duration: float, has_audio: bool) -> dict[str, Any]:
    if not has_audio or duration <= 0.1:
        return {
            "has_audio": False,
            "speech_ratio": 0.0,
            "silence_count": 0,
            "avg_gap_sec": 0.0,
            "longest_gap_sec": 0.0,
            "recommended_edge_rate": "+4%",
            "recommended_pause_pad_sec": 0.08,
        }

    proc = run_cmd(
        [
            "ffmpeg",
            "-hide_banner",
            "-i",
            str(media_path),
            "-af",
            "silencedetect=noise=-38dB:d=0.30",
            "-f",
            "null",
            "-",
        ],
        timeout=90,
    )
    gaps: list[float] = []
    for line in proc.stderr.splitlines():
        if "silence_duration:" not in line:
            continue
        m = re.search(r"silence_duration:\s*([0-9]+(?:\.[0-9]+)?)", line)
        if m:
            gaps.append(float(m.group(1)))

    total_silence = min(duration, sum(gaps))
    speech_ratio = max(0.0, min(1.0, (duration - total_silence) / max(0.1, duration)))
    avg_gap = round(sum(gaps) / len(gaps), 2) if gaps else 0.0
    longest = round(max(gaps), 2) if gaps else 0.0
    rec_rate = "+6%" if speech_ratio > 0.88 else "+4%" if speech_ratio > 0.72 else "+2%"
    rec_pad = 0.06 if avg_gap < 0.45 else 0.08 if avg_gap < 0.75 else 0.12

    return {
        "has_audio": True,
        "speech_ratio": round(speech_ratio, 3),
        "silence_count": len(gaps),
        "avg_gap_sec": avg_gap,
        "longest_gap_sec": longest,
        "recommended_edge_rate": rec_rate,
        "recommended_pause_pad_sec": rec_pad,
    }


def extract_wpm_from_subs(sub_path: Path | None, duration: float) -> dict[str, Any]:
    if not sub_path or not sub_path.exists():
        return {"wpm": None, "word_count": None, "transcript_preview": ""}
    text = sub_path.read_text(encoding="utf-8", errors="ignore")
    # Strip WEBVTT headers, timestamps, HTML/cue tags
    text = re.sub(r"WEBVTT.*", "", text)
    text = re.sub(r"\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[.,]\d{3}.*", " ", text)
    text = re.sub(r"\d{2}:\d{2}[.,]\d{3}\s*-->\s*\d{2}:\d{2}[.,]\d{3}.*", " ", text)
    text = re.sub(r"<[^>]+>", " ", text)
    lines = [ln.strip() for ln in text.splitlines() if ln.strip() and not ln.strip().isdigit()]
    # Deduplicate consecutive identical auto-sub lines
    dedup: list[str] = []
    for ln in lines:
        if not dedup or ln != dedup[-1]:
            dedup.append(ln)
    clean = " ".join(dedup)
    words = [w for w in re.findall(r"[A-Za-z0-9'-]+", clean) if w]
    wpm = round((len(words) / max(1.0, duration)) * 60.0, 1) if duration > 0 else None
    return {
        "wpm": wpm,
        "word_count": len(words),
        "transcript_preview": " ".join(words[:45]),
    }


def infer_visual_engine(palette: dict[str, Any], cuts: dict[str, Any]) -> str:
    if palette.get("mode") == "light":
        if cuts.get("pacing") in ("calm", "balanced"):
            return "whiteboard"
        return "stickman"
    if cuts.get("pacing") == "rapid":
        return "kinetic"
    return "cards"


def trim_video_if_needed(media_path: Path, max_duration: int, tmp_dir: Path) -> Path:
    """Trim unsectioned fallback downloads so FFmpeg analysis stays fast."""
    if max_duration <= 0:
        return media_path
    try:
        info = probe_media(media_path)
    except Exception:
        return media_path
    if info["duration_sec"] <= max_duration + 5:
        return media_path
    trimmed = tmp_dir / "reference_trimmed.mp4"
    proc = run_cmd(
        [
            "ffmpeg",
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(media_path),
            "-t",
            str(max(30, int(max_duration))),
            "-c",
            "copy",
            str(trimmed),
        ],
        timeout=90,
    )
    if proc.returncode == 0 and trimmed.exists() and trimmed.stat().st_size > 16384:
        return trimmed
    return media_path


def extract_palette_from_raw(raw: bytes) -> dict[str, Any]:
    """Quantize raw RGB24 bytes (48x27 samples) into a usable theme palette."""
    if len(raw) < 300:
        return {
            "mode": "light",
            "bg": "#FAF8F3",
            "surface": "#EFECE2",
            "text": "#1D2126",
            "muted": "#5C636E",
            "accent": "#E04832",
            "accent2": "#2A7B6F",
            "avg_brightness": 0.9,
        }

    buckets: dict[tuple[int, int, int], list[int]] = {}
    lum_sum = 0.0
    px_count = 0
    for i in range(0, len(raw) - 2, 3):
        r, g, b = raw[i], raw[i + 1], raw[i + 2]
        lum_sum += luminance((r, g, b))
        px_count += 1
        key = (r // 24, g // 24, b // 24)
        entry = buckets.get(key)
        if entry is None:
            buckets[key] = [1, r, g, b]
        else:
            entry[0] += 1
            entry[1] += r
            entry[2] += g
            entry[3] += b

    ranked = sorted(buckets.values(), key=lambda item: item[0], reverse=True)
    avg_colors = [(int(v[1] / v[0]), int(v[2] / v[0]), int(v[3] / v[0]), v[0]) for v in ranked[:40]]
    bg_rgb = avg_colors[0][:3]
    avg_lum = lum_sum / max(1, px_count)
    mode = "light" if luminance(bg_rgb) >= 0.48 else "dark"

    if mode == "light":
        surf_rgb = (max(0, bg_rgb[0] - 14), max(0, bg_rgb[1] - 14), max(0, bg_rgb[2] - 14))
        text_rgb = (24, 28, 34)
        muted_rgb = (92, 99, 110)
    else:
        surf_rgb = (min(255, bg_rgb[0] + 18), min(255, bg_rgb[1] + 22), min(255, bg_rgb[2] + 28))
        text_rgb = (238, 243, 251)
        muted_rgb = (154, 169, 194)

    accent_candidates: list[tuple[float, tuple[int, int, int]]] = []
    for r, g, b, cnt in avg_colors:
        _, sat, val = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
        dist = color_dist((r, g, b), bg_rgb)
        if sat >= 0.25 and val >= 0.25 and dist >= 45:
            score = sat * val * math.log1p(cnt)
            accent_candidates.append((score, (r, g, b)))
    accent_candidates.sort(key=lambda item: item[0], reverse=True)

    if accent_candidates:
        accent_rgb = accent_candidates[0][1]
    else:
        accent_rgb = (224, 72, 50) if mode == "light" else (56, 189, 248)

    accent2_rgb = (42, 123, 111) if mode == "light" else (167, 139, 250)
    for _, cand in accent_candidates[1:]:
        if color_dist(cand, accent_rgb) >= 75:
            accent2_rgb = cand
            break

    return {
        "mode": mode,
        "bg": rgb_to_hex(bg_rgb),
        "surface": rgb_to_hex(surf_rgb),
        "text": rgb_to_hex(text_rgb),
        "muted": rgb_to_hex(muted_rgb),
        "accent": rgb_to_hex(accent_rgb),
        "accent2": rgb_to_hex(accent2_rgb),
        "avg_brightness": round(avg_lum, 3),
    }


def extract_palette_from_image(img_path: Path) -> dict[str, Any]:
    """Sample dominant theme colors from a single YouTube thumbnail image."""
    proc = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(img_path),
            "-vf",
            "scale=48:27:flags=area",
            "-frames:v",
            "1",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-",
        ],
        capture_output=True,
        timeout=30,
        check=False,
    )
    return extract_palette_from_raw(proc.stdout or b"")


def fetch_source(
    source: str, tmp_dir: Path, max_duration: int
) -> tuple[Path | None, Path | None, dict[str, Any]]:
    parsed = urllib.parse.urlparse(source)
    if parsed.scheme in ("http", "https"):
        norm_source = normalize_url(source)
        out_mp4 = tmp_dir / "reference.mp4"
        sub_path: Path | None = None
        meta: dict[str, Any] = {
            "source_url": source,
            "source_title": "",
            "analysis_mode": "full_video",
            "thumbnail_path": None,
            "fallback_reason": "",
            "hint_duration": 0.0,
            "hint_width": 0,
            "hint_height": 0,
            "hint_fps": 30.0,
        }

        if is_youtube_url(norm_source):
            print("[clone_format] Downloading YouTube reference (cookie-less multi-client mode)...")
            dl = download_youtube_video(
                norm_source,
                str(tmp_dir / "reference.%(ext)s"),
                dest_dir=tmp_dir,
                format_selector="bv*[height<=720]+ba/b[height<=720]/bv*+ba/b",
                max_filesize="160M",
                max_duration=max(30, int(max_duration)),
                with_subs=True,
                print_json=True,
                timeout=210,
            )
            if dl.get("title"):
                meta["source_title"] = dl["title"]
            if dl.get("sub_path"):
                sub_path = dl["sub_path"]

            if dl.get("ok") and dl.get("mp4_path"):
                print(f"[clone_format] Downloaded via strategy: {dl['strategy']}")
                media_mp4 = trim_video_if_needed(dl["mp4_path"], max_duration, tmp_dir)
                return media_mp4, sub_path, meta

            # Graceful fallback when YouTube blocks datacenter video streams without cookies.
            print(f"[clone_format] WARN direct video stream blocked ({dl.get('error')})")
            print("[clone_format] Switching to cookie-less fallback (oEmbed + thumbnail palette + captions)...")
            meta["analysis_mode"] = "metadata_thumbnail_fallback"
            meta["fallback_reason"] = str(dl.get("error") or "YouTube stream blocked from datacenter IP")

            oembed = fetch_youtube_oembed(norm_source)
            if oembed.get("title") and not meta["source_title"]:
                meta["source_title"] = oembed["title"]

            if not sub_path:
                fb_sub, fb_meta = fetch_youtube_subs_only(norm_source, tmp_dir)
                if fb_sub:
                    sub_path = fb_sub
                if fb_meta.get("title") and not meta["source_title"]:
                    meta["source_title"] = fb_meta["title"]
                meta["hint_duration"] = float(fb_meta.get("duration_sec") or 0.0)
                meta["hint_width"] = int(fb_meta.get("width") or 0)
                meta["hint_height"] = int(fb_meta.get("height") or 0)
                meta["hint_fps"] = float(fb_meta.get("fps") or 30.0)

            vid_id = extract_youtube_id(norm_source)
            if vid_id:
                thumb = download_youtube_thumbnail(vid_id, tmp_dir / "thumb.jpg")
                if thumb:
                    meta["thumbnail_path"] = thumb
            return None, sub_path, meta

        # Direct HTTP(S) MP4 / Google Drive / Dropbox download with strict size cap
        req = urllib.request.Request(norm_source, headers={"User-Agent": "TechPulseFormatCloner/1.0"})
        total = 0
        with urllib.request.urlopen(req, timeout=90) as resp, open(out_mp4, "wb") as f:
            ctype = (resp.headers.get("Content-Type") or "").lower()
            if "text/html" in ctype:
                raise RuntimeError(
                    f"Link returned a web page ({ctype}) instead of a video file. "
                    "Make sure the Google Drive / Dropbox link is set to 'Anyone with the link'."
                )
            while True:
                chunk = resp.read(256 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_REMOTE_BYTES:
                    raise RuntimeError("Remote video exceeds 180 MB safety cap.")
                f.write(chunk)
        return trim_video_if_needed(out_mp4, max_duration, tmp_dir), None, meta

    local = Path(source).expanduser().resolve()
    if not local.exists():
        raise FileNotFoundError(f"Source file not found: {source}")
    side_sub = None
    for ext in (".vtt", ".srt"):
        cand = local.with_suffix(ext)
        if cand.exists():
            side_sub = cand
            break
    return local, side_sub, {"source_url": "", "source_title": local.stem}


def render_prompt_markdown(bp: dict[str, Any]) -> str:
    pal = bp["theme"]
    pacing = bp["pacing"]
    audio = bp["audio"]
    wpm_line = f"- Target speaking speed: **~{audio['wpm']} WPM**" if audio.get("wpm") else "- Target speaking speed: **~155–175 WPM** (crisp conversational pace)"
    return f"""# Format Blueprint: {bp['name']}

Copy everything below and paste it into **any free AI chat** on your phone along with your topic or notes. Ask it to return **only valid JSON** for TechPulse Studio.

---

You are writing a TechPulse Studio `episode.json` script that copies the exact pacing, visual feel, and rhythm of format **{bp['name']}**.

### Style & Visual Rules
- Set `"visual_engine": "{bp['visual_engine']}"`
- Set `"accent": "{pal['accent']}"`
- Include this exact `"theme"` object:
```json
{json.dumps(pal, indent=2)}
```
- **Visual simplicity**: Every scene uses **1–4 spoken keywords** in `visual_cue` (and a short 2–5 word `data.headline`). Never dump paragraphs onto slides.
- Pick a matching `icon`, `stickman_pose`, and exact `anchor_word` on every scene so visuals snap in right as the word is spoken.

### Pacing & Audio Rhythm Rules
- Pacing profile: **{pacing['pacing']}** (avg shot **{pacing['avg_shot_sec']}s**, median **{pacing['median_shot_sec']}s**, **{pacing['cuts_per_minute']} cuts/min**)
- Hook rule: Trigger **{max(2, pacing['hook_cuts_first_10s'])}** visual beats inside the first 10 seconds. Start immediately with tension or curiosity (zero "welcome back" fluff).
{wpm_line}
- Recommended voice pace for GitHub Actions: `edge_tts_rate: "{audio['recommended_edge_rate']}"` (or `tts_engine: "kokoro"` for best natural offline voice).
- Active speech density: **{int(round(audio['speech_ratio'] * 100))}%** (no dead pauses between scenes).
- Vary scene types back-to-back (`hook_slam`, `big_stat`, `vs_battle`, `bench_race`, `timeline_node`, `headline_zoom`, `tweet_card`, `evidence_pan`).

### Reference Metadata
- Analysis mode: `{bp.get('analysis_mode', 'full_video')}`
- Analyzed duration: `{bp['media']['duration_sec']}s` ({bp['media']['width']}×{bp['media']['height']}, `{bp['media']['aspect_ratio']}`)
- Format ref ID for `episode.json`: `"format_ref": "{bp['id']}"`
"""


def main() -> int:
    parser = argparse.ArgumentParser(description="Offline zero-API YouTube Format Cloner")
    parser.add_argument("source", help="YouTube URL, direct MP4 URL, or local video path")
    parser.add_argument("--name", required=True, help="Short slug/name for the format blueprint")
    parser.add_argument("--out", default="formats", help="Output directory (default: formats)")
    parser.add_argument("--max-duration", type=int, default=180, help="Max seconds to inspect for YouTube downloads")
    args = parser.parse_args()

    slug = slugify(args.name)
    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="tp-clone-") as tmp_str:
        tmp_dir = Path(tmp_str)
        print(f"[clone_format] Loading source: {args.source}")
        media_path, sub_path, meta = fetch_source(args.source, tmp_dir, args.max_duration)
        if media_path is not None:
            print(f"[clone_format] Probing media: {media_path.name}")
            media = probe_media(media_path)
            print(f"[clone_format] Detecting cuts ({media['duration_sec']}s)...")
            cuts = detect_cuts(media_path, media["duration_sec"])
            print(f"[clone_format] Sampling color palette...")
            palette = extract_palette(media_path, media["duration_sec"])
            print(f"[clone_format] Measuring audio cadence...")
            audio = analyze_audio_rhythm(media_path, media["duration_sec"], media["has_audio"])
            wpm_info = extract_wpm_from_subs(sub_path, media["duration_sec"])
            audio.update(wpm_info)
        else:
            # Fallback mode: build palette from public YouTube thumbnail + WPM from captions
            is_short = "/shorts/" in args.source.lower()
            hint_w = int(meta.get("hint_width") or (1080 if is_short else 1280))
            hint_h = int(meta.get("hint_height") or (1920 if is_short else 720))
            hint_dur = float(meta.get("hint_duration") or (45.0 if is_short else float(args.max_duration)))
            media = {
                "duration_sec": round(hint_dur, 2),
                "width": hint_w,
                "height": hint_h,
                "fps": round(float(meta.get("hint_fps") or 30.0), 2),
                "aspect_ratio": "9:16" if hint_h > hint_w else "16:9",
                "has_audio": False,
            }
            cuts = {
                "cut_count": 0,
                "shot_count": 1,
                "avg_shot_sec": 3.2 if is_short else 4.2,
                "median_shot_sec": 3.0 if is_short else 4.0,
                "min_shot_sec": 2.0,
                "max_shot_sec": 6.0,
                "hook_cuts_first_10s": 3 if is_short else 2,
                "cuts_per_minute": 18.0 if is_short else 14.0,
                "pacing": "fast",
                "sample_cut_timestamps": [],
                "estimated": True,
            }
            thumb_path = meta.get("thumbnail_path")
            if isinstance(thumb_path, Path) and thumb_path.exists():
                print("[clone_format] Sampling color palette from YouTube thumbnail...")
                palette = extract_palette_from_image(thumb_path)
            else:
                palette = {
                    "mode": "light",
                    "bg": "#FAF8F3",
                    "surface": "#EFECE2",
                    "text": "#1D2126",
                    "muted": "#5C636E",
                    "accent": "#E04832",
                    "accent2": "#2A7B6F",
                    "avg_brightness": 0.9,
                }
            audio = analyze_audio_rhythm(Path("."), 0.0, False)
            wpm_info = extract_wpm_from_subs(sub_path, max(1.0, hint_dur))
            audio.update(wpm_info)

        visual_engine = infer_visual_engine(palette, cuts)
        theme = {
            "name": f"{slug}-palette",
            "mode": palette["mode"],
            "bg": palette["bg"],
            "surface": palette["surface"],
            "text": palette["text"],
            "muted": palette["muted"],
            "accent": palette["accent"],
            "accent2": palette["accent2"],
            "font_style": "hand" if visual_engine in ("stickman", "whiteboard") else "clean",
            "visual_style": (
                "whiteboard"
                if visual_engine == "whiteboard"
                else "stickman_minimal"
                if visual_engine == "stickman"
                else "kinetic_clean"
                if visual_engine == "kinetic"
                else "tech_dark"
            ),
        }

        blueprint = {
            "id": slug,
            "name": args.name.strip(),
            "analysis_mode": meta.get("analysis_mode", "full_video"),
            "source_url": meta.get("source_url", ""),
            "source_title": meta.get("source_title", ""),
            "visual_engine": visual_engine,
            "theme": theme,
            "media": media,
            "pacing": cuts,
            "audio": audio,
        }
        if meta.get("fallback_reason"):
            blueprint["note"] = (
                "YouTube blocked video download from the cloud runner without cookies, so colors "
                "came from the public thumbnail and pacing uses crisp fast-explainer defaults. "
                "Use a Google Drive/Dropbox/direct MP4 link for exact frame-by-frame cut detection."
            )

        json_path = out_dir / f"{slug}.json"
        md_path = out_dir / f"{slug}.prompt.md"
        json_path.write_text(json.dumps(blueprint, indent=2) + "\n", encoding="utf-8")
        md_path.write_text(render_prompt_markdown(blueprint), encoding="utf-8")

        print(
            f"[clone_format] Saved {json_path.name} & {md_path.name} "
            f"(analysis={blueprint['analysis_mode']}, engine={visual_engine}, mode={theme['mode']}, "
            f"pacing={cuts['pacing']}, avg_shot={cuts['avg_shot_sec']}s, cuts={cuts['cut_count']})"
        )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"[clone_format] ERROR: {exc}", file=sys.stderr)
        raise SystemExit(1)
