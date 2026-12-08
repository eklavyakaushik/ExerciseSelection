const exercises={
  'Upper Chest':[['Incline Dumbbell Press','Dumbbells','Dumbbell stability · Strong upper-chest muscle hit.','Compound'],['Incline Bench Press — Smith Machine','Smith Machine','Bench strength · Smith stable · Strong upper-chest muscle hit.','Compound'],['Low-to-High Cable Fly','Cable','Sweep the handles upward and together without shrugging.','Isolation'],['Butterfly — Forward Movement','Machine','Bring the handles forward with a controlled squeeze.','Isolation']],
  'Middle Chest':[['Flat Bench Press','Barbell','Lower the bar with control and press through the middle of your chest.'],['Dumbbell Chest Press','Dumbbells','Use a comfortable range and squeeze the chest at the top.'],['Push-Up','Bodyweight','Keep your hands just outside shoulder width and maintain a straight line.']],
  'Lower Chest':[['Decline Bench Press','Barbell','Use a controlled descent and drive the bar upward from the lower chest.'],['High-to-Low Cable Fly','Cable','Pull the handles down and inward toward your lower chest.'],['Chest Dips','Bodyweight','Lean slightly forward and lower until you feel a chest stretch.']],
  'Front Delt':[['Dumbbell Front Raise','Dumbbells','Raise one or both arms to shoulder height with a soft elbow.'],['Military Press','Barbell','Brace your core and press overhead while keeping your torso steady.','Compound'],['Dumbbell Shoulder Press','Dumbbells','Press the dumbbells overhead with your forearms upright and lower with control.','Compound'],['Bench-Supported V-Bar Cable Front Raise','Cable + V-Bar + Bench','Use the bench to support your torso and raise the V-bar forward with softly bent elbows.','Isolation'],['Plate or Barbell Front Raise','Plate / Barbell','Raise the plate or bar forward to shoulder height without swinging your torso.','Isolation'],['Rope Cable Front Raise','Cable + Rope','Use a low pulley and raise the rope forward while keeping your torso steady.','Isolation']],
  'Side Delt':[['Dumbbell Lateral Raise','Dumbbells','Lead with your elbows and stop around shoulder height.'],['Cable Lateral Raise','Cable','Keep tension through the full side-delt range.'],['Chest-Supported Dumbbell Lateral Raise','Dumbbells + Bench','Rest your chest against an incline bench and raise the dumbbells out to your sides with soft elbows.','Isolation'],['Behind-the-Back Cable Lateral Raise','Cable','Start with the low cable behind your hips and raise your arm out to the side without leaning.','Isolation'],['Incline-Supported Dumbbell Lateral Raise','Dumbbell + Bench','Support your side against an incline bench and raise the free arm outward with control.','Isolation']],
  'Rear Delt':[['Reverse Pec Deck (Reverse Sit Butterfly)','Machine','Sit facing the pad with your chest supported and open your arms outward with control.','Isolation'],['Cable Pulley Rear Delt Fly','Cable','Set the pulleys near shoulder height and open your arms outward with softly bent elbows.','Isolation'],['High Cable Rear Delt Fly','Cable','Start at high pulleys and sweep your arms outward and slightly downward while keeping your torso steady.','Isolation'],['Dumbbell Rear Delt Raise','Dumbbells','Hinge forward with a steady torso and raise the dumbbells out to your sides with soft elbows.','Isolation']],
  'Biceps Short Head':[['Wide-Grip Curl','Barbell','Use a slightly wider grip and keep your elbows close to your sides.'],['Concentration Curl','Dumbbell','Brace your arm and curl without moving your shoulder.'],['Spider Curl','Dumbbells','Rest your chest on an incline bench and curl with your upper arms still.','Isolation'],['Preacher Curl','EZ Bar','Rest your upper arms on the preacher pad and lower the bar with control.','Isolation'],['Standing Cable Curl (Elbows Forward)','Cable','Stand at a low pulley with your elbows in front of your torso and keep them steady as you curl.','Isolation']],
  'Biceps Long Head':[['Incline Dumbbell Curl','Dumbbells','Let your arms hang behind your torso and curl slowly.'],['Close-Grip Curl','Barbell','Use a narrow grip and keep the upper arms still.'],['Forward Cable Curl','Cable','Face away from a low pulley, let your arms start slightly behind your torso and curl forward without swinging.','Isolation']],
  'Brachialis':[['Hammer Curl','Dumbbells','Keep a neutral grip and drive the movement from the elbow.'],['Reverse Curl','Barbell','Use an overhand grip and avoid swinging.'],['Cable Hammer Curl','Cable','Use a rope attachment with a neutral grip and keep your elbows steady as you curl.','Isolation']],
  'Triceps Long Head':[['Overhead Triceps Extension','Dumbbell','Keep your elbows pointed forward as you extend overhead.'],['Skull Crusher','EZ Bar','Lower toward your forehead with your upper arms stable.'],['Single-Hand Pushdown','Cable','Keep your elbow pinned and press the handle down through a full controlled range.','Isolation']],
  'Triceps Medial Head':[['Close-Grip Push-Up','Bodyweight','Keep your hands under your chest and press through the triceps.'],['Reverse-Grip Cable Pushdown','Cable','Use an underhand grip, keep your elbows close and press down without swinging.','Isolation']],
  'Triceps Lateral Head':[['Rope Pushdown','Cable','Press down and spread the rope at the bottom.'],['Parallel-Bar Dip','Bodyweight','Stay more upright to keep the triceps working.'],['Straight-Bar Pushdown','Cable + Straight Bar','Keep your elbows pinned and press the straight bar down to full extension.','Isolation']],
  'Forearms':[['Wrist Curl','Dumbbells','Rest your forearms on a bench and curl through the wrists.'],['Farmer Carry','Dumbbells','Walk tall while keeping your grip and shoulders controlled.']],
  'Upper Abs':[['Cable Crunch','Cable','Curl your ribs toward your pelvis without pulling with your arms.'],['Weighted Crunch','Plate','Move through a short, controlled spinal flexion.']],
  'Middle Abs':[['Hanging Knee Raise','Bodyweight','Tilt your pelvis upward at the top instead of swinging.'],['Dead Bug','Bodyweight','Keep your lower back gently pressed down while alternating limbs.']],
  'Lower Abs':[['Reverse Crunch','Bodyweight','Lift your hips using your abs and lower slowly.'],['Leg Raise','Bodyweight','Keep the movement controlled and avoid arching your back.']],
  'Obliques':[['Cable Wood Chop','Cable','Rotate through your torso while keeping your hips stable.'],['Side Plank','Bodyweight','Keep your body long and your ribs stacked over your pelvis.']],
  'Upper Back':[['Chest-Supported Row','Dumbbells','Pull your elbows back and squeeze between your shoulder blades.'],['Face Pull','Cable','Pull toward your face while keeping your upper back active.']],
  'Middle Back':[['Seated Cable Row','Cable','Pull toward your lower ribs without leaning back.'],['Machine Row','Machine','Keep your chest supported and squeeze the mid-back.'],['T-Bar Row','T-Bar','Brace your torso, pull the bar toward your lower chest and squeeze the mid-back.','Compound'],['Barbell Row','Barbell','Hinge with a neutral spine and pull the bar toward your lower ribs without using momentum.','Compound'],['Chest-Supported Dumbbell Row','Dumbbells + Bench','Keep your chest on the bench and row the dumbbells toward your ribs without shrugging.','Compound']],
  'Rotator Cuff':[['Dumbbell Pullover','Dumbbell','For teres major and lats: lie along a bench and hold a dumbbell above your chest. Lower it behind your head through a comfortable range, then bring it back with softly bent elbows.','Isolation'],['Cable External Rotation (Elbow at Side)','Cable','For infraspinatus and teres minor: set the pulley at elbow height. Keep your elbow against your side and bent like an L; turn your forearm outward slowly with light resistance.','Isolation'],['Band External Rotation (Elbow at Side)','Band','For infraspinatus and teres minor: anchor a light band at elbow height. Keep your elbow against your side and turn your forearm away from your belly without turning your torso.','Isolation'],['Side-Lying Dumbbell External Rotation','Dumbbell','For infraspinatus and teres minor: lie on your side with your top elbow tucked against your body. Lift your top hand toward the ceiling with a light dumbbell while keeping your elbow still.','Isolation'],['90/90 External Rotation (Elbow Raised)','Cable','Raised-arm variation for infraspinatus and teres minor: keep your elbow at shoulder height and bent like an L. Rotate your forearm upward slowly with light resistance.','Isolation']],
  'Lats':[['Lat Pulldown','Cable','Drive your elbows down toward your sides.'],['Pull-Up','Bodyweight','Pull your chest toward the bar without swinging.'],['Close-Grip Pulldown (V-Bar)','Cable + V-Bar','Keep your chest lifted and drive the V-bar toward your upper chest with your elbows down.','Compound'],['Straight-Arm Pulldown','Cable','Pull the bar toward your thighs with straight elbows and keep your ribs controlled.','Isolation']],
  'Lower Lats':[['Single-Hand Lat Pulldown','Cable','Pull the handle toward your hip to emphasize the lower lat fibers.'],['One-Arm Dumbbell Row','Dumbbell','Row toward your hip with a long reach at the bottom.'],['Supinated-Grip Single-Hand Horizontal Row','Cable','Use an underhand grip and row toward your hip while keeping your elbow close to your body.','Compound']],
  'Lower Back':[['Back Extension','Bodyweight','Hinge at the hips and finish with a neutral spine.'],['Bird Dog','Bodyweight','Reach opposite arm and leg while keeping your trunk still.']],
  'Traps':[['Dumbbell Shrug','Dumbbells','Lift your shoulders straight up without rolling them.'],['Barbell Shrug','Barbell','Pause briefly at the top and lower under control.']],
  'Adductors':[['Copenhagen Plank','Bodyweight','Support your top leg and keep your hips lifted.'],['Cable Adduction','Cable','Bring the leg inward with a controlled range.']],
  'Vastus Medialis':[['Heel-Elevated Squat','Barbell','Keep the knees tracking over the toes through the squat.'],['Leg Extension','Machine','Pause briefly near full extension.']],
  'Vastus Lateralis':[['Hack Squat','Machine','Use a stable stance and drive evenly through both feet.'],['Leg Press','Machine','Lower under control and press without locking out hard.']],
  'Rectus Femoris':[['Front Squat','Barbell','Keep the torso upright and let the knees travel naturally.'],['Leg Extension','Machine','Use a controlled tempo and squeeze at the top.']],
  'Hamstrings':[['Romanian Deadlift','Barbell','Push your hips back with a soft knee bend and keep the bar close to your legs.','Compound'],['Seated Supported Leg Curl','Machine','Keep your hips firmly supported and curl the pad down under control.','Isolation'],['Lying Leg Curl','Machine','Keep your hips pressed into the bench and curl your heels toward your glutes.','Isolation']],
  'Gastrocnemius Medial Head':[['Standing Calf Raise','Machine','Rise through the ball of the foot and pause at the top.'],['Single-Leg Calf Raise','Bodyweight','Use a full stretch and full contraction.']],
  'Gastrocnemius Lateral Head':[['Donkey Calf Raise','Machine','Keep the knees extended and drive through the toes.'],['Standing Calf Raise','Machine','Keep the foot and ankle tracking straight.']],
  'Soleus':[['Seated Calf Raise','Machine','Keep the knees bent and move through the ankle.'],['Seated Calf Press','Machine','Use a controlled stretch at the bottom.']]
};

