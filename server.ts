import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();
const EPISODES_DIR = path.resolve(ROOT_DIR, 'episodes');

// Shared Gemini client for structured episode script generation
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta Gemini client for TTS auditioning (Fenrir voice)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const SYSTEM_PROMPT = `You are a Principal Motion-Graphics Engineer and YouTube Retention Director for a universal faceless documentary & explainer video studio covering ANY category (tech, AI, space, finance, business, cooking, health, history, science, travel, sports, nature, and breaking news).
Transform the user's verified notes into a strict JSON episode conforming to the schema.

HARD RULES:
1. ZERO fluff intros. Ban "Welcome back", "Hey guys", "In this video", "What's up everyone", "Before we get started", "Smash that like".
2. Scene 1 MUST be type "hook_slam" (2.0-5.5s) opening immediately with contradiction, shock, or measurable stakes, and define open_loop + payoff_scene_id.
3. Pattern interrupt every 5-10 seconds. Vary scene types across: hook_slam, vs_battle, big_stat, bench_race, headline_zoom, terminal_demo, tweet_card, evidence_pan, timeline_node, chapter_bumper. Never repeat the same scene type back-to-back.
4. Always include at least one honest caveat/trade-off in data.caveat ("Show the Catch").
5. ANTI-HALLUCINATION: Extract sources from the pasted notes into sources[] with short IDs ("s1", "s2"...). Every non-bumper scene MUST cite one or more valid IDs from sources[] in source_ids. Do NOT invent numbers, dates, or quotes not supported by the notes; if a note lacks a URL, use the source domain or publisher URL only when explicitly provided, otherwise https://example.com/needs-source-url and flag it inside label.
6. DYNAMIC BACKDROPS & B-ROLL: Set episode backdrop_theme to "auto" (or best fit from "studio", "space", "ai", "finance", "nature"). On every non-bumper scene, provide a concrete 2-4 word filmable stock query in broll_query matching what that scene literally discusses (e.g. "solar panel sunrise", "stock market board", "espresso pour kitchen", "server rack blue light") — avoid abstract words like "concept" or "innovation". Optionally set scene.backdrop_theme if that specific scene shifts setting, and media_kind ("auto", "photo", or "video").
7. If format === "long", tag 3-5 self-contained climax scenes with export_short: true and include a punchy 2-second short_hook (<=90 chars) on each tagged scene.
8. HUMAN SPOKEN NARRATION & VOICE DIRECTION:
   - Write narration strictly for the ear, never like a written blog post: use contractions ("don't", "it's", "here's"), varied rhythm (a crisp 4-word punch followed by a conversational 12-word explanation), and occasional micro-questions.
   - Spell out spoken units and decimals naturally in narration ("two-point-three kilowatt-hour", "twenty-two degrees of freedom") while keeping compact numbers in on-screen data labels.
   - Ban stiff AI filler words ("delve", "testament", "landscape", "game-changer", "revolutionize", "seamless").
   - Add crisp voice_style acting direction on every scene for natural, warm human microphone pacing (no robotic announcer stiffness) compatible with Gemini 3.8 TTS ("Charon" warm documentary / "Fenrir" crisp analyst).
9. THE AI GRID × FARZAD BLUEPRINT & YOUTUBE MONETIZATION ("SWAP TEST"):
   - Populate style_blueprint ("ai_grid_farzad" | "head_to_head" | "deep_explainer" | "post_mortem") to keep structural variety across uploads.
   - Use calm, first-principles unit economics (cost-per-outcome, real bottlenecks) and hook-and-zoom-out framing (micro event → macro implications).
   - For "ai_grid_farzad": cold open + open loop → strip PR hype → repeating Setup→Tension→Payoff proof → decisive "My Honest Take".
   - Always populate signature_test (recurring trademark rubric, e.g. "The Dollar-Per-Solved-Task Test"), creator_pov (defensible human thesis, never bland "time will tell"), voice_mode, and community_prompt (pinned comment debate question).
   - Include at least one primary-receipt scene (evidence_pan, headline_zoom, or tweet_card) grounded in sources[].
10. Include packaging with 3 punchy title_options, thumbnail_text (<=4 words), source-credited description, tags, and honest ai_disclosure_note aligned with YouTube Altered/Synthetic Content disclosure.
11. DYNAMIC THEME & SIMPLE ANIMATED EXPLAINERS: Pick a custom "theme" palette matching the topic mood (DO NOT default to dark neon for every video! Use light paper/cream for explainers, education, science, cooking, health, or finance; parchment for history; dark slate only for cinematic/space/cyber topics). Choose "visual_engine" ("stickman" | "whiteboard" | "kinetic" | "cards"). Keep data.headline punchy (2-5 words max), and set visual_cue (1-4 spoken words), anchor_word (word triggering the reveal), stickman_pose, and icon on each scene so our animation engine explains visually with minimal text.`;

