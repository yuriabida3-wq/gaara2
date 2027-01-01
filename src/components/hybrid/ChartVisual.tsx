import type { ChartSpec } from '../../types/episode.ts';
import type { StylePack } from '../../lib/styles.ts';

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function formatNum(val: number, decimals = 0): string {
  if (Math.abs(val) >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}B`;
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

interface ChartVisualProps {
  spec: ChartSpec;
  stylePack: StylePack;
  progress: number; // 0..1
  compact?: boolean;
}

const PALETTE_CYCLE = ['#F59E0B', '#38BDF8', '#10B981', '#F43F5E', '#A78BFA', '#FB923C'];

export function ChartVisual({ spec, stylePack, progress, compact = false }: ChartVisualProps) {
  const p = easeOutCubic(progress);
  const items = spec.items?.length ? spec.items : [];
  const maxVal = items.reduce((m, it) => Math.max(m, Math.abs(it.max_value ?? it.value)), 0) || 100;

  if (spec.kind === 'counter') {
    const first = items[0] || { label: spec.title || 'Metric', value: 0 };
    const shown = first.value * p;
    return (
      <div className="flex flex-col items-center justify-center w-full h-full px-4 text-center">
        {spec.title && (
          <div className="text-xs uppercase tracking-[0.14em] font-semibold mb-2" style={{ color: stylePack.muted }}>
            {spec.title}
          </div>
        )}
        <div
          className={`${compact ? 'text-4xl' : 'text-6xl md:text-7xl'} font-display font-extrabold tabular-nums leading-none`}
          style={{ color: stylePack.accent }}
        >
          {spec.prefix || ''}
          {formatNum(shown, spec.decimals ?? 0)}
          {spec.suffix || first.unit || ''}
        </div>
        {(spec.subtitle || first.note) && (
          <div className="mt-3 text-sm md:text-base font-medium" style={{ color: stylePack.text }}>
            {spec.subtitle || first.note}
          </div>
        )}
      </div>
    );
  }

  if (spec.kind === 'seat') {
    const total = spec.total_seats || items.reduce((s, x) => s + Math.max(0, x.value), 0) || 100;
    const majority = spec.majority_mark || Math.floor(total / 2) + 1;
    const seatsToDraw = compact ? 90 : Math.min(total, 140);
    const ratio = seatsToDraw / total;

    const assignedColors: string[] = [];
    items.forEach((it, idx) => {
      const count = Math.max(1, Math.round(it.value * ratio));
      const c = it.color || (it.highlight ? stylePack.accent : PALETTE_CYCLE[(idx + 1) % PALETTE_CYCLE.length]);
      for (let k = 0; k < count && assignedColors.length < seatsToDraw; k++) {
        assignedColors.push(c);
      }
    });
    while (assignedColors.length < seatsToDraw) assignedColors.push(stylePack.surfaceAlt);

    const rows = compact ? 4 : 5;
    const rawDots: Array<{ x: number; y: number; angle: number }> = [];
    for (let r = 0; r < rows; r++) {
      const radius = 58 + r * (compact ? 15 : 22);
      const countInRow = Math.round((seatsToDraw / rows) * (0.7 + r * 0.14));
      for (let j = 0; j < countInRow && rawDots.length < seatsToDraw; j++) {
        const angle = Math.PI - (j / Math.max(1, countInRow - 1)) * Math.PI;
        rawDots.push({
          x: 220 + Math.cos(angle) * radius,
          y: 195 - Math.sin(angle) * radius,
          angle,
        });
      }
    }
    rawDots.sort((a, b) => b.angle - a.angle || a.x - b.x);
    const dots: Array<{ x: number; y: number; color: string }> = rawDots.map((d, idx) => ({
      x: d.x,
      y: d.y,
      color: assignedColors[idx] || stylePack.surfaceAlt,
    }));

    const visibleDots = Math.max(1, Math.round(dots.length * p));
    return (
      <div
        className="w-full h-full flex flex-col justify-between p-4 rounded-xl border"
        style={{ backgroundColor: stylePack.surface, borderColor: stylePack.border }}
      >
        <div className="flex items-baseline justify-between gap-2">
          <div className="font-display font-bold text-sm md:text-lg" style={{ color: stylePack.text }}>
            {spec.title || 'Seat Breakdown'}
          </div>
          <div className="font-mono-num text-[11px]" style={{ color: stylePack.muted }}>
            Majority {majority} / {total}
          </div>
        </div>
        <svg viewBox="0 0 440 212" className="w-full flex-1 max-h-[250px]">
          <line x1={220} y1={24} x2={220} y2={200} stroke={stylePack.muted} strokeDasharray="4 4" strokeWidth={1.5} opacity={0.65} />
          {dots.slice(0, visibleDots).map((d, i) => (
            <circle key={i} cx={d.x} cy={d.y} r={compact ? 4.2 : 5.4} fill={d.color} />
          ))}
          <text x={220} y={182} textAnchor="middle" fill={stylePack.text} fontSize={22} fontWeight={800} fontFamily="var(--font-display)">
            {total}
          </text>
          <text x={220} y={198} textAnchor="middle" fill={stylePack.muted} fontSize={10} fontFamily="var(--font-mono)">
            TOTAL SEATS
          </text>
        </svg>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-2 border-t" style={{ borderColor: stylePack.border }}>
          {items.map((it, idx) => {
            const c = it.color || (it.highlight ? stylePack.accent : PALETTE_CYCLE[(idx + 1) % PALETTE_CYCLE.length]);
            return (
              <div key={it.label} className="flex items-center gap-2 text-xs">
                <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: c }} />
                <span style={{ color: stylePack.text }} className="font-medium">{it.label}</span>
                <span className="font-mono-num font-bold" style={{ color: c }}>{Math.round(it.value * p)}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (spec.kind === 'donut') {
    const total = items.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
    const radius = 58;
    const circ = 2 * Math.PI * radius;
    let offset = 0;
    return (
      <div
        className="w-full h-full flex items-center justify-center gap-6 p-5 rounded-xl border"
        style={{ backgroundColor: stylePack.surface, borderColor: stylePack.border }}
      >
        <svg viewBox="0 0 160 160" className={compact ? 'w-24 h-24 shrink-0' : 'w-44 h-44 shrink-0'}>
          <circle cx={80} cy={80} r={radius} fill="none" stroke={stylePack.surfaceAlt} strokeWidth={20} />
          {items.map((it, idx) => {
            const share = Math.max(0, it.value) / total;
            const dash = share * circ * p;
            const color = it.color || (it.highlight ? stylePack.accent : PALETTE_CYCLE[idx % PALETTE_CYCLE.length]);
            const el = (
              <circle
                key={it.label}
                cx={80}
                cy={80}
                r={radius}
                fill="none"
                stroke={color}
                strokeWidth={20}
                strokeDasharray={`${dash} ${circ}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 80 80)"
              />
            );
            offset += share * circ;
            return el;
          })}
          <text x={80} y={78} textAnchor="middle" fill={stylePack.text} fontSize={20} fontWeight={800} fontFamily="var(--font-mono)">
            {items[0] ? `${Math.round((items[0].value / total) * 100 * p)}%` : ''}
          </text>
          <text x={80} y={96} textAnchor="middle" fill={stylePack.muted} fontSize={9.5}>
            {items[0]?.label.slice(0, 12) || ''}
          </text>
        </svg>
        <div className="space-y-2 min-w-0">
          {spec.title && (
            <div className="font-display font-bold text-base md:text-lg mb-2" style={{ color: stylePack.text }}>
              {spec.title}
            </div>
          )}
          {items.map((it, idx) => {
            const color = it.color || (it.highlight ? stylePack.accent : PALETTE_CYCLE[idx % PALETTE_CYCLE.length]);
            return (
              <div key={it.label} className="flex items-center gap-2.5 text-sm">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: color }} />
                <span className="truncate font-medium" style={{ color: stylePack.text }}>{it.label}</span>
                <span className="font-mono-num font-bold ml-auto" style={{ color }}>
                  {formatNum(it.value * p)}
                  {it.unit || spec.unit || ''}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (spec.kind === 'line') {
    const w = 520;
    const h = 210;
    const pad = 28;
    const pts = items.map((it, idx) => {
      const x = pad + (idx / Math.max(1, items.length - 1)) * (w - pad * 2);
      const y = h - pad - (Math.max(0, it.value) / maxVal) * (h - pad * 2);
      return { x, y, label: it.label, value: it.value };
    });
    const pathD = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
    const areaD = pts.length ? `${pathD} L ${pts[pts.length - 1].x} ${h - pad} L ${pts[0].x} ${h - pad} Z` : '';
    return (
      <div
        className="w-full h-full flex flex-col p-4 rounded-xl border"
        style={{ backgroundColor: stylePack.surface, borderColor: stylePack.border }}
      >
        {spec.title && (
          <div className="font-display font-bold text-sm md:text-lg mb-1" style={{ color: stylePack.text }}>
            {spec.title}
          </div>
        )}
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full flex-1">
          {[0.25, 0.5, 0.75, 1].map((g) => (
            <line key={g} x1={pad} y1={h - pad - g * (h - pad * 2)} x2={w - pad} y2={h - pad - g * (h - pad * 2)} stroke={stylePack.border} strokeWidth={1} />
          ))}
          <defs>
            <clipPath id="lineReveal">
              <rect x={0} y={0} width={w * p} height={h} />
            </clipPath>
          </defs>
          <g clipPath="url(#lineReveal)">
            {areaD && <path d={areaD} fill={stylePack.accent} fillOpacity={0.14} />}
            {pathD && <path d={pathD} fill="none" stroke={stylePack.accent} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />}
            {pts.map((pt) => (
              <g key={pt.label}>
                <circle cx={pt.x} cy={pt.y} r={5} fill={stylePack.accent} stroke={stylePack.surface} strokeWidth={2} />
                <text x={pt.x} y={pt.y - 10} textAnchor="middle" fill={stylePack.text} fontSize={11} fontWeight={700} fontFamily="var(--font-mono)">
                  {formatNum(pt.value)}{spec.unit || ''}
                </text>
              </g>
            ))}
          </g>
          {pts.map((pt) => (
            <text key={`lbl_${pt.label}`} x={pt.x} y={h - 8} textAnchor="middle" fill={stylePack.muted} fontSize={11}>
              {pt.label}
            </text>
          ))}
        </svg>
      </div>
    );
  }

  if (spec.kind === 'vs') {
    const left = items[0] || { label: 'Side A', value: 65, max_value: 100 };
    const right = items[1] || { label: 'Side B', value: 25, max_value: 100, highlight: true };
    const sides = [left, right];
    return (
      <div className="w-full h-full flex flex-col justify-center gap-3 p-2">
        {spec.title && (
          <div className="text-center font-display font-bold text-base md:text-xl" style={{ color: stylePack.text }}>
            {spec.title}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 md:gap-5 items-stretch">
          {sides.map((side, i) => {
            const c = side.highlight ? stylePack.accent : i === 0 ? stylePack.muted : stylePack.accent2;
            const pct = Math.min(100, (Math.max(0, side.value) / maxVal) * 100 * p);
            return (
              <div
                key={side.label}
                className="rounded-xl p-4 md:p-5 border flex flex-col justify-between gap-3"
                style={{
                  backgroundColor: stylePack.surface,
                  borderColor: side.highlight ? stylePack.accent : stylePack.border,
                }}
              >
                <div>
                  <div className="text-xs uppercase tracking-wider font-semibold mb-1" style={{ color: c }}>
                    {side.highlight ? 'Highlighted' : `Option ${i + 1}`}
                  </div>
                  <div className="font-display font-bold text-lg md:text-2xl leading-tight" style={{ color: stylePack.text }}>
                    {side.label}
                  </div>
                </div>
                <div className="font-mono-num text-3xl md:text-4xl font-bold" style={{ color: side.highlight ? stylePack.accent : stylePack.text }}>
                  {spec.prefix || ''}
                  {formatNum(side.value * p)}
                  {side.unit || spec.unit || ''}
                </div>
                <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: stylePack.surfaceAlt }}>
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: c }} />
                </div>
                {side.note && <div className="text-xs leading-snug" style={{ color: stylePack.muted }}>{side.note}</div>}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (spec.kind === 'split') {
    const total = items.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
    return (
      <div
        className="w-full h-full flex flex-col justify-center gap-4 p-5 rounded-xl border"
        style={{ backgroundColor: stylePack.surface, borderColor: stylePack.border }}
      >
        {spec.title && (
          <div className="font-display font-bold text-base md:text-xl" style={{ color: stylePack.text }}>
            {spec.title}
          </div>
        )}
        <div className="w-full h-12 rounded-lg overflow-hidden flex border" style={{ borderColor: stylePack.border }}>
          {items.map((it, idx) => {
            const pct = (Math.max(0, it.value) / total) * 100 * p;
            const c = it.color || (it.highlight ? stylePack.accent : PALETTE_CYCLE[idx % PALETTE_CYCLE.length]);
            return (
              <div
                key={it.label}
                style={{ width: `${pct}%`, backgroundColor: c }}
                className="h-full flex items-center justify-center text-xs font-bold text-slate-950 overflow-hidden whitespace-nowrap px-1"
              >
                {pct > 14 ? `${Math.round((it.value / total) * 100)}%` : ''}
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {items.map((it, idx) => {
            const c = it.color || (it.highlight ? stylePack.accent : PALETTE_CYCLE[idx % PALETTE_CYCLE.length]);
            return (
              <div key={it.label} className="flex items-center gap-2 text-xs">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: c }} />
                <span className="truncate font-medium" style={{ color: stylePack.text }}>{it.label}</span>
                <span className="font-mono-num ml-auto font-bold" style={{ color: c }}>{formatNum(it.value)}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Default: bar / bar_race
  return (
    <div
      className="w-full h-full flex flex-col justify-center gap-3 p-4 md:p-6 rounded-xl border"
      style={{ backgroundColor: stylePack.surface, borderColor: stylePack.border }}
    >
      {spec.title && (
        <div className="flex items-baseline justify-between gap-2 mb-1">
          <div className="font-display font-bold text-base md:text-xl" style={{ color: stylePack.text }}>
            {spec.title}
          </div>
          {spec.subtitle && (
            <div className="text-xs font-mono-num" style={{ color: stylePack.muted }}>
              {spec.subtitle}
            </div>
          )}
        </div>
      )}
      <div className="space-y-3">
        {items.map((it, idx) => {
          const pct = Math.max(4, Math.min(100, (Math.abs(it.value) / maxVal) * 100 * p));
          const barColor = it.highlight
            ? stylePack.accent
            : it.color || (idx === 0 ? stylePack.accent2 : stylePack.muted);
          return (
            <div key={it.label} className="space-y-1">
              <div className="flex items-baseline justify-between text-xs md:text-sm gap-2">
                <span className="font-semibold truncate" style={{ color: stylePack.text }}>
                  {it.label}
                </span>
                <span className="font-mono-num font-bold shrink-0" style={{ color: it.highlight ? stylePack.accent : stylePack.text }}>
                  {spec.prefix || ''}
                  {formatNum(it.value * p, spec.decimals ?? 0)}
                  {it.unit || spec.unit || ''}
                </span>
              </div>
              <div className="w-full h-3 md:h-4 rounded-sm overflow-hidden" style={{ backgroundColor: stylePack.surfaceAlt }}>
                <div
                  className="h-full rounded-sm transition-none"
                  style={{ width: `${pct}%`, backgroundColor: barColor }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
