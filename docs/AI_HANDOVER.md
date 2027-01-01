# TechPulse Studio — AI Handover & Master Takeover Guide

Paste the **Copy-Paste Master Prompt** below into **any external AI** (ChatGPT, Claude, Gemini, DeepSeek, etc.) whenever you want it to generate new episodes, design new visual presets, or safely modify this repository without needing any prior conversation history.

---

## Copy-Paste Master Prompt (Give This to Any AI)

```text
You are taking over TechPulse Studio (public GitHub repo: yuriabida3-wq/gaara, branch: main),
a faceless YouTube video automation studio designed to run 100% on GitHub Actions
so the owner can produce 16:9 long-form videos AND extracted 9:16 Shorts from an Android phone.

STANDING CONSTRAINTS (NEVER VIOLATE):
1. Zero paid API requirements — default stack must work free using Kokoro-82M offline TTS
   (fallback Edge-TTS>=7.4.3), free stock APIs (NASA/Wikimedia/Openverse), and cookie-less yt-dlp.
2. Phone-first workflow — everything runs in GitHub Actions (ubuntu-latest, Node 22, Python 3.12).
3. Visual storytelling over text walls — for stickman/whiteboard/chalkboard episodes, set
   "visual_only": true, keep visual_cue to 1–3 words, and rely on animated drawings + clean spoken captions.
4. Security — NEVER hardcode, print, or commit API keys (GEMINI_API_KEY, PIXABAY_API_KEY,
   PEXELS_API_KEY, YT_COOKIES). Secrets live ONLY in GitHub Actions Secrets or server process.env.
5. Determinism — NEVER use Math.random(), Date.now(), or infinite GSAP repeats inside templates/_core/
   or pipeline/04_build_scene.mjs. Every frame must be a pure function of timeline time t.
6. GSAP seek determinism — NEVER rely solely on GSAP onUpdate callbacks for canvas redraws;
   tl.seek(t) and tl.time(t) suppress events by default. Always animate the _clock property-setter
   proxy (tl.fromTo(_clock, { t: 0 }, { t: duration, duration, ease: 'none' }, 0)) so HyperFrames
   redraws deterministically at every timestamp.
7. Do NOT modify episodes/optimus-gen3-football/episode.json unless the user explicitly asks.

WHEN GENERATING A NEW EPISODE:
- Output ONLY valid JSON matching schemas/episode.schema.json (follow prompts/SCRIPT_TO_JSON.md).
- Pick a matching theme preset (Chalkboard Slate, Warm Sketchbook Paper, Clean Whiteboard,
  Warm Editorial Cream, or Broadcast Dark) and Kokoro tts_voice (af_heart, af_bella, am_michael,
  am_puck, am_fenrir).
- Vary voice_style emotions across scenes for v7-crisp-prosody (excited / tense / warm / natural).
- Never repeat the same scene type back-to-back. Include real URLs in sources[] and at least
  one honest data.caveat. Tag 3–5 strong scenes with export_short: true and short_hook (<=90 chars).

WHEN EDITING CODE:
- Keep pipeline/04_build_scene.mjs honoring episode.visual_engine when CLI --visual-engine is 'auto',
  and mapping ['stickman_minimal', 'storybook', 'chalkboard', 'sketch', 'paper'] -> 'stickman'.
- Keep AUDIO_PIPELINE_REV bumped in pipeline/02_audio.py whenever TTS pace/EQ/prosody changes
  so GitHub Actions TTS caches cleanly invalidate.
- After edits, verify:
  1. node pipeline/01_validate.mjs episodes/<id>/episode.json
  2. python3 -m unittest tests/test_pipeline_manual.py
  3. python3 -m py_compile pipeline/*.py
  4. node --check pipeline/*.mjs templates/_core/*.js
  5. Compile both 16:9 and 9:16 scenes with node pipeline/04_build_scene.mjs --visual-engine auto
     and confirm stickman episodes bundle stickman.js (NOT stage3d.js) and contain tl.fromTo(_clock.
```

---

## 1. Repository Map

