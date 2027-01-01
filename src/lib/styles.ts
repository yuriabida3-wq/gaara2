import type { StylePackId, ThemeFontStyle, TtsEngine, VoiceProfile } from '../types/episode.ts';

export interface StylePack {
  id: StylePackId;
  name: string;
  tagline: string;
  bestFor: string;
  mode: 'dark' | 'light';
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  danger: string;
  success: string;
  mapLand: string;
  mapStroke: string;
  mapHighlight: string;
  captionBg: string;
  captionText: string;
  captionActive: string;
  fontStyle: ThemeFontStyle;
  fontClass: string;
  textureClass: string;
  sketchyDefault: boolean;
  defaultTransition: 'cut' | 'fade' | 'slide' | 'zoom' | 'wipe';
  defaultVoice: VoiceProfile;
}

export const FREE_VOICE_OPTIONS: Array<{
  engine: TtsEngine;
  voice_id: string;
  label: string;
  tone: string;
  cost: string;
}> = [
  { engine: 'gemini', voice_id: 'Charon', label: 'Gemini Charon (Warm Doc)', tone: 'Human studio mic · warm & thoughtful', cost: 'Gemini API · Natural human tone' },
  { engine: 'gemini', voice_id: 'Fenrir', label: 'Gemini Fenrir (Deep Analyst)', tone: 'Crisp documentary narrator', cost: 'Gemini API · Natural human tone' },
  { engine: 'gemini', voice_id: 'Kore', label: 'Gemini Kore (Clear Explainer)', tone: 'Expressive upbeat storyteller', cost: 'Gemini API · Natural human tone' },
  { engine: 'gemini', voice_id: 'Puck', label: 'Gemini Puck (Lively Creator)', tone: 'Fast conversational creator vibe', cost: 'Gemini API · Natural human tone' },
  { engine: 'gemini', voice_id: 'Zephyr', label: 'Gemini Zephyr (Calm Host)', tone: 'Smooth reflective narration', cost: 'Gemini API · Natural human tone' },
  { engine: 'edge', voice_id: 'en-US-AndrewNeural', label: 'Edge Andrew (Keyless)', tone: 'Clear US documentary narrator', cost: 'Free keyless · Exact word timing' },
  { engine: 'edge', voice_id: 'en-US-GuyNeural', label: 'Edge Guy (Keyless)', tone: 'Punchy broadcast news pace', cost: 'Free keyless · Exact word timing' },
  { engine: 'edge', voice_id: 'en-GB-RyanNeural', label: 'Edge Ryan (UK Keyless)', tone: 'Calm British explainer', cost: 'Free keyless · Exact word timing' },
  { engine: 'edge', voice_id: 'en-KE-ChilembaNeural', label: 'Edge Chilemba (Kenyan Male)', tone: 'Authentic East African English', cost: 'Free keyless · Exact word timing' },
  { engine: 'edge', voice_id: 'en-KE-AsiliaNeural', label: 'Edge Asilia (Kenyan Female)', tone: 'Clear East African English', cost: 'Free keyless · Exact word timing' },
  { engine: 'edge', voice_id: 'en-US-AvaNeural', label: 'Edge Ava (Keyless)', tone: 'Engaging conversational pace', cost: 'Free keyless · Exact word timing' },
  { engine: 'kokoro', voice_id: 'am_michael', label: 'Kokoro Michael (Offline)', tone: 'Deep studio US male', cost: 'Free offline · Whisper aligned' },
  { engine: 'kokoro', voice_id: 'af_heart', label: 'Kokoro Heart (Offline)', tone: 'Warm clear storyteller', cost: 'Free offline · Whisper aligned' },
  { engine: 'kokoro', voice_id: 'bm_george', label: 'Kokoro George (Offline)', tone: 'Crisp UK narrator', cost: 'Free offline · Whisper aligned' },
];

