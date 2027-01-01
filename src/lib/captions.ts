import type { EpisodeScene, WordTiming } from '../types/episode.ts';

export interface TimedWord {
  word: string;
  start: number;
  end: number;
  index: number;
}

export interface CaptionChunk {
  words: TimedWord[];
  start: number;
  end: number;
}

/**
 * Splits narration into punchy broadcast caption beats (4 words for 9:16 Shorts,
 * 7 words for 16:9 long-form). Prefers exact word_timings (from Edge-TTS WordBoundary
 * or faster-whisper alignment) and falls back to proportional letter-weighted estimates.
 */
export function buildCaptionChunks(
  narration: string,
  durationSec: number,
  isVertical: boolean,
  wordTimings?: WordTiming[]
): CaptionChunk[] {
  let timed: TimedWord[] = [];

  if (Array.isArray(wordTimings) && wordTimings.length > 0) {
    timed = wordTimings.map((wt, index) => ({
      word: wt.word,
      start: wt.start,
      end: wt.end,
      index,
    }));
  } else {
    const rawWords = (narration || '').trim().split(/\s+/).filter(Boolean);
    if (rawWords.length === 0) return [];

    const speechDur = Math.max(0.4, durationSec * 0.92);
    const weights = rawWords.map((w) =>
      Math.max(2, w.length + (/[.,;:!?]$/.test(w) ? 3 : 0))
    );
    const totalWeight = weights.reduce((a, b) => a + b, 0);

    let cursor = 0;
    timed = rawWords.map((word, index) => {
      const wd = (weights[index] / totalWeight) * speechDur;
      const item: TimedWord = { word, start: cursor, end: cursor + wd, index };
      cursor += wd;
      return item;
    });
  }

  const maxPerChunk = isVertical ? 4 : 7;
  const chunks: CaptionChunk[] = [];
  let buf: TimedWord[] = [];

  for (let i = 0; i < timed.length; i++) {
    const w = timed[i];
    buf.push(w);
    const endsSentence = /[.!?]$/.test(w.word);
    const endsClause = /[,;:]$/.test(w.word) && buf.length >= 3;
    const full = buf.length >= maxPerChunk;
    const isLast = i === timed.length - 1;

    if (endsSentence || endsClause || full || isLast) {
      chunks.push({
        words: buf,
        start: buf[0].start,
        end: isLast ? Math.max(durationSec, buf[buf.length - 1].end) : buf[buf.length - 1].end,
      });
      buf = [];
    }
  }

  return chunks;
}

export function getActiveCaptionState(
  chunks: CaptionChunk[],
  localTime: number
): { chunk: CaptionChunk | null; activeWordIndex: number } {
  if (chunks.length === 0) return { chunk: null, activeWordIndex: -1 };
  const t = Math.max(0, localTime);
  let chosen = chunks[chunks.length - 1];
  for (const ch of chunks) {
    if (t <= ch.end) {
      chosen = ch;
      break;
    }
  }
  let activeWordIndex = chosen.words[chosen.words.length - 1]?.index ?? -1;
  for (const w of chosen.words) {
    if (t <= w.end) {
      activeWordIndex = w.index;
      break;
    }
  }
  return { chunk: chosen, activeWordIndex };
}

/**
 * Resolves the exact local start time (seconds) for an `at "word"` visual reveal.
 */
export function resolveAnchorTime(
  scene: Pick<EpisodeScene, 'narration' | 'duration_sec' | 'word_timings'>,
  anchorWord?: string,
  fallbackSec = 0.25
): number {
  if (!anchorWord || !anchorWord.trim()) return fallbackSec;
  const needle = anchorWord.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (!needle) return fallbackSec;

  if (Array.isArray(scene.word_timings) && scene.word_timings.length > 0) {
    const hit = scene.word_timings.find((wt) =>
      wt.word.toLowerCase().replace(/[^a-z0-9]+/g, '').includes(needle)
    );
    if (hit) return Math.max(0, hit.start - 0.08);
  }

  const rawWords = (scene.narration || '').trim().split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return fallbackSec;
  const idx = rawWords.findIndex((w) =>
    w.toLowerCase().replace(/[^a-z0-9]+/g, '').includes(needle)
  );
  if (idx < 0) return fallbackSec;

  const speechDur = Math.max(0.4, (scene.duration_sec || 5) * 0.9);
  return Math.max(0.05, (idx / Math.max(1, rawWords.length)) * speechDur);
}
