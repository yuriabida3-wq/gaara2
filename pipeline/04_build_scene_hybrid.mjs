/**
 * TechPulse Studio — Unified Hybrid Scene Compiler (zero clunky 3D wireframes)
 * Generates self-contained HyperFrames HTML mirroring src/components/hybrid/HybridStage.tsx.
 */
import fs from 'fs';
import path from 'path';

const STYLE_PACKS = {
  editorial_news: { bg: '#0E131D', surface: '#161E2E', alt: '#1E293B', border: 'rgba(241,245,249,0.14)', text: '#F8FAFC', muted: '#94A3B8', accent: '#F59E0B', accent2: '#38BDF8', danger: '#F43F5E', capBg: 'rgba(11,14,20,0.88)', capAct: '#FBBF24', mode: 'dark' },
  clean_doc: { bg: '#0B1018', surface: '#121A26', alt: '#1A2436', border: 'rgba(226,232,240,0.12)', text: '#F1F5F9', muted: '#94A3B8', accent: '#38BDF8', accent2: '#2DD4BF', danger: '#FB7185', capBg: 'rgba(8,12,20,0.86)', capAct: '#38BDF8', mode: 'dark' },
  paper_sketch: { bg: '#FAF6EE', surface: '#FFFFFF', alt: '#F0E9DB', border: 'rgba(24,24,27,0.18)', text: '#18181B', muted: '#52525B', accent: '#E11D48', accent2: '#0284C7', danger: '#DC2626', capBg: 'rgba(24,24,27,0.90)', capAct: '#FDE047', mode: 'light' },
  chalkboard: { bg: '#14201C', surface: '#1B2B26', alt: '#243831', border: 'rgba(248,250,252,0.18)', text: '#F5F5F0', muted: '#B4C6BF', accent: '#FBBF24', accent2: '#FB7185', danger: '#F87171', capBg: 'rgba(13,21,18,0.90)', capAct: '#FBBF24', mode: 'dark' },
  minimal_editorial: { bg: '#F4F5F7', surface: '#FFFFFF', alt: '#E5E7EB', border: 'rgba(15,23,42,0.14)', text: '#0F172A', muted: '#475569', accent: '#2563EB', accent2: '#EA580C', danger: '#DC2626', capBg: 'rgba(15,23,42,0.92)', capAct: '#93C5FD', mode: 'light' },
  blueprint: { bg: '#08182E', surface: '#0E2442', alt: '#163259', border: 'rgba(125,211,252,0.25)', text: '#F0F9FF', muted: '#93C5FD', accent: '#38BDF8', accent2: '#FDE047', danger: '#FB7185', capBg: 'rgba(5,14,28,0.90)', capAct: '#FDE047', mode: 'dark' },
};

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildCaptions(text, duration, isVertical, timingEntry) {
  const words = [];
  if (Array.isArray(timingEntry?.words) && timingEntry.words.length > 0) {
    const base = Number(timingEntry.start || 0);
    timingEntry.words.forEach((w, i) => {
      words.push({ word: w.word, start: Math.max(0, Number(w.start) - base), end: Math.max(0.05, Number(w.end) - base), index: i });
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
  return chunks;
}

function renderChartSvg(chart, sp) {
  const items = Array.isArray(chart?.items) ? chart.items : [];
  if (!items.length) return '';
  const maxVal = items.reduce((m, it) => Math.max(m, Math.abs(it.max_value || it.value || 1)), 0) || 100;

  if (chart.kind === 'seat') {
    const total = chart.total_seats || items.reduce((s, x) => s + Math.max(0, x.value), 0) || 100;
    const maj = chart.majority_mark || Math.floor(total / 2) + 1;
    const nDots = Math.min(total, 140);
    const ratio = nDots / total;
    const colors = [sp.accent, sp.accent2, '#10B981', '#F43F5E', '#A78BFA'];
    const pool = [];
    items.forEach((it, idx) => {
      const c = it.color || colors[idx % colors.length];
      const cnt = Math.max(1, Math.round(it.value * ratio));
      for (let k = 0; k < cnt && pool.length < nDots; k++) pool.push(c);
    });
    while (pool.length < nDots) pool.push(sp.alt);
    let dots = '';
    let di = 0;
    for (let r = 0; r < 5; r++) {
      const rad = 110 + r * 36;
      const cnt = Math.round((nDots / 5) * (0.7 + r * 0.14));
      for (let j = 0; j < cnt && di < nDots; j++) {
        const ang = Math.PI - (j / Math.max(1, cnt - 1)) * Math.PI;
        const x = (460 + Math.cos(ang) * rad).toFixed(1);
        const y = (340 - Math.sin(ang) * rad).toFixed(1);
        dots += `<circle cx="${x}" cy="${y}" r="10" fill="${pool[di++]}" />`;
      }
    }
    const legend = items
      .map((it, idx) => `<div style="display:flex;align-items:center;gap:10px;font-size:24px;"><span style="width:18px;height:18px;background:${it.color || colors[idx % colors.length]};border-radius:4px;display:inline-block;"></span><span>${esc(it.label)}</span><strong style="font-family:JetBrains Mono,monospace;color:${it.color || colors[idx % colors.length]}">${esc(it.value)}</strong></div>`)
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

  // Bar / VS / fallback chart
  const rows = items
    .map((it) => {
      const pct = Math.max(4, Math.min(100, (Math.abs(it.value) / maxVal) * 100));
      const c = it.highlight ? sp.accent : sp.accent2;
      return `<div style="margin-bottom:22px;">
        <div style="display:flex;justify-content:space-between;font-size:28px;font-weight:700;margin-bottom:8px;">
          <span>${esc(it.label)}</span>
          <span style="font-family:JetBrains Mono,monospace;color:${c};">${esc(chart.prefix || '')}${Number(it.value).toLocaleString()}${esc(it.unit || chart.unit || '')}</span>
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

function renderAnnotationsSvg(annotations, sp) {
  if (!Array.isArray(annotations) || !annotations.length) return '';
  const els = annotations
    .map((a) => {
      const cx = (Number(a.x ?? 50) / 100) * 1280;
      const cy = (Number(a.y ?? 50) / 100) * 720;
      const bw = (Number(a.w ?? 28) / 100) * 1280;
      const bh = (Number(a.h ?? 18) / 100) * 720;
      const col = a.color || sp.accent;
      let shape = '';
      if (a.shape === 'underline') shape = `<line x1="${cx - bw / 2}" y1="${cy}" x2="${cx + bw / 2}" y2="${cy + 3}" stroke="${col}" stroke-width="7" stroke-linecap="round"/>`;
      else if (a.shape === 'box') shape = `<rect x="${cx - bw / 2}" y="${cy - bh / 2}" width="${bw}" height="${bh}" rx="6" fill="none" stroke="${col}" stroke-width="5"/>`;
      else if (a.shape === 'cross') shape = `<line x1="${cx - bw / 2}" y1="${cy - bh / 2}" x2="${cx + bw / 2}" y2="${cy + bh / 2}" stroke="${sp.danger}" stroke-width="9"/><line x1="${cx + bw / 2}" y1="${cy - bh / 2}" x2="${cx - bw / 2}" y2="${cy + bh / 2}" stroke="${sp.danger}" stroke-width="9"/>`;
      else shape = `<ellipse cx="${cx}" cy="${cy}" rx="${bw / 2}" ry="${bh / 2}" fill="none" stroke="${col}" stroke-width="5"/>`;
      const lbl = a.label
        ? `<rect x="${cx - 90}" y="${Math.max(12, cy - bh / 2 - 42)}" width="180" height="32" rx="6" fill="${col}"/><text x="${cx}" y="${Math.max(12, cy - bh / 2 - 20)}" text-anchor="middle" fill="#0B0E14" font-size="18" font-weight="800">${esc(a.label)}</text>`
        : '';
      return `<g opacity="0.95">${shape}${lbl}</g>`;
    })
    .join('');
  return `<svg viewBox="0 0 1280 720" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:20;">${els}</svg>`;
}

export function buildHybridSceneHtml({ episode, scene, timingEntry, width, height, duration, isVertical, assetsDir, outDir }) {
  const sp = STYLE_PACKS[episode.style_pack] || STYLE_PACKS.editorial_news;
  const chunks = buildCaptions(scene.narration, duration, isVertical, timingEntry);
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
              bgTag = `<video src="${esc(entry.local_file)}" muted loop playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.46;"></video>`;
            } else {
              bgTag = `<img src="${esc(entry.local_file)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.42;" />`;
            }
          }
        }
      } catch {
        // ignore manifest parse issue
      }
    }
  }

  let bodyInner = '';
  if (scene.chart_spec) {
    bodyInner = renderChartSvg(scene.chart_spec, sp);
  } else if (scene.flow_spec) {
    bodyInner = renderFlowHtml(scene.flow_spec, sp, isVertical);
  } else if (scene.map_spec) {
    const pins = (scene.map_spec.pins || []).map((p) => `<span style="padding:10px 18px;border-radius:10px;background:${sp.surface};border:1px solid ${sp.accent};font-size:26px;font-weight:700;">${esc(p.label || p.name)}</span>`).join('');
    bodyInner = `<div style="background:${sp.surface};border:1px solid ${sp.border};border-radius:22px;padding:48px;width:100%;text-align:center;">
      <div style="font-size:24px;font-family:JetBrains Mono,monospace;color:${sp.accent};text-transform:uppercase;letter-spacing:0.12em;">MAP FOCUS · ${esc(scene.map_spec.region)}</div>
      <div style="font-size:52px;font-weight:800;margin:18px 0 28px;">${esc(scene.map_spec.title || scene.data?.headline)}</div>
      <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:14px;">${pins}</div>
    </div>`;
  } else {
    bodyInner = `<div style="text-align:center;max-width:85%;">
      <div style="font-size:${isVertical ? 76 : 92}px;font-weight:800;line-height:1.06;color:${sp.text};">${esc(scene.data?.headline || scene.id)}</div>
      ${scene.data?.subline ? `<div style="font-size:${isVertical ? 34 : 38}px;color:${sp.muted};margin-top:24px;">${esc(scene.data.subline)}</div>` : ''}
    </div>`;
  }

  const caveatHtml = scene.data?.caveat
    ? `<div style="position:absolute;bottom:${isVertical ? 260 : 128}px;left:${isVertical ? 48 : 96}px;right:${isVertical ? 48 : 96}px;padding:14px 22px;border-radius:12px;background:${sp.capBg};border:1px solid ${sp.border};color:#FDE68A;font-size:${isVertical ? 22 : 22}px;z-index:25;">⚠ ${esc(scene.data.caveat)}</div>`
    : '';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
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
  <div class="stage" id="root" data-composition-id="${compId}" data-duration="${duration.toFixed(3)}">
    ${bgTag}
    ${bgTag ? '<div class="scrim"></div>' : ''}
    <div class="top">
      <div style="font-family:JetBrains Mono,monospace;font-size:22px;font-weight:700;color:${sp.accent};text-transform:uppercase;letter-spacing:0.14em;">${esc(scene.chapter || '')}</div>
      ${scene.illustrative_label ? `<div style="padding:6px 16px;border-radius:8px;background:${sp.capBg};border:1px solid ${sp.border};color:#FDE047;font-size:18px;font-weight:700;text-transform:uppercase;">${esc(scene.illustrative_label)}</div>` : ''}
    </div>
    <div style="position:relative;z-index:10;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;">
      ${bodyInner}
    </div>
    ${renderAnnotationsSvg(scene.annotations, sp)}
    ${caveatHtml}
    <div class="cap"><div class="cap-box" id="capBox"></div></div>
  </div>
  <script>
    const CHUNKS = ${JSON.stringify(chunks)};
    const CAP_TEXT = ${JSON.stringify(sp.text)};
    const CAP_ACTIVE = ${JSON.stringify(sp.capAct)};
    function renderAt(t) {
      const box = document.getElementById('capBox');
      if (!CHUNKS.length) { box.style.display = 'none'; return; }
      let ch = CHUNKS[CHUNKS.length - 1];
      for (const c of CHUNKS) { if (t <= c.end) { ch = c; break; } }
      let activeIdx = ch.words[ch.words.length - 1].index;
      for (const w of ch.words) { if (t <= w.end) { activeIdx = w.index; break; } }
      box.innerHTML = ch.words.map((w) => '<span style="margin:0 6px;color:' + (w.index === activeIdx ? CAP_ACTIVE : '#F8FAFC') + '">' + w.word.replace(/</g,'&lt;') + '</span>').join('');
    }
    renderAt(0);
    window.__renderAt = renderAt;
    window.__timelines = window.__timelines || {};
    window.__timelines['${compId}'] = { seek: renderAt, time: function(t) { renderAt(t); }, duration: function() { return ${duration.toFixed(3)}; } };
  </script>
</body>
</html>`;

  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'index.html');
  fs.writeFileSync(outPath, html, 'utf-8');
  return outPath;
}
