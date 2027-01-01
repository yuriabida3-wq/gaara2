#!/usr/bin/env node
/**
 * TechPulse Studio — Local Renderer (Chromium CDP + FFmpeg)
 * Renders either:
 *   - A standalone HTML timeline reel (window.SCENES + window.setTimeline + window.seek(t))
 *   - An episode.json (or episode directory containing reel.html or episode.json)
 *
 * Usage:
 *   npm run render:local -- episodes/paperclip-to-house-story --aspect 9:16 --draft
 *   node scripts/render_local.mjs episodes/my-ep/reel.html --tts gemini --voice Charon --out out/my-ep.mp4
 */
import { execFileSync, spawn, spawnSync } from 'child_process';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function printHelp() {
  console.log(`TechPulse Local Renderer — Zero-push MP4 rendering via headless Chromium + FFmpeg

Usage:
  npm run render:local -- <episode_dir|reel.html|episode.json> [options]

Options:
  --aspect <16:9|9:16>      Output aspect ratio (default: 9:16 for reel.html, 16:9 for episode.json)
  --fps <24|30|60>          Frame rate (default: 30, or 24 with --draft)
  --draft                   Fast draft render (24fps, libx264 ultrafast/veryfast, crf 24)
  --tts <auto|gemini|edge|kokoro|none>  Voice engine (default: auto)
  --voice <name>            Voice ID (Charon, Fenrir, Kore, Puck, Zephyr, en-US-AndrewNeural, ...)
  --batch-gemini            Single-request Gemini TTS split on pauses (saves quota)
  --visual-engine <mode>    hybrid | auto | stickman | whiteboard | kinetic | cards
  --out <path.mp4>          Output MP4 file path
  --work <dir>              Working directory for audio/chunks (default: out/local_<name>)
  --force-json              Prefer episode.json scene compiler even if reel.html exists
  --prepare-only            Validate + generate audio + build HTML without launching Chromium
  --help, -h                Show this help
`);
}

function parseCli(argv) {
  const opts = {
    input: '',
    aspect: '',
    fps: 0,
    draft: false,
    tts: 'auto',
    voice: 'auto',
    batchGemini: false,
    visualEngine: 'hybrid',
    out: '',
    work: '',
    forceJson: false,
    prepareOnly: false,
    help: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--draft') opts.draft = true;
    else if (a === '--batch-gemini') opts.batchGemini = true;
    else if (a === '--force-json') opts.forceJson = true;
    else if (a === '--prepare-only') opts.prepareOnly = true;
    else if (a === '--aspect') opts.aspect = argv[++i] || '';
    else if (a === '--fps') opts.fps = Number(argv[++i] || 0);
    else if (a === '--tts') opts.tts = argv[++i] || 'auto';
    else if (a === '--voice') opts.voice = argv[++i] || 'auto';
    else if (a === '--visual-engine') opts.visualEngine = argv[++i] || 'hybrid';
    else if (a === '--out') opts.out = argv[++i] || '';
    else if (a === '--work') opts.work = argv[++i] || '';
    else if (!a.startsWith('--') && !opts.input) opts.input = a;
  }
  return opts;
}

function resolveInputTarget(rawInput, forceJson) {
  const p = path.resolve(rawInput);
  if (!fs.existsSync(p)) {
    throw new Error(`Input not found: ${rawInput}`);
  }
  const stat = fs.statSync(p);
  if (stat.isDirectory()) {
    const reelPath = path.join(p, 'reel.html');
    const epPath = path.join(p, 'episode.json');
    if (!forceJson && fs.existsSync(reelPath)) {
      return { kind: 'html', file: reelPath, dir: p, name: path.basename(p) };
    }
    if (fs.existsSync(epPath)) {
      return { kind: 'json', file: epPath, dir: p, name: path.basename(p) };
    }
    throw new Error(`Neither reel.html nor episode.json found in directory: ${p}`);
  }
  const lower = p.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    return {
      kind: 'html',
      file: p,
      dir: path.dirname(p),
      name: path.basename(path.dirname(p)) === 'episodes' ? path.basename(p, path.extname(p)) : path.basename(path.dirname(p)),
    };
  }
  return {
    kind: 'json',
    file: p,
    dir: path.dirname(p),
    name: path.basename(path.dirname(p)) === 'episodes' ? path.basename(p, '.json') : path.basename(path.dirname(p)),
  };
}

