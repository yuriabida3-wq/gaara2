#!/usr/bin/env node
/**
 * TechPulse Studio — Pipeline 04: HyperFrames Scene Compiler (v2 Zero-Overlap Grid)
 * Compiles all 10 scene types into standalone, lint-clean HyperFrames HTML compositions.
 * Uses rigid non-overlapping CSS Grid tracks + chunked broadcast captions synced to timings.json.
 * Usage:
 *   node pipeline/04_build_scene.mjs <episode.json> --scene <id|index> --aspect <16:9|9:16> --out <dir> [--timings timings.json]
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { buildHybridSceneHtml } from './04_build_scene_hybrid.mjs';
import { sanitizeJsonText } from './01_validate.mjs';

const models3dPath = path.resolve(process.cwd(), 'templates/_core/models3d.js');
const sandbox = { globalThis: {} };
sandbox.globalThis = sandbox;
vm.runInNewContext(fs.readFileSync(models3dPath, 'utf-8'), sandbox, { filename: models3dPath });
const MODEL_3D_META = sandbox.TechPulseModels3D?.META || {};

const ACCENTS = {
  cyan: { hex: '#22d3ee', rgb: '34, 211, 238', secondary: '#3b82f6' },
  red: { hex: '#f43f5e', rgb: '244, 63, 94', secondary: '#fb923c' },
  amber: { hex: '#f59e0b', rgb: '245, 158, 11', secondary: '#facc15' },
  violet: { hex: '#a78bfa', rgb: '167, 139, 250', secondary: '#38bdf8' },
};

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      out[key] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    } else if (!out.episode) {
      out.episode = a;
    }
  }
  return out;
}

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s.startsWith('/') || /^https?:\/\//i.test(s) || /^data:image\//i.test(s)) {
    return esc(s);
  }
  return '';
}

function hexToRgb(hex) {
  const clean = String(hex || '#22d3ee').replace('#', '').trim();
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

function rgbToHex({ r, g, b }) {
  const to = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

function getRelativeLuminance({ r, g, b }) {
  const lin = (c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function getContrastRatio(hexA, hexB) {
  const l1 = getRelativeLuminance(hexToRgb(hexA));
  const l2 = getRelativeLuminance(hexToRgb(hexB));
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

function getAccessibleAccentOnLight(accentHex, targetRatio = 4.8) {
  let rgb = hexToRgb(accentHex);
  for (let i = 0; i < 16; i++) {
    const candidate = rgbToHex(rgb);
    if (getContrastRatio(candidate, '#f8fafc') >= targetRatio) return candidate;
    rgb = { r: rgb.r * 0.84, g: rgb.g * 0.84, b: rgb.b * 0.84 };
  }
  return '#0f172a';
}

const SPACE_RE =
  /\b(space|starship|spacex|rocket|orbit|orbital|mars|moon|lunar|nasa|booster|raptor|re-?entry|galaxy|planet|satellite|launch|astronaut|asteroid|comet|cosmos|telescope|mechazilla|thermal|plasma|heat\s?shield)\b/i;
const AI_RE =
  /\b(ai|artificial intelligence|llm|gpt|claude|gemini|opus|helium|model|neural|gpu|chip|nvidia|compute|token|benchmark|code|coding|software|developer|robot|robotics|algorithm|data center|server|cyber|terminal|quantum|agent)\b/i;
const FINANCE_RE =
  /\b(money|finance|stock|market|invest|crypto|bitcoin|bank|economy|inflation|price|cost|dollar|billion|million|revenue|profit|ipo|wall street|trading|wealth|tax|budget|salary|debt|interest rate|fund)\b/i;
const NATURE_RE =
  /\b(nature|ocean|forest|climate|health|food|cook|cooking|recipe|fitness|brain|sleep|water|energy|solar|wind|earth|plant|animal|wildlife|biology|medical|doctor|science|lab|travel|mountain|weather|eco|battery|green)\b/i;

function detectBackdropFromText(text) {
  const s = String(text || '');
  if (SPACE_RE.test(s)) return 'space';
  if (AI_RE.test(s)) return 'ai';
  if (FINANCE_RE.test(s)) return 'finance';
  if (NATURE_RE.test(s)) return 'nature';
  return 'studio';
}

function resolveSceneBackdrop(episodeTheme, scene, episodeTopic) {
  if (scene?.backdrop_theme && scene.backdrop_theme !== 'auto') return String(scene.backdrop_theme);
  if (episodeTheme && episodeTheme !== 'auto') return String(episodeTheme);
  const sceneText = `${scene?.broll_query || ''} ${scene?.chapter || ''} ${scene?.data?.headline || ''} ${scene?.narration || ''}`;
  const detected = detectBackdropFromText(sceneText);
  if (detected !== 'studio') return detected;
  return detectBackdropFromText(episodeTopic);
}

function highlightSubstring(text, phrase, colorHex, surface = 'dark') {
  const safeText = esc(text);
  const needle = String(phrase ?? '').trim();
  if (!needle) return safeText;
  const safeNeedle = esc(needle);
  const idx = safeText.toLowerCase().indexOf(safeNeedle.toLowerCase());
  if (idx === -1) return safeText;
  const rgb = hexToRgb(colorHex);
  const isLight = surface === 'light';
  const textColor = isLight ? '#0f172a' : '#ffffff';
  const underlineColor = isLight ? getAccessibleAccentOnLight(colorHex, 4.8) : colorHex;
  const bgRgba = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.30)`;
  return (
    safeText.slice(0, idx) +
    `<mark class="tp-mark" style="background:${bgRgba};color:${textColor};font-weight:700;padding:0 6px;border-radius:4px;box-shadow:inset 0 -3px 0 ${underlineColor};">${safeText.slice(
      idx,
      idx + safeNeedle.length
    )}</mark>` +
    safeText.slice(idx + safeNeedle.length)
  );
}

/**
 * Builds 4-word (9:16) or 7-word (16:9) broadcast caption chunks with exact timings.
 * Uses real timings.json word boundaries when present (shifted relative to scene start).
 */
function buildCaptionChunks(narration, duration, isVertical, timingEntry) {
  let timed = [];
  if (timingEntry && Array.isArray(timingEntry.words) && timingEntry.words.length > 0) {
    const baseStart = Number(timingEntry.start || 0);
    timed = timingEntry.words.map((w, idx) => ({
      word: String(w.word),
      start: Math.max(0, Number(w.start) - baseStart),
      end: Math.max(0.05, Number(w.end) - baseStart),
      index: idx,
    }));
  } else {
    const rawWords = String(narration || '').trim().split(/\s+/).filter(Boolean);
    if (rawWords.length === 0) return [];
    const speechDur = Math.max(0.4, duration * 0.92);
    const weights = rawWords.map((w) => Math.max(2, w.length + (/[.,;:!?]$/.test(w) ? 3 : 0)));
    const totalW = weights.reduce((a, b) => a + b, 0);
    let cursor = 0;
    timed = rawWords.map((word, index) => {
      const wd = (weights[index] / totalW) * speechDur;
      const item = { word, start: cursor, end: cursor + wd, index };
      cursor += wd;
      return item;
    });
  }

  const maxPerChunk = isVertical ? 4 : 7;
  const chunks = [];
  let buf = [];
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
        end: isLast ? duration : buf[buf.length - 1].end,
      });
      buf = [];
    }
  }
  return chunks;
}

