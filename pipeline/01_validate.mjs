#!/usr/bin/env node
/**
 * TechPulse Studio — Pipeline 01: Resilient Episode & HTML Reel Validator
 * Usage:
 *   node pipeline/01_validate.mjs episodes/<id>/episode.json [--fix]
 *   node pipeline/01_validate.mjs episodes/<id>/reel.html
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ALLOWED_TYPES = new Set([
  'hook_slam',
  'vs_battle',
  'big_stat',
  'bench_race',
  'headline_zoom',
  'terminal_demo',
  'tweet_card',
  'evidence_pan',
  'timeline_node',
  'chapter_bumper',
]);

const ALLOWED_BACKDROPS = new Set(['auto', 'studio', 'space', 'ai', 'finance', 'nature']);
const ALLOWED_BLUEPRINTS = new Set(['ai_grid_farzad', 'head_to_head', 'deep_explainer', 'post_mortem']);
const ALLOWED_VOICE_MODES = new Set(['human_only', 'hybrid_intro_outro', 'synthetic_disclosed']);
const ALLOWED_FOOTAGE_MODES = new Set(['spotlight_card', 'split_compare', 'punch_cutaway', 'backdrop_scrim']);
const ALLOWED_CROP_FOCUS = new Set(['auto_track', 'center', 'left', 'right', 'top']);
const ALLOWED_TRANSITIONS = new Set(['cut', 'fade', 'slide', 'zoom', 'wipe']);
const ALLOWED_CAMERA = new Set(['static', 'ken_burns_in', 'ken_burns_out', 'pan_left', 'pan_right', 'drift']);
const OWNED_LICENSE_RE = /\b(own|public domain|nasa|creative commons|cc-by|cc0|pixabay|pexels|wikimedia|openverse|library)\b/i;

const BANNED_INTROS = [
  'welcome back',
  'hey guys',
  'in this video',
  "what's up everyone",
  'before we get started',
  'smash that like',
];

export function sanitizeJsonText(raw) {
  const notes = [];
  let s = String(raw || '').replace(/^\uFEFF/, '');
  const zw = s.match(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g);
  if (zw) {
    notes.push(`Removed ${zw.length} invisible zero-width/bidi character(s).`);
    s = s.replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '');
  }

  let out = '';
  let inStr = false;
  let esc = false;
  let fixedCtrl = 0;
  let fixedQuotes = 0;
  let fixedPunct = 0;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const code = s.charCodeAt(i);
    if (!inStr) {
      if (ch === '\u201C' || ch === '\u201D') {
        out += '"';
        inStr = true;
        fixedQuotes++;
        continue;
      }
      if (ch === '"') {
        inStr = true;
        out += ch;
        continue;
      }
      if (code === 0x00a0) {
        out += ' ';
        continue;
      }
      out += ch;
      continue;
    }

    if (esc) {
      out += ch;
      esc = false;
      continue;
    }
    if (ch === '\\') {
      out += ch;
      esc = true;
      continue;
    }
    if (ch === '"') {
      out += ch;
      inStr = false;
      continue;
    }
    if (ch === '\u201D') {
      const rest = s.slice(i + 1).trimStart();
      if (/^[,}\]:]/.test(rest)) {
        out += '"';
        inStr = false;
        fixedQuotes++;
        continue;
      }
    }
    if (code < 0x20) {
      if (ch === '\n') out += '\\n';
      else if (ch === '\r') {
        if (s[i + 1] === '\n') continue;
        out += '\\n';
      } else if (ch === '\t') out += '\\t';
      fixedCtrl++;
      continue;
    }
    if (ch === '\u201C' || ch === '\u201D') {
      out += '\\"';
      fixedQuotes++;
      continue;
    }
    if (ch === '\u2018' || ch === '\u2019') {
      out += "'";
      fixedQuotes++;
      continue;
    }
    if (ch === '\u2026') {
      out += '...';
      fixedPunct++;
      continue;
    }
    if (ch === '\u2014' || ch === '\u2013') {
      out += '-';
      fixedPunct++;
      continue;
    }
    out += ch;
  }

  if (fixedCtrl) notes.push(`Escaped/removed ${fixedCtrl} raw control char(s) inside string literals.`);
  if (fixedQuotes) notes.push(`Normalized ${fixedQuotes} AI smart quote(s).`);
  if (fixedPunct) notes.push(`Normalized ${fixedPunct} Unicode ellipsis/dash character(s).`);

  const cleaned = out.replace(/,(\s*[}\]])/g, '$1');
  if (cleaned !== out) notes.push('Removed trailing comma(s) before closing bracket.');

  return { text: cleaned, notes };
}

export function formatJsonError(text, err, filePath) {
  const m = String(err.message).match(/position\s+(\d+)/i);
  const pos = m ? Number(m[1]) : -1;
  if (pos < 0) return `[JSON ERROR] ${filePath}: ${err.message}`;

  const upTo = text.slice(0, pos);
  const lines = upTo.split('\n');
  const lineNo = lines.length;
  const colNo = lines[lines.length - 1].length + 1;
  const allLines = text.split('\n');
  const start = Math.max(0, lineNo - 3);
  const end = Math.min(allLines.length, lineNo + 2);

  let cause = 'Check for unescaped quote, missing comma, or truncated AI output.';
  if (/control character/i.test(err.message)) {
    cause = 'Literal newline, tab, or binary control byte inside a quoted JSON string.';
  } else if (/expected ','|after property/i.test(err.message)) {
    cause = 'Unescaped quote inside a string, or missing comma between fields.';
  } else if (/unexpected end/i.test(err.message)) {
    cause = 'File appears truncated (AI likely hit its output token limit).';
  }

  const excerpt = allLines
    .slice(start, end)
    .map((ln, idx) => {
      const n = start + idx + 1;
      const marker = n === lineNo ? '>' : ' ';
      const ptr = n === lineNo ? `\n        ${' '.repeat(Math.max(0, colNo - 1))}^ (col ${colNo})` : '';
      return `${marker} ${String(n).padStart(4)} | ${ln}${ptr}`;
    })
    .join('\n');

  return `[JSON ERROR] ${filePath}:${lineNo}:${colNo}\n  Cause: ${cause}\n  Message: ${err.message}\n\n${excerpt}`;
}

function validateHtmlReel(resolved, html) {
  const errors = [];
  const warnings = [];
  if (!/<html[\s>]/i.test(html) || !/<\/html>/i.test(html)) {
    errors.push('HTML reel must contain <html>...</html>.');
  }
  if (!/window\.SCENES\s*=/.test(html)) {
    warnings.push('Missing window.SCENES = [...] array — timeline & voice duration sync will fallback to whole-clip timing.');
  }
  if (!/(?:window\.)?seek\s*=\s*/.test(html) && !/function\s+seek\s*\(/.test(html)) {
    errors.push('Missing deterministic frame hook window.seek(t).');
  }
  if (!/setTimeline/.test(html)) {
    warnings.push('Missing window.setTimeline(durations) hook — scene timing will not stretch to voiceover length.');
  }
  console.log(`=== HTML Reel Validation: ${path.basename(resolved)} ===`);
  for (const w of warnings) console.warn(`  [WARN]  ${w}`);
  for (const e of errors) console.error(`  [ERROR] ${e}`);
  if (errors.length > 0) {
    console.error(`\nFAILED with ${errors.length} error(s).`);
    process.exit(1);
  }
  console.log(`\nPASSED (${warnings.length} warning(s)).`);
}

