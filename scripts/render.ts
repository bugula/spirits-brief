// Renders the Spirits Brief page as one self-contained HTML file.
import { CATEGORIES, SUBREDDITS, WEB_SOURCES } from '../src/server/sources.ts';
import type { SiteItem } from './build-site.ts';
import { STORE_LISTINGS, type StoreItem } from './stores.ts';

const TZ = 'America/New_York';
const SHOW_DAYS = 30;
const STORE_DAYS = 30;
const TAG_LABEL = { release: 'Release', news: 'News', review: 'Review' } as const;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const dayKey = (ms: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
const dayLabel = (ms: number) =>
  new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' }).format(ms);
const timeLabel = (ms: number) =>
  new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(ms);
const shortDay = (ms: number) =>
  new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' }).format(ms);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function renderPage(
  all: SiteItem[],
  opts: { now: number; redditConnected: boolean; notes: string[]; storeItems: StoreItem[]; storeNotes: string[] }
): string {
  const storeItems = opts.storeItems.filter((i) => i.foundAt >= opts.now - STORE_DAYS * 86400_000);
  const storeDays = new Map<string, StoreItem[]>();
  for (const i of storeItems) {
    const k = dayKey(i.foundAt);
    if (!storeDays.has(k)) storeDays.set(k, []);
    storeDays.get(k)!.push(i);
  }
  const storeSections = [...storeDays.entries()]
    .map(([k, list]) => {
      const rel = k === dayKey(opts.now) ? 'Today' : k === dayKey(opts.now - 86400_000) ? 'Yesterday' : '';
      return `
    <section class="day">
      <h2>${rel ? `<span class="rel">${rel}</span> ` : ''}<span>${esc(dayLabel(list[0].foundAt))}</span></h2>
      <ol class="items">${list.map(renderStoreItem).join('')}
      </ol>
    </section>`;
    })
    .join('');
  const storeNames = [...new Set(STORE_LISTINGS.map((l) => l.store))];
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
.bar { position: sticky; top: 0; z-index: 2; background: var(--bg); border-bottom: 1px solid var(--line); }
.views { display: flex; align-items: center; gap: 18px; padding-top: 10px; }
.view { border: 0; background: none; color: var(--muted); font: inherit; font-weight: 600; padding: 4px 0; cursor: pointer;
  border-bottom: 2px solid transparent; }
.view { white-space: nowrap; }
.view .n { font-weight: 400; font-size: 0.8rem; }
.sm { display: none; }
.view[aria-pressed="true"] { color: var(--ink); border-bottom-color: var(--accent); }
.price { color: var(--ink); font-weight: 600; }
.filters { padding: 10px 0 12px; display: flex; flex-wrap: wrap; gap: 8px; }
@media (max-width: 480px) {
  .wrap { padding: 0 12px 48px; }
  h1 { font-size: 1.8rem; }
  .views { gap: 14px; }
  .lg { display: none; } .sm { display: inline; }
  .mark-read { white-space: nowrap; }
  .filters { gap: 6px; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin: 0 -12px; padding: 8px 12px 10px; }
  .filters::-webkit-scrollbar { display: none; }
  .chip { padding: 5px 10px; font-size: 0.85rem; }
  .item { padding: 11px 12px; }
}
.filters::-webkit-scrollbar { display: none; }
.chip { flex: none; border: 1px solid var(--line); background: var(--card); color: var(--ink);
  border-radius: 999px; padding: 6px 12px; font: inherit; font-size: 0.9rem; cursor: pointer; }
.chip span { color: var(--muted); font-size: 0.8rem; margin-left: 2px; }
.chip[aria-pressed="true"] { background: var(--ink); color: var(--bg); border-color: var(--ink); }
.chip[aria-pressed="true"] span { color: inherit; opacity: 0.7; }
.day h2 { font: 600 1.05rem/1.3 "Iowan Old Style", "Palatino Linotype", Georgia, serif; margin: 28px 0 10px; color: var(--muted); }
.day h2 .rel { color: var(--ink); }
.items { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.item { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px;
  min-width: 0; overflow-wrap: anywhere; }
.item .body { min-width: 0; }
.item.is-new { border-color: var(--accent); }
.day.new-group h2 { color: var(--accent); }
.new-tag { background: var(--accent); color: var(--bg); font-size: 0.68rem; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.05em; border-radius: 4px; padding: 1px 5px; }
.badge { display: inline-block; min-width: 18px; height: 18px; line-height: 18px; padding: 0 5px; margin-left: 5px;
  border-radius: 999px; background: var(--accent); color: var(--bg); font-size: 0.7rem; font-weight: 700; text-align: center;
  vertical-align: 1px; }
.badge[hidden] { display: none; }
.mark-read { margin-left: auto; border: 0; background: none; color: var(--accent); font: inherit; font-size: 0.85rem;
  cursor: pointer; padding: 4px 0; }
.mark-read[hidden] { display: none; }
.save { margin: -6px -4px -6px -6px; padding: 6px; border: 0; background: none; color: var(--muted); cursor: pointer;
  display: inline-flex; border-radius: 6px; }
.save:hover { color: var(--accent); }
.save svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; }
.save[aria-pressed="true"] { color: var(--accent); }
.save[aria-pressed="true"] svg { fill: currentColor; }
#saved .day { margin-top: 16px; }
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
    <p class="updated">Last checked ${esc(dayLabel(opts.now))}, ${esc(timeLabel(opts.now))} ET</p>
  </header>
  <div class="bar">
    <nav class="views" aria-label="View">
      <button class="view" data-view="brief" aria-pressed="true">Brief</button>
      <button class="view" data-view="stores" aria-pressed="false"><span class="lg">New in stores</span><span class="sm">Stores</span> <span class="n">${storeItems.length}</span></button>
      <button class="view" data-view="saved" aria-pressed="false">Saved <span class="n">0</span></button>
      <button class="mark-read" type="button" hidden>Mark <span class="lg">all </span>read</button>
    </nav>
    <nav class="filters" aria-label="Filter by category">${chips}</nav>
  </div>
  <main id="brief" class="view-pane">${sections || '<p class="empty">Nothing collected yet. Check back after the next update.</p>'}
    <p class="empty hidden none">Nothing in this category in the last ${SHOW_DAYS} days.</p>
  </main>
  <main id="stores" class="view-pane hidden">
    <p class="sub">Products that showed up on these store pages for the first time. Miniatures are left out.</p>${
      storeSections ||
      '<p class="empty">No new listings yet. The first check records what each store already has; anything added after that shows up here.</p>'
    }
    <p class="empty hidden none">No new listings in this category in the last ${STORE_DAYS} days.</p>${
      opts.storeNotes.length
        ? `<div class="notes">${opts.storeNotes.map((n) => `Couldn't check ${esc(n)}`).join('<br>')}</div>`
        : ''
    }
  </main>
  <main id="saved" class="view-pane hidden">
    <p class="sub">Stories and listings you saved, kept in this browser on this device. They stay here after they drop off the brief.</p>
    <section class="day"><ol class="items"></ol></section>
    <p class="empty saved-empty">Nothing saved yet. Tap the bookmark on any story or listing to keep it here.</p>
    <p class="empty hidden none">Nothing saved in this category.</p>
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
    Stores watched: ${esc(storeNames.join(', '))}.<br>
    Updated hourly. Showing the last ${SHOW_DAYS} days.
  </footer>
</div>
<script>
(() => {
  const chips = [...document.querySelectorAll('.chip')];
  const views = [...document.querySelectorAll('.view')];
  const markRead = document.querySelector('.mark-read');
  let cat = 'all', view = 'brief';

  // "New" = not on the page at your last visit. Remembered per device; the first visit marks nothing.
  const items = [...document.querySelectorAll('.item')];
  let fresh = new Set();
  try {
    fresh = new Set(JSON.parse(sessionStorage.getItem('sb-new') || '[]')); // survives reloads within this visit
    const prev = JSON.parse(localStorage.getItem('sb-seen') || 'null');
    if (prev) {
      const seen = new Set(prev);
      items.forEach((it) => { if (!seen.has(it.dataset.id)) fresh.add(it.dataset.id); });
    }
    localStorage.setItem('sb-seen', JSON.stringify(items.map((it) => it.dataset.id)));
  } catch {}
  const save = () => { try { sessionStorage.setItem('sb-new', JSON.stringify([...fresh])); } catch {} };
  save();
  // Show the date on an item taken out of its day section (before the time, if it has one).
  const withDate = (it) => {
    if (it.dataset.dated) return;
    it.dataset.dated = '1';
    const meta = it.querySelector('.meta'), last = meta.lastElementChild;
    const date = Object.assign(document.createElement('span'), { textContent: it.dataset.date });
    if (last && /[AP]M$/.test(last.textContent)) meta.insertBefore(date, last); else meta.append(date);
  };
  // Gather this visit's new items at the top of each view, so the counts match what's on top.
  // (A story can be new to you but published days ago, e.g. from a newly added source.)
  ['brief', 'stores'].forEach((id) => {
    const pane = document.getElementById(id);
    const mine = [...pane.querySelectorAll('.item')].filter((it) => fresh.has(it.dataset.id));
    if (!mine.length) return;
    const sec = document.createElement('section');
    sec.className = 'day new-group';
    sec.innerHTML = '<h2>New since your last visit</h2><ol class="items"></ol>';
    const ol = sec.querySelector('ol');
    mine.forEach((it) => { withDate(it); ol.append(it); });
    const first = pane.querySelector('.day');
    pane.insertBefore(sec, first || pane.querySelector('.none'));
  });
  const badge = (el) => el.querySelector('.badge') || el.appendChild(Object.assign(document.createElement('b'), { className: 'badge' }));
  const setBadge = (el, n) => { const b = badge(el); b.textContent = n; b.hidden = n === 0; };
  const newIn = (pane) => [...document.getElementById(pane).querySelectorAll('.item')].filter((it) => fresh.has(it.dataset.id));
  const paint = () => {
    items.forEach((it) => {
      const isNew = fresh.has(it.dataset.id);
      it.classList.toggle('is-new', isNew);
      const tag = it.querySelector('.new-tag');
      if (isNew && !tag) { const meta = it.querySelector('.meta'); meta.insertBefore(Object.assign(document.createElement('span'), { className: 'new-tag', textContent: 'New' }), meta.querySelector('.save')?.nextSibling ?? meta.firstChild); }
      if (!isNew && tag) tag.remove();
    });
    views.forEach((v) => setBadge(v, v.dataset.view === 'saved' ? 0 : newIn(v.dataset.view).length));
    markRead.hidden = fresh.size === 0;
  };
  // Opening a story marks it read.
  items.forEach((it) => it.addEventListener('click', (e) => {
    if (e.target.closest('a') && fresh.delete(it.dataset.id)) { save(); paint(); apply(); }
  }));
  markRead.addEventListener('click', () => { fresh.clear(); save(); paint(); apply(); });

  // Saved: a copy of each saved item is kept in this browser, so it stays after it drops off the page.
  const savedPane = document.getElementById('saved');
  const savedList = savedPane.querySelector('ol');
  const savedTab = views.find((v) => v.dataset.view === 'saved');
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem('sb-saved') || '[]'); } catch {}
  const storeSaved = () => { try { localStorage.setItem('sb-saved', JSON.stringify(saved)); } catch {} };
  const isSaved = (id) => saved.some((s) => s.id === id);
  const addSaveBtn = (it) => it.querySelector('.meta').prepend(Object.assign(document.createElement('button'), {
    className: 'save', type: 'button',
    innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>',
  }));
  const snapshot = (it) => {
    const c = it.cloneNode(true);
    c.classList.remove('is-new', 'hidden');
    c.querySelectorAll('.new-tag, .save').forEach((e) => e.remove());
    withDate(c);
    return c.outerHTML;
  };
  const renderSaved = () => {
    savedList.innerHTML = saved.map((s) => s.html).join('');
    savedList.querySelectorAll('.item').forEach(addSaveBtn);
    savedPane.querySelector('.saved-empty').classList.toggle('hidden', saved.length > 0);
    savedTab.querySelector('.n').textContent = saved.length;
    document.querySelectorAll('.save').forEach((b) => {
      const on = isSaved(b.closest('.item').dataset.id);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? 'Remove from saved' : 'Save for later');
      b.title = on ? 'Saved (tap to remove)' : 'Save for later';
    });
  };
  items.forEach(addSaveBtn);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.save');
    if (!b) return;
    const it = b.closest('.item'), id = it.dataset.id;
    if (isSaved(id)) saved = saved.filter((s) => s.id !== id);
    else saved.unshift({ id, html: snapshot(it), savedAt: Date.now() });
    storeSaved(); renderSaved(); apply();
  });
  renderSaved();
  const apply = () => {
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.cat === cat)));
    views.forEach((v) => v.setAttribute('aria-pressed', String(v.dataset.view === view)));
    document.querySelectorAll('.view-pane').forEach((p) => p.classList.toggle('hidden', p.id !== view));
    const pane = document.getElementById(view);
    const all = [...pane.querySelectorAll('.item')];
    chips.forEach((c) => {
      const n = all.filter((it) => c.dataset.cat === 'all' || it.dataset.cat === c.dataset.cat).length;
      c.querySelector('span').textContent = n;
      setBadge(c, view === 'saved' ? 0 : all.filter((it) => (c.dataset.cat === 'all' || it.dataset.cat === c.dataset.cat) && fresh.has(it.dataset.id)).length);
    });
    let shown = 0;
    pane.querySelectorAll('.day').forEach((day) => {
      let n = 0;
      day.querySelectorAll('.item').forEach((it) => {
        const on = cat === 'all' || it.dataset.cat === cat;
        it.classList.toggle('hidden', !on);
        if (on) n++;
      });
      day.classList.toggle('hidden', n === 0);
      shown += n;
    });
    const none = pane.querySelector('.none');
    if (none) none.classList.toggle('hidden', shown > 0 || !pane.querySelector('.day .item'));
    try { localStorage.setItem('sb-cat', cat); localStorage.setItem('sb-view', view); } catch {}
  };
  chips.forEach((c) => c.addEventListener('click', () => { cat = c.dataset.cat; apply(); }));
  views.forEach((v) => v.addEventListener('click', () => { view = v.dataset.view; apply(); }));
  try {
    const sc = localStorage.getItem('sb-cat'), sv = localStorage.getItem('sb-view');
    if (chips.some((c) => c.dataset.cat === sc)) cat = sc;
    if (views.some((v) => v.dataset.view === sv)) view = sv;
  } catch {}
  paint();
  apply();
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
        <li class="item${i.image ? ' has-img' : ''}" data-cat="${slug(i.category)}" data-id="${esc(i.id)}" data-date="${esc(shortDay(i.publishedAt))}">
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

function renderStoreItem(i: StoreItem): string {
  const thumb = i.image
    ? `
          <a class="thumb" href="${esc(i.url)}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true"><img src="${esc(
            i.image
          )}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.closest('.item').classList.remove('has-img');this.parentNode.remove()"></a>`
    : '';
  return `
        <li class="item${i.image ? ' has-img' : ''}" data-cat="${slug(i.category)}" data-id="${esc(`store:${i.store}:${i.id}`)}" data-date="${esc(shortDay(i.foundAt))}">
          <div class="body">
          <a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.name)}</a>
          <div class="meta">${i.price ? `<span class="price">${esc(i.price)}</span>` : ''}<span>${esc(i.store)}</span><span>${esc(
            i.listing
          )}</span><span>${esc(i.category)}</span></div>
          </div>${thumb}
        </li>`;
}
