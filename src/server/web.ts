// Website sources: Atom feeds and sitemaps. No Devvit imports, so this runs in plain Node too.
import { classify, type Tag } from './filter.ts';
import { categoryFor, type Category, type WebSource } from './sources.ts';

export type WebItem = {
  url: string;
  title: string;
  publishedAt: number;
  category: Category;
  tag: Tag;
  excerpt?: string;
  /** publishedAt is a calendar date only (no meaningful time of day). */
  dateOnly?: boolean;
  /** Preview image URL (feed thumbnail or the page's og:image). */
  image?: string;
};
export type WebDrop = { url: string; title: string; reason: string };
export type WebResult = { items: WebItem[]; dropped: WebDrop[]; seenUrls: string[] };

const USER_AGENT = 'spirits-brief/1.0 (Reddit Devvit app; personal digest)';
const MAX_PAGE_FETCHES = 15; // sitemap entries need a page fetch for their title

export function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

const stripTags = (html: string) => decodeEntities(decodeEntities(html).replace(/<[^>]*>/g, ' '));
const clip = (s: string, n = 300) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s);

export type FeedEntry = {
  url: string;
  title: string;
  publishedAt: number;
  excerpt?: string;
  image?: string;
  categories: string[];
};

/** Bigger versions of known tiny feed thumbnails. */
function upsizeImage(url: string): string {
  return url
    .replace(/\/s72-c(-[a-z0-9]+)?\//, '/s400/') // Blogger
    .replace(/=s72-c(-[a-z0-9]+)?$/, '=s400'); // Blogger, newer URL form
}

/** First image URL in a feed entry: media tags, an image enclosure, then an <img> in the content. */
export function feedImage(entry: string): string | undefined {
  const raw =
    /<media:thumbnail[^>]*\burl="([^"]+)"/i.exec(entry)?.[1] ??
    /<media:content[^>]*\burl="([^"]+\.(?:jpe?g|png|webp|gif)[^"]*)"/i.exec(entry)?.[1] ??
    /<media:content[^>]*medium="image"[^>]*\burl="([^"]+)"/i.exec(entry)?.[1] ??
    /<enclosure[^>]*\burl="([^"]+)"[^>]*type="image\//i.exec(entry)?.[1] ??
    /<enclosure[^>]*type="image\/[^"]*"[^>]*\burl="([^"]+)"/i.exec(entry)?.[1] ??
    /<img[^>]*?\bsrc=["']([^"']+)["']/i.exec(decodeEntities(entry))?.[1];
  if (!raw) return undefined;
  const url = decodeEntities(raw);
  return /^https?:\/\//.test(url) ? upsizeImage(url) : undefined;
}

/** Atom <entry> or RSS <item> elements. */
export function parseFeed(xml: string): FeedEntry[] {
  const out: FeedEntry[] = [];
  for (const m of xml.matchAll(/<(entry|item)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)) {
    const e = m[2];
    const title = /<title[^>]*>([\s\S]*?)<\/title>/.exec(e)?.[1];
    const url = (
      /<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)/.exec(e) ??
      /<link(?![^>]*rel=["'](?:replies|edit|self))[^>]*href=["']([^"']+)/.exec(e) ??
      /<link>([^<]+)<\/link>/.exec(e)
    )?.[1];
    const date = (
      /<published>([^<]+)<\/published>/.exec(e) ??
      /<pubDate>([^<]+)<\/pubDate>/.exec(e) ??
      /<updated>([^<]+)<\/updated>/.exec(e)
    )?.[1];
    const summary = (
      /<summary[^>]*>([\s\S]*?)<\/summary>/.exec(e) ??
      /<description>([\s\S]*?)<\/description>/.exec(e) ??
      /<content[^>]*>([\s\S]*?)<\/content>/.exec(e) // Blogger has the full post only
    )?.[1];
    const categories = [
      ...[...e.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/g)].map((c) => decodeEntities(c[1])),
      ...[...e.matchAll(/<category[^>]*\bterm=["']([^"']+)/g)].map((c) => decodeEntities(c[1])),
    ];
    const publishedAt = date ? Date.parse(date.trim()) : NaN;
    if (title && url && !Number.isNaN(publishedAt)) {
      const excerpt = summary
        ? clip(stripTags(summary).replace(/\s*The post .* appeared first on .*$/, '').replace(/\s*\[(…|\.\.\.)\]\s*$/, '…'))
        : '';
      const image = feedImage(e);
      out.push({
        url: decodeEntities(url).trim(),
        title: decodeEntities(title),
        publishedAt,
        categories,
        ...(excerpt ? { excerpt } : {}),
        ...(image ? { image } : {}),
      });
    }
  }
  return out;
}

/** og:image (or twitter:image) of a page. */
export function parsePageImage(html: string): string | undefined {
  const raw =
    /<meta[^>]+property="og:image(?::url)?"[^>]+content="([^"]+)"/i.exec(html)?.[1] ??
    /<meta[^>]+content="([^"]+)"[^>]+property="og:image(?::url)?"/i.exec(html)?.[1] ??
    /<meta[^>]+name="twitter:image"[^>]+content="([^"]+)"/i.exec(html)?.[1];
  const url = raw ? decodeEntities(raw) : undefined;
  return url && /^https?:\/\//.test(url) ? url : undefined;
}

/** Looks up a page's og:image; undefined on any failure. */
export async function fetchPageImage(url: string): Promise<string | undefined> {
  try {
    return parsePageImage(await get(url));
  } catch {
    return undefined;
  }
}

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';

