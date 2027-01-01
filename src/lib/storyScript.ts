import {
  type AnnotationShape,
  type AnnotationSpec,
  type ChartDatum,
  type ChartKind,
  type Episode,
  type EpisodeScene,
  type FlowNodeSpec,
  type MapRegionPreset,
  type MusicMood,
  type SceneBackgroundSpec,
  type SceneType,
  type SfxCue,
  type SourceItem,
  type StickmanPose,
  type StylePackId,
  type TransitionType,
  type VisualLayer,
  type LibraryAsset,
} from '../types/episode.ts';
import {
  ICON_CATALOG,
  KNOWN_CITIES,
  MAP_PRESETS,
  MUSIC_MOODS,
  SFX_OPTIONS,
} from './catalog.ts';
import { FREE_VOICE_OPTIONS, getStylePack, STYLE_PACKS } from './styles.ts';

export interface StoryScriptDiagnostic {
  line: number;
  level: 'warning' | 'error';
  message: string;
}

export interface StoryScriptParseResult {
  episode: Episode;
  diagnostics: StoryScriptDiagnostic[];
}

function slugify(str: string): string {
  return (
    str
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'custom-episode'
  );
}

function extractAtWord(raw: string): { body: string; atWord?: string } {
  const m = raw.match(/\s+at\s+"([^"]+)"\s*$/i) || raw.match(/\s+at\s+'([^']+)'\s*$/i);
  if (m) {
    return { body: raw.slice(0, m.index).trim(), atWord: m[1].trim() };
  }
  return { body: raw.trim() };
}

function parseKeyValues(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  const regex = /(\w+)\s*:\s*(?:"([^"]*)"|'([^']*)'|([^,)]+))/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    out[match[1].toLowerCase()] = (match[2] ?? match[3] ?? match[4] ?? '').trim();
  }
  return out;
}

function estimateNarrationDuration(narration: string, speed = 1.0): number {
  const words = narration.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 3.5;
  const wps = 2.55 * Math.max(0.75, Math.min(1.35, speed));
  return Math.max(2.5, Math.min(28, Math.round((words / wps + 0.6) * 10) / 10));
}

function parseChartItems(raw: string): ChartDatum[] {
  // Supports "Label=45, Label2=32" or "Label:45; Label2:32" or "Label 45%"
  const parts = raw
    .split(/[;|]/)
    .flatMap((s) => (s.includes(',') && !s.includes('=') && !s.includes(':') ? [s] : s.split(',')))
    .map((p) => p.trim())
    .filter(Boolean);

  const META_KEYS = new Set(['total', 'majority', 'unit', 'title', 'subtitle']);
  const items: ChartDatum[] = [];
  for (const part of parts) {
    const kv = part.match(/^(.+?)\s*[:=]\s*([-+]?[\d,.]+)\s*([a-zA-Z%$€£/]*)\s*(\*)?$/);
    if (kv) {
      const lbl = kv[1].trim();
      if (META_KEYS.has(lbl.toLowerCase())) continue;
      const val = Number(kv[2].replace(/,/g, ''));
      if (Number.isFinite(val)) {
        items.push({
          label: lbl,
          value: val,
          unit: kv[3]?.trim() || undefined,
          highlight: Boolean(kv[4]),
        });
      }
      continue;
    }
    const bare = part.match(/^(.+?)\s+([-+]?[\d,.]+)\s*(%|seats|B|M|K|\$)?$/i);
    if (bare) {
      const val = Number(bare[2].replace(/,/g, ''));
      if (Number.isFinite(val)) {
        items.push({
          label: bare[1].trim(),
          value: val,
          unit: bare[3] || undefined,
        });
      }
    }
  }
  const maxVal = items.reduce((m, it) => Math.max(m, Math.abs(it.value)), 0) || 100;
  return items.map((it) => ({ ...it, max_value: it.max_value ?? maxVal }));
}

