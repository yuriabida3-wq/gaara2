import React from 'react';
import {
  getAccentPalette,
  type AccentTheme,
  type EpisodeScene,
} from '../types/episode.ts';
import { clamp01, easeInOutCubic, easeOutBack, easeOutExpo } from '../lib/stageEngine.ts';
import { sanitizeUrl } from '../lib/validate.ts';
import { getHighlightPalette } from '../lib/contrast.ts';

interface SceneRendererProps {
  scene: EpisodeScene;
  localTime: number;
  duration: number;
  accent: AccentTheme;
  isVertical: boolean;
  compact3d?: boolean;
}

function formatAnimValue(target: number, progress: number): string {
  const num = Number(target) || 0;
  const val = num * progress;
  if (Number.isInteger(num)) {
    return String(Math.round(val));
  }
  const raw = String(num);
  const decPart = raw.split('.')[1] || '';
  const decimals = Math.min(2, Math.max(1, decPart.length));
  return val.toFixed(decimals);
}

function renderHighlighted(
  text: string,
  phrase: string | undefined,
  colorHex: string,
  progress: number,
  surface: 'dark' | 'light' = 'dark'
) {
  if (!phrase?.trim()) return text;
  const idx = text.toLowerCase().indexOf(phrase.toLowerCase());
  if (idx === -1) return text;
  const sweep = easeOutExpo(clamp01((progress - 0.16) / 0.28));
  const hp = getHighlightPalette(colorHex, surface);
  return (
    <>
      {text.slice(0, idx)}
      <span
        style={{
          backgroundImage: `linear-gradient(90deg, ${hp.bgRgba} 0%, ${hp.bgRgba} 100%)`,
          backgroundSize: `${sweep * 100}% 100%`,
          backgroundRepeat: 'no-repeat',
          boxShadow: `inset 0 -3px 0 ${hp.underlineColor}`,
          padding: '0 6px',
          borderRadius: 4,
          color: hp.textColor,
          fontWeight: hp.fontWeight,
        }}
      >
        {text.slice(idx, idx + phrase.length)}
      </span>
      {text.slice(idx + phrase.length)}
    </>
  );
}

