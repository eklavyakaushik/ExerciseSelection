// Cloud sync: sign in with an emailed link, then this browser's data is kept in Supabase
// (table public.app_state, see supabase/schema.sql) so it follows you across devices
// and can be read for daily reports.
(() => {
  const SUPABASE_URL = 'https://nvfofxyhkkvpkqfaycvc.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_P480Pnnv-CiTr5a3Zl1Slg_OxUEnxmO'; // publishable: safe in the browser, RLS guards the data
  const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
  const LS = { fitness: 'form-fitness-v1', diary: 'form-diary-v1', maintenance: 'form-maintenance-v1' };
  const META = 'form-cloud-v1'; // { userId, syncedAt, dirty }
  const PUSH_DELAY = 1500;

  const rawSet = Storage.prototype.setItem;
  const setRaw = (k, v) => rawSet.call(localStorage, k, v);
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const getMeta = () => read(META) || {};
  const setMeta = m => setRaw(META, JSON.stringify(m));

  let client = null, user = null, version = 0, timer = null, busy = false, state = 'loading';

  // Notice every save the app makes, so it can be pushed.
  Storage.prototype.setItem = function (k, v) {
    rawSet.call(this, k, v);
    if (this === localStorage && Object.values(LS).includes(k)) markDirty();
  };

  function markDirty() {
    version++;
    const m = getMeta();
    if (!m.dirty) setMeta({ ...m, dirty: true });
    if (!user) return;
    clearTimeout(timer);
    timer = setTimeout(() => push().catch(fail), PUSH_DELAY);
  }

  function snapshot() {
    const diary = read(LS.diary) || {};
    const m = read(LS.maintenance);
    return { fitness: read(LS.fitness) || { foods: [], exercises: [] }, diary: m ? { ...diary, _maintenance: m } : diary };
  }

  function restore(snap) {
    const { _maintenance, ...diary } = snap.diary || {};
    setRaw(LS.fitness, JSON.stringify(snap.fitness || { foods: [], exercises: [] }));
    setRaw(LS.diary, JSON.stringify(diary));
    if (_maintenance) setRaw(LS.maintenance, JSON.stringify(_maintenance));
  }

  // Union of two lists by id; local copy wins when both have the same item.
  function byId(local = [], remote = []) {
    const out = new Map();
    for (const x of [...(Array.isArray(remote) ? remote : []), ...(Array.isArray(local) ? local : [])]) out.set(x && x.id ? x.id : JSON.stringify(x), x);
    return [...out.values()];
  }

  // Used once, the first time a device links to the account, so nothing on either side is lost.
  function merge(local, remote) {
    const hasLocal = k => localStorage.getItem(LS[k]) != null;
    const lf = local.fitness || {}, rf = remote.fitness || {};
    const ld = local.diary || {}, rd = remote.diary || {};
    const fitness = hasLocal('fitness') ? { ...rf, ...lf, foods: byId(lf.foods, rf.foods), exercises: byId(lf.exercises, rf.exercises) } : rf;
    const diary = !hasLocal('diary') ? { ...rd, _maintenance: ld._maintenance || rd._maintenance } : {
      ...rd, ...ld,
      water: { ...rd.water, ...ld.water }, notes: { ...rd.notes, ...ld.notes }, completed: { ...rd.completed, ...ld.completed },
      burned: byId(ld.burned, rd.burned), myFoods: byId(ld.myFoods, rd.myFoods),
      _maintenance: ld._maintenance || rd._maintenance,
    };
    if (!diary._maintenance) delete diary._maintenance;
    return { fitness, diary };
  }

  function reloadIfChanged(before) {
    if (JSON.stringify(before) !== JSON.stringify(snapshot())) location.reload();
  }

  async function push() {
    if (!user) return;
    clearTimeout(timer);
    const v = version;
    setStatus('syncing');
    const { data, error } = await client.from('app_state')
      .upsert({ user_id: user.id, ...snapshot(), updated_at: new Date().toISOString() })
      .select('updated_at').single();
    if (error) throw error;
    const stillDirty = version !== v;
    setMeta({ userId: user.id, syncedAt: data.updated_at, dirty: stillDirty });
    if (stillDirty) timer = setTimeout(() => push().catch(fail), PUSH_DELAY);
    else setStatus('synced');
  }

  async function sync() {
    if (!user || busy) return;
    busy = true;
    try {
      setStatus('syncing');
      const { data: row, error } = await client.from('app_state').select('fitness,diary,updated_at').eq('user_id', user.id).maybeSingle();
      if (error) throw error;
      const meta = getMeta();
      const before = snapshot();
      if (meta.userId !== user.id) {
        // First link on this device: combine both sides, then upload.
        if (row) restore(merge(before, row));
        setMeta({ userId: user.id, dirty: true });
        await push();
        reloadIfChanged(before);
      } else if (row && row.updated_at !== meta.syncedAt && !meta.dirty) {
        // Another device saved newer data.
        restore(row);
        setMeta({ userId: user.id, syncedAt: row.updated_at, dirty: false });
        reloadIfChanged(before);
        setStatus('synced');
      } else if (meta.dirty || !row) {
        await push();
      } else setStatus('synced');
    } catch (e) { fail(e); } finally { busy = false; }
  }

  function fail(e) {
    console.warn('Cloud sync failed', e);
    setStatus('error');
  }

  // ---------- UI ----------
  const style = document.createElement('style');
  style.textContent = `.cloud{margin:22px 0 14px;display:grid;gap:6px}.cloud-btn{width:100%;text-align:left;border:1px solid var(--line);border-radius:8px;background:#14231e;color:var(--text);padding:9px 11px;font-size:11px;cursor:pointer}.cloud-btn:hover{border-color:var(--lime)}.cloud small{color:var(--muted);font-size:10px;line-height:1.4;word-break:break-all}.cloud small.err{color:#f39a8b}.cloud-dialog p{color:var(--muted);font-size:12px;line-height:1.5;margin:0 0 14px}.cloud-dialog .sent{color:var(--lime)}@media(max-width:760px){.cloud{margin:0;width:auto}.cloud small{display:none}}`;
  document.head.append(style);

  const box = document.createElement('div');
  box.className = 'cloud';
  box.innerHTML = '<button type="button" class="cloud-btn"></button><small></small>';
  const btn = box.querySelector('button'), note = box.querySelector('small');
  const aside = document.querySelector('aside');
  if (aside) aside.insertBefore(box, aside.querySelector('.profile'));

  const dialog = document.createElement('dialog');
  dialog.className = 'cloud-dialog';
  dialog.innerHTML = `<form method="dialog" id="cloud-form"><div class="dialog-top"><h2>Sync your data</h2><button type="button" data-x aria-label="Close">×</button></div>
    <p>Sign in with your email to back up your food diary and keep it the same on every device. We'll email you a login link, no password needed.</p>
    <label>Email<input id="cloud-email" type="email" required autocomplete="email" placeholder="you@example.com"></label>
    <button class="primary" id="cloud-send">Send login link</button><p id="cloud-msg" hidden></p></form>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form'), email = dialog.querySelector('#cloud-email'), msg = dialog.querySelector('#cloud-msg'), send = dialog.querySelector('#cloud-send');
  dialog.querySelector('[data-x]').onclick = () => dialog.close();

  form.onsubmit = async e => {
    e.preventDefault();
    if (!client) return;
    send.disabled = true; msg.hidden = false; msg.className = ''; msg.textContent = 'Sending…';
    const { error } = await client.auth.signInWithOtp({ email: email.value.trim(), options: { emailRedirectTo: location.origin + location.pathname } });
    send.disabled = false;
    if (error) { msg.textContent = `Could not send the link: ${error.message}`; return; }
    msg.className = 'sent';
    msg.textContent = `Link sent to ${email.value.trim()}. Open it on this device to finish signing in.`;
  };

  btn.onclick = async () => {
    if (!client) return;
    if (!user) { msg.hidden = true; dialog.showModal(); email.focus(); return; }
    if (state === 'error') return sync();
    if (confirm('Sign out of cloud sync on this device? Your data stays saved in this browser and in the cloud.')) {
      await client.auth.signOut();
    }
  };

  function setStatus(s) {
    state = s;
    note.className = '';
    if (!client) { btn.textContent = '☁  Cloud sync'; note.textContent = s === 'offline' ? 'Sync unavailable offline' : 'Loading…'; return; }
    if (!user) { btn.textContent = '☁  Sign in to sync'; note.textContent = 'Back up your diary and use it on every device.'; return; }
    btn.textContent = { syncing: '☁  Syncing…', synced: '☁  Synced', error: '☁  Sync paused · retry' }[s] || '☁  Synced';
    note.textContent = s === 'error' ? 'Could not reach the cloud. Your data is safe here and will sync later.' : user.email;
    if (s === 'error') note.className = 'err';
  }
  setStatus('loading');

  // ---------- start ----------
  const lib = document.createElement('script');
  lib.src = LIB;
  lib.onerror = () => setStatus('offline');
  lib.onload = () => {
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    client.auth.onAuthStateChange((event, session) => {
      user = session?.user || null;
      setStatus(user ? 'synced' : 'signedout');
      if (user && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) {
        dialog.open && dialog.close();
        setTimeout(sync, 0);
      }
    });
  };
  document.head.append(lib);

  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
  addEventListener('online', () => sync());
})();
