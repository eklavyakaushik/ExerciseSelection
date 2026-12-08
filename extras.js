// Progress tab (streak, charts, weight, workouts), light/dark toggle and the offline app (PWA).
// Weights and workouts live in localStorage 'form-extras-v1' (synced by cloud.js as diary._extras);
// workouts are logged on exercises.html.
(() => {
  const XKEY = 'form-extras-v1';
  const readX = () => {
    let x = {};
    try { x = JSON.parse(localStorage.getItem(XKEY)) || {}; } catch {}
    if (!Array.isArray(x.weights)) x.weights = [];
    if (!Array.isArray(x.workouts)) x.workouts = [];
    return x;
  };
  const writeX = x => { try { localStorage.setItem(XKEY, JSON.stringify(x)); return true; } catch { toast('Storage unavailable. Export your data before closing.'); return false; } };

  function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === false || v == null) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...kids.filter(x => x != null && x !== false));
    return node;
  }
  const SVG = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs = {}) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const fmt = n => Math.round(Number(n) || 0).toLocaleString('en-IN');
  const r1 = n => Math.round((Number(n) || 0) * 10) / 10;
  const shortDate = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); };
  const weekday = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }); };

  // ---------- theme ----------
  const themeBtn = document.getElementById('theme-toggle');
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#f3f3f1' : '#0c1714');
    themeBtn?.setAttribute('aria-label', t === 'light' ? 'Switch to dark mode' : 'Switch to light mode');
  }
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  if (themeBtn) themeBtn.onclick = () => {
    const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('form-theme', t); } catch {}
    applyTheme(t);
  };

  // ---------- offline app ----------
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  // ---------- charts ----------
  // One series per chart (no legend: the card title names it), optional dashed-free reference line, hover tooltip, table view.
  function chart(host, { labels, values, ref, refLabel, unit, type = 'bar', height = 200, yMin }) {
    const wrap = el('div', { class: 'chart' });
    const tip = el('div', { class: 'chart-tip', role: 'status', hidden: true });
    wrap.append(tip);
    host.replaceChildren(wrap);
    const draw = () => {
      wrap.querySelector('svg')?.remove();
      const W = Math.max(260, wrap.clientWidth), H = height, L = 44, R = 10, T = 12, B = 26;
      const pw = W - L - R, ph = H - T - B;
      const present = values.filter(v => v != null);
      const refs = Array.isArray(ref) ? ref.filter(v => v != null) : ref != null ? [ref] : [];
      let lo = yMin != null ? yMin : 0, hi = Math.max(1, ...present, ...refs);
      if (type === 'line' && yMin == null && present.length) { lo = Math.min(...present, ...refs); hi = Math.max(...present, ...refs); const pad = Math.max(1, (hi - lo) * 0.25); lo = Math.floor(lo - pad); hi = Math.ceil(hi + pad); }
      const step = niceStep((hi - lo) / 4);
      lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step || step;
      const y = v => T + ph - (v - lo) / (hi - lo) * ph;
      const band = pw / labels.length, x = i => L + band * i + band / 2;
      const svg = sv('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
      for (let v = lo; v <= hi + 1e-9; v += step) {
        svg.append(sv('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }));
        const t = sv('text', { x: L - 8, y: y(v) + 4, class: 'tick', 'text-anchor': 'end' }); t.textContent = v >= 10000 ? `${r1(v / 1000)}K` : fmt(v); svg.append(t);
      }
      const every = Math.ceil(labels.length / Math.max(2, Math.floor(pw / 56)));
      labels.forEach((lab, i) => {
        if (i % every && i !== labels.length - 1) return;
        const t = sv('text', { x: x(i), y: H - 8, class: 'tick', 'text-anchor': 'middle' }); t.textContent = lab; svg.append(t);
      });
      const marks = [];
      if (type === 'bar') {
        const bw = Math.min(24, Math.max(4, band - 6));
        values.forEach((v, i) => {
          if (v == null || v <= 0) { marks.push(null); return; }
          const top = y(v), base = y(lo), h = Math.max(2, base - top), r = Math.min(4, h, bw / 2);
          const x0 = x(i) - bw / 2;
          const p = sv('path', { class: 'bar-mark', d: `M${x0},${base}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + bw - r}Q${x0 + bw},${top} ${x0 + bw},${top + r}V${base}Z` });
          svg.append(p); marks.push(p);
        });
      } else {
        const pts = values.map((v, i) => v == null ? null : [x(i), y(v)]);
        let d = '', pen = false;
        pts.forEach(p => { if (!p) return; d += `${pen ? 'L' : 'M'}${p[0]},${p[1]}`; pen = true; });
        if (d) svg.append(sv('path', { d, class: 'line-mark' }));
        pts.forEach(p => { const c = p ? sv('circle', { cx: p[0], cy: p[1], r: values.filter(v => v != null).length > 40 ? 3 : 4, class: 'dot-mark' }) : null; if (c) svg.append(c); marks.push(c); });
      }
      if (ref != null) {
        if (Array.isArray(ref)) {
          let d = ''; ref.forEach((v, i) => { if (v == null) return; d += `${d ? 'L' : 'M'}${x(i) - band / 2},${y(v)}H${x(i) + band / 2}`; });
          svg.append(sv('path', { d, class: 'ref-line' }));
        } else svg.append(sv('line', { x1: L, x2: W - R, y1: y(ref), y2: y(ref), class: 'ref-line' }));
        const lastRef = Array.isArray(ref) ? [...ref].reverse().find(v => v != null) : ref;
        if (lastRef != null && refLabel) { const t = sv('text', { x: W - R, y: y(lastRef) - 6, class: 'ref-label', 'text-anchor': 'end' }); t.textContent = refLabel; svg.append(t); }
      }
      const cross = sv('line', { y1: T, y2: T + ph, class: 'cross', visibility: 'hidden' });
      svg.append(cross);
      const hit = sv('rect', { x: L, y: 0, width: pw, height: H, fill: 'transparent' });
      svg.append(hit);
      const show = i => {
        marks.forEach((m, j) => m?.classList.toggle('on', j === i));
        if (type === 'line') { cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible'); }
        const v = values[i], rv = Array.isArray(ref) ? ref[i] : ref;
        tip.replaceChildren(el('b', { text: labels.full?.[i] || labels[i] }), el('span', { text: v == null ? 'Nothing logged' : `${fmt(v)} ${unit}` }),
          rv != null && v != null && refLabel ? el('small', { text: `${refLabel}: ${fmt(rv)} ${unit}` }) : null);
        tip.hidden = false;
        const tx = Math.min(W - tip.offsetWidth - 4, Math.max(4, x(i) - tip.offsetWidth / 2));
        tip.style.left = `${tx}px`; tip.style.top = `${Math.max(0, (v != null ? y(v) : T + ph / 2) - tip.offsetHeight - 12)}px`;
      };
      const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); marks.forEach(m => m?.classList.remove('on')); };
      hit.addEventListener('pointermove', e => { const bx = e.clientX - svg.getBoundingClientRect().left; show(Math.max(0, Math.min(labels.length - 1, Math.floor((bx - L) / band)))); });
      hit.addEventListener('pointerleave', hide);
      wrap.prepend(svg);
    };
    draw();
    new ResizeObserver(() => { if (wrap.isConnected && wrap.clientWidth) draw(); }).observe(wrap);
    const table = el('details', { class: 'chart-table' }, el('summary', { text: 'Show as table' }),
      el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Day' }), el('th', { text: unit }), refLabel ? el('th', { text: refLabel }) : null)),
        el('tbody', {}, ...labels.map((lab, i) => el('tr', {}, el('td', { text: labels.full?.[i] || lab }), el('td', { text: values[i] == null ? '—' : fmt(values[i]) }),
          refLabel ? el('td', { text: (Array.isArray(ref) ? ref[i] : ref) == null ? '—' : fmt(Array.isArray(ref) ? ref[i] : ref) }) : null)))));
    host.append(table);
  }
  function niceStep(raw) {
    const p = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-9))), f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }

  // ---------- progress tab ----------
  const progressRoot = document.getElementById('progress-root');
  const section = document.getElementById('progress');
  if (!progressRoot || !section) return;
  let range = 7;
  section.querySelectorAll('[data-range]').forEach(b => b.onclick = () => {
    range = Number(b.dataset.range);
    section.querySelectorAll('[data-range]').forEach(x => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    renderProgress();
  });

  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  function streak(api) {
    let d = today(), n = 0;
    if (!api.foodsFor(d).length) d = api.shift(d, -1); // today not logged yet: count up to yesterday
    while (api.foodsFor(d).length && n < 3650) { n++; d = api.shift(d, -1); }
    return n;
  }

  function card(title, sub, ...body) { return el('div', { class: 'diary-card prog-card' }, el('div', { class: 'prog-head' }, el('h3', { text: title }), sub ? el('small', { text: sub }) : null), ...body); }
  function tile(label, value, sub) { return el('div', { class: 'prog-tile' }, el('span', { text: label }), el('strong', { text: value }), sub ? el('small', { text: sub }) : null); }

  function renderProgress() {
    const api = window.diaryApi;
    if (!api) return;
    const x = readX(), g = api.goals(), t = today();
    const days = Array.from({ length: range }, (_, i) => api.shift(t, i - range + 1));
    const totals = days.map(d => { const f = api.foodsFor(d); return f.length ? api.sum(f) : null; });
    const logged = totals.filter(Boolean);
    const budgets = days.map(d => g.calories + api.burnedOn(d));
    const onTarget = days.filter((d, i) => totals[i] && totals[i].calories <= budgets[i]).length;
    const avg = k => logged.length ? logged.reduce((n, v) => n + v[k], 0) / logged.length : 0;
    const s = streak(api);

    const weights = [...x.weights].sort((a, b) => a.date.localeCompare(b.date));
    const inRange = weights.filter(w => w.date >= days[0]);
    const wDelta = inRange.length > 1 ? r1(inRange[inRange.length - 1].kg - inRange[0].kg) : null;
    const tiles = el('div', { class: 'prog-tiles' },
      tile('Streak', `${s} day${s === 1 ? '' : 's'}`, s ? '🔥 days in a row with food logged' : 'Log a meal today to start one'),
      tile('Avg calories', logged.length ? fmt(avg('calories')) : '—', `goal ${fmt(g.calories)} kcal · ${logged.length}/${range} days logged`),
      tile('Avg protein', logged.length ? `${fmt(avg('protein'))} g` : '—', `goal ${fmt(g.protein)} g`),
      tile('Within budget', `${onTarget}/${logged.length || 0}`, 'logged days at or under budget'),
      tile('Weight', weights.length ? `${r1(weights[weights.length - 1].kg)} kg` : '—', wDelta == null ? 'Log your weight below' : `${wDelta > 0 ? '+' : ''}${wDelta} kg in ${range} days`));

    const labels = days.map(d => range <= 7 ? weekday(d).split(',')[0] : shortDate(d));
    labels.full = days.map(weekday);
    const calHost = el('div'), proHost = el('div');
    const nodes = [tiles,
      card('Calories', `Eaten each day vs. your budget (goal + exercise) · ${range} days`, calHost),
      card('Protein', `Grams each day vs. your ${fmt(g.protein)} g goal · ${range} days`, proHost),
      weightCard(x, weights), workoutCard(x)];
    progressRoot.replaceChildren(...nodes);
    if (logged.length) {
      chart(calHost, { labels, values: totals.map(v => v ? Math.round(v.calories) : null), ref: budgets, refLabel: 'Budget', unit: 'kcal' });
      chart(proHost, { labels, values: totals.map(v => v ? Math.round(v.protein) : null), ref: Math.round(g.protein), refLabel: 'Goal', unit: 'g', type: 'line', yMin: 0 });
    } else {
      for (const h of [calHost, proHost]) h.append(empty('📈', `Nothing logged in the last ${range} days`, 'Add meals in the Food journal and your trends show up here.'));
    }
  }

  function empty(icon, title, text) { return el('div', { class: 'empty-state' }, el('div', { class: 'empty-icon', 'aria-hidden': 'true', text: icon }), el('strong', { text: title }), el('p', { text })); }

  function weightCard(x, weights) {
    const date = el('input', { type: 'date', value: today(), max: today(), required: true, 'aria-label': 'Date' });
    const kg = el('input', { type: 'number', min: '20', max: '400', step: '0.1', inputmode: 'decimal', required: true, placeholder: 'e.g. 72.4', 'aria-label': 'Weight in kg' });
    const last = weights[weights.length - 1];
    if (last) kg.placeholder = String(r1(last.kg));
    const form = el('form', { class: 'weight-form' }, el('label', {}, 'Date', date), el('label', {}, 'Weight (kg)', kg), el('button', { type: 'submit', class: 'primary', text: 'Save weight' }));
    form.onsubmit = e => {
      e.preventDefault();
      const v = Number(kg.value);
      if (!(v >= 20 && v <= 400) || !date.value) return kg.reportValidity();
      const xs = readX();
      xs.weights = xs.weights.filter(w => w.date !== date.value);
      xs.weights.push({ id: crypto.randomUUID(), date: date.value, kg: r1(v) });
      if (!writeX(xs)) return;
      // Keep the maintenance calculator on your latest weight.
      const latest = xs.weights.reduce((a, b) => (b.date > a.date ? b : a));
      try {
        const m = JSON.parse(localStorage.getItem('form-maintenance-v1'));
        if (m && latest.date === date.value && String(m.weight) !== String(latest.kg)) {
          localStorage.setItem('form-maintenance-v1', JSON.stringify({ ...m, weight: String(latest.kg) }));
          const input = document.getElementById('maintenance-weight'); if (input) input.value = latest.kg;
          document.getElementById('maintenance-form')?.requestSubmit();
          window.diaryApi?.render();
        }
      } catch {}
      toast('Weight saved'); renderProgress();
    };
    const chartHost = el('div');
    const shown = weights.slice(-60);
    if (shown.length > 1) {
      const labels = shown.map(w => shortDate(w.date)); labels.full = shown.map(w => weekday(w.date));
      queueMicrotask(() => chart(chartHost, { labels, values: shown.map(w => w.kg), unit: 'kg', type: 'line' }));
    } else chartHost.append(empty('⚖️', shown.length ? 'One entry so far' : 'No weight logged yet', 'Log your weight a few times a week (same time of day) to see the trend.'));
    const list = el('ul', { class: 'mini-list' }, ...[...weights].reverse().slice(0, 5).map((w, i, arr) => {
      const prev = arr[i + 1], diff = prev ? r1(w.kg - prev.kg) : null;
      return el('li', {}, el('span', { text: weekday(w.date) }), el('b', { text: `${r1(w.kg)} kg` }), el('small', { text: diff == null ? '' : `${diff > 0 ? '+' : ''}${diff}` }),
        el('button', { type: 'button', class: 'delete', 'aria-label': `Delete weight for ${w.date}`, text: '×', onclick: () => { const xs = readX(); xs.weights = xs.weights.filter(z => z.id !== w.id); writeX(xs); renderProgress(); } }));
    }));
    return card('Weight', 'Your weigh-ins · newest updates the maintenance calculator', form, chartHost, weights.length ? list : null);
  }

  function workoutCard(x) {
    const ws = [...x.workouts].sort((a, b) => (b.date + (b.at || '')).localeCompare(a.date + (a.at || '')));
    const weekAgo = window.diaryApi.shift(today(), -6);
    const thisWeek = ws.filter(w => w.date >= weekAgo);
    const vol = w => w.sets.reduce((n, s) => n + (Number(s.reps) || 0) * (Number(s.kg) || 0), 0);
    if (!ws.length) return card('Workouts', 'Sets you log on the exercise pages', empty('🏋️', 'No workouts logged yet', 'Open Exercise studio, pick a muscle, then tap "Log sets" on any exercise.'));
    const byDay = new Map();
    for (const w of ws.slice(0, 40)) { if (!byDay.has(w.date)) byDay.set(w.date, []); byDay.get(w.date).push(w); }
    const days = [...byDay.entries()].slice(0, 6).map(([d, list]) => el('div', { class: 'wk-day' }, el('div', { class: 'wk-date', text: weekday(d) }),
      ...list.map(w => el('div', { class: 'wk-row' }, el('div', {}, el('strong', { text: w.exercise }), el('small', { text: w.muscle })),
        el('span', { text: w.sets.map(s => `${s.reps}${Number(s.kg) ? `×${r1(s.kg)}kg` : ''}`).join(' · ') })))));
    return card('Workouts', `${thisWeek.length} exercise${thisWeek.length === 1 ? '' : 's'} logged in the last 7 days · ${fmt(thisWeek.reduce((n, w) => n + vol(w), 0))} kg total volume`, ...days);
  }

  addEventListener('tab-shown', e => { if (e.detail === 'progress') renderProgress(); });
  addEventListener('storage', e => { if (!section.hidden && (e.key === XKEY || e.key === 'form-fitness-v1')) renderProgress(); });
})();
