import { reddit, redis } from '@devvit/web/server';
import { classify, type Tag } from './filter.ts';
import { CATEGORIES, SUBREDDITS, type Category } from './sources.ts';

export const TARGET_SUBREDDIT = 'bugulaSpiritsBrief';
export const TIME_ZONE = 'America/New_York';

const SEEN_KEY = 'brief:seen:reddit'; // post id -> time first seen
const ITEMS_KEY = 'brief:items'; // kept items as JSON -> createdAt ms (for the outside site)
const WINDOW_MS = 48 * 3600_000; // never reach back further than 48h
const SEEN_TTL_MS = 3 * 86400_000; // only needs to outlive the 48h window
const ITEMS_TTL_MS = 90 * 86400_000;

export type Item = {
  id: string;
  source: string; // e.g. "r/cognac"
  category: Category;
  title: string;
  author: string;
  url: string;
  createdAt: number;
  tag: Tag;
  flair?: string;
  /** Start of the post's text, for summaries on the site. */
  excerpt?: string;
  /** Preview image (Reddit's thumbnail of the post's image or link). */
  image?: string;
};
export type Dropped = { source: string; title: string; url: string; reason: string };
export type Collected = { kept: Item[]; dropped: Dropped[]; errors: string[] };
export type BriefKind = 'morning' | 'update' | 'manual';

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const link = (permalink: string) => `https://www.reddit.com${permalink}`;

type RedditPost = Awaited<ReturnType<ReturnType<typeof reddit.getNewPosts>['all']>>[number];

/** Best preview image for a post: the higher-resolution enriched thumbnail, else the basic one. */
async function postImage(p: RedditPost): Promise<string | undefined> {
  let url: string | undefined;
  try {
    const t = await p.getEnrichedThumbnail();
    if (t && !t.isObfuscatedDefault) url = t.image.url;
  } catch {
    // fall back below
  }
  if (!url && !p.nsfw) url = p.thumbnail?.url;
  url = url?.replace(/&amp;/g, '&');
  return url && /^https:\/\//.test(url) ? url : undefined;
}

async function loadSeen(): Promise<Set<string>> {
  const members = await redis.zRange(SEEN_KEY, 0, -1);
  return new Set(members.map((m) => m.member));
}

export async function collect(opts: { markSeen: boolean; ignoreSeen: boolean }): Promise<Collected> {
  const now = Date.now();
  const cutoff = now - WINDOW_MS;
  const seen = opts.ignoreSeen ? new Set<string>() : await loadSeen();
  const kept: Item[] = [];
  const dropped: Dropped[] = [];
  const errors: string[] = [];
  const newlySeen: { member: string; score: number }[] = [];

  const results = await Promise.all(
    SUBREDDITS.map(async (s) => {
      try {
        return { s, posts: await reddit.getNewPosts({ subredditName: s.name, limit: s.limit, pageSize: 100 }).all() };
      } catch (e) {
        errors.push(`r/${s.name}: ${errMsg(e)}`);
        console.error(`[spirits-brief] read r/${s.name} failed: ${errMsg(e)}`);
        return { s, posts: [] };
      }
    })
  );

  for (const { s, posts } of results) {
    for (const p of posts) {
      const createdAt = p.createdAt.getTime();
      if (createdAt < cutoff || p.stickied || seen.has(p.id)) continue;
      seen.add(p.id); // crossposts can show up twice in one run
      newlySeen.push({ member: p.id, score: now });

      const source = `r/${p.subredditName}`;
      const flair = p.flair?.text || undefined;
      const verdict = classify(p.title, flair);
      if (verdict.keep) {
        const excerpt = p.body?.replace(/\s+/g, ' ').trim().slice(0, 600);
        const image = await postImage(p);
        kept.push({
          ...(excerpt ? { excerpt } : {}),
          ...(image ? { image } : {}),
          id: p.id,
          source,
          category: s.category,
          title: p.title,
          author: p.authorName,
          url: link(p.permalink),
          createdAt,
          tag: verdict.tag,
          ...(flair ? { flair } : {}),
        });
      } else {
        dropped.push({ source, title: p.title, url: link(p.permalink), reason: verdict.reason });
      }
    }
  }

  if (opts.markSeen) {
    if (newlySeen.length) await redis.zAdd(SEEN_KEY, ...newlySeen);
    await redis.zRemRangeByScore(SEEN_KEY, 0, now - SEEN_TTL_MS);
    if (kept.length) {
      await redis.zAdd(ITEMS_KEY, ...kept.map((i) => ({ member: JSON.stringify(i), score: i.createdAt })));
    }
    await redis.zRemRangeByScore(ITEMS_KEY, 0, now - ITEMS_TTL_MS);
  }

  kept.sort((a, b) => b.createdAt - a.createdAt);
  return { kept, dropped, errors };
}

