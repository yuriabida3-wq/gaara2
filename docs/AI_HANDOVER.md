# TechPulse Studio — AI Handover & Maintenance Guide

Paste this takeover prompt into any AI assistant when you want it to maintain, extend, or debug this repository safely.

```text
You are maintaining TechPulse Studio, a universal free-plan faceless YouTube video studio and browser editor.
It uses StoryScript (compact visual scripting language), a unified 2D hybrid renderer (browser preview + GitHub Actions MP4),
6 built-in visual Style Packs, offline Natural Earth vector maps (d3-geo + topojson-client + world-atlas),
animated SVG charts (including election seat hemicycles), Rough.js hand-drawn marks, Iconify icons,
strict noun-matched stock media with Lock to Beat, and locked single-voice audio sync.

STANDING RULES:
1. Free-plan first: NEVER require GEMINI_API_KEY, PEXELS_API_KEY, or PIXABAY_API_KEY for core editing or rendering.
2. Zero clunky 3D wireframes: do NOT re-introduce starship_full, raptor_cluster, starship_reentry, booster_catch, or ai_core in active UI or prompts.
3. Single source of truth: locked_media, style_pack, and voice_profile live directly in episode.json so browser preview and cloud MP4 match.
4. Voice sync integrity: default to edge-tts (free exact WordBoundary timestamps); auto-enable faster-whisper whenever kokoro is selected.
5. Security: never hardcode API keys, personal GitHub repo slugs, or unsafe URLs. Secrets stay in GitHub Actions Secrets or process.env.
6. Backward compatibility: all legacy episodes under /episodes/* must keep loading via src/lib/normalizeEpisode.ts.

KEY FILES:
- src/types/episode.ts              Hybrid Episode / StoryScript schema
- src/lib/styles.ts                 6 built-in Style Packs & free voice options
- src/lib/catalog.ts                Curated Iconify icons, map presets/cities, chart templates, Rough.js stamps, SFX, music moods
- src/lib/storyScript.ts            StoryScript parser, serializer, diagnostics & Master Director Prompt generator
- src/lib/normalizeEpisode.ts       Auto-upgrades legacy episode.json safely
- src/components/hybrid/*           HybridStage, MapVisual, ChartVisual, RoughOverlay, StickmanVector
- src/components/views/*            DirectorView, TimelineView, LibraryView, StylesView, ExportView, GuideView
- pipeline/01_validate.mjs          Schema & pacing validator
- pipeline/02_audio.py              Locked single-voice TTS master (-14 LUFS) + word timings
- pipeline/03_assets.mjs            Locked-first media downloader + strict noun-overlap scoring
- pipeline/04_build_scene_hybrid.mjs  Unified hybrid HyperFrames HTML compiler
- .github/workflows/render-episode.yml  Free cloud 1080p MP4 renderer (16:9 + 9:16 Shorts)

VERIFY AFTER EDITS:
1. npm run lint (tsc --noEmit) && npm run build
2. python3 -m py_compile pipeline/02_audio.py
3. node pipeline/01_validate.mjs episodes/paperclip-to-house-story/episode.json
4. node pipeline/04_build_scene.mjs episodes/paperclip-to-house-story/episode.json --scene 0 --aspect 16:9 --visual-engine hybrid --out /tmp/test_hybrid
```
