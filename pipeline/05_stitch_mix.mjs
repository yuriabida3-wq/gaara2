#!/usr/bin/env node
/**
 * TechPulse Studio — Pipeline 05: Lossless Concat + Single Master Audio Mix + Auto-Shorts + youtube_meta.txt
 * Usage:
 *   node pipeline/05_stitch_mix.mjs --episode <episode.json> --chunks <dir> --audio <audio_dir> --out <out_dir> --aspect <16:9|9:16>
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      out[argv[i].slice(2)] = argv[++i];
    }
  }
  return out;
}

function fmtChapter(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function runFfmpeg(args) {
  execFileSync('ffmpeg', args, { stdio: 'inherit' });
}

function main() {
  const args = parseArgs(process.argv);
  if (!args.episode || !args.chunks || !args.audio || !args.out) {
    console.error(
      'Usage: node pipeline/05_stitch_mix.mjs --episode <episode.json> --chunks <dir> --audio <audio_dir> --out <out_dir> --aspect <16:9|9:16>'
    );
    process.exit(1);
  }

  const episode = JSON.parse(fs.readFileSync(path.resolve(args.episode), 'utf-8'));
  const audioDir = path.resolve(args.audio);
  const chunksDir = path.resolve(args.chunks);
  const outDir = path.resolve(args.out);
  const aspectTag = args.aspect === '9:16' ? '9x16' : '16x9';
  fs.mkdirSync(outDir, { recursive: true });

  const timings = JSON.parse(fs.readFileSync(path.join(audioDir, 'timings.json'), 'utf-8'));
  const voiceMaster = path.join(audioDir, 'voice_master.wav');
  const sfxDir = path.join(audioDir, 'sfx');

  const mp4Files = episode.scenes.map((scene, idx) => {
    const candidates = [
      path.join(chunksDir, `${String(idx).padStart(3, '0')}_${scene.id}.mp4`),
      path.join(chunksDir, `${scene.id}.mp4`),
    ];
    const found = candidates.find((p) => fs.existsSync(p));
    if (!found) throw new Error(`Missing rendered chunk for scene "${scene.id}" in ${chunksDir}`);
    return found;
  });

  function probeDuration(filePath, fallback) {
    try {
      const out = execFileSync(
        'ffprobe',
        ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
        { encoding: 'utf-8' }
      ).trim();
      const val = parseFloat(out);
      return Number.isFinite(val) && val > 0.1 ? val : fallback;
    } catch {
      return fallback;
    }
  }

  // 1. Stitch video chunks (lossless copy by default, or subtle xfade dissolve when TRANSITION_MODE=xfade)
  const silentVideo = path.join(outDir, `video_silent_${aspectTag}.mp4`);
  const useXfade = process.env.TRANSITION_MODE === 'xfade' && mp4Files.length >= 2;
  if (useXfade) {
    try {
      const fadeDur = 0.22;
      const durs = mp4Files.map((file, idx) =>
        probeDuration(file, Number(timings.scenes?.[idx]?.duration || episode.scenes[idx]?.duration_sec || 4))
      );
      const fInputs = [];
      mp4Files.forEach((f) => fInputs.push('-i', f));
      const filterChain = [];
      let prevLabel = '[0:v]';
      let offset = Math.max(0.2, durs[0] - fadeDur);
      for (let i = 1; i < mp4Files.length; i++) {
        const outLabel = i === mp4Files.length - 1 ? '[vout]' : `[vx${i}]`;
        filterChain.push(`${prevLabel}[${i}:v]xfade=transition=fade:duration=${fadeDur.toFixed(2)}:offset=${offset.toFixed(3)}${outLabel}`);
        prevLabel = outLabel;
        offset += Math.max(0.2, durs[i] - fadeDur);
      }
      console.log(`[stitch] Applying smooth ${fadeDur}s xfade transitions across ${mp4Files.length} scenes.`);
      runFfmpeg([
        '-y',
        ...fInputs,
        '-filter_complex',
        filterChain.join(';'),
        '-map',
        '[vout]',
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        '17',
        '-pix_fmt',
        'yuv420p',
        silentVideo,
      ]);
    } catch (err) {
      console.warn(`[stitch] xfade fallback to lossless concat: ${err.message}`);
      const listPath = path.join(outDir, `concat_${aspectTag}.txt`);
      fs.writeFileSync(
        listPath,
        mp4Files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n') + '\n',
        'utf-8'
      );
      runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', silentVideo]);
    }
  } else {
    const listPath = path.join(outDir, `concat_${aspectTag}.txt`);
    fs.writeFileSync(
      listPath,
      mp4Files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n') + '\n',
      'utf-8'
    );
    runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', silentVideo]);
  }

  // 2. Mix ONE continuous voice master + timed studio micro-SFX
  const inputs = ['-i', voiceMaster];
  const filterParts = [];
  let sfxIndex = 1;
  const mixLabels = ['[0:a]'];

  for (const sc of timings.scenes) {
    const cue = sc.sfx || 'none';
    if (cue === 'none') continue;
    const sfxFile = path.join(sfxDir, `${cue}.wav`);
    if (!fs.existsSync(sfxFile)) continue;
    const delayMs = Math.max(0, Math.round(sc.start * 1000));
    inputs.push('-i', sfxFile);
    const label = `[sfx${sfxIndex}]`;
    filterParts.push(`[${sfxIndex}:a]volume=0.34,adelay=${delayMs}|${delayMs}${label}`);
    mixLabels.push(label);
    sfxIndex++;
  }

  const preMusicAudio = path.join(outDir, `audio_pre_${aspectTag}.wav`);
  const finalAudio = path.join(outDir, `audio_master_${aspectTag}.wav`);
  const musicCandidates = [
    path.resolve(process.cwd(), 'templates/music/bed.mp3'),
    path.resolve(process.cwd(), 'templates/music/bed.wav'),
  ];
  const musicBed = musicCandidates.find((p) => fs.existsSync(p)) || '';
  const hasMusic = Boolean(musicBed) && process.env.DISABLE_MUSIC !== '1';
  const musicVol = Math.max(0.02, Math.min(0.45, Number(process.env.MUSIC_VOLUME || episode.music_volume || 0.15)));

  if (mixLabels.length > 1) {
    filterParts.push(
      `${mixLabels.join('')}amix=inputs=${mixLabels.length}:normalize=0:dropout_transition=0[aout]`
    );
    runFfmpeg([
      '-y',
      ...inputs,
      '-filter_complex',
      filterParts.join(';'),
      '-map',
      '[aout]',
      '-ar',
      '48000',
      '-ac',
      '2',
      preMusicAudio,
    ]);
  } else {
    fs.copyFileSync(voiceMaster, preMusicAudio);
  }

  // Background music auto-ducking (royalty-free bed ships at templates/music/bed.mp3)
  if (hasMusic) {
    console.log(`[stitch] Mixing background music (${musicVol.toFixed(2)} vol, sidechaincompress): ${musicBed}`);
    runFfmpeg([
      '-y',
      '-i',
      preMusicAudio,
      '-stream_loop',
      '-1',
      '-i',
      musicBed,
      '-filter_complex',
      `[1:a]volume=${musicVol.toFixed(3)},aformat=sample_rates=48000:channel_layouts=stereo[bg];` +
        '[0:a]asplit=2[voice][sc];' +
        '[bg][sc]sidechaincompress=threshold=0.035:ratio=7:attack=20:release=380[ducked];' +
        '[voice][ducked]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[master]',
      '-map',
      '[master]',
      '-ar',
      '48000',
      '-ac',
      '2',
      finalAudio,
    ]);
  } else {
    runFfmpeg([
      '-y',
      '-i',
      preMusicAudio,
      '-af',
      'loudnorm=I=-14:TP=-1.5:LRA=11',
      '-ar',
      '48000',
      '-ac',
      '2',
      finalAudio,
    ]);
  }
  fs.rmSync(preMusicAudio, { force: true });

  // 3. Final mux with AAC 192k + faststart
  const finalMp4 = path.join(outDir, `${episode.id}_${aspectTag}.mp4`);
  runFfmpeg([
    '-y',
    '-i',
    silentVideo,
    '-i',
    finalAudio,
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    '-shortest',
    finalMp4,
  ]);
  fs.rmSync(silentVideo, { force: true });

  // 4. Auto-extract tagged Shorts clips from 9:16 master
  if (aspectTag === '9x16') {
    const shorts = timings.scenes.filter((s) => s.export_short);
    shorts.forEach((sc, i) => {
      const shortOut = path.join(outDir, `${episode.id}_short_${String(i + 1).padStart(2, '0')}_${sc.id}.mp4`);
      runFfmpeg([
        '-y',
        '-ss',
        String(sc.start.toFixed(3)),
        '-t',
        String(sc.duration.toFixed(3)),
        '-i',
        finalMp4,
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        '17',
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        '-movflags',
        '+faststart',
        shortOut,
      ]);
      console.log(`[stitch] Extracted Short: ${shortOut}`);
    });
  }

  // 5. Generate youtube_meta.txt with exact chapter timestamps from timings.json
  let lastCh = '';
  const chapters = [];
  for (const sc of timings.scenes) {
    const ch = sc.chapter || (sc.index === 0 ? 'Cold Open' : '');
    if (ch && ch !== lastCh) {
      chapters.push(`${fmtChapter(sc.start)} ${ch}`);
      lastCh = ch;
    }
  }
  const metaText = [
    `=== TECHPULSE STUDIO — YOUTUBE METADATA ===`,
    `Episode: ${episode.id}`,
    `Blueprint: ${episode.style_blueprint || 'ai_grid_farzad'} | Voice Mode: ${episode.voice_mode || 'hybrid_intro_outro'}`,
    ...(episode.signature_test ? [`Signature Segment: ${episode.signature_test}`] : []),
    `Runtime: ${fmtChapter(timings.total_duration)} (${timings.total_duration.toFixed(2)}s)`,
    ``,
    `TITLE OPTIONS:`,
    ...(episode.packaging?.title_options || []).map((t, i) => `${i + 1}. ${t}`),
    ``,
    `THUMBNAIL TEXT: ${episode.packaging?.thumbnail_text || ''}`,
    ``,
    `CHAPTERS:`,
    ...chapters,
    ``,
    `DESCRIPTION:`,
    episode.packaging?.description || '',
    ``,
    ...(episode.community_prompt ? [`PINNED COMMENT QUESTION:`, episode.community_prompt, ``] : []),
    ...(episode.creator_pov ? [`CREATOR POV / HONEST TAKE:`, episode.creator_pov, ``] : []),
    `SOURCES:`,
    ...(episode.sources || []).map((s) => `- [${s.id}] ${s.publisher}: ${s.label} — ${s.url}`),
    ``,
    `TAGS: ${(episode.packaging?.tags || []).join(', ')}`,
    ``,
    `DISCLOSURE & MONETIZATION CHECKLIST:`,
    episode.packaging?.ai_disclosure_note || '',
    `- Confirm YouTube "Altered/Synthetic Content" box matches your voice/visuals.`,
    `- Replace any placeholder visuals with real receipts/screenshots where available.`,
  ].join('\n');

  fs.writeFileSync(path.join(outDir, 'youtube_meta.txt'), metaText, 'utf-8');
  console.log(`[stitch] Master ready: ${finalMp4}`);
}

main();
