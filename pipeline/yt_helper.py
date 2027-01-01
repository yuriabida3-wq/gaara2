#!/usr/bin/env python3
"""TechPulse Studio — Shared cookie-less YouTube download & fallback helpers.

Provides resilient multi-strategy yt-dlp invocations (JS runtime detection,
IPv4 forcing, player_client fallbacks, optional curl_cffi impersonation,
optional YT_COOKIES support) plus zero-auth public oEmbed/thumbnail helpers
for Format Cloner when datacenter IPs are challenged by YouTube.
"""

from __future__ import annotations

import base64
import json
import os
import re
import shutil
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

YT_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "music.youtube.com",
    "youtube-nocookie.com",
    "www.youtube-nocookie.com",
}


def is_youtube_url(raw: str) -> bool:
    try:
        parsed = urllib.parse.urlparse((raw or "").strip())
    except Exception:
        return False
    host = (parsed.hostname or "").lower()
    return host in YT_HOSTS


def extract_youtube_id(raw: str) -> str | None:
    try:
        parsed = urllib.parse.urlparse((raw or "").strip())
    except Exception:
        return None
    host = (parsed.hostname or "").lower()
    if host == "youtu.be":
        vid = parsed.path.strip("/").split("/")[0]
        return vid if re.fullmatch(r"[A-Za-z0-9_-]{11}", vid) else None
    if host in YT_HOSTS:
        qs = urllib.parse.parse_qs(parsed.query)
        if qs.get("v"):
            vid = qs["v"][0]
            if re.fullmatch(r"[A-Za-z0-9_-]{11}", vid):
                return vid
        m = re.search(r"/(?:shorts|embed|live|v)/([A-Za-z0-9_-]{11})", parsed.path)
        if m:
            return m.group(1)
    return None


def normalize_url(url: str) -> str:
    """Turn Google Drive / Dropbox share links into direct downloadable URLs."""
    m = re.search(r"drive\.google\.com/(?:file/d/|open\?id=|uc\?id=)([a-zA-Z0-9_-]+)", url)
    if m:
        return f"https://drive.usercontent.google.com/download?id={m.group(1)}&export=download&confirm=t"
    if "dropbox.com/" in url:
        clean = re.sub(r"([?&])dl=0\b", "", url).rstrip("?&")
        return clean + ("&dl=1" if "?" in clean else "?dl=1")
    return url


def write_optional_cookie_file(dest_dir: Path) -> Path | None:
    """Decode base64 or raw Netscape YT_COOKIES env var if provided."""
    raw = os.environ.get("YT_COOKIES", "").strip()
    if not raw:
        return None
    cookie_path = dest_dir / "yt_cookies.txt"
    content = raw
    try:
        decoded = base64.b64decode(raw, validate=False).decode("utf-8", errors="strict")
        if "Netscape" in decoded or "\t" in decoded:
            content = decoded
    except Exception:
        pass
    cookie_path.write_text(content, encoding="utf-8")
    return cookie_path


def detect_js_runtime_args() -> list[str]:
    """Pass available JS runtime (deno/node) so yt-dlp can solve YouTube JS challenges."""
    if shutil.which("deno"):
        return ["--js-runtimes", "deno"]
    if shutil.which("node"):
        return ["--js-runtimes", "node"]
    return []


def detect_impersonate_args() -> list[str]:
    """Use browser TLS impersonation only if this yt-dlp build supports it."""
    if not shutil.which("yt-dlp"):
        return []
    try:
        proc = subprocess.run(
            ["yt-dlp", "--list-impersonate-targets"],
            text=True,
            capture_output=True,
            timeout=10,
            check=False,
        )
        out = (proc.stdout or "") + "\n" + (proc.stderr or "")
        if proc.returncode == 0 and re.search(r"\bchrome\b", out, re.I) and "unavailable" not in out.lower():
            return ["--impersonate", "chrome"]
    except Exception:
        pass
    return []


def build_player_client_strategies() -> list[tuple[str, list[str]]]:
    """Ordered cookie-less player client fallback strategies for cloud/datacenter IPs."""
    return [
        ("default", []),
        ("android_vr+ios", ["--extractor-args", "youtube:player_client=android_vr,ios"]),
        ("tv_embedded+mweb", ["--extractor-args", "youtube:player_client=tv_embedded,mweb"]),
        ("web_safari+web", ["--extractor-args", "youtube:player_client=web_safari,web"]),
    ]


