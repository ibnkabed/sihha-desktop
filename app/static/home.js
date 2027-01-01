/* The home page: the numbers at the top, the quick look, the week, and the Apple Health file. */
(() => {
  'use strict';
  const { esc, call, date } = window.Sihha;
  const $ = id => document.getElementById(id);
  const G = '#639922', Y = '#F2C94C', R = '#E24B4A', NONE = '#5f726d', BLUE = '#85B7EB';

  const weekRing = (label, value, unit, fraction, color, note) => {
      const L = 2 * Math.PI * 15, f = Number.isFinite(fraction) && fraction > 0 ? Math.min(1, fraction) : 0;
      const shown = value == null ? '—' : value;
      return `<article class="week-tile" title="${esc(label + ': ' + shown + ' ' + unit + ' · ' + note)}">
          <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="3"/>${f ? `<circle cx="18" cy="18" r="15" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${f * L} ${L}" transform="rotate(-90 18 18)"/>` : ''}
          <text x="18" y="18.5" text-anchor="middle" font-size="7.6" font-weight="800" fill="#f1fbf8">${esc(shown)}</text><text x="18" y="25" text-anchor="middle" font-size="3.7" fill="#9fb3ad">${esc(unit)}</text></svg>
          <strong>${esc(label)}</strong><small>${esc(note)}</small></article>`;
  };
  const TILES = [
    ['steps', 'الخطوات', 'خطوة يوميًا', w => 'هدف ' + w.goals.steps.toLocaleString('en'), v => v >= 10000 ? G : v >= 5000 ? Y : R, (v, w) => v / w.goals.steps, v => Math.round(v).toLocaleString('en')],
    ['sleep', 'النوم', 'ساعة', w => `هدف ${w.goals.sleep} ساعات`, v => v >= 7 ? G : v >= 5 ? Y : R, (v, w) => v / w.goals.sleep],
    ['rest', 'نبض الراحة', 'نبضة', () => 'تحت 70 مثالي', v => v < 70 ? G : v < 80 ? Y : R, () => 1, Math.round],
    ['energy', 'الطاقة النشطة', 'سعرة يوميًا', () => 'من حركتك', () => BLUE, () => 1, v => Math.round(v).toLocaleString('en')],
    ['km', 'التمارين', 'كم', w => `${w.workouts} تمرين · هدف ${w.goals.km} كم`, v => v ? Y : R, (v, w) => v ? v / w.goals.km : 1],
    ['sleepHr', 'نبض النوم', 'نبضة', () => 'تحت 60 مثالي', v => v < 60 ? G : v < 70 ? Y : R, () => 1, Math.round],
    ['temp', 'حرارة الجلد', 'متوسط', () => '32-34 طبيعي', v => v < 32 ? R : v > 34 ? Y : G, () => 1, v => v + '°'],
    ['spo2', 'الأكسجين', 'متوسط', () => '95 فأكثر طبيعي', v => v < 92 ? R : v < 95 ? Y : G, () => 1, v => Math.round(v) + '%'],
    // these two stand in for a reading the file does not have
    ['distance', 'المسافة', 'كم يوميًا', () => 'مشي وجري', () => BLUE, () => 1],
    ['floors', 'الطوابق', 'طابق يوميًا', () => 'صعود', () => BLUE, () => 1, Math.round]
  ];
  async function week() {
    const w = await call('week'), grid = $('week-grid');
    if (!w) { grid.innerHTML = '<p class="week-empty">لا بيانات بعد. أضف ملف Apple Health لتظهر هنا.</p>'; return; }
    const day = iso => iso.split('-').slice(1).reverse().map(Number).join('/');
    $('week-range').textContent = `الأسبوع الماضي · الأحد ${day(w.start)} إلى السبت ${day(w.end)}`;
    const shown = TILES.slice(0, 8).map(t => t[0]), spare = TILES.slice(8).filter(t => w[t[0]] != null);
    grid.innerHTML = shown.map(k => TILES.find(t => t[0] === k)).map(t => (w[t[0]] == null && spare.length ? spare.shift() : t))
      .map(([k, label, unit, note, color, part, show]) => { const v = w[k]; return weekRing(label, v == null ? null : show ? show(v) : v, unit, v == null ? 0 : part(v, w), v == null ? NONE : color(v), note(w)); }).join('');
    $('week-usual').textContent = w.usual || '';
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
    const b = await call('book'), s = await call('file'), odd = b.results.filter(r => r.status !== 'طبيعي');
    const active = b.supplements.filter(x => x.status === 'نشط').length, last = b.results.map(r => r.date).sort().pop(), worst = odd[0], next = b.upcoming[0], plan = b.protocol.food[0];
    Object.entries({ results: b.results.length, upcoming: b.upcoming.length, supplements: b.supplements.length, active, abnormal: odd.length }).forEach(([k, v]) => { $('stat-' + k).textContent = v; });
    $('pin').hidden = !b.pin; $('pin-text').textContent = b.pin || '';
    $('quick-list').innerHTML = [
      quickRow('labs', '#85B7EB', 'الفحوصات', b.results.length ? `${b.results.length} سابقة، منها ${odd.length} خارج الطبيعي` + (worst ? ` · ${worst.name} ${worst.value} ${worst.unit}` : '') : 'لم تضف فحوصات بعد', last ? 'آخرها ' + date(last) : ''),
      quickRow('next', '#5DCAA5', 'الفحوصات القادمة', next ? `${b.upcoming.length} مخططة، أولها ${next.name}` : 'لا فحوصات مخططة', next?.group),
      quickRow('pills', '#AFA9EC', 'المكملات', b.supplements.length ? `${active} نشطة من ${b.supplements.length}` : 'لم تضف مكملات بعد', 'جدول المكملات'),
      quickRow('plan', '#97C459', 'البروتوكول', plan ? plan.decision : 'لم تكتب خطتك بعد', plan?.badge),
      quickRow('watch', '#9FE1CB', 'بيانات الساعة', s.last ? `مسجلة حتى ${date(s.last)}` : 'أضف ملف Apple Health لتظهر', 'Apple Health')
    ].join('');
    $('project-footer').textContent = 'آخر تحديث: ' + date(s.at);
  }

  async function file() {
    const s = await call('file'), set = (k, v) => document.querySelectorAll(`[data-file="${k}"]:not(button)`).forEach(e => { e.textContent = v; });
    set('age', s.age || '—'); set('last', s.last ? 'آخر يوم: ' + date(s.last) : 'لم يُضف بعد');
    set('state', s.text || 'لم تضف ملفًا بعد');
  }
  async function pick() { await call('pick'); await refresh(); }
  async function refresh() { await Promise.all([overview(), week(), file(), window.SihhaSections.reload()]); }

  const modal = $('health-modal'), open = $('open-health'), close = $('close-health');
  function show(on) { modal.classList.toggle('open', on); modal.setAttribute('aria-hidden', String(!on)); document.body.classList.toggle('health-modal-open', on); (on ? close : open).focus(); }
  open.addEventListener('click', () => show(true)); close.addEventListener('click', () => show(false));
  modal.addEventListener('click', e => { if (e.target === modal) show(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && modal.classList.contains('open')) show(false); });
  document.querySelectorAll('button[data-file="pick"]').forEach(b => b.addEventListener('click', pick));
  $('open-settings').addEventListener('click', () => { location.href = 'settings.html'; });
  refresh();
})();