export const STYLE_PACKS: Record<StylePackId, StylePack> = {
  editorial_news: {
    id: 'editorial_news',
    name: 'Editorial Newsroom',
    tagline: 'Deep slate, amber signal, high-trust headlines',
    bestFor: 'Kenya, elections, politics, finance & breaking stories',
    mode: 'dark',
    bg: '#0E131D',
    surface: '#161E2E',
    surfaceAlt: '#1E293B',
    border: 'rgba(241, 245, 249, 0.14)',
    text: '#F8FAFC',
    muted: '#94A3B8',
    accent: '#F59E0B',
    accent2: '#38BDF8',
    danger: '#F43F5E',
    success: '#10B981',
    mapLand: '#1E293B',
    mapStroke: '#475569',
    mapHighlight: '#F59E0B',
    captionBg: 'rgba(11, 14, 20, 0.88)',
    captionText: '#E2E8F0',
    captionActive: '#FBBF24',
    fontStyle: 'editorial',
    fontClass: 'font-display',
    textureClass: 'texture-grid',
    sketchyDefault: false,
    defaultTransition: 'slide',
    defaultVoice: { engine: 'edge', voice_id: 'en-US-AndrewNeural', rate: '+4%', speed: 1.04, label: 'Andrew (Warm Doc)' },
  },
  clean_doc: {
    id: 'clean_doc',
    name: 'Clean Documentary',
    tagline: 'Matte charcoal, crisp sky highlights & breathing room',
    bestFor: 'SpaceX, Tesla, science, engineering & global explainers',
    mode: 'dark',
    bg: '#0B1018',
    surface: '#121A26',
    surfaceAlt: '#1A2436',
    border: 'rgba(226, 232, 240, 0.12)',
    text: '#F1F5F9',
    muted: '#94A3B8',
    accent: '#38BDF8',
    accent2: '#2DD4BF',
    danger: '#FB7185',
    success: '#34D399',
    mapLand: '#1A2436',
    mapStroke: '#384B66',
    mapHighlight: '#38BDF8',
    captionBg: 'rgba(8, 12, 20, 0.86)',
    captionText: '#F1F5F9',
    captionActive: '#38BDF8',
    fontStyle: 'clean',
    fontClass: 'font-display',
    textureClass: '',
    sketchyDefault: false,
    defaultTransition: 'fade',
    defaultVoice: { engine: 'edge', voice_id: 'en-US-GuyNeural', rate: '+2%', speed: 1.02, label: 'Guy (News Anchor)' },
  },
  paper_sketch: {
    id: 'paper_sketch',
    name: 'Paper Sketchbook',
    tagline: 'Warm cream paper, ink strokes & hand-drawn callouts',
    bestFor: 'Stories, history, psychology, economics & "how it works"',
    mode: 'light',
    bg: '#FAF6EE',
    surface: '#FFFFFF',
    surfaceAlt: '#F0E9DB',
    border: 'rgba(24, 24, 27, 0.18)',
    text: '#18181B',
    muted: '#52525B',
    accent: '#E11D48',
    accent2: '#0284C7',
    danger: '#DC2626',
    success: '#059669',
    mapLand: '#E5DEC9',
    mapStroke: '#78716C',
    mapHighlight: '#E11D48',
    captionBg: 'rgba(24, 24, 27, 0.90)',
    captionText: '#FAFAF9',
    captionActive: '#FDE047',
    fontStyle: 'hand',
    fontClass: 'font-display',
    textureClass: 'texture-paper',
    sketchyDefault: true,
    defaultTransition: 'wipe',
    defaultVoice: { engine: 'edge', voice_id: 'en-US-AvaNeural', rate: '+2%', speed: 1.02, label: 'Ava (Storyteller)' },
  },
  chalkboard: {
    id: 'chalkboard',
    name: 'Studio Chalkboard',
    tagline: 'Deep forest slate with warm chalk gold & coral marks',
    bestFor: 'Breakdowns, debates, lessons & myth-busting',
    mode: 'dark',
    bg: '#14201C',
    surface: '#1B2B26',
    surfaceAlt: '#243831',
    border: 'rgba(248, 250, 252, 0.18)',
    text: '#F5F5F0',
    muted: '#B4C6BF',
    accent: '#FBBF24',
    accent2: '#FB7185',
    danger: '#F87171',
    success: '#6EE7B7',
    mapLand: '#21362F',
    mapStroke: '#6B8B7E',
    mapHighlight: '#FBBF24',
    captionBg: 'rgba(13, 21, 18, 0.90)',
    captionText: '#F5F5F0',
    captionActive: '#FBBF24',
    fontStyle: 'hand',
    fontClass: 'font-display',
    textureClass: 'texture-chalk',
    sketchyDefault: true,
    defaultTransition: 'fade',
    defaultVoice: { engine: 'edge', voice_id: 'en-GB-RyanNeural', rate: '+0%', speed: 1.0, label: 'Ryan (British Analyst)' },
  },
  minimal_editorial: {
    id: 'minimal_editorial',
    name: 'Minimal Editorial',
    tagline: 'Crisp off-white, sharp Swiss layout & cobalt data ink',
    bestFor: 'Business, policy, money math & investor briefings',
    mode: 'light',
    bg: '#F4F5F7',
    surface: '#FFFFFF',
    surfaceAlt: '#E5E7EB',
    border: 'rgba(15, 23, 42, 0.14)',
    text: '#0F172A',
    muted: '#475569',
    accent: '#2563EB',
    accent2: '#EA580C',
    danger: '#DC2626',
    success: '#16A34A',
    mapLand: '#DDE2EA',
    mapStroke: '#94A3B8',
    mapHighlight: '#2563EB',
    captionBg: 'rgba(15, 23, 42, 0.92)',
    captionText: '#F8FAFC',
    captionActive: '#93C5FD',
    fontStyle: 'bold',
    fontClass: 'font-display',
    textureClass: '',
    sketchyDefault: false,
    defaultTransition: 'slide',
    defaultVoice: { engine: 'edge', voice_id: 'en-US-AndrewNeural', rate: '+3%', speed: 1.03, label: 'Andrew (Warm Doc)' },
  },
  blueprint: {
    id: 'blueprint',
    name: 'Engineering Blueprint',
    tagline: 'Deep drafting navy, technical grid & crisp vector lines',
    bestFor: 'Rockets, batteries, EVs, hardware & systems architecture',
    mode: 'dark',
    bg: '#08182E',
    surface: '#0E2442',
    surfaceAlt: '#163259',
    border: 'rgba(125, 211, 252, 0.25)',
    text: '#F0F9FF',
    muted: '#93C5FD',
    accent: '#38BDF8',
    accent2: '#FDE047',
    danger: '#FB7185',
    success: '#4ADE80',
    mapLand: '#122E52',
    mapStroke: '#38BDF8',
    mapHighlight: '#FDE047',
    captionBg: 'rgba(5, 14, 28, 0.90)',
    captionText: '#F0F9FF',
    captionActive: '#FDE047',
    fontStyle: 'mono',
    fontClass: 'font-display',
    textureClass: 'texture-blueprint',
    sketchyDefault: false,
    defaultTransition: 'zoom',
    defaultVoice: { engine: 'edge', voice_id: 'en-US-GuyNeural', rate: '+2%', speed: 1.02, label: 'Guy (News Anchor)' },
  },
};

export const STYLE_PACK_LIST: StylePack[] = Object.values(STYLE_PACKS);

export function getStylePack(id?: StylePackId | string): StylePack {
  if (id && id in STYLE_PACKS) {
    return STYLE_PACKS[id as StylePackId];
  }
  return STYLE_PACKS.editorial_news;
}
