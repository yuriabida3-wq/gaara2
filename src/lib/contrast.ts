// Universal WCAG 2.x contrast engine + script-aware backdrop & keyword resolver.
// Ensures highlighted words and captions stay readable on both light paper cards and dark stages.
import type { BackdropTheme, EpisodeScene } from '../types/episode.ts';

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): Rgb {
  const clean = (hex || '#22d3ee').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return { r: 34, g: 211, b: 238 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const to = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function getRelativeLuminance({ r, g, b }: Rgb): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexToRgb(hexA));
  const l2 = getRelativeLuminance(hexToRgb(hexB));
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Iteratively darkens an accent hex color until it achieves >= targetRatio WCAG contrast
 * against a light paper card background (#f8fafc).
 */
export function getAccessibleAccentOnLight(accentHex: string, targetRatio = 4.6): string {
  let rgb = hexToRgb(accentHex);
  for (let i = 0; i < 16; i++) {
    const candidate = rgbToHex(rgb);
    if (getContrastRatio(candidate, '#f8fafc') >= targetRatio) {
      return candidate;
    }
    rgb = {
      r: rgb.r * 0.84,
      g: rgb.g * 0.84,
      b: rgb.b * 0.84,
    };
  }
  return '#0f172a';
}

/**
 * Returns WCAG-safe text, highlight background, and underline colors for inline phrase highlights.
 */
export function getHighlightPalette(accentHex: string, surface: 'dark' | 'light') {
  const rgb = hexToRgb(accentHex);
  if (surface === 'light') {
    const deepAccent = getAccessibleAccentOnLight(accentHex, 4.8);
    return {
      textColor: '#0f172a',
      bgRgba: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.30)`,
      underlineColor: deepAccent,
      fontWeight: 700,
    };
  }
  return {
    textColor: '#ffffff',
    bgRgba: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.30)`,
    underlineColor: accentHex,
    fontWeight: 700,
  };
}

const SPACE_RE =
  /\b(space|starship|spacex|rocket|orbit|orbital|mars|moon|lunar|nasa|booster|raptor|re-?entry|galaxy|planet|satellite|launch|astronaut|asteroid|comet|cosmos|telescope|mechazilla|thermal|plasma|heat\s?shield)\b/i;
const AI_RE =
  /\b(ai|artificial intelligence|llm|gpt|claude|gemini|opus|helium|model|neural|gpu|chip|nvidia|compute|token|benchmark|code|coding|software|developer|robot|robotics|algorithm|data center|server|cyber|terminal|quantum|agent)\b/i;
const FINANCE_RE =
  /\b(money|finance|stock|market|invest|crypto|bitcoin|bank|economy|inflation|price|cost|dollar|billion|million|revenue|profit|ipo|wall street|trading|wealth|tax|budget|salary|debt|interest rate|fund)\b/i;
const NATURE_RE =
  /\b(nature|ocean|forest|climate|health|food|cook|cooking|recipe|fitness|brain|sleep|water|energy|solar|wind|earth|plant|animal|wildlife|biology|medical|doctor|science|lab|travel|mountain|weather|eco|battery|green)\b/i;

export type ResolvedBackdrop = Exclude<BackdropTheme, 'auto'>;

export function detectBackdropFromText(text: string): ResolvedBackdrop {
  const s = String(text || '');
  if (SPACE_RE.test(s)) return 'space';
  if (AI_RE.test(s)) return 'ai';
  if (FINANCE_RE.test(s)) return 'finance';
  if (NATURE_RE.test(s)) return 'nature';
  return 'studio';
}

export function resolveSceneBackdrop(
  episodeTheme: BackdropTheme | undefined,
  scene: EpisodeScene,
  episodeTopic = ''
): ResolvedBackdrop {
  if (scene.backdrop_theme && scene.backdrop_theme !== 'auto') {
    return scene.backdrop_theme;
  }
  if (episodeTheme && episodeTheme !== 'auto') {
    return episodeTheme;
  }
  // Auto-pick per scene so consecutive scenes match what the script is actually talking about
  const sceneText = `${scene.broll_query || ''} ${scene.chapter || ''} ${scene.data?.headline || ''} ${scene.narration || ''}`;
  const detected = detectBackdropFromText(sceneText);
  if (detected !== 'studio') return detected;
  return detectBackdropFromText(episodeTopic);
}