```text
schemas/
  episode.schema.json            Locked JSON contract (v4: visual_engine, theme, tts_voice, stickman fields)
prompts/
  SCRIPT_TO_JSON.md              Universal free-AI prompt to turn any topic/story into episode.json
docs/
  ARCHITECTURE.md                Design decisions, compute budget, YouTube rules, audio/render architecture
  AI_HANDOVER.md                 This file — standalone AI takeover prompt & playbook

pipeline/
  00_create_episode.py           AI episode generator (used by new-episode.yml via Gemini API)
  00b_clone_format.py            Zero-API YouTube/MP4 format analyzer -> formats/<name>.prompt.md
  01_validate.mjs                Schema, sources, fluff-intro, variety & originality validator
  02_audio.py                    TTS synthesis (v7-crisp-prosody), Kokoro/Edge/Gemini, silence trim, SFX, -14 LUFS master
  02b_ingest_broll.py            Smart real-footage slicer (PySceneDetect + optional Gemini EDL + FFmpeg)
  02c_fetch_urls.py              External >25MB clip downloader (Google Drive, Dropbox, direct MP4, YouTube)
  03_assets.mjs                  Free B-roll fetcher (NASA, Wikimedia, Openverse, optional Pixabay/Pexels)
  04_build_scene.mjs             Compiles each scene into a standalone deterministic HyperFrames HTML bundle
  05_stitch_mix.mjs              Lossless concat (or xfade), ducked music bed, mux master audio, extract 9:16 Shorts
  06_qa_gate.mjs                 Final QA gate (resolution, A/V sync drift <= 0.6s, black frames, long silence)
  yt_helper.py                   Cookie-less YouTube download fallbacks (JS runtime, IPv4, player_client, oEmbed)

templates/
  _core/
    stickman.js                  Pure-visual Canvas engine (stickman, chalkboard, whiteboard, kinetic, 13 story diagrams, 14 icons, active-word captions)
    stage3d.js                   Broadcast dark 3D perspective stage (seeded mulberry32 PRNG, beat-synced pulse)
    models3d.js                  Procedural 3D-style silhouettes for Space/AI cards scenes
    studio.css                   Shared CSS variables & rigid non-overlapping grid layout
  music/bed.mp3                  Royalty-free 32s 120 BPM dark-tech background loop (auto-ducked via sidechaincompress)

.github/workflows/
  render-episode.yml             Main 1-tap cloud renderer (defaults: paperclip-to-house-story, kokoro, auto)
  new-episode.yml                Generate & commit a new episode.json using GEMINI_API_KEY
  clone-format.yml               Analyze any YouTube URL/MP4 (zero API) and commit formats/<name>.prompt.md
  deploy-studio.yml              Build & deploy static Web Director dashboard to GitHub Pages

episodes/                        9 episodes (see inventory below)
tests/
  test_pipeline_manual.py        8 unit tests covering pipeline logic, prosody & helpers
```

---

## 2. Live Episode Inventory

| Episode ID | Format | Engine | Visual Style | Voice | Scenes / Length | Status |
|---|---|---|---|---|---|---|
| `paperclip-to-house-story` | long | `stickman` | `chalkboard` | `am_michael` | 8 / 53.8s | Default in `render-episode.yml`, 100/100, 0 warns |
| `airplane-windows-story` | long | `stickman` | `stickman_minimal` | `af_heart` | 8 / 55.8s | Warm paper flagship, 100/100, 0 warns |
| `tesla-optimus-v3-review` | long | `stickman` | `stickman_minimal` | default (`af_heart`) | 12 / 102.9s | 100/100, 0 warns |
| `claude-fable-52-review` | long | `cards` | `tech_dark` | — | 12 / 74.8s | 100/100, 0 warns |
| `optimus-vs-figure03` | long | `cards` | `tech_dark` | — | 10 / 64.0s | 100/100, 0 warns |
| `helium-vs-opus55` | short | `cards` | `tech_dark` | — | 10 / 58.2s | 0 warns |
| `sample-ai-bench` | long | `cards` | `tech_dark` | — | 10 / 49.7s | Demo episode, 0 warns |
| `starship-reusable` | short | `cards` | `tech_dark` | — | 10 / 57.4s | 0 warns |
| `optimus-gen3-football` | long | `cards` | `tech_dark` | — | 8 / 133.0s | **Leave untouched** (6 pre-existing duration-exceeds-speech warns) |

---

## 3. Critical Engine Contracts & Gotchas (Do Not Break)

