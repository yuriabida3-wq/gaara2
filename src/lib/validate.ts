import {
  BANNED_INTRO_PHRASES,
  type Episode,
  type ValidationIssue,
  type ValidationReport,
} from '../types/episode.ts';

export const ALLOWED_SCENE_TYPES = new Set([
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

export const ALLOWED_BACKDROPS = new Set(['auto', 'studio', 'space', 'ai', 'finance', 'nature']);
export const ALLOWED_BLUEPRINTS = new Set(['ai_grid_farzad', 'head_to_head', 'deep_explainer', 'post_mortem']);
export const ALLOWED_VOICE_MODES = new Set(['human_only', 'hybrid_intro_outro', 'synthetic_disclosed']);
export const ALLOWED_FOOTAGE_MODES = new Set(['spotlight_card', 'split_compare', 'punch_cutaway', 'backdrop_scrim']);
export const ALLOWED_CROP_FOCUS = new Set(['auto_track', 'center', 'left', 'right', 'top']);
const OWNED_LICENSE_RE = /\b(own|public domain|nasa|creative commons|cc-by|cc0|pixabay|pexels|wikimedia|openverse|library)\b/i;

export function sanitizeUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    if (trimmed.startsWith('data:image/')) return trimmed;
    return '';
  }
}

export interface JsonParseRecoveryResult {
  ok: boolean;
  data?: Episode;
  repaired: boolean;
  repairs: string[];
  errorMessage?: string;
}

/**
 * Resilient JSON parser matching pipeline/01_validate.mjs:
 * Auto-heals BOMs, zero-width characters, AI curly delimiter quotes, raw newlines/tabs/control bytes
 * inside string literals, and trailing commas, returning localized line/col diagnostics on failure.
 */
export function sanitizeAndParseEpisodeJson(rawText: string): JsonParseRecoveryResult {
  let text = String(rawText || '');
  const repairs: string[] = [];

  try {
    return { ok: true, data: JSON.parse(text) as Episode, repaired: false, repairs };
  } catch {
    // Proceed to deterministic AI-typography recovery
  }

  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
    repairs.push('stripped UTF-8 BOM');
  }
  const withoutFence = text.replace(/^\s*```(?:json)?\s*\n?/i, '').replace(/\n?\s*```\s*$/, '');
  if (withoutFence !== text) {
    text = withoutFence;
    repairs.push('unwrapped markdown JSON fence');
  }
  const noZeroWidth = text.replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '');
  if (noZeroWidth !== text) {
    text = noZeroWidth;
    repairs.push('removed zero-width characters');
  }

  let fixed = '';
  let inString = false;
  let escaped = false;
  let fixedControl = 0;
  let fixedCurly = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const code = text.charCodeAt(i);

    if (!inString) {
      if (ch === '\u201C' || ch === '\u201D') {
        fixed += '"';
        fixedCurly++;
        inString = true;
      } else if (ch === '"') {
        fixed += ch;
        inString = true;
      } else if (ch === '\u2018' || ch === '\u2019') {
        fixed += "'";
        fixedCurly++;
      } else {
        fixed += ch;
      }
      continue;
    }

    if (escaped) {
      fixed += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      fixed += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      fixed += ch;
      inString = false;
      continue;
    }
    if (ch === '\u201D') {
      const rest = text.slice(i + 1).trimStart();
      if (/^[,}\]:]/.test(rest)) {
        fixed += '"';
        inString = false;
        fixedCurly++;
        continue;
      }
    }
    if (code < 0x20) {
      fixedControl++;
      if (ch === '\n') fixed += '\\n';
      else if (ch === '\r') {
        if (text[i + 1] === '\n') continue;
        fixed += '\\n';
      } else if (ch === '\t') fixed += '\\t';
      continue;
    }
    fixed += ch;
  }

  if (fixedControl > 0) repairs.push(`escaped ${fixedControl} unescaped control byte(s)`);
  if (fixedCurly > 0) repairs.push(`normalized ${fixedCurly} smart quote delimiter(s)`);

  const noTrailingCommas = fixed.replace(/,(\s*[}\]])/g, '$1');
  if (noTrailingCommas !== fixed) {
    fixed = noTrailingCommas;
    repairs.push('removed trailing commas');
  }

  try {
    return {
      ok: true,
      data: JSON.parse(fixed) as Episode,
      repaired: repairs.length > 0,
      repairs,
    };
  } catch (err) {
    const msg = (err as Error)?.message || 'Invalid JSON';
    const posMatch = msg.match(/position\s+(\d+)/i);
    if (posMatch) {
      const pos = Number(posMatch[1]);
      const upTo = fixed.slice(0, pos);
      const lines = upTo.split('\n');
      const lineNum = lines.length;
      const colNum = (lines[lines.length - 1] || '').length + 1;
      const rawLines = fixed.split('\n');
      const lineText = (rawLines[lineNum - 1] || '').slice(0, 120);
      return {
        ok: false,
        repaired: false,
        repairs,
        errorMessage: `${msg} (line ${lineNum}, col ${colNum}): ${lineText}`,
      };
    }
    return { ok: false, repaired: false, repairs, errorMessage: msg };
  }
}

