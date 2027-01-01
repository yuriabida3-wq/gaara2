# TechPulse Studio

Universal faceless YouTube video studio and editor for **any topic** — SpaceX, Tesla, Kenya, elections, politics, finance, science, history, and storytelling — built to run **100% free** with zero paid API credits required.

Use **any free AI** (ChatGPT, Claude, Gemini, DeepSeek) as the brain, paste back a compact **StoryScript**, preview and edit accurately in the browser, lock your exact footage and voice, and render final `1080p` MP4s (`16:9` + extracted `9:16` Shorts) on **GitHub Actions**.

---

## Documentation & Guides

- **[docs/STORYSCRIPT_GUIDE.md](docs/STORYSCRIPT_GUIDE.md)** — Complete plain-English reference for the `StoryScript` language (beats, maps, charts, election seats, flows, hand drawings, `at "word"` sync, styles, and locked voices).
- **[docs/READY_MADE_PROMPTS.md](docs/READY_MADE_PROMPTS.md)** — 7 copy-paste AI prompts ready for Kenya/Politics, SpaceX/Rockets, Tesla/AI, Finance/Money, True Stories, Viral Shorts, and Script Polishing.
- **[prompts/SCRIPT_TO_JSON.md](prompts/SCRIPT_TO_JSON.md)** — Legacy guide + pointer to StoryScript (recommended).
- **[docs/AI_HANDOVER.md](docs/AI_HANDOVER.md)** — Master Takeover Prompt if you hand this repo to another AI assistant to maintain or extend.

---

## Quick Start (5 Simple Steps)

1. **Open the Studio → Director**
   - Pick your **Topic**, **Style Pack**, and **Target Length**, then click **Copy Master Director Prompt** (or grab a topic-specific prompt from **Guide** or `docs/READY_MADE_PROMPTS.md`).
2. **Generate with Any Free AI**
   - Paste the prompt into ChatGPT, Claude, Gemini, or DeepSeek and copy the `StoryScript` block it returns.
3. **Compile & Preview**
   - Paste the `StoryScript` into **Director** and click **Compile & Open Timeline**. Press **Play** to watch maps, charts, flows, hand-drawn callouts, synced captions, and browser voice preview together.
4. **Polish & Lock Exact Assets**
   - Use **Timeline** to tweak narration, duration, transitions, camera motion, or quick drawings.
   - Use **Library** to browse built-in Icons & Flags, Vector Maps, Charts & Election Seats, Hand Drawings, optional custom Uploads, or search free stock clips and click **Lock to Beat** so preview and cloud MP4 use the exact same media.
   - Use **Styles** to swap between 6 built-in visual Style Packs and lock your narration voice (`edge` or `kokoro`).
5. **Save & Render Free 1080p MP4s**
   - Open **Export**, click **Save to Workspace** (or download `episode.json` and commit it to `episodes/<id>/episode.json` in your GitHub repo).
   - Enter your `owner/repo` slug, copy the trigger command, or run **Actions → Render TechPulse Episode** on GitHub with `visual_engine: hybrid` and `tts_engine: edge` (free exact word timestamps, zero caption drift).
   - Download finished `16:9` MP4s, extracted `9:16` Shorts, and `youtube_meta.txt` from **Releases**.

---

## 6 Built-In Visual Style Packs

| Style Pack ID | Name | Best For |
|---|---|---|
| `editorial_news` | Editorial Newsroom | Kenya, elections, politics, finance & breaking news |
| `clean_doc` | Clean Documentary | SpaceX, Tesla, science, engineering & global explainers |
| `paper_sketch` | Paper Sketchbook | True stories, history, psychology & economics |
| `chalkboard` | Studio Chalkboard | Breakdowns, debates, lessons & myth-busting |
| `minimal_editorial` | Minimal Editorial | Business, policy, money math & briefings |
| `blueprint` | Engineering Blueprint | Rockets, batteries, EVs & systems architecture |

---

## Free Voice Sync Guarantee

- **Recommended default: `edge`** (`en-US-AndrewNeural`, `en-US-GuyNeural`, `en-US-AvaNeural`, `en-GB-RyanNeural`, `en-KE-ChilembaNeural`, `en-KE-AsiliaNeural`) — free, fast, and provides exact `WordBoundary` timestamps so captions and `at "word"` visual triggers stay locked.
- **Offline option: `kokoro`** (`am_michael`, `af_heart`, `bm_george`) — GitHub Actions automatically enables `faster-whisper` alignment whenever `kokoro` is selected.
- **Optional paid/quota voice: `gemini`** (`Charon`, `Fenrir`) — only used if you explicitly configure `GEMINI_API_KEY`.

---

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` to use all 6 views (**Director**, **Timeline**, **Library**, **Styles**, **Export**, and **Guide**).

---

## Key Pipeline Files

- `pipeline/01_validate.mjs` — Validates schema, hybrid fields, voice profiles, sources, and pacing.
- `pipeline/02_audio.py` — Locked single-voice synthesis (`edge` / `kokoro` / `gemini`), silence tightening, micro-SFX, `-14 LUFS` master.
- `pipeline/03_assets.mjs` — Downloads **locked media first**, then uses strict noun-overlap scoring across Pixabay, Pexels, Wikimedia, Openverse, and NASA (space-only).
- `pipeline/04_build_scene.mjs` & `pipeline/04_build_scene_hybrid.mjs` — Unified hybrid HyperFrames scene compiler supporting all 6 Style Packs, charts, seat hemicycles, flows, sketches, locked media, and exact word-synced captions (no clunky 3D wireframes).
- `pipeline/05_stitch_mix.mjs` & `pipeline/06_qa_gate.mjs` — Final MP4 stitch, ducked music mix, `9:16` Shorts extraction, and QA gate.