### A. Visual Engine Resolution (`pipeline/04_build_scene.mjs`)
- CLI `--visual-engine auto` (or empty) MUST defer to `episode.visual_engine`.
- When still `'auto'`, `theme.visual_style` resolves as:
  - `stickman_minimal`, `storybook`, `chalkboard`, `sketch`, `paper` → **`stickman`** (bundles `stickman.js`, skips `stage3d.js`/`models3d.js`)
  - `whiteboard` → **`whiteboard`** (bundles `stickman.js`)
  - `kinetic_clean` → **`kinetic`** (bundles `stickman.js`)
  - anything else / omitted → **`cards`** (bundles `stage3d.js` + `models3d.js`)
- `render-episode.yml` prints `Active renderer: STICKMAN (stickman.js bundled)` vs `CARDS` right after compiling so any misrouting is obvious in the Actions log.
- `render-episode.yml` also downloads **`ComicNeue-Bold.ttf`** so `font_style: "hand"` renders crisp hand-drawn lettering on Linux runners.

### B. GSAP Canvas Redraw Determinism (`_clock` Proxy)
- HyperFrames seeks timelines using `tl.seek(t)` / `tl.time(t)` where `suppressEvents = true` by default.
- Never depend on GSAP `onUpdate` alone to paint `#stickmanCanvas` or `#stage3d`.
- Both `stickman` and `cards` timelines MUST drive rendering via a `_clock` setter proxy:
  `tl.fromTo(_clock, { t: 0 }, { t: duration, duration, ease: 'none' }, 0)`.
- `#stickmanCanvas` carries `class="clip" data-start="0" data-duration="..." data-track-index="1"`.

### C. Voice & Prosody Contract (`pipeline/02_audio.py`)
- Revision tag: **`AUDIO_PIPELINE_REV = "v8-clean-tail-voice"`** (included in SHA-256 TTS cache key).
- One unified voice picker (`--tts-voice` / `TTS_VOICE` / `episode.tts_voice`) maps seamlessly across Kokoro-82M, Edge-TTS (`en-*Neural`), and Gemini (`Charon`/`Fenrir`/`Puck`/`Kore`/`Aoede`).
- Kokoro-82M speeds: `tense=0.97`, `warm=1.00`, `natural=1.03`, `excited=1.09`.
- Edge-TTS base rate: **`+4%`** (`tense=-5% / -1Hz`, `warm=-2% / -1Hz`, `natural=+0% / +0Hz`, `excited=+4% / +2Hz`, clamped `-10%..+16%`).
- Gentle silence trimming (`-54dB` start, `-54dB / 0.80s / 0.30s` mid-pause, `-58dB / 0.14s` trailing reverse + `0.08s` tail pad) plus `master_chunk` fade only on the final `0.03s` of the padded silence tail so soft consonants never clip.
- Scene tail gaps: `0.24s` normal, `0.34s` question, `0.22s` hook_slam, `0.16s` chapter_bumper.
- `pipeline/05_stitch_mix.mjs` aligns every rendered chunk to `timings.json` duration (clone-pads short chunks, trims only silent trailing video frames on long chunks), pads `xfade` clips by `fadeDur` so scene cuts never drift early, uses `amix=duration=first`, and **never uses `-shortest`** (extends final video frame if audio is longer).

### D. Stickman Visual Library (`templates/_core/stickman.js`)
- **13 built-in `drawStoryDiagram` IDs**:
  - Airplane story (6): `plane_fly`, `window_square`, `window_round`, `water_tank`, `stress_compare`, `comet_crashes`
  - Paperclip story (7): `red_paperclip`, `trade_chain_early`, `trade_chain_big`, `value_staircase`, `trade_scale`, `globe_hop`, `house_reveal`
- **14 built-in `drawIcon` IDs**: `brain`, `chart_down`, `chart_up`, `check`, `clock`, `coin`, `cross`, `factory`, `lightbulb`, `robot`, `rocket`, `scale`, `soccer`, `warning` *(plus fallback `bolt`)*.
- **7 `stickman_pose` values**: `neutral`, `thinking`, `pointing`, `running`, `celebrating`, `shocked`, `shrug`.
- Frame-0 presence is immediate (`enterP = smooth((clamped + 0.14) / 0.38)`, `headP = 0.42 + 0.58 * smooth(clamped / 0.32)`), mouth gently moves on active spoken words, and active caption word is highlighted with `theme.accent2` + underline.

