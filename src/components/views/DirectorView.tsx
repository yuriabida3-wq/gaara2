import { useState } from 'react';
import {
  Copy,
  Check,
  Play,
  FolderOpen,
  Sparkles,
  AlertTriangle,
  FileCode2,
  Wand2,
} from 'lucide-react';
import type { AspectRatio, Episode, LibraryAsset, StylePackId } from '../../types/episode.ts';
import { STORY_SAMPLES } from '../../data/storySamples.ts';
import { STICKER_SHOWCASE_HTML } from '../../data/stickerReelSample.ts';
import { STYLE_PACK_LIST, getStylePack } from '../../lib/styles.ts';
import {
  buildMasterDirectorPrompt,
  isStoryScript,
  parseStoryScript,
  type StoryScriptDiagnostic,
} from '../../lib/storyScript.ts';
import { buildHtmlReelMasterPrompt, extractHtmlReel } from '../../lib/htmlReel.ts';
import { sanitizeAndParseEpisodeJson } from '../../lib/validate.ts';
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

type AuthoringMode = 'html' | 'storyscript';

export function DirectorView({
  episode,
  workspaceEpisodes,
  libraryAssets,
  onLoadEpisode,
  onLoadWorkspaceEpisode,
  onGoToTimeline,
}: DirectorViewProps) {
  const [authorMode, setAuthorMode] = useState<AuthoringMode>(episode.reel_html ? 'html' : 'html');
  const [topicInput, setTopicInput] = useState(episode.topic || 'Real-Time Sticker Animation Showcase');
  const [selectedStyle, setSelectedStyle] = useState<StylePackId>(episode.style_pack || 'editorial_news');
  const [htmlAspect, setHtmlAspect] = useState<AspectRatio>('9:16');
  const [lengthTarget, setLengthTarget] = useState('60-90 seconds (8-10 tight beats)');
  const [scriptText, setScriptText] = useState(
    episode.storyscript_source || STORY_SAMPLES[0].script
  );
  const [htmlInput, setHtmlInput] = useState(episode.reel_html || STICKER_SHOWCASE_HTML);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [diagnostics, setDiagnostics] = useState<StoryScriptDiagnostic[]>([]);
  const [compileWarnings, setCompileWarnings] = useState<string[]>([]);
  const [compileMessage, setCompileMessage] = useState('');

  const slugify = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'html-reel';

  const handleCopyPrompt = async () => {
    const prompt =
      authorMode === 'html'
        ? buildHtmlReelMasterPrompt({
            topic: topicInput.trim() || 'Visual Animation Reel',
            aspect: htmlAspect,
            stylePack: selectedStyle,
            voiceId: episode.voice_profile?.voice_id || 'Charon',
          })
        : buildMasterDirectorPrompt({
            topic: topicInput.trim() || 'Any topic',
            stylePack: selectedStyle,
            durationLabel: lengthTarget,
            voiceEngine: episode.voice_profile?.engine || 'gemini',
            voiceId: episode.voice_profile?.voice_id || 'Charon',
            libraryAssets,
          });
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2200);
    } catch {
      setCompileMessage('Clipboard access blocked — copy manually.');
    }
  };

  const loadExtractedHtml = (raw: string, openTimeline: boolean) => {
    const extracted = extractHtmlReel(raw);
    if (!extracted.ok) {
      setCompileWarnings([]);
      setCompileMessage(extracted.error || 'Could not extract valid HTML reel.');
      return;
    }

    const sp = getStylePack(selectedStyle);
    const idSlug = slugify(extracted.title || topicInput);
    const mappedScenes =
      extracted.scenes.length > 0
        ? extracted.scenes.map((sc, idx) => ({
            id: sc.id || `scene_${idx + 1}`,
            type: (idx === 0 ? 'hook_slam' : 'big_stat') as Episode['scenes'][number]['type'],
            duration_sec: sc.duration || 4.5,
            voice_style: sc.voice_style || 'clear natural human tone',
            sfx: (idx === 0 ? 'impact' : 'whoosh') as Episode['scenes'][number]['sfx'],
            source_ids: ['s1'],
            narration: sc.narration || sc.headline || `Scene ${idx + 1}`,
            transition_in: 'slide' as const,
            camera_motion: 'static' as const,
            layers: [],
            annotations: [],
            data: {
              headline: sc.headline || sc.id || `Scene ${idx + 1}`,
              subline: sc.narration ? sc.narration.slice(0, 80) : '',
            },
          }))
        : [
            {
              id: 'scene_1',
              type: 'hook_slam' as const,
              duration_sec: 8,
              source_ids: ['s1'],
              narration: topicInput || extracted.title,
              layers: [],
              annotations: [],
              data: { headline: extracted.title },
            },
          ];

    const builtEp: Episode = normalizeEpisode({
      id: idSlug,
      slug: idSlug,
      title: extracted.title,
      topic: topicInput || extracted.title,
      format: htmlAspect === '9:16' ? 'short' : 'long',
      accent: sp.accent,
      style_pack: selectedStyle,
      visual_engine: 'hybrid',
      reel_html: extracted.html,
      voice_profile:
        episode.voice_profile?.engine === 'gemini'
          ? episode.voice_profile
          : { engine: 'gemini', voice_id: 'Charon', speed: 1.03, rate: '+3%', label: 'Gemini Charon (Warm Doc)' },
      sources: [
        {
          id: 's1',
          label: 'Studio Script',
          publisher: 'TechPulse Studio',
          url: 'https://example.org/notes',
          published_at: new Date().toISOString().slice(0, 10),
        },
      ],
      packaging: {
        title_options: [extracted.title],
        thumbnail_text: extracted.title.slice(0, 28).toUpperCase(),
        description: extracted.title,
        tags: [topicInput || 'animation', 'explainer'],
        ai_disclosure_note: 'Produced with scripted narration and original HTML canvas animation.',
      },
      scenes: mappedScenes,
    });

    setDiagnostics([]);
    setCompileWarnings(extracted.warnings);
    setCompileMessage(
      `Loaded HTML Reel "${extracted.title}" — ${mappedScenes.length} scene(s), ${extracted.totalDuration}s estimated runtime.`
    );
    onLoadEpisode(builtEp);
    if (openTimeline) onGoToTimeline();
  };

  const handleCompileStoryScript = () => {
    const trimmed = scriptText.trim();
    if (!trimmed) {
      setCompileMessage('Paste a StoryScript or episode JSON first.');
      return;
    }
    if (trimmed.startsWith('{') || trimmed.startsWith('```json') || trimmed.startsWith('\u201C')) {
      const recovered = sanitizeAndParseEpisodeJson(trimmed);
      if (!recovered.ok || !recovered.data) {
        setCompileWarnings([]);
        setCompileMessage(`JSON error: ${recovered.errorMessage}`);
        return;
      }
      const normalized = normalizeEpisode(recovered.data);
      setDiagnostics([]);
      setCompileWarnings(
        recovered.repaired ? [`Auto-repaired AI typography: ${recovered.repairs.join(', ')}.`] : []
      );
      setCompileMessage(`Loaded JSON episode "${normalized.title}" (${normalized.scenes.length} beats).`);
      onLoadEpisode(normalized);
      onGoToTimeline();
      return;
    }

    if (isStoryScript(trimmed) || trimmed.length > 10) {
      const result = parseStoryScript(trimmed);
      setDiagnostics(result.diagnostics);
      setCompileWarnings([]);
      setCompileMessage(
        `Compiled "${result.episode.title}" — ${result.episode.scenes.length} beats ready.`
      );
      onLoadEpisode(result.episode, trimmed);
      onGoToTimeline();
    }
  };

  const handleGenerateHtmlWithGemini = async () => {
    setGeneratingAi(true);
    setCompileMessage('');
    setCompileWarnings([]);
    const sp = getStylePack(selectedStyle);
    try {
      const resp = await fetch('/api/generate-html-reel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topicInput.trim() || 'How Batteries Store Energy',
          aspect: htmlAspect,
          voice: episode.voice_profile?.voice_id || 'Charon',
          bg: sp.bg,
          accent: sp.accent,
          accent2: sp.accent2,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.html) {
        setCompileMessage(data.error || 'Could not generate HTML reel.');
        return;
      }
      setHtmlInput(data.html);
      loadExtractedHtml(data.html, true);
    } catch {
      setCompileMessage('Network error contacting /api/generate-html-reel.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleLoadStickerDemo = () => {
    setAuthorMode('html');
    setHtmlInput(STICKER_SHOWCASE_HTML);
    setTopicInput('Real-Time Sticker & Motion Showcase');
    loadExtractedHtml(STICKER_SHOWCASE_HTML, true);
  };

  const handleLoadSample = (sampleId: string) => {
    const sample = STORY_SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;
    setAuthorMode('storyscript');
    setScriptText(sample.script);
    const result = parseStoryScript(sample.script);
    setSelectedStyle(result.episode.style_pack || 'editorial_news');
    setTopicInput(result.episode.topic);
    setDiagnostics(result.diagnostics);
    setCompileWarnings([]);
    setCompileMessage(`Loaded sample "${sample.label}" (${result.episode.scenes.length} beats).`);
    onLoadEpisode(result.episode, sample.script);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 py-6 space-y-6">
      {/* Authoring Engine Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-lg bg-[#121722] border border-[#1F2737] gap-1">
          <button
            type="button"
            onClick={() => setAuthorMode('html')}
            className={`h-8 px-3.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              authorMode === 'html'
                ? 'bg-[#F59E0B] text-[#0B0E14]'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            HTML Animation Reel
          </button>
          <button
            type="button"
            onClick={() => setAuthorMode('storyscript')}
            className={`h-8 px-3.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              authorMode === 'storyscript'
                ? 'bg-[#F59E0B] text-[#0B0E14]'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            StoryScript / JSON
          </button>
        </div>

        <button
          type="button"
          onClick={handleLoadStickerDemo}
          className="h-8 px-3.5 rounded-lg bg-[#121722] hover:bg-[#1E293B] border border-[#2E3A52] text-xs font-semibold text-[#F1F5F9] flex items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
          Load Sticker Animation Demo
        </button>
      </div>

      {/* Top Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Prompt Builder */}
        <section className="lg:col-span-5 bg-[#121722] border border-[#1F2737] rounded-xl p-5 flex flex-col gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F1F5F9]">
              {authorMode === 'html'
                ? '1. Copy HTML Animation Master Prompt'
                : '1. Copy StoryScript Master Prompt'}
            </h2>
            <p className="text-sm text-[#94A3B8] mt-1">
              {authorMode === 'html'
                ? 'Give this prompt to Claude, ChatGPT, or Gemini. It writes ONE self-contained animated HTML file with window.SCENES and window.seek(t) for real-time sticker & motion graphics.'
                : 'Gives any AI our full library of maps, charts, sticker animations, and StoryScript syntax — zero JSON escaping errors.'}
            </p>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#94A3B8]">Video Topic</span>
            <input
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder="e.g., Why Rocket Landings Work, Compound Interest, AI Agents..."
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

            {authorMode === 'html' ? (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#94A3B8]">Canvas Ratio</span>
                <select
                  value={htmlAspect}
                  onChange={(e) => setHtmlAspect(e.target.value as AspectRatio)}
                  className="w-full h-10 px-2.5 rounded-lg bg-[#0B0E14] border border-[#1F2737] text-sm text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]"
                >
                  <option value="9:16">9:16 Vertical Reel (1080×1920)</option>
                  <option value="16:9">16:9 Widescreen (1920×1080)</option>
                </select>
              </label>
            ) : (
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
            )}
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="h-11 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0E14] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {copiedPrompt ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedPrompt
                ? 'Copied Prompt — Paste into Any AI'
                : authorMode === 'html'
                ? 'Copy HTML Animation Master Prompt'
                : 'Copy Master Director Prompt'}
            </button>

            {authorMode === 'html' && (
              <button
                type="button"
                onClick={handleGenerateHtmlWithGemini}
                disabled={generatingAi}
                className="h-10 rounded-lg bg-[#0B0E14] hover:bg-[#1E293B] border border-[#2E3A52] text-[#F1F5F9] font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Wand2 className="w-3.5 h-3.5 text-[#F59E0B]" />
                {generatingAi ? 'Generating HTML Reel with Gemini...' : 'Auto-Generate HTML Reel (Gemini API)'}
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-[#1F2737] space-y-2">
            <div className="text-xs font-medium text-[#94A3B8]">
              {authorMode === 'html' ? 'HTML Timeline Contract' : 'Quick Reference Syntax'}
            </div>
            <pre className="text-[11px] font-mono-num text-[#CBD5E1] bg-[#0B0E14] border border-[#1F2737] rounded-lg p-3 overflow-x-auto leading-relaxed">
              {authorMode === 'html'
                ? `window.SCENES = [{ id: 'hook', narration: '...', dur: 4.5 }];
window.setTimeline = (durs) => { /* update lengths */ };
window.seek = (t) => { /* pure frame at time t */ };`
                : `=== beat_id [short, transition:slide] ===
SAY: Spoken narration line here.
BG: photo("Nairobi skyline sunrise")
MAP: kenya(pins:"Nairobi|Mombasa") at "Nairobi"
SHOW: chart.seat("Seats" :: A=164*, B=137)
DRAW: circle(x:50, y:50, w:30, h:20)`}
            </pre>
          </div>
        </section>

        {/* Right: Paste Box */}
        <section className="lg:col-span-7 bg-[#121722] border border-[#1F2737] rounded-xl p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#F1F5F9] flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-[#F59E0B]" />
                {authorMode === 'html'
                  ? '2. Paste Full AI Reply or HTML File'
                  : '2. Paste StoryScript or Episode JSON'}
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {authorMode === 'html'
                  ? 'Paste-proof extractor pulls the HTML animation block automatically and syncs Gemini voices in Timeline.'
                  : 'Auto-heals AI smart quotes & stray newlines in JSON, or compiles StoryScript into animated HTML beats.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                authorMode === 'html'
                  ? loadExtractedHtml(htmlInput, true)
                  : handleCompileStoryScript()
              }
              className="h-9 px-4 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0E14] font-semibold text-sm flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {authorMode === 'html' ? 'Extract & Open Live Player' : 'Compile & Open Timeline'}
            </button>
          </div>

          <textarea
            value={authorMode === 'html' ? htmlInput : scriptText}
            onChange={(e) =>
              authorMode === 'html' ? setHtmlInput(e.target.value) : setScriptText(e.target.value)
            }
            spellCheck={false}
            className="w-full min-h-[300px] flex-1 rounded-lg bg-[#0B0E14] border border-[#1F2737] p-3.5 font-mono-num text-xs leading-relaxed text-[#E2E8F0] focus:outline-none focus:border-[#F59E0B] nle-scroll"
            placeholder={
              authorMode === 'html'
                ? 'Paste the entire AI response containing <!doctype html>...</html> here...'
                : 'Paste StoryScript or episode JSON returned by your AI here...'
            }
          />

          {(compileMessage || diagnostics.length > 0 || compileWarnings.length > 0) && (
            <div className="space-y-1.5">
              {compileMessage && (
                <div className="text-xs text-[#CBD5E1] flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                  <span>{compileMessage}</span>
                </div>
              )}
              {compileWarnings.slice(0, 4).map((w, i) => (
                <div key={i} className="text-xs text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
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

      {/* Built-in Ready-to-Play Showcases */}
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
