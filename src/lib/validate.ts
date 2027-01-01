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
const OWNED_LICENSE_RE = /\b(own|public domain|nasa|creative commons|cc-by|cc0|pixabay|pexels|wikimedia)\b/i;
export const ALLOWED_MODELS_3D = new Set([
  'none',
  'starship_full',
  'raptor_cluster',
  'starship_reentry',
  'booster_catch',
  'ai_core',
]);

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
    if (trimmed.startsWith('data:image/')) {
      return trimmed;
    }
    return '';
  }
}

export function validateEpisode(episode: Episode): ValidationReport {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  if (!episode || typeof episode !== 'object') {
    return {
      valid: false,
      errors: [{ level: 'error', code: 'INVALID_ROOT', message: 'Episode must be a JSON object.' }],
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
      },
      originality_checks: [],
    };
  }

  if (episode.backdrop_theme && !ALLOWED_BACKDROPS.has(episode.backdrop_theme)) {
    errors.push({
      level: 'error',
      code: 'BAD_BACKDROP_THEME',
      message: `Invalid backdrop_theme "${episode.backdrop_theme}" (expected "auto" | "studio" | "space" | "ai" | "finance" | "nature").`,
    });
  }
  if (episode.style_blueprint && !ALLOWED_BLUEPRINTS.has(episode.style_blueprint)) {
    errors.push({
      level: 'error',
      code: 'BAD_BLUEPRINT',
      message: `Invalid style_blueprint "${episode.style_blueprint}".`,
    });
  }
  if (episode.voice_mode && !ALLOWED_VOICE_MODES.has(episode.voice_mode)) {
    errors.push({
      level: 'error',
      code: 'BAD_VOICE_MODE',
      message: `Invalid voice_mode "${episode.voice_mode}".`,
    });
  }

  const sourceIds = new Set<string>();
  const sources = Array.isArray(episode.sources) ? episode.sources : [];
  if (sources.length === 0) {
    errors.push({
      level: 'error',
      code: 'NO_SOURCES',
      message: 'Add at least one verified source in sources[] to satisfy anti-hallucination checks.',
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
    if (!s.url || !/^https?:\/\//.test(s.url)) {
      warnings.push({
        level: 'warning',
        code: 'SOURCE_URL',
        message: `Source "${s.id}" should use an http(s) URL.`,
      });
    }
  }

  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  if (scenes.length < 3) {
    errors.push({
      level: 'error',
      code: 'TOO_FEW_SCENES',
      message: 'Episode must contain at least 3 scenes.',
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
  const sourceClipTotals: Record<string, number> = {};

  scenes.forEach((scene, idx) => {
    totalDuration += Number(scene.duration_sec) || 0;
    if (scene.export_short) shortTagged++;
    if (scene.data?.caveat && scene.data.caveat.trim().length > 8) hasCaveat = true;
    uniqueTypes.add(scene.type);

    if (!scene.id || sceneIds.has(scene.id)) {
      errors.push({
        level: 'error',
        code: 'BAD_SCENE_ID',
        scene_id: scene.id,
        message: `Scene #${idx + 1} has a missing or duplicate id.`,
      });
    } else {
      sceneIds.add(scene.id);
    }

    if (!ALLOWED_SCENE_TYPES.has(scene.type)) {
      errors.push({
        level: 'error',
        code: 'BAD_SCENE_TYPE',
        scene_id: scene.id,
        message: `Scene "${scene.id}" has unknown type "${scene.type}".`,
      });
    }

    if (scene.type === prevType) {
      currentStreak++;
      warnings.push({
        level: 'warning',
        code: 'REPEATED_LAYOUT',
        scene_id: scene.id,
        message: `Back-to-back "${scene.type}" layout at scene "${scene.id}". Vary scene types every 5–10s.`,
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
        message: `Scene "${scene.id}" duration_sec (${scene.duration_sec}) must be between 1.5 and 45.`,
      });
    }

    // Source grounding check (all non-bumper scenes)
    if (scene.type !== 'chapter_bumper') {
      const ids = Array.isArray(scene.source_ids) ? scene.source_ids : [];
      if (ids.length === 0) {
        errors.push({
          level: 'error',
          code: 'MISSING_SOURCE',
          scene_id: scene.id,
          message: `Scene "${scene.id}" (${scene.type}) must cite at least one source_id.`,
        });
      }
      for (const sid of ids) {
        if (!sourceIds.has(sid)) {
          errors.push({
            level: 'error',
            code: 'UNKNOWN_SOURCE',
            scene_id: scene.id,
            message: `Scene "${scene.id}" cites unknown source_id "${sid}".`,
          });
        }
      }
    }

    // Banned intro fluff check on opening scenes
    const lowerNarr = (scene.narration || '').toLowerCase();
    if (idx <= 1) {
      for (const phrase of BANNED_INTRO_PHRASES) {
        if (lowerNarr.includes(phrase)) {
          errors.push({
            level: 'error',
            code: 'BANNED_INTRO',
            scene_id: scene.id,
            message: `Opening scene "${scene.id}" uses banned intro phrase "${phrase}". Open straight into stakes.`,
          });
        }
      }
    }

    if (!scene.voice_style || scene.voice_style.trim().length < 4) {
      warnings.push({
        level: 'warning',
        code: 'MISSING_VOICE_STYLE',
        scene_id: scene.id,
        message: `Scene "${scene.id}" lacks voice_style acting direction for Gemini Fenrir.`,
      });
    }

    if (!scene.data?.headline?.trim()) {
      errors.push({
        level: 'error',
        code: 'MISSING_HEADLINE',
        scene_id: scene.id,
        message: `Scene "${scene.id}" is missing data.headline.`,
      });
    }

    if (scene.hero_media?.url && !sanitizeUrl(scene.hero_media.url)) {
      errors.push({
        level: 'error',
        code: 'UNSAFE_MEDIA_URL',
        scene_id: scene.id,
        message: `Scene "${scene.id}" hero_media URL must be http(s), root-relative, or data:image/.`,
      });
    }

    if (scene.model_3d && !ALLOWED_MODELS_3D.has(scene.model_3d)) {
      errors.push({
        level: 'error',
        code: 'BAD_MODEL_3D',
        scene_id: scene.id,
        message: `Scene "${scene.id}" uses unknown model_3d "${scene.model_3d}".`,
      });
    }

    if (scene.backdrop_theme && !ALLOWED_BACKDROPS.has(scene.backdrop_theme)) {
      errors.push({
        level: 'error',
        code: 'BAD_SCENE_BACKDROP',
        scene_id: scene.id,
        message: `Scene "${scene.id}" uses unknown backdrop_theme "${scene.backdrop_theme}".`,
      });
    }

    if (scene.type === 'chapter_bumper' && scene.model_3d && scene.model_3d !== 'none') {
      warnings.push({
        level: 'warning',
        code: 'BUMPER_MODEL_3D',
        scene_id: scene.id,
        message: `Scene "${scene.id}" is a chapter_bumper with a 3D model attached (usually keep bumpers clean).`,
      });
    }

    if (scene.footage_clip) {
      const fc = scene.footage_clip;
      const start = Number(fc.start_sec);
      const end = Number(fc.end_sec);
      if (!fc.source_file?.trim()) {
        errors.push({
          level: 'error',
          code: 'FOOTAGE_NO_FILE',
          scene_id: scene.id,
          message: `Scene "${scene.id}" footage_clip is missing source_file.`,
        });
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
        errors.push({
          level: 'error',
          code: 'FOOTAGE_BAD_RANGE',
          scene_id: scene.id,
          message: `Scene "${scene.id}" footage_clip end_sec must be greater than start_sec (>= 0).`,
        });
      } else {
        const clipLen = end - start;
        const isOwnedOrPd = OWNED_LICENSE_RE.test(fc.license_note || '');
        if (clipLen > 4.0 && !isOwnedOrPd) {
          warnings.push({
            level: 'warning',
            code: 'FOOTAGE_TOO_LONG',
            scene_id: scene.id,
            message: `Scene "${scene.id}" external clip is ${clipLen.toFixed(1)}s (>4.0s). Trim to ~1.8–3.8s or note ownership/public domain.`,
          });
        }
        if (!isOwnedOrPd && fc.source_file) {
          const k = fc.source_file.trim();
          sourceClipTotals[k] = (sourceClipTotals[k] || 0) + clipLen;
        }
      }
      if (fc.display_mode && !ALLOWED_FOOTAGE_MODES.has(fc.display_mode)) {
        errors.push({
          level: 'error',
          code: 'FOOTAGE_BAD_MODE',
          scene_id: scene.id,
          message: `Scene "${scene.id}" uses unknown footage display_mode "${fc.display_mode}".`,
        });
      }
      if (fc.crop_focus && !ALLOWED_CROP_FOCUS.has(fc.crop_focus)) {
        errors.push({
          level: 'error',
          code: 'FOOTAGE_BAD_CROP',
          scene_id: scene.id,
          message: `Scene "${scene.id}" uses unknown footage crop_focus "${fc.crop_focus}".`,
        });
      }
      if (fc.muted === false) {
        warnings.push({
          level: 'warning',
          code: 'FOOTAGE_UNMUTED',
          scene_id: scene.id,
          message: `Scene "${scene.id}" footage_clip is unmuted — source audio is the #1 Content ID trigger.`,
        });
      }
      if (!fc.source_label?.trim()) {
        warnings.push({
          level: 'warning',
          code: 'FOOTAGE_NO_ATTR',
          scene_id: scene.id,
          message: `Scene "${scene.id}" footage_clip lacks a source_label attribution badge.`,
        });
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
          message: `External footage "${src}" spans ${share.toFixed(0)}% of episode (>35%). Add more commentary graphics to stay transformative.`,
        });
      }
    }
  }

  const hookDuration = scenes[0]?.duration_sec || 0;
  if (scenes[0] && scenes[0].type !== 'hook_slam') {
    warnings.push({
      level: 'warning',
      code: 'HOOK_TYPE',
      scene_id: scenes[0].id,
      message: 'First scene is recommended to be "hook_slam" for 0–2.5s scroll-stopping retention.',
    });
  }

  if (!hasCaveat) {
    warnings.push({
      level: 'warning',
      code: 'NO_CAVEAT',
      message: 'No honest caveat/trade-off found. Add data.caveat to strengthen original analysis compliance.',
    });
  }

  if (episode.format === 'long' && shortTagged < 3) {
    warnings.push({
      level: 'warning',
      code: 'FEW_SHORTS',
      message: `Long-form episode has only ${shortTagged} scenes tagged export_short: true (target 3–5).`,
    });
  }

  const thumbWords = (episode.packaging?.thumbnail_text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  if (thumbWords > 4) {
    warnings.push({
      level: 'warning',
      code: 'THUMBNAIL_LENGTH',
      message: `thumbnail_text has ${thumbWords} words (keep <= 4 words for instant mobile readability).`,
    });
  }

  const hasReceipt = scenes.some(
    (sc) => ['evidence_pan', 'headline_zoom', 'tweet_card'].includes(sc.type) || Boolean(sc.data?.image_url)
  );
  const hasRealUpload = scenes.some((sc) => Boolean(sc.data?.image_url));
  const hasCreatorPov = Boolean(episode.creator_pov && episode.creator_pov.trim().length >= 20);
  const hasSignature = Boolean(episode.signature_test && episode.signature_test.trim().length >= 5);
  const hasDisclosure = Boolean(
    episode.packaging?.ai_disclosure_note && episode.packaging.ai_disclosure_note.trim().length >= 15
  );
  const hasCommunityPrompt = Boolean(
    episode.community_prompt && episode.community_prompt.trim().length >= 10
  );

  const originalityChecks = [
    {
      id: 'swap_test',
      label: 'Swap-Test Layout Variety',
      passed: uniqueTypes.size >= 4 && maxConsecutive <= 1,
      hint: 'Use 4+ distinct scene types with zero back-to-back repeats.',
    },
    {
      id: 'honest_catch',
      label: 'Honest Trade-Off / Catch',
      passed: hasCaveat,
      hint: 'Include a data.caveat explaining limits, bills, or failure modes.',
    },
    {
      id: 'receipts',
      label: 'Primary Source Receipt',
      passed: hasReceipt,
      hint: hasRealUpload
        ? 'Includes custom uploaded/linked evidence screenshot.'
        : 'Add a screenshot URL into evidence_pan to boost authenticity even further.',
    },
    {
      id: 'creator_pov',
      label: 'Human POV Thesis',
      passed: hasCreatorPov,
      hint: 'Add your clear stance in creator_pov for "My Honest Take".',
    },
    {
      id: 'signature_test',
      label: 'Signature Channel Segment',
      passed: hasSignature,
      hint: 'Name a recurring test like "The Dollar-Per-Solved-Task Test".',
    },
    {
      id: 'community',
      label: 'Pinned Comment Loop',
      passed: hasCommunityPrompt,
      hint: 'Add a debate prompt to pin & spotlight next episode.',
    },
    {
      id: 'disclosure',
      label: 'Altered-Content Disclosure',
      passed: hasDisclosure,
      hint: 'Check YouTube’s Altered/Synthetic Content box when using synthetic media.',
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
      hook_duration_sec: hookDuration,
      max_consecutive_same_type: maxConsecutive,
      originality_score: originalityScore,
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
    const label = scene.chapter || (cursor === 0 ? 'Cold Open Hook' : '');
    if (label && label !== lastChapter) {
      chapters.push(`${formatTimestamp(cursor)} ${label}`);
      lastChapter = label;
    }
    cursor += Number(scene.duration_sec) || 0;
  }

  const sourcesBlock = episode.sources
    .map((s) => `- [${s.id}] ${s.publisher} — ${s.label} (${s.published_at}): ${s.url}`)
    .join('\n');

  const shortsBlock = episode.scenes
    .filter((s) => s.export_short)
    .map((s, i) => `${i + 1}. ${s.id} (${s.type}, ${s.duration_sec}s): ${s.data.headline}`)
    .join('\n');

  return [
    `=== TECHPULSE STUDIO — YOUTUBE PACKAGING ===`,
    `Episode ID: ${episode.id}`,
    `Format: ${episode.format.toUpperCase()} | Accent: ${episode.accent}${episode.style_blueprint ? ` | Blueprint: ${episode.style_blueprint}` : ''}${episode.voice_mode ? ` | Voice: ${episode.voice_mode}` : ''}`,
    `Estimated Runtime: ${formatTimestamp(cursor)} (${cursor.toFixed(1)}s)`,
    episode.signature_test ? `Signature Segment: ${episode.signature_test}` : '',
    episode.is_demo ? `NOTE: DEMO SAMPLE DATA — replace with verified sources before publishing.` : '',
    ``,
    `--- TITLE OPTIONS ---`,
    ...episode.packaging.title_options.map((t, i) => `${i + 1}. ${t}`),
    ``,
    `--- THUMBNAIL TEXT (<=4 words) ---`,
    episode.packaging.thumbnail_text,
    ``,
    `--- CHAPTERS ---`,
    chapters.length ? chapters.join('\n') : '0:00 Hook',
    ``,
    `--- DESCRIPTION ---`,
    episode.packaging.description,
    ``,
    ...(episode.community_prompt
      ? [`--- PINNED COMMENT QUESTION ---`, episode.community_prompt, ``]
      : []),
    ...(episode.creator_pov
      ? [`--- YOUR HUMAN POV / HONEST TAKE ---`, episode.creator_pov, ``]
      : []),
    `--- SOURCES & EVIDENCE ---`,
    sourcesBlock,
    ``,
    `--- TAGGED 9:16 SHORTS EXTRACTS (${episode.scenes.filter((s) => s.export_short).length}) ---`,
    shortsBlock || 'None tagged yet.',
    ``,
    `--- TAGS ---`,
    episode.packaging.tags.join(', '),
    ``,
    `--- YOUTUBE MONETIZATION & DISCLOSURE CHECKLIST ---`,
    episode.packaging.ai_disclosure_note,
    episode.voice_mode === 'human_only'
      ? `Voice mode: Human voiceover (disclose only realistic synthetic visuals if added).`
      : episode.voice_mode === 'hybrid_intro_outro'
      ? `Voice mode: Hybrid (record cold open + closing verdict yourself, disclose synthetic middle narration).`
      : `Voice mode: Synthetic narration — check YouTube's Altered/Synthetic Content box on upload.`,
  ]
    .filter((line) => line !== undefined)
    .join('\n');
}

export function generateBriefMarkdown(episode: Episode): string {
  return [
    `# ${episode.title}`,
    ``,
    `- **Episode ID:** \`${episode.id}\``,
    `- **Format:** \`${episode.format}\``,
    `- **Blueprint:** \`${episode.style_blueprint || 'ai_grid_farzad'}\``,
    `- **Voice Mode:** \`${episode.voice_mode || 'hybrid_intro_outro'}\``,
    episode.signature_test ? `- **Signature Segment:** ${episode.signature_test}` : '',
    `- **Accent Theme:** \`${episode.accent}\``,
    `- **Topic:** ${episode.topic}`,
    `- **Open Loop:** ${episode.open_loop || 'Not specified'}`,
    `- **Payoff Scene:** \`${episode.payoff_scene_id || 'Not specified'}\``,
    episode.creator_pov ? `- **Creator POV:** ${episode.creator_pov}` : '',
    episode.community_prompt ? `- **Pinned Comment Prompt:** ${episode.community_prompt}` : '',
    ``,
    `## Verified Sources`,
    ...episode.sources.map(
      (s) => `- **${s.id}** (${s.publisher}, ${s.published_at}): [${s.label}](${s.url})`
    ),
    ``,
    `## Scene Beat Sheet`,
    ...episode.scenes.map(
      (s, i) =>
        `### ${i + 1}. \`${s.id}\` — ${s.type} (${s.duration_sec}s)${
          s.export_short ? ' [SHORT]' : ''
        }\n- **Headline:** ${s.data.headline}\n- **Sources:** ${
          s.source_ids.join(', ') || 'bumper'
        }\n- **Voice Style:** ${s.voice_style || 'default'}\n- **Narration:** ${s.narration}\n${
          s.data.caveat ? `- **Caveat / Catch:** ${s.data.caveat}\n` : ''
        }`
    ),
  ]
    .filter((line) => line !== undefined)
    .join('\n');
}