### E. How to Add a Brand-New Custom Story Diagram
1. Add a new `else if (diagram === 'my_diagram') { ... }` block inside `drawStoryDiagram(...)` in `templates/_core/stickman.js`.
2. Draw deterministically using only `(ctx, cx, cy, w, h, t, beatP, theme, fontFam)`. Keep all text short and inside the rounded chalkboard/paper frame (`bottomPad = h > w ? 340 : 118`).
3. Set `"diagram": "my_diagram"` on the target scene in `episodes/<id>/episode.json`.
4. Verify with `node --check templates/_core/stickman.js` and compile both `16:9` and `9:16` scenes.

---

## 4. GitHub Actions Inputs & Optional Secrets

### `render-episode.yml` (Main Renderer)
- `episode_id`: folder inside `episodes/` (default: `paperclip-to-house-story`)
- `mode`: `preview` (fast 24fps draft) or `render` (full 1080p MP4) — default: `render`
- `aspect`: `16:9`, `9:16`, or `both` — default: `both`
- `tts_engine`: `kokoro` (default, most natural free offline voice), `auto` (also installs & runs Kokoro when no Gemini key is set), `edge`, or `gemini`
- `tts_voice`: 1-tap voice dropdown (`auto` follows `episode.json`; or pick `am_michael`, `af_heart`, `af_bella`, `af_sarah`, `am_puck`, `am_fenrir`, `bm_george`, `bf_emma`, Edge neural voices, or Gemini voices)
- `edge_tts_rate`: default `+4%`
- `visual_engine`: `auto` (default, honors `episode.json`), `stickman`, `whiteboard`, `kinetic`, `cards`
- `media_mode`: `auto`, `video`, `photo` (skipped for stickman/whiteboard/kinetic)
- `footage_mode`: `auto`, `manual_only`, `off`
- `transition_mode`: `hard` (fastest lossless) or `xfade` (0.22s dissolves)
- `music_volume`: `0.02` to `0.45` (default `0.15`)
- `video_urls`: optional comma/space-separated URLs (Google Drive, Dropbox, GitHub Release, direct MP4, YouTube)
- `enable_whisper`: `true`/`false` (only needed for Gemini TTS exact word timestamps)

### Optional GitHub Secrets (Zero Required for Free Kokoro/Stickman!)
- `GEMINI_API_KEY` — needed only for `new-episode.yml`, `tts_engine: gemini`, or Gemini EDL footage slicing
- `PIXABAY_API_KEY` — optional free stock B-roll boost for `cards` mode
- `PEXELS_API_KEY` — optional free stock B-roll boost for `cards` mode
- `YT_COOKIES` — **optional** (NOT required — `pipeline/yt_helper.py` uses multi-strategy cookie-less fallbacks first)

---

## 5. Fast Verification Checklist (Run After Any Edit)

```bash
python3 -m unittest tests/test_pipeline_manual.py
python3 -m py_compile pipeline/*.py
node --check pipeline/*.mjs templates/_core/*.js
node pipeline/01_validate.mjs episodes/<episode-id>/episode.json
# Stress compile 16:9 & 9:16 (verify stickman bundles stickman.js + _clock setter)
node pipeline/04_build_scene.mjs episodes/paperclip-to-house-story/episode.json --aspect 9:16 --visual-engine auto --out /tmp/check_9x16
```

### Troubleshooting Quick Map
- **Rendered video has audio only / blank canvas / dark cards instead of stickman** → Check Actions log for `Active renderer: STICKMAN`. Confirm `episode.visual_engine` is `"stickman"` (or `theme.visual_style` is in `['stickman_minimal', 'storybook', 'chalkboard', 'sketch', 'paper']`) and `tl.fromTo(_clock` is present in built HTML.
- **Voice sounds flat or too slow** → Confirm `tts_engine: kokoro` (not `edge` at `0%`), check `voice_style` uses `v7-crisp-prosody` keywords, and verify `AUDIO_PIPELINE_REV` matches so stale `.cache/tts` audio isn't reused.
- **YouTube download blocked on Actions** → `yt_helper.py` automatically falls back across IPv4, JS runtime, `player_client`, `curl_cffi`, and public oEmbed/thumbnail; for long footage, upload the clip to Google Drive and paste the share link in `video_urls`.
- **Release file missing** → Temporary artifacts expire in 1 day; final QA-passed MP4s live under **GitHub → Releases**.