export function validateEpisode(episode: Episode): ValidationReport {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  if (!episode || typeof episode !== 'object') {
    return {
      valid: false,
      errors: [{ level: 'error', code: 'INVALID_ROOT', message: 'Episode must be a valid object or StoryScript.' }],
      warnings: [],
      stats: {
        scene_count: 0,
        total_duration_sec: 0,
        unique_scene_types: 0,
        short_tagged_count: 0,
        source_count: 0,
        has_caveat_scene: false,
        hook_duration_sec: 0,
        max_consecutive_same_type: 0,
        originality_score: 0,
        locked_media_count: 0,
        static_beats_count: 0,
      },
      originality_checks: [],
    };
  }

  const sourceIds = new Set<string>();
  const sources = Array.isArray(episode.sources) ? episode.sources : [];
  if (sources.length === 0) {
    warnings.push({
      level: 'warning',
      code: 'NO_SOURCES',
      message: 'Add at least one source reference to ground facts and numbers.',
    });
  }
  for (const s of sources) {
    if (!s.id || sourceIds.has(s.id)) {
      errors.push({
        level: 'error',
        code: 'DUPLICATE_SOURCE_ID',
        message: `Source ID "${s.id || '(empty)'}" is missing or duplicated.`,
      });
    } else {
      sourceIds.add(s.id);
    }
  }

  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  if (scenes.length < 2) {
    errors.push({
      level: 'error',
      code: 'TOO_FEW_SCENES',
      message: 'Episode must contain at least 2 beats.',
    });
  }

  const uniqueTypes = new Set<string>();
  const sceneIds = new Set<string>();
  let totalDuration = 0;
  let shortTagged = 0;
  let hasCaveat = false;
  let maxConsecutive = 0;
  let currentStreak = 0;
  let prevType = '';
  let lockedMediaCount = 0;
  let staticBeatsCount = 0;
  const sourceClipTotals: Record<string, number> = {};

  scenes.forEach((scene, idx) => {
    totalDuration += Number(scene.duration_sec) || 0;
    if (scene.export_short) shortTagged++;
    if (scene.data?.caveat && scene.data.caveat.trim().length > 6) hasCaveat = true;
    if (scene.locked_media?.locked && scene.locked_media.url) lockedMediaCount++;
    uniqueTypes.add(scene.type);

    if (!scene.id || sceneIds.has(scene.id)) {
      errors.push({
        level: 'error',
        code: 'BAD_SCENE_ID',
        scene_id: scene.id,
        message: `Beat #${idx + 1} has a missing or duplicate id.`,
      });
    } else {
      sceneIds.add(scene.id);
    }

    if (!ALLOWED_SCENE_TYPES.has(scene.type)) {
      warnings.push({
        level: 'warning',
        code: 'UNKNOWN_SCENE_TYPE',
        scene_id: scene.id,
        message: `Beat "${scene.id}" uses custom type "${scene.type}" — rendering with hybrid fallback.`,
      });
    }

    if (scene.type === prevType) {
      currentStreak++;
      warnings.push({
        level: 'warning',
        code: 'REPEATED_LAYOUT',
        scene_id: scene.id,
        message: `Back-to-back "${scene.type}" beats at "${scene.id}". Vary visuals (map/chart/flow/clip) to keep retention high.`,
      });
    } else {
      currentStreak = 1;
      prevType = scene.type;
    }
    if (currentStreak > maxConsecutive) maxConsecutive = currentStreak;

    if (!scene.duration_sec || scene.duration_sec < 1.5 || scene.duration_sec > 45) {
      errors.push({
        level: 'error',
        code: 'BAD_DURATION',
        scene_id: scene.id,
        message: `Beat "${scene.id}" duration (${scene.duration_sec}s) must be between 1.5s and 45s.`,
      });
    }

    const visualChanges =
      (scene.layers?.length || 0) +
      (scene.annotations?.length || 0) +
      (scene.map_spec ? 1 : 0) +
      (scene.chart_spec ? 1 : 0) +
      (scene.flow_spec ? 1 : 0);
    if ((scene.duration_sec || 0) > 6 && visualChanges === 0) {
      staticBeatsCount++;
      warnings.push({
        level: 'warning',
        code: 'STATIC_BEAT',
        scene_id: scene.id,
        message: `Beat "${scene.id}" runs ${scene.duration_sec}s with no chart, map, drawing, or overlay change.`,
      });
    }

    if (scene.model_3d && scene.model_3d !== 'none') {
      warnings.push({
        level: 'warning',
        code: 'DEPRECATED_MODEL_3D',
        scene_id: scene.id,
        message: `Beat "${scene.id}" had a legacy 3D model ("${scene.model_3d}"). Replaced cleanly with 2D vector icon visuals.`,
      });
    }

    const lowerNarr = (scene.narration || '').toLowerCase();
    if (idx <= 1) {
      for (const phrase of BANNED_INTRO_PHRASES) {
        if (lowerNarr.includes(phrase)) {
          errors.push({
            level: 'error',
            code: 'BANNED_INTRO',
            scene_id: scene.id,
            message: `Opening beat "${scene.id}" uses slow intro phrase "${phrase}". Open straight into tension or stakes.`,
          });
        }
      }
    }

    if (!scene.data?.headline?.trim()) {
      errors.push({
        level: 'error',
        code: 'MISSING_HEADLINE',
        scene_id: scene.id,
        message: `Beat "${scene.id}" is missing a headline.`,
      });
    }

    if (scene.locked_media?.url && !sanitizeUrl(scene.locked_media.url)) {
      errors.push({
        level: 'error',
        code: 'UNSAFE_MEDIA_URL',
        scene_id: scene.id,
        message: `Beat "${scene.id}" locked media URL must be http(s), root-relative, or data:image/.`,
      });
    }

    if (scene.footage_clip) {
      const fc = scene.footage_clip;
      const start = Number(fc.start_sec);
      const end = Number(fc.end_sec);
      if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
        const clipLen = end - start;
        if (!OWNED_LICENSE_RE.test(fc.license_note || '') && fc.source_file) {
          sourceClipTotals[fc.source_file] = (sourceClipTotals[fc.source_file] || 0) + clipLen;
        }
      }
    }
  });

  if (totalDuration > 0) {
    for (const [src, secs] of Object.entries(sourceClipTotals)) {
      const share = (secs / totalDuration) * 100;
      if (share > 35) {
        warnings.push({
          level: 'warning',
          code: 'FOOTAGE_SHARE_CAP',
          message: `External footage "${src}" spans ${share.toFixed(0)}% of episode (>35%).`,
        });
      }
    }
  }

  const hasVoiceLock = Boolean(episode.voice_profile?.engine && episode.voice_profile?.voice_id);
  const hasHybridVariety = scenes.some((s) => s.map_spec || s.chart_spec || s.flow_spec || (s.annotations?.length || 0) > 0);
  const hasReceipt = scenes.some(
    (s) =>
      ['evidence_pan', 'headline_zoom', 'tweet_card'].includes(s.type) ||
      Boolean(s.layers?.some((l) => l.kind === 'headline_cut' || l.kind === 'quote'))
  );
  const hasCreatorPov = Boolean(episode.creator_pov && episode.creator_pov.trim().length >= 12);
  const hasDisclosure = Boolean(
    episode.packaging?.ai_disclosure_note && episode.packaging.ai_disclosure_note.trim().length >= 12
  );

  const originalityChecks = [
    {
      id: 'voice_lock',
      label: 'Locked Single Voice Profile',
      passed: hasVoiceLock,
      hint: 'Pick one voice engine + ID so preview and cloud MP4 match.',
    },
    {
      id: 'visual_diversity',
      label: 'Hybrid Visual Diversity',
      passed: hasHybridVariety && uniqueTypes.size >= 3,
      hint: 'Mix maps, charts, flows, sketches, and real media instead of repeating one layout.',
    },
    {
      id: 'pacing_check',
      label: 'Fast Visual Pacing (<6s static)',
      passed: staticBeatsCount === 0,
      hint: 'Add a SHOW, MAP, CHART, or DRAW trigger to long beats.',
    },
    {
      id: 'honest_catch',
      label: 'Honest Trade-Off / Caveat',
      passed: hasCaveat,
      hint: 'Include a caveat line explaining limits, assumptions, or risks.',
    },
    {
      id: 'receipts',
      label: 'Source Evidence & Citations',
      passed: hasReceipt && sources.length > 0,
      hint: 'Cite sources and show a headline cutout, quote, or map.',
    },
    {
      id: 'creator_pov',
      label: 'Clear Point of View',
      passed: hasCreatorPov,
      hint: 'Set your angle in @pov for stronger viewer retention.',
    },
    {
      id: 'disclosure',
      label: 'Upload Disclosure Note',
      passed: hasDisclosure,
      hint: 'Keep an altered-content note ready for YouTube Studio.',
    },
  ];
  const passedCount = originalityChecks.filter((c) => c.passed).length;
  const originalityScore = Math.round((passedCount / originalityChecks.length) * 100);

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      scene_count: scenes.length,
      total_duration_sec: Math.round(totalDuration * 10) / 10,
      unique_scene_types: uniqueTypes.size,
      short_tagged_count: shortTagged,
      source_count: sources.length,
      has_caveat_scene: hasCaveat,
      hook_duration_sec: scenes[0]?.duration_sec || 0,
      max_consecutive_same_type: maxConsecutive,
      originality_score: originalityScore,
      locked_media_count: lockedMediaCount,
      static_beats_count: staticBeatsCount,
    },
    originality_checks: originalityChecks,
  };
}

