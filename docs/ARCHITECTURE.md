# TechPulse Studio — Architecture & Decisions Guide

This document is the permanent technical brain for **TechPulse Studio**. It records the compute budget, YouTube policy constraints, audio/prosody design, pure-visual stickman engine, and cookie-less media hardening behind this repository. For a copy-paste prompt to hand the repo to another AI, see **`docs/AI_HANDOVER.md`**.

## Channel Focus
- Viral visual explainers & true stories (Chalkboard Slate, Warm Sketchbook Paper, Whiteboard)
- AI model experiments and real-world benchmarks
- Elon Musk, Tesla, and SpaceX engineering updates
- Daily breaking tech news with honest caveats and real evidence

## 1. Why GitHub Actions Replaced `termux-reel-studio`
- On an Android phone CPU, rendering **51.9 seconds** of video took **56 minutes** (~**11 hours** for a 10-minute video) and caused heavy overheating and battery wear.
- **Current architecture:** **GitHub Actions** parallel matrix runners (`ubuntu-latest`, Node 22, Python 3.12) + **HyperFrames** (plain HTML, CSS, GSAP, deterministic Canvas) + **FFmpeg** lossless concat (`-c copy`) + **one continuous `-14 LUFS` master audio mix** + **GitHub Releases** storage.
- Your phone only triggers workflows in the GitHub browser/app (or uploads `episode.json`) and downloads the finished MP4s straight from **Releases**.

## 2. Free-Tier Compute Budget Math
- **GitHub Free (private repo):** **2,000 Linux runner minutes/month** (no credit card required).
- **Public repo (like `yuriabida3-wq/gaara`):** **Unlimited free standard Linux runners** — keep all API keys strictly in GitHub Actions Secrets, never in source files.
- **Stickman / Chalkboard / Whiteboard** episodes skip stock B-roll downloads and render dramatically faster with zero paid API calls.

## 3. Storage Rule (Avoiding the 500 MB Trap)
- **GitHub Actions Artifacts** cap at **500 MB total** on the free plan — all intermediate audio, asset, and scene chunks use `retention-days: 1`.
- **GitHub Releases** allow up to **2 GiB per file** — final QA-passed `16:9` MP4s, auto-extracted `9:16` Shorts, and `youtube_meta.txt` are published to Releases. Re-running cleans up the previous release tag automatically.

## 4. YouTube Monetization & Policy Rules (Late 2026 / Early 2027)
- **"Inauthentic Content" compliance:** Generic, interchangeable slideshows risk demonetization. Every TechPulse episode uses:
  - Custom animated storytelling diagrams (`stickman.js`) OR real evidence screenshots / public-domain footage (`evidence_pan`, `hero_media`, `pipeline/03_assets.mjs`)
  - Varied scene layouts (never identical templates back-to-back)
  - Honest caveats/trade-offs (`data.caveat`) and verifiable URLs (`sources[]`)
  - Clear AI-content disclosure when using synthetic voice or realistic altered scenes
- **Dual-format output:** One `episode.json` produces **BOTH** `16:9` long-form (`1920x1080`) **AND** standalone `9:16` Shorts (`1080x1920`) for every scene tagged `export_short: true` (with optional `short_hook`).

## 5. Audio & Voice Stack (`v7-crisp-prosody`)
- **Revision tag:** `AUDIO_PIPELINE_REV = "v7-crisp-prosody"` (baked into SHA-256 disk cache keys so tuning changes invalidate stale audio automatically).
- **Default free offline voice:** **Kokoro-82M** ONNX (`kokoro-onnx` + `soundfile`, cached in `.cache/kokoro`). Per-episode voice set via `tts_voice` (e.g., `am_michael`, `af_heart`, `af_bella`, `am_puck`, `am_fenrir`).
- **Auto cascade (`tts_engine: auto`):** Gemini TTS (`gemini-3.8-flash-tts` → `lite`) when `GEMINI_API_KEY` is set → local Kokoro-82M → brisk **Edge-TTS (`>=7.4.3`, `+6%` base rate)**.
- **Per-scene emotional prosody (`infer_prosody`):**
  - Checks explicit `voice_style` keywords first (before `stickman_pose` so `shocked` hooks stay punchy):
    - `tense`: Kokoro `1.00`, Edge `-6% / -1Hz`
    - `warm`: Kokoro `1.04`, Edge `-2% / -1Hz`
    - `natural`: Kokoro `1.07`, Edge `+0% / +0Hz`
    - `excited`: Kokoro `1.12`, Edge `+4% / +2Hz`
- **Gender-matched Edge fallback:** `af_`/`bf_` → `AvaMultilingualNeural` / `AriaNeural`; `am_`/`bm_` → `AndrewMultilingualNeural` / `AndrewNeural`.
- **Dead-gap tightening & mastering:**
  - Mid-sentence silence tightening (`stop_periods=-1:stop_duration=0.52:stop_silence=0.18:stop_threshold=-45dB`).
  - Tight scene gaps: `0.14s` normal, `0.24s` question, `0.18s` hook_slam, `0.10s` chapter_bumper.
  - Warm vocal EQ (`highpass=75`, `180Hz +1.8dB`, `3200Hz +1.6dB`, `6800Hz -1.5dB`, `acompressor -18dB/2.4:1`).
  - Concatenated into **ONE continuous `voice_master.wav`**, mixed with micro-SFX (`impact`, `whoosh`, `riser`, `ping`) and ducked royalty-free music (`templates/music/bed.mp3` via `sidechaincompress`), normalized once to **`loudnorm=I=-14:TP=-1.5:LRA=11`**.
