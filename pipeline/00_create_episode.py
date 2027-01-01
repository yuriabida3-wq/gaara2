#!/usr/bin/env python3
"""
TechPulse Studio — Pipeline 00: Standalone Episode Generator (Zero AI Studio Needed)
Generates a validated episodes/<episode_id>/episode.json using GEMINI_API_KEY
from a topic, research notes, and optional source/YouTube URLs.
"""
import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")
    return s[:48] or "new-episode"


def call_gemini(prompt: str, api_key: str, model: str) -> dict:
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}"
        f":generateContent?key={api_key}"
    )
    payload = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.4,
        },
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Gemini HTTP {e.code}: {body[:300]}") from e

    text = (
        data.get("candidates", [{}])[0]
        .get("content", {})
        .get("parts", [{}])[0]
        .get("text", "")
    )
    if not text:
        raise RuntimeError("Empty Gemini response")
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip()).strip()
    return json.loads(cleaned)


def main():
    parser = argparse.ArgumentParser(description="Create episode.json via Gemini API")
    parser.add_argument("--episode-id", required=True)
    parser.add_argument("--topic", required=True)
    parser.add_argument("--format", default="long", choices=["long", "short"])
    parser.add_argument("--accent", default="cyan", choices=["cyan", "red", "amber", "violet"])
    parser.add_argument("--signature-test", default="The Real-World Cost-Per-Task Test")
    parser.add_argument("--notes", default="")
    parser.add_argument("--source-urls", default="")
    parser.add_argument("--out", default="")
    args = parser.parse_args()

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise SystemExit("ERROR: GEMINI_API_KEY environment secret is missing.")

    ep_id = slugify(args.episode_id)
    out_path = Path(args.out) if args.out else (ROOT / "episodes" / ep_id / "episode.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    (out_path.parent / "assets" / "sources").mkdir(parents=True, exist_ok=True)

    system_guide = (ROOT / "prompts" / "SCRIPT_TO_JSON.md").read_text(encoding="utf-8")
    urls = [u.strip() for u in re.split(r"[\s,]+", args.source_urls or "") if u.strip().startswith("http")]

    prompt = (
        f"{system_guide}\n\n"
        f"CRITICAL REQUIREMENTS:\n"
        f"- Output strictly valid JSON for an Episode object.\n"
        f"- id and slug MUST both be exactly: {ep_id}\n"
        f"- format: {args.format}, accent: {args.accent}, backdrop_theme: auto, style_blueprint: ai_grid_farzad, voice_mode: hybrid_intro_outro\n"
        f"- signature_test: {args.signature_test}\n"
        f"- is_demo: false\n"
        f"- Include >= 8 varied scenes (never repeat same type twice in a row), include chapter_bumper (without 3D), include >= 3 scenes with export_short: true.\n"
        f"- Include >= 1 data.caveat, a strong creator_pov, packaging (title_options, thumbnail_text <= 4 words, description, tags, ai_disclosure_note), community_prompt, and real sources[] entries citing the supplied URLs.\n"
        f"- For every non-bumper scene, set a concise 2-3 word visual broll_query.\n\n"
        f"TOPIC: {args.topic}\n"
        f"SOURCE URLS: {', '.join(urls) if urls else 'None provided (cite verifiable public URLs matching topic)'}\n"
        f"NOTES:\n{args.notes or args.topic}\n"
    )

    episode = None
    last_err = None
    for model in ("gemini-3.8-flash", "gemini-3.5-flash-lite"):
        try:
            episode = call_gemini(prompt, api_key, model)
            break
        except Exception as exc:
            last_err = exc
            print(f"[00_create] Model {model} retry: {exc}", file=sys.stderr)

    if not episode:
        raise SystemExit(f"Failed generating episode JSON: {last_err}")

    episode["id"] = ep_id
    episode["slug"] = ep_id
    episode.setdefault("format", args.format)
    episode.setdefault("accent", args.accent)
    episode.setdefault("backdrop_theme", "auto")
    episode.setdefault("is_demo", False)

    out_path.write_text(json.dumps(episode, indent=2) + "\n", encoding="utf-8")
    print(f"[00_create] Wrote {out_path} ({len(episode.get('scenes', []))} scenes)")


if __name__ == "__main__":
    main()