const params=new URLSearchParams(location.search);const requestedMuscle=params.get('muscle')||'Chest';const muscle=['Infraspinatus','Teres Minor','Teres Major','Rotator Cuff & Teres Major'].includes(requestedMuscle)?'Rotator Cuff':requestedMuscle;const parentMap={};const children={Chest:['Upper Chest','Middle Chest','Lower Chest'],Shoulders:['Front Delt','Side Delt','Rear Delt'],Biceps:['Biceps Short Head','Biceps Long Head','Brachialis'],Triceps:['Triceps Long Head','Triceps Medial Head','Triceps Lateral Head'],Abs:['Upper Abs','Middle Abs','Lower Abs'],Back:['Upper Back','Middle Back','Rotator Cuff','Lats','Lower Lats','Lower Back','Traps'],Thighs:['Adductors','Vastus Medialis','Vastus Lateralis','Rectus Femoris'],Calves:['Gastrocnemius Medial Head','Gastrocnemius Lateral Head','Soleus']};Object.entries(children).forEach(([parent,list])=>list.forEach(child=>parentMap[child]=parent));
const parent=parentMap[muscle]||muscle;document.title=`${muscle} Exercises — Form`;document.getElementById('page-title').textContent=muscle;document.getElementById('parent-label').textContent=parent;const items=exercises[muscle]||exercises[parent]||[];document.getElementById('exercise-total').textContent=`${items.length} guided exercises`;document.getElementById('page-description').textContent=muscle==='Rotator Cuff'?'Infraspinatus and teres minor form the back of the rotator cuff. Teres major is a separate neighbouring muscle. Use light shoulder-rotation movements for the cuff and a controlled pullover for teres major.':`Build your ${muscle.toLowerCase()} with movements chosen for control, range and consistency.`;
const grid=document.getElementById('exercise-grid');items.forEach(([name,equipment,description,category],index)=>{const card=document.createElement('article');card.className='exercise-card';card.innerHTML=`<img class="exercise-thumb" src="assets/anatomy.jpg" alt="${muscle} muscle illustration" loading="lazy"><span class="eyebrow">${category||String(index+1).padStart(2,'0')}</span><h2>${name}</h2><span class="form-label">Simple form tip</span><p>${description}</p><footer><span class="tag">${equipment}</span><span>${muscle}</span></footer>`;grid.append(card)});if(!items.length)grid.innerHTML='<div class="empty-exercises">Exercises for this muscle are coming next.</div>';
const saved=JSON.parse(localStorage.getItem('form-fitness-v1')||'{"exercises":[]}');const custom=(saved.exercises||[]).filter(item=>item.muscle===muscle||(muscle==='Rotator Cuff'&&['Infraspinatus','Teres Minor','Teres Major','Rotator Cuff & Teres Major'].includes(item.muscle)));const customBox=document.getElementById('custom-exercises');if(custom.length)customBox.innerHTML=custom.map(item=>`<strong>${item.name}</strong><br><span>${item.sets} sets · ${item.reps}${item.notes?` · ${item.notes}`:''}</span>`).join('<hr>');

