# TechPulse Studio — Architecture & Decisions Guide

This document is the permanent project brain for **TechPulse Studio**. It records the technical, budget, audio, and YouTube policy research behind every choice in this repository so you never have to redo it.

## Channel Focus
- AI model experiments and real-world benchmarks
- Elon Musk, Tesla, and SpaceX engineering updates
- Daily breaking tech news with honest caveats and real evidence

## 1. Why We Replaced `termux-reel-studio`
- On an Android phone CPU, rendering **51.9 seconds** of video took **56 minutes** (~**11 hours** for a 10-minute video) and caused heavy overheating and battery wear.
- **New architecture:** **GitHub Actions** parallel matrix runners (`ubuntu-latest`, 2 vCPU / 8 GB RAM) + **HyperFrames** (plain HTML, CSS, GSAP, deterministic Canvas) + **FFmpeg** lossless concat (`-c copy`) + **one continuous master audio mix** + **GitHub Releases** storage.
- Your phone only writes briefs, inspects previews in the browser, runs one short CLI command, and downloads the finished MP4 straight into Android Downloads / Gallery.

## 2. Free-Tier Compute Budget Math
- **GitHub Free (private repo):** **2,000 Linux runner minutes/month** ($12 compute equivalent at $0.006/min — **no credit card required**).
- **Typical monthly workload:**
  - 30 Shorts (~90–120 runner minutes)
  - 8–10 long-form episodes (~200–350 runner minutes)
  - **Total:** ~290–470 minutes/month → **>75% headroom remaining** on the free tier.
- **Escape hatch:** A public template repository receives unlimited free 4-core / 16 GB Linux runners (keep all API keys strictly in GitHub Actions Secrets — never commit keys into source files).

## 3. Storage Rule (Avoiding the 500 MB Trap)
- **GitHub Actions Artifacts** cap at **500 MB total** on the free plan.
  - All temporary audio and scene chunk artifacts use `retention-days: 1`.
- **GitHub Releases** allow up to **2 GiB per file**.
  - Final QA-passed `16:9` MP4s, auto-extracted `9:16` Shorts, and `youtube_meta.txt` are uploaded to GitHub Releases.
  - Re-running the same episode and run tag cleanly replaces any previous release (`gh release delete "$TAG" --yes || true` before `gh release create`).

## 4. YouTube Monetization & Policy Rules (Late 2026 / Early 2027)
- **"Inauthentic Content" compliance (July 2025 / 2026 updates):** Generic, interchangeable template slideshows risk demonetization. Every TechPulse episode must combine:
  - Real evidence screenshots or public-domain footage (`evidence_pan`, `hero_media`, `pipeline/03_assets.mjs`)
  - Varied scene layouts (never identical templates back-to-back)
  - Original engineering perspective and an **honest caveat/trade-off** (`data.caveat`)
  - Clear AI-content disclosure when depicting realistic altered people or events
- **YouTube Partner Program (starting Feb 1, 2027):** Entry doubles to **8,000 watch hours** or **20M Shorts views** in 90 days. Because of this, **one research brief/script produces BOTH 16:9 long-form (1920x1080) AND standalone 9:16 Shorts (1080x1920)** tagged with `export_short: true` (each with an optional 2-second `short_hook`).

## 5. Audio & Voice Stack
- **Primary TTS:** Auto cascade across **Gemini TTS** (`gemini-3.8-flash-tts` -> `gemini-3.8-flash-lite-tts`), local **Kokoro-82M** ONNX (zero-credit CPU option on GitHub Actions), and brisk **Edge-TTS** (`+4%` default).
  - Uses **aggressive SHA-256 disk caching** so unchanged narration lines are never regenerated (published paid Flash TTS rates double starting **Jan 1, 2027**, so caching protects your budget).
  - Includes exponential backoff on HTTP 429 rate limits and `voice_style` acting direction per scene.
- **Fallback 1:** **`edge-tts>=7.4.3`** (CRITICAL: versions `<=7.2.8` broke with HTTP 403 in October 2026 due to `Sec-MS-GEC` v2). Pipeline checks the version AND enforces a **0-byte / tiny MP3 guard** before accepting audio.
- **Fallback 2:** Offline **Kokoro-82M** (`kokoro-onnx`) when `KOKORO_MODEL_PATH` and `KOKORO_VOICES_PATH` are supplied.
- **Mastering:** All scenes are concatenated into **ONE continuous `voice_master.wav`**, mixed with procedural FFmpeg micro-SFX (`impact`, `whoosh`, `riser`, `ping`) and optional ducked music (`templates/music/bed.mp3` via `sidechaincompress`), and normalized once to **`loudnorm=I=-14:TP=-1.5:LRA=11`** so there are zero AAC seam pops.

