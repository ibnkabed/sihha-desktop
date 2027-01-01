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
  const isLight = () => now.look === 'light' || (now.look === 'sys' && system.matches);
  // the light look has its own copy of every style, made by tools/make_light.py
  const dress = () => Promise.all([...document.querySelectorAll('link[href^="css/"]')].map(link => {
    const file = link.getAttribute('href').split('/').pop(), want = isLight() && file !== 'fonts.css' ? `css/light/${file}` : `css/${file}`;
    return link.getAttribute('href') !== want && new Promise(done => { link.onload = link.onerror = done; link.setAttribute('href', want); });
  }));
  async function look(name, keep) {
    now.look = name;
    root.classList.toggle('light', isLight());
    await dress();
    return call('set_look', name, isLight(), !!keep);
  }
  // a colour the scripts write, as make_light.py turns the ones in the styles; data-keep leaves a style as it is
  const turn = hex => {
    const [r, g, b] = [1, 3, 5].map(i => 255 - parseInt(hex.slice(i, i + 2), 16));
    return '#' + [[-.574, 1.43, .144], [.426, .43, .144], [.426, 1.43, -.856]].map(([x, y, z]) => Math.max(0, Math.min(255, Math.floor(x * r + y * g + z * b + .5))).toString(16).padStart(2, '0')).join('');
  };
  const tone = text => (!isLight() ? text : text.replace(/data-keep style="[^"]*"|(^|[^&(\w])(#[0-9a-f]{6}|#[0-9a-f]{3}\b)|rgba\(255, ?255, ?255,/gi, (all, before, hex) =>
    hex ? before + turn(hex.length > 4 ? hex : hex.replace(/[0-9a-f]/gi, '$&$&')) : all.startsWith('rgba') ? 'rgba(0,0,0,' : all));
  system.addEventListener('change', () => { if (now.look === 'sys') look('sys').then(() => location.reload()); });
  const dressed = look(now.look);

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
    esc, call, T, AR, now, look, tone, say, ask,
    date(iso) { if (!iso) return '—'; const [y, m, d] = String(iso).slice(0, 10).split('-'); return m && d ? (AR ? `${+d}/${+m}/${y}` : `${+d} ${MONTHS[m - 1]} ${y}`) : String(iso); }
  };
  for (const src of (document.body.dataset.scripts || '').split(' ').filter(Boolean)) {
    await new Promise((ok, no) => document.body.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: no })));
  }
  await dressed;
  root.classList.add('ready');
  window.Sihha.ready = true;
  const trouble = {
    restored: T('What you typed could not be read, so the copy from before its last day of changes was opened. The unreadable file is kept in the app\'s folder.', 'تعذّرت قراءة ما كتبته، ففُتحت النسخة السابقة لآخر يوم تعديل. والملف المتعذّر محفوظ في مجلد التطبيق.'),
    unreadable: T('What you typed could not be read. The file is kept in the app\'s folder; a backup can be brought back from Settings.', 'تعذّرت قراءة ما كتبته. الملف محفوظ في مجلد التطبيق، ويمكن استيراد نسخة احتياطية من الإعدادات.'),
    readings: T('The readings could not be opened. Choose Apple Health\'s file again.', 'تعذّر فتح القراءات. اختر ملف Apple Health من جديد.')
  }[now.trouble];
  if (trouble) say(trouble, true);
})();