export function formatTimestamp(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function generateYouTubeMeta(episode: Episode): string {
  let cursor = 0;
  const chapters: string[] = [];
  let lastChapter = '';
  for (const scene of episode.scenes) {
    const label = scene.chapter || (cursor === 0 ? 'Hook' : '');
    if (label && label !== lastChapter) {
      chapters.push(`${formatTimestamp(cursor)} ${label}`);
      lastChapter = label;
    }
    cursor += Number(scene.duration_sec) || 0;
  }

  const sourcesBlock = (episode.sources || [])
    .map((s) => `- [${s.id}] ${s.publisher} — ${s.label} (${s.published_at}): ${s.url}`)
    .join('\n');

  const shortsBlock = (episode.scenes || [])
    .filter((s) => s.export_short)
    .map((s, i) => `${i + 1}. ${s.id} (${s.duration_sec}s): ${s.data.headline}`)
    .join('\n');

  const vp = episode.voice_profile;
  return [
    `=== TECHPULSE STUDIO — YOUTUBE PACKAGING ===`,
    `Episode ID: ${episode.id}`,
    `Style Pack: ${episode.style_pack || 'editorial_news'} | Format: ${episode.format.toUpperCase()}`,
    `Locked Voice: ${vp ? `${vp.engine} / ${vp.voice_id}` : 'edge / en-US-AndrewNeural'}`,
    `Estimated Runtime: ${formatTimestamp(cursor)} (${cursor.toFixed(1)}s)`,
    ``,
    `--- TITLE OPTIONS ---`,
    ...(episode.packaging?.title_options || [episode.title]).map((t, i) => `${i + 1}. ${t}`),
    ``,
    `--- THUMBNAIL TEXT ---`,
    episode.packaging?.thumbnail_text || '',
    ``,
    `--- CHAPTERS ---`,
    chapters.length ? chapters.join('\n') : '0:00 Hook',
    ``,
    `--- DESCRIPTION ---`,
    episode.packaging?.description || '',
    ``,
    ...(episode.community_prompt ? [`--- PINNED COMMENT ---`, episode.community_prompt, ``] : []),
    ...(episode.creator_pov ? [`--- POINT OF VIEW ---`, episode.creator_pov, ``] : []),
    `--- SOURCES ---`,
    sourcesBlock || 'Add verified sources before publishing.',
    ``,
    `--- TAGGED 9:16 SHORTS ---`,
    shortsBlock || 'None tagged yet.',
    ``,
    `--- TAGS ---`,
    (episode.packaging?.tags || []).join(', '),
    ``,
    `--- DISCLOSURE ---`,
    episode.packaging?.ai_disclosure_note || '',
  ].join('\n');
}

export function generateBriefMarkdown(episode: Episode): string {
  const vp = episode.voice_profile;
  return [
    `# ${episode.title}`,
    ``,
    `- **Episode ID:** \`${episode.id}\``,
    `- **Style Pack:** \`${episode.style_pack || 'editorial_news'}\``,
    `- **Locked Voice:** \`${vp ? `${vp.engine} / ${vp.voice_id}` : 'edge / en-US-AndrewNeural'}\``,
    `- **Topic:** ${episode.topic}`,
    episode.open_loop ? `- **Open Loop:** ${episode.open_loop}` : '',
    episode.creator_pov ? `- **POV:** ${episode.creator_pov}` : '',
    ``,
    `## Beat Sheet`,
    ...(episode.scenes || []).map(
      (s, i) =>
        `### ${i + 1}. \`${s.id}\` (${s.duration_sec}s)${s.export_short ? ' [SHORT]' : ''}\n- **Headline:** ${s.data.headline}\n- **Narration:** ${s.narration}${
          s.data.caveat ? `\n- **Caveat:** ${s.data.caveat}` : ''
        }`
    ),
  ]
    .filter(Boolean)
    .join('\n');
}
