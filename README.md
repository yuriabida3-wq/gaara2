# TechPulse Studio

Faceless YouTube video studio designed to run **100% on GitHub Actions from your phone** — zero overheating, zero paid API credits required.

One `episode.json` produces **both** a full `16:9` video (`1920×1080`) **and** extracted `9:16` Shorts (`1080×1920`) with animated visual storytelling, expressive offline voice narration (**Kokoro-82M**), ducked background music, active-word captions, and automated QA checks.

### Essential Docs
- **`docs/AI_HANDOVER.md`** — Copy-paste **Master Takeover Prompt** for any other AI (ChatGPT, Claude, Gemini, DeepSeek) to create episodes or safely maintain this repo.
- **`prompts/SCRIPT_TO_JSON.md`** — Universal prompt to turn any topic or story into a valid `episode.json`.
- **`docs/ARCHITECTURE.md`** — Technical decisions, audio/prosody tuning, determinism rules, and free-tier architecture.
- **`schemas/episode.schema.json`** — Locked v4 JSON schema.

---

## Run Everything From Your Phone (GitHub Actions)

### 1. Render an Episode (Zero Secrets Required)
1. Open this repo on GitHub → tap **Actions**.
2. Choose **Render TechPulse Episode** → **Run workflow**.
3. Keep the defaults (`paperclip-to-house-story`, `render`, `both`, `kokoro`, `auto`) or pick another episode folder from `episodes/`.
4. When it finishes (~a few minutes), open **Releases** on the repo and download the finished `16:9` MP4, extracted `9:16` Shorts, and `youtube_meta.txt` directly to your phone.

*Tip: Check the `Active renderer: STICKMAN (stickman.js bundled)` vs `CARDS` line in the Actions log to verify which visual engine ran.*

### 2. Add a New Story or Video Using Any Free AI (4 Quick Steps)
1. Copy the prompt from **`prompts/SCRIPT_TO_JSON.md`** (or **`docs/AI_HANDOVER.md`**) into ChatGPT, Claude, Gemini, or DeepSeek and give it your topic.
2. On GitHub, tap **`episodes` → Add file → Create new file**, name it **`<your-slug>/episode.json`**, paste the JSON, and tap **Commit changes**.
3. Open **Actions → Render TechPulse Episode → Run workflow**, type **`<your-slug>`** in `episode_id`, and optionally pick any voice from the **`tts_voice` dropdown** (no need to edit JSON to change voices!).
4. When it finishes, open **Releases** to download your `16:9` MP4 and `9:16` Shorts.

### 3. Clone Any YouTube Channel's Format (Zero API)
- Run **Actions → Clone YouTube Format (Zero API)** with any YouTube URL or direct MP4 link.
- It commits a reusable blueprint inside `formats/<name>.prompt.md` that you can paste into any AI alongside `prompts/SCRIPT_TO_JSON.md`.

### 4. Bring Your Own Heavy Footage (>25 MB)
- GitHub's web uploader caps files at 25 MB. Upload large `.mp4` clips to **Google Drive** (set link to "Anyone with the link"), then paste the share URL into the `video_urls` input of **Render TechPulse Episode**.
- **YouTube cookies (`YT_COOKIES`) are NOT required** — `pipeline/yt_helper.py` tries cookie-less fallbacks automatically.

---

## Optional GitHub Secrets (Settings → Secrets and variables → Actions)

None of these are needed for **Kokoro-82M + Stickman / Chalkboard / Whiteboard** episodes:
- `GEMINI_API_KEY` — only for **Create New Episode** workflow, `tts_engine: gemini`, or Gemini EDL clip slicing.
- `PIXABAY_API_KEY` / `PEXELS_API_KEY` — optional extra free stock B-roll in `cards` mode.
- `YT_COOKIES` — optional fallback only if a specific age/bot-gated YouTube URL blocks cookie-less downloads.

---

## Visual Style Presets & Voices
- **Chalkboard Slate** (`paperclip-to-house-story`, default) — dark slate `#16221F`, coral/gold chalk, hand-drawn `Comic Neue`, `am_michael` voice.
- **Warm Sketchbook Paper** (`airplane-windows-story`) — warm paper `#FAF8F3`, red/teal ink, `af_heart` voice.
- **Clean Whiteboard** (`whiteboard`) — crisp white canvas, blue/green markers.
- **Warm Editorial Cream** (`kinetic`) — clean motion typography for business/economics.
- **Broadcast Dark** (`cards`) — 3D perspective stage, NASA/Wikimedia/Openverse B-roll, real-footage bay.

---

## Local Web Director Preview (Optional)
```bash
npm install
npm run dev
```
Open `http://localhost:3000` to inspect scenes, edit narration, and preview `16:9` / `9:16` layouts in the browser.

---

## Key Files
- `pipeline/01_validate.mjs` — Validates schema, sources, fluff intros, variety, and originality.
- `pipeline/02_audio.py` — `v7-crisp-prosody` narration (Kokoro-82M / Edge-TTS>=7.4.3 / Gemini), silence tightening, micro-SFX, `-14 LUFS` master.
- `pipeline/02b_ingest_broll.py` & `02c_fetch_urls.py` — Real-footage downloader and smart slicer.
- `pipeline/03_assets.mjs` — Free stock media collector (NASA, Wikimedia Commons, Openverse, optional Pixabay/Pexels).
- `pipeline/04_build_scene.mjs` — Deterministic HyperFrames scene compiler (`_clock` GSAP proxy + auto engine routing).
- `pipeline/05_stitch_mix.mjs` — Lossless concat / xfade, ducked music (`templates/music/bed.mp3`), `9:16` Shorts extraction, `youtube_meta.txt`.
- `pipeline/06_qa_gate.mjs` — Final QA gate (resolution, sync drift, black frames, silence).
- `templates/_core/stickman.js` — Animated stickman, 13 story diagrams, 14 icons, active-word captions.
- `templates/_core/stage3d.js` — Broadcast dark deterministic 3D perspective stage.
