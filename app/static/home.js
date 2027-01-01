/* The home page: the numbers at the top, the quick look, the week, and the Apple Health file. */
(() => {
  'use strict';
  const { esc, call, date, T, AR, now, say, tone } = window.Sihha;
  const $ = id => document.getElementById(id);
  const light = document.documentElement.classList.contains('light');      // gold and blue come out of the light look too pale
  const G = '#639922', Y = light ? '#8f6000' : '#F2C94C', R = '#E24B4A', NONE = '#5f726d', BLUE = light ? '#4a82bd' : '#85B7EB';

  const weekRing = (label, value, unit, fraction, color, note) => {
      const L = 2 * Math.PI * 15, f = Number.isFinite(fraction) && fraction > 0 ? Math.min(1, fraction) : 0;
      const shown = value == null ? '—' : value;
      return `<article class="week-tile" title="${esc(label + ': ' + shown + ' ' + unit + ' · ' + note)}">
          <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" fill="none" stroke="${tone('rgba(255,255,255,.08)')}" stroke-width="3"/>${f ? `<circle cx="18" cy="18" r="15" fill="none" stroke="${tone(color)}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${f * L} ${L}" transform="rotate(-90 18 18)"/>` : ''}
          <text x="18" y="18.5" text-anchor="middle" font-size="7.6" font-weight="800" fill="${tone('#f1fbf8')}">${esc(shown)}</text><text x="18" y="25" text-anchor="middle" font-size="3.7" fill="${tone('#9fb3ad')}">${esc(unit)}</text></svg>
          <strong>${esc(label)}</strong><small>${esc(note)}</small></article>`;
  };
  const N = v => Math.round(v).toLocaleString('en');
  const TILES = [
    ['steps', T('Steps', 'الخطوات'), T('a day', 'خطوة يوميًا'), w => T('goal ', 'هدف ') + N(w.goals.steps), (v, w) => v >= w.goals.steps ? G : v >= w.goals.steps / 2 ? Y : R, (v, w) => v / w.goals.steps, N],
    ['sleep', T('Sleep', 'النوم'), T('hours', 'ساعة'), w => T(`goal ${w.goals.sleep} h`, `هدف ${w.goals.sleep} ساعات`), (v, w) => v >= w.goals.sleep ? G : v >= 5 ? Y : R, (v, w) => v / w.goals.sleep],
    ['rest', T('Resting heart', 'نبض الراحة'), T('bpm', 'نبضة'), () => T('ideal under 70', 'تحت 70 مثالي'), v => v < 70 ? G : v < 80 ? Y : R, () => 1, Math.round],
    ['energy', T('Active energy', 'الطاقة النشطة'), T('kcal a day', 'سعرة يوميًا'), () => T('from moving', 'من حركتك'), () => BLUE, () => 1, N],
    ['km', T('Workouts', 'التمارين'), T('km', 'كم'), w => T(`${w.workouts} · goal ${w.goals.km} km`, `${w.workouts} تمرين · هدف ${w.goals.km} كم`), (v, w) => v >= w.goals.km ? G : v ? Y : R, (v, w) => v ? v / w.goals.km : 1],
    ['sleepHr', T('Sleeping heart', 'نبض النوم'), T('bpm', 'نبضة'), () => T('ideal under 60', 'تحت 60 مثالي'), v => v < 60 ? G : v < 70 ? Y : R, () => 1, Math.round],
    ['temp', T('Wrist temperature', 'حرارة المعصم'), T('average', 'متوسط'), () => T('in sleep', 'أثناء النوم'), () => BLUE, () => 1, v => v + '°'],
    ['spo2', T('Oxygen', 'الأكسجين'), T('average', 'متوسط'), () => T('normal is 95 up', '95 فأكثر طبيعي'), v => v < 92 ? R : v < 95 ? Y : G, () => 1, v => Math.round(v) + '%'],
    // these two stand in for a reading the file does not have
    ['distance', T('Distance', 'المسافة'), T('km a day', 'كم يوميًا'), () => T('walking and running', 'مشي وجري'), () => BLUE, () => 1],
    ['floors', T('Floors', 'الطوابق'), T('a day', 'طابق يوميًا'), () => T('climbed', 'صعود'), () => BLUE, () => 1, Math.round]
  ];
  // last week against the 28 days before it, in one line
  function usual(u) {
    const names = { steps: T('steps', 'خطواتك'), sleep: T('sleep', 'نومك'), rest: T('resting heart', 'نبض راحتك') }, known = Object.keys(u), far = known.filter(k => u[k]);
    if (!known.length) return '';
    if (!far.length) return T('Close to your usual of the 28 days before', 'قريب من معتادك في آخر 28 يومًا');
    return T('Against the 28 days before: ', 'مقابل 28 يومًا قبله: ') + far.map(k => T(`${names[k]} ${u[k] > 0 ? 'up' : 'down'} ${Math.abs(u[k])}%`, `${names[k]} ${u[k] > 0 ? 'أعلى' : 'أقل'} ${Math.abs(u[k])}%`)).join(T(', ', '، '));
  }
  async function week() {
    const w = await call('week'), grid = $('week-grid');
    if (!w) { grid.innerHTML = `<p class="week-empty">${T('Your week shows here once you add Apple Health\'s file.', 'لا بيانات بعد. أضف ملف Apple Health لتظهر هنا.')}</p>`; $('week-range').textContent = $('week-usual').textContent = ''; return; }
    const day = iso => iso.split('-').slice(1).reverse().map(Number).join('/');
    $('week-range').textContent = AR ? `الأحد ${day(w.start)} إلى السبت ${day(w.end)}` : `${date(w.start)} to ${date(w.end)}`;
    const shown = TILES.slice(0, 8).map(t => t[0]), spare = TILES.slice(8).filter(t => w[t[0]] != null);
    grid.innerHTML = shown.map(k => TILES.find(t => t[0] === k)).map(t => (w[t[0]] == null && spare.length ? spare.shift() : t))
      .map(([k, label, unit, note, color, part, show]) => { const v = w[k]; return weekRing(label, v == null ? null : show ? show(v) : v, unit, v == null ? 0 : part(v, w), v == null ? NONE : color(v, w), note(w)); }).join('');
    $('week-usual').textContent = usual(w.usual);
  }

  const QUICK_ICONS = {
      labs: '<path d="M9 3h6"/><path d="M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/>',
      next: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16"/>',
      pills: '<path d="M4.5 12.5l8-8a4.95 4.95 0 1 1 7 7l-8 8a4.95 4.95 0 1 1-7-7z"/><path d="M8.5 8.5l7 7"/>',
      plan: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h6"/>',
      watch: '<rect x="6" y="6" width="12" height="12" rx="3"/><path d="M9 18v3h6v-3M9 6V3h6v3"/><path d="M12 10v2l1 1"/>'
  };
  const quickRow = (icon, color, title, text, side) => `<div class="quick-row" title="${esc(title + ': ' + text)}"><span class="quick-icon" style="color:${color};background:${color}22"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${QUICK_ICONS[icon]}</svg></span><span class="quick-text"><b>${esc(title)}</b><span>${esc(text)}</span></span><span class="quick-side">${esc(side || '')}</span></div>`;

  async function overview() {
    const b = await call('book'), s = await call('file'), latest = [...b.results].sort((x, y) => y.date.localeCompare(x.date)), odd = latest.filter((r, i) => r.status !== 'normal' && latest.findIndex(x => x.name === r.name) === i);
    const active = b.supplements.filter(x => x.status === 'active').length, worst = odd[0], next = b.upcoming[0], plan = b.protocol.food[0];
    Object.entries({ results: b.results.length, upcoming: b.upcoming.length, supplements: b.supplements.length, active, abnormal: odd.length }).forEach(([k, v]) => { $('stat-' + k).textContent = v; });
    $('pin').hidden = !b.pin; $('pin-text').textContent = b.pin || '';
    $('quick-list').innerHTML = [
      quickRow('labs', tone('#85B7EB'), T('Tests', 'الفحوصات'), latest.length ? T(`${latest.length} past, ${odd.length} outside normal`, `${latest.length} سابقة، منها ${odd.length} خارج الطبيعي`) + (worst ? ` · ${worst.name} ${worst.value} ${worst.unit}` : '') : T('none added yet', 'لم تضف فحوصات بعد'), latest[0] ? T('last ', 'آخرها ') + date(latest[0].date) : ''),
      quickRow('next', tone('#5DCAA5'), T('Coming tests', 'الفحوصات القادمة'), next ? T(`${b.upcoming.length} planned, first ${next.name}`, `${b.upcoming.length} مخططة، أولها ${next.name}`) : T('none planned', 'لا فحوصات مخططة'), next?.group),
      quickRow('pills', tone('#AFA9EC'), T('Supplements', 'المكملات'), b.supplements.length ? T(`${active} active of ${b.supplements.length}`, `${active} نشطة من ${b.supplements.length}`) : T('none added yet', 'لم تضف مكملات بعد'), ''),
      quickRow('plan', tone('#97C459'), T('Protocol', 'البروتوكول'), plan ? plan.decision || plan.title : T('your plan is not written yet', 'لم تكتب خطتك بعد'), plan?.badge),
      quickRow('watch', tone('#9FE1CB'), T('Readings', 'بيانات الساعة'), s.last ? T(`up to ${date(s.last)}`, `مسجلة حتى ${date(s.last)}`) : T('add Apple Health\'s file to see them', 'أضف ملف Apple Health لتظهر'), 'Apple Health')
    ].join('');
    $('project-footer').textContent = s.added ? T('Readings added on ', 'أضيفت القراءات في ') + date(s.added) : T('Everything you add stays on this computer', 'كل ما تضيفه يبقى على هذا الجهاز');
  }

  const SAID = {
    other: T('This is not Apple Health\'s file. On the iPhone: Health, your picture, then «Export All Health Data».', 'هذا ليس ملف Apple Health. من الآيفون: «صحة»، ثم صورتك، ثم «تصدير جميع البيانات الصحية».'),
    damaged: T('The file is not whole. Export it again and choose the new one; nothing here was changed.', 'الملف ناقص أو تالف. صدّره من جديد واختر الجديد، ولم يتغير شيء هنا.'),
    empty: T('The file holds none of the readings Sihha shows.', 'لا توجد في الملف قراءات مما تعرضه صحة.'),
    failed: T('The file could not be read. Copy it to this computer and choose it again.', 'تعذّرت قراءة الملف. انسخه إلى هذا الجهاز واختره من جديد.')
  };
  function show(s) {
    const set = (k, v) => document.querySelectorAll(`[data-file="${k}"]:not(button)`).forEach(e => { e.textContent = v; }), busy = s.percent != null;
    const days = s.added ? Math.round((new Date().setHours(0, 0, 0, 0) - new Date(s.added + 'T00:00')) / 864e5) : null;
    set('age', days == null ? '—' : days <= 0 ? T('Today', 'اليوم') : days === 1 ? T('Yesterday', 'أمس') : T(`${days} days ago`, `قبل ${days} يومًا`));
    set('last', s.last ? T('last day: ', 'آخر يوم: ') + date(s.last) : T('none yet', 'لم يُضف بعد'));
    set('state', busy ? T(`Reading the file… ${s.percent}%`, `يقرأ الملف… ${s.percent}%`) : SAID[s.said] || (s.last ? T(`Your readings are here up to ${date(s.last)}. A newer file adds the days after it.`, `قراءاتك هنا حتى ${date(s.last)}. والملف الأحدث يضيف ما بعدها.`) : T('No file added yet', 'لم تضف ملفًا بعد')));
    document.querySelectorAll('button[data-file="pick"]').forEach(b => { b.disabled = busy; });
  }
  let watching = false;
  async function watch() {                       // follows a file being read, whoever started it
    if (watching) return;
    watching = true;
    await new Promise(r => setTimeout(r, 150));
    let s = await call('file');
    while (s.percent != null) { show(s); await new Promise(r => setTimeout(r, 300)); s = await call('file'); }
    watching = false; show(s);
    if (SAID[s.said]) say(SAID[s.said], true);
    if (s.said === 'done') { say(T('The readings are added.', 'أضيفت القراءات.')); await refresh(); }
  }
  async function pick() {
    const reading = call('pick'), timer = setInterval(async () => { const s = await call('file'); if (s.percent != null) { clearInterval(timer); watch(); } }, 400);
    await reading; clearInterval(timer);
    const s = await call('file'); if (!watching && s.said) watch();
  }
  async function refresh() { await Promise.all([overview(), week(), call('file').then(show), window.SihhaSections.reload()]); }
  window.Sihha.watch = watch; window.Sihha.refresh = refresh;
  for (const [name, on] of [['dragover', true], ['dragleave', false], ['drop', false]]) addEventListener(name, e => { e.preventDefault(); document.querySelector('.file-drop').classList.toggle('over', on); });

  const modal = $('health-modal'), open = $('open-health'), close = $('close-health');
  function dialog(on) { modal.classList.toggle('open', on); modal.setAttribute('aria-hidden', String(!on)); document.body.classList.toggle('health-modal-open', on); (on ? close : open).focus(); }
  open.addEventListener('click', () => dialog(true)); close.addEventListener('click', () => dialog(false));
  modal.addEventListener('click', e => { if (e.target === modal) dialog(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && modal.classList.contains('open')) dialog(false); });
  document.querySelectorAll('button[data-file="pick"]').forEach(b => b.addEventListener('click', pick));
  $('open-settings').addEventListener('click', () => { location.href = 'settings.html'; });
  refresh().then(async () => { if ((await call('file')).percent != null) watch(); });
})();
