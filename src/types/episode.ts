export type AccentTheme = 'cyan' | 'red' | 'amber' | 'violet' | (string & {});

export type StylePackId =
  | 'editorial_news'
  | 'clean_doc'
  | 'paper_sketch'
  | 'chalkboard'
  | 'minimal_editorial'
  | 'blueprint';

export type VisualEngine =
  | 'hybrid'
  | 'auto'
  | 'cards'
  | 'stickman'
  | 'whiteboard'
  | 'kinetic';

export type ThemeFontStyle = 'clean' | 'hand' | 'editorial' | 'bold' | 'mono';

export type StickmanPose =
  | 'neutral'
  | 'thinking'
  | 'pointing'
  | 'running'
  | 'celebrating'
  | 'shocked'
  | 'shrug';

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
  | 'scale'
  | (string & {});

export type BackdropTheme = 'auto' | 'studio' | 'space' | 'ai' | 'finance' | 'nature';
export type SceneMediaKind = 'auto' | 'photo' | 'video';

export type StyleBlueprint =
  | 'ai_grid_farzad'
  | 'head_to_head'
  | 'deep_explainer'
  | 'post_mortem';

export type VoiceMode = 'human_only' | 'hybrid_intro_outro' | 'synthetic_disclosed';
export type TtsEngine = 'edge' | 'kokoro' | 'gemini' | 'browser';

export interface VoiceProfile {
  engine: TtsEngine;
  voice_id: string;
  rate?: string; // e.g. '+0%', '-5%', '+8%'
  speed?: number; // 0.75 - 1.35
  label?: string;
}

/** @deprecated Legacy wireframe models — removed from active UI and StoryScript */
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

export type SfxCue = 'none' | 'impact' | 'whoosh' | 'riser' | 'ping' | 'pop' | 'tick' | 'paper' | 'chime';
export type MusicMood = 'none' | 'news_pulse' | 'doc_minimal' | 'tension' | 'hopeful' | 'tech_drive' | 'story_warm';
export type TransitionType = 'cut' | 'fade' | 'slide' | 'zoom' | 'wipe';
export type CameraMotion = 'static' | 'ken_burns_in' | 'ken_burns_out' | 'pan_left' | 'pan_right' | 'drift';

export type BackgroundKind = 'style' | 'paper' | 'slate' | 'grid' | 'blueprint' | 'gradient' | 'photo' | 'clip';

export interface SceneBackgroundSpec {
  kind: BackgroundKind;
  query?: string;
  url?: string;
  asset_id?: string;
  scrim?: number; // 0..0.9
}

export interface LockedMedia {
  url: string;
  kind: 'image' | 'video';
  source: 'pexels' | 'pixabay' | 'wikimedia' | 'openverse' | 'nasa' | 'library' | 'upload' | 'external';
  label?: string;
  license?: string;
  query?: string;
  asset_id?: string;
  locked: boolean;
  relevance_score?: number;
}

export type MapRegionPreset =
  | 'world'
  | 'africa'
  | 'east_africa'
  | 'kenya'
  | 'usa'
  | 'europe'
  | 'asia'
  | 'middle_east';

export interface MapPinSpec {
  name: string;
  lat: number;
  lon: number;
  label?: string;
  color?: string;
  pulse?: boolean;
}

export interface MapArcSpec {
  from: string; // pin name or "lat,lon"
  to: string;
  label?: string;
  color?: string;
}

export interface MapSpec {
  region: MapRegionPreset;
  title?: string;
  highlight_countries?: string[]; // ISO names e.g. "Kenya", "United States of America"
  pins?: MapPinSpec[];
  arcs?: MapArcSpec[];
  zoom_to?: { lat: number; lon: number; scale?: number };
  sketchy?: boolean;
  at_word?: string;
}

export type ChartKind =
  | 'bar'
  | 'bar_race'
  | 'seat'
  | 'donut'
  | 'line'
  | 'vs'
  | 'counter'
  | 'split';

export interface ChartDatum {
  label: string;
  value: number;
  max_value?: number;
  unit?: string;
  color?: string;
  highlight?: boolean;
  note?: string;
}

export interface ChartSpec {
  kind: ChartKind;
  title?: string;
  subtitle?: string;
  items: ChartDatum[];
  unit?: string;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  total_seats?: number; // for election seat/hemisphere chart
  majority_mark?: number;
  caveat?: string;
  at_word?: string;
}

export interface FlowNodeSpec {
  id: string;
  label: string;
  sublabel?: string;
  icon?: string; // iconify id or short catalog key
  highlight?: boolean;
}

export interface FlowSpec {
  title?: string;
  direction?: 'horizontal' | 'vertical';
  nodes: FlowNodeSpec[];
  at_word?: string;
}

export type AnnotationShape = 'circle' | 'underline' | 'highlight' | 'box' | 'arrow' | 'bracket' | 'cross';

export interface AnnotationSpec {
  id: string;
  shape: AnnotationShape;
  target?: string; // region label, text, or quadrant
  label?: string;
  x: number; // 0..100 %
  y: number; // 0..100 %
  w?: number; // 0..100 %
  h?: number; // 0..100 %
  to_x?: number; // arrow endpoint %
  to_y?: number;
  color?: string;
  at_word?: string;
}

export type VisualLayerKind =
  | 'headline'
  | 'stat'
  | 'badge'
  | 'icon'
  | 'stickman'
  | 'map'
  | 'chart'
  | 'flow'
  | 'timeline'
  | 'quote'
  | 'headline_cut'
  | 'evidence'
  | 'image'
  | 'caveat';