const EPISODE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    title: { type: 'string' },
    slug: { type: 'string' },
    topic: { type: 'string' },
    format: { type: 'string', enum: ['short', 'long'] },
    accent: { type: 'string' },
    visual_engine: { type: 'string', enum: ['auto', 'stickman', 'whiteboard', 'kinetic', 'cards'] },
    theme: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        mode: { type: 'string', enum: ['light', 'dark'] },
        bg: { type: 'string' },
        surface: { type: 'string' },
        text: { type: 'string' },
        muted: { type: 'string' },
        accent: { type: 'string' },
        accent2: { type: 'string' },
        font_style: { type: 'string', enum: ['clean', 'hand', 'editorial', 'bold', 'mono'] },
        visual_style: {
          type: 'string',
          enum: ['stickman_minimal', 'whiteboard', 'storybook', 'kinetic_clean', 'retro_crt', 'tech_dark'],
        },
      },
      required: ['mode', 'bg', 'surface', 'text', 'accent'],
    },
    backdrop_theme: { type: 'string', enum: ['auto', 'studio', 'space', 'ai', 'finance', 'nature'] },
    style_blueprint: {
      type: 'string',
      enum: ['ai_grid_farzad', 'head_to_head', 'deep_explainer', 'post_mortem'],
    },
    voice_mode: {
      type: 'string',
      enum: ['human_only', 'hybrid_intro_outro', 'synthetic_disclosed'],
    },
    signature_test: { type: 'string' },
    creator_pov: { type: 'string' },
    community_prompt: { type: 'string' },
    target_audience: { type: 'string' },
    open_loop: { type: 'string' },
    payoff_scene_id: { type: 'string' },
    sources: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
          publisher: { type: 'string' },
          url: { type: 'string' },
          published_at: { type: 'string' },
        },
        required: ['id', 'label', 'publisher', 'url', 'published_at'],
      },
    },
    packaging: {
      type: 'object',
      properties: {
        title_options: { type: 'array', items: { type: 'string' } },
        thumbnail_text: { type: 'string' },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        ai_disclosure_note: { type: 'string' },
      },
      required: ['title_options', 'thumbnail_text', 'description', 'tags', 'ai_disclosure_note'],
    },
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          type: {
            type: 'string',
            enum: [
              'hook_slam',
              'vs_battle',
              'big_stat',
              'bench_race',
              'headline_zoom',
              'terminal_demo',
              'tweet_card',
              'evidence_pan',
              'timeline_node',
              'chapter_bumper',
            ],
          },
          duration_sec: { type: 'number' },
          chapter: { type: 'string' },
          export_short: { type: 'boolean' },
          short_hook: { type: 'string' },
          voice_style: { type: 'string' },
          sfx: { type: 'string', enum: ['none', 'impact', 'whoosh', 'riser', 'ping'] },
          backdrop_theme: { type: 'string', enum: ['auto', 'studio', 'space', 'ai', 'finance', 'nature'] },
          broll_query: { type: 'string' },
          media_kind: { type: 'string', enum: ['auto', 'photo', 'video'] },
          stickman_pose: {
            type: 'string',
            enum: ['neutral', 'thinking', 'pointing', 'running', 'celebrating', 'shocked', 'shrug'],
          },
          visual_cue: { type: 'string' },
          anchor_word: { type: 'string' },
          icon: {
            type: 'string',
            enum: [
              'auto',
              'none',
              'lightbulb',
              'coin',
              'chart_up',
              'chart_down',
              'clock',
              'robot',
              'rocket',
              'check',
              'cross',
              'warning',
              'factory',
              'soccer',
              'bolt',
              'brain',
              'target',
              'scale',
            ],
          },
          source_ids: { type: 'array', items: { type: 'string' } },
          narration: { type: 'string' },
          data: {
            type: 'object',
            properties: {
              eyebrow: { type: 'string' },
              headline: { type: 'string' },
              subline: { type: 'string' },
              stakes: { type: 'string' },
              verdict: { type: 'string' },
              caveat: { type: 'string' },
              stat_value: { type: 'number' },
              stat_prefix: { type: 'string' },
              stat_suffix: { type: 'string' },
              stat_decimals: { type: 'integer' },
              stat_label: { type: 'string' },
              delta: { type: 'string' },
              ring_percent: { type: 'number' },
              publication: { type: 'string' },
              article_date: { type: 'string' },
              highlight_phrase: { type: 'string' },
              excerpt: { type: 'string' },
              prompt_cmd: { type: 'string' },
              terminal_lines: { type: 'array', items: { type: 'string' } },
              output_badge: { type: 'string' },
              handle: { type: 'string' },
              display_name: { type: 'string' },
              verified: { type: 'boolean' },
              post_date: { type: 'string' },
              quote: { type: 'string' },
              highlight_words: { type: 'string' },
              image_url: { type: 'string' },
              image_caption: { type: 'string' },
              callout_x: { type: 'number' },
              callout_y: { type: 'number' },
              callout_label: { type: 'string' },
              chapter_number: { type: 'string' },
              left: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  subtitle: { type: 'string' },
                  metric_label: { type: 'string' },
                  value: { type: 'number' },
                  max_value: { type: 'number' },
                  unit: { type: 'string' },
                  winner: { type: 'boolean' },
                },
                required: ['name', 'subtitle', 'metric_label', 'value', 'max_value', 'unit'],
              },
              right: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  subtitle: { type: 'string' },
                  metric_label: { type: 'string' },
                  value: { type: 'number' },
                  max_value: { type: 'number' },
                  unit: { type: 'string' },
                  winner: { type: 'boolean' },
                },
                required: ['name', 'subtitle', 'metric_label', 'value', 'max_value', 'unit'],
              },
              rows: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    value: { type: 'number' },
                    max_value: { type: 'number' },
                    unit: { type: 'string' },
                    highlight: { type: 'boolean' },
                    note: { type: 'string' },
                  },
                  required: ['label', 'value', 'max_value', 'unit'],
                },
              },
              steps: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    date: { type: 'string' },
                    title: { type: 'string' },
                    detail: { type: 'string' },
                    active: { type: 'boolean' },
                  },
                  required: ['date', 'title', 'detail'],
                },
              },
            },
            required: ['headline'],
          },
        },
        required: ['id', 'type', 'duration_sec', 'source_ids', 'narration', 'data'],
      },
    },
  },
  required: ['id', 'title', 'slug', 'topic', 'format', 'accent', 'sources', 'packaging', 'scenes'],
};

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

const BROLL_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const BROLL_MAX_CACHE_ENTRIES = 200;
interface BrollCandidate {
  url: string;
  kind: 'image' | 'video';
  source: string;
  author: string;
  title: string;
  width: number;
  height: number;
  score: number;
}
const brollMemoryCache = new Map<string, { ts: number; items: BrollCandidate[] }>();

const BROLL_SPACE_RE =
  /\b(space|starship|spacex|rocket|orbit|orbital|mars|moon|lunar|nasa|booster|raptor|re-?entry|galaxy|planet|satellite|launch|astronaut|asteroid|comet|cosmos|telescope|mechazilla|spacecraft|nebula|heat\s?shield)\b/i;

const BROLL_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'after', 'before',
  'about', 'your', 'their', 'there', 'which', 'would', 'could', 'should', 'what', 'when',
  'where', 'while', 'have', 'been', 'will', 'just', 'like', 'more', 'most', 'very', 'than',
  'then', 'they', 'them', 'also', 'some', 'only', 'make', 'makes', 'made', 'even', 'here',
  'were', 'being', 'does', 'did', 'not', 'but', 'are', 'was', 'can', 'how', 'why', 'who',
  'our', 'its', 'out', 'all', 'any', 'new', 'now', 'one', 'two', 'three', 'first', 'second',
  'next', 'real', 'actually', 'true', 'really', 'video', 'short', 'episode', 'chapter',
]);

const BROLL_CATEGORY_RULES: Array<[string, RegExp]> = [
  ['computer', /\b(ai|llm|claude|gemini|opus|model|code|coding|software|developer|server|chip|gpu|nvidia|cyber|data|algorithm|computer|terminal|quantum|robot|tech)\b/i],
  ['science', /\b(space|rocket|starship|spacex|orbit|mars|moon|nasa|physics|chemistry|lab|research|quantum|atom|telescope|energy|plasma|thermal|science)\b/i],
  ['business', /\b(finance|stock|market|invest|crypto|bitcoin|bank|economy|inflation|price|cost|dollar|billion|million|revenue|profit|ipo|trading|wealth|tax|budget|office|startup|business)\b/i],
  ['health', /\b(health|medical|doctor|hospital|fitness|workout|sleep|brain|mental|medicine|vitamin|diet|nutrition|wellbeing|therapy)\b/i],
  ['food', /\b(food|cook|cooking|recipe|kitchen|meal|chef|coffee|tea|restaurant|baking|pasta|bread|fruit|vegetable)\b/i],
  ['nature', /\b(nature|forest|ocean|sea|river|mountain|wildlife|tree|flower|climate|weather|aurora|sunset|earth|eco|solar|wind|planet)\b/i],
  ['transportation', /\b(car|ev|tesla|truck|train|plane|airplane|aviation|ship|highway|traffic|autonomous|driving|vehicle|flight)\b/i],
  ['industry', /\b(factory|manufacturing|steel|welding|construction|engineering|turbine|industrial|machinery|warehouse)\b/i],
  ['buildings', /\b(city|architecture|skyscraper|bridge|downtown|home|house|apartment|real estate|urban|interior|building)\b/i],
  ['sports', /\b(sport|football|soccer|basketball|tennis|run|running|marathon|athlete|gym|olympic|race)\b/i],
  ['travel', /\b(travel|vacation|airport|beach|island|hotel|passport|tourism|europe|japan|cityscape|adventure)\b/i],
  ['education', /\b(learn|school|university|student|book|study|history|lesson|tutorial|course|library|education)\b/i],
  ['music', /\b(music|song|concert|guitar|piano|studio|audio|podcast|sound|headphone|vinyl)\b/i],
  ['people', /\b(people|team|meeting|crowd|family|portrait|worker|founder|ceo|interview|human)\b/i],
];

function extractBrollKeywords(text: string, maxWords = 4): string {
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !BROLL_STOP_WORDS.has(w) && !/^\d+$/.test(w));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of tokens) {
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length >= maxWords) break;
  }
  return out.join(' ');
}

function detectBrollCategory(text: string): string {
  for (const [cat, re] of BROLL_CATEGORY_RULES) {
    if (re.test(text)) return cat;
  }
  return '';
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

async function fetchBrollJson(url: string, headers: Record<string, string> = {}) {
  const resp = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'TechPulseStudio/5.0 (preview b-roll)', ...headers },
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json();
}

