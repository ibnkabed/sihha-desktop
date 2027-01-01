/* What every page starts with: the program behind the window, the language and the look; then the page's own scripts.
   In a preview `sihhaSample` stands in for the program. */
(async () => {
  'use strict';
  const ready = new Promise(done => {
    if (window.sihhaSample || window.pywebview?.api?.begin) done();
    else addEventListener('pywebviewready', done, { once: true });
  });
  const call = async (name, ...args) => { await ready; return (window.sihhaSample || window.pywebview.api)[name](...args); };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const now = await call('begin'), AR = now.lang === 'ar', root = document.documentElement;
  const T = (en, ar) => (AR ? ar : en);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  root.lang = AR ? 'ar' : 'en'; root.dir = AR ? 'rtl' : 'ltr';
  if (AR) document.querySelectorAll('*').forEach(e => {
    for (const a of [...e.attributes]) {
      if (a.name === 'data-ar') e.textContent = a.value;
      else if (a.name.startsWith('data-ar-')) e.setAttribute(a.name.slice(8), a.value);
    }
  });

  const system = matchMedia('(prefers-color-scheme: light)');
  function look(name, keep) {
    now.look = name;
    const light = name === 'light' || (name === 'sys' && system.matches);
    root.classList.toggle('light', light);
    return call('set_look', name, light, !!keep);
  }
  system.addEventListener('change', () => { if (now.look === 'sys') look('sys'); });
  look(now.look);

  function say(text, bad) {                      // one line at the bottom, gone by itself
    document.querySelector('.say')?.remove();
    const e = Object.assign(document.createElement('div'), { className: 'say' + (bad ? ' bad' : ''), textContent: text });
    e.setAttribute('role', 'status'); document.body.append(e); setTimeout(() => e.remove(), 7000);
  }
  function ask(text, yes) {                      // true when the user agrees
    return new Promise(done => {
      const d = document.createElement('dialog'); d.className = 'form ask';
      d.innerHTML = `<p>${esc(text)}</p><div class="form-end"><button type="button" class="set-btn" value="no">${T('Cancel', 'إلغاء')}</button><button type="button" class="set-btn bad" value="yes">${esc(yes)}</button></div>`;
      d.addEventListener('click', e => { if (e.target.value) d.close(e.target.value); });
      d.addEventListener('close', () => { d.remove(); done(d.returnValue === 'yes'); });
      document.body.append(d); d.showModal();
    });
  }
  window.Sihha = {
    esc, call, T, AR, now, look, say, ask,
    date(iso) { if (!iso) return '—'; const [y, m, d] = String(iso).slice(0, 10).split('-'); return m && d ? (AR ? `${+d}/${+m}/${y}` : `${+d} ${MONTHS[m - 1]} ${y}`) : String(iso); }
  };
  for (const src of (document.body.dataset.scripts || '').split(' ').filter(Boolean)) {
    await new Promise((ok, no) => document.body.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: no })));
  }
  root.classList.add('ready');
  window.Sihha.ready = true;
  const trouble = {
    restored: T('What you typed could not be read, so the copy from before its last day of changes was opened. The unreadable file is kept in the app\'s folder.', 'تعذّرت قراءة ما كتبته، ففُتحت النسخة السابقة لآخر يوم تعديل. والملف المتعذّر محفوظ في مجلد التطبيق.'),
    unreadable: T('What you typed could not be read. The file is kept in the app\'s folder; a backup can be brought back from Settings.', 'تعذّرت قراءة ما كتبته. الملف محفوظ في مجلد التطبيق، ويمكن استيراد نسخة احتياطية من الإعدادات.'),
    readings: T('The readings could not be opened. Choose Apple Health\'s file again.', 'تعذّر فتح القراءات. اختر ملف Apple Health من جديد.')
  }[now.trouble];
  if (trouble) say(trouble, true);
})();
