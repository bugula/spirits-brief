// Builds the Spirits Brief site: node scripts/build-site.ts
//  1. reads data/items.json (everything collected so far)
//  2. adds new items from the websites in src/server/sources.ts
//  3. adds new Reddit items from the Devvit app, if SPIRITS_BRIEF_DEVVIT_URL and
//     SPIRITS_BRIEF_DEVVIT_TOKEN are set
//  4. writes data/items.json and _site/index.html
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fetchPageImage, readWebSource } from '../src/server/web.ts';
import { WEB_SOURCES, type Category } from '../src/server/sources.ts';
import type { Tag } from '../src/server/filter.ts';
import { renderPage } from './render.ts';
import { checkStores, type StoreState } from './stores.ts';

export type SiteItem = {
  id: string; // URL for websites, Reddit post id for Reddit
  url: string;
  title: string;
  source: string; // "Breaking Bourbon", "88 Bamboo", "r/cognac"
  category: Category;
  tag: Tag;
  publishedAt: number;
  author?: string;
  excerpt?: string;
  dateOnly?: boolean;
  image?: string;
  /** Set once a missing image was looked up, so it isn't retried every hour. */
  imageChecked?: boolean;
};

const DATA_FILE = 'data/items.json';
const KEEP_DAYS = 90;
const DAY = 86400_000;

async function loadItems(): Promise<SiteItem[]> {
  try {
    return JSON.parse(await readFile(DATA_FILE, 'utf8')) as SiteItem[];
  } catch {
    return [];
  }
}

async function fetchWeb(existing: Map<string, SiteItem>, notes: string[]): Promise<SiteItem[]> {
  const known = new Set([...existing.values()].map((i) => i.source));
  const seen = new Set(existing.keys());
  const out: SiteItem[] = [];

  for (const src of WEB_SOURCES) {
    try {
      // A source seen before needs 2 days; a new one backfills a week.
      const cutoff = Date.now() - (known.has(src.name) ? 2 : 7) * DAY;
      const r = await readWebSource(src, cutoff, seen);
      for (const i of r.items) {
        seen.add(i.url);
        out.push({
          id: i.url,
          url: i.url,
          title: i.title,
          source: src.name,
          category: i.category,
          tag: i.tag,
          publishedAt: i.publishedAt,
          ...(i.excerpt ? { excerpt: i.excerpt } : {}),
          ...(i.dateOnly ? { dateOnly: true } : {}),
          ...(i.image ? { image: i.image } : {}),
        });
      }
      console.log(`${src.name} (${src.url}): +${r.items.length}, ${r.dropped.length} off-topic`);
    } catch (e) {
      notes.push(`${src.name}: ${(e as Error).message}`);
      console.error(`${src.name} (${src.url}) failed: ${(e as Error).message}`);
    }
  }
  return out;
}

type DevvitItem = {
  id: string;
  source: string;
  category: Category;
  title: string;
  author: string;
  url: string;
  createdAt: number;
  tag: Tag;
  excerpt?: string;
  image?: string;
};

// The Devvit app writes its kept items to this file in the repo (via the GitHub API).
const REDDIT_FILE = 'data/reddit-items.json';

async function fetchReddit(notes: string[]): Promise<{ items: SiteItem[]; connected: boolean }> {
  let raw: string;
  try {
    raw = await readFile(REDDIT_FILE, 'utf8');
  } catch {
    console.log(`Reddit: not connected (${REDDIT_FILE} not present yet)`);
    return { items: [], connected: false };
  }
  try {
    const body = JSON.parse(raw) as { updatedAt: number; items: DevvitItem[] };
    const ageH = (Date.now() - body.updatedAt) / 3600_000;
    if (ageH > 30) notes.push(`Reddit: last update from the Devvit app was ${Math.round(ageH)} hours ago`);
    console.log(`Reddit via Devvit: ${body.items.length} items (file updated ${ageH.toFixed(1)}h ago)`);
    return {
      connected: true,
      items: body.items.map((i) => ({
        id: i.id,
        url: i.url,
        title: i.title,
        source: i.source,
        category: i.category,
        tag: i.tag,
        publishedAt: i.createdAt,
        author: i.author,
        ...(i.excerpt ? { excerpt: i.excerpt } : {}),
        ...(i.image ? { image: i.image } : {}),
      })),
    };
  } catch (e) {
    notes.push(`Reddit: ${(e as Error).message}`);
    console.error(`Reddit via Devvit failed: ${(e as Error).message}`);
    return { items: [], connected: true };
  }
}

const notes: string[] = [];
const byId = new Map((await loadItems()).map((i) => [i.id, i]));
const before = byId.size;

const [web, reddit] = await Promise.all([fetchWeb(byId, notes), fetchReddit(notes)]);
for (const i of [...web, ...reddit.items]) {
  const old = byId.get(i.id);
  if (!old) byId.set(i.id, i);
  else if (i.image && !old.image) old.image = i.image; // Reddit items gain images after the fact
}

// Items collected before thumbnails existed: look up a few website images per run.
const BACKFILL_PER_RUN = 40;
const needImage = [...byId.values()]
  .filter((i) => !i.image && !i.imageChecked && !i.source.startsWith('r/') && i.publishedAt > Date.now() - 30 * DAY)
  .slice(0, BACKFILL_PER_RUN);
await Promise.all(
  needImage.map(async (i) => {
    const image = await fetchPageImage(i.url);
    if (image) i.image = image;
    i.imageChecked = true;
  })
);
if (needImage.length) console.log(`image backfill: ${needImage.filter((i) => i.image).length}/${needImage.length}`);

const cutoff = Date.now() - KEEP_DAYS * DAY;
const items = [...byId.values()].filter((i) => i.publishedAt >= cutoff).sort((a, b) => b.publishedAt - a.publishedAt);

// Store listings: products that appeared on watched store pages for the first time.
const STORES_FILE = 'data/stores.json';
let storeState: StoreState = { seen: {}, items: [] };
try {
  storeState = JSON.parse(await readFile(STORES_FILE, 'utf8')) as StoreState;
} catch {
  // first run
}
const storeNotes: string[] = [];
storeState = await checkStores(storeState, storeNotes);

await mkdir('data', { recursive: true });
await writeFile(STORES_FILE, JSON.stringify(storeState) + '\n');
await writeFile(DATA_FILE, JSON.stringify(items, null, 1) + '\n');
await mkdir('_site', { recursive: true });
await writeFile('_site/index.html', renderPage(items, {
    now: Date.now(),
    redditConnected: reddit.connected,
    notes,
    storeItems: storeState.items,
    storeNotes,
  }));
await writeFile('_site/.nojekyll', '');
console.log(`items: ${before} -> ${items.length}; wrote _site/index.html`);