async function queryBrollPool(
  query: string,
  preferVertical: boolean,
  preferVideo: boolean,
  allowNasa: boolean,
  category: string
): Promise<BrollCandidate[]> {
  const key = JSON.stringify({ q: query.toLowerCase(), preferVertical, preferVideo, allowNasa, category });
  const hit = brollMemoryCache.get(key);
  if (hit && Date.now() - hit.ts < BROLL_CACHE_TTL_MS) {
    return hit.items;
  }

  const pixabayKey = process.env.PIXABAY_API_KEY?.trim();
  const pexelsKey = process.env.PEXELS_API_KEY?.trim();
  const pixOrient = preferVertical ? 'vertical' : 'horizontal';
  const pexOrient = preferVertical ? 'portrait' : 'landscape';
  const catParam = category ? `&category=${encodeURIComponent(category)}` : '';

  const tasks: Array<Promise<BrollCandidate[]>> = [];

  if (pixabayKey) {
    tasks.push(
      fetchBrollJson(
        `https://pixabay.com/api/?key=${encodeURIComponent(pixabayKey)}&q=${encodeURIComponent(query)}` +
          `&image_type=photo&orientation=${pixOrient}${catParam}&safesearch=true&order=popular&min_width=800&per_page=8`
      ).then((d) =>
        ((d?.hits || []) as Array<Record<string, unknown>>)
          .map((h) => ({
            url: String(h.largeImageURL || h.webformatURL || ''),
            kind: 'image' as const,
            source: 'Pixabay',
            author: String(h.user || 'Pixabay'),
            title: String(h.tags || query),
            width: Number(h.imageWidth || h.webformatWidth || 0),
            height: Number(h.imageHeight || h.webformatHeight || 0),
            score: 85 + Math.min(25, Math.log10(Number(h.likes || 1) + 1) * 10),
          }))
          .filter((x) => isSafeHttpsUrl(x.url))
      )
    );
    if (preferVideo) {
      tasks.push(
        fetchBrollJson(
          `https://pixabay.com/api/videos/?key=${encodeURIComponent(pixabayKey)}&q=${encodeURIComponent(query)}` +
            `&video_type=film${catParam}&safesearch=true&order=popular&per_page=5`
        ).then((d) =>
          ((d?.hits || []) as Array<Record<string, unknown>>)
            .map((h) => {
              const vids = (h.videos || {}) as Record<string, { url?: string; width?: number; height?: number }>;
              const pick = vids.small?.url ? vids.small : vids.medium?.url ? vids.medium : vids.tiny;
              return {
                url: String(pick?.url || ''),
                kind: 'video' as const,
                source: 'Pixabay Video',
                author: String(h.user || 'Pixabay'),
                title: String(h.tags || query),
                width: Number(pick?.width || 0),
                height: Number(pick?.height || 0),
                score: 105 + Math.min(20, Math.log10(Number(h.likes || 1) + 1) * 8),
              };
            })
            .filter((x) => isSafeHttpsUrl(x.url))
        )
      );
    }
  }

  if (pexelsKey) {
    tasks.push(
      fetchBrollJson(
        `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&orientation=${pexOrient}&per_page=5`,
        { Authorization: pexelsKey }
      ).then((d) =>
        ((d?.photos || []) as Array<Record<string, unknown>>)
          .map((p) => {
            const src = (p.src || {}) as Record<string, string>;
            return {
              url: String(src.large2x || src.large || src.original || ''),
              kind: 'image' as const,
              source: 'Pexels',
              author: String(p.photographer || 'Pexels'),
              title: String(p.alt || query),
              width: Number(p.width || 0),
              height: Number(p.height || 0),
              score: 78,
            };
          })
          .filter((x) => isSafeHttpsUrl(x.url))
      )
    );
  }

  if (allowNasa) {
    tasks.push(
      fetchBrollJson(
        `https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=image&page_size=5`
      ).then((d) => {
        const items = (d?.collection?.items || []) as Array<{
          data?: Array<{ title?: string; center?: string }>;
          links?: Array<{ rel?: string; href?: string }>;
        }>;
        return items
          .map((item) => {
            const meta = item.data?.[0] || {};
            const link = item.links?.find((l) => l.rel === 'preview') || item.links?.[0];
            return {
              url: String(link?.href || ''),
              kind: 'image' as const,
              source: 'NASA',
              author: String(meta.center || 'NASA'),
              title: String(meta.title || query),
              width: 1200,
              height: 900,
              score: 62,
            };
          })
          .filter((x) => isSafeHttpsUrl(x.url));
      })
    );
  }

  // Always include zero-key Wikimedia Commons + Openverse as universal fallbacks
  tasks.push(
    fetchBrollJson(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=6` +
        `&gsrsearch=${encodeURIComponent(query)}&prop=imageinfo&iiprop=url|size&iiurlwidth=1280`
    ).then((d) => {
      const pages = Object.values((d?.query?.pages || {}) as Record<string, { title?: string; imageinfo?: Array<Record<string, unknown>> }>);
      return pages
        .map((p) => {
          const info = p.imageinfo?.[0] || {};
          return {
            url: String(info.thumburl || info.url || ''),
            kind: 'image' as const,
            source: 'Wikimedia',
            author: 'Wikimedia Commons',
            title: String(p.title || query),
            width: Number(info.thumbwidth || info.width || 0),
            height: Number(info.thumbheight || info.height || 0),
            score: 46,
          };
        })
        .filter(
          (x) =>
            isSafeHttpsUrl(x.url) &&
            /\.(jpe?g|png|webp)(\?|$)/i.test(x.url) &&
            !/\.(pdf|djvu|svg|tif|tiff)(\/|$|\?)/i.test(`${x.title} ${x.url}`)
        );
    })
  );

  tasks.push(
    fetchBrollJson(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=6&license_type=commercial`
    ).then((d) =>
      ((d?.results || []) as Array<Record<string, unknown>>)
        .map((r) => ({
          url: String(r.url || r.thumbnail || ''),
          kind: 'image' as const,
          source: 'Openverse',
          author: String(r.creator || 'CC Creator'),
          title: String(r.title || query),
          width: Number(r.width || 0),
          height: Number(r.height || 0),
          score: 40,
        }))
        .filter((x) => isSafeHttpsUrl(x.url))
    )
  );

  const settled = await Promise.allSettled(tasks);
  const pool: BrollCandidate[] = [];
  for (const r of settled) {
    if (r.status === 'fulfilled') pool.push(...r.value);
  }

  pool.forEach((c) => {
    if (c.width > 0 && c.height > 0) {
      const isPortrait = c.height >= c.width;
      if (preferVertical === isPortrait) c.score += 18;
    }
    if (preferVideo && c.kind === 'video') c.score += 18;
  });
  pool.sort((a, b) => b.score - a.score);

  if (pool.length > 0) {
    if (brollMemoryCache.size >= BROLL_MAX_CACHE_ENTRIES) {
      const oldestKey = brollMemoryCache.keys().next().value;
      if (oldestKey) brollMemoryCache.delete(oldestKey);
    }
    brollMemoryCache.set(key, { ts: Date.now(), items: pool });
  }

  return pool;
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      pixabayConfigured: Boolean(process.env.PIXABAY_API_KEY?.trim()),
      pexelsConfigured: Boolean(process.env.PEXELS_API_KEY?.trim()),
      ttsModel: process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts',
      ttsVoice: process.env.GEMINI_TTS_VOICE || 'Charon',
    });
  });

  app.post('/api/broll-resolve', async (req, res) => {
    const ep = req.body?.episode;
    const aspect = req.body?.aspect === '16:9' ? '16:9' : '9:16';
    const preferVertical = aspect === '9:16';
    if (!ep || !Array.isArray(ep.scenes)) {
      return res.status(400).json({ error: 'Provide an episode object with scenes[].' });
    }
    const scenesInput = ep.scenes.slice(0, 30);
    const topicText = String(ep.topic || ep.title || '').slice(0, 200);
    const epCategory = detectBrollCategory(topicText);
    const usedUrls = new Set<string>();
    const results: Record<string, { url: string; kind: 'image' | 'video'; source: string; author: string; query: string; title: string }> = {};

    for (const raw of scenesInput) {
      if (!raw || typeof raw !== 'object') continue;
      const sceneId = String(raw.id || '').slice(0, 80);
      if (!sceneId || raw.type === 'chapter_bumper' || raw.hero_media?.url) continue;

      const sceneText = `${raw.broll_query || ''} ${raw.chapter || ''} ${raw.data?.headline || ''} ${raw.narration || ''}`.slice(0, 500);
      const primaryQuery = String(raw.broll_query || '').trim().slice(0, 120) || extractBrollKeywords(sceneText, 4) || extractBrollKeywords(topicText, 3) || 'abstract dark light';
      const fallbackQuery = extractBrollKeywords(`${raw.chapter || ''} ${topicText}`, 2) || epCategory || 'abstract';
      const category = detectBrollCategory(sceneText) || epCategory;
      const allowNasa = BROLL_SPACE_RE.test(sceneText) || BROLL_SPACE_RE.test(topicText);
      const preferVideo = raw.media_kind === 'video' || (raw.media_kind !== 'photo' && raw.type === 'hook_slam');

      let pool = await queryBrollPool(primaryQuery, preferVertical, preferVideo, allowNasa, category);
      if (pool.length === 0 && fallbackQuery && fallbackQuery !== primaryQuery) {
        pool = await queryBrollPool(fallbackQuery, preferVertical, preferVideo, allowNasa, category);
      }

      const queryTokens = primaryQuery
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 3);
      const ranked = pool
        .map((c) => {
          const hay = `${c.title || ''} ${c.author || ''}`.toLowerCase();
          const hits = queryTokens.filter((t) => hay.includes(t)).length;
          return { ...c, relevance: queryTokens.length ? Math.round((hits / queryTokens.length) * 100) : 70 };
        })
        .sort((a, b) => b.relevance - a.relevance);

      const chosen = ranked.find((c) => !usedUrls.has(c.url)) || ranked[0];
      if (chosen) {
        usedUrls.add(chosen.url);
        results[sceneId] = {
          url: chosen.url,
          kind: chosen.kind,
          source: chosen.source,
          author: chosen.author,
          query: primaryQuery,
          title: chosen.title,
        };
      }
    }

    return res.json({
      aspect,
      scenes: results,
      providers: {
        pixabay: Boolean(process.env.PIXABAY_API_KEY?.trim()),
        pexels: Boolean(process.env.PEXELS_API_KEY?.trim()),
      },
    });
  });

  // Optional user-uploaded asset library (zero uploads required to use built-in studio packs)
  const LIBRARY_DIR = path.resolve(ROOT_DIR, 'public', 'assets', 'library');
  const LIBRARY_CATALOG = path.resolve(LIBRARY_DIR, 'catalog.json');
  const readLibraryCatalog = () => {
    try {
      if (!fs.existsSync(LIBRARY_CATALOG)) return [];
      const parsed = JSON.parse(fs.readFileSync(LIBRARY_CATALOG, 'utf-8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  const writeLibraryCatalog = (items: unknown[]) => {
    fs.mkdirSync(LIBRARY_DIR, { recursive: true });
    fs.writeFileSync(LIBRARY_CATALOG, JSON.stringify(items, null, 2), 'utf-8');
  };

  app.get('/api/library', (_req, res) => {
    res.json({ assets: readLibraryCatalog() });
  });

  app.post(
    '/api/library/upload',
    express.raw({
      type: ['image/*', 'video/*', 'audio/*', 'application/octet-stream'],
      limit: '40mb',
    }),
    (req, res) => {
      if (!Buffer.isBuffer(req.body) || req.body.length < 64) {
        return res.status(400).json({ error: 'Upload a valid media file.' });
      }
      const rawName = typeof req.query.filename === 'string' ? req.query.filename : 'asset.png';
      const parsed = path.parse(path.basename(rawName));
      const allowedExt = /\.(png|jpe?g|webp|gif|svg|mp4|webm|mov|mp3|wav|m4a)$/i;
      const ext = allowedExt.test(parsed.ext) ? parsed.ext.toLowerCase() : '.png';
      const stem = (parsed.name || 'asset').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 42) || 'asset';
      const id = `${stem}-${Date.now().toString(36)}`;
      const safeFilename = `${id}${ext}`;
      const dest = path.resolve(LIBRARY_DIR, safeFilename);
      if (!dest.startsWith(LIBRARY_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid filename.' });
      }
      fs.mkdirSync(LIBRARY_DIR, { recursive: true });
      fs.writeFileSync(dest, req.body);
      const kind = /\.(mp4|webm|mov)$/i.test(ext) ? 'video' : /\.(mp3|wav|m4a)$/i.test(ext) ? 'audio' : 'image';
      const category = typeof req.query.category === 'string' ? req.query.category.slice(0, 40) : 'Custom Uploads';
      const rawTags = typeof req.query.tags === 'string' ? req.query.tags : stem;
      const tags = rawTags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 10);
      const entry = {
        id,
        name: parsed.name || id,
        kind,
        category,
        tags,
        url: `/assets/library/${safeFilename}`,
        license: 'User-uploaded',
        created_at: new Date().toISOString().slice(0, 10),
      };
      const catalog = readLibraryCatalog();
      catalog.unshift(entry);
      writeLibraryCatalog(catalog);
      return res.json({ ok: true, asset: entry });
    }
  );

  app.delete('/api/library/:id', (req, res) => {
    const id = sanitizeId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid asset id.' });
    const catalog = readLibraryCatalog() as Array<{ id: string; url?: string }>;
    const target = catalog.find((a) => a.id === id);
    if (target?.url?.startsWith('/assets/library/')) {
      const f = path.resolve(LIBRARY_DIR, path.basename(target.url));
      if (f.startsWith(LIBRARY_DIR + path.sep) && fs.existsSync(f)) {
        try {
          fs.unlinkSync(f);
        } catch {
          // ignore
        }
      }
    }
    writeLibraryCatalog(catalog.filter((a) => a.id !== id));
    return res.json({ ok: true });
  });

  app.post('/api/footage-search', async (req, res) => {
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 100) : '';
    const query = rawQuery || 'humanoid robot factory';
    const pixabayKey = process.env.PIXABAY_API_KEY?.trim();
    const pexelsKey = process.env.PEXELS_API_KEY?.trim();

    interface VideoHit {
      url: string;
      thumbnail: string;
      source: string;
      author: string;
      title: string;
      duration: number;
      license: string;
    }

    const runVideoSearch = async (qStr: string): Promise<VideoHit[]> => {
      const tasks: Array<Promise<VideoHit[]>> = [];

      if (pixabayKey) {
        tasks.push(
          fetchBrollJson(
            `https://pixabay.com/api/videos/?key=${encodeURIComponent(pixabayKey)}&q=${encodeURIComponent(qStr)}&video_type=film&safesearch=true&order=popular&per_page=8`
          ).then((d) =>
            ((d?.hits || []) as Array<Record<string, unknown>>)
              .map((h) => {
                const vids = (h.videos || {}) as Record<string, { url?: string; thumbnail?: string }>;
                const pick = vids.medium?.url ? vids.medium : vids.small?.url ? vids.small : vids.tiny;
                return {
                  url: String(pick?.url || ''),
                  thumbnail: String(pick?.thumbnail || ''),
                  source: 'Pixabay Video',
                  author: String(h.user || 'Pixabay'),
                  title: String(h.tags || qStr),
                  duration: Number(h.duration || 10),
                  license: 'Pixabay Content License (Royalty-free)',
                };
              })
              .filter((x) => isSafeHttpsUrl(x.url))
          )
        );
      }

      if (pexelsKey) {
        tasks.push(
          fetchBrollJson(
            `https://api.pexels.com/videos/search?query=${encodeURIComponent(qStr)}&per_page=6`,
            { Authorization: pexelsKey }
          ).then((d) =>
            ((d?.videos || []) as Array<Record<string, unknown>>)
              .map((v) => {
                const files = (v.video_files || []) as Array<{ link?: string; width?: number; quality?: string }>;
                const pick = files.find((f) => f.quality === 'hd' && Number(f.width || 0) <= 1920) || files[0];
                const user = (v.user || {}) as { name?: string };
                return {
                  url: String(pick?.link || ''),
                  thumbnail: String(v.image || ''),
                  source: 'Pexels Video',
                  author: String(user.name || 'Pexels'),
                  title: String(v.url || qStr).split('/').filter(Boolean).pop()?.replace(/-/g, ' ') || qStr,
                  duration: Number(v.duration || 10),
                  license: 'Pexels License (Free commercial)',
                };
              })
              .filter((x) => isSafeHttpsUrl(x.url))
          )
        );
      }

      if (BROLL_SPACE_RE.test(qStr) || /\b(robot|humanoid|robotics|mars|rover|iss|launch|rocket|starship|nasa|drone|space)\b/i.test(qStr)) {
        tasks.push(
          fetchBrollJson(
            `https://images-api.nasa.gov/search?q=${encodeURIComponent(qStr)}&media_type=video&page_size=4`
          ).then(async (d) => {
            const items = ((d?.collection?.items || []) as Array<{
              href?: string;
              data?: Array<{ title?: string; center?: string }>;
              links?: Array<{ rel?: string; href?: string }>;
            }>).slice(0, 4);
            const resolved = await Promise.allSettled(
              items.map(async (item) => {
                const meta = item.data?.[0] || {};
                const thumb = (item.links?.find((l) => l.rel === 'preview')?.href || '').replace(/^http:\/\//i, 'https://');
                if (!item.href) return null;
                const safeHref = encodeURI(item.href.replace(/^http:\/\//i, 'https://'));
                if (!isSafeHttpsUrl(safeHref)) return null;
                const assetList = (await fetchBrollJson(safeHref)) as string[];
                const rawMp4 =
                  assetList.find((u) => /~medium\.mp4$/i.test(u)) ||
                  assetList.find((u) => /~small\.mp4$/i.test(u)) ||
                  assetList.find((u) => /\.mp4$/i.test(u));
                if (!rawMp4) return null;
                const mp4 = encodeURI(rawMp4.replace(/^http:\/\//i, 'https://'));
                if (!isSafeHttpsUrl(mp4)) return null;
                return {
                  url: mp4,
                  thumbnail: isSafeHttpsUrl(thumb) ? encodeURI(thumb) : '',
                  source: 'NASA Public Domain',
                  author: String(meta.center || 'NASA'),
                  title: String(meta.title || qStr),
                  duration: 15,
                  license: 'Public domain / NASA',
                };
              })
            );
            return resolved
              .filter((r): r is PromiseFulfilledResult<VideoHit | null> => r.status === 'fulfilled' && Boolean(r.value))
              .map((r) => r.value as VideoHit);
          })
        );
      }

      tasks.push(
        fetchBrollJson(
          `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=8` +
            `&gsrsearch=${encodeURIComponent(`${qStr} filetype:VIDEO`)}&prop=imageinfo&iiprop=url|mime|size`
        ).then((d) => {
          const pages = Object.values((d?.query?.pages || {}) as Record<string, { title?: string; imageinfo?: Array<Record<string, unknown>> }>);
          return pages
            .map((p) => {
              const info = p.imageinfo?.[0] || {};
              const u = String(info.url || '').replace(/^http:\/\//i, 'https://');
              return {
                url: u,
                thumbnail: '',
                source: 'Wikimedia Video',
                author: 'Wikimedia Commons',
                title: String(p.title || qStr).replace(/^File:/i, ''),
                duration: 12,
                license: 'Creative Commons (Wikimedia)',
              };
            })
            .filter((x) => isSafeHttpsUrl(x.url) && /\.(mp4|webm)(\?|$)/i.test(x.url));
        })
      );

      const settled = await Promise.allSettled(tasks);
      const found: VideoHit[] = [];
      for (const s of settled) {
        if (s.status === 'fulfilled') found.push(...s.value);
      }
      return found;
    };

    const words = extractBrollKeywords(query, 4)
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !['dark', 'light', 'real', 'video', 'clip', 'clips'].includes(w));
    const queriesToTry = Array.from(
      new Set([
        query,
        ...(words.length >= 2 ? [words.slice(0, 2).join(' ')] : []),
        ...words,
      ])
    ).slice(0, 4);

    const seenUrls = new Set<string>();
    const clips: VideoHit[] = [];
    for (const qCandidate of queriesToTry) {
      const hits = await runVideoSearch(qCandidate);
      for (const h of hits) {
        if (!seenUrls.has(h.url)) {
          seenUrls.add(h.url);
          clips.push(h);
        }
      }
      if (clips.length >= 6) break;
    }
    return res.json({ query, clips: clips.slice(0, 12) });
  });

  app.get('/api/episodes', (_req, res) => {
    try {
      if (!fs.existsSync(EPISODES_DIR)) {
        return res.json({ episodes: [] });
      }
      const entries = fs.readdirSync(EPISODES_DIR, { withFileTypes: true });
      const list = entries
        .filter((d) => d.isDirectory())
        .map((d) => {
          const epDir = path.resolve(EPISODES_DIR, d.name);
          if (!epDir.startsWith(EPISODES_DIR + path.sep)) return null;
          const epPath = path.join(epDir, 'episode.json');
          const reelPath = path.join(epDir, 'reel.html');
          const hasEp = fs.existsSync(epPath);
          const hasReel = fs.existsSync(reelPath);
          if (!hasEp && !hasReel) return null;
          if (hasEp) {
            try {
              const parsed = JSON.parse(fs.readFileSync(epPath, 'utf-8'));
              return {
                id: d.name,
                title: parsed.title || d.name,
                format: parsed.format || 'long',
                accent: parsed.accent || 'cyan',
                sceneCount: Array.isArray(parsed.scenes) ? parsed.scenes.length : 0,
                is_demo: Boolean(parsed.is_demo),
                hasReel,
              };
            } catch {
              if (!hasReel) return null;
            }
          }
          const reelRaw = fs.readFileSync(reelPath, 'utf-8');
          const titleMatch = reelRaw.match(/<title>([^<]+)<\/title>/i);
          const scenesMatch = reelRaw.match(/window\.SCENES\s*=\s*(\[[\s\S]*?\]);/);
          let sceneCount = 0;
          if (scenesMatch) {
            try {
              const parsedScenes = JSON.parse(scenesMatch[1]);
              if (Array.isArray(parsedScenes)) sceneCount = parsedScenes.length;
            } catch {
              // ignore non-JSON JS array literal
            }
          }
          return {
            id: d.name,
            title: titleMatch ? titleMatch[1].trim() : d.name,
            format: 'short',
            accent: 'amber',
            sceneCount,
            is_demo: false,
            hasReel: true,
          };
        })
        .filter(Boolean);
      return res.json({ episodes: list });
    } catch (err) {
      return res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/episodes/:id', (req, res) => {
    const safeId = sanitizeId(req.params.id);
    if (!safeId || safeId !== req.params.id) {
      return res.status(400).json({ error: 'Invalid episode id.' });
    }
    const target = path.resolve(EPISODES_DIR, safeId, 'episode.json');
    if (!target.startsWith(EPISODES_DIR + path.sep) || !fs.existsSync(target)) {
      return res.status(404).json({ error: 'Episode not found.' });
    }
    try {
      const content = JSON.parse(fs.readFileSync(target, 'utf-8'));
      return res.json({ episode: content });
    } catch (err) {
      return res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/episodes/save', (req, res) => {
    const ep = req.body?.episode;
    if (!ep || typeof ep !== 'object' || !Array.isArray(ep.scenes) || ep.scenes.length === 0) {
      return res.status(400).json({ error: 'Provide a valid episode with at least 1 scene.' });
    }
    const rawId = String(ep.id || '').trim().toLowerCase();
    const safeId = sanitizeId(rawId);
    if (!safeId || safeId.length < 2 || safeId.length > 64) {
      return res.status(400).json({ error: 'Episode id must be 2-64 alphanumeric/hyphen characters.' });
    }
    const epDir = path.resolve(EPISODES_DIR, safeId);
    if (!epDir.startsWith(EPISODES_DIR + path.sep)) {
      return res.status(400).json({ error: 'Invalid episode path.' });
    }
    try {
      fs.mkdirSync(epDir, { recursive: true });
      fs.mkdirSync(path.join(epDir, 'assets', 'sources'), { recursive: true });
      const target = path.join(epDir, 'episode.json');
      const normalized = { ...ep, id: safeId, slug: ep.slug || safeId };
      fs.writeFileSync(target, JSON.stringify(normalized, null, 2) + '\n', 'utf-8');
      return res.json({ ok: true, id: safeId, path: `episodes/${safeId}/episode.json` });
    } catch (err) {
      return res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/episodes/:id/footage', (req, res) => {
    const safeId = sanitizeId(req.params.id);
    if (!safeId || safeId !== req.params.id) {
      return res.status(400).json({ error: 'Invalid episode id.' });
    }
    const epRootDir = path.resolve(EPISODES_DIR, safeId);
    const sourcesDir = path.resolve(epRootDir, 'assets', 'sources');
    const publicDir = path.resolve(ROOT_DIR, 'public', 'assets', 'footage', safeId);
    if (!sourcesDir.startsWith(EPISODES_DIR + path.sep)) {
      return res.status(400).json({ error: 'Invalid path.' });
    }
    try {
      const files: Array<{ name: string; previewUrl: string; sizeBytes: number }> = [];
      const seen = new Set<string>();
      for (const scanDir of [sourcesDir, epRootDir]) {
        if (!fs.existsSync(scanDir)) continue;
        fs.mkdirSync(publicDir, { recursive: true });
        for (const entry of fs.readdirSync(scanDir, { withFileTypes: true })) {
          if (!entry.isFile() || !/\.(mp4|mov|webm|m4v|mkv)$/i.test(entry.name)) continue;
          if (seen.has(entry.name)) continue;
          seen.add(entry.name);
          const srcPath = path.join(scanDir, entry.name);
          const pubPath = path.join(publicDir, entry.name);
          if (!fs.existsSync(pubPath)) {
            try {
              fs.copyFileSync(srcPath, pubPath);
            } catch {
              // Ignore copy failure
            }
          }
          const stat = fs.statSync(srcPath);
          files.push({
            name: entry.name,
            previewUrl: fs.existsSync(pubPath) ? `/assets/footage/${safeId}/${entry.name}` : `/assets/footage/${entry.name}`,
            sizeBytes: stat.size,
          });
        }
      }
      return res.json({ files });
    } catch (err) {
      return res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post(
    '/api/episodes/:id/upload-footage',
    express.raw({
      type: ['video/mp4', 'video/quicktime', 'video/webm', 'application/octet-stream'],
      limit: '60mb',
    }),
    (req, res) => {
      const safeId = sanitizeId(req.params.id);
      if (!safeId || safeId !== req.params.id || safeId.length < 2) {
        return res.status(400).json({ error: 'Invalid episode id.' });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length < 1024) {
        return res.status(400).json({ error: 'Upload a valid video file (at least 1 KB).' });
      }

      const rawName = typeof req.query.filename === 'string' ? req.query.filename : 'clip.mp4';
      const parsed = path.parse(path.basename(rawName));
      const ext = /\.(mp4|mov|webm|m4v)$/i.test(parsed.ext) ? parsed.ext.toLowerCase() : '.mp4';
      const stem = (parsed.name || 'clip').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'clip';
      const safeFilename = `${stem}${ext}`;

      const sourcesDir = path.resolve(EPISODES_DIR, safeId, 'assets', 'sources');
      const publicDir = path.resolve(ROOT_DIR, 'public', 'assets', 'footage', safeId);
      if (!sourcesDir.startsWith(EPISODES_DIR + path.sep) || !publicDir.startsWith(path.resolve(ROOT_DIR, 'public') + path.sep)) {
        return res.status(400).json({ error: 'Invalid target directory.' });
      }

      try {
        fs.mkdirSync(sourcesDir, { recursive: true });
        fs.mkdirSync(publicDir, { recursive: true });
        const repoDest = path.join(sourcesDir, safeFilename);
        const pubDest = path.join(publicDir, safeFilename);
        fs.writeFileSync(repoDest, req.body);
        fs.writeFileSync(pubDest, req.body);
        return res.json({
          ok: true,
          filename: safeFilename,
          previewUrl: `/assets/footage/${safeId}/${safeFilename}`,
          repoPath: `episodes/${safeId}/assets/sources/${safeFilename}`,
          sizeBytes: req.body.length,
        });
      } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
      }
    }
  );

  app.post('/api/generate-episode', async (req, res) => {
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
    const format = req.body?.format === 'short' ? 'short' : 'long';
    const rawAccent = typeof req.body?.accent === 'string' ? req.body.accent.trim() : '';
    const accentOverride = ['cyan', 'red', 'amber', 'violet'].includes(rawAccent) || /^#[0-9a-fA-F]{6}$/.test(rawAccent)
      ? rawAccent
      : '';
    const topicHint = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const rawBlueprint = typeof req.body?.styleBlueprint === 'string' ? req.body.styleBlueprint.trim() : '';
    const styleBlueprintOverride = ['ai_grid_farzad', 'head_to_head', 'deep_explainer', 'post_mortem'].includes(rawBlueprint)
      ? rawBlueprint
      : '';
    const rawVoiceMode = typeof req.body?.voiceMode === 'string' ? req.body.voiceMode.trim() : '';
    const voiceModeOverride = ['human_only', 'hybrid_intro_outro', 'synthetic_disclosed'].includes(rawVoiceMode)
      ? rawVoiceMode
      : '';
    const rawVisualEngine = typeof req.body?.visualEngine === 'string' ? req.body.visualEngine.trim() : '';
    const visualEngineOverride = ['stickman', 'whiteboard', 'kinetic', 'cards'].includes(rawVisualEngine)
      ? rawVisualEngine
      : '';
    const accent = accentOverride || 'auto';
    const styleBlueprint = styleBlueprintOverride || 'auto';
    const voiceMode = voiceModeOverride || 'auto';
    const visualEngine = visualEngineOverride || 'auto';
    const signatureTest = typeof req.body?.signatureTest === 'string' ? req.body.signatureTest.trim().slice(0, 120) : '';

    if (notes.length < 30) {
      return res.status(400).json({
        error: 'Paste at least 30 characters of verified notes, facts, or source bullets.',
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server yet. Add it in Settings > Secrets, or edit the loaded DEMO episode directly.',
      });
    }

    const sceneTarget = format === 'short' ? '6 to 8 punchy scenes (~45-60s total)' : '9 to 12 varied scenes (~50-75s vertical slice / starter chapter)';

    try {
      let rawText = '';
      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: SYSTEM_PROMPT,
          input: `Generate a TechPulse Studio episode JSON.
Target format: ${format}
Target length: ${sceneTarget}
Accent theme: ${accent}
Style blueprint: ${styleBlueprint}
Visual engine: ${visualEngine}
Voice mode: ${voiceMode}
${signatureTest ? `Recurring signature segment/test: ${signatureTest}` : ''}
${topicHint ? `Topic focus: ${topicHint}` : ''}

VERIFIED RESEARCH NOTES:
${notes}`,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: EPISODE_RESPONSE_SCHEMA,
          },
        });
        rawText = interaction.output_text?.trim() || '';
      } catch {
        const fallbackResp = await ai.interactions.create({
          model: 'gemini-4-neon',
          system_instruction: SYSTEM_PROMPT,
          input: `Generate a TechPulse Studio episode JSON.
Target format: ${format}
Target length: ${sceneTarget}
Accent theme: ${accent}
Style blueprint: ${styleBlueprint}
Visual engine: ${visualEngine}
Voice mode: ${voiceMode}
${signatureTest ? `Recurring signature segment/test: ${signatureTest}` : ''}
${topicHint ? `Topic focus: ${topicHint}` : ''}

VERIFIED RESEARCH NOTES:
${notes}`,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: EPISODE_RESPONSE_SCHEMA,
          },
        });
        rawText = fallbackResp.output_text?.trim() || '';
      }

      if (!rawText) {
        return res.status(502).json({ error: 'Model returned an empty response.' });
      }
      const episode = JSON.parse(rawText.replace(/^```(?:json)?\s*|\s*```$/g, '').trim());
      episode.format = format;
      if (accentOverride) episode.accent = accentOverride;
      else if (!episode.accent) episode.accent = 'cyan';
      if (styleBlueprintOverride) episode.style_blueprint = styleBlueprintOverride;
      if (voiceModeOverride) episode.voice_mode = voiceModeOverride;
      if (visualEngineOverride) episode.visual_engine = visualEngineOverride;
      if (signatureTest && !episode.signature_test) episode.signature_test = signatureTest;
      episode.is_demo = false;
      return res.json({ episode });
    } catch (err) {
      const msg = (err as Error)?.message || 'Failed to generate episode.';
      return res.status(502).json({ error: msg });
    }
  });

  const cleanSpokenText = (raw: string): string => {
    return String(raw || '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/(\d+)\s*-\s*DoF\b/gi, '$1 degree-of-freedom')
      .replace(/\bDoF\b/g, 'degrees of freedom')
      .replace(/\$(\d+(?:\.\d+)?)K\s*[–-]\s*\$?(\d+(?:\.\d+)?)K\b/gi, '$1 to $2 thousand dollars')
      .replace(/\$(\d+(?:\.\d+)?)K\b/gi, '$1 thousand dollars')
      .replace(/\bkWh\b/g, 'kilowatt-hour')
      .replace(/\bkW\b/g, 'kilowatt')
      .replace(/\bkg\b/g, 'kilograms')
      .replace(/\bcm\b/g, 'centimeters')
      .replace(/\bfps\b/gi, 'frames per second')
      .replace(/~(\d+)/g, 'roughly $1')
      .replace(/\s+[—–-]{1,2}\s+/g, '... ');
  };

  const injectNaturalBreaths = (spoken: string): string => {
    const words = spoken.split(/\s+/).filter(Boolean);
    if (words.length < 12 || spoken.includes('<breath>')) return spoken;
    const parts = spoken.split(/(?<=[.!?])\s+(?=[A-Z])/);
    if (parts.length >= 2 && parts[0].split(/\s+/).length >= 4) {
      return `${parts[0]} <breath> ${parts.slice(1).join(' ')}`;
    }
    return spoken;
  };

  app.post('/api/tts-audition', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const sceneDirection =
      typeof req.body?.voiceStyle === 'string' && req.body.voiceStyle.trim()
        ? req.body.voiceStyle.trim()
        : '';
    const voice =
      typeof req.body?.voice === 'string' &&
      ['Charon', 'Fenrir', 'Kore', 'Puck', 'Zephyr'].includes(req.body.voice)
        ? req.body.voice
        : 'Charon';

    if (!rawText) {
      return res.status(400).json({ error: 'Provide narration text to audition.' });
    }
    if (rawText.length > 1400) {
      return res.status(400).json({ error: 'Audition text must be 1,400 characters or fewer.' });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to audition human narration.',
      });
    }

    const basePersona =
      'Natural human creator speaking calmly and thoughtfully close to a studio microphone — warm chest resonance, subtle conversational pauses, relaxed emphasis on key numbers, zero radio-announcer stiffness or robotic cadence';
    const voiceStyle = sceneDirection ? `${basePersona}. Beat direction: ${sceneDirection}` : basePersona;
    const spoken = cleanSpokenText(rawText);

    const requestedModel = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';
    const primaryModel = requestedModel.startsWith('gemini-3.8-')
      ? requestedModel
      : 'gemini-3.8-flash-tts';
    const modelCandidates = Array.from(new Set([primaryModel, 'gemini-3.8-flash-lite-tts']));

    let lastErr = 'TTS audition failed.';
    for (const sdkModel of modelCandidates) {
      try {
        const inputText = sdkModel === 'gemini-3.8-flash-tts' ? injectNaturalBreaths(spoken) : spoken;
        const interaction = await audioAi.interactions.create({
          model: sdkModel,
          input: [
            {
              type: 'text',
              text: inputText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: voiceStyle,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: 'en-US',
                voice,
              },
            ],
          },
          store: false,
        });

        const audio = interaction.output_audio;
        if (audio?.data) {
          return res.json({
            audioBase64: audio.data,
            mimeType: audio.mime_type || 'audio/wav',
            voice,
            model: sdkModel,
          });
        }
      } catch (err) {
        lastErr = (err as Error)?.message || lastErr;
      }
    }
    return res.status(502).json({ error: lastErr });
  });

  const wrapPcmAsWavIfNeeded = (rawBuf: Buffer): { wavBuf: Buffer; durationSec: number } => {
    if (rawBuf.length >= 44 && rawBuf.subarray(0, 4).toString('ascii') === 'RIFF') {
      const byteRate = rawBuf.readUInt32LE(28) || 48000;
      let dataSize = rawBuf.length - 44;
      for (let off = 12; off + 8 <= Math.min(rawBuf.length, 256); ) {
        const chunkId = rawBuf.subarray(off, off + 4).toString('ascii');
        const chunkSize = rawBuf.readUInt32LE(off + 4);
        if (chunkId === 'data') {
          dataSize = chunkSize;
          break;
        }
        off += 8 + chunkSize;
      }
      const durationSec = Math.max(0.4, Math.round((dataSize / byteRate) * 1000) / 1000);
      return { wavBuf: rawBuf, durationSec };
    }
    const sampleRate = 24000;
    const channels = 1;
    const bitsPerSample = 16;
    const byteRate = sampleRate * channels * (bitsPerSample / 8);
    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + rawBuf.length, 4);
    header.write('WAVE', 8);
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(channels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(byteRate, 28);
    header.writeUInt16LE(channels * (bitsPerSample / 8), 32);
    header.writeUInt16LE(bitsPerSample, 34);
    header.write('data', 36);
    header.writeUInt32LE(rawBuf.length, 40);
    const wavBuf = Buffer.concat([header, rawBuf]);
    const durationSec = Math.max(0.4, Math.round((rawBuf.length / byteRate) * 1000) / 1000);
    return { wavBuf, durationSec };
  };

  app.post('/api/tts-reel', async (req, res) => {
    const rawScenes = Array.isArray(req.body?.scenes) ? req.body.scenes.slice(0, 18) : [];
    const voice =
      typeof req.body?.voice === 'string' &&
      ['Charon', 'Fenrir', 'Kore', 'Puck', 'Zephyr'].includes(req.body.voice)
        ? req.body.voice
        : 'Charon';

    if (rawScenes.length === 0) {
      return res.status(400).json({ error: 'Provide scenes[] with narration text.' });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server yet.',
      });
    }

    const basePersona =
      'Natural human creator speaking calmly and thoughtfully close to a studio microphone — warm chest resonance, subtle conversational pauses, relaxed emphasis on key numbers, clear enunciation through the final word';
    const requestedModel = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';
    const primaryModel = requestedModel.startsWith('gemini-3.8-') ? requestedModel : 'gemini-3.8-flash-tts';
    const modelCandidates = Array.from(new Set([primaryModel, 'gemini-3.8-flash-lite-tts']));

    const clips: Array<{ id: string; audioBase64: string; mimeType: string; durationSec: number }> = [];
    const durations: number[] = [];
    let usedModel = primaryModel;

    try {
      for (let i = 0; i < rawScenes.length; i++) {
        const sc = rawScenes[i] || {};
        const id = String(sc.id || `scene_${i + 1}`);
        const text = cleanSpokenText(String(sc.narration || sc.narasi || sc.text || ''));
        const sceneDir = typeof sc.voice_style === 'string' && sc.voice_style.trim() ? sc.voice_style.trim() : '';
        const fallbackDur = Math.max(1.5, Number(sc.duration || sc.dur || 3.5));

        if (!text) {
          clips.push({ id, audioBase64: '', mimeType: 'audio/wav', durationSec: fallbackDur });
          durations.push(fallbackDur);
          continue;
        }

        let synthAudio: { wavBuf: Buffer; durationSec: number } | null = null;
        let lastErr = '';
        for (const sdkModel of modelCandidates) {
          try {
            const voiceStyle = sceneDir ? `${basePersona}. Beat direction: ${sceneDir}` : basePersona;
            const interaction = await audioAi.interactions.create({
              model: sdkModel,
              input: [
                {
                  type: 'text',
                  text,
                  annotations: [{ type: 'speech_metadata', style: voiceStyle }],
                },
              ],
              response_format: { type: 'audio' },
              generation_config: { speech_config: [{ language: 'en-US', voice }] },
              store: false,
            });
            const dataB64 = interaction.output_audio?.data;
            if (dataB64) {
              const rawBuf = Buffer.from(dataB64, 'base64');
              synthAudio = wrapPcmAsWavIfNeeded(rawBuf);
              usedModel = sdkModel;
              break;
            }
          } catch (err) {
            lastErr = (err as Error)?.message || 'TTS request error';
          }
        }

        if (!synthAudio) {
          return res.status(502).json({ error: `Gemini TTS failed on scene "${id}": ${lastErr}` });
        }

        const sceneDur = Math.max(1.5, Math.round((synthAudio.durationSec + 0.36) * 100) / 100);
        clips.push({
          id,
          audioBase64: synthAudio.wavBuf.toString('base64'),
          mimeType: 'audio/wav',
          durationSec: sceneDur,
        });
        durations.push(sceneDur);
      }

      return res.json({ voice, model: usedModel, clips, durations });
    } catch (err) {
      return res.status(502).json({ error: (err as Error)?.message || 'Batch TTS synthesis failed.' });
    }
  });

  app.post('/api/generate-html-reel', async (req, res) => {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 200) : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 6000) : '';
    const aspect = req.body?.aspect === '16:9' ? '16:9' : '9:16';
    const voice = typeof req.body?.voice === 'string' && req.body.voice.trim() ? req.body.voice.trim() : 'Charon';
    const bg = typeof req.body?.bg === 'string' ? req.body.bg : '#0E131D';
    const accent = typeof req.body?.accent === 'string' ? req.body.accent : '#F59E0B';
    const accent2 = typeof req.body?.accent2 === 'string' ? req.body.accent2 : '#38BDF8';

    if (!topic && notes.length < 20) {
      return res.status(400).json({ error: 'Provide a topic or at least 20 characters of notes.' });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server yet. Copy the HTML Master Prompt to any external AI, or add GEMINI_API_KEY in Secrets.',
      });
    }

    const dims = aspect === '9:16' ? '1080×1920 vertical canvas' : '1920×1080 widescreen canvas';
    const htmlPrompt = `You are a senior motion-graphics engineer. Write ONE complete self-contained <!doctype html> animation reel file (no external CDNs) for a ${dims}.
Topic: ${topic || 'Visual Explainer'}
${notes ? `Notes / Facts:\n${notes}\n` : ''}
Colors: background=${bg}, primary accent=${accent}, secondary accent=${accent2}, text=#F8FAFC.
Locked Voice: ${voice}

MUST IMPLEMENT EXACT CONTRACT:
1. window.SCENES = [ { id, narration, voice_style, dur }, ... ] (5-7 tight human spoken scenes).
2. window.setTimeline = function(durations) { ... } computing STARTS, DURS, window.TOTAL. Call window.setTimeline(window.SCENES.map(s => s.dur)) at startup.
3. window.seek = function(t) { ... } rendering strictly as a pure deterministic function of time t (seconds) on <canvas id="stage">. NEVER use requestAnimationFrame or setInterval inside seek.
4. Make every beat rich and alive: die-cut white-bordered sticker badges popping with easeOutBack, expressive animated mascot/character or vector icons (blinking/bouncing/mouth movement), animated bars/counters/diagrams, and crisp word-by-word bottom subtitles.
Output ONLY the raw <!doctype html>...</html> file.`;

    for (const model of ['gemini-helium', 'gemini-4-neon']) {
      try {
        const interaction = await ai.interactions.create({
          model,
          input: htmlPrompt,
          store: false,
        });
        const out = (interaction.output_text || '').trim();
        const docMatch = out.match(/<!doctype\s+html[\s\S]*?<\/html>/i) || out.match(/<html[\s\S]*?<\/html>/i);
        if (docMatch) {
          return res.json({ html: docMatch[0], model });
        }
      } catch {
        // try next model
      }
    }
    return res.status(502).json({ error: 'Could not generate a valid HTML reel from Gemini.' });
  });

  app.post('/api/reels/save', (req, res) => {
    const rawId = String(req.body?.id || '').trim().toLowerCase();
    const html = typeof req.body?.html === 'string' ? req.body.html : '';
    const safeId = sanitizeId(rawId);
    if (!safeId || safeId.length < 2 || safeId.length > 64) {
      return res.status(400).json({ error: 'Reel id must be 2-64 alphanumeric/hyphen characters.' });
    }
    if (!html || !/<html/i.test(html)) {
      return res.status(400).json({ error: 'Provide valid HTML content.' });
    }
    const epDir = path.resolve(EPISODES_DIR, safeId);
    if (!epDir.startsWith(EPISODES_DIR + path.sep)) {
      return res.status(400).json({ error: 'Invalid episode path.' });
    }
    try {
      fs.mkdirSync(epDir, { recursive: true });
      const target = path.join(epDir, 'reel.html');
      fs.writeFileSync(target, html, 'utf-8');
      return res.json({ ok: true, id: safeId, path: `episodes/${safeId}/reel.html` });
    } catch (err) {
      return res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/reels/:id', (req, res) => {
    const safeId = sanitizeId(req.params.id);
    if (!safeId || safeId !== req.params.id) {
      return res.status(400).json({ error: 'Invalid reel id.' });
    }
    const target = path.resolve(EPISODES_DIR, safeId, 'reel.html');
    if (!target.startsWith(EPISODES_DIR + path.sep) || !fs.existsSync(target)) {
      return res.status(404).json({ error: 'Saved reel.html not found.' });
    }
    return res.json({ id: safeId, html: fs.readFileSync(target, 'utf-8') });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const publicDir = path.resolve(ROOT_DIR, 'public');
    const distDir = path.resolve(ROOT_DIR, 'dist');
    if (fs.existsSync(publicDir)) {
      app.use(express.static(publicDir));
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TechPulse Studio listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error(err);
  process.exit(1);
});