function parseFlowNodes(raw: string): FlowNodeSpec[] {
  return raw
    .split(/\s*(?:->|=>|→|>)\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((chunk, i) => {
      const iconMatch = chunk.match(/^\[([^\]]+)\]\s*(.+)$/);
      const label = (iconMatch ? iconMatch[2] : chunk).replace(/^["']|["']$/g, '').trim();
      const [main, sub] = label.split(/\s*(?::|—)\s*(?=\S)/);
      return {
        id: `n${i + 1}`,
        label: (main || label).trim(),
        sublabel: sub ? sub.trim() : undefined,
        icon: iconMatch ? iconMatch[1].trim() : undefined,
        highlight: i === 0 || label.endsWith('*'),
      };
    });
}

function inferSceneType(scene: Partial<EpisodeScene>, idx: number): SceneType {
  if (idx === 0) return 'hook_slam';
  if (scene.map_spec) return 'evidence_pan';
  if (scene.chart_spec) {
    if (scene.chart_spec.kind === 'vs') return 'vs_battle';
    if (scene.chart_spec.kind === 'counter') return 'big_stat';
    return 'bench_race';
  }
  if (scene.flow_spec) return 'terminal_demo';
  const layerKinds = new Set((scene.layers || []).map((l) => l.kind));
  if (layerKinds.has('timeline')) return 'timeline_node';
  if (layerKinds.has('quote')) return 'tweet_card';
  if (layerKinds.has('headline_cut')) return 'headline_zoom';
  if (layerKinds.has('stat')) return 'big_stat';
  return 'hook_slam';
}

export function isStoryScript(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || trimmed.startsWith('{')) return false;
  return /^(?:@episode|@style|@voice|===\s*\w+|SAY:)/im.test(trimmed);
}

export function parseStoryScript(input: string): StoryScriptParseResult {
  const lines = input.replace(/\r\n/g, '\n').split('\n');
  const diagnostics: StoryScriptDiagnostic[] = [];

  let title = 'Untitled StoryScript Episode';
  let slug = '';
  let topic = 'Documentary Explainer';
  let stylePack: StylePackId = 'editorial_news';
  let voiceEngine: 'edge' | 'kokoro' | 'gemini' | 'browser' = 'gemini';
  let voiceId = '';
  let voiceSpeed = 1.03;
  let musicMood: MusicMood = 'doc_minimal';
  let format: 'long' | 'short' = 'long';
  let creatorPov = '';
  let communityPrompt = '';
  let openLoop = '';
  let thumbnailText = '';
  const sources: SourceItem[] = [];
  const tags: string[] = [];

  const scenes: EpisodeScene[] = [];
  let current: {
    id: string;
    explicitType?: SceneType;
    transition?: TransitionType;
    chapter?: string;
    exportShort?: boolean;
    voiceStyle?: string;
    sfx?: SfxCue;
    narration: string[];
    sourceIds: string[];
    background?: SceneBackgroundSpec;
    brollQuery?: string;
    layers: VisualLayer[];
    mapSpec?: EpisodeScene['map_spec'];
    chartSpec?: EpisodeScene['chart_spec'];
    flowSpec?: EpisodeScene['flow_spec'];
    annotations: AnnotationSpec[];
    headline?: string;
    subline?: string;
    caveat?: string;
    illustrative?: string;
    pose?: StickmanPose;
    duration?: number;
    cameraMotion?: EpisodeScene['camera_motion'];
    lineStart: number;
  } | null = null;

  const commitScene = () => {
    if (!current) return;
    const narration = current.narration.join(' ').trim();
    const firstHeadline =
      current.headline ||
      current.layers.find((l) => l.kind === 'headline')?.text ||
      current.mapSpec?.title ||
      current.chartSpec?.title ||
      current.flowSpec?.title ||
      current.id.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

    const layers = [...current.layers];
    const hasCaveatLayer = layers.some((l) => l.kind === 'caveat');
    if (current.caveat && !hasCaveatLayer) {
      layers.push({
        id: `${current.id}_caveat`,
        kind: 'caveat',
        text: current.caveat,
        position: 'bottom',
      });
    }

    const durationSec = current.duration ?? estimateNarrationDuration(narration, voiceSpeed);
    const partial: Partial<EpisodeScene> = {
      map_spec: current.mapSpec,
      chart_spec: current.chartSpec,
      flow_spec: current.flowSpec,
      layers,
    };
    const sceneType = current.explicitType || inferSceneType(partial, scenes.length);

    const chart = current.chartSpec;
    const firstQuote = layers.find((l) => l.kind === 'quote');
    const firstCut = layers.find((l) => l.kind === 'headline_cut');
    const firstTimeline = layers.find((l) => l.kind === 'timeline');
    const firstStat = layers.find((l) => l.kind === 'stat');

    const scene: EpisodeScene = {
      id: current.id,
      type: sceneType,
      duration_sec: durationSec,
      chapter: current.chapter,
      export_short: current.exportShort,
      voice_style: current.voiceStyle || 'clear conversational documentary tone',
      sfx: current.sfx || 'none',
      source_ids: current.sourceIds.length ? current.sourceIds : sources[0] ? [sources[0].id] : [],
      narration: narration || firstHeadline,
      broll_query: current.brollQuery,
      stickman_pose: current.pose,
      background: current.background || { kind: 'style', scrim: 0.45 },
      layers,
      map_spec: current.mapSpec,
      chart_spec: current.chartSpec,
      flow_spec: current.flowSpec,
      annotations: current.annotations,
      camera_motion: current.cameraMotion || (current.background?.kind === 'photo' || current.background?.kind === 'clip' ? 'ken_burns_in' : 'static'),
      transition_in: current.transition || getStylePack(stylePack).defaultTransition,
      illustrative_label: current.illustrative,
      data: {
        eyebrow: current.chapter || undefined,
        headline: firstHeadline,
        subline: current.subline || layers.find((l) => l.kind === 'headline')?.subtext,
        caveat: current.caveat,
        stat_value: firstStat?.value ?? (chart?.kind === 'counter' ? chart.items[0]?.value : undefined),
        stat_prefix: firstStat?.prefix ?? chart?.prefix,
        stat_suffix: firstStat?.suffix ?? chart?.suffix,
        stat_label: firstStat?.subtext ?? chart?.subtitle,
        rows:
          chart && (chart.kind === 'bar' || chart.kind === 'bar_race' || chart.kind === 'donut' || chart.kind === 'split')
            ? chart.items.map((it) => ({
                label: it.label,
                value: it.value,
                max_value: it.max_value || 100,
                unit: it.unit || chart.unit || '',
                highlight: it.highlight,
                note: it.note,
              }))
            : undefined,
        quote: firstQuote?.text,
        display_name: firstQuote?.source_label || firstQuote?.subtext,
        publication: firstCut?.source_label,
        excerpt: firstCut?.subtext,
        steps: firstTimeline?.meta?.raw_steps
          ? String(firstTimeline.meta.raw_steps)
              .split('|')
              .map((p) => p.trim())
              .filter(Boolean)
              .map((p, i, arr) => {
                const [date, ...rest] = p.split(':');
                const titleText = rest.join(':').trim() || date.trim();
                return {
                  date: rest.length ? date.trim() : `Step ${i + 1}`,
                  title: titleText,
                  detail: '',
                  active: i === arr.length - 1,
                };
              })
          : undefined,
      },
    };

    if (!narration) {
      diagnostics.push({
        line: current.lineStart,
        level: 'warning',
        message: `Beat "${current.id}" has no SAY: narration — using headline as fallback.`,
      });
    }
    if (durationSec > 5.5 && layers.length === 0 && !current.mapSpec && !current.chartSpec && !current.flowSpec && current.annotations.length === 0) {
      diagnostics.push({
        line: current.lineStart,
        level: 'warning',
        message: `Beat "${current.id}" lasts ${durationSec.toFixed(1)}s with no SHOW/MAP/CHART/DRAW visual change.`,
      });
    }

    scenes.push(scene);
    current = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine || rawLine.startsWith('#') || rawLine.startsWith('//')) continue;

    // Header directives (@key value)
    if (rawLine.startsWith('@')) {
      const m = rawLine.match(/^@(\w+)\s+(.+)$/);
      if (!m) {
        diagnostics.push({ line: i + 1, level: 'warning', message: `Could not read directive: ${rawLine}` });
        continue;
      }
      const key = m[1].toLowerCase();
      const val = m[2].replace(/^["']|["']$/g, '').trim();
      if (key === 'episode' || key === 'title') {
        title = val;
        if (!slug) slug = slugify(val);
      } else if (key === 'slug') {
        slug = slugify(val);
      } else if (key === 'topic') {
        topic = val;
      } else if (key === 'format') {
        format = val.toLowerCase().includes('short') ? 'short' : 'long';
      } else if (key === 'style') {
        const clean = val.toLowerCase().replace(/\s+/g, '_');
        if (clean in STYLE_PACKS) {
          stylePack = clean as StylePackId;
        } else {
          diagnostics.push({ line: i + 1, level: 'warning', message: `Unknown style "${val}" — using editorial_news.` });
        }
      } else if (key === 'voice') {
        const parts = val.split(/\s+/);
        const maybeEngine = parts[0].toLowerCase();
        if (maybeEngine === 'edge' || maybeEngine === 'kokoro' || maybeEngine === 'gemini' || maybeEngine === 'browser') {
          voiceEngine = maybeEngine;
          voiceId = parts[1] || getStylePack(stylePack).defaultVoice.voice_id;
          const speedMatch = val.match(/speed\s*[:=]\s*([\d.]+)/i);
          if (speedMatch) voiceSpeed = Number(speedMatch[1]) || 1.03;
        } else {
          voiceId = val;
        }
      } else if (key === 'music') {
        const clean = val.toLowerCase().replace(/\s+/g, '_');
        if (MUSIC_MOODS.some((mm) => mm.id === clean)) musicMood = clean as MusicMood;
      } else if (key === 'pov') {
        creatorPov = val;
      } else if (key === 'comment' || key === 'prompt') {
        communityPrompt = val;
      } else if (key === 'loop' || key === 'open_loop') {
        openLoop = val;
      } else if (key === 'thumb' || key === 'thumbnail') {
        thumbnailText = val;
      } else if (key === 'tags') {
        tags.push(...val.split(',').map((t) => t.trim()).filter(Boolean));
      } else if (key === 'source') {
        const parts = val.split('|').map((p) => p.trim());
        const id = parts[0] || `s${sources.length + 1}`;
        sources.push({
          id,
          label: parts[1] || id,
          publisher: parts[2] || 'Primary Source',
          url: parts[3] && /^https?:\/\//.test(parts[3]) ? parts[3] : 'https://example.org/source',
          published_at: parts[4] || new Date().toISOString().slice(0, 10),
        });
      }
      continue;
    }

    // Scene header: === beat_id [optional flags] ===
    const beatMatch = rawLine.match(/^===\s*([a-zA-Z0-9_-]+)(?:\s*\[([^\]]+)\])?\s*===?$/);
    if (beatMatch) {
      commitScene();
      const id = beatMatch[1];
      const meta = beatMatch[2] || '';
      const kv = parseKeyValues(meta);
      const tokens = meta
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t && !t.includes(':'));

      const validTypes: SceneType[] = [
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
      ];
      const explicitType = validTypes.find((t) => tokens.includes(t) || kv.type === t);
      const transCandidate = (kv.transition || kv.trans || '') as TransitionType;
      const validTrans: TransitionType[] = ['cut', 'fade', 'slide', 'zoom', 'wipe'];
      const transition = validTrans.includes(transCandidate) ? transCandidate : undefined;
      const camCandidate = (kv.camera || kv.motion || '') as EpisodeScene['camera_motion'];
      const validCam = ['static', 'ken_burns_in', 'ken_burns_out', 'pan_left', 'pan_right', 'drift'];

      current = {
        id,
        explicitType,
        transition,
        chapter: kv.chapter || undefined,
        exportShort: tokens.includes('short') || kv.short === 'true',
        duration: kv.dur || kv.duration ? Number(kv.dur || kv.duration) : undefined,
        narration: [],
        sourceIds: kv.src ? kv.src.split(/\s+/).filter(Boolean) : [],
        layers: [],
        annotations: [],
        cameraMotion: validCam.includes(camCandidate || '') ? camCandidate : undefined,
        lineStart: i + 1,
      };
      continue;
    }

    // If someone starts writing SAY: before === beat ===, open beat automatically
    if (!current) {
      current = {
        id: `beat_${scenes.length + 1}`,
        narration: [],
        sourceIds: [],
        layers: [],
        annotations: [],
        lineStart: i + 1,
      };
    }

    // Scene commands: KEY: value
    const cmdMatch = rawLine.match(/^([A-Z_]+)\s*:\s*(.+)$/);
    if (!cmdMatch) {
      // Allow plain continuation narration lines
      current.narration.push(rawLine);
      continue;
    }

    const cmd = cmdMatch[1];
    const fullVal = cmdMatch[2].trim();
    const { body, atWord } = extractAtWord(fullVal);

    switch (cmd) {
      case 'SAY':
      case 'NARRATION':
        current.narration.push(fullVal.replace(/^["']|["']$/g, ''));
        break;
      case 'VOICE':
      case 'TONE':
        current.voiceStyle = fullVal;
        break;
      case 'CHAPTER':
        current.chapter = fullVal;
        break;
      case 'SOURCE':
      case 'CITE':
        current.sourceIds.push(...fullVal.split(/[,\s]+/).filter(Boolean));
        break;
      case 'HEADLINE':
        current.headline = body.replace(/^["']|["']$/g, '');
        break;
      case 'SUBLINE':
        current.subline = body.replace(/^["']|["']$/g, '');
        break;
      case 'CAVEAT':
      case 'CATCH':
        current.caveat = body.replace(/^["']|["']$/g, '');
        break;
      case 'LABEL':
        current.illustrative = body.replace(/^["']|["']$/g, '');
        break;
      case 'SHORT':
        current.exportShort = !/^(false|no|0)$/i.test(fullVal);
        break;
      case 'DUR':
      case 'DURATION': {
        const d = Number(fullVal);
        if (Number.isFinite(d) && d >= 1.5 && d <= 45) current.duration = d;
        break;
      }
      case 'SFX': {
        const s = fullVal.toLowerCase().split(/\s+/)[0] as SfxCue;
        if (SFX_OPTIONS.some((opt) => opt.id === s)) current.sfx = s;
        break;
      }
      case 'BG':
      case 'BACKGROUND': {
        const fn = body.match(/^(\w+)\((.*)\)$/);
        const kind = (fn ? fn[1] : body).toLowerCase();
        const arg = fn ? fn[2].trim().replace(/^["']|["']$/g, '') : '';
        if (kind === 'photo' || kind === 'clip' || kind === 'video') {
          current.brollQuery = arg;
          current.background = {
            kind: kind === 'video' ? 'clip' : kind,
            query: arg,
            url: /^https?:\/\/|^\//.test(arg) ? arg : undefined,
            scrim: 0.56,
          };
        } else if (kind === 'library' || kind === 'asset') {
          current.background = { kind: 'photo', asset_id: arg, url: `/assets/library/${arg}`, scrim: 0.5 };
        } else if (kind === 'map') {
          const r = (arg.toLowerCase() as MapRegionPreset) in MAP_PRESETS ? (arg.toLowerCase() as MapRegionPreset) : 'world';
          current.mapSpec = {
            region: r,
            highlight_countries: MAP_PRESETS[r].defaultCountries,
            pins: MAP_PRESETS[r].suggestedPins.slice(0, 3),
            sketchy: getStylePack(stylePack).sketchyDefault,
          };
          current.background = { kind: 'style', scrim: 0.25 };
        } else if (['paper', 'slate', 'grid', 'blueprint', 'gradient', 'style'].includes(kind)) {
          current.background = { kind: kind as SceneBackgroundSpec['kind'], scrim: 0.3 };
        } else {
          current.background = { kind: 'style', scrim: 0.35 };
          current.brollQuery = body;
        }
        break;
      }
      case 'MAP': {
        const fn = body.match(/^(\w+)\((.*)\)$/);
        const regionRaw = (fn ? fn[1] : body.split(/\s+/)[0]).toLowerCase() as MapRegionPreset;
        const region: MapRegionPreset = regionRaw in MAP_PRESETS ? regionRaw : 'world';
        const args = fn ? fn[2] : '';
        const kv = parseKeyValues(args);
        const countries = kv.highlight
          ? kv.highlight.split('|').map((c) => c.trim()).filter(Boolean)
          : MAP_PRESETS[region].defaultCountries;
        const pinNames = kv.pins
          ? kv.pins.split('|').map((p) => p.trim()).filter(Boolean)
          : [];
        const pins = pinNames.length
          ? pinNames
              .map((pn) => {
                const found = KNOWN_CITIES[pn.toLowerCase()];
                if (found) return { name: pn, lat: found.lat, lon: found.lon, label: found.label, pulse: true };
                return null;
              })
              .filter((p): p is NonNullable<typeof p> => Boolean(p))
          : MAP_PRESETS[region].suggestedPins.slice(0, 3).map((p) => ({ ...p, pulse: true }));

        const arcs = kv.arc
          ? kv.arc.split('|').map((a) => {
              const [from, to] = a.split('->').map((x) => x.trim());
              return from && to ? { from, to } : null;
            }).filter((x): x is NonNullable<typeof x> => Boolean(x))
          : [];

        current.mapSpec = {
          region,
          title: kv.title || `${MAP_PRESETS[region].label} Focus`,
          highlight_countries: countries,
          pins,
          arcs,
          sketchy: kv.sketchy === 'true' || getStylePack(stylePack).sketchyDefault,
          at_word: atWord,
        };
        break;
      }
      case 'SHOW': {
        const fn = body.match(/^([\w.]+)\((.*)\)$/);
        const kindRaw = (fn ? fn[1] : body.split(/\s+/)[0]).toLowerCase();
        const arg = fn ? fn[2].trim() : body.replace(/^\S+\s*/, '').trim();
        const cleanArg = arg.replace(/^["']|["']$/g, '');

        if (kindRaw === 'headline') {
          current.headline = current.headline || cleanArg;
          current.layers.push({ id: `l_${current.layers.length + 1}`, kind: 'headline', text: cleanArg, at_word: atWord, position: 'top' });
        } else if (kindRaw === 'stat' || kindRaw === 'counter') {
          const numMatch = cleanArg.match(/^([$€£+]?)([\d,.]+)\s*([%BMKx+a-zA-Z/]*)\s*(?:[-—|:]\s*(.*))?$/);
          if (numMatch) {
            const val = Number(numMatch[2].replace(/,/g, ''));
            current.layers.push({
              id: `l_${current.layers.length + 1}`,
              kind: 'stat',
              value: val,
              prefix: numMatch[1] || '',
              suffix: numMatch[3] || '',
              subtext: numMatch[4]?.trim() || '',
              text: cleanArg,
              at_word: atWord,
              position: 'center',
            });
            if (kindRaw === 'counter' && !current.chartSpec) {
              current.chartSpec = {
                kind: 'counter',
                title: numMatch[4]?.trim() || 'Key Metric',
                prefix: numMatch[1] || '',
                suffix: numMatch[3] || '',
                items: [{ label: numMatch[4]?.trim() || 'Value', value: val, max_value: val, highlight: true }],
                at_word: atWord,
              };
            }
          } else {
            current.layers.push({ id: `l_${current.layers.length + 1}`, kind: 'stat', text: cleanArg, at_word: atWord, position: 'center' });
          }
        } else if (kindRaw.startsWith('chart.')) {
          const sub = kindRaw.replace('chart.', '') as ChartKind;
          const validKinds: ChartKind[] = ['bar', 'bar_race', 'seat', 'donut', 'line', 'vs', 'counter', 'split'];
          const chartKind: ChartKind = validKinds.includes(sub) ? sub : 'bar';
          const [titlePart, itemsPart] = arg.includes('::') ? arg.split('::') : ['', arg];
          const items = parseChartItems(itemsPart || arg);
          const kv = parseKeyValues(arg);
          current.chartSpec = {
            kind: chartKind,
            title: titlePart ? titlePart.trim().replace(/^["']|["']$/g, '').trim() : kv.title || undefined,
            subtitle: kv.subtitle || undefined,
            unit: kv.unit || (arg.includes('%') ? '%' : undefined),
            items: items.length ? items : [{ label: 'Group A', value: 55, max_value: 100, highlight: true }, { label: 'Group B', value: 45, max_value: 100 }],
            total_seats: chartKind === 'seat' ? Number(kv.total || items.reduce((s, x) => s + x.value, 0)) || 349 : undefined,
            majority_mark: chartKind === 'seat' ? Number(kv.majority || 175) : undefined,
            at_word: atWord,
          };
        } else if (kindRaw === 'flow') {
          const [titlePart, flowPart] = arg.includes('::') ? arg.split('::') : ['', arg];
          current.flowSpec = {
            title: titlePart ? titlePart.trim().replace(/^["']|["']$/g, '').trim() : 'How It Works',
            direction: 'horizontal',
            nodes: parseFlowNodes(flowPart || arg),
            at_word: atWord,
          };
        } else if (kindRaw === 'timeline') {
          current.layers.push({
            id: `l_${current.layers.length + 1}`,
            kind: 'timeline',
            text: 'Key Timeline',
            at_word: atWord,
            meta: { raw_steps: cleanArg },
          });
        } else if (kindRaw === 'quote') {
          const [author, quoteText] = cleanArg.includes('|') ? cleanArg.split('|').map((s) => s.trim()) : ['Key Quote', cleanArg];
          current.layers.push({
            id: `l_${current.layers.length + 1}`,
            kind: 'quote',
            source_label: author,
            text: quoteText || author,
            at_word: atWord,
          });
        } else if (kindRaw === 'headline_cut' || kindRaw === 'news') {
          const [pub, text, excerpt] = cleanArg.split('|').map((s) => s.trim());
          current.layers.push({
            id: `l_${current.layers.length + 1}`,
            kind: 'headline_cut',
            source_label: pub || 'News Report',
            text: text || pub || cleanArg,
            subtext: excerpt || '',
            at_word: atWord,
          });
        } else if (kindRaw === 'icon') {
          const [ic, label] = cleanArg.split('|').map((s) => s.trim());
          current.layers.push({
            id: `l_${current.layers.length + 1}`,
            kind: 'icon',
            icon: ic || 'lightbulb',
            text: label || '',
            at_word: atWord,
            position: 'top_right',
          });
        } else if (kindRaw === 'stickman') {
          const [pose, caption] = cleanArg.split('|').map((s) => s.trim());
          current.pose = (pose as StickmanPose) || 'pointing';
          current.layers.push({
            id: `l_${current.layers.length + 1}`,
            kind: 'stickman',
            pose: current.pose,
            text: caption || '',
            at_word: atWord,
            position: 'left',
          });
        } else if (kindRaw === 'badge') {
          current.layers.push({
            id: `l_${current.layers.length + 1}`,
            kind: 'badge',
            text: cleanArg,
            at_word: atWord,
            position: 'top_right',
          });
        } else if (kindRaw === 'caveat') {
          current.caveat = cleanArg;
        }
        break;
      }
      case 'DRAW':
      case 'HIGHLIGHT': {
        const fn = body.match(/^(\w+)\((.*)\)$/);
        const shapeRaw = (fn ? fn[1] : body.split(/\s+/)[0]).toLowerCase() as AnnotationShape;
        const validShapes: AnnotationShape[] = ['circle', 'underline', 'highlight', 'box', 'arrow', 'bracket', 'cross'];
        const shape: AnnotationShape = validShapes.includes(shapeRaw) ? shapeRaw : 'circle';
        const args = fn ? fn[2] : '';
        const kv = parseKeyValues(args);
        const label = kv.label || (!args.includes(':') ? args.replace(/^["']|["']$/g, '').trim() : '');
        current.annotations.push({
          id: `ann_${current.annotations.length + 1}`,
          shape,
          label: label || undefined,
          x: Number(kv.x) || 50,
          y: Number(kv.y) || (shape === 'underline' ? 62 : 48),
          w: Number(kv.w) || (shape === 'underline' ? 42 : 28),
          h: Number(kv.h) || (shape === 'underline' ? 6 : 22),
          to_x: kv.to_x ? Number(kv.to_x) : undefined,
          to_y: kv.to_y ? Number(kv.to_y) : undefined,
          color: kv.color || undefined,
          at_word: atWord,
        });
        break;
      }
      default:
        diagnostics.push({ line: i + 1, level: 'warning', message: `Ignored unknown directive "${cmd}:"` });
    }
  }

  commitScene();

  if (sources.length === 0) {
    sources.push({
      id: 'src_1',
      label: `${title} — Primary Notes`,
      publisher: 'Editorial Research',
      url: 'https://example.org/sources',
      published_at: new Date().toISOString().slice(0, 10),
    });
    scenes.forEach((sc) => {
      if (sc.source_ids.length === 0) sc.source_ids = ['src_1'];
    });
  }

  const sp = getStylePack(stylePack);
  const resolvedVoice = {
    engine: voiceEngine,
    voice_id: voiceId || sp.defaultVoice.voice_id,
    speed: voiceSpeed,
    rate: `${voiceSpeed >= 1 ? '+' : ''}${Math.round((voiceSpeed - 1) * 100)}%`,
    label:
      FREE_VOICE_OPTIONS.find((v) => v.engine === voiceEngine && v.voice_id === (voiceId || sp.defaultVoice.voice_id))
        ?.label || (voiceId || sp.defaultVoice.voice_id),
  };

  const episode: Episode = {
    id: slug || slugify(title),
    title,
    slug: slug || slugify(title),
    topic,
    format,
    accent: sp.accent,
    style_pack: stylePack,
    visual_engine: 'hybrid',
    music_mood: musicMood,
    voice_profile: resolvedVoice,
    tts_voice: resolvedVoice.voice_id,
    voice_mode: 'synthetic_disclosed',
    storyscript_source: input,
    creator_pov: creatorPov || undefined,
    community_prompt: communityPrompt || undefined,
    open_loop: openLoop || undefined,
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
      visual_style: stylePack === 'paper_sketch' ? 'whiteboard' : stylePack === 'blueprint' ? 'blueprint' : 'editorial_news',
    },
    sources,
    packaging: {
      title_options: [title, `${title}: What Most People Miss`, `The Real Numbers Behind ${title}`],
      thumbnail_text: thumbnailText || title.split(/\s+/).slice(0, 3).join(' ').toUpperCase(),
      description: `${title}\n\nVisual explainer built in TechPulse Studio with synced maps, charts, and sources.`,
      tags: tags.length ? tags : topic.split(/[\s,]+/).filter(Boolean).slice(0, 6),
      ai_disclosure_note: 'Produced with scripted narration and original visual graphics. Verify numbers and dates before publishing.',
    },
    scenes: scenes.length
      ? scenes
      : [
          {
            id: 'hook',
            type: 'hook_slam',
            duration_sec: 4,
            source_ids: [sources[0].id],
            narration: 'Paste your StoryScript above to start building scenes.',
            background: { kind: 'style' },
            data: { headline: title, subline: 'Ready to direct' },
          },
        ],
  };

  return { episode, diagnostics };
}

export function episodeToStoryScript(ep: Episode): string {
  const lines: string[] = [];
  lines.push(`@episode ${ep.title}`);
  lines.push(`@slug ${ep.slug || ep.id}`);
  lines.push(`@topic ${ep.topic}`);
  lines.push(`@format ${ep.format}`);
  lines.push(`@style ${ep.style_pack || 'editorial_news'}`);
  if (ep.voice_profile) {
    lines.push(`@voice ${ep.voice_profile.engine} ${ep.voice_profile.voice_id} speed=${ep.voice_profile.speed ?? 1.03}`);
  }
  if (ep.music_mood) lines.push(`@music ${ep.music_mood}`);
  if (ep.open_loop) lines.push(`@loop ${ep.open_loop}`);
  if (ep.creator_pov) lines.push(`@pov ${ep.creator_pov}`);
  if (ep.community_prompt) lines.push(`@comment ${ep.community_prompt}`);
  if (ep.packaging?.thumbnail_text) lines.push(`@thumb ${ep.packaging.thumbnail_text}`);
  for (const s of ep.sources || []) {
    lines.push(`@source ${s.id} | ${s.label} | ${s.publisher} | ${s.url} | ${s.published_at}`);
  }

  for (const sc of ep.scenes || []) {
    lines.push('');
    const flags: string[] = [sc.type];
    if (sc.transition_in) flags.push(`transition:${sc.transition_in}`);
    if (sc.export_short) flags.push('short');
    if (sc.duration_sec) flags.push(`dur:${sc.duration_sec}`);
    lines.push(`=== ${sc.id} [${flags.join(', ')}] ===`);
    if (sc.chapter) lines.push(`CHAPTER: ${sc.chapter}`);
    if (sc.source_ids?.length) lines.push(`SOURCE: ${sc.source_ids.join(', ')}`);
    if (sc.voice_style) lines.push(`VOICE: ${sc.voice_style}`);
    if (sc.sfx && sc.sfx !== 'none') lines.push(`SFX: ${sc.sfx}`);
    if (sc.illustrative_label) lines.push(`LABEL: ${sc.illustrative_label}`);
    lines.push(`SAY: ${sc.narration}`);
    if (sc.background?.kind === 'photo' || sc.background?.kind === 'clip') {
      lines.push(`BG: ${sc.background.kind}("${sc.broll_query || sc.background.query || sc.background.url || ''}")`);
    } else if (sc.background?.kind && sc.background.kind !== 'style') {
      lines.push(`BG: ${sc.background.kind}`);
    }
    if (sc.data?.headline) lines.push(`HEADLINE: ${sc.data.headline}`);
    if (sc.data?.subline) lines.push(`SUBLINE: ${sc.data.subline}`);
    if (sc.data?.caveat) lines.push(`CAVEAT: ${sc.data.caveat}`);
    if (sc.map_spec) {
      const m = sc.map_spec;
      const parts: string[] = [];
      if (m.title) parts.push(`title:"${m.title}"`);
      if (m.highlight_countries?.length) parts.push(`highlight:"${m.highlight_countries.join('|')}"`);
      if (m.pins?.length) parts.push(`pins:"${m.pins.map((p) => p.name).join('|')}"`);
      lines.push(`MAP: ${m.region}(${parts.join(', ')})${m.at_word ? ` at "${m.at_word}"` : ''}`);
    }
    if (sc.chart_spec) {
      const c = sc.chart_spec;
      const itemsStr = c.items.map((it) => `${it.label}=${it.value}${it.unit || ''}${it.highlight ? '*' : ''}`).join(', ');
      lines.push(`SHOW: chart.${c.kind}(${c.title ? `"${c.title}" :: ` : ''}${itemsStr})${c.at_word ? ` at "${c.at_word}"` : ''}`);
    }
    if (sc.flow_spec) {
      const f = sc.flow_spec;
      const nodesStr = f.nodes.map((n) => `${n.icon ? `[${n.icon}] ` : ''}${n.label}`).join(' -> ');
      lines.push(`SHOW: flow(${f.title ? `"${f.title}" :: ` : ''}${nodesStr})${f.at_word ? ` at "${f.at_word}"` : ''}`);
    }
    for (const l of sc.layers || []) {
      if (l.kind === 'headline' && l.text === sc.data?.headline) continue;
      if (l.kind === 'caveat') continue;
      const at = l.at_word ? ` at "${l.at_word}"` : '';
      if (l.kind === 'stat') lines.push(`SHOW: stat("${l.prefix || ''}${l.value ?? ''}${l.suffix || ''}${l.subtext ? ` - ${l.subtext}` : ''}")${at}`);
      else if (l.kind === 'quote') lines.push(`SHOW: quote("${l.source_label || 'Source'} | ${l.text || ''}")${at}`);
      else if (l.kind === 'headline_cut') lines.push(`SHOW: headline_cut("${l.source_label || 'Report'} | ${l.text || ''} | ${l.subtext || ''}")${at}`);
      else if (l.kind === 'icon') lines.push(`SHOW: icon("${l.icon || 'lightbulb'} | ${l.text || ''}")${at}`);
      else if (l.kind === 'stickman') lines.push(`SHOW: stickman("${l.pose || 'pointing'} | ${l.text || ''}")${at}`);
      else if (l.kind === 'badge') lines.push(`SHOW: badge("${l.text || ''}")${at}`);
      else if (l.kind === 'timeline' && l.meta?.raw_steps) lines.push(`SHOW: timeline("${l.meta.raw_steps}")${at}`);
    }
    for (const ann of sc.annotations || []) {
      lines.push(
        `DRAW: ${ann.shape}(x:${ann.x}, y:${ann.y}, w:${ann.w ?? 28}, h:${ann.h ?? 20}${ann.label ? `, label:"${ann.label}"` : ''})${ann.at_word ? ` at "${ann.at_word}"` : ''}`
      );
    }
  }
  return lines.join('\n');
}

export function buildMasterDirectorPrompt(opts: {
  topic: string;
  stylePack: StylePackId;
  durationLabel?: string;
  voiceEngine?: string;
  voiceId?: string;
  libraryAssets?: LibraryAsset[];
}): string {
  const sp = getStylePack(opts.stylePack);
  const iconSample = ICON_CATALOG.slice(0, 32).map((i) => i.alias).join(', ');
  const mapRegions = Object.keys(MAP_PRESETS).join(', ');
  const uploadedBlock =
    opts.libraryAssets && opts.libraryAssets.length > 0
      ? `\nUSER UPLOADED ASSETS (reference by BG: library("id")):\n${opts.libraryAssets.map((a) => `- ${a.id}: ${a.name} (${a.kind}, tags: ${a.tags.join(', ')})`).join('\n')}`
      : '';

  return `You are a master documentary video director writing directly in StoryScript for TechPulse Studio.
Output ONLY a clean StoryScript inside a single code block — NO explanations before or after, NO JSON, NO 3D wireframe models.

EPISODE BRIEF:
- Topic: ${opts.topic || '[INSERT YOUR TOPIC HERE — e.g., Kenya 2027 Election Math, SpaceX Starship Economics, Tesla Optimus]'}
- Target length: ${opts.durationLabel || '60-120 seconds (8-12 tight visual beats)'}
- Visual Style Pack: ${sp.id} (${sp.name} — ${sp.tagline})
- Locked Voice: ${opts.voiceEngine || sp.defaultVoice.engine} ${opts.voiceId || sp.defaultVoice.voice_id}

STRICT STORYTELLING & VISUAL RULES:
1. Open straight into stakes/tension in the first 3 seconds. NEVER say "Hey guys", "Welcome back", or "In this video".
2. Change something visually every 3–5 seconds using BG, MAP, SHOW, or DRAW synchronized with at "exact spoken word".
3. NEVER use clunky 3D models. Always represent ideas visually with real vector maps, animated charts, election seat hemicycles, flow diagrams, headline cutouts, icons, stickman reactions, and hand-drawn Rough.js circles/arrows/underlines.
4. Keep B-roll BG queries concrete & visual (exact physical nouns, e.g., "rocket launch pad smoke", "Nairobi skyline sunset", "electric car assembly line"). Never write abstract words like "strategy" or "future".
5. Include at least ONE honest CAVEAT: line explaining trade-offs, limits, or uncertainty.
6. If mentioning illustrative projections or polling scenarios, add LABEL: Illustrative Scenario.
7. Output real, verifiable sources in @source lines and cite them with SOURCE: src_id on every factual beat.
8. Tag 2–4 punchy moments with "short" in the beat header brackets so vertical 9:16 Shorts extract automatically.

AVAILABLE TOOLBOX:
- Styles: ${Object.keys(STYLE_PACKS).join(', ')}
- Map regions: ${mapRegions}
- Map pins: nairobi, mombasa, kisumu, nakuru, eldoret, nyeri, garissa, kampala, kigali, starbase, austin, cape canaveral, silicon valley, washington dc, new york, london, berlin, shanghai, tokyo, taipei, dubai
- Charts: chart.bar, chart.bar_race, chart.seat (elections!), chart.donut, chart.line, chart.vs, chart.counter, chart.split
- Diagrams: flow("Title" :: [icon] Step 1 -> [icon] Step 2 -> [icon] Step 3), timeline("2022: Event A | 2024: Event B | 2027: Event C")
- Overlays: headline("..."), stat("$150/kg - Label"), quote("Author | Quote"), headline_cut("Publication | Headline | Excerpt"), icon("alias | Label"), stickman("pointing | Short note"), badge("Short tag")
- Hand-drawn marks: circle, underline, highlight, box, arrow, bracket, cross (with x:0-100, y:0-100, w, h, label:"...")
- Core icon aliases: ${iconSample}
- SFX cues: none, impact, whoosh, riser, ping, pop, tick, paper, chime
- Music moods: ${MUSIC_MOODS.map((m) => m.id).join(', ')}${uploadedBlock}

EXACT STORYSCRIPT EXAMPLE:
@episode ${opts.topic || 'Kenya 2027 Election Math Explained'}
@topic ${opts.topic || 'Kenya Politics & Data'}
@style ${sp.id}
@voice ${opts.voiceEngine || sp.defaultVoice.engine} ${opts.voiceId || sp.defaultVoice.voice_id} speed=1.03
@music news_pulse
@thumb THE REAL MATH
@loop Who actually holds the winning coalition margin?
@pov Turnout swings in 5 key counties matter more than national rallies.
@comment Which issue decides 2027 for you — jobs, taxes, or cost of living?
@source s1 | Official Census & Data | Reference Report | https://example.org/data | 2026-01-15

=== hook [hook_slam, transition:cut, short] ===
CHAPTER: The Hook
SOURCE: s1
VOICE: urgent, crisp, curious
SFX: impact
SAY: Forget the rallies for sixty seconds — Kenya's 2027 math comes down to five numbers nobody agrees on.
BG: photo("Nairobi skyline aerial sunrise")
HEADLINE: The 5-Number Reality
SHOW: stat("2027 - Election Map") at "2027"
DRAW: circle(x:50, y:48, w:34, h:24, label:"Watch this") at "five"

=== map_zoom [evidence_pan, transition:slide] ===
CHAPTER: Where Votes Move
SOURCE: s1
SFX: whoosh
SAY: Zoom into Nairobi, Mombasa, Kisumu, Nakuru, and Eldoret — turnout shifts here rewrite the whole path to 50 percent plus one.
MAP: kenya(title:"Key Turnout Hubs", highlight:"Kenya", pins:"Nairobi|Mombasa|Kisumu|Nakuru|Eldoret") at "Nairobi"
SHOW: badge("Illustrative Breakdown") at "turnout"

=== seats [bench_race, transition:fade, short] ===
SOURCE: s1
SFX: tick
LABEL: Illustrative Scenario
SAY: In a tight parliament, winning just twenty swing seats flips the majority line instantly.
SHOW: chart.seat("Illustrative Seat Split" :: Coalition A=162*, Coalition B=139, Independents=48) at "twenty"
CAVEAT: Seat math changes sharply if voter registration and turnout differ from 2022 baselines.

=== flow_path [terminal_demo, transition:slide] ===
SOURCE: s1
SFX: pop
SAY: Here is the chain reaction: higher cost of living drives youth turnout, youth turnout shifts swing counties, and coalitions redraw the map.
SHOW: flow("How Momentum Builds" :: [wallet] Cost Pressures -> [voters] Youth Turnout -> [ballot] Swing Counties -> [parliament] Majority) at "chain"

Now write the full StoryScript for: "${opts.topic || '[INSERT TOPIC]'}"`;
}
