// Food diary: meal sections, calorie budget, quick tools, exercise, water, notes.
// Food entries live in app.js `data.foods` (same storage as before); everything else in KEY.
(() => {
  const section = document.getElementById('food');
  const root = document.getElementById('diary');
  const summary = document.getElementById('stats');
  const dateInput = document.getElementById('food-date');
  if (!section || !root || !summary || !dateInput) return;

  const KEY = 'form-diary-v1';
  const MEALS = [['Breakfast', 'Breakfast'], ['Lunch', 'Lunch'], ['Dinner', 'Dinner'], ['Snack', 'Snacks']];
  const NUTRIENTS = [['calories', 'Calories', 'kcal'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g'], ['protein', 'Protein', 'g']];
  const KEYS = NUTRIENTS.map(n => n[0]);
  const GLASS_ML = 250;
  const WATER_GOAL_ML = 2000;

  const defaults = { water: {}, notes: {}, burned: [], myFoods: [], completed: {}, goals: { auto: true, calories: 2000, weekly: 0, carbs: 50, fat: 30, protein: 20 } };
  let store = structuredClone(defaults);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved === 'object') store = { ...store, ...saved, goals: { ...store.goals, ...(saved.goals || {}) } };
  } catch {}
  for (const k of ['water', 'notes', 'completed']) if (!store[k] || typeof store[k] !== 'object' || Array.isArray(store[k])) store[k] = {};
  for (const k of ['burned', 'myFoods', 'templates', 'plan']) if (!Array.isArray(store[k])) store[k] = [];
  if (!store.planDone || typeof store.planDone !== 'object' || Array.isArray(store.planDone)) store.planDone = {};

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { toast('Storage unavailable. Export your data before closing.'); }
  }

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
  const r1 = n => Math.round((Number(n) || 0) * 10) / 10;
  const kcal = n => Math.round(Number(n) || 0).toLocaleString('en-IN');
  const num = (n, key) => key === 'calories' ? kcal(n) : String(Math.round(Number(n) || 0));
  const pad = n => String(n).padStart(2, '0');
  const iso = dt => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const shift = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const day = () => dateInput.value || localDate();
  const mealLabel = m => (MEALS.find(x => x[0] === m) || [m, m])[1];
  const sum = list => Object.fromEntries(KEYS.map(k => [k, list.reduce((n, x) => n + (Number(x[k]) || 0), 0)]));
  const foodsFor = d => data.foods.filter(f => f.date === d);
  // Serving text -> grams in one serving ("1 roti (40 g)" -> 40), or 0.
  const gramsOf = serving => { const m = /(\d+(?:\.\d+)?)\s*(?:g|gm|gms|gram|grams|ml)(?![a-z])/i.exec(serving || ''); return m ? Number(m[1]) : 0; };
  // Serving that starts with a count of things -> { n, one, many }:
  // "5 cashews (9 g)" -> 5 cashew(s), "1 egg (50 g)" -> 1 egg(s), "1 roti (40 g) + ..." -> 1 roti(s).
  // Not for weights or measures ("100 g", "1 tbsp", "1 rounded scoop", "1 medium").
  const NOT_PIECES = /^(g|gm|gms|gram|grams|kg|ml|l|tbsp|tsp|scoop|scoops|rounded|heaped|cup|cups|bowl|bowls|katori|plate|medium|small|large|big|glass|serving|servings|pack|packet|slice|slices|piece|pieces)$/i;
  const piecesOf = serving => {
    const m = /^\s*(\d+)\s+([a-z]+(?: [a-z]+)?)\s*(?:\(|\+|$)/i.exec(serving || '');
    if (!m || NOT_PIECES.test(m[2].split(' ')[0])) return null;
    const many = m[2].toLowerCase(), one = many.replace(/(?<!s)s$/, '');
    return { n: Number(m[1]), one, many: many === one ? `${one}s` : many };
  };
  const piecesText = (count, p) => `${count} ${count === 1 ? p?.one || 'piece' : p?.many || 'pieces'}`;

  // ---------- goals ----------
  function maintenance() {
    try {
      const v = JSON.parse(localStorage.getItem('form-maintenance-v1'));
      const w = Number(v?.weight), h = Number(v?.height), a = Number(v?.age);
      if (!w || !h || !a) return null;
      const bmr = v.sex === 'female' ? 447.593 + 9.247 * w + 3.098 * h - 4.33 * a : 88.362 + 13.397 * w + 4.799 * h - 5.677 * a;
      return { tdee: bmr * Number(v.activity || 1.2), weight: w };
    } catch { return null; }
  }
  // Macros from body weight: protein and fat are grams per kg, carbs fill whatever calories are left.
  function bwMacros(cal, weight, proteinPerKg, fatPerKg) {
    const protein = weight * (Number(proteinPerKg) || 0), fat = weight * (Number(fatPerKg) || 0);
    return { protein, fat, carbs: Math.max(0, (cal - protein * 4 - fat * 9) / 4) };
  }
  function goals() {
    const g = store.goals, m = maintenance();
    const cal = Math.max(0, Math.round(g.auto && m ? m.tdee + Number(g.weekly || 0) * 7700 / 7 : Number(g.calories) || 2000));
    if (g.macroMode === 'grams' && g.grams) return { calories: cal, carbs: Number(g.grams.carbs) || 0, fat: Number(g.grams.fat) || 0, protein: Number(g.grams.protein) || 0 };
    if (g.macroMode === 'bw' && g.bw) return { calories: cal, ...bwMacros(cal, Number(g.bw.weight) || m?.weight || 0, g.bw.proteinPerKg, g.bw.fatPerKg) };
    return { calories: cal, carbs: cal * g.carbs / 100 / 4, fat: cal * g.fat / 100 / 9, protein: cal * g.protein / 100 / 4 };
  }

  // ---------- entries ----------
  function applyServings(entry) { for (const k of KEYS) entry[k] = r1(entry.base[k] * entry.servings); return entry; }
  function baseOf(f) {
    if (f.base) return f.base;
    const s = Number(f.servings) || 1;
    return Object.fromEntries(KEYS.map(k => [k, (Number(f[k]) || 0) / s]));
  }
  function addEntry(meal, food, servings, extra = {}) {
    const entry = applyServings({ id: crypto.randomUUID(), date: day(), meal, name: food.name, serving: food.serving || '1 serving', servings, base: { ...food.base }, ...extra });
    data.foods.push(entry);
    return entry;
  }
  function copyMeal(from, to, meal) {
    const items = foodsFor(from).filter(f => f.meal === meal);
    for (const f of items) data.foods.push({ ...f, base: baseOf(f), servings: Number(f.servings) || 1, serving: f.serving || '1 serving', id: crypto.randomUUID(), date: to });
    return items.length;
  }
  function recentFoods() {
    const seen = new Set(), out = [];
    for (let i = data.foods.length - 1; i >= 0; i--) {
      const f = data.foods[i];
      if (f.quick) continue;
      const key = `${f.name}|${f.serving || ''}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name: f.name, serving: f.serving || '1 serving', base: baseOf(f), source: 'Recent' });
    }
    return out;
  }

  // ---------- layout ----------
  summary.className = 'diary-summary';
  const nav = { label: document.getElementById('day-label') };
  document.getElementById('day-prev').onclick = () => { dateInput.value = shift(day(), -1); render(); };
  document.getElementById('day-next').onclick = () => { dateInput.value = shift(day(), 1); render(); };
  dateInput.addEventListener('change', render);

  const mealsWrap = el('div', { class: 'diary-card diary-table-wrap' });
  const exerciseWrap = el('div', { class: 'diary-card diary-table-wrap' });
  const waterWrap = el('div', { class: 'diary-card diary-water' });
  const notesArea = el('textarea', { id: 'diary-notes', maxlength: '2000', placeholder: 'How did today go? Cravings, energy, sleep…', 'aria-label': 'Food notes for this day' });
  const notesWrap = el('div', { class: 'diary-card diary-notes' }, el('h3', { text: "Today's food notes" }), notesArea);
  const completeWrap = el('div', { class: 'diary-complete' });
  const goalsCalc = el('details', { class: 'diary-card diary-calc' }, el('summary', { text: 'Maintenance calorie calculator' }));
  const planWrap = el('details', { class: 'diary-card plan-card', open: true });
  const fillWrap = el('div', { class: 'diary-card fill-card' });
  root.append(planWrap, fillWrap, mealsWrap, el('div', { class: 'diary-split' }, waterWrap, notesWrap), exerciseWrap, completeWrap, goalsCalc);

  let notesTimer;
  notesArea.addEventListener('input', () => {
    clearTimeout(notesTimer);
    const d = day();
    notesTimer = setTimeout(() => { if (notesArea.value.trim()) store.notes[d] = notesArea.value; else delete store.notes[d]; persist(); }, 400);
  });

  // maintenance.js (loaded later by model.js) inserts its card before #stats; tuck it into the collapsible panel.
  function adoptMaintenance() {
    const card = document.querySelector('.maintenance-card');
    if (!card) return false;
    goalsCalc.append(card);
    document.getElementById('maintenance-form')?.addEventListener('submit', () => setTimeout(render));
    return true;
  }
  if (!adoptMaintenance()) {
    const obs = new MutationObserver(() => { if (adoptMaintenance()) { obs.disconnect(); render(); } });
    obs.observe(section, { childList: true, subtree: true });
  }

  function headRow(first) {
    return el('tr', { class: 'diary-cols' }, el('th', { scope: 'col', text: first }),
      ...NUTRIENTS.map(([, label, unit]) => el('th', { scope: 'col' }, label, el('small', { text: unit }))), el('th', { 'aria-label': 'Actions' }));
  }
  function numCells(values, cls) { return KEYS.map(k => el('td', { class: cls, text: num(values[k], k) })); }

  function renderSummary(d) {
    const g = goals(), food = sum(foodsFor(d)).calories;
    const burned = store.burned.filter(b => b.date === d).reduce((n, b) => n + b.calories, 0);
    const remaining = g.calories - food + burned;
    const cell = (value, label, cls = '') => el('div', { class: `sum-cell ${cls}` }, el('strong', { text: kcal(value) }), el('span', { text: label }));
    const op = s => el('div', { class: 'sum-op', 'aria-hidden': 'true', text: s });
    const totals = sum(foodsFor(d));
    const bars = el('div', { class: 'sum-macros' }, ...NUTRIENTS.slice(1).map(([k, label]) => {
      const pct = g[k] ? Math.min(100, totals[k] / g[k] * 100) : 0;
      return el('div', { class: `sum-macro m-${k}${totals[k] > g[k] ? ' over' : ''}` },
        el('div', { class: 'sum-macro-top' }, el('span', { text: label }), el('b', { text: `${Math.round(totals[k])} / ${Math.round(g[k])} g` })),
        el('div', { class: 'bar', role: 'progressbar', 'aria-label': `${label} progress`, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(pct)) }, el('i', { style: `width:${pct}%` })));
    }));
    const budget = g.calories + burned;
    const used = budget > 0 ? Math.min(100, Math.max(0, food / budget * 100)) : 0;
    const ring = el('div', { class: `sum-ring${remaining < 0 ? ' over' : ''}`, style: `--p:${used.toFixed(1)}`, role: 'img',
      'aria-label': `${kcal(Math.abs(remaining))} calories ${remaining < 0 ? 'over' : 'remaining'}, ${Math.round(used)}% of budget used` },
      el('div', { 'aria-hidden': 'true' }, el('strong', { text: kcal(Math.abs(remaining)) }), el('span', { text: remaining < 0 ? 'Over' : 'Remaining' })));
    summary.replaceChildren(
      el('div', { class: 'sum-head' }, el('span', { class: 'eyebrow', text: 'CALORIES REMAINING' }), el('button', { type: 'button', class: 'link-btn', text: 'Edit goals', onclick: openGoals })),
      ring,
      el('div', { class: 'sum-row' }, cell(g.calories, 'Goal'), op('−'), cell(food, 'Food'), op('+'), cell(burned, 'Exercise'), op('='),
        cell(remaining, 'Remaining', remaining < 0 ? 'remaining over' : 'remaining')),
      bars);
  }

  let openMenu = null;
  function quickTools(meal, d) {
    const menu = el('details', { class: 'qt' }, el('summary', { text: 'Quick tools ▾' }));
    const item = (label, fn) => el('button', { type: 'button', text: label, onclick: () => { menu.open = false; fn(); } });
    const list = el('div', { class: 'qt-menu', role: 'menu' },
      item('Quick add calories', () => openFood(meal, 'quick')),
      item('Copy from yesterday', () => { const n = copyMeal(shift(d, -1), d, meal); if (!n) return toast(`No ${mealLabel(meal).toLowerCase()} logged yesterday`); if (save()) toast(`Copied ${n} item${n > 1 ? 's' : ''} from yesterday`); render(); }),
      item('Save meal as template', () => saveTemplate(meal, d)),
      item('Add a template…', () => openFood(meal, 'templates')),
      item('Copy to tomorrow', () => { const n = copyMeal(d, shift(d, 1), meal); if (!n) return toast('Nothing to copy yet'); if (save()) toast(`Copied ${n} item${n > 1 ? 's' : ''} to tomorrow`); }),
      item('Clear this meal', () => { const n = foodsFor(d).filter(f => f.meal === meal).length; if (!n || !confirm(`Remove all ${n} item(s) from ${mealLabel(meal)}?`)) return; data.foods = data.foods.filter(f => !(f.date === d && f.meal === meal)); save(); render(); }));
    menu.append(list);
    menu.addEventListener('toggle', () => { if (menu.open) { if (openMenu && openMenu !== menu) openMenu.open = false; openMenu = menu; } });
    return menu;
  }
  document.addEventListener('click', e => { if (openMenu && !openMenu.contains(e.target)) openMenu.open = false; });

  function renderMeals(d) {
    const table = el('table', { class: 'diary-table' }, el('caption', { class: 'sr-only', text: 'Food diary' }));
    const entries = foodsFor(d);
    MEALS.forEach(([meal, label], i) => {
      const items = entries.filter(f => f.meal === meal);
      const body = el('tbody', { class: 'meal' });
      body.append(i === 0 ? headRow(label) : el('tr', { class: 'meal-head' }, el('th', { scope: 'rowgroup', colspan: '6', text: label })));
      if (!items.length) body.append(el('tr', { class: 'meal-empty' }, el('td', { colspan: '6', text: 'Nothing logged yet' })));
      for (const f of items) {
        const servings = Number(f.servings) || 1;
        const detail = f.quick ? 'Calories only' : f.grams ? `${r1(f.grams)} g` : f.pieces ? piecesText(f.pieces, piecesOf(f.serving)) : `${f.serving || '1 serving'}${servings !== 1 ? ` × ${r1(servings)}` : ''}`;
        body.append(el('tr', { class: 'food-row' },
          el('td', {}, el('button', { type: 'button', class: 'food-link', title: 'Edit servings', onclick: () => openFood(meal, 'edit', f.id) }, el('strong', { text: f.name }), el('small', { text: detail }))),
          ...numCells(f, 'n'),
          el('td', {}, el('button', { type: 'button', class: 'delete', title: 'Delete entry', 'aria-label': `Delete ${f.name}`, text: '×', onclick: () => { data.foods = data.foods.filter(x => x.id !== f.id); save(); render(); } }))));
      }
      const sub = sum(items);
      body.append(el('tr', { class: 'meal-foot' },
        el('td', {}, el('div', { class: 'meal-actions' }, el('button', { type: 'button', class: 'add-link', text: '＋ Add food', onclick: () => openFood(meal, 'search') }), quickTools(meal, d))),
        ...KEYS.map(k => el('td', { class: 'n sub', text: items.length ? num(sub[k], k) : '' })), el('td')));
      table.append(body);
    });
    const g = goals(), t = sum(entries);
    const burned = store.burned.filter(b => b.date === d).reduce((n, b) => n + b.calories, 0);
    const foot = el('tbody', { class: 'totals' },
      el('tr', { class: 'total-row' }, el('th', { scope: 'row', text: 'Totals' }), ...numCells(t, 'n'), el('td')),
      el('tr', { class: 'goal-row' }, el('th', { scope: 'row', text: 'Your daily goal' }), ...numCells(g, 'n'), el('td')),
      el('tr', { class: 'remain-row' }, el('th', { scope: 'row', text: 'Remaining' }),
        ...KEYS.map(k => { const v = g[k] - t[k] + (k === 'calories' ? burned : 0); return el('td', { class: `n ${v < 0 ? 'neg' : 'pos'}`, text: num(v, k) }); }), el('td')),
      headRow(''));
    table.append(foot);
    mealsWrap.replaceChildren(table);
  }

  function renderExercise(d) {
    const items = store.burned.filter(b => b.date === d);
    const table = el('table', { class: 'diary-table ex-table' },
      el('thead', {}, el('tr', { class: 'diary-cols' }, el('th', { scope: 'col', text: 'Exercise' }), el('th', { scope: 'col' }, 'Minutes'), el('th', { scope: 'col' }, 'Calories burned', el('small', { text: 'kcal' })), el('th', { 'aria-label': 'Actions' }))));
    const body = el('tbody');
    if (!items.length) body.append(el('tr', {}, el('td', { colspan: '4', class: 'muted-cell', text: 'No exercise logged. Calories you burn are added back to your daily budget.' })));
    for (const b of items) body.append(el('tr', { class: 'food-row' }, el('td', {}, el('strong', { text: b.name })), el('td', { class: 'n', text: b.minutes ? String(b.minutes) : '—' }), el('td', { class: 'n', text: kcal(b.calories) }),
      el('td', {}, el('button', { type: 'button', class: 'delete', 'aria-label': `Delete ${b.name}`, text: '×', onclick: () => { store.burned = store.burned.filter(x => x.id !== b.id); persist(); render(); } }))));
    const total = items.reduce((n, b) => n + b.calories, 0), mins = items.reduce((n, b) => n + (b.minutes || 0), 0);
    body.append(el('tr', { class: 'meal-foot' }, el('td', {}, el('button', { type: 'button', class: 'add-link', text: '＋ Add exercise', onclick: () => exDialog.showModal() })),
      el('td', { class: 'n sub', text: items.length ? String(mins) : '' }), el('td', { class: 'n sub', text: items.length ? kcal(total) : '' }), el('td')));
    table.append(body);
    exerciseWrap.replaceChildren(table);
  }

  function renderWater(d) {
    const ml = store.water[d] || 0;
    const setWater = v => { const n = Math.max(0, Math.min(20000, v)); if (n) store.water[d] = n; else delete store.water[d]; persist(); renderWater(d); };
    // Tap a glass to fill up to it; tap the last full glass again to empty it.
    const glasses = el('div', { class: 'glasses', role: 'group', 'aria-label': 'Glasses of water' }, ...Array.from({ length: WATER_GOAL_ML / GLASS_ML }, (_, i) => {
      const upTo = (i + 1) * GLASS_ML, full = ml >= upTo;
      return el('button', { type: 'button', class: full ? 'full' : '', 'aria-label': `${i + 1} glass${i ? 'es' : ''} (${upTo} ml)`, 'aria-pressed': String(full),
        onclick: () => setWater(full && ml < upTo + GLASS_ML ? i * GLASS_ML : upTo) });
    }));
    waterWrap.replaceChildren(el('h3', { text: 'Water' }),
      el('p', { class: 'water-val' }, el('strong', { text: `${ml.toLocaleString('en-IN')} ml` }), ` of ${WATER_GOAL_ML.toLocaleString('en-IN')} ml · ${Math.floor(ml / GLASS_ML)} glasses`),
      glasses,
      el('div', { class: 'water-btns' },
        el('button', { type: 'button', class: 'secondary', text: '− 250', 'aria-label': 'Remove 250 ml', onclick: () => setWater(ml - 250) }),
        ...[250, 500, 1000].map(v => el('button', { type: 'button', class: 'secondary', text: `+ ${v}`, 'aria-label': `Add ${v} ml`, onclick: () => setWater(ml + v) }))));
  }

  function renderComplete(d) {
    const entries = foodsFor(d);
    if (!store.completed[d]) {
      completeWrap.replaceChildren(el('button', { type: 'button', class: 'primary', text: 'Complete this entry', onclick: () => {
        if (!entries.length) return toast('Log at least one food before completing the day');
        store.completed[d] = true; persist(); renderComplete(d);
      } }), el('p', { text: "When you're done logging for the day, complete the entry to see where today's habits lead." }));
      return;
    }
    const m = maintenance();
    const eaten = sum(entries).calories, burned = store.burned.filter(b => b.date === d).reduce((n, b) => n + b.calories, 0);
    const msg = m
      ? [el('span', { text: 'If every day were like today, you would weigh' }), el('strong', { text: `${r1(m.weight + (eaten - burned - m.tdee) * 35 / 7700)} kg` }), el('span', { text: 'in 5 weeks' })]
      : [el('span', { text: 'Fill in the maintenance calorie calculator below to see your 5-week weight projection.' })];
    completeWrap.replaceChildren(el('div', { class: 'diary-card projection' }, el('div', { class: 'eyebrow', text: 'ENTRY COMPLETE ✓' }), el('p', { class: 'proj' }, ...msg),
      el('button', { type: 'button', class: 'secondary', text: 'Make additional entries', onclick: () => { delete store.completed[d]; persist(); renderComplete(d); } })));
  }

  // ---------- day plan + "fill the rest" suggestions ----------
  // A food at an amount, shown the way you would say it: "2 eggs", "250 g", "2 × 1 rounded scoop (35 g)".
  const WEIGHT_SERVING = /^\s*\d+(?:\.\d+)?\s*(?:g|ml)(?![a-z])/i;
  function portion(food, servings) {
    const p = piecesOf(food.serving), g = gramsOf(food.serving);
    if (p) { const n = Math.max(1, Math.round(servings * p.n)); return { servings: n / p.n, text: piecesText(n, p), extra: { pieces: n } }; }
    if (g && WEIGHT_SERVING.test(food.serving)) { const grams = Math.max(1, Math.round(servings * g)); return { servings: grams / g, text: `${grams} g`, extra: { grams } }; }
    const s = r1(servings);
    return { servings: s, text: s === 1 ? food.serving : `${s} × ${food.serving}`, extra: {} };
  }
  const macroLine = t => `${kcal(t.calories)} kcal · P ${Math.round(t.protein)} g · C ${Math.round(t.carbs)} g · F ${Math.round(t.fat)} g`;
  const timesBase = (food, s) => Object.fromEntries(KEYS.map(k => [k, (Number(food.base[k]) || 0) * s]));
  const libFood = f => ({ name: f.name, serving: f.serving, base: Object.fromEntries(KEYS.map(k => [k, Number(f[k]) || 0])) });

  // Plan: one saved day of food. Ticking an item logs it to the day shown; unticking removes that entry again.
  const doneFor = d => store.planDone[d] || {};
  const planEntry = (d, item) => { const id = doneFor(d)[item.id]; return id && data.foods.find(f => f.id === id && f.date === d); };
  function setPlanDone(d, item, on) {
    const done = { ...doneFor(d) };
    if (on && !planEntry(d, item)) done[item.id] = addEntry(item.meal, item, item.servings, item.extra || {}).id;
    if (!on) { const e = planEntry(d, item); if (e) data.foods = data.foods.filter(f => f.id !== e.id); delete done[item.id]; }
    if (Object.keys(done).length) store.planDone[d] = done; else delete store.planDone[d];
    save(); persist(); render();
  }
  const planItem = (meal, food, servings) => { const p = portion(food, servings); return { id: crypto.randomUUID(), meal, name: food.name, serving: food.serving, base: { ...food.base }, servings: p.servings, extra: p.extra, text: p.text }; };
  function planFromDay(d) {
    const items = foodsFor(d).filter(f => !f.quick);
    if (!items.length) return toast('Log the foods of a good day first, then save it as your plan');
    if (store.plan.length && !confirm('Replace your current plan with the foods logged on this day?')) return;
    store.plan = items.map(f => ({ id: crypto.randomUUID(), meal: f.meal, name: f.name, serving: f.serving || '1 serving', base: baseOf(f), servings: Number(f.servings) || 1,
      extra: f.grams ? { grams: f.grams } : f.pieces ? { pieces: f.pieces } : {},
      text: f.grams ? `${r1(f.grams)} g` : f.pieces ? piecesText(f.pieces, piecesOf(f.serving)) : portion(f, Number(f.servings) || 1).text }));
    store.planDone = {};
    persist(); toast('Saved as your day plan'); render();
  }
  // A starting plan from the food library: ~2,000 kcal, 156 g protein (2 g per kg at 78 kg).
  const SAMPLE_PLAN = [
    ['Breakfast', 'Oats, raw (Quaker)', 50, 'g'], ['Breakfast', 'Toned milk (Amul Taaza)', 250, 'g'], ['Breakfast', 'Banana', 1, 'piece'], ['Breakfast', 'Chia seeds (Pro V)', 5, 'g'],
    ['Breakfast', 'Egg, boiled (Henfruit)', 2, 'piece'], ['Breakfast', 'Egg white, boiled (no yolk)', 3, 'piece'],
    ['Lunch', 'Roti (plain, no ghee)', 2, 'piece'], ['Lunch', 'Soya Chunks (Fortune)', 40, 'g'], ['Lunch', 'Green beans, raw', 100, 'g'],
    ['Snack', 'Whey Cold Coffee (Avvatar)', 2, 'serving'], ['Snack', 'Guava (amrood)', 200, 'g'], ['Snack', 'Soy milk, unsweetened (So Good)', 1, 'serving'],
    ['Dinner', 'Paneer (homemade)', 100, 'g'], ['Dinner', 'Basmati rice, raw', 50, 'g']];
  function loadSamplePlan() {
    const lib = new Map((window.FOOD_LIBRARY || []).map(f => [f.name, libFood(f)]));
    store.plan = SAMPLE_PLAN.filter(([, name]) => lib.has(name)).map(([meal, name, amount, unitName]) => {
      const food = lib.get(name), p = piecesOf(food.serving), g = gramsOf(food.serving);
      return planItem(meal, food, unitName === 'piece' ? amount / (p?.n || 1) : unitName === 'g' ? amount / (g || 1) : amount);
    });
    store.planDone = {};
    persist(); toast('Sample plan loaded. Change it any time with "Save this day as my plan".'); render();
  }
  function renderPlan(d) {
    const plan = store.plan, done = plan.filter(i => planEntry(d, i));
    const total = sum(plan.map(i => timesBase(i, i.servings)));
    planWrap.replaceChildren(el('summary', {}, el('h3', { text: 'Day plan' }),
      el('span', { class: 'plan-meta', text: plan.length ? `${done.length} / ${plan.length} eaten · ${kcal(total.calories)} kcal planned` : 'Not set' })));
    if (!plan.length) {
      planWrap.append(el('p', { class: 'plan-note', text: 'Plan your day once, then tick each food off as you eat it: it goes straight into the diary below.' }),
        el('div', { class: 'plan-actions' },
          el('button', { type: 'button', class: 'primary', text: 'Load sample plan (~2,000 kcal, 156 g protein)', onclick: loadSamplePlan }),
          el('button', { type: 'button', class: 'secondary', text: 'Save this day as my plan', onclick: () => planFromDay(d) })));
      return;
    }
    const list = el('div', { class: 'plan-meals' });
    for (const [meal, label] of MEALS) {
      const items = plan.filter(i => i.meal === meal);
      if (!items.length) continue;
      const open = items.filter(i => !planEntry(d, i));
      list.append(el('div', { class: 'plan-meal' },
        el('div', { class: 'plan-meal-head' }, el('b', { text: label }), el('small', { text: `${kcal(sum(items.map(i => timesBase(i, i.servings))).calories)} kcal` }),
          open.length ? el('button', { type: 'button', class: 'link-btn', text: 'Ate all', onclick: () => {
            const all = { ...doneFor(d) };
            for (const i of open) all[i.id] = addEntry(i.meal, i, i.servings, i.extra || {}).id;
            store.planDone[d] = all; save(); persist(); render();
          } }) : el('span', { class: 'plan-tick', text: '✓ done' })),
        ...items.map(i => {
          const on = !!planEntry(d, i), t = timesBase(i, i.servings);
          return el('div', { class: `plan-item${on ? ' on' : ''}` },
            el('label', {}, el('input', { type: 'checkbox', checked: on, onchange: e => setPlanDone(d, i, e.target.checked) }),
              el('span', {}, el('strong', { text: i.name }), el('small', { text: `${i.text} · P ${r1(t.protein)} g` }))),
            el('b', { text: `${kcal(t.calories)}` }),
            el('button', { type: 'button', class: 'delete', title: 'Remove from plan', 'aria-label': `Remove ${i.name} from plan`, text: '×', onclick: () => {
              store.plan = store.plan.filter(x => x.id !== i.id); persist(); render();
            } }));
        })));
    }
    planWrap.append(el('p', { class: 'plan-total', text: `Plan total: ${macroLine(total)}` }), list,
      el('div', { class: 'plan-actions' },
        el('button', { type: 'button', class: 'secondary', text: 'Save this day as my plan', onclick: () => planFromDay(d) }),
        el('button', { type: 'button', class: 'secondary danger', text: 'Clear plan', onclick: () => { if (!confirm('Clear your day plan? Foods already in the diary stay.')) return; store.plan = []; store.planDone = {}; persist(); render(); } })));
  }

  // Suggestions: small combos of library foods (and your own) that come closest to what is left of today's goal.
  function candidates() {
    const seen = new Set(), out = [];
    const all = [...(window.FOOD_LIBRARY || []).map(libFood), ...store.myFoods.filter(f => f.base && !f.quick).map(f => ({ name: f.name, serving: f.serving || '1 serving', base: f.base }))];
    for (const f of all) {
      const sig = KEYS.map(k => r1(f.base[k])).join('|');
      if (!(f.base.calories > 0) || seen.has(f.name.toLowerCase()) || seen.has(sig)) continue;
      seen.add(f.name.toLowerCase()); seen.add(sig);
      const p = piecesOf(f.serving), g = gramsOf(f.serving);
      // One step = 1 piece, a sensible weight, or 1 serving. Keep amounts to what people really eat:
      // light pieces (egg whites, nuts) up to 12, others up to 4; weighed foods up to 2-3 of their serving (300 g at most);
      // packs and scoops up to 2; and never more than ~600 kcal of one food.
      const weighed = g && WEIGHT_SERVING.test(f.serving);
      const step = p ? 1 / p.n : weighed ? (g >= 100 ? 50 : g) / g : 1;
      const cap = p ? (f.base.calories / p.n < 30 ? 12 : 4) : weighed ? Math.floor(Math.min(300, g >= 100 ? 300 : g * (g <= 10 ? 3 : 2)) / (g * step)) : 2;
      const max = Math.min(cap, Math.floor(600 / (f.base.calories * step)));
      if (max >= 1) out.push({ food: f, step, max });
    }
    return out;
  }
  function suggest(left, cands) {
    const T = Object.fromEntries(KEYS.map(k => [k, Math.max(0, left[k])]));
    const loss = t => {
      const cal = (t.calories - T.calories) / Math.max(T.calories, 100);
      const pro = (t.protein - T.protein) / Math.max(T.protein, 15);
      const carb = (t.carbs - T.carbs) / Math.max(T.carbs, 20);
      const fat = (t.fat - T.fat) / Math.max(T.fat, 10);
      return (cal > 0 ? 5 : 1.5) * cal * cal + (pro < 0 ? 2.5 : 0.4) * pro * pro + 0.6 * carb * carb + (fat > 0 ? 1.2 : 0.4) * fat * fat;
    };
    const totalOf = combo => sum([...combo].map(([c, n]) => timesBase(c.food, c.step * n)));
    const combos = [];
    for (const seed of cands) {
      const combo = new Map([[seed, 1]]);
      let best = loss(totalOf(combo));
      for (let round = 0; round < 30; round++) {
        let pick = null;
        for (const c of cands) {
          const n = combo.get(c) || 0;
          if (n >= c.max || (!n && combo.size >= 3)) continue;
          combo.set(c, n + 1);
          const l = loss(totalOf(combo));
          if (l < best - 1e-6) { best = l; pick = c; }
          if (n) combo.set(c, n); else combo.delete(c);
        }
        if (!pick) break;
        combo.set(pick, (combo.get(pick) || 0) + 1);
      }
      combos.push({ combo, loss: best, total: totalOf(combo) });
    }
    // Best first. First pass: each suggestion leans on a different main protein, so they are real alternatives;
    // second pass tops up to three with other close fits.
    combos.sort((a, b) => a.loss - b.loss);
    const out = [], usedSets = new Set(), usedMain = new Set(), worst = combos.length ? combos[0].loss * 2 + 0.05 : 0;
    const amountOf = (c, n, k) => c.food.base[k] * c.step * n;
    for (const pass of [1, 2]) for (const s of combos) {
      if (out.length === 3 || (pass === 2 && s.loss > worst)) break;
      const items = [...s.combo].sort((a, b) => amountOf(...b, 'calories') - amountOf(...a, 'calories'));
      const key = items.map(([c]) => c.food.name).sort().join('|');
      const main = [...s.combo].sort((a, b) => amountOf(...b, 'protein') - amountOf(...a, 'protein'))[0][0].food.name;
      if (usedSets.has(key) || (pass === 1 && usedMain.has(main))) continue;
      usedSets.add(key); usedMain.add(main);
      out.push({ ...s, items: items.map(([c, n]) => ({ food: c.food, ...portion(c.food, c.step * n) })) });
    }
    return out;
  }
  let fillMeal = '';
  function renderFill(d) {
    const g = goals(), t = sum(foodsFor(d));
    const burned = store.burned.filter(b => b.date === d).reduce((n, b) => n + b.calories, 0);
    const left = { calories: g.calories + burned - t.calories, protein: g.protein - t.protein, carbs: g.carbs - t.carbs, fat: g.fat - t.fat };
    const chips = el('div', { class: 'fill-left' }, ...[['calories', 'kcal', ''], ['protein', 'g', 'P'], ['carbs', 'g', 'C'], ['fat', 'g', 'F']].map(([k, u, l]) =>
      el('span', { class: `fill-chip m-${k}${left[k] < 0 ? ' over' : ''}` }, l ? `${l} ` : '', el('b', { text: k === 'calories' ? kcal(Math.abs(left[k])) : String(Math.round(Math.abs(left[k]))) }), ` ${u} ${left[k] < 0 ? 'over' : 'left'}`)));
    fillWrap.replaceChildren(el('div', { class: 'fill-head' }, el('h3', { text: 'Finish today' }), chips));
    if (left.calories < 80) {
      const msg = left.protein > 10 ? `Calories are done, but you are ${Math.round(left.protein)} g protein short. Egg whites (17 kcal, 3.6 g protein each) are the leanest fix.` : 'You have hit today\'s goal. Nothing more needed.';
      return fillWrap.append(el('p', { class: 'plan-note', text: msg }));
    }
    if (left.calories > 1200) return fillWrap.append(el('p', { class: 'plan-note', text: 'Once less than 1,200 kcal is left, foods that fit what remains will show up here.' }));
    if (!fillMeal || !MEALS.some(([m]) => m === fillMeal)) { const h = new Date().getHours(); fillMeal = h < 11 ? 'Breakfast' : h < 16 ? 'Lunch' : h < 19 ? 'Snack' : 'Dinner'; }
    const mealPick = el('select', { 'aria-label': 'Add suggestions to meal', onchange: e => { fillMeal = e.target.value; } }, ...MEALS.map(([v, l]) => el('option', { value: v, text: l, selected: v === fillMeal })));
    const list = el('div', { class: 'fill-list' });
    for (const s of suggest(left, candidates())) {
      list.append(el('div', { class: 'fill-combo' },
        el('div', { class: 'fill-foods' }, el('ul', {}, ...s.items.map(i => el('li', {}, el('strong', { text: i.food.name }), ` · ${i.text}`))),
          el('small', { text: macroLine(s.total) })),
        el('button', { type: 'button', class: 'secondary', text: 'Add', 'aria-label': 'Add these foods to the diary', onclick: () => {
          for (const i of s.items) addEntry(fillMeal, i.food, i.servings, i.extra);
          if (save()) toast(`Added to ${mealLabel(fillMeal)}`);
          render();
        } })));
    }
    fillWrap.append(list, el('label', { class: 'fill-meal' }, 'Add to ', mealPick));
  }

  function render() {
    const d = day();
    if (!dateInput.value) dateInput.value = d;
    const today = localDate();
    const rel = d === today ? 'Today' : d === shift(today, -1) ? 'Yesterday' : d === shift(today, 1) ? 'Tomorrow' : '';
    nav.label.replaceChildren(rel ? el('b', { text: rel }) : '', parse(d).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    renderSummary(d); renderPlan(d); renderFill(d); renderMeals(d); renderExercise(d); renderWater(d); renderComplete(d);
    if (document.activeElement !== notesArea) notesArea.value = store.notes[d] || '';
  }
  window.renderDiary = render;

  // ---------- add / edit food dialog ----------
  const fd = { meal: 'Breakfast', editId: null, picked: null };
  const field = (label, input) => el('label', {}, label, input);
  const numInput = (id, attrs = {}) => el('input', { id, type: 'number', min: '0', max: '20000', step: 'any', inputmode: 'decimal', ...attrs });
  const mealSelect = el('select', { id: 'fd-meal' }, ...MEALS.map(([v, l]) => el('option', { value: v, text: l })));
  mealSelect.onchange = () => { fd.meal = mealSelect.value; title.textContent = fd.editId ? 'Edit entry' : `Add food to ${mealLabel(fd.meal)}`; };
  const title = el('h2', { text: 'Add food' });
  const tabs = el('div', { class: 'fd-tabs', role: 'tablist' });
  const panes = {};

  // Search pane
  const search = el('input', { id: 'fd-search', type: 'search', placeholder: 'Search foods, e.g. roti, paneer, banana', autocomplete: 'off' });
  const results = el('div', { class: 'fd-results', role: 'listbox', 'aria-label': 'Foods' });
  const picked = el('div', { class: 'fd-picked', hidden: true });
  const servings = numInput('fd-servings', { min: '0.01', max: '100', value: '1', required: true });
  // Amount can be typed in grams when the serving says how many grams it is ("100 g", "1 roti (40 g)"),
  // and in pieces when it starts with a count ("5 cashews (9 g)").
  // Unit toggle (grams | pieces | servings); `unit.value` holds the current choice.
  const unitBtns = Object.fromEntries([['g', 'grams'], ['piece', 'pieces'], ['serving', 'servings']].map(([u, text]) =>
    [u, el('button', { type: 'button', text, 'aria-pressed': 'false', onclick: () => setUnit(u) })]));
  const unit = el('div', { class: 'g-mode fd-unit', id: 'fd-unit', role: 'group', 'aria-label': 'Unit' }, unitBtns.g, unitBtns.piece, unitBtns.serving);
  unit.value = 'serving';
  const amountLabel = el('div', { class: 'fd-amount' }, el('label', { for: 'fd-servings', text: 'Amount' }), el('div', { class: 'fd-amount-row' }, servings, unit));
  const preview = el('div', { class: 'fd-preview' });
  const pickBtn = el('button', { type: 'submit', class: 'primary', text: 'Add to diary' });
  const removeBtn = el('button', { type: 'button', class: 'secondary danger', text: 'Remove from diary', hidden: true });
  picked.append(el('div', { class: 'fd-picked-head' }, el('div', {}, el('strong', { id: 'fd-picked-name' }), el('small', { id: 'fd-picked-serving' })), el('button', { type: 'button', class: 'link-btn', id: 'fd-change', text: 'Change' })),
    amountLabel, preview, pickBtn, removeBtn);
  const searchForm = el('form', { class: 'fd-pane' }, field('Search foods', search), results, picked);
  panes.search = searchForm;

  // Size of one unit, in servings' terms: the amount box divided by this is the number of servings.
  const unitSize = u => u === 'g' ? fd.pickedGrams : u === 'piece' ? fd.pickedPieces?.n || 0 : 1;
  const pickedServings = () => { const v = Number(servings.value) || 0, k = unitSize(unit.value); return k ? v / k : v; };
  function setUnit(u) {
    const s = pickedServings();
    unit.value = u;
    for (const [k, b] of Object.entries(unitBtns)) { b.classList.toggle('active', k === u); b.setAttribute('aria-pressed', String(k === u)); }
    servings.max = u === 'g' ? '20000' : u === 'piece' ? '1000' : '100';
    servings.min = u === 'g' ? '0.1' : u === 'piece' ? '1' : '0.01';
    servings.step = u === 'piece' ? '1' : 'any';
    if (s > 0) servings.value = u === 'g' ? r1(s * fd.pickedGrams) : u === 'piece' ? Math.round(s * fd.pickedPieces.n) : Math.round(s * 100) / 100;
    renderPreview();
  }
  function renderPreview() {
    const s = pickedServings(), b = fd.picked?.base || {};
    preview.replaceChildren(...NUTRIENTS.map(([k, label, unit]) => el('div', {}, el('span', { text: label }), el('strong', { text: `${num((b[k] || 0) * s, k)} ${unit}` }))));
  }
  servings.addEventListener('input', renderPreview);
  // prefer: the unit to start in when the food has it ('piece' first, then 'g', for a new pick).
  function pick(food, s = 1, prefer) {
    fd.picked = food;
    const quick = food.serving === 'Quick add';
    fd.pickedGrams = quick ? 0 : gramsOf(food.serving);
    fd.pickedPieces = quick ? null : piecesOf(food.serving);
    searchForm.querySelector('#fd-picked-name').textContent = food.name;
    searchForm.querySelector('#fd-picked-serving').textContent = `${food.serving} · ${kcal(food.base.calories)} kcal per serving`;
    // Counted foods show pieces instead of servings (5 cashews = 1 serving would only confuse).
    unitBtns.g.hidden = !fd.pickedGrams; unitBtns.piece.hidden = !fd.pickedPieces; unitBtns.serving.hidden = !!fd.pickedPieces;
    if (fd.pickedPieces) unitBtns.piece.textContent = fd.pickedPieces.many;
    unit.hidden = !fd.pickedGrams && !fd.pickedPieces;
    const ok = u => u === 'g' ? !!fd.pickedGrams : u === 'piece' ? !!fd.pickedPieces : !fd.pickedPieces;
    servings.value = Math.round((Number(s) || 1) * 100) / 100; unit.value = 'serving';
    setUnit([prefer, 'piece', 'g', 'serving'].find(u => u && ok(u)) || 'piece');
    picked.hidden = false; results.hidden = true; search.closest('label').hidden = true;
    renderPreview(); servings.focus(); servings.select();
  }
  searchForm.querySelector('#fd-change').onclick = () => { if (fd.editId) return; fd.picked = null; picked.hidden = true; results.hidden = false; search.closest('label').hidden = false; search.focus(); };
  function renderResults() {
    const q = search.value.trim().toLowerCase();
    const mine = store.myFoods.map(f => ({ ...f, source: 'My food' }));
    // A library food you have logged shows up once, as recent, with the library's current serving, values and other names
    // (so an entry logged before the library changed, e.g. "6 almonds" vs "6 almonds (7 g)", is not listed twice).
    const libByName = new Map((window.FOOD_LIBRARY || []).map(f => [f.name.toLowerCase(), f]));
    const fromLib = (f, source) => ({ name: f.name, serving: f.serving, aliases: f.aliases || [], base: Object.fromEntries(KEYS.map(k => [k, Number(f[k]) || 0])), source });
    const recent = recentFoods()
      .map(r => libByName.has(r.name.toLowerCase()) ? fromLib(libByName.get(r.name.toLowerCase()), 'Recent') : r)
      .filter((r, i, arr) => arr.findIndex(x => x.name.toLowerCase() === r.name.toLowerCase() && x.serving === r.serving) === i)
      .filter(r => !mine.some(m => m.name.toLowerCase() === r.name.toLowerCase() && m.serving === r.serving));
    for (const f of mine) if (!f.aliases && libByName.has(f.name.toLowerCase())) f.aliases = libByName.get(f.name.toLowerCase()).aliases || [];
    const seen = new Set([...mine, ...recent].map(f => `${f.name}|${f.serving}`.toLowerCase()));
    const library = (window.FOOD_LIBRARY || []).filter(f => !seen.has(`${f.name}|${f.serving}`.toLowerCase())).map(f => fromLib(f, 'Library'));
    const hit = f => !q || f.name.toLowerCase().includes(q) || (f.aliases || []).some(a => a.toLowerCase().includes(q));
    // Your own foods first; with no search text, the library waits until you type.
    const all = [...mine, ...recent].filter(hit).concat(q ? library.filter(hit) : []).slice(0, 40);
    results.replaceChildren(el('div', { class: 'fd-results-label', text: q ? 'Matches' : 'Recent & My Foods' }));
    if (!all.length) {
      results.append(el('p', { class: 'fd-empty', text: q ? 'No match yet. Use Create food to add it once, then it will show up here.' : 'Foods you log will appear here so you can add them again in one tap.' }));
      return;
    }
    for (const f of all) results.append(el('button', { type: 'button', class: 'fd-result', role: 'option', onclick: () => pick(f) },
      el('span', {}, el('strong', { text: f.name }), el('small', { text: `${f.source} · ${f.serving} · C ${r1(f.base.carbs)}g / F ${r1(f.base.fat)}g / P ${r1(f.base.protein)}g` })),
      el('b', { text: `${kcal(f.base.calories)} kcal` })));
  }
  search.addEventListener('input', renderResults);
  searchForm.onsubmit = e => {
    e.preventDefault();
    const s = pickedServings();
    if (!fd.picked || !(s > 0)) return servings.reportValidity();
    const grams = unit.value === 'g' ? r1(servings.value) : undefined;
    const pieces = unit.value === 'piece' ? Math.round(Number(servings.value)) : undefined;
    if (fd.editId) {
      const f = data.foods.find(x => x.id === fd.editId);
      if (f) { f.base = baseOf(f); f.servings = s; f.grams = grams; f.pieces = pieces; f.meal = fd.meal; f.serving = f.serving || '1 serving'; applyServings(f); }
      if (save()) toast('Entry updated');
    } else {
      addEntry(fd.meal, fd.picked, s, grams ? { grams } : pieces ? { pieces } : {});
      if (save()) toast(`Added to ${mealLabel(fd.meal)}`);
    }
    foodDialog.close(); render();
  };
  removeBtn.onclick = () => { data.foods = data.foods.filter(x => x.id !== fd.editId); save(); foodDialog.close(); render(); };

  // Quick add pane
  const quick = Object.fromEntries(KEYS.map(k => [k, numInput(`fd-q-${k}`, k === 'calories' ? { required: true } : { value: '0' })]));
  const quickForm = el('form', { class: 'fd-pane' }, el('p', { text: 'Know only the calories? Add them straight to this meal.' }),
    field('Calories (kcal)', quick.calories), el('div', { class: 'row' }, field('Carbs (g)', quick.carbs), field('Fat (g)', quick.fat), field('Protein (g)', quick.protein)),
    el('button', { type: 'submit', class: 'primary', text: 'Add to diary' }));
  quickForm.onsubmit = e => {
    e.preventDefault();
    const base = Object.fromEntries(KEYS.map(k => [k, Number(quick[k].value) || 0]));
    addEntry(fd.meal, { name: 'Quick add', serving: 'Quick add', base }, 1, { quick: true });
    if (save()) toast(`Added to ${mealLabel(fd.meal)}`);
    foodDialog.close(); render();
  };
  panes.quick = quickForm;

  // Create food pane
  const cName = el('input', { id: 'fd-c-name', required: true, maxlength: '100', placeholder: 'e.g. Paneer bhurji' });
  const cServing = el('input', { id: 'fd-c-serving', required: true, maxlength: '60', value: '1 serving', placeholder: 'e.g. 1 bowl (200 g)' });
  const cVals = Object.fromEntries(KEYS.map(k => [k, numInput(`fd-c-${k}`, k === 'calories' ? { required: true } : { value: '0', required: true })]));
  const cServings = numInput('fd-c-servings', { min: '0.01', max: '100', value: '1', required: true });
  const cSave = el('input', { type: 'checkbox', id: 'fd-c-save', checked: true });
  const createForm = el('form', { class: 'fd-pane' }, el('p', { text: 'Enter nutrition per serving, from the label or your own estimate.' }),
    field('Food name', cName), field('Serving size', cServing),
    el('div', { class: 'row' }, field('Calories (kcal)', cVals.calories), field('Servings eaten', cServings)),
    el('div', { class: 'row' }, field('Carbs (g)', cVals.carbs), field('Fat (g)', cVals.fat), field('Protein (g)', cVals.protein)),
    el('label', { class: 'check' }, cSave, 'Save to My Foods for next time'),
    el('button', { type: 'submit', class: 'primary', text: 'Add to diary' }));
  createForm.onsubmit = e => {
    e.preventDefault();
    const name = cName.value.trim(), serving = cServing.value.trim();
    if (!name || !serving) return;
    const food = { name, serving, base: Object.fromEntries(KEYS.map(k => [k, Number(cVals[k].value) || 0])) };
    if (cSave.checked) {
      store.myFoods = store.myFoods.filter(f => !(f.name.toLowerCase() === name.toLowerCase() && f.serving === serving));
      store.myFoods.unshift({ id: crypto.randomUUID(), ...food });
      persist();
    }
    addEntry(fd.meal, food, Number(cServings.value) || 1);
    if (save()) toast(`Added to ${mealLabel(fd.meal)}`);
    foodDialog.close(); render();
  };
  panes.create = createForm;

  // Templates pane: a saved set of foods added in one tap.
  const tplList = el('div', { class: 'fd-results' });
  const tplPane = el('div', { class: 'fd-pane' }, el('p', { text: 'Save a meal with Quick tools → "Save meal as template", then add it here in one tap.' }), tplList);
  function renderTemplates() {
    tplList.replaceChildren();
    if (!store.templates.length) return tplList.append(el('p', { class: 'fd-empty', text: 'No templates yet.' }));
    for (const t of store.templates) {
      const tot = sum(t.items);
      tplList.append(el('div', { class: 'fd-tpl' },
        el('button', { type: 'button', class: 'fd-result', onclick: () => {
          for (const f of t.items) addEntry(fd.meal, f, Number(f.servings) || 1, f.quick ? { quick: true } : {});
          if (save()) toast(`Added "${t.name}" to ${mealLabel(fd.meal)}`);
          foodDialog.close(); render();
        } }, el('span', {}, el('strong', { text: t.name }), el('small', { text: t.items.map(f => f.name).join(', ') })), el('b', { text: `${kcal(tot.calories)} kcal` })),
        el('button', { type: 'button', class: 'delete', 'aria-label': `Delete template ${t.name}`, text: '×', onclick: () => {
          if (!confirm(`Delete template "${t.name}"?`)) return;
          store.templates = store.templates.filter(x => x.id !== t.id); persist(); renderTemplates();
        } })));
    }
  }
  panes.templates = tplPane;
  function saveTemplate(meal, d) {
    const items = foodsFor(d).filter(f => f.meal === meal);
    if (!items.length) return toast(`Log some ${mealLabel(meal).toLowerCase()} first`);
    const name = (prompt('Name this template', `My ${mealLabel(meal).toLowerCase()}`) || '').trim().slice(0, 60);
    if (!name) return;
    const keep = items.map(f => ({ name: f.name, serving: f.serving || '1 serving', servings: Number(f.servings) || 1, base: baseOf(f), quick: f.quick || undefined, ...Object.fromEntries(KEYS.map(k => [k, f[k]])) }));
    store.templates = store.templates.filter(t => t.name.toLowerCase() !== name.toLowerCase());
    store.templates.unshift({ id: crypto.randomUUID(), name, items: keep });
    persist(); toast(`Saved template "${name}"`);
  }

  // Scan pane: barcode → Open Food Facts (free, public). Camera where the browser can read barcodes, typing everywhere.
  const scanCode = el('input', { id: 'fd-barcode', inputmode: 'numeric', pattern: '[0-9]{6,14}', maxlength: '14', placeholder: 'e.g. 8901058000290', autocomplete: 'off' });
  const scanVideo = el('video', { class: 'fd-video', playsinline: true, muted: true, hidden: true });
  const scanMsg = el('p', { class: 'fd-empty' });
  const camBtn = el('button', { type: 'button', class: 'secondary fd-cam', text: '📷 Scan with camera' });
  const scanForm = el('form', { class: 'fd-pane' }, el('p', { text: 'Scan the barcode on a packet, or type its number.' }), camBtn, scanVideo,
    field('Barcode number', scanCode), el('button', { type: 'submit', class: 'primary', text: 'Look up' }), scanMsg);
  panes.scan = scanForm;
  let camStream = null, camTimer = null;
  function stopCamera() { clearInterval(camTimer); camTimer = null; camStream?.getTracks().forEach(t => t.stop()); camStream = null; scanVideo.hidden = true; }
  camBtn.hidden = !('BarcodeDetector' in window && navigator.mediaDevices?.getUserMedia);
  camBtn.onclick = async () => {
    if (camStream) return stopCamera();
    try {
      const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      scanVideo.srcObject = camStream; scanVideo.hidden = false; await scanVideo.play();
      scanMsg.textContent = 'Point the camera at the barcode…';
      camTimer = setInterval(async () => {
        const [hit] = await detector.detect(scanVideo).catch(() => []);
        if (hit) { stopCamera(); scanCode.value = hit.rawValue; lookup(hit.rawValue); }
      }, 300);
    } catch { stopCamera(); scanMsg.textContent = 'Camera not available. Type the barcode number instead.'; }
  };
  async function lookup(code) {
    scanMsg.textContent = 'Looking it up…';
    try {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,nutriments,serving_size,serving_quantity`);
      const j = await r.json();
      const p = j.product, n = p?.nutriments;
      if (!p || !n) { scanMsg.textContent = 'Not found in Open Food Facts. Use Create food to add it from the label.'; return; }
      const per100 = { calories: n['energy-kcal_100g'] ?? (n.energy_100g ? n.energy_100g / 4.184 : 0), carbs: n.carbohydrates_100g || 0, fat: n.fat_100g || 0, protein: n.proteins_100g || 0 };
      const q = Number(p.serving_quantity);
      const name = [p.product_name, p.brands?.split(',')[0]].filter(Boolean).join(' · ').slice(0, 100) || `Barcode ${code}`;
      const food = q > 0 ? { name, serving: p.serving_size || `${q} g`, base: Object.fromEntries(KEYS.map(k => [k, r1(per100[k] * q / 100)])) }
        : { name, serving: '100 g', base: Object.fromEntries(KEYS.map(k => [k, r1(per100[k])])) };
      // Keep it in My Foods so search finds it next time.
      store.myFoods = store.myFoods.filter(f => !(f.name.toLowerCase() === food.name.toLowerCase() && f.serving === food.serving));
      store.myFoods.unshift({ id: crypto.randomUUID(), ...food, barcode: code });
      persist();
      scanMsg.textContent = '';
      showTab('search'); pick(food);
    } catch { scanMsg.textContent = 'Could not reach Open Food Facts. Check your internet and try again.'; }
  }
  scanForm.onsubmit = e => { e.preventDefault(); const c = scanCode.value.replace(/\D/g, ''); if (c.length < 6) return scanCode.reportValidity(); lookup(c); };

  const tabDefs = [['search', 'Search'], ['quick', 'Quick add'], ['create', 'Create'], ['templates', 'Templates'], ['scan', 'Scan']];
  const tabBtns = Object.fromEntries(tabDefs.map(([k, l]) => [k, el('button', { type: 'button', role: 'tab', text: l, onclick: () => showTab(k) })]));
  tabs.append(...Object.values(tabBtns));
  function showTab(k) {
    for (const [name, pane] of Object.entries(panes)) pane.hidden = name !== k;
    for (const [name, b] of Object.entries(tabBtns)) { b.classList.toggle('active', name === k); b.setAttribute('aria-selected', String(name === k)); }
    if (k !== 'scan') stopCamera();
    if (k === 'templates') renderTemplates();
    const focus = { search: picked.hidden ? search : servings, quick: quick.calories, create: cName, scan: scanCode }[k];
    if (focus) setTimeout(() => focus.focus());
  }

  const foodDialog = el('dialog', { id: 'diary-food-dialog', class: 'diary-dialog' },
    el('div', { class: 'dialog-top' }, title, el('button', { type: 'button', 'aria-label': 'Close', text: '×', onclick: () => foodDialog.close() })),
    field('Meal', mealSelect), tabs, panes.search, panes.quick, panes.create, panes.templates, panes.scan);
  document.body.append(foodDialog);
  foodDialog.addEventListener('close', stopCamera);

  function openFood(meal, mode, editId) {
    fd.meal = meal; fd.editId = editId || null; fd.picked = null;
    mealSelect.value = meal;
    title.textContent = fd.editId ? 'Edit entry' : `Add food to ${mealLabel(meal)}`;
    for (const f of [searchForm, quickForm, createForm, scanForm]) f.reset();
    scanMsg.textContent = '';
    cSave.checked = true;
    search.value = ''; picked.hidden = true; results.hidden = false; search.closest('label').hidden = false;
    tabs.hidden = !!fd.editId; removeBtn.hidden = !fd.editId; pickBtn.textContent = fd.editId ? 'Save changes' : 'Add to diary';
    searchForm.querySelector('#fd-change').hidden = !!fd.editId;
    renderResults();
    foodDialog.showModal();
    if (fd.editId) {
      const f = data.foods.find(x => x.id === fd.editId);
      if (!f) return foodDialog.close();
      showTab('search');
      if (f.quick) { pick({ name: 'Quick add', serving: 'Quick add', base: baseOf(f) }, f.servings || 1); }
      else pick({ name: f.name, serving: f.serving || '1 serving', base: baseOf(f) }, Number(f.servings) || 1, f.grams ? 'g' : f.pieces ? 'piece' : 'serving');
    } else showTab(mode === 'edit' ? 'search' : mode);
  }

  // ---------- exercise dialog ----------
  const exName = el('input', { required: true, maxlength: '100', placeholder: 'e.g. Brisk walking, cycling' });
  const exMin = numInput('ex-min', { max: '1440', step: '1', placeholder: '30' });
  const exCal = numInput('ex-cal', { required: true, placeholder: '200' });
  const exForm = el('form', {}, el('div', { class: 'dialog-top' }, el('h2', { text: 'Add exercise' }), el('button', { type: 'button', 'aria-label': 'Close', text: '×', onclick: () => exDialog.close() })),
    el('p', { text: 'Calories you burn are added back to your daily budget.' }),
    field('Exercise', exName), el('div', { class: 'row' }, field('Minutes', exMin), field('Calories burned', exCal)),
    el('button', { type: 'submit', class: 'primary', text: 'Add exercise' }));
  const exDialog = el('dialog', { class: 'diary-dialog' }, exForm);
  exForm.onsubmit = e => {
    e.preventDefault();
    const name = exName.value.trim();
    if (!name) return;
    store.burned.push({ id: crypto.randomUUID(), date: day(), name, minutes: Math.round(Number(exMin.value) || 0), calories: Math.round(Number(exCal.value) || 0) });
    persist(); exForm.reset(); exDialog.close(); render(); toast('Exercise added');
  };
  document.body.append(exDialog);

  // ---------- goals dialog ----------
  const gAuto = el('input', { type: 'checkbox', id: 'g-auto' });
  const gAutoHint = el('small', { class: 'hint' });
  const gWeekly = el('select', { id: 'g-weekly' }, ...[[-1, 'Lose 1 kg per week'], [-0.75, 'Lose 0.75 kg per week'], [-0.5, 'Lose 0.5 kg per week'], [-0.25, 'Lose 0.25 kg per week'], [0, 'Maintain weight'], [0.25, 'Gain 0.25 kg per week'], [0.5, 'Gain 0.5 kg per week']].map(([v, l]) => el('option', { value: String(v), text: l })));
  const gCal = numInput('g-cal', { min: '500', max: '10000', step: '1' });
  const MACROS = ['carbs', 'fat', 'protein'];
  const KCAL_PER_G = { carbs: 4, fat: 9, protein: 4 };
  const MACRO_NAME = { carbs: 'Carbs', fat: 'Fat', protein: 'Protein' };
  const gPct = Object.fromEntries(MACROS.map(k => [k, el('input', { type: 'number', min: '0', step: '1', inputmode: 'numeric', required: true, id: `g-${k}` })]));
  const gMacroText = Object.fromEntries(MACROS.map(k => [k, document.createTextNode('')]));
  const gSum = el('small', { class: 'hint' });
  const gMacroLabel = el('div', { class: 'eyebrow g-macro-label' });
  let gMode = 'pct';
  const gModeBtns = Object.fromEntries([['pct', '%'], ['grams', 'Grams'], ['bw', 'Body weight']].map(([mode, text]) =>
    [mode, el('button', { type: 'button', text, 'aria-pressed': 'false', onclick: () => setMacroMode(mode) })]));
  const weeklyLabel = field('Weekly goal', gWeekly), calLabel = field('Daily calorie goal (kcal)', gCal);
  const gMacroRow = el('div', { class: 'row' }, ...MACROS.map(k => field(gMacroText[k], gPct[k])));
  // Body-weight mode: protein and fat per kg, carbs get the calories that are left.
  const gBwWeight = numInput('g-bw-weight', { min: '20', max: '400', step: '0.1' });
  const gBwProtein = numInput('g-bw-protein', { min: '0', max: '5', step: '0.1' });
  const gBwFat = numInput('g-bw-fat', { min: '0', max: '5', step: '0.01' });
  const gBwOut = el('div', { class: 'bw-calc', 'aria-live': 'polite' });
  const gBwPanel = el('div', { class: 'bw-panel' },
    el('div', { class: 'row' }, field('Body weight (kg)', gBwWeight), field('Protein (g per kg)', gBwProtein), field('Fat (g per kg)', gBwFat)),
    el('small', { class: 'hint', text: 'Protein is usually 1.5–2 g per kg. Protein and carbs have 4 kcal per gram, fat has 9.' }),
    gBwOut);
  const gForm = el('form', {}, el('div', { class: 'dialog-top' }, el('h2', { text: 'Your goals' }), el('button', { type: 'button', 'aria-label': 'Close', text: '×', onclick: () => gDialog.close() })),
    el('label', { class: 'check' }, gAuto, 'Base my goal on maintenance calories'), gAutoHint, weeklyLabel, calLabel,
    el('div', { class: 'g-macro-head' }, gMacroLabel, el('div', { class: 'g-mode', role: 'group', 'aria-label': 'Set macros in' }, gModeBtns.pct, gModeBtns.grams, gModeBtns.bw)),
    gMacroRow, gBwPanel, gSum,
    el('button', { type: 'submit', class: 'primary', text: 'Save goals' }));
  const gDialog = el('dialog', { class: 'diary-dialog' }, gForm);
  document.body.append(gDialog);

  // Calorie goal as currently filled in the form.
  function formCalories() {
    const m = maintenance();
    return Math.max(0, Math.round(gAuto.checked && m ? m.tdee + Number(gWeekly.value || 0) * 7700 / 7 : Number(gCal.value) || 2000));
  }
  const bwForm = () => bwMacros(formCalories(), Number(gBwWeight.value) || 0, gBwProtein.value, gBwFat.value);
  function setMacroMode(mode) {
    if (mode === gMode) return;
    const cal = formCalories();
    if (mode !== 'bw') {
      // Work out grams from the mode we are leaving, then show them in the new one.
      const grams = gMode === 'bw' ? bwForm() : Object.fromEntries(MACROS.map(k => {
        const v = Number(gPct[k].value) || 0;
        return [k, gMode === 'grams' ? v : cal * v / 100 / KCAL_PER_G[k]];
      }));
      for (const k of MACROS) gPct[k].value = mode === 'grams' ? Math.round(grams[k]) : (cal ? Math.round(grams[k] * KCAL_PER_G[k] / cal * 100) : 0);
    }
    if (mode === 'pct') { // rounding can leave 99 or 101: settle the difference on carbs
      const total = MACROS.reduce((n, k) => n + Number(gPct[k].value), 0);
      if (total && Math.abs(100 - total) <= 2) gPct.carbs.value = Number(gPct.carbs.value) + 100 - total;
    }
    gMode = mode;
    syncGoalsForm();
  }
  function syncGoalsForm() {
    const m = maintenance();
    gAuto.disabled = !m;
    if (!m) gAuto.checked = false;
    gAutoHint.textContent = m ? `Maintenance: ${kcal(m.tdee)} kcal/day` : 'Fill in the maintenance calculator on the diary page to use this.';
    weeklyLabel.hidden = !gAuto.checked; calLabel.hidden = gAuto.checked; gCal.required = !gAuto.checked;
    const grams = gMode === 'grams', bw = gMode === 'bw';
    for (const [mode, b] of Object.entries(gModeBtns)) { b.classList.toggle('active', mode === gMode); b.setAttribute('aria-pressed', String(mode === gMode)); }
    gMacroLabel.textContent = bw ? 'MACROS FROM BODY WEIGHT' : grams ? 'DAILY MACROS (GRAMS)' : 'MACRONUTRIENT SPLIT (% OF CALORIES)';
    gMacroRow.hidden = bw; gBwPanel.hidden = !bw;
    for (const k of MACROS) { gPct[k].required = !bw; gMacroText[k].textContent = grams ? `${MACRO_NAME[k]} (g)` : `${MACRO_NAME[k]} %`; gPct[k].max = grams ? '2000' : '100'; }
    gBwWeight.required = gBwProtein.required = gBwFat.required = bw;
    if (bw) {
      const cal = formCalories(), w = Number(gBwWeight.value) || 0, x = bwForm();
      const pk = Number(gBwProtein.value) || 0, fk = Number(gBwFat.value) || 0;
      const left = cal - x.protein * 4 - x.fat * 9;
      const line = (name, how, g, kc) => el('div', { class: 'bw-line' }, el('span', { class: 'bw-name', text: name }), el('span', { class: 'bw-how', text: how }), el('strong', { text: `${r1(g)} g` }), el('span', { class: 'bw-kcal', text: `${kcal(kc)} kcal` }));
      gBwOut.replaceChildren(
        line('Protein', `${r1(w)} kg × ${pk} g`, x.protein, x.protein * 4),
        line('Fat', `${r1(w)} kg × ${fk} g`, x.fat, x.fat * 9),
        line('Carbs', `${kcal(Math.max(0, left))} kcal left ÷ 4`, x.carbs, x.carbs * 4),
        el('div', { class: 'bw-line bw-total' }, el('span', { class: 'bw-name', text: 'Total' }), el('span', { class: 'bw-how', text: 'your calorie goal' }), el('span'), el('strong', { class: 'bw-kcal', text: `${kcal(cal)} kcal` })));
      gSum.textContent = left < 0 ? `Protein and fat alone come to ${kcal(cal - left)} kcal, more than your ${kcal(cal)} kcal goal. Lower the g per kg or raise the calorie goal.` : '';
      gSum.classList.toggle('bad', left < 0);
    } else if (grams) {
      const fromMacros = MACROS.reduce((n, k) => n + (Number(gPct[k].value) || 0) * KCAL_PER_G[k], 0);
      gSum.textContent = `These add up to ${kcal(fromMacros)} kcal · your calorie goal is ${kcal(formCalories())} kcal`;
      gSum.classList.remove('bad');
    } else {
      const total = MACROS.reduce((n, k) => n + (Number(gPct[k].value) || 0), 0);
      gSum.textContent = `Total: ${total}%${total !== 100 ? ' (must add up to 100%)' : ''}`;
      gSum.classList.toggle('bad', total !== 100);
    }
  }
  gForm.addEventListener('input', syncGoalsForm);
  function openGoals() {
    const g = store.goals;
    gAuto.checked = !!g.auto; gWeekly.value = String(g.weekly || 0); gCal.value = Math.round(goals().calories);
    gMode = g.macroMode === 'grams' && g.grams ? 'grams' : g.macroMode === 'bw' && g.bw ? 'bw' : 'pct';
    const now = goals();
    for (const k of MACROS) gPct[k].value = gMode === 'grams' ? g.grams[k] : gMode === 'bw' ? Math.round(now[k]) : g[k];
    gBwWeight.value = r1(Number(g.bw?.weight) || maintenance()?.weight || '') || '';
    gBwProtein.value = g.bw?.proteinPerKg ?? 2; gBwFat.value = g.bw?.fatPerKg ?? 0.88;
    syncGoalsForm(); gDialog.showModal();
  }
  gForm.onsubmit = e => {
    e.preventDefault();
    const vals = Object.fromEntries(MACROS.map(k => [k, Math.max(0, Math.round(Number(gPct[k].value) || 0))]));
    const base = { auto: gAuto.checked, weekly: Number(gWeekly.value), calories: Math.round(Number(gCal.value) || store.goals.calories) };
    if (gMode === 'bw') {
      const bw = { weight: r1(gBwWeight.value), proteinPerKg: Number(gBwProtein.value) || 0, fatPerKg: Number(gBwFat.value) || 0 };
      if (!bw.weight) return toast('Enter your body weight');
      // Also keep matching % values, for anything that only understands % (e.g. an older Telegram report).
      const cal = formCalories(), x = bwForm();
      const pct = cal ? Object.fromEntries(MACROS.map(k => [k, Math.round(x[k] * KCAL_PER_G[k] / cal * 100)])) : {};
      store.goals = { ...store.goals, ...base, ...pct, macroMode: 'bw', bw };
    } else if (gMode === 'grams') {
      if (!vals.carbs && !vals.fat && !vals.protein) return toast('Enter your macro goals in grams');
      store.goals = { ...store.goals, ...base, macroMode: 'grams', grams: vals };
    } else {
      if (vals.carbs + vals.fat + vals.protein !== 100) return toast('Macro percentages must add up to 100%');
      store.goals = { ...store.goals, ...base, macroMode: 'pct', ...vals };
    }
    persist(); gDialog.close(); render(); toast('Goals updated');
  };

  // Export includes the diary (water, notes, exercise, My Foods, templates, goals) and extras (weights, workouts).
  const exportBtn = document.getElementById('export');
  if (exportBtn) exportBtn.onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...data, diary: store, extras: (() => { try { return JSON.parse(localStorage.getItem('form-extras-v1')); } catch { return null; } })() }, null, 2)], { type: 'application/json' }));
    const a = el('a', { href: url, download: 'form-fitness-backup.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Swipe left/right on the diary to change day (phones).
  let touch = null;
  section.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || e.target.closest('input,textarea,select,.diary-table-wrap,dialog')) { touch = null; return; }
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  }, { passive: true });
  section.addEventListener('touchend', e => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
    const ok = Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8 && Date.now() - touch.t < 600;
    touch = null;
    if (!ok) return;
    dateInput.value = shift(day(), dx < 0 ? 1 : -1); render();
    root.classList.remove('swipe-l', 'swipe-r'); void root.offsetWidth; root.classList.add(dx < 0 ? 'swipe-l' : 'swipe-r');
  }, { passive: true });

  // Read-only helpers for extras.js (Progress tab).
  window.diaryApi = {
    goals, foodsFor, sum, shift, iso, parse,
    burnedOn: d => store.burned.filter(b => b.date === d).reduce((n, b) => n + b.calories, 0),
    waterOn: d => store.water[d] || 0,
    render,
  };

  render();
})();