def download_youtube_video(
    url: str,
    out_template: str,
    *,
    dest_dir: Path,
    format_selector: str,
    max_filesize: str = "150M",
    max_duration: int | None = None,
    with_subs: bool = False,
    print_json: bool = False,
    timeout: int = 210,
) -> dict[str, Any]:
    """Try multiple cookie-less yt-dlp strategies until a video file is produced.

    Returns dict with keys: ok, strategy, mp4_path, sub_path, title, error, stderr_tail.
    """
    if not shutil.which("yt-dlp"):
        return {
            "ok": False,
            "strategy": "none",
            "mp4_path": None,
            "sub_path": None,
            "title": "",
            "error": "yt-dlp is not installed",
            "stderr_tail": "",
        }

    js_args = detect_js_runtime_args()
    imp_args = detect_impersonate_args()
    cookie_file: Path | None = None
    last_err = ""
    best_sub: Path | None = None
    found_title = ""

    # Remember existing files so we only pick newly written outputs
    before_files = {p.name for p in dest_dir.iterdir() if p.is_file()}

    try:
        cookie_file = write_optional_cookie_file(dest_dir)
        base_common = [
            "yt-dlp",
            "--no-playlist",
            "--no-warnings",
            "--force-ipv4",
            "--geo-bypass",
            "--retries",
            "2",
            "--fragment-retries",
            "2",
            "--socket-timeout",
            "20",
            "--max-filesize",
            max_filesize,
            "--merge-output-format",
            "mp4",
            "-f",
            format_selector,
            "-o",
            out_template,
        ]
        if js_args:
            base_common.extend(js_args)
        if cookie_file:
            base_common.extend(["--cookies", str(cookie_file)])
        if with_subs:
            base_common.extend(["--write-auto-sub", "--write-sub", "--sub-lang", "en.*,en", "--sub-format", "vtt"])
        if print_json:
            base_common.append("--print-json")

        # Try each client strategy; if max_duration is set, attempt sectioned download first,
        # then fall back to full download (bounded by max_filesize) on the first client that works.
        attempts: list[tuple[str, list[str]]] = []
        for name, extra in build_player_client_strategies():
            if max_duration and max_duration > 0:
                attempts.append((f"{name}:section", extra + ["--download-sections", f"*0-{int(max_duration)}"]))
            else:
                attempts.append((name, extra))
        if max_duration and max_duration > 0:
            # Section downloads sometimes break on HLS/DASH streams; add unsectioned fallbacks.
            attempts.append(("default:full", []))
            attempts.append(("android_vr+ios:full", ["--extractor-args", "youtube:player_client=android_vr,ios"]))
        if imp_args:
            attempts.append(("impersonate:chrome", imp_args))

        for strat_name, extra in attempts:
            cmd = base_common + extra + [url]
            try:
                proc = subprocess.run(cmd, text=True, capture_output=True, timeout=timeout, check=False)
            except subprocess.TimeoutExpired:
                last_err = f"{strat_name} timed out"
                continue

            # Capture any title & subtitle files even if media download partially failed
            if print_json and proc.stdout:
                for ln in proc.stdout.splitlines():
                    if ln.strip().startswith("{"):
                        try:
                            info = json.loads(ln)
                            if info.get("title") and not found_title:
                                found_title = str(info["title"])[:120]
                            break
                        except json.JSONDecodeError:
                            pass

            new_subs = sorted(
                p for p in dest_dir.iterdir()
                if p.is_file() and p.name not in before_files and p.suffix.lower() in (".vtt", ".srt") and p.stat().st_size > 20
            )
            if new_subs:
                best_sub = new_subs[0]

            new_videos = sorted(
                (
                    p for p in dest_dir.iterdir()
                    if p.is_file()
                    and p.name not in before_files
                    and p.suffix.lower() in (".mp4", ".mkv", ".webm", ".mov")
                    and p.stat().st_size > 16384
                ),
                key=lambda p: p.stat().st_size,
                reverse=True,
            )
            if proc.returncode == 0 and new_videos:
                return {
                    "ok": True,
                    "strategy": strat_name,
                    "mp4_path": new_videos[0],
                    "sub_path": best_sub,
                    "title": found_title,
                    "error": "",
                    "stderr_tail": "",
                }

            # Clean partial media leftovers (keep any valid subtitle file)
            for p in list(dest_dir.iterdir()):
                if (
                    p.is_file()
                    and p.name not in before_files
                    and p != cookie_file
                    and p.suffix.lower() not in (".vtt", ".srt")
                ):
                    p.unlink(missing_ok=True)
            last_err = (proc.stderr or proc.stdout or f"exit {proc.returncode}").strip()[-320:]
    finally:
        if cookie_file and cookie_file.exists():
            cookie_file.unlink(missing_ok=True)

    return {
        "ok": False,
        "strategy": "exhausted",
        "mp4_path": None,
        "sub_path": best_sub,
        "title": found_title,
        "error": f"YouTube download blocked across all cookie-less strategies: {last_err[:220]}",
        "stderr_tail": last_err,
    }


