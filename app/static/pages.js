/* The section pages: each fills its own page from what the user saved. */
(async () => {
  'use strict';
  const { esc, call, date, T, AR, now, look, say, ask } = window.Sihha, $ = id => document.getElementById(id), page = document.body.dataset.page;
  const all = s => [...document.querySelectorAll(s)], book = await call('book');

  if (page === 'settings') {
    const value = { lang: now.lang, look: now.look, auto: now.autostart ? 'on' : '' };
    const show = () => all('.seg').forEach(s => s.querySelectorAll('button').forEach(b => { const on = b.dataset.v === value[s.dataset.set]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }));
    const set = { async lang(v) { await call('set_lang', v); location.reload(); }, look: v => look(v, true), async auto(v) { value.auto = await call('set_autostart', !!v) ? 'on' : ''; show(); } };
    all('.seg').forEach(s => s.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; value[s.dataset.set] = b.dataset.v; show(); set[s.dataset.set](b.dataset.v); }));
    show(); $('version').textContent = now.version; $('pin').value = book.pin;
    $('pin').addEventListener('change', e => { book.pin = e.target.value.trim(); call('save_book', book); });
    const goals = all('[data-goal]'); goals.forEach(i => { i.value = now.goals[i.dataset.goal]; });
    goals.forEach(i => i.addEventListener('change', async () => { now.goals = await call('set_goals', Object.fromEntries(goals.map(g => [g.dataset.goal, +g.value]))); goals.forEach(g => { g.value = now.goals[g.dataset.goal]; }); }));
    const act = {
      async backup() { const r = await call('backup'); if (r != null) say(r ? T('The backup is saved.', 'حُفظت النسخة.') : T('The backup could not be written there. Choose another place.', 'تعذّرت كتابة النسخة هناك. اختر مكانًا آخر.'), !r); },
      async restore() {
        if ((book.results.length || book.supplements.length || now.goals) && !await ask(T('A backup takes the place of everything here. Go on?', 'النسخة تحل محل كل ما هنا. هل تتابع؟'), T('Choose the backup', 'اختر النسخة'))) return;
        const r = await call('restore'); if (r) location.href = 'index.html'; else if (r === false) say(T('This is not a backup of Sihha. Nothing was changed.', 'هذا ليس نسخة احتياطية من صحة. لم يتغير شيء.'), true);
      },
      async wipe() { if (await ask(T('Delete every result, note and reading on this computer? This cannot be undone.', 'تحذف كل النتائج والملاحظات والقراءات من هذا الجهاز؟ لا يمكن التراجع.'), T('Delete all', 'احذف الكل'))) { await call('wipe'); location.href = 'index.html'; } },
      support: () => call('support', now.lang), open_folder: () => call('open_folder')
    };
    all('[data-do]').forEach(b => b.addEventListener('click', () => act[b.dataset.do]()));
    return;
  }

  const stat = (k, v, s) => `<div class="stat"><span>${k}</span><strong>${v}</strong><small>${s}</small></div>`;
  const has = (o, q) => !q || Object.values(o).join(' ').toLowerCase().includes(q);
  const choose = (group, then) => group.addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; group.querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x === b)); then(b.dataset.v); });
  const none = (list, shown, text) => {
    $('empty').textContent = !list.length ? text : shown.length ? '' : T('Nothing matches what you chose.', 'لا شيء مطابق للتصفية الحالية.');
    if ($('table')) $('table').hidden = !shown.length;
  };
  const query = () => $('search').value.trim().toLowerCase();
  const edit = (name, at) => `data-edit="${name}:${at}" tabindex="0" title="${T('Press to change it', 'اضغط للتعديل')}"`;
  const count = (shown, list) => { $('count').textContent = list.length ? T(`Showing ${shown.length} of ${list.length}`, `المعروض الآن: ${shown.length} من ${list.length}`) : ''; };
  const numbered = list => list.map((x, at) => ({ ...x, at }));
  let tab = 'food';

  if (page === 'results') {
    const list = numbered(book.results).sort((a, b) => b.date.localeCompare(a.date)), NAME = { high: T('High', 'مرتفع'), low: T('Low', 'منخفض'), normal: T('Normal', 'طبيعي') }, n = s => list.filter(r => r.status === s).length;
    const dates = [...new Set(list.map(r => r.date))], cats = {}; list.forEach(r => { if (r.category) cats[r.category] = (cats[r.category] || 0) + 1; });
    const st = { status: 'all', date: 'all' }, odd = list.filter(r => r.status !== 'normal' && r.date === list.find(x => x.name === r.name).date);
    $('stats').innerHTML = stat(T('All results', 'إجمالي النتائج'), list.length, T(`on ${dates.length} dates`, `عدد تواريخ الفحص ${dates.length}`)) + stat(NAME.normal, n('normal'), T('within the reference', 'ضمن المدى المرجعي المسجل')) + stat(NAME.high, n('high'), T('above the reference', 'أعلى من المدى المرجعي')) + stat(NAME.low, n('low'), T('below the reference', 'أقل من المدى المرجعي'));
    $('odd').hidden = !odd.length; $('odd-date').textContent = dates[0] ? T('Latest results: ', 'آخر تاريخ نتائج: ') + date(dates[0]) : '';
    $('focus').innerHTML = odd.map(r => `<article class="alert-card ${esc(r.status)}" ${edit('results', r.at)}><span class="pill ${esc(r.status)}">${NAME[r.status] || ''}</span><h3>${esc(r.name)}</h3><p class="english">${esc(r.english)}</p><div><strong>${esc(r.value)} ${esc(r.unit)}</strong><small>${T('Reference', 'المرجع')}: ${esc(r.ref || '—')}</small></div></article>`).join('');
    $('category').innerHTML = `<option value="all">${T('All categories', 'كل التصنيفات')}</option>` + Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, k]) => `<option value="${esc(c)}">${esc(c)} (${k})</option>`).join('');
    $('dates').innerHTML = `<button class="chip active" data-v="all">${T('All dates', 'كل التواريخ')}</button>` + dates.map(d => `<button class="chip" data-v="${esc(d)}">${date(d)}</button>`).join('');
    const draw = () => {
      const shown = list.filter(r => (st.status === 'all' || r.status === st.status) && (st.date === 'all' || r.date === st.date) && ($('category').value === 'all' || r.category === $('category').value) && has(r, query()));
      $('rows').innerHTML = shown.map(r => `<tr ${edit('results', r.at)}><td>${date(r.date)}</td><td>${esc(r.category)}</td><td><strong>${esc(r.name)}</strong><div class="english sub">${esc(r.english)}</div></td><td class="english value">${esc(r.value)} ${esc(r.unit)}</td><td><span dir="ltr">${esc(r.ref)}</span></td><td><span class="pill ${esc(r.status)}">${NAME[r.status] || ''}</span></td></tr>`).join('');
      count(shown, list); none(list, shown, T('No results yet. Press «+ Add» and copy the first one from your report.', 'لم تضف نتائج بعد. اضغط «+ أضف» وانقل أول نتيجة من تقريرك.'));
    };
    all('.chips').forEach(g => choose(g, v => { st[g.dataset.by] = v; draw(); })); $('search').addEventListener('input', draw); $('category').addEventListener('change', draw); draw();
  }

  if (page === 'upcoming') {
    const list = numbered(book.upcoming), n = f => list.filter(f).length; let by = 'all';
    $('stats').innerHTML = stat(T('Planned', 'إجمالي المخطط'), list.length, T('tests and visits', 'فحوصات ومتابعات')) + stat(T('Laboratory', 'فحوصات مخبرية'), n(u => u.service === 'lab'), T('blood or sample', 'سحب أو عينة')) + stat(T('Hospital', 'مستشفى / متخصص'), n(u => u.service === 'hospital'), T('imaging or specialist', 'تصوير أو اختبار')) + stat(T('Essential', 'أساسي'), n(u => u.priority === 'basic'), T(`and ${n(u => u.priority !== 'basic')} useful`, `و${n(u => u.priority !== 'basic')} إضافي مهم`));
    const kind = { lab: ['L', T('Laboratory', 'مخبري')], hospital: ['H', T('Hospital', 'مستشفى')] }, where = u => (u.service === 'hospital' ? 'hospital' : 'lab');
    const draw = () => {
      const shown = list.filter(u => (by === 'all' || u.service === by || u.priority === by) && has(u, query())), groups = [...new Set(shown.map(u => u.group))];
      $('rows').innerHTML = groups.map(g => (g ? `<tr class="group-row"><td colspan="7">${esc(g)}</td></tr>` : '') + shown.filter(u => u.group === g).map(u => `<tr ${edit('upcoming', u.at)}><td><span class="pill ${u.priority === 'basic' ? 'basic' : 'extra'}">${u.priority === 'basic' ? T('Essential', 'أساسي') : T('Useful', 'إضافي مهم')}</span></td><td><span class="pill ${where(u)}"><span class="mark ${where(u)}">${kind[where(u)][0]}</span>${kind[where(u)][1]}</span></td><td><strong>${esc(u.name)}</strong></td><td class="english">${esc(u.english)}</td><td>${esc(u.preparation)}</td><td>${esc(u.reason)}</td><td>${esc(u.note)}</td></tr>`).join('')).join('');
      count(shown, list); none(list, shown, T('Nothing planned yet. Press «+ Add» for the next test or visit.', 'لا فحوصات مخططة بعد. اضغط «+ أضف» للفحص أو الزيارة القادمة.'));
    };
    choose(all('.chips')[0], v => { by = v; draw(); }); $('search').addEventListener('input', draw); draw();
  }

  if (page === 'supplements') {
    const list = numbered(book.supplements), NAME = { active: T('Active', 'نشط'), course: T('For a time', 'مؤقت'), stopped: T('Stopped', 'متوقف') }, groups = [...new Set(list.map(s => s.group))], n = s => list.filter(x => x.status === s).length; let by = 'all', way = 1;
    $('totals').innerHTML = [[T('All', 'الإجمالي'), list.length], ...Object.entries(NAME).map(([k, v]) => [v, n(k)])].map(([k, v]) => `<span class="count-chip">${k} ${v}</span>`).join('');
    $('group').innerHTML = `<option value="all">${T('All groups', 'كل المجموعات')}</option>` + groups.filter(Boolean).map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
    const name = (a, b) => a.name.localeCompare(b.name, AR ? 'ar' : 'en', { numeric: true, sensitivity: 'base' });
    const order = { original: (a, b) => a.at - b.at, name, group: (a, b) => groups.indexOf(a.group) - groups.indexOf(b.group), orders: (a, b) => a.orders - b.orders };
    const draw = () => {
      const shown = list.filter(s => (by === 'all' || s.status === by) && ($('group').value === 'all' || s.group === $('group').value) && (!query() || s.name.toLowerCase().includes(query()))).sort((a, b) => order[$('sort').value](a, b) * way || name(a, b));
      $('direction').textContent = way < 0 ? T('Down ↓', 'عكسي ↓') : T('Up ↑', 'تصاعدي ↑'); $('direction').setAttribute('aria-pressed', String(way < 0));
      $('rows').innerHTML = shown.map(s => `<tr class="status-${esc(s.status)}" ${edit('supplements', s.at)}><td>${esc(s.name)}</td><td>${s.group ? `<span class="group-pill">${esc(s.group)}</span>` : ''}</td><td><span class="status-pill">${NAME[s.status] || ''}</span></td><td>${esc(s.orders)}</td><td>${esc(s.benefits)}</td><td>${esc(s.uses)}</td><td class="note-cell">${esc(s.note)}</td><td class="decision-cell">${esc(s.decision)}</td></tr>`).join('');
      none(list, shown, T('No supplements yet. Press «+ Add» for the first one.', 'لم تضف مكملات بعد. اضغط «+ أضف» لأولها.'));
    };
    choose(all('[data-by]')[0], v => { by = v; draw(); }); ['search', 'group', 'sort'].forEach(i => $(i).addEventListener('input', draw));
    $('direction').addEventListener('click', () => { way *= -1; draw(); }); draw();
  }

  const fill = (id, list, draw, text) => { $(id).innerHTML = list.map(draw).join('') || `<p class="nothing">${text}</p>`; };
  const nothing = T('Nothing here yet. Press «+ Add».', 'لا شيء هنا بعد. اضغط «+ أضف».');
  if (page === 'protocol') {
    const line = (c, v) => (v ? `<p class="${c}">${esc(v)}</p>` : ''), p = book.protocol;
    const card = name => (c, i) => `<article class="card ${esc(c.tone)}" ${edit(name, i)}>${c.badge ? `<span class="badge">${esc(c.badge)}</span>` : ''}<h3>${esc(c.title)}</h3>${line('decision', c.decision)}${line('detail', c.detail)}${line('reason', c.reason)}</article>`;
    fill('food', p.food, card('food'), nothing); fill('follow', p.follow, card('follow'), nothing);
    fill('schedule', p.schedule, (r, i) => `<tr ${edit('schedule', i)}><td>${esc(r.when)}</td><td>${esc(r.what)}</td><td>${esc(r.note)}</td></tr>`, nothing);
    const show = name => { all('.tab').forEach(x => x.classList.toggle('active', x.dataset.tab === name)); all('.panel').forEach(x => x.classList.toggle('active', x.id === name)); tab = name === 'supp' ? 'schedule' : name; sessionStorage.setItem('tab', name); };
    all('.tab').forEach(b => b.addEventListener('click', () => show(b.dataset.tab))); show(sessionStorage.getItem('tab') || 'food');
  }

  if (page === 'profile') {
    const p = book.profile, card = name => (c, i) => `<article class="card ${esc(c.tone)}" ${edit(name, i)}><span class="card-icon">${esc(c.icon)}</span><div><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p></div></article>`;
    fill('metrics', p.metrics, (m, i) => `<div class="metric" ${edit('metrics', i)}><span class="metric-icon">${esc(m.icon)}</span><div><span>${esc(m.name)}</span><strong>${esc(m.value)}</strong></div></div>`, T('Your measurements, blood group, allergies: press «+ Add».', 'قياساتك وفصيلة دمك وحساسيتك: اضغط «+ أضف».'));
    fill('now', p.now, card('now'), nothing); fill('past', p.past, card('past'), nothing); fill('actions', p.actions, (a, i) => `<div class="action" ${edit('actions', i)}><strong>${esc(a.title)}</strong><p>${esc(a.text)}</p></div>`, nothing);
  }

  if (page === 'labs') {
    const safe = u => (/^https?:\/\//i.test(u) ? u : 'https://' + u), list = book.labs;
    $('count').textContent = list.length ? T(`${list.length} saved`, 'العدد ' + list.length) : '';
    $('rows').innerHTML = list.map((l, i) => `<a class="card" data-edit="labs:${i}"${l.link ? ` href="${esc(safe(l.link))}" target="_blank" rel="noopener"` : ''}><span class="icon letter">${esc([...l.name][0] || '')}</span><span class="text"><h3>${esc(l.name)}</h3><p>${esc(l.about)}</p></span><button type="button" class="edit" aria-label="${T('Change', 'تعديل')}">✎</button>${l.link ? '<span class="arrow">↗</span>' : ''}</a>`).join('');
    none(list, list, T('No places yet. Press «+ Add» for your laboratory or clinic.', 'لم تضف جهات بعد. اضغط «+ أضف» لمختبرك أو عيادتك.'));
  }
  window.SihhaForms.wire(book, () => tab);
})();
