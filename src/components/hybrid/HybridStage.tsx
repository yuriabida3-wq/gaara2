import { useMemo } from 'react';
import { Icon } from '@iconify/react';
import { ArrowRight, Quote, Newspaper, AlertTriangle } from 'lucide-react';
import type { AspectRatio, Episode, EpisodeScene } from '../../types/episode.ts';
import { getStylePack } from '../../lib/styles.ts';
import { resolveIconId } from '../../lib/catalog.ts';
import { buildCaptionChunks, getActiveCaptionState, resolveAnchorTime } from '../../lib/captions.ts';
import { MapVisual } from './MapVisual.tsx';
import { ChartVisual } from './ChartVisual.tsx';
import { RoughOverlay } from './RoughOverlay.tsx';
import { StickmanVector } from './StickmanVector.tsx';

interface HybridStageProps {
  episode: Episode;
  scene: EpisodeScene;
  localTime: number;
  aspect: AspectRatio;
  showCaptions?: boolean;
  showSafeZone?: boolean;
  resolvedBgUrl?: string;
}

export function HybridStage({
  episode,
  scene,
  localTime,
  aspect,
  showCaptions = true,
  showSafeZone = false,
  resolvedBgUrl,
}: HybridStageProps) {
  const stylePack = getStylePack(episode.style_pack);
  const isVertical = aspect === '9:16';
  const duration = Math.max(1.5, scene.duration_sec || 5);
  const progress = Math.max(0, Math.min(1, localTime / duration));

  const chunks = useMemo(
    () => buildCaptionChunks(scene.narration, duration, isVertical, scene.word_timings),
    [scene.narration, duration, isVertical, scene.word_timings]
  );
  const captionState = getActiveCaptionState(chunks, localTime);

  const getTriggerTime = (atWord?: string) => resolveAnchorTime(scene, atWord, 0.25);

  const bgKind = scene.background?.kind || 'style';
  const mediaUrl =
    scene.locked_media?.url ||
    scene.background?.url ||
    resolvedBgUrl ||
    scene.hero_media?.url ||
    '';
  const isVideo =
    scene.locked_media?.kind === 'video' ||
    bgKind === 'clip' ||
    /\.(mp4|webm|mov)(\?|$)/i.test(mediaUrl);

  const kenBurnsStyle =
    scene.camera_motion === 'ken_burns_in'
      ? { transform: `scale(${1 + 0.08 * progress})` }
      : scene.camera_motion === 'ken_burns_out'
      ? { transform: `scale(${1.08 - 0.08 * progress})` }
      : scene.camera_motion === 'pan_left'
      ? { transform: `scale(1.08) translateX(${(0.5 - progress) * 4}%)` }
      : scene.camera_motion === 'pan_right'
      ? { transform: `scale(1.08) translateX(${(progress - 0.5) * 4}%)` }
      : undefined;

  // Entry transition feel
  const transProgress = Math.max(0, Math.min(1, localTime / 0.35));
  const stageEnterStyle =
    scene.transition_in === 'slide'
      ? { opacity: transProgress, transform: `translateY(${(1 - transProgress) * 14}px)` }
      : scene.transition_in === 'zoom'
      ? { opacity: transProgress, transform: `scale(${0.96 + transProgress * 0.04})` }
      : scene.transition_in === 'fade' || scene.transition_in === 'wipe'
      ? { opacity: Math.min(1, 0.15 + transProgress * 0.85) }
      : undefined;

  const layers = scene.layers || [];
  const statLayer = layers.find((l) => l.kind === 'stat');
  const quoteLayer = layers.find((l) => l.kind === 'quote');
  const newsLayer = layers.find((l) => l.kind === 'headline_cut');
  const timelineLayer = layers.find((l) => l.kind === 'timeline');
  const iconLayer = layers.find((l) => l.kind === 'icon');
  const stickmanLayer = layers.find((l) => l.kind === 'stickman');
  const badgeLayer = layers.find((l) => l.kind === 'badge');
  const caveatText = scene.data?.caveat || layers.find((l) => l.kind === 'caveat')?.text;

  const hasMap = Boolean(scene.map_spec);
  const hasChart = Boolean(scene.chart_spec);
  const hasFlow = Boolean(scene.flow_spec?.nodes?.length);
  const hasQuote = Boolean(quoteLayer || scene.data?.quote);
  const hasNews = Boolean(newsLayer || scene.type === 'headline_zoom');
  const hasTimeline = Boolean(timelineLayer || scene.data?.steps?.length);

  const timelineSteps = useMemo(() => {
    if (scene.data?.steps?.length) return scene.data.steps;
    const raw = timelineLayer?.meta?.raw_steps ? String(timelineLayer.meta.raw_steps) : '';
    return raw
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((part, i, arr) => {
        const [date, ...rest] = part.split(':');
        return {
          date: rest.length ? date.trim() : `Step ${i + 1}`,
          title: rest.length ? rest.join(':').trim() : date.trim(),
          detail: '',
          active: i === arr.length - 1,
        };
      });
  }, [scene.data?.steps, timelineLayer]);

  const bgTextureClass =
    bgKind === 'paper'
      ? 'texture-paper'
      : bgKind === 'blueprint'
      ? 'texture-blueprint'
      : bgKind === 'grid'
      ? 'texture-grid'
      : stylePack.textureClass;

  const bgColor =
    bgKind === 'paper'
      ? '#FAF6EE'
      : bgKind === 'blueprint'
      ? '#08182E'
      : bgKind === 'slate'
      ? '#121722'
      : stylePack.bg;

  return (
    <div
      className={`relative overflow-hidden select-none rounded-xl border border-[#1F2737] ${
        isVertical ? 'aspect-[9/16] max-h-[620px] mx-auto' : 'aspect-video w-full'
      }`}
      style={{ backgroundColor: bgColor, color: stylePack.text }}
    >
      {/* Layer 1: Background Texture */}
      <div className={`absolute inset-0 ${bgTextureClass}`} />

      {/* Layer 2: Locked / Resolved Real Photo or Video with Ken Burns */}
      {mediaUrl && (
        <div className="absolute inset-0 overflow-hidden">
          {isVideo ? (
            <video
              src={mediaUrl}
              muted
              loop
              playsInline
              autoPlay
              className="w-full h-full object-cover"
              style={kenBurnsStyle}
            />
          ) : (
            <img
              src={mediaUrl}
              alt={scene.data?.headline || 'Scene media'}
              className="w-full h-full object-cover"
              style={kenBurnsStyle}
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              background:
                stylePack.mode === 'light'
                  ? `rgba(250, 246, 238, ${scene.background?.scrim ?? 0.78})`
                  : `linear-gradient(180deg, rgba(11,14,20,${(scene.background?.scrim ?? 0.56) * 0.85}) 0%, rgba(11,14,20,${Math.min(0.88, (scene.background?.scrim ?? 0.56) + 0.22)}) 100%)`,
            }}
          />
        </div>
      )}

      {/* Subtle corner chapter & illustrative labels */}
      <div className="absolute top-3 left-4 right-4 z-30 flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-2">
          {scene.chapter && (
            <span
              className="text-[11px] font-mono-num font-semibold uppercase tracking-[0.12em]"
              style={{ color: stylePack.accent }}
            >
              {scene.chapter}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {scene.illustrative_label && (
            <span
              className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border"
              style={{
                backgroundColor: stylePack.captionBg,
                borderColor: stylePack.border,
                color: '#FDE047',
              }}
            >
              {scene.illustrative_label}
            </span>
          )}
          {badgeLayer?.text && localTime >= getTriggerTime(badgeLayer.at_word) && (
            <span
              className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider"
              style={{ backgroundColor: stylePack.accent, color: '#0B0E14' }}
            >
              {badgeLayer.text}
            </span>
          )}
        </div>
      </div>

      {/* Layer 3: Main Visual Composition */}
      <div
        className={`relative z-10 w-full h-full flex flex-col ${
          isVertical ? 'px-5 pt-10 pb-28' : 'px-8 md:px-10 pt-10 pb-20'
        }`}
        style={stageEnterStyle}
      >
        {/* Top headline bar when paired with visual widgets */}
        {(hasMap || hasChart || hasFlow || hasTimeline || hasQuote || hasNews) ? (
          <div className="mb-3 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2
                className={`${isVertical ? 'text-xl' : 'text-2xl md:text-3xl'} font-display font-extrabold leading-tight`}
                style={{ color: mediaUrl && stylePack.mode === 'light' ? '#0F172A' : stylePack.text }}
              >
                {scene.data?.headline}
              </h2>
              {scene.data?.subline && (
                <p className="text-xs md:text-sm mt-0.5" style={{ color: stylePack.muted }}>
                  {scene.data.subline}
                </p>
              )}
            </div>
            {iconLayer && (
              <div className="shrink-0 flex flex-col items-center gap-0.5">
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center border"
                  style={{ backgroundColor: stylePack.surface, borderColor: stylePack.border }}
                >
                  <Icon icon={resolveIconId(iconLayer.icon)} width={24} height={24} style={{ color: stylePack.accent }} />
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* Active Center Stage */}
        <div className="flex-1 min-h-0 flex items-center justify-center gap-5">
          {stickmanLayer && localTime >= getTriggerTime(stickmanLayer.at_word) && (
            <div className="shrink-0 hidden sm:flex">
              <StickmanVector
                pose={stickmanLayer.pose || scene.stickman_pose || 'pointing'}
                color={stylePack.text}
                accent={stylePack.accent}
                label={stickmanLayer.text}
                size={isVertical ? 96 : 120}
              />
            </div>
          )}

          {hasMap && scene.map_spec ? (
            <div className="w-full h-full min-h-[180px]">
              <MapVisual
                spec={scene.map_spec}
                stylePack={stylePack}
                progress={Math.max(0.08, Math.min(1, (localTime - getTriggerTime(scene.map_spec.at_word) + 0.35) / 1.1))}
              />
            </div>
          ) : hasChart && scene.chart_spec ? (
            <div className="w-full h-full min-h-[180px]">
              <ChartVisual
                spec={scene.chart_spec}
                stylePack={stylePack}
                progress={Math.max(0.08, Math.min(1, (localTime - getTriggerTime(scene.chart_spec.at_word) + 0.3) / 1.0))}
              />
            </div>
          ) : hasFlow && scene.flow_spec ? (
            <div className="w-full flex flex-col items-center gap-4">
              {scene.flow_spec.title && (
                <div className="text-xs font-mono-num uppercase tracking-[0.12em]" style={{ color: stylePack.muted }}>
                  {scene.flow_spec.title}
                </div>
              )}
              <div className={`flex ${isVertical ? 'flex-col' : 'flex-row flex-wrap'} items-center justify-center gap-2 md:gap-3 w-full`}>
                {scene.flow_spec.nodes.map((node, idx) => {
                  const nodeStart = getTriggerTime(scene.flow_spec?.at_word) + idx * 0.28;
                  const vis = Math.max(0.18, Math.min(1, (localTime - nodeStart + 0.25) / 0.35));
                  return (
                    <div key={node.id} className="flex items-center gap-2 md:gap-3" style={{ opacity: vis }}>
                      <div
                        className="rounded-xl border px-4 py-3 min-w-[125px] text-center flex flex-col items-center gap-1.5"
                        style={{
                          backgroundColor: stylePack.surface,
                          borderColor: node.highlight ? stylePack.accent : stylePack.border,
                        }}
                      >
                        <Icon
                          icon={resolveIconId(node.icon)}
                          width={26}
                          height={26}
                          style={{ color: node.highlight ? stylePack.accent : stylePack.accent2 }}
                        />
                        <div className="font-display font-bold text-sm leading-tight" style={{ color: stylePack.text }}>
                          {node.label}
                        </div>
                        {node.sublabel && (
                          <div className="text-[11px]" style={{ color: stylePack.muted }}>
                            {node.sublabel}
                          </div>
                        )}
                      </div>
                      {idx < scene.flow_spec!.nodes.length - 1 && (
                        <ArrowRight
                          className={`w-4 h-4 shrink-0 ${isVertical ? 'rotate-90' : ''}`}
                          style={{ color: stylePack.accent }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : hasTimeline && timelineSteps.length > 0 ? (
            <div className="w-full max-w-3xl space-y-2.5">
              {timelineSteps.map((step, idx) => {
                const vis = Math.max(0.2, Math.min(1, (localTime - idx * 0.35) / 0.4));
                return (
                  <div
                    key={`${step.date}_${idx}`}
                    className="flex items-center gap-4 rounded-xl border px-4 py-3"
                    style={{
                      opacity: vis,
                      backgroundColor: stylePack.surface,
                      borderColor: step.active ? stylePack.accent : stylePack.border,
                    }}
                  >
                    <span
                      className="font-mono-num text-xs font-bold px-2 py-1 rounded shrink-0"
                      style={{
                        backgroundColor: step.active ? stylePack.accent : stylePack.surfaceAlt,
                        color: step.active ? '#0B0E14' : stylePack.text,
                      }}
                    >
                      {step.date}
                    </span>
                    <div className="min-w-0">
                      <div className="font-display font-bold text-sm md:text-base" style={{ color: stylePack.text }}>
                        {step.title}
                      </div>
                      {step.detail && (
                        <div className="text-xs" style={{ color: stylePack.muted }}>{step.detail}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : hasNews ? (
            <div
              className="w-full max-w-2xl rounded-xl border p-5 md:p-6 shadow-2xl"
              style={{
                backgroundColor: stylePack.mode === 'light' ? '#FFFFFF' : '#F8FAFC',
                borderColor: 'rgba(15,23,42,0.16)',
                color: '#0F172A',
              }}
            >
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                <Newspaper className="w-4 h-4" />
                {newsLayer?.source_label || scene.data?.publication || 'Primary Report'}
              </div>
              <div className="font-display font-extrabold text-xl md:text-2xl leading-snug text-slate-900">
                {newsLayer?.text || scene.data?.headline}
              </div>
              {(newsLayer?.subtext || scene.data?.excerpt) && (
                <p className="mt-3 text-sm leading-relaxed text-slate-600 bg-amber-100/80 px-3 py-2 rounded">
                  {newsLayer?.subtext || scene.data?.excerpt}
                </p>
              )}
            </div>
          ) : hasQuote ? (
            <div
              className="w-full max-w-2xl rounded-xl border p-6"
              style={{ backgroundColor: stylePack.surface, borderColor: stylePack.border }}
            >
              <Quote className="w-7 h-7 mb-2 opacity-60" style={{ color: stylePack.accent }} />
              <blockquote className="font-display font-bold text-xl md:text-2xl leading-snug" style={{ color: stylePack.text }}>
                “{quoteLayer?.text || scene.data?.quote}”
              </blockquote>
              <div className="mt-3 text-xs font-mono-num uppercase tracking-wider" style={{ color: stylePack.accent }}>
                — {quoteLayer?.source_label || scene.data?.display_name || 'Source'}
              </div>
            </div>
          ) : (
            /* Hook / Big Stat / Hero Typography Composition */
            <div className="max-w-3xl text-center flex flex-col items-center justify-center gap-3 px-2">
              {iconLayer && (
                <div
                  className="w-16 h-16 rounded-2xl border flex items-center justify-center mb-1"
                  style={{ backgroundColor: stylePack.surface, borderColor: stylePack.accent }}
                >
                  <Icon icon={resolveIconId(iconLayer.icon)} width={36} height={36} style={{ color: stylePack.accent }} />
                </div>
              )}
              <h1
                className={`${isVertical ? 'text-3xl' : 'text-4xl md:text-6xl'} font-display font-extrabold leading-[1.06] tracking-tight`}
                style={{ color: stylePack.text }}
              >
                {scene.data?.headline}
              </h1>
              {scene.data?.subline && (
                <p className={`${isVertical ? 'text-sm' : 'text-base md:text-xl'} font-medium max-w-2xl`} style={{ color: stylePack.muted }}>
                  {scene.data.subline}
                </p>
              )}
              {statLayer && localTime >= getTriggerTime(statLayer.at_word) && (
                <div
                  className="mt-2 px-5 py-2.5 rounded-xl border flex items-baseline gap-2.5"
                  style={{ backgroundColor: stylePack.surface, borderColor: stylePack.accent }}
                >
                  <span className="font-mono-num font-extrabold text-2xl md:text-4xl" style={{ color: stylePack.accent }}>
                    {statLayer.prefix || ''}
                    {typeof statLayer.value === 'number' ? statLayer.value.toLocaleString() : statLayer.text}
                    {statLayer.suffix || ''}
                  </span>
                  {statLayer.subtext && (
                    <span className="text-xs md:text-sm font-medium" style={{ color: stylePack.text }}>
                      {statLayer.subtext}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Honest Caveat Strip */}
        {caveatText && (
          <div
            className="mt-2 px-3 py-1.5 rounded-lg border flex items-center gap-2 text-[11px] leading-snug"
            style={{ backgroundColor: stylePack.captionBg, borderColor: stylePack.border, color: '#FDE68A' }}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
            <span className="truncate">{caveatText}</span>
          </div>
        )}
      </div>

      {/* Layer 4: Rough.js Hand-Drawn Annotations */}
      {scene.annotations && scene.annotations.length > 0 && (
        <RoughOverlay
          annotations={scene.annotations}
          localTime={localTime}
          getTriggerTime={getTriggerTime}
          stylePack={stylePack}
        />
      )}

      {/* Layer 5: Word-Synced Captions */}
      {showCaptions && captionState.chunk && (
        <div
          className={`absolute left-4 right-4 z-30 flex justify-center pointer-events-none ${
            isVertical ? 'bottom-12' : 'bottom-4'
          }`}
        >
          <div
            className="px-4 py-1.5 rounded-lg text-center max-w-[92%] leading-snug font-display font-bold shadow-lg"
            style={{
              backgroundColor: stylePack.captionBg,
              fontSize: isVertical ? '17px' : '18px',
            }}
          >
            {captionState.chunk.words.map((w) => {
              const isActive = w.index === captionState.activeWordIndex;
              return (
                <span
                  key={w.index}
                  className="mx-1 inline-block transition-colors duration-100"
                  style={{
                    color: isActive ? stylePack.captionActive : stylePack.captionText,
                    transform: isActive ? 'scale(1.04)' : 'scale(1)',
                  }}
                >
                  {w.word}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional 9:16 Safe Zone Guide */}
      {showSafeZone && isVertical && (
        <div className="absolute inset-0 z-40 pointer-events-none border-x border-dashed border-amber-400/50 m-[6%] mb-[22%] mt-[10%]" />
      )}
    </div>
  );
}
