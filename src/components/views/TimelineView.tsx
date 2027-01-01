import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Plus,
  Trash2,
  Copy,
  Lock,
  Unlock,
  Scissors,
  Layers,
  MapPin,
  BarChart3,
  PenTool,
  Type,
  Film,
  Sparkles,
  Mic,
} from 'lucide-react';
import type {
  AnnotationShape,
  AspectRatio,
  CameraMotion,
  Episode,
  EpisodeScene,
  MapRegionPreset,
  SfxCue,
  TransitionType,
} from '../../types/episode.ts';
import { HybridStage } from '../hybrid/HybridStage.tsx';
import { HTMLStagePreview } from '../html/HTMLStagePreview.tsx';
import { compileEpisodeToHtmlReel } from '../../lib/compileHtmlReel.ts';
import { formatTimestamp } from '../../lib/validate.ts';
import { MAP_PRESETS, SFX_OPTIONS, ANNOTATION_STAMPS } from '../../lib/catalog.ts';

interface TimelineViewProps {
  episode: Episode;
  selectedSceneIndex: number;
  onSelectScene: (idx: number) => void;
  onUpdateScene: (idx: number, patch: Partial<EpisodeScene>) => void;
  onUpdateEpisode: (ep: Episode) => void;
  onOpenLibraryForBeat: () => void;
}

interface SynthesizedClip {
  id: string;
  audioUrl: string;
  durationSec: number;
}

