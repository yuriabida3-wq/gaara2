/**
 * TechPulse Studio — Unified Hybrid Scene Compiler (zero clunky 3D wireframes)
 * Generates self-contained HyperFrames HTML with full parity to HybridStage.tsx:
 * - Offline Natural Earth vector maps (from pipeline/assets/map_paths.json, zero npm deps)
 * - All 8 chart types: bar, bar_race, seat, donut, line, vs, counter, split
 * - Flow diagrams, timelines, headline cutouts, quote cards, big stats, stickman vectors
 * - Deterministic SVG sketch annotations timed to `at_word`
 * - Locked/matched background photos & looping videos with Ken Burns & deterministic seek
 * - Exact word-synced broadcast captions across all 6 Style Packs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAP_PATHS_FILE = path.join(__dirname, 'assets', 'map_paths.json');
let MAP_CACHE = null;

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

const STYLE_PACKS = {
  editorial_news: { bg: '#0E131D', surface: '#161E2E', alt: '#1E293B', border: 'rgba(241,245,249,0.14)', text: '#F8FAFC', muted: '#94A3B8', accent: '#F59E0B', accent2: '#38BDF8', danger: '#F43F5E', capBg: 'rgba(11,14,20,0.88)', capAct: '#FBBF24', mapLand: '#1E293B', mapStroke: '#475569', mode: 'dark' },
  clean_doc: { bg: '#0B1018', surface: '#121A26', alt: '#1A2436', border: 'rgba(226,232,240,0.12)', text: '#F1F5F9', muted: '#94A3B8', accent: '#38BDF8', accent2: '#2DD4BF', danger: '#FB7185', capBg: 'rgba(8,12,20,0.86)', capAct: '#38BDF8', mapLand: '#1A2436', mapStroke: '#384B66', mode: 'dark' },
  paper_sketch: { bg: '#FAF6EE', surface: '#FFFFFF', alt: '#F0E9DB', border: 'rgba(24,24,27,0.18)', text: '#18181B', muted: '#52525B', accent: '#E11D48', accent2: '#0284C7', danger: '#DC2626', capBg: 'rgba(24,24,27,0.90)', capAct: '#FDE047', mapLand: '#E5DEC9', mapStroke: '#78716C', mode: 'light' },
  chalkboard: { bg: '#14201C', surface: '#1B2B26', alt: '#243831', border: 'rgba(248,250,252,0.18)', text: '#F5F5F0', muted: '#B4C6BF', accent: '#FBBF24', accent2: '#FB7185', danger: '#F87171', capBg: 'rgba(13,21,18,0.90)', capAct: '#FBBF24', mapLand: '#21362F', mapStroke: '#6B8B7E', mode: 'dark' },
  minimal_editorial: { bg: '#F4F5F7', surface: '#FFFFFF', alt: '#E5E7EB', border: 'rgba(15,23,42,0.14)', text: '#0F172A', muted: '#475569', accent: '#2563EB', accent2: '#EA580C', danger: '#DC2626', capBg: 'rgba(15,23,42,0.92)', capAct: '#93C5FD', mapLand: '#DDE2EA', mapStroke: '#94A3B8', mode: 'light' },
  blueprint: { bg: '#08182E', surface: '#0E2442', alt: '#163259', border: 'rgba(125,211,252,0.25)', text: '#F0F9FF', muted: '#93C5FD', accent: '#38BDF8', accent2: '#FDE047', danger: '#FB7185', capBg: 'rgba(5,14,28,0.90)', capAct: '#FDE047', mapLand: '#122E52', mapStroke: '#38BDF8', mode: 'dark' },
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
    const total = raw.reduce((s, w) => s + Math.max(2, w.length), 0) || 1;
    let c = 0;
    const speechDur = Math.max(0.5, duration * 0.92);
    raw.forEach((w, i) => {
      const d = (Math.max(2, w.length) / total) * speechDur;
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

// City lookup matching src/lib/catalog.ts so pins specified by city/name without lat/lon still render cleanly.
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

// Mercator projection matching pipeline/assets/map_paths.json
function projectLonLat(lon, lat, center, scale, w, h, isWorld) {
  const rad = Math.PI / 180;
  if (isWorld) {
    // Simple equirectangular/natural approximation aligned with centered world-atlas
    const x = w / 2 + (lon - center[0]) * rad * scale * 0.87;
    const y = h / 2 - (lat - center[1]) * rad * scale * 0.98;
    return [x, y];
  }
  const mercY = (la) => Math.log(Math.tan(Math.PI / 4 + Math.max(-80, Math.min(80, la)) * rad / 2));
  const x = w / 2 + (lon - center[0]) * rad * scale;
  const y = h / 2 - (mercY(lat) - mercY(center[1])) * scale;
  return [x, y];
}

function renderMapHtml(mapSpec, sp) {
  const maps = loadMapPaths();
  const regionKey = mapSpec?.region && maps?.[mapSpec.region] ? mapSpec.region : 'world';
  const regionData = maps?.[regionKey];
  if (!regionData) {
    const pins = (mapSpec.pins || []).map((p) => `<span style="padding:10px 18px;border-radius:10px;background:${sp.surface};border:1px solid ${sp.accent};font-size:26px;font-weight:700;">${esc(p.label || p.name || p.city)}</span>`).join('');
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
    .map((a) => {
      const from = pinPts.find((p) => p.name.toLowerCase() === String(a.from || '').toLowerCase());
      const to = pinPts.find((p) => p.name.toLowerCase() === String(a.to || '').toLowerCase());
      if (!from || !to) return '';
      const mx = (from.x + to.x) / 2;
      const my = (from.y + to.y) / 2 - Math.hypot(to.x - from.x, to.y - from.y) * 0.24;
      return `<path d="M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}" fill="none" stroke="${a.color || sp.accent2}" stroke-width="3" stroke-dasharray="8 6" />`;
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
      return `<g transform="translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})">
        <circle r="12" fill="none" stroke="${sp.accent2}" stroke-width="1.6" opacity="0.55" />
        <circle r="6" fill="${sp.accent}" stroke="${sp.bg}" stroke-width="2" />
        <rect x="${lx}" y="-13" width="${bw}" height="22" rx="4" fill="${sp.bg}" fill-opacity="0.92" stroke="${sp.border}" />
        <text x="${lx + 8}" y="2" fill="${sp.text}" font-size="12" font-weight="700" font-family="DM Sans,sans-serif">${esc(lbl)}</text>
      </g>`;
    })
    .join('');

  return `<div style="position:relative;width:100%;height:620px;border-radius:20px;overflow:hidden;border:1px solid ${sp.border};background:${sp.mode === 'light' ? 'rgba(226,232,240,0.55)' : 'rgba(8,13,22,0.88)'};display:flex;align-items:center;justify-content:center;">
    <svg viewBox="0 0 ${regionData.w} ${regionData.h}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;display:block;">
      ${pathsSvg}
      ${arcsSvg}
      ${pinsSvg}
    </svg>
    ${mapSpec.title ? `<div style="position:absolute;top:16px;left:16px;padding:8px 16px;border-radius:8px;background:${sp.capBg};border:1px solid ${sp.border};font-size:20px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">${esc(mapSpec.title)}</div>` : ''}
  </div>`;
}

function renderChartHtml(chart, sp) {
  const items = Array.isArray(chart?.items) ? chart.items : [];
  if (!items.length) return '';
  const maxVal = items.reduce((m, it) => Math.max(m, Math.abs(it.max_value || it.value || 1)), 0) || 100;

  if (chart.kind === 'counter') {
    const first = items[0];
    return `<div style="text-align:center;padding:48px;">
      ${chart.title ? `<div style="font-size:26px;font-family:JetBrains Mono,monospace;color:${sp.muted};text-transform:uppercase;letter-spacing:0.14em;margin-bottom:16px;">${esc(chart.title)}</div>` : ''}
      <div style="font-size:140px;font-weight:800;line-height:1;font-family:JetBrains Mono,monospace;color:${sp.accent};">${esc(chart.prefix || '')}${fmtNum(first.value, chart.decimals || 0)}${esc(chart.suffix || first.unit || '')}</div>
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
      .map((d, di) => `<circle cx="${d.cx.toFixed(1)}" cy="${d.cy.toFixed(1)}" r="10" fill="${pool[di] || sp.alt}" />`)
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
        const s = `<circle cx="150" cy="150" r="${r}" fill="none" stroke="${c}" stroke-width="34" stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}" transform="rotate(-90 150 150)" />`;
        off += dash;
        return s;
      })
      .join('');
    const legend = items
      .map((it, idx) => {
        const c = it.color || (it.highlight ? sp.accent : PALETTE[idx % PALETTE.length]);
        return `<div style="display:flex;align-items:center;gap:14px;font-size:28px;margin-bottom:14px;"><span style="width:20px;height:20px;border-radius:5px;background:${c};"></span><span>${esc(it.label)}</span><strong style="margin-left:auto;font-family:JetBrains Mono,monospace;color:${c};">${fmtNum(it.value)}${esc(it.unit || chart.unit || '')}</strong></div>`;
      })
      .join('');
    return `<div style="background:${sp.surface};border:1px solid ${sp.border};border-radius:20px;padding:42px;width:100%;display:flex;align-items:center;justify-content:center;gap:56px;">
      <svg viewBox="0 0 300 300" style="width:300px;height:300px;flex-shrink:0;">
        <circle cx="150" cy="150" r="${r}" fill="none" stroke="${sp.alt}" stroke-width="34" />
        ${segs}
        <text x="150" y="156" text-anchor="middle" fill="${sp.text}" font-size="38" font-weight="800" font-family="JetBrains Mono,monospace">${Math.round((items[0].value / total) * 100)}%</text>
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
    const dots = pts
      .map((pt) => `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="8" fill="${sp.accent}" stroke="${sp.surface}" stroke-width="3" /><text x="${pt.x.toFixed(1)}" y="${(pt.y - 16).toFixed(1)}" text-anchor="middle" fill="${sp.text}" font-size="20" font-weight="700" font-family="JetBrains Mono,monospace">${fmtNum(pt.value)}${esc(chart.unit || '')}</text><text x="${pt.x.toFixed(1)}" y="${h - 16}" text-anchor="middle" fill="${sp.muted}" font-size="20">${esc(pt.label)}</text>`)
      .join('');
    return `<div style="background:${sp.surface};border:1px solid ${sp.border};border-radius:20px;padding:38px;width:100%;">
      ${chart.title ? `<div style="font-size:36px;font-weight:800;margin-bottom:18px;">${esc(chart.title)}</div>` : ''}
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;">
        <path d="${area}" fill="${sp.accent}" fill-opacity="0.16" />
        <path d="${d}" fill="none" stroke="${sp.accent}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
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
        return `<div style="background:${sp.surface};border:2px solid ${s.highlight ? sp.accent : sp.border};border-radius:20px;padding:38px;flex:1;display:flex;flex-direction:column;gap:18px;">
          <div style="font-size:20px;text-transform:uppercase;letter-spacing:0.12em;color:${c};font-weight:700;">${s.highlight ? 'Highlighted' : `Option ${i + 1}`}</div>
          <div style="font-size:40px;font-weight:800;color:${sp.text};">${esc(s.label)}</div>
          <div style="font-size:66px;font-weight:800;font-family:JetBrains Mono,monospace;color:${s.highlight ? sp.accent : sp.text};">${esc(chart.prefix || '')}${fmtNum(s.value, dec)}${esc(unitOut)}</div>
          <div style="height:20px;border-radius:10px;background:${sp.alt};overflow:hidden;"><div style="width:${pct.toFixed(1)}%;height:100%;background:${c};border-radius:10px;"></div></div>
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
        return `<div style="width:${pct.toFixed(1)}%;height:100%;background:${c};display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:800;color:#0B0E14;">${pct > 13 ? `${Math.round(pct)}%` : ''}</div>`;
      })
      .join('');
    const legend = items
      .map((it, idx) => {
        const c = it.color || (it.highlight ? sp.accent : PALETTE[idx % PALETTE.length]);
        return `<div style="display:flex;align-items:center;gap:10px;font-size:24px;"><span style="width:18px;height:18px;border-radius:4px;background:${c};"></span><span>${esc(it.label)}</span><strong style="font-family:JetBrains Mono,monospace;color:${c};">${fmtNum(it.value)}</strong></div>`;
      })
      .join('');
    return `<div style="background:${sp.surface};border:1px solid ${sp.border};border-radius:20px;padding:42px;width:100%;">
      ${chart.title ? `<div style="font-size:38px;font-weight:800;margin-bottom:28px;">${esc(chart.title)}</div>` : ''}
      <div style="display:flex;width:100%;height:76px;border-radius:14px;overflow:hidden;border:1px solid ${sp.border};margin-bottom:28px;">${strip}</div>
      <div style="display:flex;flex-wrap:wrap;gap:28px;">${legend}</div>
    </div>`;
  }

  // Default: bar / bar_race
  const rows = items
    .map((it) => {
      const pct = Math.max(4, Math.min(100, (Math.abs(it.value) / maxVal) * 100));
      const c = it.highlight ? sp.accent : sp.accent2;
      return `<div style="margin-bottom:22px;">
        <div style="display:flex;justify-content:space-between;font-size:28px;font-weight:700;margin-bottom:8px;">
          <span>${esc(it.label)}</span>
          <span style="font-family:JetBrains Mono,monospace;color:${c};">${esc(chart.prefix || '')}${fmtNum(it.value, chart.decimals || 0)}${esc(it.unit || chart.unit || '')}</span>
        </div>
        <div style="height:26px;border-radius:8px;background:${sp.alt};overflow:hidden;">
          <div style="width:${pct.toFixed(1)}%;height:100%;background:${c};border-radius:8px;"></div>
        </div>
      </div>`;
    })
    .join('');

  return `<div style="background:${sp.surface};border:1px solid ${sp.border};border-radius:20px;padding:38px;width:100%;">
    ${chart.title ? `<div style="font-size:38px;font-weight:800;margin-bottom:26px;">${esc(chart.title)}</div>` : ''}
    ${rows}
  </div>`;
}

function renderFlowHtml(flow, sp, isVertical) {
  const nodes = Array.isArray(flow?.nodes) ? flow.nodes : [];
  if (!nodes.length) return '';
  const items = nodes
    .map((n, i) => {
      const border = n.highlight ? sp.accent : sp.border;
      const box = `<div style="background:${sp.surface};border:2px solid ${border};border-radius:18px;padding:28px 34px;min-width:210px;text-align:center;">
        <div style="font-size:32px;font-weight:800;color:${sp.text};">${esc(n.label)}</div>
        ${n.sublabel ? `<div style="font-size:20px;color:${sp.muted};margin-top:6px;">${esc(n.sublabel)}</div>` : ''}
      </div>`;
      const arrow = i < nodes.length - 1 ? `<div style="font-size:40px;font-weight:800;color:${sp.accent};padding:0 8px;">${isVertical ? '↓' : '→'}</div>` : '';
      return box + arrow;
    })
    .join('');
  return `<div style="width:100%;display:flex;flex-direction:column;align-items:center;gap:24px;">
    ${flow.title ? `<div style="font-size:26px;font-family:JetBrains Mono,monospace;color:${sp.muted};text-transform:uppercase;letter-spacing:0.12em;">${esc(flow.title)}</div>` : ''}
    <div style="display:flex;flex-direction:${isVertical ? 'column' : 'row'};flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;">${items}</div>
  </div>`;
}

function renderStickmanSvg(pose, sp, label) {
  const arms = {
    neutral: ['M 50 56 L 30 82', 'M 50 56 L 70 82'],
    thinking: ['M 50 56 L 34 74 L 40 42', 'M 50 56 L 72 74'],
    pointing: ['M 50 56 L 32 78', 'M 50 56 L 72 48 L 90 36'],
    running: ['M 50 56 L 28 48', 'M 50 56 L 76 66'],
    celebrating: ['M 50 56 L 26 28', 'M 50 56 L 74 28'],
    shocked: ['M 50 56 L 28 38 L 36 28', 'M 50 56 L 72 38 L 64 28'],
    shrug: ['M 50 56 L 30 48 L 24 62', 'M 50 56 L 70 48 L 76 62'],
  };
  const pair = arms[pose] || arms.pointing;
  return `<div style="display:flex;flex-direction:column;align-items:center;flex-shrink:0;">
    <svg width="210" height="240" viewBox="0 0 100 116" fill="none">
      <circle cx="50" cy="24" r="14" stroke="${sp.text}" stroke-width="4.2" />
      <circle cx="45" cy="22" r="1.8" fill="${sp.text}" />
      <circle cx="55" cy="22" r="1.8" fill="${sp.text}" />
      <path d="M 44 29 Q 50 34 56 29" stroke="${sp.accent}" stroke-width="2.2" stroke-linecap="round" />
      <line x1="50" y1="38" x2="50" y2="78" stroke="${sp.text}" stroke-width="4.2" stroke-linecap="round" />
      <path d="${pair[0]}" stroke="${sp.text}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${pair[1]}" stroke="${sp.accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
      <line x1="50" y1="78" x2="34" y2="108" stroke="${sp.text}" stroke-width="4" stroke-linecap="round" />
      <line x1="50" y1="78" x2="66" y2="108" stroke="${sp.text}" stroke-width="4" stroke-linecap="round" />
    </svg>
    ${label ? `<div style="margin-top:4px;padding:6px 14px;border-radius:8px;background:${sp.accent};color:#0B0E14;font-size:20px;font-weight:800;">${esc(label)}</div>` : ''}
  </div>`;
}

function renderAnnotationsSvg(annotations, sp, words, duration) {
  if (!Array.isArray(annotations) || !annotations.length) return '';
  const els = annotations
    .map((a, idx) => {
      const start = resolveWordStart(words, a.at_word, duration, 0.25);
      const cx = (Number(a.x ?? 50) / 100) * 1280;
      const cy = (Number(a.y ?? 50) / 100) * 720;
      const bw = (Number(a.w ?? 28) / 100) * 1280;
      const bh = (Number(a.h ?? 18) / 100) * 720;
      const col = a.color || sp.accent;
      let shape = '';
      if (a.shape === 'underline') {
        shape = `<line x1="${cx - bw / 2}" y1="${cy}" x2="${cx + bw / 2}" y2="${cy + 3}" stroke="${col}" stroke-width="7" stroke-linecap="round"/>`;
      } else if (a.shape === 'highlight') {
        shape = `<rect x="${cx - bw / 2}" y="${cy - bh / 2}" width="${bw}" height="${bh}" rx="6" fill="${col}" fill-opacity="0.28" />`;
      } else if (a.shape === 'box') {
        shape = `<rect x="${cx - bw / 2}" y="${cy - bh / 2}" width="${bw}" height="${bh}" rx="6" fill="none" stroke="${col}" stroke-width="5"/>`;
      } else if (a.shape === 'arrow') {
        const tx = (Number(a.to_x ?? (a.x ?? 50) + 14) / 100) * 1280;
        const ty = (Number(a.to_y ?? (a.y ?? 50) + 10) / 100) * 720;
        shape = `<line x1="${cx}" y1="${cy}" x2="${tx}" y2="${ty}" stroke="${col}" stroke-width="5" stroke-linecap="round"/>`;
      } else if (a.shape === 'bracket') {
        shape = `<path d="M ${cx - 18} ${cy - bh / 2} L ${cx} ${cy - bh / 2} L ${cx} ${cy + bh / 2} L ${cx - 18} ${cy + bh / 2}" fill="none" stroke="${col}" stroke-width="5"/>`;
      } else if (a.shape === 'cross') {
        shape = `<line x1="${cx - bw / 2}" y1="${cy - bh / 2}" x2="${cx + bw / 2}" y2="${cy + bh / 2}" stroke="${sp.danger}" stroke-width="9"/><line x1="${cx + bw / 2}" y1="${cy - bh / 2}" x2="${cx - bw / 2}" y2="${cy + bh / 2}" stroke="${sp.danger}" stroke-width="9"/>`;
      } else {
        shape = `<ellipse cx="${cx}" cy="${cy}" rx="${bw / 2}" ry="${bh / 2}" fill="none" stroke="${col}" stroke-width="5"/>`;
      }
      const lbl = a.label
        ? `<rect x="${cx - 96}" y="${Math.max(12, cy - bh / 2 - 42)}" width="192" height="32" rx="6" fill="${col}"/><text x="${cx}" y="${Math.max(12, cy - bh / 2 - 20)}" text-anchor="middle" fill="#0B0E14" font-size="18" font-weight="800">${esc(a.label)}</text>`
        : '';
      return `<g class="tp-ann" data-start="${start.toFixed(3)}" id="ann_${idx}" opacity="0">${shape}${lbl}</g>`;
    })
    .join('');
  return `<svg viewBox="0 0 1280 720" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:20;">${els}</svg>`;
}

export function buildHybridSceneHtml({ episode, scene, timingEntry, width, height, duration, isVertical, assetsDir, outDir }) {
  const sp = STYLE_PACKS[episode.style_pack] || STYLE_PACKS.editorial_news;
  const { chunks, words } = buildCaptions(scene.narration, duration, isVertical, timingEntry);
  const compId = `hybrid_${String(scene.id || 'scene').replace(/[^a-zA-Z0-9_]/g, '_')}`;

  // Resolve downloaded/locked asset file inside assetsDir if present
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
            fs.copyFileSync(src, path.join(outDir, entry.local_file));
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

  const layers = Array.isArray(scene.layers) ? scene.layers : [];
  const statLayer = layers.find((l) => l.kind === 'stat');
  const quoteLayer = layers.find((l) => l.kind === 'quote');
  const newsLayer = layers.find((l) => l.kind === 'headline_cut');
  const timelineLayer = layers.find((l) => l.kind === 'timeline');
  const stickmanLayer = layers.find((l) => l.kind === 'stickman');
  const badgeLayer = layers.find((l) => l.kind === 'badge');

  let bodyInner = '';
  if (scene.map_spec) {
    bodyInner = renderMapHtml(scene.map_spec, sp);
  } else if (scene.chart_spec) {
    bodyInner = renderChartHtml(scene.chart_spec, sp);
  } else if (scene.flow_spec) {
    bodyInner = renderFlowHtml(scene.flow_spec, sp, isVertical);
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
          (st) => `<div style="display:flex;align-items:center;gap:28px;background:${sp.surface};border:2px solid ${st.active ? sp.accent : sp.border};border-radius:16px;padding:24px 30px;">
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
    bodyInner = `<div style="width:100%;max-width:1080px;background:#FFFFFF;color:#0F172A;border-radius:20px;padding:48px 54px;border:1px solid rgba(15,23,42,0.16);">
      <div style="font-size:22px;font-weight:800;text-transform:uppercase;letter-spacing:0.12em;color:#64748B;margin-bottom:18px;">${esc(newsLayer?.source_label || scene.data?.publication || 'Primary Report')}</div>
      <div style="font-size:48px;font-weight:800;line-height:1.15;color:#0F172A;">${esc(newsLayer?.text || scene.data?.headline)}</div>
      ${newsLayer?.subtext || scene.data?.excerpt ? `<div style="margin-top:26px;padding:18px 24px;border-radius:10px;background:#FEF3C7;font-size:28px;line-height:1.4;color:#1E293B;">${esc(newsLayer?.subtext || scene.data?.excerpt)}</div>` : ''}
    </div>`;
  } else if (quoteLayer || scene.data?.quote) {
    bodyInner = `<div style="width:100%;max-width:1060px;background:${sp.surface};border:1px solid ${sp.border};border-radius:22px;padding:54px;">
      <div style="font-size:46px;font-weight:800;line-height:1.22;color:${sp.text};">“${esc(quoteLayer?.text || scene.data?.quote)}”</div>
      <div style="margin-top:26px;font-size:24px;font-family:JetBrains Mono,monospace;color:${sp.accent};text-transform:uppercase;letter-spacing:0.1em;">— ${esc(quoteLayer?.source_label || scene.data?.display_name || 'Source')}</div>
    </div>`;
  } else {
    const statBlock = statLayer
      ? `<div style="margin-top:34px;display:inline-flex;align-items:baseline;gap:18px;padding:20px 36px;border-radius:16px;background:${sp.surface};border:2px solid ${sp.accent};">
          <span style="font-family:JetBrains Mono,monospace;font-size:56px;font-weight:800;color:${sp.accent};">${esc(statLayer.prefix || '')}${typeof statLayer.value === 'number' ? fmtNum(statLayer.value) : esc(statLayer.text)}${esc(statLayer.suffix || '')}</span>
          ${statLayer.subtext ? `<span style="font-size:28px;color:${sp.text};">${esc(statLayer.subtext)}</span>` : ''}
        </div>`
      : '';
    bodyInner = `<div style="display:flex;align-items:center;justify-content:center;gap:48px;max-width:92%;">
      ${stickmanLayer ? renderStickmanSvg(stickmanLayer.pose || scene.stickman_pose || 'pointing', sp, stickmanLayer.text) : ''}
      <div style="text-align:${stickmanLayer ? 'left' : 'center'};">
        <div style="font-size:${isVertical ? 76 : 92}px;font-weight:800;line-height:1.06;color:${sp.text};">${esc(scene.data?.headline || scene.id)}</div>
        ${scene.data?.subline ? `<div style="font-size:${isVertical ? 34 : 38}px;color:${sp.muted};margin-top:22px;">${esc(scene.data.subline)}</div>` : ''}
        ${statBlock}
      </div>
    </div>`;
  }

  const caveatHtml = scene.data?.caveat
    ? `<div style="position:absolute;bottom:${isVertical ? 260 : 128}px;left:${isVertical ? 48 : 96}px;right:${isVertical ? 48 : 96}px;padding:14px 22px;border-radius:12px;background:${sp.capBg};border:1px solid ${sp.border};color:#FDE68A;font-size:22px;z-index:25;">⚠ ${esc(scene.data.caveat)}</div>`
    : '';

  const topRightBadge = scene.illustrative_label || badgeLayer?.text || '';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700;800&family=JetBrains+Mono:wght@500;700;800&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${width}px; height: ${height}px; overflow: hidden; background: ${sp.bg}; color: ${sp.text}; font-family: 'Plus Jakarta Sans', 'DM Sans', sans-serif; }
  .stage { position: relative; width: ${width}px; height: ${height}px; overflow: hidden; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: ${isVertical ? '110px 56px 290px' : '92px 110px 180px'}; }
  .scrim { position: absolute; inset: 0; background: ${sp.mode === 'light' ? 'rgba(250,246,238,0.68)' : 'linear-gradient(180deg, rgba(11,14,20,0.45), rgba(11,14,20,0.78))'}; }
  .top { position: absolute; top: 38px; left: ${isVertical ? 48 : 80}px; right: ${isVertical ? 48 : 80}px; display: flex; justify-content: space-between; align-items: center; z-index: 30; }
  .cap { position: absolute; left: 48px; right: 48px; bottom: ${isVertical ? 140 : 48}px; display: flex; justify-content: center; z-index: 35; }
  .cap-box { background: ${sp.capBg}; padding: 14px 28px; border-radius: 14px; font-size: ${isVertical ? 40 : 38}px; font-weight: 800; text-align: center; max-width: 92%; }
</style>
</head>
<body>
  <div class="stage clip" id="root" data-composition-id="${compId}" data-start="0" data-duration="${duration.toFixed(3)}" data-width="${width}" data-height="${height}" data-track-index="1">
    ${bgTag}
    ${bgTag ? '<div class="scrim"></div>' : ''}
    <div class="top">
      <div style="font-family:JetBrains Mono,monospace;font-size:22px;font-weight:700;color:${sp.accent};text-transform:uppercase;letter-spacing:0.14em;">${esc(scene.chapter || '')}</div>
      ${topRightBadge ? `<div style="padding:6px 16px;border-radius:8px;background:${sp.capBg};border:1px solid ${sp.border};color:#FDE047;font-size:18px;font-weight:700;text-transform:uppercase;">${esc(topRightBadge)}</div>` : ''}
    </div>
    <div id="mainStageContent" style="position:relative;z-index:10;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;">
      ${bodyInner}
    </div>
    ${renderAnnotationsSvg(scene.annotations, sp, words, duration)}
    ${caveatHtml}
    <div class="cap"><div class="cap-box" id="capBox"></div></div>
  </div>
  <script>
    const DURATION = ${duration.toFixed(3)};
    const CHUNKS = ${JSON.stringify(chunks)};
    const CAP_ACTIVE = ${JSON.stringify(sp.capAct)};
    function renderAt(t) {
      const clamped = Math.max(0, Math.min(DURATION, Number(t) || 0));
      const p = DURATION > 0 ? clamped / DURATION : 0;
      const bg = document.getElementById('bgMedia');
      if (bg) {
        if (bg.tagName === 'VIDEO') {
          try { if (!bg.paused) bg.pause(); const vd = bg.duration; if (vd && Number.isFinite(vd) && vd > 0.1) bg.currentTime = clamped % Math.max(0.1, vd - 0.04); } catch (e) {}
        }
        bg.style.transform = 'scale(' + (1 + 0.06 * p).toFixed(4) + ')';
      }
      document.querySelectorAll('.tp-ann').forEach(function (el) {
        const st = parseFloat(el.getAttribute('data-start') || '0');
        const vis = Math.max(0, Math.min(1, (clamped - st) / 0.35));
        el.setAttribute('opacity', vis.toFixed(3));
      });
      const box = document.getElementById('capBox');
      if (!CHUNKS.length) { box.style.display = 'none'; return; }
      let ch = CHUNKS[CHUNKS.length - 1];
      for (const c of CHUNKS) { if (clamped <= c.end) { ch = c; break; } }
      let activeIdx = ch.words[ch.words.length - 1].index;
      for (const w of ch.words) { if (clamped <= w.end) { activeIdx = w.index; break; } }
      box.innerHTML = ch.words.map((w) => '<span style="margin:0 6px;color:' + (w.index === activeIdx ? CAP_ACTIVE : '#F8FAFC') + '">' + w.word.replace(/</g,'&lt;') + '</span>').join('');
    }
    renderAt(0);
    window.__renderAt = renderAt;
    window.__timelines = window.__timelines || {};
    if (typeof gsap !== 'undefined' && gsap && typeof gsap.timeline === 'function') {
      let _lastT = -1;
      const _clock = {
        get t() { return _lastT < 0 ? 0 : _lastT; },
        set t(v) {
          const next = Math.max(0, Math.min(DURATION, Number(v) || 0));
          if (Math.abs(next - _lastT) > 0.0001) {
            _lastT = next;
            renderAt(next);
          }
        }
      };
      const tl = gsap.timeline({
        paused: true,
        onUpdate: function () { _clock.t = tl.time(); }
      });
      tl.fromTo(_clock, { t: 0 }, { t: DURATION, duration: DURATION, ease: 'none' }, 0);
      tl.fromTo('#mainStageContent', { opacity: 0.85, y: 14 }, { opacity: 1, y: 0, duration: Math.min(0.45, DURATION * 0.2), ease: 'power3.out' }, 0);
      window.__timelines['${compId}'] = tl;
    } else {
      window.__timelines['${compId}'] = {
        seek: renderAt,
        time: function(t) { if (typeof t === 'number') renderAt(t); return 0; },
        progress: function(p) { if (typeof p === 'number') renderAt(p * DURATION); return 0; },
        duration: function() { return DURATION; },
        totalDuration: function() { return DURATION; },
        paused: function() { return true; }
      };
    }
  </script>
</body>
</html>`;

  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'index.html');
  fs.writeFileSync(outPath, html, 'utf-8');
  return outPath;
}
