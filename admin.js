/* =========================================================
   Career Group 2.0 – Admin dashboard logic
   Hash-routed single page: #/dashboard #/posts #/old #/new
   #/edit/<id> #/categories #/tags #/seo #/settings
   NOTE: front-end-only demo. Login protects the UI but is NOT
   real security – use a backend for production.
   ========================================================= */
(() => {
  const { CATS, QUALS, TYPES, FEE_KEYS, VAC_KEYS, feeSummary, loadAll, saveAll, uid, esc, fmt, today, addDays, total, isExpired, daysLeft, statusBadge, cat } = JP;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const AUTH_KEY = 'jp_admin_v1', SESSION_KEY = 'jp_admin_session';

  /* ---------- icons ---------- */
  const IC = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M10 12h4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
    pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    draft: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'
  };
  function icons(root = document) {
    root.querySelectorAll('i[data-ic]').forEach(i => {
      const s = i.dataset.s || 20, p = IC[i.dataset.ic] || '';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', s); svg.setAttribute('height', s);
      svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2');
      svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
      if (i.className) svg.setAttribute('class', i.className);
      svg.innerHTML = p; i.replaceWith(svg);
    });
  }
  const ic = (n, s = 20) => `<i data-ic="${n}" data-s="${s}"></i>`;

  /* ---------- auth ---------- */
  async function hash(str) {
    const s = 'jp::' + str; let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 'v2:' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }
  async function getAuth() {
    try {
      const a = JSON.parse(localStorage.getItem(AUTH_KEY));
      if (a && typeof a.user === 'string' && typeof a.pass === 'string' && a.pass.startsWith('v2:')) return a;
    } catch (e) {}
    const a = { user: 'admin', pass: await hash('admin@123') };
    try { localStorage.setItem(AUTH_KEY, JSON.stringify(a)); } catch (e) {}
    return a;
  }
  const loggedIn = () => sessionStorage.getItem(SESSION_KEY) === '1';

  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, a = await getAuth(), err = $('#login-err');
    if (f.user.value.trim() === a.user && (await hash(f.pass.value)) === a.pass) {
      sessionStorage.setItem(SESSION_KEY, '1'); f.reset(); err.hidden = true; showApp();
    } else { err.textContent = 'Invalid username or password.'; err.hidden = false; }
  });
  $('#btn-logout').onclick = () => { sessionStorage.removeItem(SESSION_KEY); location.hash = ''; location.reload(); };

  /* ---------- toast ---------- */
  let tt; function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600); }

  /* ---------- helpers ---------- */
  function statusOf(j) {
    if (j.status === 'draft') return { k: 'draft', html: '<span class="badge grey">Draft</span>' };
    if (isExpired(j)) return { k: 'expired', html: j.archived ? '<span class="badge grey">Archived → Old</span>' : '<span class="badge bad">Expired → Old</span>' };
    const dl = daysLeft(j);
    return { k: dl !== null && dl <= 7 ? 'soon' : 'live', html: statusBadge(j) };
  }
  const slugify = s => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '');
  const words = s => (String(s || '').trim().match(/\S+/g) || []).length;
  const has = (hay, needle) => needle && String(hay || '').toLowerCase().includes(String(needle).toLowerCase());

  /* ---------- SEO checks (shared by live analyzer + report) ---------- */
  function seoChecks(d) {
    const kw = (d.focusKw || '').trim(), st = (d.seoTitle || '').trim(), md = (d.metaDesc || '').trim(), sl = (d.slug || '').trim();
    const out = [];
    const add = (w, ok, t, m, warn) => out.push({ w, s: ok ? 'pass' : warn ? 'warn' : 'fail', t, m });
    add(15, !!kw, kw ? 'Focus keyword set' : 'Focus keyword missing', kw ? `“${kw}”` : 'Add the main phrase people search for.');
    add(15, st.length >= 30 && st.length <= 60, `SEO title length (${st.length})`, st ? (st.length < 30 ? 'Too short – aim for 50–60 characters.' : st.length > 60 ? 'Too long – may be cut off in Google.' : 'Good length.') : 'Add an SEO title.', st.length > 0 && st.length < 70);
    add(12, !!kw && has(st, kw), 'Keyword in SEO title', kw ? (has(st, kw) ? 'Found.' : 'Put the focus keyword near the start.') : 'Set a focus keyword first.', false);
    add(15, md.length >= 120 && md.length <= 160, `Meta description length (${md.length})`, md ? (md.length < 120 ? 'Short – aim for 120–160 characters.' : md.length > 160 ? 'Too long – will be truncated.' : 'Good length.') : 'Add a meta description.', md.length >= 70 && md.length <= 180);
    add(8, !!kw && has(md, kw), 'Keyword in meta description', kw ? (has(md, kw) ? 'Found.' : 'Mention the focus keyword.') : 'Set a focus keyword first.', false);
    add(10, !!sl && sl.length <= 60 && (!kw || has(sl, slugify(kw).split('-')[0])), 'URL slug', sl ? (sl.length > 60 ? 'Too long – keep it short.' : 'Clean and short.') : 'Add a slug (e.g. sbi-po-2026).', !!sl);
    add(10, words(d.description) >= 40, `Overview length (${words(d.description)} words)`, words(d.description) >= 40 ? 'Enough text for search engines.' : 'Write at least 40 words in Overview.', words(d.description) >= 15);
    add(8, !!kw && has(d.description, kw), 'Keyword in overview', kw ? (has(d.description, kw) ? 'Found.' : 'Use the keyword once in the overview.') : 'Set a focus keyword first.', false);
    add(7, !!(d.notifLink || d.notifLinkHi || d.applyLink || d.officialSite), 'Official links added', 'Notification / apply / official site links build trust.', false);
    return out;
  }
  function seoScore(d) {
    const c = seoChecks(d), max = c.reduce((a, x) => a + x.w, 0);
    return Math.round(c.reduce((a, x) => a + (x.s === 'pass' ? x.w : x.s === 'warn' ? x.w / 2 : 0), 0) / max * 100);
  }
  const scCls = n => n >= 75 ? 's-good' : n >= 45 ? 's-mid' : 's-low';

  /* ---------- app shell / routing ---------- */
  const ROUTES = { dashboard: 'Dashboard', posts: 'All Posts', old: 'Old Jobs', new: 'Add New Job', edit: 'Edit Post', categories: 'Categories', tags: 'Tags', seo: 'SEO Report', sources: 'Notice Sources', settings: 'Settings' };
  const VIEW_OF = { old: 'posts', new: 'edit', edit: 'edit' };
  let pendingSeed = null;
  let returnHash = ''; // where to go after saving (set when a post is opened from the SEO report)
  let filt = { q: '', cat: '', st: '' };

  async function showApp() {
    $('#login-view').hidden = true; $('#admin-view').hidden = false;
    const a = await getAuth(); $('#adm-uname').textContent = a.user; $('#adm-avatar').textContent = (a.user[0] || 'A').toUpperCase();
    renderCatUI();
    $('#fee-grid').innerHTML = FEE_KEYS.map(k => `<div class="field"><label>${k[1]}</label><input data-fee="${k[0]}" inputmode="decimal" placeholder="₹"></div>`).join('');
    $('#qual-list').innerHTML = QUALS.map(q => `<option value="${esc(q)}">`).join('');
    icons();
    updPub(); updLive();
    if (!location.hash || location.hash === '#') location.hash = '#/dashboard';
    route();
  }

  /* category-driven UI: sub menu, filter dropdown, type picker (re-rendered whenever categories change) */
  function renderCatUI() {
    const keep = $('#a-cat').value;
    $('#a-cat').innerHTML = '<option value="">All categories</option>' + CATS.map(c => `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join('');
    $('#a-cat').value = keep;
    $('#type-pick').innerHTML = CATS.map(c => `<button type="button" data-t="${esc(c.id)}">${c.icon} ${esc(c.label)}</button>`).join('');
    $('#subnav').innerHTML =
      `<a href="#/posts" data-route="posts" data-cat=""><span>All Posts</span><em class="nbadge" data-badge="all"></em></a>` +
      `<a href="#/new" data-route="new"><span>Add New Job</span></a>` +
      CATS.filter(c => c.id !== 'job').map(c => `<a href="#/posts?cat=${encodeURIComponent(c.id)}" data-route="posts" data-cat="${esc(c.id)}"><span>${c.icon} ${esc(c.label)}</span><em class="nbadge" data-cbadge="${esc(c.id)}"></em></a>`).join('') +
      `<a href="#/categories" data-route="categories"><span>＋ Manage Categories</span></a>`;
  }

  function parseHash() {
    const h = location.hash.replace(/^#\/?/, ''), [path, qs] = h.split('?'), parts = path.split('/');
    return { name: ROUTES[parts[0]] ? parts[0] : 'dashboard', id: parts[1] || '', q: new URLSearchParams(qs || '') };
  }
  function route() {
    if (!loggedIn()) return;
    const r = parseHash();
    $$('.view').forEach(v => { v.hidden = true; });
    const vid = VIEW_OF[r.name] || r.name;
    $('#view-' + vid).hidden = false;
    const catQ = r.name === 'posts' ? r.q.get('cat') : '';
    $('#adm-h1').textContent = r.name === 'edit' ? (r.id ? 'Edit Post' : 'Add New Job') : (catQ && CATS.some(c => c.id === catQ)) ? cat(catQ).label : ROUTES[r.name];
    document.title = $('#adm-h1').textContent + ' – Career Group 2.0 Admin';
    const from = r.name === 'edit' && ROUTES[r.q.get('from')] && r.q.get('from') !== 'edit' ? r.q.get('from') : '';
    returnHash = from ? '#/' + from : '';
    const rn = r.name === 'edit' ? (from || (r.id ? 'posts' : 'new')) : r.name;
    $$('.adm-nav a[data-route]').forEach(a => a.classList.toggle('active', a.dataset.route === rn && (rn !== 'posts' || (a.dataset.cat || '') === (r.name === 'posts' ? (r.q.get('cat') || '') : ''))));
    if (['posts', 'new', 'edit', 'categories'].includes(r.name) && !from) $('#grp-posts').classList.add('open');
    closeDrawer();
    window.scrollTo(0, 0);
    badges();
    if (r.name === 'dashboard') { renderDashboard(); loadStatsFor('dashboard'); }
    if (r.name === 'posts') { filt = { q: r.q.get('q') || '', cat: r.q.get('cat') || '', st: r.q.get('st') || '' }; syncFilters(); renderTable(); loadStatsFor('posts'); }
    if (r.name === 'old') { filt = { q: r.q.get('q') || '', cat: r.q.get('cat') || '', st: 'expired' }; syncFilters(); renderTable(); loadStatsFor('posts'); }
    if (r.name === 'categories') renderCategories();
    if (r.name === 'tags') renderTags();
    if (r.name === 'seo') renderSeo();
    if (r.name === 'settings') loadSettings();
    if (r.name === 'sources') loadSources();
    if (r.name === 'new') { const s = pendingSeed; pendingSeed = null; openForm(null, s && s.type, s && s.seed); }
    if (r.name === 'edit') {
      const j = loadAll().find(x => x.id === r.id);
      if (!j) { toast('Post not found'); location.hash = '#/posts'; return; }
      openForm(j);
    }
    icons();
  }
  window.addEventListener('hashchange', route);

  function badges() {
    const all = loadAll();
    $$('[data-badge=all]').forEach(e => { e.textContent = all.length || ''; });
    $$('[data-badge=old]').forEach(e => { e.textContent = all.filter(j => j.status !== 'draft' && isExpired(j)).length || ''; });
    CATS.forEach(c => { const n = all.filter(j => j.category === c.id).length; $$(`[data-cbadge="${c.id}"]`).forEach(e => { e.textContent = n || ''; }); });
  }

  /* mobile drawer */
  const admEl = $('#admin-view');
  function closeDrawer() { admEl.classList.remove('open'); }
  $('#adm-burger').onclick = () => admEl.classList.toggle('open');
  $('#adm-overlay').onclick = closeDrawer;
  $('#grp-toggle').onclick = () => $('#grp-posts').classList.toggle('open');
  $('#adm-side').addEventListener('click', e => { if (e.target.closest('a[href]')) closeDrawer(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
  $('#btn-new').onclick = () => { location.hash = '#/new'; };

  /* ---------- visitor stats (views, trending graph, live) ---------- */
  let STATS = null, STATS_ERR = false, LIVE_N = null, trendMode = '7';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dLabel = k => `${+k.slice(6)} ${MON[+k.slice(4, 6) - 1]}`;
  const dayList = n => Array.from({ length: n }, (_, i) => JP.dayKey(n - 1 - i)); // oldest -> today
  const jobStat = id => (STATS && STATS.jobs && STATS.jobs[JP.fbKey(id)]) || null;
  const viewsAll = id => (jobStat(id) || {}).total || 0;
  const views7 = id => { const s = jobStat(id); return s && s.day ? dayList(7).reduce((a, k) => a + (s.day[k] || 0), 0) : 0; };
  const vcell = j => {
    if (!JP.statsEnabled() || STATS_ERR) return '—';
    if (!STATS) return '…';
    const n = viewsAll(j.id);
    return n ? `<b>${n.toLocaleString('en-IN')}</b><br><small>${views7(j.id).toLocaleString('en-IN')} in 7 days</small>` : '0';
  };
  const spawnOpts = () => CATS.filter(c => ['admit', 'result', 'answer', 'syllabus'].includes(c.id)).map(c => `<option value="${esc(c.id)}">${c.icon} ${esc(c.label)}</option>`).join('');
  async function refreshStats() {
    if (!JP.statsEnabled()) { STATS = null; STATS_ERR = false; return; }
    try { STATS = await JP.readStats(!STATS); STATS_ERR = false; } catch (e) { STATS = null; STATS_ERR = true; }
  }
  function loadStatsFor(view) {
    if (!JP.statsEnabled()) return;
    refreshStats().then(() => {
      const cur = parseHash().name;
      if (view === 'dashboard' && cur === 'dashboard') updDashStats();
      if (view === 'posts' && (cur === 'posts' || cur === 'old')) renderTable();
    });
  }
  function updDashStats() { const e = $('#dash-stats'); if (e) { e.innerHTML = statsHtml(); icons(e); } }
  function lineChart(vals, labels) {
    const W = 640, H = 220, L = 38, R = 12, T = 14, B = 28, iw = W - L - R, ih = H - T - B, n = vals.length;
    const max = Math.max(4, ...vals), x = i => L + i * iw / (n - 1), y = v => T + ih - v / max * ih;
    const line = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
    const area = `${line} L${x(n - 1).toFixed(1)} ${T + ih} L${x(0).toFixed(1)} ${T + ih} Z`;
    const grid = [0, .5, 1].map(f => { const yy = T + ih - f * ih; return `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" class="gl"/><text x="${L - 6}" y="${yy + 4}" text-anchor="end">${Math.round(max * f)}</text>`; }).join('');
    const xl = labels.map((t, i) => (i % 4 === 1 || i === n - 1) ? `<text x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${t}</text>` : '').join('');
    const dots = vals.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.5"><title>${labels[i]}: ${v.toLocaleString('en-IN')} views</title></circle>`).join('');
    return `<svg class="lchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Site views, last 14 days">${grid}<path d="${area}" class="la"/><path d="${line}" class="ll"/>${dots}${xl}</svg>`;
  }
  function statsHtml() {
    const head = `<h3>${ic('chart', 18)} Visitor statistics</h3>`;
    if (!JP.statsEnabled()) return `<div class="dcard wide">${head}<p class="dsub" style="margin-bottom:12px">Views per post, live visitors and the trending graph need a free visitor counter. Setup takes about 5 minutes.</p><a class="btn sm" href="#/settings">Set up visitor counter →</a></div>`;
    if (STATS_ERR) return `<div class="dcard wide">${head}<p class="dsub">Could not read the counter database. Check the database URL and rules in <a href="#/settings" style="color:var(--primary);font-weight:700">Settings</a>.</p></div>`;
    if (!STATS) return `<div class="dcard wide">${head}<p class="dsub">Loading statistics…</p></div>`;
    const all = loadAll(), site = STATS.site || {}, days = site.day || {}, d14 = dayList(14), d7 = dayList(7);
    const vals = d14.map(k => days[k] || 0), todayN = vals[vals.length - 1], weekN = d7.reduce((a, k) => a + (days[k] || 0), 0);
    const rows = all.map(j => ({ j, n: trendMode === 'all' ? viewsAll(j.id) : views7(j.id) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 8);
    const max = rows.length ? rows[0].n : 1, f = n => n.toLocaleString('en-IN');
    return `<div class="dgrid4">
      <div class="dcard"><div class="dlabel">${ic('pulse', 16)} Live now</div><div class="dbig" id="dash-live">${LIVE_N === null ? '–' : f(LIVE_N)}</div><div class="dsub">visitors on the website</div></div>
      <div class="dcard"><div class="dlabel">${ic('chart', 16)} Views today</div><div class="dbig">${f(todayN)}</div><div class="dsub">all pages</div></div>
      <div class="dcard"><div class="dlabel">${ic('clock', 16)} Last 7 days</div><div class="dbig">${f(weekN)}</div><div class="dsub">all pages</div></div>
      <div class="dcard"><div class="dlabel">${ic('layers', 16)} All-time views</div><div class="dbig">${f(site.total || 0)}</div><div class="dsub">since the counter was set up</div></div>
    </div>
    <div class="dgrid4 chart-row">
      <div class="dcard"><div class="dtitle"><h3>🔥 Trending posts</h3><div class="seg"><button type="button" data-trend="7" class="${trendMode === '7' ? 'on' : ''}">7 days</button><button type="button" data-trend="all" class="${trendMode === 'all' ? 'on' : ''}">All time</button></div></div>
        ${rows.length ? rows.map(x => `<div class="tbar"><a href="#/edit/${x.j.id}" title="${esc(x.j.title)}">${esc(x.j.title)}</a><div class="bar"><i style="width:${Math.max(4, x.n / max * 100)}%"></i></div><b>${f(x.n)}</b></div>`).join('') : '<p class="dsub">No post views recorded yet. Views appear after visitors open a post page.</p>'}</div>
      <div class="dcard"><div class="dtitle"><h3>📈 Site views – last 14 days</h3></div>${lineChart(vals, d14.map(dLabel))}</div>
    </div>`;
  }
  $('#view-dashboard').addEventListener('click', e => { const b = e.target.closest('[data-trend]'); if (b) { trendMode = b.dataset.trend; updDashStats(); } });

  /* ---------- dashboard ---------- */
  function renderDashboard() {
    const all = loadAll(), pub = all.filter(j => j.status !== 'draft');
    const live = pub.filter(j => !isExpired(j)), old = pub.filter(isExpired), drafts = all.filter(j => j.status === 'draft');
    const soon = live.filter(j => { const d = daysLeft(j); return d !== null && d <= 7; });
    const linked = all.filter(j => j.parentId).length;
    const vac = live.reduce((s, j) => s + (total(j) || 0), 0);
    const scores = all.map(seoScore), avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    const pct = all.length ? Math.round(live.length / all.length * 100) : 0;
    const link = (h, t) => `<a href="${h}" style="color:var(--primary);font-weight:700;font-size:.85rem">${t}</a>`;

    const closing = [...soon].sort((a, b) => daysLeft(a) - daysLeft(b)).slice(0, 5);
    const recent = [...all].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5);
    const byCat = CATS.map(c => [c, all.filter(j => j.category === c.id).length]);
    const lowSeo = all.filter(j => seoScore(j) < 45).length;

    $('#view-dashboard').innerHTML = `
      <div class="dgrid4">
        <div class="dcard dark"><div class="dlabel">${ic('layers', 16)} Total posts</div><div class="dbig">${all.length}</div><div class="dsub">${pub.length} published · ${drafts.length} draft</div></div>
        <div class="dcard"><div class="dlabel">${ic('pulse', 16)} Live now</div><div class="dbig">${live.length}</div><div class="dsub up">${vac.toLocaleString('en-IN')} vacancies open</div><div class="dprog"><i style="width:${pct}%"></i></div></div>
        <div class="dcard"><div class="dlabel">${ic('clock', 16)} Closing in 7 days</div><div class="dbig">${soon.length}</div><div class="dsub">${soon.length ? 'Needs attention' : 'Nothing urgent'}</div></div>
        <div class="dcard dark bad"><div class="dlabel">${ic('archive', 16)} In Old Jobs</div><div class="dbig">${old.length}</div><div class="dsub">Auto-moved after last date</div></div>
      </div>

      <div id="dash-stats">${statsHtml()}</div>

      <div class="dcard wide"><h3>${ic('chart', 18)} Content pipeline</h3>
        <div class="pipeline">
          <a class="pstep grey" href="#/posts?st=draft"><span class="pic">${ic('draft')}</span><div><b>${drafts.length}</b><small>Drafts</small></div></a><span class="parrow">${ic('arrow', 16)}</span>
          <a class="pstep" href="#/posts?st=live"><span class="pic">${ic('pulse')}</span><div><b>${live.length}</b><small>Live</small></div></a><span class="parrow">${ic('arrow', 16)}</span>
          <a class="pstep warn" href="#/posts?st=soon"><span class="pic">${ic('clock')}</span><div><b>${soon.length}</b><small>Closing soon</small></div></a><span class="parrow">${ic('arrow', 16)}</span>
          <a class="pstep bad" href="#/old"><span class="pic">${ic('archive')}</span><div><b>${old.length}</b><small>Old Jobs</small></div></a><span class="parrow">${ic('arrow', 16)}</span>
          <a class="pstep" href="#/posts"><span class="pic">${ic('link')}</span><div><b>${linked}</b><small>Linked updates</small></div></a>
        </div>
      </div>

      <div class="dgrid4" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">
        <div class="dcard"><h3>${ic('layers', 18)} Content overview</h3>
          <ul class="ov-list">${byCat.map(([c, n]) => `<li><span>${c.icon} ${c.label}</span><b>${n}</b></li>`).join('')}</ul>
          <p style="margin-top:10px">${link('#/categories', 'Manage categories →')}</p></div>
        <div class="dcard"><h3>${ic('clock', 18)} Closing soon</h3>
          <ul class="ov-list">${closing.length ? closing.map(j => `<li><a href="#/edit/${j.id}" style="font-weight:600">${esc(j.title.length > 38 ? j.title.slice(0, 38) + '…' : j.title)}</a><b class="red">${daysLeft(j) === 0 ? 'Today' : daysLeft(j) + 'd'}</b></li>`).join('') : '<li><span>No jobs closing in the next 7 days.</span></li>'}</ul></div>
        <div class="dcard"><h3>${ic('draft', 18)} Recently updated</h3>
          <ul class="ov-list">${recent.map(j => `<li><a href="#/edit/${j.id}" style="font-weight:600">${esc(j.title.length > 34 ? j.title.slice(0, 34) + '…' : j.title)}</a><span>${new Date(j.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></li>`).join('')}</ul></div>
        <div class="dcard"><h3>${ic('search', 18)} SEO health</h3>
          <div class="dbig" style="margin-top:0">${avg}<span style="font-size:1rem;color:var(--muted)">/100</span></div>
          <div class="dprog"><i style="width:${avg}%"></i></div>
          <p class="dsub" style="margin-top:10px">${lowSeo} post(s) need SEO work.</p>
          <p style="margin-top:8px">${link('#/seo', 'Open SEO report →')}</p></div>
      </div>`;
    icons($('#view-dashboard'));
  }

  /* ---------- posts table ---------- */
  function syncFilters() { $('#a-search').value = filt.q; $('#a-cat').value = filt.cat; $('#a-status').value = filt.st; }
  function renderTable() {
    const all = loadAll(), byIdMap = Object.fromEntries(all.map(x => [x.id, x]));
    const q = filt.q.toLowerCase().trim(), c = filt.cat, st = filt.st;
    const rows = all.filter(j => {
      if (q && !(j.title + ' ' + j.org + ' ' + (j.state || '')).toLowerCase().includes(q)) return false;
      if (c && j.category !== c) return false;
      const s = statusOf(j).k;
      if (st === 'live' && !(s === 'live' || s === 'soon')) return false;
      if (st && st !== 'live' && s !== st) return false;
      return true;
    }).sort((a, b) => b.updatedAt - a.updatedAt);
    $('#flt-chips').innerHTML = (q ? `<button data-clr="q">Search: ${esc(q)} ×</button>` : '');
    $('#a-body').innerHTML = rows.length ? rows.map(j => {
      const s = statusOf(j), t = total(j);
      return `<tr>
        <td><div class="t-title">${j.featured ? '⭐ ' : ''}${esc(j.title)}</div><small>${esc(j.org)} · updated ${new Date(j.updatedAt).toLocaleDateString('en-IN')}</small>${j.parentId && byIdMap[j.parentId] ? `<br><small>↳ update of: ${esc(byIdMap[j.parentId].title)}</small>` : ''}</td>
        <td>${esc(cat(j.category).label)}</td>
        <td>${t ? t.toLocaleString('en-IN') : '—'}<br><small>${(j.posts || []).length} post type(s)</small></td>
        <td>${vcell(j)}</td>
        <td>${fmt(j.lastDate)}</td>
        <td>${s.html}</td>
        <td><div class="row-actions">
          <button class="btn sm" data-act="edit" data-id="${j.id}">Edit</button>
          ${((j.category === 'job' || j.category === 'admission') && isExpired(j)) ? `<select class="spawn" data-id="${j.id}" title="Create a linked update from this vacancy"><option value="">＋ Add update…</option>${spawnOpts()}</select>` : ''}
          <button class="btn ghost sm" data-act="dup" data-id="${j.id}">Duplicate</button>
          ${j.status === 'draft' ? `<button class="btn good sm" data-act="publish" data-id="${j.id}">Publish</button>` : ''}
          ${!j.archived && !isExpired(j) ? `<button class="btn ghost sm" data-act="archive" data-id="${j.id}">Move to Old</button>` : ''}
          ${j.archived ? `<button class="btn ghost sm" data-act="unarchive" data-id="${j.id}">Restore</button>` : ''}
          <button class="btn danger sm" data-act="del" data-id="${j.id}">Delete</button>
        </div></td></tr>`;
    }).join('') : '<tr><td colspan="7" class="empty">No entries match.</td></tr>';
  }
  // 'input' only: a second 'change' on blur would redraw the table between mousedown and mouseup and swallow the click
  const onFilter = () => { filt = { q: $('#a-search').value, cat: $('#a-cat').value, st: $('#a-status').value }; renderTable(); };
  ['#a-search', '#a-cat', '#a-status'].forEach(s => $(s).addEventListener('input', onFilter));
  $('#flt-chips').addEventListener('click', e => { if (e.target.closest('[data-clr]')) { filt.q = ''; syncFilters(); renderTable(); } });

  $('#a-body').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const all = loadAll(), j = all.find(x => x.id === b.dataset.id); if (!j) return;
    const act = b.dataset.act;
    if (act === 'edit') { location.hash = '#/edit/' + j.id; return; }
    if (act === 'dup') { const c = JSON.parse(JSON.stringify(j)); c.id = uid(); c.title += ' (Copy)'; c.slug = ''; c.status = 'draft'; c.archived = false; c.createdAt = c.updatedAt = Date.now(); all.push(c); saveAll(all); toast('Duplicated as draft'); }
    if (act === 'publish') { j.status = 'published'; j.updatedAt = Date.now(); saveAll(all); toast('Published'); }
    if (act === 'archive') { j.archived = true; j.updatedAt = Date.now(); saveAll(all); toast('Moved to Old Jobs'); }
    if (act === 'unarchive') {
      j.archived = false; j.updatedAt = Date.now(); saveAll(all);
      toast(j.lastDate && j.lastDate < today() ? 'Restored, but last date has passed – extend it to show as live' : 'Restored to live');
    }
    if (act === 'del') { if (!confirm('Delete this entry permanently?\n\n' + j.title)) return; saveAll(all.filter(x => x.id !== j.id)); toast('Deleted'); }
    badges(); renderTable();
  });
  // "＋ Add update…" menu on an expired job -> new Admit Card / Result / Answer Key / Syllabus prefilled from that job
  $('#a-body').addEventListener('change', e => {
    const s = e.target.closest('select.spawn'); if (!s || !s.value) return;
    const t = s.value; s.value = '';
    const p = loadAll().find(x => x.id === s.dataset.id); if (!p) return;
    const base = p.title.split(/\s[–-]\s/)[0].trim();
    const suffix = { admit: 'Admit Card', result: 'Result', answer: 'Answer Key', syllabus: 'Syllabus & Exam Pattern' }[t];
    const exam = (p.dates || []).find(d => /exam/i.test(d.label));
    pendingSeed = { type: t, seed: { parentId: p.id, title: `${base} – ${suffix}`, org: p.org, state: p.state, officialSite: p.officialSite || '', notifLink: p.notifLink || '', notifLinkHi: p.notifLinkHi || '', examDate: exam ? exam.date : '', examName: base } };
    location.hash = '#/new';
  });

  /* ---------- categories / tags / SEO report ---------- */
  const CCOL = { job: '#4f46e5', admit: '#0891b2', result: '#16a34a', answer: '#d97706', syllabus: '#7c3aed', admission: '#e11d48' };
  function renderCategories() {
    const all = loadAll();
    $('#view-categories').innerHTML = `
      <div class="panel cat-add"><h2>Add a category</h2>
        <p class="hint" style="margin-bottom:12px">It appears in the Job Posts menu, the post form, and the public website menu after you publish.</p>
        <div class="cat-add-row">
          <input id="nc-icon" value="📄" maxlength="4" title="Emoji icon" aria-label="Emoji icon">
          <input id="nc-name" placeholder="Category name, e.g. Scholarship" maxlength="30" aria-label="Category name">
          <input id="nc-color" type="color" value="#0f766e" title="Colour" aria-label="Colour">
          <button type="button" class="btn sm" id="nc-add">＋ Add category</button>
        </div></div>
      <div class="cat-grid">${CATS.map(c => {
        const l = all.filter(j => j.category === c.id), live = l.filter(j => j.status !== 'draft' && !isExpired(j)).length;
        return `<div class="cat-card" style="--c:${esc(c.color || CCOL[c.id] || '#0f766e')}"><div class="cic">${c.icon}</div><h3>${esc(c.label)}</h3>
        <div class="nums"><span><b>${l.length}</b>Total</span><span><b>${live}</b>Live</span><span><b>${l.length - live}</b>Old / draft</span></div>
        <div class="acts"><a class="btn ghost sm" href="#/posts?cat=${encodeURIComponent(c.id)}">View posts</a><a class="btn sm" href="#/new" data-newtype="${esc(c.id)}">＋ Add ${esc(c.label)}</a>
        <button type="button" class="btn danger sm" data-delcat="${esc(c.id)}" ${c.id === 'job' ? 'disabled title="Required – the home page needs this category"' : ''}>Delete</button></div></div>`;
      }).join('')}</div>`;
  }
  $('#view-categories').addEventListener('click', e => {
    const a = e.target.closest('[data-newtype]'); if (a) { pendingSeed = { type: a.dataset.newtype, seed: null }; return; }

    if (e.target.closest('#nc-add')) {
      const name = $('#nc-name').value.trim(), icon = Array.from($('#nc-icon').value.trim() || '📄').slice(0, 2).join('');
      if (!name) { alert('Enter a category name.'); return; }
      if (CATS.some(c => c.label.toLowerCase() === name.toLowerCase())) { alert('A category with this name already exists.'); return; }
      let id = slugify(name) || 'category', n = 2; const base = id;
      while (CATS.some(c => c.id === id)) id = base + '-' + n++;
      JP.saveCats([...CATS, { id, label: name, icon, color: $('#nc-color').value || '#0f766e' }]);
      renderCatUI(); badges(); renderCategories(); icons(); toast(`Category “${name}” added`);
      return;
    }

    const d = e.target.closest('[data-delcat]');
    if (d && !d.disabled) {
      const c = CATS.find(x => x.id === d.dataset.delcat); if (!c) return;
      const used = loadAll().filter(j => j.category === c.id).length;
      if (used) { alert(`“${c.label}” still has ${used} post(s).\n\nMove them to another category or delete them first, then delete the category.`); return; }
      if (!confirm(`Delete the category “${c.label}”?`)) return;
      JP.saveCats(CATS.filter(x => x.id !== c.id));
      renderCatUI(); badges(); renderCategories(); icons(); toast('Category deleted');
    }
  });
  function renderTags() {
    const all = loadAll(), map = {};
    const bump = (group, name) => { if (!name) return; const k = group + '|' + name; map[k] = map[k] || { group, name, n: 0 }; map[k].n++; };
    all.forEach(j => { bump('States', j.state); bump('Organisations', j.org); new Set((j.posts || []).map(p => p.qualification).filter(Boolean)).forEach(q => bump('Education', q)); });
    const groups = ['States', 'Education', 'Organisations'];
    $('#view-tags').innerHTML = groups.map(g => {
      const items = Object.values(map).filter(x => x.group === g).sort((a, b) => b.n - a.n);
      return `<h2 class="sec-h">${g} <span class="hint">(${items.length})</span></h2><div class="tag-cloud">${items.map(x => `<a class="tagc" href="#/posts?q=${encodeURIComponent(x.name)}">${esc(x.name)}<em>${x.n}</em></a>`).join('') || '<span class="hint">None yet.</span>'}</div>`;
    }).join('');
  }
  function renderSeo() {
    const all = loadAll().map(j => ({ j, sc: seoScore(j), checks: seoChecks(j) })).sort((a, b) => a.sc - b.sc);
    const avg = all.length ? Math.round(all.reduce((s, x) => s + x.sc, 0) / all.length) : 0;
    const cnt = f => all.filter(x => f(x.sc)).length;
    $('#view-seo').innerHTML = `
      <div class="seo-sum">
        <div class="dcard dark"><div class="dlabel">Average score</div><div class="dbig">${avg}</div><div class="dsub">across ${all.length} posts</div></div>
        <div class="dcard"><div class="dlabel">Good (75+)</div><div class="dbig">${cnt(s => s >= 75)}</div></div>
        <div class="dcard"><div class="dlabel">Needs work (45–74)</div><div class="dbig">${cnt(s => s >= 45 && s < 75)}</div></div>
        <div class="dcard"><div class="dlabel">Poor (&lt;45)</div><div class="dbig">${cnt(s => s < 45)}</div></div>
      </div>
      <div class="table-wrap panel" style="padding:0"><table class="t a-table"><thead><tr><th>Post</th><th>Score</th><th>Missing / weak</th><th></th></tr></thead><tbody>
      ${all.map(({ j, sc, checks }) => `<tr><td><div class="t-title">${esc(j.title)}</div><small>${esc(cat(j.category).label)}</small></td>
        <td><span class="score-pill ${scCls(sc)}">${sc}</span></td>
        <td><div class="miss-chips">${checks.filter(c => c.s !== 'pass').slice(0, 4).map(c => `<span>${esc(c.t.replace(/\s*\(.*/, ''))}</span>`).join('') || '<span>All good</span>'}</div></td>
        <td><a class="btn sm" href="#/edit/${j.id}?from=seo">Fix</a></td></tr>`).join('') || '<tr><td colspan="4" class="empty">No posts.</td></tr>'}
      </tbody></table></div>`;
  }

  /* ---------- form ---------- */
  const form = $('#job-form');
  let editingId = null, editingParent = '', origType = '';
  const FIELDS = ['title', 'org', 'state', 'salary', 'startDate', 'lastDate', 'description', 'howto', 'selection', 'applyLink', 'notifLink', 'notifLinkHi', 'officialSite',
    'ageAsOn', 'ageNote', 'admitDate', 'examDate', 'slipLink', 'stage', 'resultDate', 'cutoffLink', 'keyType', 'objStart', 'examName', 'pattern', 'courseLevel', 'session',
    'focusKw', 'seoTitle', 'slug', 'metaDesc'];
  const el = n => form.elements[n];
  const curType = () => TYPES[el('category').value] || TYPES.job;
  const val = n => { const e = el(n); if (!e) return ''; const s = e.closest('[data-sec]'); return s && s.hidden ? '' : e.value.trim(); };

  function applyType(t) {
    if (!CATS.some(c => c.id === t)) t = 'job';
    const T = TYPES[t] || TYPES.job; // custom categories use the standard job layout
    el('category').value = t;
    $$('#type-pick button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    $$('#job-form [data-sec]').forEach(x => { x.hidden = !T.show.includes(x.dataset.sec); });
    $('#lbl-last').textContent = T.lastLabel;
    $('#hint-last').textContent = T.lastHint;
    $('#lbl-apply').textContent = T.applyLabel + ' link';
    $('#lbl-how').textContent = T.howTitle;
    $('#posts-title').textContent = T.postsTitle || 'Posts & Eligibility';
    $('#type-hint').textContent = T.hint;
    $$('#posts-wrap [data-lbl=name]').forEach(l => { l.textContent = T.rowName || 'Post name'; });
    const changed = !!(editingId && origType && t !== origType), cn = $('#type-change-note');
    cn.hidden = !changed;
    if (changed) {
      cn.textContent = `Type changed from "${cat(origType).label}" to "${cat(t).label}" – this will be saved as a NEW entry linked to the original. The original stays unchanged.`;
      if (el('lastDate').value && el('lastDate').value < today()) el('lastDate').value = '';
    }
    $('#btn-save').textContent = changed ? 'Save as new entry' : editingId ? 'Update post' : 'Publish post';
  }
  $('#type-pick').addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (b) { applyType(b.dataset.t); analyze(); } });
  $('#fee-fill').onclick = () => {
    const v = $('#fee-all').value.trim(); if (!v) return;
    $$('#fee-grid [data-fee]').forEach(i => { if (!i.value.trim()) i.value = v; });
  };

  const postRow = (p = {}) => {
    const T = curType(), v = p.vac || {}, hasVac = VAC_KEYS.some(k => Number(v[k[0]]));
    const d = document.createElement('div'); d.className = 'post-row';
    d.innerHTML = `<button type="button" class="rm" title="Remove">×</button>
      <div class="pr-grid">
        <div class="field s3"><label data-lbl="name">${esc(T.rowName || 'Post name')}</label><input data-k="name" value="${esc(p.name)}" placeholder="e.g. Junior Engineer (Civil)"></div>
        <div class="field"><label>Vacancies</label><input data-k="vacancies" type="number" min="0" value="${esc(p.vacancies)}"></div>
        <div class="field s2"><label>Education level</label><input data-k="qualification" list="qual-list" value="${esc(p.qualification)}" placeholder="Pick or type"></div>
        <div class="field s4"><label>Qualification details <span class="hint">(one point per line)</span></label><textarea data-k="qualDetail" rows="3" placeholder="B.Tech in Civil with 60% marks&#10;Valid GATE score">${esc(p.qualDetail)}</textarea></div>
        <div class="field s2"><label>Show details as</label><select data-k="qualStyle">${[['bullet', '• Bullet points'], ['number', '1. Numbered list'], ['para', 'Paragraph']].map(([v, l]) => `<option value="${v}" ${(p.qualStyle || 'bullet') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field s2"><label>Min age</label><input data-k="ageMin" type="number" min="0" max="99" value="${esc(p.ageMin)}"></div>
        <div class="field s2"><label>Max age</label><input data-k="ageMax" type="number" min="0" max="99" value="${esc(p.ageMax)}"></div>
        <div class="field s2"><label>Pay / Level</label><input data-k="pay" value="${esc(p.pay)}" placeholder="Level 6"></div>
      </div>
      <details class="vac-split" ${hasVac ? 'open' : ''}><summary>Category-wise vacancies (optional)</summary>
        <div class="vac-grid">${VAC_KEYS.map(([k, l]) => `<div class="field"><label>${l}</label><input data-v="${k}" type="number" min="0" value="${esc(v[k])}"></div>`).join('')}</div>
      </details>`;
    d.querySelector('.rm').onclick = () => { d.remove(); sumHint(); analyze(); };
    d.addEventListener('input', e => {
      if (e.target.dataset.v) {
        const s = [...d.querySelectorAll('[data-v]')].reduce((a, i) => a + (Number(i.value) || 0), 0);
        if (s) d.querySelector('[data-k=vacancies]').value = s;
      }
      sumHint();
    });
    return d;
  };
  const dateRow = (x = {}) => {
    const d = document.createElement('div'); d.className = 'date-row';
    d.innerHTML = `<input data-k="label" placeholder="e.g. Admit Card Date" value="${esc(x.label)}"><input data-k="date" type="date" value="${esc(x.date)}"><button type="button" class="icon-btn" title="Remove">×</button>`;
    d.querySelector('button').onclick = () => d.remove();
    return d;
  };
  function sumHint() {
    const rows = $$('#posts-wrap .post-row');
    const t = rows.reduce((s, r) => s + (Number(r.querySelector('[data-k=vacancies]').value) || 0), 0);
    $('#total-hint').textContent = `${rows.length} post type(s) · total vacancies: ${t.toLocaleString('en-IN')}`;
  }

  /* ---------- live SEO analyzer ---------- */
  let slugTouched = false;
  function draftData() {
    return { focusKw: el('focusKw').value, seoTitle: el('seoTitle').value, slug: el('slug').value, metaDesc: el('metaDesc').value, description: el('description').value, title: el('title').value, notifLink: el('notifLink').value, notifLinkHi: el('notifLinkHi').value, applyLink: el('applyLink').value, officialSite: el('officialSite').value };
  }
  function analyze() {
    const d = draftData(), sc = seoScore(d);
    const pill = $('#seo-score'); pill.textContent = `Score: ${sc}/100`; pill.className = 'seo-score ' + scCls(sc);
    const bar = $('#seo-bar'); bar.style.width = sc + '%'; bar.style.background = sc >= 75 ? '#10b981' : sc >= 45 ? '#f59e0b' : '#ef4444';
    $('#cnt-title').textContent = `${d.seoTitle.length} / 60`;
    $('#cnt-meta').textContent = `${d.metaDesc.length} / 160`;
    $('#slug-prev').textContent = d.slug ? 'post.html?s=' + d.slug : '';
    $('#seo-checks').innerHTML = seoChecks(d).map(c => `<div class="seo-chk ${c.s}"><span class="seo-ic">${c.s === 'pass' ? '✓' : c.s === 'warn' ? '!' : '✕'}</span><div><b>${esc(c.t)}</b><p>${esc(c.m)}</p></div></div>`).join('');
  }
  function autoSeo() {
    const title = el('title').value.trim(), org = el('org').value.trim();
    if (!title) { toast('Enter a title first'); return; }
    // empty the old values first, then rebuild every SEO field from the current title, dates and vacancies
    ['focusKw', 'seoTitle', 'slug', 'metaDesc'].forEach(k => { el(k).value = ''; });
    const kw = title.split(/\s[–-]\s/)[0].trim();
    el('focusKw').value = kw;
    let st = title.includes('Career Group') ? title : `${title} | Career Group`;
    if (st.length > 60) st = title.length <= 60 ? title : title.slice(0, 57).replace(/\s+\S*$/, '') + '...';
    el('seoTitle').value = st;
    el('slug').value = slugify(kw); slugTouched = true;
    const tot = $$('#posts-wrap [data-k=vacancies]').reduce((sum, i) => sum + (Number(i.value) || 0), 0), last = el('lastDate').value;
    let m = `${kw}${org ? ': ' + org : ''}. `;
    if (tot) m += `${tot.toLocaleString('en-IN')} vacancies. `;
    if (last && !el('lastDate').closest('[data-sec]')?.hidden) m += `Last date ${fmt(last)}. `;
    m += 'Check eligibility, age limit, fee, selection process and apply link on Career Group.';
    m = m.replace(/\s+/g, ' ');
    if (m.length > 160) m = m.slice(0, 157).replace(/\s+\S*$/, '') + '...';
    el('metaDesc').value = m;
    analyze(); toast('SEO fields regenerated');
  }
  $('#seo-auto').onclick = autoSeo;
  form.addEventListener('input', e => {
    if (e.target.name === 'slug') { slugTouched = true; e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-'); }
    if (e.target.name === 'title' && !slugTouched) el('slug').value = slugify(el('title').value);
    analyze();
  });

  function openForm(j, presetType, seed) {
    editingId = j ? j.id : null;
    origType = j ? j.category : '';
    form.reset(); slugTouched = !!(j && j.slug);
    $('#state-list').innerHTML = [...new Set(loadAll().map(x => x.state).filter(Boolean))].map(s => `<option value="${esc(s)}">`).join('');
    const v = j || { state: 'All India', category: presetType || 'job', status: 'published', posts: [{}], dates: [], ...(seed || {}) };
    editingParent = v.parentId || '';
    const par = editingParent ? loadAll().find(x => x.id === editingParent) : null;
    $('#parent-note').hidden = !par;
    if (par) $('#parent-note').textContent = '🔗 Linked to: ' + par.title + ' – it will appear under that vacancy as a related update.';
    FIELDS.forEach(k => { if (el(k)) el(k).value = v[k] || ''; });
    el('status').value = v.status || 'published';
    el('featured').checked = !!v.featured; el('archived').checked = !!v.archived;
    if (!j) { if (!el('state').value) el('state').value = 'All India'; el('startDate').value = today(); }

    const f = v.fees || {};
    $$('#fee-grid [data-fee]').forEach(i => { i.value = f[i.dataset.fee] ?? ''; });
    el('fee_mode').value = f.mode || ''; el('fee_note').value = f.note || '';
    el('fee_text').value = v.fees && Object.keys(v.fees).some(k => FEE_KEYS.some(x => x[0] === k)) ? '' : (v.fee || '');
    $('#fee-all').value = '';

    const pw = $('#posts-wrap'); pw.innerHTML = '';
    applyType(v.category || 'job');
    (v.posts && v.posts.length ? v.posts : [{}]).forEach(p => pw.appendChild(postRow(p)));
    const dw = $('#dates-wrap'); dw.innerHTML = '';
    (v.dates || []).forEach(x => dw.appendChild(dateRow(x)));
    sumHint();
    if (!j && !curType().show.includes('start')) el('startDate').value = '';
    analyze();
  }
  $('#add-post').onclick = () => { $('#posts-wrap').appendChild(postRow()); sumHint(); };
  $('#add-date').onclick = () => $('#dates-wrap').appendChild(dateRow());
  $('#btn-cancel').onclick = () => { location.hash = returnHash || '#/posts'; };

  form.addEventListener('submit', e => {
    e.preventDefault();
    const t = el('category').value, T = curType();

    let posts = [];
    if (T.show.includes('posts')) {
      for (const r of $$('#posts-wrap .post-row')) {
        const o = {}; r.querySelectorAll('[data-k]').forEach(i => { o[i.dataset.k] = i.value.trim(); });
        const vac = {}; let vs = 0;
        r.querySelectorAll('[data-v]').forEach(i => { const n = Number(i.value) || 0; if (n) { vac[i.dataset.v] = n; vs += n; } });
        o.vac = vac;
        o.vacancies = Number(o.vacancies) || vs || 0;
        o.ageMin = o.ageMin ? Number(o.ageMin) : ''; o.ageMax = o.ageMax ? Number(o.ageMax) : '';
        if (o.ageMin !== '' && o.ageMax !== '' && o.ageMin > o.ageMax) { alert(`"${o.name || 'A post'}": minimum age is greater than maximum age.`); return; }
        if (vs && vs !== o.vacancies && !confirm(`"${o.name || 'A post'}": category-wise vacancies add up to ${vs} but total says ${o.vacancies}. Save anyway?`)) return;
        o.age = (o.ageMin !== '' || o.ageMax !== '') ? `${o.ageMin !== '' ? o.ageMin : '—'}-${o.ageMax !== '' ? o.ageMax : '—'} yrs` : '';
        if (o.name || o.qualification || o.vacancies) posts.push(o);
      }
    }
    const dates = $$('#dates-wrap .date-row').map(r => ({ label: r.querySelector('[data-k=label]').value.trim(), date: r.querySelector('[data-k=date]').value })).filter(d => d.label && d.date);

    if (val('startDate') && val('lastDate') && val('lastDate') < val('startDate')) { alert('Last date cannot be before the start date.'); return; }
    if (t === 'job' && !posts.length && !confirm('No posts added for this job. Save anyway?')) return;

    let fees = {}, fee = '';
    if (T.show.includes('fee')) {
      $$('#fee-grid [data-fee]').forEach(i => { const x = i.value.trim(); if (x !== '') fees[i.dataset.fee] = x; });
      if (Object.keys(fees).length) { fees.mode = el('fee_mode').value.trim(); fees.note = el('fee_note').value.trim(); fee = feeSummary(fees); }
      else { fee = el('fee_text').value.trim(); }
    }

    const data = { category: t, parentId: editingParent, fee, fees, posts, dates, status: el('status').value, featured: el('featured').checked, archived: el('archived').checked };
    FIELDS.forEach(k => { data[k] = (k === 'focusKw' || k === 'seoTitle' || k === 'slug' || k === 'metaDesc') ? el(k).value.trim() : val(k); });
    data.state = data.state || 'All India';
    if (!data.title || !data.org) { alert('Title and organisation are required.'); return; }

    const all = loadAll();
    const asCopy = !!(editingId && origType && t !== origType);
    if (data.slug) { // slugs must be unique so the public URL points at one post
      const self = editingId && !asCopy ? editingId : null;
      let s = data.slug, n = 2; while (all.some(x => x.id !== self && x.slug === s)) s = data.slug + '-' + n++;
      data.slug = s;
    }
    if (editingId && !asCopy) {
      const i = all.findIndex(x => x.id === editingId);
      all[i] = { ...all[i], ...data, updatedAt: Date.now() };
    } else {
      all.push({ id: uid(), createdAt: Date.now(), updatedAt: Date.now(), ...data, ...(asCopy ? { parentId: editingId, archived: false, featured: false } : {}) });
    }
    saveAll(all);
    toast(asCopy ? `Saved as a new ${cat(t).label} entry – original kept` : editingId ? 'Updated' : 'Added');
    location.hash = returnHash || (isExpired(data) && data.status !== 'draft' ? '#/old' : '#/posts');
  });

  /* ---------- settings ---------- */
  async function loadSettings() { $('#s-user').value = (await getAuth()).user; $('#s-pass').value = ''; $('#s-statsdb').value = JP.getCfg().statsDb || ''; $('#s-statsmsg').textContent = ''; }
  $('#s-save-auth').onclick = async () => {
    const u = $('#s-user').value.trim(), p = $('#s-pass').value;
    if (!u || p.length < 8) { alert('Enter a username and a password of at least 8 characters.'); return; }
    localStorage.setItem(AUTH_KEY, JSON.stringify({ user: u, pass: await hash(p) })); $('#adm-uname').textContent = u; $('#adm-avatar').textContent = u[0].toUpperCase(); toast('Login updated'); $('#s-pass').value = '';
  };
  const download = (name, data) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = name; a.click(); URL.revokeObjectURL(a.href);
  };
  $('#s-export').onclick = () => download('jobs.json', loadAll());
  $('#s-export-site').onclick = () => download('site.json', JP.siteJson());
  $('#s-import').onchange = e => {
    const file = e.target.files[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result);
        if (!Array.isArray(d) || d.some(x => !x.id || !x.title)) throw new Error('bad');
        if (!confirm(`Replace current data with ${d.length} imported entries?`)) return;
        saveAll(d); badges(); toast('Backup imported');
      } catch (err) { alert('Invalid backup file.'); }
    };
    r.readAsText(file); e.target.value = '';
  };
  $('#s-purge').onclick = () => {
    const n = Number($('#s-days').value) || 90, limit = addDays(-n), all = loadAll();
    const keep = all.filter(j => !(j.lastDate && j.lastDate < limit));
    const removed = all.length - keep.length;
    if (!removed) return alert(`No posts expired more than ${n} days ago.`);
    if (confirm(`Permanently delete ${removed} expired post(s)?`)) { saveAll(keep); badges(); toast(removed + ' deleted'); }
  };
  $('#s-reset').onclick = () => { if (confirm('Replace ALL data with the default Career Group 2.0 listings? Your own entries will be lost – export a backup first.')) { saveAll(JP.seed()); badges(); toast('Default listings restored'); } };

  /* ---------- publish jobs.json + site.json to GitHub ---------- */
  function ghConfig() {
    let c = null;
    try { c = JSON.parse(localStorage.getItem('gh_cfg')); } catch (e) {}
    if (!c) {
      const owner = prompt('GitHub username:');
      const repo = owner && prompt('Repository name:');
      const branch = repo && prompt('Branch name:', 'main');
      const token = branch && prompt('Paste your fine-grained token (Contents: read & write):');
      if (!owner || !repo || !token) return null;
      c = { owner: owner.trim(), repo: repo.trim(), branch: (branch || 'main').trim(), token: token.trim() };
      localStorage.setItem('gh_cfg', JSON.stringify(c));
    }
    return c;
  }
  async function ghPut(c, path, text) {
    const url = `https://api.github.com/repos/${c.owner}/${c.repo}/contents/${path}`;
    const h = { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json' };
    let sha;
    const g = await fetch(url + '?ref=' + encodeURIComponent(c.branch), { headers: h });
    if (g.ok) sha = (await g.json()).sha;
    else if (g.status !== 404) throw new Error((await g.json()).message || g.status);
    const r = await fetch(url, {
      method: 'PUT', headers: h,
      body: JSON.stringify({ message: 'Update ' + path + ' ' + new Date().toISOString(), content: btoa(unescape(encodeURIComponent(text))), sha, branch: c.branch })
    });
    if (!r.ok) throw new Error((await r.json()).message || r.status);
  }
  async function publishToGitHub() {
    const c = ghConfig(); if (!c) throw new Error('GitHub details not provided');
    await ghPut(c, 'jobs.json', JSON.stringify(loadAll(), null, 2));
    await ghPut(c, 'site.json', JSON.stringify(JP.siteJson(), null, 2));
    JP.markPublished(); updPub();
  }
  const pubBtn = $('#btn-publish');
  function updPub() {
    const d = JP.isDirty();
    pubBtn.classList.toggle('dirty', d);
    pubBtn.querySelector('.pub-dot').hidden = !d;
    pubBtn.title = d ? 'You have unpublished changes – click to publish to GitHub' : 'Everything is published';
  }
  window.addEventListener('jp-changed', updPub);
  pubBtn.onclick = async () => {
    pubBtn.disabled = true;
    try { toast('Publishing…'); await publishToGitHub(); toast('Published! Live in about a minute'); }
    catch (e) { alert('Publish failed: ' + e.message); }
    pubBtn.disabled = false; updPub();
  };
  $('#s-ghreset').onclick = () => { localStorage.removeItem('gh_cfg'); toast('GitHub token removed'); };

  /* ---------- official notice source manager ---------- */
  let SOURCE_CONFIG = null;
  const SOURCE_PATH = 'automation/sources.json';
  const DEFAULT_SOURCE_KEYWORDS = 'recruitment, notification, advertisement, vacancy, apply online, result, admit card, answer key, notice, pdf, भर्ती, विज्ञापन, आवेदन';
  function sourceMessage(message, bad = false) {
    const el = $('#src-message'); if (!el) return;
    el.textContent = message; el.style.color = bad ? '#b91c1c' : '';
  }
  function renderSources() {
    const body = $('#src-body'); if (!body) return;
    const sources = SOURCE_CONFIG?.sources || [];
    if (!sources.length) { body.innerHTML = '<tr><td colspan="5">No sources configured.</td></tr>'; return; }
    body.innerHTML = sources.map((x, i) => `<tr>
      <td><input type="checkbox" data-src-enabled="${i}" ${x.enabled !== false ? 'checked' : ''} aria-label="Enable ${esc(x.name || 'source')}"></td>
      <td><b>${esc(x.name || '')}</b></td><td><a href="${esc(x.url || '')}" target="_blank" rel="noopener">${esc(x.url || '')}</a></td>
      <td>${esc(x.scope === 'mp' ? 'Madhya Pradesh' : x.scope === 'india' ? 'All India' : 'Other State')}</td>
      <td><button type="button" class="btn danger sm" data-src-remove="${i}">Remove</button></td></tr>`).join('');
    body.querySelectorAll('[data-src-enabled]').forEach(el => el.addEventListener('change', () => { SOURCE_CONFIG.sources[Number(el.dataset.srcEnabled)].enabled = el.checked; }));
    body.querySelectorAll('[data-src-remove]').forEach(el => el.addEventListener('click', () => {
      const i = Number(el.dataset.srcRemove), name = SOURCE_CONFIG.sources[i]?.name || 'this source';
      if (confirm(`Remove ${name} from the source list? Save changes to update GitHub.`)) { SOURCE_CONFIG.sources.splice(i, 1); renderSources(); }
    }));
  }
  async function loadSources() {
    sourceMessage('Connecting to GitHub and loading automation/sources.json…');
    try {
      const c = ghConfig(); if (!c) throw new Error('GitHub repository details/token are required.');
      const url = `https://api.github.com/repos/${c.owner}/${c.repo}/contents/${SOURCE_PATH}?ref=${encodeURIComponent(c.branch)}`;
      const r = await fetch(url, { headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error((await r.json()).message || `GitHub HTTP ${r.status}`);
      const file = await r.json();
      const raw = decodeURIComponent(escape(atob(String(file.content || '').replace(/\n/g, ''))));
      SOURCE_CONFIG = JSON.parse(raw);
      if (!Array.isArray(SOURCE_CONFIG.sources)) throw new Error('sources.json does not contain a sources array.');
      renderSources(); sourceMessage(`Loaded ${SOURCE_CONFIG.sources.length} sources. Add, enable/disable or remove entries, then save.`);
    } catch (e) { sourceMessage('Could not load sources: ' + e.message, true); }
  }
  $('#src-refresh').onclick = loadSources;
  $('#src-add').onclick = () => {
    if (!SOURCE_CONFIG) return sourceMessage('Load the source list from GitHub first.', true);
    const name = $('#src-name').value.trim(), url = $('#src-url').value.trim(), scope = $('#src-scope').value;
    if (!name || !url) return sourceMessage('Enter both the source name and official URL.', true);
    let parsed; try { parsed = new URL(url); } catch (_) { return sourceMessage('Enter a valid website URL.', true); }
    if (parsed.protocol !== 'https:') return sourceMessage('Use the official HTTPS website URL.', true);
    if (SOURCE_CONFIG.sources.some(x => String(x.url).replace(/\/$/, '') === url.replace(/\/$/, '') || String(x.name).toLowerCase() === name.toLowerCase())) return sourceMessage('A source with this name or URL already exists.', true);
    const keywords = ($('#src-keywords').value || DEFAULT_SOURCE_KEYWORDS).split(',').map(x => x.trim()).filter(Boolean);
    SOURCE_CONFIG.sources.push({ name, url, scope, type: 'html', enabled: true, link_keywords: [...new Set(keywords)] });
    $('#src-name').value = ''; $('#src-url').value = ''; renderSources();
    sourceMessage(`Added ${name} locally. Click “Save changes to GitHub” to commit it.`);
  };
  $('#src-save').onclick = async () => {
    if (!SOURCE_CONFIG) return sourceMessage('Load sources from GitHub before saving.', true);
    const btn = $('#src-save'); btn.disabled = true;
    try {
      const c = ghConfig(); if (!c) throw new Error('GitHub repository details/token are required.');
      await ghPut(c, SOURCE_PATH, JSON.stringify(SOURCE_CONFIG, null, 2));
      sourceMessage(`Saved ${SOURCE_CONFIG.sources.length} sources to ${SOURCE_PATH}. Run the GitHub Actions workflow to test collection.`);
      toast('Notice sources saved to GitHub');
    } catch (e) { sourceMessage('Save failed: ' + e.message, true); }
    finally { btn.disabled = false; }
  };

  /* ---------- visitor counter settings + live pill ---------- */
  $('#s-statssave').onclick = async () => {
    const raw = $('#s-statsdb').value.trim(), msg = $('#s-statsmsg');
    if (!raw) { JP.saveCfg({ statsDb: '' }); STATS = null; STATS_ERR = false; msg.textContent = 'Counter turned off.'; updLive(); return; }
    const u = JP.normDb(raw);
    if (!u) { msg.textContent = '❌ Enter the full database URL starting with https://'; return; }
    msg.textContent = 'Testing…';
    try {
      const r = await fetch(u + '/stats/live.json');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      JP.saveCfg({ statsDb: u }); STATS = null; STATS_ERR = false;
      msg.textContent = '✅ Connected. Click 🚀 Publish at the top so visitors start being counted.'; updLive();
    } catch (e) { msg.textContent = '❌ Could not connect (' + e.message + '). Check the URL, and that the rules were published.'; }
  };
  async function updLive() {
    if (!loggedIn()) return;
    const p = $('#live-pill');
    if (!JP.statsEnabled()) { LIVE_N = null; p.className = 'live-pill off'; p.innerHTML = '<i></i><a href="#/settings">Set up live visitor count</a>'; return; }
    const n = await JP.liveCount();
    LIVE_N = n; p.className = n === null ? 'live-pill off' : 'live-pill';
    p.innerHTML = n === null ? '<i></i>Live count unavailable' : `<i></i>${n.toLocaleString('en-IN')} live now`;
    const d = $('#dash-live'); if (d) d.textContent = n === null ? '–' : n.toLocaleString('en-IN');
  }
  setInterval(updLive, 30000);

  /* ---------- boot ---------- */
  JP.ready.then(() => { if (loggedIn()) showApp(); });
})();