export function TimelineView({
  episode,
  selectedSceneIndex,
  onSelectScene,
  onUpdateScene,
  onUpdateEpisode,
  onOpenLibraryForBeat,
}: TimelineViewProps) {
  const scenes = episode.scenes || [];
  const safeIdx = Math.max(0, Math.min(scenes.length - 1, selectedSceneIndex));
  const activeScene = scenes[safeIdx];

  const [aspect, setAspect] = useState<AspectRatio>(episode.format === 'short' ? '9:16' : '16:9');
  const [stageEngine, setStageEngine] = useState<'html' | 'beats'>('html');
  const [showCaptions, setShowCaptions] = useState(true);
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [voicePreviewOn, setVoicePreviewOn] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [syncingVoice, setSyncingVoice] = useState(false);
  const [voiceSyncNotice, setVoiceSyncNotice] = useState('');
  const [geminiClips, setGeminiClips] = useState<SynthesizedClip[]>([]);
  const [syncedDurations, setSyncedDurations] = useState<number[] | undefined>(undefined);

  const lastTickRef = useRef<number | null>(null);
  const spokenBeatRef = useRef<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setSyncedDurations(undefined);
    setGeminiClips([]);
    setCurrentTime(0);
    setPlaying(false);
    spokenBeatRef.current = null;
  }, [episode.id]);

  // Revoke previous WAV object URLs cleanly
  useEffect(() => {
    return () => {
      geminiClips.forEach((c) => {
        if (c.audioUrl) URL.revokeObjectURL(c.audioUrl);
      });
    };
  }, [geminiClips]);

  // Compile HTML source dynamically when custom reel_html is absent
  const activeHtmlSource = useMemo(() => {
    if (episode.reel_html && episode.reel_html.trim()) return episode.reel_html;
    return compileEpisodeToHtmlReel(episode, aspect);
  }, [episode, aspect]);

  const offsets = useMemo(() => {
    let cursor = 0;
    return scenes.map((sc, i) => {
      const start = cursor;
      const dur = syncedDurations?.[i] ?? Math.max(1.5, Number(sc.duration_sec) || 4);
      cursor += dur;
      return { id: sc.id, start, end: cursor, duration: dur };
    });
  }, [scenes, syncedDurations]);

  const totalDuration = offsets[offsets.length - 1]?.end || 1;

  const playheadInfo = useMemo(() => {
    const t = Math.max(0, Math.min(totalDuration - 0.01, currentTime));
    const idx = offsets.findIndex((o) => t >= o.start && t < o.end);
    const resolvedIdx = idx >= 0 ? idx : Math.max(0, scenes.length - 1);
    const off = offsets[resolvedIdx] || { start: 0, duration: 5 };
    return { idx: resolvedIdx, localTime: Math.max(0, t - off.start) };
  }, [currentTime, offsets, scenes.length, totalDuration]);

  useEffect(() => {
    if (playing && playheadInfo.idx !== safeIdx) {
      onSelectScene(playheadInfo.idx);
    }
  }, [playing, playheadInfo.idx, safeIdx, onSelectScene]);

  // Play Gemini synthesized WAV audio when available; fall back to browser SpeechSynthesis
  useEffect(() => {
    if (!playing || !voicePreviewOn) {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      spokenBeatRef.current = null;
      return;
    }

    const sc = scenes[playheadInfo.idx];
    if (!sc || spokenBeatRef.current === sc.id) return;
    spokenBeatRef.current = sc.id;

    const clip = geminiClips[playheadInfo.idx];
    if (clip && clip.audioUrl) {
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
        if (!audioPlayerRef.current) {
          audioPlayerRef.current = new Audio();
        }
        audioPlayerRef.current.src = clip.audioUrl;
        audioPlayerRef.current.currentTime = Math.min(
          clip.durationSec,
          Math.max(0, playheadInfo.localTime)
        );
        void audioPlayerRef.current.play().catch(() => {});
        return;
      } catch {
        // fallback below
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(sc.narration);
        utter.rate = episode.voice_profile?.speed || 1.03;
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) =>
            episode.voice_profile?.voice_id?.includes('KE')
              ? /kenya|south africa|en-gb/i.test(`${v.lang} ${v.name}`)
              : episode.voice_profile?.voice_id?.includes('GB')
              ? /en-gb/i.test(v.lang)
              : /en-us/i.test(v.lang)
          ) || voices.find((v) => /^en/i.test(v.lang));
        if (preferred) utter.voice = preferred;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore speech restrictions
      }
    }
  }, [playing, voicePreviewOn, playheadInfo.idx, playheadInfo.localTime, scenes, geminiClips, episode.voice_profile]);

  useEffect(() => {
    return () => {
      if (audioPlayerRef.current) audioPlayerRef.current.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!playing) {
      lastTickRef.current = null;
      return;
    }
    let rafId = 0;
    const step = (now: number) => {
      if (lastTickRef.current !== null) {
        const dt = (now - lastTickRef.current) / 1000;
        setCurrentTime((prev) => {
          const next = prev + dt;
          if (next >= totalDuration) {
            setPlaying(false);
            return 0;
          }
          return next;
        });
      }
      lastTickRef.current = now;
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, totalDuration]);

  const handleSyncGeminiVoice = async () => {
    if (!scenes.length) return;
    setSyncingVoice(true);
    setVoiceSyncNotice('');
    try {
      const voice = ['Charon', 'Fenrir', 'Kore', 'Puck', 'Zephyr'].includes(
        episode.voice_profile?.voice_id || ''
      )
        ? episode.voice_profile!.voice_id
        : 'Charon';

      const resp = await fetch('/api/tts-reel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voice,
          scenes: scenes.map((s) => ({
            id: s.id,
            narration: s.narration,
            voice_style: s.voice_style,
            duration: s.duration_sec,
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setVoiceSyncNotice(data.error || 'Could not synthesize Gemini voices.');
        return;
      }

      const nextClips: SynthesizedClip[] = (data.clips || []).map(
        (c: { id: string; audioBase64: string; mimeType: string; durationSec: number }) => {
          if (!c.audioBase64) return { id: c.id, audioUrl: '', durationSec: c.durationSec };
          const bin = atob(c.audioBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const blob = new Blob([bytes], { type: c.mimeType || 'audio/wav' });
          return { id: c.id, audioUrl: URL.createObjectURL(blob), durationSec: c.durationSec };
        }
      );

      const durs = Array.isArray(data.durations) ? (data.durations as number[]) : undefined;
      setGeminiClips(nextClips);
      if (durs && durs.length === scenes.length) {
        setSyncedDurations(durs);
        onUpdateEpisode({
          ...episode,
          voice_profile: {
            engine: 'gemini',
            voice_id: data.voice || voice,
            speed: 1.0,
            label: `Gemini ${data.voice || voice}`,
          },
          scenes: scenes.map((sc, i) => ({
            ...sc,
            duration_sec: durs[i] || sc.duration_sec,
          })),
        });
      }
      setStageEngine('html');
      setCurrentTime(0);
      spokenBeatRef.current = null;
      setVoiceSyncNotice(
        `Synced ${nextClips.length} Gemini (${data.voice}) voice tracks — timeline updated to spoken durations.`
      );
    } catch {
      setVoiceSyncNotice('Network error while synthesizing Gemini TTS.');
    } finally {
      setSyncingVoice(false);
    }
  };

  const jumpToBeat = (idx: number) => {
    const clamped = Math.max(0, Math.min(scenes.length - 1, idx));
    onSelectScene(clamped);
    setCurrentTime(offsets[clamped]?.start || 0);
    spokenBeatRef.current = null;
  };

  const handleAddBeat = () => {
    const newId = `beat_${scenes.length + 1}`;
    const newScene: EpisodeScene = {
      id: newId,
      type: 'big_stat',
      duration_sec: 4.5,
      source_ids: episode.sources[0] ? [episode.sources[0].id] : [],
      narration: 'Explain the next key point with one clear visual.',
      sfx: 'pop',
      background: { kind: 'style', scrim: 0.3 },
      transition_in: 'slide',
      camera_motion: 'static',
      layers: [],
      annotations: [],
      data: { headline: 'New Key Point', subline: 'Edit narration and add a map, chart, or photo' },
    };
    const nextScenes = [...scenes, newScene];
    onUpdateEpisode({ ...episode, scenes: nextScenes });
    jumpToBeat(nextScenes.length - 1);
  };

  const handleDuplicateBeat = () => {
    if (!activeScene) return;
    const copy: EpisodeScene = {
      ...JSON.parse(JSON.stringify(activeScene)),
      id: `${activeScene.id}_copy`,
    };
    const nextScenes = [...scenes];
    nextScenes.splice(safeIdx + 1, 0, copy);
    onUpdateEpisode({ ...episode, scenes: nextScenes });
    jumpToBeat(safeIdx + 1);
  };

  const handleDeleteBeat = () => {
    if (scenes.length <= 1) return;
    const nextScenes = scenes.filter((_, i) => i !== safeIdx);
    onUpdateEpisode({ ...episode, scenes: nextScenes });
    jumpToBeat(Math.max(0, safeIdx - 1));
  };

  const handleAddAnnotation = (shape: AnnotationShape) => {
    if (!activeScene) return;
    const existing = activeScene.annotations || [];
    onUpdateScene(safeIdx, {
      annotations: [
        ...existing,
        {
          id: `ann_${Date.now().toString(36)}`,
          shape,
          x: 50,
          y: shape === 'underline' ? 62 : 48,
          w: shape === 'underline' ? 42 : 28,
          h: shape === 'underline' ? 6 : 20,
          label: shape === 'circle' ? 'Focus' : undefined,
        },
      ],
    });
  };

  const handleQuickAddMap = (region: MapRegionPreset) => {
    if (!activeScene) return;
    const preset = MAP_PRESETS[region];
    onUpdateScene(safeIdx, {
      type: 'evidence_pan',
      map_spec: {
        region,
        title: `${preset.label} Focus`,
        highlight_countries: preset.defaultCountries,
        pins: preset.suggestedPins.slice(0, 3).map((p) => ({ ...p, pulse: true })),
      },
    });
  };

  const pxPerSec = 42;
  const trackWidth = Math.max(760, totalDuration * pxPerSec);

  if (!activeScene) return null;

  return (
    <div className="h-[calc(100vh-56px)] flex flex-col overflow-hidden bg-[#0B0E14]">
      {/* Upper Split: Stage + Right Inspector */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Center Viewport */}
        <div className="flex-1 min-w-0 flex flex-col p-4 overflow-y-auto nle-scroll">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-3 text-xs text-[#94A3B8]">
              <span className="font-mono-num font-semibold text-[#F1F5F9]">
                Beat {safeIdx + 1}/{scenes.length}
              </span>
              <span>{activeScene.id}</span>
              <span className="font-mono-num text-[#F59E0B]">
                {formatTimestamp(currentTime)} / {formatTimestamp(totalDuration)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded bg-[#121722] border border-[#1F2737] p-0.5 mr-1">
                <button
                  type="button"
                  onClick={() => setStageEngine('html')}
                  className={`h-6 px-2.5 rounded text-[11px] font-semibold cursor-pointer ${
                    stageEngine === 'html'
                      ? 'bg-[#F59E0B] text-[#0B0E14]'
                      : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  HTML Player
                </button>
                <button
                  type="button"
                  onClick={() => setStageEngine('beats')}
                  className={`h-6 px-2.5 rounded text-[11px] font-semibold cursor-pointer ${
                    stageEngine === 'beats'
                      ? 'bg-[#F59E0B] text-[#0B0E14]'
                      : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  Beat Editor
                </button>
              </div>

              <button
                type="button"
                onClick={() => setAspect('16:9')}
                className={`h-7 px-2.5 rounded text-xs font-medium border cursor-pointer ${
                  aspect === '16:9'
                    ? 'bg-[#F59E0B] text-[#0B0E14] border-[#F59E0B]'
                    : 'bg-[#121722] text-[#94A3B8] border-[#1F2737] hover:text-[#F1F5F9]'
                }`}
              >
                16:9
              </button>
              <button
                type="button"
                onClick={() => setAspect('9:16')}
                className={`h-7 px-2.5 rounded text-xs font-medium border cursor-pointer ${
                  aspect === '9:16'
                    ? 'bg-[#F59E0B] text-[#0B0E14] border-[#F59E0B]'
                    : 'bg-[#121722] text-[#94A3B8] border-[#1F2737] hover:text-[#F1F5F9]'
                }`}
              >
                9:16
              </button>
              {stageEngine === 'beats' && (
                <button
                  type="button"
                  onClick={() => setShowCaptions((v) => !v)}
                  className={`h-7 px-2.5 rounded text-xs font-medium border cursor-pointer ${
                    showCaptions
                      ? 'bg-[#1E293B] text-[#F1F5F9] border-[#384764]'
                      : 'bg-[#121722] text-[#64748B] border-[#1F2737]'
                  }`}
                >
                  Captions
                </button>
              )}
              {aspect === '9:16' && stageEngine === 'beats' && (
                <button
                  type="button"
                  onClick={() => setShowSafeZone((v) => !v)}
                  className="h-7 px-2.5 rounded text-xs font-medium border bg-[#121722] text-[#94A3B8] border-[#1F2737] cursor-pointer"
                >
                  Safe Zone
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center min-h-[260px]">
            {stageEngine === 'html' ? (
              <HTMLStagePreview
                html={activeHtmlSource}
                currentTime={currentTime}
                aspect={aspect}
                durations={syncedDurations}
              />
            ) : (
              <div className="w-full max-w-[920px]">
                <HybridStage
                  episode={episode}
                  scene={scenes[playheadInfo.idx] || activeScene}
                  localTime={playheadInfo.localTime}
                  aspect={aspect}
                  showCaptions={showCaptions}
                  showSafeZone={showSafeZone}
                />
              </div>
            )}
          </div>

          {/* Transport Controls */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => jumpToBeat(safeIdx - 1)}
              className="w-9 h-9 rounded-lg bg-[#121722] border border-[#1F2737] flex items-center justify-center text-[#CBD5E1] hover:border-[#2E3A52] cursor-pointer"
              title="Previous beat"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (!playing && currentTime >= totalDuration - 0.1) setCurrentTime(0);
                setPlaying((p) => !p);
              }}
              className="h-9 px-5 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0E14] font-semibold text-sm flex items-center gap-2 cursor-pointer"
            >
              {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => jumpToBeat(safeIdx + 1)}
              className="w-9 h-9 rounded-lg bg-[#121722] border border-[#1F2737] flex items-center justify-center text-[#CBD5E1] hover:border-[#2E3A52] cursor-pointer"
              title="Next beat"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setVoicePreviewOn((v) => !v)}
              className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                voicePreviewOn
                  ? 'bg-[#121722] text-[#F1F5F9] border-[#2E3A52]'
                  : 'bg-[#0B0E14] text-[#64748B] border-[#1F2737]'
              }`}
              title="Toggle voice audio"
            >
              {voicePreviewOn ? <Volume2 className="w-3.5 h-3.5 text-[#F59E0B]" /> : <VolumeX className="w-3.5 h-3.5" />}
              Voice
            </button>
            <button
              type="button"
              onClick={handleSyncGeminiVoice}
              disabled={syncingVoice}
              className="h-9 px-3.5 rounded-lg bg-[#121722] hover:bg-[#1E293B] border border-[#2E3A52] text-xs font-semibold text-[#F1F5F9] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Synthesize all scenes with Gemini TTS & stretch HTML timeline to match real voice durations"
            >
              <Mic className="w-3.5 h-3.5 text-[#F59E0B]" />
              {syncingVoice ? 'Synthesizing...' : 'Sync Gemini Voice'}
            </button>
          </div>
          {voiceSyncNotice && (
            <div className="mt-2 text-center text-xs text-[#94A3B8]">{voiceSyncNotice}</div>
          )}
        </div>

        {/* Right Beat Inspector */}
        <aside className="w-full lg:w-[340px] shrink-0 bg-[#121722] border-t lg:border-t-0 lg:border-l border-[#1F2737] overflow-y-auto p-4 space-y-4 nle-scroll">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1F2737]">
            <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
              Beat Inspector · {activeScene.id}
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleDuplicateBeat}
                className="w-7 h-7 rounded bg-[#0B0E14] border border-[#1F2737] flex items-center justify-center text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                title="Duplicate beat"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDeleteBeat}
                disabled={scenes.length <= 1}
                className="w-7 h-7 rounded bg-[#0B0E14] border border-[#1F2737] flex items-center justify-center text-[#94A3B8] hover:text-rose-400 disabled:opacity-40 cursor-pointer"
                title="Delete beat"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[#94A3B8]">Headline</span>
            <input
              type="text"
              value={activeScene.data?.headline || ''}
              onChange={(e) =>
                onUpdateScene(safeIdx, { data: { ...activeScene.data, headline: e.target.value } })
              }
              className="w-full h-9 px-2.5 rounded bg-[#0B0E14] border border-[#1F2737] text-xs text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[#94A3B8]">Narration (Spoken Voice)</span>
            <textarea
              value={activeScene.narration || ''}
              onChange={(e) => onUpdateScene(safeIdx, { narration: e.target.value })}
              rows={3}
              className="w-full p-2.5 rounded bg-[#0B0E14] border border-[#1F2737] text-xs text-[#F1F5F9] leading-relaxed focus:outline-none focus:border-[#F59E0B]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#94A3B8]">Duration (sec)</span>
              <input
                type="number"
                min={1.5}
                max={45}
                step={0.5}
                value={activeScene.duration_sec}
                onChange={(e) =>
                  onUpdateScene(safeIdx, { duration_sec: Math.max(1.5, Math.min(45, Number(e.target.value) || 4)) })
                }
                className="w-full h-8 px-2 rounded bg-[#0B0E14] border border-[#1F2737] text-xs font-mono-num text-[#F1F5F9]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#94A3B8]">Transition</span>
              <select
                value={activeScene.transition_in || 'fade'}
                onChange={(e) => onUpdateScene(safeIdx, { transition_in: e.target.value as TransitionType })}
                className="w-full h-8 px-2 rounded bg-[#0B0E14] border border-[#1F2737] text-xs text-[#F1F5F9]"
              >
                <option value="cut">Hard Cut</option>
                <option value="fade">Fade</option>
                <option value="slide">Slide</option>
                <option value="zoom">Zoom</option>
                <option value="wipe">Wipe</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#94A3B8]">Camera Motion</span>
              <select
                value={activeScene.camera_motion || 'static'}
                onChange={(e) => onUpdateScene(safeIdx, { camera_motion: e.target.value as CameraMotion })}
                className="w-full h-8 px-2 rounded bg-[#0B0E14] border border-[#1F2737] text-xs text-[#F1F5F9]"
              >
                <option value="static">Static</option>
                <option value="ken_burns_in">Slow Zoom In</option>
                <option value="ken_burns_out">Slow Zoom Out</option>
                <option value="pan_left">Pan Left</option>
                <option value="pan_right">Pan Right</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#94A3B8]">SFX Cue</span>
              <select
                value={activeScene.sfx || 'none'}
                onChange={(e) => onUpdateScene(safeIdx, { sfx: e.target.value as SfxCue })}
                className="w-full h-8 px-2 rounded bg-[#0B0E14] border border-[#1F2737] text-xs text-[#F1F5F9]"
              >
                {SFX_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="pt-3 border-t border-[#1F2737] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Background Media
              </span>
              <button
                type="button"
                onClick={onOpenLibraryForBeat}
                className="text-[11px] text-[#F59E0B] hover:text-[#FBBF24] font-medium cursor-pointer"
              >
                Find & Lock Stock →
              </button>
            </div>
            <input
              type="text"
              value={activeScene.broll_query || ''}
              onChange={(e) => onUpdateScene(safeIdx, { broll_query: e.target.value })}
              placeholder="Concrete nouns: Nairobi skyline sunrise"
              className="w-full h-8 px-2.5 rounded bg-[#0B0E14] border border-[#1F2737] text-xs text-[#F1F5F9]"
            />
            {activeScene.locked_media?.url && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-[#0B0E14] border border-[#2E3A52]">
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 truncate">
                  {activeScene.locked_media.locked ? <Lock className="w-3 h-3 shrink-0" /> : <Unlock className="w-3 h-3 shrink-0" />}
                  <span className="truncate">{activeScene.locked_media.label || 'Locked asset'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateScene(safeIdx, { locked_media: undefined })}
                  className="text-[11px] text-[#94A3B8] hover:text-rose-400 cursor-pointer shrink-0"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#1F2737] space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              Quick Add to Beat
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleQuickAddMap('kenya')}
                className="h-8 px-2 rounded bg-[#0B0E14] border border-[#1F2737] hover:border-emerald-500/60 text-[11px] text-[#CBD5E1] flex items-center gap-1.5 cursor-pointer"
              >
                <MapPin className="w-3 h-3 text-emerald-400" />
                Kenya Map
              </button>
              <button
                type="button"
                onClick={() => handleQuickAddMap('usa')}
                className="h-8 px-2 rounded bg-[#0B0E14] border border-[#1F2737] hover:border-emerald-500/60 text-[11px] text-[#CBD5E1] flex items-center gap-1.5 cursor-pointer"
              >
                <MapPin className="w-3 h-3 text-emerald-400" />
                USA Map
              </button>
              {ANNOTATION_STAMPS.slice(0, 4).map((st) => (
                <button
                  key={st.shape}
                  type="button"
                  onClick={() => handleAddAnnotation(st.shape)}
                  className="h-8 px-2 rounded bg-[#0B0E14] border border-[#1F2737] hover:border-teal-400/60 text-[11px] text-[#CBD5E1] flex items-center gap-1.5 cursor-pointer"
                >
                  <PenTool className="w-3 h-3 text-teal-400" />
                  {st.label}
                </button>
              ))}
            </div>
            {(activeScene.annotations?.length || 0) > 0 && (
              <button
                type="button"
                onClick={() => onUpdateScene(safeIdx, { annotations: [] })}
                className="text-[11px] text-[#94A3B8] hover:text-rose-400 cursor-pointer"
              >
                Clear {activeScene.annotations?.length} drawing mark(s)
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-[#1F2737] space-y-2">
            <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(activeScene.export_short)}
                onChange={(e) => onUpdateScene(safeIdx, { export_short: e.target.checked })}
                className="accent-[#F59E0B]"
              />
              <Scissors className="w-3.5 h-3.5 text-[#F59E0B]" />
              Tag for 9:16 Short extraction
            </label>
            <input
              type="text"
              value={activeScene.data?.caveat || ''}
              onChange={(e) =>
                onUpdateScene(safeIdx, { data: { ...activeScene.data, caveat: e.target.value } })
              }
              placeholder="Optional honest caveat / catch"
              className="w-full h-8 px-2.5 rounded bg-[#0B0E14] border border-[#1F2737] text-xs text-[#F1F5F9]"
            />
            <input
              type="text"
              value={activeScene.illustrative_label || ''}
              onChange={(e) => onUpdateScene(safeIdx, { illustrative_label: e.target.value })}
              placeholder="Optional badge (e.g. Illustrative Scenario)"
              className="w-full h-8 px-2.5 rounded bg-[#0B0E14] border border-[#1F2737] text-xs text-[#F1F5F9]"
            />
          </div>
        </aside>
      </div>

      {/* Bottom Multi-Track Timeline */}
      <div className="h-[224px] shrink-0 bg-[#0D111A] border-t border-[#1F2737] flex flex-col">
        <div className="h-9 px-4 border-b border-[#1F2737] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-[#F1F5F9] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#F59E0B]" />
              Multi-Track Timeline
            </span>
            <input
              type="range"
              min={0}
              max={totalDuration}
              step={0.05}
              value={currentTime}
              onChange={(e) => setCurrentTime(Number(e.target.value))}
              className="nle-scrubber w-48 sm:w-64"
            />
            <span className="text-[11px] font-mono-num text-[#94A3B8]">
              {formatTimestamp(currentTime)} / {formatTimestamp(totalDuration)}
            </span>
          </div>
          <button
            type="button"
            onClick={handleAddBeat}
            className="h-6 px-2.5 rounded bg-[#121722] hover:bg-[#1E293B] border border-[#2E3A52] text-[11px] font-medium text-[#F1F5F9] flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Add Beat
          </button>
        </div>

        <div className="flex-1 overflow-auto nle-scroll px-3 py-2">
          <div className="relative" style={{ width: `${trackWidth + 116}px` }}>
            <div
              className="absolute top-0 bottom-0 w-[2px] bg-[#F59E0B] z-30 pointer-events-none"
              style={{ left: `${116 + currentTime * pxPerSec}px` }}
            />

            {[
              { key: 'bg', label: 'Video / BG', icon: Film, color: 'bg-sky-500/20 border-sky-400/50 text-sky-200' },
              { key: 'data', label: 'Maps & Charts', icon: BarChart3, color: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' },
              { key: 'draw', label: 'Drawings', icon: PenTool, color: 'bg-teal-500/20 border-teal-400/50 text-teal-200' },
              { key: 'cap', label: 'Captions', icon: Type, color: 'bg-amber-500/20 border-amber-400/50 text-amber-200' },
              { key: 'vo', label: 'Voiceover', icon: Sparkles, color: 'bg-violet-500/20 border-violet-400/50 text-violet-200' },
            ].map((track) => {
              const TrackIcon = track.icon;
              return (
                <div key={track.key} className="flex items-center h-[32px] mb-1">
                  <div className="w-[116px] shrink-0 pr-2 text-[11px] font-medium text-[#94A3B8] flex items-center gap-1.5 sticky left-0 bg-[#0D111A] z-20 h-full">
                    <TrackIcon className="w-3 h-3 shrink-0" />
                    <span className="truncate">{track.label}</span>
                  </div>
                  <div className="flex items-center gap-0.5 h-full">
                    {scenes.map((sc, idx) => {
                      const d = offsets[idx]?.duration || Number(sc.duration_sec) || 4;
                      const w = Math.max(54, d * pxPerSec - 2);
                      const isSel = idx === safeIdx;
                      let label = '';
                      let active = true;
                      if (track.key === 'bg') {
                        label = sc.locked_media?.locked ? 'Locked' : sc.broll_query || sc.background?.kind || 'Style';
                      } else if (track.key === 'data') {
                        label = sc.map_spec ? `Map: ${sc.map_spec.region}` : sc.chart_spec ? `Chart: ${sc.chart_spec.kind}` : sc.flow_spec ? 'Flow' : '';
                        active = Boolean(label);
                      } else if (track.key === 'draw') {
                        label = sc.annotations?.length ? `${sc.annotations.length} mark(s)` : sc.layers?.length ? `${sc.layers.length} layer(s)` : '';
                        active = Boolean(label);
                      } else if (track.key === 'cap') {
                        label = sc.data?.headline || sc.id;
                      } else if (track.key === 'vo') {
                        label = `${d.toFixed(1)}s${geminiClips[idx]?.audioUrl ? ' · Gemini' : ''}`;
                      }
                      return (
                        <button
                          key={`${track.key}_${sc.id}`}
                          type="button"
                          onClick={() => jumpToBeat(idx)}
                          style={{ width: `${w}px` }}
                          className={`h-[26px] rounded px-1.5 text-[10px] font-medium truncate text-left border transition-colors cursor-pointer ${
                            active ? track.color : 'bg-[#121722]/50 border-[#1F2737] text-[#475569]'
                          } ${isSel ? 'ring-1 ring-[#F59E0B]' : ''}`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