## 6. Visual Determinism Contract
- Every rendered frame must be a pure function of timeline time `t` so HyperFrames can seek any frame identically across parallel workers.
- Strictly **no** `Math.random()`, **no** `Date.now()`, and **no** infinite GSAP repeats inside `templates/` or `pipeline/04_build_scene.mjs`.
- Background lighting, volumetric God rays, 3D perspective horizon grid, orbital rings, and depth bokeh use the seeded `mulberry32` PRNG in `templates/_core/stage3d.js`.

## 7. Security Boundary
- `GEMINI_API_KEY` and optional `PIXABAY_API_KEY` live exclusively on the Node.js server (`server.ts`) and in GitHub Actions Secrets — never in browser bundles or committed files.
- All user-supplied text and URLs are escaped and validated before rendering in HTML or HyperFrames compositions.

## 8. Phase 2 / Phase 3 Roadmap
1. **Whisper exact word-level timestamps** upgrading proportional caption timings in `timings.json`.
2. **Custom studio SFX WAV pack** placed in `assets/sfx/{impact,whoosh,riser,ping}.wav` (automatically picked up by `pipeline/02_audio.py`).
3. **Optional background music library** (`templates/music/bed.mp3` — already wired for `sidechaincompress` ducking in `pipeline/05_stitch_mix.mjs`).
4. **Optional pre-rendered Blender/Cycles hero loops** (transparent or screen-blended `.webm` assets rendered on Kaggle free 30 hrs/wk GPU and attached via `hero_media`).

## 9. v2 Broadcast Upgrade (Zero-Overlap + Faster Renders)
- **Rigid Non-Overlapping CSS Grid:** Both `CinemaStage.tsx` and `pipeline/04_build_scene.mjs` lock Header, Short Hook (`9:16`), clipped Visual Stage (`overflow: hidden`), Chunked Captions (`4 words` on `9:16`, `7 words` on `16:9` synced to `timings.json`), and Shorts UI Safe Zone into separate grid rows so animations and camera dolly push-in can **never** overlap captions.
- **Cloud Speed Optimizations:** `.cache/tts`, Google Fonts, and a pre-installed `hyperframes` binary are all cached across runs; `max-parallel: 10` with `--workers 2` utilizes GitHub Free concurrency nearly twice as fast; `preview` mode renders smooth `24fps draft`.

## 10. v3 Pro Upgrade (All Phase 2/3 Power-Ups + Free Media Stack)
- **Exact Word-Level Timestamps (`pipeline/02_audio.py`):**
  1. When using `edge-tts`, native `WordBoundary` millisecond timestamps are captured automatically (zero extra CPU) and saved in `<hash>.words.json` sidecar cache files.
  2. When using Gemini TTS, set workflow input `enable_whisper: true` (`ENABLE_WHISPER=1`) to run local `faster-whisper` (`base.en`, `int8` CPU) alignment into `timings.json`.
  3. Punctuation-weighted fallback stays enabled so silence/smoke renders never fail.
- **Bundled Royalty-Free Music Bed (`templates/music/bed.mp3`):** Generated via `scripts/gen_music_bed.py` (32s seamless 120 BPM dark-tech loop, ~375 KB, zero external copyrights). Automatically mixed under voice with FFmpeg `sidechaincompress` ducking (`MUSIC_VOLUME` default `0.15`).
- **Expanded Free Media APIs (`pipeline/03_assets.mjs`):**
  - **No API key required:** Local `episodes/<id>/assets/*`, **NASA Image & Video Library**, **Wikimedia Commons**, and **Openverse** (Creative Commons images).
  - **Optional free keys (GitHub Secrets):** **Pixabay** (5,000 req/hr, photos + HD videos) and **Pexels** (200 req/hr · 20,000/mo, photos + HD videos).
- **Beat-Synced Stage Renderer (`templates/_core/stage3d.js` v3):** Pure deterministic 120 BPM harmonic pulse rings, expanding scene-impact sonar ring, scrolling horizon telemetry ticks, and subtle diagonal anamorphic light sweep.
- **Free GPU Hero Loop Script (`notebooks/kaggle_hero_loops.py`):** Ready-to-run Kaggle/Colab Blender script exporting transparent 6-second `.webm` loops to drop into `episodes/<id>/assets/`.
- **Flagship Test Episode (`episodes/helium-vs-opus55/episode.json`):** Verified **58.2s** 10-scene Short comparing **Google Gemini Helium vs Claude Opus 5.5** across pricing, speed, benchmarks, caching discounts, hallucination caveats, and practical decision rules.