function findChromeBinary() {
  const candidates = [];
  if (process.env.CHROME) candidates.push(process.env.CHROME);
  if (process.env.CHROMIUM_PATH) candidates.push(process.env.CHROMIUM_PATH);

  const whichNames = [
    'chromium',
    'chromium-browser',
    'google-chrome',
    'google-chrome-stable',
    'msedge',
  ];
  for (const bin of whichNames) {
    try {
      const res = execFileSync('which', [bin], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (res) candidates.push(res.split(/\r?\n/)[0]);
    } catch {
      // not in PATH
    }
  }

  candidates.push(
    '/data/data/com.termux/files/usr/bin/chromium',
    '/data/data/com.termux/files/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium'
  );

  const pwCache = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (fs.existsSync(pwCache)) {
    try {
      for (const entry of fs.readdirSync(pwCache)) {
        if (/^chromium/.test(entry)) {
          candidates.push(path.join(pwCache, entry, 'chrome-linux', 'chrome'));
          candidates.push(path.join(pwCache, entry, 'chrome-linux64', 'chrome'));
          candidates.push(path.join(pwCache, entry, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'));
        }
      }
    } catch {
      // ignore cache scan errors
    }
  }

  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return null;
}

function checkFfmpeg() {
  const res = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  if (res.status !== 0) {
    throw new Error('FFmpeg is not installed or not on PATH. Install ffmpeg first.');
  }
}

function startStaticServer(roots) {
  const mimeMap = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
  };

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
        for (const [prefix, dir] of roots) {
          if (reqPath.startsWith(prefix)) {
            const rel = reqPath.slice(prefix.length).replace(/^\/+/, '');
            const target = path.resolve(dir, rel);
            if (!target.startsWith(path.resolve(dir))) continue;
            if (fs.existsSync(target) && fs.statSync(target).isFile()) {
              const ext = path.extname(target).toLowerCase();
              res.writeHead(200, { 'Content-Type': mimeMap[ext] || 'application/octet-stream' });
              fs.createReadStream(target).pipe(res);
              return;
            }
          }
        }
        res.writeHead(404);
        res.end('Not found');
      } catch (err) {
        res.writeHead(500);
        res.end(String(err));
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function launchCdpBrowser(chromeBin, width, height) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-chrome-'));
  const chromeArgs = [
    '--headless=new',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu-sandbox',
    '--mute-audio',
    '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required',
    `--window-size=${width},${height}`,
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ];

  const proc = spawn(chromeBin, chromeArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out starting Chromium.\n${stderr}`)), 15000);
    const onData = (buf) => {
      const txt = buf.toString();
      stderr += txt;
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    };
    proc.stderr.on('data', onData);
    proc.stdout.on('data', onData);
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chromium exited prematurely (${code}).\n${stderr}`));
    });
  });

  // Connect to first page target via HTTP /json/list
  const parsed = new URL(wsUrl);
  const targetsResp = await fetch(`http://${parsed.host}/json/list`);
  const targets = await targetsResp.json();
  let pageTarget = targets.find((t) => t.type === 'page');
  if (!pageTarget) {
    const created = await fetch(`http://${parsed.host}/json/new?about:blank`, { method: 'PUT' });
    pageTarget = await created.json();
  }

  if (typeof globalThis.WebSocket !== 'function') {
    throw new Error('Node 22+ built-in WebSocket required for zero-dep CDP rendering.');
  }

  const ws = new globalThis.WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', (e) => reject(new Error(`CDP WebSocket error: ${e.message || 'failed'}`)), { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const waiters = [];

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`CDP ${msg.error.message}`));
      else resolve(msg.result);
    } else if (msg.method) {
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].method === msg.method) {
          const w = waiters.splice(i, 1)[0];
          w.resolve(msg.params);
        }
      }
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const waitForEvent = (method, timeoutMs = 15000) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${method}`)), timeoutMs);
      waiters.push({
        method,
        resolve: (params) => {
          clearTimeout(timer);
          resolve(params);
        },
      });
    });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });

  return {
    send,
    waitForEvent,
    async evalAsync(expression) {
      const res = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (res.exceptionDetails) {
        const msg = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'JS error in page';
        throw new Error(msg);
      }
      return res.result?.value;
    },
    async close() {
      try {
        ws.close();
      } catch {}
      try {
        proc.kill('SIGKILL');
      } catch {}
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true });
      } catch {}
    },
  };
}

async function renderUrlToMp4({ browser, pageUrl, durations, totalDuration, fps, width, height, audioWav, outMp4, draft }) {
  const loadDone = browser.waitForEvent('Page.loadEventFired', 20000);
  await browser.send('Page.navigate', { url: pageUrl });
  await loadDone;

  // Give fonts & initial module scripts a brief beat to settle
  await browser.evalAsync(`(async () => {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]);
    }
    if (Array.isArray(${JSON.stringify(durations)}) && ${JSON.stringify(durations)}.length && typeof window.setTimeline === 'function') {
      window.setTimeline(${JSON.stringify(durations)});
    }
    if (typeof window.seek === 'function') {
      await window.seek(0);
    }
    return true;
  })()`);

  const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));
  fs.mkdirSync(path.dirname(outMp4), { recursive: true });

  const ffArgs = [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'png',
    '-r', String(fps),
    '-i', 'pipe:0',
  ];

  const hasAudio = audioWav && fs.existsSync(audioWav);
  if (hasAudio) {
    ffArgs.push('-i', audioWav);
  }

  ffArgs.push(
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-preset', draft ? 'veryfast' : 'medium',
    '-crf', draft ? '24' : '18',
    '-vf', `scale=${width}:${height}:flags=lanczos`,
  );

  if (hasAudio) {
    ffArgs.push(
      '-c:a', 'aac',
      '-b:a', '192k',
      '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
      '-shortest'
    );
  } else {
    ffArgs.push('-an');
  }

  ffArgs.push('-movflags', '+faststart', outMp4);

  const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
  let ffErr = '';
  ff.stderr.on('data', (d) => {
    ffErr += d.toString();
  });

  const startedAt = Date.now();
  for (let f = 0; f < totalFrames; f++) {
    const t = Math.min(totalDuration, f / fps);
    await browser.evalAsync(`(async () => {
      if (typeof window.seek === 'function') {
        await window.seek(${t.toFixed(6)});
      } else if (typeof window.__hfSeek === 'function') {
        await window.__hfSeek(${t.toFixed(6)});
      } else {
        document.getAnimations().forEach((a) => { a.currentTime = ${(t * 1000).toFixed(3)}; });
      }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return true;
    })()`);

    const shot = await browser.send('Page.captureScreenshot', { format: 'png' });
    const buf = Buffer.from(shot.data, 'base64');
    if (!ff.stdin.write(buf)) {
      await new Promise((r) => ff.stdin.once('drain', r));
    }

    if (f % Math.max(1, fps * 2) === 0 || f === totalFrames - 1) {
      const pct = Math.round(((f + 1) / totalFrames) * 100);
      const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
      process.stdout.write(`\r[render_local] Frame ${f + 1}/${totalFrames} (${pct}%) — ${elapsed}s elapsed`);
    }
  }
  process.stdout.write('\n');
  ff.stdin.end();

  await new Promise((resolve, reject) => {
    ff.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg failed with exit code ${code}:\n${ffErr.slice(-1500)}`));
    });
  });
}

