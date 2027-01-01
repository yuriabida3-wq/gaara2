import { useMemo } from 'react';
import { geoMercator, geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { FeatureCollection, Geometry } from 'geojson';
import worldData from 'world-atlas/countries-110m.json';
import type { MapSpec } from '../../types/episode.ts';
import type { StylePack } from '../../lib/styles.ts';
import { KNOWN_CITIES, MAP_PRESETS } from '../../lib/catalog.ts';

interface CountryProperties {
  name?: string;
}

const WORLD_GEO = feature(
  worldData as unknown as Parameters<typeof feature>[0],
  (worldData as unknown as { objects: { countries: Parameters<typeof feature>[1] } }).objects.countries
) as unknown as FeatureCollection<Geometry, CountryProperties>;

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

interface MapVisualProps {
  spec: MapSpec;
  stylePack: StylePack;
  progress: number; // 0..1 reveal progress
  compact?: boolean;
}

export function MapVisual({ spec, stylePack, progress, compact = false }: MapVisualProps) {
  const preset = MAP_PRESETS[spec.region] || MAP_PRESETS.world;
  const width = compact ? 320 : 880;
  const height = compact ? 180 : 440;
  const p = easeOutCubic(progress);

  const highlightSet = useMemo(() => {
    const names = spec.highlight_countries?.length ? spec.highlight_countries : preset.defaultCountries;
    return new Set(names.map((n) => n.toLowerCase().trim()));
  }, [spec.highlight_countries, preset.defaultCountries]);

  const { paths, projection } = useMemo(() => {
    const baseScale = preset.scale * (width / 880);
    const scaleFactor = compact ? 1 : 0.92 + 0.08 * p;
    const proj =
      spec.region === 'world'
        ? geoNaturalEarth1()
            .center(preset.center)
            .scale(baseScale * scaleFactor)
            .translate([width / 2, height / 2])
        : geoMercator()
            .center(preset.center)
            .scale(baseScale * scaleFactor)
            .translate([width / 2, height / 2]);

    const pathGen = geoPath().projection(proj);
    const built = WORLD_GEO.features.map((feat, idx) => {
      const name = String(feat.properties?.name || '');
      const isHighlighted = highlightSet.has(name.toLowerCase());
      return {
        id: String(feat.id ?? idx),
        name,
        d: pathGen(feat) || '',
        isHighlighted,
      };
    });
    return { paths: built, projection: proj };
  }, [preset, width, height, compact, p, spec.region, highlightSet]);

  const resolvedPins = useMemo(() => {
    const list = spec.pins?.length ? spec.pins : preset.suggestedPins.slice(0, compact ? 2 : 4);
    return list
      .map((pin) => {
        const coords = projection([pin.lon, pin.lat]);
        if (!coords || !Number.isFinite(coords[0]) || !Number.isFinite(coords[1])) return null;
        return {
          ...pin,
          x: coords[0],
          y: coords[1],
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [spec.pins, preset.suggestedPins, projection, compact]);

  const resolvedArcs = useMemo(() => {
    if (!spec.arcs?.length || compact) return [];
    const lookup = (ref: string) => {
      const pinHit = resolvedPins.find((rp) => rp.name.toLowerCase() === ref.toLowerCase());
      if (pinHit) return [pinHit.x, pinHit.y] as [number, number];
      const city = KNOWN_CITIES[ref.toLowerCase()];
      if (city) {
        const c = projection([city.lon, city.lat]);
        if (c) return [c[0], c[1]] as [number, number];
      }
      return null;
    };
    return spec.arcs
      .map((arc, idx) => {
        const a = lookup(arc.from);
        const b = lookup(arc.to);
        if (!a || !b) return null;
        const mx = (a[0] + b[0]) / 2;
        const my = (a[1] + b[1]) / 2 - Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.24;
        return {
          id: `arc_${idx}`,
          d: `M ${a[0]} ${a[1]} Q ${mx} ${my} ${b[0]} ${b[1]}`,
          label: arc.label,
          color: arc.color || stylePack.accent2,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [spec.arcs, resolvedPins, projection, compact, stylePack.accent2]);

  return (
    <div
      className="relative w-full h-full overflow-hidden rounded-xl border"
      style={{
        backgroundColor: stylePack.mode === 'light' ? 'rgba(226, 232, 240, 0.5)' : 'rgba(8, 13, 22, 0.85)',
        borderColor: stylePack.border,
      }}
    >
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full block" role="img" aria-label={spec.title || `${preset.label} map`}>
        <defs>
          <radialGradient id={`mapGlow_${spec.region}`} cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor={stylePack.accent} stopOpacity={stylePack.mode === 'light' ? 0.1 : 0.14} />
            <stop offset="100%" stopColor={stylePack.bg} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width={width} height={height} fill={`url(#mapGlow_${spec.region})`} />

        {/* Country vectors */}
        <g>
          {paths.map((item) =>
            item.d ? (
              <path
                key={item.id}
                d={item.d}
                fill={item.isHighlighted ? stylePack.mapHighlight : stylePack.mapLand}
                fillOpacity={item.isHighlighted ? 0.28 + 0.52 * p : 0.88}
                stroke={item.isHighlighted ? stylePack.mapHighlight : stylePack.mapStroke}
                strokeWidth={item.isHighlighted ? (compact ? 1.2 : 1.8) : compact ? 0.5 : 0.75}
              />
            ) : null
          )}
        </g>

        {/* Flight / corridor arcs */}
        {resolvedArcs.map((arc) => (
          <path
            key={arc.id}
            d={arc.d}
            fill="none"
            stroke={arc.color}
            strokeWidth={2.5}
            strokeDasharray="8 6"
            strokeOpacity={0.3 + 0.65 * p}
          />
        ))}

        {/* Pins */}
        {resolvedPins.map((pin, idx) => {
          const pinAppear = Math.max(0, Math.min(1, (progress - idx * 0.1) / 0.35));
          const r = compact ? 3.5 : 5.5;
          return (
            <g
              key={`${pin.name}_${idx}`}
              transform={`translate(${pin.x}, ${pin.y})`}
              opacity={pinAppear}
            >
              {!compact && (
                <circle
                  r={r * (1.8 + 0.9 * (progress % 1))}
                  fill="none"
                  stroke={pin.color || stylePack.accent2}
                  strokeWidth={1.6}
                  strokeOpacity={0.45}
                />
              )}
              <circle
                r={r}
                fill={pin.color || stylePack.accent}
                stroke={stylePack.bg}
                strokeWidth={compact ? 1.2 : 2}
              />
              {!compact && (
                <g transform={`translate(${idx % 2 === 0 ? 10 : 10}, -6)`}>
                  <rect
                    x={-2}
                    y={-12}
                    width={(pin.label || pin.name).length * 7.4 + 12}
                    height={19}
                    rx={4}
                    fill={stylePack.bg}
                    fillOpacity={0.86}
                    stroke={stylePack.border}
                    strokeWidth={0.8}
                  />
                  <text
                    x={4}
                    y={1}
                    fontSize={11.5}
                    fontWeight={600}
                    fill={stylePack.text}
                    fontFamily="var(--font-sans)"
                  >
                    {pin.label || pin.name}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {!compact && spec.title && (
        <div
          className="absolute top-3 left-3 px-2.5 py-1 rounded text-xs font-semibold tracking-wide uppercase"
          style={{
            backgroundColor: stylePack.captionBg,
            color: stylePack.text,
            border: `1px solid ${stylePack.border}`,
          }}
        >
          {spec.title}
        </div>
      )}
    </div>
  );
}
