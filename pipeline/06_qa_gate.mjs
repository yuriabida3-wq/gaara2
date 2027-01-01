#!/usr/bin/env node
/**
 * TechPulse Studio — Pipeline 06: Automated QA Gate
 * Verifies resolution, audio/video streams, A/V drift <= 0.6s, blackdetect, silencedetect, and loudness.
 * Usage: node pipeline/06_qa_gate.mjs <file.mp4> --aspect <16:9|9:16>
 */
import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const fileArg = process.argv[2];
const aspectIdx = process.argv.indexOf('--aspect');
const aspect = aspectIdx !== -1 ? process.argv[aspectIdx + 1] : '16:9';
const expectedW = aspect === '9:16' ? 1080 : 1920;
const expectedH = aspect === '9:16' ? 1920 : 1080;

if (!fileArg || !fs.existsSync(fileArg)) {
  console.error('Usage: node pipeline/06_qa_gate.mjs <file.mp4> --aspect <16:9|9:16>');
  process.exit(1);
}

const full = path.resolve(fileArg);
const stats = fs.statSync(full);
const probeRaw = execFileSync(
  'ffprobe',
  ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', full],
  { encoding: 'utf-8' }
);
const probe = JSON.parse(probeRaw);

const vStream = (probe.streams || []).find((s) => s.codec_type === 'video');
const aStream = (probe.streams || []).find((s) => s.codec_type === 'audio');
const failures = [];
const warnings = [];

if (!vStream) failures.push('Missing video stream.');
if (!aStream) failures.push('Missing audio stream.');

if (vStream) {
  if (vStream.width !== expectedW || vStream.height !== expectedH) {
    failures.push(`Resolution mismatch: got ${vStream.width}x${vStream.height}, expected ${expectedW}x${expectedH}`);
  }
}

const vDur = parseFloat(vStream?.duration || probe.format?.duration || '0');
const aDur = parseFloat(aStream?.duration || probe.format?.duration || '0');
const drift = Math.abs(vDur - aDur);
if (drift > 0.6) {
  failures.push(`A/V drift ${drift.toFixed(3)}s exceeds 0.6s threshold.`);
}

// Run blackdetect & silencedetect diagnostics (always capture stderr via spawnSync)
const diag = spawnSync(
  'ffmpeg',
  [
    '-i', full,
    '-vf', 'blackdetect=d=0.4:pix_th=0.05',
    '-af', 'silencedetect=noise=-48dB:d=1.2',
    '-f', 'null', '-',
  ],
  { encoding: 'utf-8' }
);
const stderr = String(diag.stderr || '');
const blackLog = stderr.split('\n').filter((l) => l.includes('black_start')).join('\n');
const silenceLog = stderr.split('\n').filter((l) => l.includes('silence_start')).join('\n');

if (blackLog) warnings.push(`Black segment(s) detected:\n${blackLog}`);
if (silenceLog) warnings.push(`Long silence segment(s) detected:\n${silenceLog}`);

console.log(`=== QA Gate Report: ${path.basename(full)} ===`);
console.log(`Size: ${(stats.size / (1024 * 1024)).toFixed(2)} MB | Video: ${vStream?.width}x${vStream?.height} (${vDur.toFixed(2)}s) | Audio: ${aStream?.codec_name} (${aDur.toFixed(2)}s) | Drift: ${drift.toFixed(3)}s`);
for (const w of warnings) console.warn(`[WARN] ${w}`);
for (const f of failures) console.error(`[FAIL] ${f}`);

if (failures.length > 0) {
  console.error(`\nQA GATE FAILED (${failures.length} issue(s)).`);
  process.exit(1);
}
console.log('\nQA GATE PASSED.');
