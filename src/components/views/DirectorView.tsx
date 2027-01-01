import { useState } from 'react';
import { Copy, Check, Play, FolderOpen, Sparkles, AlertTriangle, FileCode2 } from 'lucide-react';
import type { Episode, LibraryAsset, StylePackId } from '../../types/episode.ts';
import { STORY_SAMPLES } from '../../data/storySamples.ts';
import { STYLE_PACK_LIST } from '../../lib/styles.ts';
import {
  buildMasterDirectorPrompt,
  isStoryScript,
  parseStoryScript,
  type StoryScriptDiagnostic,
} from '../../lib/storyScript.ts';
import { normalizeEpisode } from '../../lib/normalizeEpisode.ts';

interface WorkspaceEpisodeMeta {
  id: string;
  title: string;
  format: string;
  sceneCount: number;
}

interface DirectorViewProps {
  episode: Episode;
  workspaceEpisodes: WorkspaceEpisodeMeta[];
  libraryAssets: LibraryAsset[];
  onLoadEpisode: (ep: Episode, rawScript?: string) => void;
  onLoadWorkspaceEpisode: (id: string) => void;
  onGoToTimeline: () => void;
}

export function DirectorView({
  episode,
  workspaceEpisodes,
  libraryAssets,
  onLoadEpisode,
  onLoadWorkspaceEpisode,
  onGoToTimeline,
}: DirectorViewProps) {
  const [topicInput, setTopicInput] = useState(episode.topic || 'Kenya 2027 Election Math Explained');
  const [selectedStyle, setSelectedStyle] = useState<StylePackId>(episode.style_pack || 'editorial_news');
  const [lengthTarget, setLengthTarget] = useState('60-90 seconds (8-10 tight beats)');
  const [scriptText, setScriptText] = useState(
    episode.storyscript_source || STORY_SAMPLES[0].script
  );
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [diagnostics, setDiagnostics] = useState<StoryScriptDiagnostic[]>([]);
  const [compileMessage, setCompileMessage] = useState('');

  const handleCopyPrompt = async () => {
    const prompt = buildMasterDirectorPrompt({
      topic: topicInput.trim() || 'Any topic',
      stylePack: selectedStyle,
      durationLabel: lengthTarget,
      voiceEngine: episode.voice_profile?.engine,
      voiceId: episode.voice_profile?.voice_id,
      libraryAssets,
    });
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2200);
    } catch {
      setCompileMessage('Clipboard access blocked — select the prompt manually.');
    }
  };

  const handleCompile = () => {
    const trimmed = scriptText.trim();
    if (!trimmed) {
      setCompileMessage('Paste a StoryScript or episode JSON first.');
      return;
    }
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as Episode;
        const normalized = normalizeEpisode(parsed);
        setDiagnostics([]);
        setCompileMessage(`Loaded JSON episode "${normalized.title}" (${normalized.scenes.length} beats).`);
        onLoadEpisode(normalized);
        onGoToTimeline();
      } catch (err) {
        setCompileMessage(`JSON error: ${(err as Error).message}`);
      }
      return;
    }

    if (isStoryScript(trimmed) || trimmed.length > 10) {
      const result = parseStoryScript(trimmed);
      setDiagnostics(result.diagnostics);
      setCompileMessage(
        `Compiled "${result.episode.title}" — ${result.episode.scenes.length} beats ready.`
      );
      onLoadEpisode(result.episode, trimmed);
      onGoToTimeline();
    }
  };

  const handleLoadSample = (sampleId: string) => {
    const sample = STORY_SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;
    setScriptText(sample.script);
    const result = parseStoryScript(sample.script);
    setSelectedStyle(result.episode.style_pack || 'editorial_news');
    setTopicInput(result.episode.topic);
    setDiagnostics(result.diagnostics);
    setCompileMessage(`Loaded sample "${sample.label}" (${result.episode.scenes.length} beats).`);
    onLoadEpisode(result.episode, sample.script);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 py-6 space-y-6">
      {/* Top Hero Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: AI Brain Prompt Builder */}
        <section className="lg:col-span-5 bg-[#121722] border border-[#1F2737] rounded-xl p-5 flex flex-col gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F1F5F9]">
              1. Copy Master Prompt for Any Free AI
            </h2>
            <p className="text-sm text-[#94A3B8] mt-1">
              Paste this into ChatGPT, Claude, Gemini, or DeepSeek. It gives the AI our full library of maps, charts, icons, and StoryScript syntax — zero API credits required.
            </p>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#94A3B8]">Video Topic</span>
            <input
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder="e.g., Kenya 2027 elections, SpaceX Starship, Tesla Optimus..."
              className="w-full h-10 px-3 rounded-lg bg-[#0B0E14] border border-[#1F2737] text-sm text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#94A3B8]">Style Pack</span>
              <select
                value={selectedStyle}
                onChange={(e) => setSelectedStyle(e.target.value as StylePackId)}
                className="w-full h-10 px-2.5 rounded-lg bg-[#0B0E14] border border-[#1F2737] text-sm text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
              >
                {STYLE_PACK_LIST.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#94A3B8]">Target Length</span>
              <select
                value={lengthTarget}
                onChange={(e) => setLengthTarget(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg bg-[#0B0E14] border border-[#1F2737] text-sm text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
              >
                <option value="45-60 seconds (6-8 fast beats)">Short (45–60s)</option>
                <option value="60-90 seconds (8-10 tight beats)">Standard (60–90s)</option>
                <option value="3-5 minutes (18-26 visual beats)">Deep Dive (3–5m)</option>
                <option value="8-10 minutes (36+ visual beats)">Full Essay (8–10m)</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={handleCopyPrompt}
            className="mt-1 h-11 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0E14] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {copiedPrompt ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedPrompt ? 'Copied Prompt — Paste into Any AI' : 'Copy Master Director Prompt'}
          </button>

          <div className="pt-3 border-t border-[#1F2737] space-y-2">
            <div className="text-xs font-medium text-[#94A3B8]">Quick Reference Syntax</div>
            <pre className="text-[11px] font-mono-num text-[#CBD5E1] bg-[#0B0E14] border border-[#1F2737] rounded-lg p-3 overflow-x-auto leading-relaxed">
{`=== beat_id [short, transition:slide] ===
SAY: Spoken narration line here.
BG: photo("Nairobi skyline sunrise")
MAP: kenya(pins:"Nairobi|Mombasa") at "Nairobi"
SHOW: chart.seat("Seats" :: A=164*, B=137)
DRAW: circle(x:50, y:50, w:30, h:20)`}
            </pre>
          </div>
        </section>

        {/* Right: StoryScript Editor */}
        <section className="lg:col-span-7 bg-[#121722] border border-[#1F2737] rounded-xl p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#F1F5F9] flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-[#F59E0B]" />
                2. Paste StoryScript or Episode JSON
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Auto-compiles into multi-layer beats with maps, charts, flows, drawings, captions, and locked voice settings.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCompile}
              className="h-9 px-4 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0E14] font-semibold text-sm flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Compile & Open Timeline
            </button>
          </div>

          <textarea
            value={scriptText}
            onChange={(e) => setScriptText(e.target.value)}
            spellCheck={false}
            className="w-full min-h-[300px] flex-1 rounded-lg bg-[#0B0E14] border border-[#1F2737] p-3.5 font-mono-num text-xs leading-relaxed text-[#E2E8F0] focus:outline-none focus:border-[#F59E0B] nle-scroll"
            placeholder="Paste StoryScript returned by your AI here..."
          />

          {(compileMessage || diagnostics.length > 0) && (
            <div className="space-y-1.5">
              {compileMessage && (
                <div className="text-xs text-[#CBD5E1] flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
                  {compileMessage}
                </div>
              )}
              {diagnostics.slice(0, 4).map((d, i) => (
                <div key={i} className="text-xs text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Line {d.line}: {d.message}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Built-in Ready-to-Play StoryScript Showcases */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h3 className="font-display text-base font-bold text-[#F1F5F9]">
            Ready-to-Play Hybrid Showcases
          </h3>
          <span className="text-xs text-[#94A3B8]">
            Zero uploads needed — click any card to load & preview
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STORY_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => handleLoadSample(sample.id)}
              className="text-left bg-[#121722] hover:bg-[#181F2E] border border-[#1F2737] hover:border-[#2E3A52] rounded-xl p-4 flex flex-col gap-2 transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-mono-num uppercase tracking-wider text-[#F59E0B]">
                {sample.category}
              </div>
              <div className="font-display text-sm font-bold text-[#F1F5F9] leading-snug">
                {sample.label}
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed flex-1">
                {sample.summary}
              </p>
              <div className="text-[11px] text-[#64748B] pt-1 border-t border-[#1F2737]">
                Style: {sample.styleLabel}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Saved Workspace Episodes */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-[#94A3B8]" />
          <h3 className="font-display text-base font-bold text-[#F1F5F9]">
            Workspace Episodes ({workspaceEpisodes.length})
          </h3>
        </div>
        {workspaceEpisodes.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">
            No saved workspace episodes found yet. Save your active episode from Export to see it here.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {workspaceEpisodes.map((ep) => (
              <button
                key={ep.id}
                type="button"
                onClick={() => onLoadWorkspaceEpisode(ep.id)}
                className="text-left bg-[#121722] hover:bg-[#181F2E] border border-[#1F2737] rounded-lg px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#F1F5F9] truncate">{ep.title}</div>
                  <div className="text-xs font-mono-num text-[#64748B] truncate">{ep.id}</div>
                </div>
                <div className="text-xs font-mono-num text-[#94A3B8] shrink-0">
                  {ep.sceneCount} beats
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