function renderSceneInner(scene, accent, isVertical, compact3d = false) {
  const d = scene.data || {};
  const padX = compact3d ? (isVertical ? '14px' : '16px') : isVertical ? '58px' : '104px';

  const eyebrow = d.eyebrow
    ? `<div class="tp-eyebrow anim-in" style="font-size:${
        compact3d ? 16 : isVertical ? 20 : 19
      }px;margin-bottom:${compact3d ? 8 : isVertical ? 14 : 16}px;">${esc(d.eyebrow)}</div>`
    : '';

  const caveatBlock = d.caveat
    ? `<div class="tp-bevel-card anim-up" style="margin-top:${compact3d ? 10 : isVertical ? 16 : 20}px;padding:${
        compact3d ? '10px 16px' : isVertical ? '14px 22px' : '15px 26px'
      };max-width:${compact3d ? '960px' : isVertical ? '940px' : '1240px'};border-color:${
        accent.hex
      }66;font-size:${compact3d ? 16 : 21}px;color:#dbe7f8;line-height:1.32;"><strong style="color:${
        accent.hex
      };font-family:var(--font-mono);margin-right:8px;">CATCH:</strong>${esc(d.caveat)}</div>`
    : '';

  switch (scene.type) {
    case 'hook_slam':
      return `
        <div style="width:100%;padding:0 ${padX};text-align:center;display:flex;flex-direction:column;align-items:center;">
          ${eyebrow}
          <h1 class="tp-display anim-slam" style="font-size:${
            compact3d ? (isVertical ? '76px' : '90px') : isVertical ? '104px' : '132px'
          };max-width:${
        compact3d ? '920px' : isVertical ? '940px' : '1480px'
      };color:#fff;text-shadow:0 14px 44px rgba(0,0,0,0.88), 0 0 36px ${accent.hex}55;">
            ${esc(d.headline)}
          </h1>
          ${
            d.subline
              ? `<p class="anim-up" style="margin-top:${compact3d ? 12 : 22}px;font-size:${
                  compact3d ? 23 : isVertical ? 30 : 28
                }px;color:#cbd5e1;max-width:${
                  compact3d ? '860px' : isVertical ? '880px' : '1120px'
                };line-height:1.32;">${esc(d.subline)}</p>`
              : ''
          }
          ${
            d.stakes
              ? `<div class="tp-bevel-card anim-up" style="margin-top:${compact3d ? 16 : 28}px;padding:${
                  compact3d ? '12px 22px' : isVertical ? '16px 28px' : '18px 34px'
                };font-family:var(--font-mono);font-size:${
                  compact3d ? 18 : isVertical ? 22 : 21
                }px;color:${accent.hex};border-color:${accent.hex}77;">${esc(
                  d.stakes
                )}<div class="tp-specular"></div></div>`
              : ''
          }
        </div>`;

    case 'vs_battle': {
      const L = d.left || { name: 'LEFT', subtitle: '', metric_label: '', value: 0, max_value: 100, unit: '' };
      const R = d.right || { name: 'RIGHT', subtitle: '', metric_label: '', value: 0, max_value: 100, unit: '' };
      const lp = Math.min(100, Math.round((L.value / Math.max(L.max_value || 1, 1)) * 100));
      const rp = Math.min(100, Math.round((R.value / Math.max(R.max_value || 1, 1)) * 100));
      const vsStackCol = isVertical && !compact3d;
      const renderCard = (c, pct, cls) => `
        <div class="tp-bevel-card ${cls}" style="flex:1;min-width:0;padding:${
        compact3d ? '16px 20px' : isVertical ? '24px 30px' : '34px 40px'
      };border-radius:${compact3d ? 16 : 20}px;border-color:${
        c.winner ? accent.hex : 'rgba(255,255,255,0.12)'
      };opacity:${c.winner ? 1 : 0.86};${
        c.winner ? `box-shadow:0 0 48px ${accent.hex}3a, 0 22px 58px rgba(0,0,0,0.72);` : ''
      }">
          <div class="tp-specular"></div>
          <div class="tp-mono" style="font-size:${compact3d ? 13 : isVertical ? 16 : 17}px;color:${
        c.winner ? accent.hex : '#94a3b8'
      };margin-bottom:4px;letter-spacing:0.12em;">${c.winner ? 'WINNER · LEADER' : 'CONTENDER'}</div>
          <div class="tp-display" style="font-size:${compact3d ? '34px' : isVertical ? '46px' : '56px'};color:#fff;">${esc(
        c.name
      )}</div>
          <div style="font-size:${compact3d ? 15 : 19}px;color:#94a3b8;margin-top:2px;">${esc(c.subtitle)}</div>
          <div style="margin-top:${compact3d ? 10 : isVertical ? 14 : 24}px;display:flex;align-items:baseline;gap:8px;">
            <span class="tp-mono" style="font-size:${
              compact3d ? '42px' : isVertical ? '56px' : '72px'
            };font-weight:700;color:${c.winner ? accent.hex : '#e2e8f0'};">${esc(c.value)}</span>
            <span class="tp-mono" style="font-size:${compact3d ? 16 : isVertical ? 20 : 22}px;color:#94a3b8;">${esc(
        c.unit
      )}</span>
          </div>
          <div style="margin-top:${compact3d ? 8 : isVertical ? 10 : 16}px;height:${
        compact3d ? 9 : isVertical ? 12 : 14
      }px;border-radius:999px;background:rgba(255,255,255,0.1);overflow:hidden;">
            <div class="anim-bar" data-target="${pct}" style="height:100%;width:0%;border-radius:999px;background:${
        c.winner ? `linear-gradient(90deg,${accent.secondary},${accent.hex})` : 'rgba(148,163,184,0.62)'
      };"></div>
          </div>
          <div class="tp-mono" style="margin-top:6px;font-size:${compact3d ? 12 : 14}px;color:#94a3b8;">${esc(
        c.metric_label
      )}</div>
        </div>`;
      return `
        <div style="width:100%;padding:0 ${padX};display:flex;flex-direction:column;align-items:center;">
          ${eyebrow}
          <h2 class="tp-display anim-in" style="font-size:${
            compact3d ? (isVertical ? '48px' : '56px') : isVertical ? '68px' : '88px'
          };color:#fff;margin-bottom:${compact3d ? 12 : isVertical ? 20 : 28}px;text-align:center;">${esc(
        d.headline
      )}</h2>
          <div style="width:100%;max-width:${
            compact3d ? '960px' : isVertical ? '940px' : '1520px'
          };display:flex;flex-direction:${vsStackCol ? 'column' : 'row'};align-items:stretch;gap:${
        compact3d ? 12 : isVertical ? 14 : 20
      }px;perspective:1200px;">
            ${renderCard(L, lp, 'anim-tilt-l')}
            <div class="tp-vs-crest" style="width:${compact3d ? 44 : isVertical ? 54 : 64}px;height:${
        compact3d ? 44 : isVertical ? 54 : 64
      }px;font-size:${compact3d ? 18 : isVertical ? 22 : 26}px;">VS</div>
            ${renderCard(R, rp, 'anim-tilt-r')}
          </div>
          ${
            d.verdict
              ? `<div class="tp-mono anim-up" style="margin-top:${
                  compact3d ? 10 : isVertical ? 16 : 22
                }px;font-size:${
                  compact3d ? 16 : isVertical ? 20 : 21
                }px;color:${accent.hex};letter-spacing:0.07em;text-align:center;">${esc(d.verdict)}</div>`
              : ''
          }
        </div>`;
    }

    case 'big_stat': {
      const pct = Math.max(0, Math.min(100, Number(d.ring_percent ?? d.stat_value ?? 75)));
      const size = compact3d ? (isVertical ? 186 : 256) : isVertical ? 360 : 370;
      const r = compact3d ? (isVertical ? 79 : 110) : isVertical ? 156 : 160;
      const ringStroke = compact3d ? 12 : 16;
      const circumference = 2 * Math.PI * r;
      const targetOffset = circumference * (1 - pct / 100);
      return `
        <div style="width:100%;padding:0 ${padX};display:flex;flex-direction:column;align-items:center;text-align:center;">
          ${eyebrow}
          <h2 class="tp-display anim-in" style="font-size:${
            compact3d ? (isVertical ? '48px' : '56px') : isVertical ? '68px' : '76px'
          };color:#fff;margin-bottom:${compact3d ? 10 : 20}px;">${esc(d.headline)}</h2>
          <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
            <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg);">
              <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="${ringStroke}" />
              <circle class="anim-ring" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${
        accent.hex
      }" stroke-width="${ringStroke}" stroke-linecap="round"
                stroke-dasharray="${circumference.toFixed(1)}" stroke-dashoffset="${circumference.toFixed(
        1
      )}" data-target-offset="${targetOffset.toFixed(1)}" />
            </svg>
            <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;">
              <div class="tp-mono anim-counter" data-target="${Number(d.stat_value || 0)}" data-decimals="${Number(
        d.stat_decimals || 0
      )}" data-prefix="${esc(d.stat_prefix || '')}" data-suffix="${esc(
        d.stat_suffix || ''
      )}" style="font-size:${
        compact3d ? (isVertical ? 48 : 66) : isVertical ? 94 : 98
      }px;font-weight:700;color:#fff;line-height:1;text-shadow:0 0 38px ${accent.hex}77;">
                ${esc(d.stat_prefix || '')}${esc(d.stat_value ?? 0)}${esc(d.stat_suffix || '')}
              </div>
              ${
                d.delta
                  ? `<div class="tp-mono" style="margin-top:${compact3d ? 4 : 12}px;font-size:${
                      compact3d ? 13 : 19
                    }px;color:${accent.hex};">${esc(d.delta)}</div>`
                  : ''
              }
            </div>
          </div>
          ${
            d.stat_label
              ? `<p class="anim-up" style="margin-top:${compact3d ? 10 : 18}px;font-size:${
                  compact3d ? 21 : 26
                }px;color:#e2e8f0;max-width:880px;">${esc(d.stat_label)}</p>`
              : ''
          }
          ${
            d.subline
              ? `<p class="anim-up" style="margin-top:${compact3d ? 4 : 8}px;font-size:${
                  compact3d ? 17 : 21
                }px;color:#94a3b8;max-width:860px;">${esc(d.subline)}</p>`
              : ''
          }
        </div>`;
    }

    case 'bench_race': {
      const rows = Array.isArray(d.rows) ? d.rows : [];
      return `
        <div style="width:100%;padding:0 ${padX};display:flex;flex-direction:column;align-items:center;">
          ${eyebrow}
          <h2 class="tp-display anim-in" style="font-size:${
            compact3d ? (isVertical ? '46px' : '56px') : isVertical ? '68px' : '84px'
          };color:#fff;margin-bottom:${compact3d ? 4 : 8}px;text-align:center;">${esc(d.headline)}</h2>
          ${
            d.subline
              ? `<p class="anim-in" style="font-size:${compact3d ? 17 : isVertical ? 21 : 22}px;color:#94a3b8;margin-bottom:${
                  compact3d ? 10 : 22
                }px;text-align:center;">${esc(d.subline)}</p>`
              : ''
          }
          <div class="tp-bevel-card anim-up" style="width:100%;max-width:${
            compact3d ? '960px' : isVertical ? '940px' : '1460px'
          };padding:${
        compact3d ? (isVertical ? '18px 22px' : '22px 28px') : isVertical ? '28px 32px' : '34px 44px'
      };border-radius:${compact3d ? 16 : 20}px;display:flex;flex-direction:column;gap:${
        compact3d ? 12 : isVertical ? 20 : 24
      }px;">
            <div class="tp-specular"></div>
            ${rows
              .map((row) => {
                const pct = Math.max(0, Math.min(100, Math.round((row.value / Math.max(row.max_value || 100, 1)) * 100)));
                return `
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:${
                      compact3d ? 5 : 8
                    }px;">
                      <span style="font-size:${compact3d ? 19 : isVertical ? 23 : 24}px;font-weight:700;color:${
                  row.highlight ? '#fff' : '#cbd5e1'
                };">${esc(row.label)}${
                  row.note
                    ? ` <span class="tp-mono" style="font-size:${compact3d ? 12 : 15}px;color:${
                        row.highlight ? accent.hex : '#94a3b8'
                      };margin-left:8px;">· ${esc(row.note)}</span>`
                    : ''
                }</span>
                      <span class="tp-mono" style="font-size:${
                        compact3d ? 19 : isVertical ? 24 : 26
                      }px;font-weight:700;color:${row.highlight ? accent.hex : '#e2e8f0'};white-space:nowrap;">${esc(
                  row.value
                )} ${esc(row.unit)}</span>
                    </div>
                    <div style="height:${compact3d ? 12 : isVertical ? 18 : 20}px;border-radius:999px;background:rgba(255,255,255,0.08);overflow:hidden;">
                      <div class="anim-bar" data-target="${pct}" style="height:100%;width:0%;border-radius:999px;background:${
                  row.highlight
                    ? `linear-gradient(90deg, ${accent.secondary}, ${accent.hex})`
                    : 'rgba(148,163,184,0.52)'
                };box-shadow:${row.highlight ? `0 0 22px ${accent.hex}66` : 'none'};"></div>
                    </div>
                  </div>`;
              })
              .join('')}
          </div>
        </div>`;
    }

    case 'headline_zoom':
      return `
        <div style="width:100%;padding:0 ${padX};display:flex;flex-direction:column;align-items:center;">
          ${eyebrow}
          <article class="tp-bevel-card anim-zoom-tilt" style="width:100%;max-width:${
            compact3d ? '960px' : isVertical ? '940px' : '1280px'
          };padding:${
        compact3d ? (isVertical ? '24px 28px' : '32px 38px') : isVertical ? '40px 42px' : '48px 62px'
      };border-radius:${compact3d ? 16 : 20}px;background:linear-gradient(155deg,#f8fafc,#e2e8f0);color:#0f172a;border-color:#fff;">
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a22;padding-bottom:${
              compact3d ? 10 : 14
            }px;margin-bottom:${compact3d ? 14 : 22}px;">
              <span class="tp-mono" style="font-size:${
                compact3d ? 14 : 18
              }px;font-weight:700;letter-spacing:0.08em;color:#0f172a;">${esc(d.publication || 'PRESS SOURCE')}</span>
              <span class="tp-mono" style="font-size:${compact3d ? 14 : 17}px;color:#475569;">${esc(
        d.article_date || ''
      )}</span>
            </div>
            <h2 style="font-family:var(--font-sans);font-weight:800;font-size:${
              compact3d ? (isVertical ? '34px' : '38px') : isVertical ? '46px' : '52px'
            };line-height:1.1;color:#020617;margin-bottom:${compact3d ? 12 : 20}px;">${esc(d.headline)}</h2>
            <p style="font-size:${compact3d ? 20 : isVertical ? 27 : 26}px;line-height:1.42;color:#1e293b;">
              ${highlightSubstring(d.excerpt || '', d.highlight_phrase, accent.hex, 'light')}
            </p>
          </article>
        </div>`;

    case 'terminal_demo': {
      const lines = Array.isArray(d.terminal_lines) ? d.terminal_lines : [];
      return `
        <div style="width:100%;padding:0 ${padX};display:flex;flex-direction:column;align-items:center;">
          ${eyebrow}
          <h2 class="tp-display anim-in" style="font-size:${
            compact3d ? (isVertical ? '46px' : '56px') : isVertical ? '66px' : '76px'
          };color:#fff;margin-bottom:${compact3d ? 10 : isVertical ? 18 : 22}px;text-align:center;">${esc(
        d.headline
      )}</h2>
          <div class="tp-bevel-card anim-up" style="width:100%;max-width:${
            compact3d ? '960px' : isVertical ? '940px' : '1380px'
          };padding:0;border-radius:${compact3d ? 14 : 18}px;background:rgba(4,7,14,0.96);border-color:${
        accent.hex
      }66;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:${
              compact3d ? '10px 18px' : '14px 24px'
            };border-bottom:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.03);">
              <span class="tp-mono" style="font-size:${compact3d ? 13 : 16}px;color:#94a3b8;">techpulse@lab — zsh</span>
              ${
                d.output_badge
                  ? `<span class="tp-mono" style="font-size:${
                      compact3d ? 13 : 16
                    }px;font-weight:700;color:${accent.hex};">${esc(d.output_badge)}</span>`
                  : ''
              }
            </div>
            <div class="tp-mono" style="padding:${
              compact3d ? '16px 20px' : isVertical ? '24px 26px' : '26px 32px'
            };font-size:${compact3d ? 17 : isVertical ? 21 : 23}px;line-height:${compact3d ? 1.45 : 1.65};">
              <div style="color:${accent.hex};margin-bottom:${compact3d ? 6 : 12}px;">$ ${esc(
        d.prompt_cmd || 'run bench'
      )}</div>
              ${lines
                .map(
                  (line) =>
                    `<div class="anim-term-line" style="color:#e2e8f0;opacity:0;">${esc(line)}</div>`
                )
                .join('')}
            </div>
          </div>
          ${caveatBlock}
        </div>`;
    }

    case 'tweet_card':
      return `
        <div style="width:100%;padding:0 ${padX};display:flex;flex-direction:column;align-items:center;">
          ${eyebrow}
          <div class="tp-bevel-card anim-up" style="width:100%;max-width:${
            compact3d ? '960px' : isVertical ? '940px' : '1260px'
          };padding:${compact3d ? '24px 28px' : isVertical ? '40px 42px' : '48px 58px'};border-radius:${
        compact3d ? 18 : 22
      }px;">
            <div class="tp-specular"></div>
            <div style="display:flex;align-items:center;gap:${compact3d ? 14 : 20}px;margin-bottom:${
        compact3d ? 14 : 24
      }px;">
              <div style="width:${compact3d ? 48 : 64}px;height:${
        compact3d ? 48 : 64
      }px;border-radius:999px;background:linear-gradient(135deg,${accent.secondary},${
        accent.hex
      });display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${
        compact3d ? 22 : 28
      }px;color:#04060b;">
                ${esc((d.display_name || 'T').slice(0, 1))}
              </div>
              <div>
                <div style="font-size:${compact3d ? 22 : 28}px;font-weight:700;color:#fff;">${esc(
        d.display_name || 'Analyst'
      )}</div>
                <div class="tp-mono" style="font-size:${compact3d ? 14 : 18}px;color:#94a3b8;">${esc(
        d.handle || '@analyst'
      )} · ${esc(d.post_date || '')}</div>
              </div>
            </div>
            <p style="font-size:${compact3d ? 24 : isVertical ? 33 : 35}px;line-height:1.38;color:#f1f5f9;font-weight:500;">
              “${highlightSubstring(d.quote || d.headline, d.highlight_words, accent.hex, 'dark')}”
            </p>
          </div>
        </div>`;

    case 'evidence_pan': {
      const imgUrl = safeUrl(d.image_url);
      const cx = Math.max(10, Math.min(90, Number(d.callout_x ?? 65)));
      const cy = Math.max(10, Math.min(90, Number(d.callout_y ?? 45)));
      return `
        <div style="width:100%;padding:0 ${padX};display:flex;flex-direction:column;align-items:center;">
          ${eyebrow}
          <h2 class="tp-display anim-in" style="font-size:${
            compact3d ? (isVertical ? '46px' : '56px') : isVertical ? '64px' : '72px'
          };color:#fff;margin-bottom:${compact3d ? 10 : isVertical ? 16 : 20}px;text-align:center;">${esc(
        d.headline
      )}</h2>
          <div class="tp-bevel-card anim-up" style="position:relative;width:100%;max-width:${
            compact3d ? '960px' : isVertical ? '940px' : '1340px'
          };height:${
        compact3d ? (isVertical ? '268px' : '340px') : isVertical ? '540px' : '460px'
      };border-radius:${compact3d ? 16 : 20}px;background:#070d18;">
            <div class="anim-pan" style="position:relative;width:100%;height:100%;transform-origin:${cx}% ${cy}%;">
              ${
                imgUrl
                  ? `<img src="${imgUrl}" alt="${esc(d.image_caption || d.headline)}" style="width:100%;height:100%;object-fit:cover;" />`
                  : `<svg viewBox="0 0 1200 540" style="width:100%;height:100%;display:block;background:linear-gradient(180deg,#08101f,#04070e);">
                      <g stroke="rgba(255,255,255,0.08)" stroke-width="1">
                        <line x1="80" y1="90" x2="1120" y2="90"/><line x1="80" y1="180" x2="1120" y2="180"/>
                        <line x1="80" y1="270" x2="1120" y2="270"/><line x1="80" y1="360" x2="1120" y2="360"/>
                        <line x1="80" y1="450" x2="1120" y2="450"/>
                      </g>
                      <polyline fill="none" stroke="${accent.hex}" stroke-width="6" points="90,410 260,360 440,320 620,250 810,220 970,130 1110,110"/>
                      <polyline fill="none" stroke="rgba(148,163,184,0.6)" stroke-width="4" stroke-dasharray="10 8" points="90,390 260,340 440,305 620,295 810,335 970,390 1110,418"/>
                    </svg>`
              }
              <div style="position:absolute;left:${cx}%;top:${cy}%;width:98px;height:98px;margin-left:-49px;margin-top:-49px;border-radius:999px;border:4px solid ${accent.hex};box-shadow:0 0 34px ${accent.hex};"></div>
              <div class="tp-mono" style="position:absolute;left:${cx}%;top:calc(${cy}% - 86px);transform:translateX(-50%);background:#04060be6;border:1px solid ${accent.hex};padding:6px 12px;border-radius:6px;font-size:16px;color:${accent.hex};white-space:nowrap;">${esc(
        d.callout_label || 'KEY REGION'
      )}</div>
            </div>
          </div>
          ${
            d.image_caption
              ? `<p style="margin-top:${compact3d ? 8 : 14}px;font-size:${
                  compact3d ? 16 : 19
                }px;color:#94a3b8;text-align:center;max-width:1000px;">${esc(d.image_caption)}</p>`
              : ''
          }
        </div>`;
    }

    case 'timeline_node': {
      const steps = Array.isArray(d.steps) ? d.steps : [];
      const rowDir = compact3d && steps.length <= 3 ? 'row' : isVertical ? 'column' : 'row';
      return `
        <div style="width:100%;padding:0 ${padX};display:flex;flex-direction:column;align-items:center;">
          ${eyebrow}
          <h2 class="tp-display anim-in" style="font-size:${
            compact3d ? (isVertical ? '46px' : '56px') : isVertical ? '66px' : '84px'
          };color:#fff;margin-bottom:${compact3d ? 12 : isVertical ? 22 : 30}px;text-align:center;">${esc(
        d.headline
      )}</h2>
          <div style="width:100%;max-width:${
            compact3d ? '960px' : isVertical ? '940px' : '1480px'
          };display:flex;flex-direction:${rowDir};gap:${compact3d ? 12 : isVertical ? 16 : 24}px;align-items:stretch;">
            ${steps
              .map(
                (st, idx) => `
                <div class="tp-bevel-card anim-step" style="flex:1;min-width:0;padding:${
                  compact3d ? '14px 16px' : isVertical ? '22px 28px' : '30px'
                };border-radius:${compact3d ? 14 : 18}px;border-color:${
                  st.active ? accent.hex : 'rgba(255,255,255,0.14)'
                };">
                  <div class="tp-mono" style="font-size:${compact3d ? 13 : 17}px;color:${
                  st.active ? accent.hex : '#94a3b8'
                };margin-bottom:${compact3d ? 4 : 8}px;">0${idx + 1} · ${esc(st.date)}</div>
                  <div style="font-size:${
                    compact3d ? 19 : isVertical ? 26 : 28
                  }px;font-weight:700;color:#fff;margin-bottom:4px;">${esc(st.title)}</div>
                  <div style="font-size:${
                    compact3d ? 15 : isVertical ? 19 : 20
                  }px;color:#94a3b8;line-height:1.32;">${esc(st.detail)}</div>
                </div>`
              )
              .join('')}
          </div>
        </div>`;
    }

    case 'chapter_bumper':
      return `
        <div style="width:100%;padding:0 ${padX};text-align:center;display:flex;flex-direction:column;align-items:center;">
          <div class="tp-mono anim-in" style="font-size:${
            compact3d ? 20 : isVertical ? 26 : 28
          }px;letter-spacing:0.28em;color:${accent.hex};margin-bottom:${compact3d ? 8 : 14}px;">CHAPTER ${esc(
        d.chapter_number || '02'
      )}</div>
          <h2 class="tp-display anim-slam" style="font-size:${
            compact3d ? (isVertical ? '70px' : '88px') : isVertical ? '102px' : '136px'
          };color:#fff;text-shadow:0 0 42px ${accent.hex}66;">${esc(d.headline)}</h2>
          ${
            d.subline
              ? `<p class="anim-up" style="margin-top:${compact3d ? 12 : 20}px;font-size:${
                  compact3d ? 21 : isVertical ? 26 : 27
                }px;color:#cbd5e1;">${esc(d.subline)}</p>`
              : ''
          }
        </div>`;

    default:
      return `<h2 class="tp-display" style="font-size:84px;color:#fff;">${esc(d.headline)}</h2>`;
  }
}

function main() {
  const args = parseArgs(process.argv);
  if (!args.episode || args.scene === undefined || !args.out) {
    console.error(
      'Usage: node pipeline/04_build_scene.mjs <episode.json> --scene <id|index> --aspect <16:9|9:16> --out <dir> [--timings timings.json]'
    );
    process.exit(1);
  }

  const rawEp = fs.readFileSync(path.resolve(args.episode), 'utf-8');
  let episode;
  try {
    episode = JSON.parse(rawEp);
  } catch {
    episode = JSON.parse(sanitizeJsonText(rawEp).text);
  }
  const timings =
    args.timings && fs.existsSync(path.resolve(args.timings))
      ? JSON.parse(fs.readFileSync(path.resolve(args.timings), 'utf-8'))
      : null;

  const sceneIdx = episode.scenes.findIndex(
    (s, idx) => s.id === args.scene || String(idx) === String(args.scene)
  );
  if (sceneIdx === -1) {
    console.error(`Scene "${args.scene}" not found in episode.`);
    process.exit(1);
  }

  const scene = episode.scenes[sceneIdx];
  const timingEntry = timings?.scenes?.find((t) => t.id === scene.id) || null;
  const duration = Number(timingEntry?.duration || scene.duration_sec || 5.0);
  const aspect = args.aspect === '9:16' ? '9:16' : '16:9';
  const isVertical = aspect === '9:16';
  const width = isVertical ? 1080 : 1920;
  const height = isVertical ? 1920 : 1080;
  const cliVisualEngine = String(args['visual-engine'] || process.env.VISUAL_ENGINE || '').trim().toLowerCase();
  const epVisualEngine = String(episode.visual_engine || '').trim().toLowerCase();
  const rawVisualEngine =
    cliVisualEngine && cliVisualEngine !== 'auto'
      ? cliVisualEngine
      : epVisualEngine && epVisualEngine !== 'auto'
      ? epVisualEngine
      : 'auto';
  const rawTheme = episode.theme && typeof episode.theme === 'object' ? episode.theme : null;
  let effectiveEngine = rawVisualEngine;
  if (effectiveEngine === 'hybrid' || (effectiveEngine === 'auto' && (episode.style_pack || scene.chart_spec || scene.map_spec || scene.flow_spec || (scene.layers && scene.layers.length)))) {
    const outDir = path.resolve(args.out);
    const htmlPath = buildHybridSceneHtml({
      episode,
      scene,
      timingEntry,
      width,
      height,
      duration,
      isVertical,
      assetsDir: args.assets ? path.resolve(args.assets) : '',
      footageDir: args.footage ? path.resolve(args.footage) : '',
      outDir,
    });
    console.log(`[build_scene] Compiled hybrid ${scene.id} -> ${htmlPath} (${width}x${height}, ${duration.toFixed(2)}s)`);
    return;
  }
  if (!['stickman', 'whiteboard', 'kinetic', 'cards'].includes(effectiveEngine)) {
    const vs = String(rawTheme?.visual_style || '').toLowerCase();
    if (['stickman_minimal', 'storybook', 'chalkboard', 'sketch', 'paper'].includes(vs)) {
      effectiveEngine = 'stickman';
    } else if (vs === 'whiteboard') {
      effectiveEngine = 'whiteboard';
    } else if (vs === 'kinetic_clean') {
      effectiveEngine = 'kinetic';
    } else {
      effectiveEngine = 'cards';
    }
  }
  const useStickmanEngine = effectiveEngine === 'stickman' || effectiveEngine === 'whiteboard' || effectiveEngine === 'kinetic';

  const rawAccent = String(rawTheme?.accent || episode.accent || 'cyan').trim();
  const accent = ACCENTS[rawAccent]
    ? ACCENTS[rawAccent]
    : /^#[0-9a-fA-F]{6}$/.test(rawAccent)
    ? (() => {
        const rgb = hexToRgb(rawAccent);
        const sec = rgbToHex({ r: rgb.r * 0.72 + 255 * 0.28, g: rgb.g * 0.72 + 255 * 0.28, b: rgb.b * 0.72 + 255 * 0.28 });
        return { hex: rawAccent, rgb: `${rgb.r}, ${rgb.g}, ${rgb.b}`, secondary: sec };
      })()
    : ACCENTS.cyan;

  const effectiveTheme = (() => {
    if (rawTheme) {
      const mode = rawTheme.mode === 'light' ? 'light' : 'dark';
      const thAccent = /^#[0-9a-fA-F]{3,6}$/.test(String(rawTheme.accent || '')) ? rawTheme.accent : accent.hex;
      return {
        name: rawTheme.name || 'custom',
        mode,
        bg: rawTheme.bg || (mode === 'light' ? '#FDFDFC' : '#0B0F17'),
        surface: rawTheme.surface || (mode === 'light' ? '#F2F0E8' : 'rgba(18, 24, 38, 0.92)'),
        text: rawTheme.text || (mode === 'light' ? '#1D2126' : '#EEF3FB'),
        muted: rawTheme.muted || (mode === 'light' ? '#5C636E' : '#9AA9C2'),
        accent: thAccent,
        accent2: rawTheme.accent2 || accent.secondary,
        font_style: rawTheme.font_style || (effectiveEngine === 'kinetic' ? 'clean' : useStickmanEngine ? 'hand' : 'bold'),
        visual_style:
          rawTheme.visual_style ||
          (effectiveEngine === 'whiteboard'
            ? 'whiteboard'
            : effectiveEngine === 'kinetic'
            ? 'kinetic_clean'
            : useStickmanEngine
            ? 'stickman_minimal'
            : 'tech_dark'),
      };
    }
    if (effectiveEngine === 'stickman' || effectiveEngine === 'whiteboard') {
      return {
        name: 'paper-explainer',
        mode: 'light',
        bg: effectiveEngine === 'whiteboard' ? '#FFFFFF' : '#FAF8F3',
        surface: '#EFECE2',
        text: '#1D2126',
        muted: '#5C636E',
        accent: ACCENTS[rawAccent] ? '#E04832' : accent.hex,
        accent2: '#2A7B6F',
        font_style: 'hand',
        visual_style: effectiveEngine === 'whiteboard' ? 'whiteboard' : 'stickman_minimal',
      };
    }
    if (effectiveEngine === 'kinetic') {
      return {
        name: 'clean-editorial',
        mode: 'light',
        bg: '#F7F8FA',
        surface: '#FFFFFF',
        text: '#111827',
        muted: '#4B5563',
        accent: ACCENTS[rawAccent] ? '#2563EB' : accent.hex,
        accent2: '#0F766E',
        font_style: 'clean',
        visual_style: 'kinetic_clean',
      };
    }
    return {
      name: 'broadcast-dark',
      mode: 'dark',
      bg: '#04060b',
      surface: 'rgba(12, 18, 32, 0.88)',
      text: '#eef3fb',
      muted: '#9aa9c2',
      accent: accent.hex,
      accent2: accent.secondary,
      font_style: 'bold',
      visual_style: 'tech_dark',
    };
  })();

  const themeAccentRgb = (() => {
    const rgb = hexToRgb(effectiveTheme.accent);
    return `${rgb.r}, ${rgb.g}, ${rgb.b}`;
  })();

  const sourcesById = Object.fromEntries((episode.sources || []).map((s) => [s.id, s]));
  const sourceLabel = (scene.source_ids || [])
    .map((id) => sourcesById[id]?.publisher || id)
    .join(' · ');

  const chunks = buildCaptionChunks(scene.narration, duration, isVertical, timingEntry);
  const backdropTheme = resolveSceneBackdrop(episode.backdrop_theme, scene, episode.topic);
  const model3dType = scene.model_3d && scene.model_3d !== 'none' ? String(scene.model_3d) : '';

  const compId = `${episode.id}-${scene.id}-${isVertical ? 'v' : 'h'}`;
  const outDir = path.resolve(args.out);
  fs.mkdirSync(outDir, { recursive: true });

  // Optional auto-selected Pixabay / Pexels / NASA / Wikimedia / Openverse B-roll photo or video from pipeline/03_assets.mjs
  let autoBgFile = '';
  let autoBgIsVideo = false;
  if (args.assets) {
    const assetsDir = path.resolve(args.assets);
    const manifestFile = path.join(assetsDir, 'manifest.json');
    if (fs.existsSync(manifestFile)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf-8'));
        const entry = manifest?.scenes?.[scene.id];
        if (entry?.local_file) {
          const srcPath = path.join(assetsDir, entry.local_file);
          if (fs.existsSync(srcPath)) {
            fs.copyFileSync(srcPath, path.join(outDir, entry.local_file));
            autoBgFile = entry.local_file;
            autoBgIsVideo =
              entry.media_type === 'video' || /\.(mp4|webm)$/i.test(entry.local_file);
          }
        }
      } catch {
        // Ignore malformed manifest gracefully
      }
    }
  }

  // Optional transformative real-footage clip from pipeline/02b_ingest_broll.py or direct URL
  let footageSrc = '';
  let footageMode = scene.footage_clip?.display_mode || 'spotlight_card';
  let footageLabel = scene.footage_clip?.source_label || '';
  let footageCallout = scene.footage_clip?.callout_label || '';
  let footageMuted = scene.footage_clip?.muted !== false;
  let footageCutPct = Number(scene.footage_clip?.cut_at_pct ?? 22);
  let footageClipDur = 0;

  if (args.footage) {
    const footageDir = path.resolve(args.footage);
    const fManifestPath = path.join(footageDir, 'manifest.json');
    if (fs.existsSync(fManifestPath)) {
      try {
        const fManifest = JSON.parse(fs.readFileSync(fManifestPath, 'utf-8'));
        const fEntry = fManifest?.scenes?.[scene.id];
        if (fEntry?.local_file) {
          const srcPath = path.join(footageDir, fEntry.local_file);
          if (fs.existsSync(srcPath)) {
            fs.copyFileSync(srcPath, path.join(outDir, fEntry.local_file));
            footageSrc = `./${fEntry.local_file}`;
            footageMode = fEntry.display_mode || footageMode;
            footageLabel = fEntry.source_label || footageLabel;
            footageCallout = fEntry.callout_label || footageCallout;
            footageMuted = fEntry.muted !== false;
            footageCutPct = Number(fEntry.cut_at_pct ?? footageCutPct);
            footageClipDur = Number(fEntry.duration || 0);
          }
        }
      } catch {
        // Ignore malformed footage manifest gracefully
      }
    }
  }
  if (!footageSrc && scene.footage_clip?.source_file && safeUrl(scene.footage_clip.source_file)) {
    const rawDirect = safeUrl(scene.footage_clip.source_file);
    const fStart = Math.max(0, Number(scene.footage_clip.start_sec || 0));
    const fEnd = Math.max(fStart + 0.5, Number(scene.footage_clip.end_sec || fStart + 3));
    footageSrc = rawDirect.includes('#') ? rawDirect : `${rawDirect}#t=${fStart.toFixed(2)},${fEnd.toFixed(2)}`;
    footageClipDur = Math.max(0.8, fEnd - fStart);
  }

  let heroMediaHtml = '';
  if (footageSrc && footageMode === 'backdrop_scrim') {
    heroMediaHtml = `<video class="tp-auto-broll" src="${esc(footageSrc)}" ${footageMuted ? 'muted' : ''} loop autoplay playsinline style="opacity:0.46;"></video><div class="tp-broll-scrim"></div>`;
  } else if (scene.hero_media?.url && safeUrl(scene.hero_media.url)) {
    const mediaTag =
      scene.hero_media.kind === 'video'
        ? `<video class="tp-hero-media ${scene.hero_media.blend === 'screen' ? 'blend-screen' : ''}" src="${safeUrl(
            scene.hero_media.url
          )}" muted loop autoplay playsinline></video>`
        : `<img class="tp-hero-media ${scene.hero_media.blend === 'screen' ? 'blend-screen' : ''}" src="${safeUrl(
            scene.hero_media.url
          )}" alt="${esc(scene.hero_media.alt || scene.data?.headline)}" />`;
    heroMediaHtml = `${mediaTag}<div class="tp-broll-scrim"></div>`;
  } else if (autoBgFile) {
    const bgOpacity = model3dType || (footageSrc && footageMode !== 'punch_cutaway') ? '0.42' : '0.62';
    const mediaTag = autoBgIsVideo
      ? `<video class="tp-auto-broll" src="./${esc(autoBgFile)}" muted loop autoplay playsinline style="opacity:${bgOpacity};"></video>`
      : `<img class="tp-auto-broll" src="./${esc(autoBgFile)}" alt="" style="opacity:${bgOpacity};" />`;
    heroMediaHtml = `${mediaTag}<div class="tp-broll-scrim"></div>`;
  }

  const shortHookSlotHtml = isVertical
    ? `<div class="tp-short-hook-slot">
        ${
          scene.export_short && scene.short_hook
            ? `<div class="tp-bevel-card anim-short-hook" style="display:inline-block;padding:14px 28px;border-color:${accent.hex};background:rgba(4,6,11,0.92);font-family:var(--font-sans);font-size:28px;font-weight:800;color:#fff;box-shadow:0 0 30px ${accent.hex}55;">
                ${esc(scene.short_hook)}
              </div>`
            : ''
        }
      </div>`
    : '';

  const coreSrc = path.resolve(process.cwd(), 'templates/_core');
  fs.copyFileSync(path.join(coreSrc, 'studio.css'), path.join(outDir, 'studio.css'));
  if (useStickmanEngine) {
    fs.copyFileSync(path.join(coreSrc, 'stickman.js'), path.join(outDir, 'stickman.js'));
  } else {
    fs.copyFileSync(path.join(coreSrc, 'stage3d.js'), path.join(outDir, 'stage3d.js'));
    fs.copyFileSync(path.join(coreSrc, 'models3d.js'), path.join(outDir, 'models3d.js'));
  }

  const stickmanConfig = useStickmanEngine
    ? {
        engine: effectiveEngine,
        theme: effectiveTheme,
        isVertical,
        duration,
        sceneStart: Number(timingEntry?.start || 0),
        words: Array.isArray(timingEntry?.words) ? timingEntry.words : [],
        captionChunks: chunks,
        scene: {
          id: scene.id,
          type: scene.type,
          chapter: scene.chapter,
          narration: scene.narration,
          broll_query: scene.broll_query,
          stickman_pose: scene.stickman_pose,
          visual_cue: scene.visual_cue,
          anchor_word: scene.anchor_word,
          icon: scene.icon,
          diagram: scene.diagram || '',
          visual_only: Boolean(scene.visual_only),
          data: scene.data || {},
        },
      }
    : null;

  const isLightMode = effectiveTheme.mode === 'light';

  const html = useStickmanEngine
    ? `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${esc(episode.id)} — ${esc(scene.id)} (${aspect}, ${esc(effectiveEngine)})</title>
  <link rel="stylesheet" href="./studio.css" />
  <style>
    :root {
      --bg: ${esc(effectiveTheme.bg)};
      --surface: ${esc(effectiveTheme.surface)};
      --text: ${esc(effectiveTheme.text)};
      --muted: ${esc(effectiveTheme.muted)};
      --accent: ${esc(effectiveTheme.accent)};
      --accent-rgb: ${esc(themeAccentRgb)};
      --accent-2: ${esc(effectiveTheme.accent2)};
    }
  </style>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js"></script>
  <script src="./stickman.js"></script>
</head>
<body>
  <div id="root" class="${isLightMode ? 'tp-mode-light' : ''}" data-composition-id="${esc(compId)}" data-start="0" data-duration="${duration.toFixed(
      3
    )}" data-width="${width}" data-height="${height}">
    <canvas id="stickmanCanvas" class="clip" data-start="0" data-duration="${duration.toFixed(3)}" data-track-index="1" width="${width}" height="${height}"></canvas>
    ${
      footageSrc && footageMode === 'punch_cutaway'
        ? `<div class="tp-cutaway-overlay" id="cutawayOverlay" style="z-index:18;">
            <video class="tp-footage-video" src="${esc(footageSrc)}" ${footageMuted ? 'muted' : ''} loop autoplay playsinline></video>
            <div class="tp-footage-head-float">
              <span>${esc(footageLabel || sourceLabel || 'SOURCE EXCERPT')}</span>
              <span>CUTAWAY${footageMuted ? ' · MUTED' : ''}</span>
            </div>
            ${footageCallout ? `<div class="tp-footage-callout">${esc(footageCallout)}</div>` : ''}
          </div>`
        : ''
    }
  </div>
  <script>
    (function () {
      const compId = ${JSON.stringify(compId)};
      const duration = ${duration.toFixed(3)};
      const stickCfg = ${JSON.stringify(stickmanConfig)};
      const canvas = document.getElementById('stickmanCanvas');
      const engine = window.TechPulseStickman.create(canvas, stickCfg);

      function updateDeterministic(t) {
        const clamped = Math.max(0, Math.min(duration, t));
        engine.render(clamped);
        document.querySelectorAll('video').forEach(function (v) {
          try {
            if (!v.paused) v.pause();
            var vd = v.duration;
            if (vd && Number.isFinite(vd) && vd > 0.1) {
              var safeEnd = Math.max(0.05, vd - 0.04);
              var targetT = clamped <= safeEnd ? clamped : (clamped % safeEnd);
              if (Math.abs((v.currentTime || 0) - targetT) > 0.02) {
                v.currentTime = targetT;
              }
            }
          } catch (e) {}
        });
      }

      window.__timelines = window.__timelines || {};
      let _lastRenderedT = -1;
      const _clock = {
        get t() { return _lastRenderedT < 0 ? 0 : _lastRenderedT; },
        set t(v) {
          const next = Math.max(0, Math.min(duration, Number(v) || 0));
          if (Math.abs(next - _lastRenderedT) > 0.0001) {
            _lastRenderedT = next;
            updateDeterministic(next);
          }
        }
      };
      const tl = gsap.timeline({
        paused: true,
        onUpdate: function () { _clock.t = tl.time(); }
      });
      // Property setter runs on EVERY seek/time/progress call, even when GSAP suppresses callbacks.
      tl.fromTo(_clock, { t: 0 }, { t: duration, duration: duration, ease: 'none' }, 0);

      if (document.getElementById('cutawayOverlay')) {
        const cutStart = Math.max(0.2, Math.min(duration - 1.2, (duration * ${Math.max(0, Math.min(80, footageCutPct))}) / 100));
        const desiredLen = ${(footageClipDur > 0 ? footageClipDur : 3.5).toFixed(2)};
        const cutLen = Math.max(1.2, Math.min(desiredLen, duration - cutStart - 0.3));
        const cutEnd = cutStart + cutLen;
        tl.fromTo('#cutawayOverlay', { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1.0, duration: 0.22, ease: 'power3.out' }, cutStart);
        tl.to('#cutawayOverlay', { opacity: 0, scale: 1.02, duration: 0.22, ease: 'power2.in' }, cutEnd);
      }

      updateDeterministic(0);
      window.__timelines[compId] = tl;
    })();
  </script>
</body>
</html>
`
    : `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${esc(episode.id)} — ${esc(scene.id)} (${aspect})</title>
  <link rel="stylesheet" href="./studio.css" />
  <style>
    :root {
      --bg: ${esc(effectiveTheme.bg)};
      --surface: ${esc(effectiveTheme.surface)};
      --text: ${esc(effectiveTheme.text)};
      --muted: ${esc(effectiveTheme.muted)};
      --accent: ${esc(effectiveTheme.accent)};
      --accent-rgb: ${esc(themeAccentRgb)};
      --accent-2: ${esc(effectiveTheme.accent2)};
    }
    .tp-caption-bar { font-size: ${isVertical ? '46px' : '38px'}; }
  </style>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js"></script>
  <script src="./stage3d.js"></script>
  <script src="./models3d.js"></script>
</head>
<body>
  <div id="root" class="${isLightMode ? 'tp-mode-light' : ''}" data-composition-id="${esc(compId)}" data-start="0" data-duration="${duration.toFixed(
    3
  )}" data-width="${width}" data-height="${height}">
    <canvas id="stage3d" width="${width}" height="${height}"></canvas>
    ${heroMediaHtml}
    <div class="tp-vignette"></div>
    <div class="tp-grain"></div>
    <div class="tp-chroma-left"></div>
    <div class="tp-chroma-right"></div>
    <div class="tp-flash"></div>

    <div class="clip tp-grid ${isVertical ? 'tp-grid-v' : 'tp-grid-h'}" data-start="0" data-duration="${duration.toFixed(
      3
    )}" data-track-index="1">
      <div class="tp-source-bar">
        <span>TECHPULSE STUDIO${scene.chapter ? ` · ${esc(scene.chapter.toUpperCase())}` : ''}</span>
        <span>${sourceLabel ? `SOURCE: ${esc(sourceLabel)}` : 'CHAPTER BREAK'}</span>
      </div>

      ${shortHookSlotHtml}

      <div class="tp-stage-slot">
        ${(() => {
          const useFootageBay = footageSrc && (footageMode === 'spotlight_card' || footageMode === 'split_compare');
          if (useFootageBay) {
            const bayTag = footageMode === 'split_compare' ? 'SPLIT COMPARE' : 'SOURCE EXCERPT';
            const attrText = footageLabel || sourceLabel || 'VERIFIED FOOTAGE';
            return `
              <div class="tp-3d-split ${isVertical ? 'tp-3d-split-v' : 'tp-3d-split-h'}">
                <div class="tp-footage-bay">
                  <div class="tp-3d-bay-head">
                    <span class="tp-3d-bay-title"><span class="tp-3d-bay-dot"></span>${esc(attrText)}</span>
                    <span class="tp-3d-bay-tag">${bayTag}${footageMuted ? ' · MUTED' : ''}</span>
                  </div>
                  <div class="tp-footage-video-wrap">
                    <video class="tp-footage-video anim-footage-drift" src="${esc(footageSrc)}" ${footageMuted ? 'muted' : ''} loop autoplay playsinline></video>
                    ${footageCallout ? `<div class="tp-footage-callout anim-in">${esc(footageCallout)}</div>` : ''}
                  </div>
                </div>
                <div class="tp-3d-content">
                  <div class="tp-camera" id="camera">
                    ${renderSceneInner(scene, accent, isVertical, true)}
                  </div>
                </div>
              </div>`;
          }
          const cutawayHtml =
            footageSrc && footageMode === 'punch_cutaway'
              ? `<div class="tp-cutaway-overlay" id="cutawayOverlay">
                  <video class="tp-footage-video" src="${esc(footageSrc)}" ${footageMuted ? 'muted' : ''} loop autoplay playsinline></video>
                  <div class="tp-footage-head-float">
                    <span>${esc(footageLabel || sourceLabel || 'SOURCE EXCERPT')}</span>
                    <span>CUTAWAY${footageMuted ? ' · MUTED' : ''}</span>
                  </div>
                  ${footageCallout ? `<div class="tp-footage-callout">${esc(footageCallout)}</div>` : ''}
                </div>`
              : '';
          const meta = model3dType ? MODEL_3D_META[model3dType] : null;
          if (model3dType && meta) {
            const cw = isVertical ? 984 : 816;
            const ch = isVertical ? 380 : 646;
            const legendHtml = (meta.legend || [])
              .map(
                (item) =>
                  `<span class="tp-3d-legend-item"><span class="tp-3d-legend-dot" style="background:${esc(
                    item.color
                  )};"></span>${esc(item.label)}</span>`
              )
              .join('');
            return `
              <div class="tp-3d-split ${isVertical ? 'tp-3d-split-v' : 'tp-3d-split-h'}">
                <div class="tp-3d-bay">
                  <div class="tp-3d-bay-head">
                    <span class="tp-3d-bay-title"><span class="tp-3d-bay-dot"></span>${esc(meta.title)}</span>
                    <span class="tp-3d-bay-tag">3D CAD VIEWPORT</span>
                  </div>
                  <div class="tp-3d-bay-canvas-wrap">
                    <canvas id="model3d" class="tp-3d-bay-canvas" width="${cw}" height="${ch}"></canvas>
                  </div>
                  <div class="tp-3d-bay-foot">${legendHtml}</div>
                </div>
                <div class="tp-3d-content">
                  <div class="tp-camera" id="camera">
                    ${renderSceneInner(scene, accent, isVertical, true)}
                  </div>
                </div>
              </div>${cutawayHtml}`;
          }
          return `
            <div class="tp-camera" id="camera" style="position:relative;z-index:2;">
              ${renderSceneInner(scene, accent, isVertical, false)}
            </div>${cutawayHtml}`;
        })()}
      </div>

      <div class="tp-captions-slot">
        <div class="tp-caption-bar" id="captionBar" style="display:none;"></div>
      </div>

      <div></div>
    </div>
  </div>

  <script>
    (function () {
      const compId = ${JSON.stringify(compId)};
      const duration = ${duration.toFixed(3)};
      const accentHex = ${JSON.stringify(accent.hex)};
      const backdropTheme = ${JSON.stringify(backdropTheme)};
      const model3dType = ${JSON.stringify(model3dType)};
      const captionChunks = ${JSON.stringify(chunks)};
      const canvas = document.getElementById('stage3d');
      const modelCanvas = document.getElementById('model3d');
      const stage = window.TechPulseStage3D.create(canvas, { seed: ${20261231 + sceneIdx * 97} });
      const captionBar = document.getElementById('captionBar');
      let lastChunkIdx = -1;

      function escText(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      }

      function renderCaptions(t) {
        if (!captionBar || captionChunks.length === 0) return;
        let chosenIdx = captionChunks.length - 1;
        for (let i = 0; i < captionChunks.length; i++) {
          if (t <= captionChunks[i].end) {
            chosenIdx = i;
            break;
          }
        }
        const chunk = captionChunks[chosenIdx];
        if (!chunk) return;
        let activeWordIndex = chunk.words[chunk.words.length - 1].index;
        for (let j = 0; j < chunk.words.length; j++) {
          if (t <= chunk.words[j].end) {
            activeWordIndex = chunk.words[j].index;
            break;
          }
        }
        captionBar.style.display = 'inline-block';
        if (chosenIdx !== lastChunkIdx) {
          captionBar.innerHTML = chunk.words
            .map(function (w) {
              return '<span class="tp-word" data-idx="' + w.index + '">' + escText(w.word) + '</span>';
            })
            .join(' ');
          lastChunkIdx = chosenIdx;
        }
        const spans = captionBar.querySelectorAll('.tp-word');
        for (let k = 0; k < spans.length; k++) {
          const wIdx = parseInt(spans[k].getAttribute('data-idx') || '-1', 10);
          spans[k].classList.toggle('is-active', wIdx === activeWordIndex);
          spans[k].classList.toggle('is-past', wIdx < activeWordIndex);
        }
      }

      function updateDeterministic(t) {
        const clamped = Math.max(0, Math.min(duration, t));
        const impact = clamped < 0.45 ? 1 - clamped / 0.45 : 0;
        stage.render(clamped, duration, accentHex, impact, backdropTheme);
        if (modelCanvas && model3dType && window.TechPulseModels3D) {
          window.TechPulseModels3D.render(modelCanvas, model3dType, clamped, duration, accentHex);
        }
        document.querySelectorAll('video').forEach(function (v) {
          try {
            if (!v.paused) v.pause();
            var vd = v.duration;
            if (vd && Number.isFinite(vd) && vd > 0.1) {
              var safeEnd = Math.max(0.05, vd - 0.04);
              var targetT = clamped <= safeEnd ? clamped : (clamped % safeEnd);
              if (Math.abs((v.currentTime || 0) - targetT) > 0.02) {
                v.currentTime = targetT;
              }
            }
          } catch (e) {}
        });
        renderCaptions(clamped);
      }

      window.__timelines = window.__timelines || {};
      let _lastRenderedT = -1;
      const _clock = {
        get t() { return _lastRenderedT < 0 ? 0 : _lastRenderedT; },
        set t(v) {
          const next = Math.max(0, Math.min(duration, Number(v) || 0));
          if (Math.abs(next - _lastRenderedT) > 0.0001) {
            _lastRenderedT = next;
            updateDeterministic(next);
          }
        }
      };
      const tl = gsap.timeline({
        paused: true,
        onUpdate: function () { _clock.t = tl.time(); }
      });
      // Ensure canvas + captions update even when GSAP seek()/time() suppresses onUpdate events.
      tl.fromTo(_clock, { t: 0 }, { t: duration, duration: duration, ease: 'none' }, 0);

      // Subtle camera dolly push-in strictly clipped inside .tp-stage-slot
      tl.fromTo('#camera', { scale: 1.0 }, { scale: 1.032, duration: duration, ease: 'none' }, 0);
      if (document.querySelector('.tp-auto-broll')) {
        tl.fromTo('.tp-auto-broll', { scale: 1.0 }, { scale: 1.1, duration: duration, ease: 'none' }, 0);
      }
      if (document.querySelector('.anim-footage-drift')) {
        tl.fromTo('.anim-footage-drift', { scale: 1.02 }, { scale: 1.09, duration: duration, ease: 'none' }, 0);
      }
      if (document.getElementById('cutawayOverlay')) {
        const cutStart = Math.max(0.2, Math.min(duration - 1.2, (duration * ${Math.max(0, Math.min(80, footageCutPct))}) / 100));
        const desiredLen = ${(footageClipDur > 0 ? footageClipDur : 3.5).toFixed(2)};
        const cutLen = Math.max(1.2, Math.min(desiredLen, duration - cutStart - 0.3));
        const cutEnd = cutStart + cutLen;
        tl.fromTo('#cutawayOverlay', { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1.0, duration: 0.22, ease: 'power3.out' }, cutStart);
        tl.to('#cutawayOverlay', { opacity: 0, scale: 1.02, duration: 0.22, ease: 'power2.in' }, cutEnd);
      }
      tl.fromTo('.tp-flash', { opacity: 0.38 }, { opacity: 0, duration: 0.32, ease: 'expo.out' }, 0);
      tl.fromTo('.tp-chroma-left', { opacity: 0.65 }, { opacity: 0, duration: 0.26, ease: 'power3.out' }, 0);
      tl.fromTo('.tp-chroma-right', { opacity: 0.65 }, { opacity: 0, duration: 0.26, ease: 'power3.out' }, 0);
      tl.fromTo('#camera', { x: -6, y: 4 }, { x: 0, y: 0, duration: 0.2, ease: 'elastic.out(1.2, 0.35)' }, 0);

      document.querySelectorAll('.tp-specular').forEach((el, idx) => {
        tl.fromTo(el, { x: '-110%' }, { x: '115%', duration: Math.min(1.5, duration * 0.5), ease: 'power2.inOut' }, 0.3 + idx * 0.16);
      });

      tl.fromTo('.anim-slam', { scale: 1.06, opacity: 0.92 }, { scale: 1.0, opacity: 1, duration: 0.5, ease: 'back.out(1.35)' }, 0);
      tl.fromTo('.anim-in', { y: 14, opacity: 0.72 }, { y: 0, opacity: 1, duration: 0.42, ease: 'expo.out', stagger: 0.05 }, 0);
      tl.fromTo('.anim-up', { y: 26, opacity: 0.28 }, { y: 0, opacity: 1, duration: 0.58, ease: 'expo.out', stagger: 0.07 }, 0.06);
      tl.fromTo('.anim-tilt-l', { rotateY: 16, x: -44, opacity: 0.45 }, { rotateY: ${isVertical ? 0 : 3}, x: 0, opacity: 1, duration: 0.68, ease: 'expo.out' }, 0.04);
      tl.fromTo('.anim-tilt-r', { rotateY: -16, x: 44, opacity: 0.45 }, { rotateY: ${isVertical ? 0 : -3}, x: 0, opacity: 1, duration: 0.68, ease: 'expo.out' }, 0.04);
      tl.fromTo('.anim-zoom-tilt', { scale: 0.96, rotateZ: -1.2 }, { scale: 1.01, rotateZ: 0.4, duration: duration, ease: 'none' }, 0);
      tl.fromTo('.anim-pan', { scale: 1.0 }, { scale: 1.18, duration: duration, ease: 'power1.inOut' }, 0);
      tl.fromTo('.anim-step', { y: 24, opacity: 0.25 }, { y: 0, opacity: 1, duration: 0.5, ease: 'back.out(1.2)', stagger: 0.25 }, 0.08);
      tl.fromTo('.anim-short-hook', { y: -12, opacity: 0.95 }, { y: 0, opacity: 1, duration: 0.26, ease: 'back.out(1.4)' }, 0);
      tl.fromTo('.anim-short-hook', { opacity: 1 }, { opacity: 0, duration: 0.35, ease: 'power2.in' }, Math.min(2.2, duration * 0.72));

      document.querySelectorAll('.anim-bar').forEach((bar, i) => {
        const target = bar.getAttribute('data-target') || '0';
        tl.fromTo(bar, { width: '0%' }, { width: target + '%', duration: 1.05, ease: 'expo.out' }, 0.14 + i * 0.13);
      });

      document.querySelectorAll('.anim-ring').forEach((ring) => {
        const dashTotal = ring.getAttribute('stroke-dasharray');
        const dashTarget = ring.getAttribute('data-target-offset');
        tl.fromTo(ring, { strokeDashoffset: dashTotal }, { strokeDashoffset: dashTarget, duration: 1.25, ease: 'expo.out' }, 0.08);
      });

      document.querySelectorAll('.anim-counter').forEach((el) => {
        const target = parseFloat(el.getAttribute('data-target') || '0');
        const dec = parseInt(el.getAttribute('data-decimals') || '0', 10);
        const pre = el.getAttribute('data-prefix') || '';
        const suf = el.getAttribute('data-suffix') || '';
        const proxy = { val: 0 };
        tl.fromTo(proxy, { val: 0 }, {
          val: target,
          duration: 1.15,
          ease: 'expo.out',
          onUpdate: function () { el.textContent = pre + proxy.val.toFixed(dec) + suf; }
        }, 0.08);
      });

      document.querySelectorAll('.anim-term-line').forEach((line, idx) => {
        tl.fromTo(line, { opacity: 0, x: -12 }, { opacity: 1, x: 0, duration: 0.28, ease: 'power2.out' }, 0.48 + idx * 0.52);
      });

      updateDeterministic(0);
      window.__timelines[compId] = tl;
    })();
  </script>
</body>
</html>
`;

  const htmlPath = path.join(outDir, 'index.html');
  fs.writeFileSync(htmlPath, html, 'utf-8');
  console.log(`[build_scene] Compiled ${compId} -> ${htmlPath} (${width}x${height}, ${duration.toFixed(2)}s, ${chunks.length} caption beats)`);
}

main();
