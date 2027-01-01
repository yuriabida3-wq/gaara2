import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import {
  ACCENT_PALETTES,
  getAccentPalette,
  SCENE_TYPE_LABELS,
  type AccentTheme,
  type AspectRatio,
  type Episode,
} from '../types/episode.ts';
import { createDeterministicStage, type StageRenderer } from '../lib/stageEngine.ts';
import { MODEL_3D_META, render3DModel } from '../lib/models3d.ts';
import { buildCaptionChunks, getActiveCaptionState } from '../lib/captions.ts';
import { formatTimestamp, sanitizeUrl } from '../lib/validate.ts';
import { resolveSceneBackdrop } from '../lib/contrast.ts';
import { parseApiResponse, resolveBrollBrowser, type BrollResultItem } from '../lib/apiClient.ts';
import { SceneRenderer } from './SceneRenderer.tsx';

interface CinemaStageProps {
  episode: Episode;
  aspect: AspectRatio;
  accent: AccentTheme;
  onAspectChange: (a: AspectRatio) => void;
  onAccentChange: (a: AccentTheme) => void;
  initialSceneIndex?: number;
  compact?: boolean;
}

const SlicedVideo: React.FC<{
  src: string;
  startSec: number;
  endSec: number;
  muted: boolean;
  style?: React.CSSProperties;
}> = ({ src, startSec, endSec, muted, style }) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  const safeStart = Math.max(0, startSec);
  const safeEnd = Math.max(safeStart + 0.5, endSec);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const seekStart = () => {
      if (Number.isFinite(v.duration) && v.duration > 0) {
        const clamped = Math.min(safeStart, Math.max(0, v.duration - 0.5));
        if (Math.abs(v.currentTime - clamped) > 0.25) {
          v.currentTime = clamped;
        }
      }
      v.play().catch(() => {});
    };
    if (v.readyState >= 1) seekStart();
    v.addEventListener('loadedmetadata', seekStart);
    return () => v.removeEventListener('loadedmetadata', seekStart);
  }, [src, safeStart, safeEnd]);

  return (
    <video
      ref={ref}
      src={src}
      muted={muted}
      loop
      autoPlay
      playsInline
      onTimeUpdate={() => {
        const v = ref.current;
        if (!v) return;
        const limit = Number.isFinite(v.duration) && v.duration > 0 ? Math.min(safeEnd, v.duration) : safeEnd;
        if (v.currentTime >= limit - 0.05 || v.currentTime < safeStart - 0.1) {
          v.currentTime = safeStart;
        }
      }}
      style={style}
    />
  );
};

