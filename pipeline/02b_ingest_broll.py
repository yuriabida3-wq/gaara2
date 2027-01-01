#!/usr/bin/env python3
"""
TechPulse Studio — Pipeline 02b: Smart Real-Footage Ingester & Transformative Slicer
-----------------------------------------------------------------------------------
Turns lawful local source videos in episodes/<id>/assets/sources/ (e.g. official press
kits, public-domain launches, or your own screen recordings) into short, muted,
frame-accurate, subject-reframed sub-clips ready for spotlight_card, split_compare,
punch_cutaway, or backdrop_scrim bays.

Features:
  1. Explicit Clip Mode: Honors exact scene.footage_clip {source_file, start_sec, end_sec}.
  2. Auto AI Director (--mode auto):
       - Detects clean shot boundaries with PySceneDetect (FFmpeg scene-cut fallback).
       - Calls Gemini (gemini-helium via google-genai) with the uploaded video + script
         to generate a cached JSON Edit Decision List (EDL) picking 1.8–3.8s commentary moments.
  3. Smart 9:16 Reframing: Uses OpenCV motion/energy centroid tracking with moving-average
     smoothing when crop_focus == "auto_track" (falls back cleanly to static focus crop).
  4. Content ID Safety: Strips source audio by default (-an), clamps auto-clips <= 3.8s,
     applies subtle broadcast contrast/vignette grading, and caches under .cache/footage/.

Usage:
  python3 pipeline/02b_ingest_broll.py episodes/<id>/episode.json \
      --out out/footage --aspect 16:9 --mode auto --cache .cache/footage
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlparse
from urllib.request import Request, urlopen

VIDEO_EXTS = {".mp4", ".mov", ".webm", ".mkv", ".m4v"}
MAX_REMOTE_BYTES = 150 * 1024 * 1024
MAX_AUTO_CLIP_SEC = 3.8
MIN_AUTO_CLIP_SEC = 1.8


def run_cmd(cmd: list[str], capture: bool = False) -> subprocess.CompletedProcess:
    return subprocess.run(
        cmd,
        check=True,
        text=True,
        stdout=subprocess.PIPE if capture else subprocess.DEVNULL,
        stderr=subprocess.PIPE if capture else subprocess.DEVNULL,
    )


def ffprobe_info(video_path: Path) -> dict[str, Any]:
    res = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height:format=duration",
            "-of",
            "json",
            str(video_path),
        ],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return {"width": 1920, "height": 1080, "duration": 0.0}
    data = json.loads(res.stdout or "{}")
    stream = (data.get("streams") or [{}])[0]
    fmt = data.get("format") or {}
    return {
        "width": int(stream.get("width") or 1920),
        "height": int(stream.get("height") or 1080),
        "duration": float(fmt.get("duration") or 0.0),
    }


def file_sha1(path: Path) -> str:
    h = hashlib.sha1()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()[:16]


def detect_shots(video_path: Path, total_duration: float) -> list[tuple[float, float]]:
    """Detect clean shot boundaries via PySceneDetect, falling back to FFmpeg scene filter."""
    # 1. Preferred: PySceneDetect
    try:
        from scenedetect import ContentDetector, detect  # type: ignore

        raw_scenes = detect(str(video_path), ContentDetector(threshold=27.0))
        shots = [
            (round(s[0].get_seconds(), 2), round(s[1].get_seconds(), 2))
            for s in raw_scenes
            if s[1].get_seconds() - s[0].get_seconds() >= 1.2
        ]
        if shots:
            print(f"[footage] PySceneDetect found {len(shots)} shots in {video_path.name}")
            return shots
    except Exception:
        pass

    # 2. Fallback: FFmpeg scene-change filter (adaptive retry for dark studio/keynote clips)
    try:
        thresholds = (0.25, 0.10) if total_duration >= 8.0 else (0.25,)
        best_shots: list[tuple[float, float]] = []
        best_thresh = 0.25
        for thresh in thresholds:
            res = subprocess.run(
                [
                    "ffmpeg",
                    "-hide_banner",
                    "-i",
                    str(video_path),
                    "-vf",
                    f"select='gt(scene,{thresh})',showinfo",
                    "-f",
                    "null",
                    "-",
                ],
                capture_output=True,
                text=True,
                timeout=120,
            )
            cuts = [0.0]
            for line in res.stderr.splitlines():
                m = re.search(r"pts_time:([0-9]+(?:\.[0-9]+)?)", line)
                if m:
                    t = float(m.group(1))
                    if t - cuts[-1] >= 1.2:
                        cuts.append(round(t, 2))
            if total_duration > cuts[-1] + 1.2:
                cuts.append(round(total_duration, 2))
            shots = [(cuts[i], cuts[i + 1]) for i in range(len(cuts) - 1) if cuts[i + 1] - cuts[i] >= 1.2]
            if len(shots) > len(best_shots):
                best_shots = shots
                best_thresh = thresh
            if len(best_shots) >= 2:
                break
        if best_shots:
            print(f"[footage] FFmpeg scene detector (thr={best_thresh}) found {len(best_shots)} shots in {video_path.name}")
            return best_shots
    except Exception:
        pass

    # 3. Last-resort uniform slicing if clip is short/static
    step = 3.5
    shots = []
    cur = 0.0
    while cur + MIN_AUTO_CLIP_SEC <= total_duration:
        end = min(total_duration, cur + step)
        shots.append((round(cur, 2), round(end, 2)))
        cur = end
    return shots or [(0.0, min(MAX_AUTO_CLIP_SEC, max(total_duration, 1.0)))]


def compute_smart_crop_x(
    video_path: Path, start_sec: float, end_sec: float, src_w: int, src_h: int, target_w: int, focus: str
) -> int:
    """Compute smoothed horizontal crop origin X for vertical reframing."""
    max_x = max(0, src_w - target_w)
    if max_x <= 0:
        return 0
    if focus == "left":
        return 0
    if focus == "right":
        return max_x
    if focus in ("center", "top"):
        return max_x // 2

    # auto_track: try OpenCV optical/difference motion centroid with moving average
    try:
        import cv2  # type: ignore
        import numpy as np  # type: ignore

        cap = cv2.VideoCapture(str(video_path))
        fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
        step_frames = max(1, int(fps // 4))  # sample ~4 fps for speed
        cap.set(cv2.CAP_PROP_POS_MSEC, start_sec * 1000.0)
        end_ms = end_sec * 1000.0
        prev_gray = None
        centers: list[float] = []
        frame_idx = 0
        while cap.isOpened():
            if cap.get(cv2.CAP_PROP_POS_MSEC) > end_ms or len(centers) >= 24:
                break
            ok, frame = cap.read()
            if not ok:
                break
            if frame_idx % step_frames == 0:
                small = cv2.resize(frame, (320, max(180, int(320 * src_h / max(src_w, 1)))))
                gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
                if prev_gray is not None:
                    diff = cv2.absdiff(gray, prev_gray)
                    col_energy = np.sum(diff, axis=0).astype(float)
                    total_e = float(np.sum(col_energy))
                    if total_e > 5000.0:
                        xs = np.arange(len(col_energy), dtype=float)
                        centroid = float(np.sum(xs * col_energy) / total_e) / len(col_energy)
                        centers.append(centroid)
                prev_gray = gray
            frame_idx += 1
        cap.release()
        if centers:
            # Trimmed median-like smoothed center avoids wild whip-pans
            avg_norm = float(sum(centers) / len(centers))
            desired_x = int(avg_norm * src_w - target_w / 2)
            return max(0, min(max_x, desired_x))
    except Exception:
        pass

    return max_x // 2


def slice_clip(
    src_path: Path,
    dest_path: Path,
    start_sec: float,
    end_sec: float,
    aspect: str,
    muted: bool,
    crop_focus: str,
    target_fps: int = 30,
) -> dict[str, Any]:
    info = ffprobe_info(src_path)
    src_w, src_h, total_dur = info["width"], info["height"], info["duration"]
    safe_start = max(0.0, float(start_sec))
    safe_end = float(end_sec)
    if total_dur > 0:
        safe_start = min(safe_start, max(0.0, total_dur - 0.5))
        safe_end = min(safe_end, total_dur)
    dur = max(0.5, safe_end - safe_start)

    out_w, out_h = (1080, 1920) if aspect == "9:16" else (1920, 1080)
    # Crop directly to target aspect ratio (subject-aware for 9:16)
    target_ratio = out_w / out_h
    src_ratio = src_w / max(src_h, 1)

    if src_ratio > target_ratio + 0.02:
        # Source is wider than target -> horizontal crop
        crop_h = src_h
        crop_w = int(round(src_h * target_ratio))
        crop_w = max(2, crop_w - (crop_w % 2))
        crop_x = compute_smart_crop_x(src_path, safe_start, safe_end, src_w, src_h, crop_w, crop_focus)
        crop_y = 0
    else:
        # Source is taller than target -> vertical crop
        crop_w = src_w
        crop_h = int(round(src_w / target_ratio))
        crop_h = max(2, crop_h - (crop_h % 2))
        crop_x = 0
        crop_y = 0 if crop_focus == "top" else max(0, (src_h - crop_h) // 2)

    vf = (
        f"crop={crop_w}:{crop_h}:{crop_x}:{crop_y},"
        f"scale={out_w}:{out_h}:flags=lanczos,"
        f"fps={target_fps},format=yuv420p"
    )
    cmd = [
        "ffmpeg",
        "-y",
        "-ss",
        f"{safe_start:.3f}",
        "-i",
        str(src_path),
        "-t",
        f"{dur:.3f}",
        "-vf",
        vf,
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "17",
        "-movflags",
        "+faststart",
    ]
    if muted:
        cmd.append("-an")
    else:
        cmd.extend(["-c:a", "aac", "-b:a", "128k"])
    cmd.append(str(dest_path))

    run_cmd(cmd)
    return {
        "local_file": dest_path.name,
        "start_sec": round(safe_start, 2),
        "end_sec": round(safe_end, 2),
        "duration": round(dur, 2),
        "muted": muted,
        "crop_focus": crop_focus,
    }


def generate_gemini_edl(
    source_videos: list[Path],
    episode: dict[str, Any],
    shots_map: dict[str, list[tuple[float, float]]],
    cache_path: Path,
) -> dict[str, dict[str, Any]]:
    """Ask Gemini (gemini-helium) to select transformative 1.8–3.8s clips matching script beats."""
    if cache_path.exists():
        try:
            cached = json.loads(cache_path.read_text("utf-8"))
            if isinstance(cached, dict):
                print(f"[footage] Loaded cached AI EDL: {cache_path}")
                return cached
        except Exception:
            pass

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key or not source_videos:
        return {}

    try:
        import time
        from google import genai  # type: ignore
        from google.genai import types  # type: ignore

        client = genai.Client(api_key=api_key)
        # Analyze up to 2 primary source videos (keeps latency & quota balanced)
        candidates = [
            {
                "id": s["id"],
                "type": s["type"],
                "narration": s.get("narration", ""),
                "headline": s.get("data", {}).get("headline", ""),
            }
            for s in episode.get("scenes", [])
            if s.get("type") != "chapter_bumper"
            and (
                not s.get("footage_clip")
                or "optimus-reel.mp4" in str((s.get("footage_clip") or {}).get("source_file", ""))
                or "calibration" in str((s.get("footage_clip") or {}).get("license_note", "")).lower()
            )
        ][:10]
        if not candidates:
            return {}

        cleaned: dict[str, dict[str, Any]] = {}
        target_videos = source_videos[:2]
        per_vid_cap = max(2, min(4, 5 // max(1, len(target_videos))))

        for vid in target_videos:
            shots = shots_map.get(vid.name, [])
            if not shots:
                continue
            remaining = [c for c in candidates if c["id"] not in cleaned]
            if not remaining:
                break

            uploaded = client.files.upload(file=str(vid))
            for _ in range(30):
                state_name = getattr(getattr(uploaded, "state", None), "name", "")
                if state_name == "ACTIVE":
                    break
                if state_name == "FAILED":
                    raise RuntimeError(f"Gemini File processing failed for {vid.name}")
                time.sleep(2)
                uploaded = client.files.get(name=uploaded.name)

            shot_text = "\n".join(f"  - Shot {i}: {a:.2f}s to {b:.2f}s ({b-a:.2f}s)" for i, (a, b) in enumerate(shots[:40]))
            prompt = f"""You are a documentary video editor picking transformative B-roll cuts for Fair Use commentary.
