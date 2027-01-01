/**
 * TechPulse Studio — Cinema Backdrop Stage Renderer v4 (stage3d.js)
 * Pure deterministic seeded PRNG (mulberry32) with zero internal rAF loops.
 * Every pixel is a pure function of timeline time `t` so HyperFrames seeks identically.
 *
 * Themes:
 *   - 'space'   : Deep orbital Earth limb curvature + blue atmospheric scatter + twinkling starfield
 *   - 'ai'      : Volumetric indigo/cyan neural node lattice + pulsing synaptic data edges
 *   - 'finance' : Architectural emerald/gold rising bar columns + flowing telemetry ribbons
 *   - 'nature'  : Layered atmospheric teal/emerald aurora horizon waves + calm mist glow
 *   - 'studio'  : Clean Apple/ColdFusion keynote lighting + subtle depth bokeh + soft horizon
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TechPulseStage3D = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(hex) {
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

  function create(canvas, options) {
    const ctx = canvas.getContext('2d');
    const seed = (options && options.seed) || 20261231;
    const rng = mulberry32(seed);

    const stars = [];
    for (let i = 0; i < 110; i++) {
      stars.push({
        x: rng(),
        y: rng() * 0.78,
        r: 0.7 + rng() * 2.1,
        speed: 0.004 + rng() * 0.012,
        phase: rng() * Math.PI * 2,
        warm: rng() > 0.78,
      });
    }

    const particles = [];
    for (let i = 0; i < 52; i++) {
      particles.push({
        x: rng(),
        y: rng(),
        z: 0.25 + rng() * 0.95,
        radius: 1.8 + rng() * 7.4,
        speed: 0.012 + rng() * 0.036,
        drift: (rng() - 0.5) * 0.03,
        phase: rng() * Math.PI * 2,
        warm: rng() > 0.72,
      });
    }

    const blobs = [];
    for (let i = 0; i < 4; i++) {
      blobs.push({
        x: 0.18 + rng() * 0.64,
        y: 0.18 + rng() * 0.48,
        r: 0.28 + rng() * 0.22,
        speed: 0.12 + rng() * 0.15,
        phase: rng() * Math.PI * 2,
      });
    }

    const neuralNodes = [];
    for (let i = 0; i < 28; i++) {
      neuralNodes.push({
        x: 0.06 + rng() * 0.88,
        y: 0.08 + rng() * 0.78,
        vx: (rng() - 0.5) * 0.018,
        vy: (rng() - 0.5) * 0.014,
        r: 2.2 + rng() * 3.8,
        phase: rng() * Math.PI * 2,
      });
    }

    const financeBars = [];
    for (let i = 0; i < 18; i++) {
      financeBars.push({
        x: i / 18,
        baseH: 0.16 + rng() * 0.34,
        amp: 0.04 + rng() * 0.09,
        speed: 0.45 + rng() * 0.65,
        phase: rng() * Math.PI * 2,
      });
    }

    function renderSpace(ctx, w, h, time, dur, accent, energy, beatPulse) {
      // Deep space sky
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#010308');
      sky.addColorStop(0.55, '#040916');
      sky.addColorStop(1, '#081226');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Multi-depth twinkling starfield
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const sx = (((s.x + s.speed * time * 0.25) % 1) + 1) % 1 * w;
        const sy = s.y * h;
        const tw = 0.35 + 0.65 * Math.sin(time * 2.1 + s.phase);
        const alpha = 0.28 + 0.62 * tw;
        ctx.fillStyle = s.warm
          ? `rgba(255,244,225,${alpha})`
          : `rgba(210,232,255,${alpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r * (w / 1280 + 0.32), 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft cosmic nebula cloud behind upper stage
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 3; i++) {
        const b = blobs[i];
        const bx = (b.x + Math.sin(time * b.speed + b.phase) * 0.05) * w;
        const by = (b.y + Math.cos(time * b.speed * 0.8 + b.phase) * 0.04) * h;
        const br = b.r * Math.max(w, h) * 0.65;
        const ng = ctx.createRadialGradient(bx, by, 10, bx, by, br);
        ng.addColorStop(
          0,
          i === 1
            ? `rgba(59,130,246,${0.14 + energy * 0.08})`
            : `rgba(${accent.r},${accent.g},${accent.b},${0.1 + energy * 0.07})`
        );
        ng.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = ng;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();

      // Curved orbital Earth limb + atmospheric blue scatter glow
      const earthR = Math.max(w, h) * 1.48;
      const earthCx = w * 0.5 + Math.sin(time * 0.14) * w * 0.04;
      const earthCy = h * (h > w ? 0.78 : 0.84) + earthR;

      // Outer atmospheric halo
      const atmo = ctx.createRadialGradient(
        earthCx,
        earthCy,
        earthR * 0.96,
        earthCx,
        earthCy,
        earthR * 1.13
      );
      atmo.addColorStop(0, `rgba(${accent.r},${accent.g},${accent.b},${0.55 + energy * 0.25})`);
      atmo.addColorStop(0.28, `rgba(56,189,248,${0.32 + beatPulse * 0.08})`);
      atmo.addColorStop(0.65, 'rgba(30,64,175,0.08)');
      atmo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = atmo;
      ctx.beginPath();
      ctx.arc(earthCx, earthCy, earthR * 1.13, 0, Math.PI * 2);
      ctx.fill();

      // Solid dark planet curvature mask
      const bodyGrad = ctx.createRadialGradient(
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
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.arc(earthCx, earthCy, earthR, 0, Math.PI * 2);
      ctx.fill();

      // Crisp orbital terminator rim highlight
      ctx.strokeStyle = `rgba(186,230,253,${0.62 + energy * 0.25})`;
      ctx.lineWidth = Math.max(2, w / 520);
      ctx.beginPath();
      ctx.arc(earthCx, earthCy, earthR, Math.PI * 1.32, Math.PI * 1.68);
      ctx.stroke();

      // Subtle orbital sunrise flare sweeping across the Earth limb
      const flareAngle = -Math.PI * 0.5 + (time / Math.max(dur, 6) - 0.5) * 0.36;
      const fx = earthCx + Math.cos(flareAngle) * earthR;
      const fy = earthCy + Math.sin(flareAngle) * earthR;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const fg = ctx.createRadialGradient(fx, fy, 4, fx, fy, w * 0.34);
      fg.addColorStop(0, 'rgba(255,250,240,0.48)');
      fg.addColorStop(0.22, `rgba(${accent.r},${accent.g},${accent.b},0.25)`);
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    function renderStudio(ctx, w, h, time, dur, accent, energy, beatPulse) {
      // Rich Apple/ColdFusion obsidian backdrop
      const bg = ctx.createRadialGradient(
        w * 0.5,
        h * 0.34,
        w * 0.02,
        w * 0.5,
        h * 0.52,
        Math.max(w, h) * 0.85
      );
      bg.addColorStop(
        0,
        `rgba(${Math.round(accent.r * 0.16 + 12)},${Math.round(
          accent.g * 0.16 + 18
        )},${Math.round(accent.b * 0.2 + 32)},1)`
      );
      bg.addColorStop(0.55, '#050914');
      bg.addColorStop(1, '#020408');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Soft breathing ambient volumetric orbs
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const bx = (b.x + Math.sin(time * b.speed + b.phase) * 0.07) * w;
        const by = (b.y + Math.cos(time * b.speed * 0.85 + b.phase) * 0.06) * h;
        const br = b.r * Math.max(w, h) * (0.58 + beatPulse * 0.04);
        const og = ctx.createRadialGradient(bx, by, 8, bx, by, br);
        og.addColorStop(0, `rgba(${accent.r},${accent.g},${accent.b},${0.1 + energy * 0.07})`);
        og.addColorStop(0.6, `rgba(59,130,246,${0.035})`);
        og.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = og;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();

      // Ultra-refined subtle perspective floor (much cleaner & less neon)
      const horizonY = h * (h > w ? 0.65 : 0.7);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, horizonY, w, h - horizonY);
      ctx.clip();
      const vpX = w * 0.5 + Math.sin(time * 0.2) * w * 0.02;
      ctx.lineWidth = Math.max(1, w / 1600);
      for (let i = -12; i <= 12; i++) {
        const spread = (i / 12) * w * 1.4;
        const alpha = Math.max(0.015, 0.085 - (Math.abs(i) / 12) * 0.07);
        ctx.strokeStyle = `rgba(${accent.r},${accent.g},${accent.b},${alpha})`;
        ctx.beginPath();
        ctx.moveTo(vpX + spread * 0.04, horizonY);
        ctx.lineTo(vpX + spread, h + 10);
        ctx.stroke();
      }
      for (let i = 0; i < 9; i++) {
        const z = i / 9 + ((time * 0.24) % (1 / 9));
        const depth = Math.pow(z, 2.2);
        const y = horizonY + depth * (h - horizonY);
        ctx.strokeStyle = `rgba(${accent.r},${accent.g},${accent.b},${0.02 + depth * 0.11})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();

      // Soft horizon rim light
      const seam = ctx.createRadialGradient(w * 0.5, horizonY, 6, w * 0.5, horizonY, w * 0.48);
      seam.addColorStop(0, `rgba(${accent.r},${accent.g},${accent.b},${0.22 + energy * 0.18})`);
      seam.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = seam;
      ctx.fillRect(0, horizonY - h * 0.12, w, h * 0.24);

      // Subtle diagonal glass light sweep
      const sweepPos = ((time / Math.max(5.0, dur * 0.9)) % 1) * 1.6 - 0.3;
      const sx = sweepPos * w;
      const sweepW = w * 0.22;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const swGrad = ctx.createLinearGradient(sx - sweepW, 0, sx + sweepW, h * 0.55);
      swGrad.addColorStop(0, 'rgba(255,255,255,0)');
      swGrad.addColorStop(0.5, `rgba(${accent.r},${accent.g},${accent.b},0.05)`);
      swGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = swGrad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    function renderAi(ctx, w, h, time, dur, accent, energy, beatPulse) {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#040614');
      bg.addColorStop(0.5, '#070b22');
      bg.addColorStop(1, '#02040c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const glowA = ctx.createRadialGradient(w * 0.26, h * 0.32, 12, w * 0.26, h * 0.32, Math.max(w, h) * 0.56);
      glowA.addColorStop(0, `rgba(99,102,241,${0.18 + energy * 0.09})`);
      glowA.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glowA;
      ctx.fillRect(0, 0, w, h);

      const glowB = ctx.createRadialGradient(w * 0.74, h * 0.62, 12, w * 0.74, h * 0.62, Math.max(w, h) * 0.54);
      glowB.addColorStop(0, `rgba(${accent.r},${accent.g},${accent.b},${0.16 + beatPulse * 0.08})`);
      glowB.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glowB;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      const pts = [];
      for (let i = 0; i < neuralNodes.length; i++) {
        const n = neuralNodes[i];
        const px = ((((n.x + n.vx * time + Math.sin(time * 0.35 + n.phase) * 0.025) % 1) + 1) % 1) * w;
        const py = ((((n.y + n.vy * time + Math.cos(time * 0.3 + n.phase) * 0.025) % 1) + 1) % 1) * h;
        pts.push({ x: px, y: py, r: n.r, phase: n.phase });
      }

      const maxDist = Math.min(w, h) * 0.28;
      ctx.lineWidth = Math.max(1, w / 1100);
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const dx = pts[i].x - pts[j].x;
          const dy = pts[i].y - pts[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxDist) {
            const fade = 1 - dist / maxDist;
            const pulse = 0.55 + 0.45 * Math.sin(time * 2.2 + pts[i].phase + j);
            ctx.strokeStyle = `rgba(${accent.r},${accent.g},${accent.b},${fade * (0.14 + pulse * 0.12)})`;
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[j].x, pts[j].y);
            ctx.stroke();

            if (pulse > 0.92 && (i + j) % 3 === 0) {
              const pPos = (time * 0.65 + (i * 0.17)) % 1;
              const sx = pts[i].x + (pts[j].x - pts[i].x) * pPos;
              const sy = pts[i].y + (pts[j].y - pts[i].y) * pPos;
              ctx.fillStyle = `rgba(224,242,254,${fade * 0.75})`;
              ctx.beginPath();
              ctx.arc(sx, sy, Math.max(1.8, w / 680), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const glow = 0.45 + 0.55 * Math.sin(time * 2.4 + p.phase);
        const nr = p.r * (w / 1280 + 0.42);
        const ng = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, nr * 4.5);
        ng.addColorStop(0, `rgba(255,255,255,${0.48 * glow})`);
        ng.addColorStop(0.28, `rgba(${accent.r},${accent.g},${accent.b},${0.36 * glow})`);
        ng.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = ng;
        ctx.beginPath();
        ctx.arc(p.x, p.y, nr * 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Quiet diagonal scanline sheen
      const sx = (((time / Math.max(6, dur)) % 1) * 1.4 - 0.2) * w;
      const sg = ctx.createLinearGradient(sx - w * 0.18, 0, sx + w * 0.18, h * 0.6);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, `rgba(${accent.r},${accent.g},${accent.b},0.055)`);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h);
    }

    function renderFinance(ctx, w, h, time, dur, accent, energy, beatPulse) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#040a0e');
      bg.addColorStop(0.55, '#071419');
      bg.addColorStop(1, '#020608');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural grid lines
      ctx.strokeStyle = 'rgba(16,185,129,0.065)';
      ctx.lineWidth = 1;
      const stepY = h / 8;
      for (let i = 1; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * stepY);
        ctx.lineTo(w, i * stepY);
        ctx.stroke();
      }

      // Rising architectural bar columns along lower band
      const barW = w / financeBars.length;
      for (let i = 0; i < financeBars.length; i++) {
        const b = financeBars[i];
        const wave = Math.sin(time * b.speed + b.phase) * b.amp;
        const trend = (i / financeBars.length) * 0.14 + Math.sin(time * 0.22) * 0.02;
        const bh = Math.max(0.08, b.baseH + wave + trend) * h;
        const x = b.x * w + barW * 0.14;
        const bw = barW * 0.72;
        const y = h - bh;
        const barGrad = ctx.createLinearGradient(0, y, 0, h);
        barGrad.addColorStop(0, i % 3 === 0 ? `rgba(${accent.r},${accent.g},${accent.b},${0.16 + beatPulse * 0.06})` : 'rgba(16,185,129,0.16)');
        barGrad.addColorStop(1, 'rgba(4,12,16,0.02)');
        ctx.fillStyle = barGrad;
        ctx.fillRect(x, y, bw, bh);
        ctx.fillStyle = i % 3 === 0 ? `rgba(${accent.r},${accent.g},${accent.b},0.42)` : 'rgba(52,211,153,0.34)';
        ctx.fillRect(x, y, bw, 2.5);
      }

      // Two sweeping telemetry ribbons
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let r = 0; r < 2; r++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += Math.max(18, Math.floor(w / 44))) {
          const nx = x / w;
          const y =
            h * (0.64 - nx * 0.22) +
            Math.sin(nx * 5.2 - time * (0.6 + r * 0.28) + r * 1.9) * h * 0.035 +
            Math.cos(nx * 2.6 + time * 0.35) * h * 0.02;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          r === 0
            ? `rgba(16,185,129,${0.32 + energy * 0.14})`
            : `rgba(${accent.r},${accent.g},${accent.b},${0.26 + beatPulse * 0.1})`;
        ctx.lineWidth = Math.max(2, w / 520);
        ctx.stroke();
      }
      const warmGlow = ctx.createRadialGradient(w * 0.78, h * 0.28, 12, w * 0.78, h * 0.28, w * 0.45);
      warmGlow.addColorStop(0, `rgba(245,158,11,${0.12 + energy * 0.05})`);
      warmGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = warmGlow;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    function renderNature(ctx, w, h, time, dur, accent, energy, beatPulse) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#020b0d');
      sky.addColorStop(0.5, '#061f22');
      sky.addColorStop(1, '#030d10');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Layered aurora ribbons
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const layers = [
        { yBase: 0.32, amp: 0.06, freq: 3.1, speed: 0.28, color: 'rgba(16,185,129,0.22)' },
        { yBase: 0.44, amp: 0.05, freq: 2.6, speed: -0.22, color: 'rgba(20,184,166,0.18)' },
        { yBase: 0.56, amp: 0.045, freq: 3.8, speed: 0.18, color: `rgba(${accent.r},${accent.g},${accent.b},${0.16 + beatPulse * 0.06})` },
      ];
      for (let l = 0; l < layers.length; l++) {
        const ly = layers[l];
        const grad = ctx.createLinearGradient(0, h * (ly.yBase - 0.18), 0, h * (ly.yBase + 0.24));
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.5, ly.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += Math.max(20, Math.floor(w / 36))) {
          const nx = x / w;
          const y =
            h * ly.yBase +
            Math.sin(nx * ly.freq + time * ly.speed + l * 1.4) * h * ly.amp +
            Math.cos(nx * 1.9 - time * 0.14) * h * 0.025;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }

      // Soft horizon sun/mist glow
      const mist = ctx.createRadialGradient(w * 0.5, h * 0.68, 12, w * 0.5, h * 0.68, Math.max(w, h) * 0.52);
      mist.addColorStop(0, `rgba(45,212,191,${0.18 + energy * 0.08})`);
      mist.addColorStop(0.5, 'rgba(6,78,59,0.12)');
      mist.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      // Gentle silhouette ridge layers for universal nature / lifestyle / science depth
      for (let r = 0; r < 2; r++) {
        ctx.fillStyle = r === 0 ? 'rgba(4,20,22,0.58)' : 'rgba(2,10,12,0.82)';
        ctx.beginPath();
        ctx.moveTo(0, h);
        const shift = (time / Math.max(dur, 6)) * (r === 0 ? 0.18 : 0.34);
        for (let x = 0; x <= w; x += Math.max(24, Math.floor(w / 30))) {
          const nx = x / w + shift;
          const y =
            h * (r === 0 ? 0.72 : 0.8) +
            Math.sin(nx * (r === 0 ? 4.2 : 5.6)) * h * (r === 0 ? 0.045 : 0.03) +
            Math.cos(nx * 2.1 + r) * h * 0.02;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }
    }

    function render(t, duration, accentHex, impactPower, theme) {
      const w = canvas.width;
      const h = canvas.height;
      if (!w || !h || !ctx) return;

      const time = Number.isFinite(t) ? t : 0;
      const dur = Math.max(duration || 6, 0.5);
      const progress = Math.max(0, Math.min(1, time / dur));
      const accent = hexToRgb(accentHex || '#22d3ee');
      const impact = Math.max(0, Math.min(1, impactPower || 0));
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

      // Drifting out-of-focus depth bokeh particles (both themes)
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

  return { create, mulberry32 };
});
