/* The one form every page adds and changes its rows with. Each list names its fields; the form is drawn from them. */
(() => {
  'use strict';
  const { esc, call, T, ask, say } = window.Sihha;
  const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
  const tone = ['tone', T('Colour', 'اللون'), 'pick', [['', T('Plain', 'عادي')], ['ok', T('Green', 'أخضر')], ['warn', T('Amber', 'أصفر')], ['alert', T('Red', 'أحمر')], ['violet', T('Violet', 'بنفسجي')]]];
  const icon = ['icon', T('Sign', 'الرمز'), 'pick', ['♡', '↗', '↕', '☀', '◇', '✓', '!', '☾'].map(x => [x, x])];
  const card = [['badge', T('Label', 'الوسم'), 'again'], ['title', T('Title', 'العنوان'), 'must'], ['decision', T('What you decided', 'القرار')], ['detail', T('Detail', 'التفصيل'), 'long'], ['reason', T('Why', 'السبب'), 'long'], tone];
  const fact = [['title', T('Title', 'العنوان'), 'must'], ['text', T('Detail', 'التفصيل'), 'long'], icon, tone];
  // a field: [name, its label, kind, choices]; kinds: must, date, long, pick, again (offers what was typed before), number
  const FORMS = {
    results: [T('Test result', 'نتيجة فحص'), [['date', T('Date', 'التاريخ'), 'date'], ['category', T('Category', 'التصنيف'), 'again'], ['name', T('Test', 'التحليل'), 'must'], ['english', T('Other name', 'الاسم الآخر')], ['value', T('Result', 'النتيجة'), 'must'], ['unit', T('Unit', 'الوحدة'), 'again'],
      ['ref', T('Reference, as 30-100 or <5', 'المرجع، مثل 30-100 أو <5')], ['status', T('State', 'الحالة'), 'pick', [['', T('From the reference', 'بحسب المرجع')], ['normal', T('Normal', 'طبيعي')], ['high', T('High', 'مرتفع')], ['low', T('Low', 'منخفض')]]]]],
    upcoming: [T('Coming test', 'فحص قادم'), [['name', T('Test', 'الفحص'), 'must'], ['english', T('Other name', 'الاسم الآخر')], ['priority', T('Priority', 'الأولوية'), 'pick', [['basic', T('Essential', 'أساسي')], ['extra', T('Useful', 'إضافي مهم')]]],
      ['service', T('Where', 'النوع'), 'pick', [['lab', T('Laboratory', 'مخبري')], ['hospital', T('Hospital', 'مستشفى')]]], ['group', T('Group', 'المجموعة'), 'again'], ['preparation', T('Sample and preparation', 'العينة / التحضير')], ['reason', T('Why', 'السبب'), 'long'], ['note', T('Note', 'ملاحظة'), 'long']]],
    supplements: [T('Supplement', 'مكمل'), [['name', T('Name', 'الاسم'), 'must'], ['group', T('Group, as «with lunch»', 'المجموعة، مثل «مع الغداء»'), 'again'], ['status', T('State', 'الحالة'), 'pick', [['active', T('Active', 'نشط')], ['course', T('For a time', 'مؤقت')], ['stopped', T('Stopped', 'متوقف')]]],
      ['orders', T('Times bought', 'مرات الطلب'), 'number'], ['benefits', T('What it does', 'الفوائد الرئيسية'), 'long'], ['uses', T('Why you take it', 'دواعي الاستخدام'), 'long'], ['note', T('What you noticed', 'ملاحظتك'), 'long'], ['decision', T('Decision', 'القرار')]]],
    labs: [T('Laboratory or clinic', 'مختبر أو عيادة'), [['name', T('Name', 'الاسم'), 'must'], ['about', T('What for', 'لماذا تراجعها')], ['link', T('Link', 'الرابط')]]],
    food: [T('Food or exercise', 'غذاء أو رياضة'), card], follow: [T('Follow-up', 'متابعة'), card],
    schedule: [T('When you take it', 'موعد مكمل'), [['when', T('When', 'الوقت'), 'must'], ['what', T('What', 'ماذا تأخذ')], ['note', T('Note', 'ملاحظة')]]],
    metrics: [T('A fact about you', 'معلومة عنك'), [['name', T('Name, as «blood group»', 'الاسم، مثل «فصيلة الدم»'), 'must'], ['value', T('Value', 'القيمة')], icon]],
    now: [T('Now', 'المشهد الحالي'), fact], past: [T('Background', 'الخلفية'), fact],
    actions: [T('What you are working on', 'ما تعمل عليه'), [['title', T('Title', 'العنوان'), 'must'], ['text', T('Detail', 'التفصيل'), 'long']]]
  };
  const home = { food: 'protocol', follow: 'protocol', schedule: 'protocol', metrics: 'profile', now: 'profile', past: 'profile', actions: 'profile' };
  const listOf = (book, name) => (home[name] ? book[home[name]] : book)[name];

  const number = t => { const m = String(t).replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : null; };
  function state(value, ref) {                   // where the result stands against «30-100», «<5» or «>40»
    const v = number(value), r = String(ref).replace(/[,\s]/g, ''), range = r.match(/^(\d+(?:\.\d+)?)[-–—](\d+(?:\.\d+)?)/), one = r.match(/^([<>≤≥])=?(\d+(?:\.\d+)?)/);
    if (v == null) return 'normal';
    if (range) return v < +range[1] ? 'low' : v > +range[2] ? 'high' : 'normal';
    if (one) return '<≤'.includes(one[1]) ? (v > +one[2] || (one[1] === '<' && v === +one[2]) ? 'high' : 'normal') : v < +one[2] || (one[1] === '>' && v === +one[2]) ? 'low' : 'normal';
    return 'normal';
  }

  function form(book, name, at) {
    const [title, fields] = FORMS[name], list = listOf(book, name), old = at == null ? null : list[at], d = document.createElement('dialog');
    d.className = 'form';
    const box = ([k, label, kind, choices]) => {
      const v = old ? old[k] : kind === 'date' ? today() : '', must = kind === 'must' ? ' required' : '';
      const input = kind === 'pick' ? `<select name="${k}">${choices.map(([c, t]) => `<option value="${esc(c)}"${c === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`
        : kind === 'long' ? `<textarea name="${k}" rows="2">${esc(v)}</textarea>`
          : `<input name="${k}" type="${kind === 'date' ? 'date' : kind === 'number' ? 'number' : 'text'}" value="${esc(v)}"${must}${kind === 'number' ? ' min="0"' : ''}${kind === 'again' ? ` list="again-${k}"` : ''}>`
            + (kind === 'again' ? `<datalist id="again-${k}">${[...new Set(list.map(x => x[k]).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : '');
      return `<label class="${kind === 'long' ? 'wide' : ''}"><span>${esc(label)}</span>${input}</label>`;
    };
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><div class="form-grid">${fields.map(box).join('')}</div><div class="form-end">${old ? `<button type="button" class="set-btn bad" data-form="delete">${T('Delete', 'حذف')}</button>` : ''}<i></i><button type="button" class="set-btn" data-form="cancel">${T('Cancel', 'إلغاء')}</button><button class="set-btn main">${T('Save', 'حفظ')}</button></div></form>`;
    const save = async () => { if (await call('save_book', book)) location.reload(); else say(T('It could not be saved. Is the disk full?', 'تعذّر الحفظ. هل القرص ممتلئ؟'), true); };
    d.addEventListener('submit', e => {
      e.preventDefault();
      const row = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()]));
      if (name === 'results' && !row.status) row.status = state(row.value, row.ref);
      if (fields.some(f => f[2] === 'must' && !row[f[0]])) return;
      if (old) list[at] = row; else list.push(row);
      save();
    });
    d.addEventListener('click', async e => {
      const what = e.target.dataset?.form;
      if (what === 'cancel') d.close();
      if (what === 'delete' && await ask(T('Delete this one?', 'تحذف هذا؟'), T('Delete', 'حذف'))) { list.splice(at, 1); save(); }
    });
    d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal();
  }
  /* The add buttons, and every drawn row that carries data-edit="list:place". */
  function wire(book, tab) {
    document.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => form(book, b.dataset.add === 'tab' ? tab() : b.dataset.add, null)));
    const open = e => { const r = e.target.closest('[data-edit]'); if (!r || (e.target.closest('a') && !e.target.closest('.edit'))) return; e.preventDefault(); const [name, at] = r.dataset.edit.split(':'); form(book, name, +at); };
    document.addEventListener('click', open);
    document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.edit) open(e); });
  }
  window.SihhaForms = { wire, state };
})();
