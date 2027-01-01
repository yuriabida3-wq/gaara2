/* TechPulse Studio — Procedural Stickman & Whiteboard Explainer Engine (Zero-Dependency Canvas 2D)
 * Inspired by declarative, word-anchored minimal vector animation (1-4 keywords, >=55% breathing space).
 * Works identically in browser preview and deterministic headless MP4 rendering on GitHub Actions.
 */
(function (root) {
  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function smooth(v) {
    const x = clamp01(v);
    return x * x * (3 - 2 * x);
  }

  function easeOutBack(v) {
    const x = clamp01(v);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '#1E2228').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return `rgba(30, 34, 40, ${alpha})`;
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }

  function findWordTime(words, sceneStart, anchorWord, duration, fallbackPct) {
    if (anchorWord && Array.isArray(words) && words.length > 0) {
      const target = String(anchorWord).toLowerCase().replace(/[^a-z0-9]/g, '');
      if (target) {
        for (let i = 0; i < words.length; i++) {
          const w = String(words[i].word || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          if (w === target || (w && w.includes(target))) {
            return Math.max(0.08, Math.min(duration - 0.3, Number(words[i].start || 0) - Number(sceneStart || 0)));
          }
        }
      }
    }
    return Math.max(0.18, Math.min(1.2, duration * (fallbackPct || 0.18)));
  }

  function shortCue(text, maxWords) {
    const raw = String(text || '').trim();
    if (!raw) return '';
    const words = raw.split(/\s+/).filter(Boolean);
    return words.slice(0, maxWords || 5).join(' ');
  }

  function pickIcon(scene) {
    if (scene.icon && scene.icon !== 'auto') return scene.icon;
    const blob = `${scene.data?.headline || ''} ${scene.narration || ''} ${scene.broll_query || ''}`.toLowerCase();
    if (/(football|soccer|goal|match|ball)/.test(blob)) return 'soccer';
    if (/(robot|optimus|humanoid|bot|android)/.test(blob)) return 'robot';
    if (/(rocket|starship|space|orbit|mars|launch)/.test(blob)) return 'rocket';
    if (/(cost|price|dollar|\$|money|profit|revenue|bill)/.test(blob)) return 'coin';
    if (/(factory|work|shift|warehouse|build|job)/.test(blob)) return 'factory';
    if (/(time|year|hour|clock|fast|slow|wait|battery)/.test(blob)) return 'clock';
    if (/(catch|warn|risk|limit|caveat|problem|fail)/.test(blob)) return 'warning';
    if (/(grow|rise|up|boost|jump|faster)/.test(blob)) return 'chart_up';
    if (/(drop|fall|down|loss|cut|lower)/.test(blob)) return 'chart_down';
    if (/(idea|think|point|why|insight)/.test(blob)) return 'lightbulb';
    if (/(brain|ai|model|compute|learn|decide|see)/.test(blob)) return 'brain';
    if (/(vs|compare|battle|beat|win)/.test(blob)) return 'scale';
    if (/(real|proof|true|verified|yes)/.test(blob)) return 'check';
    if (/(fake|no |never|not |zero|none)/.test(blob)) return 'cross';
    return 'bolt';
  }

  function pickPose(scene) {
    if (scene.stickman_pose) return scene.stickman_pose;
    const t = scene.type || '';
    const blob = `${scene.data?.headline || ''} ${scene.narration || ''}`.toLowerCase();
    if (t === 'hook_slam') return 'shocked';
    if (t === 'vs_battle' || t === 'bench_race') return 'pointing';
    if (t === 'big_stat' && /(catch|not |zero|no )/.test(blob)) return 'shrug';
    if (t === 'big_stat') return 'shocked';
    if (t === 'headline_zoom' || t === 'tweet_card') return 'thinking';
    if (t === 'chapter_bumper') return 'running';
    if (/(catch|honest|estimate|shrug|leaves out)/.test(blob)) return 'shrug';
    return 'pointing';
  }

  function fontFor(style) {
    if (style === 'hand') return '"Comic Neue", "Chalkboard SE", "Marker Felt", "DM Sans", sans-serif';
    if (style === 'editorial') return 'Georgia, "Times New Roman", serif';
    if (style === 'mono') return '"JetBrains Mono", ui-monospace, monospace';
    if (style === 'bold') return '"Anton", Impact, "Arial Narrow", sans-serif';
    return '"DM Sans", system-ui, -apple-system, sans-serif';
  }

  // Slight deterministic organic wobble (never random jitter per frame!)
  function sketchLine(ctx, x1, y1, x2, y2, prog, ink, width) {
    const p = clamp01(prog);
    if (p <= 0) return;
    const ex = x1 + (x2 - x1) * p;
    const ey = y1 + (y2 - y1) * p;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = width || 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + ex) * 0.5, (y1 + ey) * 0.5 - 2.5, ex, ey);
    ctx.stroke();
    ctx.restore();
  }

  function sketchArrow(ctx, x1, y1, x2, y2, prog, color, width) {
    const p = clamp01(prog);
    if (p <= 0) return;
    sketchLine(ctx, x1, y1, x2, y2, p, color, width || 5);
    if (p > 0.85) {
      const headP = smooth((p - 0.85) / 0.15);
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const len = 18 * headP;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width || 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x2 - len * Math.cos(ang - 0.55), y2 - len * Math.sin(ang - 0.55));
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2 - len * Math.cos(ang + 0.55), y2 - len * Math.sin(ang + 0.55));
      ctx.stroke();
      ctx.restore();
    }
  }

  function sketchUnderline(ctx, x, y, w, prog, color) {
    const p = clamp01(prog);
    if (p <= 0) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w * 0.5 * p, y + 6, x + w * p, y - 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawPaperBackdrop(ctx, w, h, theme, isWhiteboard) {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    if (theme.visual_style === 'chalkboard') {
      // Soft chalk-dust erased clouds for authentic classroom slate texture
      const clouds = [
        [w * 0.22, h * 0.28, Math.max(w, h) * 0.36, 0.045],
        [w * 0.72, h * 0.62, Math.max(w, h) * 0.42, 0.04],
        [w * 0.48, h * 0.14, Math.max(w, h) * 0.28, 0.032],
      ];
      clouds.forEach(([cx, cy, rad, al]) => {
        const cg = ctx.createRadialGradient(cx, cy, 12, cx, cy, rad);
        cg.addColorStop(0, `rgba(245, 241, 230, ${al})`);
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(0, 0, w, h);
      });
      // Subtle rounded chalk border frame stopping cleanly above caption band
      const bottomPad = h > w ? 340 : 118;
      ctx.save();
      ctx.strokeStyle = hexToRgba(theme.text, 0.16);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(26, 26, w - 52, Math.max(180, h - 26 - bottomPad), 18);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Subtle paper grain dots / faint grid for explainer authenticity
    const gridColor = theme.mode === 'dark' ? 'rgba(255,255,255,0.045)' : 'rgba(30,34,40,0.05)';
    const step = isWhiteboard ? 56 : 72;
    ctx.save();
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = step; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = step; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.restore();

    // Soft top-corner accent wash (light, unobtrusive)
    const grad = ctx.createRadialGradient(w * 0.85, h * 0.14, 10, w * 0.85, h * 0.14, Math.max(w, h) * 0.55);
    grad.addColorStop(0, hexToRgba(theme.accent, theme.mode === 'dark' ? 0.14 : 0.08));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  function drawStickman(ctx, x, y, scale, t, pose, theme, enterP, isSpeaking) {
    const ink = theme.text;
    const accent = theme.accent;
    const breathe = Math.sin(t * 2.8) * 3;
    const bob = pose === 'running' ? Math.abs(Math.sin(t * 9.5)) * -14 : pose === 'celebrating' ? Math.abs(Math.sin(t * 6.5)) * -16 : breathe;
    const blink = (t % 3.6) > 3.45;
    const s = scale * (0.86 + 0.14 * easeOutBack(enterP));
    const headTilt = pose === 'thinking' ? 0.08 : pose === 'shrug' ? -0.07 : pose === 'pointing' ? -0.04 : Math.sin(t * 2.2) * 0.03;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.globalAlpha = clamp01(0.4 + enterP * 0.6);

    // Contact shadow
    ctx.fillStyle = hexToRgba(ink, theme.mode === 'dark' ? 0.22 : 0.08);
    ctx.beginPath();
    ctx.ellipse(0, 178, pose === 'running' ? 54 : 46, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const hipX = 0;
    const hipY = 74 + bob * 0.65;
    const lean = pose === 'pointing' ? 14 : pose === 'running' ? 22 : pose === 'shocked' ? -14 : pose === 'thinking' ? 6 : 0;
    const shX = lean;
    const shY = -28 + bob;
    const headX = shX + (pose === 'thinking' ? 6 : pose === 'shocked' ? -4 : 0);
    const headY = shY - 56;

    // Legs
    let lKnee = [-22, 126], lFoot = [-28, 175];
    let rKnee = [22, 126], rFoot = [30, 175];
    if (pose === 'running') {
      const ph = Math.sin(t * 9.5);
      lKnee = [ph * 36, 122];
      lFoot = [ph * 60 - 12, 172 - Math.max(0, -ph) * 24];
      rKnee = [-ph * 36, 122];
      rFoot = [-ph * 60 + 12, 172 - Math.max(0, ph) * 24];
    } else if (pose === 'shocked') {
      lFoot = [-40, 175];
      rFoot = [42, 175];
    } else if (pose === 'pointing') {
      lFoot = [-32, 175];
      rFoot = [38, 175];
    }
    ctx.beginPath();
    ctx.moveTo(hipX, hipY); ctx.quadraticCurveTo(lKnee[0] * 1.08, lKnee[1], lFoot[0], lFoot[1]);
    ctx.moveTo(hipX, hipY); ctx.quadraticCurveTo(rKnee[0] * 1.08, rKnee[1], rFoot[0], rFoot[1]);
    ctx.stroke();

    // Small oval feet
    ctx.beginPath();
    ctx.ellipse(lFoot[0] + 6, lFoot[1], 11, 5.5, 0, 0, Math.PI * 2);
    ctx.ellipse(rFoot[0] + 6, rFoot[1], 11, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Torso (slender organic ink stroke)
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.quadraticCurveTo(shX * 0.4, (shY + hipY) * 0.5, hipX, hipY);
    ctx.stroke();

    // Arms
    let lElbow = [shX - 38, shY + 38], lHand = [shX - 46, shY + 86];
    let rElbow = [shX + 38, shY + 38], rHand = [shX + 46, shY + 86];
    const wave = Math.sin(t * 4.4) * 8;
    if (pose === 'pointing') {
      lElbow = [shX - 54, shY + 14]; lHand = [shX - 114, shY - 8 + wave * 0.7];
      rElbow = [shX + 34, shY + 44]; rHand = [shX + 24, shY + 88];
    } else if (pose === 'thinking') {
      lElbow = [shX - 24, shY + 52]; lHand = [shX + 18, shY + 46];
      rElbow = [shX + 42, shY + 26]; rHand = [headX + 22, headY + 24 + wave * 0.25];
    } else if (pose === 'celebrating') {
      lElbow = [shX - 44, shY - 22]; lHand = [shX - 66, shY - 76 + wave];
      rElbow = [shX + 44, shY - 22]; rHand = [shX + 66, shY - 76 - wave];
    } else if (pose === 'shocked') {
      lElbow = [shX - 58, shY + 8]; lHand = [shX - 72, shY - 40];
      rElbow = [shX + 58, shY + 8]; rHand = [shX + 72, shY - 40];
    } else if (pose === 'shrug') {
      lElbow = [shX - 46, shY + 36]; lHand = [shX - 76, shY + 4 + wave * 0.4];
      rElbow = [shX + 46, shY + 36]; rHand = [shX + 76, shY + 4 + wave * 0.4];
    } else if (pose === 'running') {
      const ph = Math.sin(t * 9.5);
      lElbow = [shX - ph * 34, shY + 34]; lHand = [shX - ph * 52, shY + 6];
      rElbow = [shX + ph * 34, shY + 34]; rHand = [shX + ph * 52, shY + 6];
    }
    ctx.beginPath();
    ctx.moveTo(shX, shY + 6); ctx.quadraticCurveTo(lElbow[0], lElbow[1], lHand[0], lHand[1]);
    ctx.moveTo(shX, shY + 6); ctx.quadraticCurveTo(rElbow[0], rElbow[1], rHand[0], rHand[1]);
    ctx.stroke();

    // Hands
    ctx.beginPath();
    ctx.arc(lHand[0], lHand[1], 7, 0, Math.PI * 2);
    ctx.arc(rHand[0], rHand[1], 7, 0, Math.PI * 2);
    ctx.fill();

    // Head group with subtle expressive tilt
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(headTilt);

    // Head (clean round outline filled with background)
    ctx.fillStyle = theme.bg;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Signature twin hair tufts
    ctx.beginPath();
    ctx.moveTo(-8, -37);
    ctx.quadraticCurveTo(-18, -56, -2, -50);
    ctx.moveTo(2, -37);
    ctx.quadraticCurveTo(14, -58, 18, -46);
    ctx.stroke();

    // Expressive face (eyes + brows + animated speaking mouth)
    ctx.fillStyle = ink;
    const eyeY = -4;
    if (blink) {
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-14, eyeY); ctx.lineTo(-4, eyeY);
      ctx.moveTo(6, eyeY); ctx.lineTo(16, eyeY);
      ctx.stroke();
    } else {
      const eyeH = pose === 'shocked' ? 9.5 : 7;
      ctx.beginPath();
      ctx.ellipse(-8, eyeY, 4.4, eyeH, 0, 0, Math.PI * 2);
      ctx.ellipse(11, eyeY, 4.4, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Eyebrows
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    if (pose === 'shocked') {
      ctx.moveTo(-16, eyeY - 16); ctx.quadraticCurveTo(-8, eyeY - 22, -1, eyeY - 16);
      ctx.moveTo(3, eyeY - 16); ctx.quadraticCurveTo(11, eyeY - 22, 19, eyeY - 16);
    } else if (pose === 'thinking' || pose === 'shrug') {
      ctx.moveTo(-15, eyeY - 12); ctx.lineTo(-3, eyeY - 10);
      ctx.moveTo(4, eyeY - 15); ctx.lineTo(18, eyeY - 19);
    } else {
      ctx.moveTo(-15, eyeY - 13); ctx.lineTo(-3, eyeY - 13);
      ctx.moveTo(4, eyeY - 13); ctx.lineTo(18, eyeY - 13);
    }
    ctx.stroke();

    // Mouth with subtle lip motion while narrating
    const talk = isSpeaking ? Math.abs(Math.sin(t * 14)) : 0;
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (pose === 'shocked') {
      ctx.ellipse(2, 18, 9, 10 + talk * 3.5, 0, 0, Math.PI * 2);
    } else if (pose === 'celebrating') {
      ctx.arc(2, 10, 14, 0.15, Math.PI - 0.15);
      if (talk > 0.35) {
        ctx.moveTo(-9, 15); ctx.lineTo(13, 15);
      }
    } else if (pose === 'shrug') {
      ctx.moveTo(-10, 17);
      ctx.quadraticCurveTo(2, 11 + talk * 4, 13, 18);
    } else if (pose === 'thinking') {
      ctx.moveTo(-6, 16); ctx.lineTo(11, 14 + talk * 2);
    } else {
      if (talk > 0.45) {
        ctx.ellipse(2, 15, 7.5, 3 + talk * 4.5, 0, 0, Math.PI * 2);
      } else {
        ctx.arc(2, 11, 10, 0.2, Math.PI - 0.2);
      }
    }
    ctx.stroke();
    ctx.restore();

    // Accent spark / reaction marks
    if (pose === 'shocked') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(headX - 50, headY - 34); ctx.lineTo(headX - 68, headY - 46);
      ctx.moveTo(headX - 54, headY - 12); ctx.lineTo(headX - 74, headY - 14);
      ctx.moveTo(headX + 52, headY - 34); ctx.lineTo(headX + 70, headY - 48);
      ctx.stroke();
    } else if (pose === 'thinking') {
      ctx.fillStyle = accent;
      const dt = (t * 2) % 3;
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = clamp01(enterP) * (dt > i ? 1 : 0.28);
        ctx.beginPath();
        ctx.arc(headX + 48 + i * 16, headY - 24 - i * 12, 4 + i * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawIcon(ctx, icon, cx, cy, size, p, theme) {
    const k = easeOutBack(p);
    if (k <= 0.01) return;
    const ink = theme.text;
    const accent = theme.accent;
    const accent2 = theme.accent2 || accent;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(k, k);

    // Soft circular sticker backing
    ctx.fillStyle = hexToRgba(accent, theme.mode === 'dark' ? 0.16 : 0.1);
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.64, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = ink;
    ctx.fillStyle = accent;
    ctx.lineWidth = Math.max(4, size * 0.065);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const r = size * 0.44;
    if (icon === 'coin') {
      ctx.fillStyle = hexToRgba(accent2, 0.24);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = `700 ${Math.round(size * 0.48)}px ${fontFor('clean')}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, 2);
    } else if (icon === 'clock') {
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.58); ctx.moveTo(0, 0); ctx.lineTo(r * 0.42, r * 0.18); ctx.stroke();
    } else if (icon === 'check') {
      ctx.strokeStyle = accent2;
      ctx.lineWidth = Math.max(6, size * 0.095);
      ctx.beginPath(); ctx.moveTo(-r * 0.65, 2); ctx.lineTo(-r * 0.15, r * 0.5); ctx.lineTo(r * 0.72, -r * 0.5); ctx.stroke();
    } else if (icon === 'cross') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(6, size * 0.095);
      ctx.beginPath(); ctx.moveTo(-r * 0.52, -r * 0.52); ctx.lineTo(r * 0.52, r * 0.52);
      ctx.moveTo(r * 0.52, -r * 0.52); ctx.lineTo(-r * 0.52, r * 0.52); ctx.stroke();
    } else if (icon === 'warning') {
      ctx.fillStyle = hexToRgba(accent, 0.22);
      ctx.beginPath(); ctx.moveTo(0, -r * 0.9); ctx.lineTo(r * 0.9, r * 0.72); ctx.lineTo(-r * 0.9, r * 0.72); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.3); ctx.lineTo(0, r * 0.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, r * 0.46, 3.5, 0, Math.PI * 2); ctx.fillStyle = accent; ctx.fill();
    } else if (icon === 'lightbulb') {
      ctx.beginPath(); ctx.arc(0, -r * 0.16, r * 0.55, Math.PI * 0.75, Math.PI * 0.25, false);
      ctx.lineTo(r * 0.28, r * 0.58); ctx.lineTo(-r * 0.28, r * 0.58); ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.beginPath(); ctx.moveTo(0, -r * 1.1); ctx.lineTo(0, -r * 0.9);
      ctx.moveTo(r * 0.9, -r * 0.2); ctx.lineTo(r * 0.72, -r * 0.2);
      ctx.moveTo(-r * 0.9, -r * 0.2); ctx.lineTo(-r * 0.72, -r * 0.2); ctx.stroke();
    } else if (icon === 'chart_up' || icon === 'chart_down') {
      ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.75); ctx.lineTo(-r * 0.8, r * 0.72); ctx.lineTo(r * 0.85, r * 0.72); ctx.stroke();
      ctx.strokeStyle = icon === 'chart_up' ? accent2 : accent;
      ctx.beginPath();
      if (icon === 'chart_up') {
        ctx.moveTo(-r * 0.58, r * 0.45); ctx.lineTo(-r * 0.1, r * 0.05); ctx.lineTo(r * 0.22, r * 0.2); ctx.lineTo(r * 0.72, -r * 0.48);
      } else {
        ctx.moveTo(-r * 0.58, -r * 0.42); ctx.lineTo(-r * 0.1, 0); ctx.lineTo(r * 0.22, -r * 0.14); ctx.lineTo(r * 0.72, r * 0.48);
      }
      ctx.stroke();
    } else if (icon === 'robot') {
      ctx.beginPath(); ctx.roundRect(-r * 0.7, -r * 0.52, r * 1.4, r * 1.18, 12); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -r * 0.52); ctx.lineTo(0, -r * 0.92); ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(0, -r * 0.96, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.04, 6, 0, Math.PI * 2); ctx.arc(r * 0.28, -r * 0.04, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-r * 0.28, r * 0.3); ctx.lineTo(r * 0.28, r * 0.3); ctx.stroke();
    } else if (icon === 'soccer') {
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = ink;
      const pts = [];
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const px = Math.cos(a) * r * 0.36, py = Math.sin(a) * r * 0.36;
        pts.push([px, py, a]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.lineWidth = Math.max(3, size * 0.036);
      pts.forEach(([px, py, a]) => {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94);
        ctx.stroke();
      });
    } else if (icon === 'rocket') {
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * 0.65, -r * 0.1, r * 0.42, r * 0.62);
      ctx.lineTo(-r * 0.42, r * 0.62); ctx.quadraticCurveTo(-r * 0.65, -r * 0.1, 0, -r); ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(0, -r * 0.12, r * 0.18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-r * 0.25, r * 0.65); ctx.lineTo(0, r * 1.05); ctx.lineTo(r * 0.25, r * 0.65); ctx.fill();
    } else if (icon === 'factory') {
      ctx.beginPath();
      ctx.moveTo(-r * 0.8, r * 0.7); ctx.lineTo(-r * 0.8, -r * 0.15); ctx.lineTo(-r * 0.25, r * 0.15);
      ctx.lineTo(-r * 0.25, -r * 0.15); ctx.lineTo(r * 0.3, r * 0.15); ctx.lineTo(r * 0.3, -r * 0.68);
      ctx.lineTo(r * 0.78, -r * 0.68); ctx.lineTo(r * 0.78, r * 0.7); ctx.closePath(); ctx.stroke();
    } else if (icon === 'scale') {
      ctx.beginPath(); ctx.moveTo(0, -r * 0.68); ctx.lineTo(0, r * 0.72);
      ctx.moveTo(-r * 0.42, r * 0.72); ctx.lineTo(r * 0.42, r * 0.72);
      ctx.moveTo(-r * 0.78, -r * 0.36); ctx.lineTo(r * 0.78, -r * 0.52); ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.beginPath(); ctx.arc(-r * 0.68, r * 0.08, r * 0.26, 0, Math.PI);
      ctx.arc(r * 0.68, -r * 0.08, r * 0.26, 0, Math.PI); ctx.stroke();
    } else if (icon === 'brain') {
      ctx.beginPath();
      ctx.arc(-r * 0.26, -r * 0.12, r * 0.36, Math.PI * 0.5, Math.PI * 1.65);
      ctx.arc(r * 0.26, -r * 0.12, r * 0.36, Math.PI * 1.35, Math.PI * 0.5);
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -r * 0.52); ctx.lineTo(0, r * 0.54); ctx.stroke();
    } else {
      // bolt
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(r * 0.16, -r); ctx.lineTo(-r * 0.55, r * 0.12); ctx.lineTo(-r * 0.02, r * 0.12);
      ctx.lineTo(-r * 0.22, r); ctx.lineTo(r * 0.58, -r * 0.14); ctx.lineTo(r * 0.04, -r * 0.14);
      ctx.closePath(); ctx.fill();
    }

    ctx.restore();
  }

  function wrapLines(ctx, text, maxWidth, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const next = cur ? `${cur} ${words[i]}` : words[i];
      if (ctx.measureText(next).width <= maxWidth) {
        cur = next;
      } else {
        if (cur) lines.push(cur);
        cur = words[i];
        if (lines.length >= (maxLines || 2) - 1) break;
      }
    }
    if (cur && lines.length < (maxLines || 2)) lines.push(cur);
    return lines;
  }

  function drawMinimalBars(ctx, rows, x, y, w, h, t, revealAt, theme, fontFam) {
    const list = (rows || []).slice(0, 4);
    if (!list.length) return;
    const rowH = Math.min(82, h / list.length);
    const barH = Math.min(22, Math.max(14, rowH * 0.34));
    list.forEach((row, idx) => {
      const rp = smooth((t - (revealAt + idx * 0.16)) / 0.55);
      const val = Number(row.value || 0);
      const max = Math.max(1e-6, Number(row.max_value || val || 1));
      const pct = clamp01(val / max);
      const ry = y + idx * rowH;

      ctx.save();
      ctx.globalAlpha = rp;
      ctx.fillStyle = theme.text;
      ctx.font = `600 24px ${fontFam}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(shortCue(row.label, 4), x, ry + 11);

      // Hand-drawn track
      ctx.fillStyle = hexToRgba(theme.text, theme.mode === 'dark' ? 0.12 : 0.08);
      ctx.beginPath();
      ctx.roundRect(x, ry + 24, w - 130, barH, barH / 2);
      ctx.fill();

      // Animated value fill
      const fillW = Math.max(12, (w - 130) * pct * rp);
      ctx.fillStyle = row.highlight ? theme.accent : (theme.accent2 || theme.text);
      ctx.beginPath();
      ctx.roundRect(x, ry + 24, fillW, barH, barH / 2);
      ctx.fill();

      ctx.fillStyle = theme.text;
      ctx.font = `700 24px ${fontFam}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${val}${row.unit ? ' ' + row.unit : ''}`, x + w, ry + 24 + barH / 2);
      ctx.restore();
    });
  }

  function drawStoryDiagram(ctx, diagram, cx, cy, w, h, t, beatP, theme, fontFam) {
    const ink = theme.text;
    const red = theme.accent || '#DC2626';
    const teal = theme.accent2 || '#0F766E';
    const surface = theme.surface || '#EFEAE0';
    const s = Math.min(w / 560, h / 320);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (diagram === 'plane_fly') {
      // Soft moving clouds
      ctx.fillStyle = hexToRgba(ink, theme.mode === 'dark' ? 0.08 : 0.06);
      const drift = (t * 28) % 520;
      for (let i = 0; i < 3; i++) {
        const bx = ((i * 210 - drift + 780) % 620) - 310;
        const by = -90 + i * 78;
        ctx.beginPath();
        ctx.ellipse(bx, by, 54, 18, 0, 0, Math.PI * 2);
        ctx.ellipse(bx - 22, by - 8, 28, 15, 0, 0, Math.PI * 2);
        ctx.ellipse(bx + 24, by - 5, 24, 13, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Dashed flight path
      ctx.setLineDash([12, 12]);
      ctx.strokeStyle = hexToRgba(teal, 0.55);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-250, 48);
      ctx.quadraticCurveTo(-40, 18, 240, -18);
      ctx.stroke();
      ctx.setLineDash([]);

      // Sleek drawn jetliner bobbing gently
      const bob = Math.sin(t * 2.4) * 6;
      ctx.save();
      ctx.translate(10, -8 + bob);
      ctx.rotate(-0.06);
      ctx.fillStyle = theme.bg;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7;
      // Fuselage
      ctx.beginPath();
      ctx.moveTo(-165, 6);
      ctx.quadraticCurveTo(-150, -34, -95, -34);
      ctx.lineTo(105, -30);
      ctx.quadraticCurveTo(178, -22, 195, 10);
      ctx.quadraticCurveTo(170, 32, 110, 32);
      ctx.lineTo(-105, 32);
      ctx.quadraticCurveTo(-155, 30, -165, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Tail fin
      ctx.beginPath();
      ctx.moveTo(-108, -32);
      ctx.lineTo(-162, -104);
      ctx.lineTo(-124, -104);
      ctx.lineTo(-68, -32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Wing
      ctx.fillStyle = surface;
      ctx.beginPath();
      ctx.moveTo(-18, 10);
      ctx.lineTo(-78, 72);
      ctx.lineTo(-36, 72);
      ctx.lineTo(54, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Square cabin windows flashing subtly
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = beatP > 0.3 ? hexToRgba(red, 0.28 + 0.35 * Math.sin(t * 6)) : hexToRgba(teal, 0.3);
        ctx.strokeStyle = beatP > 0.3 ? red : ink;
        ctx.lineWidth = 3.5;
        ctx.fillRect(-52 + i * 38, -14, 18, 22);
        ctx.strokeRect(-52 + i * 38, -14, 18, 22);
      }
      // Outward cabin pressure pulse arrows
      if (beatP > 0.05) {
        const pulse = 10 + Math.sin(t * 5) * 6;
        sketchArrow(ctx, 22, -46, 22, -96 - pulse, beatP, red, 5);
        sketchArrow(ctx, 18, 46, 18, 96 + pulse, beatP, red, 5);
      }
      ctx.restore();
    } else if (diagram === 'window_square') {
      // Big square window with outward stress arrows and jagged crack exploding from sharp corner!
      const hw = 108, hh = 118;
      ctx.fillStyle = hexToRgba(teal, 0.14);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.rect(-hw, -hh, hw * 2, hh * 2);
      ctx.fill();
      ctx.stroke();

      // Inner glass reflection
      ctx.strokeStyle = hexToRgba(teal, 0.38);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-66, -78); ctx.lineTo(-28, -32);
      ctx.moveTo(-42, -82); ctx.lineTo(14, -18);
      ctx.stroke();

      // Four pressure arrows pushing outward into sharp corners
      const arrowP = smooth(t / 0.55);
      const pulse = Math.sin(t * 5.2) * 5;
      sketchArrow(ctx, -hw - 14, -hh - 14, -hw - 76 - pulse, -hh - 76 - pulse, arrowP, red, 6);
      sketchArrow(ctx, hw + 14, -hh - 14, hw + 76 + pulse, -hh - 76 - pulse, arrowP, red, 6);
      sketchArrow(ctx, -hw - 14, hh + 14, -hw - 76 - pulse, hh + 76 + pulse, arrowP, red, 6);
      sketchArrow(ctx, hw + 14, hh + 14, hw + 76 + pulse, hh + 76 + pulse, arrowP, red, 6);

      // Sharp corner hotspot glow
      const hotAlpha = clamp01(beatP) * (0.55 + 0.35 * Math.sin(t * 7));
      ctx.fillStyle = hexToRgba(red, hotAlpha * 0.45);
      ctx.beginPath(); ctx.arc(hw, -hh, 36, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-hw, -hh, 24, 0, Math.PI * 2); ctx.fill();

      // Jagged growing crack from top-right 90-degree corner (angled off the arrow line!)
      if (beatP > 0.05) {
        ctx.strokeStyle = red;
        ctx.lineWidth = 7;
        const pts = [[hw, -hh], [hw + 32, -hh - 6], [hw + 54, -hh - 30], [hw + 92, -hh - 26], [hw + 116, -hh - 52]];
        const segs = (pts.length - 1) * clamp01(beatP);
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 0; i < pts.length - 1; i++) {
          const sp = clamp01(segs - i);
          if (sp <= 0) break;
          ctx.lineTo(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * sp, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * sp);
        }
        ctx.stroke();

        // Secondary crack bottom-left angled clearly below the arrow
        sketchLine(ctx, -hw, hh, -hw - 16, hh + 42, beatP, red, 5);
        sketchLine(ctx, -hw - 16, hh + 42, -hw - 42, hh + 68, beatP, red, 4);
      }

      // 90° angle label (minimal!)
      ctx.fillStyle = red;
      ctx.font = `700 28px ${fontFam}`;
      ctx.textAlign = 'left';
      ctx.fillText('90°', hw - 64, -hh + 42);
    } else if (diagram === 'window_round') {
      // Smooth rounded oval window with curved teal stress flow lines going cleanly around!
      const rw = 104, rh = 128;
      ctx.fillStyle = hexToRgba(teal, 0.14);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.roundRect(-rw, -rh, rw * 2, rh * 2, 86);
      ctx.fill();
      ctx.stroke();

      // Inner window frame highlight
      ctx.strokeStyle = hexToRgba(teal, 0.45);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(-rw + 18, -rh + 18, (rw - 18) * 2, (rh - 18) * 2, 70);
      ctx.stroke();

      // Smooth flowing stress curves around both sides (animated dashes!)
      const flowOff = -(t * 48) % 28;
      ctx.save();
      ctx.strokeStyle = teal;
      ctx.lineWidth = 5.5;
      ctx.setLineDash([14, 14]);
      ctx.lineDashOffset = flowOff;
      for (let side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * (rw + 74), -rh - 42);
        ctx.bezierCurveTo(side * (rw + 52), -60, side * (rw + 52), 60, side * (rw + 74), rh + 42);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(side * (rw + 112), -rh - 42);
        ctx.bezierCurveTo(side * (rw + 92), -60, side * (rw + 92), 60, side * (rw + 112), rh + 42);
        ctx.stroke();
      }
      ctx.restore();

      // Checkmark pops in on beat
      if (beatP > 0.05) {
        const ck = easeOutBack(beatP);
        ctx.save();
        ctx.scale(ck, ck);
        ctx.strokeStyle = teal;
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(-42, 6);
        ctx.lineTo(-10, 42);
        ctx.lineTo(52, -34);
        ctx.stroke();
        ctx.restore();
      }
    } else if (diagram === 'water_tank') {
      // Industrial cutaway steel test tank with animated rippling water & submerged fuselage!
      ctx.fillStyle = hexToRgba(teal, 0.16);
      ctx.fillRect(-200, -56, 400, 178);

      // Rippling top water wave
      ctx.strokeStyle = teal;
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let wx = -200; wx <= 200; wx += 10) {
        const wy = -56 + Math.sin(wx * 0.05 + t * 5) * 6;
        if (wx === -200) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.stroke();

      // Submerged jet tube cross-section
      ctx.fillStyle = theme.bg;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.roundRect(-142, -16, 284, 96, 48);
      ctx.fill();
      ctx.stroke();

      // 3 square windows inside tube
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i === 1 && beatP > 0.2 ? red : ink;
        ctx.lineWidth = 4;
        ctx.strokeRect(-78 + i * 64, 14, 30, 34);
      }

      // Outer tank steel walls (open top)
      ctx.strokeStyle = ink;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-202, -98); ctx.lineTo(-202, 122); ctx.lineTo(202, 122); ctx.lineTo(202, -98);
      ctx.stroke();

      // Pressure gauge mounted cleanly above top right with short stem
      const gx = 152, gy = -126, gr = 38;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(gx, -56); ctx.lineTo(gx, gy + gr); ctx.stroke();
      ctx.fillStyle = theme.bg;
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Tiny dial ticks
      ctx.strokeStyle = hexToRgba(ink, 0.35);
      ctx.lineWidth = 3;
      for (let a = -0.8; a <= 0.8; a += 0.4) {
        const ang = -Math.PI / 2 + a * Math.PI * 0.8;
        ctx.beginPath();
        ctx.moveTo(gx + Math.cos(ang) * (gr - 11), gy + Math.sin(ang) * (gr - 11));
        ctx.lineTo(gx + Math.cos(ang) * (gr - 4), gy + Math.sin(ang) * (gr - 4));
        ctx.stroke();
      }
      const needleAng = -Math.PI * 0.8 + clamp01(smooth(t / 1.4)) * Math.PI * 1.45;
      ctx.strokeStyle = red;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(needleAng) * 26, gy + Math.sin(needleAng) * 26); ctx.stroke();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.arc(gx, gy, 5, 0, Math.PI * 2); ctx.fill();

      // Crack burst bubbles when gauge hits red!
      if (beatP > 0.15) {
        ctx.strokeStyle = red;
        ctx.lineWidth = 6;
        sketchLine(ctx, 2, 14, 24, -40, beatP, red, 6);
        sketchLine(ctx, -4, 48, -32, 92, beatP, red, 5);
        for (let b = 0; b < 6; b++) {
          const by = 4 - ((t * 58 + b * 24) % 90);
          const bx = -12 + Math.sin(t * 6 + b) * 22 + b * 6;
          ctx.beginPath();
          ctx.strokeStyle = hexToRgba(teal, 0.75);
          ctx.lineWidth = 3;
          ctx.arc(bx, by, 5 + (b % 3) * 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    } else if (diagram === 'stress_compare') {
      // Pure visual side-by-side: SQUARE (red X + crack) VS ROUND (teal check + smooth flow)
      // Left: Square
      ctx.save();
      ctx.translate(-145, 0);
      ctx.fillStyle = hexToRgba(red, 0.08);
      ctx.strokeStyle = red;
      ctx.lineWidth = 9;
      ctx.strokeRect(-72, -82, 144, 164);
      ctx.fillRect(-72, -82, 144, 164);
      sketchLine(ctx, 72, -82, 108, -118, beatP, red, 6);
      sketchLine(ctx, -72, 82, -108, 114, beatP, red, 6);
      ctx.strokeStyle = red;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-26, -26); ctx.lineTo(26, 26);
      ctx.moveTo(26, -26); ctx.lineTo(-26, 26);
      ctx.stroke();
      ctx.restore();

      // Divider arrow
      sketchArrow(ctx, -38, 0, 38, 0, beatP, ink, 6);

      // Right: Round
      ctx.save();
      ctx.translate(145, 0);
      ctx.fillStyle = hexToRgba(teal, 0.1);
      ctx.strokeStyle = teal;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.roundRect(-72, -82, 144, 164, 62);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = teal;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-28, 4); ctx.lineTo(-6, 28); ctx.lineTo(34, -24);
      ctx.stroke();
      ctx.restore();
    } else if (diagram === 'comet_crashes') {
      // Simple timeline arc with 1952 plane -> 1954 cracks!
      ctx.strokeStyle = hexToRgba(ink, 0.35);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-210, 60);
      ctx.quadraticCurveTo(-50, -110, 110, -25);
      ctx.stroke();

      // Start dot 1952
      ctx.fillStyle = teal;
      ctx.beginPath(); ctx.arc(-210, 60, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ink; ctx.font = `700 28px ${fontFam}`; ctx.textAlign = 'center';
      ctx.fillText('1952', -210, 108);

      // Crash drops 1954
      if (beatP > 0.05) {
        for (let i = 0; i < 2; i++) {
          const cx0 = 70 + i * 110;
          const cy0 = -15 + i * 28;
          sketchLine(ctx, cx0, cy0, cx0 + 28, cy0 + 82, beatP, red, 6);
          ctx.strokeStyle = red; ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(cx0 + 12, cy0 + 68); ctx.lineTo(cx0 + 44, cy0 + 100);
          ctx.moveTo(cx0 + 44, cy0 + 68); ctx.lineTo(cx0 + 12, cy0 + 100);
          ctx.stroke();
        }
        ctx.fillStyle = red; ctx.font = `700 28px ${fontFam}`;
        ctx.fillText('1954', 142, 128);
      }
    } else if (diagram === 'red_paperclip') {
      // Hero gleaming red paperclip gently floating with chalk sparkles + tiny $0.01 tag
      const bob = Math.sin(t * 2.5) * 8;
      ctx.save();
      ctx.translate(0, bob);
      ctx.rotate(-0.36);

      // Soft chalk halo
      ctx.fillStyle = hexToRgba(red, 0.16);
      ctx.beginPath(); ctx.ellipse(0, 0, 120, 68, 0, 0, Math.PI * 2); ctx.fill();

      // Classic double-loop paperclip drawn smoothly
      ctx.strokeStyle = red;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-78, 12);
      ctx.lineTo(42, 12);
      ctx.arc(42, -16, 28, Math.PI / 2, -Math.PI / 2, true);
      ctx.lineTo(-96, -44);
      ctx.arc(-96, 2, 46, -Math.PI / 2, Math.PI / 2, true);
      ctx.lineTo(86, 48);
      ctx.arc(86, 12, 36, Math.PI / 2, -Math.PI / 2, true);
      ctx.lineTo(-34, -24);
      ctx.stroke();

      // Thin chalk highlight gleam
      ctx.strokeStyle = hexToRgba('#FFFFFF', 0.45);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-76, -34); ctx.lineTo(28, -34);
      ctx.stroke();
      ctx.restore();

      // Twinkling chalk stars around clip
      if (beatP > 0.05) {
        const stars = [[-155, -72], [148, -64], [140, 82], [-168, 86]];
        stars.forEach(([sx, sy], i) => {
          const sp = 0.5 + 0.5 * Math.sin(t * 5 + i * 1.7);
          const sz = (10 + sp * 10) * clamp01(beatP);
          ctx.strokeStyle = i % 2 === 0 ? teal : ink;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(sx - sz, sy); ctx.lineTo(sx + sz, sy);
          ctx.moveTo(sx, sy - sz); ctx.lineTo(sx, sy + sz);
          ctx.stroke();
        });
      }

      // Tiny $0.01 chalk badge below
      ctx.fillStyle = teal;
      ctx.font = `700 34px ${fontFam}`;
      ctx.textAlign = 'center';
      ctx.fillText('$0.01', 0, 134);
    } else if (diagram === 'trade_chain_early' || diagram === 'trade_chain_big') {
      // 4 chalk stepping items connected by hopping curved arrows!
      const items = diagram === 'trade_chain_early'
        ? [
            { label: 'CLIP', col: red, draw: () => {
              ctx.strokeStyle = red; ctx.lineWidth = 8;
              ctx.beginPath(); ctx.roundRect(-24, -14, 48, 28, 14); ctx.stroke();
              ctx.beginPath(); ctx.roundRect(-14, -7, 28, 14, 7); ctx.stroke();
            }},
            { label: 'FISH PEN', col: teal, draw: () => {
              ctx.strokeStyle = ink; ctx.lineWidth = 6;
              ctx.beginPath(); ctx.ellipse(-4, 0, 26, 14, -0.2, 0, Math.PI * 2); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(18, -4); ctx.lineTo(32, -14); ctx.lineTo(30, 8); ctx.closePath(); ctx.stroke();
              ctx.fillStyle = teal; ctx.beginPath(); ctx.arc(-18, -3, 3.5, 0, Math.PI * 2); ctx.fill();
            }},
            { label: 'KNOB', col: teal, draw: () => {
              ctx.strokeStyle = ink; ctx.lineWidth = 6;
              ctx.fillStyle = hexToRgba(teal, 0.25);
              ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
              ctx.beginPath(); ctx.arc(-6, -6, 6, 0, Math.PI * 2); ctx.stroke();
            }},
            { label: 'STOVE', col: red, draw: () => {
              ctx.strokeStyle = ink; ctx.lineWidth = 6;
              ctx.strokeRect(-26, -8, 52, 28);
              ctx.strokeStyle = red; ctx.lineWidth = 5;
              ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(-4, -28); ctx.lineTo(2, -14);
              ctx.moveTo(8, -14); ctx.lineTo(14, -28); ctx.lineTo(20, -14); ctx.stroke();
            }},
          ]
        : [
            { label: 'SNOWMOB', col: teal, draw: () => {
              ctx.strokeStyle = ink; ctx.lineWidth = 6;
              ctx.beginPath(); ctx.moveTo(-30, 14); ctx.lineTo(28, 14); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(-22, 10); ctx.lineTo(-6, -12); ctx.lineTo(18, -4); ctx.lineTo(26, 10); ctx.stroke();
              ctx.strokeStyle = teal; ctx.beginPath(); ctx.moveTo(14, 14); ctx.quadraticCurveTo(32, 14, 38, 2); ctx.stroke();
            }},
            { label: 'GLOBE', col: red, draw: () => {
              ctx.strokeStyle = ink; ctx.lineWidth = 5;
              ctx.fillStyle = hexToRgba(teal, 0.16);
              ctx.beginPath(); ctx.arc(0, -6, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
              // Falling snow specks + glass highlight gleam
              ctx.fillStyle = ink;
              [[-8, -12], [6, -15], [1, -4]].forEach(([fx, fy]) => {
                ctx.beginPath(); ctx.arc(fx, fy + ((t * 14) % 10) * 0.4, 2.2, 0, Math.PI * 2); ctx.fill();
              });
              ctx.strokeStyle = hexToRgba('#FFFFFF', 0.65); ctx.lineWidth = 3;
              ctx.beginPath(); ctx.arc(0, -6, 15, -Math.PI * 0.82, -Math.PI * 0.48); ctx.stroke();
              ctx.strokeStyle = ink; ctx.lineWidth = 5;
              ctx.beginPath(); ctx.moveTo(-18, 18); ctx.lineTo(18, 18); ctx.lineTo(22, 26); ctx.lineTo(-22, 26); ctx.closePath(); ctx.stroke();
            }},
            { label: 'MOVIE', col: teal, draw: () => {
              ctx.strokeStyle = ink; ctx.lineWidth = 6;
              ctx.strokeRect(-24, -14, 48, 32);
              ctx.beginPath(); ctx.moveTo(-24, -14); ctx.lineTo(24, -26); ctx.stroke();
              ctx.fillStyle = red; ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(10, 4); ctx.lineTo(-6, 12); ctx.closePath(); ctx.fill();
            }},
            { label: 'HOUSE!', col: teal, draw: () => {
              ctx.strokeStyle = teal; ctx.lineWidth = 7;
              ctx.beginPath(); ctx.moveTo(-26, -2); ctx.lineTo(0, -26); ctx.lineTo(26, -2); ctx.closePath(); ctx.stroke();
              ctx.strokeStyle = ink; ctx.strokeRect(-20, -2, 40, 28);
            }},
          ];

      const xs = [-205, -68, 68, 205];
      items.forEach((it, idx) => {
        const ip = smooth((t - idx * 0.24) / 0.45);
        if (ip <= 0.01) return;
        ctx.save();
        ctx.translate(xs[idx], -12 + (1 - ip) * 26);
        ctx.globalAlpha = ip;
        // Soft chalk circle badge
        ctx.fillStyle = hexToRgba(it.col, 0.16);
        ctx.strokeStyle = hexToRgba(it.col, 0.65);
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(0, 0, 48, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        it.draw();
        ctx.fillStyle = ink;
        ctx.font = `700 20px ${fontFam}`;
        ctx.textAlign = 'center';
        ctx.fillText(it.label, 0, 76);
        ctx.restore();

        // Hopping dotted arc to next item
        if (idx < items.length - 1 && ip > 0.65) {
          const ap = smooth((t - (idx * 0.24 + 0.18)) / 0.35);
          ctx.save();
          ctx.strokeStyle = idx === items.length - 2 ? red : teal;
          ctx.lineWidth = 4.5;
          ctx.setLineDash([7, 7]);
          ctx.globalAlpha = ap;
          ctx.beginPath();
          ctx.moveTo(xs[idx] + 36, -54);
          ctx.quadraticCurveTo((xs[idx] + xs[idx + 1]) / 2, -110, xs[idx + 1] - 36, -54);
          ctx.stroke();
          ctx.restore();
        }
      });
    } else if (diagram === 'value_staircase') {
      // Escalating chalk staircase from $0.01 -> $100 -> $10K -> $100K+
      const steps = [
        { x: -230, w: 96, h: 44, lbl: '1¢', col: red },
        { x: -116, w: 96, h: 96, lbl: '$100', col: ink },
        { x: -2, w: 96, h: 152, lbl: '$10K', col: teal },
        { x: 112, w: 112, h: 210, lbl: 'HOUSE', col: teal },
      ];
      const baseY = 104;
      // Subtle chalk floor baseline separating bars from labels
      ctx.save();
      ctx.strokeStyle = hexToRgba(ink, 0.35);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-246, baseY + 3);
      ctx.lineTo(240, baseY + 3);
      ctx.stroke();
      ctx.restore();
      steps.forEach((st, idx) => {
        const sp = smooth((t - idx * 0.22) / 0.48);
        const curH = st.h * easeOutBack(sp);
        ctx.save();
        ctx.fillStyle = hexToRgba(st.col === ink ? teal : st.col, idx === 3 ? 0.28 : 0.16);
        ctx.strokeStyle = st.col;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.roundRect(st.x, baseY - curH, st.w, Math.max(8, curH), 10);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = ink;
        ctx.font = `700 24px ${fontFam}`;
        ctx.textAlign = 'center';
        ctx.globalAlpha = clamp01(sp);
        ctx.fillText(st.lbl, st.x + st.w / 2, baseY + 34);
        ctx.restore();
      });
      // Dramatic sweeping upward chalk arrow rising smoothly alongside the bars
      const stairArrowP = Math.max(beatP, smooth((t - 0.85) / 1.25));
      sketchArrow(ctx, -210, 32, 165, -142, stairArrowP, red, 8);
    } else if (diagram === 'trade_scale') {
      // Animated tipping balance scale with pans kept upright under gravity
      const tilt = -0.14 + smooth(beatP) * 0.34;
      // Stand
      ctx.strokeStyle = ink;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(0, -56); ctx.lineTo(0, 118);
      ctx.moveTo(-76, 118); ctx.lineTo(76, 118);
      ctx.stroke();

      ctx.save();
      ctx.translate(0, -48);
      ctx.rotate(tilt);
      // Beam
      ctx.strokeStyle = ink;
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(-175, 0); ctx.lineTo(175, 0); ctx.stroke();

      // Left pan (counter-rotated upright): tiny red dot/paperclip
      ctx.save();
      ctx.translate(-170, 0);
      ctx.rotate(-tilt);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-30, 62);
      ctx.moveTo(0, 0); ctx.lineTo(30, 62);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 62, 34, 0, Math.PI); ctx.stroke();
      ctx.fillStyle = red;
      ctx.beginPath(); ctx.arc(0, 48, 14, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Right pan (counter-rotated upright): glowing star dream value!
      ctx.save();
      ctx.translate(170, 0);
      ctx.rotate(-tilt);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-32, 62);
      ctx.moveTo(0, 0); ctx.lineTo(32, 62);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 62, 38, 0, Math.PI); ctx.stroke();
      // 5-point star
      ctx.fillStyle = teal;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? 30 : 13;
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const px = Math.cos(ang) * rad;
        const py = 40 + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.restore();
    } else if (diagram === 'globe_hop') {
      // Minimalist chalk globe with animated hopping trade pin arcs!
      ctx.strokeStyle = hexToRgba(ink, 0.72);
      ctx.lineWidth = 7;
      ctx.fillStyle = hexToRgba(teal, 0.08);
      ctx.beginPath(); ctx.arc(0, 8, 126, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Meridian & latitude chalk rings
      ctx.strokeStyle = hexToRgba(ink, 0.2);
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, 8, 56, 126, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 8, 126, 42, 0, 0, Math.PI * 2); ctx.stroke();

      // Trade city pins hopping across the globe
      const pins = [[-78, -16], [-18, -58], [46, -24], [82, -52]];
      for (let i = 0; i < pins.length - 1; i++) {
        const ap = smooth((t - i * 0.25) / 0.45);
        if (ap <= 0) continue;
        ctx.save();
        ctx.strokeStyle = i === 2 ? teal : red;
        ctx.lineWidth = 5;
        ctx.setLineDash([8, 8]);
        ctx.globalAlpha = ap;
        ctx.beginPath();
        ctx.moveTo(pins[i][0], pins[i][1]);
        ctx.quadraticCurveTo((pins[i][0] + pins[i + 1][0]) / 2, -135 + i * 14, pins[i + 1][0], pins[i + 1][1]);
        ctx.stroke();
        ctx.restore();
      }
      pins.forEach(([px, py], i) => {
        const pp = easeOutBack(smooth((t - i * 0.2) / 0.4));
        ctx.fillStyle = i === 3 ? teal : red;
        ctx.beginPath(); ctx.arc(px, py, 10 * pp, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = ink;
      ctx.font = `700 24px ${fontFam}`;
      ctx.textAlign = 'center';
      ctx.fillText('14 TRADES · 1 YEAR', 0, 162);
    } else if (diagram === 'house_reveal') {
      // Cozy celebratory hand-drawn 2-story house with glowing windows + chimney smoke!
      const pop = easeOutBack(smooth(t / 0.65));
      ctx.save();
      ctx.translate(0, 16);
      ctx.scale(pop, pop);

      // Ground chalk line
      ctx.strokeStyle = hexToRgba(ink, 0.55);
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(-210, 112); ctx.lineTo(210, 112); ctx.stroke();

      // Chimney + animated smoke puffs
      ctx.fillStyle = theme.bg;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7;
      ctx.fillRect(62, -124, 34, 68);
      ctx.strokeRect(62, -124, 34, 68);
      for (let s0 = 0; s0 < 3; s0++) {
        const prog = ((t * 0.8 + s0 * 0.33) % 1);
        ctx.fillStyle = hexToRgba(ink, 0.28 * (1 - prog));
        ctx.beginPath();
        ctx.arc(79 + Math.sin(t * 2.5 + s0) * 14 + prog * 18, -138 - prog * 68, 10 + prog * 14, 0, Math.PI * 2);
        ctx.fill();
      }

      // House main 2-story body
      ctx.fillStyle = hexToRgba(ink, 0.06);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.roundRect(-124, -46, 248, 158, 6); ctx.fill(); ctx.stroke();

      // Pitched roof (opaque slate backing cleanly hides chimney base beneath tint)
      ctx.beginPath(); ctx.moveTo(-152, -40); ctx.lineTo(0, -142); ctx.lineTo(152, -40); ctx.closePath();
      ctx.fillStyle = theme.bg;
      ctx.fill();
      ctx.fillStyle = hexToRgba(red, 0.3);
      ctx.strokeStyle = red;
      ctx.lineWidth = 8;
      ctx.fill(); ctx.stroke();

      // Warm glowing yellow/gold windows (4 panes)
      const wins = [[-88, -20], [36, -20], [-88, 42]];
      wins.forEach(([wx, wy]) => {
        ctx.fillStyle = hexToRgba(teal, 0.48 + 0.18 * Math.sin(t * 3));
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5;
        ctx.fillRect(wx, wy, 52, 42);
        ctx.strokeRect(wx, wy, 52, 42);
        ctx.beginPath(); ctx.moveTo(wx + 26, wy); ctx.lineTo(wx + 26, wy + 42);
        ctx.moveTo(wx, wy + 21); ctx.lineTo(wx + 52, wy + 21); ctx.stroke();
      });

      // Front door
      ctx.fillStyle = hexToRgba(red, 0.4);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.roundRect(38, 36, 52, 76, [18, 18, 0, 0]); ctx.fill(); ctx.stroke();
      ctx.fillStyle = teal;
      ctx.beginPath(); ctx.arc(78, 76, 4.5, 0, Math.PI * 2); ctx.fill();

      // Celebratory confetti bursts on beat!
      if (beatP > 0.05) {
        const bursts = [[-170, -110], [176, -98], [-192, 10], [192, -6], [0, -168]];
        bursts.forEach(([bx, by], idx) => {
          ctx.fillStyle = idx % 2 === 0 ? teal : red;
          ctx.globalAlpha = clamp01(beatP);
          ctx.beginPath();
          ctx.arc(bx, by + Math.sin(t * 4 + idx) * 6, 7 + (idx % 2) * 3, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function create(canvas, config) {
    const ctx = canvas.getContext('2d');
    const scene = config.scene || {};
    const theme = config.theme || {
      mode: 'light',
      bg: '#FAF8F3',
      surface: '#F0ECE2',
      text: '#1D2126',
      muted: '#5C636E',
      accent: '#DC2626',
      accent2: '#0F766E',
      font_style: 'hand',
      visual_style: 'stickman_minimal',
    };
    const isVertical = Boolean(config.isVertical);
    const isWhiteboard = theme.visual_style === 'whiteboard' || config.engine === 'whiteboard';
    const isKinetic = config.engine === 'kinetic';
    const duration = Math.max(1.5, Number(config.duration || 5));
    const sceneStart = Number(config.sceneStart || 0);
    const words = config.words || [];
    const captionChunks = config.captionChunks || [];
    const fontFam = fontFor(theme.font_style || (isKinetic ? 'clean' : 'hand'));
    const anchorT = findWordTime(words, sceneStart, scene.anchor_word, duration, 0.22);
    const icon = pickIcon(scene);
    const pose = pickPose(scene);
    const diagram = scene.diagram || '';
    const isPureVisual = Boolean(diagram) || Boolean(scene.visual_only);
    const headline = isPureVisual
      ? shortCue(scene.visual_cue || '', 3)
      : shortCue(scene.visual_cue || scene.data?.headline || '', isVertical ? 4 : 5);
    const subCue = isPureVisual
      ? ''
      : shortCue(scene.data?.caveat || scene.data?.stat_label || scene.data?.subline || '', 7);

    // Unified 1280-wide design plane (uniform scale, zero stretching!)
    const DW = 1280;
    const DH = isVertical ? 2275.56 : 720;

    function render(t) {
      const clamped = Math.max(0, Math.min(duration, t));
      const scaleX = canvas.width / DW;
      const scaleY = canvas.height / DH;
      const scale = Math.min(scaleX, scaleY);

      ctx.save();
      ctx.scale(scale, scale);

      drawPaperBackdrop(ctx, DW, DH, theme, isWhiteboard);

      const enterP = smooth((clamped + 0.14) / 0.38);
      const beatP = smooth((clamped - anchorT) / 0.55);
      const headP = 0.42 + 0.58 * smooth(clamped / 0.32);
      const lineP = smooth((clamped - 0.16) / 0.48);

      // Minimal header (tiny stamp in pure visual mode — zero wall of text!)
      if (!isPureVisual) {
        const label = (scene.chapter || scene.data?.eyebrow || '').toUpperCase().slice(0, 28);
        if (label) {
          ctx.fillStyle = theme.muted || hexToRgba(theme.text, 0.55);
          ctx.font = `700 ${isVertical ? 30 : 18}px ${fontFor('clean')}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(label, isVertical ? 76 : 64, isVertical ? 110 : 38);
        }
      }

      if (headline) {
        ctx.save();
        ctx.globalAlpha = headP;
        ctx.fillStyle = theme.text;
        const hSize = isPureVisual ? (isVertical ? 72 : 52) : (isVertical ? 96 : 68);
        ctx.font = `700 ${hSize}px ${fontFam}`;
        if (isVertical) {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          const lines = wrapLines(ctx, headline.toUpperCase(), 1060, 2);
          const hy = isPureVisual ? 220 : 260;
          lines.forEach((ln, i) => {
            ctx.fillText(ln, DW / 2, hy + i * (hSize + 14));
          });
          const uw = Math.min(620, Math.max(200, ctx.measureText(lines[lines.length - 1] || '').width * 0.92));
          sketchUnderline(ctx, DW / 2 - uw / 2, hy + lines.length * (hSize + 14) + 8, uw, Math.max(lineP, beatP), theme.accent);
        } else {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          const lines = wrapLines(ctx, headline.toUpperCase(), 720, 2);
          const hy = isPureVisual ? 62 : 108;
          lines.forEach((ln, i) => {
            ctx.fillText(ln, 76, hy + i * (hSize + 10));
          });
          const uw = Math.min(480, Math.max(150, ctx.measureText(lines[lines.length - 1] || '').width * 0.9));
          sketchUnderline(ctx, 76, hy + lines.length * (hSize + 10) + 6, uw, Math.max(lineP, beatP), theme.accent);
        }
        ctx.restore();
      }

      // Central animated diagram based on custom story diagram OR scene type
      const bodyX = isVertical ? 100 : 76;
      const bodyY = isVertical ? 620 : 304;
      const bodyW = isVertical ? 1080 : 690;

      if (diagram) {
        const dCx = isVertical ? DW / 2 : 465;
        const dCy = isVertical ? 880 : 395;
        const dW = isVertical ? 1040 : 740;
        const dH = isVertical ? 680 : 410;
        drawStoryDiagram(ctx, diagram, dCx, dCy, dW, dH, clamped, beatP, theme, fontFam);
      } else if (scene.type === 'bench_race' && scene.data?.rows?.length) {
        drawMinimalBars(ctx, scene.data.rows, bodyX, bodyY, bodyW, isVertical ? 460 : 244, clamped, Math.min(0.65, anchorT * 0.6), theme, fontFam);
      } else if (scene.type === 'big_stat' && scene.data?.stat_value !== undefined) {
        const val = Number(scene.data.stat_value || 0);
        const curVal = (val * smooth((clamped - 0.12) / 0.85)).toFixed(scene.data.stat_decimals || 0);
        const cx = isVertical ? DW / 2 : 380;
        const cy = isVertical ? 820 : 410;
        const rad = isVertical ? 190 : 128;

        ctx.save();
        ctx.strokeStyle = hexToRgba(theme.text, 0.12);
        ctx.lineWidth = 18;
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();

        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 18;
        ctx.lineCap = 'round';
        const ringPct = clamp01((Number(scene.data.ring_percent || 82)) / 100) * smooth((clamped - 0.1) / 0.95);
        ctx.beginPath(); ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ringPct); ctx.stroke();

        const statText = `${scene.data.stat_prefix || ''}${curVal}${scene.data.stat_suffix || ''}`;
        const baseStatSize = isVertical ? 112 : 76;
        const maxStatW = rad * 1.56;
        ctx.fillStyle = theme.text;
        ctx.font = `700 ${baseStatSize}px ${fontFam}`;
        const measuredStatW = ctx.measureText(statText).width;
        if (measuredStatW > maxStatW && measuredStatW > 0) {
          const scaledSize = Math.max(isVertical ? 36 : 26, Math.floor(baseStatSize * (maxStatW / measuredStatW)));
          ctx.font = `700 ${scaledSize}px ${fontFam}`;
        }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(statText, cx, cy, maxStatW);
        ctx.restore();
      } else if (scene.type === 'timeline_node' && scene.data?.steps?.length) {
        const steps = scene.data.steps.slice(0, 3);
        const sx = bodyX + 40;
        const ex = bodyX + bodyW - 40;
        const ly = isVertical ? 860 : 410;
        const stepMaxW = steps.length > 1 ? Math.max(120, (ex - sx) / (steps.length - 1) - 16) : bodyW;
        sketchLine(ctx, sx, ly, ex, ly, beatP, hexToRgba(theme.text, 0.28), 6);
        steps.forEach((st, idx) => {
          const sp = smooth((clamped - (0.25 + idx * 0.28)) / 0.4);
          const nx = sx + ((ex - sx) * idx) / Math.max(1, steps.length - 1);
          ctx.save();
          ctx.globalAlpha = sp;
          ctx.fillStyle = st.active ? theme.accent : theme.bg;
          ctx.strokeStyle = st.active ? theme.accent : theme.text;
          ctx.lineWidth = 6;
          ctx.beginPath(); ctx.arc(nx, ly, st.active ? 22 : 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = theme.text;
          ctx.font = `700 ${isVertical ? 32 : 24}px ${fontFam}`;
          ctx.textAlign = 'center';
          ctx.fillText(shortCue(st.title || st.date, 3), nx, ly + 46, stepMaxW);
          ctx.restore();
        });
      } else if (scene.type === 'vs_battle' && scene.data?.left && scene.data?.right) {
        const items = [scene.data.left, scene.data.right];
        items.forEach((item, idx) => {
          const bx = bodyX + idx * (bodyW / 2 + 12);
          const bw = bodyW / 2 - 20;
          const ip = smooth((clamped - (0.2 + idx * 0.22)) / 0.48);
          ctx.save();
          ctx.globalAlpha = ip;
          ctx.fillStyle = theme.surface;
          ctx.strokeStyle = item.winner ? theme.accent : hexToRgba(theme.text, 0.25);
          ctx.lineWidth = item.winner ? 6 : 3;
          ctx.beginPath();
          ctx.roundRect(bx, bodyY + (1 - ip) * 32, bw, isVertical ? 260 : 210, 22);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = theme.text;
          ctx.font = `700 ${isVertical ? 40 : 32}px ${fontFam}`;
          ctx.textAlign = 'center';
          ctx.fillText(shortCue(item.name, 3), bx + bw / 2, bodyY + 72, bw - 28);
          const vsValText = `${item.value}${item.unit || ''}`;
          const vsBaseSize = isVertical ? 58 : 48;
          ctx.fillStyle = item.winner ? theme.accent : (theme.muted || theme.text);
          ctx.font = `700 ${vsBaseSize}px ${fontFam}`;
          const vsW = ctx.measureText(vsValText).width;
          if (vsW > bw - 28 && vsW > 0) {
            const scaledVs = Math.max(24, Math.floor(vsBaseSize * ((bw - 28) / vsW)));
            ctx.font = `700 ${scaledVs}px ${fontFam}`;
          }
          ctx.fillText(vsValText, bx + bw / 2, bodyY + 148, bw - 28);
          ctx.restore();
        });
      } else {
        // Clean hero icon + animated connector arrow anchored to anchor_word
        const ix = isVertical ? DW / 2 : 340;
        const iy = isVertical ? 860 : 410;
        drawIcon(ctx, icon, ix, iy, isVertical ? 260 : 196, Math.max(beatP, smooth(clamped / 0.55)), theme);
        if (!isVertical && !isKinetic) {
          sketchArrow(ctx, 495, 412, 785, 396, beatP, theme.accent, 6);
        }
      }

      // Single short supporting cue (hidden in pure visual storytelling mode!)
      if (subCue) {
        const subP = smooth((clamped - Math.max(0.28, anchorT)) / 0.42);
        ctx.save();
        ctx.globalAlpha = subP * 0.88;
        ctx.fillStyle = theme.muted || hexToRgba(theme.text, 0.72);
        ctx.font = `600 ${isVertical ? 42 : 28}px ${fontFam}`;
        ctx.textAlign = isVertical ? 'center' : 'left';
        ctx.fillText(subCue, isVertical ? DW / 2 : 76, isVertical ? 1140 : 548, isVertical ? 1080 : 690);
        ctx.restore();
      }

      // Pre-select active caption chunk for synced speaking mouth + active word highlight
      let activeChunk = null;
      let activeWordObj = null;
      if (captionChunks.length > 0) {
        activeChunk = captionChunks[captionChunks.length - 1];
        for (let i = 0; i < captionChunks.length; i++) {
          if (clamped <= captionChunks[i].end) {
            activeChunk = captionChunks[i];
            break;
          }
        }
        if (activeChunk && activeChunk.words && activeChunk.words.length) {
          for (let j = 0; j < activeChunk.words.length; j++) {
            if (clamped <= activeChunk.words[j].end) {
              activeWordObj = activeChunk.words[j];
              break;
            }
          }
        }
      }
      const isSpeakingNow = Boolean(activeWordObj && clamped >= activeWordObj.start - 0.04 && clamped <= activeWordObj.end + 0.06);

      // Expressive animated stickman character (hidden in pure kinetic mode)
      if (!isKinetic) {
        if (isVertical) {
          drawStickman(ctx, DW / 2, isPureVisual ? 1560 : 1540, isPureVisual ? 1.72 : 1.55, clamped, pose, theme, enterP, isSpeakingNow);
        } else {
          drawStickman(ctx, 995, 368, 1.32, clamped, pose, theme, enterP, isSpeakingNow);
        }
      } else {
        // Minimal kinetic side accent icon
        drawIcon(ctx, icon, isVertical ? DW / 2 : 980, isVertical ? 1480 : 370, isVertical ? 260 : 220, beatP, theme);
      }

      // Single-line stationary caption with active spoken-word highlight
      if (activeChunk && activeChunk.words && activeChunk.words.length) {
        const capWords = activeChunk.words;
        const cy = isVertical ? DH - 260 : DH - 64;
        const capSize = isVertical ? 54 : 34;
        ctx.save();
        ctx.fillStyle = theme.bg;
        ctx.fillRect(0, cy - (isVertical ? 60 : 42), DW, isVertical ? 120 : 86);
        ctx.font = `700 ${capSize}px ${fontFam}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const sep = ' ';
        const maxCapW = DW - 140;
        const totalW = capWords.reduce((acc, w, idx) => acc + ctx.measureText(w.word + (idx < capWords.length - 1 ? sep : '')).width, 0);
        const fitScale = totalW > maxCapW ? maxCapW / totalW : 1;
        ctx.translate(DW / 2, cy);
        ctx.scale(fitScale, fitScale);
        let cxCursor = -totalW / 2;
        capWords.forEach((wObj, idx) => {
          const piece = wObj.word;
          const pieceW = ctx.measureText(piece).width;
          const isCur = activeWordObj === wObj;
          if (isCur) {
            ctx.fillStyle = theme.accent2 || theme.accent;
            ctx.fillRect(cxCursor - 2, capSize * 0.56, pieceW + 4, 5);
          }
          ctx.fillStyle = isCur ? (theme.accent2 || theme.accent) : theme.text;
          ctx.fillText(piece, cxCursor, 0);
          cxCursor += pieceW + (idx < capWords.length - 1 ? ctx.measureText(sep).width : 0);
        });
        ctx.restore();
      }

      ctx.restore();
    }

    return { render };
  }

  root.TechPulseStickman = { create, findWordTime };
})(typeof window !== 'undefined' ? window : globalThis);
