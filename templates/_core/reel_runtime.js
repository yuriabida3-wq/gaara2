/**
 * TechPulse Studio — Deterministic Timeline Runtime (`window.seek(t)` + `window.setTimeline`)
 * Compatible with termux-reel-studio contract:
 *   window.SCENES = [{ id, narasi, narration, duration, ... }, ...]
 *   window.setTimeline(durationsArray)
 *   window.seek(t)
 */
(function (root) {
  function clamp01(v) {
    return Math.max(0, Math.min(1, Number(v) || 0));
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, Number(v) || 0));
  }

  function lerp(a, b, t) {
    return a + (b - a) * clamp01(t);
  }

  function smooth(t) {
    const x = clamp01(t);
    return x * x * (3 - 2 * x);
  }

  function easeOutCubic(t) {
    const x = clamp01(t);
    return 1 - Math.pow(1 - x, 3);
  }

  function easeOutBack(t, overshoot) {
    const s = overshoot === undefined ? 1.70158 : overshoot;
    const x = clamp01(t) - 1;
    return 1 + (s + 1) * x * x * x + s * x * x;
  }

  function elasticOut(t) {
    const x = clamp01(t);
    if (x === 0 || x === 1) return x;
    return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  }

  function squashStretch(t, freq) {
    const x = clamp01(t);
    const decay = Math.exp(-5 * x);
    const amp = 0.28 * decay * Math.sin(x * Math.PI * (freq || 2.8));
    return { sx: 1 + amp, sy: 1 - amp };
  }

  const state = {
    scenes: [],
    starts: {},
    durations: {},
    ends: {},
    total: 0,
    renders: [],
    wordsByScene: {},
  };

  function recompute(durationsArr) {
    const scenes = root.SCENES || state.scenes || [];
    state.scenes = scenes;
    state.starts = {};
    state.durations = {};
    state.ends = {};
    let cursor = 0;
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i] || {};
      const id = sc.id || 's' + (i + 1);
      const rawDur = Array.isArray(durationsArr) && Number.isFinite(Number(durationsArr[i]))
        ? Number(durationsArr[i])
        : Number(sc.duration_sec || sc.duration || 4.5);
      const dur = Math.max(0.8, rawDur);
      state.starts[id] = cursor;
      state.durations[id] = dur;
      cursor += dur;
      state.ends[id] = cursor;
    }
    state.total = cursor;
    root.TOTAL = cursor;
    return cursor;
  }

  // Relative scene helpers (termux-reel-studio convention)
  function A(id) {
    return state.starts[id] || 0;
  }

  function D(id) {
    return state.durations[id] || 4.5;
  }

  function P(id, t) {
    const st = A(id);
    const dur = D(id);
    return clamp01((t - st) / Math.max(0.05, dur));
  }

  function activeSceneAt(t) {
    const scenes = root.SCENES || state.scenes || [];
    if (!scenes.length) return { idx: 0, id: 's1', localT: 0, duration: 4.5, progress: 0 };
    const clamped = Math.max(0, Math.min(state.total - 0.0001, Number(t) || 0));
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i];
      const id = sc.id || 's' + (i + 1);
      const st = A(id);
      const dur = D(id);
      if (clamped < st + dur || i === scenes.length - 1) {
        const localT = Math.max(0, clamped - st);
        return {
          idx: i,
          id,
          scene: sc,
          localT,
          duration: dur,
          progress: clamp01(localT / Math.max(0.05, dur)),
        };
      }
    }
    return { idx: 0, id: 's1', localT: 0, duration: 4.5, progress: 0 };
  }

  function buildWordChunks(text, duration, isVertical, wordTimings) {
    const words = [];
    if (Array.isArray(wordTimings) && wordTimings.length > 0) {
      const base = Number(wordTimings[0]?.sceneStart || 0);
      for (let i = 0; i < wordTimings.length; i++) {
        const w = wordTimings[i];
        words.push({
          word: String(w.word || ''),
          start: Math.max(0, Number(w.start) - base),
          end: Math.max(0.06, Number(w.end) - base),
          index: i,
        });
      }
    } else {
      const raw = String(text || '').trim().split(/\s+/).filter(Boolean);
      const totalW = raw.reduce((s, w) => s + Math.max(2, w.length + (/[,.!?]$/.test(w) ? 2 : 0)), 0) || 1;
      let cursor = 0;
      const speechDur = Math.max(0.4, duration * 0.9);
      for (let i = 0; i < raw.length; i++) {
        const w = raw[i];
        const wt = Math.max(2, w.length + (/[,.!?]$/.test(w) ? 2 : 0));
        const wd = (wt / totalW) * speechDur;
        words.push({ word: w, start: cursor, end: cursor + wd, index: i });
        cursor += wd;
      }
    }

    const maxPer = isVertical ? 4 : 7;
    const chunks = [];
    let buf = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      buf.push(w);
      const done =
        /[.!?]$/.test(w.word) ||
        (/[,;:]$/.test(w.word) && buf.length >= 3) ||
        buf.length >= maxPer ||
        i === words.length - 1;
      if (done) {
        chunks.push({
          words: buf,
          start: buf[0].start,
          end: i === words.length - 1 ? duration : buf[buf.length - 1].end,
        });
        buf = [];
      }
    }
    return { chunks, words };
  }

  function findWordTime(words, needleWord, duration, fallbackSec) {
    const fb = fallbackSec === undefined ? 0.25 : fallbackSec;
    if (!needleWord || !Array.isArray(words) || !words.length) return fb;
    const cleanNeedle = String(needleWord).toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (!cleanNeedle) return fb;
    for (let i = 0; i < words.length; i++) {
      const cleanW = String(words[i].word || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
      if (cleanW && cleanW.includes(cleanNeedle)) {
        return Math.max(0, words[i].start - 0.08);
      }
    }
    return Math.min(duration * 0.35, fb);
  }

  async function syncMediaAndWait() {
    const vids = Array.from(document.querySelectorAll('video'));
    if (!vids.length) return true;
    await Promise.all(
      vids.map((v) => {
        if (!v.seeking) return Promise.resolve();
        return new Promise((resolve) => {
          const timer = setTimeout(resolve, 250);
          v.addEventListener(
            'seeked',
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        });
      })
    );
    return true;
  }

  if (typeof root.setTimeline !== 'function') {
    root.setTimeline = function (durationsArr) {
      return recompute(durationsArr);
    };
  }

  root.A = A;
  root.D = D;
  root.P = P;
  root.TechPulseTimeline = {
    clamp,
    clamp01,
    lerp,
    smooth,
    easeOutCubic,
    easeOutBack,
    elasticOut,
    squashStretch,
    recompute,
    activeSceneAt,
    buildWordChunks,
    findWordTime,
    syncMediaAndWait,
    A,
    D,
    P,
  };
})(typeof window !== 'undefined' ? window : globalThis);
