/* The section pages: each fills its own page from what the user saved. */
(async () => {
  'use strict';
  const { esc, call, date } = window.Sihha, $ = id => document.getElementById(id), page = document.body.dataset.page;
  const all = s => [...document.querySelectorAll(s)];
  if (page === 'settings') { all('[data-do]').forEach(b => b.addEventListener('click', () => call(b.dataset.do))); return; }
  const book = await call('book');
  const stat = (k, v, s) => `<div class="stat"><span>${k}</span><strong>${v}</strong><small>${s}</small></div>`;
  const has = (o, q) => !q || Object.values(o).join(' ').toLowerCase().includes(q);
  const choose = (group, then) => group.addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; group.querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x === b)); then(b.dataset.v); });
  const none = (list, shown, word) => { const e = $('empty'); e.textContent = !list.length ? `لم تضف ${word} بعد.` : shown.length ? '' : 'لا شيء مطابق للتصفية الحالية.'; e.style.display = e.textContent ? 'block' : 'none'; e.hidden = !e.textContent; };
  const query = () => $('search').value.trim().toLowerCase();

  if (page === 'results') {
    const list = book.results, tone = { 'مرتفع': 'high', 'منخفض': 'low', 'طبيعي': 'normal' }, n = s => list.filter(r => r.status === s).length;
    const dates = [...new Set(list.map(r => r.date))].sort().reverse(), cats = {}; list.forEach(r => { cats[r.category] = (cats[r.category] || 0) + 1; });
    const st = { status: 'all', date: 'all' }, odd = list.filter(r => r.status !== 'طبيعي');
    $('stats').innerHTML = stat('إجمالي النتائج', list.length, `عدد تواريخ الفحص ${dates.length}`) + stat('طبيعي', n('طبيعي'), 'ضمن المدى المرجعي المسجل') + stat('مرتفع', n('مرتفع'), 'أعلى من المدى المرجعي') + stat('منخفض', n('منخفض'), 'أقل من المدى المرجعي');
    $('odd').hidden = !odd.length; $('odd-date').textContent = dates[0] ? 'آخر تاريخ نتائج: ' + dates[0] : '';
    $('focus').innerHTML = odd.map(r => `<article class="alert-card ${tone[r.status]}"><span class="pill ${tone[r.status]}">${esc(r.status)}</span><h3>${esc(r.name)}</h3><p class="english">${esc(r.english)}</p><div><strong>${esc(r.value)} ${esc(r.unit)}</strong><small>المرجع: ${esc(r.ref)}</small></div></article>`).join('');
    $('category').innerHTML = '<option value="all">كل التصنيفات</option>' + Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, k]) => `<option value="${esc(c)}">${esc(c)} (${k})</option>`).join('');
    $('dates').innerHTML = '<button class="chip active" data-v="all">كل التواريخ</button>' + dates.map(d => `<button class="chip" data-v="${d}">${d}</button>`).join('');
    const draw = () => {
      const shown = list.filter(r => (st.status === 'all' || r.status === st.status) && (st.date === 'all' || r.date === st.date) && ($('category').value === 'all' || r.category === $('category').value) && has(r, query()));
      $('rows').innerHTML = shown.map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.category)}</td><td><strong>${esc(r.name)}</strong><div class="english sub">${esc(r.english)}</div></td><td class="english value">${esc(r.value)} ${esc(r.unit)}</td><td>${esc(r.ref)}</td><td><span class="pill ${tone[r.status]}">${esc(r.status)}</span></td></tr>`).join('');
      $('count').textContent = `المعروض الآن: ${shown.length} من ${list.length}`; none(list, shown, 'نتائج');
    };
    all('.chips').forEach(g => choose(g, v => { st[g.dataset.by] = v; draw(); })); $('search').addEventListener('input', draw); $('category').addEventListener('change', draw); draw();
  }

  if (page === 'upcoming') {
    const list = book.upcoming, n = f => list.filter(f).length; let by = 'all';
    $('stats').innerHTML = stat('إجمالي المخطط', list.length, 'فحوصات ومتابعات') + stat('فحوصات مخبرية', n(u => u.service === 'lab'), 'سحب أو عينة') + stat('مستشفى / متخصص', n(u => u.service === 'hospital'), 'تصوير أو اختبار') + stat('أساسي', n(u => u.priority === 'أساسي'), `و${n(u => u.priority !== 'أساسي')} إضافي مهم`);
    const kind = { lab: ['L', 'مخبري'], hospital: ['H', 'مستشفى'] };
    const draw = () => {
      const shown = list.filter(u => (by === 'all' || u.service === by || u.priority === by) && has(u, query())), groups = [...new Set(shown.map(u => u.group))];
      $('rows').innerHTML = groups.map(g => `<tr class="group-row"><td colspan="7">${esc(g)}</td></tr>` + shown.filter(u => u.group === g).map(u => `<tr><td><span class="pill ${u.priority === 'أساسي' ? 'basic' : 'extra'}">${esc(u.priority)}</span></td><td><span class="pill ${u.service}"><span class="mark ${u.service}">${kind[u.service][0]}</span>${kind[u.service][1]}</span></td><td><strong>${esc(u.name)}</strong></td><td class="english">${esc(u.english)}</td><td>${esc(u.preparation)}</td><td>${esc(u.reason)}</td><td>${esc(u.note)}</td></tr>`).join('')).join('');
      $('count').textContent = `المعروض الآن: ${shown.length} من ${list.length}`; none(list, shown, 'فحوصات قادمة');
    };
    choose(all('.chips')[0], v => { by = v; draw(); }); $('search').addEventListener('input', draw); draw();
  }

  if (page === 'supplements') {
    const list = book.supplements.map((s, i) => ({ ...s, i })), groups = [...new Set(list.map(s => s.group))], n = s => list.filter(x => x.status === s).length; let by = 'all', way = 1;
    $('totals').innerHTML = [['الإجمالي', list.length], ['نشط', n('نشط')], ['مؤقت', n('مؤقت')], ['متوقف', n('متوقف')]].map(([k, v]) => `<span class="count-chip">${k} ${v}</span>`).join('');
    $('group').innerHTML = '<option value="all">كل المجموعات</option>' + groups.map(g => `<option>${esc(g)}</option>`).join('');
    const name = (a, b) => a.name.localeCompare(b.name, 'ar', { numeric: true, sensitivity: 'base' });
    const order = { original: (a, b) => a.i - b.i, name, group: (a, b) => groups.indexOf(a.group) - groups.indexOf(b.group), orders: (a, b) => a.orders - b.orders };
    const draw = () => {
      const shown = list.filter(s => (by === 'all' || s.status === by) && ($('group').value === 'all' || s.group === $('group').value) && (!query() || s.name.toLowerCase().includes(query()))).sort((a, b) => order[$('sort').value](a, b) * way || name(a, b));
      const cls = { 'نشط': 'active', 'مؤقت': 'course' };
      $('rows').innerHTML = shown.map(s => `<tr class="status-${cls[s.status] || 'stopped'}"><td>${esc(s.name)}</td><td><span class="group-pill">${esc(s.group)}</span></td><td><span class="status-pill">${esc(s.status)}</span></td><td>${esc(s.orders)}</td><td>${esc(s.benefits)}</td><td>${esc(s.uses)}</td><td class="note-cell">${esc(s.note)}</td><td class="decision-cell">${esc(s.decision)}</td></tr>`).join('');
      none(list, shown, 'مكملات');
    };
    choose(all('[data-by]')[0], v => { by = v; draw(); }); ['search', 'group', 'sort'].forEach(i => $(i).addEventListener('input', draw));
    $('direction').addEventListener('click', e => { way *= -1; e.target.textContent = way < 0 ? 'عكسي ↓' : 'تصاعدي ↑'; e.target.setAttribute('aria-pressed', String(way < 0)); draw(); }); draw();
  }

  if (page === 'protocol') {
    const line = (c, v) => (v ? `<p class="${c}">${esc(v)}</p>` : ''), p = book.protocol;
    const card = c => `<article class="card ${esc(c.tone)}"><span class="badge">${esc(c.badge)}</span><h3>${esc(c.title)}</h3>${line('decision', c.decision)}${line('detail', c.detail)}${line('reason', c.reason)}</article>`;
    const fill = (id, list, draw) => { $(id).innerHTML = list.map(draw).join('') || '<p class="detail">لم تكتب شيئًا هنا بعد.</p>'; };
    fill('food', p.food, card); fill('follow', p.follow, card);
    fill('schedule', p.schedule, r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`);
    all('.tab').forEach(b => b.addEventListener('click', () => { all('.tab,.panel').forEach(x => x.classList.remove('active')); b.classList.add('active'); $(b.dataset.tab).classList.add('active'); }));
  }

  if (page === 'profile') {
    const p = book.profile, card = c => `<article class="card ${esc(c.tone)}"><span class="card-icon">${esc(c.icon)}</span><div><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p></div></article>`;
    const fill = (id, list, draw) => { $(id).innerHTML = list.map(draw).join('') || '<p>لم تكتب شيئًا هنا بعد.</p>'; };
    fill('metrics', p.metrics, m => `<div class="metric"><span class="metric-icon">${esc(m.icon)}</span><div><span>${esc(m.name)}</span><strong>${esc(m.value)}</strong></div></div>`);
    fill('now', p.now, card); fill('past', p.past, card); fill('actions', p.actions, a => `<div class="action"><strong>${esc(a.title)}</strong><p>${esc(a.text)}</p></div>`);
  }

  if (page === 'labs') {
    const safe = u => (/^https?:\/\//i.test(u) ? u : 'https://' + u);
    $('count').textContent = 'العدد ' + book.labs.length;
    $('rows').innerHTML = book.labs.map(l => `<a class="card" href="${esc(safe(l.link))}" target="_blank" rel="noopener"><span class="icon letter">${esc(l.name.slice(0, 1))}</span><span class="text"><h3>${esc(l.name)}</h3><p>${esc(l.about)}</p></span><span class="arrow">↗</span></a>`).join('');
    none(book.labs, book.labs, 'جهات');
  }
})();
