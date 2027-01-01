export type AccentTheme = 'cyan' | 'red' | 'amber' | 'violet' | (string & {});
export type VisualEngine = 'auto' | 'cards' | 'stickman' | 'whiteboard' | 'kinetic';
export type ThemeFontStyle = 'clean' | 'hand' | 'editorial' | 'bold' | 'mono';
export type StickmanPose = 'neutral' | 'thinking' | 'pointing' | 'running' | 'celebrating' | 'shocked' | 'shrug';
export type ExplainerIcon =
  | 'auto'
  | 'none'
  | 'lightbulb'
  | 'coin'
  | 'chart_up'
  | 'chart_down'
  | 'clock'
  | 'robot'
  | 'rocket'
  | 'check'
  | 'cross'
  | 'warning'
  | 'factory'
  | 'soccer'
  | 'bolt'
  | 'brain'
  | 'target'
  | 'scale';

export interface EpisodeTheme {
  name?: string;
  mode: 'light' | 'dark';
  bg: string;
  surface: string;
  text: string;
  muted?: string;
  accent: string;
  accent2?: string;
  font_style?: ThemeFontStyle;
  visual_style?: 'stickman_minimal' | 'whiteboard' | 'storybook' | 'kinetic_clean' | 'retro_crt' | 'tech_dark';
}
export type BackdropTheme = 'auto' | 'studio' | 'space' | 'ai' | 'finance' | 'nature';
export type SceneMediaKind = 'auto' | 'photo' | 'video';
export type StyleBlueprint =
  | 'ai_grid_farzad'
  | 'head_to_head'
  | 'deep_explainer'
  | 'post_mortem';
export type VoiceMode = 'human_only' | 'hybrid_intro_outro' | 'synthetic_disclosed';
export type Model3DType =
  | 'none'
  | 'starship_full'
  | 'raptor_cluster'
  | 'starship_reentry'
  | 'booster_catch'
  | 'ai_core';
export type FootageDisplayMode =
  | 'spotlight_card'
  | 'split_compare'
  | 'punch_cutaway'
  | 'backdrop_scrim';
export type FootageCropFocus = 'auto_track' | 'center' | 'left' | 'right' | 'top';
export type EpisodeFormat = 'short' | 'long';
export type AspectRatio = '16:9' | '9:16';

export type SceneType =
  | 'hook_slam'
  | 'vs_battle'
  | 'big_stat'
  | 'bench_race'
  | 'headline_zoom'
  | 'terminal_demo'
  | 'tweet_card'
  | 'evidence_pan'
  | 'timeline_node'
  | 'chapter_bumper';

export type SfxCue = 'none' | 'impact' | 'whoosh' | 'riser' | 'ping';

export interface SourceItem {
  id: string;
  label: string;
  publisher: string;
  url: string;
  published_at: string;
}

export interface HeroMedia {
  url: string;
  kind: 'image' | 'video';
  blend?: 'screen' | 'normal';
  alt?: string;
}

export interface FootageClip {
  source_file: string;
  start_sec: number;
  end_sec: number;
  display_mode?: FootageDisplayMode;
  muted?: boolean;
  source_label?: string;
  callout_label?: string;
  crop_focus?: FootageCropFocus;
  cut_at_pct?: number;
  license_note?: string;
}

export interface ContenderSpec {
  name: string;
  subtitle: string;
  metric_label: string;
  value: number;
  max_value: number;
  unit: string;
  winner?: boolean;
}

export interface BenchRow {
  label: string;
  value: number;
  max_value: number;
  unit: string;
  highlight?: boolean;
  note?: string;
}

export interface TimelineStep {
  date: string;
  title: string;
  detail: string;
  active?: boolean;
}

export interface SceneData {
  eyebrow?: string;
  headline: string;
  subline?: string;
  stakes?: string;
  verdict?: string;
  caveat?: string;

  // vs_battle
  left?: ContenderSpec;
  right?: ContenderSpec;

  // big_stat
  stat_value?: number;
  stat_prefix?: string;
  stat_suffix?: string;
  stat_decimals?: number;
  stat_label?: string;
  delta?: string;
  ring_percent?: number;

  // bench_race
  rows?: BenchRow[];

  // headline_zoom
  publication?: string;
  article_date?: string;
  highlight_phrase?: string;
  excerpt?: string;

  // terminal_demo
  prompt_cmd?: string;
  terminal_lines?: string[];
  output_badge?: string;

  // tweet_card
  handle?: string;
  display_name?: string;
  verified?: boolean;
  post_date?: string;
  quote?: string;
  highlight_words?: string;

  // evidence_pan
  image_url?: string;
  image_caption?: string;
  callout_x?: number; // 0..100 percent
  callout_y?: number; // 0..100 percent
  callout_label?: string;

  // timeline_node
  steps?: TimelineStep[];

  // chapter_bumper
  chapter_number?: string;
}

export interface EpisodeScene {
  id: string;
  type: SceneType;
  duration_sec: number;
  chapter?: string;
  export_short?: boolean;
  short_hook?: string;
  voice_style?: string;
  sfx?: SfxCue;
  source_ids: string[];
  narration: string;
  hero_media?: HeroMedia;
  model_3d?: Model3DType;
  footage_clip?: FootageClip;
  broll_query?: string;
  backdrop_theme?: BackdropTheme;
  media_kind?: SceneMediaKind;
  stickman_pose?: StickmanPose;
  visual_cue?: string;
  anchor_word?: string;
  icon?: ExplainerIcon;
  data: SceneData;
}