- **Word timestamps:** Native `WordBoundary` millisecond timings on Edge-TTS; optional `faster-whisper` (`enable_whisper: true`) for Gemini TTS; punctuation-weighted fallback for Kokoro/smoke renders.
- **Version guard:** `edge-tts>=7.4.3` is enforced (versions `<=7.2.8` failed with HTTP 403 in Oct 2026) along with a tiny/0-byte MP3 guard.

## 6. Visual Engines & Determinism Contract
- **Engine resolution (`pipeline/04_build_scene.mjs`):**
  - Honors `episode.visual_engine` whenever CLI `--visual-engine` is `'auto'` or unset.
  - Maps `theme.visual_style` in `['stickman_minimal', 'storybook', 'chalkboard', 'sketch', 'paper']` → **`stickman`**, `'whiteboard'` → **`whiteboard`**, `'kinetic_clean'` → **`kinetic`**, and everything else → **`cards`**.
  - Logs `Active renderer: STICKMAN (stickman.js bundled)` vs `CARDS` in GitHub Actions.
- **Pure-visual `templates/_core/stickman.js`:**
  - Drives **Chalkboard Slate**, **Warm Sketchbook Paper**, **Clean Whiteboard**, and **Clean Editorial Kinetic** presets with zero API calls.
  - Includes **13 custom animated `drawStoryDiagram` illustrations** (`plane_fly`, `window_square`, `window_round`, `water_tank`, `stress_compare`, `comet_crashes`, `red_paperclip`, `trade_chain_early`, `trade_chain_big`, `value_staircase`, `trade_scale`, `globe_hop`, `house_reveal`), **14 icons** (+ `bolt` fallback), **7 expressive poses**, curved limbs, frame-0 presence, speaking mouth motion, rounded chalkboard borders stopping cleanly above captions, and **active spoken-word caption highlighting** (`theme.accent2` + underline).
  - Linux runners download **`ComicNeue-Bold.ttf`** so `font_style: "hand"` looks hand-drawn everywhere.
- **Broadcast Dark `templates/_core/stage3d.js`:**
  - Seeded `mulberry32` PRNG, 120 BPM harmonic pulse rings, expanding sonar ring, scrolling horizon ticks, and optional real-footage / 3D bay.
- **GSAP `_clock` Determinism Fix (Critical):**
  - Every rendered frame must be a pure function of timeline time `t` — **no** `Math.random()`, **no** `Date.now()`, **no** infinite GSAP repeats.
  - Because `tl.seek(t)` and `tl.time(t)` default to `suppressEvents = true`, both `stickman` and `cards` timelines animate a **`_clock` property-setter proxy** (`tl.fromTo(_clock, { t: 0 }, { t: duration, duration, ease: 'none' }, 0)`) so every parallel seek deterministically redraws the canvas.

## 7. Cookie-Less Media, Footage & Format Cloner
- **`pipeline/yt_helper.py`:** Multi-strategy cookie-less `yt-dlp` helper (JS runtime detection, forced IPv4, `player_client` fallbacks, optional `curl_cffi` TLS impersonation, optional `YT_COOKIES` if ever provided, plus public oEmbed/thumbnail fallback when datacenter IPs are challenged).
- **`pipeline/02c_fetch_urls.py`:** Downloads `>25 MB` external clips from Google Drive, Dropbox, GitHub Releases, direct MP4, or YouTube (bypassing the 25 MB GitHub web upload cap).
- **`pipeline/02b_ingest_broll.py`:** Slices transformative real-footage clips via PySceneDetect (FFmpeg fallback) + optional Gemini EDL.
- **`pipeline/03_assets.mjs`:** Free stock B-roll with **no key required** (NASA, Wikimedia Commons, Openverse) plus optional `PIXABAY_API_KEY` / `PEXELS_API_KEY`.
- **`pipeline/00b_clone_format.py` + `.github/workflows/clone-format.yml`:** Zero-API workflow that inspects any YouTube URL or MP4 and commits a reusable `formats/<name>.prompt.md` blueprint (pacing, palette mood, audio cadence).

## 8. Rigid Non-Overlapping Layout & QA Gate
- Rigid CSS grid separates Header, Short Hook (`9:16`), clipped Visual Stage (`overflow: hidden`), Chunked Captions (`4 words` on `9:16`, `7 words` on `16:9`), and Shorts UI Safe Zone.
- `pipeline/06_qa_gate.mjs` checks resolution, A/V sync drift (`<= 0.6s`), black frames, and long silences before publishing to GitHub Releases.

## 9. Security Boundary
- `GEMINI_API_KEY`, `PIXABAY_API_KEY`, `PEXELS_API_KEY`, and optional `YT_COOKIES` live exclusively on `server.ts` and GitHub Actions Secrets — never in browser bundles or committed files.
- All user-supplied text and URLs are escaped and validated before rendering in HTML or HyperFrames compositions.
