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

export function parseAtom(xml: string): { url: string; title: string; publishedAt: number; excerpt?: string }[] {
  const out: { url: string; title: string; publishedAt: number; excerpt?: string }[] = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const title = /<title[^>]*>([\s\S]*?)<\/title>/.exec(e)?.[1];
    const url = (/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/.exec(e) ?? /<link[^>]*href="([^"]+)"/.exec(e))?.[1];
    const date = (/<published>([^<]+)<\/published>/.exec(e) ?? /<updated>([^<]+)<\/updated>/.exec(e))?.[1];
    const summary = /<summary[^>]*>([\s\S]*?)<\/summary>/.exec(e)?.[1];
    const publishedAt = date ? Date.parse(date) : NaN;
    if (title && url && !Number.isNaN(publishedAt)) {
      const excerpt = summary ? clip(stripTags(summary)) : '';
      out.push({ url: decodeEntities(url), title: decodeEntities(title), publishedAt, ...(excerpt ? { excerpt } : {}) });
    }
  }
  return out;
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

  if (src.kind === 'atom') {
    for (const e of parseAtom(await get(src.url))) {
      if (e.publishedAt < cutoff || seen.has(e.url)) continue;
      seenUrls.push(e.url);
      const category = src.category === 'keywords' ? categoryFor(e.title) : src.category;
      if (!category) {
        dropped.push({ url: e.url, title: e.title, reason: 'off-topic' });
        continue;
      }
      const v = classify(e.title);
      items.push({ ...e, category, tag: v.keep ? v.tag : src.defaultTag });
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
        dateOnly: true, // sitemap times are batch stamps, page dates have no time
      });
    } catch {
      // leave unseen so the next run retries it
    }
  }
  return { items, dropped, seenUrls };
}