export const CinemaStage: React.FC<CinemaStageProps> = ({
  episode,
  aspect,
  accent,
  onAspectChange,
  onAccentChange,
  initialSceneIndex = 0,
  compact = false,
}) => {
  const isVertical = aspect === '9:16';
  const virtualW = isVertical ? 1080 : 1920;
  const virtualH = isVertical ? 1920 : 1080;

  const schedule = useMemo(() => {
    let cursor = 0;
    return episode.scenes.map((scene, index) => {
      const start = cursor;
      const dur = Math.max(1.5, Number(scene.duration_sec) || 4);
      cursor += dur;
      return { scene, index, start, end: cursor, duration: dur };
    });
  }, [episode.scenes]);

  const totalDuration = schedule[schedule.length - 1]?.end || 5;

  const [currentTime, setCurrentTime] = useState<number>(() => {
    const slot = schedule[initialSceneIndex];
    return slot ? slot.start : 0;
  });
  const [playing, setPlaying] = useState(false);
  const [showSafeZone, setShowSafeZone] = useState(isVertical);
  const [scale, setScale] = useState(0.5);
  const [brollMap, setBrollMap] = useState<
    Record<string, { url: string; kind: 'image' | 'video'; source: string; author: string; query: string }>
  >({});
  const [brollVisible, setBrollVisible] = useState(true);
  const [brollLoading, setBrollLoading] = useState(false);
  const [brollError, setBrollError] = useState<string | null>(null);

  const frameWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<StageRenderer | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);

  const activeSlot = useMemo(() => {
    for (let i = 0; i < schedule.length; i++) {
      if (currentTime < schedule[i].end || i === schedule.length - 1) {
        return schedule[i];
      }
    }
    return schedule[0];
  }, [schedule, currentTime]);

  const localTime = Math.max(0, Math.min(activeSlot?.duration || 1, currentTime - (activeSlot?.start || 0)));

  const captionChunks = useMemo(() => {
    if (!activeSlot) return [];
    return buildCaptionChunks(activeSlot.scene.narration, activeSlot.duration, isVertical);
  }, [activeSlot, isVertical]);

  const captionState = useMemo(
    () => getActiveCaptionState(captionChunks, localTime),
    [captionChunks, localTime]
  );

  useEffect(() => {
    if (!frameWrapRef.current) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || !rect.width || !rect.height) return;
      setScale(Math.min(rect.width / virtualW, rect.height / virtualH));
    });
    ro.observe(frameWrapRef.current);
    return () => ro.disconnect();
  }, [virtualW, virtualH]);

  useEffect(() => {
    if (!canvasRef.current) return;
    stageRef.current = createDeterministicStage(
      canvasRef.current,
      20261231 + (activeSlot?.index || 0) * 97
    );
  }, [activeSlot?.index, virtualW, virtualH]);

  const activeModel3d =
    activeSlot?.scene.model_3d && activeSlot.scene.model_3d !== 'none'
      ? activeSlot.scene.model_3d
      : null;
  const activeModelMeta = activeModel3d ? MODEL_3D_META[activeModel3d] : null;
  // Match canvas pixel dimensions to the exact framed viewport bay so 3D geometry is never stretched
  const modelCanvasW = isVertical ? 984 : 816;
  const modelCanvasH = isVertical ? 380 : 646;

  const resolvedBackdrop = useMemo(() => {
    if (!activeSlot) return 'studio';
    return resolveSceneBackdrop(episode.backdrop_theme, activeSlot.scene, episode.topic);
  }, [episode.backdrop_theme, activeSlot, episode.topic]);

  useEffect(() => {
    if (!stageRef.current) return;
    const impact = localTime < 0.45 ? 1 - localTime / 0.45 : 0;
    stageRef.current.render(
      localTime,
      activeSlot?.duration || 5,
      getAccentPalette(accent).hex,
      impact,
      resolvedBackdrop
    );
    if (modelCanvasRef.current && activeModel3d && activeSlot) {
      render3DModel(
        modelCanvasRef.current,
        activeModel3d,
        localTime,
        activeSlot.duration,
        getAccentPalette(accent).hex
      );
    }
  }, [localTime, activeSlot, activeModel3d, accent, resolvedBackdrop, virtualW, virtualH, modelCanvasW, modelCanvasH]);

  useEffect(() => {
    if (!playing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    lastTickRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTickRef.current) / 1000);
      lastTickRef.current = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, totalDuration]);

  useEffect(() => {
    if (currentTime > totalDuration) setCurrentTime(0);
  }, [totalDuration, currentTime]);

  useEffect(() => {
    setShowSafeZone(aspect === '9:16');
  }, [aspect]);

  const sourcesById = useMemo(
    () => Object.fromEntries(episode.sources.map((s) => [s.id, s])),
    [episode.sources]
  );

  const activeSources = (activeSlot?.scene.source_ids || [])
    .map((id) => sourcesById[id]?.publisher || id)
    .join(' · ');

  const flashOpacity = localTime < 0.34 ? (1 - localTime / 0.34) * 0.34 : 0;
  // Slightly tighter dolly push-in clipped inside the dedicated grid stage cell
  const cameraScale = 1 + (localTime / Math.max(activeSlot?.duration || 1, 0.2)) * 0.032;
  const shakeX = localTime < 0.18 ? Math.sin(localTime * 80) * (1 - localTime / 0.18) * 6 : 0;
  const pal = getAccentPalette(accent);
  const heroUrl = sanitizeUrl(activeSlot?.scene.hero_media?.url);
  const fc = activeSlot?.scene.footage_clip;
  const fcRaw = fc?.source_file?.trim() || '';
  const fcUrl = fcRaw.startsWith('blob:') ? fcRaw : sanitizeUrl(fcRaw);
  const fcMode = fc?.display_mode || 'spotlight_card';
  const fcMuted = fc?.muted !== false;
  const fcStart = Number(fc?.start_sec || 0);
  const fcEnd = Number(fc?.end_sec || fcStart + 3);
  const fcDur = Math.max(0.5, fcEnd - fcStart);
  const fcCutStart = Math.max(
    0.25,
    Math.min((activeSlot?.duration || 5) - 1.2, ((activeSlot?.duration || 5) * Math.max(0, Math.min(85, Number(fc?.cut_at_pct ?? 22)))) / 100)
  );
  const fcCutEnd = fcCutStart + Math.min(3.8, fcDur);
  const cutawayVisible =
    Boolean(fcUrl) && fcMode === 'punch_cutaway' && localTime >= fcCutStart && localTime <= fcCutEnd;
  const showFootageBay =
    Boolean(fcUrl) && (fcMode === 'spotlight_card' || fcMode === 'split_compare');

  const autoBroll = activeSlot && brollVisible && !heroUrl ? brollMap[activeSlot.scene.id] : undefined;
  const autoBrollUrl = autoBroll ? sanitizeUrl(autoBroll.url) : '';
  const hasBrollBg = Boolean(heroUrl || autoBrollUrl || (fcUrl && fcMode === 'backdrop_scrim'));
  const brollScale = 1 + (localTime / Math.max(activeSlot?.duration || 1, 0.2)) * 0.08;

  const handleMatchBroll = async () => {
    setBrollLoading(true);
    setBrollError(null);
    try {
      const resp = await fetch('/api/broll-resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ episode, aspect }),
      });
      const parsed = await parseApiResponse<{ scenes?: Record<string, BrollResultItem> }>(resp);
      if (parsed.ok && parsed.data?.scenes) {
        setBrollMap(parsed.data.scenes);
        setBrollVisible(true);
        return;
      }
      if (!parsed.isStaticHtml && !parsed.ok) {
        throw new Error(parsed.error || 'Could not load B-roll');
      }
      const fallbackMap = await resolveBrollBrowser(episode, aspect);
      setBrollMap(fallbackMap);
      setBrollVisible(true);
    } catch (err) {
      setBrollError((err as Error).message);
    } finally {
      setBrollLoading(false);
    }
  };

  useEffect(() => {
    setBrollMap({});
    setBrollError(null);
  }, [episode.id, aspect]);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
  }, [episode.id]);

  const jumpScene = (idx: number) => {
    const target = schedule[Math.max(0, Math.min(schedule.length - 1, idx))];
    if (target) setCurrentTime(target.start);
  };

  return (
    <div className="flex flex-col gap-4 w-full" data-accent={accent}>
      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0d1322] border border-white/10">
          {(['16:9', '9:16'] as AspectRatio[]).map((a) => (
            <button
              key={a}
              onClick={() => onAspectChange(a)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                aspect === a ? 'bg-white text-[#04060b]' : 'text-slate-300 hover:text-white'
              }`}
            >
              {a === '16:9' ? '16:9 Long-Form' : '9:16 Shorts'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {(['cyan', 'red', 'amber', 'violet'] as AccentTheme[]).map((key) => (
            <button
              key={key}
              onClick={() => onAccentChange(key)}
              title={`Switch theme accent to ${key}`}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                accent === key
                  ? 'border-white/50 text-white bg-white/10'
                  : 'border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <span
                className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle"
                style={{ backgroundColor: ACCENT_PALETTES[key].hex }}
              />
              {key.charAt(0).toUpperCase() + key.slice(1)}
            </button>
          ))}

          {Object.keys(brollMap).length > 0 && (
            <button
              onClick={() => setBrollVisible((v) => !v)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                brollVisible
                  ? 'border-white/30 bg-white/10 text-white'
                  : 'border-white/10 text-slate-400 hover:text-white'
              }`}
              title="Toggle matched B-roll background layer"
            >
              {brollVisible ? 'B-Roll On' : 'B-Roll Off'}
            </button>
          )}

          <button
            onClick={handleMatchBroll}
            disabled={brollLoading}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-white/15 bg-white/5 text-slate-100 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 disabled:opacity-60"
            title="Fetch script-matched stock photos & video clips via Pixabay / Pexels / Wikimedia / Openverse"
          >
            {brollLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5" />
            )}
            {brollLoading ? 'Matching…' : Object.keys(brollMap).length > 0 ? 'Refresh B-Roll' : 'Match B-Roll'}
          </button>

          {isVertical && (
            <button
              onClick={() => setShowSafeZone((v) => !v)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                showSafeZone
                  ? 'border-white/30 bg-white/10 text-white'
                  : 'border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Safe Zone
            </button>
          )}
        </div>
      </div>

      {brollError && (
        <div className="text-xs text-rose-300 px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25">
          B-roll match error: {brollError}
        </div>
      )}

      {/* Responsive Stage Frame */}
      <div
        ref={frameWrapRef}
        className={`relative w-full rounded-xl overflow-hidden bg-[#020408] border border-white/12 flex items-center justify-center ${
          isVertical
            ? compact
              ? 'h-[480px]'
              : 'h-[560px] md:h-[640px]'
            : compact
            ? 'aspect-video'
            : 'aspect-video max-h-[600px]'
        }`}
      >
        <div
          style={{
            width: virtualW,
            height: virtualH,
            transform: `scale(${scale})`,
            transformOrigin: 'center center',
            position: 'relative',
            overflow: 'hidden',
            flexShrink: 0,
            backgroundColor: '#04060b',
          }}
        >
          {/* Deterministic 3D Canvas */}
          <canvas
            ref={canvasRef}
            width={virtualW}
            height={virtualH}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          />

          {/* Optional Blender / screenshot hero media slot */}
          {heroUrl && activeSlot?.scene.hero_media?.kind === 'video' && (
            <video
              src={heroUrl}
              muted
              loop
              autoPlay
              playsInline
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: activeSlot.scene.hero_media.blend === 'screen' ? 0.34 : 0.24,
                mixBlendMode: activeSlot.scene.hero_media.blend === 'screen' ? 'screen' : 'normal',
                pointerEvents: 'none',
              }}
            />
          )}
          {heroUrl && activeSlot?.scene.hero_media?.kind === 'image' && (
            <img
              src={heroUrl}
              alt={activeSlot.scene.hero_media.alt || activeSlot.scene.data.headline}
              referrerPolicy="no-referrer"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: activeSlot.scene.hero_media.blend === 'screen' ? 0.34 : 0.24,
                mixBlendMode: activeSlot.scene.hero_media.blend === 'screen' ? 'screen' : 'normal',
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Auto-matched script-aware stock B-roll (Pixabay / Pexels / Wikimedia / Openverse / conditional NASA) */}
          {autoBrollUrl && autoBroll?.kind === 'video' && (
            <video
              key={autoBrollUrl}
              src={autoBrollUrl}
              muted
              loop
              autoPlay
              playsInline
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: activeModel3d ? 0.28 : 0.46,
                filter: 'contrast(1.06) saturate(0.9) brightness(0.76)',
                transform: `scale(${brollScale})`,
                transformOrigin: 'center center',
                pointerEvents: 'none',
              }}
            />
          )}
          {autoBrollUrl && autoBroll?.kind === 'image' && (
            <img
              key={autoBrollUrl}
              src={autoBrollUrl}
              alt=""
              referrerPolicy="no-referrer"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: activeModel3d ? 0.28 : 0.46,
                filter: 'contrast(1.06) saturate(0.9) brightness(0.76)',
                transform: `scale(${brollScale})`,
                transformOrigin: 'center center',
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Real footage backdrop_scrim mode (plays muted, sliced loop under dual readability scrim) */}
          {fcUrl && fcMode === 'backdrop_scrim' && (
            <SlicedVideo
              key={`bg-fc-${activeSlot?.scene.id}-${fcUrl}-${fcStart}-${fcEnd}`}
              src={fcUrl}
              startSec={fcStart}
              endSec={fcEnd}
              muted={fcMuted}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: 0.46,
                filter: 'contrast(1.06) saturate(0.92) brightness(0.78)',
                transform: `scale(${brollScale})`,
                transformOrigin: 'center center',
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Dual-layer readability scrim when B-roll photo or video is active */}
          {hasBrollBg && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                pointerEvents: 'none',
                background:
                  'radial-gradient(ellipse at 50% 42%, rgba(2,6,14,0.42) 0%, rgba(2,6,14,0.78) 88%), linear-gradient(180deg, rgba(2,6,14,0.62) 0%, rgba(2,6,14,0.24) 36%, rgba(2,6,14,0.48) 70%, rgba(2,6,14,0.88) 100%)',
              }}
            />
          )}

          {/* Atmospheric overlays */}
          <div className="tp-stage-vignette" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />
          <div className="tp-film-grain" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />

          {/* Impact chromatic split & transition flash */}
          {flashOpacity > 0.01 && (
            <>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  opacity: flashOpacity,
                  background: `radial-gradient(circle at 50% 50%, rgba(255,255,255,0.9), ${pal.hex}66 55%, transparent 85%)`,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  opacity: flashOpacity * 1.35,
                  background: 'linear-gradient(90deg, rgba(244,63,94,0.28), transparent 22%)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  opacity: flashOpacity * 1.35,
                  background: 'linear-gradient(270deg, rgba(34,211,238,0.28), transparent 22%)',
                }}
              />
            </>
          )}

          {/* RIGID NON-OVERLAPPING BROADCAST GRID */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'grid',
              gridTemplateRows: isVertical
                ? '132px 124px minmax(0, 1fr) 256px 380px'
                : '86px minmax(0, 1fr) 172px 46px',
            }}
          >
            {/* Row 1: Header & Source Attribution */}
            <div
              className="font-mono-num"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0 5%',
                fontSize: isVertical ? 20 : 17,
                color: 'rgba(238,243,251,0.84)',
                textShadow: '0 2px 10px rgba(0,0,0,0.85)',
                letterSpacing: '0.05em',
                overflow: 'hidden',
                whiteSpace: 'nowrap',
              }}
            >
              <span>
                TECHPULSE STUDIO
                {activeSlot?.scene.chapter ? ` · ${activeSlot.scene.chapter.toUpperCase()}` : ''}
              </span>
              <span>
                {activeSources ? `SOURCE: ${activeSources}` : 'CHAPTER BREAK'}
                {autoBroll ? ` · B-ROLL: ${autoBroll.source.toUpperCase()}` : ''}
              </span>
            </div>

            {/* Row 2 (9:16 only): Dedicated Short Hook lane */}
            {isVertical && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0 6%',
                  overflow: 'hidden',
                }}
              >
                {activeSlot?.scene.export_short && activeSlot.scene.short_hook && localTime < 2.6 && (
                  <div
                    className="tp-stage-card"
                    style={{
                      display: 'inline-block',
                      padding: '14px 28px',
                      borderRadius: 14,
                      borderColor: pal.hex,
                      background: 'rgba(4,6,11,0.92)',
                      fontSize: 28,
                      fontWeight: 800,
                      color: '#ffffff',
                      boxShadow: `0 0 30px ${pal.hex}55`,
                      opacity: localTime > 2.2 ? (2.6 - localTime) / 0.4 : 1,
                    }}
                  >
                    {activeSlot.scene.short_hook}
                  </div>
                )}
              </div>
            )}

            {/* Main Visual Stage Slot — strictly clipped so cards & 3D bays NEVER cross into captions */}
            <div
              style={{
                position: 'relative',
                overflow: 'hidden',
                minHeight: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderBottom:
                  isVertical && showSafeZone ? '1px dashed rgba(34,211,238,0.35)' : undefined,
              }}
            >
              {activeSlot && showFootageBay && fc ? (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    minHeight: 0,
                    minWidth: 0,
                    display: isVertical ? 'flex' : 'grid',
                    flexDirection: isVertical ? 'column' : undefined,
                    gridTemplateColumns: isVertical ? undefined : '46% minmax(0, 1fr)',
                    gap: isVertical ? 20 : 40,
                    padding: isVertical ? '12px 48px 18px' : '20px 64px',
                    alignItems: 'stretch',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      minHeight: 0,
                      minWidth: 0,
                      height: isVertical ? 440 : '100%',
                      flexShrink: 0,
                      overflow: 'hidden',
                      borderRadius: 22,
                      background:
                        'linear-gradient(180deg, rgba(10,17,32,0.92) 0%, rgba(4,8,16,0.96) 100%)',
                      border: `1px solid ${pal.hex}66`,
                      boxShadow: `inset 0 1px 0 rgba(255,255,255,0.16), 0 24px 54px rgba(0,0,0,0.72), 0 0 36px ${pal.hex}28`,
                    }}
                  >
                    <div
                      className="font-mono-num"
                      style={{
                        height: 44,
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0 22px',
                        borderBottom: '1px solid rgba(255,255,255,0.08)',
                        background: 'rgba(255,255,255,0.025)',
                        fontSize: 15,
                        letterSpacing: '0.1em',
                        color: '#e2e8f0',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                      }}
                    >
                      <span
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          fontWeight: 700,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        <span
                          style={{
                            width: 9,
                            height: 9,
                            borderRadius: 999,
                            backgroundColor: pal.hex,
                            boxShadow: `0 0 12px ${pal.hex}`,
                            flexShrink: 0,
                          }}
                        />
                        {fc.source_label || activeSources || 'SOURCE EXCERPT'}
                      </span>
                      <span style={{ fontSize: 12, color: 'rgba(226,232,240,0.65)', flexShrink: 0 }}>
                        {fcMode === 'split_compare' ? 'SPLIT COMPARE' : 'SOURCE EXCERPT'}
                        {fcMuted ? ' · MUTED' : ''}
                      </span>
                    </div>
                    <div
                      style={{
                        position: 'relative',
                        flex: 1,
                        minHeight: 0,
                        overflow: 'hidden',
                        background: '#02040a',
                      }}
                    >
                      <SlicedVideo
                        key={`${activeSlot.scene.id}-${fcUrl}-${fcStart}-${fcEnd}`}
                        src={fcUrl}
                        startSec={fcStart}
                        endSec={fcEnd}
                        muted={fcMuted}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          transform: `scale(${1.02 + (localTime / Math.max(activeSlot.duration, 1)) * 0.06})`,
                          filter: 'contrast(1.06) saturate(0.95)',
                        }}
                      />
                      {fc.callout_label && (
                        <div
                          className="font-mono-num"
                          style={{
                            position: 'absolute',
                            left: 18,
                            bottom: 18,
                            maxWidth: '82%',
                            padding: '8px 16px',
                            borderRadius: 10,
                            background: 'rgba(4,7,14,0.88)',
                            borderLeft: `4px solid ${pal.hex}`,
                            color: '#f8fafc',
                            fontSize: 16,
                            fontWeight: 700,
                            letterSpacing: '0.04em',
                            boxShadow: '0 10px 26px rgba(0,0,0,0.65)',
                          }}
                        >
                          {fc.callout_label}
                        </div>
                      )}
                    </div>
                  </div>
                  <div
                    style={{
                      flex: 1,
                      minHeight: 0,
                      minWidth: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    <SceneRenderer
                      scene={activeSlot.scene}
                      localTime={localTime}
                      duration={activeSlot.duration}
                      accent={accent}
                      isVertical={isVertical}
                      compact3d={true}
                    />
                  </div>
                </div>
              ) : activeSlot && activeModel3d && activeModelMeta ? (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    minHeight: 0,
                    minWidth: 0,
                    display: isVertical ? 'flex' : 'grid',
                    flexDirection: isVertical ? 'column' : undefined,
                    gridTemplateColumns: isVertical ? undefined : '46% minmax(0, 1fr)',
                    gap: isVertical ? 20 : 40,
                    padding: isVertical ? '12px 48px 18px' : '20px 64px',
                    alignItems: 'stretch',
                  }}
                >
                  {/* Dedicated Framed 3D CAD Viewport Bay (zero text over canvas!) */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      minHeight: 0,
                      minWidth: 0,
                      height: isVertical ? 440 : '100%',
                      flexShrink: 0,
                      overflow: 'hidden',
                      borderRadius: 22,
                      background:
                        'linear-gradient(180deg, rgba(10,17,32,0.86) 0%, rgba(4,8,16,0.92) 100%)',
                      border: `1px solid ${pal.hex}57`,
                      boxShadow: `inset 0 1px 0 rgba(255,255,255,0.14), 0 24px 54px rgba(0,0,0,0.68), 0 0 36px ${pal.hex}24`,
                    }}
                  >
                    <div
                      className="font-mono-num"
                      style={{
                        height: 44,
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0 22px',
                        borderBottom: '1px solid rgba(255,255,255,0.08)',
                        background: 'rgba(255,255,255,0.025)',
                        fontSize: 15,
                        letterSpacing: '0.12em',
                        color: '#e2e8f0',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                      }}
                    >
                      <span
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          fontWeight: 700,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        <span
                          style={{
                            width: 9,
                            height: 9,
                            borderRadius: 999,
                            backgroundColor: pal.hex,
                            boxShadow: `0 0 12px ${pal.hex}`,
                            flexShrink: 0,
                          }}
                        />
                        {activeModelMeta.title}
                      </span>
                      <span style={{ fontSize: 13, color: 'rgba(226,232,240,0.56)', flexShrink: 0 }}>
                        3D CAD VIEWPORT
                      </span>
                    </div>

                    <div
                      style={{
                        position: 'relative',
                        flex: 1,
                        minHeight: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                        background: `radial-gradient(circle at 50% 52%, ${pal.hex}1c, transparent 72%)`,
                      }}
                    >
                      <canvas
                        key={`${activeModel3d}-${aspect}`}
                        ref={modelCanvasRef}
                        width={modelCanvasW}
                        height={modelCanvasH}
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'block',
                        }}
                      />
                    </div>

                    <div
                      className="font-mono-num"
                      style={{
                        height: 44,
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexWrap: 'nowrap',
                        gap: 20,
                        padding: '0 18px',
                        borderTop: '1px solid rgba(255,255,255,0.08)',
                        background: 'rgba(2,5,11,0.55)',
                        overflow: 'hidden',
                      }}
                    >
                      {activeModelMeta.legend.map((item) => (
                        <span
                          key={item.label}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            fontSize: 14,
                            color: 'rgba(226,232,240,0.88)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <span
                            style={{
                              width: 9,
                              height: 9,
                              borderRadius: 999,
                              backgroundColor: item.color,
                              flexShrink: 0,
                            }}
                          />
                          {item.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Dedicated Editorial Content Bay (strictly separated from 3D viewport!) */}
                  <div
                    style={{
                      flex: 1,
                      minHeight: 0,
                      minWidth: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transform: `translateX(${shakeX}px) scale(${1 + (cameraScale - 1) * 0.6})`,
                        transformOrigin: 'center center',
                      }}
                    >
                      <SceneRenderer
                        scene={activeSlot.scene}
                        localTime={localTime}
                        duration={activeSlot.duration}
                        accent={accent}
                        isVertical={isVertical}
                        compact3d={true}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                activeSlot && (
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 2,
                      width: '100%',
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transform: `translateX(${shakeX}px) scale(${cameraScale})`,
                      transformOrigin: 'center center',
                    }}
                  >
                    <SceneRenderer
                      scene={activeSlot.scene}
                      localTime={localTime}
                      duration={activeSlot.duration}
                      accent={accent}
                      isVertical={isVertical}
                    />
                  </div>
                )
              )}

              {cutawayVisible && fc && (
                <div
                  style={{
                    position: 'absolute',
                    inset: '16px 48px',
                    zIndex: 8,
                    borderRadius: 22,
                    overflow: 'hidden',
                    border: `2px solid ${pal.hex}99`,
                    boxShadow: `0 28px 70px rgba(0,0,0,0.85), 0 0 42px ${pal.hex}40`,
                    background: '#02040a',
                    pointerEvents: 'none',
                  }}
                >
                  <SlicedVideo
                    key={`cut-${activeSlot?.scene.id}-${fcUrl}-${fcStart}-${fcEnd}`}
                    src={fcUrl}
                    startSec={fcStart}
                    endSec={fcEnd}
                    muted={fcMuted}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <div
                    className="font-mono-num"
                    style={{
                      position: 'absolute',
                      top: 14,
                      left: 18,
                      right: 18,
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '6px 14px',
                      borderRadius: 8,
                      background: 'rgba(4,7,14,0.82)',
                      fontSize: 14,
                      letterSpacing: '0.08em',
                      color: '#e2e8f0',
                    }}
                  >
                    <span>{fc.source_label || activeSources || 'SOURCE EXCERPT'}</span>
                    <span>CUTAWAY{fcMuted ? ' · MUTED' : ''}</span>
                  </div>
                  {fc.callout_label && (
                    <div
                      className="font-mono-num"
                      style={{
                        position: 'absolute',
                        left: 18,
                        bottom: 18,
                        padding: '8px 16px',
                        borderRadius: 10,
                        background: 'rgba(4,7,14,0.88)',
                        borderLeft: `4px solid ${pal.hex}`,
                        color: '#f8fafc',
                        fontSize: 16,
                        fontWeight: 700,
                      }}
                    >
                      {fc.callout_label}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Dedicated Chunked Broadcast Captions Row (4 words 9:16 / 7 words 16:9) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0 6%',
                overflow: 'hidden',
              }}
            >
              {captionState.chunk && (
                <div
                  style={{
                    maxWidth: '96%',
                    padding: isVertical ? '16px 30px' : '12px 28px',
                    borderRadius: 18,
                    background: 'rgba(4,7,14,0.84)',
                    border: '1px solid rgba(255,255,255,0.14)',
                    boxShadow: '0 16px 40px rgba(0,0,0,0.68)',
                    textAlign: 'center',
                    fontSize: isVertical ? 46 : 38,
                    fontWeight: 800,
                    lineHeight: 1.18,
                  }}
                >
                  {captionState.chunk.words.map((w) => {
                    const isAct = w.index === captionState.activeWordIndex;
                    const isPast = w.index < captionState.activeWordIndex;
                    return (
                      <span
                        key={w.index}
                        style={{
                          display: 'inline-block',
                          margin: '0 0.16em',
                          color: isAct
                            ? '#ffffff'
                            : isPast
                            ? 'rgba(238,243,251,0.96)'
                            : 'rgba(241,245,249,0.74)',
                          transform: isAct ? 'scale(1.08)' : 'scale(1)',
                          textShadow: isAct ? `0 0 22px ${pal.hex}` : undefined,
                          boxShadow: isAct ? `inset 0 -4px 0 ${pal.hex}` : undefined,
                          paddingBottom: 2,
                        }}
                      >
                        {w.word}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bottom Safe Zone Row */}
            <div
              className="font-mono-num"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: isVertical && showSafeZone ? 'rgba(245,158,11,0.08)' : 'transparent',
                borderTop:
                  isVertical && showSafeZone ? '2px dashed rgba(245,158,11,0.65)' : 'none',
                fontSize: 22,
                color: '#fcd34d',
              }}
            >
              {isVertical && showSafeZone
                ? 'SHORTS UI SAFE ZONE — ZERO OVERLAP LOCKED'
                : null}
            </div>
          </div>
        </div>
      </div>

      {/* Transport & Timeline Scrubber */}
      <div className="flex flex-col gap-3 rounded-xl bg-[#0a101d] border border-white/10 p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => jumpScene((activeSlot?.index || 0) - 1)}
              className="w-9 h-9 rounded-lg border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
              aria-label="Previous scene"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPlaying((p) => !p)}
              className="px-4 h-9 rounded-lg font-medium text-xs flex items-center gap-1.5 text-[#04060b] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
              style={{ backgroundColor: pal.hex }}
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              onClick={() => jumpScene((activeSlot?.index || 0) + 1)}
              className="w-9 h-9 rounded-lg border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
              aria-label="Next scene"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setPlaying(false);
                setCurrentTime(0);
              }}
              className="w-9 h-9 rounded-lg border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
              aria-label="Restart episode"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <input
            type="range"
            min={0}
            max={totalDuration}
            step={0.05}
            value={currentTime}
            onChange={(e) => {
              setPlaying(false);
              setCurrentTime(parseFloat(e.target.value));
            }}
            className="tp-scrubber flex-1 min-w-[140px]"
            aria-label="Timeline scrubber"
          />

          <div className="font-mono-num text-xs text-slate-300 whitespace-nowrap shrink-0">
            {formatTimestamp(currentTime)} / {formatTimestamp(totalDuration)}
            <span className="text-slate-500 mx-2">·</span>
            Scene {(activeSlot?.index || 0) + 1}/{episode.scenes.length}
          </div>
        </div>

        {/* Scene Jump Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {schedule.map((slot) => {
            const isCurrent = slot.index === activeSlot?.index;
            return (
              <button
                key={slot.scene.id}
                onClick={() => {
                  setPlaying(false);
                  setCurrentTime(slot.start);
                }}
                className={`px-3 py-1.5 rounded-md border text-left transition-colors whitespace-nowrap shrink-0 text-xs ${
                  isCurrent
                    ? 'bg-white/10 border-white/40 text-white'
                    : 'bg-[#060a12] border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/25'
                }`}
              >
                <span className="font-mono-num text-slate-400 mr-1.5">
                  {String(slot.index + 1).padStart(2, '0')}
                </span>
                {SCENE_TYPE_LABELS[slot.scene.type]}
                {slot.scene.export_short && (
                  <span className="font-mono-num ml-1.5 text-[10px]" style={{ color: pal.hex }}>
                    9:16
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
