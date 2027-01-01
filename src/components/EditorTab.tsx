import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Loader2, Plus, Search, Trash2, Upload } from 'lucide-react';
import {
  SCENE_TYPE_LABELS,
  STYLE_BLUEPRINT_LABELS,
  VOICE_MODE_LABELS,
  type BackdropTheme,
  type Episode,
  type EpisodeScene,
  type FootageClip,
  type FootageCropFocus,
  type FootageDisplayMode,
  type Model3DType,
  type SceneMediaKind,
  type SceneType,
  type SfxCue,
  type SourceItem,
  type StyleBlueprint,
  type VoiceMode,
} from '../types/episode.ts';
import { parseApiResponse, searchFreeClipsBrowser, type VideoHit } from '../lib/apiClient.ts';

interface EditorTabProps {
  episode: Episode;
  onChange: (next: Episode) => void;
}

const SCENE_TYPES = Object.keys(SCENE_TYPE_LABELS) as SceneType[];
const SFX_OPTIONS: SfxCue[] = ['none', 'impact', 'whoosh', 'riser', 'ping'];
const BACKDROP_OPTIONS: Array<{ value: BackdropTheme; label: string }> = [
  { value: 'auto', label: 'Auto (Match Script)' },
  { value: 'studio', label: 'Studio Dark' },
  { value: 'space', label: 'Orbital Space' },
  { value: 'ai', label: 'AI Neural' },
  { value: 'finance', label: 'Finance Markets' },
  { value: 'nature', label: 'Nature & Health' },
];
const MODEL_3D_OPTIONS: Array<{ value: Model3DType; label: string }> = [
  { value: 'none', label: 'None (Full-width layout)' },
  { value: 'starship_full', label: 'Starship V3 Full Stack' },
  { value: 'raptor_cluster', label: '33 Raptor 3 Engine Cluster' },
  { value: 'starship_reentry', label: 'Belly-Flop Re-entry Plasma' },
  { value: 'booster_catch', label: 'Mechazilla Tower Catch' },
  { value: 'ai_core', label: 'AI Neural Compute Core' },
];

