// Deterministic Cinema Backdrop Stage Engine v4 (mirrors templates/_core/stage3d.js)
// Strictly computed from timeline time `t` with seeded PRNG (mulberry32).
import type { BackdropTheme } from '../types/episode.ts';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string) {
  const clean = (hex || '#22d3ee').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export interface StageRenderer {
  render: (
    t: number,
    duration: number,
    accentHex: string,
    impactPower?: number,
    theme?: BackdropTheme
  ) => void;
}

export function createDeterministicStage(
  canvas: HTMLCanvasElement,
  seed = 20261231
): StageRenderer {
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(seed);

  const stars = Array.from({ length: 110 }, () => ({
    x: rng(),
    y: rng() * 0.78,
    r: 0.7 + rng() * 2.1,
    speed: 0.004 + rng() * 0.012,
    phase: rng() * Math.PI * 2,
    warm: rng() > 0.78,
  }));

  const particles = Array.from({ length: 52 }, () => ({
    x: rng(),
    y: rng(),
    z: 0.25 + rng() * 0.95,
    radius: 1.8 + rng() * 7.4,
    speed: 0.012 + rng() * 0.036,
    drift: (rng() - 0.5) * 0.03,
    phase: rng() * Math.PI * 2,
    warm: rng() > 0.72,
  }));

  const blobs = Array.from({ length: 4 }, () => ({
    x: 0.18 + rng() * 0.64,
    y: 0.18 + rng() * 0.48,
    r: 0.28 + rng() * 0.22,
    speed: 0.12 + rng() * 0.15,
    phase: rng() * Math.PI * 2,
  }));

  const neuralNodes = Array.from({ length: 28 }, () => ({
    x: 0.06 + rng() * 0.88,
    y: 0.08 + rng() * 0.78,
    vx: (rng() - 0.5) * 0.018,
    vy: (rng() - 0.5) * 0.014,
    r: 2.2 + rng() * 3.8,
    phase: rng() * Math.PI * 2,
  }));

  const financeBars = Array.from({ length: 18 }, (_, i) => ({
    x: i / 18,
    baseH: 0.16 + rng() * 0.34,
    amp: 0.04 + rng() * 0.09,
    speed: 0.45 + rng() * 0.65,
    phase: rng() * Math.PI * 2,
  }));

  function renderSpace(
    c: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    dur: number,
    accent: { r: number; g: number; b: number },
    energy: number,
    beatPulse: number
  ) {
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#010308');
    sky.addColorStop(0.55, '#040916');
    sky.addColorStop(1, '#081226');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const sx = ((((s.x + s.speed * time * 0.25) % 1) + 1) % 1) * w;
      const sy = s.y * h;
      const tw = 0.35 + 0.65 * Math.sin(time * 2.1 + s.phase);
      const alpha = 0.28 + 0.62 * tw;
      c.fillStyle = s.warm ? `rgba(255,244,225,${alpha})` : `rgba(210,232,255,${alpha})`;
      c.beginPath();
      c.arc(sx, sy, s.r * (w / 1280 + 0.32), 0, Math.PI * 2);
      c.fill();
    }

    c.save();
    c.globalCompositeOperation = 'screen';
    for (let i = 0; i < 3; i++) {
      const b = blobs[i];
      const bx = (b.x + Math.sin(time * b.speed + b.phase) * 0.05) * w;
      const by = (b.y + Math.cos(time * b.speed * 0.8 + b.phase) * 0.04) * h;
      const br = b.r * Math.max(w, h) * 0.65;
      const ng = c.createRadialGradient(bx, by, 10, bx, by, br);
      ng.addColorStop(
        0,
        i === 1
          ? `rgba(59,130,246,${0.14 + energy * 0.08})`
          : `rgba(${accent.r},${accent.g},${accent.b},${0.1 + energy * 0.07})`
      );
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = ng;
      c.fillRect(0, 0, w, h);
    }
    c.restore();

    const earthR = Math.max(w, h) * 1.48;
    const earthCx = w * 0.5 + Math.sin(time * 0.14) * w * 0.04;
    const earthCy = h * (h > w ? 0.78 : 0.84) + earthR;

    const atmo = c.createRadialGradient(earthCx, earthCy, earthR * 0.96, earthCx, earthCy, earthR * 1.13);
    atmo.addColorStop(0, `rgba(${accent.r},${accent.g},${accent.b},${0.55 + energy * 0.25})`);
    atmo.addColorStop(0.28, `rgba(56,189,248,${0.32 + beatPulse * 0.08})`);
    atmo.addColorStop(0.65, 'rgba(30,64,175,0.08)');
    atmo.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = atmo;
    c.beginPath();
    c.arc(earthCx, earthCy, earthR * 1.13, 0, Math.PI * 2);
    c.fill();

    const bodyGrad = c.createRadialGradient(
      earthCx,
      earthCy - earthR * 0.94,
      earthR * 0.05,
      earthCx,
      earthCy,
      earthR * 1.01
    );
    bodyGrad.addColorStop(0, '#071225');
    bodyGrad.addColorStop(0.55, '#02060f');
    bodyGrad.addColorStop(1, '#010308');
    c.fillStyle = bodyGrad;
    c.beginPath();
    c.arc(earthCx, earthCy, earthR, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = `rgba(186,230,253,${0.62 + energy * 0.25})`;
    c.lineWidth = Math.max(2, w / 520);
    c.beginPath();
    c.arc(earthCx, earthCy, earthR, Math.PI * 1.32, Math.PI * 1.68);
    c.stroke();

    const flareAngle = -Math.PI * 0.5 + (time / Math.max(dur, 6) - 0.5) * 0.36;
    const fx = earthCx + Math.cos(flareAngle) * earthR;
    const fy = earthCy + Math.sin(flareAngle) * earthR;
    c.save();
    c.globalCompositeOperation = 'screen';
    const fg = c.createRadialGradient(fx, fy, 4, fx, fy, w * 0.34);
    fg.addColorStop(0, 'rgba(255,250,240,0.48)');
    fg.addColorStop(0.22, `rgba(${accent.r},${accent.g},${accent.b},0.25)`);
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = fg;
    c.fillRect(0, 0, w, h);
    c.restore();
  }

  function renderStudio(
    c: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    dur: number,
    accent: { r: number; g: number; b: number },
    energy: number,
    beatPulse: number
  ) {
    const bg = c.createRadialGradient(w * 0.5, h * 0.34, w * 0.02, w * 0.5, h * 0.52, Math.max(w, h) * 0.85);
    bg.addColorStop(
      0,
      `rgba(${Math.round(accent.r * 0.16 + 12)},${Math.round(accent.g * 0.16 + 18)},${Math.round(
        accent.b * 0.2 + 32
      )},1)`
    );
    bg.addColorStop(0.55, '#050914');
    bg.addColorStop(1, '#020408');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    c.save();
    c.globalCompositeOperation = 'screen';
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      const bx = (b.x + Math.sin(time * b.speed + b.phase) * 0.07) * w;
      const by = (b.y + Math.cos(time * b.speed * 0.85 + b.phase) * 0.06) * h;
      const br = b.r * Math.max(w, h) * (0.58 + beatPulse * 0.04);
      const og = c.createRadialGradient(bx, by, 8, bx, by, br);
      og.addColorStop(0, `rgba(${accent.r},${accent.g},${accent.b},${0.1 + energy * 0.07})`);
      og.addColorStop(0.6, 'rgba(59,130,246,0.035)');
      og.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = og;
      c.fillRect(0, 0, w, h);
    }
    c.restore();

    const horizonY = h * (h > w ? 0.65 : 0.7);
    c.save();
    c.beginPath();
    c.rect(0, horizonY, w, h - horizonY);
    c.clip();
    const vpX = w * 0.5 + Math.sin(time * 0.2) * w * 0.02;
    c.lineWidth = Math.max(1, w / 1600);
    for (let i = -12; i <= 12; i++) {
      const spread = (i / 12) * w * 1.4;
      const alpha = Math.max(0.015, 0.085 - (Math.abs(i) / 12) * 0.07);
      c.strokeStyle = `rgba(${accent.r},${accent.g},${accent.b},${alpha})`;
      c.beginPath();
      c.moveTo(vpX + spread * 0.04, horizonY);
      c.lineTo(vpX + spread, h + 10);
      c.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const z = i / 9 + ((time * 0.24) % (1 / 9));
      const depth = Math.pow(z, 2.2);
      const y = horizonY + depth * (h - horizonY);
      c.strokeStyle = `rgba(${accent.r},${accent.g},${accent.b},${0.02 + depth * 0.11})`;
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    c.restore();

    const seam = c.createRadialGradient(w * 0.5, horizonY, 6, w * 0.5, horizonY, w * 0.48);
    seam.addColorStop(0, `rgba(${accent.r},${accent.g},${accent.b},${0.22 + energy * 0.18})`);
    seam.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = seam;
    c.fillRect(0, horizonY - h * 0.12, w, h * 0.24);

    const sweepPos = ((time / Math.max(5.0, dur * 0.9)) % 1) * 1.6 - 0.3;
    const sx = sweepPos * w;
    const sweepW = w * 0.22;
    c.save();
    c.globalCompositeOperation = 'screen';
    const swGrad = c.createLinearGradient(sx - sweepW, 0, sx + sweepW, h * 0.55);
    swGrad.addColorStop(0, 'rgba(255,255,255,0)');
    swGrad.addColorStop(0.5, `rgba(${accent.r},${accent.g},${accent.b},0.05)`);
    swGrad.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = swGrad;
    c.fillRect(0, 0, w, h);
    c.restore();
  }

  function renderAi(
    c: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    dur: number,
    accent: { r: number; g: number; b: number },
    energy: number,
    beatPulse: number
  ) {
    const bg = c.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#040614');
    bg.addColorStop(0.5, '#070b22');
    bg.addColorStop(1, '#02040c');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    c.save();
    c.globalCompositeOperation = 'screen';
    const glowA = c.createRadialGradient(w * 0.26, h * 0.32, 12, w * 0.26, h * 0.32, Math.max(w, h) * 0.56);
    glowA.addColorStop(0, `rgba(99,102,241,${0.18 + energy * 0.09})`);
    glowA.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glowA;
    c.fillRect(0, 0, w, h);

    const glowB = c.createRadialGradient(w * 0.74, h * 0.62, 12, w * 0.74, h * 0.62, Math.max(w, h) * 0.54);
    glowB.addColorStop(0, `rgba(${accent.r},${accent.g},${accent.b},${0.16 + beatPulse * 0.08})`);
    glowB.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glowB;
    c.fillRect(0, 0, w, h);
    c.restore();

    const pts = neuralNodes.map((n) => ({
      x: ((((n.x + n.vx * time + Math.sin(time * 0.35 + n.phase) * 0.025) % 1) + 1) % 1) * w,
      y: ((((n.y + n.vy * time + Math.cos(time * 0.3 + n.phase) * 0.025) % 1) + 1) % 1) * h,
      r: n.r,
      phase: n.phase,
    }));

    const maxDist = Math.min(w, h) * 0.28;
    c.lineWidth = Math.max(1, w / 1100);
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dist = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        if (dist < maxDist) {
          const fade = 1 - dist / maxDist;
          const pulse = 0.55 + 0.45 * Math.sin(time * 2.2 + pts[i].phase + j);
          c.strokeStyle = `rgba(${accent.r},${accent.g},${accent.b},${fade * (0.14 + pulse * 0.12)})`;
          c.beginPath();
          c.moveTo(pts[i].x, pts[i].y);
          c.lineTo(pts[j].x, pts[j].y);
          c.stroke();

          if (pulse > 0.92 && (i + j) % 3 === 0) {
            const pPos = (time * 0.65 + i * 0.17) % 1;
            const sx = pts[i].x + (pts[j].x - pts[i].x) * pPos;
            const sy = pts[i].y + (pts[j].y - pts[i].y) * pPos;
            c.fillStyle = `rgba(224,242,254,${fade * 0.75})`;
            c.beginPath();
            c.arc(sx, sy, Math.max(1.8, w / 680), 0, Math.PI * 2);
            c.fill();
          }
        }
      }
    }

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const glow = 0.45 + 0.55 * Math.sin(time * 2.4 + p.phase);
      const nr = p.r * (w / 1280 + 0.42);
      const ng = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, nr * 4.5);
      ng.addColorStop(0, `rgba(255,255,255,${0.48 * glow})`);
      ng.addColorStop(0.28, `rgba(${accent.r},${accent.g},${accent.b},${0.36 * glow})`);
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = ng;
      c.beginPath();
      c.arc(p.x, p.y, nr * 4.5, 0, Math.PI * 2);
      c.fill();
    }

    const sx = (((time / Math.max(6, dur)) % 1) * 1.4 - 0.2) * w;
    const sg = c.createLinearGradient(sx - w * 0.18, 0, sx + w * 0.18, h * 0.6);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.5, `rgba(${accent.r},${accent.g},${accent.b},0.055)`);
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sg;
    c.fillRect(0, 0, w, h);
  }

  function renderFinance(
    c: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    _dur: number,
    accent: { r: number; g: number; b: number },
    energy: number,
    beatPulse: number
  ) {
    const bg = c.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#040a0e');
    bg.addColorStop(0.55, '#071419');
    bg.addColorStop(1, '#020608');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    c.strokeStyle = 'rgba(16,185,129,0.065)';
    c.lineWidth = 1;
    const stepY = h / 8;
    for (let i = 1; i < 8; i++) {
      c.beginPath();
      c.moveTo(0, i * stepY);
      c.lineTo(w, i * stepY);
      c.stroke();
    }

    const barW = w / financeBars.length;
    for (let i = 0; i < financeBars.length; i++) {
      const b = financeBars[i];
      const wave = Math.sin(time * b.speed + b.phase) * b.amp;
      const trend = (i / financeBars.length) * 0.14 + Math.sin(time * 0.22) * 0.02;
      const bh = Math.max(0.08, b.baseH + wave + trend) * h;
      const x = b.x * w + barW * 0.14;
      const bw = barW * 0.72;
      const y = h - bh;
      const barGrad = c.createLinearGradient(0, y, 0, h);
      barGrad.addColorStop(
        0,
        i % 3 === 0
          ? `rgba(${accent.r},${accent.g},${accent.b},${0.16 + beatPulse * 0.06})`
          : 'rgba(16,185,129,0.16)'
      );
      barGrad.addColorStop(1, 'rgba(4,12,16,0.02)');
      c.fillStyle = barGrad;
      c.fillRect(x, y, bw, bh);
      c.fillStyle =
        i % 3 === 0
          ? `rgba(${accent.r},${accent.g},${accent.b},0.42)`
          : 'rgba(52,211,153,0.34)';
      c.fillRect(x, y, bw, 2.5);
    }

    c.save();
    c.globalCompositeOperation = 'screen';
    for (let r = 0; r < 2; r++) {
      c.beginPath();
      for (let x = 0; x <= w; x += Math.max(18, Math.floor(w / 44))) {
        const nx = x / w;
        const y =
          h * (0.64 - nx * 0.22) +
          Math.sin(nx * 5.2 - time * (0.6 + r * 0.28) + r * 1.9) * h * 0.035 +
          Math.cos(nx * 2.6 + time * 0.35) * h * 0.02;
        if (x === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.strokeStyle =
        r === 0
          ? `rgba(16,185,129,${0.32 + energy * 0.14})`
          : `rgba(${accent.r},${accent.g},${accent.b},${0.26 + beatPulse * 0.1})`;
      c.lineWidth = Math.max(2, w / 520);
      c.stroke();
    }
    const warmGlow = c.createRadialGradient(w * 0.78, h * 0.28, 12, w * 0.78, h * 0.28, w * 0.45);
    warmGlow.addColorStop(0, `rgba(245,158,11,${0.12 + energy * 0.05})`);
    warmGlow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = warmGlow;
    c.fillRect(0, 0, w, h);
    c.restore();
  }

  function renderNature(
    c: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    dur: number,
    accent: { r: number; g: number; b: number },
    energy: number,
    beatPulse: number
  ) {
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#020b0d');
    sky.addColorStop(0.5, '#061f22');
    sky.addColorStop(1, '#030d10');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);

    c.save();
    c.globalCompositeOperation = 'screen';
    const layers = [
      { yBase: 0.32, amp: 0.06, freq: 3.1, speed: 0.28, color: 'rgba(16,185,129,0.22)' },
      { yBase: 0.44, amp: 0.05, freq: 2.6, speed: -0.22, color: 'rgba(20,184,166,0.18)' },
      {
        yBase: 0.56,
        amp: 0.045,
        freq: 3.8,
        speed: 0.18,
        color: `rgba(${accent.r},${accent.g},${accent.b},${0.16 + beatPulse * 0.06})`,
      },
    ];
    for (let l = 0; l < layers.length; l++) {
      const ly = layers[l];
      const grad = c.createLinearGradient(0, h * (ly.yBase - 0.18), 0, h * (ly.yBase + 0.24));
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, ly.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += Math.max(20, Math.floor(w / 36))) {
        const nx = x / w;
        const y =
          h * ly.yBase +
          Math.sin(nx * ly.freq + time * ly.speed + l * 1.4) * h * ly.amp +
          Math.cos(nx * 1.9 - time * 0.14) * h * 0.025;
        c.lineTo(x, y);
      }
      c.lineTo(w, h);
      c.closePath();
      c.fill();
    }

    const mist = c.createRadialGradient(w * 0.5, h * 0.68, 12, w * 0.5, h * 0.68, Math.max(w, h) * 0.52);
    mist.addColorStop(0, `rgba(45,212,191,${0.18 + energy * 0.08})`);
    mist.addColorStop(0.5, 'rgba(6,78,59,0.12)');
    mist.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = mist;
    c.fillRect(0, 0, w, h);
    c.restore();

    for (let r = 0; r < 2; r++) {
      c.fillStyle = r === 0 ? 'rgba(4,20,22,0.58)' : 'rgba(2,10,12,0.82)';
      c.beginPath();
      c.moveTo(0, h);
      const shift = (time / Math.max(dur, 6)) * (r === 0 ? 0.18 : 0.34);
      for (let x = 0; x <= w; x += Math.max(24, Math.floor(w / 30))) {
        const nx = x / w + shift;
        const y =
          h * (r === 0 ? 0.72 : 0.8) +
          Math.sin(nx * (r === 0 ? 4.2 : 5.6)) * h * (r === 0 ? 0.045 : 0.03) +
          Math.cos(nx * 2.1 + r) * h * 0.02;
        c.lineTo(x, y);
      }
      c.lineTo(w, h);
      c.closePath();
      c.fill();
    }
  }

  function render(
    t: number,
    duration: number,
    accentHex: string,
    impactPower = 0,
    theme: BackdropTheme = 'studio'
  ) {
    const w = canvas.width;
    const h = canvas.height;
    if (!w || !h || !ctx) return;

    const time = Number.isFinite(t) ? t : 0;
    const dur = Math.max(duration || 6, 0.5);
    const progress = Math.max(0, Math.min(1, time / dur));
    const accent = hexToRgb(accentHex);
    const impact = Math.max(0, Math.min(1, impactPower));
    const beatPhase = (time * 2.0) % 1.0;
    const beatPulse = Math.pow(Math.max(0, 1.0 - beatPhase * 2.4), 2.0);
    const energy = Math.min(1, impact * 0.85 + beatPulse * 0.2);

    if (theme === 'space') {
      renderSpace(ctx, w, h, time, dur, accent, energy, beatPulse);
    } else if (theme === 'ai') {
      renderAi(ctx, w, h, time, dur, accent, energy, beatPulse);
    } else if (theme === 'finance') {
      renderFinance(ctx, w, h, time, dur, accent, energy, beatPulse);
    } else if (theme === 'nature') {
      renderNature(ctx, w, h, time, dur, accent, energy, beatPulse);
    } else {
      renderStudio(ctx, w, h, time, dur, accent, energy, beatPulse);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const px = (((p.x + p.drift * time + Math.sin(time * 0.3 + p.phase) * 0.014) % 1) + 1) % 1;
      const py = (((p.y - p.speed * time) % 1) + 1) % 1;
      const twinkle = 0.4 + 0.6 * Math.sin(time * 1.7 + p.phase);
      const radius = p.radius * (w / 1280 + 0.35) * p.z * (1 + progress * 0.08);
      const alpha = (0.08 + 0.18 * twinkle) * p.z * (theme === 'space' ? 0.75 : 1);
      const col = p.warm
        ? `rgba(255,255,255,${alpha})`
        : `rgba(${accent.r},${accent.g},${accent.b},${alpha})`;

      const pGrad = ctx.createRadialGradient(px * w, py * h, 0, px * w, py * h, radius * 2.6);
      pGrad.addColorStop(0, col);
      pGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(px * w, py * h, radius * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  return { render };
}

// Spring & Expo easing helpers for deterministic timeline animation
export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function easeOutExpo(x: number): number {
  const t = clamp01(x);
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function easeOutBack(x: number): number {
  const t = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function easeInOutCubic(x: number): number {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
