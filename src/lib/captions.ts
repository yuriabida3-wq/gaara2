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
 * 7 words for 16:9 long-form) with natural punctuation-weighted timings.
 * Mirrors the proportional timing logic in pipeline/02_audio.py.
 */
export function buildCaptionChunks(
  narration: string,
  durationSec: number,
  isVertical: boolean
): CaptionChunk[] {
  const rawWords = (narration || '').trim().split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return [];

  const speechDur = Math.max(0.4, durationSec * 0.92);
  const weights = rawWords.map((w) =>
    Math.max(2, w.length + (/[.,;:!?]$/.test(w) ? 3 : 0))
  );
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  let cursor = 0;
  const timed: TimedWord[] = rawWords.map((word, index) => {
    const wd = (weights[index] / totalWeight) * speechDur;
    const item: TimedWord = { word, start: cursor, end: cursor + wd, index };
    cursor += wd;
    return item;
  });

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
        end: isLast ? durationSec : buf[buf.length - 1].end,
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
