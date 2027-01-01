#!/usr/bin/env node
/**
 * TechPulse Studio — Pipeline 01: Episode Validator & Retention Linter
 * Usage: node pipeline/01_validate.mjs episodes/<id>/episode.json
 */
import fs from 'fs';
import path from 'path';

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
const OWNED_LICENSE_RE = /\b(own|public domain|nasa|creative commons|cc-by|cc0|pixabay|pexels|wikimedia)\b/i;
const ALLOWED_MODELS_3D = new Set([
  'none',
  'starship_full',
  'raptor_cluster',
  'starship_reentry',
  'booster_catch',
  'ai_core',
]);

const BANNED_INTROS = [
  'welcome back',
  'hey guys',
  'in this video',
  "what's up everyone",
  'before we get started',
  'smash that like',
];

const epPath = process.argv[2];
if (!epPath) {
  console.error('Usage: node pipeline/01_validate.mjs <path-to-episode.json>');
  process.exit(1);
}

const resolved = path.resolve(process.cwd(), epPath);
if (!fs.existsSync(resolved)) {
  console.error(`File not found: ${resolved}`);
  process.exit(1);
}

const episode = JSON.parse(fs.readFileSync(resolved, 'utf-8'));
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
  errors.push(
    `Invalid backdrop_theme "${episode.backdrop_theme}" (expected "auto" | "studio" | "space" | "ai" | "finance" | "nature")`
  );
}
if (episode.style_blueprint && !ALLOWED_BLUEPRINTS.has(episode.style_blueprint)) {
  errors.push(
    `Invalid style_blueprint "${episode.style_blueprint}" (expected "ai_grid_farzad" | "head_to_head" | "deep_explainer" | "post_mortem")`
  );
}
if (episode.voice_mode && !ALLOWED_VOICE_MODES.has(episode.voice_mode)) {
  errors.push(
    `Invalid voice_mode "${episode.voice_mode}" (expected "human_only" | "hybrid_intro_outro" | "synthetic_disclosed")`
  );
}
if (episode.visual_engine && !['auto', 'hybrid', 'cards', 'stickman', 'whiteboard', 'kinetic'].includes(episode.visual_engine)) {
  errors.push(
    `Invalid visual_engine "${episode.visual_engine}" (expected "auto" | "hybrid" | "cards" | "stickman" | "whiteboard" | "kinetic")`
  );
}
if (episode.style_pack && !['editorial_news', 'clean_doc', 'paper_sketch', 'chalkboard', 'minimal_editorial', 'blueprint'].includes(episode.style_pack)) {
  warnings.push(`Unknown style_pack "${episode.style_pack}" — falling back to editorial_news.`);
}
if (episode.voice_profile && typeof episode.voice_profile === 'object') {
  if (episode.voice_profile.engine && !['edge', 'kokoro', 'gemini', 'browser'].includes(episode.voice_profile.engine)) {
    warnings.push(`Unknown voice_profile.engine "${episode.voice_profile.engine}".`);
  }
}
if (episode.theme && typeof episode.theme === 'object') {
  for (const hexKey of ['bg', 'surface', 'text', 'muted', 'accent', 'accent2']) {
    const val = episode.theme[hexKey];
    if (val && !/^#[0-9a-fA-F]{6}$/.test(String(val))) {
      warnings.push(`theme.${hexKey} ("${val}") should be a #RRGGBB hex color.`);
    }
  }
  if (episode.theme.mode && !['light', 'dark'].includes(episode.theme.mode)) {
    warnings.push(`theme.mode ("${episode.theme.mode}") should be "light" or "dark".`);
  }
}

const sourceIds = new Set();
if (!Array.isArray(episode.sources) || episode.sources.length === 0) {
  errors.push('sources[] must contain at least one verified source.');
} else {
  for (const s of episode.sources) {
    if (!s.id || sourceIds.has(s.id)) {
      errors.push(`Duplicate or empty source id "${s.id}"`);
    }
    sourceIds.add(s.id);
    if (!s.url || !/^https?:\/\//.test(s.url)) {
      warnings.push(`Source "${s.id}" should use an http(s) URL.`);
    }
  }
}

