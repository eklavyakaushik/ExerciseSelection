(() => {
  const dialog = document.getElementById('food-dialog');
  const form = document.getElementById('food-form');
  if (!dialog || !form) return;

  // Add your personal foods here as the user provides their nutrition values.
  const foodCatalog = [];
  const picker = document.createElement('div');
  picker.className = 'food-picker';
  picker.innerHTML = `<label>Search saved foods<input id="food-search" type="search" placeholder="e.g. chicken breast, rice"></label><div id="food-suggestions" class="food-suggestions" role="listbox" aria-label="Saved foods"></div><label>Quantity (g)<input id="food-quantity" type="number" min="1" step="1" value="100"></label>`;
  form.insertBefore(picker, form.querySelector('label'));
  const style = document.createElement('style');
  style.textContent = `.food-picker{margin-bottom:4px}.food-suggestions{display:grid;gap:6px;margin:7px 0 10px}.food-suggestions>small{color:#8ca394;font-size:10px;padding:5px 0}.food-suggestion{display:block;width:100%;text-align:left;border:1px solid #385447;border-radius:6px;background:#0c1916;padding:9px 11px}.food-suggestion:hover{border-color:var(--lime);background:#1a342a}.food-suggestion strong{display:block;color:var(--text);font-size:11px}.food-suggestion small{display:block;color:#8ca394;font-size:9px;margin-top:4px}`;
  document.head.append(style);

  const search = document.getElementById('food-search');
  const quantity = document.getElementById('food-quantity');
  let selectedFood = null;
  function applyFood(food) {
    selectedFood = food;
    const grams = Number(quantity.value) || 100;
    document.getElementById('food-name').value = `${food.name}, ${grams}g`;
    for (const key of ['calories', 'protein', 'carbs', 'fat']) document.getElementById(key).value = Math.round(food[key] * grams / 100 * 10) / 10;
  }
  const suggestions = document.getElementById('food-suggestions');
  function renderSuggestions() {
    const query = search.value.trim().toLowerCase();
    suggestions.replaceChildren();
    const matches = foodCatalog.filter(food => food.name.toLowerCase().includes(query)).slice(0, 8);
    if (!foodCatalog.length) {
      suggestions.append(Object.assign(document.createElement('small'), { textContent: 'Your saved foods will appear here after you add them.' }));
      return;
    }
    if (!matches.length) {
      suggestions.append(Object.assign(document.createElement('small'), { textContent: 'No saved food matches your search.' }));
      return;
    }
    matches.forEach(food => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'food-suggestion';
      button.innerHTML = `<strong>${food.name}</strong><small>Per 100g · ${food.calories} kcal · P ${food.protein}g / C ${food.carbs}g / F ${food.fat}g</small>`;
      button.onclick = () => {
        applyFood(food);
        search.value = food.name;
        suggestions.replaceChildren();
      };
      suggestions.append(button);
    });
  }
  search.addEventListener('input', renderSuggestions);
  quantity.addEventListener('input', () => { if (selectedFood) applyFood(selectedFood); });
  document.getElementById('add-food').addEventListener('click', () => { selectedFood = null; search.value = ''; quantity.value = 100; renderSuggestions(); });
})();