async function main() {
  const opts = parseCli(process.argv);
  if (opts.help || !opts.input) {
    printHelp();
    process.exit(opts.help ? 0 : 1);
  }

  checkFfmpeg();
  const target = resolveInputTarget(opts.input, opts.forceJson);
  const aspect = opts.aspect === '16:9' || opts.aspect === '9:16'
    ? opts.aspect
    : target.kind === 'html'
    ? '9:16'
    : '16:9';
  const fps = opts.fps > 0 ? opts.fps : opts.draft ? 24 : 30;
  const width = aspect === '9:16' ? 1080 : 1920;
  const height = aspect === '9:16' ? 1920 : 1080;
  const workDir = path.resolve(opts.work || path.join(ROOT, 'out', `local_${target.name}`));
  const audioDir = path.join(workDir, 'audio');
  const defaultOut = path.join(ROOT, 'out', `${target.name}_${aspect.replace(':', 'x')}.mp4`);
  const outMp4 = path.resolve(opts.out || defaultOut);
  fs.mkdirSync(workDir, { recursive: true });

  console.log(`[render_local] Target: ${path.relative(ROOT, target.file)} (${target.kind.toUpperCase()}, ${width}x${height} @ ${fps}fps)`);

  // Step 1: Validate & auto-heal smart typography
  execFileSync('node', [path.join(ROOT, 'pipeline/01_validate.mjs'), target.file, '--fix'], {
    stdio: 'inherit',
  });

  // Step 2: Synthesize voiceover + real durations unless --tts none
  let timings = null;
  const voiceWav = path.join(audioDir, 'voice_master.wav');
  const timingsPath = path.join(audioDir, 'timings.json');
  if (opts.tts !== 'none') {
    const pyArgs = [
      path.join(ROOT, 'pipeline/02_audio.py'),
      target.file,
      '--out', audioDir,
      '--cache', path.join(ROOT, '.cache/tts'),
      '--tts-engine', opts.tts,
      '--tts-voice', opts.voice,
    ];
    if (opts.batchGemini) pyArgs.push('--batch-gemini');
    try {
      execFileSync('python3', pyArgs, { stdio: 'inherit' });
      if (fs.existsSync(timingsPath)) {
        timings = JSON.parse(fs.readFileSync(timingsPath, 'utf-8'));
      }
    } catch (err) {
      console.warn(`[render_local] Warning: TTS step failed (${err.message}). Continuing with silent timeline.`);
    }
  }

  // Step 3: Prepare renderable scene/reel artifacts
  let htmlEntries = [];
  if (target.kind === 'html') {
    const fallbackDur = 18;
    const durs = Array.isArray(timings?.durations) ? timings.durations : [];
    const total = Number(timings?.total_duration || durs.reduce((a, b) => a + b, 0) || fallbackDur);
    const relFromRoot = path.relative(ROOT, target.file);
    const isInsideRoot = relFromRoot && !relFromRoot.startsWith('..') && !path.isAbsolute(relFromRoot);
    htmlEntries.push({
      urlPath: isInsideRoot ? `/${relFromRoot.split(path.sep).join('/')}` : `/target/${path.basename(target.file)}`,
      durations: durs,
      totalDuration: total,
      outMp4,
      audioWav: fs.existsSync(voiceWav) ? voiceWav : '',
    });
  } else {
    const ep = JSON.parse(fs.readFileSync(target.file, 'utf-8'));
    const scenesDir = path.join(workDir, 'scenes');
    const chunksDir = path.join(workDir, 'chunks');
    fs.mkdirSync(scenesDir, { recursive: true });
    fs.mkdirSync(chunksDir, { recursive: true });

    for (let idx = 0; idx < ep.scenes.length; idx++) {
      const sc = ep.scenes[idx];
      const scOut = path.join(scenesDir, `${String(idx).padStart(3, '0')}_${sc.id}`);
      const buildArgs = [
        path.join(ROOT, 'pipeline/04_build_scene.mjs'),
        target.file,
        '--scene', sc.id,
        '--aspect', aspect,
        '--visual-engine', opts.visualEngine,
        '--out', scOut,
      ];
      if (fs.existsSync(timingsPath)) {
        buildArgs.push('--timings', timingsPath);
      }
      execFileSync('node', buildArgs, { stdio: 'inherit' });
      const dur = Number(timings?.scenes?.[idx]?.duration || sc.duration_sec || 5);
      htmlEntries.push({
        id: sc.id,
        idx,
        urlPath: `/work/scenes/${String(idx).padStart(3, '0')}_${sc.id}/index.html`,
        durations: [dur],
        totalDuration: dur,
        outMp4: path.join(chunksDir, `${String(idx).padStart(3, '0')}_${sc.id}.mp4`),
        audioWav: '',
      });
    }
  }

  if (opts.prepareOnly) {
    console.log(`[render_local] Prepared artifacts in ${workDir}. Skipping Chromium capture (--prepare-only).`);
    return;
  }

  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    console.log('\n[render_local] No Chromium/Chrome binary found on this machine.');
    console.log(`[render_local] Prepared audio & scene HTML in: ${workDir}`);
    console.log('[render_local] To finish MP4 rendering locally:');
    console.log('  - Linux / macOS: install Chromium or Chrome, or run `npx playwright install chromium`');
    console.log('  - Android Termux: `pkg install chromium ffmpeg nodejs-lts`');
    console.log(`  - Custom path:   CHROME=/path/to/chromium npm run render:local -- ${opts.input}`);
    process.exit(2);
  }

  console.log(`[render_local] Using browser: ${chromeBin}`);
  const { server, port } = await startStaticServer([
    ['/target/', target.dir],
    ['/work/', workDir],
    ['/_core/', path.join(ROOT, 'templates', '_core')],
    ['/templates/', path.join(ROOT, 'templates')],
    ['/', ROOT],
  ]);
  const browser = await launchCdpBrowser(chromeBin, width, height);

  try {
    for (const entry of htmlEntries) {
      const url = `http://127.0.0.1:${port}${entry.urlPath}`;
      if (entry.id) {
        console.log(`[render_local] Rendering scene ${entry.idx + 1}/${htmlEntries.length}: ${entry.id} (${entry.totalDuration.toFixed(2)}s)`);
      }
      await renderUrlToMp4({
        browser,
        pageUrl: url,
        durations: entry.durations,
        totalDuration: entry.totalDuration,
        fps,
        width,
        height,
        audioWav: entry.audioWav,
        outMp4: entry.outMp4,
        draft: opts.draft,
      });
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (target.kind === 'json') {
    const releaseDir = path.join(workDir, 'release');
    const chunksDir = path.join(workDir, 'chunks');
    if (fs.existsSync(timingsPath)) {
      execFileSync('node', [
        path.join(ROOT, 'pipeline/05_stitch_mix.mjs'),
        '--episode', target.file,
        '--chunks', chunksDir,
        '--audio', audioDir,
        '--out', releaseDir,
        '--aspect', aspect,
      ], { stdio: 'inherit' });
      const tag = aspect.replace(':', 'x');
      const stitched = path.join(releaseDir, `${JSON.parse(fs.readFileSync(target.file, 'utf-8')).id}_${tag}.mp4`);
      if (fs.existsSync(stitched)) {
        fs.mkdirSync(path.dirname(outMp4), { recursive: true });
        fs.copyFileSync(stitched, outMp4);
      }
    } else {
      const listPath = path.join(workDir, 'concat_silent.txt');
      fs.writeFileSync(
        listPath,
        htmlEntries.map((e) => `file '${e.outMp4.replace(/'/g, "'\\''")}'`).join('\n') + '\n',
        'utf-8'
      );
      fs.mkdirSync(path.dirname(outMp4), { recursive: true });
      execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', '-movflags', '+faststart', outMp4], {
        stdio: 'inherit',
      });
    }
  }

  console.log(`\n[render_local] Rendered MP4 ready: ${outMp4}`);
}

main().catch((err) => {
  console.error(`[render_local] ERROR: ${err?.message || err}`);
  process.exit(1);
});
