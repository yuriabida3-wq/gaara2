import React, { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { SAMPLE_EPISODE } from './data/sampleEpisode.ts';
import { HELIUM_VS_OPUS_EPISODE } from './data/heliumVsOpusEpisode.ts';
import { STARSHIP_EPISODE } from './data/starshipEpisode.ts';
import { CLAUDE_FABLE_EPISODE } from './data/claudeFableEpisode.ts';
import { OPTIMUS_EPISODE } from './data/optimusEpisode.ts';
import { validateEpisode } from './lib/validate.ts';
import type { AccentTheme, AspectRatio, Episode } from './types/episode.ts';
import { StudioTab } from './components/StudioTab.tsx';
import { CinemaStage } from './components/CinemaStage.tsx';
import { EditorTab } from './components/EditorTab.tsx';
import { ExportTab } from './components/ExportTab.tsx';
import { parseApiResponse } from './lib/apiClient.ts';

type TabKey = 'studio' | 'preview' | 'editor' | 'export';

const VALID_TABS: TabKey[] = ['studio', 'preview', 'editor', 'export'];

function readInitialTab(): TabKey {
  try {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t && VALID_TABS.includes(t as TabKey)) return t as TabKey;
  } catch {
    // Ignore URL parsing errors
  }
  return 'studio';
}

const STORAGE_KEY = 'techpulse_studio_episode_v3';

function loadInitialEpisode(): Episode {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
        return parsed as Episode;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return OPTIMUS_EPISODE;
}

export default function App() {
  const [tab, setTabState] = useState<TabKey>(readInitialTab);
  const setTab = (next: TabKey) => {
    setTabState(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history errors
    }
  };
  const [episode, setEpisode] = useState<Episode>(loadInitialEpisode);
  const [aspect, setAspect] = useState<AspectRatio>(() =>
    loadInitialEpisode().format === 'short' ? '9:16' : '16:9'
  );
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);

  const accent: AccentTheme = episode.accent || 'cyan';

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(episode));
    } catch {
      // Ignore quota errors on large embedded screenshots
    }
  }, [episode]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => parseApiResponse<{ geminiConfigured?: boolean }>(r))
      .then((p) => setGeminiConfigured(p.ok ? Boolean(p.data?.geminiConfigured) : null))
      .catch(() => setGeminiConfigured(null));
  }, []);

  const validation = useMemo(() => validateEpisode(episode), [episode]);

  const handleAccentChange = (next: AccentTheme) => {
    setEpisode((prev) => ({ ...prev, accent: next }));
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(episode, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${episode.id || 'episode'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const navItems: Array<{ key: TabKey; label: string }> = [
    { key: 'studio', label: 'Script Studio' },
    { key: 'preview', label: 'Stage Preview' },
    { key: 'editor', label: 'Editor' },
    { key: 'export', label: 'Export' },
  ];

  return (
    <div className="min-h-screen bg-[#04060b] text-[#e8eef7]" data-accent={accent}>
      {/* Strict 3-zone single-row top navigation bar */}
      <header className="sticky top-0 z-40 bg-[#04060b]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 md:px-6 h-14 flex items-center justify-between gap-4 md:gap-8">
          <button
            onClick={() => setTab('studio')}
            className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            TechPulse Studio
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.key}
                onClick={() => setTab(item.key)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  tab === item.key
                    ? 'text-white border-[var(--accent-hex)]'
                    : 'text-slate-400 border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button
            onClick={handleDownloadJson}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-white text-[#04060b] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
        </div>

        {/* Mobile compact tab bar (keeps sticky total well under 15% viewport height) */}
        <nav className="md:hidden flex items-center gap-1 px-3 pb-2 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                tab === item.key
                  ? 'bg-white/12 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Workspace */}
      <main className="max-w-[1440px] mx-auto px-4 md:px-6 py-6 md:py-8">
        {tab === 'studio' && (
          <StudioTab
            episode={episode}
            validation={validation}
            aspect={aspect}
            accent={accent}
            geminiConfigured={geminiConfigured}
            onAspectChange={setAspect}
            onAccentChange={handleAccentChange}
            onEpisodeGenerated={(ep) => {
              setEpisode(ep);
              setAspect(ep.format === 'short' ? '9:16' : '16:9');
            }}
            onResetSample={() => {
              setEpisode(SAMPLE_EPISODE);
              setAspect('16:9');
            }}
            onLoadHelium={() => {
              setEpisode(HELIUM_VS_OPUS_EPISODE);
              setAspect('9:16');
            }}
            onLoadStarship={() => {
              setEpisode(STARSHIP_EPISODE);
              setAspect('9:16');
            }}
            onLoadFable={() => {
              setEpisode(CLAUDE_FABLE_EPISODE);
              setAspect('16:9');
            }}
            onLoadOptimus={() => {
              setEpisode(OPTIMUS_EPISODE);
              setAspect('16:9');
            }}
            onOpenPreview={() => setTab('preview')}
          />
        )}

        {tab === 'preview' && (
          <div className="flex flex-col gap-5">
            <div>
              <h1 className="text-xl font-semibold text-white tracking-tight">
                Live Cinema Stage Previewer
              </h1>
              <div className="text-xs text-slate-400 mt-1">
                <span>{episode.title}</span>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>Deterministic seeded 3D stage matching HyperFrames output</span>
              </div>
            </div>

            <CinemaStage
              episode={episode}
              aspect={aspect}
              accent={accent}
              onAspectChange={setAspect}
              onAccentChange={handleAccentChange}
            />
          </div>
        )}

        {tab === 'editor' && (
          <EditorTab episode={episode} onChange={(next) => setEpisode(next)} />
        )}

        {tab === 'export' && <ExportTab episode={episode} accent={accent} />}
      </main>
    </div>
  );
}
