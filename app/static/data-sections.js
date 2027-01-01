/* The data sections: one month at a time. Every section has a header, a calendar, tiles and a chart that is
   always shown: the whole month when no day is chosen, the chosen day otherwise. */
(() => {
  'use strict';
  const { T, AR } = window.Sihha;
  const MONTHS = [T('January', 'يناير'), T('February', 'فبراير'), T('March', 'مارس'), T('April', 'أبريل'), T('May', 'مايو'), T('June', 'يونيو'), T('July', 'يوليو'), T('August', 'أغسطس'), T('September', 'سبتمبر'), T('October', 'أكتوبر'), T('November', 'نوفمبر'), T('December', 'ديسمبر')];
  const WD = [T('Sunday', 'الأحد'), T('Monday', 'الاثنين'), T('Tuesday', 'الثلاثاء'), T('Wednesday', 'الأربعاء'), T('Thursday', 'الخميس'), T('Friday', 'الجمعة'), T('Saturday', 'السبت')];
  const WEEK = [T('S', 'ح'), T('M', 'ن'), T('T', 'ث'), T('W', 'ر'), T('T', 'خ'), T('F', 'ج'), T('S', 'س')];
  const C = { green: '#639922', yellow: '#F2C94C', amber: '#EF9F27', red: '#E24B4A', blue: '#378ADD', teal: '#1D9E75', purple: '#7F77DD', sleep: '#639922', light: '#97C459',
    deep: '#27500A', rem: '#ED93B1', nap: '#85B7EB', grey: '#8a8f87', none: '#4b5753', label: '#9fb3ad', grid: 'rgba(255,255,255,.09)', text: '#e6f6f1' };
  // the light look turns colours over: these come out of it as the gold, orange and green they are meant to be
  if (document.documentElement.classList.contains('light')) Object.assign(C, { yellow: '#8f6000', amber: '#a85400', light: '#4f8a10', nap: '#4a82bd' });
  const ICONS = {
    run: '<circle cx="13" cy="4" r="1"/><path d="M4 17l5 1l.75 -1.5"/><path d="M15 21l0 -4l-4 -3l1 -6"/><path d="M7 12l0 -3l5 -1l3 3l3 1"/>',
    shoe: '<path d="M4 6h5.426a1 1 0 0 1 .863 .496l1.064 1.823a3 3 0 0 0 1.896 1.407l4.677 1.114a4 4 0 0 1 3.074 3.89v2.27a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-10a1 1 0 0 1 1 -1z"/><path d="M14 13l1 -2"/><path d="M8 18v-1a4 4 0 0 0 -4 -4h-1"/><path d="M10 12l1.5 -3"/>',
    moon: '<path d="M12 3c.132 0 .263 0 .393 0a7.5 7.5 0 0 0 7.92 12.446a9 9 0 1 1 -8.313 -12.454z"/>',
    heart: '<path d="M19.5 12.572l-7.5 7.428l-7.5 -7.428a5 5 0 1 1 7.5 -6.566a5 5 0 1 1 7.5 6.572"/>',
    wave: '<path d="M3 12h4l3 8l4 -16l3 8h4"/>',
    temp: '<path d="M10 13.5a4 4 0 1 0 4 0v-8.5a2 2 0 0 0 -4 0v8.5"/><path d="M10 9l4 0"/>',
    wind: '<path d="M5 8h8.5a2.5 2.5 0 1 0 -2.34 -3.24"/><path d="M3 12h15.5a2.5 2.5 0 1 1 -2.34 3.24"/><path d="M4 16h5.5a2.5 2.5 0 1 1 -2.34 3.24"/>'
  };
  const sum = a => a.reduce((x, y) => x + y, 0), mean = a => a.length ? sum(a) / a.length : null;
  const R = Math.round, F = (x, n = 1) => (x == null ? '—' : Number(x).toFixed(n)), N0 = x => (x == null ? '—' : R(x).toLocaleString('en'));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const H12 = h => (h % 12 || 12) + (h < 12 ? T(' AM', ' ص') : T(' PM', ' م'));
  const clock = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const toMin = s => (s ? +s.slice(0, 2) * 60 + +s.slice(3) : null);

  let D = null;            // the loaded month
  let host = null;
  const view = {};         // per section: { day, tile }

  // ------------------------------------------------------------ month context
  const ctx = () => {
    const [y, m] = D.month.split('-').map(Number);
    const n = new Date(y, m, 0).getDate();
    const first = new Date(y, m - 1, 1).getDay();
    return { y, m, n, first, name: MONTHS[m - 1] + ' ' + y };
  };
  const key = d => String(d).padStart(2, '0');
  const get = (sec, d) => (D[sec] || {})[key(d)];
  const daysWith = sec => Object.keys(D[sec] || {}).map(Number).sort((a, b) => a - b);
  const lastDataDay = () => Math.max(0, ...['steps', 'heart', 'sleep'].flatMap(daysWith));
  const dayName = d => { const c = ctx(); return WD[new Date(c.y, c.m - 1, d).getDay()] + ' ' + d + ' ' + MONTHS[c.m - 1]; };

  // ------------------------------------------------------------ chart helpers (viewBox 640×185)
  const G = Object.assign({ x0: 44, x1: 630, y0: 150, y1: 10, w: 640, h: 185, hours: [0, 3, 6, 9, 12, 15, 18, 21], days: 3, marks: 12, minutes: 8 }, window.SIHHA_CHART);
  const X0 = G.x0, X1 = G.x1, Y0 = G.y0, Y1 = G.y1;
  const tx = (x, y, t, a = 'middle', c = C.label) => `<text x="${x}" y="${y}" font-size="11" text-anchor="${a}" fill="${c}">${esc(t)}</text>`;
  const sy = (v, lo, hi) => Y0 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (Y0 - Y1);
  function axes(lo, hi, fmt = v => R(v), n = 4) {
    let s = '';
    for (let i = 0; i <= n; i++) { const v = lo + (hi - lo) * i / n, y = Y0 - (Y0 - Y1) * i / n; s += `<line x1="${X0}" x2="${X1}" y1="${y}" y2="${y}" stroke="${C.grid}"/>` + tx(X0 - 5, y + 4, fmt(v), 'end'); }
    return s;
  }
  const hline = (v, lo, hi, color, label) => `<line x1="${X0}" x2="${X1}" y1="${sy(v, lo, hi)}" y2="${sy(v, lo, hi)}" stroke="${color}" stroke-dasharray="4 3"/>` + (label ? tx(X1 - 2, sy(v, lo, hi) - 4, label, 'end', color) : '');
  const note = t => tx((X0 + X1) / 2, (Y0 + Y1) / 2, t, 'middle', C.label);
  const hours = () => G.hours.map(h => tx(X0 + (X1 - X0) * h / 24, Y0 + 16, H12(h))).join('');
  function asleepBands(d) {          // the day's sleep (stages other than awake) shaded behind a day chart
    const s = get('sleep', d); if (!s) return '';
    return s.runs.filter(r => r[1] !== 1).map(r => `<rect x="${X0 + (X1 - X0) * r[0] / 1440}" y="${Y1}" width="${(X1 - X0) * r[2] / 1440}" height="${Y0 - Y1}" fill="#CECBF6" opacity=".18"/>`).join('');
  }
  function mark(vals, v, lo, hi, color, label) {
    const i = vals.indexOf(v); if (i < 0) return '';
    const x = X0 + (X1 - X0) * (i + .5) / vals.length, y = sy(v, lo, hi);
    return `<circle cx="${x}" cy="${y}" r="5" fill="${color}"/>` + tx(x, y - 9, label, 'middle', C.text);
  }
  // ------------------------------------------------------------ the line
  function line(pts, lo, hi, color, o = {}) {
    const P = pts.map(p => (p && p.v != null ? { ...p, X: X0 + (X1 - X0) * p.x, Y: sy(p.v, lo, hi) } : null));
    const segs = [[]]; P.forEach(p => { if (p) segs[segs.length - 1].push(p); else if (segs[segs.length - 1].length) segs.push([]); });
    let s = '';
    segs.filter(g => g.length).forEach(g => {
      if (o.step) g = g.flatMap((p, i) => (i ? [{ ...p, Y: g[i - 1].Y, tip: null, dot: false }, p] : [p]));
      if (o.area !== false && g.length > 1) s += `<polygon points="${g[0].X},${Y0} ${g.map(p => p.X + ',' + p.Y).join(' ')} ${g[g.length - 1].X},${Y0}" fill="${color}" opacity=".07"/>`;
      if (!pts.some(p => p && (p.c || p.dim))) s += `<polyline points="${g.map(p => p.X + ',' + p.Y).join(' ')}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
      else for (let i = 1; i < g.length; i++) s += `<line x1="${g[i - 1].X}" y1="${g[i - 1].Y}" x2="${g[i].X}" y2="${g[i].Y}" stroke="${g[i].c || color}" stroke-width="2.2" stroke-linecap="round" opacity="${g[i].dim ? .2 : 1}"/>`;
      g.forEach(p => {
        if (p.tip == null && p.dot === false) return;
        if ((o.dots || g.length === 1) && p.dot !== false) s += `<circle cx="${p.X}" cy="${p.Y}" r="${o.r || 3}" fill="${p.c || color}" opacity="${p.dim ? .25 : 1}"/>`;
        if (p.tip) s += `<circle cx="${p.X}" cy="${p.Y}" r="6" fill="transparent"><title>${esc(p.tip)}</title></circle>`;
      });
    });
    return s;
  }
  const dayX = d => (d - 1) / Math.max(1, ctx().n - 1);
  const dayLabels = () => { const c = ctx(); let s = ''; for (let d = 1; d <= c.n; d += G.days) s += tx(X0 + (X1 - X0) * dayX(d), Y0 + 16, d); return s; };
  function monthLine(valueOf, lo, hi, color, fmt, af, n = 4) {     // one point on every day that has a value
    const c = ctx(), pts = [];
    for (let d = 1; d <= c.n; d++) { const v = valueOf(d); if (v != null) pts.push({ x: dayX(d), v, c: typeof color === 'function' ? color(v, d) : null, tip: d + ' ' + MONTHS[c.m - 1] + ': ' + fmt(v) }); }
    return axes(lo, hi, af || fmt, n) + line(pts, lo, hi, typeof color === 'function' ? C.grey : color, { dots: true }) + dayLabels();
  }
  function hourLine(vals, lo, hi, color, fmt, af, dotColor) {    // one point per hour of the day
    const pts = vals.map((v, h) => (v == null ? null : { x: (h + .5) / 24, v, c: color(v, h), tip: H12(h) + ': ' + fmt(v) }));
    if (dotColor) pts.forEach((p, h) => { if (p) p.c = dotColor(h) || p.c; });
    return axes(lo, hi, af || fmt) + line(pts, lo, hi, C.grey, { dots: true }) + hours();
  }
  function binLine(vals, lo, hi, color, step, tipFmt, dim) {     // a day in bins of `step` minutes
    // A gap of up to two hours is only the watch measuring now and then, so the line bridges it;
    // a longer gap is the watch off the wrist, so the line breaks there.
    const n = vals.length, bridge = Math.floor(120 / step), pts = []; let gap = 0;
    vals.forEach((v, i) => {
      if (!v) { gap++; return; }
      if (pts.length && gap > bridge) pts.push(null);
      gap = 0;
      pts.push({ x: (i + .5) / n, v, c: color(v), dim: dim ? dim(v) : false, tip: clock(i * step) + ' · ' + tipFmt(v) });
    });
    return line(pts, lo, hi, C.grey);
  }
  // ------------------------------------------------------------ the heart's language
  const HL = { sleep: [60, 70], walk: [100, 116], workout: [130, 170] };
  const LOW_IDEAL = { sleep: true };
  const hCol = (kind, lv) => (!lv ? null : lv === 'high' ? C.red : (lv === 'low') === !!LOW_IDEAL[kind] ? C.green : C.yellow);
  const hLevel = (kind, v) => (!v ? null : v < HL[kind][0] ? 'low' : v < HL[kind][1] ? 'mid' : 'high');
  const hLegend = (kind, unit = '') => { const n = { green: T('Ideal', 'مثالي'), yellow: LOW_IDEAL[kind] ? T('Watch', 'انتبه') : T('Light effort', 'جهد خفيف') };
    return lg([[hCol(kind, 'low'), n[LOW_IDEAL[kind] ? 'green' : 'yellow'] + T(' under ', ' تحت ') + HL[kind][0]], [hCol(kind, 'mid'), n[LOW_IDEAL[kind] ? 'yellow' : 'green'] + ' ' + HL[kind][0] + '-' + (HL[kind][1] - 1)], [C.red, T('High ', 'مرتفع ') + HL[kind][1] + '+' + unit]]); };
  const HEART_LINE = '#F09595';
  function heartOverlay(pts) {                 // the heart as a second line over a chart, on its own scale (right)
    const ok = pts.filter(p => p && p.v); if (!ok.length) return '';
    const lo = Math.max(30, Math.floor((Math.min(...ok.map(p => p.v)) - 10) / 10) * 10), hi = Math.ceil((Math.max(...ok.map(p => p.v)) + 10) / 10) * 10;
    let s = '';
    [lo, (lo + hi) / 2, hi].forEach(v => { s += tx(X1 - 2, sy(v, lo, hi) - 3, R(v) + ' ♥', 'end', HEART_LINE); });
    return s + `<g opacity=".9">${line(pts.map(p => (p && p.v ? { ...p, c: null } : null)), lo, hi, HEART_LINE, { area: false, dots: pts.length <= 40, r: 2.2 })}</g>`;
  }
  const svg = s => `<svg viewBox="0 0 ${G.w} ${G.h}">${s}</svg>`;
  const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, v)))); for (const m of [1, 2, 2.5, 4, 5, 10]) if (m * p >= v) return m * p; return 10 * p; };
  const LRM = '\u200E', sgn = x => LRM + (x > 0 ? '+' : '') + F(x) + '°';

  // ------------------------------------------------------------ the shared card
  function card(id, cfg) {
    const c = ctx(), st = view[id] || (view[id] = { day: null, tile: cfg.firstTile || (cfg.tiles ? cfg.tiles[0][0] : null) });
    if (st.day && st.day > c.n) st.day = null;
    if (cfg.tiles && !cfg.tiles.some(t => t[0] === st.tile)) st.tile = cfg.tiles[0][0];
    const hd = cfg.header();
    let cal = WEEK.map(w => `<span>${w}</span>`).join('') + '<span></span>'.repeat(c.first);
    for (let d = 1; d <= c.n; d++) {
      const look = cfg.day(d);
      if (!look) { cal += `<div class="ds-d off${cfg.square ? ' ds-sq' : ''}"><span>${d}</span></div>`; continue; }
      const sel = st.day === d ? ' sel' : '';
      if (cfg.square) cal += `<div class="ds-d ds-sq${sel}" data-d="${d}" style="background:${look.color};color:${look.fg || '#412402'}" title="${esc(look.tip)}"><span>${d}</span></div>`;
      else {
        const L = 2 * Math.PI * 15, p = look.pct == null ? 1 : Math.min(1, look.pct);
        // look.parts: [[share, colour], ...] splits a full ring in that order, clockwise from the top
        let ring = `<circle cx="18" cy="18" r="15" fill="none" stroke="${look.color}" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="${p * L} ${L}"/>`;
        if (look.parts) { let at = 0; ring = look.parts.filter(x => x[0] > 0).map(([f, col]) => { const s = `<circle cx="18" cy="18" r="15" fill="none" stroke="${col}" stroke-width="3.5" stroke-dasharray="${f * L} ${L}" stroke-dashoffset="${-at * L}"/>`; at += f; return s; }).join(''); }
        // with the heart on: a clearer disc in the centre, in the heart's colours, split when the day has several
        let disc = '', tip = look.tip;
        const hdisc = st.hr && cfg.heart ? cfg.heart.disc(d) : null;
        if (hdisc && hdisc.parts.some(p => p[0] > 0)) {
          const r = 4.75, Ld = 2 * Math.PI * r, tot = sum(hdisc.parts.map(p => p[0])); let at = 0;
          disc = hdisc.parts.filter(p => p[0] > 0).map(([v, lv]) => { const f = v / tot, s = `<circle cx="18" cy="18" r="${r}" fill="none" stroke="${hCol(cfg.heart.kind, lv)}" stroke-width="9.5" stroke-dasharray="${f * Ld} ${Ld}" stroke-dashoffset="${-at * Ld}" opacity="${lv === 'low' ? .85 : .6}"/>`; at += f; return s; }).join('');
          tip += ' · ' + hdisc.tip;
        }
        cal += `<div class="ds-d${sel}" data-d="${d}" title="${esc(tip)}"><svg viewBox="0 0 36 36" style="transform:rotate(-90deg)">${disc}<circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="3.5"/>${ring}</svg><span${disc ? ' style="text-shadow:0 0 3px #000"' : ''}>${d}</span></div>`;
      }
    }
    const tv = cfg.values(st.day);
    const tiles = (cfg.tiles || cfg.fixedTiles).map(([k, label]) => `<div class="ds-tile${cfg.tiles ? ' click' : ''}" data-k="${k}" style="border-color:${cfg.tiles && k === st.tile ? cfg.selColor || cfg.color : 'transparent'}"><p class="ds-k">${esc(label)}</p><p class="ds-v">${tv[k] ?? '—'}</p></div>`).join('');
    const ch = cfg.chart(st.tile, st.day);
    if (st.hr && cfg.heart && ch.svg) { const ov = heartOverlay(cfg.heart.series(st.tile, st.day) || []); if (ov) { ch.svg += ov; ch.title += T(' · the pink line is your heart (its numbers on the right ♥)', ' · والخط الوردي نبضك (أرقامه على اليمين ♥)'); } }
    const heartBtn = cfg.heart ? `<button type="button" class="ds-hbtn${st.hr ? ' on' : ''}" data-hr="1" aria-pressed="${!!st.hr}" title="${st.hr ? T('Hide', 'إخفاء') : T('Show', 'إظهار')}: ${esc(cfg.heart.name)}">♥ ${T('Heart', 'النبض')}</button>` : '';
    return `<section class="ds-card" data-id="${id}">
      <div class="ds-hd"><div class="ds-ic" data-keep style="background:${cfg.iconBg};color:${cfg.iconFg}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[cfg.icon]}</svg></div>
        <div style="flex:1;min-width:0"><div class="ds-namerow"><p class="ds-name">${esc(cfg.title)} <small>· ${esc(c.name)}</small></p>${heartBtn}</div><p class="ds-big">${hd.big} <span class="ds-u">${hd.unit}</span></p>${hd.bar || ''}${hd.line ? `<p class="ds-t1" style="margin-top:3px">${hd.line}</p>` : ''}</div></div>
      <div class="ds-body"><div><div class="ds-cal">${cal}</div>${cfg.legend ? `<div class="ds-lg">${cfg.legend}</div>` : ''}${st.hr && cfg.heart ? `<div class="ds-lg"><b>${T('Disc', 'القرص')}: ${esc(cfg.heart.name)}</b>${hLegend(cfg.heart.kind)}</div>` : ''}</div>
        <div><p class="ds-t1">${st.day ? esc(dayName(st.day)) : T('Month average', 'متوسط الشهر')}</p><div class="ds-tiles">${tiles}</div>
        <p class="ds-t1" style="margin-top:8px">${st.day ? T('Press the same day to go back to the month', 'اضغط اليوم نفسه للعودة إلى متوسط الشهر') : (cfg.tiles ? T('Press a day to see it, or a box to see its chart', 'اضغط يومًا لتراه، واضغط مربعًا لترى رسمه') : T('Press a day to see it', 'اضغط يومًا لتراه'))}</p></div></div>
      <div class="ds-chart"><p class="ds-t1" style="margin-bottom:4px">${esc(ch.title)}</p>${ch.svg ? svg(ch.svg) : `<div class="ds-empty">${esc(ch.empty || T('No readings', 'لا بيانات'))}</div>`}${ch.legend ? `<div class="ds-lg">${ch.legend}</div>` : ''}</div>
    </section>`;
  }
  const bar = pct => `<div class="ds-bar"><div style="width:${Math.min(100, pct)}%;background:currentColor"></div></div>`;
  const dist = parts => `<div class="ds-bar" style="height:8px">${parts.map(([p, c]) => `<div style="width:${p}%;background:${c};height:8px"></div>`).join('')}</div>`;
  const lg = items => items.map(([c, t]) => `<span><i style="background:${c}"></i>${esc(t)}</span>`).join('');

  // ------------------------------------------------------------ 1. workouts
  const pace = p => (p ? Math.floor(p) + ':' + String(R((p % 1) * 60)).padStart(2, '0') : '—');
  const KIND = { walk: [T('Walk', 'مشي'), C.blue, '#0C2A4A', T('slower than 9:30', 'أبطأ من 9:30')], jog: [T('Jog', 'هرولة'), C.light, '#173404', T('7:00 to 9:30', '7:00 إلى 9:30')], run: [T('Run', 'جري'), C.yellow, '#412402', T('faster than 7:00', 'أسرع من 7:00')], other: [T('Other', 'أخرى'), C.purple, '#fff', T('not on foot', 'ليس مشيًا ولا جريًا')] };
  const KINDS = ['walk', 'jog', 'run', 'other'];
  const WALK_KMH = 60 / 9.5, RUN_KMH = 60 / 7, NEUTRAL = '#d9d6cc';
  const speedKind = v => (v < WALK_KMH ? 'walk' : v < RUN_KMH ? 'jog' : 'run');
  const kindOf = w => w.kind || (w.pace ? speedKind(60 / w.pace) : 'run');
  const kCol = k => KIND[k][1];
  function dayKind(ws) {                       // the kind most of the day's workout minutes were in
    const m = { walk: 0, jog: 0, run: 0, other: 0 };
    ws.forEach(w => { if (w.mix && sum(w.mix)) ['walk', 'jog', 'run'].forEach((k, i) => { m[k] += w.mix[i]; }); else m[kindOf(w)] += w.min || 1; });
    return KINDS.reduce((a, b) => (m[b] > m[a] ? b : a));
  }
  function paceAxis(lo, hi) {                  // speed on the scale (faster is higher), pace on the labels
    let s = '';
    [[60 / 5, '5:00'], [10, '6:00'], [RUN_KMH, '7:00'], [WALK_KMH, '9:30'], [4, '15:00']].forEach(([v, l]) => {
      if (v < lo || v > hi) return;
      const y = sy(v, lo, hi), edge = v === RUN_KMH ? KIND.run[1] : v === WALK_KMH ? KIND.jog[1] : null;
      s += `<line x1="${X0}" x2="${X1}" y1="${y}" y2="${y}" stroke="${edge || C.grid}"${edge ? ' stroke-dasharray="4 3" stroke-opacity=".6"' : ''}/>` + tx(X0 - 5, y + 4, l, 'end');
    });
    return s;
  }
  const this_all = () => W.all();
  // the day's heart in 15-minute bins as chart points (x as a share of the day), for the overlay line
  const dayHeart = d => { const q = (get('heart', d) || {}).q || []; return q.map((v, i) => (v ? { x: (i + .5) / 96, v, tip: clock(i * 15) + ': ' + v + T(' bpm', ' نبضة') } : null)); };
  const hourHeart = (days, keep) => [...Array(24)].map((_, h) => { const v = mean(days.flatMap(d => (keep && !keep(d, h)) ? [] : ((get('heart', d) || {}).q || []).slice(h * 4, h * 4 + 4).filter(x => x))); return v ? { x: (h + .5) / 24, v: R(v), tip: H12(h) + ': ' + R(v) + T(' bpm', ' نبضة') } : null; });
  const W = {
    title: T('Workouts', 'التمارين'), icon: 'run', iconBg: '#FAC775', iconFg: '#633806', color: C.amber, selColor: NEUTRAL, firstTile: 'km',
    get legend() { return lg([...KINDS.filter(k => k !== 'other' || this.all().some(w => w.kind === k)).map(k => [KIND[k][1], KIND[k][0] + ': ' + KIND[k][3]]), [C.red, T('no workout', 'يوم بلا تمرين')]]); },
    all() { return daysWith('workouts').flatMap(d => get('workouts', d).map((w, i, a) => ({ ...w, d, i, of: a.length }))); },
    heart: {
      name: T('Workout heart rate', 'نبض التمرين'), kind: 'workout',
      disc(d) {
        const ws = get('workouts', d) || [], z = [0, 0, 0];
        ws.forEach(w => (w.hz || []).forEach((v, i) => { z[i] += v; }));
        return { parts: [[z[0], 'low'], [z[1], 'mid'], [z[2], 'high']], tip: T(`heart low ${R(z[0])} min, middle ${R(z[1])} min, high ${R(z[2])} min`, `نبض منخفض ${R(z[0])} د، متوسط ${R(z[1])} د، مرتفع ${R(z[2])} د`) };
      },
      series(tile, day) {
        if (tile === 'hr' || tile === 'min') return null;           // these charts are the heart already
        if (day) {
          const list = get('workouts', day); if (!list) return null;
          const w = list.reduce((a, b) => ((b.km || 0) > (a.km || 0) ? b : a));
          if (tile === 'pace') return null;                          // per kilometre, not per minute
          const n = w.hrs.length; return w.hrs.map((v, i) => (v ? { x: (i + .5) / n, v, tip: R(i * (w.min || n) / n) + T(' min: ', ' د: ') + v + T(' bpm', ' نبضة') } : null));
        }
        if (tile === 'km') return daysWith('workouts').map(d => { const ws = get('workouts', d).filter(w => w.hr); return ws.length ? { x: dayX(d), v: R(sum(ws.map(w => w.hr * w.min)) / sum(ws.map(w => w.min))), tip: d + ': ' + R(sum(ws.map(w => w.hr * w.min)) / sum(ws.map(w => w.min))) + T(' bpm', ' نبضة') } : null; }).filter(Boolean);
        return this_all().filter(w => w.hr).map(w => ({ x: dayX(w.d + (w.of > 1 ? (w.i / w.of - .25) * .8 : 0)), v: w.hr, tip: w.d + ' ' + w.t + ': ' + w.hr + T(' bpm', ' نبضة') }));
      }
    },
    header() {
      const ws = this.all(), km = sum(ws.map(w => w.km || 0)), goal = D.goals.monthly_km, c = ctx(), by = { walk: 0, jog: 0, run: 0, other: 0 };
      ws.forEach(w => { by[kindOf(w)] += w.km || 0; });
      return { big: F(km), unit: T(`km of a ${goal} km goal · workouts on ${daysWith('workouts').length} of ${c.n} days`, `كم من هدف ${goal} · ${daysWith('workouts').length} يوم تمرين من ${c.n}`),
        bar: dist(['walk', 'jog', 'run'].map(k => [Math.min(100, by[k] / goal * 100), kCol(k)])),
        line: ws.length ? T(`Walking ${F(by.walk)} km · jogging ${F(by.jog)} · running ${F(by.run)}`, `مشي ${F(by.walk)} كم · هرولة ${F(by.jog)} · جري ${F(by.run)}`) : '' };
    },
    // a ring like the other sections, split into the day's walking, jogging and running minutes, in that order
    day(d) {
      const ws = get('workouts', d);
      if (!ws) return d <= lastDataDay() ? { color: C.red, tip: d + T(': no workout', ': لا تمرين') } : null;
      const m = [0, 0, 0, 0]; ws.forEach(w => { if (w.mix && sum(w.mix)) w.mix.forEach((x, i) => { m[i] += x; }); else m[KINDS.indexOf(kindOf(w))] += w.min || 1; });
      const t = sum(m) || 1, k = dayKind(ws);
      return { color: kCol(k), parts: KINDS.map((x, i) => [m[i] / t, kCol(x)]),
        tip: d + ': ' + F(sum(ws.map(w => w.km || 0)), 2) + T(' km · walking ', ' كم · مشي ') + R(m[0]) + T(' min, jogging ', ' د، هرولة ') + R(m[1]) + T(' min, running ', ' د، جري ') + R(m[2]) + T(' min', ' د') };
    },
    tiles: [['pace', T('Pace', 'البيس')], ['speed', T('Speed', 'السرعة')], ['max', T('Top speed', 'أعلى سرعة')], ['km', T('Distance', 'المسافة')], ['hr', T('Workout heart rate', 'نبض الجري')], ['min', T('Duration', 'مدة التمرين')]],
    values(day) {
      const ws = day ? get('workouts', day) || [] : this.all(); if (!ws.length) return {};
      const m = sum(ws.map(w => w.min || 0)), k = sum(ws.map(w => w.km || 0)), hr = ws.filter(w => w.hr), mx = ws.filter(w => w.max);
      const top = mx.length ? mx.reduce((a, b) => (b.max > a.max ? b : a)) : null;
      return { pace: k > .2 ? pace(m / k) + T(' /km', ' د/كم') : '—', speed: k > .2 ? F(60 / (m / k)) + T(' km/h', ' كم/س') : '—', max: top ? F(top.max) + T(' km/h', ' كم/س') : '—',
        km: F(k, day ? 2 : 1) + T(' km', ' كم'), hr: hr.length ? R(sum(hr.map(w => w.hr * w.min)) / sum(hr.map(w => w.min))) + T(' bpm', ' نبضة') : '—', min: R(m / ws.length) + T(' min', ' د') };
    },
    chart(tile, day) {
      const c = ctx();
      if (!day) {
        const ws = this.all();
        if (tile === 'km') {
          const goal = D.goals.monthly_km; let run = 0; const pts = [];
          for (let d = 1; d <= c.n; d++) {
            const list = get('workouts', d) || []; run += sum(list.map(w => w.km || 0));
            pts.push({ x: dayX(d), v: run, c: list.length ? kCol(dayKind(list)) : null, dot: !!list.length, tip: list.length ? d + ' ' + MONTHS[c.m - 1] + ': ' + F(run) + T(' km', ' كم') : null });
          }
          const hi = Math.max(goal * 1.2, Math.ceil(run / 50) * 50 + 20);
          let s = axes(0, hi) + hline(goal, 0, hi, NEUTRAL, T('Goal ', 'الهدف ') + goal) + line(pts.map(p => ({ ...p, c: null })), 0, hi, NEUTRAL);
          pts.filter(p => p.dot).forEach(p => { s += `<circle cx="${X0 + (X1 - X0) * p.x}" cy="${sy(p.v, 0, hi)}" r="3.5" fill="${p.c}"><title>${esc(p.tip)}</title></circle>`; });
          const hit = pts.findIndex(p => p.v >= goal);
          if (hit >= 0) s += `<circle cx="${X0 + (X1 - X0) * dayX(hit + 1)}" cy="${sy(pts[hit].v, 0, hi)}" r="6" fill="none" stroke="${NEUTRAL}" stroke-width="1.5"/>` + tx(X0 + (X1 - X0) * dayX(hit + 1), sy(pts[hit].v, 0, hi) - 10, T('reached on ', 'بلغته ') + (hit + 1) + ' ' + MONTHS[c.m - 1], 'middle', C.text);
          return { title: T('Distance through the month against the goal · each dot is a workout in its kind\'s colour', 'المسافة المتراكمة خلال الشهر مقابل الهدف · كل نقطة تمرين بلون نوعه'), svg: s + dayLabels() };
        }
        if (!ws.length) return { title: T('Workouts this month', 'التمارين في الشهر'), empty: T('No workouts this month', 'لا تمارين في هذا الشهر') };
        const M = {
          pace: [T('Pace of each workout · the line rises as you go faster', 'البيس في كل تمرين · الخط يرتفع كلما أسرعت'), w => (w.pace ? 60 / w.pace : null), 3, 12, v => pace(60 / v) + T(' /km', ' د/كم'), true],
          speed: [T('Average speed of each workout (km/h)', 'متوسط السرعة في كل تمرين (كم/س) · الخط يرتفع كلما أسرعت'), w => (w.pace ? 60 / w.pace : null), 3, 12, v => F(v) + T(' km/h', ' كم/س'), true],
          max: [T('Top speed of each workout (km/h)', 'أعلى سرعة في كل تمرين (كم/س)'), w => w.max, 0, 18, v => F(v) + T(' km/h', ' كم/س')],
          hr: [T('Average heart rate of each workout', 'متوسط النبض في كل تمرين'), w => w.hr, 60, 200, v => R(v) + T(' bpm', ' نبضة')],
          min: [T('Length of each workout (minutes)', 'مدة كل تمرين (دقيقة)'), w => w.min, 0, nice(Math.max(40, ...ws.map(w => w.min || 0))), v => R(v) + T(' min', ' د')] }[tile];
        const pts = ws.map(w => { const v = M[1](w); return v == null ? undefined : { x: dayX(w.d + (w.of > 1 ? (w.i / w.of - .25) * .8 : 0)), v, c: kCol(kindOf(w)), tip: w.d + ' ' + MONTHS[c.m - 1] + ' ' + w.t + ' · ' + KIND[kindOf(w)][0] + ': ' + M[4](v) }; }).filter(Boolean);
        const ax = M[5] ? paceAxis(M[2], M[3]) : axes(M[2], M[3], v => R(v));
        return { title: M[0] + T(' · the dot\'s colour is the kind', ' · لون النقطة نوع التمرين'), svg: ax + line(pts, M[2], M[3], C.grey, { dots: true, r: 3.5 }) + dayLabels() };
      }
      const list = get('workouts', day); if (!list) return { title: dayName(day), empty: T('No workout on this day', 'لا تمرين في هذا اليوم') };
      const w = list.reduce((a, b) => ((b.km || 0) > (a.km || 0) ? b : a)), sp = w.spd, n = sp.length, step = (w.min || n) / Math.max(1, n);
      const more = (list.length > 1 ? T(` · the longest of the day's ${list.length}`, ` · أطول تمارين اليوم (${list.length})`) : '') + ' · ' + KIND[kindOf(w)][0] + (w.mix && sum(w.mix) ? T(` (walking ${R(w.mix[0])} min, jogging ${R(w.mix[1])}, running ${R(w.mix[2])})`, ` (مشي ${R(w.mix[0])} د، هرولة ${R(w.mix[1])} د، جري ${R(w.mix[2])} د)`) : '');
      const minutes = () => { let s = ''; for (let i = 0; i < n; i += Math.max(1, Math.ceil(n / G.minutes))) s += tx(X0 + (X1 - X0) * (i + .5) / n, Y0 + 16, R(i * step) + T(' min', ' د')); return s; };
      const perMin = (vals, col, tip) => vals.map((v, i) => (v ? { x: (i + .5) / n, v, c: col(v), tip: R(i * step) + T(' min: ', ' د: ') + tip(v) } : null));
      if (tile === 'pace') {
        if (!w.splits.length) return { title: T('Time of each kilometre', 'زمن كل كيلو'), empty: T('No kilometre times in this workout', 'لا أزمنة للكيلو في هذا التمرين') };
        const k = w.splits.length, pts = w.splits.map((x, i) => ({ x: k > 1 ? i / (k - 1) : .5, v: 3600 / x, c: kCol(speedKind(3600 / x)), tip: T('km ', 'كم ') + (i + 1) + ': ' + pace(x / 60) + T(' /km', ' د/كم') }));
        let s = paceAxis(3, 12) + line(pts, 3, 12, C.grey, { dots: true, r: 4 });
        pts.forEach((p, i) => { if (k <= G.marks || i % Math.ceil(k / G.marks) === 0) s += tx(X0 + (X1 - X0) * p.x, Y0 + 16, T('km ', 'كم ') + (i + 1)); });
        return { title: T('Time of each kilometre · the line rises as you go faster', 'زمن كل كيلو · الخط يرتفع كلما أسرعت') + more, svg: s };
      }
      if (tile === 'speed' || tile === 'max') {
        if (!sp.some(x => x)) return { title: T('Speed through the workout', 'السرعة خلال التمرين'), empty: T('The file has no speed for this workout', 'لا سلسلة سرعة في هذا التمرين') };
        const hi = Math.max(12, Math.ceil(Math.max(...sp) + 1));
        let s = paceAxis(0, hi) + line(perMin(sp, v => kCol(speedKind(v)), v => F(v) + T(' km/h', ' كم/س')), 0, hi, C.grey);
        if (tile === 'max') s += mark(sp, Math.max(...sp), 0, hi, NEUTRAL, F(Math.max(...sp)) + T(' km/h', ' كم/س'));
        return { title: (tile === 'max' ? T('Speed minute by minute; the dot is the top', 'السرعة دقيقة بدقيقة، والنقطة أعلاها') : T('Speed minute by minute, coloured by kind', 'السرعة دقيقة بدقيقة، ولون الخط نوع كل دقيقة')) + more, svg: s + minutes() };
      }
      if (tile === 'km') { let run = 0; const cum = sp.map(v => (run += (v || 0) * step / 60)), hi = Math.ceil((w.km || run) + 1); return { title: T('Distance through the workout (km)', 'المسافة خلال التمرين (كم)') + more, svg: axes(0, hi, F) + line(cum.map((v, i) => ({ x: (i + .5) / n, v, tip: R(i * step) + T(' min: ', ' د: ') + F(v, 2) + T(' km', ' كم') })), 0, hi, NEUTRAL) + minutes() }; }
      if (!w.hrs.some(x => x)) return { title: T('Heart rate through the workout', 'النبض خلال التمرين'), empty: T('The file has no heart rate for this workout', 'لا سلسلة نبض في هذا التمرين') };
      const ZN = [[60, 130, C.yellow, T('easy under 130', 'هادئ أقل من 130')], [130, 150, C.light, T('aerobic 130-149', 'هوائي 130-149')], [150, 170, C.green, T('hard 150-169', 'قوي 150-169')], [170, 200, '#E24B4A', T('top 170+', 'أقصى 170+')]];
      const zone = v => ZN.findIndex(z => v < z[1]) < 0 ? 3 : ZN.findIndex(z => v < z[1]);
      let s = ZN.map(z => `<rect x="${X0}" y="${sy(z[1], 60, 200)}" width="${X1 - X0}" height="${sy(z[0], 60, 200) - sy(z[1], 60, 200)}" fill="${z[2]}" opacity=".1"/>`).join('') + axes(60, 200, v => R(v));
      if (tile === 'hr') return { title: T('Heart rate through the workout over the effort zones', 'النبض خلال التمرين، والخلفية مناطق الجهد') + more, svg: s + line(perMin(w.hrs, () => C.red, v => v + T(' bpm', ' نبضة')).map(p => p && { ...p, c: null }), 60, 200, C.red) + minutes() };
      const z = [0, 0, 0, 0]; w.hrs.forEach(v => { if (v) z[zone(v)] += step; });
      return { title: T('Heart rate minute by minute in its zone\'s colour · ', 'النبض دقيقة بدقيقة بلون منطقة جهده · ') + ZN.map((x, i) => x[3] + ' ' + R(z[i]) + T(' min', ' د')).join(T(', ', '، ')), svg: s + line(perMin(w.hrs, v => ZN[zone(v)][2], v => v + T(' bpm', ' نبضة')), 60, 200, C.grey) + minutes() };
    }
  };

  // ------------------------------------------------------------ 2. steps
  const S = {
    title: T('Steps', 'الخطوات'), icon: 'shoe', iconBg: '#9FE1CB', iconFg: '#085041', color: C.teal,
    header() {
      const ds = daysWith('steps'), avg = mean(ds.map(d => get('steps', d).steps)) || 0, goal = D.goals.steps;
      return { big: N0(avg), unit: T(`steps a day of a ${goal.toLocaleString('en')} goal · reached on ${ds.filter(d => get('steps', d).steps >= goal).length} of ${ds.length} days`, `خطوة يوميًا من هدف ${goal.toLocaleString('en')} · بلغته ${ds.filter(d => get('steps', d).steps >= goal).length} من ${ds.length} يومًا`), bar: `<div style="color:${C.green}">${bar(avg / goal * 100)}</div>` };
    },
    day(d) { const s = get('steps', d); if (!s) return null; const p = s.steps / D.goals.steps; return { pct: p, color: p >= 1 ? C.green : p >= .5 ? C.yellow : C.red, tip: d + ': ' + N0(s.steps) + T(' steps · ', ' خطوة · ') + R(p * 100) + T('% of the goal', '% من الهدف') }; },
    fixedTiles: [['steps', T('Steps', 'الخطوات')], ['km', T('Distance', 'المسافة')], ['cal', T('Active calories', 'السعرات النشطة')], ['sit', T('Longest sitting', 'أطول جلوس')]],
    heart: {
      name: T('Walking heart rate', 'نبض المشي'), kind: 'walk',
      disc(d) { const s = get('steps', d), v = s && s.hr; return v ? { parts: [[1, hLevel('walk', v)]], tip: T('walking heart rate ', 'نبض المشي ') + R(v) } : null; },
      series(tile, day) {
        if (day) return dayHeart(day);
        const ds = daysWith('steps').filter(d => get('steps', d).state);
        return ds.length ? hourHeart(ds, (d, h) => get('steps', d).state[h] === 'm') : daysWith('steps').map(d => { const v = get('steps', d).hr; return v ? { x: dayX(d), v } : null; });
      }
    },
    values(day) {
      const ds = day ? (get('steps', day) ? [get('steps', day)] : []) : daysWith('steps').map(d => get('steps', d)); if (!ds.length) return {};
      const m = f => mean(ds.map(f).filter(x => x != null));
      const sit = m(s => s.longest_sit);
      return { steps: N0(m(s => s.steps)), km: F(m(s => s.km)) + T(' km', ' كم'), cal: N0(m(s => s.cal)), sit: sit == null ? '—' : F(sit, day ? 0 : 1) + T(' h', ' ساعة') };
    },
    chart(tile, day) {
      const COL = { m: C.teal, i: C.grey, s: C.purple, n: C.none }, legend = lg([[C.teal, T('moving', 'تتحرك')], [C.grey, T('sitting (under 60 steps)', 'جالس (أقل من 60 خطوة)')], [C.purple, T('asleep', 'نائم')], ...(daysWith('steps').some(d => (get('steps', d).state || '').includes('n')) ? [[C.none, T('nothing measured', 'بلا قراءة')]] : [])]);
      if (day) {
        const s = get('steps', day); if (!s) return { title: dayName(day), empty: T('No steps on this day', 'لا بيانات خطوات لهذا اليوم'), legend };
        if (!s.state) return { title: dayName(day) + ' · ' + N0(s.steps) + T(' steps', ' خطوة'), empty: T('No hour-by-hour detail for this day', 'لا تفصيل ساعة بساعة لهذا اليوم') };
        const hi = nice(Math.max(400, ...s.hours));
        const g = axes(0, hi, v => N0(v)) + line(s.hours.map((v, h) => ({ x: (h + .5) / 24, v, c: COL[s.state[h]], tip: H12(h) + ': ' + N0(v) + T(' steps', ' خطوة') + (s.state[h] === 's' ? T(' · asleep', ' · نائم') : s.state[h] === 'i' ? T(' · sitting', ' · جالس') : '') })), 0, hi, C.teal, { dots: true, r: 3.5 });
        return { title: T(`${dayName(day)}, hour by hour · moving ${s.moving} h, sitting ${s.sitting} h, longest sitting ${s.longest_sit} h in a row · the dot's colour is what you were doing`, `يومك ساعة بساعة · ${dayName(day)} · تحركت ${s.moving} ساعات وجلست ${s.sitting} ساعات، وأطول جلوس ${s.longest_sit} ساعات متصلة · لون النقطة حالتك`), svg: g + hours(), legend };
      }
      const all = daysWith('steps').map(d => get('steps', d)), ds = all.filter(s => s.state);
      if (!ds.length) {
        if (!all.length) return { title: T('Steps', 'الخطوات'), empty: T('No steps this month', 'لا بيانات خطوات في هذا الشهر') };
        return { title: T('Steps every day · the dashed line is the goal, ', 'الخطوات كل يوم · المتقطع هدف ') + D.goals.steps.toLocaleString('en') + T(' (no hourly detail this month)', ' (لا تفصيل ساعة بساعة في هذا الشهر)'), svg: monthLine(d => { const x = get('steps', d); return x ? x.steps : null; }, 0, nice(Math.max(D.goals.steps * 1.1, ...all.map(x => x.steps))), C.teal, N0) + hline(D.goals.steps, 0, nice(Math.max(D.goals.steps * 1.1, ...all.map(x => x.steps))), C.red) };
      }
      const per = [...Array(24)].map((_, h) => { const cnt = { m: 0, i: 0, s: 0, n: 0 }; ds.forEach(s => cnt[s.state[h]]++); return { a: mean(ds.map(s => s.hours[h])), cnt }; });
      const hi = nice(Math.max(100, ...per.map(p => p.a)));
      const most = cnt => ['m', 'i', 's', 'n'].reduce((a, b) => (cnt[b] > cnt[a] ? b : a));
      const g = axes(0, hi, v => N0(v)) + line(per.map((p, h) => ({ x: (h + .5) / 24, v: p.a, c: COL[most(p.cnt)], tip: T(`${H12(h)} · ${N0(p.a)} steps on average · moving on ${p.cnt.m} days, sitting on ${p.cnt.i}, asleep on ${p.cnt.s}`, `${H12(h)} · متوسط ${N0(p.a)} خطوة · تتحرك ${p.cnt.m} يومًا، جالس ${p.cnt.i}، نائم ${p.cnt.s}`) })), 0, hi, C.teal, { dots: true, r: 3.5 });
      const mv = mean(ds.map(s => s.moving)), si = mean(ds.map(s => s.sitting));
      const best = per.map((p, h) => [h, p.a]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => H12(x[0])).join(T(' and ', ' و'));
      const idle = per.map((p, h) => [h, p.cnt.i / ds.length]).filter(x => x[1] >= .5).map(x => x[0]); const runs = []; let r = null;
      idle.forEach(h => { if (r && h === r[1] + 1) r[1] = h; else { r = [h, h]; runs.push(r); } });
      const idleTxt = runs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, 2).map(([a, b]) => H12(a) + T(' to ', ' إلى ') + H12((b + 1) % 24)).join(T(', and from ', '، ومن '));
      return { title: T(`Your average day, hour by hour · moving ${F(mv)} h, sitting ${F(si)} h · most steps at ${best}`, `متوسط يومك ساعة بساعة (لون النقطة حالتك في أغلب الأيام) ·تتحرك ${F(mv)} ساعات وتجلس ${F(si)} ساعات يوميًا · أكثر مشيك ${best}`) + (idleTxt ? T(` · stillest from ${idleTxt}`, ` · أكثر خمولك من ${idleTxt}`) : ''), svg: g + hours(), legend };
    }
  };

  // ------------------------------------------------------------ 3. sleep
  const STAGE = { 1: [T('Awake', 'مستيقظ'), C.amber, 3], 3: [T('Light', 'خفيف'), C.light, 1], 4: ['REM', C.rem, 2], 5: [T('Deep', 'عميق'), C.deep, 0], 6: [T('Asleep', 'نائم'), C.nap, 1] };
  const staged = s => s.m && s.m[3] + s.m[4] + s.m[5] > 0;          // a night whose stages are known, not only that it was sleep
  const SL = {
    title: T('Sleep', 'النوم'), icon: 'moon', iconBg: '#CECBF6', iconFg: '#3C3489', color: C.sleep,
    nights() { return daysWith('sleep').filter(d => get('sleep', d).main); },
    heart: {
      name: T('Sleeping heart rate', 'نبض النوم'), kind: 'sleep',
      disc(d) { const v = (get('heart', d) || {}).sleep; return v ? { parts: [[1, hLevel('sleep', v)]], tip: T('sleeping heart rate ', 'نبض النوم ') + R(v) } : null; },
      series(tile, day) {
        if (day) { const s = get('sleep', day); return s && s.runs.length ? dayHeart(day) : null; }
        if (tile === 'time') return null;
        return daysWith('sleep').map(d => { const v = (get('heart', d) || {}).sleep; return v ? { x: dayX(d), v: R(v), tip: d + T(': sleeping heart rate ', ': نبض النوم ') + R(v) } : null; }).filter(Boolean);
      }
    },
    header() {
      const ns = this.nights(), avg = mean(ns.map(d => get('sleep', d).main)) || 0, goal = D.goals.sleep_hours * 60;
      return { big: F(avg / 60), unit: T(`hours a night of a ${D.goals.sleep_hours} h goal · reached on ${ns.filter(d => get('sleep', d).main >= goal).length} of ${ns.length} nights`, `ساعة يوميًا من هدف ${D.goals.sleep_hours} · بلغته ${ns.filter(d => get('sleep', d).main >= goal).length} من ${ns.length} ليلة`), bar: `<div style="color:${C.sleep}">${bar(avg / goal * 100)}</div>` };
    },
    day(d) { const s = get('sleep', d); if (!s || !s.main) return null; const h = s.main / 60; return { pct: h / D.goals.sleep_hours, color: h >= D.goals.sleep_hours ? C.green : h >= 5 ? C.yellow : C.red, tip: d + ': ' + F(h) + T(' h', ' ساعة') }; },
    tiles: [['dur', T('Time asleep', 'مدة النوم')], ['awake', T('Awake at night', 'الاستيقاظ')], ['deep', T('Deep (20-60)', 'العميق (20-60)')], ['light', T('Light (under 55)', 'الخفيف (أقل من 55)')], ['rem', 'REM (10-30)'], ['time', T('Usual hours', 'وقت نومك المعتاد')]],
    values(day) {
      const ds = day ? (get('sleep', day) && get('sleep', day).main ? [get('sleep', day)] : []) : this.nights().map(d => get('sleep', d)); if (!ds.length) return {};
      const t = sum(ds.map(s => s.main)), st = ds.filter(staged), pc = c => (st.length ? R(100 * sum(st.map(s => s.m[c])) / sum(st.map(s => s.main))) + '%' : '—');
      return { dur: F(t / ds.length / 60) + T(' h', ' س'), awake: st.length ? R(mean(st.map(s => s.m[1]))) + T(' min', ' د') : '—', deep: pc(5), light: pc(3), rem: pc(4), time: day ? this.block(day) : this.usual() };
    },
    block(day) {          // the day's longest stretch of sleep (awake gaps under 30 minutes join it)
      const sd = get('sleep', day) || { runs: [] }, runs = sd.runs.filter(r => r[1] !== 1);
      if (!runs.length) return sd.bed && sd.wake ? LRM + sd.bed + ' – ' + sd.wake : '—';
      let best = null, cur = null;
      runs.forEach(([st, , n]) => { if (cur && st - cur[1] <= 30) cur[1] = st + n; else cur = [st, st + n]; if (!best || cur[1] - cur[0] > best[1] - best[0]) best = cur; });
      return LRM + clock(best[0]) + ' – ' + clock(best[1] % 1440);
    },
    hourCounts(ns) {     // per hour, the number of days asleep in it (minute stages, or bed to wake on older nights)
      const cnt = new Array(24).fill(0);
      ns.forEach(d => { const s = get('sleep', d), hs = new Set();
        if (s.runs.length) s.runs.forEach(([st, c, n]) => { if (c !== 1) for (let m = st; m < st + n; m += 10) hs.add(Math.floor(m / 60)); });
        else if (s.bed && s.wake) { let m = toMin(s.bed), e = toMin(s.wake); if (e <= m) e += 1440; for (; m < e; m += 10) hs.add(Math.floor(m / 60) % 24); }
        hs.forEach(h => cnt[h]++); });
      return cnt;
    },
    usual() {            // the hours asleep on at least half of the month's days, longest stretch
      const ns = daysWith('sleep'); if (!ns.length) return '—';
      const cnt = this.hourCounts(ns);
      const on = cnt.map(x => x >= ns.length / 2); let best = null;
      for (let h = 0; h < 24; h++) if (on[h]) { let e = h; while (e + 1 < 24 && on[e + 1]) e++; if (!best || e - h > best[1] - best[0]) best = [h, e]; h = e; }
      return best ? H12(best[0]) + ' – ' + H12((best[1] + 1) % 24) : T('varies', 'متغيّر');
    },
    chart(tile, day) {
      const legend = lg([[C.deep, T('Deep', 'عميق')], [C.light, T('Light', 'خفيف')], [C.rem, 'REM'], [C.amber, T('Awake', 'مستيقظ')], [C.nap, T('Asleep, stage not known', 'نائم بلا مرحلة معروفة')]]);
      if (day) {
        const s = get('sleep', day); if (!s || (!s.runs.length && !s.main)) return { title: dayName(day), empty: T('No sleep recorded on this day', 'لا نوم مسجل في هذا اليوم'), legend };
        if (!s.runs.length) {         // no minute stages on older nights: the week around it, the chosen night ringed
          const c = ctx(), wk = []; for (let d = Math.max(1, day - 3); d <= Math.min(c.n, day + 3); d++) wk.push(d);
          const pts = wk.map((d, i) => { const x = get('sleep', d); return x && x.main ? { x: wk.length > 1 ? i / (wk.length - 1) : .5, v: x.main / 60, tip: d + ' ' + MONTHS[c.m - 1] + ': ' + F(x.main / 60) + T(' h', ' ساعة'), d } : null; });
          let g = axes(0, 12, F) + hline(D.goals.sleep_hours, 0, 12, C.red) + line(pts, 0, 12, C.sleep, { dots: true, r: 3.5 });
          pts.forEach((p, i) => { if (!p) return; const x = X0 + (X1 - X0) * p.x; g += tx(x, Y0 + 16, wk[i]); if (p.d === day) g += `<circle cx="${x}" cy="${sy(p.v, 0, 12)}" r="7" fill="none" stroke="${C.text}" stroke-width="1.5"/>`; });
          return { title: dayName(day) + ' · ' + F(s.main / 60) + T(' h', ' ساعة') + (s.bed ? T(' from ', ' من ') + s.bed + T(' to ', ' إلى ') + s.wake : '') + T(' · the nights around it (this night has no stages)', ' · مدة نومك في الليالي حولها (لا مراحل دقيقة بدقيقة لهذه الليلة)'), svg: g };
        }
        // the night as one stepped line: deep at the bottom, then light, REM, and awake at the top
        const hl = { deep: 5, light: 3, rem: 4 }[tile], lo = -.5, hi = 3.5; let g = '';
        [T('Deep', 'عميق'), T('Light', 'خفيف'), 'REM', T('Awake', 'مستيقظ')].forEach((n, i) => { g += `<line x1="${X0}" x2="${X1}" y1="${sy(i, lo, hi)}" y2="${sy(i, lo, hi)}" stroke="${C.grid}"/>` + tx(X0 - 5, sy(i, lo, hi) + 4, n, 'end'); });
        const pts = []; let end = null;
        s.runs.forEach(([st, c, n]) => {
          const [name, col, lv] = STAGE[c], dim = !!hl && hl !== c;
          if (end != null && st > end + 1) pts.push(null);
          pts.push({ x: st / 1440, v: lv, c: col, dim, tip: name + ' ' + clock(st) + ' · ' + n + T(' min', ' د') }, { x: (st + n) / 1440, v: lv, c: col, dim, dot: false });
          end = st + n;
        });
        g += line(pts, lo, hi, C.sleep, { area: false });
        return { title: T(`${dayName(day)}, midnight to midnight · your sleep minute by minute`, `${dayName(day)} من 12 ص إلى 12 ص · مراحل نومك دقيقة بدقيقة`) + (hl ? T(' (the chosen stage in its colour)', ' (المرحلة المختارة بلونها)') : ''), svg: g + hours(), legend };
      }
      if (!this.nights().length) return { title: T('Sleep', 'النوم'), empty: T('No sleep recorded this month', 'لا نوم مسجل في هذا الشهر'), legend };
      const v = (d, f) => { const s = get('sleep', d); return s && s.main ? f(s) : null; };
      if (tile === 'dur') return { title: T(`Hours asleep every night · the line is the ${D.goals.sleep_hours} h goal`, `مدة النوم كل يوم (ساعات) · الخط هدف ${D.goals.sleep_hours}`), svg: monthLine(d => v(d, s => s.main / 60), 0, 12, C.sleep, F) + hline(D.goals.sleep_hours, 0, 12, C.red) };
      if (tile === 'awake') return { title: T('Minutes awake in the night', 'دقائق استيقاظك في كل ليلة'), svg: monthLine(d => v(d, s => (staged(s) ? s.m[1] : null)), 0, 120, C.amber, x => R(x) + T(' min', ' د'), x => R(x)) };
      const P = { deep: [5, T('deep sleep', 'العميق'), 20, 60, 70], light: [3, T('light sleep', 'الخفيف'), 0, 55, 80], rem: [4, 'REM', 10, 30, 50] }[tile];
      if (P) {
        const col = x => (x >= P[2] && x <= P[3] ? C.green : C.yellow);
        return { title: T(`Share of ${P[1]} every night · green is the usual range, ${P[2] ? P[2] + '-' : 'under '}${P[3]}%`, `نسبة ${P[1]} كل يوم · الأخضر ضمن النطاق المعتاد ${P[2] ? P[2] + '-' : 'أقل من '}${P[3]}%`), svg: monthLine(d => v(d, s => (staged(s) ? 100 * s.m[P[0]] / s.main : null)), 0, P[4], col, x => R(x) + '%') };
      }
      const ns = daysWith('sleep'), cnt = this.hourCounts(ns);
      return { title: T('When you sleep · the line is the share of days you were asleep in that hour', 'متى تنام خلال يومك · ارتفاع الخط نسبة الأيام التي كنت فيها نائمًا في تلك الساعة'), svg: hourLine(cnt.map(x => 100 * x / ns.length), 0, 100, () => C.sleep, x => R(x) + '%') };
    }
  };

  // ------------------------------------------------------------ 4. heart
  const REST_Y = C.yellow, hrCol = v => (!v ? null : v < 70 ? C.green : v < 80 ? REST_Y : C.red);
  const sitting = d => { const s = get('steps', d); return s && s.state ? s.state : null; };
  const restBins = d => { const st = sitting(d), q = (get('heart', d) || {}).q || []; return st ? q.filter((v, i) => v && st[Math.floor(i / 4)] === 'i') : null; };
  const restOf = d => { const h = get('heart', d); if (!h) return null; return h.restAwake != null ? h.restAwake : (sitting(d) ? null : h.avg); };
  const HR = {
    title: T('Heart', 'القلب'), icon: 'heart', iconBg: '#F7C1C1', iconFg: '#791F1F', color: C.red,
    legend: lg([[C.green, T('ideal, 69 or less', 'مثالي 69 فأقل')], [REST_Y, T('watch, 70-79', 'انتبه 70-79')], [C.red, T('high, 80+', 'مرتفع 80+')]]) + T('<span>your heart while sitting awake</span>', '<span>نبضك وأنت جالس مستيقظ</span>'),
    header() {
      const ds = daysWith('heart').filter(d => restOf(d)), avg = mean(ds.map(restOf)), under = ds.filter(d => restOf(d) < 70).length, old = ds.some(d => !sitting(d));
      return { big: avg ? R(avg) : '—', unit: T(`bpm at rest, sitting · aim under 70 · reached on ${under} of ${ds.length} days`, `نبض راحتك وأنت جالس · هدفك تحت 70 · حققته ${under} من ${ds.length} يومًا`), bar: `<div style="color:${C.green}">${bar(ds.length ? under / ds.length * 100 : 0)}</div>`,
        line: old ? T('Days with no hourly detail count the whole day\'s average', 'في الأيام التي لا تفصيل فيها يُحسب متوسط اليوم كله') : '' };
    },
    day(d) { const v = restOf(d); return v ? { color: hrCol(v), tip: d + T(': resting ', ': نبض الراحة ') + R(v) + (sitting(d) ? '' : T(' (whole day\'s average)', ' (متوسط اليوم كله)')) } : null; },
    get tiles() { return [['avg', T('Resting, sitting', 'نبض الراحة')], ['rest', T('Resting, by the watch', 'نبض الراحة من الساعة')], ['max', T('Highest sitting', 'أعلى نبض راحة')], ['min', T('Lowest sitting', 'أدنى نبض راحة')], ['sleep', T('Sleeping heart rate', 'نبض النوم')], ['al', T('High alerts', 'تنبيهات الارتفاع')]].filter(t => t[0] !== 'al' || (D.has || []).includes('alerts')); },
    values(day) {
      const days = day ? (get('heart', day) ? [day] : []) : daysWith('heart'); if (!days.length) return {};
      const ds = days.map(d => get('heart', d)), g = k => ds.map(h => h[k]).filter(x => x != null), u = T(' bpm', ' نبضة');
      const rv = days.map(restOf).filter(x => x), bins = days.flatMap(d => restBins(d) || []);
      return { avg: rv.length ? R(mean(rv)) + u : '—', rest: g('rest').length ? R(mean(g('rest'))) + u : '—', max: bins.length ? Math.max(...bins) + u : '—',
        min: bins.length ? Math.min(...bins) + u : '—', sleep: g('sleep').length ? R(mean(g('sleep'))) + u : '—', al: sum(ds.map(h => h.alerts.length)) + (day ? T(' alerts', ' تنبيه') : T(' this month', ' في الشهر')) };
    },
    chart(tile, day) {
      const refs = (lo, hi) => hline(70, lo, hi, C.green, '70') + hline(80, lo, hi, C.red, '80');
      if (day) {
        const h = get('heart', day); if (!h) return { title: dayName(day), empty: T('No heart rate on this day', 'لا قراءات نبض لهذا اليوم') };
        if (!h.q.some(x => x)) return { title: dayName(day) + (h.avg ? T(' · day\'s average ', ' · متوسط اليوم ') + R(h.avg) : ''), empty: T('No detailed heart rate on this day', 'لا قراءات نبض تفصيلية لهذا اليوم') };
        const st = sitting(day), lo = 40, hi = 140, rb = restBins(day) || [];
        let g = axes(lo, hi) + asleepBands(day) + refs(lo, hi);
        if (!st) g += binLine(h.q, lo, hi, hrCol, 15, v => v + T(' bpm', ' نبضة'));
        else g += line(h.q.map((v, i) => (!v ? null : { x: (i + .5) / 96, v, c: hrCol(v), dim: st[Math.floor(i / 4)] !== 'i', tip: clock(i * 15) + ' · ' + v + T(' bpm', ' نبضة') + (st[Math.floor(i / 4)] === 'i' ? T(' · sitting', ' · جالس') : '') })), lo, hi, C.grey);
        if (tile === 'max' && rb.length) g += mark(h.q.map((v, i) => (st && st[Math.floor(i / 4)] === 'i' ? v : 0)), Math.max(...rb), lo, hi, C.red, T('highest sitting ', 'أعلى جالسًا ') + Math.max(...rb));
        if (tile === 'min' && rb.length) g += mark(h.q.map((v, i) => (st && st[Math.floor(i / 4)] === 'i' ? v : 0)), Math.min(...rb), lo, hi, C.blue, T('lowest sitting ', 'أدنى جالسًا ') + Math.min(...rb));
        if (tile === 'rest' && h.rest) g += hline(h.rest, lo, hi, C.light, T('Resting ', 'الراحة ') + h.rest);
        if (tile === 'al') h.alerts.forEach(([t, v]) => { const x = X0 + (X1 - X0) * (toMin(t) + 7) / 1440; g += `<circle cx="${x}" cy="${sy(v, lo, hi)}" r="6" fill="${C.red}"><title>${t}: ${v}</title></circle>`; });
        return { title: T(`Your heart on ${dayName(day)}, every quarter of an hour`, `نبضك في ${dayName(day)} · كل ربع ساعة`) + (st ? T('; clear while sitting, faint while walking or asleep', '، والواضح أوقات جلوسك والباهت مشي أو نوم') + (rb.length ? T(' · sitting average ', ' · متوسط جلوسك ') + R(mean(rb)) : '') : '') + (tile === 'al' ? T(` · ${h.alerts.length} alerts`, ` · ${h.alerts.length} تنبيه`) : ''), svg: g + hours() };
      }
      const ds = daysWith('heart'); if (!ds.length) return { title: T('Heart', 'القلب'), empty: T('No heart rate this month', 'لا قراءات نبض في هذا الشهر') };
      const detailed = ds.filter(d => sitting(d) && get('heart', d).q.some(x => x));
      if (tile === 'avg') {
        if (!detailed.length) return { title: T('Average heart rate every day (no hourly detail this month, so it is the whole day)', 'متوسط نبضك كل يوم (لا تفصيل ساعة بساعة في هذا الشهر، فهو اليوم كله لا الجلوس وحده)'), svg: monthLine(restOf, 50, 110, hrCol, x => R(x)) + refs(50, 110) };
        const per = [...Array(24)].map((_, hh) => mean(detailed.flatMap(d => sitting(d)[hh] === 'i' ? get('heart', d).q.slice(hh * 4, hh * 4 + 4).filter(x => x) : [])));
        return { title: T('Your heart while sitting, through the average day · a dot for each hour', 'نبضك وأنت جالس خلال اليوم في المتوسط · نقطة لكل ساعة، ولونها بحسب قاعدتك'), svg: hourLine(per, 50, 110, hrCol, v => R(v)) + refs(50, 110) };
      }
      const v = k => d => { const h = get('heart', d); return h ? h[k] : null; };
      if (tile === 'rest') return { title: T('Resting heart rate by the watch, every day', 'نبض الراحة كما حسبته الساعة كل يوم'), svg: monthLine(v('rest'), 40, 100, hrCol, x => R(x)) + refs(40, 100) };
      if (tile === 'max' || tile === 'min') {
        const f = tile === 'max' ? Math.max : Math.min;
        if (!detailed.length) return { title: (tile === 'max' ? T('Highest', 'أعلى') : T('Lowest', 'أدنى')) + T(' heart rate every day (the whole day: no hourly detail this month)', ' نبض كل يوم (اليوم كله: لا تفصيل للجلوس في هذا الشهر)'), svg: monthLine(v(tile), tile === 'max' ? 40 : 30, tile === 'max' ? 200 : 100, tile === 'max' ? C.red : C.blue, x => R(x)) };
        return { title: (tile === 'max' ? T('Highest', 'أعلى') : T('Lowest', 'أدنى')) + T(' heart rate while sitting, every day', ' نبضك وأنت جالس كل يوم'), svg: monthLine(d => { const b = restBins(d); return b && b.length ? f(...b) : null; }, 40, 130, hrCol, x => R(x)) + refs(40, 130) };
      }
      if (tile === 'sleep') return { title: T('Average heart rate asleep, every night', 'متوسط نبضك أثناء النوم كل ليلة'), svg: monthLine(v('sleep'), 40, 100, v2 => hCol('sleep', hLevel('sleep', v2)), x => R(x)) };
      const tot = sum(ds.map(d => get('heart', d).alerts.length));
      return { title: T('The watch\'s alerts of a high heart rate at rest, every day', 'تنبيهات الساعة لنبض مرتفع وأنت مرتاح، كل يوم'), svg: monthLine(d => { const h = get('heart', d); return h && h.alerts.length ? h.alerts.length : null; }, 0, 5, C.red, x => R(x)) + (tot ? '' : note(T('No alerts this month', 'لم تُسجَّل تنبيهات هذا الشهر'))) };
    }
  };

  // ------------------------------------------------------------ 5. wrist temperature: one figure a night, read against the usual
  const dCol = v => (v == null ? C.grey : v > .5 ? C.yellow : v < -.5 ? C.blue : C.green);
  const TP = {
    title: T('Wrist temperature', 'حرارة المعصم'), icon: 'temp', iconBg: '#F0997B', iconFg: '#4A1B0C', color: '#D85A30',
    legend: lg([[C.blue, T('cooler than usual', 'أبرد من معتادك')], [C.green, T('usual', 'معتادك')], [C.yellow, T('warmer than usual', 'أدفأ من معتادك')]]),
    header() {
      const ds = daysWith('temp').map(d => get('temp', d)), known = ds.filter(t => t.dev != null), near = known.filter(t => Math.abs(t.dev) <= .5).length;
      return { big: ds.length ? F(mean(ds.map(t => t.avg))) + '°' : '—', unit: T(`in sleep · near your usual on ${near} of ${known.length} nights`, `أثناء النوم · قريبة من معتادك في ${near} من ${known.length} ليلة`),
        bar: `<div style="color:${C.green}">${bar(known.length ? near / known.length * 100 : 0)}</div>` };
    },
    day(d) { const t = get('temp', d); return t ? { color: dCol(t.dev), tip: d + ': ' + F(t.avg) + '°' + (t.dev == null ? '' : ' · ' + sgn(t.dev)) } : null; },
    tiles: [['dev', T('Against your usual', 'الفرق عن معتادك')], ['avg', T('Temperature', 'الحرارة')]],
    values(day) {
      const ds = day ? (get('temp', day) ? [get('temp', day)] : []) : daysWith('temp').map(d => get('temp', d)); if (!ds.length) return {};
      const dv = mean(ds.map(t => t.dev).filter(x => x != null));
      return { avg: F(mean(ds.map(t => t.avg))) + '°', dev: dv == null ? '—' : sgn(dv) };
    },
    chart(tile, day) {
      const ds = daysWith('temp'); if (!ds.length) return { title: this.title, empty: T('No temperature this month', 'لا قراءات حرارة في هذا الشهر') };
      const c = ctx(), all = ds.map(d => get('temp', d)[tile]).filter(x => x != null);
      if (!all.length) return { title: this.title, empty: T('Your usual is known after seven nights', 'يُعرف معتادك بعد سبع ليالٍ') };
      const far = Math.max(1.5, Math.ceil(Math.max(...all.map(Math.abs)) * 2) / 2), lo = tile === 'dev' ? -far : Math.floor(Math.min(...all)) - 1, hi = tile === 'dev' ? far : Math.ceil(Math.max(...all)) + 1;
      const pts = []; for (let d = 1; d <= c.n; d++) { const t = get('temp', d); if (t && t[tile] != null) pts.push({ x: dayX(d), v: t[tile], c: dCol(t.dev), day: d, tip: d + ' ' + MONTHS[c.m - 1] + ': ' + (tile === 'dev' ? sgn(t.dev) : F(t.avg) + '°') }); }
      let g = axes(lo, hi, x => (tile === 'dev' && x > 0 ? '+' : '') + F(x)) + (tile === 'dev' ? hline(0, lo, hi, C.label) : '') + line(pts, lo, hi, C.grey, { dots: true, area: false }) + dayLabels();
      pts.filter(p => p.day === day).forEach(p => { g += `<circle cx="${X0 + (X1 - X0) * p.x}" cy="${sy(p.v, lo, hi)}" r="7" fill="none" stroke="${C.text}" stroke-width="1.5"/>`; });
      return { title: tile === 'dev' ? T('Each night against the month before it', 'كل ليلة مقابل معتادك في الثلاثين قبلها') : T('Temperature of each night', 'حرارة كل ليلة'), svg: g };
    }
  };

  // ------------------------------------------------------------ 6. breathing and SpO2
  const oCol = v => (v < 92 ? C.red : v < 95 ? C.yellow : C.green);
  const BR = {
    title: T('Breathing and oxygen', 'التنفس والأكسجين'), icon: 'wind', iconBg: '#B5D4F4', iconFg: '#0C447C', color: C.blue,
    legend: lg([[C.green, T('lowest 95+', 'أدناه 95+')], [C.yellow, '92-94'], [C.red, T('under 92', 'تحت 92')]]),
    reads(ds) { return ds.flatMap(d => get('breath', d).q.filter(x => x)); },
    header() {
      const ds = daysWith('breath'), r = this.reads(ds), avg = mean(ds.map(d => get('breath', d).avg).filter(x => x)), low = ds.filter(d => (get('breath', d).min || 100) < 92).length;
      const c = r.length ? [r.filter(v => v >= 95).length, r.filter(v => v >= 92 && v < 95).length, r.filter(v => v < 92).length].map(x => 100 * x / r.length) : [0, 0, 0];
      return { big: avg ? R(avg) + '%' : '—', unit: T(`average oxygen · normal is 95-100 · fell under 92 on ${low} of ${ds.length} days`, `متوسط الأكسجين · الطبيعي 95-100 · نزل تحت 92 في ${low} من ${ds.length} يومًا`), bar: dist([[c[0], C.green], [c[1], C.yellow], [c[2], C.red]]),
        line: T(`Of your readings: ${R(c[0])}% at 95 or more, ${R(c[1])}% from 92 to 94, ${R(c[2])}% under 92`, `من قراءاتك: ${R(c[0])}% من 95 فأكثر، و${R(c[1])}% بين 92 و94، و${R(c[2])}% تحت 92`) };
    },
    day(d) { const b = get('breath', d); return b && b.min ? { color: oCol(b.min), tip: d + T(': lowest oxygen ', ': أدنى أكسجين ') + b.min + '%' } : null; },
    get tiles() { const any = k => daysWith('breath').some(d => get('breath', d)[k] != null); return [['avg', T('Average oxygen', 'متوسط الأكسجين')], ['min', T('Lowest oxygen', 'أدنى أكسجين')], ['smin', T('Lowest asleep', 'أدناه أثناء النوم')], ['bmin', T('Slowest breathing', 'أدنى تنفس في النوم')], ['bmax', T('Fastest breathing', 'أعلى تنفس في النوم')], ['ap', T('Breathing pauses', 'انقطاع النفس')]].filter(([k]) => (k === 'bmin' || k === 'bmax' ? any(k) : k !== 'ap' || (D.has || []).includes('apnea'))); },
    values(day) {
      const ds = day ? (get('breath', day) ? [get('breath', day)] : []) : daysWith('breath').map(d => get('breath', d)); if (!ds.length) return {};
      const g = k => ds.map(b => b[k]).filter(x => x != null);
      return { avg: g('avg').length ? R(mean(g('avg'))) + '%' : '—', min: g('min').length ? Math.min(...g('min')) + '%' : '—', smin: g('smin').length ? Math.min(...g('smin')) + '%' : '—',
        bmin: g('bmin').length ? R(mean(g('bmin'))) + T(' /min', ' نفس/د') : '—', bmax: g('bmax').length ? R(mean(g('bmax'))) + T(' /min', ' نفس/د') : '—', ap: sum(ds.map(b => b.apnea.length)) + T(' times', ' مرة') };
    },
    ranges(list, tile, sel) {
      // two lines: the lowest and the highest breathing rate of each night; the chosen one is bold
      const lo = 6, hi = 26, n = list.length, xOf = k => (n > 1 ? k / (n - 1) : .5); let g = axes(lo, hi, v => R(v), 5);
      const of = key => list.map((d, k) => { const b = get('breath', d); return b && b[key] != null ? { x: xOf(k), v: b[key], tip: d + ': ' + b.bmin + '-' + b.bmax + T(' /min', ' نفس/د') } : null; });
      const main = tile === 'bmin' ? 'bmin' : 'bmax', other = main === 'bmin' ? 'bmax' : 'bmin';
      g += `<g opacity=".35">${line(of(other), lo, hi, C.nap, { dots: true, area: false })}</g>` + line(of(main), lo, hi, C.blue, { dots: true });
      list.forEach((d, k) => {
        const x = X0 + (X1 - X0) * xOf(k), b = get('breath', d);
        if (sel === d && b && b[main] != null) g += `<circle cx="${x}" cy="${sy(b[main], lo, hi)}" r="7" fill="none" stroke="${C.text}" stroke-width="1.5"/>`;
        if (n <= 10 || k % G.days === 0) g += tx(x, Y0 + 16, d);
      });
      return g;
    },
    chart(tile, day) {
      const c = ctx();
      if (day) {
        const b = get('breath', day); if (!b) return { title: dayName(day), empty: T('No readings on this day', 'لا قراءات لهذا اليوم') };
        if (tile === 'bmin' || tile === 'bmax') { const wk = []; for (let d = Math.max(1, day - 3); d <= Math.min(c.n, day + 3); d++) wk.push(d); return { title: T(`Breathing in the nights around ${day} ${MONTHS[c.m - 1]} · the chosen one is ringed`, `تنفسك أثناء النوم في الليالي حول ${day} ${MONTHS[c.m - 1]} · المختارة واضحة`), svg: this.ranges(wk, tile, day) }; }
        if (tile === 'ap') return { title: T(`Breathing pauses on the night of ${day} ${MONTHS[c.m - 1]}`, `انقطاع النفس في ليلة ${day} ${MONTHS[c.m - 1]}`), svg: axes(0, 4) + note(b.apnea.length ? T(`Recorded ${b.apnea.length} times: ${b.apnea.join(', ')}`, `سُجّل ${b.apnea.length} مرة: ${b.apnea.join('، ')}`) : T('No pause was recorded on this night', 'لم يُسجَّل انقطاع نفس في هذه الليلة')) };
        if (!b.q.some(x => x)) return { title: dayName(day), empty: T('No oxygen readings on this day', 'لا قراءات أكسجين لهذا اليوم') };
        let g = axes(84, 100) + asleepBands(day) + binLine(b.q, 84, 100, oCol, 30, v => v + '%');
        if (tile === 'min' || tile === 'smin') { const m = Math.min(...b.q.filter(x => x)); g += mark(b.q, m, 84, 100, C.red, T('lowest ', 'أدنى ') + m + '%'); }
        return { title: T(`Your oxygen on ${dayName(day)} · the lowest of each half hour; the faint violet is sleep`, `أكسجينك في ${dayName(day)} · أدنى قراءة كل نصف ساعة، والبنفسجي الخفيف نوم`), svg: g + hours() };
      }
      const ds = daysWith('breath'); if (!ds.length) return { title: T('Breathing and oxygen', 'التنفس والأكسجين'), empty: T('No readings this month', 'لا قراءات في هذا الشهر') };
      if (tile === 'avg') { const per = [...Array(24)].map((_, h) => mean(ds.flatMap(d => get('breath', d).q.slice(h * 2, h * 2 + 2).filter(x => x)))); return { title: T('Your oxygen through the average day · a dot for each hour', 'أكسجينك خلال اليوم في المتوسط · نقطة لكل ساعة'), svg: hourLine(per, 90, 100, oCol, v => F(v)) }; }
      if (tile === 'min' || tile === 'smin') { const k = tile; return { title: k === 'min' ? T('Lowest oxygen every day', 'أدنى أكسجين كل يوم · لونه فئته') : T('Lowest oxygen asleep, every night', 'أدنى أكسجين أثناء النوم كل ليلة'), svg: monthLine(d => { const b = get('breath', d); return b ? b[k] : null; }, 84, 100, oCol, x => R(x) + '%', x => R(x)) }; }
      if (tile === 'ap') { const tot = sum(ds.map(d => get('breath', d).apnea.length)); return { title: T('Breathing pauses every night', 'انقطاع النفس أثناء النوم كل ليلة'), svg: monthLine(d => { const b = get('breath', d); return b && b.apnea.length ? b.apnea.length : null; }, 0, 4, C.red, x => R(x)) + (tot ? '' : note(T('No pause was recorded this month', 'لم تُسجَّل أي حالة انقطاع نفس هذا الشهر'))) }; }
      const all = []; for (let d = 1; d <= c.n; d++) all.push(d);
      return { title: T('Breaths a minute asleep, every night · the clear line is the ', 'معدل تنفسك أثناء النوم كل ليلة · الخط الواضح ') + (tile === 'bmin' ? T('lowest', 'أدناه') : T('highest', 'أعلاه')) + T(', the faint one the ', '، والباهت ') + (tile === 'bmin' ? T('highest', 'أعلاه') : T('lowest', 'أدناه')), svg: this.ranges(all, tile, null) };
    }
  };

  const SECTIONS = [['workouts', W], ['steps', S], ['sleep', SL], ['heart', HR], ['temp', TP], ['breath', BR]];

  // ------------------------------------------------------------ rendering and loading
  function render() {
    if (!host || !D) return;
    const months = D.months || [D.month], i = months.indexOf(D.month);
    host.innerHTML = window.Sihha.tone(`<div class="ds-month"><button type="button" data-go="${i - 1}" ${i <= 0 ? 'disabled' : ''} aria-label="${T('Previous month', 'الشهر السابق')}">${T('‹', '›')}</button>
      <div style="text-align:center"><b>${esc(ctx().name)}</b><br><small>${T('from Apple Health\'s file', 'من ملف Apple Health')}</small></div>
      <button type="button" data-go="${i + 1}" ${i >= months.length - 1 ? 'disabled' : ''} aria-label="${T('Next month', 'الشهر التالي')}">${T('›', '‹')}</button></div>
      <div class="ds-grid">${SECTIONS.filter(([id]) => !D.sections || D.sections.includes(id)).map(([id, cfg]) => card(id, cfg)).join('')}</div>`);
  }
  function onClick(event) {
    const go = event.target.closest('[data-go]');
    if (go && !go.disabled) { const months = D.months || []; const m = months[+go.dataset.go]; if (m) load(m); return; }
    const cardEl = event.target.closest('.ds-card'); if (!cardEl) return;
    const id = cardEl.dataset.id, st = view[id];
    const dayEl = event.target.closest('[data-d]');
    if (dayEl) { const d = +dayEl.dataset.d; st.day = st.day === d ? null : d; render(); return; }
    if (event.target.closest('[data-hr]')) { st.hr = !st.hr; render(); return; }
    const tile = event.target.closest('.ds-tile.click');
    if (tile) { st.tile = tile.dataset.k; render(); }
  }
  async function load(month) {
    host = host || document.getElementById('data-sections');
    if (!host) return;
    if (!host.dataset.wired) { host.addEventListener('click', onClick); host.dataset.wired = '1'; }
    try {
      const j = await window.Sihha.call('sections', month || null);
      if (!j.ok || !j.data) { host.innerHTML = `<div class="ds-empty">${T('Nothing here yet. Press «Choose the file» and pick the zip file Apple Health exports.', 'لا بيانات بعد. اضغط «اختر الملف» وأضف الملف المضغوط الذي يصدّره تطبيق Apple Health.')}</div>`; return; }
      if (D && D.month !== j.data.month) Object.keys(view).forEach(k => { view[k].day = null; });
      D = j.data; render();
    } catch (e) {
      host.innerHTML = `<div class="ds-empty">${T('The readings could not be opened. Close Sihha and open it again.', 'تعذّرت قراءة البيانات. أغلق التطبيق وافتحه من جديد.')}</div>`;
    }
  }
  window.SihhaSections = { load, reload: () => load(D ? D.month : null) };
})();
