export const STICKER_SHOWCASE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Real-Time Sticker & Motion Showcase Reel</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #0e131d;
      color: #f8fafc;
      font-family: 'Plus Jakarta Sans', 'DM Sans', system-ui, -apple-system, sans-serif;
    }
    canvas#stage { width: 100%; height: 100%; display: block; }
  </style>
</head>
<body>
  <canvas id="stage" width="1080" height="1920"></canvas>
  <script>
    window.SCENES = [
      {
        id: 'hook',
        narration: 'Why do flat slides lose viewers in two seconds while lively sticker animations hook them instantly?',
        voice_style: 'urgent, curious, lively pacing',
        dur: 4.8,
        headline: 'FLAT SLIDES DIE FAST',
        subline: 'Real motion holds attention',
        pose: 'shocked',
        chip: '2 SEC DROP-OFF'
      },
      {
        id: 'motion',
        narration: 'Because our eyes track spring physics, bouncing stickers, and characters reacting right on the spoken beat.',
        voice_style: 'warm expressive storyteller',
        dur: 5.0,
        headline: 'SPRING + CHARACTER',
        subline: 'Synced frame by frame at 30fps',
        pose: 'pointing',
        chip: 'WORD-SYNCED'
      },
      {
        id: 'proof',
        narration: 'Even a single comparison feels alive when numbers count up smoothly and the winner celebrates.',
        voice_style: 'confident upbeat closing',
        dur: 5.2,
        headline: '3X LONGER RETENTION',
        subline: 'Motion vs static slides',
        pose: 'celebrating',
        chip: '+210% WATCH TIME',
        bars: [
          { label: 'Static Slides', value: 28, max: 100, color: '#64748B' },
          { label: 'HTML Stickers', value: 89, max: 100, color: '#F59E0B' }
        ]
      }
    ];

    const STARTS = {};
    const DURS = {};
    window.TOTAL = 0;

    window.setTimeline = function (durations) {
      let cur = 0;
      window.SCENES.forEach((sc, i) => {
        const d = (Array.isArray(durations) && Number(durations[i])) || sc.dur || 4.8;
        STARTS[sc.id] = cur;
        DURS[sc.id] = Math.max(1.2, d);
        cur += DURS[sc.id];
      });
      window.TOTAL = cur;
      return cur;
    };
    window.A = id => STARTS[id] || 0;
    window.D = id => DURS[id] || 4.8;

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function smooth(t) { const x = clamp01(t); return x * x * (3 - 2 * x); }
    function easeOutBack(t) { const x = clamp01(t) - 1; return 1 + 2.75 * x * x * x + 1.75 * x * x; }

    function drawStickerBadge(ctx, cx, cy, label, bg, fg, t, delay, angleDeg) {
      const p = clamp01((t - delay) / 0.42);
      if (p <= 0.01) return;
      const sc = easeOutBack(p);
      const bob = Math.sin(t * 3.1 + delay * 4) * 5;
      ctx.save();
      ctx.translate(cx, cy + bob);
      ctx.rotate((angleDeg * Math.PI) / 180);
      ctx.scale(sc, sc);
      ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
      const w = Math.max(140, ctx.measureText(label).width + 48);
      const h = 60;
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.roundRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, 20); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 16); ctx.fill();
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 2);
      ctx.restore();
    }

    function drawHeroCharacter(ctx, cx, cy, scale, pose, t, speaking) {
      const blink = (t % 3.2) > 3.05;
      const bounce = pose === 'celebrating' ? Math.abs(Math.sin(t * 7)) * -18 : Math.sin(t * 3.4) * 6;
      ctx.save();
      ctx.translate(cx, cy + bounce);
      ctx.scale(scale, scale);

      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(0, 132 - bounce * 0.4, 52, 12, 0, 0, Math.PI * 2); ctx.fill();

      function limbs(lw, col) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 56); ctx.lineTo(-22, 122);
        ctx.moveTo(0, 56); ctx.lineTo(22, 122);
        ctx.moveTo(0, -14); ctx.lineTo(0, 56);
        if (pose === 'celebrating') {
          const wv = Math.sin(t * 10) * 12;
          ctx.moveTo(0, 4); ctx.lineTo(-36, -24); ctx.lineTo(-48, -56 + wv);
          ctx.moveTo(0, 4); ctx.lineTo(36, -24); ctx.lineTo(48, -56 - wv);
        } else if (pose === 'pointing') {
          const p = Math.sin(t * 5) * 5;
          ctx.moveTo(0, 4); ctx.lineTo(-28, 38);
          ctx.moveTo(0, 4); ctx.lineTo(38, -10 + p); ctx.lineTo(72, -24 + p);
        } else {
          ctx.moveTo(0, 4); ctx.lineTo(-36, -22); ctx.lineTo(-22, -48);
          ctx.moveTo(0, 4); ctx.lineTo(36, -22); ctx.lineTo(22, -48);
        }
        ctx.stroke();
      }
      limbs(18, '#0B0E14');
      limbs(9, '#F8FAFC');

      ctx.strokeStyle = '#F59E0B'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-14, -10); ctx.lineTo(14, -10); ctx.moveTo(4, -10); ctx.lineTo(10 + Math.sin(t * 5) * 4, 16); ctx.stroke();

      ctx.translate(0, -48 + Math.sin(t * 3.8) * 3);
      ctx.fillStyle = '#161E2E';
      ctx.strokeStyle = '#0B0E14'; ctx.lineWidth = 16;
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#F8FAFC'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#F8FAFC';
      if (blink) {
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(-16, -4); ctx.lineTo(-6, -4); ctx.moveTo(6, -4); ctx.lineTo(16, -4); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(-11, -5, 4, 0, Math.PI * 2); ctx.arc(11, -5, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#F59E0B';
      if (speaking) {
        ctx.beginPath(); ctx.ellipse(0, 12, 8, 3 + Math.abs(Math.sin(t * 20)) * 7, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = '#F59E0B'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, 8, 10, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      }
      ctx.restore();
    }

    function fitCanvas() {
      const canvas = document.getElementById('stage');
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        if (rect.width > rect.height) {
          if (canvas.width !== 1920 || canvas.height !== 1080) { canvas.width = 1920; canvas.height = 1080; }
        } else {
          if (canvas.width !== 1080 || canvas.height !== 1920) { canvas.width = 1080; canvas.height = 1920; }
        }
      }
      return canvas;
    }

    window.seek = function (t) {
      const canvas = fitCanvas();
      const ctx = canvas.getContext('2d');
      const W = canvas.width, H = canvas.height;
      const isVert = H > W;
      const clampedT = Math.max(0, Math.min(window.TOTAL, Number(t) || 0));

      let active = window.SCENES[0];
      let localT = clampedT;
      let dur = D(active.id);
      for (let i = 0; i < window.SCENES.length; i++) {
        const sc = window.SCENES[i];
        const st = A(sc.id), d = D(sc.id);
        if (clampedT < st + d || i === window.SCENES.length - 1) {
          active = sc; localT = Math.max(0, clampedT - st); dur = d; break;
        }
      }

      ctx.fillStyle = '#0E131D';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1.5;
      for (let gx = 0; gx < W; gx += 64) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
      for (let gy = 0; gy < H; gy += 64) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

      for (let i = 0; i < 14; i++) {
        const px = ((i * 197 + clampedT * 24) % W);
        const py = ((i * 313 - clampedT * 32 + H * 4) % H);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(245,158,11,0.18)' : 'rgba(56,189,248,0.18)';
        ctx.beginPath(); ctx.arc(px, py, 4 + (i % 3) * 2, 0, Math.PI * 2); ctx.fill();
      }

      const enter = smooth(localT / 0.35);
      ctx.save();
      ctx.globalAlpha = enter;

      ctx.textAlign = 'center';
      ctx.fillStyle = '#F8FAFC';
      ctx.font = \`900 \${isVert ? 86 : 92}px "Plus Jakarta Sans", system-ui, sans-serif\`;
      ctx.fillText(active.headline, W / 2, isVert ? 270 : 190);
      ctx.fillStyle = '#94A3B8';
      ctx.font = \`600 \${isVert ? 34 : 36}px "DM Sans", system-ui, sans-serif\`;
      ctx.fillText(active.subline, W / 2, isVert ? 340 : 255);

      if (Array.isArray(active.bars)) {
        const bx = isVert ? 120 : 160;
        const bw = isVert ? W - 240 : W * 0.44;
        const by = isVert ? 540 : 410;
        active.bars.forEach((b, idx) => {
          const prog = smooth((localT - 0.25 - idx * 0.22) / 0.85);
          const rowY = by + idx * 130;
          ctx.textAlign = 'left'; ctx.fillStyle = '#E2E8F0'; ctx.font = '700 32px "DM Sans", sans-serif';
          ctx.fillText(b.label, bx, rowY);
          ctx.textAlign = 'right'; ctx.fillStyle = b.color; ctx.font = '800 34px "JetBrains Mono", monospace';
          ctx.fillText(Math.round(b.value * prog) + '%', bx + bw, rowY);
          ctx.fillStyle = '#1E293B'; ctx.beginPath(); ctx.roundRect(bx, rowY + 22, bw, 36, 12); ctx.fill();
          ctx.fillStyle = b.color; ctx.beginPath(); ctx.roundRect(bx, rowY + 22, Math.max(16, bw * (b.value / b.max) * prog), 36, 12); ctx.fill();
        });
      }

      drawStickerBadge(
        ctx,
        isVert ? W / 2 : W * 0.72,
        isVert ? (active.bars ? 920 : 620) : 290,
        active.chip,
        '#F59E0B',
        '#0B0E14',
        localT,
        0.18,
        -3
      );

      drawHeroCharacter(
        ctx,
        isVert ? W / 2 : W * 0.72,
        isVert ? 1240 : 590,
        isVert ? 1.85 : 1.55,
        active.pose,
        clampedT,
        localT > 0.15 && localT < dur - 0.35
      );

      const words = String(active.narration || '').split(/\\s+/).filter(Boolean);
      if (words.length) {
        const wordsPerWin = isVert ? 5 : 8;
        const speechFrac = clamp01(localT / Math.max(0.5, dur * 0.92));
        const activeWordIdx = Math.min(words.length - 1, Math.floor(speechFrac * words.length));
        const winStart = Math.floor(activeWordIdx / wordsPerWin) * wordsPerWin;
        const winWords = words.slice(winStart, winStart + wordsPerWin);
        const capY = isVert ? H - 230 : H - 96;
        ctx.font = \`800 \${isVert ? 42 : 36}px "Plus Jakarta Sans", sans-serif\`;
        const joined = winWords.join(' ');
        const pillW = Math.min(W - 80, ctx.measureText(joined).width + 72);
        ctx.fillStyle = 'rgba(11,14,20,0.92)';
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(W / 2 - pillW / 2, capY - 40, pillW, 80, 18); ctx.fill(); ctx.stroke();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        let cursorX = W / 2 - ctx.measureText(joined).width / 2;
        const spaceW = ctx.measureText(' ').width;
        winWords.forEach((w, wi) => {
          const isCur = winStart + wi === activeWordIdx;
          ctx.fillStyle = isCur ? '#FBBF24' : '#F8FAFC';
          ctx.fillText(w, cursorX, capY + 2);
          cursorX += ctx.measureText(w).width + spaceW;
        });
      }
      ctx.restore();
    };

    window.setTimeline([4.8, 5.0, 5.2]);
    window.seek(0);
  </script>
</body>
</html>`;
