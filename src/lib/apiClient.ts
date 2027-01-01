import type { AspectRatio, Episode } from '../types/episode.ts';

export interface VideoHit {
  url: string;
  thumbnail: string;
  source: string;
  author: string;
  title: string;
  duration: number;
  license: string;
}

export interface BrollResultItem {
  url: string;
  kind: 'image' | 'video';
  source: string;
  author: string;
  query: string;
  title: string;
}

export async function parseApiResponse<T = Record<string, unknown>>(
  resp: Response
): Promise<{ isStaticHtml: boolean; ok: boolean; data: T | null; error: string }> {
  const ct = (resp.headers.get('content-type') || '').toLowerCase();
  const raw = await resp.text();
  const trimmed = raw.trim();
  const looksLikeHtml =
    ct.includes('text/html') ||
    trimmed.startsWith('<!') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<HTML');

  if (looksLikeHtml || !trimmed) {
    return {
      isStaticHtml: true,
      ok: false,
      data: null,
      error: 'Static dashboard mode (no live backend server at /api).',
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T & { error?: string };
    return {
      isStaticHtml: false,
      ok: resp.ok,
      data: parsed,
      error: !resp.ok ? parsed?.error || `HTTP ${resp.status}` : '',
    };
  } catch {
    return {
      isStaticHtml: trimmed.includes('<'),
      ok: false,
      data: null,
      error: `Invalid JSON response (HTTP ${resp.status}).`,
    };
  }
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'after', 'before',
  'about', 'dark', 'light', 'real', 'video', 'clip', 'clips', 'footage', 'scene',
]);

function buildQueryFallbacks(rawQuery: string): string[] {
  const clean = rawQuery.trim().replace(/\s+/g, ' ');
  if (!clean) return ['robot'];
  const words = clean
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  const candidates = [clean];
  if (words.length >= 2) {
    candidates.push(words.slice(0, 2).join(' '));
  }
  for (const w of words) {
    candidates.push(w);
  }
  return Array.from(new Set(candidates)).slice(0, 4);
}

async function queryWikimediaVideosBrowser(qStr: string): Promise<VideoHit[]> {
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=8` +
    `&gsrsearch=${encodeURIComponent(`${qStr} filetype:VIDEO`)}&prop=imageinfo&iiprop=url|mime|size`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!resp.ok) return [];
  const data = await resp.json();
  const pages = Object.values((data?.query?.pages || {}) as Record<string, { title?: string; imageinfo?: Array<Record<string, unknown>> }>);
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
    .filter((x) => x.url.startsWith('https://') && /\.(mp4|webm)(\?|$)/i.test(x.url));
}

async function queryNasaVideosBrowser(qStr: string): Promise<VideoHit[]> {
  const url = `https://images-api.nasa.gov/search?q=${encodeURIComponent(qStr)}&media_type=video&page_size=4`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!resp.ok) return [];
  const data = await resp.json();
  const items = ((data?.collection?.items || []) as Array<{
    href?: string;
    data?: Array<{ title?: string; center?: string }>;
    links?: Array<{ rel?: string; href?: string }>;
  }>).slice(0, 4);

  const settled = await Promise.allSettled(
    items.map(async (item) => {
      if (!item.href) return null;
      const safeHref = encodeURI(item.href.replace(/^http:\/\//i, 'https://'));
      const assetResp = await fetch(safeHref, { signal: AbortSignal.timeout(7000) });
      if (!assetResp.ok) return null;
      const assetList = (await assetResp.json()) as string[];
      const rawMp4 =
        assetList.find((u) => /~medium\.mp4$/i.test(u)) ||
        assetList.find((u) => /~small\.mp4$/i.test(u)) ||
        assetList.find((u) => /\.mp4$/i.test(u));
      if (!rawMp4) return null;
      const mp4 = encodeURI(rawMp4.replace(/^http:\/\//i, 'https://'));
      const meta = item.data?.[0] || {};
      const thumb = (item.links?.find((l) => l.rel === 'preview')?.href || '').replace(/^http:\/\//i, 'https://');
      return {
        url: mp4,
        thumbnail: thumb.startsWith('https://') ? encodeURI(thumb) : '',
        source: 'NASA Public Domain',
        author: String(meta.center || 'NASA'),
        title: String(meta.title || qStr),
        duration: 15,
        license: 'Public domain / NASA',
      };
    })
  );

  return settled
    .filter((r): r is PromiseFulfilledResult<VideoHit | null> => r.status === 'fulfilled' && Boolean(r.value))
    .map((r) => r.value as VideoHit);
}

export async function searchFreeClipsBrowser(query: string): Promise<VideoHit[]> {
  const queries = buildQueryFallbacks(query);
  const collected: VideoHit[] = [];
  const seen = new Set<string>();

  for (const qStr of queries) {
    const [wm, nasa] = await Promise.allSettled([
      queryWikimediaVideosBrowser(qStr),
      queryNasaVideosBrowser(qStr),
    ]);
    for (const res of [nasa, wm]) {
      if (res.status === 'fulfilled') {
        for (const hit of res.value) {
          if (!seen.has(hit.url)) {
            seen.add(hit.url);
            collected.push(hit);
          }
        }
      }
    }
    if (collected.length >= 6) break;
  }
  return collected.slice(0, 12);
}

export async function resolveBrollBrowser(
  episode: Episode,
  _aspect: AspectRatio
): Promise<Record<string, BrollResultItem>> {
  const results: Record<string, BrollResultItem> = {};
  const used = new Set<string>();
  const scenes = (episode.scenes || []).slice(0, 18);

  for (const sc of scenes) {
    if (!sc.id || sc.type === 'chapter_bumper' || sc.hero_media?.url) continue;
    const rawQ = (sc.broll_query || sc.data?.headline || episode.topic || 'robotics lab').trim();
    const q = buildQueryFallbacks(rawQ)[0] || 'robotics';
    try {
      const url =
        `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=6` +
        `&gsrsearch=${encodeURIComponent(q)}&prop=imageinfo&iiprop=url|size&iiurlwidth=1280`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!resp.ok) continue;
      const d = await resp.json();
      const pages = Object.values((d?.query?.pages || {}) as Record<string, { title?: string; imageinfo?: Array<Record<string, unknown>> }>);
      const valid = pages
        .map((p) => {
          const info = p.imageinfo?.[0] || {};
          return {
            url: String(info.thumburl || info.url || '').replace(/^http:\/\//i, 'https://'),
            title: String(p.title || q).replace(/^File:/i, ''),
          };
        })
        .filter(
          (x) =>
            x.url.startsWith('https://') &&
            /\.(jpe?g|png|webp)(\?|$)/i.test(x.url) &&
            !/\.(pdf|djvu|svg|tif|tiff)(\/|$|\?)/i.test(`${x.title} ${x.url}`)
        );
      const chosen = valid.find((x) => !used.has(x.url)) || valid[0];
      if (chosen) {
        used.add(chosen.url);
        results[sc.id] = {
          url: chosen.url,
          kind: 'image',
          source: 'Wikimedia',
          author: 'Wikimedia Commons',
          query: q,
          title: chosen.title,
        };
      }
    } catch {
      // Skip scene on transient network error
    }
  }
  return results;
}
