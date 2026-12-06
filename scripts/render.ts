// Renders the Spirits Brief page as one self-contained HTML file.
import { CATEGORIES, SUBREDDITS, WEB_SOURCES } from '../src/server/sources.ts';
import type { SiteItem } from './build-site.ts';

const TZ = 'America/New_York';
const SHOW_DAYS = 30;
const TAG_LABEL = { release: 'Release', news: 'News', review: 'Review' } as const;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const dayKey = (ms: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
const dayLabel = (ms: number) =>
  new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' }).format(ms);
const timeLabel = (ms: number) =>
  new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(ms);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function renderPage(
  all: SiteItem[],
  opts: { now: number; redditConnected: boolean; notes: string[] }
): string {
  const items = all.filter((i) => i.publishedAt >= opts.now - SHOW_DAYS * 86400_000);
  const today = dayKey(opts.now);
  const yesterday = dayKey(opts.now - 86400_000);

  const days = new Map<string, SiteItem[]>();
  for (const i of items) {
    const k = dayKey(i.publishedAt);
    if (!days.has(k)) days.set(k, []);
    days.get(k)!.push(i);
  }

  const sections = [...days.entries()]
    .map(([k, list]) => {
      const rel = k === today ? 'Today' : k === yesterday ? 'Yesterday' : '';
      const label = dayLabel(list[0].publishedAt);
      return `
    <section class="day">
      <h2>${rel ? `<span class="rel">${rel}</span> ` : ''}<span>${esc(label)}</span></h2>
      <ol class="items">${list.map(renderItem).join('')}
      </ol>
    </section>`;
    })
    .join('');

  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, items.filter((i) => i.category === c).length]));
  const chips = [
    `<button class="chip" data-cat="all" aria-pressed="true">All <span>${items.length}</span></button>`,
    ...CATEGORIES.map(
      (c) => `<button class="chip" data-cat="${slug(c)}" aria-pressed="false">${esc(c)} <span>${counts[c]}</span></button>`
    ),
  ].join('');

  const webNames = [...new Set(WEB_SOURCES.map((s) => s.name))];
  const subs = SUBREDDITS.map((s) => `r/${s.name}`);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Spirits Brief</title>
