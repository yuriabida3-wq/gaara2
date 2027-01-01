#!/usr/bin/env node
/**
 * TechPulse Studio — Pipeline 03: Universal Media & Video B-Roll Engine (v5)
 * Matches script-aware photos AND optional looping video clips per scene across ANY category
 * (tech, AI, space, finance, cooking, health, history, science, travel, sports, nature, etc.).
 *
 * Open-source patterns applied:
 *   - MoneyPrinterTurbo / ShortGPT: concrete noun extraction + semantic fallback query + dedup
 *   - Pixabay API ToS: official 20-category mapping + 24h disk cache (.cache/media/)
 *   - Space-only gating for NASA so non-space videos never receive rocket imagery
 *
 * Source priority:
 *   1. Local screenshots & clips inside episodes/<id>/assets/* (zero key)
 *   2. Pixabay API — photos & videos (free key, 100 req/min)
 *   3. Pexels API — photos & videos (optional free key)
 *   4. NASA Image & Video Library (zero key, ONLY when scene/episode matches space keywords)
 *   5. Wikimedia Commons API (zero key, author + license URL)
 *   6. Openverse API (zero key anonymous tier, Creative Commons)
 *
 * Usage:
 *   node pipeline/03_assets.mjs <episode.json> --out out/assets [--aspect 9:16|16:9] [--limit 5] [--media-mode photo|auto|video]
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { sanitizeJsonText } from './01_validate.mjs';

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_VIDEO_BYTES = 18 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MIN_MEDIA_BYTES = 18 * 1024;

const SPACE_RE =
  /\b(space|starship|spacex|rocket|orbit|orbital|mars|moon|lunar|nasa|booster|raptor|re-?entry|galaxy|planet|satellite|launch|astronaut|asteroid|comet|cosmos|telescope|mechazilla|spacecraft|nebula|heat\s?shield)\b/i;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'after', 'before',
  'about', 'your', 'their', 'there', 'which', 'would', 'could', 'should', 'what', 'when',
  'where', 'while', 'have', 'been', 'will', 'just', 'like', 'more', 'most', 'very', 'than',
  'then', 'they', 'them', 'also', 'some', 'only', 'make', 'makes', 'made', 'even', 'here',
  'were', 'being', 'does', 'did', 'not', 'but', 'are', 'was', 'can', 'how', 'why', 'who',
  'our', 'its', 'out', 'all', 'any', 'new', 'now', 'one', 'two', 'three', 'first', 'second',
  'next', 'real', 'actually', 'true', 'really', 'video', 'short', 'episode', 'chapter',
  'break', 'watch', 'look', 'see', 'shows', 'show', 'data', 'news', 'today', 'works',
  'cold', 'open', 'mistake', 'catch', 'honest', 'take', 'reality', 'strip', 'hype',
  'bumper', 'test', 'demo', 'review', 'proof', 'uncut', 'versus', 'actually', 'things',
]);

// Official 20 lowercase Pixabay category values mapped from scene text
const PIXABAY_CATEGORY_RULES = [
  ['computer', /\b(ai|llm|claude|gemini|opus|model|code|coding|software|developer|server|chip|gpu|nvidia|cyber|data|algorithm|computer|terminal|quantum|robot|tech)\b/i],
  ['science', /\b(space|rocket|starship|spacex|orbit|mars|moon|nasa|physics|chemistry|lab|research|quantum|atom|telescope|energy|plasma|thermal|science)\b/i],
  ['business', /\b(finance|stock|market|invest|crypto|bitcoin|bank|economy|inflation|price|cost|dollar|billion|million|revenue|profit|ipo|trading|wealth|tax|budget|office|startup|business)\b/i],
  ['health', /\b(health|medical|doctor|hospital|fitness|workout|sleep|brain|mental|medicine|vitamin|diet|nutrition|wellbeing|therapy)\b/i],
  ['food', /\b(food|cook|cooking|recipe|kitchen|meal|chef|coffee|tea|restaurant|baking|pasta|bread|fruit|vegetable)\b/i],
  ['nature', /\b(nature|forest|ocean|sea|river|mountain|wildlife|tree|flower|climate|weather|aurora|sunset|earth|eco|solar|wind|planet)\b/i],
  ['transportation', /\b(car|ev|tesla|truck|train|plane|airplane|aviation|ship|highway|traffic|autonomous|driving|vehicle|flight)\b/i],
  ['industry', /\b(factory|manufacturing|steel|welding|construction|engineering|turbine|industrial|machinery|warehouse|supply chain)\b/i],
  ['buildings', /\b(city|architecture|skyscraper|bridge|downtown|home|house|apartment|real estate|urban|interior|building)\b/i],
  ['sports', /\b(sport|football|soccer|basketball|tennis|run|running|marathon|athlete|gym|olympic|race|championship)\b/i],
  ['travel', /\b(travel|vacation|airport|beach|island|hotel|passport|tourism|europe|japan|cityscape|adventure)\b/i],
  ['education', /\b(learn|school|university|student|book|study|history|lesson|tutorial|course|library|education)\b/i],
  ['music', /\b(music|song|concert|guitar|piano|studio|audio|podcast|sound|headphone|vinyl)\b/i],
  ['people', /\b(people|team|meeting|crowd|family|portrait|worker|founder|ceo|interview|human)\b/i],
  ['animals', /\b(animal|dog|cat|bird|lion|whale|wildlife|pet|safari|species)\b/i],
  ['fashion', /\b(fashion|style|clothing|shoe|sneaker|runway|brand|luxury|watch|apparel)\b/i],
  ['places', /\b(world|country|map|globe|street|landmark|monument|desert|canyon)\b/i],
];

function detectPixabayCategory(text) {
  const s = String(text || '');
  for (const [cat, re] of PIXABAY_CATEGORY_RULES) {
    if (re.test(s)) return cat;
  }
  return '';
}

function extractKeywords(text, maxWords = 4) {
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));

  const seen = new Set();
  const picked = [];
  for (const tok of tokens) {
    if (seen.has(tok)) continue;
    seen.add(tok);
    picked.push(tok);
    if (picked.length >= maxWords) break;
  }
  return picked.join(' ');
}

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      out[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    } else if (!out.episode) {
      out.episode = a;
    }
  }
  return out;
}

function readDiskCache(cacheDir, key) {
  if (!cacheDir) return null;
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  const file = path.join(cacheDir, `${hash}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    const payload = JSON.parse(fs.readFileSync(file, 'utf-8'));
    if (payload && Date.now() - Number(payload.ts || 0) < CACHE_TTL_MS && Array.isArray(payload.items)) {
      return payload.items;
    }
  } catch {
    return null;
  }
  return null;
}

function writeDiskCache(cacheDir, key, items) {
  if (!cacheDir) return;
  try {
    fs.mkdirSync(cacheDir, { recursive: true });
    const hash = crypto.createHash('sha256').update(key).digest('hex');
    const file = path.join(cacheDir, `${hash}.json`);
    fs.writeFileSync(file, JSON.stringify({ ts: Date.now(), items }), 'utf-8');
  } catch {
    // Non-fatal cache write error
  }
}

const USER_AGENT =
  'TechPulseStudio/5.0 (https://github.com/yuriabida3-wq/gaara; render-bot@techpulsestudio.org)';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let lastWikimediaCallAt = 0;
let openverseBlocked = false;

async function throttleHost(url) {
  if (/wikimedia\.org/i.test(url)) {
    const wait = Math.max(0, 350 - (Date.now() - lastWikimediaCallAt));
    if (wait > 0) await sleep(wait);
    lastWikimediaCallAt = Date.now();
  }
}

async function fetchWithRetry(url, opts = {}, attempts = 2) {
  for (let i = 0; i < attempts; i++) {
    await throttleHost(url);
    const resp = await fetch(url, {
      ...opts,
      headers: {
        'User-Agent': USER_AGENT,
        ...(opts.headers || {}),
      },
    });
    if (resp.status === 429 || resp.status === 503) {
      if (/openverse\.org/i.test(url)) {
        openverseBlocked = true;
        return resp;
      }
      const ra = Number(resp.headers.get('retry-after') || 0);
      const backoffMs = Math.min(2500, Math.max(800 * (i + 1), ra * 1000));
      await sleep(backoffMs);
      continue;
    }
    return resp;
  }
  return fetch(url, {
    ...opts,
    headers: {
      'User-Agent': USER_AGENT,
      ...(opts.headers || {}),
    },
  });
}

async function fetchJson(url, extraHeaders = {}) {
  const resp = await fetchWithRetry(url, {
    signal: AbortSignal.timeout(9000),
    headers: extraHeaders,
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} for ${url}`);
  }
  return resp.json();
}

async function downloadMedia(url, destBase, expectedKind = 'image') {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    await throttleHost(url);
    const resp = await fetch(url, {
      signal: AbortSignal.timeout(10000),
      headers: { 'User-Agent': USER_AGENT },
    });
    if (!resp.ok) return null;
    const ctype = (resp.headers.get('content-type') || '').toLowerCase();
    const isVideo = expectedKind === 'video' || ctype.startsWith('video/');
    if (isVideo) {
      if (!ctype.startsWith('video/')) return null;
      const cl = Number(resp.headers.get('content-length') || 0);
      if (cl > MAX_VIDEO_BYTES) return null;
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length < MIN_MEDIA_BYTES || buf.length > MAX_VIDEO_BYTES) return null;
      const ext = ctype.includes('webm') ? '.webm' : '.mp4';
      const dest = `${destBase}${ext}`;
      fs.writeFileSync(dest, buf);
      return { filename: path.basename(dest), media_type: 'video' };
    }
    if (!ctype.startsWith('image/')) return null;
    const cl = Number(resp.headers.get('content-length') || 0);
    if (cl > MAX_IMAGE_BYTES) return null;
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length < MIN_MEDIA_BYTES || buf.length > MAX_IMAGE_BYTES) return null;
    const ext = ctype.includes('png') ? '.png' : ctype.includes('webp') ? '.webp' : '.jpg';
    const dest = `${destBase}${ext}`;
    fs.writeFileSync(dest, buf);
    return { filename: path.basename(dest), media_type: 'image' };
  } catch {
    return null;
  }
}

const JUNK_TITLE_RE = /\b(1[0-8]\d\d|19[0-4]\d|engraving|manuscript|coat of arms|stamp|logo|icon|diagram|map of|gravure|woodcut|praetorius)\b/i;

function scoreCandidate(item, preferVertical, preferVideo, query = '') {
  let score = item.baseScore || 0;
  const w = Number(item.width || 0);
  const h = Number(item.height || 0);
  if (w >= 1200 || h >= 1200) score += 24;
  else if (w >= 800 || h >= 800) score += 10;
  if (w > 0 && h > 0) {
    const isPortrait = h >= w;
    if (preferVertical && isPortrait) score += 22;
    else if (!preferVertical && !isPortrait) score += 22;
  }
  if (preferVideo && item.media_type === 'video') score += 30;
  if (!preferVideo && item.media_type === 'image') score += 16;
  const titleStr = String(item.title || '').toLowerCase();
  if (JUNK_TITLE_RE.test(titleStr)) score -= 65;
  for (const tok of String(query || '').toLowerCase().split(/\s+/)) {
    if (tok.length >= 3 && titleStr.includes(tok)) score += 10;
  }
  if (item.popularity) {
    score += Math.min(35, Math.log10(item.popularity + 1) * 12);
  }
  return score;
}

async function searchPixabayPhotos(query, limit, preferVertical, category) {
  const key = process.env.PIXABAY_API_KEY?.trim();
  if (!key) return [];
  const orient = preferVertical ? 'vertical' : 'horizontal';
  const catParam = category ? `&category=${encodeURIComponent(category)}` : '';
  const url =
    `https://pixabay.com/api/?key=${encodeURIComponent(key)}` +
    `&q=${encodeURIComponent(query)}&image_type=photo&orientation=${orient}` +
    `${catParam}&safesearch=true&order=popular&min_width=800&per_page=${Math.max(5, limit * 2)}`;
  const data = await fetchJson(url);
  let hits = data?.hits || [];
  if (hits.length === 0) {
    const broadUrl =
      `https://pixabay.com/api/?key=${encodeURIComponent(key)}` +
      `&q=${encodeURIComponent(query)}&image_type=photo&safesearch=true&order=popular&per_page=${Math.max(5, limit * 2)}`;
    const broad = await fetchJson(broadUrl);
    hits = broad?.hits || [];
  }
  return hits
    .slice(0, Math.max(5, limit * 2))
    .map((h) => ({
      source: 'Pixabay',
      media_type: 'image',
      title: h.tags || query,
      url: h.largeImageURL || h.webformatURL || '',
      width: h.imageWidth || h.webformatWidth || 0,
      height: h.imageHeight || h.webformatHeight || 0,
      popularity: Number(h.likes || 0) * 3 + Number(h.downloads || 0) * 0.05,
      baseScore: 52,
      author: h.user || 'Pixabay Contributor',
      license: 'Pixabay Content License',
      license_url: 'https://pixabay.com/service/license-summary/',
    }))
    .filter((x) => Boolean(x.url));
}

async function searchPixabayVideos(query, limit, preferVertical, category) {
  const key = process.env.PIXABAY_API_KEY?.trim();
  if (!key) return [];
  const catParam = category ? `&category=${encodeURIComponent(category)}` : '';
  const url =
    `https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}` +
    `&q=${encodeURIComponent(query)}&video_type=film${catParam}` +
    `&safesearch=true&order=popular&per_page=${Math.max(4, limit)}`;
  const data = await fetchJson(url);
  const hits = data?.hits || [];
  return hits
    .map((h) => {
      const vids = h.videos || {};
      const pick =
        (vids.medium?.size && vids.medium.size <= MAX_VIDEO_BYTES ? vids.medium : null) ||
        (vids.small?.size && vids.small.size <= MAX_VIDEO_BYTES ? vids.small : null) ||
        vids.tiny ||
        null;
      if (!pick?.url) return null;
      return {
        source: 'Pixabay Video',
        media_type: 'video',
        title: h.tags || query,
        url: pick.url,
        width: pick.width || 0,
        height: pick.height || 0,
        popularity: Number(h.likes || 0) * 4 + Number(h.downloads || 0) * 0.08,
        baseScore: 56,
        author: h.user || 'Pixabay Contributor',
        license: 'Pixabay Content License',
        license_url: 'https://pixabay.com/service/license-summary/',
      };
    })
    .filter((x) => Boolean(x))
    .slice(0, limit);
}

async function searchPexelsPhotos(query, limit, preferVertical) {
  const key = process.env.PEXELS_API_KEY?.trim();
  if (!key) return [];
  const orient = preferVertical ? 'portrait' : 'landscape';
  const url =
    `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}` +
    `&orientation=${orient}&per_page=${Math.max(4, limit)}`;
  const data = await fetchJson(url, { Authorization: key });
  return (data?.photos || [])
    .slice(0, limit)
    .map((p) => ({
      source: 'Pexels',
      media_type: 'image',
      title: p.alt || query,
      url: p.src?.large2x || p.src?.large || p.src?.original || '',
      width: p.width || 0,
      height: p.height || 0,
      popularity: 120,
      baseScore: 46,
      author: p.photographer || 'Pexels Contributor',
      license: 'Pexels License (Free commercial use)',
      license_url: 'https://www.pexels.com/license/',
    }))
    .filter((x) => Boolean(x.url));
}

async function searchPexelsVideos(query, limit, preferVertical) {
  const key = process.env.PEXELS_API_KEY?.trim();
  if (!key) return [];
  const orient = preferVertical ? 'portrait' : 'landscape';
  const url =
    `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}` +
    `&orientation=${orient}&per_page=${Math.max(3, limit)}`;
  const data = await fetchJson(url, { Authorization: key });
  return (data?.videos || [])
    .map((v) => {
      const files = (v.video_files || []).filter(
        (f) => f.file_type === 'video/mp4' && f.link && Number(f.width || 0) >= 640 && Number(f.width || 0) <= 1920
      );
      files.sort((a, b) => Number(a.width || 0) - Number(b.width || 0));
      const pick = files[Math.floor(files.length / 2)] || files[0];
      if (!pick?.link) return null;
      return {
        source: 'Pexels Video',
        media_type: 'video',
        title: query,
        url: pick.link,
        width: pick.width || v.width || 0,
        height: pick.height || v.height || 0,
        popularity: 120,
        baseScore: 50,
        author: v.user?.name || 'Pexels Contributor',
        license: 'Pexels License (Free commercial use)',
        license_url: 'https://www.pexels.com/license/',
      };
    })
    .filter((x) => Boolean(x))
    .slice(0, limit);
}

async function searchNasa(query, limit) {
  const url = `https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=image&page_size=${limit}`;
  const data = await fetchJson(url);
  const items = data?.collection?.items || [];
  return items
    .slice(0, limit)
    .map((item) => {
      const meta = item.data?.[0] || {};
      const link = item.links?.find((l) => l.rel === 'preview') || item.links?.[0];
      return {
        source: 'NASA Image & Video Library',
        media_type: 'image',
        title: meta.title || query,
        url: link?.href || '',
        width: 1200,
        height: 900,
        popularity: 80,
        baseScore: 36,
        author: meta.center || 'NASA',
        license: 'Public Domain (NASA Media Usage Guidelines)',
        license_url: 'https://www.nasa.gov/nasa-brand-center/images-and-media/',
        nasa_id: meta.nasa_id || '',
      };
    })
    .filter((x) => Boolean(x.url));
}

async function searchWikimedia(query, limit) {
  const fetchCount = Math.max(10, limit * 2);
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&format=json` +
    `&generator=search&gsrnamespace=6&gsrlimit=${fetchCount}&gsrsearch=${encodeURIComponent(query)}` +
    `&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1600`;
  const data = await fetchJson(url);
  const pages = Object.values(data?.query?.pages || {});
  return pages
    .map((p) => {
      const info = p.imageinfo?.[0] || {};
      const ext = info.extmetadata || {};
      const stripTags = (s) => String(s || '').replace(/<[^>]+>/g, '').trim();
      return {
        source: 'Wikimedia Commons',
        media_type: 'image',
        title: p.title || query,
        url: info.thumburl || info.url || '',
        width: info.thumbwidth || info.width || 0,
        height: info.thumbheight || info.height || 0,
        popularity: 40,
        baseScore: 22,
        author: stripTags(ext.Artist?.value) || 'Wikimedia Contributor',
        license: stripTags(ext.LicenseShortName?.value) || 'See license URL',
        license_url: stripTags(ext.LicenseUrl?.value) || info.descriptionurl || '',
      };
    })
    .filter(
      (x) =>
        Boolean(x.url) &&
        /\.(jpe?g|png|webp)(\?|$)/i.test(x.url) &&
        !/\.(pdf|djvu|svg|tif|tiff)(\/|$|\?)/i.test(`${x.title} ${x.url}`)
    );
}

async function searchWikimediaVideos(query, limit) {
  const fetchCount = Math.max(8, limit * 2);
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&format=json` +
    `&generator=search&gsrnamespace=6&gsrlimit=${fetchCount}` +
    `&gsrsearch=${encodeURIComponent(`${query} filetype:VIDEO`)}` +
    `&prop=imageinfo&iiprop=url|mime|size|extmetadata`;
  const data = await fetchJson(url);
  const pages = Object.values(data?.query?.pages || {});
  return pages
    .map((p) => {
      const info = p.imageinfo?.[0] || {};
      const ext = info.extmetadata || {};
      const stripTags = (s) => String(s || '').replace(/<[^>]+>/g, '').trim();
      const mediaUrl = String(info.url || '');
      const sizeBytes = Number(info.size || 0);
      if (sizeBytes > MAX_VIDEO_BYTES) return null;
      return {
        source: 'Wikimedia Video',
        media_type: 'video',
        title: p.title || query,
        url: mediaUrl,
        width: info.width || 1280,
        height: info.height || 720,
        popularity: 50,
        baseScore: 44,
        author: stripTags(ext.Artist?.value) || 'Wikimedia Contributor',
        license: stripTags(ext.LicenseShortName?.value) || 'Creative Commons (Wikimedia)',
        license_url: stripTags(ext.LicenseUrl?.value) || info.descriptionurl || '',
      };
    })
    .filter((x) => Boolean(x && x.url && /\.(mp4|webm)(\?|$)/i.test(x.url)));
}

async function searchArchiveVideos(query, limit) {
  const qExpr = `(${query}) AND mediatype:(movies) AND (licenseurl:*publicdomain* OR licenseurl:*zero* OR licenseurl:*licenses/by/*)`;
  const searchUrl =
    `https://archive.org/advancedsearch.php?q=${encodeURIComponent(qExpr)}` +
    `&fl[]=identifier,title,creator,licenseurl&rows=${Math.max(3, limit)}&page=1&output=json`;
  const data = await fetchJson(searchUrl);
  const docs = data?.response?.docs || [];
  const results = [];
  for (const doc of docs.slice(0, 3)) {
    const id = doc.identifier;
    if (!id) continue;
    try {
      const meta = await fetchJson(`https://archive.org/metadata/${encodeURIComponent(id)}/files`);
      const files = Array.isArray(meta?.result) ? meta.result : [];
      const mp4 = files.find(
        (f) =>
          f.name &&
          /\.mp4$/i.test(f.name) &&
          Number(f.size || 0) >= MIN_MEDIA_BYTES &&
          Number(f.size || 0) <= MAX_VIDEO_BYTES
      );
      if (!mp4) continue;
      results.push({
        source: 'Internet Archive',
        media_type: 'video',
        title: doc.title || id,
        url: `https://archive.org/download/${encodeURIComponent(id)}/${encodeURIComponent(mp4.name)}`,
        width: 1280,
        height: 720,
        popularity: 45,
        baseScore: 40,
        author: Array.isArray(doc.creator) ? doc.creator[0] : doc.creator || 'Internet Archive Contributor',
        license: 'Public Domain / CC-BY (Internet Archive)',
        license_url: doc.licenseurl || `https://archive.org/details/${id}`,
      });
    } catch {
      // Skip item metadata errors
    }
  }
  return results;
}

async function searchOpenverse(query, limit) {
  if (openverseBlocked) return [];
  const url =
    `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}` +
    `&page_size=${Math.max(1, Math.min(12, limit))}&license_type=commercial`;
  const data = await fetchJson(url);
  return (data?.results || [])
    .slice(0, limit)
    .map((r) => ({
      source: 'Openverse (Creative Commons)',
      media_type: 'image',
      title: r.title || query,
      url: r.url || r.thumbnail || '',
      width: r.width || 0,
      height: r.height || 0,
      popularity: 30,
      baseScore: 20,
      author: r.creator || 'Creative Commons Contributor',
      license: `${String(r.license || 'CC').toUpperCase()} ${r.license_version || ''}`.trim(),
      license_url: r.license_url || r.foreign_landing_url || '',
    }))
    .filter((x) => Boolean(x.url));
}

function collectLocalAssets(episodeFile, outDir) {
  const epDir = path.dirname(path.resolve(episodeFile));
  const localAssetsDir = path.join(epDir, 'assets');
  if (!fs.existsSync(localAssetsDir)) return [];
  const entries = fs.readdirSync(localAssetsDir, { withFileTypes: true });
  const copied = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp', '.webm', '.mp4'].includes(ext)) continue;
    const src = path.join(localAssetsDir, entry.name);
    const dst = path.join(outDir, entry.name);
    fs.copyFileSync(src, dst);
    copied.push({
      source: 'Local Episode Screenshot / Clip',
      media_type: ext === '.webm' || ext === '.mp4' ? 'video' : 'image',
      title: entry.name,
      local_file: entry.name,
      author: 'User-supplied',
      license: 'User-owned / fair-use evidence screenshot',
      license_url: '',
    });
  }
  return copied;
}

async function fetchPool(query, limit, preferVertical, preferVideo, allowNasa, category, cacheDir) {
  const cacheKey = JSON.stringify({ v: 5, query, preferVertical, preferVideo, allowNasa, category });
  const cached = readDiskCache(cacheDir, cacheKey);
  if (cached) {
    return cached
      .map((item) => ({ ...item, _score: scoreCandidate(item, preferVertical, preferVideo, query) }))
      .sort((a, b) => b._score - a._score);
  }

  const tasks = [
    searchPixabayPhotos(query, limit, preferVertical, category),
    searchPexelsPhotos(query, limit, preferVertical),
    searchWikimedia(query, limit),
    searchOpenverse(query, limit),
  ];
  if (preferVideo) {
    tasks.push(searchPixabayVideos(query, limit, preferVertical, category));
    tasks.push(searchPexelsVideos(query, limit, preferVertical));
    tasks.push(searchWikimediaVideos(query, limit));
  }
  // Gate NASA strictly behind space-related topics so non-space videos stay relevant
  if (allowNasa) {
    tasks.push(searchNasa(query, limit));
  }

  const settled = await Promise.allSettled(tasks);
  const pool = [];
  for (const res of settled) {
    if (res.status === 'fulfilled') pool.push(...res.value);
  }

  if (pool.length > 0) {
    writeDiskCache(cacheDir, cacheKey, pool);
  }

  return pool
    .map((item) => ({ ...item, _score: scoreCandidate(item, preferVertical, preferVideo, query) }))
    .sort((a, b) => b._score - a._score);
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.episode || !args.out) {
    console.error(
      'Usage: node pipeline/03_assets.mjs <episode.json> --out <dir> [--aspect 9:16|16:9] [--limit 5] [--media-mode photo|auto|video] [--cache .cache/media]'
    );
    process.exit(1);
  }

  const rawEp = fs.readFileSync(path.resolve(args.episode), 'utf-8');
  let episode;
  try {
    episode = JSON.parse(rawEp);
  } catch {
    episode = JSON.parse(sanitizeJsonText(rawEp).text);
  }
  const outDir = path.resolve(args.out);
  const cacheDir = args.cache ? path.resolve(args.cache) : path.resolve(process.cwd(), '.cache/media');
  const limit = Math.max(2, Math.min(8, Number(args.limit || 5)));
  const mediaMode = ['photo', 'auto', 'video'].includes(String(args['media-mode'] || 'auto'))
    ? String(args['media-mode'] || 'auto')
    : 'auto';
  const preferVertical = args.aspect === '9:16' || (args.aspect !== '16:9' && episode.format === 'short');
  const fallbackTopic = String(args.query || episode.topic || episode.title || 'technology studio').trim();
  const episodeCategory = detectPixabayCategory(`${episode.topic || ''} ${episode.title || ''}`);
  fs.mkdirSync(outDir, { recursive: true });

  const localAssets = collectLocalAssets(args.episode, outDir);
  const allRecords = [...localAssets];
  const usedUrls = new Set();
  const episodePool = [];
  const seenPoolUrls = new Set();
  const pushToEpisodePool = (items) => {
    for (const item of items) {
      if (!item?.url || seenPoolUrls.has(item.url)) continue;
      seenPoolUrls.add(item.url);
      episodePool.push(item);
    }
  };
  const sceneManifest = {};

  // Seed episode-wide stock pool once from core topic so every scene has guaranteed unique fallbacks
  const seedTopicQuery = extractKeywords(fallbackTopic, 2) || episodeCategory || 'technology';
  const seedPool = await fetchPool(
    seedTopicQuery,
    8,
    preferVertical,
    mediaMode !== 'photo',
    SPACE_RE.test(fallbackTopic),
    episodeCategory,
    cacheDir
  );
  pushToEpisodePool(seedPool);

  for (const scene of episode.scenes || []) {
    if (scene.type === 'chapter_bumper' || scene.hero_media?.url) continue;

    // 1. Always honor exact user-locked media first so browser preview == rendered MP4
    const locked = scene.locked_media;
    if (locked && locked.locked && locked.url) {
      const base = path.join(outDir, `bg_${scene.id}`);
      const isLocal = locked.url.startsWith('/assets/library/') || locked.url.startsWith('/');
      let pickedLocked = null;
      if (isLocal) {
        const localCand = path.resolve(process.cwd(), 'public', locked.url.replace(/^\/+/, ''));
        if (fs.existsSync(localCand)) {
          const ext = path.extname(localCand) || (locked.kind === 'video' ? '.mp4' : '.jpg');
          const destName = `bg_${scene.id}${ext}`;
          fs.copyFileSync(localCand, path.join(outDir, destName));
          pickedLocked = { filename: destName, media_type: locked.kind || 'image' };
        }
      } else if (/^https?:\/\//i.test(locked.url)) {
        pickedLocked = await downloadMedia(locked.url, base, locked.kind || 'image');
      }
      if (pickedLocked) {
        sceneManifest[scene.id] = {
          local_file: pickedLocked.filename,
          media_type: pickedLocked.media_type,
          query: locked.query || 'locked',
          source: locked.source || 'locked',
          author: locked.label || 'Locked Media',
          license: locked.license || 'User-selected',
          title: locked.label || scene.id,
          locked: true,
          score: 100,
        };
        console.log(`[assets] ${scene.id} <- LOCKED (${pickedLocked.filename})`);
        continue;
      }
    }

    const sceneText = `${scene.broll_query || ''} ${scene.data?.headline || ''} ${scene.narration || ''}`;
    const primaryQuery = String(
      scene.broll_query?.trim() || extractKeywords(sceneText, 3) || extractKeywords(fallbackTopic, 2) || fallbackTopic
    ).trim();
    const twoWordFallback =
      extractKeywords(primaryQuery, 2) ||
      extractKeywords(sceneText, 2) ||
      extractKeywords(fallbackTopic, 2) ||
      episodeCategory ||
      '';
    const category = detectPixabayCategory(sceneText) || episodeCategory;
    const allowNasa = SPACE_RE.test(sceneText) || SPACE_RE.test(fallbackTopic);

    const sceneKind = scene.media_kind || 'auto';
    const preferVideo =
      mediaMode === 'video' ||
      sceneKind === 'video' ||
      (mediaMode === 'auto' && sceneKind !== 'photo' && ['hook_slam', 'terminal_demo', 'big_stat'].includes(scene.type));

    let pool = await fetchPool(primaryQuery, limit, preferVertical, preferVideo, allowNasa, category, cacheDir);
    if (pool.length < 2 && twoWordFallback && twoWordFallback !== primaryQuery) {
      const extra2 = await fetchPool(twoWordFallback, limit, preferVertical, preferVideo, allowNasa, category, cacheDir);
      pool = [...pool, ...extra2];
    }

    // Strict noun-overlap check: NEVER inject unrelated random leftovers from episodePool
    const queryTokens = new Set(
      primaryQuery
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
    );
    const rankedCandidates = pool
      .map((cand) => {
        const hay = `${cand.title || ''} ${cand.tags || ''} ${cand.author || ''}`.toLowerCase();
        let hits = 0;
        for (const tok of queryTokens) {
          if (hay.includes(tok)) hits++;
        }
        const overlapRatio = queryTokens.size > 0 ? hits / queryTokens.size : 0;
        return { ...cand, _overlap: overlapRatio, _score: (cand._score || 0) + overlapRatio * 40 };
      })
      .filter((cand) => queryTokens.size === 0 || cand._overlap > 0 || cand.source === 'pixabay' || cand.source === 'pexels')
      .sort((a, b) => b._score - a._score);

    for (const item of rankedCandidates.slice(0, 3)) allRecords.push(item);

    let picked = null;
    let pickedMeta = null;
    let tries = 0;
    for (const cand of rankedCandidates) {
      if (usedUrls.has(cand.url)) continue;
      if (tries >= 4) break;
      tries++;
      const base = path.join(outDir, `bg_${scene.id}`);
      const dl = await downloadMedia(cand.url, base, cand.media_type);
      if (dl) {
        usedUrls.add(cand.url);
        picked = dl;
        pickedMeta = cand;
        break;
      }
    }

    if (picked && pickedMeta) {
      sceneManifest[scene.id] = {
        local_file: picked.filename,
        media_type: picked.media_type,
        query: primaryQuery,
        category: category || undefined,
        source: pickedMeta.source,
        author: pickedMeta.author,
        license: pickedMeta.license,
        title: pickedMeta.title,
        score: Math.round(pickedMeta._score),
      };
      console.log(
        `[assets] ${scene.id} <- ${pickedMeta.source} [${picked.media_type}] (${picked.filename}, score ${Math.round(
          pickedMeta._score
        )})`
      );
    } else {
      console.log(`[assets] ${scene.id} <- skipped (no strong noun match for "${primaryQuery}"; hybrid graphics will cover cleanly)`);
    }
  }

  const manifestPath = path.join(outDir, 'manifest.json');
  fs.writeFileSync(
    manifestPath,
    JSON.stringify(
      {
        episode_id: episode.id,
        aspect: preferVertical ? '9:16' : '16:9',
        media_mode: mediaMode,
        scenes: sceneManifest,
      },
      null,
      2
    ),
    'utf-8'
  );

  const licenseLog = {
    episode_id: episode.id,
    query: fallbackTopic,
    media_mode: mediaMode,
    total_assets: allRecords.length,
    downloaded_scene_bgs: Object.keys(sceneManifest).length,
    local_assets_copied: localAssets.length,
    pixabay_enabled: Boolean(process.env.PIXABAY_API_KEY?.trim()),
    pexels_enabled: Boolean(process.env.PEXELS_API_KEY?.trim()),
    assets: allRecords.map(({ _score, ...rest }) => rest),
  };

  const outPath = path.join(outDir, 'licenses.json');
  fs.writeFileSync(outPath, JSON.stringify(licenseLog, null, 2), 'utf-8');
  console.log(
    `[assets] Downloaded ${licenseLog.downloaded_scene_bgs} B-roll asset(s) (mode=${mediaMode}, Pixabay=${licenseLog.pixabay_enabled}, Pexels=${licenseLog.pexels_enabled}) -> ${manifestPath}`
  );
}

main().catch((err) => {
  console.error(`[assets] Failed: ${err.message}`);
  process.exit(1);
});
