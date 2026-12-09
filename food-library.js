// Built-in food library: shows up in "Add food" search (as "Library") for everyone.
// One line per serving size. Values are per that serving.
//   name     shown in search
//   serving  what one serving is, with grams/ml where known
//   calories (kcal), carbs, fat, protein (g)
//   aliases  other names it should be found by (optional)
window.FOOD_LIBRARY = [
  { name: 'Milk (Amul)', serving: '100 g', calories: 86, carbs: 5, fat: 6, protein: 3.1, aliases: ['milky milk', 'amul milk', 'doodh', 'full cream milk'] },
  { name: 'Roti', serving: '1 roti (40 g)', calories: 120, carbs: 14.6, fat: 3.7, protein: 3.1, aliases: ['chapati', 'phulka'] },
  { name: 'Whey Cold Coffee (Avvatar)', serving: '1 scoop', calories: 137, carbs: 4.7, fat: 2, protein: 25, aliases: ['whey protein', 'protein shake', 'avvatar', 'cold coffee'] },
  { name: 'Pumpkin seeds', serving: '10 g', calories: 56, carbs: 1.5, fat: 4.6, protein: 2.4, aliases: ['kaddu ke beej', 'seeds'] },
  { name: 'Oats, raw (Quaker)', serving: '100 g', calories: 407, carbs: 58.5, fat: 9.5, protein: 11.8, aliases: ['quaker oats', 'oatmeal'] },
  { name: 'Paneer (homemade)', serving: '150 g', calories: 407, carbs: 3.8, fat: 31.5, protein: 27, aliases: ['cottage cheese', 'ghar ka paneer'] },
  { name: 'Basmati rice, raw', serving: '150 g (uncooked)', calories: 534, carbs: 116.7, fat: 1.7, protein: 10, aliases: ['chawal', 'rice'] },
  { name: 'Soya Chunks (Fortune)', serving: '40 g (dry)', calories: 137, carbs: 12.6, fat: 0.4, protein: 21, aliases: ['soya', 'soyabean', 'nutrela', 'soya bari'] },
  { name: 'Sunflower seeds, unsalted', serving: '10 g', calories: 58, carbs: 1.3, fat: 5, protein: 1.9, aliases: ['surajmukhi beej', 'seeds'] },
  { name: 'Chia seeds', serving: '5 g', calories: 24, carbs: 0.4, fat: 1.5, protein: 0.8, aliases: ['seeds'] },
  { name: 'Cashews, raw', serving: '6 g', calories: 33, carbs: 1.6, fat: 2.6, protein: 1.1, aliases: ['kaju', 'cashew'] },
  { name: 'Almonds, raw', serving: '6 almonds', calories: 42, carbs: 0.7, fat: 3.6, protein: 1.5, aliases: ['badam', 'almond'] },
  { name: 'Banana', serving: '1 medium (120 g)', calories: 116, carbs: 25.2, fat: 0.3, protein: 0.9, aliases: ['kela'] },
  { name: 'Raisins (kishmish)', serving: '10 g', calories: 30, carbs: 7.5, fat: 0, protein: 0.3, aliases: ['kishmish', 'kishmis', 'munakka'] },
  { name: 'Green beans, raw', serving: '50 g', calories: 12, carbs: 1.5, fat: 0.2, protein: 1, aliases: ['french beans', 'beans', 'phali'] },
];
