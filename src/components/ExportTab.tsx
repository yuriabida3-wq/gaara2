import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Save,
  Volume2,
} from 'lucide-react';
import {
  getAccentPalette,
  type AccentTheme,
  type Episode,
} from '../types/episode.ts';
import {
  generateBriefMarkdown,
  generateYouTubeMeta,
} from '../lib/validate.ts';
import { parseApiResponse } from '../lib/apiClient.ts';

interface ExportTabProps {
  episode: Episode;
  accent: AccentTheme;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const ExportTab: React.FC<ExportTabProps> = ({ episode, accent }) => {
  const pal = getAccentPalette(accent);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [auditionSceneId, setAuditionSceneId] = useState<string>(episode.scenes[0]?.id || '');
  const [auditionVoice, setAuditionVoice] = useState<string>('Charon');
  const [auditionLoading, setAuditionLoading] = useState(false);
  const [auditionError, setAuditionError] = useState<string | null>(null);
  const [auditionMeta, setAuditionMeta] = useState<string | null>(null);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);
  const [savingEp, setSavingEp] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const handleSaveToWorkspace = async () => {
    setSavingEp(true);
    setSaveMsg(null);
    try {
      const resp = await fetch('/api/episodes/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ episode }),
      });
      const parsed = await parseApiResponse<{ path?: string }>(resp);
      if (parsed.isStaticHtml) {
        setSaveMsg(
          'Static GitHub Pages cannot save directly to your repo — tap "episode.json" below and upload it to episodes/' +
            episode.id +
            '/ on GitHub.'
        );
        return;
      }
      if (!parsed.ok) throw new Error(parsed.error || 'Could not save episode');
      setSaveMsg(`Saved to ${parsed.data?.path}`);
    } catch (err) {
      setSaveMsg(`Error: ${(err as Error).message}`);
    } finally {
      setSavingEp(false);
    }
  };

  const copyCmd = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard blocked in restricted frames
    }
  };

  const auditionScene =
    episode.scenes.find((s) => s.id === auditionSceneId) || episode.scenes[0];

  const handleAudition = async () => {
    if (!auditionScene) return;
    setAuditionError(null);
    setAuditionMeta(null);
    setAuditionLoading(true);
    setAudioSrc(null);
    try {
      const resp = await fetch('/api/tts-audition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: auditionScene.narration,
          voiceStyle: auditionScene.voice_style,
          voice: auditionVoice,
        }),
      });
      const parsed = await parseApiResponse<{ audioBase64?: string; mimeType?: string; voice?: string; model?: string }>(resp);
      if (parsed.isStaticHtml) {
        setAuditionError(
          'Live voice audition needs the Node server. GitHub Actions automatically generates full Charon / edge-tts narration when you run Render TechPulse Episode.'
        );
        return;
      }
      if (!parsed.ok) {
        setAuditionError(parsed.error || 'Voice audition failed.');
        return;
      }
      const data = parsed.data;
      if (data?.audioBase64) {
        setAudioSrc(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        setAuditionMeta(`${data.voice || auditionVoice} via ${data.model || 'gemini-3.8-flash-tts'}`);
      }
    } catch (err) {
      setAuditionError((err as Error).message || 'Network error.');
    } finally {
      setAuditionLoading(false);
    }
  };

  const commands = [
    {
      key: 'validate',
      label: 'Validate locally',
      cmd: `node pipeline/01_validate.mjs episodes/${episode.id}/episode.json`,
    },
    {
      key: 'preview',
      label: 'Cloud draft preview (24fps)',
      cmd: `./bin/studio preview ${episode.id} both`,
    },
    {
      key: 'render',
      label: 'Full 1080p parallel render (16:9 + 9:16)',
      cmd: `./bin/studio render ${episode.id} both`,
    },
    {
      key: 'pull',
      label: 'Pull finished MP4s from GitHub Releases',
      cmd: `./bin/studio pull ${episode.id}`,
    },
  ];

  const ytMeta = generateYouTubeMeta(episode);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Downloads & Voice Audition */}
      <div className="lg:col-span-6 flex flex-col gap-5">
        <section className="rounded-xl bg-[#0a101d] border border-white/10 p-5 flex flex-col gap-4">
          <div>
            <h1 className="text-xl font-semibold text-white tracking-tight">
              Export Package
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Drop <span className="font-mono-num text-slate-200">episode.json</span> into{' '}
              <span className="font-mono-num text-slate-200">episodes/{episode.id}/</span> and push to GitHub to trigger parallel cloud rendering.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              onClick={handleSaveToWorkspace}
              disabled={savingEp}
              className="sm:col-span-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-[#04060b] flex items-center justify-center gap-1.5 hover:opacity-90 whitespace-nowrap disabled:opacity-60"
              style={{ backgroundColor: pal.hex }}
            >
              {savingEp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              {savingEp ? 'Saving...' : `Save to Repo Workspace (episodes/${episode.id}/)`}
            </button>
            <button
              onClick={() =>
                downloadTextFile(
                  'episode.json',
                  JSON.stringify(episode, null, 2),
                  'application/json'
                )
              }
              className="px-4 py-2.5 rounded-lg text-xs font-medium text-white border border-white/15 hover:bg-white/5 flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              episode.json
            </button>
            <button
              onClick={() => downloadTextFile('youtube_meta.txt', ytMeta, 'text/plain')}
              className="px-4 py-2.5 rounded-lg text-xs font-medium text-white border border-white/15 hover:bg-white/5 flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              youtube_meta.txt
            </button>
            <button
              onClick={() =>
                downloadTextFile('brief.md', generateBriefMarkdown(episode), 'text/markdown')
              }
              className="sm:col-span-2 px-4 py-2 rounded-lg text-xs font-medium text-slate-300 border border-white/10 hover:bg-white/5 flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              brief.md (Storyboard & Sources)
            </button>
          </div>
          {saveMsg && (
            <div className={`text-xs font-mono-num ${saveMsg.startsWith('Error:') ? 'text-rose-300' : 'text-emerald-300'}`}>
              {saveMsg}
            </div>
          )}
        </section>

        {/* Server-side Gemini TTS Audition */}
        <section className="rounded-xl bg-[#0a101d] border border-white/10 p-5 flex flex-col gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">Human Voice Audition</h2>
            <p className="text-xs text-slate-400 mt-1">
              Synthesizes one scene server-side via Gemini 3.8 Voice Design + natural breath cadence so you can preview pacing before rendering.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={auditionSceneId}
              onChange={(e) => setAuditionSceneId(e.target.value)}
              className="flex-1 rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
            >
              {episode.scenes.map((sc, i) => (
                <option key={sc.id} value={sc.id}>
                  {String(i + 1).padStart(2, '0')} · {sc.id} ({sc.type})
                </option>
              ))}
            </select>
            <select
              value={auditionVoice}
              onChange={(e) => setAuditionVoice(e.target.value)}
              className="rounded-lg bg-[#050811] border border-white/12 px-3 py-2 text-xs text-white"
              aria-label="Narrator voice"
            >
              <option value="Charon">Charon · Warm Human</option>
              <option value="Fenrir">Fenrir · Crisp Analyst</option>
              <option value="Puck">Puck · Conversational</option>
              <option value="Kore">Kore · Calm Reporter</option>
              <option value="Zephyr">Zephyr · Neutral</option>
            </select>
            <button
              onClick={handleAudition}
              disabled={auditionLoading}
              className="px-4 py-2 rounded-lg text-xs font-medium text-white border border-white/20 hover:bg-white/10 flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              {auditionLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              {auditionLoading ? 'Synthesizing...' : 'Audition Scene'}
            </button>
          </div>

          {auditionScene && (
            <div className="text-xs text-slate-400 leading-relaxed">
              <span className="text-slate-200 font-medium">Style:</span>{' '}
              {auditionScene.voice_style || 'Warm human creator microphone cadence'}
              <br />
              <span className="text-slate-200 font-medium">Line:</span> “{auditionScene.narration}”
            </div>
          )}

          {auditionError && <p className="text-xs text-rose-300">{auditionError}</p>}

          {audioSrc && (
            <div className="flex flex-col gap-1.5">
              {auditionMeta && (
                <span className="text-[11px] font-mono-num text-emerald-300">
                  Playing: {auditionMeta}
                </span>
              )}
              <audio controls src={audioSrc} className="w-full h-10" />
            </div>
          )}
        </section>

        {/* YouTube Packaging Preview */}
        <section className="rounded-xl bg-[#0a101d] border border-white/10 p-5 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white">YouTube Packaging Preview</h2>
          <pre className="rounded-lg bg-[#050811] border border-white/10 p-3.5 text-xs font-mono-num text-slate-300 whitespace-pre-wrap max-h-64 overflow-y-auto leading-relaxed">
            {ytMeta}
          </pre>
        </section>
      </div>

      {/* Right: One-Tap Cloud Render Shortcuts & Hybrid Script */}
      <div className="lg:col-span-6 flex flex-col gap-5">
        <section className="rounded-xl bg-[#0a101d] border border-white/10 p-5 flex flex-col gap-3.5">
          <div>
            <h2 className="text-base font-semibold text-white">Manage Without AI Studio (Permanent Setup)</h2>
            <p className="text-xs text-slate-400 mt-1">
              Bookmark your standalone dashboard at{' '}
              <a
                href="https://yuriabida3-wq.github.io/gaara/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-300 underline hover:text-emerald-200"
              >
                yuriabida3-wq.github.io/gaara
              </a>{' '}
              (enable once in GitHub Settings → Pages → Source: GitHub Actions). Run your channel anytime using these direct links:
            </p>
          </div>

          <div className="flex flex-col gap-2.5 text-xs">
            <a
              href="https://github.com/yuriabida3-wq/gaara/actions/workflows/new-episode.yml"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-[#050811] border border-white/12 hover:border-white/35 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
            >
              <div>
                <div className="font-semibold text-white">0. Create a Brand-New Episode (Optional)</div>
                <div className="text-slate-400 mt-0.5">
                  Run <span className="text-white">Create New Episode</span> on GitHub with any topic + notes — builds &amp; commits a new <span className="font-mono-num text-slate-200">episode.json</span> automatically
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            </a>

            <a
              href={`https://github.com/yuriabida3-wq/gaara/tree/main/episodes`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-[#050811] border border-white/12 hover:border-white/35 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
            >
              <div>
                <div className="font-semibold text-white">1. Sync or Upload Custom Footage on GitHub</div>
                <div className="text-slate-400 mt-0.5">
                  Upload MP4s in <span className="text-white">Editor → Upload MP4</span> or drag them on GitHub straight into <span className="font-mono-num text-slate-200">episodes/{episode.id}/</span> (or <span className="font-mono-num text-slate-200">assets/sources/</span>)
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            </a>

            <a
              href="https://github.com/yuriabida3-wq/gaara/actions/workflows/render-episode.yml"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-[#050811] border border-white/12 hover:border-white/35 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
            >
              <div>
                <div className="font-semibold text-white">2. Start Cloud MP4 Render</div>
                <div className="text-slate-400 mt-0.5">
                  Click <span className="text-white">Run workflow</span> → type <span className="font-mono-num text-emerald-300">{episode.id}</span> → leave <span className="font-mono-num text-slate-200">media_mode: auto</span> &amp; <span className="font-mono-num text-slate-200">footage_mode: auto</span>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 shrink-0" style={{ color: pal.hex }} />
            </a>

            <a
              href="https://github.com/yuriabida3-wq/gaara/releases"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-[#050811] border border-white/12 hover:border-white/35 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
            >
              <div>
                <div className="font-semibold text-white">3. Download Finished MP4s &amp; Shorts</div>
                <div className="text-slate-400 mt-0.5">
                  Grab your 16:9 master MP4, auto-cut 9:16 Shorts, and <span className="font-mono-num text-slate-200">youtube_meta.txt</span>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            </a>
          </div>

          <details className="pt-1">
            <summary className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer select-none">
              Optional: Terminal / Termux CLI commands
            </summary>
            <div className="flex flex-col gap-2 mt-2.5">
              {commands.map((item) => (
                <div
                  key={item.key}
                  className="rounded-lg bg-[#050811] border border-white/10 px-3.5 py-2 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-400 mb-0.5">{item.label}</div>
                    <code className="block text-xs font-mono-num text-slate-100 truncate">
                      {item.cmd}
                    </code>
                  </div>
                  <button
                    onClick={() => copyCmd(item.key, item.cmd)}
                    className="w-8 h-8 rounded-md border border-white/12 flex items-center justify-center text-slate-300 hover:text-white shrink-0"
                    aria-label={`Copy ${item.label}`}
                  >
                    {copiedKey === item.key ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </details>
        </section>

        <section className="rounded-xl bg-[#0a101d] border border-white/10 p-5 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white">GitHub Secrets & Storage Checklist</h2>
          <ol className="flex flex-col gap-2.5 text-xs text-slate-300 leading-relaxed list-decimal list-inside">
            <li>
              Push this repo to a private GitHub repository (2,000 free Linux minutes/month on <span className="font-mono-num">ubuntu-latest</span>).
            </li>
            <li>
              Add <span className="font-mono-num">GEMINI_API_KEY</span> under <span className="text-white">Settings → Secrets and variables → Actions</span> for primary <span className="font-mono-num">Charon</span> human narration. Without it, the pipeline falls back automatically to <span className="font-mono-num">edge-tts&gt;=7.4.3</span> (<span className="font-mono-num">AndrewMultilingualNeural</span>) with vocal mastering.
            </li>
            <li>
              Optional: set repo variables <span className="font-mono-num">GEMINI_TTS_MODEL</span> (defaults to <span className="font-mono-num">gemini-3.8-flash-tts</span>) and <span className="font-mono-num">GEMINI_TTS_VOICE</span> (defaults to <span className="font-mono-num">Charon</span>).
            </li>
            <li>
              Temporary scene chunk artifacts expire after <span className="font-mono-num">1 day</span> to stay well under the 500 MB Actions Artifacts cap.
            </li>
            <li>
              Final QA-checked <span className="font-mono-num">16:9</span> MP4, <span className="font-mono-num">9:16</span> Shorts extracts, and <span className="font-mono-num">youtube_meta.txt</span> publish straight to <span className="text-white">GitHub Releases</span> (2 GiB/file limit).
            </li>
          </ol>
        </section>
        <section className="rounded-xl bg-[#0a101d] border border-white/10 p-5 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white">
            Hybrid Voice Script (Record Just Hook + Verdict)
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Want maximum trust and monetization safety? Record just these two lines in your own voice (~15 seconds total) and keep the rest automated.
          </p>
          <div className="flex flex-col gap-2.5 text-xs">
            <div className="rounded-lg bg-[#050811] border border-white/10 p-3">
              <div className="text-[11px] font-mono-num text-slate-400 mb-1">
                COLD OPEN · {episode.scenes[0]?.id}
              </div>
              <p className="text-slate-100 leading-relaxed">
                “{episode.scenes[0]?.narration || ''}”
              </p>
            </div>
            {episode.scenes.length > 1 && (
              <div className="rounded-lg bg-[#050811] border border-white/10 p-3">
                <div className="text-[11px] font-mono-num text-slate-400 mb-1">
                  MY HONEST TAKE · {episode.scenes[episode.scenes.length - 1]?.id}
                </div>
                <p className="text-slate-100 leading-relaxed">
                  “{episode.scenes[episode.scenes.length - 1]?.narration || ''}”
                </p>
              </div>
            )}
          </div>
          {episode.community_prompt && (
            <div className="text-xs text-slate-300 pt-1">
              <span className="text-slate-400">Pin this comment:</span> “{episode.community_prompt}”
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