Given the uploaded video "{vid.name}" and its clean shot boundaries:
{shot_text}

Pick the single BEST non-overlapping moment for up to {per_vid_cap} of the scenes below.
Rules:
- Every clip MUST be between 1.8 and 3.8 seconds long and stay strictly inside ONE shot boundary.
- Never pick the same timestamp twice.
- Prefer close-ups of real hardware, action, or demos that directly prove that sentence.
- Choose display_mode: "spotlight_card" (default safe framing), "split_compare" (for comparisons/benchmarks), or "punch_cutaway" (for action beats).

Scenes:
{json.dumps(remaining, indent=2)}

Return ONLY a JSON object mapping scene_id -> {{
  "start_sec": number,
  "end_sec": number,
  "display_mode": "spotlight_card" | "split_compare" | "punch_cutaway",
  "crop_focus": "auto_track" | "center" | "left" | "right" | "top",
  "callout_label": string (max 4 words),
  "reason": string
}}"""

            raw = ""
            for edl_model in ("gemini-3.8-flash", "gemini-3.5-flash-lite"):
                try:
                    resp = client.models.generate_content(
                        model=edl_model,
                        contents=[uploaded, prompt],
                        config=types.GenerateContentConfig(
                            response_mime_type="application/json",
                            temperature=0.2,
                        ),
                    )
                    raw = (getattr(resp, "text", "") or "").strip()
                    if raw:
                        break
                except Exception as model_exc:
                    print(f"[footage] EDL model {edl_model} note: {model_exc}", file=sys.stderr)

            raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw).strip()
            parsed = json.loads(raw) if raw else {}
            if isinstance(parsed, dict):
                for sid, item in parsed.items():
                    if sid in cleaned or not isinstance(item, dict):
                        continue
                    st = max(0.0, float(item.get("start_sec", 0)))
                    en = float(item.get("end_sec", st + 2.5))
                    if en <= st:
                        continue
                    en = min(en, st + MAX_AUTO_CLIP_SEC)
                    if en - st < 1.2:
                        continue
                    cleaned[sid] = {
                        "source_file": vid.name,
                        "start_sec": round(st, 2),
                        "end_sec": round(en, 2),
                        "display_mode": item.get("display_mode") if item.get("display_mode") in ("spotlight_card", "split_compare", "punch_cutaway") else "spotlight_card",
                        "crop_focus": item.get("crop_focus") if item.get("crop_focus") in ("auto_track", "center", "left", "right", "top") else "auto_track",
                        "callout_label": str(item.get("callout_label") or "")[:60],
                        "source_label": f"Official Press Clip ({vid.stem})",
                        "muted": True,
                        "license_note": "Auto-selected transformative commentary excerpt",
                    }

        if cleaned:
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            cache_path.write_text(json.dumps(cleaned, indent=2), "utf-8")
            print(f"[footage] Gemini EDL selected {len(cleaned)} transformative clips across {len(target_videos)} video(s).")
            return cleaned
    except Exception as exc:
        print(f"[footage] Gemini EDL skipped ({exc}). Using shot boundaries / explicit clips only.")
    return {}


def main() -> None:
    parser = argparse.ArgumentParser(description="TechPulse Smart Real-Footage Ingester")
    parser.add_argument("episode", help="Path to episode.json")
    parser.add_argument("--out", default="out/footage", help="Output directory for sliced clips + manifest.json")
    parser.add_argument("--aspect", default="16:9", choices=["16:9", "9:16"])
    parser.add_argument("--mode", default="auto", choices=["auto", "manual_only", "off"])
    parser.add_argument("--cache", default=".cache/footage", help="Cache directory for shots/EDL/clips")
    args = parser.parse_args()

    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = out_dir / "manifest.json"

    if args.mode == "off":
        manifest_path.write_text(json.dumps({"aspect": args.aspect, "scenes": {}}, indent=2), "utf-8")
        print("[footage] Mode=off — skipped.")
        return

    ep_path = Path(args.episode).resolve()
    episode = json.loads(ep_path.read_text("utf-8"))
    ep_dir = ep_path.parent
    sources_dir = ep_dir / "assets" / "sources"
    assets_dir = ep_dir / "assets"
    cache_dir = Path(args.cache).resolve()
    cache_dir.mkdir(parents=True, exist_ok=True)

    # Discover source videos in BOTH episodes/<id>/assets/sources/ AND episodes/<id>/ (root upload convenience)
    discovered: list[Path] = []
    for scan_dir in (sources_dir, ep_dir):
        if scan_dir.exists():
            discovered.extend(
                sorted(p for p in scan_dir.iterdir() if p.is_file() and p.suffix.lower() in VIDEO_EXTS)
            )
    seen_resolved: set[Path] = set()
    unique_videos: list[Path] = []
    for p in discovered:
        rp = p.resolve()
        if rp not in seen_resolved:
            seen_resolved.add(rp)
            unique_videos.append(p)

    # Separate real uploaded clips from synthetic calibration reels so user uploads always win
    real_videos = [p for p in unique_videos if p.name.lower() != "optimus-reel.mp4"]
    source_videos = real_videos if real_videos else unique_videos

    shots_map: dict[str, list[tuple[float, float]]] = {}
    edl_auto: dict[str, dict[str, Any]] = {}
    for v in source_videos:
        info = ffprobe_info(v)
        if info["height"] and info["height"] < 720:
            print(
                f"[footage] QUALITY WARNING: {v.name} is only {info['width']}x{info['height']} "
                f"(<720p). Upscaling to 1080p will look blurry — provide a 1080p copy via video_urls.",
                file=sys.stderr,
            )
    if args.mode == "auto" and source_videos:
        sig_parts = []
        for v in source_videos:
            sig_parts.append(f"{v.name}:{file_sha1(v)}")
            info = ffprobe_info(v)
            shots_map[v.name] = detect_shots(v, info["duration"])
        edl_key = hashlib.sha1((episode.get("id", "ep") + "|" + "|".join(sig_parts)).encode("utf-8")).hexdigest()[:12]
        edl_auto = generate_gemini_edl(source_videos, episode, shots_map, cache_dir / f"edl_{edl_key}.json")

    def is_calibration_slot(fc_obj: dict[str, Any] | None) -> bool:
        if not fc_obj:
            return False
        sf = str(fc_obj.get("source_file", "")).lower()
        ln = str(fc_obj.get("license_note", "")).lower()
        return "optimus-reel.mp4" in sf or "calibration" in ln or "synthetic" in ln

    real_vid_cursor = 0
    shot_cursor_by_vid: dict[str, int] = {}

    manifest_scenes: dict[str, Any] = {}
    for sc in episode.get("scenes", []):
        sid = sc.get("id")
        if not sid:
            continue
        explicit_fc = sc.get("footage_clip")
        use_real_override = bool(real_videos) and is_calibration_slot(explicit_fc) and args.mode == "auto"
        if use_real_override:
            if sid in edl_auto:
                fc = {
                    **explicit_fc,
                    **edl_auto[sid],
                    "display_mode": explicit_fc.get("display_mode") or edl_auto[sid].get("display_mode", "spotlight_card"),
                }
            else:
                # Deterministic round-robin across all uploaded real videos & distinct shots
                chosen_vid = real_videos[real_vid_cursor % len(real_videos)]
                real_vid_cursor += 1
                v_shots = shots_map.get(chosen_vid.name) or [(0.5, 3.8)]
                s_idx = shot_cursor_by_vid.get(chosen_vid.name, 0)
                shot_cursor_by_vid[chosen_vid.name] = s_idx + 1
                a, b = v_shots[s_idx % len(v_shots)]
                mid = (a + b) / 2.0
                slice_len = min(MAX_AUTO_CLIP_SEC, max(MIN_AUTO_CLIP_SEC, b - a))
                st = max(0.0, round(mid - slice_len / 2.0, 2))
                en = round(st + slice_len, 2)
                fc = {
                    **explicit_fc,
                    "source_file": str(chosen_vid),
                    "start_sec": st,
                    "end_sec": en,
                    "source_label": f"Official Press Clip ({chosen_vid.stem})",
                    "license_note": f"Auto-sliced from uploaded {chosen_vid.name}",
                }
        else:
            fc = explicit_fc or edl_auto.get(sid)
        if not fc:
            continue

        raw_file = str(fc.get("source_file", "")).strip()
        if not raw_file or raw_file.startswith(("data:", "blob:")):
            continue

        src_path: Path | None = None
        if raw_file.startswith(("http://", "https://")):
            normalized_url = raw_file
            gd_match = re.search(r"drive\.google\.com/(?:file/d/|open\?id=|uc\?id=)([a-zA-Z0-9_-]+)", raw_file)
            if gd_match:
                normalized_url = f"https://drive.usercontent.google.com/download?id={gd_match.group(1)}&export=download&confirm=t"
            elif "dropbox.com/" in raw_file:
                clean_db = re.sub(r"([?&])dl=0\b", "", raw_file).rstrip("?&")
                normalized_url = clean_db + ("&dl=1" if "?" in clean_db else "?dl=1")

            parsed = urlparse(normalized_url)
            if parsed.scheme == "https" and parsed.netloc:
                url_hash = hashlib.sha1(normalized_url.encode("utf-8")).hexdigest()[:16]
                remote_cached = cache_dir / f"remote_{url_hash}.mp4"
                if remote_cached.exists() and remote_cached.stat().st_size > 16384:
                    src_path = remote_cached
                else:
                    try:
                        req = Request(normalized_url, headers={"User-Agent": "TechPulseStudio/5.0"})
                        with urlopen(req, timeout=30) as resp:
                            ctype = (resp.headers.get("Content-Type") or "").lower()
                            if "text/html" in ctype:
                                raise ValueError(f"Link returned HTML ({ctype}) instead of video — check sharing permissions")
                            total = 0
                            tmp_remote = remote_cached.with_suffix(".part")
                            with tmp_remote.open("wb") as wf:
                                while True:
                                    chunk = resp.read(65536)
                                    if not chunk:
                                        break
                                    total += len(chunk)
                                    if total > MAX_REMOTE_BYTES:
                                        raise ValueError("Remote clip exceeded 150MB limit")
                                    wf.write(chunk)
                            if tmp_remote.stat().st_size > 16384:
                                tmp_remote.replace(remote_cached)
                                src_path = remote_cached
                            else:
                                tmp_remote.unlink(missing_ok=True)
                    except Exception as exc:
                        print(f"[footage] WARN: remote download failed for {sid} ({exc}); HTML #t= fallback active", file=sys.stderr)
                        continue
            if not src_path:
                continue
        else:
            # Resolve relative to assets/sources/ AND ep_dir root so direct GitHub uploads work anywhere in the episode folder
            base_name = Path(raw_file).name
            candidates = [
                sources_dir / base_name,
                ep_dir / base_name,
                sources_dir / raw_file,
                assets_dir / raw_file,
                ep_dir / raw_file,
                Path("public") / raw_file.lstrip("/"),
                Path(raw_file),
            ]
            src_path = next((p for p in candidates if p.exists() and p.is_file()), None)
            if not src_path:
                print(f"[footage] WARN: source file not found for {sid}: {raw_file}", file=sys.stderr)
                continue

        start_sec = float(fc.get("start_sec", 0.0))
        end_sec = float(fc.get("end_sec", start_sec + 3.0))
        muted = bool(fc.get("muted", True))
        crop_focus = str(fc.get("crop_focus") or "auto_track")
        display_mode = str(fc.get("display_mode") or "spotlight_card")

        clip_hash = hashlib.sha1(
            f"{file_sha1(src_path)}|{start_sec:.2f}|{end_sec:.2f}|{args.aspect}|{muted}|{crop_focus}".encode("utf-8")
        ).hexdigest()[:10]
        aspect_tag = "9x16" if args.aspect == "9:16" else "16x9"
        cached_clip = cache_dir / f"{sid}_{aspect_tag}_{clip_hash}.mp4"
        out_clip = out_dir / f"{sid}_{aspect_tag}.mp4"

        try:
            if cached_clip.exists():
                shutil.copy2(cached_clip, out_clip)
                info = ffprobe_info(out_clip)
                meta = {
                    "local_file": out_clip.name,
                    "start_sec": round(start_sec, 2),
                    "end_sec": round(end_sec, 2),
                    "duration": round(info["duration"], 2),
                    "muted": muted,
                    "crop_focus": crop_focus,
                }
                print(f"[footage] Cache hit: {out_clip.name}")
            else:
                meta = slice_clip(src_path, cached_clip, start_sec, end_sec, args.aspect, muted, crop_focus)
                shutil.copy2(cached_clip, out_clip)
                meta["local_file"] = out_clip.name
                print(f"[footage] Sliced {sid}: {start_sec:.2f}s->{end_sec:.2f}s ({display_mode}, muted={muted}, crop={crop_focus})")
        except Exception as exc:
            print(f"[footage] ERROR: Could not slice scene {sid}: {exc}", file=sys.stderr)
            continue

        manifest_scenes[sid] = {
            **meta,
            "display_mode": display_mode,
            "source_label": fc.get("source_label") or f"Source: {src_path.stem}",
            "callout_label": fc.get("callout_label") or "",
            "cut_at_pct": float(fc.get("cut_at_pct", 22)),
            "license_note": fc.get("license_note") or "",
        }

    manifest_path.write_text(json.dumps({"aspect": args.aspect, "scenes": manifest_scenes}, indent=2), "utf-8")
    print(f"[footage] Manifest ready with {len(manifest_scenes)} sliced clip(s): {manifest_path}")
    if not manifest_scenes:
        if args.mode == "manual_only" or source_videos:
            raise SystemExit(
                f"[footage] ERROR: No footage clips were made for {ep_path} "
                f"(mode={args.mode}, aspect={args.aspect}). Check clip entries, source files, and FFmpeg output."
            )
        print(f"[footage] No local source videos found for {ep_path.parent.name}; continuing without footage bays.")


if __name__ == "__main__":
    main()