<meta name="description" content="Releases, news and reviews: brandy, whiskey, agave, sake, shochu and more.">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><path d='M9 4h14l-2 13a5 5 0 0 1-10 0z' fill='%23b4691f'/><rect x='15' y='21' width='2' height='6' fill='%23b4691f'/><rect x='10' y='27' width='12' height='2' rx='1' fill='%23b4691f'/></svg>">
<style>
:root {
  --bg: #f7f3ec; --card: #fffdf9; --ink: #221c16; --muted: #6f6458; --line: #e6ddd0;
  --accent: #b4691f; --release: #1f6f5c; --news: #2f5d9e; --review: #9a4a1c;
}
@media (prefers-color-scheme: dark) {
  :root { --bg: #16130f; --card: #1f1b16; --ink: #f1ebe2; --muted: #a59a8c; --line: #332d25;
    --accent: #e09a52; --release: #5fbfa4; --news: #86aee8; --review: #e59a6a; }
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--ink);
  font: 16px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
.wrap { max-width: 760px; margin: 0 auto; padding: 0 16px 64px; }
header { padding: 32px 0 8px; }
h1 { font: 700 2.1rem/1.1 "Iowan Old Style", "Palatino Linotype", Georgia, serif; margin: 0; letter-spacing: -0.01em; }
h1 .glass { color: var(--accent); }
.sub { color: var(--muted); margin: 6px 0 0; }
.updated { color: var(--muted); font-size: 0.85rem; margin-top: 4px; }
.filters { position: sticky; top: 0; z-index: 2; background: var(--bg); padding: 12px 0;
  display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; border-bottom: 1px solid var(--line); }
.filters::-webkit-scrollbar { display: none; }
.chip { flex: none; border: 1px solid var(--line); background: var(--card); color: var(--ink);
  border-radius: 999px; padding: 6px 12px; font: inherit; font-size: 0.9rem; cursor: pointer; }
.chip span { color: var(--muted); font-size: 0.8rem; margin-left: 2px; }
.chip[aria-pressed="true"] { background: var(--ink); color: var(--bg); border-color: var(--ink); }
.chip[aria-pressed="true"] span { color: inherit; opacity: 0.7; }
.day h2 { font: 600 1.05rem/1.3 "Iowan Old Style", "Palatino Linotype", Georgia, serif; margin: 28px 0 10px; color: var(--muted); }
.day h2 .rel { color: var(--ink); }
.items { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.item { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; }
.item.has-img { display: grid; grid-template-columns: minmax(0, 1fr) 88px; gap: 12px; align-items: start; }
.thumb { display: block; width: 88px; height: 88px; border-radius: 8px; overflow: hidden; background: var(--line); }
.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
@media (max-width: 420px) { .item.has-img { grid-template-columns: minmax(0, 1fr) 72px; } .thumb { width: 72px; height: 72px; } }
.item a { color: var(--ink); text-decoration: none; font-weight: 600; line-height: 1.35; }
.item a:hover { text-decoration: underline; text-decoration-color: var(--accent); }
.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-top: 6px; color: var(--muted); font-size: 0.82rem; }
.tag { font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
.tag.release { color: var(--release); } .tag.news { color: var(--news); } .tag.review { color: var(--review); }
.excerpt { color: var(--muted); font-size: 0.9rem; margin: 6px 0 0; display: -webkit-box;
  -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.empty { color: var(--muted); padding: 40px 0; text-align: center; }
.hidden { display: none !important; }
.notes { margin-top: 24px; padding: 10px 14px; border-radius: 10px; border: 1px dashed var(--line); color: var(--muted); font-size: 0.85rem; }
footer { margin-top: 40px; color: var(--muted); font-size: 0.82rem; border-top: 1px solid var(--line); padding-top: 16px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1><span class="glass">◆</span> Spirits Brief</h1>
    <p class="sub">Releases, news and reviews from the places worth following.</p>
    <p class="updated">Updated ${esc(dayLabel(opts.now))}, ${esc(timeLabel(opts.now))} ET</p>
  </header>
  <nav class="filters" aria-label="Filter by category">${chips}</nav>
  <main id="feed">${sections || '<p class="empty">Nothing collected yet. Check back after the next update.</p>'}
    <p class="empty hidden" id="none">Nothing in this category in the last ${SHOW_DAYS} days.</p>
  </main>
  ${
    opts.notes.length || !opts.redditConnected
      ? `<div class="notes">${[
          ...(!opts.redditConnected ? ['Reddit sources are not connected yet; showing website sources only.'] : []),
          ...opts.notes.map((n) => `Problem on the last update: ${esc(n)}`),
        ].join('<br>')}</div>`
      : ''
  }
  <footer>
    Sources: ${esc(webNames.join(', '))}${opts.redditConnected ? `, ${esc(subs.join(', '))}` : ''}.<br>
    Updated hourly. Showing the last ${SHOW_DAYS} days.
  </footer>
</div>
<script>
(() => {
  const chips = [...document.querySelectorAll('.chip')];
  const apply = (cat) => {
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.cat === cat)));
    let shown = 0;
    document.querySelectorAll('.day').forEach((day) => {
      let n = 0;
      day.querySelectorAll('.item').forEach((it) => {
        const on = cat === 'all' || it.dataset.cat === cat;
        it.classList.toggle('hidden', !on);
        if (on) n++;
      });
      day.classList.toggle('hidden', n === 0);
      shown += n;
    });
    const none = document.getElementById('none');
    if (none) none.classList.toggle('hidden', shown > 0 || !document.querySelector('.day'));
    try { localStorage.setItem('sb-cat', cat); } catch {}
  };
  chips.forEach((c) => c.addEventListener('click', () => apply(c.dataset.cat)));
  let saved = 'all';
  try { saved = localStorage.getItem('sb-cat') || 'all'; } catch {}
  if (chips.some((c) => c.dataset.cat === saved)) apply(saved);
})();
</script>
</body>
</html>
`;
}

function renderItem(i: SiteItem): string {
  const thumb = i.image
    ? `
          <a class="thumb" href="${esc(i.url)}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true"><img src="${esc(
            i.image
          )}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.closest('.item').classList.remove('has-img');this.parentNode.remove()"></a>`
    : '';
  return `
        <li class="item${i.image ? ' has-img' : ''}" data-cat="${slug(i.category)}">
          <div class="body">
          <a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a>${
            i.excerpt ? `\n          <p class="excerpt">${esc(i.excerpt)}</p>` : ''
          }
          <div class="meta"><span class="tag ${i.tag}">${TAG_LABEL[i.tag]}</span><span>${esc(i.category)}</span><span>${esc(
            i.source
          )}</span>${i.dateOnly ? '' : `<span>${esc(timeLabel(i.publishedAt))}</span>`}</div>
          </div>${thumb}
        </li>`;
}
