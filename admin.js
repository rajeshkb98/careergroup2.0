/* =========================================================
   Admin panel logic – login, create / edit / delete vacancies
   NOTE: This is a front-end-only demo. Login protects the UI
   but is NOT real security – for production use a backend.
   ========================================================= */
(() => {
  const { CATS, QUALS, TYPES, FEE_KEYS, VAC_KEYS, feeSummary, loadAll, saveAll, uid, esc, fmt, today, addDays, total, isExpired, daysLeft, statusBadge, cat } = JP;
  const $ = s => document.querySelector(s);
  const AUTH_KEY = 'jp_admin_v1', SESSION_KEY = 'jp_admin_session';

  /* ---------- auth ---------- */
  // Same algorithm in every browser/environment (no crypto.subtle dependency).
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
    // missing, edited by hand, or old format -> restore the default login
    const a = { user: 'admin', pass: await hash('admin@123') };
    try { localStorage.setItem(AUTH_KEY, JSON.stringify(a)); } catch (e) {}
    return a;
  }
  const resetBtn = document.getElementById('reset-login');
  if (resetBtn) resetBtn.onclick = e => {
    e.preventDefault();
    if (!confirm('Reset admin login to the default (admin / admin@123)? Your vacancies are not affected.')) return;
    try { localStorage.removeItem(AUTH_KEY); } catch (err) {}
    alert('Login reset. Sign in with admin / admin@123');
  };
  const loggedIn = () => sessionStorage.getItem(SESSION_KEY) === '1';

  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, a = await getAuth(), err = $('#login-err');
    if (f.user.value.trim() === a.user && (await hash(f.pass.value)) === a.pass) {
      sessionStorage.setItem(SESSION_KEY, '1'); f.reset(); err.hidden = true; showApp();
    } else { err.textContent = 'Invalid username or password.'; err.hidden = false; }
  });
  $('#btn-logout').onclick = () => { sessionStorage.removeItem(SESSION_KEY); location.reload(); };

  function showApp() {
    $('#login-view').hidden = true; $('#admin-view').hidden = false;
    $('#a-cat').innerHTML = '<option value="">All categories</option>' + CATS.map(c => `<option value="${c.id}">${c.label}</option>`).join('');
    $('#type-pick').innerHTML = CATS.map(c => `<button type="button" data-t="${c.id}">${c.icon} ${c.label}</button>`).join('');
    $('#fee-grid').innerHTML = FEE_KEYS.map(k => `<div class="field"><label>${k[1]}</label><input data-fee="${k[0]}" inputmode="decimal" placeholder="₹"></div>`).join('');
    $('#qual-list').innerHTML = QUALS.map(q => `<option value="${esc(q)}">`).join('');
    renderTable();
  }

  /* ---------- toast ---------- */
  let tt; function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2400); }

  /* ---------- table ---------- */
  function statusOf(j) {
    if (j.status === 'draft') return { k: 'draft', html: '<span class="badge grey">Draft</span>' };
    if (isExpired(j)) return { k: 'expired', html: j.archived ? '<span class="badge grey">Archived → Old</span>' : '<span class="badge bad">Expired → Old</span>' };
    const dl = daysLeft(j);
    return { k: dl !== null && dl <= 7 ? 'soon' : 'live', html: statusBadge(j) };
  }

  function renderTable() {
    const all = loadAll();
    const byIdMap = Object.fromEntries(all.map(x => [x.id, x]));
    const live = all.filter(j => j.status !== 'draft' && !isExpired(j));
    $('#a-stats').innerHTML = [
      [all.length, 'Total entries'], [live.length, 'Live now'],
      [all.filter(j => j.status !== 'draft' && isExpired(j)).length, 'In Old Jobs'], [all.filter(j => j.status === 'draft').length, 'Drafts']
    ].map(s => `<div class="stat"><b>${s[0]}</b><span>${s[1]}</span></div>`).join('');

    const q = $('#a-search').value.toLowerCase().trim(), c = $('#a-cat').value, st = $('#a-status').value;
    const rows = all.filter(j => {
      if (q && !(j.title + ' ' + j.org).toLowerCase().includes(q)) return false;
      if (c && j.category !== c) return false;
      const s = statusOf(j).k;
      if (st === 'live' && !(s === 'live' || s === 'soon')) return false;
      if (st && st !== 'live' && s !== st) return false;
      return true;
    }).sort((a, b) => b.updatedAt - a.updatedAt);

    $('#a-body').innerHTML = rows.length ? rows.map(j => {
      const s = statusOf(j), t = total(j);
      return `<tr>
        <td><div class="t-title">${j.featured ? '⭐ ' : ''}${esc(j.title)}</div><small>${esc(j.org)} · updated ${new Date(j.updatedAt).toLocaleDateString('en-IN')}</small>${j.parentId && byIdMap[j.parentId] ? `<br><small>↳ update of: ${esc(byIdMap[j.parentId].title)}</small>` : ''}</td>
        <td>${esc(cat(j.category).label)}</td>
        <td>${t ? t.toLocaleString('en-IN') : '—'}<br><small>${(j.posts || []).length} post type(s)</small></td>
        <td>${fmt(j.lastDate)}</td>
        <td>${s.html}</td>
        <td><div class="row-actions">
          <button class="btn sm" data-act="edit" data-id="${j.id}">Edit</button>
          ${((j.category === 'job' || j.category === 'admission') && isExpired(j)) ? `<select class="spawn" data-id="${j.id}" title="Create a linked update from this vacancy"><option value="">＋ Add update…</option><option value="admit">🎫 Admit Card</option><option value="result">🏆 Result</option><option value="answer">🗝️ Answer Key</option><option value="syllabus">📘 Syllabus</option></select>` : ''}
          <button class="btn ghost sm" data-act="dup" data-id="${j.id}">Duplicate</button>
          ${j.status === 'draft' ? `<button class="btn good sm" data-act="publish" data-id="${j.id}">Publish</button>` : ''}
          ${!j.archived && !isExpired(j) ? `<button class="btn ghost sm" data-act="archive" data-id="${j.id}">Move to Old</button>` : ''}
          ${j.archived ? `<button class="btn ghost sm" data-act="unarchive" data-id="${j.id}">Restore</button>` : ''}
          <button class="btn danger sm" data-act="del" data-id="${j.id}">Delete</button>
        </div></td></tr>`;
    }).join('') : '<tr><td colspan="6" class="empty">No entries match.</td></tr>';
  }
  // 'input' only: a second 'change' event on blur would redraw the table between mousedown and mouseup and swallow the click
  ['#a-search', '#a-cat', '#a-status'].forEach(s => $(s).addEventListener('input', renderTable));

  $('#a-body').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const all = loadAll(), j = all.find(x => x.id === b.dataset.id); if (!j) return;
    const act = b.dataset.act;
    if (act === 'edit') return openForm(j);
    if (act === 'dup') { const c = JSON.parse(JSON.stringify(j)); c.id = uid(); c.title += ' (Copy)'; c.status = 'draft'; c.archived = false; c.createdAt = c.updatedAt = Date.now(); all.push(c); saveAll(all); toast('Duplicated as draft'); }
    if (act === 'publish') { j.status = 'published'; j.updatedAt = Date.now(); saveAll(all); toast('Published'); }
    if (act === 'archive') { j.archived = true; j.updatedAt = Date.now(); saveAll(all); toast('Moved to Old Jobs'); }
    if (act === 'unarchive') {
      j.archived = false; j.updatedAt = Date.now(); saveAll(all);
      toast(j.lastDate && j.lastDate < today() ? 'Restored, but last date has passed – extend it to show as live' : 'Restored to live');
    }
    if (act === 'del') { if (!confirm('Delete this entry permanently?\n\n' + j.title)) return; saveAll(all.filter(x => x.id !== j.id)); toast('Deleted'); }
    renderTable();
  });

  /* ---------- form ---------- */
  const dlg = $('#job-dialog'), form = $('#job-form');
  let editingId = null, editingParent = '', origType = '';
  const FIELDS = ['title', 'org', 'state', 'salary', 'startDate', 'lastDate', 'description', 'howto', 'selection', 'applyLink', 'notifLink', 'notifLinkHi', 'officialSite',
    'ageAsOn', 'ageNote', 'admitDate', 'examDate', 'slipLink', 'stage', 'resultDate', 'cutoffLink', 'keyType', 'objStart', 'examName', 'pattern', 'courseLevel', 'session'];
  const el = n => form.elements[n];
  const curType = () => TYPES[el('category').value] || TYPES.job;
  // value of a field, or '' when its section is hidden for the chosen type
  const val = n => { const e = el(n); if (!e) return ''; const s = e.closest('[data-sec]'); return s && s.hidden ? '' : e.value.trim(); };

  function applyType(t) {
    if (!TYPES[t]) t = 'job';
    const T = TYPES[t];
    el('category').value = t;
    document.querySelectorAll('#type-pick button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    document.querySelectorAll('#job-form [data-sec]').forEach(x => { x.hidden = !T.show.includes(x.dataset.sec); });
    $('#lbl-last').textContent = T.lastLabel;
    $('#hint-last').textContent = T.lastHint;
    $('#lbl-apply').textContent = T.applyLabel + ' link';
    $('#lbl-how').textContent = T.howTitle;
    $('#posts-title').textContent = T.postsTitle || 'Posts & Eligibility';
    $('#type-hint').textContent = T.hint;
    document.querySelectorAll('#posts-wrap [data-lbl=name]').forEach(l => { l.textContent = T.rowName || 'Post name'; });
    // changing the type of an existing entry creates a NEW entry; the original is kept
    const changed = !!(editingId && origType && t !== origType), cn = $('#type-change-note');
    cn.hidden = !changed;
    if (changed) {
      cn.textContent = `Type changed from "${cat(origType).label}" to "${cat(t).label}" – this will be saved as a NEW entry linked to the original. The original stays unchanged.`;
      if (el('lastDate').value && el('lastDate').value < today()) el('lastDate').value = ''; // old deadline must not carry over
    }
  }
  $('#type-pick').addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (b) applyType(b.dataset.t); });
  $('#fee-fill').onclick = () => {
    const v = $('#fee-all').value.trim(); if (!v) return;
    document.querySelectorAll('#fee-grid [data-fee]').forEach(i => { if (!i.value.trim()) i.value = v; });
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
    d.querySelector('.rm').onclick = () => { d.remove(); sumHint(); };
    d.addEventListener('input', e => {
      if (e.target.dataset.v) { // keep total in sync with the split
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
    const rows = [...document.querySelectorAll('#posts-wrap .post-row')];
    const t = rows.reduce((s, r) => s + (Number(r.querySelector('[data-k=vacancies]').value) || 0), 0);
    $('#total-hint').textContent = `${rows.length} post type(s) · total vacancies: ${t.toLocaleString('en-IN')}`;
  }

  function openForm(j, presetType, seed) {
    editingId = j ? j.id : null;
    origType = j ? j.category : '';
    form.reset();
    $('#dlg-title').textContent = j ? 'Edit Entry' : 'New Entry';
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
    document.querySelectorAll('#fee-grid [data-fee]').forEach(i => { i.value = f[i.dataset.fee] ?? ''; });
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
    dlg.showModal();
  }

  $('#btn-new').onclick = () => openForm(null);
  // "＋ Add update…" menu on a job row -> new Admit Card / Result / Answer Key / Syllabus prefilled from that job
  $('#a-body').addEventListener('change', e => {
    const s = e.target.closest('select.spawn'); if (!s || !s.value) return;
    const t = s.value; s.value = '';
    const p = loadAll().find(x => x.id === s.dataset.id); if (!p) return;
    const base = p.title.split(/\s[–-]\s/)[0].trim();
    const suffix = { admit: 'Admit Card', result: 'Result', answer: 'Answer Key', syllabus: 'Syllabus & Exam Pattern' }[t];
    const exam = (p.dates || []).find(d => /exam/i.test(d.label));
    openForm(null, t, { parentId: p.id, title: `${base} – ${suffix}`, org: p.org, state: p.state, officialSite: p.officialSite || '', notifLink: p.notifLink || '', notifLinkHi: p.notifLinkHi || '', examDate: exam ? exam.date : '', examName: base });
  });
  $('#add-post').onclick = () => { $('#posts-wrap').appendChild(postRow()); sumHint(); };
  $('#add-date').onclick = () => $('#dates-wrap').appendChild(dateRow());
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

  form.addEventListener('submit', e => {
    e.preventDefault();
    const t = el('category').value, T = curType();

    let posts = [];
    if (T.show.includes('posts')) {
      for (const r of document.querySelectorAll('#posts-wrap .post-row')) {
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
    const dates = [...document.querySelectorAll('#dates-wrap .date-row')].map(r => ({ label: r.querySelector('[data-k=label]').value.trim(), date: r.querySelector('[data-k=date]').value })).filter(d => d.label && d.date);

    if (val('startDate') && val('lastDate') && val('lastDate') < val('startDate')) { alert('Last date cannot be before the start date.'); return; }
    if (t === 'job' && !posts.length && !confirm('No posts added for this job. Save anyway?')) return;

    let fees = {}, fee = '';
    if (T.show.includes('fee')) {
      document.querySelectorAll('#fee-grid [data-fee]').forEach(i => { const x = i.value.trim(); if (x !== '') fees[i.dataset.fee] = x; });
      if (Object.keys(fees).length) { fees.mode = el('fee_mode').value.trim(); fees.note = el('fee_note').value.trim(); fee = feeSummary(fees); }
      else { fee = el('fee_text').value.trim(); }
    }

    const data = { category: t, parentId: editingParent, fee, fees, posts, dates, status: el('status').value, featured: el('featured').checked, archived: el('archived').checked };
    FIELDS.forEach(k => { data[k] = val(k); });
    data.state = data.state || 'All India';
    if (!data.title || !data.org) { alert('Title and organisation are required.'); return; }

    const all = loadAll();
    const asCopy = !!(editingId && origType && t !== origType); // type changed -> keep original, save a new entry
    if (editingId && !asCopy) {
      const i = all.findIndex(x => x.id === editingId);
      all[i] = { ...all[i], ...data, updatedAt: Date.now() };
    } else {
      all.push({ id: uid(), createdAt: Date.now(), updatedAt: Date.now(), ...data, ...(asCopy ? { parentId: editingId, archived: false, featured: false } : {}) });
    }
    saveAll(all); dlg.close(); renderTable();
    toast(asCopy ? `Saved as a new ${cat(t).label} entry – original kept` : editingId ? 'Updated' : 'Added');
  });

  /* ---------- settings ---------- */
  const sdlg = $('#set-dialog');
  $('#btn-settings').onclick = async () => { $('#s-user').value = (await getAuth()).user; $('#s-pass').value = ''; sdlg.showModal(); };
  $('#s-save-auth').onclick = async () => {
    const u = $('#s-user').value.trim(), p = $('#s-pass').value;
    if (!u || p.length < 8) { alert('Enter a username and a password of at least 8 characters.'); return; }
    localStorage.setItem(AUTH_KEY, JSON.stringify({ user: u, pass: await hash(p) })); toast('Login updated'); sdlg.close();
  };
  $('#s-export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(loadAll(), null, 2)], { type: 'application/json' }));
    a.download = `careergroup-backup-${today()}.json`; a.click(); URL.revokeObjectURL(a.href);
  };
  $('#s-import').onchange = e => {
    const file = e.target.files[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result);
        if (!Array.isArray(d) || d.some(x => !x.id || !x.title)) throw new Error('bad');
        if (!confirm(`Replace current data with ${d.length} imported entries?`)) return;
        saveAll(d); renderTable(); sdlg.close(); toast('Backup imported');
      } catch (err) { alert('Invalid backup file.'); }
    };
    r.readAsText(file); e.target.value = '';
  };
  $('#s-purge').onclick = () => {
    const n = Number($('#s-days').value) || 90, limit = addDays(-n), all = loadAll();
    const keep = all.filter(j => !(j.lastDate && j.lastDate < limit));
    const removed = all.length - keep.length;
    if (!removed) return alert(`No posts expired more than ${n} days ago.`);
    if (confirm(`Permanently delete ${removed} expired post(s)?`)) { saveAll(keep); renderTable(); toast(removed + ' deleted'); }
  };
  $('#s-reset').onclick = () => { if (confirm('Replace ALL data with the default Career Group 2.0 listings? Your own entries will be lost – export a backup first.')) { saveAll(JP.seed()); renderTable(); sdlg.close(); toast('Default listings restored'); } };

  /* ---------- boot ---------- */
  if (loggedIn()) showApp();
})();
