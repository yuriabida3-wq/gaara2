import { useState } from 'react';
import { Copy, Check, Play, BookOpen, Lock, Volume2, Layers } from 'lucide-react';
import { READY_MADE_PROMPTS, STORYSCRIPT_CHEAT_SHEET, type ReadyPrompt } from '../../data/guidePrompts.ts';
import { STORY_SAMPLES } from '../../data/storySamples.ts';
import { parseStoryScript } from '../../lib/storyScript.ts';
import type { Episode } from '../../types/episode.ts';

interface GuideViewProps {
  onLoadEpisode: (ep: Episode, rawScript?: string) => void;
  onGoToTimeline: () => void;
}

const CATEGORIES: Array<'All' | ReadyPrompt['category']> = [
  'All',
  'Universal',
  'Politics & Maps',
  'Space & Tech',
  'Money',
  'Stories',
  'Polish',
];

export function GuideView({ onLoadEpisode, onGoToTimeline }: GuideViewProps) {
  const [category, setCategory] = useState<'All' | ReadyPrompt['category']>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visiblePrompts =
    category === 'All'
      ? READY_MADE_PROMPTS
      : READY_MADE_PROMPTS.filter((p) => p.category === category);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const handleTrySample = (sampleId: string) => {
    const sample = STORY_SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;
    const parsed = parseStoryScript(sample.script);
    onLoadEpisode(parsed.episode, sample.script);
    onGoToTimeline();
  };

  return (
    <div className="max-w-[1320px] mx-auto px-5 py-6 space-y-8">
      {/* Header */}
      <section className="space-y-2">
        <div className="flex items-center gap-2 text-[#F59E0B] text-xs font-mono-num uppercase tracking-wider">
          <BookOpen className="w-3.5 h-3.5" />
          How To Use TechPulse Studio
        </div>
        <h1 className="font-display text-2xl font-bold text-[#F1F5F9]">
          Ready-Made Prompts & StoryScript Guide
        </h1>
        <p className="text-sm text-[#94A3B8] max-w-2xl">
          Copy any prompt below into ChatGPT, Claude, Gemini, or DeepSeek — no API credits needed. Paste the StoryScript it gives you into Director and press Play.
        </p>
      </section>

      {/* 4-Step Plain-English Workflow */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { step: '01', title: 'Copy a Prompt', desc: 'Pick a ready-made prompt below and replace [TOPIC] with your idea.' },
          { step: '02', title: 'Compile StoryScript', desc: 'Paste the AI reply into Director and click Compile & Open Timeline.' },
          { step: '03', title: 'Lock Clips & Voice', desc: 'Use Library → Lock to Beat for stock clips and Styles to lock one voice.' },
          { step: '04', title: 'Render Free MP4', desc: 'Save in Export and run GitHub Actions for 16:9 + 9:16 Shorts output.' },
        ].map((item) => (
          <div key={item.step} className="bg-[#121722] border border-[#1F2737] rounded-xl p-4 space-y-1.5">
            <div className="text-xs font-mono-num font-bold text-[#F59E0B]">STEP {item.step}</div>
            <div className="font-display text-sm font-bold text-[#F1F5F9]">{item.title}</div>
            <p className="text-xs text-[#94A3B8] leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </section>

      {/* Ready-Made Copy-Paste Prompts */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-[#F1F5F9]">
            Ready-Made Prompts ({visiblePrompts.length})
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-[#161C2A] border-[#F59E0B] text-[#F1F5F9]'
                    : 'bg-[#121722] border-[#1F2737] text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visiblePrompts.map((item) => {
            const isCopied = copiedId === item.id;
            return (
              <div
                key={item.id}
                className="bg-[#121722] border border-[#1F2737] rounded-xl p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono-num uppercase tracking-wider text-[#F59E0B]">
                      {item.category}
                    </div>
                    <h3 className="font-display text-base font-bold text-[#F1F5F9] mt-0.5">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[#94A3B8] mt-1">{item.summary}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.sampleId && (
                      <button
                        type="button"
                        onClick={() => handleTrySample(item.sampleId!)}
                        className="h-8 px-2.5 rounded-lg bg-[#0B0E14] hover:bg-[#1E293B] border border-[#2E3A52] text-[11px] font-semibold text-[#F1F5F9] flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        Preview
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopy(item.id, item.prompt)}
                      className="h-8 px-3 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0E14] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {isCopied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <pre className="text-[11px] font-mono-num text-[#CBD5E1] bg-[#0B0E14] border border-[#1F2737] rounded-lg p-3 max-h-[210px] overflow-auto whitespace-pre-wrap leading-relaxed nle-scroll">
                  {item.prompt}
                </pre>
              </div>
            );
          })}
        </div>
      </section>

      {/* StoryScript Cheat Sheet */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-[#F1F5F9]">
          StoryScript Quick Cheat Sheet
        </h2>
        <div className="bg-[#121722] border border-[#1F2737] rounded-xl overflow-hidden divide-y divide-[#1F2737]">
          {STORYSCRIPT_CHEAT_SHEET.map((row) => (
            <div key={row.group} className="p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-baseline">
              <div className="md:col-span-2 text-xs font-semibold text-[#F1F5F9]">{row.group}</div>
              <code className="md:col-span-6 text-[11px] font-mono-num text-[#F59E0B] break-words">
                {row.syntax}
              </code>
              <div className="md:col-span-4 text-xs text-[#94A3B8]">{row.desc}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Key Workflow Tips */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 pb-6">
        <div className="bg-[#121722] border border-[#1F2737] rounded-xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F1F5F9]">
            <Volume2 className="w-4 h-4 text-[#F59E0B]" />
            Gemini Studio Voice + Word Sync
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Use <span className="font-mono-num text-[#CBD5E1]">gemini</span> (<span className="font-mono-num text-[#CBD5E1]">Charon</span>/<span className="font-mono-num text-[#CBD5E1]">Fenrir</span>) for natural human narration synced with Whisper alignment, or <span className="font-mono-num text-[#CBD5E1]">edge</span> as a keyless fallback.
          </p>
        </div>
        <div className="bg-[#121722] border border-[#1F2737] rounded-xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F1F5F9]">
            <Lock className="w-4 h-4 text-emerald-400" />
            HTML Timeline & Sticker Physics
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Paste any AI-generated <span className="font-mono-num text-[#CBD5E1]">reel.html</span> using <span className="font-mono-num text-[#CBD5E1]">window.SCENES</span> and <span className="font-mono-num text-[#CBD5E1]">window.seek(t)</span> in Director for live preview and local MP4 capture.
          </p>
        </div>
        <div className="bg-[#121722] border border-[#1F2737] rounded-xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F1F5F9]">
            <Layers className="w-4 h-4 text-sky-400" />
            Zero Uploads Required
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Built-in Style Packs, vector maps, animated charts, sticker characters, and hand drawings work immediately. Render locally with <span className="font-mono-num text-[#CBD5E1]">npm run render:local</span> or via GitHub Actions.
          </p>
        </div>
      </section>
    </div>
  );
}
