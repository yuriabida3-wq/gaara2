/**
 * TechPulse Studio — Real-Time Sticker & Character Animation Engine (`window.TechPulseStickers`)
 * Pure function of time `t`: produces tactile die-cut vinyl stickers, expressive animated
 * characters, speech bubbles, kinetic confetti/sparks, and smooth spring squash-and-stretch.
 */
(function (root) {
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
  function clamp01(v) {
    return Math.max(0, Math.min(1, Number(v) || 0));
  }

  function smooth(t) {
    const x = clamp01(t);
    return x * x * (3 - 2 * x);
  }

  function easeOutBack(t, s) {
    const k = s === undefined ? 1.75 : s;
    const x = clamp01(t) - 1;
    return 1 + (k + 1) * x * x * x + k * x * x;
  }

  function springPop(t, delay, dur) {
    const d = dur || 0.48;
    const p = clamp01((t - (delay || 0)) / d);
    if (p <= 0) return { scale: 0, alpha: 0, rot: -10 };
    const s = easeOutBack(p, 1.9);
    const rot = (1 - smooth(p)) * -8;
    return { scale: Math.max(0, s), alpha: clamp01(p * 3), rot };
  }

  // Draw crisp die-cut sticker badge with white peel contour & subtle shadow
  function drawStickerChip(ctx, opts) {
    const x = opts.x || 0;
    const y = opts.y || 0;
    const text = String(opts.text || '');
    const emoji = opts.emoji || '';
    const t = opts.t || 0;
    const delay = opts.delay || 0;
    const bg = opts.bg || '#F59E0B';
    const fg = opts.fg || '#0B0E14';
    const stroke = opts.stroke || '#FFFFFF';
    const angle = opts.angle || -3;

    const pop = springPop(t, delay, 0.5);
    if (pop.alpha <= 0.01) return;

    const bob = Math.sin(t * 2.8 + delay * 5) * 4;
    const tilt = ((angle + Math.sin(t * 2.1 + delay) * 1.8) * Math.PI) / 180;

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.rotate(tilt);
    ctx.scale(pop.scale, pop.scale);
    ctx.globalAlpha = pop.alpha;

    ctx.font = `800 ${opts.fontSize || 24}px "Plus Jakarta Sans", "DM Sans", sans-serif`;
    const fullText = (emoji ? emoji + ' ' : '') + text;
    const tw = ctx.measureText(fullText).width;
    const padX = opts.padX || 22;
    const boxW = Math.max(96, tw + padX * 2);
    const boxH = opts.boxH || 52;
    const rad = 16;

    // Sticker peel drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = stroke;
    ctx.beginPath();
    ctx.roundRect(-boxW / 2 - 5, -boxH / 2 - 5, boxW + 10, boxH + 10, rad + 4);
    ctx.fill();
    ctx.restore();

    // Inner colored badge
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, rad);
    ctx.fill();

    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fullText, 0, 1);

    ctx.restore();
  }

  // Draw animated vector sticker glyph (rocket, lightbulb, coin, bolt, heart, star, warning, check, shield, fire)
  function drawVectorSticker(ctx, kind, cx, cy, size, t, opts) {
    const o = opts || {};
    const pop = springPop(t, o.delay || 0.1, 0.55);
    if (pop.alpha <= 0.01) return;

    const bob = Math.sin(t * 3.1 + cx * 0.01) * (size * 0.04);
    const pulse = 1 + Math.sin(t * 4.2) * 0.035;
    const accent = o.accent || '#F59E0B';
    const accent2 = o.accent2 || '#38BDF8';
    const borderCol = o.stickerBorder || '#FFFFFF';

    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.rotate(((o.angle || 0) * Math.PI) / 180 + pop.rot * 0.015);
    ctx.scale(pop.scale * pulse, pop.scale * pulse);
    ctx.globalAlpha = pop.alpha;

    const r = size * 0.52;

    // White die-cut sticker halo behind badge
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.42)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = borderCol;
    ctx.beginPath();
    ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = o.plateBg || '#161E2E';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const s = size * 0.36;
    if (kind === 'rocket') {
      // Animated flame flicker
      const flicker = 1 + Math.sin(t * 24) * 0.25;
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.moveTo(-s * 0.22, s * 0.55);
      ctx.lineTo(0, s * (0.95 * flicker));
      ctx.lineTo(s * 0.22, s * 0.55);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#0B0E14';
      ctx.lineWidth = Math.max(3, size * 0.035);
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.95);
      ctx.quadraticCurveTo(s * 0.52, -s * 0.25, s * 0.36, s * 0.52);
      ctx.lineTo(-s * 0.36, s * 0.52);
      ctx.quadraticCurveTo(-s * 0.52, -s * 0.25, 0, -s * 0.95);
      ctx.fill();
      ctx.stroke();

      // Fins
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-s * 0.36, s * 0.2);
      ctx.lineTo(-s * 0.68, s * 0.65);
      ctx.lineTo(-s * 0.34, s * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(s * 0.36, s * 0.2);
      ctx.lineTo(s * 0.68, s * 0.65);
      ctx.lineTo(s * 0.34, s * 0.52);
      ctx.closePath();
      ctx.fill();

      // Window
      ctx.fillStyle = accent2;
      ctx.beginPath();
      ctx.arc(0, -s * 0.15, s * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'lightbulb' || kind === 'idea') {
      const glow = 0.45 + 0.35 * Math.sin(t * 6);
      ctx.fillStyle = `rgba(251, 191, 36, ${glow})`;
      ctx.beginPath();
      ctx.arc(0, -s * 0.15, s * 0.68, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FDE047';
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = Math.max(3, size * 0.035);
      ctx.beginPath();
      ctx.arc(0, -s * 0.18, s * 0.45, Math.PI * 0.78, Math.PI * 0.22);
      ctx.lineTo(s * 0.2, s * 0.52);
      ctx.lineTo(-s * 0.2, s * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Rays
      ctx.strokeStyle = accent;
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3 - Math.PI / 2;
        const r1 = s * 0.64;
        const r2 = s * (0.82 + 0.08 * Math.sin(t * 8 + i));
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r1, -s * 0.18 + Math.sin(ang) * r1);
        ctx.lineTo(Math.cos(ang) * r2, -s * 0.18 + Math.sin(ang) * r2);
        ctx.stroke();
      }
    } else if (kind === 'coin' || kind === 'money') {
      ctx.fillStyle = '#FBBF24';
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = Math.max(3, size * 0.04);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350F';
      ctx.font = `900 ${Math.round(s * 0.85)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, 2);
    } else if (kind === 'bolt' || kind === 'fast') {
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#0B0E14';
      ctx.lineWidth = Math.max(3, size * 0.035);
      ctx.beginPath();
      ctx.moveTo(s * 0.15, -s * 0.88);
      ctx.lineTo(-s * 0.45, s * 0.08);
      ctx.lineTo(s * 0.05, s * 0.08);
      ctx.lineTo(-s * 0.18, s * 0.88);
      ctx.lineTo(s * 0.48, -s * 0.12);
      ctx.lineTo(-s * 0.02, -s * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'check' || kind === 'win') {
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.74, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(5, size * 0.07);
      ctx.beginPath();
      ctx.moveTo(-s * 0.34, s * 0.02);
      ctx.lineTo(-s * 0.08, s * 0.32);
      ctx.lineTo(s * 0.38, -s * 0.28);
      ctx.stroke();
    } else if (kind === 'warning' || kind === 'alert') {
      ctx.fillStyle = '#F43F5E';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(3, size * 0.035);
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.76);
      ctx.lineTo(s * 0.74, s * 0.58);
      ctx.lineTo(-s * 0.74, s * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${Math.round(s * 0.7)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, s * 0.16);
    } else if (kind === 'robot' || kind === 'ai') {
      ctx.fillStyle = accent2;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = Math.max(3, size * 0.035);
      ctx.beginPath();
      ctx.roundRect(-s * 0.62, -s * 0.45, s * 1.24, s * 0.96, s * 0.22);
      ctx.fill();
      ctx.stroke();
      // Antenna
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.45);
      ctx.lineTo(0, -s * 0.78);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(0, -s * 0.82, s * 0.12, 0, Math.PI * 2);
      ctx.fill();
      // Eyes
      ctx.fillStyle = '#0F172A';
      const eyeH = (t % 3.2 > 3.05) ? s * 0.04 : s * 0.16;
      ctx.beginPath();
      ctx.ellipse(-s * 0.25, -s * 0.05, s * 0.12, eyeH, 0, 0, Math.PI * 2);
      ctx.ellipse(s * 0.25, -s * 0.05, s * 0.12, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();
      // Smile
      ctx.beginPath();
      ctx.arc(0, s * 0.14, s * 0.22, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    } else {
      // Star burst sticker fallback
      ctx.fillStyle = accent;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? s * 0.82 : s * 0.36;
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // Expressive die-cut sticker character (clean chunky limbs, expressive eyebrows, speech bubble, secondary bounce)
  function drawCharacterSticker(ctx, x, y, scale, t, opts) {
    const o = opts || {};
    const pose = o.pose || 'pointing';
    const enter = smooth((t + 0.05) / 0.35);
    if (enter <= 0.01) return;

    const speaking = Boolean(o.speaking);
    const ink = o.ink || '#FFFFFF';
    const outline = o.stickerHalo || 'rgba(11,14,20,0.9)';
    const accent = o.accent || '#F59E0B';
    const accent2 = o.accent2 || '#38BDF8';

    const bounce = pose === 'running'
      ? Math.abs(Math.sin(t * 9)) * -10
      : pose === 'celebrating'
      ? Math.abs(Math.sin(t * 7)) * -14
      : Math.sin(t * 3.1) * 4;
    const headBob = Math.sin(t * 3.4 + 0.6) * 2.5;
    const blink = (t % 3.4) > 3.24;

    ctx.save();
    ctx.translate(x, y + bounce);
    ctx.scale(scale * easeOutBack(enter, 1.4), scale * easeOutBack(enter, 1.4));
    ctx.globalAlpha = clamp01(enter * 2);

    // Subtle ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 128 - bounce * 0.4, 46, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw double-pass stroke for crisp sticker character clarity
    function drawBody(lw, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Legs
      ctx.beginPath();
      if (pose === 'running') {
        const stride = Math.sin(t * 9) * 24;
        ctx.moveTo(0, 56);
        ctx.lineTo(-20 + stride, 92);
        ctx.lineTo(-26 + stride, 122);
        ctx.moveTo(0, 56);
        ctx.lineTo(22 - stride, 92);
        ctx.lineTo(28 - stride, 122);
      } else {
        ctx.moveTo(0, 56);
        ctx.lineTo(-20, 120);
        ctx.moveTo(0, 56);
        ctx.lineTo(20, 120);
      }
      ctx.stroke();

      // Torso
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(0, 56);
      ctx.stroke();

      // Arms
      ctx.beginPath();
      if (pose === 'celebrating') {
        const wave = Math.sin(t * 10) * 10;
        ctx.moveTo(0, 2);
        ctx.lineTo(-34, -22);
        ctx.lineTo(-46, -54 + wave);
        ctx.moveTo(0, 2);
        ctx.lineTo(34, -22);
        ctx.lineTo(46, -54 - wave);
      } else if (pose === 'pointing') {
        const pointPulse = Math.sin(t * 5) * 4;
        ctx.moveTo(0, 2);
        ctx.lineTo(-28, 34);
        ctx.lineTo(-20, 58);
        ctx.moveTo(0, 2);
        ctx.lineTo(36, -12 + pointPulse);
        ctx.lineTo(66, -24 + pointPulse);
      } else if (pose === 'thinking') {
        ctx.moveTo(0, 2);
        ctx.lineTo(-28, 28);
        ctx.lineTo(-14, 52);
        ctx.moveTo(0, 2);
        ctx.lineTo(30, 18);
        ctx.lineTo(14, -24);
      } else if (pose === 'shocked') {
        ctx.moveTo(0, 2);
        ctx.lineTo(-36, -18);
        ctx.lineTo(-22, -46);
        ctx.moveTo(0, 2);
        ctx.lineTo(36, -18);
        ctx.lineTo(22, -46);
      } else if (pose === 'shrug') {
        ctx.moveTo(0, 2);
        ctx.lineTo(-28, 22);
        ctx.lineTo(-44, 2);
        ctx.moveTo(0, 2);
        ctx.lineTo(28, 22);
        ctx.lineTo(44, 2);
      } else {
        ctx.moveTo(0, 2);
        ctx.lineTo(-26, 36 + Math.sin(t * 3) * 4);
        ctx.moveTo(0, 2);
        ctx.lineTo(26, 36 - Math.sin(t * 3) * 4);
      }
      ctx.stroke();
    }

    drawBody(15, outline);
    drawBody(8, ink);

    // Accent scarf / tie for unmistakable craft
    ctx.strokeStyle = accent;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, -10);
    ctx.lineTo(12, -10);
    ctx.moveTo(3, -10);
    ctx.lineTo(8 + Math.sin(t * 5) * 4, 14);
    ctx.stroke();

    // Head
    ctx.save();
    ctx.translate(0, -48 + headBob);
    ctx.fillStyle = o.faceFill || '#161E2E';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = ink;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eyes
    ctx.fillStyle = ink;
    if (blink) {
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-16, -4);
      ctx.lineTo(-6, -4);
      ctx.moveTo(6, -4);
      ctx.lineTo(16, -4);
      ctx.stroke();
    } else {
      const lookX = pose === 'pointing' ? 2.5 : pose === 'thinking' ? -2 : 0;
      ctx.beginPath();
      ctx.arc(-11 + lookX, -5, 3.6, 0, Math.PI * 2);
      ctx.arc(11 + lookX, -5, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expressive eyebrows
    ctx.strokeStyle = accent2;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    if (pose === 'shocked') {
      ctx.moveTo(-17, -15);
      ctx.lineTo(-6, -18);
      ctx.moveTo(6, -18);
      ctx.lineTo(17, -15);
    } else if (pose === 'thinking') {
      ctx.moveTo(-16, -12);
      ctx.lineTo(-6, -14);
      ctx.moveTo(6, -17);
      ctx.lineTo(17, -13);
    } else {
      ctx.moveTo(-16, -13);
      ctx.lineTo(-6, -14);
      ctx.moveTo(6, -14);
      ctx.lineTo(16, -13);
    }
    ctx.stroke();

    // Animated talking mouth synced to speaking state
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineWidth = 3.5;
    if (speaking) {
      const open = 3 + Math.abs(Math.sin(t * 20)) * 7;
      ctx.beginPath();
      ctx.ellipse(0, 12, 8, open, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (pose === 'shocked') {
      ctx.beginPath();
      ctx.arc(0, 13, 6.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pose === 'celebrating' || pose === 'pointing') {
      ctx.beginPath();
      ctx.arc(0, 9, 10, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-7, 12);
      ctx.quadraticCurveTo(0, 15, 7, 12);
      ctx.stroke();
    }

    ctx.restore();

    // Floating reaction sparkle near head for celebrating / shocked / thinking
    if (pose === 'celebrating') {
      for (let i = 0; i < 4; i++) {
        const ang = -Math.PI / 2 + (i - 1.5) * 0.55;
        const dist = 54 + ((t * 40 + i * 12) % 28);
        ctx.fillStyle = i % 2 === 0 ? accent : accent2;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * dist, -62 + Math.sin(ang) * dist * 0.65, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pose === 'thinking') {
      ctx.fillStyle = accent;
      ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('?', 42, -74 + Math.sin(t * 4) * 5);
    } else if (pose === 'shocked') {
      ctx.fillStyle = '#F43F5E';
      ctx.font = '900 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('!', 42, -76 + Math.sin(t * 10) * 3);
    }

    // Optional attached speech sticker label
    if (o.label) {
      drawStickerChip(ctx, {
        x: 0,
        y: 162,
        text: o.label,
        t,
        delay: 0.15,
        bg: accent,
        fg: '#0B0E14',
        fontSize: 20,
        boxH: 40,
        angle: -2,
      });
    }

    ctx.restore();
  }

  // Ambient floating kinetic particles / confetti bursts
  function drawAmbientParticles(ctx, w, h, t, accent, accent2, mode) {
    const count = mode === 'burst' ? 18 : 12;
    for (let i = 0; i < count; i++) {
      const seed = (i * 9301 + 49297) % 233280;
      const rx = (seed % 1000) / 1000;
      const ry = ((seed * 7) % 1000) / 1000;
      const px = (rx * w + Math.sin(t * 0.8 + i) * 28) % w;
      const py = (ry * h - t * (18 + (i % 4) * 9) + h * 10) % h;
      const r = mode === 'burst' ? 4 + (i % 3) * 2 : 2.5 + (i % 3) * 1.4;
      ctx.save();
      ctx.globalAlpha = mode === 'burst' ? 0.28 : 0.14;
      ctx.fillStyle = i % 2 === 0 ? accent : accent2;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  root.TechPulseStickers = {
    springPop,
    drawStickerChip,
    drawVectorSticker,
    drawCharacterSticker,
    drawAmbientParticles,
  };
})(typeof window !== 'undefined' ? window : globalThis);
