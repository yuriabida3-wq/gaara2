import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Download,
  Save,
  ExternalLink,
  Copy,
  Check,
  Lock,
  Terminal,
} from 'lucide-react';
import type { Episode } from '../../types/episode.ts';
import {
  formatTimestamp,
  generateBriefMarkdown,
  generateYouTubeMeta,
  validateEpisode,
} from '../../lib/validate.ts';
import { episodeToStoryScript } from '../../lib/storyScript.ts';
import { compileEpisodeToHtmlReel } from '../../lib/compileHtmlReel.ts';

interface ExportViewProps {
  episode: Episode;
  onRefreshWorkspaceEpisodes: () => void;
}

const REPO_STORAGE_KEY = 'techpulse_github_repo_slug';

function downloadText(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ExportView({ episode, onRefreshWorkspaceEpisodes }: ExportViewProps) {
  const [repoSlug, setRepoSlug] = useState<string>(() => {
    try {
      return window.localStorage.getItem(REPO_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const report = useMemo(() => validateEpisode(episode), [episode]);
  const vp = episode.voice_profile;
  const cleanSlug = repoSlug.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');

  const htmlReelOutput = useMemo(
    () =>
      episode.reel_html ||
      compileEpisodeToHtmlReel(episode, episode.format === 'short' ? '9:16' : '16:9'),
    [episode]
  );

  const handleRepoChange = (val: string) => {
    setRepoSlug(val);
    try {
      window.localStorage.setItem(REPO_STORAGE_KEY, val);
    } catch {
      // ignore storage restrictions
    }
  };

  const handleSaveWorkspace = async () => {
    setSaving(true);
    setSaveMessage('');
    try {
      const [epResp, reelResp] = await Promise.all([
        fetch('/api/episodes/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ episode }),
        }),
        fetch('/api/reels/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: episode.id, html: htmlReelOutput }),
        }),
      ]);
      const data = await epResp.json();
      if (epResp.ok && reelResp.ok) {
        setSaveMessage(
          `Saved episodes/${data.id || episode.id}/episode.json and reel.html`
        );
        onRefreshWorkspaceEpisodes();
      } else {
        setSaveMessage(data.error || 'Could not save episode.');
      }
    } catch {
      setSaveMessage('Network error while saving episode.');
    } finally {
      setSaving(false);
    }
  };

  const localCmd = `npm run render:local -- episodes/${episode.id} --aspect ${episode.format === 'short' ? '9:16' : '16:9'} --tts ${vp?.engine || 'auto'} --voice ${vp?.voice_id || 'Charon'}`;
  const renderCommand = `gh workflow run render-episode.yml -f episode_id=${episode.id} -f aspect=both -f visual_engine=hybrid -f tts_engine=${vp?.engine || 'auto'} -f tts_voice=${vp?.voice_id || 'Charon'}`;

  const handleCopyCommand = async (key: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(key);
      window.setTimeout(() => setCopiedCmd((cur) => (cur === key ? null : cur)), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-5 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#F1F5F9]">Save & Export Episode</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Saves both episode.json and deterministic reel.html so local Chromium renders and GitHub Actions produce identical MP4s.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSaveWorkspace}
          disabled={saving}
          className="h-10 px-5 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0E14] font-semibold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save to Workspace'}
        </button>
      </div>

      {saveMessage && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-200">
          {saveMessage}
        </div>
      )}

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#121722] border border-[#1F2737] rounded-xl p-4">
          <div className="text-[11px] text-[#94A3B8]">Beats</div>
          <div className="font-mono-num text-2xl font-bold text-[#F1F5F9] mt-0.5">{report.stats.scene_count}</div>
        </div>
        <div className="bg-[#121722] border border-[#1F2737] rounded-xl p-4">
          <div className="text-[11px] text-[#94A3B8]">Runtime</div>
          <div className="font-mono-num text-2xl font-bold text-[#F1F5F9] mt-0.5">
            {formatTimestamp(report.stats.total_duration_sec)}
          </div>
        </div>
        <div className="bg-[#121722] border border-[#1F2737] rounded-xl p-4">
          <div className="text-[11px] text-[#94A3B8]">Locked Media</div>
          <div className="font-mono-num text-2xl font-bold text-emerald-400 mt-0.5">
            {report.stats.locked_media_count}
          </div>
        </div>
        <div className="bg-[#121722] border border-[#1F2737] rounded-xl p-4">
          <div className="text-[11px] text-[#94A3B8]">Quality Check</div>
          <div className="font-mono-num text-2xl font-bold text-[#F59E0B] mt-0.5">
            {report.stats.originality_score}%
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Quality Checklist + Voice Parity */}
        <section className="lg:col-span-6 bg-[#121722] border border-[#1F2737] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#F1F5F9]">Readiness Checklist</h3>
            <span className="text-xs font-mono-num text-[#94A3B8]">
              {report.errors.length} error(s) · {report.warnings.length} tip(s)
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[#0B0E14] border border-[#1F2737] flex items-center gap-3">
            <Lock className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <div className="text-xs">
              <div className="font-semibold text-[#F1F5F9]">
                Locked Voice: {vp?.engine || 'gemini'} / {vp?.voice_id || 'Charon'}
              </div>
              <div className="text-[#94A3B8]">
                {vp?.engine === 'edge'
                  ? 'Free keyless Edge-TTS with exact WordBoundary timestamps.'
                  : 'Gemini primary narration with Whisper word sync & generous tail preservation (never clips final words).'}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {report.originality_checks.map((c) => (
              <div key={c.id} className="flex items-start gap-2.5 text-xs">
                {c.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className={c.passed ? 'text-[#F1F5F9] font-medium' : 'text-amber-200 font-medium'}>
                    {c.label}
                  </div>
                  {!c.passed && <div className="text-[#94A3B8]">{c.hint}</div>}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right: Downloads & Local + Cloud Rendering */}
        <section className="lg:col-span-6 bg-[#121722] border border-[#1F2737] rounded-xl p-5 space-y-5">
          <div className="space-y-2.5">
            <h3 className="font-display text-base font-bold text-[#F1F5F9]">Download Files</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => downloadText(`${episode.id}_reel.html`, htmlReelOutput, 'text/html;charset=utf-8')}
                className="h-9 px-3 rounded-lg bg-[#0B0E14] hover:bg-[#1E293B] border border-[#F59E0B]/60 text-xs font-semibold text-[#F1F5F9] flex items-center justify-center gap-2 cursor-pointer col-span-2"
              >
                <Download className="w-3.5 h-3.5 text-[#F59E0B]" />
                Standalone HTML Reel (reel.html)
              </button>
              <button
                type="button"
                onClick={() => downloadText(`${episode.id}.json`, JSON.stringify(episode, null, 2), 'application/json')}
                className="h-9 px-3 rounded-lg bg-[#0B0E14] hover:bg-[#1E293B] border border-[#2E3A52] text-xs font-semibold text-[#F1F5F9] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#F59E0B]" />
                episode.json
              </button>
              <button
                type="button"
                onClick={() => downloadText(`${episode.id}.storyscript.txt`, episodeToStoryScript(episode))}
                className="h-9 px-3 rounded-lg bg-[#0B0E14] hover:bg-[#1E293B] border border-[#2E3A52] text-xs font-semibold text-[#F1F5F9] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#F59E0B]" />
                StoryScript
              </button>
              <button
                type="button"
                onClick={() => downloadText(`${episode.id}_youtube_meta.txt`, generateYouTubeMeta(episode))}
                className="h-9 px-3 rounded-lg bg-[#0B0E14] hover:bg-[#1E293B] border border-[#2E3A52] text-xs font-semibold text-[#F1F5F9] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-sky-400" />
                YouTube Meta
              </button>
              <button
                type="button"
                onClick={() => downloadText(`${episode.id}_brief.md`, generateBriefMarkdown(episode))}
                className="h-9 px-3 rounded-lg bg-[#0B0E14] hover:bg-[#1E293B] border border-[#2E3A52] text-xs font-semibold text-[#F1F5F9] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-sky-400" />
                Brief (.md)
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#1F2737] space-y-2.5">
            <h3 className="font-display text-sm font-bold text-[#F1F5F9] flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#F59E0B]" />
              Fast Local Render (Chromium + FFmpeg)
            </h3>
            <div className="bg-[#0B0E14] border border-[#1F2737] rounded-lg p-3 space-y-2">
              <div className="text-[11px] font-mono-num text-[#CBD5E1] break-all leading-relaxed">
                {localCmd}
              </div>
              <button
                type="button"
                onClick={() => handleCopyCommand('local', localCmd)}
                className="h-7 px-3 rounded bg-[#1E293B] hover:bg-[#2E3A52] text-[11px] font-semibold text-[#F1F5F9] flex items-center gap-1.5 cursor-pointer"
              >
                {copiedCmd === 'local' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copiedCmd === 'local' ? 'Copied Local Command' : 'Copy Local Render Command'}
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#1F2737] space-y-3">
            <h3 className="font-display text-sm font-bold text-[#F1F5F9]">
              Cloud Render (GitHub Actions)
            </h3>
            <label className="block space-y-1">
              <span className="text-[11px] text-[#94A3B8]">Your GitHub Repository (owner/repo)</span>
              <input
                type="text"
                value={repoSlug}
                onChange={(e) => handleRepoChange(e.target.value)}
                placeholder="your-username/your-studio-repo"
                className="w-full h-9 px-3 rounded-lg bg-[#0B0E14] border border-[#1F2737] text-xs font-mono-num text-[#F1F5F9]"
              />
            </label>

            <div className="bg-[#0B0E14] border border-[#1F2737] rounded-lg p-3 space-y-2">
              <div className="text-[11px] font-mono-num text-[#CBD5E1] break-all leading-relaxed">
                {renderCommand}
              </div>
              <button
                type="button"
                onClick={() => handleCopyCommand('cloud', renderCommand)}
                className="h-7 px-3 rounded bg-[#1E293B] hover:bg-[#2E3A52] text-[11px] font-semibold text-[#F1F5F9] flex items-center gap-1.5 cursor-pointer"
              >
                {copiedCmd === 'cloud' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copiedCmd === 'cloud' ? 'Copied CLI Command' : 'Copy Cloud Trigger Command'}
              </button>
            </div>

            {cleanSlug && /^[^/\s]+\/[^/\s]+$/.test(cleanSlug) && (
              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://github.com/${cleanSlug}/actions/workflows/render-episode.yml`}
                  target="_blank"
                  rel="noreferrer"
                  className="h-8 px-3 rounded-lg bg-[#1E293B] hover:bg-[#F59E0B] hover:text-[#0B0E14] text-xs font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Render Action
                </a>
                <a
                  href={`https://github.com/${cleanSlug}/releases`}
                  target="_blank"
                  rel="noreferrer"
                  className="h-8 px-3 rounded-lg bg-[#1E293B] hover:bg-[#F59E0B] hover:text-[#0B0E14] text-xs font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  View Rendered MP4s
                </a>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
