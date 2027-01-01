/**
 * TechPulse Studio — Studio-Grade Deterministic 3D Engineering CAD Engine (v2)
 * Zero WebGL dependencies (fast, crash-free on headless GitHub Actions CPUs).
 * Zero baked floating text labels overlapping meshes — clean viewport framing!
 * Every frame is a pure deterministic function of timeline time `t`.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TechPulseModels3D = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const META = {
    starship_full: {
      title: 'STARSHIP V3 STACK · HOT-STAGING',
      legend: [
        { label: 'Ship (6 Raptors)', color: '#e2e8f0' },
        { label: 'Hot-Stage Ring', color: '#fb923c' },
        { label: 'Booster (72m)', color: '#38bdf8' },
      ],
    },
    raptor_cluster: {
      title: 'SUPER HEAVY · 33 RAPTOR 3 BELLS',
      legend: [
        { label: '20 Outer Ring', color: '#38bdf8' },
        { label: '10 Mid Ring', color: '#818cf8' },
        { label: '3 Center Gimbal', color: '#fbbf24' },
      ],
    },
    starship_reentry: {
      title: 'BELLY-FLOP RE-ENTRY · ~70° AOA',
      legend: [
        { label: 'Ceramic Tile Shield', color: '#94a3b8' },
        { label: 'Bow-Shock Plasma', color: '#fb923c' },
      ],
    },
    booster_catch: {
      title: 'MECHAZILLA · TOWER CHOPSTICK CATCH',
      legend: [
        { label: 'Steel Catch Arms', color: '#38bdf8' },
        { label: 'Landing Burn', color: '#fbbf24' },
        { label: 'Zero Legs', color: '#34d399' },
      ],
    },
    ai_core: {
      title: 'NEURAL COMPUTE CORE · 3D TOPOLOGY',
      legend: [
        { label: 'Reasoning Nucleus', color: '#22d3ee' },
        { label: '1M Context Rings', color: '#818cf8' },
      ],
    },
  };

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

  function rotY(p, a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    return { x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c };
  }
  function rotX(p, a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    return { x: p.x, y: p.y * c - p.z * s, z: p.y * s + p.z * c };
  }
  function rotZ(p, a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    return { x: p.x * c - p.y * s, y: p.x * s + p.y * c, z: p.z };
  }
  function xform(p, yaw, pitch, roll) {
    return rotZ(rotX(rotY(p, yaw), pitch), roll || 0);
  }
  function proj(p, cx, cy, fov, dist) {
    const z = p.z + dist;
    const s = fov / Math.max(0.4, z);
    return { x: cx + p.x * s, y: cy + p.y * s, z, s };
  }

  function drawTube(ctx, o) {
    const {
      rTop,
      rBot,
      yTop,
      yBot,
      segs,
      yaw,
      pitch,
      roll,
      cx,
      cy,
      fov,
      dist,
      base,
      tileMask,
      accent,
      tileGlow,
      weldBand,
    } = o;
    const faces = [];
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p0 = xform({ x: Math.cos(a0) * rTop, y: yTop, z: Math.sin(a0) * rTop }, yaw, pitch, roll);
      const p1 = xform({ x: Math.cos(a1) * rTop, y: yTop, z: Math.sin(a1) * rTop }, yaw, pitch, roll);
      const p2 = xform({ x: Math.cos(a1) * rBot, y: yBot, z: Math.sin(a1) * rBot }, yaw, pitch, roll);
      const p3 = xform({ x: Math.cos(a0) * rBot, y: yBot, z: Math.sin(a0) * rBot }, yaw, pitch, roll);

      const ux = p1.x - p0.x,
        uy = p1.y - p0.y,
        uz = p1.z - p0.z;
      const vx = p3.x - p0.x,
        vy = p3.y - p0.y,
        vz = p3.z - p0.z;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const nnx = nx / nl,
        nny = ny / nl,
        nnz = nz / nl;
      if (nnz > 0.14) continue;

      // Studio three-point lighting: cool key left, warm fill bottom-right, crisp rim
      const key = Math.max(0, nnx * -0.64 + nny * -0.22 - nnz * 0.73);
      const fill = Math.max(0, nnx * 0.7 + nny * 0.35 - nnz * 0.5);
      const spec1 = Math.pow(Math.max(0, nnx * -0.45 + nny * -0.15 - nnz * 0.88), 22);
      const spec2 = Math.pow(Math.max(0, nnx * 0.58 + nny * 0.05 - nnz * 0.8), 16);
      const rim = Math.pow(1 - Math.abs(nnz), 2.8);

      const isTile = tileMask && i >= Math.floor(segs * 0.06) && i <= Math.floor(segs * 0.44);
      const br = isTile ? 26 : base.r;
      const bg = isTile ? 30 : base.g;
      const bb = isTile ? 39 : base.b;
      const band = weldBand ? 0.94 : 1.0;

      const light = (0.2 + key * 0.76 + fill * 0.22) * band;
      let r = br * light + spec1 * 210 + spec2 * accent.r * 0.38 + rim * accent.r * 0.28;
      let g = bg * light + spec1 * 220 + spec2 * accent.g * 0.38 + rim * accent.g * 0.28;
      let b = bb * light + spec1 * 235 + spec2 * accent.b * 0.45 + rim * accent.b * 0.34;

      if (isTile && tileGlow) {
        const tg = Math.max(0, tileGlow * (0.4 + 0.6 * Math.sin(i * 1.3)));
        r += tg * 165;
        g += tg * 62;
        b += tg * 12;
      }

      const rgb = `rgb(${Math.min(255, r | 0)},${Math.min(255, g | 0)},${Math.min(255, b | 0)})`;
      faces.push({
        z: (p0.z + p1.z + p2.z + p3.z) * 0.25,
        pts: [proj(p0, cx, cy, fov, dist), proj(p1, cx, cy, fov, dist), proj(p2, cx, cy, fov, dist), proj(p3, cx, cy, fov, dist)],
        fill: rgb,
        stroke: isTile ? 'rgba(255,255,255,0.12)' : rgb,
        lw: isTile ? 0.75 : 0.6,
      });
    }
    faces.sort((a, b) => b.z - a.z);
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      ctx.beginPath();
      ctx.moveTo(f.pts[0].x, f.pts[0].y);
      ctx.lineTo(f.pts[1].x, f.pts[1].y);
      ctx.lineTo(f.pts[2].x, f.pts[2].y);
      ctx.lineTo(f.pts[3].x, f.pts[3].y);
      ctx.closePath();
      ctx.fillStyle = f.fill;
      ctx.fill();
      ctx.strokeStyle = f.stroke;
      ctx.lineWidth = f.lw;
      ctx.stroke();
    }
  }

  // Smooth multi-ring ogive nosecone
  function drawOgive(ctx, opts) {
    const rings = 6;
    for (let r = 0; r < rings; r++) {
      const t0 = r / rings;
      const t1 = (r + 1) / rings;
      const r0 = opts.radius * Math.pow(Math.cos(t0 * Math.PI * 0.48), 0.78);
      const r1 = opts.radius * Math.pow(Math.cos(t1 * Math.PI * 0.48), 0.78);
      const y0 = opts.yBase - t0 * opts.height;
      const y1 = opts.yBase - t1 * opts.height;
      drawTube(ctx, {
        ...opts,
        rTop: Math.max(0.012, r1),
        rBot: r0,
        yTop: y1,
        yBot: y0,
        weldBand: r === 0,
      });
    }
  }

  function drawPoly(ctx, pts3, yaw, pitch, roll, cx, cy, fov, dist, fill, stroke, lw) {
    const pp = pts3.map((p) => proj(xform(p, yaw, pitch, roll), cx, cy, fov, dist));
    ctx.beginPath();
    ctx.moveTo(pp[0].x, pp[0].y);
    for (let i = 1; i < pp.length; i++) ctx.lineTo(pp[i].x, pp[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 1.2;
      ctx.stroke();
    }
  }

  function drawPlume(ctx, x, y, w, h, t, core, mid) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const flick = 0.9 + 0.1 * Math.sin(t * 32) + 0.05 * Math.sin(t * 53);
    const ph = h * flick;
    const g = ctx.createLinearGradient(x, y, x, y + ph);
    g.addColorStop(0, core);
    g.addColorStop(0.28, mid);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.48, y);
    ctx.quadraticCurveTo(x - w * 0.56, y + ph * 0.45, x, y + ph);
    ctx.quadraticCurveTo(x + w * 0.56, y + ph * 0.45, x + w * 0.48, y);
    ctx.closePath();
    ctx.fill();
    // Bright Mach diamond core
    const dg = ctx.createRadialGradient(x, y + ph * 0.16, 1, x, y + ph * 0.16, w * 0.45);
    dg.addColorStop(0, 'rgba(255,255,255,0.95)');
    dg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(x, y + ph * 0.16, w * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function renderFloorGrid(ctx, w, h, accent) {
    const fy = h * 0.88;
    const g = ctx.createRadialGradient(w * 0.5, fy, 4, w * 0.5, fy, w * 0.42);
    g.addColorStop(0, `rgba(${accent.r},${accent.g},${accent.b},0.16)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.65, w, h * 0.35);
    ctx.strokeStyle = `rgba(${accent.r},${accent.g},${accent.b},0.14)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, fy, w * 0.34, h * 0.045, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  function renderStarshipFull(ctx, w, h, t, dur, accentHex) {
    const accent = hexToRgb(accentHex);
    const steel = { r: 212, g: 222, b: 235 };
    const dark = { r: 44, g: 52, b: 68 };
    const cx = w * 0.5;
    const cy = h * 0.5;
    const unit = Math.min(w, h);
    const fov = unit * 1.48;
    const dist = 9.0;
    const yaw = t * 0.55 + 0.4;
    const pitch = -0.14;

    const p = Math.max(0, Math.min(1, t / Math.max(dur, 1)));
    const sep = p > 0.3 ? Math.min(1, (p - 0.3) / 0.42) : 0;
    const easeSep = 1 - Math.pow(1 - sep, 3);
    const sLift = -easeSep * 0.52;
    const bDrop = easeSep * 0.34;

    renderFloorGrid(ctx, w, h, accent);

    // Super Heavy booster main plume
    const noz = proj(xform({ x: 0, y: 2.15 + bDrop, z: 0 }, yaw, pitch, 0), cx, cy, fov, dist);
    drawPlume(ctx, noz.x, noz.y, unit * 0.095, unit * (0.14 + easeSep * 0.05), t, 'rgba(255,250,235,0.92)', 'rgba(56,189,248,0.52)');

    // Super Heavy 72m booster body (smooth 36 segs, subtle tank rings)
    drawTube(ctx, { rTop: 0.4, rBot: 0.4, yTop: 0.9 + bDrop, yBot: 2.15 + bDrop, segs: 36, yaw, pitch, roll: 0, cx, cy, fov, dist, base: steel, accent, weldBand: true });
    drawTube(ctx, { rTop: 0.4, rBot: 0.4, yTop: -0.18 + bDrop, yBot: 0.9 + bDrop, segs: 36, yaw, pitch, roll: 0, cx, cy, fov, dist, base: steel, accent });
    // Hot-staging vented interstage ring
    drawTube(ctx, { rTop: 0.415, rBot: 0.415, yTop: -0.36 + bDrop, yBot: -0.18 + bDrop, segs: 36, yaw, pitch, roll: 0, cx, cy, fov, dist, base: dark, accent });

    // 4 Titanium Grid Fins
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const fx = Math.cos(a) * 0.4,
        fz = Math.sin(a) * 0.4;
      const nx = Math.cos(a) * 0.78,
        nz = Math.sin(a) * 0.78;
      drawPoly(
        ctx,
        [
          { x: fx, y: -0.02 + bDrop, z: fz },
          { x: nx, y: -0.02 + bDrop, z: nz },
          { x: nx, y: 0.14 + bDrop, z: nz },
          { x: fx, y: 0.14 + bDrop, z: fz },
        ],
        yaw,
        pitch,
        0,
        cx,
        cy,
        fov,
        dist,
        'rgba(148,163,184,0.9)',
        'rgba(255,255,255,0.45)',
        1
      );
    }

    // Hot-stage ignition flare
    if (easeSep > 0.05) {
      const hpt = proj(xform({ x: 0, y: -0.36 + sLift, z: 0 }, yaw, pitch, 0), cx, cy, fov, dist);
      drawPlume(ctx, hpt.x, hpt.y, unit * 0.08, unit * (0.06 + easeSep * 0.1), t * 1.4, 'rgba(255,248,220,0.98)', 'rgba(251,146,60,0.78)');
    }

    // Upper Stage Starship + ceramic belly + smooth ogive nose
    drawTube(ctx, { rTop: 0.4, rBot: 0.4, yTop: -1.55 + sLift, yBot: -0.36 + sLift, segs: 36, yaw, pitch, roll: 0, cx, cy, fov, dist, base: steel, tileMask: true, accent });
    drawOgive(ctx, { radius: 0.4, yBase: -1.55 + sLift, height: 0.88, segs: 36, yaw, pitch, roll: 0, cx, cy, fov, dist, base: steel, tileMask: true, accent });

    // Forward & Aft aero flaps
    for (const side of [-1, 1]) {
      drawPoly(ctx, [
        { x: side * 0.39, y: -1.04 + sLift, z: 0 },
        { x: side * 0.86, y: -0.56 + sLift, z: 0 },
        { x: side * 0.86, y: -0.39 + sLift, z: 0 },
        { x: side * 0.39, y: -0.39 + sLift, z: 0 },
      ], yaw, pitch, 0, cx, cy, fov, dist, 'rgba(30,41,59,0.96)', 'rgba(255,255,255,0.34)', 1.2);
      drawPoly(ctx, [
        { x: side * 0.25, y: -1.94 + sLift, z: 0 },
        { x: side * 0.56, y: -1.7 + sLift, z: 0 },
        { x: side * 0.56, y: -1.57 + sLift, z: 0 },
        { x: side * 0.38, y: -1.57 + sLift, z: 0 },
      ], yaw, pitch, 0, cx, cy, fov, dist, 'rgba(30,41,59,0.96)', 'rgba(255,255,255,0.34)', 1.2);
    }
  }

  function renderRaptorCluster(ctx, w, h, t, _dur, accentHex) {
    const accent = hexToRgb(accentHex);
    const cx = w * 0.5;
    const cy = h * 0.51;
    const R = Math.min(w, h) * 0.4;
    const spin = t * 0.25;

    // Outer metallic heat-shield skirt bevel
    ctx.save();
    const outer = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    outer.addColorStop(0, '#475569');
    outer.addColorStop(0.5, '#0f172a');
    outer.addColorStop(1, '#334155');
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.ellipse(cx, cy, R * 1.12, R * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(${accent.r},${accent.g},${accent.b},0.48)`;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Recessed dark titanium thrust puck
    const inner = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.02);
    inner.addColorStop(0, '#020617');
    inner.addColorStop(0.85, '#0b1220');
    inner.addColorStop(1, '#1e293b');
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.ellipse(cx, cy, R * 1.01, R * 0.69, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const rings = [
      { count: 20, rad: 0.84, bell: 0.088, rim: '#94a3b8', glow: '#38bdf8' },
      { count: 10, rad: 0.51, bell: 0.098, rim: '#cbd5e1', glow: '#818cf8' },
      { count: 3, rad: 0.19, bell: 0.108, rim: '#fcd34d', glow: '#fbbf24' },
    ];
    const bells = [];
    for (const rg of rings) {
      for (let i = 0; i < rg.count; i++) {
        const a = (i / rg.count) * Math.PI * 2 + spin * (rg.count === 3 ? -1.4 : 1);
        bells.push({
          x: cx + Math.cos(a) * R * rg.rad,
          y: cy + Math.sin(a) * R * rg.rad * 0.66,
          z: Math.sin(a),
          r: R * rg.bell,
          rim: rg.rim,
          glow: rg.glow,
          idx: i + rg.count * 3,
        });
      }
    }
    bells.sort((a, b) => a.z - b.z);

    for (let i = 0; i < bells.length; i++) {
      const b = bells[i];
      const pulse = 0.78 + 0.22 * Math.sin(t * 20 + b.idx);
      // Outer regenerative cooling copper-steel bell wall
      const wall = ctx.createRadialGradient(b.x - b.r * 0.25, b.y - b.r * 0.2, b.r * 0.1, b.x, b.y, b.r);
      wall.addColorStop(0, '#1e293b');
      wall.addColorStop(0.75, '#0f172a');
      wall.addColorStop(1, b.rim);
      ctx.fillStyle = wall;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.r, b.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Inner Mach diamond incandescent throat
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const mg = ctx.createRadialGradient(b.x, b.y, 0.5, b.x, b.y, b.r * 1.18 * pulse);
      mg.addColorStop(0, 'rgba(255,255,255,0.98)');
      mg.addColorStop(0.32, b.glow);
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.r * 1.18 * pulse, b.r * 0.9 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderStarshipReentry(ctx, w, h, t, _dur, accentHex) {
    const accent = hexToRgb(accentHex);
    const steel = { r: 205, g: 214, b: 228 };
    const cx = w * 0.5;
    const cy = h * 0.48;
    const unit = Math.min(w, h);
    const fov = unit * 1.4;
    const dist = 6.2;
    const yaw = 0.3 + Math.sin(t * 0.65) * 0.22;
    const pitch = -0.18;
    const roll = 1.24; // ~71° belly-flop

    // Layered hypersonic bow-shock plasma envelope
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const shimmer = 0.92 + 0.08 * Math.sin(t * 24);
    const outer = ctx.createRadialGradient(cx, cy + unit * 0.14, unit * 0.04, cx, cy + unit * 0.12, unit * 0.48 * shimmer);
    outer.addColorStop(0, 'rgba(255,252,230,0.96)');
    outer.addColorStop(0.28, 'rgba(251,146,60,0.84)');
    outer.addColorStop(0.6, 'rgba(244,63,94,0.36)');
    outer.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.ellipse(cx, cy + unit * 0.12, unit * 0.44, unit * 0.18, -0.12, 0, Math.PI * 2);
    ctx.fill();

    // Streaming ionized wake streaks
    for (let i = 0; i < 18; i++) {
      const sp = (t * 1.35 + i * 0.17) % 1;
      const sx = cx - unit * 0.38 + (i / 18) * unit * 0.76;
      const sy = cy + unit * 0.08 + sp * unit * 0.22;
      ctx.strokeStyle = `rgba(251,191,36,${(1 - sp) * 0.58})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 20, sy - 58);
      ctx.stroke();
    }
    ctx.restore();

    drawTube(ctx, { rTop: 0.44, rBot: 0.44, yTop: -0.95, yBot: 1.15, segs: 36, yaw, pitch, roll, cx, cy, fov, dist, base: steel, tileMask: true, tileGlow: 0.65, accent });
    drawOgive(ctx, { radius: 0.44, yBase: -0.95, height: 0.96, segs: 36, yaw, pitch, roll, cx, cy, fov, dist, base: steel, tileMask: true, tileGlow: 0.85, accent });

    for (const side of [-1, 1]) {
      drawPoly(ctx, [
        { x: side * 0.42, y: 0.24, z: 0 },
        { x: side * 0.94, y: 0.84, z: -0.14 },
        { x: side * 0.94, y: 1.12, z: -0.14 },
        { x: side * 0.42, y: 1.12, z: 0 },
      ], yaw, pitch, roll, cx, cy, fov, dist, 'rgba(28,36,52,0.95)', '#fb923c', 1.6);
    }
  }

  function renderBoosterCatch(ctx, w, h, t, dur, accentHex) {
    const accent = hexToRgb(accentHex);
    const steel = { r: 212, g: 222, b: 235 };
    const cx = w * 0.55;
    const cy = h * 0.53;
    const unit = Math.min(w, h);
    const fov = unit * 1.45;
    const dist = 8.4;
    const yaw = 0.35 + t * 0.14;
    const pitch = -0.12;

    const p = Math.max(0, Math.min(1, t / Math.max(dur, 1)));
    const descend = Math.pow(1 - Math.min(1, p / 0.72), 2.3);
    const by = -1.45 * descend;
    const armClose = p > 0.5 ? Math.min(1, (p - 0.5) / 0.34) : 0;
    const locked = armClose > 0.86;

    renderFloorGrid(ctx, w, h, accent);

    // 3D Launch Tower truss on left
    const tx = cx - unit * 0.25;
    const tw = unit * 0.1;
    const tTop = cy - unit * 0.38;
    const tBot = cy + unit * 0.38;
    ctx.fillStyle = 'rgba(15,23,42,0.95)';
    ctx.strokeStyle = 'rgba(148,163,184,0.6)';
    ctx.lineWidth = 2;
    ctx.fillRect(tx - tw * 0.5, tTop, tw, tBot - tTop);
    ctx.strokeRect(tx - tw * 0.5, tTop, tw, tBot - tTop);
    ctx.strokeStyle = 'rgba(148,163,184,0.38)';
    ctx.lineWidth = 1.4;
    const bays = 8;
    const bayH = (tBot - tTop) / bays;
    for (let i = 0; i < bays; i++) {
      const yy = tTop + i * bayH;
      ctx.beginPath();
      ctx.moveTo(tx - tw * 0.48, yy);
      ctx.lineTo(tx + tw * 0.48, yy + bayH);
      ctx.moveTo(tx + tw * 0.48, yy);
      ctx.lineTo(tx - tw * 0.48, yy + bayH);
      ctx.stroke();
    }

    // Landing burn plume dimming smoothly to shutdown
    const noz = proj(xform({ x: 0, y: 1.5 + by, z: 0 }, yaw, pitch, 0), cx, cy, fov, dist);
    const burn = 1 - Math.max(0, (p - 0.72) / 0.22);
    if (burn > 0.04) {
      drawPlume(ctx, noz.x, noz.y, unit * 0.08 * burn, unit * 0.2 * burn, t, 'rgba(255,248,225,0.96)', 'rgba(251,146,60,0.72)');
    }

    // Smooth descending booster
    drawTube(ctx, { rTop: 0.38, rBot: 0.38, yTop: -1.1 + by, yBot: 1.5 + by, segs: 36, yaw, pitch, roll: 0, cx, cy, fov, dist, base: steel, accent });

    // Beveled Chopstick Arms closing cleanly onto side pins
    const armY = cy - unit * 0.085;
    const armReach = unit * 0.39;
    const spread = (1 - armClose) * (unit * 0.055) + unit * 0.02;
    const armColor = locked ? '#34d399' : accentHex;
    for (const dy of [-spread, spread]) {
      ctx.save();
      ctx.strokeStyle = 'rgba(226,232,240,0.92)';
      ctx.lineWidth = Math.max(6, unit * 0.022);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx + tw * 0.35, armY + dy * 0.32);
      ctx.lineTo(tx + armReach, armY + dy);
      ctx.stroke();

      // Catch-rail highlight LED strip
      ctx.strokeStyle = armColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(tx + armReach * 0.55, armY + dy * 0.65);
      ctx.lineTo(tx + armReach, armY + dy);
      ctx.stroke();
      ctx.restore();
    }
  }

  function renderAiCore(ctx, w, h, t, _dur, accentHex) {
    const accent = hexToRgb(accentHex);
    const cx = w * 0.5;
    const cy = h * 0.5;
    const R = Math.min(w, h) * 0.25;

    // Inner glowing nucleus
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const nuc = ctx.createRadialGradient(cx, cy, 4, cx, cy, R * 1.4);
    nuc.addColorStop(0, 'rgba(255,255,255,0.95)');
    nuc.addColorStop(0.28, `rgba(${accent.r},${accent.g},${accent.b},0.65)`);
    nuc.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = nuc;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Orbiting telemetry rings + traveling nodes
    for (let i = 0; i < 3; i++) {
      const ang = t * (0.55 + i * 0.22) * (i % 2 === 0 ? 1 : -1) + i * 1.05;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.scale(1, 0.34);
      ctx.strokeStyle = `rgba(${accent.r},${accent.g},${accent.b},${0.68 - i * 0.14})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, R * (1.28 + i * 0.26), 0, Math.PI * 2);
      ctx.stroke();
      const na = t * 1.8 + i * 2.1;
      const nx = Math.cos(na) * R * (1.28 + i * 0.26);
      const ny = Math.sin(na) * R * (1.28 + i * 0.26);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(nx, ny, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Smooth glossy octahedral crystal core
    const raw = [
      { x: 0, y: -1.35, z: 0 },
      { x: 0, y: 1.35, z: 0 },
      { x: 1.08, y: 0, z: 0 },
      { x: -1.08, y: 0, z: 0 },
      { x: 0, y: 0, z: 1.08 },
      { x: 0, y: 0, z: -1.08 },
    ];
    const pts = raw.map((p) => proj(xform(p, t * 0.85, 0.4 + Math.sin(t * 0.5) * 0.14, 0), cx, cy, R * 3.1, 4.6));
    const tris = [
      [0, 2, 4], [0, 4, 3], [0, 3, 5], [0, 5, 2],
      [1, 4, 2], [1, 3, 4], [1, 5, 3], [1, 2, 5],
    ];
    tris
      .map((tri) => ({ tri, z: (pts[tri[0]].z + pts[tri[1]].z + pts[tri[2]].z) / 3 }))
      .sort((a, b) => b.z - a.z)
      .forEach((f, idx) => {
        const [a, b, c] = f.tri;
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.lineTo(pts[c].x, pts[c].y);
        ctx.closePath();
        ctx.fillStyle = `rgba(${accent.r},${accent.g},${accent.b},${0.24 + (idx / 8) * 0.48})`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.78)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
  }

  function render(canvas, modelType, t, duration, accentHex) {
    const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (!ctx || !modelType || modelType === 'none') return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    switch (modelType) {
      case 'starship_full':
        renderStarshipFull(ctx, w, h, t, duration, accentHex || '#22d3ee');
        break;
      case 'raptor_cluster':
        renderRaptorCluster(ctx, w, h, t, duration, accentHex || '#22d3ee');
        break;
      case 'starship_reentry':
        renderStarshipReentry(ctx, w, h, t, duration, accentHex || '#22d3ee');
        break;
      case 'booster_catch':
        renderBoosterCatch(ctx, w, h, t, duration, accentHex || '#22d3ee');
        break;
      case 'ai_core':
        renderAiCore(ctx, w, h, t, duration, accentHex || '#22d3ee');
        break;
      default:
        break;
    }
  }

  return { render, META };
});
