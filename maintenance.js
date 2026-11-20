(() => {
  const foodSection = document.getElementById('food');
  const stats = document.getElementById('stats');
  if (!foodSection || !stats) return;

  const card = document.createElement('div');
  card.className = 'maintenance-card';
  card.innerHTML = `
    <div class="maintenance-copy">
      <div class="eyebrow">YOUR DAILY TARGET</div>
      <h2>Maintenance calories</h2>
      <p>Estimate your daily needs with the Harris-Benedict equation.</p>
    </div>
    <form id="maintenance-form">
      <div class="row">
        <label>Sex<select id="maintenance-sex"><option value="male">Male</option><option value="female">Female</option></select></label>
        <label>Age<input id="maintenance-age" type="number" min="13" max="120" required placeholder="25"></label>
      </div>
      <div class="row">
        <label>Weight (kg)<input id="maintenance-weight" type="number" min="20" max="500" step="0.1" required placeholder="70"></label>
        <label>Height (cm)<input id="maintenance-height" type="number" min="100" max="250" step="0.1" required placeholder="175"></label>
      </div>
      <label>Activity level
        <select id="maintenance-activity">
          <option value="1.2">Sedentary · little exercise</option>
          <option value="1.375">Lightly active · 1–3 days/week</option>
          <option value="1.55" selected>Moderately active · 3–5 days/week</option>
          <option value="1.725">Very active · 6–7 days/week</option>
          <option value="1.9">Extra active · hard training</option>
        </select>
      </label>
      <button class="primary" type="submit">Calculate target</button>
    </form>
    <div class="maintenance-result" id="maintenance-result" hidden>
      <div><span>BMR</span><strong id="bmr-value">—</strong><small>kcal/day</small></div>
      <div><span>MAINTENANCE</span><strong id="tdee-value">—</strong><small>kcal/day</small></div>
    </div>`;
  stats.before(card);

  const style = document.createElement('style');
  style.textContent = `.maintenance-card{display:grid;grid-template-columns:1fr 1.35fr;gap:26px;align-items:start;margin:0 0 24px;padding:25px;border:1px solid var(--line);border-radius:10px;background:var(--card)}.maintenance-card h2{font-size:25px;margin:10px 0}.maintenance-card form{margin-top:-8px}.maintenance-card .primary{width:100%;margin-top:5px}.maintenance-result{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:12px;border-top:1px solid var(--line);padding-top:20px}.maintenance-result>div{background:#1a342a;border-radius:8px;padding:15px}.maintenance-result span{display:block;color:#a6c778;font-size:9px;letter-spacing:1px}.maintenance-result strong{display:inline-block;margin-top:7px;color:var(--text);font:500 29px Manrope}.maintenance-result small{margin-left:7px;color:#8ca394;font-size:10px}@media(max-width:760px){.maintenance-card{grid-template-columns:1fr}.maintenance-result{grid-column:auto}}`;
  document.head.append(style);

  const form = document.getElementById('maintenance-form');
  const saved = JSON.parse(localStorage.getItem('form-maintenance-v1') || 'null');
  if (saved) {
    for (const key of ['sex', 'age', 'weight', 'height', 'activity']) {
      const input = document.getElementById(`maintenance-${key}`);
      if (input && saved[key] !== undefined) input.value = saved[key];
    }
    calculate(saved);
  }

  function calculate(values) {
    const weight = Number(values.weight);
    const height = Number(values.height);
    const age = Number(values.age);
    const bmr = values.sex === 'female'
      ? 447.593 + 9.247 * weight + 3.098 * height - 4.33 * age
      : 88.362 + 13.397 * weight + 4.799 * height - 5.677 * age;
    const tdee = bmr * Number(values.activity);
    document.getElementById('bmr-value').textContent = `${Math.round(bmr)}`;
    document.getElementById('tdee-value').textContent = `${Math.round(tdee)}`;
    document.getElementById('maintenance-result').hidden = false;
  }

  form.onsubmit = event => {
    event.preventDefault();
    const values = {
      sex: document.getElementById('maintenance-sex').value,
      age: document.getElementById('maintenance-age').value,
      weight: document.getElementById('maintenance-weight').value,
      height: document.getElementById('maintenance-height').value,
      activity: document.getElementById('maintenance-activity').value
    };
    localStorage.setItem('form-maintenance-v1', JSON.stringify(values));
    calculate(values);
  };
})();
