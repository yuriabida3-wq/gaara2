import { useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { Search, Upload, Trash2, Lock, Check } from 'lucide-react';
import type { Episode, EpisodeScene, LibraryAsset, MapRegionPreset } from '../../types/episode.ts';
import {
  ANNOTATION_STAMPS,
  CHART_TEMPLATES,
  ICON_CATALOG,
  ICON_CATEGORY_LABELS,
  MAP_PRESETS,
  type IconCategory,
} from '../../lib/catalog.ts';
import { getStylePack } from '../../lib/styles.ts';
import { MapVisual } from '../hybrid/MapVisual.tsx';

type LibTab = 'icons' | 'maps' | 'charts' | 'sketches' | 'stock' | 'uploads';

interface StockResult {
  url: string;
  thumbnail: string;
  source: string;
  author: string;
  title: string;
  duration?: number;
  license?: string;
}

interface LibraryViewProps {
  episode: Episode;
  selectedSceneIndex: number;
  libraryAssets: LibraryAsset[];
  onRefreshLibrary: () => void;
  onUpdateScene: (idx: number, patch: Partial<EpisodeScene>) => void;
  onBackToTimeline: () => void;
}

export function LibraryView({
  episode,
  selectedSceneIndex,
  libraryAssets,
  onRefreshLibrary,
  onUpdateScene,
  onBackToTimeline,
}: LibraryViewProps) {
  const [tab, setTab] = useState<LibTab>('icons');
  const [iconQuery, setIconQuery] = useState('');
  const [iconCat, setIconCat] = useState<IconCategory | 'all'>('all');
  const [stockQuery, setStockQuery] = useState(
    episode.scenes[selectedSceneIndex]?.broll_query || episode.topic || 'Nairobi skyline'
  );
  const [stockLoading, setStockLoading] = useState(false);
  const [stockResults, setStockResults] = useState<StockResult[]>([]);
  const [uploadTags, setUploadTags] = useState('');
  const [feedback, setFeedback] = useState('');

  const stylePack = getStylePack(episode.style_pack);
  const targetScene = episode.scenes[selectedSceneIndex] || episode.scenes[0];

  const notify = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 2600);
  };

  const filteredIcons = useMemo(() => {
    const q = iconQuery.toLowerCase().trim();
    return ICON_CATALOG.filter((ic) => {
      if (iconCat !== 'all' && ic.category !== iconCat) return false;
      if (!q) return true;
      return (
        ic.label.toLowerCase().includes(q) ||
        ic.alias.toLowerCase().includes(q) ||
        ic.tags.some((t) => t.includes(q))
      );
    });
  }, [iconQuery, iconCat]);

  const handleInsertIcon = (alias: string, label: string) => {
    if (!targetScene) return;
    const layers = [...(targetScene.layers || [])];
    layers.push({
      id: `icon_${Date.now().toString(36)}`,
      kind: 'icon',
      icon: alias,
      text: label,
      position: 'top_right',
    });
    onUpdateScene(selectedSceneIndex, { layers });
    notify(`Added icon "${label}" to beat "${targetScene.id}".`);
  };

  const handleInsertMap = (region: MapRegionPreset) => {
    const preset = MAP_PRESETS[region];
    onUpdateScene(selectedSceneIndex, {
      type: 'evidence_pan',
      map_spec: {
        region,
        title: `${preset.label} Focus`,
        highlight_countries: preset.defaultCountries,
        pins: preset.suggestedPins.slice(0, 4).map((p) => ({ ...p, pulse: true })),
      },
    });
    notify(`Added ${preset.label} map to beat "${targetScene.id}".`);
  };

  const handleInsertChart = (kind: (typeof CHART_TEMPLATES)[number]['kind']) => {
    onUpdateScene(selectedSceneIndex, {
      type: kind === 'vs' ? 'vs_battle' : kind === 'counter' ? 'big_stat' : 'bench_race',
      chart_spec:
        kind === 'seat'
          ? {
              kind: 'seat',
              title: 'Illustrative Seat Split',
              total_seats: 349,
              majority_mark: 175,
              items: [
                { label: 'Coalition A', value: 164, highlight: true },
                { label: 'Coalition B', value: 137 },
                { label: 'Independents', value: 48 },
              ],
            }
          : kind === 'vs'
          ? {
              kind: 'vs',
              title: 'Side-by-Side Comparison',
              items: [
                { label: 'Option A', value: 65, max_value: 100, unit: 'K' },
                { label: 'Option B', value: 25, max_value: 100, unit: 'K', highlight: true },
              ],
            }
          : kind === 'counter'
          ? {
              kind: 'counter',
              title: 'Headline Metric',
              prefix: '$',
              suffix: 'M',
              items: [{ label: 'Total', value: 420, highlight: true }],
            }
          : {
              kind,
              title: `${kind.toUpperCase()} Breakdown`,
              items: [
                { label: 'Item A', value: 78, max_value: 100, highlight: true },
                { label: 'Item B', value: 52, max_value: 100 },
                { label: 'Item C', value: 34, max_value: 100 },
              ],
            },
    });
    notify(`Inserted ${kind} chart into beat "${targetScene.id}".`);
  };

  const handleInsertSketch = (shape: (typeof ANNOTATION_STAMPS)[number]['shape'], label: string) => {
    const existing = targetScene.annotations || [];
    onUpdateScene(selectedSceneIndex, {
      annotations: [
        ...existing,
        { id: `ann_${Date.now().toString(36)}`, shape, x: 50, y: 50, w: 32, h: 20, label },
      ],
    });
    notify(`Added "${label}" mark to beat "${targetScene.id}".`);
  };

  const handleStockSearch = async () => {
    const q = stockQuery.trim();
    if (!q) return;
    setStockLoading(true);
    try {
      const resp = await fetch('/api/footage-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = await resp.json();
      setStockResults(Array.isArray(data.clips) ? data.clips : []);
      if (!data.clips?.length) notify(`No matches for "${q}" — try simpler physical nouns.`);
    } catch {
      notify('Stock search unavailable right now.');
    } finally {
      setStockLoading(false);
    }
  };

  const handleLockStock = (clip: StockResult) => {
    onUpdateScene(selectedSceneIndex, {
      broll_query: stockQuery,
      locked_media: {
        url: clip.url,
        kind: 'video',
        source: clip.source.toLowerCase().includes('pexels')
          ? 'pexels'
          : clip.source.toLowerCase().includes('pixabay')
          ? 'pixabay'
          : clip.source.toLowerCase().includes('nasa')
          ? 'nasa'
          : 'wikimedia',
        label: clip.title,
        license: clip.license,
        query: stockQuery,
        locked: true,
      },
      background: { kind: 'clip', url: clip.url, query: stockQuery, scrim: 0.56 },
    });
    notify(`Locked clip to beat "${targetScene.id}". Saved in episode!`);
  };

  const handleUploadFile = async (file: File) => {
    try {
      const resp = await fetch(
        `/api/library/upload?filename=${encodeURIComponent(file.name)}&tags=${encodeURIComponent(uploadTags || file.name)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file,
        }
      );
      if (resp.ok) {
        onRefreshLibrary();
        notify(`Uploaded "${file.name}" to your library.`);
        setUploadTags('');
      } else {
        notify('Upload failed — check file type/size.');
      }
    } catch {
      notify('Upload failed.');
    }
  };

  const handleDeleteAsset = async (id: string) => {
    await fetch(`/api/library/${encodeURIComponent(id)}`, { method: 'DELETE' });
    onRefreshLibrary();
  };

  const handleLockUpload = (asset: LibraryAsset) => {
    onUpdateScene(selectedSceneIndex, {
      locked_media: {
        url: asset.url,
        kind: asset.kind === 'video' ? 'video' : 'image',
        source: 'library',
        label: asset.name,
        asset_id: asset.id,
        locked: true,
      },
      background: {
        kind: asset.kind === 'video' ? 'clip' : 'photo',
        url: asset.url,
        asset_id: asset.id,
        scrim: 0.54,
      },
    });
    notify(`Locked "${asset.name}" to beat "${targetScene.id}".`);
  };

  const tabs: Array<{ id: LibTab; label: string }> = [
    { id: 'icons', label: 'Icons & Flags' },
    { id: 'maps', label: 'Vector Maps' },
    { id: 'charts', label: 'Charts & Seats' },
    { id: 'sketches', label: 'Hand Drawings' },
    { id: 'stock', label: 'Free Stock Search' },
    { id: 'uploads', label: `My Uploads (${libraryAssets.length})` },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-5 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#F1F5F9]">Asset & Visual Toolbox</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Inserting directly into beat <span className="font-mono-num text-[#F59E0B]">{targetScene?.id}</span> — zero uploads needed for built-in packs.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToTimeline}
          className="h-9 px-4 rounded-lg bg-[#121722] hover:bg-[#1E293B] border border-[#2E3A52] text-xs font-semibold text-[#F1F5F9] cursor-pointer"
        >
          Back to Timeline
        </button>
      </div>

      {feedback && (
        <div className="px-4 py-2 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-200 flex items-center gap-2">
          <Check className="w-3.5 h-3.5" />
          {feedback}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1 border-b border-[#1F2737]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              tab === t.id
                ? 'border-[#F59E0B] text-[#F1F5F9]'
                : 'border-transparent text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ICONS TAB */}
      {tab === 'icons' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5" />
              <input
                type="text"
                value={iconQuery}
                onChange={(e) => setIconQuery(e.target.value)}
                placeholder="Search Kenya, ballot, rocket, Tesla, tax, brain..."
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#121722] border border-[#1F2737] text-xs text-[#F1F5F9]"
              />
            </div>
            <select
              value={iconCat}
              onChange={(e) => setIconCat(e.target.value as IconCategory | 'all')}
              className="h-9 px-3 rounded-lg bg-[#121722] border border-[#1F2737] text-xs text-[#F1F5F9]"
            >
              <option value="all">All Categories</option>
              {(Object.keys(ICON_CATEGORY_LABELS) as IconCategory[]).map((k) => (
                <option key={k} value={k}>{ICON_CATEGORY_LABELS[k]}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
            {filteredIcons.map((ic) => (
              <button
                key={ic.id}
                type="button"
                onClick={() => handleInsertIcon(ic.alias, ic.label)}
                className="bg-[#121722] hover:bg-[#181F2E] border border-[#1F2737] hover:border-[#F59E0B] rounded-xl p-3 flex flex-col items-center gap-2 transition-colors cursor-pointer"
              >
                <Icon icon={ic.id} width={28} height={28} style={{ color: '#F1F5F9' }} />
                <div className="text-[11px] font-medium text-[#CBD5E1] text-center leading-tight line-clamp-2">
                  {ic.label}
                </div>
                <div className="text-[10px] font-mono-num text-[#64748B]">{ic.alias}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* MAPS TAB */}
      {tab === 'maps' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(Object.keys(MAP_PRESETS) as MapRegionPreset[]).map((key) => {
            const mp = MAP_PRESETS[key];
            return (
              <div key={key} className="bg-[#121722] border border-[#1F2737] rounded-xl p-3 space-y-2.5 flex flex-col">
                <div className="h-[140px]">
                  <MapVisual
                    spec={{ region: key, highlight_countries: mp.defaultCountries, pins: mp.suggestedPins.slice(0, 2) }}
                    stylePack={stylePack}
                    progress={1}
                    compact
                  />
                </div>
                <div>
                  <div className="font-display text-sm font-bold text-[#F1F5F9]">{mp.label}</div>
                  <div className="text-xs text-[#94A3B8]">{mp.desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleInsertMap(key)}
                  className="mt-auto h-8 rounded-lg bg-[#1E293B] hover:bg-[#F59E0B] hover:text-[#0B0E14] text-xs font-semibold text-[#F1F5F9] transition-colors cursor-pointer"
                >
                  Insert into Beat
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* CHARTS TAB */}
      {tab === 'charts' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CHART_TEMPLATES.map((ct) => (
            <div key={ct.kind} className="bg-[#121722] border border-[#1F2737] rounded-xl p-4 flex flex-col gap-2">
              <div className="text-[11px] font-mono-num uppercase text-[#F59E0B]">chart.{ct.kind}</div>
              <div className="font-display text-base font-bold text-[#F1F5F9]">{ct.label}</div>
              <p className="text-xs text-[#94A3B8] flex-1">{ct.desc}</p>
              <div className="text-[11px] text-[#64748B]">Best for: {ct.bestFor}</div>
              <button
                type="button"
                onClick={() => handleInsertChart(ct.kind)}
                className="mt-2 h-8 rounded-lg bg-[#1E293B] hover:bg-[#F59E0B] hover:text-[#0B0E14] text-xs font-semibold text-[#F1F5F9] transition-colors cursor-pointer"
              >
                Insert into Beat
              </button>
            </div>
          ))}
        </div>
      )}

      {/* SKETCHES TAB */}
      {tab === 'sketches' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {ANNOTATION_STAMPS.map((st) => (
            <div key={st.shape} className="bg-[#121722] border border-[#1F2737] rounded-xl p-4 flex flex-col gap-2">
              <div className="text-[11px] font-mono-num uppercase text-teal-400">DRAW: {st.shape}</div>
              <div className="font-display text-base font-bold text-[#F1F5F9]">{st.label}</div>
              <p className="text-xs text-[#94A3B8] flex-1">{st.desc}</p>
              <button
                type="button"
                onClick={() => handleInsertSketch(st.shape, st.label)}
                className="mt-2 h-8 rounded-lg bg-[#1E293B] hover:bg-teal-400 hover:text-[#0B0E14] text-xs font-semibold text-[#F1F5F9] transition-colors cursor-pointer"
              >
                Add Drawing Mark
              </button>
            </div>
          ))}
        </div>
      )}

      {/* FREE STOCK SEARCH TAB */}
      {tab === 'stock' && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={stockQuery}
              onChange={(e) => setStockQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleStockSearch()}
              placeholder="Physical nouns: rocket launch pad, Nairobi skyline, electric car factory..."
              className="flex-1 h-10 px-3 rounded-lg bg-[#121722] border border-[#1F2737] text-sm text-[#F1F5F9]"
            />
            <button
              type="button"
              onClick={handleStockSearch}
              disabled={stockLoading}
              className="h-10 px-5 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0E14] font-semibold text-sm cursor-pointer disabled:opacity-60"
            >
              {stockLoading ? 'Searching...' : 'Search Free Clips'}
            </button>
          </div>
          {stockResults.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {stockResults.map((clip) => (
                <div key={clip.url} className="bg-[#121722] border border-[#1F2737] rounded-xl overflow-hidden flex flex-col">
                  <div className="aspect-video bg-[#0B0E14] relative">
                    {clip.thumbnail ? (
                      <img src={clip.thumbnail} alt={clip.title} className="w-full h-full object-cover" />
                    ) : (
                      <video src={clip.url} muted playsInline className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div className="p-3 flex-1 flex flex-col gap-1.5">
                    <div className="text-xs font-semibold text-[#F1F5F9] line-clamp-1">{clip.title}</div>
                    <div className="text-[11px] text-[#94A3B8]">{clip.source} · {clip.author}</div>
                    <button
                      type="button"
                      onClick={() => handleLockStock(clip)}
                      className="mt-auto h-8 rounded bg-[#1E293B] hover:bg-[#F59E0B] hover:text-[#0B0E14] text-xs font-semibold text-[#F1F5F9] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Lock className="w-3 h-3" />
                      Lock to Beat "{targetScene.id}"
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#94A3B8]">
              Search concrete physical scenes (Wikimedia, NASA space-only, plus Pexels/Pixabay when configured). Locking a clip saves its exact URL into your episode so preview and final MP4 match.
            </p>
          )}
        </div>
      )}

      {/* MY UPLOADS TAB */}
      {tab === 'uploads' && (
        <div className="space-y-4">
          <div className="bg-[#121722] border border-[#1F2737] rounded-xl p-4 flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={uploadTags}
              onChange={(e) => setUploadTags(e.target.value)}
              placeholder="Optional tags (e.g. kenya, logo, intro)"
              className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-[#0B0E14] border border-[#1F2737] text-xs text-[#F1F5F9]"
            />
            <label className="h-9 px-4 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0E14] font-semibold text-xs flex items-center gap-2 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Upload Clip / Image / Audio
              <input
                type="file"
                accept="image/*,video/*,audio/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadFile(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {libraryAssets.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">
              Optional: upload your own logo, b-roll clips, or music tracks here. They stay ready for both StoryScript prompts and one-click beat locking.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {libraryAssets.map((a) => (
                <div key={a.id} className="bg-[#121722] border border-[#1F2737] rounded-xl overflow-hidden flex flex-col">
                  <div className="h-[110px] bg-[#0B0E14] flex items-center justify-center overflow-hidden">
                    {a.kind === 'image' ? (
                      <img src={a.url} alt={a.name} className="w-full h-full object-cover" />
                    ) : a.kind === 'video' ? (
                      <video src={a.url} muted className="w-full h-full object-cover" />
                    ) : (
                      <div className="text-xs font-mono-num text-[#94A3B8]">Audio · {a.name}</div>
                    )}
                  </div>
                  <div className="p-3 space-y-2">
                    <div className="text-xs font-semibold text-[#F1F5F9] truncate">{a.name}</div>
                    <div className="flex items-center gap-1.5">
                      {a.kind !== 'audio' && (
                        <button
                          type="button"
                          onClick={() => handleLockUpload(a)}
                          className="flex-1 h-7 rounded bg-[#1E293B] hover:bg-[#F59E0B] hover:text-[#0B0E14] text-[11px] font-semibold text-[#F1F5F9] cursor-pointer"
                        >
                          Lock to Beat
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteAsset(a.id)}
                        className="w-7 h-7 rounded bg-[#0B0E14] border border-[#1F2737] flex items-center justify-center text-[#94A3B8] hover:text-rose-400 cursor-pointer"
                        title="Delete asset"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
