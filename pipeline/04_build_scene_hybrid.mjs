/**
 * TechPulse Studio — Unified Hybrid + Sticker Animation Scene Compiler
 * Generates self-contained deterministic HTML (`window.seek(t)` + HyperFrames GSAP clock):
 * - Offline Natural Earth vector maps with animated arcs, zoom focus & pop-in pins
 * - All 8 chart types with real animated bar growth, counter roll-up, donut sweep, line draw & dot reveals
 * - Animated real-time Canvas Sticker Characters (blinking, lip-sync, spring pop-ins, vector stickers)
 * - Deterministic SVG stroke-dashoffset sketch annotations timed to `at_word`
 * - Locked/matched background photos, looping videos (with `seeked` sync) & footage clips
 * - Texture overlays (grid, paper, blueprint, chalk), camera motion & entry transitions
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAP_PATHS_FILE = path.join(__dirname, 'assets', 'map_paths.json');
const STICKER_ENGINE_FILE = path.resolve(__dirname, '..', 'templates', '_core', 'sticker_engine.js');
let MAP_CACHE = null;
let STICKER_ENGINE_JS = null;

function loadMapPaths() {
  if (MAP_CACHE) return MAP_CACHE;
  try {
    if (fs.existsSync(MAP_PATHS_FILE)) {
      MAP_CACHE = JSON.parse(fs.readFileSync(MAP_PATHS_FILE, 'utf-8'));
      return MAP_CACHE;
    }
  } catch {
    // ignore missing map cache
  }
  return null;
}

function loadStickerEngine() {
  if (STICKER_ENGINE_JS !== null) return STICKER_ENGINE_JS;
  try {
    if (fs.existsSync(STICKER_ENGINE_FILE)) {
      STICKER_ENGINE_JS = fs.readFileSync(STICKER_ENGINE_FILE, 'utf-8');
      return STICKER_ENGINE_JS;
    }
  } catch {
    // ignore
  }
  STICKER_ENGINE_JS = '';
  return STICKER_ENGINE_JS;
}

const STYLE_PACKS = {
  editorial_news: { bg: '#0E131D', surface: '#161E2E', alt: '#1E293B', border: 'rgba(241,245,249,0.14)', text: '#F8FAFC', muted: '#94A3B8', accent: '#F59E0B', accent2: '#38BDF8', danger: '#F43F5E', capBg: 'rgba(11,14,20,0.88)', capAct: '#FBBF24', mapLand: '#1E293B', mapStroke: '#475569', mode: 'dark', tex: 'grid' },
  clean_doc: { bg: '#0B1018', surface: '#121A26', alt: '#1A2436', border: 'rgba(226,232,240,0.12)', text: '#F1F5F9', muted: '#94A3B8', accent: '#38BDF8', accent2: '#2DD4BF', danger: '#FB7185', capBg: 'rgba(8,12,20,0.86)', capAct: '#38BDF8', mapLand: '#1A2436', mapStroke: '#384B66', mode: 'dark', tex: 'none' },
  paper_sketch: { bg: '#FAF6EE', surface: '#FFFFFF', alt: '#F0E9DB', border: 'rgba(24,24,27,0.18)', text: '#18181B', muted: '#52525B', accent: '#E11D48', accent2: '#0284C7', danger: '#DC2626', capBg: 'rgba(24,24,27,0.90)', capAct: '#FDE047', mapLand: '#E5DEC9', mapStroke: '#78716C', mode: 'light', tex: 'paper' },
  chalkboard: { bg: '#14201C', surface: '#1B2B26', alt: '#243831', border: 'rgba(248,250,252,0.18)', text: '#F5F5F0', muted: '#B4C6BF', accent: '#FBBF24', accent2: '#FB7185', danger: '#F87171', capBg: 'rgba(13,21,18,0.90)', capAct: '#FBBF24', mapLand: '#21362F', mapStroke: '#6B8B7E', mode: 'dark', tex: 'chalk' },
  minimal_editorial: { bg: '#F4F5F7', surface: '#FFFFFF', alt: '#E5E7EB', border: 'rgba(15,23,42,0.14)', text: '#0F172A', muted: '#475569', accent: '#2563EB', accent2: '#EA580C', danger: '#DC2626', capBg: 'rgba(15,23,42,0.92)', capAct: '#93C5FD', mapLand: '#DDE2EA', mapStroke: '#94A3B8', mode: 'light', tex: 'none' },
  blueprint: { bg: '#08182E', surface: '#0E2442', alt: '#163259', border: 'rgba(125,211,252,0.25)', text: '#F0F9FF', muted: '#93C5FD', accent: '#38BDF8', accent2: '#FDE047', danger: '#FB7185', capBg: 'rgba(5,14,28,0.90)', capAct: '#FDE047', mapLand: '#122E52', mapStroke: '#38BDF8', mode: 'dark', tex: 'blueprint' },
};

const PALETTE = ['#F59E0B', '#38BDF8', '#10B981', '#F43F5E', '#A78BFA', '#FB923C'];

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(val, dec = 0) {
  const n = Number(val) || 0;
  if (Math.abs(n) >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function inferDec(val, explicitDec) {
  if (explicitDec !== undefined && explicitDec !== null && explicitDec !== '') {
    return Math.max(0, Math.min(4, Number(explicitDec) || 0));
  }
  const n = Math.abs(Number(val) || 0);
  if (!Number.isFinite(n) || Number.isInteger(n)) return 0;
  const frac = (String(n).split('.')[1] || '').length;
  return Math.min(3, Math.max(1, frac));
}

function buildCaptions(text, duration, isVertical, timingEntry) {
  const words = [];
  if (Array.isArray(timingEntry?.words) && timingEntry.words.length > 0) {
    const base = Number(timingEntry.start || 0);
    timingEntry.words.forEach((w, i) => {
      words.push({
        word: w.word,
        start: Math.max(0, Number(w.start) - base),
        end: Math.max(0.05, Number(w.end) - base),
        index: i,
      });
    });
  } else {
    const raw = String(text || '').trim().split(/\s+/).filter(Boolean);
    const total = raw.reduce((s, w) => s + Math.max(2, w.length + (/[,.!?]$/.test(w) ? 2 : 0)), 0) || 1;
    let c = 0;
    const speechDur = Math.max(0.5, duration * 0.9);
    raw.forEach((w, i) => {
      const wt = Math.max(2, w.length + (/[,.!?]$/.test(w) ? 2 : 0));
      const d = (wt / total) * speechDur;
      words.push({ word: w, start: c, end: c + d, index: i });
      c += d;
    });
  }
  const maxPer = isVertical ? 4 : 7;
  const chunks = [];
  let buf = [];
  words.forEach((w, i) => {
    buf.push(w);
    const done = /[.!?]$/.test(w.word) || (/[,;:]$/.test(w.word) && buf.length >= 3) || buf.length >= maxPer || i === words.length - 1;
    if (done) {
      chunks.push({ words: buf, start: buf[0].start, end: i === words.length - 1 ? duration : buf[buf.length - 1].end });
      buf = [];
    }
  });
  return { chunks, words };
}

function resolveWordStart(words, atWord, duration, fallback = 0.2) {
  if (!atWord) return fallback;
  const needle = String(atWord).toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (!needle) return fallback;
  const hit = words.find((w) => String(w.word || '').toLowerCase().replace(/[^a-z0-9]+/g, '').includes(needle));
  return hit ? Math.max(0, hit.start - 0.08) : Math.min(duration * 0.3, fallback);
}

const CITY_COORDS = {
  nairobi: { lat: -1.2864, lon: 36.8172 },
  mombasa: { lat: -4.0435, lon: 39.6682 },
  kisumu: { lat: -0.0917, lon: 34.768 },
  nakuru: { lat: -0.3031, lon: 36.08 },
  eldoret: { lat: 0.5143, lon: 35.2698 },
  nyeri: { lat: -0.4167, lon: 36.95 },
  garissa: { lat: -0.4532, lon: 39.6461 },
  kampala: { lat: 0.3476, lon: 32.5825 },
  'dar es salaam': { lat: -6.7924, lon: 39.2083 },
  kigali: { lat: -1.9441, lon: 30.0619 },
  'addis ababa': { lat: 9.03, lon: 38.74 },
  lagos: { lat: 6.5244, lon: 3.3792 },
  cairo: { lat: 30.0444, lon: 31.2357 },
  johannesburg: { lat: -26.2041, lon: 28.0473 },
  starbase: { lat: 25.9972, lon: -97.156 },
  'boca chica': { lat: 25.9972, lon: -97.156 },
  austin: { lat: 30.2672, lon: -97.7431 },
  'cape canaveral': { lat: 28.3922, lon: -80.6077 },
  'washington dc': { lat: 38.9072, lon: -77.0369 },
  'new york': { lat: 40.7128, lon: -74.006 },
  'silicon valley': { lat: 37.3875, lon: -122.0575 },
  london: { lat: 51.5072, lon: -0.1276 },
  berlin: { lat: 52.52, lon: 13.405 },
  paris: { lat: 48.8566, lon: 2.3522 },
  brussels: { lat: 50.8503, lon: 4.3517 },
  shanghai: { lat: 31.2304, lon: 121.4737 },
  tokyo: { lat: 35.6762, lon: 139.6503 },
  taipei: { lat: 25.033, lon: 121.5654 },
  'new delhi': { lat: 28.6139, lon: 77.209 },
  dubai: { lat: 25.2048, lon: 55.2708 },
  riyadh: { lat: 24.7136, lon: 46.6753 },
  jeddah: { lat: 21.4858, lon: 39.1925 },
  khartoum: { lat: 15.5007, lon: 32.5599 },
  kabul: { lat: 34.5553, lon: 69.2075 },
  jalalabad: { lat: 34.4341, lon: 70.4477 },
  peshawar: { lat: 34.0151, lon: 71.5249 },
  islamabad: { lat: 33.6844, lon: 73.0479 },
  abbottabad: { lat: 34.1688, lon: 73.2215 },
  mars: { lat: 0, lon: 0 },
};

function resolvePinCoords(p) {
  const rawLat = Number(p.lat);
  const rawLon = Number(p.lon);
  if (Number.isFinite(rawLat) && Number.isFinite(rawLon)) return { lat: rawLat, lon: rawLon };
  const key = String(p.name || p.city || p.label || '').toLowerCase().trim();
  if (CITY_COORDS[key]) return CITY_COORDS[key];
  const hit = Object.entries(CITY_COORDS).find(([k]) => key.includes(k));
  return hit ? hit[1] : null;
}

function projectLonLat(lon, lat, center, scale, w, h, isWorld) {
  const rad = Math.PI / 180;
  if (isWorld) {
    const x = w / 2 + (lon - center[0]) * rad * scale * 0.87;
    const y = h / 2 - (lat - center[1]) * rad * scale * 0.98;
    return [x, y];
  }
  const mercY = (la) => Math.log(Math.tan(Math.PI / 4 + Math.max(-80, Math.min(80, la)) * rad / 2));
  const x = w / 2 + (lon - center[0]) * rad * scale;
  const y = h / 2 - (mercY(lat) - mercY(center[1])) * scale;
  return [x, y];
}

function renderMapHtml(mapSpec, sp, trigT) {
  const maps = loadMapPaths();
  const regionKey = mapSpec?.region && maps?.[mapSpec.region] ? mapSpec.region : 'world';
  const regionData = maps?.[regionKey];
  if (!regionData) {
    const pins = (mapSpec.pins || []).map((p, idx) => `<span class="tp-anim-pop" data-start="${(trigT + idx * 0.14).toFixed(3)}" style="padding:10px 18px;border-radius:10px;background:${sp.surface};border:1px solid ${sp.accent};font-size:26px;font-weight:700;">${esc(p.label || p.name || p.city)}</span>`).join('');
    return `<div style="background:${sp.surface};border:1px solid ${sp.border};border-radius:22px;padding:48px;width:100%;text-align:center;">
      <div style="font-size:24px;font-family:JetBrains Mono,monospace;color:${sp.accent};text-transform:uppercase;">MAP · ${esc(regionKey)}</div>
      <div style="font-size:48px;font-weight:800;margin:16px 0 24px;">${esc(mapSpec.title || '')}</div>
      <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:14px;">${pins}</div>
    </div>`;
  }

  const hiSet = new Set((mapSpec.highlight_countries || []).map((n) => String(n).toLowerCase().trim()));
  const pathsSvg = regionData.countries
    .map((c) => {
      const hi = hiSet.has(c.name.toLowerCase());
      return `<path d="${c.d}" fill="${hi ? sp.accent : sp.mapLand}" fill-opacity="${hi ? '0.68' : '0.92'}" stroke="${hi ? sp.accent : sp.mapStroke}" stroke-width="${hi ? '2' : '0.8'}" />`;
    })
    .join('');

  const pinPts = (mapSpec.pins || [])
    .map((p) => {
      const coords = resolvePinCoords(p);
      if (!coords) return null;
      const [x, y] = projectLonLat(coords.lon, coords.lat, regionData.center, regionData.scale, regionData.w, regionData.h, regionKey === 'world');
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      return { ...p, name: p.name || p.city || p.label || '', x, y };
    })
    .filter(Boolean);

  const arcsSvg = (mapSpec.arcs || [])
    .map((a, idx) => {
      const from = pinPts.find((p) => p.name.toLowerCase() === String(a.from || '').toLowerCase());
      const to = pinPts.find((p) => p.name.toLowerCase() === String(a.to || '').toLowerCase());
      if (!from || !to) return '';
      const dist = Math.hypot(to.x - from.x, to.y - from.y);
      const mx = (from.x + to.x) / 2;
      const my = (from.y + to.y) / 2 - dist * 0.24;
      const pathLen = Math.round(dist * 1.35 + 40);
      return `<path class="tp-draw-stroke" data-start="${(trigT + 0.18 + idx * 0.2).toFixed(3)}" data-len="${pathLen}" d="M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}" fill="none" stroke="${a.color || sp.accent2}" stroke-width="3.5" stroke-dasharray="${pathLen}" stroke-dashoffset="${pathLen}" stroke-linecap="round" />`;
    })
    .join('');

  const pinsSvg = pinPts
    .map((p, idx) => {
      const lbl = p.label || p.name;
      const bw = Math.max(54, lbl.length * 7.8 + 16);
      const hasRightNeighbor = pinPts.some((o, oi) => oi !== idx && o.x > p.x && o.x - p.x < bw + 26 && Math.abs(o.y - p.y) < 34);
      const hasEastArc = (mapSpec.arcs || []).some((a) => {
        const otherName = String(a.from || '').toLowerCase() === p.name.toLowerCase()
          ? String(a.to || '').toLowerCase()
          : String(a.to || '').toLowerCase() === p.name.toLowerCase()
            ? String(a.from || '').toLowerCase()
            : '';
        if (!otherName) return false;
        const other = pinPts.find((o) => o.name.toLowerCase() === otherName);
        return other && other.x > p.x + 60 && Math.abs(other.y - p.y) < 220;
      });
      const lx = hasRightNeighbor || hasEastArc ? -(bw + 10) : 10;
      const pinStart = (trigT + idx * 0.14).toFixed(3);
      return `<g class="tp-map-pin" data-start="${pinStart}" data-x="${p.x.toFixed(1)}" data-y="${p.y.toFixed(1)}" transform="translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)}) scale(0)">
        <circle class="tp-pin-pulse" r="14" fill="none" stroke="${sp.accent2}" stroke-width="2" opacity="0.65" />
        <circle r="6.5" fill="${sp.accent}" stroke="${sp.bg}" stroke-width="2" />
        <rect x="${lx}" y="-13" width="${bw}" height="22" rx="4" fill="${sp.bg}" fill-opacity="0.92" stroke="${sp.border}" />
        <text x="${lx + 8}" y="2" fill="${sp.text}" font-size="12" font-weight="700" font-family="DM Sans,sans-serif">${esc(lbl)}</text>
      </g>`;
    })
    .join('');

  return `<div class="tp-map-shell" data-start="${trigT.toFixed(3)}" style="position:relative;width:100%;height:620px;border-radius:20px;overflow:hidden;border:1px solid ${sp.border};background:${sp.mode === 'light' ? 'rgba(226,232,240,0.55)' : 'rgba(8,13,22,0.88)'};display:flex;align-items:center;justify-content:center;">
    <svg class="tp-map-svg" viewBox="0 0 ${regionData.w} ${regionData.h}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;display:block;transform-origin:center center;">
      ${pathsSvg}
      ${arcsSvg}
      ${pinsSvg}
    </svg>
    ${mapSpec.title ? `<div style="position:absolute;top:16px;left:16px;padding:8px 16px;border-radius:8px;background:${sp.capBg};border:1px solid ${sp.border};font-size:20px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">${esc(mapSpec.title)}</div>` : ''}
  </div>`;
}

function renderChartHtml(chart, sp, trigT) {
  const items = Array.isArray(chart?.items) ? chart.items : [];
  if (!items.length) return '';
  const maxVal = items.reduce((m, it) => Math.max(m, Math.abs(it.max_value || it.value || 1)), 0) || 100;

  if (chart.kind === 'counter') {
    const first = items[0];
    const dec = inferDec(first.value, chart.decimals);
    return `<div class="tp-anim-pop" data-start="${trigT.toFixed(3)}" style="text-align:center;padding:48px;">
      ${chart.title ? `<div style="font-size:26px;font-family:JetBrains Mono,monospace;color:${sp.muted};text-transform:uppercase;letter-spacing:0.14em;margin-bottom:16px;">${esc(chart.title)}</div>` : ''}
      <div class="tp-counter" data-start="${trigT.toFixed(3)}" data-target="${Number(first.value) || 0}" data-decimals="${dec}" data-prefix="${esc(chart.prefix || '')}" data-suffix="${esc(chart.suffix || first.unit || '')}" style="font-size:140px;font-weight:800;line-height:1;font-family:JetBrains Mono,monospace;color:${sp.accent};">${esc(chart.prefix || '')}0${esc(chart.suffix || first.unit || '')}</div>
      ${chart.subtitle || first.note ? `<div style="font-size:32px;color:${sp.text};margin-top:20px;">${esc(chart.subtitle || first.note)}</div>` : ''}
    </div>`;
  }

  if (chart.kind === 'seat') {
    const total = chart.total_seats || items.reduce((s, x) => s + Math.max(0, x.value), 0) || 100;
    const maj = chart.majority_mark || Math.floor(total / 2) + 1;
    const nDots = Math.min(total, 140);
    const ratio = nDots / total;
    const colors = [sp.accent, sp.accent2, '#10B981', '#F43F5E', '#A78BFA'];
    const pool = [];
    items.forEach((it, idx) => {
      const c = it.color || (it.highlight ? sp.accent : colors[(idx + 1) % colors.length]);
      const cnt = Math.max(1, Math.round(it.value * ratio));
      for (let k = 0; k < cnt && pool.length < nDots; k++) pool.push(c);
    });
    while (pool.length < nDots) pool.push(sp.alt);
    const rawDots = [];
    for (let r = 0; r < 5; r++) {
      const rad = 110 + r * 36;
      const cnt = Math.round((nDots / 5) * (0.7 + r * 0.14));
      for (let j = 0; j < cnt && rawDots.length < nDots; j++) {
        const ang = Math.PI - (j / Math.max(1, cnt - 1)) * Math.PI;
        rawDots.push({ cx: 460 + Math.cos(ang) * rad, cy: 340 - Math.sin(ang) * rad, ang });
      }
    }
    rawDots.sort((a, b) => b.ang - a.ang || a.cx - b.cx);
    const dots = rawDots
      .map((d, di) => `<circle class="tp-seat-dot" data-start="${(trigT + (di / nDots) * 0.85).toFixed(3)}" cx="${d.cx.toFixed(1)}" cy="${d.cy.toFixed(1)}" r="10" fill="${pool[di] || sp.alt}" opacity="0" />`)
      .join('');
    const legend = items
      .map((it, idx) => {
        const c = it.color || (it.highlight ? sp.accent : colors[(idx + 1) % colors.length]);
        return `<div style="display:flex;align-items:center;gap:10px;font-size:24px;"><span style="width:18px;height:18px;background:${c};border-radius:4px;display:inline-block;"></span><span>${esc(it.label)}</span><strong style="font-family:JetBrains Mono,monospace;color:${c}">${esc(it.value)}</strong></div>`;
      })
      .join('');
    return `<div style="background:${sp.surface};border:1px solid ${sp.border};border-radius:20px;padding:34px;width:100%;">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px;">
        <div style="font-size:36px;font-weight:800;">${esc(chart.title || 'Seat Split')}</div>
        <div style="font-size:22px;font-family:JetBrains Mono,monospace;color:${sp.muted};">Majority ${maj} / ${total}</div>
      </div>
      <svg viewBox="0 0 920 370" style="width:100%;max-height:360px;">
        <line x1="460" y1="30" x2="460" y2="350" stroke="${sp.muted}" stroke-dasharray="6 6" stroke-width="2" opacity="0.65"/>
        ${dots}
        <text x="460" y="328" text-anchor="middle" fill="${sp.text}" font-size="44" font-weight="800">${total}</text>
      </svg>
      <div style="display:flex;flex-wrap:wrap;gap:28px;margin-top:14px;">${legend}</div>
    </div>`;
  }

  if (chart.kind === 'donut') {
    const total = items.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
    const r = 100;
    const circ = 2 * Math.PI * r;
    let off = 0;
    const segs = items
      .map((it, idx) => {
        const share = Math.max(0, it.value) / total;
        const dash = share * circ;
        const c = it.color || (it.highlight ? sp.accent : PALETTE[idx % PALETTE.length]);
        const s = `<circle class="tp-donut-seg" data-start="${(trigT + idx * 0.14).toFixed(3)}" data-dash="${dash.toFixed(1)}" data-circ="${circ.toFixed(1)}" cx="150" cy="150" r="${r}" fill="none" stroke="${c}" stroke-width="34" stroke-dasharray="0 ${circ.toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}" transform="rotate(-90 150 150)" />`;
        off += dash;
        return s;
      })
      .join('');
    const legend = items
      .map((it, idx) => {
        const c = it.color || (it.highlight ? sp.accent : PALETTE[idx % PALETTE.length]);
        const dec = inferDec(it.value, chart.decimals);
        return `<div class="tp-anim-up" data-start="${(trigT + idx * 0.12).toFixed(3)}" style="display:flex;align-items:center;gap:14px;font-size:28px;margin-bottom:14px;"><span style="width:20px;height:20px;border-radius:5px;background:${c};"></span><span>${esc(it.label)}</span><strong style="margin-left:auto;font-family:JetBrains Mono,monospace;color:${c};">${fmtNum(it.value, dec)}${esc(it.unit || chart.unit || '')}</strong></div>`;
      })
      .join('');
    return `<div style="background:${sp.surface};border:1px solid ${sp.border};border-radius:20px;padding:42px;width:100%;display:flex;align-items:center;justify-content:center;gap:56px;">
      <svg viewBox="0 0 300 300" style="width:300px;height:300px;flex-shrink:0;">
        <circle cx="150" cy="150" r="${r}" fill="none" stroke="${sp.alt}" stroke-width="34" />
        ${segs}
        <text class="tp-counter" data-start="${trigT.toFixed(3)}" data-target="${Math.round((items[0].value / total) * 100)}" data-decimals="0" data-prefix="" data-suffix="%" x="150" y="156" text-anchor="middle" fill="${sp.text}" font-size="38" font-weight="800" font-family="JetBrains Mono,monospace">0%</text>
      </svg>
      <div style="min-width:340px;">
        ${chart.title ? `<div style="font-size:36px;font-weight:800;margin-bottom:24px;">${esc(chart.title)}</div>` : ''}
        ${legend}
      </div>
    </div>`;
  }

  if (chart.kind === 'line') {
    const w = 880, h = 340, pad = 50;
    const pts = items.map((it, idx) => ({
      x: pad + (idx / Math.max(1, items.length - 1)) * (w - pad * 2),
      y: h - pad - (Math.max(0, it.value) / maxVal) * (h - pad * 2),
      label: it.label,
      value: it.value,
    }));
    const d = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
    const area = pts.length ? `${d} L ${pts[pts.length - 1].x.toFixed(1)} ${h - pad} L ${pts[0].x.toFixed(1)} ${h - pad} Z` : '';
    const lineLen = 1400;
    const dots = pts
      .map((pt, idx) => `<g class="tp-anim-pop" data-start="${(trigT + 0.15 + idx * 0.16).toFixed(3)}"><circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="8" fill="${sp.accent}" stroke="${sp.surface}" stroke-width="3" /><text x="${pt.x.toFixed(1)}" y="${(pt.y - 16).toFixed(1)}" text-anchor="middle" fill="${sp.text}" font-size="20" font-weight="700" font-family="JetBrains Mono,monospace">${fmtNum(pt.value, inferDec(pt.value, chart.decimals))}${esc(chart.unit || '')}</text><text x="${pt.x.toFixed(1)}" y="${h - 16}" text-anchor="middle" fill="${sp.muted}" font-size="20">${esc(pt.label)}</text></g>`)
      .join('');
    return `<div style="background:${sp.surface};border:1px solid ${sp.border};border-radius:20px;padding:38px;width:100%;">
      ${chart.title ? `<div style="font-size:36px;font-weight:800;margin-bottom:18px;">${esc(chart.title)}</div>` : ''}
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;">
        <path class="tp-anim-fade" data-start="${(trigT + 0.25).toFixed(3)}" d="${area}" fill="${sp.accent}" fill-opacity="0.16" />
        <path class="tp-draw-stroke" data-start="${trigT.toFixed(3)}" data-len="${lineLen}" d="${d}" fill="none" stroke="${sp.accent}" stroke-width="5" stroke-dasharray="${lineLen}" stroke-dashoffset="${lineLen}" stroke-linecap="round" stroke-linejoin="round" />
        ${dots}
      </svg>
    </div>`;
  }

  if (chart.kind === 'vs') {
    const sides = items.slice(0, 2);
    const cards = sides
      .map((s, i) => {
        const c = s.highlight ? sp.accent : i === 0 ? sp.muted : sp.accent2;
        const unitStr = String(s.unit || chart.unit || '').trim();
        const unitOut = unitStr ? (/^[a-zA-Z]{2,}$/.test(unitStr) ? ` ${unitStr}` : unitStr) : '';
        const dec = chart.decimals ?? (Math.abs(s.value) > 0 && Math.abs(s.value) < 1 ? 2 : 0);
        const pct = Math.max(4, Math.min(100, (Math.abs(s.value) / maxVal) * 100));
        const st = (trigT + i * 0.22).toFixed(3);
        return `<div class="tp-anim-up" data-start="${st}" style="background:${sp.surface};border:2px solid ${s.highlight ? sp.accent : sp.border};border-radius:20px;padding:38px;flex:1;display:flex;flex-direction:column;gap:18px;">
          <div style="font-size:20px;text-transform:uppercase;letter-spacing:0.12em;color:${c};font-weight:700;">${s.highlight ? 'Winner / Target' : `Option ${i + 1}`}</div>
          <div style="font-size:40px;font-weight:800;color:${sp.text};">${esc(s.label)}</div>
          <div class="tp-counter" data-start="${st}" data-target="${Number(s.value) || 0}" data-decimals="${dec}" data-prefix="${esc(chart.prefix || '')}" data-suffix="${esc(unitOut)}" style="font-size:66px;font-weight:800;font-family:JetBrains Mono,monospace;color:${s.highlight ? sp.accent : sp.text};">${esc(chart.prefix || '')}0${esc(unitOut)}</div>
          <div style="height:20px;border-radius:10px;background:${sp.alt};overflow:hidden;"><div class="tp-bar-fill" data-start="${st}" data-target="${pct.toFixed(1)}" style="width:0%;height:100%;background:${c};border-radius:10px;"></div></div>
          ${s.note ? `<div style="font-size:22px;color:${sp.muted};">${esc(s.note)}</div>` : ''}
        </div>`;
      })
      .join('');
    return `<div style="width:100%;">
      ${chart.title ? `<div style="text-align:center;font-size:38px;font-weight:800;margin-bottom:26px;">${esc(chart.title)}</div>` : ''}
      <div style="display:flex;gap:32px;width:100%;">${cards}</div>
    </div>`;
  }

  if (chart.kind === 'split') {
    const total = items.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
    const strip = items
      .map((it, idx) => {
        const pct = (Math.max(0, it.value) / total) * 100;
        const c = it.color || (it.highlight ? sp.accent : PALETTE[idx % PALETTE.length]);
        return `<div class="tp-bar-fill" data-start="${(trigT + idx * 0.14).toFixed(3)}" data-target="${pct.toFixed(1)}" style="width:0%;height:100%;background:${c};display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:800;color:#0B0E14;overflow:hidden;">${pct > 13 ? `${Math.round(pct)}%` : ''}</div>`;
      })
      .join('');
    const legend = items
      .map((it, idx) => {
        const c = it.color || (it.highlight ? sp.accent : PALETTE[idx % PALETTE.length]);
        return `<div style="display:flex;align-items:center;gap:10px;font-size:24px;"><span style="width:18px;height:18px;border-radius:4px;background:${c};"></span><span>${esc(it.label)}</span><strong style="font-family:JetBrains Mono,monospace;color:${c};">${fmtNum(it.value, inferDec(it.value, chart.decimals))}</strong></div>`;
      })
      .join('');
    return `<div style="background:${sp.surface};border:1px solid ${sp.border};border-radius:20px;padding:42px;width:100%;">
      ${chart.title ? `<div style="font-size:38px;font-weight:800;margin-bottom:28px;">${esc(chart.title)}</div>` : ''}
      <div style="display:flex;width:100%;height:76px;border-radius:14px;overflow:hidden;border:1px solid ${sp.border};margin-bottom:28px;">${strip}</div>
      <div style="display:flex;flex-wrap:wrap;gap:28px;">${legend}</div>
    </div>`;
  }

  // Default: animated bar / bar_race
  const rows = items
    .map((it, idx) => {
      const pct = Math.max(4, Math.min(100, (Math.abs(it.value) / maxVal) * 100));
      const c = it.highlight ? sp.accent : sp.accent2;
      const st = (trigT + idx * 0.14).toFixed(3);
      const dec = inferDec(it.value, chart.decimals);
      return `<div class="tp-anim-up" data-start="${st}" style="margin-bottom:22px;">
        <div style="display:flex;justify-content:space-between;font-size:28px;font-weight:700;margin-bottom:8px;">
          <span>${esc(it.label)}</span>
          <span class="tp-counter" data-start="${st}" data-target="${Number(it.value) || 0}" data-decimals="${dec}" data-prefix="${esc(chart.prefix || '')}" data-suffix="${esc(it.unit || chart.unit || '')}" style="font-family:JetBrains Mono,monospace;color:${c};">${esc(chart.prefix || '')}0${esc(it.unit || chart.unit || '')}</span>
        </div>
        <div style="height:26px;border-radius:8px;background:${sp.alt};overflow:hidden;">
          <div class="tp-bar-fill" data-start="${st}" data-target="${pct.toFixed(1)}" style="width:0%;height:100%;background:${c};border-radius:8px;"></div>
        </div>
      </div>`;
    })
    .join('');

  return `<div style="background:${sp.surface};border:1px solid ${sp.border};border-radius:20px;padding:38px;width:100%;">
    ${chart.title ? `<div style="font-size:38px;font-weight:800;margin-bottom:26px;">${esc(chart.title)}</div>` : ''}
    ${rows}
  </div>`;
}

function renderFlowHtml(flow, sp, isVertical, trigT) {
  const nodes = Array.isArray(flow?.nodes) ? flow.nodes : [];
  if (!nodes.length) return '';
  const items = nodes
    .map((n, i) => {
      const border = n.highlight ? sp.accent : sp.border;
      const st = (trigT + i * 0.2).toFixed(3);
      const box = `<div class="tp-anim-up" data-start="${st}" style="background:${sp.surface};border:2px solid ${border};border-radius:18px;padding:28px 34px;min-width:210px;text-align:center;">
        <div style="font-size:32px;font-weight:800;color:${sp.text};">${esc(n.label)}</div>
        ${n.sublabel ? `<div style="font-size:20px;color:${sp.muted};margin-top:6px;">${esc(n.sublabel)}</div>` : ''}
      </div>`;
      const arrow = i < nodes.length - 1 ? `<div class="tp-anim-pop" data-start="${(Number(st) + 0.1).toFixed(3)}" style="font-size:40px;font-weight:800;color:${sp.accent};padding:0 8px;">${isVertical ? '↓' : '→'}</div>` : '';
      return box + arrow;
    })
    .join('');
  return `<div style="width:100%;display:flex;flex-direction:column;align-items:center;gap:24px;">
    ${flow.title ? `<div style="font-size:26px;font-family:JetBrains Mono,monospace;color:${sp.muted};text-transform:uppercase;letter-spacing:0.12em;">${esc(flow.title)}</div>` : ''}
    <div style="display:flex;flex-direction:${isVertical ? 'column' : 'row'};flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;">${items}</div>
  </div>`;
}

function renderAnnotationsSvg(annotations, sp, words, duration, isVertical) {
  if (!Array.isArray(annotations) || !annotations.length) return '';
  const vw = isVertical ? 720 : 1280;
  const vh = isVertical ? 1280 : 720;
  const els = annotations
    .map((a, idx) => {
      const start = resolveWordStart(words, a.at_word, duration, 0.25);
      const cx = (Number(a.x ?? 50) / 100) * vw;
      const cy = (Number(a.y ?? 50) / 100) * vh;
      const bw = (Number(a.w ?? 28) / 100) * vw;
      const bh = (Number(a.h ?? 18) / 100) * vh;
      const col = a.color || sp.accent;
      let shape = '';
      if (a.shape === 'underline') {
        const len = Math.round(bw + 20);
        shape = `<path class="tp-draw-stroke" data-start="${start.toFixed(3)}" data-len="${len}" d="M ${(cx - bw / 2).toFixed(1)} ${cy.toFixed(1)} Q ${cx.toFixed(1)} ${(cy + 6).toFixed(1)} ${(cx + bw / 2).toFixed(1)} ${(cy + 2).toFixed(1)}" fill="none" stroke="${col}" stroke-width="8" stroke-dasharray="${len}" stroke-dashoffset="${len}" stroke-linecap="round"/>`;
      } else if (a.shape === 'highlight') {
        shape = `<rect class="tp-bar-fill" data-start="${start.toFixed(3)}" data-target="100" x="${cx - bw / 2}" y="${cy - bh / 2}" width="${bw}" height="${bh}" rx="6" fill="${col}" fill-opacity="0.28" />`;
      } else if (a.shape === 'box') {
        const len = Math.round((bw + bh) * 2 + 20);
        shape = `<rect class="tp-draw-stroke" data-start="${start.toFixed(3)}" data-len="${len}" x="${cx - bw / 2}" y="${cy - bh / 2}" width="${bw}" height="${bh}" rx="8" fill="none" stroke="${col}" stroke-width="5" stroke-dasharray="${len}" stroke-dashoffset="${len}"/>`;
      } else if (a.shape === 'arrow') {
        const tx = (Number(a.to_x ?? (a.x ?? 50) + 14) / 100) * vw;
        const ty = (Number(a.to_y ?? (a.y ?? 50) + 10) / 100) * vh;
        const len = Math.round(Math.hypot(tx - cx, ty - cy) + 20);
        shape = `<line class="tp-draw-stroke" data-start="${start.toFixed(3)}" data-len="${len}" x1="${cx}" y1="${cy}" x2="${tx}" y2="${ty}" stroke="${col}" stroke-width="6" stroke-dasharray="${len}" stroke-dashoffset="${len}" stroke-linecap="round"/>`;
      } else if (a.shape === 'bracket') {
        const len = Math.round(bh + 60);
        shape = `<path class="tp-draw-stroke" data-start="${start.toFixed(3)}" data-len="${len}" d="M ${cx - 18} ${cy - bh / 2} L ${cx} ${cy - bh / 2} L ${cx} ${cy + bh / 2} L ${cx - 18} ${cy + bh / 2}" fill="none" stroke="${col}" stroke-width="6" stroke-dasharray="${len}" stroke-dashoffset="${len}"/>`;
      } else if (a.shape === 'cross') {
        const len = Math.round(Math.hypot(bw, bh) + 20);
        shape = `<line class="tp-draw-stroke" data-start="${start.toFixed(3)}" data-len="${len}" x1="${cx - bw / 2}" y1="${cy - bh / 2}" x2="${cx + bw / 2}" y2="${cy + bh / 2}" stroke="${sp.danger}" stroke-width="9" stroke-dasharray="${len}" stroke-dashoffset="${len}" stroke-linecap="round"/><line class="tp-draw-stroke" data-start="${(start + 0.14).toFixed(3)}" data-len="${len}" x1="${cx + bw / 2}" y1="${cy - bh / 2}" x2="${cx - bw / 2}" y2="${cy + bh / 2}" stroke="${sp.danger}" stroke-width="9" stroke-dasharray="${len}" stroke-dashoffset="${len}" stroke-linecap="round"/>`;
      } else {
        const len = Math.round(Math.PI * (bw + bh) * 0.55 + 30);
        shape = `<ellipse class="tp-draw-stroke" data-start="${start.toFixed(3)}" data-len="${len}" cx="${cx}" cy="${cy}" rx="${bw / 2}" ry="${bh / 2}" fill="none" stroke="${col}" stroke-width="5.5" stroke-dasharray="${len}" stroke-dashoffset="${len}" stroke-linecap="round"/>`;
      }
      const lblW = Math.max(192, String(a.label || '').length * 10 + 28);
      const lblX = Math.max(12, Math.min(vw - lblW - 12, cx - lblW / 2));
      const lblY = Math.max(12, cy - bh / 2 - 42);
      const lbl = a.label
        ? `<g class="tp-anim-pop" data-start="${(start + 0.12).toFixed(3)}"><rect x="${lblX.toFixed(1)}" y="${lblY.toFixed(1)}" width="${lblW}" height="32" rx="6" fill="${col}"/><text x="${(lblX + lblW / 2).toFixed(1)}" y="${(lblY + 22).toFixed(1)}" text-anchor="middle" fill="#0B0E14" font-size="18" font-weight="800">${esc(a.label)}</text></g>`
        : '';
      return `<g class="tp-ann" data-start="${start.toFixed(3)}" id="ann_${idx}">${shape}${lbl}</g>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="xMidYMid meet" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:20;">${els}</svg>`;
}

export function buildHybridSceneHtml({ episode, scene, timingEntry, width, height, duration, isVertical, assetsDir, footageDir, outDir }) {
  const sp = STYLE_PACKS[episode.style_pack] || STYLE_PACKS.editorial_news;
  const { chunks, words } = buildCaptions(scene.narration, duration, isVertical, timingEntry);
  const compId = `hybrid_${String(scene.id || 'scene').replace(/[^a-zA-Z0-9_]/g, '_')}`;
  const stickerEngineCode = loadStickerEngine();
  fs.mkdirSync(outDir, { recursive: true });

  let bgTag = '';
  if (assetsDir && fs.existsSync(assetsDir)) {
    const manifestPath = path.join(assetsDir, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      try {
        const man = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        const entry = man?.scenes?.[scene.id];
        if (entry?.local_file) {
          const src = path.join(assetsDir, entry.local_file);
          if (fs.existsSync(src)) {
            const destAsset = path.join(outDir, entry.local_file);
            fs.mkdirSync(path.dirname(destAsset), { recursive: true });
            fs.copyFileSync(src, destAsset);
            if (entry.media_type === 'video' || /\.(mp4|webm|mov)$/i.test(entry.local_file)) {
              bgTag = `<video id="bgMedia" src="${esc(entry.local_file)}" muted loop playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.46;"></video>`;
            } else {
              bgTag = `<img id="bgMedia" src="${esc(entry.local_file)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.42;" />`;
            }
          }
        }
      } catch {
        // ignore manifest parse issue
      }
    }
  }

  let footageOverlayHtml = '';
  if (footageDir && fs.existsSync(footageDir)) {
    const manPath = path.join(footageDir, 'manifest.json');
    const edlPath = path.join(footageDir, 'edl.json');
    let hit = null;
    try {
      if (fs.existsSync(manPath)) {
        const man = JSON.parse(fs.readFileSync(manPath, 'utf-8'));
        hit = man?.scenes?.[scene.id] || null;
      } else if (fs.existsSync(edlPath)) {
        const edl = JSON.parse(fs.readFileSync(edlPath, 'utf-8'));
        hit = edl?.clips?.find((c) => c.scene_id === scene.id) || edl?.scenes?.[scene.id] || null;
      }
    } catch {
      hit = null;
    }
    if (hit?.local_file) {
      const src = path.join(footageDir, hit.local_file);
      if (fs.existsSync(src)) {
        const destFoot = path.join(outDir, hit.local_file);
        fs.mkdirSync(path.dirname(destFoot), { recursive: true });
        fs.copyFileSync(src, destFoot);
        const mode = hit.display_mode || 'spotlight_card';
        const label = hit.callout_label || hit.source_label || '';
        if (mode === 'backdrop_scrim') {
          bgTag = `<video id="bgMedia" src="${esc(hit.local_file)}" muted loop playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.55;"></video>`;
        } else {
          const inset = mode === 'punch_cutaway'
            ? (isVertical ? '120px 32px 280px' : '74px 72px 140px')
            : mode === 'split_compare'
              ? (isVertical ? '150px 56px 520px' : '110px 52% 170px 80px')
              : (isVertical ? '160px 56px 340px' : '104px 120px 180px');
          footageOverlayHtml = `<div class="tp-anim-pop" data-start="0.4" style="position:absolute;inset:${inset};border-radius:18px;overflow:hidden;border:2px solid ${sp.accent};box-shadow:0 24px 60px rgba(0,0,0,0.65);z-index:18;">
            <video class="tp-footage-video" src="${esc(hit.local_file)}" muted loop playsinline style="width:100%;height:100%;object-fit:cover;"></video>
            ${label ? `<div style="position:absolute;left:16px;bottom:14px;padding:6px 14px;border-radius:8px;background:${sp.capBg};border:1px solid ${sp.accent};font-size:18px;font-weight:700;color:${sp.text};">${esc(label)}</div>` : ''}
          </div>`;
        }
      }
    }
  }

  const layers = Array.isArray(scene.layers) ? scene.layers : [];
  const statLayer = layers.find((l) => l.kind === 'stat');
  const quoteLayer = layers.find((l) => l.kind === 'quote');
  const newsLayer = layers.find((l) => l.kind === 'headline_cut');
  const timelineLayer = layers.find((l) => l.kind === 'timeline');
  const stickmanLayer = layers.find((l) => l.kind === 'stickman');
  const iconLayer = layers.find((l) => l.kind === 'icon');
  const badgeLayer = layers.find((l) => l.kind === 'badge');

  const stickmanPose = stickmanLayer?.pose || scene.stickman_pose || '';
  const stickerIcon = iconLayer?.icon || (scene.icon && scene.icon !== 'none' && scene.icon !== 'auto' ? scene.icon : '');
  const hasCharacterCanvas = Boolean(stickmanLayer || scene.stickman_pose || stickerIcon || episode.visual_engine === 'stickman' || episode.visual_engine === 'whiteboard');

  let bodyInner = '';
  let usedStatInline = false;
  if (scene.map_spec) {
    const trigT = resolveWordStart(words, scene.map_spec.at_word, duration, 0.12);
    bodyInner = renderMapHtml(scene.map_spec, sp, trigT);
  } else if (scene.chart_spec) {
    const trigT = resolveWordStart(words, scene.chart_spec.at_word, duration, 0.12);
    bodyInner = renderChartHtml(scene.chart_spec, sp, trigT);
  } else if (scene.flow_spec) {
    const trigT = resolveWordStart(words, scene.flow_spec.at_word, duration, 0.12);
    bodyInner = renderFlowHtml(scene.flow_spec, sp, isVertical, trigT);
  } else if (timelineLayer || scene.data?.steps?.length) {
    const steps = scene.data?.steps?.length
      ? scene.data.steps
      : String(timelineLayer?.meta?.raw_steps || '')
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((part, i, arr) => {
            const [d, ...r] = part.split(':');
            return { date: r.length ? d.trim() : `Step ${i + 1}`, title: r.length ? r.join(':').trim() : d.trim(), detail: '', active: i === arr.length - 1 };
          });
    bodyInner = `<div style="width:100%;max-width:1180px;display:flex;flex-direction:column;gap:18px;">
      ${steps
        .map(
          (st, idx) => `<div class="tp-anim-up" data-start="${(0.15 + idx * 0.25).toFixed(3)}" style="display:flex;align-items:center;gap:28px;background:${sp.surface};border:2px solid ${st.active ? sp.accent : sp.border};border-radius:16px;padding:24px 30px;">
            <div style="font-family:JetBrains Mono,monospace;font-size:24px;font-weight:800;padding:8px 18px;border-radius:8px;background:${st.active ? sp.accent : sp.alt};color:${st.active ? '#0B0E14' : sp.text};flex-shrink:0;">${esc(st.date)}</div>
            <div>
              <div style="font-size:34px;font-weight:800;color:${sp.text};">${esc(st.title)}</div>
              ${st.detail ? `<div style="font-size:22px;color:${sp.muted};margin-top:4px;">${esc(st.detail)}</div>` : ''}
            </div>
          </div>`
        )
        .join('')}
    </div>`;
  } else if (newsLayer || scene.type === 'headline_zoom') {
    const trigT = resolveWordStart(words, newsLayer?.at_word, duration, 0.12);
    bodyInner = `<div class="tp-anim-pop" data-start="${trigT.toFixed(3)}" style="width:100%;max-width:1080px;background:#FFFFFF;color:#0F172A;border-radius:20px;padding:48px 54px;border:1px solid rgba(15,23,42,0.16);box-shadow:0 24px 60px rgba(0,0,0,0.45);">
      <div style="font-size:22px;font-weight:800;text-transform:uppercase;letter-spacing:0.12em;color:#64748B;margin-bottom:18px;">${esc(newsLayer?.source_label || scene.data?.publication || 'Primary Report')}</div>
      <div style="font-size:48px;font-weight:800;line-height:1.15;color:#0F172A;">${esc(newsLayer?.text || scene.data?.headline)}</div>
      ${newsLayer?.subtext || scene.data?.excerpt ? `<div class="tp-anim-up" data-start="${(trigT + 0.25).toFixed(3)}" style="margin-top:26px;padding:18px 24px;border-radius:10px;background:#FEF3C7;font-size:28px;line-height:1.4;color:#1E293B;">${esc(newsLayer?.subtext || scene.data?.excerpt)}</div>` : ''}
    </div>`;
  } else if (quoteLayer || scene.data?.quote) {
    const trigT = resolveWordStart(words, quoteLayer?.at_word, duration, 0.12);
    bodyInner = `<div class="tp-anim-pop" data-start="${trigT.toFixed(3)}" style="width:100%;max-width:1060px;background:${sp.surface};border:1px solid ${sp.border};border-radius:22px;padding:54px;">
      <div style="font-size:46px;font-weight:800;line-height:1.22;color:${sp.text};">“${esc(quoteLayer?.text || scene.data?.quote)}”</div>
      <div style="margin-top:26px;font-size:24px;font-family:JetBrains Mono,monospace;color:${sp.accent};text-transform:uppercase;letter-spacing:0.1em;">— ${esc(quoteLayer?.source_label || scene.data?.display_name || 'Source')}</div>
    </div>`;
  } else {
    usedStatInline = true;
    const statDec = inferDec(statLayer?.value, statLayer?.decimals);
    const statBlock = statLayer
      ? `<div class="tp-anim-pop" data-start="${resolveWordStart(words, statLayer.at_word, duration, 0.22).toFixed(3)}" style="margin-top:34px;display:inline-flex;align-items:baseline;gap:18px;padding:20px 36px;border-radius:16px;background:${sp.surface};border:2px solid ${sp.accent};">
          <span class="tp-counter" data-start="${resolveWordStart(words, statLayer.at_word, duration, 0.22).toFixed(3)}" data-target="${typeof statLayer.value === 'number' ? statLayer.value : 0}" data-decimals="${statDec}" data-prefix="${esc(statLayer.prefix || '')}" data-suffix="${esc(statLayer.suffix || '')}" style="font-family:JetBrains Mono,monospace;font-size:56px;font-weight:800;color:${sp.accent};">${typeof statLayer.value === 'number' ? `${esc(statLayer.prefix || '')}0${esc(statLayer.suffix || '')}` : esc(statLayer.text)}</span>
          ${statLayer.subtext ? `<span style="font-size:28px;color:${sp.text};">${esc(statLayer.subtext)}</span>` : ''}
        </div>`
      : '';
    bodyInner = `<div style="display:flex;align-items:center;justify-content:center;gap:48px;max-width:92%;${hasCharacterCanvas && !isVertical ? 'padding-right:180px;' : ''}">
      <div class="tp-anim-up" data-start="0.04" style="text-align:center;">
        <div style="font-size:${isVertical ? 74 : 90}px;font-weight:800;line-height:1.06;color:${sp.text};">${esc(scene.data?.headline || scene.id)}</div>
        ${scene.data?.subline ? `<div class="tp-anim-up" data-start="0.18" style="font-size:${isVertical ? 34 : 38}px;color:${sp.muted};margin-top:22px;">${esc(scene.data.subline)}</div>` : ''}
        ${statBlock}
      </div>
    </div>`;
  }

  if (!usedStatInline && statLayer) {
    const statStart = resolveWordStart(words, statLayer.at_word, duration, 0.35).toFixed(3);
    const statDec = inferDec(statLayer.value, statLayer.decimals);
    bodyInner += `<div class="tp-anim-pop" data-start="${statStart}" style="margin-top:22px;display:inline-flex;align-items:baseline;gap:14px;padding:14px 28px;border-radius:14px;background:${sp.surface};border:2px solid ${sp.accent};">
      <span class="${typeof statLayer.value === 'number' ? 'tp-counter' : ''}" data-start="${statStart}" data-target="${typeof statLayer.value === 'number' ? statLayer.value : 0}" data-decimals="${statDec}" data-prefix="${esc(statLayer.prefix || '')}" data-suffix="${esc(statLayer.suffix || '')}" style="font-family:JetBrains Mono,monospace;font-size:${isVertical ? 30 : 34}px;font-weight:800;color:${sp.accent};">${typeof statLayer.value === 'number' ? `${esc(statLayer.prefix || '')}0${esc(statLayer.suffix || '')}` : esc(statLayer.text)}</span>
      ${statLayer.subtext ? `<span style="font-size:22px;color:${sp.text};">${esc(statLayer.subtext)}</span>` : ''}
    </div>`;
  }

  const caveatHtml = scene.data?.caveat
    ? `<div class="tp-anim-up" data-start="${Math.min(duration * 0.65, 1.4).toFixed(3)}" style="position:absolute;bottom:${isVertical ? 260 : 148}px;left:${isVertical ? 48 : 96}px;right:${isVertical ? 48 : 96}px;padding:14px 22px;border-radius:12px;background:${sp.capBg};border:1px solid ${sp.border};color:#FDE68A;font-size:22px;z-index:25;">⚠ ${esc(scene.data.caveat)}</div>`
    : '';

  const topRightBadge = scene.illustrative_label || badgeLayer?.text || '';
  const bgKind = scene.background?.kind || sp.tex || 'none';
  const texCss =
    bgKind === 'grid'
      ? 'background-image:linear-gradient(to right,rgba(148,163,184,0.08) 1px,transparent 1px),linear-gradient(to bottom,rgba(148,163,184,0.08) 1px,transparent 1px);background-size:48px 48px;'
      : bgKind === 'paper'
      ? 'background-image:radial-gradient(rgba(24,24,27,0.08) 1px,transparent 1px);background-size:22px 22px;'
      : bgKind === 'blueprint'
      ? 'background-image:linear-gradient(to right,rgba(56,189,248,0.14) 1px,transparent 1px),linear-gradient(to bottom,rgba(56,189,248,0.14) 1px,transparent 1px);background-size:44px 44px;'
      : bgKind === 'chalk'
      ? 'background-image:radial-gradient(rgba(255,255,255,0.06) 1px,transparent 1px);background-size:16px 16px;'
      : '';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
  <title>${esc(episode.id || 'episode')} — ${esc(scene.id)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700;800&family=JetBrains+Mono:wght@500;700;800&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${width}px; height: ${height}px; overflow: hidden; background: ${sp.bg}; color: ${sp.text}; font-family: 'Plus Jakarta Sans', 'DM Sans', system-ui, sans-serif; }
  .stage { position: relative; width: ${width}px; height: ${height}px; overflow: hidden; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: ${isVertical ? '110px 56px 290px' : '92px 110px 180px'}; }
  .tex { position: absolute; inset: 0; pointer-events: none; z-index: 1; ${texCss} }
  .scrim { position: absolute; inset: 0; z-index: 2; background: ${sp.mode === 'light' ? 'rgba(250,246,238,0.68)' : 'linear-gradient(180deg, rgba(11,14,20,0.45), rgba(11,14,20,0.78))'}; }
  .top { position: absolute; top: 38px; left: ${isVertical ? 48 : 80}px; right: ${isVertical ? 48 : 80}px; display: flex; justify-content: space-between; align-items: center; z-index: 30; }
  .cap { position: absolute; left: 48px; right: 48px; bottom: ${isVertical ? 140 : 48}px; display: flex; justify-content: center; z-index: 35; }
  .cap-box { background: ${sp.capBg}; padding: 14px 28px; border-radius: 14px; font-size: ${isVertical ? 40 : 38}px; font-weight: 800; text-align: center; max-width: 92%; }
</style>
</head>
<body>
  <div class="stage clip" id="root" data-composition-id="${compId}" data-start="0" data-duration="${duration.toFixed(3)}" data-width="${width}" data-height="${height}" data-track-index="1">
    <div class="tex"></div>
    ${bgTag}
    ${bgTag ? '<div class="scrim"></div>' : ''}
    <div class="top">
      <div style="font-family:JetBrains Mono,monospace;font-size:22px;font-weight:700;color:${sp.accent};text-transform:uppercase;letter-spacing:0.14em;">${esc(scene.chapter || '')}</div>
      ${topRightBadge ? `<div class="tp-anim-pop" data-start="0.2" style="padding:6px 16px;border-radius:8px;background:${sp.capBg};border:1px solid ${sp.border};color:#FDE047;font-size:18px;font-weight:700;text-transform:uppercase;">${esc(topRightBadge)}</div>` : ''}
    </div>
    <div id="mainStageContent" style="position:relative;z-index:10;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;will-change:transform,opacity;">
      ${bodyInner}
    </div>
    ${footageOverlayHtml}
    ${hasCharacterCanvas ? `<canvas id="stickerOverlay" width="${width}" height="${height}" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:22;"></canvas>` : ''}
    ${renderAnnotationsSvg(scene.annotations, sp, words, duration, isVertical)}
    ${caveatHtml}
    <div class="cap"><div class="cap-box" id="capBox"></div></div>
  </div>
  <script>
${stickerEngineCode}
  </script>
  <script>
    const DURATION = ${duration.toFixed(3)};
    const CHUNKS = ${JSON.stringify(chunks)};
    const CAP_ACTIVE = ${JSON.stringify(sp.capAct)};
    const TRANSITION = ${JSON.stringify(scene.transition_in || 'fade')};
    const CAMERA_MOTION = ${JSON.stringify(scene.camera_motion || 'static')};
    const STICKMAN_POSE = ${JSON.stringify(stickmanPose)};
    const STICKMAN_LABEL = ${JSON.stringify(stickmanLayer?.text || '')};
    const STICKER_ICON = ${JSON.stringify(stickerIcon)};
    const STICKER_STYLE = ${JSON.stringify({ accent: sp.accent, accent2: sp.accent2, text: sp.text, surface: sp.surface, mode: sp.mode })};
    const IS_VERTICAL = ${JSON.stringify(isVertical)};
    const SCENE_NARRATION = ${JSON.stringify(scene.narration || '')};

    window.SCENES = [{ id: ${JSON.stringify(scene.id)}, narasi: SCENE_NARRATION, duration: DURATION }];
    window.TOTAL = DURATION;
    window.setTimeline = function (durs) {
      if (Array.isArray(durs) && Number(durs[0])) window.TOTAL = Number(durs[0]);
      return window.TOTAL;
    };

    function clamp01(v) { return Math.max(0, Math.min(1, Number(v) || 0)); }
    function easeOutCubic(t) { const x = clamp01(t); return 1 - Math.pow(1 - x, 3); }
    function easeOutBack(t) { const x = clamp01(t) - 1; return 1 + 2.75 * x * x * x + 1.75 * x * x; }
    function fmtNumJs(n, dec) {
      const val = Number(n) || 0;
      if (Math.abs(val) >= 1e9) return (val / 1e9).toFixed(1) + 'B';
      if (Math.abs(val) >= 1e6) return (val / 1e6).toFixed(1) + 'M';
      return val.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    }

    let _curTime = 0;
    function renderAt(t) {
      const clamped = Math.max(0, Math.min(DURATION, Number(t) || 0));
      _curTime = clamped;
      const p = DURATION > 0 ? clamped / DURATION : 0;

      // Transition envelope on #mainStageContent
      const main = document.getElementById('mainStageContent');
      if (main) {
        const tp = easeOutCubic(clamp01(clamped / 0.36));
        if (TRANSITION === 'slide') {
          main.style.opacity = tp.toFixed(3);
          main.style.transform = 'translateY(' + ((1 - tp) * 32).toFixed(1) + 'px)';
        } else if (TRANSITION === 'zoom') {
          main.style.opacity = tp.toFixed(3);
          main.style.transform = 'scale(' + (0.9 + tp * 0.1).toFixed(4) + ')';
        } else if (TRANSITION === 'wipe') {
          main.style.opacity = '1';
          main.style.clipPath = 'inset(0 ' + ((1 - tp) * 100).toFixed(1) + '% 0 0)';
        } else if (TRANSITION === 'fade') {
          main.style.opacity = (0.15 + tp * 0.85).toFixed(3);
          main.style.transform = 'translateY(' + ((1 - tp) * 12).toFixed(1) + 'px)';
        } else {
          main.style.opacity = '1';
          main.style.transform = 'none';
        }
      }

      // Camera Ken Burns / Pan + Video deterministic seek
      document.querySelectorAll('#bgMedia, .tp-footage-video').forEach(function (bg) {
        if (bg.tagName === 'VIDEO') {
          try {
            if (!bg.paused) bg.pause();
            const vd = bg.duration;
            if (vd && Number.isFinite(vd) && vd > 0.1) {
              const targetT = clamped % Math.max(0.1, vd - 0.04);
              if (Math.abs((bg.currentTime || 0) - targetT) > 0.015) bg.currentTime = targetT;
            }
          } catch (e) {}
        }
        if (bg.id === 'bgMedia') {
          if (CAMERA_MOTION === 'ken_burns_out') {
            bg.style.transform = 'scale(' + (1.09 - 0.09 * p).toFixed(4) + ')';
          } else if (CAMERA_MOTION === 'pan_left') {
            bg.style.transform = 'scale(1.1) translateX(' + ((0.5 - p) * 4).toFixed(2) + '%)';
          } else if (CAMERA_MOTION === 'pan_right') {
            bg.style.transform = 'scale(1.1) translateX(' + ((p - 0.5) * 4).toFixed(2) + '%)';
          } else {
            bg.style.transform = 'scale(' + (1 + 0.08 * p).toFixed(4) + ')';
          }
        }
      });

      // Staggered cards / elements
      document.querySelectorAll('.tp-anim-up').forEach(function (el) {
        const st = parseFloat(el.getAttribute('data-start') || '0');
        const ep = easeOutCubic((clamped - st) / 0.42);
        el.style.opacity = clamp01(ep * 1.4).toFixed(3);
        el.style.transform = 'translateY(' + ((1 - ep) * 28).toFixed(1) + 'px)';
      });
      document.querySelectorAll('.tp-anim-pop').forEach(function (el) {
        const st = parseFloat(el.getAttribute('data-start') || '0');
        const raw = clamp01((clamped - st) / 0.42);
        const sc = raw <= 0 ? 0.01 : easeOutBack(raw);
        el.style.opacity = clamp01(raw * 2.5).toFixed(3);
        el.style.transform = 'scale(' + sc.toFixed(3) + ')';
      });
      document.querySelectorAll('.tp-anim-fade').forEach(function (el) {
        const st = parseFloat(el.getAttribute('data-start') || '0');
        el.style.opacity = clamp01((clamped - st) / 0.45).toFixed(3);
      });

      // Animated bars
      document.querySelectorAll('.tp-bar-fill').forEach(function (el) {
        const st = parseFloat(el.getAttribute('data-start') || '0');
        const target = parseFloat(el.getAttribute('data-target') || '100');
        const bp = easeOutCubic((clamped - st) / 0.85);
        el.style.width = (target * bp).toFixed(2) + '%';
      });

      // Animated counters
      document.querySelectorAll('.tp-counter').forEach(function (el) {
        const st = parseFloat(el.getAttribute('data-start') || '0');
        const target = parseFloat(el.getAttribute('data-target') || '0');
        const dec = parseInt(el.getAttribute('data-decimals') || '0', 10);
        const pre = el.getAttribute('data-prefix') || '';
        const suf = el.getAttribute('data-suffix') || '';
        const cp = easeOutCubic((clamped - st) / 0.9);
        el.textContent = pre + fmtNumJs(target * cp, dec) + suf;
      });

      // Animated donut wedges
      document.querySelectorAll('.tp-donut-seg').forEach(function (el) {
        const st = parseFloat(el.getAttribute('data-start') || '0');
        const dash = parseFloat(el.getAttribute('data-dash') || '0');
        const circ = parseFloat(el.getAttribute('data-circ') || '628');
        const dp = easeOutCubic((clamped - st) / 0.75);
        el.setAttribute('stroke-dasharray', (dash * dp).toFixed(1) + ' ' + circ.toFixed(1));
      });

      // Animated election hemicycle seat dots
      document.querySelectorAll('.tp-seat-dot').forEach(function (el) {
        const st = parseFloat(el.getAttribute('data-start') || '0');
        const dp = clamp01((clamped - st) / 0.25);
        el.setAttribute('opacity', dp.toFixed(3));
      });

      // Map pins spring pop + pulse
      document.querySelectorAll('.tp-map-pin').forEach(function (el) {
        const st = parseFloat(el.getAttribute('data-start') || '0');
        const px = el.getAttribute('data-x') || '0';
        const py = el.getAttribute('data-y') || '0';
        const raw = clamp01((clamped - st) / 0.4);
        const sc = raw <= 0 ? 0 : easeOutBack(raw);
        el.setAttribute('transform', 'translate(' + px + ', ' + py + ') scale(' + sc.toFixed(3) + ')');
        const ring = el.querySelector('.tp-pin-pulse');
        if (ring && raw > 0) {
          const pulse = 10 + ((clamped * 16) % 14);
          ring.setAttribute('r', pulse.toFixed(1));
          ring.setAttribute('opacity', Math.max(0.1, 0.85 - ((pulse - 10) / 14) * 0.75).toFixed(2));
        }
      });

      // Animated SVG stroke-dashoffset draws (arcs, line charts, ink annotations)
      document.querySelectorAll('.tp-draw-stroke').forEach(function (el) {
        const st = parseFloat(el.getAttribute('data-start') || '0');
        const len = parseFloat(el.getAttribute('data-len') || '300');
        const dp = easeOutCubic((clamped - st) / 0.55);
        el.setAttribute('stroke-dashoffset', (len * (1 - dp)).toFixed(1));
      });

      // Expressive Sticker + Character Canvas overlay
      const stickerCanvas = document.getElementById('stickerOverlay');
      if (stickerCanvas && window.TechPulseStickers) {
        const ctx = stickerCanvas.getContext('2d');
        const cw = stickerCanvas.width;
        const ch = stickerCanvas.height;
        ctx.clearRect(0, 0, cw, ch);
        window.TechPulseStickers.drawAmbientParticles(ctx, cw, ch, clamped, STICKER_STYLE.accent, STICKER_STYLE.accent2);

        const activeSpeaking = clamped > 0.08 && clamped < DURATION - 0.35;
        if (STICKER_ICON) {
          window.TechPulseStickers.drawVectorSticker(
            ctx,
            STICKER_ICON,
            IS_VERTICAL ? cw - 150 : cw - 170,
            IS_VERTICAL ? 330 : 230,
            IS_VERTICAL ? 165 : 148,
            clamped,
            { accent: STICKER_STYLE.accent, accent2: STICKER_STYLE.accent2, plateBg: STICKER_STYLE.surface, angle: 6 }
          );
        }
        if (STICKMAN_POSE) {
          window.TechPulseStickers.drawCharacterSticker(
            ctx,
            IS_VERTICAL ? cw * 0.8 : cw * 0.84,
            IS_VERTICAL ? ch - 460 : ch * 0.56,
            IS_VERTICAL ? 1.25 : 1.32,
            clamped,
            {
              pose: STICKMAN_POSE,
              label: STICKMAN_LABEL,
              speaking: activeSpeaking,
              ink: STICKER_STYLE.text,
              faceFill: STICKER_STYLE.surface,
              accent: STICKER_STYLE.accent,
              accent2: STICKER_STYLE.accent2,
            }
          );
        }
      }

      // Active word-synced captions
      const box = document.getElementById('capBox');
      if (!CHUNKS.length) { box.style.display = 'none'; return; }
      let ch = CHUNKS[CHUNKS.length - 1];
      for (const c of CHUNKS) { if (clamped <= c.end) { ch = c; break; } }
      let activeIdx = ch.words[ch.words.length - 1].index;
      for (const w of ch.words) { if (clamped <= w.end) { activeIdx = w.index; break; } }
      box.innerHTML = ch.words.map((w) => '<span style="margin:0 6px;color:' + (w.index === activeIdx ? CAP_ACTIVE : '#F8FAFC') + '">' + w.word.replace(/</g,'&lt;') + '</span>').join('');
    }

    window.seek = renderAt;
    window.__renderAt = renderAt;
    window.__waitFrameReady = async function () {
      const vids = Array.from(document.querySelectorAll('video'));
      if (!vids.length) return true;
      await Promise.all(vids.map((v) => !v.seeking ? Promise.resolve() : new Promise((res) => { const t = setTimeout(res, 200); v.addEventListener('seeked', () => { clearTimeout(t); res(); }, { once: true }); })));
      return true;
    };

    renderAt(0);
    window.__timelines = window.__timelines || {};
    window.__timelines['${compId}'] = {
      seek: renderAt,
      time: function (t) { if (typeof t === 'number') renderAt(t); return _curTime; },
      progress: function (p) { if (typeof p === 'number') renderAt(p * DURATION); return DURATION > 0 ? _curTime / DURATION : 0; },
      duration: function () { return DURATION; },
      totalDuration: function () { return DURATION; },
      paused: function () { return true; }
    };
  </script>
</body>
</html>`;

  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'index.html');
  fs.writeFileSync(outPath, html, 'utf-8');
  return outPath;
}