export const EditorTab: React.FC<EditorTabProps> = ({ episode, onChange }) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [rawMode, setRawMode] = useState(false);
  const [rawJson, setRawJson] = useState(() => JSON.stringify(episode, null, 2));
  const [jsonErr, setJsonErr] = useState<string | null>(null);
  const [clipQuery, setClipQuery] = useState('');
  const [clipSearching, setClipSearching] = useState(false);
  const [clipResults, setClipResults] = useState<VideoHit[]>([]);
  const [clipSearchErr, setClipSearchErr] = useState<string | null>(null);

  const handleClipSearch = async () => {
    const q = (clipQuery || active?.broll_query || active?.data?.headline || episode.topic || '').trim();
    if (!q) return;
    setClipSearching(true);
    setClipSearchErr(null);
    try {
      const resp = await fetch('/api/footage-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const parsed = await parseApiResponse<{ clips?: VideoHit[] }>(resp);
      if (parsed.ok && Array.isArray(parsed.data?.clips) && parsed.data.clips.length > 0) {
        setClipResults(parsed.data.clips);
        return;
      }
      if (!parsed.isStaticHtml && !parsed.ok) {
        throw new Error(parsed.error || 'Search failed');
      }
      // Static GitHub Pages or empty backend hit -> direct CORS-enabled Wikimedia + NASA video search
      const browserHits = await searchFreeClipsBrowser(q);
      setClipResults(browserHits);
      if (browserHits.length === 0) {
        setClipSearchErr('No free clips matched that phrase — try a simpler keyword (e.g. "robot", "factory", "rocket").');
      }
    } catch (err) {
      setClipSearchErr((err as Error).message);
    } finally {
      setClipSearching(false);
    }
  };

  const safeIdx = Math.min(selectedIdx, Math.max(0, episode.scenes.length - 1));
  const active = episode.scenes[safeIdx];

  const [clipUploading, setClipUploading] = useState(false);
  const [clipUploadStatus, setClipUploadStatus] = useState<string | null>(null);
  const [isStaticUpload, setIsStaticUpload] = useState(false);
  const [workspaceClips, setWorkspaceClips] = useState<
    Array<{ name: string; previewUrl: string; sizeBytes: number }>
  >([]);

  useEffect(() => {
    if (!episode.id) return;
    fetch(`/api/episodes/${encodeURIComponent(episode.id)}/footage`)
      .then((r) => parseApiResponse<{ files?: Array<{ name: string; previewUrl: string; sizeBytes: number }> }>(r))
      .then((d) => {
        if (d.ok && Array.isArray(d.data?.files)) setWorkspaceClips(d.data.files);
      })
      .catch(() => {});
  }, [episode.id]);

  const handleVideoFileUpload = async (file: File | undefined) => {
    if (!file || !active) return;
    setClipUploadStatus(null);
    setIsStaticUpload(false);
    if (file.size > 58 * 1024 * 1024) {
      setClipUploadStatus('Error: Clip must be under 58 MB here. For >25 MB clips, paste a Drive/Dropbox link in Render TechPulse Episode -> video_urls.');
      return;
    }
    setClipUploading(true);
    try {
      const resp = await fetch(
        `/api/episodes/${encodeURIComponent(episode.id)}/upload-footage?filename=${encodeURIComponent(file.name)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': file.type || 'video/mp4' },
          body: file,
        }
      );
      const parsed = await parseApiResponse<{
        previewUrl?: string;
        filename?: string;
        repoPath?: string;
        sizeBytes?: number;
      }>(resp);

      if (parsed.isStaticHtml) {
        const blobUrl = URL.createObjectURL(file);
        updateScene(safeIdx, {
          footage_clip: {
            ...(active.footage_clip as FootageClip),
            source_file: blobUrl,
            source_label: file.name.replace(/\.[^.]+$/, ''),
          },
        });
        setIsStaticUpload(true);
        setClipUploadStatus(
          `Loaded "${file.name}" for browser preview. GitHub Pages cannot write files into your repo — upload <=25 MB MP4s directly to GitHub below or paste a Google Drive / Dropbox link in Render TechPulse Episode.`
        );
        return;
      }

      if (!parsed.ok || !parsed.data?.previewUrl) {
        throw new Error(parsed.error || 'Upload failed');
      }

      const data = parsed.data;
      const nextScene: EpisodeScene = {
        ...active,
        footage_clip: {
          ...(active.footage_clip as FootageClip),
          source_file: data.previewUrl!,
          source_label:
            active.footage_clip?.source_label && !/calibration/i.test(active.footage_clip.source_label)
              ? active.footage_clip.source_label
              : `${file.name.replace(/\.[^.]+$/, '')} (Press Clip)`,
          license_note: `Uploaded to ${data.repoPath}`,
        },
      };
      const nextEp: Episode = {
        ...episode,
        scenes: episode.scenes.map((sc, i) => (i === safeIdx ? nextScene : sc)),
      };
      onChange(nextEp);
      setWorkspaceClips((prev) => [
        { name: data.filename || file.name, previewUrl: data.previewUrl!, sizeBytes: data.sizeBytes || file.size },
        ...prev.filter((x) => x.name !== (data.filename || file.name)),
      ]);
      fetch('/api/episodes/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ episode: nextEp }),
      }).catch(() => {});
      setClipUploadStatus(`Saved to ${data.repoPath}`);
    } catch (err) {
      const blobUrl = URL.createObjectURL(file);
      updateScene(safeIdx, {
        footage_clip: {
          ...(active.footage_clip as FootageClip),
          source_file: blobUrl,
          source_label: file.name.replace(/\.[^.]+$/, ''),
        },
      });
      setClipUploadStatus(`Browser preview only (${(err as Error).message})`);
    } finally {
      setClipUploading(false);
    }
  };

  const updateScene = (idx: number, patch: Partial<EpisodeScene>) => {
    const nextScenes = episode.scenes.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChange({ ...episode, scenes: nextScenes });
  };

  const updateSceneData = (idx: number, patch: Partial<EpisodeScene['data']>) => {
    const target = episode.scenes[idx];
    updateScene(idx, { data: { ...target.data, ...patch } });
  };

  const toggleSourceOnScene = (idx: number, sid: string) => {
    const cur = episode.scenes[idx].source_ids || [];
    const next = cur.includes(sid) ? cur.filter((x) => x !== sid) : [...cur, sid];
    updateScene(idx, { source_ids: next });
  };

  const moveScene = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= episode.scenes.length) return;
    const copy = [...episode.scenes];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onChange({ ...episode, scenes: copy });
    setSelectedIdx(target);
  };

  const addScene = () => {
    const n = episode.scenes.length + 1;
    const newScene: EpisodeScene = {
      id: `s${String(n).padStart(2, '0')}-new`,
      type: 'big_stat',
      duration_sec: 5,
      chapter: active?.chapter || 'Analysis',
      export_short: false,
      voice_style: 'Crisp, measured engineering tone',
      sfx: 'whoosh',
      source_ids: episode.sources[0] ? [episode.sources[0].id] : [],
      narration: 'Replace with concise, evidence-backed narration for this scene.',
      data: {
        eyebrow: 'NEW BEAT',
        headline: 'KEY METRIC BREAKDOWN',
        stat_value: 42,
        stat_suffix: '%',
        stat_label: 'Metric label (cite verified source)',
        ring_percent: 42,
      },
    };
    const next = [...episode.scenes, newScene];
    onChange({ ...episode, scenes: next });
    setSelectedIdx(next.length - 1);
  };

  const removeScene = (idx: number) => {
    if (episode.scenes.length <= 1) return;
    const next = episode.scenes.filter((_, i) => i !== idx);
    onChange({ ...episode, scenes: next });
    setSelectedIdx(Math.max(0, idx - 1));
  };

  const addSource = () => {
    const sid = `s${episode.sources.length + 1}`;
    const item: SourceItem = {
      id: sid,
      label: 'Primary Source Title',
      publisher: 'Publisher',
      url: 'https://example.com/source',
      published_at: new Date().toISOString().slice(0, 10),
    };
    onChange({ ...episode, sources: [...episode.sources, item] });
  };

  const updateSource = (idx: number, patch: Partial<SourceItem>) => {
    const next = episode.sources.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChange({ ...episode, sources: next });
  };

  const removeSource = (idx: number) => {
    const removed = episode.sources[idx];
    const next = episode.sources.filter((_, i) => i !== idx);
    const nextScenes = episode.scenes.map((sc) => ({
      ...sc,
      source_ids: sc.source_ids.filter((id) => id !== removed.id),
    }));
    onChange({ ...episode, sources: next, scenes: nextScenes });
  };

  const handleImageUpload = (file: File | undefined, field: 'evidence' | 'hero') => {
    if (!file || !active) return;
    if (file.size > 3 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      if (field === 'evidence') {
        updateSceneData(safeIdx, { image_url: result });
      } else {
        updateScene(safeIdx, {
          hero_media: { url: result, kind: 'image', blend: 'screen', alt: file.name },
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const applyRawJson = () => {
    try {
      const parsed = JSON.parse(rawJson);
      if (!parsed || !Array.isArray(parsed.scenes)) {
        setJsonErr('JSON must be an episode object with a scenes[] array.');
        return;
      }
      setJsonErr(null);
      onChange(parsed as Episode);
      setRawMode(false);
    } catch (err) {
      setJsonErr((err as Error).message);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white tracking-tight">
            Episode Editor & Evidence
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Edit headlines, stats, narration, Shorts tags, voice direction, and attach real screenshots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg bg-[#0a101d] border border-white/10 px-2.5 py-1.5">
            <span className="text-xs text-slate-400 whitespace-nowrap">Backdrop</span>
            <select
              value={episode.backdrop_theme || 'auto'}
              onChange={(e) =>
                onChange({ ...episode, backdrop_theme: e.target.value as BackdropTheme })
              }
              className="bg-transparent text-xs font-medium text-white focus:outline-none"
              aria-label="Episode backdrop theme"
            >
              {BACKDROP_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#0a101d] text-white">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0a101d] border border-white/10">
            <button
              onClick={() => setRawMode(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                !rawMode ? 'bg-white text-[#04060b]' : 'text-slate-400 hover:text-white'
              }`}
            >
              Visual Editor
            </button>
            <button
              onClick={() => {
                setRawJson(JSON.stringify(episode, null, 2));
                setJsonErr(null);
                setRawMode(true);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                rawMode ? 'bg-white text-[#04060b]' : 'text-slate-400 hover:text-white'
              }`}
            >
              Raw JSON
            </button>
          </div>
        </div>
      </div>

      {rawMode ? (
        <div className="rounded-xl bg-[#0a101d] border border-white/10 p-5 flex flex-col gap-3">
          <textarea
            rows={22}
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            className="w-full rounded-lg bg-[#050811] border border-white/12 p-4 font-mono-num text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-white/35"
          />
          {jsonErr && <p className="text-xs text-rose-300">{jsonErr}</p>}
          <div className="flex justify-end">
            <button
              onClick={applyRawJson}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-white text-[#04060b] hover:opacity-90"
            >
              Apply JSON Changes
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Channel Identity & Monetization Safety Panel */}
          <section className="rounded-xl bg-[#0a101d] border border-white/10 p-4 md:p-5 flex flex-col gap-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">
                Channel Signature & Monetization Identity
              </h2>
              <span className="text-[11px] text-slate-400">
                Keeps every upload unmistakably yours & safe against template demonetization
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Video blueprint</label>
                <select
                  value={episode.style_blueprint || 'ai_grid_farzad'}
                  onChange={(e) =>
                    onChange({ ...episode, style_blueprint: e.target.value as StyleBlueprint })
                  }
                  className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
                >
                  {(Object.keys(STYLE_BLUEPRINT_LABELS) as StyleBlueprint[]).map((key) => (
                    <option key={key} value={key}>
                      {STYLE_BLUEPRINT_LABELS[key].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Voice strategy</label>
                <select
                  value={episode.voice_mode || 'hybrid_intro_outro'}
                  onChange={(e) =>
                    onChange({ ...episode, voice_mode: e.target.value as VoiceMode })
                  }
                  className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
                >
                  {(Object.keys(VOICE_MODE_LABELS) as VoiceMode[]).map((key) => (
                    <option key={key} value={key}>
                      {VOICE_MODE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Signature recurring test</label>
                <input
                  type="text"
                  maxLength={120}
                  value={episode.signature_test || ''}
                  onChange={(e) =>
                    onChange({ ...episode, signature_test: e.target.value || undefined })
                  }
                  placeholder="e.g. The Dollar-Per-Solved-Task Test"
                  className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Your Human POV / “My Honest Take” thesis
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={episode.creator_pov || ''}
                  onChange={(e) =>
                    onChange({ ...episode, creator_pov: e.target.value || undefined })
                  }
                  placeholder="Take a clear, defensible stance viewers remember..."
                  className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Pinned comment debate question (community loop)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={episode.community_prompt || ''}
                  onChange={(e) =>
                    onChange({ ...episode, community_prompt: e.target.value || undefined })
                  }
                  placeholder="Ask a specific question to feature top comments next video..."
                  className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
          </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Scene list sidebar */}
          <aside className="lg:col-span-4 rounded-xl bg-[#0a101d] border border-white/10 p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between pb-2 border-b border-white/10 mb-1">
              <span className="text-xs font-semibold text-slate-300">
                Scenes ({episode.scenes.length})
              </span>
              <button
                onClick={addScene}
                className="text-xs font-medium text-white flex items-center gap-1 hover:opacity-80"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
            <div className="flex flex-col gap-1.5 max-h-[540px] overflow-y-auto pr-1">
              {episode.scenes.map((sc, idx) => (
                <button
                  key={sc.id}
                  onClick={() => setSelectedIdx(idx)}
                  className={`w-full text-left rounded-lg px-3 py-2.5 border transition-colors ${
                    idx === safeIdx
                      ? 'bg-white/10 border-white/35 text-white'
                      : 'bg-[#060a12] border-white/5 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono-num text-slate-400">
                      {String(idx + 1).padStart(2, '0')} · {sc.duration_sec}s
                    </span>
                    <span className="font-mono-num text-[11px] text-slate-400">
                      {SCENE_TYPE_LABELS[sc.type]}
                      {sc.export_short ? ' · 9:16' : ''}
                    </span>
                  </div>
                  <div className="text-xs font-medium mt-1 truncate">{sc.data.headline}</div>
                </button>
              ))}
            </div>
          </aside>

          {/* Active scene form */}
          {active && (
            <div className="lg:col-span-8 flex flex-col gap-5">
              <div className="rounded-xl bg-[#0a101d] border border-white/10 p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div className="text-sm font-semibold text-white">
                    Scene {safeIdx + 1}: <span className="font-mono-num text-slate-300">{active.id}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => moveScene(safeIdx, -1)}
                      disabled={safeIdx === 0}
                      className="w-8 h-8 rounded-md border border-white/12 flex items-center justify-center text-slate-300 hover:text-white disabled:opacity-35"
                      aria-label="Move scene up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => moveScene(safeIdx, 1)}
                      disabled={safeIdx === episode.scenes.length - 1}
                      className="w-8 h-8 rounded-md border border-white/12 flex items-center justify-center text-slate-300 hover:text-white disabled:opacity-35"
                      aria-label="Move scene down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => removeScene(safeIdx)}
                      disabled={episode.scenes.length <= 1}
                      className="w-8 h-8 rounded-md border border-rose-500/30 flex items-center justify-center text-rose-300 hover:bg-rose-500/10 disabled:opacity-35"
                      aria-label="Delete scene"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-400 mb-1">Scene template</label>
                    <select
                      value={active.type}
                      onChange={(e) => updateScene(safeIdx, { type: e.target.value as SceneType })}
                      className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm text-white"
                    >
                      {SCENE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {SCENE_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Duration (sec)</label>
                    <input
                      type="number"
                      min={1.5}
                      max={45}
                      step={0.1}
                      value={active.duration_sec}
                      onChange={(e) =>
                        updateScene(safeIdx, { duration_sec: Math.max(1.5, parseFloat(e.target.value) || 4) })
                      }
                      className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Cut SFX</label>
                    <select
                      value={active.sfx || 'none'}
                      onChange={(e) => updateScene(safeIdx, { sfx: e.target.value as SfxCue })}
                      className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm text-white"
                    >
                      {SFX_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Eyebrow label</label>
                    <input
                      type="text"
                      value={active.data.eyebrow || ''}
                      onChange={(e) => updateSceneData(safeIdx, { eyebrow: e.target.value })}
                      className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Chapter name</label>
                    <input
                      type="text"
                      value={active.chapter || ''}
                      onChange={(e) => updateScene(safeIdx, { chapter: e.target.value })}
                      className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Headline</label>
                  <input
                    type="text"
                    value={active.data.headline}
                    onChange={(e) => updateSceneData(safeIdx, { headline: e.target.value })}
                    className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Subline / supporting text</label>
                  <input
                    type="text"
                    value={active.data.subline || ''}
                    onChange={(e) => updateSceneData(safeIdx, { subline: e.target.value })}
                    className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Narration script</label>
                  <textarea
                    rows={3}
                    value={active.narration}
                    onChange={(e) => updateScene(safeIdx, { narration: e.target.value })}
                    className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm text-white leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Voice style (Gemini Fenrir direction)
                    </label>
                    <input
                      type="text"
                      value={active.voice_style || ''}
                      onChange={(e) => updateScene(safeIdx, { voice_style: e.target.value })}
                      className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Honest caveat / catch (optional)
                    </label>
                    <input
                      type="text"
                      value={active.data.caveat || ''}
                      onChange={(e) => updateSceneData(safeIdx, { caveat: e.target.value })}
                      placeholder="Show the trade-off..."
                      className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                {active.type === 'big_stat' && (
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Stat number</label>
                      <input
                        type="number"
                        value={active.data.stat_value ?? 0}
                        onChange={(e) =>
                          updateSceneData(safeIdx, { stat_value: parseFloat(e.target.value) || 0 })
                        }
                        className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Suffix</label>
                      <input
                        type="text"
                        value={active.data.stat_suffix || ''}
                        onChange={(e) => updateSceneData(safeIdx, { stat_suffix: e.target.value })}
                        className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Ring % (0-100)</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={active.data.ring_percent ?? 0}
                        onChange={(e) =>
                          updateSceneData(safeIdx, { ring_percent: parseFloat(e.target.value) || 0 })
                        }
                        className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-sm font-mono-num text-white"
                      />
                    </div>
                  </div>
                )}

                {/* Evidence Screenshot & Blender Hero Media Slot */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Evidence screenshot URL (for evidence_pan)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={active.data.image_url || ''}
                        onChange={(e) => updateSceneData(safeIdx, { image_url: e.target.value })}
                        placeholder="https://... or upload"
                        className="flex-1 min-w-0 rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
                      />
                      <label className="px-3 py-2 rounded-lg border border-white/15 text-xs text-slate-200 hover:bg-white/5 cursor-pointer flex items-center gap-1 shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleImageUpload(e.target.files?.[0], 'evidence')}
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Hero backdrop media URL (WebM / Image)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={active.hero_media?.url || ''}
                        onChange={(e) =>
                          updateScene(safeIdx, {
                            hero_media: e.target.value
                              ? {
                                  url: e.target.value,
                                  kind: e.target.value.endsWith('.webm') ? 'video' : 'image',
                                  blend: 'screen',
                                }
                              : undefined,
                          })
                        }
                        placeholder="https://... (.webm / .png)"
                        className="flex-1 min-w-0 rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
                      />
                      <label className="px-3 py-2 rounded-lg border border-white/15 text-xs text-slate-200 hover:bg-white/5 cursor-pointer flex items-center gap-1 shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleImageUpload(e.target.files?.[0], 'hero')}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* 3D CAD Viewport, Per-Scene Backdrop & Auto B-Roll Query */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      3D CAD Viewport (dedicated non-overlapping bay)
                    </label>
                    <select
                      value={active.model_3d || 'none'}
                      onChange={(e) => {
                        const val = e.target.value as Model3DType;
                        updateScene(safeIdx, { model_3d: val === 'none' ? undefined : val });
                      }}
                      className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
                    >
                      {MODEL_3D_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Scene backdrop override
                    </label>
                    <select
                      value={active.backdrop_theme || ''}
                      onChange={(e) => {
                        const val = e.target.value as BackdropTheme | '';
                        updateScene(safeIdx, { backdrop_theme: val === '' ? undefined : val });
                      }}
                      className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
                    >
                      <option value="">Inherit episode setting</option>
                      {BACKDROP_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-400 mb-1">
                      Auto B-roll search query (Pixabay / Pexels / Wikimedia / Openverse)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={active.broll_query || ''}
                      onChange={(e) =>
                        updateScene(safeIdx, { broll_query: e.target.value || undefined })
                      }
                      placeholder="e.g. solar panel sunrise, coffee pour, stock chart"
                      className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">B-roll media type</label>
                    <select
                      value={active.media_kind || 'auto'}
                      onChange={(e) =>
                        updateScene(safeIdx, { media_kind: e.target.value as SceneMediaKind })
                      }
                      className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
                    >
                      <option value="auto">Auto</option>
                      <option value="photo">Photo</option>
                      <option value="video">Video loop</option>
                    </select>
                  </div>
                </div>

                {/* Real Footage Clip (Transformative / Fair Use Commentary) */}
                <div className="pt-3 border-t border-white/10 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(active.footage_clip)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            updateScene(safeIdx, {
                              footage_clip: {
                                source_file: '',
                                start_sec: 0,
                                end_sec: 3.0,
                                display_mode: 'spotlight_card',
                                muted: true,
                                crop_focus: 'auto_track',
                                cut_at_pct: 22,
                                source_label: '',
                                callout_label: '',
                                license_note: 'Official press kit',
                              },
                            });
                          } else {
                            updateScene(safeIdx, { footage_clip: undefined });
                          }
                        }}
                        className="rounded border-white/20"
                      />
                      Attach Real Footage Clip (replaces 3D bay with muted, transformative excerpt)
                    </label>
                    {active.footage_clip && (() => {
                      const len = Math.max(
                        0,
                        Number(active.footage_clip.end_sec || 0) - Number(active.footage_clip.start_sec || 0)
                      );
                      const isSafe = len > 0 && len <= 4.0;
                      return (
                        <span
                          className={`text-[11px] font-mono-num ${
                            isSafe ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          {len.toFixed(1)}s {isSafe ? '· safe slice' : '· trim <= 4.0s'}
                        </span>
                      );
                    })()}
                  </div>

                  {active.footage_clip && (
                    <div className="rounded-lg bg-[#050811] border border-white/10 p-3 flex flex-col gap-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] text-slate-400 mb-1">
                            Source video filename or HTTPS URL
                          </label>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={active.footage_clip.source_file}
                              onChange={(e) =>
                                updateScene(safeIdx, {
                                  footage_clip: {
                                    ...(active.footage_clip as FootageClip),
                                    source_file: e.target.value,
                                  },
                                })
                              }
                              placeholder="optimus-demo.mp4 (in assets/sources/) or https://..."
                              className="flex-1 min-w-0 rounded-md bg-[#0a101d] border border-white/12 px-2.5 py-1.5 text-xs text-white"
                            />
                            <label
                              className="px-3 py-1.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-[11px] font-semibold text-emerald-200 cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                              title="Upload MP4/MOV/WebM directly into this episode workspace"
                            >
                              {clipUploading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                              {clipUploading ? 'Uploading...' : 'Upload MP4'}
                              <input
                                type="file"
                                accept="video/mp4,video/webm,video/quicktime"
                                className="hidden"
                                disabled={clipUploading}
                                onChange={(e) => handleVideoFileUpload(e.target.files?.[0])}
                              />
                            </label>
                          </div>
                          {clipUploadStatus && (
                            <div className="mt-1.5 flex flex-col gap-1.5">
                              <p
                                className={`text-[11px] font-mono-num ${
                                  clipUploadStatus.startsWith('Error:') ? 'text-rose-300' : 'text-emerald-300'
                                }`}
                              >
                                {clipUploadStatus}
                              </p>
                              {isStaticUpload && (
                                <div className="flex flex-wrap gap-2">
                                  <a
                                    href={`https://github.com/yuriabida3-wq/gaara/upload/main/episodes/${encodeURIComponent(episode.id)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] text-white inline-flex items-center gap-1"
                                  >
                                    Upload ≤25MB MP4 to GitHub
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                  <a
                                    href="https://github.com/yuriabida3-wq/gaara/actions/workflows/render-episode.yml"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[11px] text-emerald-200 inline-flex items-center gap-1"
                                  >
                                    Or paste &gt;25MB link in Render Workflow
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                </div>
                              )}
                            </div>
                          )}
                          {workspaceClips.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <span className="text-[10px] text-slate-400">Saved in workspace:</span>
                              {workspaceClips.map((wc) => (
                                <button
                                  key={wc.name}
                                  type="button"
                                  onClick={() =>
                                    updateScene(safeIdx, {
                                      footage_clip: {
                                        ...(active.footage_clip as FootageClip),
                                        source_file: wc.previewUrl,
                                        source_label: `${wc.name.replace(/\.[^.]+$/, '')} (Workspace Clip)`,
                                      },
                                    })
                                  }
                                  className={`px-2 py-0.5 rounded text-[10px] font-mono-num border ${
                                    active.footage_clip?.source_file === wc.previewUrl
                                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                                      : 'border-white/12 bg-[#0a101d] text-slate-300 hover:border-white/30'
                                  }`}
                                >
                                  {wc.name}
                                </button>
                              ))}
                            </div>
                          )}
                          {/youtube\.com|youtu\.be/i.test(active.footage_clip.source_file) && (
                            <p className="text-[11px] text-amber-300 mt-1 leading-snug">
                              YouTube page links can’t be scraped automatically. Tap Upload MP4 above with the clip from your phone, or pick a free clip below.
                            </p>
                          )}
                        </div>

                        {/* Quick Built-in Free Footage Finder (Pixabay Video / Pexels / NASA / Wikimedia) */}
                        <div className="sm:col-span-4 rounded-md bg-[#0a101d] border border-white/10 p-2.5 flex flex-col gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              value={clipQuery}
                              onChange={(e) => setClipQuery(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleClipSearch();
                                }
                              }}
                              placeholder={
                                active.broll_query || 'Search free clips (e.g. humanoid robot, rocket launch, server room)'
                              }
                              className="flex-1 min-w-[180px] rounded-md bg-[#050811] border border-white/12 px-2.5 py-1.5 text-xs text-white"
                            />
                            <button
                              type="button"
                              onClick={handleClipSearch}
                              disabled={clipSearching}
                              className="px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                            >
                              {clipSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                              Find Free Clips
                            </button>
                          </div>
                          {clipSearchErr && <div className="text-[11px] text-rose-300">{clipSearchErr}</div>}
                          {clipResults.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pt-1">
                              {clipResults.map((hit, hi) => (
                                <div
                                  key={`${hit.url}-${hi}`}
                                  className="rounded-md bg-[#050811] border border-white/10 p-2 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="text-[11px] font-medium text-white truncate">{hit.title}</div>
                                    <div className="text-[10px] font-mono-num text-slate-400 truncate">
                                      {hit.source} · {Math.round(hit.duration)}s
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateScene(safeIdx, {
                                        footage_clip: {
                                          ...(active.footage_clip as FootageClip),
                                          source_file: hit.url,
                                          start_sec: 0,
                                          end_sec: Math.min(3.2, Math.max(1.8, hit.duration || 3.0)),
                                          source_label: `${hit.source} — ${hit.author}`,
                                          license_note: hit.license,
                                        },
                                      })
                                    }
                                    className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[11px] font-medium text-emerald-200 shrink-0"
                                  >
                                    Use Clip
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">Start (sec)</label>
                          <input
                            type="number"
                            min={0}
                            step={0.1}
                            value={active.footage_clip.start_sec}
                            onChange={(e) =>
                              updateScene(safeIdx, {
                                footage_clip: {
                                  ...(active.footage_clip as FootageClip),
                                  start_sec: Math.max(0, parseFloat(e.target.value) || 0),
                                },
                              })
                            }
                            className="w-full rounded-md bg-[#0a101d] border border-white/12 px-2.5 py-1.5 text-xs font-mono-num text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">End (sec)</label>
                          <input
                            type="number"
                            min={0.5}
                            step={0.1}
                            value={active.footage_clip.end_sec}
                            onChange={(e) =>
                              updateScene(safeIdx, {
                                footage_clip: {
                                  ...(active.footage_clip as FootageClip),
                                  end_sec: Math.max(0.5, parseFloat(e.target.value) || 3),
                                },
                              })
                            }
                            className="w-full rounded-md bg-[#0a101d] border border-white/12 px-2.5 py-1.5 text-xs font-mono-num text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">Display mode</label>
                          <select
                            value={active.footage_clip.display_mode || 'spotlight_card'}
                            onChange={(e) =>
                              updateScene(safeIdx, {
                                footage_clip: {
                                  ...(active.footage_clip as FootageClip),
                                  display_mode: e.target.value as FootageDisplayMode,
                                },
                              })
                            }
                            className="w-full rounded-md bg-[#0a101d] border border-white/12 px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="spotlight_card">Spotlight Card (safest)</option>
                            <option value="split_compare">Split Compare vs Data</option>
                            <option value="punch_cutaway">Punch Cutaway (keyword)</option>
                            <option value="backdrop_scrim">Backdrop Scrim (PD/stock)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">9:16 crop focus</label>
                          <select
                            value={active.footage_clip.crop_focus || 'auto_track'}
                            onChange={(e) =>
                              updateScene(safeIdx, {
                                footage_clip: {
                                  ...(active.footage_clip as FootageClip),
                                  crop_focus: e.target.value as FootageCropFocus,
                                },
                              })
                            }
                            className="w-full rounded-md bg-[#0a101d] border border-white/12 px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="auto_track">Auto-track subject</option>
                            <option value="center">Center</option>
                            <option value="left">Left</option>
                            <option value="right">Right</option>
                            <option value="top">Top</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">License note</label>
                          <select
                            value={active.footage_clip.license_note || 'Official press kit'}
                            onChange={(e) =>
                              updateScene(safeIdx, {
                                footage_clip: {
                                  ...(active.footage_clip as FootageClip),
                                  license_note: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-md bg-[#0a101d] border border-white/12 px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="Official press kit">Official press kit</option>
                            <option value="Fair use commentary">Fair use commentary</option>
                            <option value="Own screen recording">Own screen recording</option>
                            <option value="Public domain / NASA">Public domain / NASA</option>
                            <option value="Creative Commons (CC-BY)">Creative Commons (CC-BY)</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">
                            On-screen source badge
                          </label>
                          <input
                            type="text"
                            maxLength={120}
                            value={active.footage_clip.source_label || ''}
                            onChange={(e) =>
                              updateScene(safeIdx, {
                                footage_clip: {
                                  ...(active.footage_clip as FootageClip),
                                  source_label: e.target.value,
                                },
                              })
                            }
                            placeholder="e.g. Tesla Official Press Kit"
                            className="w-full rounded-md bg-[#0a101d] border border-white/12 px-2.5 py-1.5 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">
                            Callout label (optional overlay pin)
                          </label>
                          <input
                            type="text"
                            maxLength={80}
                            value={active.footage_clip.callout_label || ''}
                            onChange={(e) =>
                              updateScene(safeIdx, {
                                footage_clip: {
                                  ...(active.footage_clip as FootageClip),
                                  callout_label: e.target.value,
                                },
                              })
                            }
                            placeholder="e.g. 22-DoF Hand Actuator"
                            className="w-full rounded-md bg-[#0a101d] border border-white/12 px-2.5 py-1.5 text-xs text-white"
                          />
                        </div>
                      </div>

                      <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={active.footage_clip.muted !== false}
                          onChange={(e) =>
                            updateScene(safeIdx, {
                              footage_clip: {
                                ...(active.footage_clip as FootageClip),
                                muted: e.target.checked,
                              },
                            })
                          }
                          className="rounded border-white/20"
                        />
                        Mute source audio (strongly recommended — strips Content ID audio matches)
                      </label>
                    </div>
                  )}
                </div>

                {/* Shorts flag + Source citations */}
                <div className="flex flex-col gap-3 pt-2 border-t border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(active.export_short)}
                        onChange={(e) => updateScene(safeIdx, { export_short: e.target.checked })}
                        className="rounded border-white/20"
                      />
                      Tag scene for auto 9:16 Short extraction
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-400">Sources:</span>
                      {episode.sources.map((src) => {
                        const checked = active.source_ids.includes(src.id);
                        return (
                          <button
                            key={src.id}
                            type="button"
                            onClick={() => toggleSourceOnScene(safeIdx, src.id)}
                            className={`px-2.5 py-1 rounded-md text-xs font-mono-num border transition-colors ${
                              checked
                                ? 'bg-white/15 border-white/40 text-white'
                                : 'bg-[#050811] border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            {src.id}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {active.export_short && (
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Short hook banner (shown for first 2 seconds on 9:16 Short)
                      </label>
                      <input
                        type="text"
                        maxLength={90}
                        value={active.short_hook || ''}
                        onChange={(e) => updateScene(safeIdx, { short_hook: e.target.value })}
                        placeholder="e.g. Watch the benchmark flip at batch 64"
                        className="w-full rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Sources Manager */}
              <div className="rounded-xl bg-[#0a101d] border border-white/10 p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">Verified Sources Registry</h2>
                  <button
                    onClick={addSource}
                    className="text-xs font-medium text-white flex items-center gap-1 hover:opacity-80"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Source
                  </button>
                </div>
                <div className="flex flex-col gap-2.5">
                  {episode.sources.map((src, idx) => (
                    <div
                      key={`${src.id}-${idx}`}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={src.id}
                        onChange={(e) => updateSource(idx, { id: e.target.value })}
                        className="sm:col-span-2 rounded-lg bg-[#050811] border border-white/12 px-2.5 py-1.5 text-xs font-mono-num text-white"
                        placeholder="id"
                      />
                      <input
                        type="text"
                        value={src.publisher}
                        onChange={(e) => updateSource(idx, { publisher: e.target.value })}
                        className="sm:col-span-3 rounded-lg bg-[#050811] border border-white/12 px-2.5 py-1.5 text-xs text-white"
                        placeholder="Publisher"
                      />
                      <input
                        type="text"
                        value={src.label}
                        onChange={(e) => updateSource(idx, { label: e.target.value })}
                        className="sm:col-span-3 rounded-lg bg-[#050811] border border-white/12 px-2.5 py-1.5 text-xs text-white"
                        placeholder="Article / Brief title"
                      />
                      <input
                        type="url"
                        value={src.url}
                        onChange={(e) => updateSource(idx, { url: e.target.value })}
                        className="sm:col-span-3 rounded-lg bg-[#050811] border border-white/12 px-2.5 py-1.5 text-xs text-white"
                        placeholder="https://..."
                      />
                      <button
                        onClick={() => removeSource(idx)}
                        className="sm:col-span-1 h-8 rounded-lg border border-rose-500/25 flex items-center justify-center text-rose-300 hover:bg-rose-500/10"
                        aria-label="Remove source"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
        </div>
      )}
    </div>
  );
};