export interface YouTubePackaging {
  title_options: string[];
  thumbnail_text: string;
  description: string;
  tags: string[];
  ai_disclosure_note: string;
}

export interface Episode {
  id: string;
  title: string;
  slug: string;
  topic: string;
  format: EpisodeFormat;
  accent: AccentTheme;
  backdrop_theme?: BackdropTheme;
  style_blueprint?: StyleBlueprint;
  visual_engine?: VisualEngine;
  theme?: EpisodeTheme;
  format_ref?: string;
  voice_mode?: VoiceMode;
  signature_test?: string;
  creator_pov?: string;
  community_prompt?: string;
  is_demo?: boolean;
  target_audience?: string;
  open_loop?: string;
  payoff_scene_id?: string;
  sources: SourceItem[];
  packaging: YouTubePackaging;
  scenes: EpisodeScene[];
}

export interface OriginalityCheck {
  id: string;
  label: string;
  passed: boolean;
  hint: string;
}

export interface ValidationIssue {
  level: 'error' | 'warning';
  code: string;
  scene_id?: string;
  message: string;
}

export interface ValidationReport {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  stats: {
    scene_count: number;
    total_duration_sec: number;
    unique_scene_types: number;
    short_tagged_count: number;
    source_count: number;
    has_caveat_scene: boolean;
    hook_duration_sec: number;
    max_consecutive_same_type: number;
    originality_score: number;
  };
  originality_checks: OriginalityCheck[];
}

export const STYLE_BLUEPRINT_LABELS: Record<StyleBlueprint, { label: string; desc: string }> = {
  ai_grid_farzad: {
    label: 'AI Grid × Farzad Review',
    desc: 'Cold open → hype strip → Setup/Tension/Payoff → unit economics → My Honest Take',
  },
  head_to_head: {
    label: 'Head-to-Head Battle',
    desc: 'Direct A vs B benchmark & real cost-per-outcome showdown with clear verdict',
  },
  deep_explainer: {
    label: 'Deep Explainer',
    desc: 'First-principles systems breakdown of how something works & real bottlenecks',
  },
  post_mortem: {
    label: 'Industry Post-Mortem',
    desc: 'Timeline reconstruction of a shift, launch, or failure + macro implications',
  },
};

export const VOICE_MODE_LABELS: Record<VoiceMode, string> = {
  hybrid_intro_outro: 'Hybrid (Your Hook + Verdict)',
  human_only: 'Your Real Voiceover',
  synthetic_disclosed: 'Disclosed Synthetic (Fenrir)',
};

export const ACCENT_PALETTES: Record<
  AccentTheme,
  { hex: string; rgb: string; secondary: string; label: string }
> = {
  cyan: {
    hex: '#22d3ee',
    rgb: '34, 211, 238',
    secondary: '#3b82f6',
    label: 'Cyan Electric',
  },
  red: {
    hex: '#f43f5e',
    rgb: '244, 63, 94',
    secondary: '#fb923c',
    label: 'Crimson Signal',
  },
  amber: {
    hex: '#f59e0b',
    rgb: '245, 158, 11',
    secondary: '#facc15',
    label: 'Amber Thrust',
  },
  violet: {
    hex: '#a78bfa',
    rgb: '167, 139, 250',
    secondary: '#38bdf8',
    label: 'Violet Horizon',
  },
};

export function getAccentPalette(accent: AccentTheme): {
  hex: string;
  rgb: string;
  secondary: string;
  label: string;
} {
  if (accent && ACCENT_PALETTES[accent]) return ACCENT_PALETTES[accent];
  const raw = String(accent || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
    const r = parseInt(raw.slice(1, 3), 16);
    const g = parseInt(raw.slice(3, 5), 16);
    const b = parseInt(raw.slice(5, 7), 16);
    const sec = `#${Math.round(r * 0.72 + 255 * 0.28).toString(16).padStart(2, '0')}${Math.round(
      g * 0.72 + 255 * 0.28
    )
      .toString(16)
      .padStart(2, '0')}${Math.round(b * 0.72 + 255 * 0.28).toString(16).padStart(2, '0')}`;
    return { hex: raw, rgb: `${r}, ${g}, ${b}`, secondary: sec, label: `Custom ${raw}` };
  }
  return ACCENT_PALETTES.cyan;
}

export const SCENE_TYPE_LABELS: Record<SceneType, string> = {
  hook_slam: 'Hook Slam',
  vs_battle: 'VS Battle',
  big_stat: 'Big Stat Ring',
  bench_race: 'Benchmark Race',
  headline_zoom: 'Headline Zoom',
  terminal_demo: 'Terminal Demo',
  tweet_card: 'Post Quote Card',
  evidence_pan: 'Evidence Pan',
  timeline_node: 'Timeline Roadmap',
  chapter_bumper: 'Chapter Bumper',
};

export const BANNED_INTRO_PHRASES = [
  'welcome back',
  'hey guys',
  'in this video',
  "what's up everyone",
  'before we get started',
  'smash that like',
];
