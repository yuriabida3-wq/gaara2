import { useRef, useState } from 'react';
import { Check, Volume2 } from 'lucide-react';
import type { Episode, MusicMood, StylePackId, TtsEngine } from '../../types/episode.ts';
import { FREE_VOICE_OPTIONS, STYLE_PACK_LIST } from '../../lib/styles.ts';
import { MUSIC_MOODS } from '../../lib/catalog.ts';

interface StylesViewProps {
  episode: Episode;
  onUpdateEpisode: (ep: Episode) => void;
}

export function StylesView({ episode, onUpdateEpisode }: StylesViewProps) {
  const activePackId = episode.style_pack || 'editorial_news';
  const activeVoice = episode.voice_profile || { engine: 'gemini' as TtsEngine, voice_id: 'Charon', speed: 1.03 };
  const [auditioningId, setAuditioningId] = useState<string | null>(null);
  const [auditionNote, setAuditionNote] = useState<string>('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handleSelectPack = (id: StylePackId) => {
    const sp = STYLE_PACK_LIST.find((p) => p.id === id);
    if (!sp) return;
    onUpdateEpisode({
      ...episode,
      style_pack: sp.id,
      accent: sp.accent,
      theme: {
        name: sp.name,
        mode: sp.mode,
        bg: sp.bg,
        surface: sp.surface,
        text: sp.text,
        muted: sp.muted,
        accent: sp.accent,
        accent2: sp.accent2,
        font_style: sp.fontStyle,
        visual_style: sp.id === 'paper_sketch' ? 'whiteboard' : sp.id === 'blueprint' ? 'blueprint' : 'editorial_news',
      },
    });
  };

  const handleSelectVoice = (engine: TtsEngine, voice_id: string, label: string) => {
    onUpdateEpisode({
      ...episode,
      tts_voice: voice_id,
      voice_profile: {
        ...activeVoice,
        engine,
        voice_id,
        label,
      },
    });
  };

  const speakBrowserFallback = (voiceId: string, sample: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(sample);
    u.rate = activeVoice.speed || 1.03;
    const voices = window.speechSynthesis.getVoices();
    const match =
      voices.find((v) =>
        voiceId.includes('KE')
          ? /kenya|south africa|en-gb/i.test(`${v.lang} ${v.name}`)
          : voiceId.includes('GB')
          ? /en-gb/i.test(v.lang)
          : /en-us/i.test(v.lang)
      ) || voices.find((v) => /^en/i.test(v.lang));
    if (match) u.voice = match;
    window.speechSynthesis.speak(u);
  };

  const handleAudition = async (engine: TtsEngine, voiceId: string) => {
    const sample =
      episode.scenes[0]?.narration?.slice(0, 220) ||
      'Here is how this voice sounds with warm human studio pacing.';
    setAuditionNote('');
    if (engine === 'gemini') {
      setAuditioningId(voiceId);
      try {
        const resp = await fetch('/api/tts-audition', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: sample,
            voice: voiceId,
            voiceStyle: episode.scenes[0]?.voice_style || '',
          }),
        });
        const data = await resp.json();
        if (resp.ok && data.audioBase64) {
          const bin = atob(data.audioBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
          const url = URL.createObjectURL(blob);
          if (!audioRef.current) audioRef.current = new Audio();
          audioRef.current.src = url;
          await audioRef.current.play();
          setAuditionNote(`Playing real Gemini ${voiceId} (${data.model || 'gemini-3.8-flash-tts'}).`);
          setAuditioningId(null);
          return;
        }
        setAuditionNote(data.error || 'Server GEMINI_API_KEY not set — playing browser preview fallback.');
      } catch {
        setAuditionNote('Playing browser preview fallback.');
      } finally {
        setAuditioningId(null);
      }
    }
    speakBrowserFallback(voiceId, sample);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 py-6 space-y-8">
      {/* 6 Built-In Visual Style Packs */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#F1F5F9]">Built-In Style Packs</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Switch the look of your entire episode instantly — colors, paper/grid textures, caption highlights, and map styling update together in both preview and cloud MP4.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {STYLE_PACK_LIST.map((sp) => {
            const isSelected = sp.id === activePackId;
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => handleSelectPack(sp.id)}
                className={`text-left rounded-xl border overflow-hidden transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#F59E0B] bg-[#161C2A]'
                    : 'border-[#1F2737] bg-[#121722] hover:border-[#2E3A52]'
                }`}
              >
                {/* Live mini visual swatch */}
                <div
                  className={`h-[120px] p-4 flex flex-col justify-between relative ${sp.textureClass}`}
                  style={{ backgroundColor: sp.bg, color: sp.text }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono-num uppercase tracking-wider font-bold" style={{ color: sp.accent }}>
                      {sp.mode} theme
                    </span>
                    {isSelected && (
                      <span className="w-5 h-5 rounded-full bg-[#F59E0B] text-[#0B0E14] flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="font-display font-extrabold text-lg leading-tight">{sp.name}</div>
                    <div className="flex items-center gap-1.5 mt-2">
                      <span className="w-5 h-2 rounded-sm" style={{ backgroundColor: sp.accent }} />
                      <span className="w-5 h-2 rounded-sm" style={{ backgroundColor: sp.accent2 }} />
                      <span className="w-5 h-2 rounded-sm border border-white/20" style={{ backgroundColor: sp.surface }} />
                    </div>
                  </div>
                </div>
                <div className="p-4 space-y-1">
                  <div className="text-xs font-medium text-[#CBD5E1]">{sp.tagline}</div>
                  <div className="text-[11px] text-[#64748B]">Best for: {sp.bestFor}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Locked Voice Profile Picker */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F1F5F9]">Locked Narration Voice</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              One voice saved straight into your episode. Edge-TTS includes free exact word-level timestamps so captions and visual reveals never drift.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#CBD5E1]">
            <span>Speed</span>
            <input
              type="range"
              min={0.85}
              max={1.25}
              step={0.01}
              value={activeVoice.speed ?? 1.03}
              onChange={(e) =>
                onUpdateEpisode({
                  ...episode,
                  voice_profile: {
                    ...activeVoice,
                    speed: Number(e.target.value),
                    rate: `${Number(e.target.value) >= 1 ? '+' : ''}${Math.round((Number(e.target.value) - 1) * 100)}%`,
                  },
                })
              }
              className="nle-scrubber w-28"
            />
            <span className="font-mono-num text-[#F59E0B] w-10">
              {(activeVoice.speed ?? 1.03).toFixed(2)}x
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {FREE_VOICE_OPTIONS.map((v) => {
            const isLocked =
              activeVoice.engine === v.engine && activeVoice.voice_id === v.voice_id;
            return (
              <div
                key={`${v.engine}_${v.voice_id}`}
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                  isLocked
                    ? 'bg-[#161C2A] border-[#F59E0B]'
                    : 'bg-[#121722] border-[#1F2737]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectVoice(v.engine, v.voice_id, v.label)}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <div className="text-sm font-semibold text-[#F1F5F9] truncate">{v.label}</div>
                  <div className="text-[11px] text-[#94A3B8] truncate">{v.tone}</div>
                  <div className="text-[10px] font-mono-num text-[#64748B] mt-0.5">{v.cost}</div>
                </button>
                <button
                  type="button"
                  disabled={auditioningId === v.voice_id}
                  onClick={() => handleAudition(v.engine, v.voice_id)}
                  className="w-8 h-8 rounded-lg bg-[#0B0E14] border border-[#1F2737] hover:border-[#F59E0B] disabled:opacity-50 flex items-center justify-center text-[#CBD5E1] shrink-0 cursor-pointer"
                  title={v.engine === 'gemini' ? 'Audition Gemini voice' : 'Quick voice sample'}
                >
                  <Volume2 className={`w-3.5 h-3.5 ${auditioningId === v.voice_id ? 'animate-pulse text-[#F59E0B]' : ''}`} />
                </button>
              </div>
            );
          })}
        </div>
        {auditionNote && (
          <p className="text-xs text-[#94A3B8]">{auditionNote}</p>
        )}
      </section>

      {/* Music Mood */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-[#F1F5F9]">Background Music Mood</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {MUSIC_MOODS.map((m) => {
            const active = (episode.music_mood || 'doc_minimal') === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onUpdateEpisode({ ...episode, music_mood: m.id as MusicMood })}
                className={`text-left rounded-lg border p-3 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#161C2A] border-[#F59E0B]'
                    : 'bg-[#121722] border-[#1F2737] hover:border-[#2E3A52]'
                }`}
              >
                <div className="text-xs font-semibold text-[#F1F5F9]">{m.label}</div>
                <div className="text-[10px] text-[#94A3B8] mt-1 leading-snug">{m.desc}</div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