function main() {
  const args = process.argv.slice(2);
  const fixMode = args.includes('--fix');
  const epPath = args.find((a) => !a.startsWith('--'));

  if (!epPath) {
    console.error('Usage: node pipeline/01_validate.mjs <episode.json | reel.html> [--fix]');
    process.exit(1);
  }

  const resolved = path.resolve(process.cwd(), epPath);
  if (!fs.existsSync(resolved)) {
    console.error(`File not found: ${resolved}`);
    process.exit(1);
  }

  const rawText = fs.readFileSync(resolved, 'utf-8');
  if (resolved.endsWith('.html') || resolved.endsWith('.htm')) {
    validateHtmlReel(resolved, rawText);
    return;
  }

  let episode;
  try {
    episode = JSON.parse(rawText);
  } catch (firstErr) {
    const { text: repairedText, notes } = sanitizeJsonText(rawText);
    try {
      episode = JSON.parse(repairedText);
      console.warn(`[validate] Auto-repaired JSON typography/control chars in ${epPath}:`);
      for (const n of notes) console.warn(`  - ${n}`);
      if (fixMode) {
        fs.writeFileSync(resolved, JSON.stringify(episode, null, 2) + '\n', 'utf-8');
        console.warn(`  [validate] Wrote normalized JSON back to ${epPath}`);
      }
    } catch (secondErr) {
      console.error(formatJsonError(repairedText, secondErr, epPath));
      process.exit(1);
    }
  }

  const errors = [];
  const warnings = [];

  for (const field of ['id', 'title', 'slug', 'topic', 'format', 'accent', 'sources', 'packaging', 'scenes']) {
    if (!(field in episode)) errors.push(`Missing required root field "${field}"`);
  }

  if (!['short', 'long'].includes(episode.format)) {
    errors.push(`Invalid format "${episode.format}" (expected "short" | "long")`);
  }
  if (!['auto', 'cyan', 'red', 'amber', 'violet'].includes(episode.accent) && !/^#[0-9a-fA-F]{6}$/.test(String(episode.accent || ''))) {
    errors.push(`Invalid accent "${episode.accent}" (expected auto|cyan|red|amber|violet or #RRGGBB hex)`);
  }
  if (episode.backdrop_theme && !ALLOWED_BACKDROPS.has(episode.backdrop_theme)) {
    errors.push(`Invalid backdrop_theme "${episode.backdrop_theme}"`);
  }
  if (episode.style_blueprint && !ALLOWED_BLUEPRINTS.has(episode.style_blueprint)) {
    errors.push(`Invalid style_blueprint "${episode.style_blueprint}"`);
  }
  if (episode.voice_mode && !ALLOWED_VOICE_MODES.has(episode.voice_mode)) {
    errors.push(`Invalid voice_mode "${episode.voice_mode}"`);
  }
  if (episode.visual_engine && !['auto', 'hybrid', 'cards', 'stickman', 'whiteboard', 'kinetic'].includes(episode.visual_engine)) {
    errors.push(`Invalid visual_engine "${episode.visual_engine}"`);
  }
  if (episode.style_pack && !['editorial_news', 'clean_doc', 'paper_sketch', 'chalkboard', 'minimal_editorial', 'blueprint'].includes(episode.style_pack)) {
    warnings.push(`Unknown style_pack "${episode.style_pack}" — falling back to editorial_news.`);
  }

  const sourceIds = new Set();
  if (!Array.isArray(episode.sources) || episode.sources.length === 0) {
    errors.push('sources[] must contain at least one verified source.');
  } else {
    for (const s of episode.sources) {
      if (!s.id || sourceIds.has(s.id)) errors.push(`Duplicate or empty source id "${s.id}"`);
      sourceIds.add(s.id);
      if (!s.url || !/^https?:\/\//.test(s.url)) warnings.push(`Source "${s.id}" should use an http(s) URL.`);
    }
  }

  const sceneIds = new Set();
  const typesUsed = new Set();
  let prevType = '';
  let hasCaveat = false;
  let shortCount = 0;
  let totalDuration = 0;
  const sourceClipTotals = {};

  if (!Array.isArray(episode.scenes) || episode.scenes.length < 2) {
    errors.push('scenes[] must have at least 2 scenes.');
  } else {
    episode.scenes.forEach((sc, i) => {
      totalDuration += Number(sc.duration_sec) || 0;
      if (sc.export_short) shortCount++;
      if (sc.data?.caveat && sc.data.caveat.trim().length > 8) hasCaveat = true;
      typesUsed.add(sc.type);

      if (!sc.id || sceneIds.has(sc.id)) errors.push(`Scene #${i + 1} missing or duplicate id "${sc.id}"`);
      sceneIds.add(sc.id);

      if (!ALLOWED_TYPES.has(sc.type)) {
        warnings.push(`Scene "${sc.id}" uses non-standard type "${sc.type}" — rendering with hybrid fallback.`);
      }
      if (sc.type === prevType) {
        warnings.push(`Scene "${sc.id}" repeats previous layout "${sc.type}" back-to-back.`);
      }
      prevType = sc.type;

      if (!Number.isFinite(sc.duration_sec) || sc.duration_sec < 1.5 || sc.duration_sec > 45) {
        errors.push(`Scene "${sc.id}" duration_sec must be between 1.5 and 45.`);
      }
      if (sc.transition_in && !ALLOWED_TRANSITIONS.has(sc.transition_in)) {
        warnings.push(`Scene "${sc.id}" has unknown transition_in "${sc.transition_in}".`);
      }
      if (sc.camera_motion && !ALLOWED_CAMERA.has(sc.camera_motion)) {
        warnings.push(`Scene "${sc.id}" has unknown camera_motion "${sc.camera_motion}".`);
      }
      if (sc.type !== 'chapter_bumper') {
        if (!Array.isArray(sc.source_ids) || sc.source_ids.length === 0) {
          warnings.push(`Scene "${sc.id}" (${sc.type}) has no source_ids citation.`);
        } else {
          for (const sid of sc.source_ids) {
            if (!sourceIds.has(sid)) errors.push(`Scene "${sc.id}" cites unknown source_id "${sid}"`);
          }
        }
      }
      if (i <= 1) {
        const lower = (sc.narration || '').toLowerCase();
        for (const phrase of BANNED_INTROS) {
          if (lower.includes(phrase)) errors.push(`Opening scene "${sc.id}" uses banned intro phrase "${phrase}".`);
        }
      }
      if (!sc.data?.headline?.trim()) errors.push(`Scene "${sc.id}" missing data.headline.`);
      if (sc.hero_media?.url && !/^(https?:\/\/|\/|data:image\/)/.test(sc.hero_media.url)) {
        errors.push(`Scene "${sc.id}" has unsafe hero_media.url scheme.`);
      }
      if (sc.locked_media?.url && !/^(https?:\/\/|\/|data:image\/)/.test(sc.locked_media.url)) {
        errors.push(`Scene "${sc.id}" has unsafe locked_media.url scheme.`);
      }
      if (sc.footage_clip) {
        const fc = sc.footage_clip;
        const start = Number(fc.start_sec);
        const end = Number(fc.end_sec);
        if (!fc.source_file || !String(fc.source_file).trim()) errors.push(`Scene "${sc.id}" footage_clip missing source_file.`);
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
          errors.push(`Scene "${sc.id}" footage_clip has invalid range (${fc.start_sec}s -> ${fc.end_sec}s).`);
        } else {
          const clipLen = end - start;
          const isOwnedOrPd = OWNED_LICENSE_RE.test(String(fc.license_note || ''));
          if (!isOwnedOrPd && fc.source_file) {
            const key = String(fc.source_file).trim();
            sourceClipTotals[key] = (sourceClipTotals[key] || 0) + clipLen;
          }
        }
        if (fc.display_mode && !ALLOWED_FOOTAGE_MODES.has(fc.display_mode)) errors.push(`Unknown footage display_mode "${fc.display_mode}".`);
        if (fc.crop_focus && !ALLOWED_CROP_FOCUS.has(fc.crop_focus)) errors.push(`Unknown footage crop_focus "${fc.crop_focus}".`);
      }
    });
  }

  if (totalDuration > 0) {
    for (const [src, secs] of Object.entries(sourceClipTotals)) {
      const share = (secs / totalDuration) * 100;
      if (share > 35) warnings.push(`External source "${src}" covers ${share.toFixed(0)}% of runtime (>35% cap).`);
    }
  }
  if (!hasCaveat) warnings.push('No caveat/trade-off found (data.caveat).');

  console.log(`=== Validation Summary: ${episode.id} ===`);
  console.log(`Scenes: ${episode.scenes?.length || 0} | Duration: ${totalDuration.toFixed(1)}s | Variety: ${typesUsed.size}/10 | Shorts: ${shortCount} | Sources: ${sourceIds.size}`);
  for (const w of warnings) console.warn(`  [WARN]  ${w}`);
  for (const e of errors) console.error(`  [ERROR] ${e}`);
  if (errors.length > 0) {
    console.error(`\nFAILED with ${errors.length} error(s).`);
    process.exit(1);
  }
  console.log(`\nPASSED (${warnings.length} warning(s)).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main();
}