export interface VisualLayer {
  id: string;
  kind: VisualLayerKind;
  at_word?: string;
  enter_sec?: number;
  duration_sec?: number;
  position?: 'center' | 'left' | 'right' | 'top' | 'bottom' | 'lower_third' | 'top_right';
  text?: string;
  subtext?: string;
  icon?: string; // Iconify name e.g. 'tabler:rocket' or catalog alias
  pose?: StickmanPose;
  value?: number;
  prefix?: string;
  suffix?: string;
  url?: string;
  source_label?: string;
  color?: string;
  meta?: Record<string, string | number | boolean | undefined>;
}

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
  visual_style?:
    | 'stickman_minimal'
    | 'whiteboard'
    | 'storybook'
    | 'kinetic_clean'
    | 'retro_crt'
    | 'tech_dark'
    | 'editorial_news'
    | 'blueprint';
}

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
  left?: ContenderSpec;
  right?: ContenderSpec;
  stat_value?: number;
  stat_prefix?: string;
  stat_suffix?: string;
  stat_decimals?: number;
  stat_label?: string;
  delta?: string;
  ring_percent?: number;
  rows?: BenchRow[];
  publication?: string;
  article_date?: string;
  highlight_phrase?: string;
  excerpt?: string;
  prompt_cmd?: string;
  terminal_lines?: string[];
  output_badge?: string;
  handle?: string;
  display_name?: string;
  verified?: boolean;
  post_date?: string;
  quote?: string;
  highlight_words?: string;
  image_url?: string;
  image_caption?: string;
  callout_x?: number;
  callout_y?: number;
  callout_label?: string;
  steps?: TimelineStep[];
  chapter_number?: string;
}

export interface WordTiming {
  word: string;
  start: number;
  end: number;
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
  /** @deprecated Legacy 3D model slot — retained strictly for backward-compatible parsing */
  model_3d?: Model3DType;
  footage_clip?: FootageClip;
  broll_query?: string;
  backdrop_theme?: BackdropTheme;
  media_kind?: SceneMediaKind;
  stickman_pose?: StickmanPose;
  visual_cue?: string;
  anchor_word?: string;
  icon?: ExplainerIcon;
  diagram?: string;
  visual_only?: boolean;
  // Hybrid StoryScript extensions
  background?: SceneBackgroundSpec;
  locked_media?: LockedMedia;
  layers?: VisualLayer[];
  map_spec?: MapSpec;
  chart_spec?: ChartSpec;
  flow_spec?: FlowSpec;
  annotations?: AnnotationSpec[];
  camera_motion?: CameraMotion;
  transition_in?: TransitionType;
  illustrative_label?: string;
  word_timings?: WordTiming[];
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
  style_pack?: StylePackId;
  visual_engine?: VisualEngine;
  theme?: EpisodeTheme;
  music_mood?: MusicMood;
  voice_profile?: VoiceProfile;
  tts_voice?: string;
  storyscript_source?: string;
  reel_html?: string;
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

export interface LibraryAsset {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'audio';
  category: string;
  tags: string[];
  url: string;
  license?: string;
  created_at: string;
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
    locked_media_count: number;
    static_beats_count: number;
  };
  originality_checks: OriginalityCheck[];
}

export const STYLE_BLUEPRINT_LABELS: Record<StyleBlueprint, { label: string; desc: string }> = {
  ai_grid_farzad: {
    label: 'Hybrid Explainer',
    desc: 'Cold open → maps/charts/clips → mechanism breakdown → trade-offs → honest verdict',
  },
  head_to_head: {
    label: 'Head-to-Head Battle',
    desc: 'Direct A vs B metric comparison with real stakes and a clear winner',
  },
  deep_explainer: {
    label: 'Visual Deep Dive',
    desc: 'First-principles flow diagrams, animated drawings, and evidence receipts',
  },
  post_mortem: {
    label: 'News & Timeline',
    desc: 'Step-by-step reconstruction of elections, launches, or shifts + implications',
  },
};

export const VOICE_MODE_LABELS: Record<VoiceMode, string> = {
  hybrid_intro_outro: 'Hybrid (Your Hook + Verdict)',
  human_only: 'Your Real Voiceover',
  synthetic_disclosed: 'Disclosed Synthetic Narration',
};

export const ACCENT_PALETTES: Record<
  AccentTheme,
  { hex: string; rgb: string; secondary: string; label: string }
> = {
  amber: {
    hex: '#F59E0B',
    rgb: '245, 158, 11',
    secondary: '#FBBF24',
    label: 'Editorial Amber',
  },
  cyan: {
    hex: '#38BDF8',
    rgb: '56, 189, 248',
    secondary: '#818CF8',
    label: 'Documentary Sky',
  },
  red: {
    hex: '#F43F5E',
    rgb: '244, 63, 94',
    secondary: '#FB923C',
    label: 'Breaking Signal',
  },
  violet: {
    hex: '#A78BFA',
    rgb: '167, 139, 250',
    secondary: '#38BDF8',
    label: 'Analyst Violet',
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
  return ACCENT_PALETTES.amber;
}

export const SCENE_TYPE_LABELS: Record<SceneType, string> = {
  hook_slam: 'Hook Slam',
  vs_battle: 'VS Comparison',
  big_stat: 'Big Number',
  bench_race: 'Bar Chart',
  headline_zoom: 'Headline Cutout',
  terminal_demo: 'Flow / Breakdown',
  tweet_card: 'Quote Card',
  evidence_pan: 'Evidence & Map',
  timeline_node: 'Timeline',
  chapter_bumper: 'Chapter Break',
};

export const BANNED_INTRO_PHRASES = [
  'welcome back',
  'hey guys',
  'in this video',
  "what's up everyone",
  'before we get started',
  'smash that like',
];