def fetch_youtube_subs_only(url: str, dest_dir: Path, timeout: int = 60) -> tuple[Path | None, dict[str, Any]]:
    """Try grabbing only metadata + captions (often succeeds even when video streams are blocked)."""
    if not shutil.which("yt-dlp"):
        return None, {}
    meta: dict[str, Any] = {}
    sub_path: Path | None = None
    cookie_file: Path | None = None
    js_args = detect_js_runtime_args()
    try:
        cookie_file = write_optional_cookie_file(dest_dir)
        for _, extra in build_player_client_strategies()[:3]:
            cmd = [
                "yt-dlp",
                "--no-playlist",
                "--no-warnings",
                "--force-ipv4",
                "--skip-download",
                "--write-auto-sub",
                "--write-sub",
                "--sub-lang",
                "en.*,en",
                "--sub-format",
                "vtt",
                "--print-json",
                "-o",
                str(dest_dir / "subs.%(ext)s"),
            ] + js_args + extra
            if cookie_file:
                cmd.extend(["--cookies", str(cookie_file)])
            cmd.append(url)
            try:
                proc = subprocess.run(cmd, text=True, capture_output=True, timeout=timeout, check=False)
            except subprocess.TimeoutExpired:
                continue
            for ln in (proc.stdout or "").splitlines():
                if ln.strip().startswith("{"):
                    try:
                        info = json.loads(ln)
                        meta = {
                            "title": str(info.get("title") or "")[:120],
                            "duration_sec": float(info.get("duration") or 0.0),
                            "width": int(info.get("width") or 0),
                            "height": int(info.get("height") or 0),
                            "fps": float(info.get("fps") or 30.0),
                        }
                        break
                    except (json.JSONDecodeError, ValueError, TypeError):
                        pass
            subs = sorted(p for p in dest_dir.glob("subs*.vtt") if p.stat().st_size > 20)
            if subs:
                sub_path = subs[0]
            if meta or sub_path:
                break
    finally:
        if cookie_file and cookie_file.exists():
            cookie_file.unlink(missing_ok=True)
    return sub_path, meta


def fetch_youtube_oembed(url: str, timeout: int = 15) -> dict[str, str]:
    """Fetch public YouTube oEmbed metadata (no cookies, not bot-challenged)."""
    endpoint = "https://www.youtube.com/oembed?url=" + urllib.parse.quote(url, safe="") + "&format=json"
    req = urllib.request.Request(endpoint, headers={"User-Agent": "TechPulseStudio/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="ignore"))
            return {
                "title": str(data.get("title") or "")[:120],
                "author_name": str(data.get("author_name") or "")[:80],
                "thumbnail_url": str(data.get("thumbnail_url") or ""),
            }
    except Exception:
        return {}


def download_youtube_thumbnail(video_id: str, dest_path: Path, timeout: int = 20) -> Path | None:
    """Download public YouTube CDN thumbnail for palette extraction fallback."""
    candidates = [
        f"https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg",
        f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
        f"https://i.ytimg.com/vi/{video_id}/mqdefault.jpg",
    ]
    for thumb_url in candidates:
        try:
            req = urllib.request.Request(thumb_url, headers={"User-Agent": "TechPulseStudio/5.0"})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = resp.read()
                if len(data) > 2048:
                    dest_path.write_bytes(data)
                    return dest_path
        except Exception:
            continue
    return None
