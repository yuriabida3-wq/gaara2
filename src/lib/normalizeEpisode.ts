import type {
  Episode,
  EpisodeScene,
  StylePackId,
  VisualLayer,
} from '../types/episode.ts';
import { getStylePack } from './styles.ts';

function inferStylePackFromLegacy(ep: Episode): StylePackId {
  if (ep.style_pack) return ep.style_pack;
  const vs = ep.theme?.visual_style;
  if (vs === 'whiteboard' || vs === 'stickman_minimal' || vs === 'storybook') return 'paper_sketch';
  if (vs === 'blueprint') return 'blueprint';
  if (ep.theme?.mode === 'light') return 'minimal_editorial';
  const topic = `${ep.title} ${ep.topic}`.toLowerCase();
  if (/(spacex|starship|tesla|optimus|rocket|battery|ev|ai|gpu|chip)/.test(topic)) return 'clean_doc';
  if (/(kenya|ruto|election|vote|parliament|tax|africa|politics|imf|economy)/.test(topic)) return 'editorial_news';
  if (/(paperclip|story|how|why|history|lesson)/.test(topic)) return 'paper_sketch';
  return 'editorial_news';
}

/**
 * Safely upgrades any legacy episode.json (including existing /episodes/* samples)
 * into the unified hybrid schema without breaking fields or requiring clunky 3D wireframes.
 */
export function normalizeEpisode(raw: Episode): Episode {
  const stylePackId = inferStylePackFromLegacy(raw);
  const sp = getStylePack(stylePackId);

  const voiceProfile = raw.voice_profile?.voice_id
    ? raw.voice_profile
    : raw.tts_voice
    ? {
        engine: (raw.tts_voice.includes('Neural') ? 'edge' : raw.tts_voice.includes('_') ? 'kokoro' : 'gemini') as
          | 'edge'
          | 'kokoro'
          | 'gemini',
        voice_id: raw.tts_voice,
        speed: 1.03,
        rate: '+3%',
        label: raw.tts_voice,
      }
    : { engine: 'gemini' as const, voice_id: 'Charon', speed: 1.03, rate: '+3%', label: 'Gemini Charon (Warm Doc)' };

  const scenes: EpisodeScene[] = (raw.scenes || []).map((sc) => {
    const layers: VisualLayer[] = Array.isArray(sc.layers) ? [...sc.layers] : [];

    // Upgrade legacy visual hints (stickman_pose / icon / diagram) cleanly into layers
    if (sc.stickman_pose && !layers.some((l) => l.kind === 'stickman')) {
      layers.push({
        id: `${sc.id}_stickman`,
        kind: 'stickman',
        pose: sc.stickman_pose,
        text: sc.visual_cue || '',
        at_word: sc.anchor_word,
        position: 'left',
      });
    } else if (sc.icon && sc.icon !== 'none' && sc.icon !== 'auto' && !layers.some((l) => l.kind === 'icon')) {
      layers.push({
        id: `${sc.id}_icon`,
        kind: 'icon',
        icon: sc.icon,
        text: '',
        at_word: sc.anchor_word,
        position: 'top_right',
      });
    }

    // Upgrade legacy bench_race rows or vs_battle contenders to chart_spec when absent
    let chartSpec = sc.chart_spec;
    if (!chartSpec && sc.type === 'bench_race' && sc.data?.rows?.length) {
      chartSpec = {
        kind: 'bar',
        title: sc.data.headline,
        items: sc.data.rows.map((r) => ({
          label: r.label,
          value: r.value,
          max_value: r.max_value || 100,
          unit: r.unit,
          highlight: r.highlight,
          note: r.note,
        })),
        at_word: sc.anchor_word,
      };
    } else if (!chartSpec && sc.type === 'vs_battle' && sc.data?.left && sc.data?.right) {
      chartSpec = {
        kind: 'vs',
        title: sc.data.headline,
        items: [
          {
            label: sc.data.left.name,
            value: sc.data.left.value,
            max_value: sc.data.left.max_value,
            unit: sc.data.left.unit,
            highlight: Boolean(sc.data.left.winner),
            note: `${sc.data.left.subtitle} · ${sc.data.left.metric_label}`,
          },
          {
            label: sc.data.right.name,
            value: sc.data.right.value,
            max_value: sc.data.right.max_value,
            unit: sc.data.right.unit,
            highlight: Boolean(sc.data.right.winner),
            note: `${sc.data.right.subtitle} · ${sc.data.right.metric_label}`,
          },
        ],
        at_word: sc.anchor_word,
      };
    }

    // Replace deprecated 3D wireframes gracefully with clean visual icon badge metadata
    let background = sc.background;
    if (!background) {
      if (sc.locked_media?.url) {
        background = {
          kind: sc.locked_media.kind === 'video' ? 'clip' : 'photo',
          url: sc.locked_media.url,
          query: sc.locked_media.query || sc.broll_query,
          scrim: 0.56,
        };
      } else if (sc.hero_media?.url) {
        background = {
          kind: sc.hero_media.kind === 'video' ? 'clip' : 'photo',
          url: sc.hero_media.url,
          scrim: 0.55,
        };
      } else if (sc.broll_query) {
        background = {
          kind: sc.media_kind === 'video' ? 'clip' : 'photo',
          query: sc.broll_query,
          scrim: 0.56,
        };
      } else {
        background = { kind: 'style', scrim: 0.3 };
      }
    }

    const legacyModel = sc.model_3d && sc.model_3d !== 'none' ? sc.model_3d : undefined;
    if (legacyModel && !layers.some((l) => l.kind === 'icon')) {
      const iconMap: Record<string, string> = {
        starship_full: 'rocket',
        raptor_cluster: 'engine',
        starship_reentry: 'flame',
        booster_catch: 'rocket',
        ai_core: 'chip',
      };
      layers.push({
        id: `${sc.id}_legacy_visual`,
        kind: 'icon',
        icon: iconMap[legacyModel] || 'rocket',
        text: legacyModel.replace(/_/g, ' '),
        position: 'top_right',
      });
    }

    return {
      ...sc,
      background,
      layers,
      chart_spec: chartSpec,
      transition_in: sc.transition_in || sp.defaultTransition,
      camera_motion: sc.camera_motion || (background.kind === 'photo' || background.kind === 'clip' ? 'ken_burns_in' : 'static'),
    };
  });

  return {
    ...raw,
    style_pack: stylePackId,
    visual_engine: raw.visual_engine === 'cards' || raw.visual_engine === 'auto' || !raw.visual_engine ? 'hybrid' : raw.visual_engine,
    voice_profile: voiceProfile,
    tts_voice: voiceProfile.voice_id,
    music_mood: raw.music_mood || 'doc_minimal',
    theme: raw.theme || {
      name: sp.name,
      mode: sp.mode,
      bg: sp.bg,
      surface: sp.surface,
      text: sp.text,
      muted: sp.muted,
      accent: sp.accent,
      accent2: sp.accent2,
      font_style: sp.fontStyle,
      visual_style: stylePackId === 'paper_sketch' ? 'whiteboard' : stylePackId === 'blueprint' ? 'blueprint' : 'editorial_news',
    },
    scenes,
  };
}
