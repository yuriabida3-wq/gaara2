import type { AspectRatio, Episode, EpisodeScene } from '../types/episode.ts';
import { getStylePack } from './styles.ts';

function escScriptJson(val: unknown): string {
  return JSON.stringify(val)
    .replace(/<\//g, '<\\/')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function pickSceneStickerIcon(sc: EpisodeScene): string {
  const iconLayer = sc.layers?.find((l) => l.kind === 'icon');
  if (iconLayer?.icon) return iconLayer.icon;
  if (sc.icon && sc.icon !== 'auto' && sc.icon !== 'none') return sc.icon;
  if (sc.type === 'vs_battle') return 'bolt';
  if (sc.type === 'big_stat') return 'coin';
  if (sc.type === 'bench_race') return 'rocket';
  if (sc.type === 'headline_zoom' || sc.type === 'tweet_card') return 'lightbulb';
  if (sc.type === 'evidence_pan') return 'robot';
  return 'star';
}

function shouldShowStickman(ep: Episode, sc: EpisodeScene): boolean {
  if (ep.visual_engine === 'stickman' || ep.visual_engine === 'whiteboard') return true;
  if (sc.stickman_pose) return true;
  return Boolean(sc.layers?.some((l) => l.kind === 'stickman'));
}

function pickStickerPose(sc: EpisodeScene, idx: number): string {
  if (sc.stickman_pose) return sc.stickman_pose;
  const stickLayer = sc.layers?.find((l) => l.kind === 'stickman');
  if (stickLayer?.pose) return stickLayer.pose;
  if (idx === 0) return 'shocked';
  if (sc.type === 'vs_battle') return 'pointing';
  if (sc.type === 'big_stat' || sc.type === 'bench_race') return 'celebrating';
  if (sc.type === 'timeline_node') return 'running';
  return 'thinking';
}

function extractTimelineSteps(sc: EpisodeScene) {
  if (sc.data?.steps?.length) return sc.data.steps;
  const tl = sc.layers?.find((l) => l.kind === 'timeline');
  const raw = tl?.meta?.raw_steps ? String(tl.meta.raw_steps) : '';
  if (!raw) return null;
  return raw
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((part, i, arr) => {
      const [date, ...rest] = part.split(':');
      return {
        date: rest.length ? date.trim() : `Step ${i + 1}`,
        title: rest.length ? rest.join(':').trim() : date.trim(),
        detail: '',
        active: i === arr.length - 1,
      };
    });
}

/**
 * Compiles any TechPulse Studio `Episode` (from StoryScript, Timeline, or JSON)
 * into a standalone, deterministic HTML animation reel supporting `window.SCENES`,
 * `window.setTimeline(durs)`, and `window.seek(t)` for 1:1 Studio iframe playback
 * AND headless Chromium/FFmpeg MP4 export — including animated maps, timelines,
 * charts, flows, ink sketch annotations, Ken Burns media, and sticker characters.
 */
export function compileEpisodeToHtmlReel(ep: Episode, aspect: AspectRatio = '16:9'): string {
  const sp = getStylePack(ep.style_pack);
  const bg = ep.theme?.bg || sp.bg;
  const surface = ep.theme?.surface || sp.surface;
  const text = ep.theme?.text || sp.text;
  const muted = ep.theme?.muted || sp.muted;
  const accent = ep.theme?.accent || sp.accent;
  const accent2 = ep.theme?.accent2 || sp.accent2;
  const W = aspect === '9:16' ? 1080 : 1920;
  const H = aspect === '9:16' ? 1920 : 1080;

  const scenePayloads = (ep.scenes || []).map((sc, idx) => {
    const badgeLayer = sc.layers?.find((l) => l.kind === 'badge');
    const statLayer = sc.layers?.find((l) => l.kind === 'stat');
    const quoteLayer = sc.layers?.find((l) => l.kind === 'quote');
    const cutLayer = sc.layers?.find((l) => l.kind === 'headline_cut');
    const stickLayer = sc.layers?.find((l) => l.kind === 'stickman');
    const steps = extractTimelineSteps(sc);
    const chartItems = sc.chart_spec?.items?.length
      ? sc.chart_spec.items
      : sc.data?.rows?.length
      ? sc.data.rows
      : sc.data?.left && sc.data?.right
      ? [
          {
            label: sc.data.left.name,
            value: sc.data.left.value,
            max_value: sc.data.left.max_value,
            unit: sc.data.left.unit,
            highlight: sc.data.left.winner,
          },
          {
            label: sc.data.right.name,
            value: sc.data.right.value,
            max_value: sc.data.right.max_value,
            unit: sc.data.right.unit,
            highlight: sc.data.right.winner,
          },
        ]
      : null;

    const hasIconSticker =
      Boolean(sc.layers?.some((l) => l.kind === 'icon')) ||
      (Boolean(sc.icon) && sc.icon !== 'none' && sc.icon !== 'auto');

    return {
      id: sc.id,
      type: sc.type,
      dur: Number(sc.duration_sec) || 4.5,
      narration: sc.narration || sc.data?.headline || '',
      voice_style: sc.voice_style || '',
      chapter: sc.chapter || sc.data?.eyebrow || '',
      headline: sc.data?.headline || sc.id,
      subline: sc.data?.subline || sc.visual_cue || '',
      caveat: sc.data?.caveat || '',
      chip: badgeLayer?.text || sc.illustrative_label || (sc.export_short ? 'KEY MOMENT' : ''),
      showStickman: shouldShowStickman(ep, sc),
      pose: pickStickerPose(sc, idx),
      stickmanLabel: stickLayer?.text || '',
      showIconBadge: hasIconSticker || shouldShowStickman(ep, sc),
      icon: pickSceneStickerIcon(sc),
      bgImage:
        sc.locked_media?.kind === 'image' && sc.locked_media?.url
          ? sc.locked_media.url
          : sc.background?.url || sc.hero_media?.url || '',
      cameraMotion: sc.camera_motion || 'ken_burns_in',
      transition: sc.transition_in || 'slide',
      map: sc.map_spec || null,
      timeline: steps,
      annotations: sc.annotations || [],
      stat:
        sc.data?.stat_value !== undefined
          ? {
              value: sc.data.stat_value,
              prefix: sc.data.stat_prefix || '',
              suffix: sc.data.stat_suffix || '',
              label: sc.data.stat_label || '',
            }
          : statLayer?.value !== undefined
          ? {
              value: statLayer.value,
              prefix: statLayer.prefix || '',
              suffix: statLayer.suffix || '',
              label: statLayer.subtext || '',
            }
          : null,
      chart: chartItems
        ? {
            kind: sc.chart_spec?.kind || 'bar',
            title: sc.chart_spec?.title || '',
            items: chartItems,
          }
        : null,
      flow: sc.flow_spec?.nodes?.length ? sc.flow_spec : null,
      quote: quoteLayer?.text || sc.data?.quote || '',
      quoteAuthor: quoteLayer?.source_label || sc.data?.display_name || '',
      newsPub: cutLayer?.source_label || sc.data?.publication || '',
      newsTitle: cutLayer?.text || sc.data?.excerpt || '',
    };
  });

  const config = {
    title: ep.title || 'TechPulse Reel',
    bg,
    surface,
    text,
    muted,
    accent,
    accent2,
    texture: ep.style_pack || 'editorial_news',
    aspect,
    width: W,
    height: H,
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${(ep.title || 'TechPulse Reel').replace(/[<>&]/g, '')}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: ${bg};
      color: ${text};
      font-family: 'Plus Jakarta Sans', 'DM Sans', system-ui, -apple-system, sans-serif;
    }
    canvas#stage { width: 100%; height: 100%; display: block; }
  </style>
</head>
<body>
  <canvas id="stage" width="${W}" height="${H}"></canvas>
  <script>
    window.REEL_CONFIG = ${escScriptJson(config)};
    window.SCENES = ${escScriptJson(scenePayloads)};
    window.VOICE_PROFILE = ${escScriptJson(ep.voice_profile || { engine: 'gemini', voice_id: 'Charon' })};

    (function() {
      const STARTS = {};
      const DURS = {};
      window.TOTAL = 0;

      const CITY_COORDS = {
        'riyadh': [24.7136, 46.6753], 'jeddah': [21.4858, 39.1925], 'mecca': [21.3891, 39.8579],
        'kabul': [34.5553, 69.2075], 'kandahar': [31.6289, 65.7372], 'jalalabad': [34.4341, 70.4477],
        'peshawar': [34.0151, 71.5249], 'abbottabad': [34.1688, 73.2215], 'islamabad': [33.6844, 73.0479],
        'khartoum': [15.5007, 32.5599], 'cairo': [30.0444, 31.2357], 'nairobi': [-1.2864, 36.8172],
        'mombasa': [-4.0435, 39.6682], 'kampala': [0.3476, 32.5825], 'lagos': [6.5244, 3.3792],
        'london': [51.5072, -0.1276], 'paris': [48.8566, 2.3522], 'berlin': [52.52, 13.405],
        'new york': [40.7128, -74.006], 'washington dc': [38.9072, -77.0369], 'austin': [30.2672, -97.7431],
        'silicon valley': [37.3875, -122.0575], 'dubai': [25.2048, 55.2708], 'tokyo': [35.6762, 139.6503],
        'taipei': [25.033, 121.5654], 'shanghai': [31.2304, 121.4737], 'new delhi': [28.6139, 77.209]
      };

      const REGION_BOUNDS = {
        world: { minLon: -140, maxLon: 155, minLat: -52, maxLat: 68 },
        kenya: { minLon: 33.5, maxLon: 42.2, minLat: -5.0, maxLat: 5.5 },
        east_africa: { minLon: 28, maxLon: 52, minLat: -12, maxLat: 18 },
        africa: { minLon: -20, maxLon: 54, minLat: -36, maxLat: 38 },
        middle_east: { minLon: 28, maxLon: 76, minLat: 10, maxLat: 40 },
        usa: { minLon: -126, maxLon: -66, minLat: 24, maxLat: 50 },
        europe: { minLon: -12, maxLon: 36, minLat: 35, maxLat: 64 },
        asia: { minLon: 55, maxLon: 146, minLat: 4, maxLat: 54 }
      };

      const bgCache = new Map();
      window.SCENES.forEach((sc) => {
        if (sc.bgImage) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = sc.bgImage;
          bgCache.set(sc.bgImage, img);
        }
      });

      window.setTimeline = function(durations) {
        let cur = 0;
        window.SCENES.forEach((sc, i) => {
          const d = (Array.isArray(durations) && Number.isFinite(Number(durations[i])))
            ? Number(durations[i])
            : Number(sc.dur || 4.5);
          STARTS[sc.id] = cur;
          DURS[sc.id] = Math.max(0.9, d);
          cur += DURS[sc.id];
        });
        window.TOTAL = cur;
        return cur;
      };
      window.A = id => STARTS[id] || 0;
      window.D = id => DURS[id] || 4.5;

      function clamp01(v) { return Math.max(0, Math.min(1, Number(v) || 0)); }
      function smooth(t) { const x = clamp01(t); return x * x * (3 - 2 * x); }
      function easeOutBack(t, k) {
        const s = k === undefined ? 1.75 : k;
        const x = clamp01(t) - 1;
        return 1 + (s + 1) * x * x * x + s * x * x;
      }

      function wrapLines(ctx, text, maxW, maxLines) {
        const words = String(text || '').split(/\\s+/).filter(Boolean);
        const lines = [];
        let line = '';
        for (const w of words) {
          const test = line ? line + ' ' + w : w;
          if (ctx.measureText(test).width > maxW && line) {
            lines.push(line);
            line = w;
            if (lines.length >= maxLines) break;
          } else {
            line = test;
          }
        }
        if (line && lines.length < maxLines) lines.push(line);
        return lines;
      }

      function resolvePin(p) {
        if (Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon))) {
          return { lat: Number(p.lat), lon: Number(p.lon), label: p.label || p.name || p.city || 'Pin' };
        }
        const raw = String(p.name || p.city || p.label || '').toLowerCase().trim();
        if (CITY_COORDS[raw]) return { lat: CITY_COORDS[raw][0], lon: CITY_COORDS[raw][1], label: p.label || p.name || p.city };
        const hit = Object.entries(CITY_COORDS).find(([k]) => raw.includes(k));
        if (hit) return { lat: hit[1][0], lon: hit[1][1], label: p.label || p.name || p.city };
        return null;
      }

      function drawMapCard(ctx, mapSpec, x, y, w, h, t, cfg) {
        ctx.save();
        ctx.fillStyle = cfg.surface;
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(x, y, w, h, 24); ctx.fill(); ctx.stroke();
        ctx.clip();

        // Subtle radar grid inside map frame
        ctx.strokeStyle = 'rgba(56,189,248,0.12)';
        ctx.lineWidth = 1;
        for (let gx = x; gx < x + w; gx += 48) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke(); }
        for (let gy = y; gy < y + h; gy += 48) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke(); }

        const pins = (mapSpec.pins || []).map(resolvePin).filter(Boolean);
        let bounds = REGION_BOUNDS[mapSpec.region] || REGION_BOUNDS.world;
        if (pins.length >= 2) {
          const lons = pins.map(p => p.lon), lats = pins.map(p => p.lat);
          const padLon = Math.max(8, (Math.max(...lons) - Math.min(...lons)) * 0.42);
          const padLat = Math.max(6, (Math.max(...lats) - Math.min(...lats)) * 0.48);
          bounds = {
            minLon: Math.min(...lons) - padLon,
            maxLon: Math.max(...lons) + padLon,
            minLat: Math.min(...lats) - padLat,
            maxLat: Math.max(...lats) + padLat,
          };
        }

        const proj = (lon, lat) => {
          const nx = (lon - bounds.minLon) / Math.max(1, bounds.maxLon - bounds.minLon);
          const ny = 1 - (lat - bounds.minLat) / Math.max(1, bounds.maxLat - bounds.minLat);
          return [x + 48 + nx * (w - 96), y + 72 + ny * (h - 110)];
        };

        // Stylised vector landmass silhouettes for visual depth
        ctx.fillStyle = 'rgba(148,163,184,0.10)';
        for (let i = 0; i < 6; i++) {
          const bx = x + w * (0.14 + (i * 0.16) % 0.72);
          const by = y + h * (0.28 + ((i * 23) % 45) / 100);
          ctx.beginPath();
          ctx.ellipse(bx, by, w * 0.14, h * 0.12, i * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Map header
        ctx.fillStyle = cfg.accent2;
        ctx.font = '800 20px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('GEOGRAPHIC ROUTE · ' + String(mapSpec.region || 'world').toUpperCase(), x + 28, y + 36);
        if (mapSpec.title) {
          ctx.fillStyle = cfg.text;
          ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(String(mapSpec.title), x + 28, y + 66);
        }

        const projected = pins.map(p => ({ ...p, pt: proj(p.lon, p.lat) }));

        // Animated curved arcs between consecutive pins or explicit arcs
        const arcs = (mapSpec.arcs && mapSpec.arcs.length)
          ? mapSpec.arcs
          : projected.slice(0, -1).map((p, idx) => ({ from: p.label, to: projected[idx + 1].label }));

        arcs.forEach((a, idx) => {
          const p1 = projected.find(p => p.label.toLowerCase().includes(String(a.from || '').toLowerCase())) || projected[idx];
          const p2 = projected.find(p => p.label.toLowerCase().includes(String(a.to || '').toLowerCase())) || projected[idx + 1];
          if (!p1 || !p2) return;
          const prog = smooth((t - 0.25 - idx * 0.35) / 0.75);
          if (prog <= 0.01) return;
          const [x1, y1] = p1.pt, [x2, y2] = p2.pt;
          const cx = (x1 + x2) / 2, cy = Math.min(y1, y2) - Math.hypot(x2 - x1, y2 - y1) * 0.22;
          ctx.strokeStyle = cfg.accent2;
          ctx.lineWidth = 4;
          ctx.setLineDash([10, 8]);
          ctx.beginPath();
          const steps = 28;
          const maxStep = Math.max(1, Math.floor(steps * prog));
          for (let s = 0; s <= maxStep; s++) {
            const u = s / steps;
            const qx = (1 - u) * (1 - u) * x1 + 2 * (1 - u) * u * cx + u * u * x2;
            const qy = (1 - u) * (1 - u) * y1 + 2 * (1 - u) * u * cy + u * u * y2;
            if (s === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        });

        // Animated pins with pulsing radar rings
        projected.forEach((p, idx) => {
          const sc = easeOutBack(clamp01((t - 0.14 - idx * 0.25) / 0.42), 1.8);
          if (sc <= 0.02) return;
          const [px, py] = p.pt;
          const pulseR = 14 + ((t * 18 + idx * 5) % 18);
          ctx.strokeStyle = cfg.accent;
          ctx.globalAlpha = Math.max(0.1, 0.75 - ((pulseR - 14) / 18) * 0.65);
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(px, py, pulseR, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = 1;

          ctx.fillStyle = cfg.accent;
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(px, py, 10 * sc, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

          ctx.font = '800 20px "DM Sans", sans-serif';
          const lblW = ctx.measureText(p.label).width + 20;
          const lx = px + 14 + lblW > x + w - 16 ? px - lblW - 14 : px + 14;
          ctx.fillStyle = 'rgba(11,14,20,0.92)';
          ctx.beginPath(); ctx.roundRect(lx, py - 18, lblW, 34, 8); ctx.fill();
          ctx.fillStyle = cfg.text;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.label, lx + 10, py - 1);
        });

        ctx.restore();
      }

      function drawAnnotations(ctx, anns, W, H, t, cfg) {
        (anns || []).forEach((a, idx) => {
          const p = smooth((t - 0.35 - idx * 0.25) / 0.48);
          if (p <= 0.01) return;
          const ax = (Number(a.x || 50) / 100) * W;
          const ay = (Number(a.y || 50) / 100) * H;
          const aw = (Number(a.w || 22) / 100) * W;
          const ah = (Number(a.h || 14) / 100) * H;
          ctx.save();
          ctx.strokeStyle = a.color || cfg.accent;
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          if (a.shape === 'circle') {
            ctx.beginPath();
            ctx.ellipse(ax, ay, aw / 2, ah / 2, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
            ctx.stroke();
          } else if (a.shape === 'underline') {
            ctx.beginPath();
            ctx.moveTo(ax - aw / 2, ay);
            ctx.lineTo(ax - aw / 2 + aw * p, ay + Math.sin(p * Math.PI) * 3);
            ctx.stroke();
          } else if (a.shape === 'box') {
            ctx.globalAlpha = p;
            ctx.beginPath(); ctx.roundRect(ax - aw / 2, ay - ah / 2, aw, ah, 12); ctx.stroke();
          } else if (a.shape === 'arrow') {
            const tx = ax + aw * p;
            ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(tx, ay); ctx.stroke();
            if (p > 0.7) {
              ctx.beginPath(); ctx.moveTo(tx - 14, ay - 10); ctx.lineTo(tx, ay); ctx.lineTo(tx - 14, ay + 10); ctx.stroke();
            }
          }
          ctx.restore();
        });
      }

      if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
        CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
          const rad = Math.min(Number(Array.isArray(r) ? r[0] : r) || 0, Math.abs(w) / 2, Math.abs(h) / 2);
          this.moveTo(x + rad, y);
          this.arcTo(x + w, y, x + w, y + h, rad);
          this.arcTo(x + w, y + h, x, y + h, rad);
          this.arcTo(x, y + h, x, y, rad);
          this.arcTo(x, y, x + w, y, rad);
          this.closePath();
          return this;
        };
      }
      function fmtStatNum(rawTarget, prog) {
        const num = Number(rawTarget) || 0;
        if (Number.isInteger(num)) return Math.round(num * prog).toLocaleString();
        const frac = (String(num).split('.')[1] || '').length;
        const dec = Math.min(3, Math.max(1, frac));
        return (num * prog).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
      }
      function drawStickerChip(ctx, x, y, text, bg, fg, t, delay, angle) {
        if (!text) return;
        const p = clamp01((t - delay) / 0.42);
        if (p <= 0.01) return;
        const sc = easeOutBack(p, 1.85);
        const bob = Math.sin(t * 2.9 + delay * 5) * 4;
        ctx.save();
        ctx.translate(x, y + bob);
        ctx.rotate(((angle || -2.5) * Math.PI) / 180);
        ctx.scale(sc, sc);
        ctx.font = '800 24px "Plus Jakarta Sans", system-ui, sans-serif';
        const w = Math.max(120, ctx.measureText(text).width + 44);
        const h = 50;
        ctx.shadowColor = 'rgba(0,0,0,0.42)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 7;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath(); ctx.roundRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 18); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 14); ctx.fill();
        ctx.fillStyle = fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 0, 1);
        ctx.restore();
      }

      function drawCharacter(ctx, x, y, scale, pose, t, speaking, cfg) {
        const blink = (t % 3.4) > 3.24;
        const bounce = pose === 'running' ? Math.abs(Math.sin(t * 9)) * -10
          : pose === 'celebrating' ? Math.abs(Math.sin(t * 7)) * -15
          : Math.sin(t * 3.1) * 5;
        ctx.save();
        ctx.translate(x, y + bounce);
        ctx.scale(scale, scale);

        ctx.fillStyle = 'rgba(0,0,0,0.24)';
        ctx.beginPath(); ctx.ellipse(0, 128 - bounce * 0.4, 48, 11, 0, 0, Math.PI * 2); ctx.fill();

        const strokeLimbs = (lw, col) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          if (pose === 'running') {
            const st = Math.sin(t * 9) * 24;
            ctx.moveTo(0, 56); ctx.lineTo(-20 + st, 92); ctx.lineTo(-26 + st, 122);
            ctx.moveTo(0, 56); ctx.lineTo(22 - st, 92); ctx.lineTo(28 - st, 122);
          } else {
            ctx.moveTo(0, 56); ctx.lineTo(-20, 120);
            ctx.moveTo(0, 56); ctx.lineTo(20, 120);
          }
          ctx.moveTo(0, -14); ctx.lineTo(0, 56);
          if (pose === 'celebrating') {
            const wv = Math.sin(t * 10) * 11;
            ctx.moveTo(0, 2); ctx.lineTo(-34, -22); ctx.lineTo(-46, -54 + wv);
            ctx.moveTo(0, 2); ctx.lineTo(34, -22); ctx.lineTo(46, -54 - wv);
          } else if (pose === 'pointing') {
            const p = Math.sin(t * 5) * 5;
            ctx.moveTo(0, 2); ctx.lineTo(-26, 36);
            ctx.moveTo(0, 2); ctx.lineTo(36, -12 + p); ctx.lineTo(68, -24 + p);
          } else if (pose === 'thinking') {
            ctx.moveTo(0, 2); ctx.lineTo(-26, 30); ctx.lineTo(-12, 54);
            ctx.moveTo(0, 2); ctx.lineTo(28, 18); ctx.lineTo(14, -24);
          } else {
            ctx.moveTo(0, 2); ctx.lineTo(-34, -18); ctx.lineTo(-22, -46);
            ctx.moveTo(0, 2); ctx.lineTo(34, -18); ctx.lineTo(22, -46);
          }
          ctx.stroke();
        };
        strokeLimbs(16, cfg.bg);
        strokeLimbs(8.5, cfg.text);

        ctx.strokeStyle = cfg.accent;
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-12, -10); ctx.lineTo(12, -10);
        ctx.moveTo(3, -10); ctx.lineTo(8 + Math.sin(t * 5) * 4, 14);
        ctx.stroke();

        ctx.translate(0, -48 + Math.sin(t * 3.5) * 2.5);
        ctx.fillStyle = cfg.surface;
        ctx.strokeStyle = cfg.bg; ctx.lineWidth = 14;
        ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = cfg.text; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        ctx.fillStyle = cfg.text;
        if (blink) {
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(-16, -4); ctx.lineTo(-6, -4); ctx.moveTo(6, -4); ctx.lineTo(16, -4); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(-11, -5, 3.8, 0, Math.PI * 2); ctx.arc(11, -5, 3.8, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = cfg.accent;
        if (speaking) {
          ctx.beginPath(); ctx.ellipse(0, 12, 8, 3 + Math.abs(Math.sin(t * 20)) * 7, 0, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.strokeStyle = cfg.accent; ctx.lineWidth = 3.5;
          ctx.beginPath(); ctx.arc(0, 8, 9, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
        }
        ctx.restore();
      }

      function drawGlyphBadge(ctx, kind, cx, cy, size, t, cfg) {
        const sc = easeOutBack(clamp01((t - 0.08) / 0.48), 1.8);
        if (sc <= 0.01) return;
        const bob = Math.sin(t * 3.1) * (size * 0.04);
        ctx.save();
        ctx.translate(cx, cy + bob);
        ctx.scale(sc, sc);
        const r = size * 0.5;
        ctx.shadowColor = 'rgba(0,0,0,0.38)';
        ctx.shadowBlur = 18;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath(); ctx.arc(0, 0, r + 7, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = cfg.surface;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();

        const s = size * 0.34;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (kind === 'rocket') {
          ctx.fillStyle = '#FB923C';
          ctx.beginPath(); ctx.moveTo(-s * 0.2, s * 0.55); ctx.lineTo(0, s * (0.95 + Math.sin(t * 22) * 0.22)); ctx.lineTo(s * 0.2, s * 0.55); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#F8FAFC'; ctx.strokeStyle = '#0F172A'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(0, -s * 0.9); ctx.quadraticCurveTo(s * 0.5, -s * 0.2, s * 0.34, s * 0.52); ctx.lineTo(-s * 0.34, s * 0.52); ctx.quadraticCurveTo(-s * 0.5, -s * 0.2, 0, -s * 0.9); ctx.fill(); ctx.stroke();
          ctx.fillStyle = cfg.accent2; ctx.beginPath(); ctx.arc(0, -s * 0.14, s * 0.17, 0, Math.PI * 2); ctx.fill();
        } else if (kind === 'bolt' || kind === 'energy') {
          ctx.fillStyle = '#FACC15'; ctx.strokeStyle = '#0F172A'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(s * 0.15, -s * 0.85); ctx.lineTo(-s * 0.42, s * 0.08); ctx.lineTo(s * 0.05, s * 0.08); ctx.lineTo(-s * 0.16, s * 0.85); ctx.lineTo(s * 0.44, -s * 0.12); ctx.lineTo(-s * 0.02, -s * 0.12); ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (kind === 'coin' || kind === 'money') {
          ctx.fillStyle = '#FBBF24'; ctx.strokeStyle = '#92400E'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(0, 0, s * 0.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#78350F'; ctx.font = '900 ' + Math.round(s * 0.8) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, 2);
        } else {
          ctx.fillStyle = cfg.accent;
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const rad = i % 2 === 0 ? s * 0.8 : s * 0.36;
            const ang = (i * Math.PI) / 5 - Math.PI / 2;
            const px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }

      window.seek = function(t) {
        const cfg = window.REEL_CONFIG;
        const canvas = document.getElementById('stage');
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 20 && rect.height > 20) {
          const wantVert = rect.height > rect.width;
          if (wantVert && (canvas.width !== 1080 || canvas.height !== 1920)) { canvas.width = 1080; canvas.height = 1920; }
          if (!wantVert && (canvas.width !== 1920 || canvas.height !== 1080)) { canvas.width = 1920; canvas.height = 1080; }
        }
        const ctx = canvas.getContext('2d');
        const W = canvas.width, H = canvas.height;
        const isVert = H > W;
        const clampedT = Math.max(0, Math.min(window.TOTAL, Number(t) || 0));

        let active = window.SCENES[0] || { id: 'empty', headline: cfg.title, narration: '' };
        let localT = clampedT;
        let dur = D(active.id);
        for (let i = 0; i < window.SCENES.length; i++) {
          const sc = window.SCENES[i];
          const st = A(sc.id);
          const d = D(sc.id);
          if (clampedT < st + d || i === window.SCENES.length - 1) {
            active = sc;
            localT = Math.max(0, clampedT - st);
            dur = d;
            break;
          }
        }
        const sceneP = dur > 0 ? clamp01(localT / dur) : 0;

        // Layer 1: Background + Optional Ken Burns Photo
        ctx.fillStyle = cfg.bg;
        ctx.fillRect(0, 0, W, H);
        if (active.bgImage && bgCache.has(active.bgImage)) {
          const img = bgCache.get(active.bgImage);
          if (img && img.complete && img.naturalWidth > 0) {
            const zoom = active.cameraMotion === 'ken_burns_out' ? (1.10 - 0.08 * sceneP) : (1.0 + 0.08 * sceneP);
            const cover = Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom;
            const dw = img.naturalWidth * cover, dh = img.naturalHeight * cover;
            ctx.save();
            ctx.globalAlpha = 0.42;
            ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
            ctx.restore();
            ctx.fillStyle = 'rgba(11,14,20,0.58)';
            ctx.fillRect(0, 0, W, H);
          }
        }

        ctx.strokeStyle = 'rgba(148,163,184,0.08)';
        ctx.lineWidth = 1.5;
        for (let gx = 0; gx < W; gx += 64) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
        for (let gy = 0; gy < H; gy += 64) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

        for (let i = 0; i < 12; i++) {
          const px = (i * 197 + clampedT * 22) % W;
          const py = (i * 313 - clampedT * 28 + H * 4) % H;
          ctx.fillStyle = i % 2 === 0 ? cfg.accent : cfg.accent2;
          ctx.globalAlpha = 0.14;
          ctx.beginPath(); ctx.arc(px, py, 3 + (i % 3) * 1.4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Smooth inter-scene entry transition
        const enter = smooth(localT / 0.36);
        ctx.save();
        if (active.transition === 'zoom') {
          const z = 0.92 + enter * 0.08;
          ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
        } else if (active.transition === 'slide') {
          ctx.translate(0, (1 - enter) * 34);
        }
        ctx.globalAlpha = enter;

        // Chapter eyebrow
        if (active.chapter) {
          ctx.fillStyle = cfg.accent2;
          ctx.font = '800 ' + (isVert ? 24 : 22) + 'px "JetBrains Mono", monospace';
          ctx.textAlign = isVert ? 'center' : 'left';
          ctx.fillText(String(active.chapter).toUpperCase(), isVert ? W / 2 : 120, isVert ? 135 : 112);
        }

        const hasRightStage = active.showStickman;
        ctx.fillStyle = cfg.text;
        ctx.textAlign = isVert ? 'center' : 'left';
        ctx.font = '900 ' + (isVert ? 70 : 74) + 'px "Plus Jakarta Sans", system-ui, sans-serif';
        const hlMax = isVert ? W - 120 : (hasRightStage ? W * 0.56 : W * 0.84);
        const hlLines = wrapLines(ctx, active.headline || cfg.title, hlMax, 2);
        const hlX = isVert ? W / 2 : 120;
        let hlY = isVert ? 220 : 192;
        hlLines.forEach((ln, li) => ctx.fillText(ln, hlX, hlY + li * (isVert ? 80 : 84)));
        hlY += hlLines.length * (isVert ? 80 : 84);

        if (active.subline) {
          ctx.fillStyle = cfg.muted;
          ctx.font = '600 ' + (isVert ? 28 : 27) + 'px "DM Sans", sans-serif';
          wrapLines(ctx, active.subline, hlMax, 2).forEach((ln, li) => ctx.fillText(ln, hlX, hlY + 10 + li * 36));
        }

        const cardX = isVert ? 80 : 120;
        const cardW = isVert ? W - 160 : (hasRightStage ? W * 0.56 : W - 240);
        const cardY = isVert ? 460 : 375;

        if (active.map) {
          drawMapCard(ctx, active.map, cardX, cardY, cardW, isVert ? 620 : 470, localT, cfg);
        } else if (active.timeline && active.timeline.length) {
          const steps = active.timeline.slice(0, 5);
          const rowH = isVert ? 128 : 94;
          const lineP = smooth((localT - 0.08) / 0.85);
          ctx.strokeStyle = cfg.accent2;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(cardX + 36, cardY + 26);
          ctx.lineTo(cardX + 36, cardY + 26 + Math.max(0, (steps.length - 1) * rowH) * lineP);
          ctx.stroke();

          steps.forEach((st, idx) => {
            const p = easeOutBack(clamp01((localT - 0.12 - idx * 0.22) / 0.45), 1.5);
            if (p <= 0.02) return;
            const sy = cardY + idx * rowH;
            ctx.save();
            ctx.globalAlpha = clamp01(p * 2);
            ctx.fillStyle = st.active ? cfg.accent : cfg.surface;
            ctx.strokeStyle = cfg.accent2;
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(cardX + 36, sy + 32, 13 * p, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

            ctx.fillStyle = cfg.surface;
            ctx.strokeStyle = st.active ? cfg.accent : 'rgba(255,255,255,0.12)';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.roundRect(cardX + 74, sy, cardW - 74, rowH - 16, 16); ctx.fill(); ctx.stroke();

            ctx.fillStyle = cfg.accent;
            ctx.font = '800 22px "JetBrains Mono", monospace';
            ctx.textAlign = 'left';
            ctx.fillText(String(st.date || ''), cardX + 96, sy + 30);
            ctx.fillStyle = cfg.text;
            ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
            ctx.fillText(String(st.title || ''), cardX + 230, sy + 30);
            if (st.detail) {
              ctx.fillStyle = cfg.muted;
              ctx.font = '500 20px "DM Sans", sans-serif';
              ctx.fillText(String(st.detail).slice(0, 74), cardX + 96, sy + 62);
            }
            ctx.restore();
          });
        } else if (active.stat) {
          const valProg = smooth((localT - 0.12) / 0.85);
          const curStr = fmtStatNum(active.stat.value || 0, valProg);
          ctx.fillStyle = cfg.surface;
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.roundRect(cardX, cardY, cardW, 250, 26); ctx.fill(); ctx.stroke();
          ctx.textAlign = 'center';
          ctx.fillStyle = cfg.accent;
          ctx.font = '900 ' + (isVert ? 104 : 112) + 'px "JetBrains Mono", monospace';
          ctx.fillText((active.stat.prefix || '') + curStr + (active.stat.suffix || ''), cardX + cardW / 2, cardY + 128);
          if (active.stat.label) {
            ctx.fillStyle = cfg.muted;
            ctx.font = '700 28px "DM Sans", sans-serif';
            ctx.fillText(active.stat.label, cardX + cardW / 2, cardY + 198);
          }
        } else if (active.chart && Array.isArray(active.chart.items)) {
          const items = active.chart.items.slice(0, 5);
          const boxH = Math.max(260, items.length * 86 + 70);
          ctx.fillStyle = cfg.surface;
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.roundRect(cardX, cardY, cardW, boxH, 24); ctx.fill(); ctx.stroke();
          const maxV = Math.max(1, ...items.map(it => Number(it.max_value || it.value || 100)));
          items.forEach((it, idx) => {
            const p = smooth((localT - 0.16 - idx * 0.12) / 0.72);
            const ry = cardY + 64 + idx * 84;
            const barW = cardW - 64;
            const col = it.highlight ? cfg.accent : cfg.accent2;
            ctx.textAlign = 'left';
            ctx.fillStyle = cfg.text;
            ctx.font = '700 26px "DM Sans", sans-serif';
            ctx.fillText(String(it.label || ''), cardX + 32, ry);
            ctx.textAlign = 'right';
            ctx.fillStyle = col;
            ctx.font = '800 28px "JetBrains Mono", monospace';
            ctx.fillText(fmtStatNum(it.value || 0, p) + (it.unit || ''), cardX + cardW - 32, ry);
            ctx.fillStyle = 'rgba(255,255,255,0.08)';
            ctx.beginPath(); ctx.roundRect(cardX + 32, ry + 16, barW, 24, 10); ctx.fill();
            ctx.fillStyle = col;
            ctx.beginPath(); ctx.roundRect(cardX + 32, ry + 16, Math.max(12, barW * (Number(it.value || 0) / maxV) * p), 24, 10); ctx.fill();
          });
        } else if (active.flow && Array.isArray(active.flow.nodes)) {
          const nodes = active.flow.nodes.slice(0, 4);
          nodes.forEach((nd, idx) => {
            const p = easeOutBack(clamp01((localT - idx * 0.18) / 0.45), 1.6);
            if (p <= 0.01) return;
            const ny = cardY + idx * 96;
            ctx.save();
            ctx.globalAlpha = clamp01(p * 2);
            ctx.fillStyle = nd.highlight ? cfg.accent : cfg.surface;
            ctx.strokeStyle = cfg.accent2;
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.roundRect(cardX, ny, cardW, 74, 18); ctx.fill(); ctx.stroke();
            ctx.fillStyle = nd.highlight ? '#0B0E14' : cfg.text;
            ctx.textAlign = 'left';
            ctx.font = '800 28px "DM Sans", sans-serif';
            ctx.fillText((idx + 1) + '. ' + String(nd.label || ''), cardX + 28, ny + 46);
            ctx.restore();
          });
        } else if (active.quote || active.newsTitle) {
          const qText = active.quote || active.newsTitle;
          const qAuthor = active.quoteAuthor || active.newsPub;
          ctx.fillStyle = cfg.surface;
          ctx.strokeStyle = cfg.accent;
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.roundRect(cardX, cardY, cardW, 250, 24); ctx.fill(); ctx.stroke();
          ctx.fillStyle = cfg.text;
          ctx.textAlign = 'left';
          ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
          wrapLines(ctx, '“' + qText + '”', cardW - 64, 3).forEach((ln, li) => {
            ctx.fillText(ln, cardX + 32, cardY + 74 + li * 42);
          });
          if (qAuthor) {
            ctx.fillStyle = cfg.accent2;
            ctx.font = '700 24px "DM Sans", sans-serif';
            ctx.fillText('— ' + qAuthor, cardX + 32, cardY + 214);
          }
        }

        // Ink sketch callouts + optional sticker chip/character
        drawAnnotations(ctx, active.annotations, W, H, localT, cfg);
        const stageRightX = isVert ? W / 2 : W * 0.81;
        if (active.showIconBadge) {
          drawGlyphBadge(ctx, active.icon || 'star', isVert ? W * 0.22 : W * 0.88, isVert ? 1160 : 210, isVert ? 140 : 130, localT, cfg);
        }
        drawStickerChip(ctx, isVert ? W * 0.72 : W * 0.82, isVert ? 390 : 140, active.chip, cfg.accent, '#0B0E14', localT, 0.16, -2.5);
        if (active.showStickman) {
          drawCharacter(ctx, stageRightX, isVert ? 1270 : 540, isVert ? 1.65 : 1.5, active.pose || 'pointing', clampedT, localT > 0.14 && localT < dur - 0.35, cfg);
        }

        // Word-by-word captions
        const words = String(active.narration || '').split(/\\s+/).filter(Boolean);
        if (words.length) {
          const perWin = isVert ? 5 : 8;
          const frac = clamp01(localT / Math.max(0.4, dur * 0.9));
          const activeIdx = Math.min(words.length - 1, Math.floor(frac * words.length));
          const wStart = Math.floor(activeIdx / perWin) * perWin;
          const winWords = words.slice(wStart, wStart + perWin);
          const capY = isVert ? H - 210 : H - 88;
          ctx.font = '800 ' + (isVert ? 38 : 34) + 'px "Plus Jakarta Sans", sans-serif';
          const joined = winWords.join(' ');
          const pillW = Math.min(W - 80, ctx.measureText(joined).width + 68);
          ctx.fillStyle = 'rgba(11,14,20,0.9)';
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.roundRect(W / 2 - pillW / 2, capY - 38, pillW, 76, 18); ctx.fill(); ctx.stroke();
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          let cx = W / 2 - ctx.measureText(joined).width / 2;
          const sw = ctx.measureText(' ').width;
          winWords.forEach((w, wi) => {
            ctx.fillStyle = wStart + wi === activeIdx ? cfg.accent : cfg.text;
            ctx.fillText(w, cx, capY + 2);
            cx += ctx.measureText(w).width + sw;
          });
        }

        ctx.restore();
      };

      window.setTimeline(window.SCENES.map(s => s.dur || 4.5));
      window.seek(0);
    })();
  </script>
</body>
</html>`;
}