/**
 * Description and visible publish date from an article page. The date is the first
 * "Month D, YYYY" that is not inside an element with `ignoreDateClass` (related-article
 * links) and is not after `latest`.
 */
export function parsePageDetails(
  html: string,
  opts: { latest: number; ignoreDateClass?: string }
): { excerpt?: string; date?: number } {
  const desc =
    /<meta[^>]+content="([^"]*)"[^>]+property="og:description"/i.exec(html)?.[1] ??
    /<meta[^>]+property="og:description"[^>]+content="([^"]*)"/i.exec(html)?.[1];
  let date: number | undefined;
  for (const m of html.matchAll(new RegExp(`(<[^<>]*>)\\s*(${MONTHS}) (\\d{1,2}), (20\\d\\d)\\b`, 'g'))) {
    if (opts.ignoreDateClass && m[1].includes(opts.ignoreDateClass)) continue;
    // Noon Eastern (17:00 UTC) on that date, so it lands on the right day in ET.
    const d = Date.parse(`${m[2]} ${m[3]}, ${m[4]} 17:00:00 UTC`);
    if (!Number.isNaN(d) && d <= opts.latest) {
      date = d;
      break;
    }
  }
  const excerpt = desc ? clip(decodeEntities(desc)) : '';
  return { ...(excerpt ? { excerpt } : {}), ...(date !== undefined ? { date } : {}) };
}

export function parseSitemap(xml: string): { url: string; lastmod: number }[] {
  const out: { url: string; lastmod: number }[] = [];
  for (const m of xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]+)<\/lastmod>)?/g)) {
    const lastmod = m[2] ? Date.parse(m[2]) : NaN;
    if (!Number.isNaN(lastmod)) out.push({ url: decodeEntities(m[1]), lastmod });
  }
  return out;
}

export function parsePageTitle(html: string, siteName: string): string | undefined {
  const raw =
    /<meta[^>]+property="og:title"[^>]+content="([^"]*)"/i.exec(html)?.[1] ??
    /<meta[^>]+content="([^"]*)"[^>]+property="og:title"/i.exec(html)?.[1] ??
    /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  if (!raw) return undefined;
  const t = decodeEntities(raw).replace(new RegExp(`\\s*[|\\-–—]\\s*${siteName}\\s*$`, 'i'), '');
  return t || undefined;
}

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

/**
 * Read one website source. Returns items newer than `cutoff` whose URL is not in `seen`.
 * `seenUrls` lists every URL that was fully processed and should be remembered.
 */
export async function readWebSource(src: WebSource, cutoff: number, seen: Set<string>): Promise<WebResult> {
  const items: WebItem[] = [];
  const dropped: WebDrop[] = [];
  const seenUrls: string[] = [];

  if (src.kind === 'feed') {
    let imageFetches = 0;
    for (const e of parseFeed(await get(src.url))) {
      if (e.publishedAt < cutoff || seen.has(e.url)) continue;
      seenUrls.push(e.url);
      if (src.onlyCategories && !e.categories.some((c) => src.onlyCategories!.test(c))) {
        dropped.push({ url: e.url, title: e.title, reason: 'off-topic' });
        continue;
      }
      const category =
        src.category === 'keywords'
          ? categoryFor(e.title)
          : src.byKeywords
            ? (categoryFor(e.title, true) ?? src.category)
            : src.category;
      if (!category) {
        dropped.push({ url: e.url, title: e.title, reason: 'off-topic' });
        continue;
      }
      const v = classify(e.title);
      const byCat = src.tagByCategory?.find(([re]) => e.categories.some((c) => re.test(c)))?.[1];
      // Feeds without images: use the article's own preview image.
      let image = e.image;
      if (!image && imageFetches < MAX_PAGE_FETCHES) {
        imageFetches++;
        image = await fetchPageImage(e.url);
      }
      items.push({
        url: e.url,
        title: e.title,
        publishedAt: e.publishedAt,
        category,
        tag: v.keep ? v.tag : (byCat ?? src.defaultTag),
        ...(e.excerpt ? { excerpt: e.excerpt } : {}),
        ...(image ? { image } : {}),
      });
    }
    return { items, dropped, seenUrls };
  }

  // sitemap
  const candidates = parseSitemap(await get(src.url))
    .filter((e) => e.lastmod >= cutoff && !seen.has(e.url))
    .map((e) => ({ ...e, tag: src.paths.find(([re]) => re.test(e.url))?.[1] }))
    .filter((e): e is typeof e & { tag: Tag } => e.tag !== undefined)
    .sort((a, b) => b.lastmod - a.lastmod)
    .slice(0, MAX_PAGE_FETCHES); // the rest wait for the next run

  for (const c of candidates) {
    try {
      const html = await get(c.url);
      const title = parsePageTitle(html, src.name);
      if (!title) throw new Error('no title');
      const { excerpt, date } = parsePageDetails(html, {
        latest: c.lastmod + 86400_000,
        ...(src.ignoreDateClass ? { ignoreDateClass: src.ignoreDateClass } : {}),
      });
      seenUrls.push(c.url);
      // Old articles get re-stamped in the sitemap when the site republishes; skip them.
      if (date !== undefined && date < cutoff - 2 * 86400_000) continue;
      items.push({
        url: c.url,
        title,
        publishedAt: date ?? c.lastmod,
        category: src.category,
        tag: c.tag,
        ...(excerpt ? { excerpt } : {}),
        ...(parsePageImage(html) ? { image: parsePageImage(html) } : {}),
        dateOnly: true, // sitemap times are batch stamps, page dates have no time
      });
    } catch {
      // leave unseen so the next run retries it
    }
  }
  return { items, dropped, seenUrls };
}
