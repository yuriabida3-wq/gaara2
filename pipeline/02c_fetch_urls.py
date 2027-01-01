#!/usr/bin/env python3
"""
TechPulse Studio — Pipeline 02c: External Video URL Fetcher (Bypasses 25MB GitHub Upload Cap)
Downloads clips from Google Drive, Dropbox, GitHub Releases, direct MP4/MOV/WebM URLs,
or YouTube into episodes/<id>/assets/sources/ right before scene detection & EDL slicing.
"""
from __future__ import annotations

import re
import sys
import urllib.request
from pathlib import Path

_PIPELINE_DIR = str(Path(__file__).resolve().parent)
if _PIPELINE_DIR not in sys.path:
    sys.path.insert(0, _PIPELINE_DIR)

from yt_helper import download_youtube_video, is_youtube_url, normalize_url  # noqa: E402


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

        if is_youtube_url(url):
            res = download_youtube_video(
                url,
                str(src_dir / f"external_{idx}.%(ext)s"),
                dest_dir=src_dir,
                format_selector="bv*[height<=1080][ext=mp4]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]/b",
                max_filesize="150M",
                with_subs=False,
                print_json=False,
                timeout=210,
            )
            dl_path = res.get("mp4_path")
            if res.get("ok") and dl_path and dl_path.exists():
                if dl_path != out_file:
                    out_file.unlink(missing_ok=True)
                    dl_path.rename(out_file)
                print(
                    f"[fetch] Downloaded YouTube clip ({res.get('strategy')}) -> "
                    f"{out_file.name} ({out_file.stat().st_size // 1024} KB)"
                )
            else:
                print(
                    f"[fetch] WARN skipped YouTube clip ({raw_url}): {res.get('error')}. "
                    f"Continuing render without it (direct MP4 / Google Drive / Dropbox links bypass YouTube checks)."
                )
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