const sceneIds = new Set();
const typesUsed = new Set();
let prevType = '';
let hasCaveat = false;
let shortCount = 0;
let totalDuration = 0;
const sourceClipTotals = {};

if (!Array.isArray(episode.scenes) || episode.scenes.length < 3) {
  errors.push('scenes[] must have at least 3 scenes.');
} else {
  episode.scenes.forEach((sc, i) => {
    totalDuration += Number(sc.duration_sec) || 0;
    if (sc.export_short) shortCount++;
    if (sc.data?.caveat && sc.data.caveat.trim().length > 8) hasCaveat = true;
    typesUsed.add(sc.type);

    if (!sc.id || sceneIds.has(sc.id)) {
      errors.push(`Scene #${i + 1} missing or duplicate id "${sc.id}"`);
    }
    sceneIds.add(sc.id);

    if (!ALLOWED_TYPES.has(sc.type)) {
      errors.push(`Scene "${sc.id}" uses unknown type "${sc.type}"`);
    }

    if (sc.type === prevType) {
      warnings.push(`Scene "${sc.id}" repeats previous layout "${sc.type}" back-to-back.`);
    }
    prevType = sc.type;

    if (!Number.isFinite(sc.duration_sec) || sc.duration_sec < 1.5 || sc.duration_sec > 45) {
      errors.push(`Scene "${sc.id}" duration_sec must be between 1.5 and 45.`);
    }
    const wordCount = String(sc.narration || '').trim().split(/\s+/).filter(Boolean).length;
    if (wordCount > 0) {
      const estSpeechSec = wordCount / 2.6;
      if (sc.duration_sec > estSpeechSec + 4.5) {
        warnings.push(
          `Scene "${sc.id}" duration_sec (${sc.duration_sec}s) exceeds est. speech (~${estSpeechSec.toFixed(1)}s). Audio pipeline now trims dead air automatically.`
        );
      }
    }

    if (sc.type !== 'chapter_bumper') {
      if (!Array.isArray(sc.source_ids) || sc.source_ids.length === 0) {
        errors.push(`Scene "${sc.id}" (${sc.type}) missing source_ids citation.`);
      } else {
        for (const sid of sc.source_ids) {
          if (!sourceIds.has(sid)) {
            errors.push(`Scene "${sc.id}" cites unknown source_id "${sid}"`);
          }
        }
      }
    }

    if (i <= 1) {
      const lower = (sc.narration || '').toLowerCase();
      for (const phrase of BANNED_INTROS) {
        if (lower.includes(phrase)) {
          errors.push(`Opening scene "${sc.id}" uses banned intro phrase "${phrase}".`);
        }
      }
    }

    if (!sc.data?.headline?.trim()) {
      errors.push(`Scene "${sc.id}" missing data.headline.`);
    }
    if (!sc.voice_style?.trim()) {
      warnings.push(`Scene "${sc.id}" missing voice_style direction.`);
    }
    if (sc.hero_media?.url && !/^(https?:\/\/|\/|data:image\/)/.test(sc.hero_media.url)) {
      errors.push(`Scene "${sc.id}" has unsafe hero_media.url scheme.`);
    }
    if (sc.model_3d && !ALLOWED_MODELS_3D.has(sc.model_3d)) {
      errors.push(`Scene "${sc.id}" uses unknown model_3d "${sc.model_3d}".`);
    }
    if (sc.backdrop_theme && !ALLOWED_BACKDROPS.has(sc.backdrop_theme)) {
      errors.push(`Scene "${sc.id}" uses unknown backdrop_theme "${sc.backdrop_theme}".`);
    }
    if (sc.type === 'chapter_bumper' && sc.model_3d && sc.model_3d !== 'none') {
      warnings.push(`Scene "${sc.id}" is a chapter_bumper with model_3d "${sc.model_3d}" (usually keep bumpers clean).`);
    }
    if (sc.footage_clip) {
      const fc = sc.footage_clip;
      const start = Number(fc.start_sec);
      const end = Number(fc.end_sec);
      if (!fc.source_file || !String(fc.source_file).trim()) {
        errors.push(`Scene "${sc.id}" footage_clip missing source_file.`);
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
        errors.push(`Scene "${sc.id}" footage_clip has invalid range (${fc.start_sec}s -> ${fc.end_sec}s).`);
      } else {
        const clipLen = end - start;
        const isOwnedOrPd = OWNED_LICENSE_RE.test(String(fc.license_note || ''));
        if (clipLen > 4.0 && !isOwnedOrPd) {
          warnings.push(`Scene "${sc.id}" external footage_clip is ${clipLen.toFixed(1)}s (>4.0s). Trim shorter or verify license.`);
        }
        if (!isOwnedOrPd && fc.source_file) {
          const key = String(fc.source_file).trim();
          sourceClipTotals[key] = (sourceClipTotals[key] || 0) + clipLen;
        }
      }
      if (fc.display_mode && !ALLOWED_FOOTAGE_MODES.has(fc.display_mode)) {
        errors.push(`Scene "${sc.id}" uses unknown footage display_mode "${fc.display_mode}".`);
      }
      if (fc.crop_focus && !ALLOWED_CROP_FOCUS.has(fc.crop_focus)) {
        errors.push(`Scene "${sc.id}" uses unknown footage crop_focus "${fc.crop_focus}".`);
      }
      if (fc.muted === false) {
        warnings.push(`Scene "${sc.id}" footage_clip has muted=false (source audio is the #1 Content ID trigger).`);
      }
      if (!fc.source_label || !String(fc.source_label).trim()) {
        warnings.push(`Scene "${sc.id}" footage_clip missing source_label attribution.`);
      }
    }
  });
}

