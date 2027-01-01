# TechPulse Studio

Your faceless YouTube video studio for **AI model experiments, Elon Musk, Tesla, SpaceX, and daily breaking tech news**.

It combines:
- A live **Web Director App** (write scripts, preview animated 16:9 & 9:16 scenes, edit text/screenshots, audition voice narration).
- A **free cloud MP4 render farm** using **GitHub Actions + HyperFrames + FFmpeg + GitHub Releases** — so your Android phone never overheats rendering video.

Read `docs/ARCHITECTURE.md` for the full budget math, YouTube policy notes, audio notes, and roadmap.

---

## Beginner Setup Guide (Never Used GitHub Before? Follow These Exact Steps)

### Step 1: Push this project to a private GitHub repo (3 minutes)
1. Go to **github.com**, sign in, and click the green **New** button to create a repository.
2. Name it `techpulse-studio`, choose **Private**, and click **Create repository**. (Private GitHub Free accounts get **2,000 free Linux render minutes every month** — no credit card required.)
3. In your project folder on your computer or Termux, run:
   ```bash
   git init
   git add .
   git commit -m "Initial TechPulse Studio"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/techpulse-studio.git
   git push -u origin main
   ```

### Step 2: Add your optional `GEMINI_API_KEY` Secret (1 minute)
1. Open your repo on GitHub and click **Settings** (top tab).
2. On the left menu, click **Secrets and variables → Actions**.
3. Click **New repository secret**:
   - Name: `GEMINI_API_KEY`
   - Secret: paste your Gemini API key
   - Click **Add secret**.
4. *(Optional)* If you skip this secret, the cloud renderer automatically uses **`edge-tts>=7.4.3`** (with a 0-byte MP3 guard) for narration.

### Step 3: Set up Termux on Android (once)
```bash
pkg update && pkg install -y gh git nodejs-lts ffmpeg
gh auth login
chmod +x bin/studio
./bin/studio setup
```
`./bin/studio setup` runs `termux-setup-storage` so finished videos save straight into **`Downloads/<episode-id>/`** and appear in your Android Gallery.

### Step 4: Run your first cloud render
```bash
# Fast 15fps draft test on the bundled DEMO episode:
./bin/studio preview sample-ai-bench 16:9

# Check progress (feel free to close Termux — GitHub does the heavy lifting):
./bin/studio status

# Download the finished MP4 + YouTube metadata into your Downloads folder:
./bin/studio pull sample-ai-bench
```
When ready for final upload quality (16:9 long-form **plus** standalone 9:16 Shorts for every scene tagged `export_short: true`):
```bash
./bin/studio render sample-ai-bench both
```
*Tip: Only run `termux-wake-lock` if you want to keep your phone screen awake while actively watching a long run.*

---

## Using the Web Director App Locally

```bash
npm install
npm run dev
```
Open `http://localhost:3000`:
- **Script Studio** — Paste verified notes and source links, pick `Short` or `Long + Shorts` and an accent color, and generate a validated episode JSON.
- **Stage Preview** — Scrub or play all 10 animated scene templates at exact `16:9` or `9:16` with word-by-word captions, 2-second Short hook banners, and a Shorts UI safe-zone overlay.
- **Editor** — Change headlines, stats, narration, `voice_style`, `short_hook`, sources, and upload real screenshots.
- **Export** — Download `episode.json`, `youtube_meta.txt`, and `brief.md`, audition the `Fenrir` voice server-side, and copy Termux commands.

---

## Pipeline Files Explained (Plain English)
- `docs/ARCHITECTURE.md` — Permanent notes on budgets, YouTube rules, audio, and roadmap.
- `schemas/episode.schema.json` — The single locked field contract shared by the web app, prompt, and renderer.
- `pipeline/01_validate.mjs` — Checks that every claim cites a real source, bans fluff intros, and enforces retention rules.
- `pipeline/02_audio.py` — Generates narration (`Fenrir` cached with SHA-256 → `edge-tts>=7.4.3` fallback → optional `Kokoro-82M`), procedural micro-SFX, and one continuous `-14 LUFS` audio master.
- `pipeline/03_assets.mjs` — Collects free, legal supporting visuals from NASA (public domain), Wikimedia Commons, optional Pixabay (`PIXABAY_API_KEY`), and your local `episodes/<id>/assets/` screenshots into `licenses.json`.
- `pipeline/04_build_scene.mjs` — Compiles each of the 10 scenes into a standalone **HyperFrames** HTML page driven deterministically by `templates/_core/stage3d.js`.
- `pipeline/05_stitch_mix.mjs` — Joins rendered video chunks losslessly, adds optional ducked background music if `templates/music/bed.mp3` exists, muxes the single audio master, extracts tagged `9:16` Shorts, and writes `youtube_meta.txt`.
- `pipeline/06_qa_gate.mjs` — Checks final resolution, audio/video sync (drift ≤ 0.6s), black frames, and long silences.
