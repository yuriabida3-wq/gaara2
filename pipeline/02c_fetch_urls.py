#!/usr/bin/env python3
"""
TechPulse Studio — Pipeline 02c: External Video URL Fetcher (Bypasses 25MB GitHub Upload Cap)
Downloads clips from Google Drive, Dropbox, GitHub Releases, direct MP4/MOV/WebM URLs,
or YouTube into episodes/<id>/assets/sources/ right before scene detection & EDL slicing.
"""
from __future__ import annotations

import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path


def normalize_url(url: str) -> str:
    # Google Drive share links -> virus-scan-safe direct usercontent download
    m = re.search(r"drive\.google\.com/(?:file/d/|open\?id=|uc\?id=)([a-zA-Z0-9_-]+)", url)
    if m:
        return f"https://drive.usercontent.google.com/download?id={m.group(1)}&export=download&confirm=t"
    # Dropbox links -> force raw download
    if "dropbox.com/" in url:
        clean = re.sub(r"([?&])dl=0\b", "", url).rstrip("?&")
        return clean + ("&dl=1" if "?" in clean else "?dl=1")
    return url


def main() -> None:
    if len(sys.argv) < 3:
        print("Usage: python3 pipeline/02c_fetch_urls.py <sources_dir> <urls_string>")
        return

    src_dir = Path(sys.argv[1]).resolve()
    src_dir.mkdir(parents=True, exist_ok=True)
    urls = [u.strip() for u in re.split(r"[\s,]+", sys.argv[2]) if u.strip().startswith("http")]

    for idx, raw_url in enumerate(urls, 1):
        out_file = src_dir / f"external_{idx}.mp4"
        url = normalize_url(raw_url)

        if re.search(r"(youtube\.com|youtu\.be)", url, re.I):
            cmd = [
                "yt-dlp",
                "-f",
                "bv*[height<=1080][ext=mp4]/b[ext=mp4]/b",
                "--no-playlist",
                "--max-filesize",
                "150M",
                "-o",
                str(out_file),
                url,
            ]
            ck = None
            cookies = os.environ.get("YT_COOKIES", "").strip()
            try:
                if cookies:
                    import base64
                    import tempfile

                    tf = tempfile.NamedTemporaryFile(mode="w", suffix=".txt", delete=False, encoding="utf-8")
                    ck = Path(tf.name)
                    try:
                        decoded = base64.b64decode(cookies).decode("utf-8")
                        tf.write(decoded if "Netscape" in decoded else cookies)
                    except Exception:
                        tf.write(cookies)
                    tf.close()
                    cmd.extend(["--cookies", str(ck)])
                res = subprocess.run(cmd, capture_output=True, text=True, timeout=240)
            finally:
                if ck and ck.exists():
                    ck.unlink(missing_ok=True)
            if res.returncode == 0 and out_file.exists() and out_file.stat().st_size > 16384:
                print(f"[fetch] Downloaded YouTube clip -> {out_file.name} ({out_file.stat().st_size // 1024} KB)")
            else:
                out_file.unlink(missing_ok=True)
                print(f"[fetch] WARN YouTube blocked datacenter download ({raw_url}): {(res.stderr or '')[:160]}")
            continue

        try:
            max_bytes = 150 * 1024 * 1024
            req = urllib.request.Request(url, headers={"User-Agent": "TechPulseStudio/5.0"})
            total = 0
            with urllib.request.urlopen(req, timeout=90) as resp:
                ctype = (resp.headers.get("Content-Type") or "").lower()
                if "text/html" in ctype:
                    raise ValueError(f"Link returned web page ({ctype}) instead of a direct video file — make sure link is public/direct.")
                with out_file.open("wb") as wf:
                    while True:
                        chunk = resp.read(262144)
                        if not chunk:
                            break
                        total += len(chunk)
                        if total > max_bytes:
                            raise ValueError("Remote clip exceeded 150MB safety limit.")
                        wf.write(chunk)
            if out_file.exists() and out_file.stat().st_size > 16384:
                print(f"[fetch] Downloaded external clip -> {out_file.name} ({out_file.stat().st_size // 1024} KB)")
            else:
                out_file.unlink(missing_ok=True)
                print(f"[fetch] WARN downloaded file too small or empty for {raw_url}")
        except Exception as exc:
            out_file.unlink(missing_ok=True)
            print(f"[fetch] WARN failed direct download for {raw_url}: {exc}")


if __name__ == "__main__":
    main()