if (totalDuration > 0) {
  for (const [src, secs] of Object.entries(sourceClipTotals)) {
    const share = (secs / totalDuration) * 100;
    if (share > 35) {
      warnings.push(`External source "${src}" covers ${share.toFixed(0)}% of runtime (>35% cap). Mix more graphics/analysis to stay transformative.`);
    }
  }
}

if (!hasCaveat) {
  warnings.push('No caveat/trade-off found (data.caveat). Add one to show original analysis.');
}
if (episode.format === 'long' && shortCount < 3) {
  warnings.push(`Long-form episode has ${shortCount} scenes tagged export_short (target 3-5).`);
}
const thumbWords = (episode.packaging?.thumbnail_text || '').trim().split(/\s+/).filter(Boolean).length;
if (thumbWords > 4) {
  warnings.push(`thumbnail_text has ${thumbWords} words (keep <= 4).`);
}

const hasReceiptScene = (episode.scenes || []).some(
  (sc) => ['evidence_pan', 'headline_zoom', 'tweet_card'].includes(sc.type) || Boolean(sc.data?.image_url)
);
const hasCreatorPov = Boolean(episode.creator_pov && episode.creator_pov.trim().length >= 20);
const hasSignature = Boolean(episode.signature_test && episode.signature_test.trim().length >= 5);
const hasDisclosure = Boolean(episode.packaging?.ai_disclosure_note && episode.packaging.ai_disclosure_note.trim().length >= 15);
const hasCommunityPrompt = Boolean(episode.community_prompt && episode.community_prompt.trim().length >= 10);
const originalityPassed = [
  typesUsed.size >= 4,
  hasCaveat,
  hasReceiptScene,
  hasCreatorPov,
  hasSignature,
  hasDisclosure,
  hasCommunityPrompt,
].filter(Boolean).length;
const originalityScore = Math.round((originalityPassed / 7) * 100);

console.log(`=== Validation Summary: ${episode.id} ===`);
console.log(
  `Scenes: ${episode.scenes?.length || 0} | Duration: ${totalDuration.toFixed(1)}s | Variety: ${typesUsed.size}/10 | Shorts: ${shortCount} | Sources: ${sourceIds.size} | Originality: ${originalityScore}/100`
);

for (const w of warnings) console.warn(`  [WARN]  ${w}`);
for (const e of errors) console.error(`  [ERROR] ${e}`);

if (errors.length > 0) {
  console.error(`\nFAILED with ${errors.length} error(s).`);
  process.exit(1);
}
console.log(`\nPASSED (${warnings.length} warning(s)).`);