export const SceneRenderer: React.FC<SceneRendererProps> = ({
  scene,
  localTime,
  duration,
  accent,
  isVertical,
  compact3d = false,
}) => {
  const pal = getAccentPalette(accent);
  const d = scene.data;
  const p = clamp01(localTime / Math.max(duration, 0.2));
  const enterFast = easeOutExpo(clamp01(localTime / 0.44));
  const enterMid = easeOutExpo(clamp01((localTime - 0.06) / 0.58));
  const slamScale = 1 + (1 - easeOutBack(clamp01(localTime / 0.5))) * 0.06;
  const sweepX = -115 + easeInOutCubic(clamp01((localTime - 0.22) / Math.min(1.5, duration * 0.5))) * 235;
  const padX = compact3d ? (isVertical ? 14 : 16) : isVertical ? 58 : 104;

  const eyebrowEl = d.eyebrow ? (
    <div
      className="font-mono-num"
      style={{
        fontSize: compact3d ? 16 : isVertical ? 20 : 19,
        fontWeight: 600,
        letterSpacing: '0.18em',
        textTransform: 'uppercase',
        color: pal.hex,
        marginBottom: compact3d ? 8 : isVertical ? 14 : 16,
        opacity: 0.72 + enterFast * 0.28,
        transform: `translateY(${(1 - enterFast) * 12}px)`,
      }}
    >
      {d.eyebrow}
    </div>
  ) : null;

  const specular = (
    <div
      className="tp-specular-sweep"
      style={{
        position: 'absolute',
        inset: '-25%',
        pointerEvents: 'none',
        transform: `translateX(${sweepX}%)`,
      }}
    />
  );

  switch (scene.type) {
    case 'hook_slam':
      return (
        <div
          style={{
            width: '100%',
            padding: `0 ${padX}px`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
          }}
        >
          {eyebrowEl}
          <h1
            className="font-display"
            style={{
              fontSize: compact3d ? (isVertical ? 76 : 90) : isVertical ? 104 : 132,
              lineHeight: 0.94,
              textTransform: 'uppercase',
              color: '#ffffff',
              maxWidth: compact3d ? 920 : isVertical ? 940 : 1480,
              textShadow: `0 16px 46px rgba(0,0,0,0.88), 0 0 36px ${pal.hex}55`,
              transform: `scale(${slamScale})`,
              opacity: 0.92 + enterFast * 0.08,
            }}
          >
            {d.headline}
          </h1>
          {d.subline && (
            <p
              style={{
                marginTop: compact3d ? 12 : 22,
                fontSize: compact3d ? 23 : isVertical ? 30 : 28,
                color: '#cbd5e1',
                maxWidth: compact3d ? 860 : isVertical ? 880 : 1120,
                lineHeight: 1.32,
                opacity: 0.35 + enterMid * 0.65,
                transform: `translateY(${(1 - enterMid) * 24}px)`,
              }}
            >
              {d.subline}
            </p>
          )}
          {d.stakes && (
            <div
              className="tp-stage-card font-mono-num"
              style={{
                position: 'relative',
                overflow: 'hidden',
                marginTop: compact3d ? 16 : 28,
                padding: compact3d ? '12px 22px' : isVertical ? '16px 28px' : '18px 34px',
                borderRadius: 14,
                borderColor: `${pal.hex}77`,
                fontSize: compact3d ? 18 : isVertical ? 22 : 21,
                color: pal.hex,
                opacity: 0.35 + enterMid * 0.65,
                transform: `translateY(${(1 - enterMid) * 26}px)`,
              }}
            >
              {specular}
              {d.stakes}
            </div>
          )}
        </div>
      );

    case 'vs_battle': {
      const L = d.left ?? {
        name: 'LEFT',
        subtitle: 'Contender A',
        metric_label: 'SCORE',
        value: 0,
        max_value: 100,
        unit: 'pts',
      };
      const R = d.right ?? {
        name: 'RIGHT',
        subtitle: 'Contender B',
        metric_label: 'SCORE',
        value: 0,
        max_value: 100,
        unit: 'pts',
      };
      const vsStackCol = isVertical && !compact3d;
      const barP = easeOutExpo(clamp01((localTime - 0.14) / 1.1));
      const tiltL = 16 * (1 - enterMid) + (vsStackCol ? 0 : 2);
      const tiltR = -16 * (1 - enterMid) - (vsStackCol ? 0 : 2);
      const renderContender = (c: typeof L, side: 'L' | 'R') => {
        const pct = Math.min(100, (c.value / Math.max(c.max_value || 1, 1)) * 100) * barP;
        const rot = side === 'L' ? tiltL : tiltR;
        const shiftX = (side === 'L' ? -1 : 1) * (1 - enterMid) * 44;
        const animVal = formatAnimValue(c.value, barP);
        return (
          <div
            className="tp-stage-card"
            style={{
              position: 'relative',
              overflow: 'hidden',
              flex: 1,
              minWidth: 0,
              padding: compact3d ? '16px 20px' : isVertical ? '24px 30px' : '34px 40px',
              borderRadius: compact3d ? 16 : 20,
              borderColor: c.winner ? pal.hex : 'rgba(255,255,255,0.12)',
              boxShadow: c.winner
                ? `0 0 48px ${pal.hex}3a, 0 22px 58px rgba(0,0,0,0.72)`
                : undefined,
              transform: `translateX(${shiftX}px) rotateY(${rot}deg)`,
              opacity: (c.winner ? 1 : 0.84) * (0.45 + enterMid * 0.55),
            }}
          >
            {specular}
            <div
              className="font-mono-num"
              style={{
                fontSize: compact3d ? 13 : isVertical ? 16 : 17,
                color: c.winner ? pal.hex : '#94a3b8',
                marginBottom: 4,
                letterSpacing: '0.12em',
              }}
            >
              {c.winner ? 'WINNER · LEADER' : 'CONTENDER'}
            </div>
            <div className="font-display" style={{ fontSize: compact3d ? 34 : isVertical ? 46 : 56, color: '#fff' }}>
              {c.name}
            </div>
            <div style={{ fontSize: compact3d ? 15 : 19, color: '#94a3b8', marginTop: 2 }}>
              {c.subtitle}
            </div>
            <div style={{ marginTop: compact3d ? 10 : isVertical ? 14 : 24, display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <span
                className="font-mono-num"
                style={{
                  fontSize: compact3d ? 42 : isVertical ? 56 : 72,
                  fontWeight: 700,
                  color: c.winner ? pal.hex : '#e2e8f0',
                }}
              >
                {animVal}
              </span>
              <span className="font-mono-num" style={{ fontSize: compact3d ? 16 : isVertical ? 20 : 22, color: '#94a3b8' }}>
                {c.unit}
              </span>
            </div>
            <div
              style={{
                marginTop: compact3d ? 8 : isVertical ? 10 : 16,
                height: compact3d ? 9 : isVertical ? 12 : 14,
                borderRadius: 999,
                background: 'rgba(255,255,255,0.1)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${pct}%`,
                  borderRadius: 999,
                  background: c.winner
                    ? `linear-gradient(90deg, ${pal.secondary}, ${pal.hex})`
                    : 'rgba(148,163,184,0.62)',
                }}
              />
            </div>
            <div
              className="font-mono-num"
              style={{ marginTop: 6, fontSize: compact3d ? 12 : 14, color: '#94a3b8' }}
            >
              {c.metric_label}
            </div>
          </div>
        );
      };

      return (
        <div
          style={{
            width: '100%',
            padding: `0 ${padX}px`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          {eyebrowEl}
          <h2
            className="font-display"
            style={{
              fontSize: compact3d ? (isVertical ? 48 : 56) : isVertical ? 68 : 88,
              color: '#fff',
              textTransform: 'uppercase',
              marginBottom: compact3d ? 12 : isVertical ? 20 : 28,
              textAlign: 'center',
            }}
          >
            {d.headline}
          </h2>
          <div
            style={{
              width: '100%',
              maxWidth: compact3d ? 960 : isVertical ? 940 : 1520,
              display: 'flex',
              flexDirection: vsStackCol ? 'column' : 'row',
              alignItems: 'stretch',
              gap: compact3d ? 12 : isVertical ? 14 : 20,
              perspective: 1200,
            }}
          >
            {renderContender(L, 'L')}
            <div
              className="font-display"
              style={{
                width: compact3d ? 44 : isVertical ? 54 : 64,
                height: compact3d ? 44 : isVertical ? 54 : 64,
                borderRadius: 999,
                alignSelf: 'center',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: compact3d ? 18 : isVertical ? 22 : 26,
                color: '#04060b',
                background: `linear-gradient(135deg, #ffffff, ${pal.hex})`,
                boxShadow: `0 0 28px ${pal.hex}aa`,
                transform: `scale(${0.85 + enterMid * 0.15})`,
              }}
            >
              VS
            </div>
            {renderContender(R, 'R')}
          </div>
          {d.verdict && (
            <div
              className="font-mono-num"
              style={{
                marginTop: compact3d ? 10 : isVertical ? 16 : 22,
                fontSize: compact3d ? 16 : isVertical ? 20 : 21,
                color: pal.hex,
                letterSpacing: '0.07em',
                opacity: enterMid,
                textAlign: 'center',
              }}
            >
              {d.verdict}
            </div>
          )}
        </div>
      );
    }

    case 'big_stat': {
      const targetVal = Number(d.stat_value ?? 0);
      const dec = Number(d.stat_decimals ?? 0);
      const pctTarget = Math.max(0, Math.min(100, Number(d.ring_percent ?? targetVal)));
      const ringP = easeOutExpo(clamp01((localTime - 0.06) / 1.2));
      const size = compact3d ? (isVertical ? 186 : 256) : isVertical ? 360 : 370;
      const r = compact3d ? (isVertical ? 79 : 110) : isVertical ? 156 : 160;
      const ringStroke = compact3d ? 12 : 16;
      const circ = 2 * Math.PI * r;
      const offset = circ * (1 - (pctTarget / 100) * ringP);
      const shownVal = (targetVal * ringP).toFixed(dec);

      return (
        <div
          style={{
            width: '100%',
            padding: `0 ${padX}px`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
          }}
        >
          {eyebrowEl}
          <h2
            className="font-display"
            style={{
              fontSize: compact3d ? (isVertical ? 48 : 56) : isVertical ? 68 : 76,
              color: '#fff',
              textTransform: 'uppercase',
              marginBottom: compact3d ? 10 : isVertical ? 18 : 20,
            }}
          >
            {d.headline}
          </h2>
          <div
            style={{
              position: 'relative',
              width: size,
              height: size,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              style={{ transform: `rotate(${-90 + localTime * 12}deg)` }}
            >
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke="rgba(255,255,255,0.1)"
                strokeWidth={ringStroke}
              />
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={pal.hex}
                strokeWidth={ringStroke}
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={offset}
                style={{ filter: `drop-shadow(0 0 16px ${pal.hex})` }}
              />
            </svg>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div
                className="font-mono-num"
                style={{
                  fontSize: compact3d ? (isVertical ? 48 : 66) : isVertical ? 94 : 98,
                  fontWeight: 700,
                  color: '#fff',
                  lineHeight: 1,
                  textShadow: `0 0 38px ${pal.hex}88`,
                }}
              >
                {d.stat_prefix || ''}
                {shownVal}
                {d.stat_suffix || ''}
              </div>
              {d.delta && (
                <div
                  className="font-mono-num"
                  style={{ marginTop: compact3d ? 4 : 12, fontSize: compact3d ? 13 : 19, color: pal.hex }}
                >
                  {d.delta}
                </div>
              )}
            </div>
          </div>
          {d.stat_label && (
            <p style={{ marginTop: compact3d ? 10 : 18, fontSize: compact3d ? 21 : 26, color: '#e2e8f0', maxWidth: 880 }}>
              {d.stat_label}
            </p>
          )}
          {d.subline && (
            <p style={{ marginTop: compact3d ? 4 : 8, fontSize: compact3d ? 17 : 21, color: '#94a3b8', maxWidth: 860 }}>
              {d.subline}
            </p>
          )}
        </div>
      );
    }

    case 'bench_race': {
      const rows = Array.isArray(d.rows) ? d.rows : [];
      return (
        <div
          style={{
            width: '100%',
            padding: `0 ${padX}px`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          {eyebrowEl}
          <h2
            className="font-display"
            style={{
              fontSize: compact3d ? (isVertical ? 46 : 56) : isVertical ? 68 : 84,
              color: '#fff',
              textTransform: 'uppercase',
              marginBottom: compact3d ? 4 : 8,
              textAlign: 'center',
            }}
          >
            {d.headline}
          </h2>
          {d.subline && (
            <p style={{ fontSize: compact3d ? 17 : isVertical ? 21 : 22, color: '#94a3b8', marginBottom: compact3d ? 10 : 22, textAlign: 'center' }}>
              {d.subline}
            </p>
          )}
          <div
            className="tp-stage-card"
            style={{
              position: 'relative',
              overflow: 'hidden',
              width: '100%',
              maxWidth: compact3d ? 960 : isVertical ? 940 : 1460,
              padding: compact3d ? (isVertical ? '18px 22px' : '22px 28px') : isVertical ? '28px 32px' : '34px 44px',
              borderRadius: compact3d ? 16 : 20,
              display: 'flex',
              flexDirection: 'column',
              gap: compact3d ? 12 : isVertical ? 20 : 24,
            }}
          >
            {specular}
            {rows.map((row, i) => {
              const rp = easeOutExpo(clamp01((localTime - (0.12 + i * 0.14)) / 1.0));
              const pct = Math.min(100, (row.value / Math.max(row.max_value || 100, 1)) * 100) * rp;
              return (
                <div key={`${row.label}-${i}`}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 12,
                      marginBottom: compact3d ? 5 : 8,
                    }}
                  >
                    <span
                      style={{
                        fontSize: compact3d ? 19 : isVertical ? 23 : 24,
                        fontWeight: 700,
                        color: row.highlight ? '#fff' : '#cbd5e1',
                      }}
                    >
                      {row.label}
                      {row.note && (
                        <span
                          className="font-mono-num"
                          style={{
                            fontSize: compact3d ? 12 : 15,
                            color: row.highlight ? pal.hex : '#94a3b8',
                            marginLeft: 8,
                          }}
                        >
                          · {row.note}
                        </span>
                      )}
                    </span>
                    <span
                      className="font-mono-num"
                      style={{
                        fontSize: compact3d ? 19 : isVertical ? 24 : 26,
                        fontWeight: 700,
                        color: row.highlight ? pal.hex : '#e2e8f0',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatAnimValue(row.value, rp)} {row.unit}
                    </span>
                  </div>
                  <div
                    style={{
                      height: compact3d ? 12 : isVertical ? 18 : 20,
                      borderRadius: 999,
                      background: 'rgba(255,255,255,0.08)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${pct}%`,
                        borderRadius: 999,
                        background: row.highlight
                          ? `linear-gradient(90deg, ${pal.secondary}, ${pal.hex})`
                          : 'rgba(148,163,184,0.52)',
                        boxShadow: row.highlight ? `0 0 22px ${pal.hex}77` : 'none',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    case 'headline_zoom': {
      const tilt = -1.2 + p * 1.6;
      const scale = 0.96 + p * 0.04;
      return (
        <div
          style={{
            width: '100%',
            padding: `0 ${padX}px`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          {eyebrowEl}
          <article
            style={{
              width: '100%',
              maxWidth: compact3d ? 960 : isVertical ? 940 : 1280,
              padding: compact3d ? (isVertical ? '24px 28px' : '32px 38px') : isVertical ? '40px 42px' : '48px 62px',
              borderRadius: compact3d ? 16 : 20,
              background: 'linear-gradient(155deg, #f8fafc 0%, #e2e8f0 100%)',
              color: '#0f172a',
              boxShadow: `0 30px 70px rgba(0,0,0,0.72), 0 0 36px ${pal.hex}28`,
              transform: `scale(${scale}) rotate(${tilt}deg)`,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '2px solid rgba(15,23,42,0.14)',
                paddingBottom: compact3d ? 10 : 14,
                marginBottom: compact3d ? 14 : 22,
              }}
            >
              <span
                className="font-mono-num"
                style={{ fontSize: compact3d ? 14 : 18, fontWeight: 700, letterSpacing: '0.08em' }}
              >
                {d.publication || 'PRESS SOURCE'}
              </span>
              <span className="font-mono-num" style={{ fontSize: compact3d ? 14 : 17, color: '#475569' }}>
                {d.article_date || ''}
              </span>
            </div>
            <h2
              style={{
                fontWeight: 800,
                fontSize: compact3d ? (isVertical ? 34 : 38) : isVertical ? 46 : 52,
                lineHeight: 1.1,
                color: '#020617',
                marginBottom: compact3d ? 12 : 20,
              }}
            >
              {d.headline}
            </h2>
            <p style={{ fontSize: compact3d ? 20 : isVertical ? 27 : 26, lineHeight: 1.42, color: '#1e293b' }}>
              {renderHighlighted(d.excerpt || '', d.highlight_phrase, pal.hex, p, 'light')}
            </p>
          </article>
        </div>
      );
    }

    case 'terminal_demo': {
      const lines = Array.isArray(d.terminal_lines) ? d.terminal_lines : [];
      const cmd = d.prompt_cmd || 'bench run';
      const typedChars = Math.min(cmd.length, Math.floor(Math.max(localTime, 0.1) * 44));
      return (
        <div
          style={{
            width: '100%',
            padding: `0 ${padX}px`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          {eyebrowEl}
          <h2
            className="font-display"
            style={{
              fontSize: compact3d ? (isVertical ? 46 : 56) : isVertical ? 66 : 76,
              color: '#fff',
              textTransform: 'uppercase',
              marginBottom: compact3d ? 10 : isVertical ? 18 : 22,
              textAlign: 'center',
            }}
          >
            {d.headline}
          </h2>
          <div
            className="tp-stage-card"
            style={{
              width: '100%',
              maxWidth: compact3d ? 960 : isVertical ? 940 : 1380,
              borderRadius: compact3d ? 14 : 18,
              background: 'rgba(4, 7, 14, 0.96)',
              borderColor: `${pal.hex}66`,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: compact3d ? '10px 18px' : '14px 24px',
                borderBottom: '1px solid rgba(255,255,255,0.1)',
                background: 'rgba(255,255,255,0.03)',
              }}
            >
              <span className="font-mono-num" style={{ fontSize: compact3d ? 13 : 16, color: '#94a3b8' }}>
                techpulse@lab — zsh
              </span>
              {d.output_badge && (
                <span
                  className="font-mono-num"
                  style={{ fontSize: compact3d ? 13 : 16, fontWeight: 700, color: pal.hex }}
                >
                  {d.output_badge}
                </span>
              )}
            </div>
            <div
              className="font-mono-num"
              style={{
                padding: compact3d ? '16px 20px' : isVertical ? '24px 26px' : '26px 32px',
                fontSize: compact3d ? 17 : isVertical ? 21 : 23,
                lineHeight: compact3d ? 1.45 : 1.65,
              }}
            >
              <div style={{ color: pal.hex, marginBottom: compact3d ? 6 : 12 }}>
                $ {cmd.slice(0, typedChars)}
                <span style={{ opacity: Math.floor(localTime * 3) % 2 === 0 ? 1 : 0 }}>_</span>
              </div>
              {lines.map((line, idx) => {
                const lineP = easeOutExpo(clamp01((localTime - (0.48 + idx * 0.52)) / 0.34));
                return (
                  <div
                    key={idx}
                    style={{
                      color: idx === lines.length - 1 ? '#ffffff' : '#dbe7f8',
                      opacity: lineP,
                      transform: `translateX(${(1 - lineP) * -12}px)`,
                    }}
                  >
                    {line}
                  </div>
                );
              })}
            </div>
          </div>
          {d.caveat && (
            <div
              className="tp-stage-card"
              style={{
                marginTop: compact3d ? 10 : isVertical ? 16 : 20,
                padding: compact3d ? '10px 16px' : isVertical ? '14px 22px' : '15px 26px',
                borderRadius: 12,
                maxWidth: compact3d ? 960 : isVertical ? 940 : 1240,
                borderColor: `${pal.hex}66`,
                fontSize: compact3d ? 16 : 21,
                color: '#dbe7f8',
                lineHeight: 1.32,
                opacity: 0.5 + enterMid * 0.5,
              }}
            >
              <strong className="font-mono-num" style={{ color: pal.hex, marginRight: 8 }}>
                CATCH:
              </strong>
              {d.caveat}
            </div>
          )}
        </div>
      );
    }

    case 'tweet_card':
      return (
        <div
          style={{
            width: '100%',
            padding: `0 ${padX}px`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          {eyebrowEl}
          <div
            className="tp-stage-card"
            style={{
              position: 'relative',
              overflow: 'hidden',
              width: '100%',
              maxWidth: compact3d ? 960 : isVertical ? 940 : 1260,
              padding: compact3d ? '24px 28px' : isVertical ? '40px 42px' : '48px 58px',
              borderRadius: compact3d ? 18 : 22,
              transform: `translateY(${(1 - enterMid) * 24}px)`,
            }}
          >
            {specular}
            <div style={{ display: 'flex', alignItems: 'center', gap: compact3d ? 14 : 20, marginBottom: compact3d ? 14 : 24 }}>
              <div
                style={{
                  width: compact3d ? 48 : 64,
                  height: compact3d ? 48 : 64,
                  borderRadius: 999,
                  background: `linear-gradient(135deg, ${pal.secondary}, ${pal.hex})`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: compact3d ? 22 : 28,
                  fontWeight: 800,
                  color: '#04060b',
                }}
              >
                {(d.display_name || 'T').slice(0, 1)}
              </div>
              <div>
                <div style={{ fontSize: compact3d ? 22 : 28, fontWeight: 700, color: '#fff' }}>
                  {d.display_name || 'Field Engineer'}
                </div>
                <div className="font-mono-num" style={{ fontSize: compact3d ? 14 : 18, color: '#94a3b8' }}>
                  {d.handle || '@analyst'} · {d.post_date || ''}
                </div>
              </div>
            </div>
            <p style={{ fontSize: compact3d ? 24 : isVertical ? 33 : 35, lineHeight: 1.38, color: '#f1f5f9', fontWeight: 500 }}>
              “{renderHighlighted(d.quote || d.headline, d.highlight_words, pal.hex, p, 'dark')}”
            </p>
          </div>
        </div>
      );

    case 'evidence_pan': {
      const safeSrc = sanitizeUrl(d.image_url);
      const cx = Math.max(10, Math.min(90, Number(d.callout_x ?? 68)));
      const cy = Math.max(10, Math.min(90, Number(d.callout_y ?? 44)));
      const panScale = 1 + easeInOutCubic(p) * 0.18;
      return (
        <div
          style={{
            width: '100%',
            padding: `0 ${padX}px`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          {eyebrowEl}
          <h2
            className="font-display"
            style={{
              fontSize: compact3d ? (isVertical ? 46 : 56) : isVertical ? 64 : 72,
              color: '#fff',
              textTransform: 'uppercase',
              marginBottom: compact3d ? 10 : isVertical ? 16 : 20,
              textAlign: 'center',
            }}
          >
            {d.headline}
          </h2>
          <div
            className="tp-stage-card"
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: compact3d ? 960 : isVertical ? 940 : 1340,
              height: compact3d ? (isVertical ? 268 : 340) : isVertical ? 540 : 460,
              borderRadius: compact3d ? 16 : 20,
              overflow: 'hidden',
              background: '#070d18',
            }}
          >
            <div
              style={{
                position: 'relative',
                width: '100%',
                height: '100%',
                transformOrigin: `${cx}% ${cy}%`,
                transform: `scale(${panScale})`,
              }}
            >
              {safeSrc ? (
                <img
                  src={safeSrc}
                  alt={d.image_caption || d.headline}
                  referrerPolicy="no-referrer"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <svg
                  viewBox="0 0 1200 540"
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'block',
                    background: 'linear-gradient(180deg, #081121 0%, #04070e 100%)',
                  }}
                >
                  <g stroke="rgba(255,255,255,0.08)" strokeWidth="1">
                    {[90, 180, 270, 360, 450].map((y) => (
                      <line key={y} x1="70" y1={y} x2="1130" y2={y} />
                    ))}
                    {[200, 400, 600, 800, 1000].map((x) => (
                      <line key={x} x1={x} y1="60" x2={x} y2="480" />
                    ))}
                  </g>
                  <polyline
                    fill="none"
                    stroke={pal.hex}
                    strokeWidth="6"
                    points="90,415 260,365 440,320 620,255 810,215 970,130 1110,110"
                  />
                  <polyline
                    fill="none"
                    stroke="rgba(148,163,184,0.65)"
                    strokeWidth="4"
                    strokeDasharray="10 8"
                    points="90,395 260,342 440,305 620,295 810,338 970,392 1110,420"
                  />
                </svg>
              )}
              <div
                style={{
                  position: 'absolute',
                  left: `${cx}%`,
                  top: `${cy}%`,
                  width: 98,
                  height: 98,
                  marginLeft: -49,
                  marginTop: -49,
                  borderRadius: 999,
                  border: `4px solid ${pal.hex}`,
                  boxShadow: `0 0 34px ${pal.hex}`,
                  transform: `scale(${0.92 + Math.sin(localTime * 4) * 0.06})`,
                }}
              />
              <div
                className="font-mono-num"
                style={{
                  position: 'absolute',
                  left: `${cx}%`,
                  top: `calc(${cy}% - 86px)`,
                  transform: 'translateX(-50%)',
                  background: 'rgba(4,6,11,0.92)',
                  border: `1px solid ${pal.hex}`,
                  padding: '6px 12px',
                  borderRadius: 6,
                  fontSize: 16,
                  color: pal.hex,
                  whiteSpace: 'nowrap',
                }}
              >
                {d.callout_label || 'KEY REGION'}
              </div>
            </div>
          </div>
          {d.image_caption && (
            <p
              style={{
                marginTop: 14,
                fontSize: 19,
                color: '#94a3b8',
                textAlign: 'center',
                maxWidth: 1000,
              }}
            >
              {d.image_caption}
            </p>
          )}
        </div>
      );
    }

    case 'timeline_node': {
      const steps = Array.isArray(d.steps) ? d.steps : [];
      return (
        <div
          style={{
            width: '100%',
            padding: `0 ${padX}px`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          {eyebrowEl}
          <h2
            className="font-display"
            style={{
              fontSize: compact3d ? (isVertical ? 46 : 56) : isVertical ? 66 : 84,
              color: '#fff',
              textTransform: 'uppercase',
              marginBottom: compact3d ? 12 : isVertical ? 22 : 30,
              textAlign: 'center',
            }}
          >
            {d.headline}
          </h2>
          <div
            style={{
              width: '100%',
              maxWidth: compact3d ? 960 : isVertical ? 940 : 1480,
              display: 'flex',
              flexDirection: compact3d && steps.length <= 3 ? 'row' : isVertical ? 'column' : 'row',
              gap: compact3d ? 12 : isVertical ? 16 : 24,
              alignItems: 'stretch',
            }}
          >
            {steps.map((st, idx) => {
              const sp = easeOutBack(clamp01((localTime - (0.08 + idx * 0.25)) / 0.5));
              return (
                <div
                  key={`${st.date}-${idx}`}
                  className="tp-stage-card"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: compact3d ? '14px 16px' : isVertical ? '22px 28px' : '30px',
                    borderRadius: compact3d ? 14 : 18,
                    borderColor: st.active ? pal.hex : 'rgba(255,255,255,0.14)',
                    opacity: 0.35 + clamp01(sp) * 0.65,
                    transform: `translateY(${(1 - clamp01(sp)) * 24}px)`,
                  }}
                >
                  <div
                    className="font-mono-num"
                    style={{
                      fontSize: compact3d ? 13 : 17,
                      color: st.active ? pal.hex : '#94a3b8',
                      marginBottom: compact3d ? 4 : 8,
                    }}
                  >
                    0{idx + 1} · {st.date}
                  </div>
                  <div
                    style={{
                      fontSize: compact3d ? 19 : isVertical ? 26 : 28,
                      fontWeight: 700,
                      color: '#fff',
                      marginBottom: 4,
                    }}
                  >
                    {st.title}
                  </div>
                  <div style={{ fontSize: compact3d ? 15 : isVertical ? 19 : 20, color: '#94a3b8', lineHeight: 1.32 }}>
                    {st.detail}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    case 'chapter_bumper':
      return (
        <div
          style={{
            width: '100%',
            padding: `0 ${padX}px`,
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          <div
            className="font-mono-num"
            style={{
              fontSize: compact3d ? 20 : isVertical ? 26 : 28,
              letterSpacing: '0.28em',
              color: pal.hex,
              marginBottom: compact3d ? 8 : 14,
            }}
          >
            CHAPTER {d.chapter_number || '02'}
          </div>
          <h2
            className="font-display"
            style={{
              fontSize: compact3d ? (isVertical ? 70 : 88) : isVertical ? 102 : 136,
              color: '#fff',
              textTransform: 'uppercase',
              textShadow: `0 0 42px ${pal.hex}66`,
              transform: `scale(${slamScale})`,
            }}
          >
            {d.headline}
          </h2>
          {d.subline && (
            <p style={{ marginTop: compact3d ? 12 : 20, fontSize: compact3d ? 21 : isVertical ? 26 : 27, color: '#cbd5e1' }}>
              {d.subline}
            </p>
          )}
        </div>
      );
  }
};