/** Kept items with createdAt >= sinceMs, newest first. Served to the GitHub site. */
export async function readItems(sinceMs: number): Promise<Item[]> {
  const rows = await redis.zRange(ITEMS_KEY, sinceMs, Date.now() + 86400_000, { by: 'score' });
  const items: Item[] = [];
  for (const r of rows) {
    try {
      const i = JSON.parse(r.member) as Partial<Item>;
      // Rows from the first app version lack these fields; skip them.
      if (i.url && i.source && i.category && i.title && i.tag) items.push(i as Item);
    } catch {
      // skip a malformed row
    }
  }
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

// ---------- rendering ----------

const TAG_ORDER: Tag[] = ['release', 'news', 'review'];
const TAG_LABEL: Record<Tag, string> = { release: 'Release', news: 'News', review: 'Review' };

const mdEscape = (s: string) => s.replace(/([\\\[\]()*_~^`>#|])/g, '\\$1');

function ago(ms: number, now: number): string {
  const h = Math.round((now - ms) / 3600_000);
  if (h < 1) return 'just now';
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function easternHour(d: Date): number {
  return Number(
    new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hour: 'numeric', hourCycle: 'h23' }).format(d)
  );
}

function easternStamp(d: Date): string {
  const day = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(d);
  const time = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit' }).format(d);
  return `${day} · ${time} ET`;
}

export function render(kind: BriefKind, c: Collected, now = new Date()): { title: string; text: string } {
  const label = kind === 'morning' ? 'Spirits Brief' : 'Spirits Brief update';
  const title = `${label} · ${easternStamp(now)}`;
  const lines: string[] = [];

  if (c.kept.length === 0) lines.push('_No new releases, news or reviews this time._', '');

  for (const cat of CATEGORIES) {
    const items = c.kept
      .filter((i) => i.category === cat)
      .sort((a, b) => TAG_ORDER.indexOf(a.tag) - TAG_ORDER.indexOf(b.tag) || b.createdAt - a.createdAt);
    if (items.length === 0) continue;
    lines.push(`## ${cat}`, '');
    for (const i of items) {
      lines.push(
        `- **${TAG_LABEL[i.tag]}** · [${mdEscape(i.title)}](${i.url}) · ${i.source} · ${ago(i.createdAt, now.getTime())}`
      );
    }
    lines.push('');
  }

  if (c.errors.length) {
    lines.push('## Problems this run', '');
    for (const e of c.errors) lines.push(`- ${mdEscape(e)}`);
    lines.push('');
  }

  if (c.dropped.length) {
    lines.push('---', '', `**Filtered out (${c.dropped.length})**, for tuning the rules:`, '');
    for (const d of c.dropped.slice(0, 40)) {
      lines.push(`- [${mdEscape(d.title)}](${d.url}) · ${d.source} · ${d.reason}`);
    }
    if (c.dropped.length > 40) lines.push(`- …and ${c.dropped.length - 40} more`);
  }

  return { title, text: lines.join('\n') };
}

// ---------- run ----------

/** Read the subreddits and store newly kept items. Runs hourly. */
export async function collectAndStore(): Promise<Collected> {
  const c = await collect({ markSeen: true, ignoreSeen: false });
  console.log(`[spirits-brief] collect: kept ${c.kept.length}, dropped ${c.dropped.length}, errors ${c.errors.length}`);
  return c;
}

/** Post a digest of the last 24 hours of stored items to r/bugulaSpiritsBrief (manual only). */
export async function postDigest(): Promise<{ kept: number; url: string }> {
  await collectAndStore();
  const kept = await readItems(Date.now() - 86400_000);
  const { title, text } = render('manual', { kept, dropped: [], errors: [] });
  const post = await reddit.submitPost({ subredditName: TARGET_SUBREDDIT, title, text });
  console.log(`[spirits-brief] posted ${post.permalink}`);
  return { kept: kept.length, url: link(post.permalink) };
}
