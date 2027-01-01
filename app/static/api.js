/* What the pages ask of the app. In the app's window the answers come from the program; a preview may stand in with `sihhaSample`. */
(() => {
  'use strict';
  const ready = new Promise(done => {
    if (window.sihhaSample || window.pywebview?.api) done();
    else addEventListener('pywebviewready', done, { once: true });
  });
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.Sihha = {
    esc,
    async call(name, ...args) { await ready; return (window.sihhaSample || window.pywebview.api)[name](...args); },
    date(iso) { if (!iso) return '—'; const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${+d}/${+m}/${y}`; }
  };
})();
