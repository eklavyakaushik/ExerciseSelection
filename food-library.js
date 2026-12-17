// Built-in food library: shows up in "Add food" search (as "Library") for everyone.
// One line per serving size. Values are per that serving.
//   name     shown in search
//   serving  what one serving is, with grams/ml where known
//   calories (kcal), carbs, fat, protein (g)
//   aliases  other names it should be found by (optional)
window.FOOD_LIBRARY = [
  { name: 'Milk (Amul)', serving: '100 g', calories: 86, carbs: 5, fat: 6, protein: 3.1, aliases: ['milky milk', 'amul milk', 'doodh', 'full cream milk'] },
  { name: 'Toned milk (Amul Taaza)', serving: '100 g', calories: 58, carbs: 4.7, fat: 3, protein: 3, aliases: ['toned milk', 'taaza', 'amul taaza', 'amul milk', 'milky milk', 'doodh', 'milk'] },
  { name: 'Dahi, Classic (Mother Dairy)', serving: '100 g', calories: 62, carbs: 5, fat: 3, protein: 3.7, aliases: ['dahi', 'curd', 'yogurt', 'yoghurt', 'mother dairy', 'classic dahi'] },
  { name: 'Roti (plain, no ghee)', serving: '1 roti (40 g)', calories: 102, carbs: 18, fat: 0.5, protein: 3.6, aliases: ['chapati', 'phulka', 'roti'] },
  { name: 'Roti with ghee (½ tsp)', serving: '1 roti (40 g) + ½ tsp ghee', calories: 125, carbs: 18, fat: 3, protein: 3.6, aliases: ['ghee roti', 'chapati', 'roti'] },
  { name: 'Roti with ghee (1 tsp)', serving: '1 roti (40 g) + 1 tsp ghee', calories: 147, carbs: 18, fat: 5.5, protein: 3.6, aliases: ['ghee roti', 'chapati', 'roti'] },
  { name: 'Whey Cold Coffee (Avvatar)', serving: '1 rounded scoop (35 g)', calories: 137, carbs: 4.7, fat: 2, protein: 25, aliases: ['whey protein', 'protein shake', 'avvatar', 'cold coffee'] },
  { name: 'Pumpkin seeds (Pro V)', serving: '10 g', calories: 63, carbs: 0.4, fat: 5, protein: 3.9, aliases: ['pumpkin seeds', 'pro v', 'kaddu ke beej', 'seeds'] },
  { name: 'Oats, raw (Quaker)', serving: '100 g', calories: 407, carbs: 58.5, fat: 9.5, protein: 11.8, aliases: ['quaker oats', 'oatmeal'] },
  { name: 'Paneer (homemade)', serving: '150 g', calories: 407, carbs: 3.8, fat: 31.5, protein: 27, aliases: ['cottage cheese', 'ghar ka paneer'] },
  { name: 'Paneer, high protein low fat (Milky Mist)', serving: '50 g', calories: 95, carbs: 3.4, fat: 3.5, protein: 12.5, aliases: ['paneer', 'milky mist', 'milkymist', 'low fat paneer', 'high protein paneer'] },
  { name: 'Basmati rice, raw', serving: '150 g (uncooked)', calories: 534, carbs: 116.7, fat: 1.7, protein: 10, aliases: ['chawal', 'rice'] },
  { name: 'Soya Chunks (Fortune)', serving: '40 g (dry)', calories: 137, carbs: 12.6, fat: 0.4, protein: 21, aliases: ['soya', 'soyabean', 'nutrela', 'soya bari'] },
  { name: 'Sunflower seeds (Pro V)', serving: '10 g', calories: 62, carbs: 0.2, fat: 5, protein: 3, aliases: ['sunflower seeds', 'pro v', 'surajmukhi beej', 'seeds'] },
  { name: 'Chia seeds (Pro V)', serving: '5 g', calories: 26, carbs: 0.3, fat: 1.6, protein: 1, aliases: ['chia seeds', 'chia', 'pro v', 'seeds'] },
  { name: 'Cashews, raw', serving: '5 cashews (9 g)', calories: 50, carbs: 2.4, fat: 3.9, protein: 1.6, aliases: ['kaju', 'cashew'] },
  { name: 'Almonds, raw', serving: '6 almonds (7 g)', calories: 42, carbs: 0.7, fat: 3.6, protein: 1.5, aliases: ['badam', 'almond'] },
  { name: 'Banana', serving: '1 banana (120 g)', calories: 107, carbs: 24.3, fat: 0.4, protein: 1.3, aliases: ['kela'] },
  { name: 'Raisins (kishmish)', serving: '10 g', calories: 30, carbs: 7.5, fat: 0, protein: 0.3, aliases: ['kishmish', 'kishmis', 'munakka'] },
  { name: 'Green beans, raw', serving: '50 g', calories: 12, carbs: 1.5, fat: 0.2, protein: 1, aliases: ['french beans', 'beans', 'phali'] },
  { name: 'Honey (Rosier Forest)', serving: '1 tbsp (21 g)', calories: 66, carbs: 16.4, fat: 0, protein: 0.1, aliases: ['honey', 'shahad', 'rosier'] },
  { name: 'Egg, whole (Henfruit)', serving: '1 egg (50 g)', calories: 82, carbs: 0.6, fat: 5.6, protein: 7.2, aliases: ['egg', 'anda', 'full egg', 'henfruit', 'raw egg', 'omelette'] },
  { name: 'Egg, boiled (Henfruit)', serving: '1 egg (50 g)', calories: 82, carbs: 0.6, fat: 5.6, protein: 7.2, aliases: ['boiled egg', 'egg', 'anda', 'ubla anda', 'henfruit'] },
  { name: 'Egg white, boiled (no yolk)', serving: '1 egg white (33 g)', calories: 17, carbs: 0.2, fat: 0.1, protein: 3.6, aliases: ['egg white', 'boiled egg white', 'egg', 'anda', 'safedi', 'without yolk', 'henfruit'] },
  { name: 'Egg, whole (Nature Good)', serving: '1 egg (50 g)', calories: 74, carbs: 0.8, fat: 4.8, protein: 7, aliases: ['egg', 'anda', 'nature good', 'white egg', 'boiled egg', 'omelette'] },
  { name: 'Soy milk, unsweetened (So Good)', serving: '1 pack (200 ml)', calories: 77, carbs: 2.1, fat: 3.7, protein: 8.4, aliases: ['soy milk', 'soya milk', 'so good', 'sogood', 'soy', 'plant milk'] },
  { name: 'Guava (amrood)', serving: '100 g', calories: 68, carbs: 8.9, fat: 1, protein: 2.6, aliases: ['guava', 'amrood', 'amrud', 'peru', 'fruit'] },
  { name: 'Rice cakes, brown rice + quinoa (HNA Foods)', serving: '3 rice cakes (28 g)', calories: 108, carbs: 20, fat: 1, protein: 2.8, aliases: ['rice cake', 'rice cakes', 'puffed rice cake', 'quinoa', 'hna', 'haim', 'organic rice cake'] },
  { name: 'Rice cake, brown rice (Pintola)', serving: '1 rice cake (8 g)', calories: 30, carbs: 6, fat: 0.2, protein: 0.6, aliases: ['rice cake', 'rice cakes', 'pintola', 'brown rice cake', 'puffed rice cake'] },
];
