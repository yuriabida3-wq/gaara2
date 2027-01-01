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

  function drawStickman(ctx, x, y, scale, t, pose, theme, enterP) {
    const ink = theme.text;
    const accent = theme.accent;
    const breathe = Math.sin(t * 2.6) * 3;
    const bob = pose === 'running' ? Math.abs(Math.sin(t * 9.5)) * -14 : pose === 'celebrating' ? Math.abs(Math.sin(t * 6.5)) * -16 : breathe;
    const blink = (t % 3.6) > 3.45;
    const s = scale * (0.72 + 0.28 * easeOutBack(enterP));

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.globalAlpha = clamp01(enterP * 1.4);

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
    ctx.moveTo(hipX, hipY); ctx.lineTo(lKnee[0], lKnee[1]); ctx.lineTo(lFoot[0], lFoot[1]);
    ctx.moveTo(hipX, hipY); ctx.lineTo(rKnee[0], rKnee[1]); ctx.lineTo(rFoot[0], rFoot[1]);
    ctx.stroke();

    // Small oval feet
    ctx.beginPath();
    ctx.ellipse(lFoot[0] + 6, lFoot[1], 11, 5.5, 0, 0, Math.PI * 2);
    ctx.ellipse(rFoot[0] + 6, rFoot[1], 11, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Torso (slender single ink stroke)
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.quadraticCurveTo(shX * 0.4, (shY + hipY) * 0.5, hipX, hipY);
    ctx.stroke();

    // Arms
    let lElbow = [shX - 38, shY + 38], lHand = [shX - 46, shY + 86];
    let rElbow = [shX + 38, shY + 38], rHand = [shX + 46, shY + 86];
    const wave = Math.sin(t * 4.2) * 8;
    if (pose === 'pointing') {
      // Point toward the content (left in 16:9 right-hand layout, right otherwise)
      lElbow = [shX - 54, shY + 12]; lHand = [shX - 114, shY - 8 + wave * 0.6];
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
    ctx.moveTo(shX, shY + 6); ctx.lineTo(lElbow[0], lElbow[1]); ctx.lineTo(lHand[0], lHand[1]);
    ctx.moveTo(shX, shY + 6); ctx.lineTo(rElbow[0], rElbow[1]); ctx.lineTo(rHand[0], rHand[1]);
    ctx.stroke();

    // Hands
    ctx.beginPath();
    ctx.arc(lHand[0], lHand[1], 7, 0, Math.PI * 2);
    ctx.arc(rHand[0], rHand[1], 7, 0, Math.PI * 2);
    ctx.fill();

    // Head (clean round outline filled with background)
    ctx.fillStyle = theme.bg;
    ctx.beginPath();
    ctx.arc(headX, headY, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Signature twin hair tufts
    ctx.beginPath();
    ctx.moveTo(headX - 8, headY - 37);
    ctx.quadraticCurveTo(headX - 18, headY - 56, headX - 2, headY - 50);
    ctx.moveTo(headX + 2, headY - 37);
    ctx.quadraticCurveTo(headX + 14, headY - 58, headX + 18, headY - 46);
    ctx.stroke();

    // Expressive face (eyes + brows + mouth)
    ctx.fillStyle = ink;
    const eyeY = headY - 4;
    if (blink) {
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(headX - 14, eyeY); ctx.lineTo(headX - 4, eyeY);
      ctx.moveTo(headX + 6, eyeY); ctx.lineTo(headX + 16, eyeY);
      ctx.stroke();
    } else {
      const eyeH = pose === 'shocked' ? 9.5 : 7;
      ctx.beginPath();
      ctx.ellipse(headX - 8, eyeY, 4.4, eyeH, 0, 0, Math.PI * 2);
      ctx.ellipse(headX + 11, eyeY, 4.4, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Eyebrows
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    if (pose === 'shocked') {
      ctx.moveTo(headX - 16, eyeY - 16); ctx.quadraticCurveTo(headX - 8, eyeY - 22, headX - 1, eyeY - 16);
      ctx.moveTo(headX + 3, eyeY - 16); ctx.quadraticCurveTo(headX + 11, eyeY - 22, headX + 19, eyeY - 16);
    } else if (pose === 'thinking' || pose === 'shrug') {
      ctx.moveTo(headX - 15, eyeY - 12); ctx.lineTo(headX - 3, eyeY - 10);
      ctx.moveTo(headX + 4, eyeY - 15); ctx.lineTo(headX + 18, eyeY - 19);
    } else {
      ctx.moveTo(headX - 15, eyeY - 13); ctx.lineTo(headX - 3, eyeY - 13);
      ctx.moveTo(headX + 4, eyeY - 13); ctx.lineTo(headX + 18, eyeY - 13);
    }
    ctx.stroke();

    // Mouth
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (pose === 'shocked') {
      ctx.ellipse(headX + 2, headY + 18, 9, 12, 0, 0, Math.PI * 2);
    } else if (pose === 'celebrating') {
      ctx.arc(headX + 2, headY + 10, 14, 0.15, Math.PI - 0.15);
    } else if (pose === 'shrug') {
      ctx.moveTo(headX - 10, headY + 17);
      ctx.quadraticCurveTo(headX + 2, headY + 11, headX + 13, headY + 18);
    } else if (pose === 'thinking') {
      ctx.moveTo(headX - 6, headY + 16); ctx.lineTo(headX + 11, headY + 14);
    } else {
      ctx.arc(headX + 2, headY + 11, 10, 0.2, Math.PI - 0.2);
    }
    ctx.stroke();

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

  function create(canvas, config) {
    const ctx = canvas.getContext('2d');
    const scene = config.scene || {};
    const theme = config.theme || {
      mode: 'light',
      bg: '#FDFDFC',
      surface: '#F2F0E8',
      text: '#1D2126',
      muted: '#5C636E',
      accent: '#E64A33',
      accent2: '#2A7B6F',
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
    const headline = shortCue(scene.visual_cue || scene.data?.headline || '', isVertical ? 4 : 5);
    const subCue = shortCue(scene.data?.caveat || scene.data?.stat_label || scene.data?.subline || '', 7);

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

      // Minimal corner tag (subtle, unobtrusive)
      const label = (scene.chapter || scene.data?.eyebrow || '').toUpperCase().slice(0, 28);
      if (label) {
        ctx.fillStyle = theme.muted || hexToRgba(theme.text, 0.55);
        ctx.font = `700 ${isVertical ? 30 : 18}px ${fontFor('clean')}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(label, isVertical ? 76 : 64, isVertical ? 110 : 38);
      }

      const enterP = smooth(clamped / 0.42);
      const beatP = smooth((clamped - anchorT) / 0.5);
      const headP = smooth(clamped / 0.48);

      // Headline (1-4 spoken words — clean breathing space!)
      ctx.save();
      ctx.globalAlpha = headP;
      ctx.fillStyle = theme.text;
      const hSize = isVertical ? 96 : 68;
      ctx.font = `700 ${hSize}px ${fontFam}`;
      if (isVertical) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const lines = wrapLines(ctx, headline.toUpperCase(), 1060, 2);
        lines.forEach((ln, i) => {
          ctx.fillText(ln, DW / 2, 260 + i * (hSize + 14));
        });
        const uw = Math.min(720, Math.max(240, ctx.measureText(lines[lines.length - 1] || '').width * 0.92));
        sketchUnderline(ctx, DW / 2 - uw / 2, 260 + lines.length * (hSize + 14) + 8, uw, beatP, theme.accent);
      } else {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const lines = wrapLines(ctx, headline.toUpperCase(), 700, 2);
        lines.forEach((ln, i) => {
          ctx.fillText(ln, 76, 108 + i * (hSize + 10));
        });
        const uw = Math.min(540, Math.max(180, ctx.measureText(lines[lines.length - 1] || '').width * 0.9));
        sketchUnderline(ctx, 76, 108 + lines.length * (hSize + 10) + 6, uw, beatP, theme.accent);
      }
      ctx.restore();

      // Central animated diagram based on scene type
      const bodyX = isVertical ? 100 : 76;
      const bodyY = isVertical ? 620 : 304;
      const bodyW = isVertical ? 1080 : 690;

      if (scene.type === 'bench_race' && scene.data?.rows?.length) {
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
        const ix = isVertical ? DW / 2 : 310;
        const iy = isVertical ? 840 : 426;
        drawIcon(ctx, icon, ix, iy, isVertical ? 240 : 172, Math.max(beatP, smooth(clamped / 0.55)), theme);
        if (!isVertical && !isKinetic) {
          sketchArrow(ctx, 455, 428, 775, 412, beatP, theme.accent, 6);
        }
      }

      // Single short supporting cue (never a paragraph!)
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

      // Expressive animated stickman character (hidden in pure kinetic mode)
      if (!isKinetic) {
        if (isVertical) {
          drawStickman(ctx, DW / 2, 1540, 1.55, clamped, pose, theme, enterP);
        } else {
          drawStickman(ctx, 985, 365, 1.24, clamped, pose, theme, enterP);
        }
      } else {
        // Minimal kinetic side accent icon
        drawIcon(ctx, icon, isVertical ? DW / 2 : 980, isVertical ? 1480 : 370, isVertical ? 260 : 220, beatP, theme);
      }

      // Single-line stationary caption on clean bottom band (zero cluttered box!)
      if (captionChunks.length > 0) {
        let chosen = captionChunks[captionChunks.length - 1];
        for (let i = 0; i < captionChunks.length; i++) {
          if (clamped <= captionChunks[i].end) {
            chosen = captionChunks[i];
            break;
          }
        }
        if (chosen && chosen.words && chosen.words.length) {
          const lineText = chosen.words.map((w) => w.word).join(' ');
          const cy = isVertical ? DH - 260 : DH - 64;
          ctx.save();
          ctx.fillStyle = theme.bg;
          ctx.fillRect(0, cy - (isVertical ? 60 : 42), DW, isVertical ? 120 : 86);
          ctx.font = `600 ${isVertical ? 54 : 34}px ${fontFam}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = theme.text;
          ctx.fillText(lineText, DW / 2, cy, DW - 140);
          ctx.restore();
        }
      }

      ctx.restore();
    }

    return { render };
  }

  root.TechPulseStickman = { create, findWordTime };
})(typeof window !== 'undefined' ? window : globalThis);
