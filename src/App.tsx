import { useCallback, useEffect, useState } from 'react';
import { Clapperboard, Film, Layers, Palette, Download, BookOpen } from 'lucide-react';
import type { Episode, EpisodeScene, LibraryAsset } from './types/episode.ts';
import { STORY_SAMPLES } from './data/storySamples.ts';
import { parseStoryScript } from './lib/storyScript.ts';
import { normalizeEpisode } from './lib/normalizeEpisode.ts';
import { DirectorView } from './components/views/DirectorView.tsx';
import { TimelineView } from './components/views/TimelineView.tsx';
import { LibraryView } from './components/views/LibraryView.tsx';
import { StylesView } from './components/views/StylesView.tsx';
import { ExportView } from './components/views/ExportView.tsx';
import { GuideView } from './components/views/GuideView.tsx';
import { extractHtmlReel } from './lib/htmlReel.ts';

type ViewId = 'director' | 'timeline' | 'library' | 'styles' | 'export' | 'guide';

interface WorkspaceEpisodeMeta {
  id: string;
  title: string;
  format: string;
  sceneCount: number;
  hasReel?: boolean;
}

const DEFAULT_EPISODE = parseStoryScript(STORY_SAMPLES[0].script).episode;

export default function App() {
  const [activeView, setActiveView] = useState<ViewId>('director');
  const [episode, setEpisode] = useState<Episode>(DEFAULT_EPISODE);
  const [selectedSceneIndex, setSelectedSceneIndex] = useState(0);
  const [workspaceEpisodes, setWorkspaceEpisodes] = useState<WorkspaceEpisodeMeta[]>([]);
  const [libraryAssets, setLibraryAssets] = useState<LibraryAsset[]>([]);

  const fetchWorkspaceEpisodes = useCallback(async () => {
    try {
      const resp = await fetch('/api/episodes');
      if (!resp.ok) return;
      const data = await resp.json();
      if (Array.isArray(data.episodes)) setWorkspaceEpisodes(data.episodes);
    } catch {
      // ignore offline preview fetch
    }
  }, []);

  const fetchLibrary = useCallback(async () => {
    try {
      const resp = await fetch('/api/library');
      if (!resp.ok) return;
      const data = await resp.json();
      if (Array.isArray(data.assets)) setLibraryAssets(data.assets);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchWorkspaceEpisodes();
    fetchLibrary();
  }, [fetchWorkspaceEpisodes, fetchLibrary]);

  useEffect(() => {
    if (activeView === 'director') {
      fetchWorkspaceEpisodes();
    }
  }, [activeView, fetchWorkspaceEpisodes]);

  const handleLoadEpisode = (ep: Episode, rawScript?: string) => {
    const normalized = normalizeEpisode(ep);
    setEpisode(rawScript ? { ...normalized, storyscript_source: rawScript } : normalized);
    setSelectedSceneIndex(0);
  };

  const handleLoadWorkspaceEpisode = async (id: string) => {
    try {
      const [epResp, reelResp] = await Promise.all([
        fetch(`/api/episodes/${encodeURIComponent(id)}`),
        fetch(`/api/reels/${encodeURIComponent(id)}`),
      ]);
      const epData = epResp.ok ? await epResp.json() : null;
      const reelData = reelResp.ok ? await reelResp.json() : null;
      if (epData?.episode) {
        const merged = reelData?.html ? { ...epData.episode, reel_html: reelData.html } : epData.episode;
        handleLoadEpisode(merged);
        setActiveView('timeline');
      } else if (reelData?.html) {
        const extracted = extractHtmlReel(reelData.html);
        const mappedScenes = extracted.scenes.length
          ? extracted.scenes.map((sc, idx) => ({
              id: sc.id || `scene_${idx + 1}`,
              type: (idx === 0 ? 'hook_slam' : 'big_stat') as Episode['scenes'][number]['type'],
              duration_sec: sc.duration || 4.5,
              voice_style: sc.voice_style || 'clear natural human tone',
              sfx: (idx === 0 ? 'impact' : 'whoosh') as Episode['scenes'][number]['sfx'],
              source_ids: ['s1'],
              narration: sc.narration || sc.headline || `Scene ${idx + 1}`,
              data: { headline: sc.headline || extracted.title || id },
            }))
          : [
              {
                id: 'scene_1',
                type: 'hook_slam' as const,
                duration_sec: 5,
                sfx: 'impact' as const,
                source_ids: ['s1'],
                narration: extracted.title || id,
                data: { headline: extracted.title || id },
              },
            ];
        handleLoadEpisode({
          ...DEFAULT_EPISODE,
          id,
          slug: id,
          title: extracted.title || id,
          reel_html: reelData.html,
          scenes: mappedScenes,
        });
        setActiveView('timeline');
      }
    } catch {
      // ignore
    }
  };

  const handleUpdateScene = (idx: number, patch: Partial<EpisodeScene>) => {
    setEpisode((prev) => {
      const nextScenes = prev.scenes.map((sc, i) => (i === idx ? { ...sc, ...patch } : sc));
      return { ...prev, scenes: nextScenes };
    });
  };

  const navItems: Array<{ id: ViewId; label: string; icon: typeof Clapperboard }> = [
    { id: 'director', label: 'Director', icon: Clapperboard },
    { id: 'timeline', label: 'Timeline', icon: Film },
    { id: 'library', label: 'Library', icon: Layers },
    { id: 'styles', label: 'Styles', icon: Palette },
    { id: 'guide', label: 'Guide', icon: BookOpen },
    { id: 'export', label: 'Export', icon: Download },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0E14] text-[#F1F5F9]">
      {/* Strict 3-Zone Single-Row Top Bar */}
      <header className="h-14 shrink-0 px-5 border-b border-[#1F2737] bg-[#0B0E14] flex items-center justify-between gap-4 sticky top-0 z-40">
        {/* Zone 1: Brand */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-[#F59E0B] text-[#0B0E14] flex items-center justify-center font-display font-extrabold text-sm">
            T
          </div>
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-display font-bold text-sm tracking-tight text-[#F1F5F9] whitespace-nowrap">
              TechPulse Studio
            </span>
          </div>
        </div>

        {/* Zone 2: Clean 5-View Navigation */}
        <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Studio views">
          {navItems.map((item) => {
            const NavIcon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`h-9 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#161C2A] text-[#F1F5F9] border border-[#2E3A52]'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9] border border-transparent'
                }`}
              >
                <NavIcon className={`w-3.5 h-3.5 ${active ? 'text-[#F59E0B]' : ''}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <button
          type="button"
          onClick={() => setActiveView('export')}
          className="h-9 px-4 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0E14] font-semibold text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          Save & Export
        </button>
      </header>

      {/* Active View */}
      <main className="flex-1 min-h-0">
        {activeView === 'director' && (
          <DirectorView
            episode={episode}
            workspaceEpisodes={workspaceEpisodes}
            libraryAssets={libraryAssets}
            onLoadEpisode={handleLoadEpisode}
            onLoadWorkspaceEpisode={handleLoadWorkspaceEpisode}
            onGoToTimeline={() => setActiveView('timeline')}
          />
        )}
        {activeView === 'timeline' && (
          <TimelineView
            episode={episode}
            selectedSceneIndex={selectedSceneIndex}
            onSelectScene={setSelectedSceneIndex}
            onUpdateScene={handleUpdateScene}
            onUpdateEpisode={setEpisode}
            onOpenLibraryForBeat={() => setActiveView('library')}
          />
        )}
        {activeView === 'library' && (
          <LibraryView
            episode={episode}
            selectedSceneIndex={selectedSceneIndex}
            libraryAssets={libraryAssets}
            onRefreshLibrary={fetchLibrary}
            onUpdateScene={handleUpdateScene}
            onBackToTimeline={() => setActiveView('timeline')}
          />
        )}
        {activeView === 'styles' && (
          <StylesView episode={episode} onUpdateEpisode={setEpisode} />
        )}
        {activeView === 'guide' && (
          <GuideView
            onLoadEpisode={handleLoadEpisode}
            onGoToTimeline={() => setActiveView('timeline')}
          />
        )}
        {activeView === 'export' && (
          <ExportView
            episode={episode}
            onRefreshWorkspaceEpisodes={fetchWorkspaceEpisodes}
          />
        )}
      </main>
    </div>
  );
}