// ---------- workout logging: sets × reps × kg per exercise, saved in 'form-extras-v1' (synced by cloud.js) ----------
(() => {
  const XKEY = 'form-extras-v1';
  const readX = () => { let x = {}; try { x = JSON.parse(localStorage.getItem(XKEY)) || {}; } catch {} if (!Array.isArray(x.workouts)) x.workouts = []; if (!Array.isArray(x.weights)) x.weights = []; return x; };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const r1 = n => Math.round((Number(n) || 0) * 10) / 10;
  const fmtDate = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); };
  const setsText = sets => sets.map(s => `${s.reps}${Number(s.kg) ? ` × ${r1(s.kg)} kg` : ''}`).join(', ');
  const history = name => readX().workouts.filter(w => w.exercise === name).sort((a, b) => (b.date + (b.at || '')).localeCompare(a.date + (a.at || '')));
  const best = list => list.reduce((m, w) => Math.max(m, ...w.sets.map(s => Number(s.kg) || 0)), 0);

  const toastBox = document.createElement('div'); toastBox.id = 'toast'; toastBox.setAttribute('role', 'status'); document.body.append(toastBox);
  const toast = msg => { toastBox.textContent = msg; toastBox.style.display = 'block'; setTimeout(() => toastBox.style.display = 'none', 2400); };

  const dlg = document.createElement('dialog');
  dlg.className = 'diary-dialog log-dialog';
  dlg.innerHTML = `<form method="dialog" id="log-form"><div class="dialog-top"><h2 id="log-title">Log sets</h2><button type="button" data-x aria-label="Close">×</button></div>
    <p id="log-last" class="log-last"></p>
    <label>Date<input id="log-date" type="date" required></label>
    <div class="log-sets-head"><span>Set</span><span>Reps</span><span>Weight (kg)</span><span></span></div>
    <div id="log-sets"></div>
    <button type="button" class="secondary" id="log-add">＋ Add set</button>
    <button class="primary" id="log-save">Save workout</button></form>`;
  document.body.append(dlg);
  const $l = s => dlg.querySelector(s);
  $l('[data-x]').onclick = () => dlg.close();
  let current = null;

  function setRow(reps = '', kg = '') {
    const row = document.createElement('div');
    row.className = 'log-set';
    row.innerHTML = `<span class="log-n"></span><input type="number" min="1" max="500" step="1" inputmode="numeric" required aria-label="Reps"><input type="number" min="0" max="1000" step="0.5" inputmode="decimal" aria-label="Weight in kg" placeholder="0"><button type="button" class="delete" aria-label="Remove set">×</button>`;
    const [r, k] = row.querySelectorAll('input'); r.value = reps; k.value = kg;
    row.querySelector('button').onclick = () => { if ($l('#log-sets').children.length > 1) { row.remove(); renumber(); } };
    $l('#log-sets').append(row); renumber();
    return r;
  }
  function renumber() { [...$l('#log-sets').children].forEach((row, i) => { row.querySelector('.log-n').textContent = i + 1; }); }
  $l('#log-add').onclick = () => { const rows = $l('#log-sets').children, last = rows[rows.length - 1]; const [r, k] = last ? last.querySelectorAll('input') : []; setRow(r?.value || '', k?.value || '').focus(); };

  function open(name) {
    current = name;
    const h = history(name), last = h[0];
    $l('#log-title').textContent = name;
    $l('#log-last').textContent = last ? `Last time (${fmtDate(last.date)}): ${setsText(last.sets)} · best ${r1(best(h))} kg` : 'First time logging this one. Add each set below.';
    $l('#log-date').value = today(); $l('#log-date').max = today();
    $l('#log-sets').replaceChildren();
    (last ? last.sets : [{ reps: '', kg: '' }, { reps: '', kg: '' }, { reps: '', kg: '' }]).forEach(s => setRow(s.reps, s.kg));
    dlg.showModal();
  }
  $l('#log-form').onsubmit = e => {
    e.preventDefault();
    const sets = [...$l('#log-sets').children].map(row => { const [r, k] = row.querySelectorAll('input'); return { reps: Math.round(Number(r.value) || 0), kg: r1(k.value) }; }).filter(s => s.reps > 0);
    if (!sets.length) return toast('Add at least one set with reps');
    const x = readX();
    x.workouts.push({ id: crypto.randomUUID(), date: $l('#log-date').value || today(), at: new Date().toISOString(), exercise: current, muscle, sets });
    try { localStorage.setItem(XKEY, JSON.stringify(x)); } catch { return toast('Storage unavailable'); }
    dlg.close(); toast('Workout saved'); decorate();
  };

  function decorate() {
    document.querySelectorAll('.exercise-card').forEach(card => {
      const name = card.querySelector('h2')?.textContent;
      if (!name) return;
      let bar = card.querySelector('.log-bar');
      if (!bar) {
        bar = document.createElement('div'); bar.className = 'log-bar';
        bar.innerHTML = '<small></small><button type="button" class="add-link">＋ Log sets</button>';
        bar.querySelector('button').onclick = () => open(name);
        card.querySelector('footer')?.before(bar);
      }
      const h = history(name);
      bar.querySelector('small').textContent = h.length ? `Last: ${setsText(h[0].sets)} · ${fmtDate(h[0].date)}` : 'Not logged yet';
    });
  }
  decorate();
  addEventListener('storage', e => { if (e.key === XKEY) decorate(); });
})();
