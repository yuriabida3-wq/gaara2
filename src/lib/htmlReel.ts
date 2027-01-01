import type { StylePackId } from '../types/episode.ts';
import { getStylePack } from './styles.ts';

export interface ExtractedHtmlScene {
  id: string;
  narration: string;
  voice_style?: string;
  duration: number;
  headline?: string;
  type?: string;
}

export interface HtmlReelExtraction {
  ok: boolean;
  html: string;
  title: string;
  scenes: ExtractedHtmlScene[];
  hasSeek: boolean;
  hasSetTimeline: boolean;
  hasScenesArray: boolean;
  totalDuration: number;
  warnings: string[];
  error?: string;
}

const PROMPT_SIGNATURES = [
  'TECHPULSE_HTML_REEL_MASTER_PROMPT_V1',
  'STRICT ANIMATION CONTRACT FOR AI',
  'PASTE THIS ENTIRE PROMPT INTO ANY AI',
];

/**
 * Pure lexical extractor for static `window.SCENES = [...]` arrays in pasted HTML.
 * Never executes arbitrary `<script>` code in the Studio's own origin.
 */
function parseScenesStatically(html: string): ExtractedHtmlScene[] {
  const assignRe = /(?:window\.)?SCENES\s*=\s*\[/g;
  let lastMatch: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = assignRe.exec(html)) !== null) {
    lastMatch = m;
  }
  if (!lastMatch) return [];

  const startIdx = lastMatch.index + lastMatch[0].length - 1;
  let depth = 0;
  let inStr: string | null = null;
  let escaped = false;
  let endIdx = -1;

  for (let i = startIdx; i < html.length; i++) {
    const ch = html[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (inStr === '`' && ch === '$' && html[i + 1] === '{') {
        // Skip template expression cleanly
        i++;
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }
    if (ch === '/' && html[i + 1] === '/') {
      const nl = html.indexOf('\n', i);
      i = nl === -1 ? html.length : nl;
      continue;
    }
    if (ch === '/' && html[i + 1] === '*') {
      const close = html.indexOf('*/', i + 2);
      i = close === -1 ? html.length : close + 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inStr = ch;
      continue;
    }
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) {
        endIdx = i + 1;
        break;
      }
    }
  }
  if (endIdx === -1) return [];

  const arrayLiteral = html.slice(startIdx, endIdx);

  // Split top-level `{ ... }` object elements inside `[ ... ]`
  const objects: string[] = [];
  let objDepth = 0;
  let objStart = -1;
  inStr = null;
  escaped = false;
  for (let i = 1; i < arrayLiteral.length - 1; i++) {
    const ch = arrayLiteral[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inStr = ch;
      continue;
    }
    if (ch === '{') {
      if (objDepth === 0) objStart = i;
      objDepth++;
    } else if (ch === '}') {
      objDepth--;
      if (objDepth === 0 && objStart !== -1) {
        objects.push(arrayLiteral.slice(objStart, i + 1));
        objStart = -1;
      }
    }
  }

  const readStringField = (objText: string, keys: string[]): string => {
    for (const k of keys) {
      const re = new RegExp(
        `(?:["']?${k}["']?)\\s*:\\s*(?:"((?:\\\\.|[^"\\\\])*)"|'((?:\\\\.|[^'\\\\])*)'|\`((?:\\\\.|[^\`\\\\])*)\`)`,
        'i'
      );
      const km = objText.match(re);
      if (km) {
        const raw = km[1] ?? km[2] ?? km[3] ?? '';
        return raw
          .replace(/\\n/g, ' ')
          .replace(/\\"/g, '"')
          .replace(/\\'/g, "'")
          .replace(/\\\\/g, '\\')
          .trim();
      }
    }
    return '';
  };

  const readNumberField = (objText: string, keys: string[], fallback: number): number => {
    for (const k of keys) {
      const re = new RegExp(`(?:["']?${k}["']?)\\s*:\\s*([-+]?\\d+(?:\\.\\d+)?)`, 'i');
      const km = objText.match(re);
      if (km) {
        const n = Number(km[1]);
        if (Number.isFinite(n) && n > 0) return n;
      }
    }
    return fallback;
  };

  return objects.map((objText, idx) => {
    const id = readStringField(objText, ['id']) || `scene_${idx + 1}`;
    const narration = readStringField(objText, ['narration', 'narasi', 'say', 'text', 'voiceover']);
    const voice_style = readStringField(objText, ['voice_style', 'style', 'tone']);
    const headline = readStringField(objText, ['headline', 'title', 'label']);
    const type = readStringField(objText, ['type']);
    const wordEst = narration ? Math.max(2.2, Math.round((narration.split(/\s+/).length / 2.6 + 0.5) * 10) / 10) : 4.5;
    const duration = readNumberField(objText, ['dur', 'duration', 'duration_sec'], wordEst);
    return { id, narration, voice_style, headline, type, duration };
  });
}

/**
 * Paste-proof extractor (modeled after termux-reel-studio `reel new`):
 * Accepts an entire messy AI response (Markdown chat, explanations, multiple code blocks),
 * extracts the last complete HTML document, rejects accidentally pasted prompts, and checks contract hooks.
 */
export function extractHtmlReel(rawInput: string): HtmlReelExtraction {
  const input = String(rawInput || '').trim();
  if (!input) {
    return {
      ok: false,
      html: '',
      title: 'Untitled Reel',
      scenes: [],
      hasSeek: false,
      hasSetTimeline: false,
      hasScenesArray: false,
      totalDuration: 0,
      warnings: [],
      error: 'Paste an HTML reel or AI response first.',
    };
  }

  for (const sig of PROMPT_SIGNATURES) {
    if (input.includes(sig) && !/<body[\s>]/i.test(input)) {
      return {
        ok: false,
        html: '',
        title: 'Prompt Detected',
        scenes: [],
        hasSeek: false,
        hasSetTimeline: false,
        hasScenesArray: false,
        totalDuration: 0,
        warnings: [],
        error: 'You pasted the Master Prompt instead of the AI’s HTML answer. Send that prompt to your AI, then paste the AI’s reply here.',
      };
    }
  }

  // Prefer last complete <!doctype html>...</html> or <html>...</html> block
  const docMatches = [...input.matchAll(/<!doctype\s+html[\s\S]*?<\/html>/gi)];
  const htmlMatches = [...input.matchAll(/<html(?:\s[^>]*)?>[\s\S]*?<\/html>/gi)];
  let html = '';
  if (docMatches.length > 0) {
    html = docMatches[docMatches.length - 1][0].trim();
  } else if (htmlMatches.length > 0) {
    html = htmlMatches[htmlMatches.length - 1][0].trim();
  } else {
    // Fallback: last ```html fenced code block if HTML tags exist
    const fenceMatches = [...input.matchAll(/```(?:html)?\s*([\s\S]*?)```/gi)];
    if (fenceMatches.length > 0) {
      const candidate = fenceMatches[fenceMatches.length - 1][1].trim();
      if (/<script|<canvas|<svg|<body/i.test(candidate)) {
        html = candidate.startsWith('<') ? candidate : `<!doctype html><html><body>${candidate}</body></html>`;
      }
    }
  }

  if (!html) {
    return {
      ok: false,
      html: '',
      title: 'Invalid HTML',
      scenes: [],
      hasSeek: false,
      hasSetTimeline: false,
      hasScenesArray: false,
      totalDuration: 0,
      warnings: [],
      error: 'Could not find a complete <!doctype html>...</html> document in the pasted text.',
    };
  }

  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : 'HTML Animation Reel';
  const hasSeek = /(?:window\.)?seek\s*=\s*(?:async\s+)?function|(?:window\.)?seek\s*=\s*\(/i.test(html);
  const hasSetTimeline = /(?:window\.)?setTimeline\s*=\s*function|(?:window\.)?setTimeline\s*=/i.test(html);
  const hasScenesArray = /(?:window\.)?SCENES\s*=\s*\[/i.test(html);
  const scenes = parseScenesStatically(html);

  const warnings: string[] = [];
  if (!hasScenesArray || scenes.length === 0) {
    warnings.push('No window.SCENES = [...] array detected — Gemini TTS cannot auto-narrate scene voiceovers.');
  }
  if (!hasSeek) {
    warnings.push('Missing window.seek(t) — timeline scrubbing and deterministic MP4 frame capture need seek(t).');
  }
  if (!hasSetTimeline) {
    warnings.push('Missing window.setTimeline(durations) — real spoken voice durations will fall back to default timings.');
  }
  if (/\brequestAnimationFrame\s*\(|\bsetInterval\s*\(/i.test(html)) {
    warnings.push('Uses requestAnimationFrame/setInterval — ensure animations are driven by window.seek(t) for frame-exact MP4 capture.');
  }

  const totalDuration = scenes.reduce((acc, s) => acc + (s.duration || 4.5), 0);

  return {
    ok: true,
    html,
    title,
    scenes,
    hasSeek,
    hasSetTimeline,
    hasScenesArray,
    totalDuration: Math.round(totalDuration * 10) / 10,
    warnings,
  };
}

export function buildHtmlReelMasterPrompt(opts: {
  topic: string;
  aspect: '9:16' | '16:9';
  stylePack: StylePackId;
  voiceId?: string;
}): string {
  const sp = getStylePack(opts.stylePack);
  const dims = opts.aspect === '9:16' ? '1080×1920 vertical 9:16' : '1920×1080 widescreen 16:9';
  return `<!-- TECHPULSE_HTML_REEL_MASTER_PROMPT_V1 -->
You are a senior motion-graphics engineer and visual storyteller.
Write ONE completely self-contained HTML file (zero external CDNs, zero external images) that produces a silky-smooth animated ${dims} reel on the topic below.

TOPIC: ${opts.topic || '[INSERT YOUR TOPIC HERE — e.g., Why Rocket Landings Work, How Compound Interest Breaks Your Brain, Inside Neural Networks]'}
VISUAL PALETTE: background ${sp.bg}, surface ${sp.surface}, text ${sp.text}, accent ${sp.accent}, secondary accent ${sp.accent2} (${sp.name})
VOICE: Gemini Studio narrator (${opts.voiceId || 'Charon'})

STRICT ANIMATION CONTRACT FOR AI (MUST FOLLOW EXACTLY):
1. Define \`window.SCENES = [ { id: 'hook', narration: '...', voice_style: 'excited, urgent', dur: 4.5 }, ... ]\` (5 to 8 punchy scenes, human spoken contractions, no "Hey guys" or "Welcome back").
2. Implement \`window.setTimeline = function(durations) { ... }\` updating each scene's start \`A(id)\` and duration \`D(id)\` plus \`window.TOTAL\`. Call \`window.setTimeline(window.SCENES.map(s => s.dur || 4.5))\` on startup.
3. Implement \`window.seek = function(t) { ... }\` as a PURE deterministic function of time \`t\` (in seconds).
   - NEVER use \`requestAnimationFrame\`, \`setInterval\`, or \`setTimeout\` to drive motion. Every frame MUST compute directly from \`t\`.
   - Use Canvas 2D (\`<canvas id="stage" width="${opts.aspect === '9:16' ? 1080 : 1920}" height="${opts.aspect === '9:16' ? 1920 : 1080}">\`) or crisp SVG + CSS transforms. Adapt seamlessly if container is resized.
4. ANIMATION QUALITY & CRAFT:
   - Make every single beat visibly ALIVE throughout its full duration:
     * Die-cut vinyl sticker badges with thick white contours, drop shadows, \`easeOutBack\` spring overshoot pop-in, subtle float bobbing, and gentle rotation.
     * Animated expressive sticker characters / mascots / icons (blinking eyes, moving limbs, lip-sync mouth movement during speech, squash-and-stretch bounces).
     * Animated charts (smooth bars growing from 0%, rolling number counters, animated progress arcs, rising sparklines) and step diagrams drawing in progressively.
     * Word-synced bottom subtitle bar highlighting the active spoken word using proportional progress \`(t - A(id)) / D(id)\`.
   - Keep text sparse and punchy (big display headline + visual action, never paragraphs on screen).

Output ONLY one complete \`<!doctype html>...</html>\` block.`;
}
