#!/usr/bin/env node
/**
 * TechPulse Studio — Pipeline 05: Lossless Concat + Single Master Audio Mix + Auto-Shorts + youtube_meta.txt
 * Usage:
 *   node pipeline/05_stitch_mix.mjs --episode <episode.json> --chunks <dir> --audio <audio_dir> --out <out_dir> --aspect <16:9|9:16>
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { sanitizeJsonText } from './01_validate.mjs';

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

  const rawEp = fs.readFileSync(path.resolve(args.episode), 'utf-8');
  let episode;
  try {
    episode = JSON.parse(rawEp);
  } catch {
    episode = JSON.parse(sanitizeJsonText(rawEp).text);
  }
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

  function probeDuration(filePath, fallback, streamType = '') {
    try {
      const argsList = ['-v', 'error'];
      if (streamType) argsList.push('-select_streams', `${streamType}:0`, '-show_entries', 'stream=duration');
      else argsList.push('-show_entries', 'format=duration');
      argsList.push('-of', 'default=noprint_wrappers=1:nokey=1', filePath);
      const out = execFileSync('ffprobe', argsList, { encoding: 'utf-8' }).trim().split(/\s+/)[0];
      const val = parseFloat(out);
      if (Number.isFinite(val) && val > 0.05) return val;
      if (streamType) return probeDuration(filePath, fallback, '');
      return fallback;
    } catch {
      return fallback;
    }
  }

  // Ensure every rendered chunk matches its exact audio duration from timings.json
  // so scene cuts NEVER drift ahead of the voiceover and cut off speech.
  const normDir = path.join(outDir, `_norm_${aspectTag}`);
  const tempNormFiles = [];
  const alignedMp4Files = mp4Files.map((file, idx) => {
    const targetDur = Number(timings.scenes?.[idx]?.duration || episode.scenes[idx]?.duration_sec || 4);
    const actualDur = probeDuration(file, targetDur, 'v');
    const diff = targetDur - actualDur;
    if (diff > 0.03) {
      // Chunk rendered slightly shorter than voice — clone-pad last frame instead of drifting early.
      fs.mkdirSync(normDir, { recursive: true });
      const padded = path.join(normDir, `${String(idx).padStart(3, '0')}_pad.mp4`);
      console.log(`[stitch] Scene ${idx} chunk short by ${diff.toFixed(3)}s (${actualDur.toFixed(3)}s < ${targetDur.toFixed(3)}s) — cloning tail frame.`);
      runFfmpeg([
        '-y',
        '-i',
        file,
        '-vf',
        `tpad=stop_mode=clone:stop_duration=${(diff + 0.05).toFixed(3)}`,
        '-t',
        targetDur.toFixed(3),
        '-an',
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '17',
        '-pix_fmt',
        'yuv420p',
        padded,
      ]);
      tempNormFiles.push(padded);
      return padded;
    }
    if (diff < -0.08) {
      // Chunk slightly longer than voice — trim trailing silent video frames only (never audio).
      fs.mkdirSync(normDir, { recursive: true });
      const trimmed = path.join(normDir, `${String(idx).padStart(3, '0')}_trim.mp4`);
      console.log(`[stitch] Scene ${idx} chunk long by ${Math.abs(diff).toFixed(3)}s (${actualDur.toFixed(3)}s > ${targetDur.toFixed(3)}s) — aligning to audio.`);
      runFfmpeg([
        '-y',
        '-i',
        file,
        '-t',
        targetDur.toFixed(3),
        '-an',
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '17',
        '-pix_fmt',
        'yuv420p',
        trimmed,
      ]);
      tempNormFiles.push(trimmed);
      return trimmed;
    }
    return file;
  });

  function writeConcatAndCopy(files, dest) {
    const listPath = path.join(outDir, `concat_${aspectTag}.txt`);
    fs.writeFileSync(
      listPath,
      files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n') + '\n',
      'utf-8'
    );
    try {
      runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-an', '-c:v', 'copy', dest]);
    } catch {
      // Mixed encoder params across normalized vs raw chunks — safe re-encode fallback.
      const inputsArr = [];
      const concatIn = files.map((f, i) => {
        inputsArr.push('-i', f);
        return `[${i}:v]setsar=1[v${i}]`;
      });
      const vLabels = files.map((_, i) => `[v${i}]`).join('');
      runFfmpeg([
        '-y',
        ...inputsArr,
        '-filter_complex',
        `${concatIn.join(';')};${vLabels}concat=n=${files.length}:v=1:a=0[vout]`,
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
        dest,
      ]);
    }
  }

  // 1. Stitch video chunks (lossless copy by default, or drift-free xfade dissolve when TRANSITION_MODE=xfade)
  const silentVideo = path.join(outDir, `video_silent_${aspectTag}.mp4`);
  const useXfade = process.env.TRANSITION_MODE === 'xfade' && alignedMp4Files.length >= 2;
  if (useXfade) {
    try {
      const fadeDur = 0.22;
      const durs = alignedMp4Files.map((file, idx) =>
        probeDuration(file, Number(timings.scenes?.[idx]?.duration || episode.scenes[idx]?.duration_sec || 4), 'v')
      );
      const fInputs = [];
      alignedMp4Files.forEach((f) => fInputs.push('-i', f));
      const filterChain = [];
      // Clone-pad each clip except the last by fadeDur so xfade NEVER shrinks total video duration
      // or drifts scenes earlier relative to voice_master.wav.
      for (let i = 0; i < alignedMp4Files.length; i++) {
        if (i < alignedMp4Files.length - 1) {
          filterChain.push(`[${i}:v]setsar=1,tpad=stop_mode=clone:stop_duration=${fadeDur.toFixed(2)}[p${i}]`);
        } else {
          filterChain.push(`[${i}:v]setsar=1[p${i}]`);
        }
      }
      let prevLabel = '[p0]';
      let offset = durs[0];
      for (let i = 1; i < alignedMp4Files.length; i++) {
        const outLabel = i === alignedMp4Files.length - 1 ? '[vout]' : `[vx${i}]`;
        filterChain.push(`${prevLabel}[p${i}]xfade=transition=fade:duration=${fadeDur.toFixed(2)}:offset=${offset.toFixed(3)}${outLabel}`);
        prevLabel = outLabel;
        offset += durs[i];
      }
      console.log(`[stitch] Applying drift-free ${fadeDur}s xfade transitions across ${alignedMp4Files.length} scenes.`);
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
      writeConcatAndCopy(alignedMp4Files, silentVideo);
    }
  } else {
    writeConcatAndCopy(alignedMp4Files, silentVideo);
  }
  if (tempNormFiles.length > 0) {
    fs.rmSync(normDir, { recursive: true, force: true });
  }

  // 2. Mix ONE continuous voice master + timed studio micro-SFX
  const voiceDur = probeDuration(voiceMaster, Number(timings.total_duration || 0), 'a');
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
      `${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=first:normalize=0:dropout_transition=0[aout]`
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
      ...(voiceDur > 0.1 ? ['-t', voiceDur.toFixed(3)] : []),
      '-ar',
      '48000',
      '-ac',
      '2',
      finalAudio,
    ]);
  } else {
    // voice_master.wav is already normalized to -14 LUFS; keep exact duration without re-running loudnorm.
    fs.copyFileSync(preMusicAudio, finalAudio);
  }
  fs.rmSync(preMusicAudio, { force: true });

  // 3. Guarantee video & audio match length — NEVER cut off the narrator with -shortest!
  let muxVideo = silentVideo;
  let muxAudio = finalAudio;
  const videoDur = probeDuration(silentVideo, voiceDur, 'v');
  const audioDur = probeDuration(finalAudio, voiceDur, 'a');
  const avGap = audioDur - videoDur;
  let paddedVideoPath = '';
  let paddedAudioPath = '';

  if (avGap > 0.02) {
    // Audio is longer than video: freeze/clone the last video frame until the narrator finishes speaking.
    console.log(`[stitch] Audio extends ${avGap.toFixed(3)}s past video — extending last frame so no voice is cut off.`);
    paddedVideoPath = path.join(outDir, `video_padded_${aspectTag}.mp4`);
    runFfmpeg([
      '-y',
      '-i',
      silentVideo,
      '-vf',
      `tpad=stop_mode=clone:stop_duration=${(avGap + 0.08).toFixed(3)}`,
      '-t',
      audioDur.toFixed(3),
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '17',
      '-pix_fmt',
      'yuv420p',
      paddedVideoPath,
    ]);
    muxVideo = paddedVideoPath;
  } else if (avGap < -0.02) {
    // Video is slightly longer than audio: pad silence at end of audio (never chop video or voice).
    paddedAudioPath = path.join(outDir, `audio_padded_${aspectTag}.wav`);
    runFfmpeg([
      '-y',
      '-i',
      finalAudio,
      '-af',
      `apad=whole_dur=${videoDur.toFixed(3)}`,
      '-t',
      videoDur.toFixed(3),
      '-ar',
      '48000',
      '-ac',
      '2',
      paddedAudioPath,
    ]);
    muxAudio = paddedAudioPath;
  }

  // Final mux with AAC 192k + faststart (no -shortest!)
  const finalMp4 = path.join(outDir, `${episode.id}_${aspectTag}.mp4`);
  runFfmpeg([
    '-y',
    '-i',
    muxVideo,
    '-i',
    muxAudio,
    '-map',
    '0:v:0',
    '-map',
    '1:a:0',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    finalMp4,
  ]);
  fs.rmSync(silentVideo, { force: true });
  if (paddedVideoPath) fs.rmSync(paddedVideoPath, { force: true });
  if (paddedAudioPath) fs.rmSync(paddedAudioPath, { force: true });

  // 4. Auto-extract tagged Shorts clips from 9:16 master with slight lead/tail cushion
  if (aspectTag === '9x16') {
    const masterDur = probeDuration(finalMp4, Math.max(videoDur, audioDur), '');
    const shorts = timings.scenes.filter((s) => s.export_short);
    shorts.forEach((sc, i) => {
      const lead = Math.min(0.04, Math.max(0, sc.start));
      const extractStart = Math.max(0, sc.start - lead);
      const extractDur = Math.max(0.5, Math.min(masterDur - extractStart, sc.duration + lead + 0.10));
      const shortOut = path.join(outDir, `${episode.id}_short_${String(i + 1).padStart(2, '0')}_${sc.id}.mp4`);
      runFfmpeg([
        '-y',
        '-ss',
        extractStart.toFixed(3),
        '-t',
        extractDur.toFixed(3),
        '-i',
        finalMp4,
        '-avoid_negative_ts',
        'make_zero',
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
      console.log(`[stitch] Extracted Short: ${shortOut} (${extractDur.toFixed(2)}s)`);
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
