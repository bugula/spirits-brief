// Runs in the browser. Inlined into the page by render.ts, which defines SYNC (Supabase URL and
// public key, or null) just before it.
(() => {
  const chips = [...document.querySelectorAll('.chip')];
  const views = [...document.querySelectorAll('.view')];
  const markRead = document.querySelector('.mark-read');
  let cat = 'all', view = 'brief';
  const DAY = 86400000;

  // ---------- state: read status and Saved items ----------
  // Kept in this browser; with sync on, also shared with your other devices through Supabase.
  // read: id -> when read. saved: id -> { html, at }. unsaved: id -> when removed (so a removal syncs).
  const items = [...document.querySelectorAll('#brief .item, #stores .item')];
  const onPage = new Set(items.map((it) => it.dataset.id));
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch { return d; } };
  let st = load('sb-state', null);
  let pending = load('sb-sync-pending', false); // local changes not yet sent
  if (!st) {
    // First run of this version: carry over the old per-device tracking and Saved list.
    const now = Date.now();
    const prev = load('sb-seen', null);
    let fresh = [];
    try { fresh = JSON.parse(sessionStorage.getItem('sb-new') || '[]'); } catch {}
    const read = {};
    (prev || [...onPage]).forEach((id) => { if (!fresh.includes(id)) read[id] = now; });
    const saved = {};
    load('sb-saved', []).forEach((s) => { saved[s.id] = { html: s.html, at: s.savedAt || now }; });
    st = { read, saved, unsaved: {} };
    pending = true;
  }
  const prune = (s) => {
    const cut = Date.now() - 60 * DAY; // stories leave the page after 30 days
    for (const k of ['read', 'unsaved']) for (const id in s[k]) if (s[k][id] < cut && !onPage.has(id)) delete s[k][id];
    return s;
  };
  const merge = (a, b) => {
    const out = { read: { ...a.read }, saved: {}, unsaved: { ...a.unsaved } };
    for (const id in b.read || {}) out.read[id] = Math.max(out.read[id] || 0, b.read[id]);
    for (const id in b.unsaved || {}) out.unsaved[id] = Math.max(out.unsaved[id] || 0, b.unsaved[id]);
    const sv = { ...(b.saved || {}) };
    for (const id in a.saved) if (!sv[id] || sv[id].at < a.saved[id].at) sv[id] = a.saved[id];
    for (const id in sv) if (!(out.unsaved[id] >= sv[id].at)) out.saved[id] = sv[id];
    return prune(out);
  };
  const persist = () => {
    try {
      localStorage.setItem('sb-state', JSON.stringify(st));
      localStorage.setItem('sb-sync-pending', JSON.stringify(pending));
      ['sb-seen', 'sb-saved'].forEach((k) => localStorage.removeItem(k));
    } catch {}
  };
  prune(st);
  persist();
  const unread = (id) => !(id in st.read);

  // ---------- unread stories gathered at the top of each view ----------
  const withDate = (it) => {
    if (it.querySelector('.gdate') || it.dataset.dated) return;
    const meta = it.querySelector('.meta'), last = meta.lastElementChild;
    const date = Object.assign(document.createElement('span'), { className: 'gdate', textContent: it.dataset.date });
    if (last && /[AP]M$/.test(last.textContent)) meta.insertBefore(date, last); else meta.append(date);
  };
  const groups = {};
  ['brief', 'stores'].forEach((id) => {
    const pane = document.getElementById(id);
    const sec = document.createElement('section');
    sec.className = 'day new-group';
    sec.innerHTML = '<h2>Unread</h2><ol class="items"></ol>';
    pane.insertBefore(sec, pane.querySelector('.day') || pane.querySelector('.none'));
    groups[id] = sec.querySelector('ol');
  });
  items.forEach((it) => {
    it._pane = it.closest('.view-pane').id;
    it._home = document.createComment('');
    it.before(it._home);
  });
  // Re-sorts on load, after Mark all read and when another device's changes arrive, but not when
  // you open a story, so the list doesn't jump under your finger.
  const regroup = () => items.forEach((it) => {
    const ol = groups[it._pane];
    if (unread(it.dataset.id)) { withDate(it); ol.append(it); }
    else if (it.parentElement === ol) { it._home.after(it); it.querySelector('.gdate')?.remove(); }
  });

  const badge = (el) => el.querySelector('.badge') || el.appendChild(Object.assign(document.createElement('b'), { className: 'badge' }));
  const setBadge = (el, n) => { const b = badge(el); b.textContent = n; b.hidden = n === 0; };
  const unreadIn = (pane) => items.filter((it) => it._pane === pane && unread(it.dataset.id));
  const paint = () => {
    items.forEach((it) => {
      const isNew = unread(it.dataset.id);
      it.classList.toggle('is-new', isNew);
      const tag = it.querySelector('.new-tag');
      if (isNew && !tag) {
        const meta = it.querySelector('.meta');
        meta.insertBefore(Object.assign(document.createElement('span'), { className: 'new-tag', textContent: 'New' }),
          meta.querySelector('.save')?.nextSibling ?? meta.firstChild);
      }
      if (!isNew && tag) tag.remove();
    });
    views.forEach((v) => setBadge(v, v.dataset.view === 'saved' ? 0 : unreadIn(v.dataset.view).length));
    markRead.hidden = !items.some((it) => unread(it.dataset.id));
  };

  // ---------- Saved ----------
  const savedPane = document.getElementById('saved');
  const savedList = savedPane.querySelector('ol');
  const savedTab = views.find((v) => v.dataset.view === 'saved');
  const isSaved = (id) => id in st.saved;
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
    const list = Object.entries(st.saved).sort((a, b) => b[1].at - a[1].at);
    savedList.innerHTML = list.map(([, s]) => s.html).join('');
    savedList.querySelectorAll('.item').forEach(addSaveBtn);
    savedPane.querySelector('.saved-empty').classList.toggle('hidden', list.length > 0);
    savedTab.querySelector('.n').textContent = list.length;
    document.querySelectorAll('.save').forEach((b) => {
      const on = isSaved(b.closest('.item').dataset.id);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? 'Remove from saved' : 'Save for later');
      b.title = on ? 'Saved (tap to remove)' : 'Save for later';
    });
  };
  items.forEach(addSaveBtn);

  // ---------- changes ----------
  let pushTimer;
  const changed = () => {
    pending = true;
    persist();
    clearTimeout(pushTimer);
    pushTimer = setTimeout(sync, 800);
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.save');
    if (b) {
      const it = b.closest('.item'), id = it.dataset.id, now = Date.now();
      if (isSaved(id)) { delete st.saved[id]; st.unsaved[id] = now; }
      else st.saved[id] = { html: snapshot(it), at: now };
      changed(); renderSaved(); apply();
      return;
    }
    // Opening a story (or listing) marks it read.
    const a = e.target.closest('a'), it = a && a.closest('.item');
    if (it && unread(it.dataset.id)) { st.read[it.dataset.id] = Date.now(); changed(); paint(); apply(); }
  });
  markRead.addEventListener('click', () => {
    const now = Date.now();
    items.forEach((it) => { if (unread(it.dataset.id)) st.read[it.dataset.id] = now; });
    changed(); paint(); regroup(); apply();
  });

  // ---------- view and category filters ----------
  const apply = () => {
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.cat === cat)));
    views.forEach((v) => v.setAttribute('aria-pressed', String(v.dataset.view === view)));
    document.querySelectorAll('.view-pane').forEach((p) => p.classList.toggle('hidden', p.id !== view));
    const pane = document.getElementById(view);
    const all = [...pane.querySelectorAll('.item')];
    const inCat = (c, it) => c.dataset.cat === 'all' || it.dataset.cat === c.dataset.cat;
    chips.forEach((c) => {
      c.querySelector('span').textContent = all.filter((it) => inCat(c, it)).length;
      setBadge(c, view === 'saved' ? 0 : all.filter((it) => inCat(c, it) && unread(it.dataset.id)).length);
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

  // ---------- sync across devices ----------
  const dlg = document.querySelector('.sync-dlg');
  const syncBtn = document.querySelector('.sync-btn');
  let code = null;
  try { code = localStorage.getItem('sb-sync-code'); } catch {}
  const fromLink = location.hash.match(/sync=([A-Za-z0-9_-]{24,})/);
  // Joining takes the shared read status as it is (this device's saves are added to it).
  let joining = false;
  if (fromLink) {
    if (code !== fromLink[1]) { joining = true; pending = true; }
    code = fromLink[1];
    try { localStorage.setItem('sb-sync-code', code); } catch {}
    history.replaceState(null, '', location.pathname + location.search);
  }
  let status = '';
  const link = () => location.origin + location.pathname + '#sync=' + code;
  const showSync = () => {
    if (!SYNC) return;
    syncBtn.hidden = false;
    syncBtn.textContent = code ? 'Sync on' : 'Sync';
    dlg.querySelector('.sync-off').hidden = !!code;
    dlg.querySelector('.sync-on').hidden = !code;
    if (code) dlg.querySelector('.sync-link').value = link();
    dlg.querySelector('.sync-status').textContent = status;
  };
  const rpc = async (fn, body) => {
    const headers = { 'Content-Type': 'application/json', apikey: SYNC.key };
    if (SYNC.key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + SYNC.key; // legacy anon key
    const r = await fetch(SYNC.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  };
  let running = null, again = false;
  async function sync() {
    if (!SYNC || !code) return;
    if (running) { again = true; return; }
    running = (async () => {
      try {
        const remote = await rpc('spirits_brief_sync_get', { p_code: code });
        const before = JSON.stringify(st);
        if (remote && joining) st.read = {};
        joining = false;
        if (remote) st = merge(st, remote);
        const gotNews = JSON.stringify(st) !== before;
        if (pending || !remote) {
          const sent = JSON.stringify(st);
          await rpc('spirits_brief_sync_put', { p_code: code, p_state: st });
          if (JSON.stringify(st) === sent) pending = false;
        }
        persist();
        if (gotNews) { paint(); regroup(); renderSaved(); apply(); }
        status = 'Last synced ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.';
      } catch (e) {
        status = 'Couldn’t sync (' + e.message + '). It will try again.';
      }
      showSync();
      running = null;
      if (again) { again = false; sync(); }
    })();
  }
  if (SYNC) {
    syncBtn.addEventListener('click', () => { showSync(); dlg.showModal(); });
    dlg.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (e.target === dlg || act === 'close') dlg.close();
      if (act === 'new') {
        const b = crypto.getRandomValues(new Uint8Array(24));
        code = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        try { localStorage.setItem('sb-sync-code', code); } catch {}
        pending = true; status = 'Turning on…'; showSync(); sync();
      }
      if (act === 'copy') {
        const input = dlg.querySelector('.sync-link');
        try { await navigator.clipboard.writeText(input.value); e.target.textContent = 'Copied'; }
        catch { input.select(); }
        setTimeout(() => { e.target.textContent = 'Copy link'; }, 1500);
      }
      if (act === 'off') {
        code = null;
        try { localStorage.removeItem('sb-sync-code'); } catch {}
        status = ''; showSync();
      }
    });
    dlg.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      const m = e.target.code.value.match(/([A-Za-z0-9_-]{24,})\s*$/);
      if (!m) { status = 'That doesn’t look like a sync link or code.'; showSync(); return; }
      code = m[1];
      try { localStorage.setItem('sb-sync-code', code); } catch {}
      e.target.reset();
      joining = true; pending = true; status = 'Joining…'; showSync(); sync();
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
    setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 5 * 60 * 1000);
    showSync();
  }

  paint();
  regroup();
  renderSaved();
  apply();
  sync();
})();
