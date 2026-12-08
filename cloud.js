// Cloud sync: sign in (password or emailed link), then this browser's data is kept in Supabase
// (table public.app_state, see supabase/schema.sql) so it follows you across devices
// and can be read for daily reports.
(() => {
  const SUPABASE_URL = 'https://nvfofxyhkkvpkqfaycvc.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_P480Pnnv-CiTr5a3Zl1Slg_OxUEnxmO'; // publishable: safe in the browser, RLS guards the data
  const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
  const LS = { fitness: 'form-fitness-v1', diary: 'form-diary-v1', maintenance: 'form-maintenance-v1', extras: 'form-extras-v1' };
  const META = 'form-cloud-v1'; // { userId, syncedAt, dirty }
  const PUSH_DELAY = 1500;
  const TELEGRAM_BOT = 'Eklavya_calorie_bot'; // the bot's @username, without the @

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
    const m = read(LS.maintenance), x = read(LS.extras);
    const out = { ...diary };
    if (m) out._maintenance = m;
    if (x) out._extras = x; // weights, workouts (extras.js / exercises page)
    return { fitness: read(LS.fitness) || { foods: [], exercises: [] }, diary: out };
  }

  function restore(snap) {
    const { _maintenance, _extras, ...diary } = snap.diary || {};
    setRaw(LS.fitness, JSON.stringify(snap.fitness || { foods: [], exercises: [] }));
    setRaw(LS.diary, JSON.stringify(diary));
    if (_maintenance) setRaw(LS.maintenance, JSON.stringify(_maintenance));
    if (_extras) setRaw(LS.extras, JSON.stringify(_extras));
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
    const lx = ld._extras || {}, rx = rd._extras || {};
    const _extras = { ...rx, ...lx, weights: byId(lx.weights, rx.weights), workouts: byId(lx.workouts, rx.workouts) };
    const diary = !hasLocal('diary') ? { ...rd, _maintenance: ld._maintenance || rd._maintenance, _extras } : {
      ...rd, ...ld,
      water: { ...rd.water, ...ld.water }, notes: { ...rd.notes, ...ld.notes }, completed: { ...rd.completed, ...ld.completed },
      burned: byId(ld.burned, rd.burned), myFoods: byId(ld.myFoods, rd.myFoods), templates: byId(ld.templates, rd.templates),
      _maintenance: ld._maintenance || rd._maintenance, _extras,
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
      await takeInbox();
    } catch (e) { fail(e); } finally { busy = false; }
  }

  // Foods sent to the Telegram bot wait in telegram_inbox (supabase/telegram-connect.sql) until the app picks them up.
  async function takeInbox() {
    const { data: items, error } = await client.rpc('telegram_inbox_take');
    if (error || !Array.isArray(items) || !items.length) return; // also when that SQL has not been run yet
    const fit = read(LS.fitness) || { foods: [], exercises: [] };
    if (!Array.isArray(fit.foods)) fit.foods = [];
    const have = new Set(fit.foods.map(f => f.id));
    const fresh = items.filter(f => f && f.id && !have.has(f.id));
    if (!fresh.length) return;
    fit.foods.push(...fresh);
    localStorage.setItem(LS.fitness, JSON.stringify(fit)); // marks dirty, pushes
    await push();
    location.reload();
  }

  function fail(e) {
    console.warn('Cloud sync failed', e);
    setStatus('error');
  }

  // ---------- UI ----------
  const style = document.createElement('style');
  style.textContent = `.cloud{margin:22px 0 14px;display:grid;gap:6px}.cloud-btn{width:100%;text-align:left;border:1px solid var(--line);border-radius:8px;background:#14231e;color:var(--text);padding:9px 11px;font-size:11px;cursor:pointer}.cloud-btn:hover{border-color:var(--lime)}.cloud small{color:var(--muted);font-size:10px;line-height:1.4;word-break:break-all}.cloud small.err{color:#f39a8b}.cloud-dialog p{color:var(--muted);font-size:12px;line-height:1.5;margin:0 0 14px}.cloud-dialog .sent{color:var(--lime)}.cloud-dialog p#cloud-msg,.cloud-dialog p#cloud-amsg{margin:12px 0 0}.cloud-alt{display:flex;gap:16px;justify-content:center;margin-top:12px}.cloud-alt button{background:none;border:0;color:var(--muted);font-size:12px;text-decoration:underline;cursor:pointer;padding:4px}.cloud-alt button:hover{color:var(--lime)}#cloud-pw{margin-top:14px;border-top:1px solid var(--line);padding-top:12px}#cloud-pw summary{color:var(--muted);font-size:12px;cursor:pointer;text-align:center}#cloud-pw summary:hover{color:var(--lime)}#cloud-pw[open] summary{margin-bottom:10px}#cloud-pw button{width:100%}#cloud-tg{margin-top:14px;border-top:1px solid var(--line);padding-top:12px;display:grid;gap:8px}#cloud-tg[hidden],#cloud-tg [hidden]{display:none}#cloud-tg p{margin:0}#cloud-tg a{display:block;text-align:center;text-decoration:none;color:var(--text)}#cloud-tg a:hover{border-color:var(--lime)}@media(max-width:760px){.cloud{margin:0;width:auto}.cloud small{display:none}}`;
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
    <p>Sign in to back up your food diary and keep it the same on every device.</p>
    <label>Email<input id="cloud-email" type="email" required autocomplete="email" placeholder="you@example.com"></label>
    <label>Password<input id="cloud-pass" type="password" minlength="6" autocomplete="current-password" placeholder="At least 6 characters"></label>
    <button class="primary" id="cloud-in">Sign in</button>
    <div class="cloud-alt"><button type="button" id="cloud-up">Create account</button><button type="button" id="cloud-link">Email me a login link</button></div>
    <p id="cloud-msg" hidden></p></form>`;
  document.body.append(dialog);
  const $d = s => dialog.querySelector(s);
  const form = $d('form'), email = $d('#cloud-email'), pass = $d('#cloud-pass'), msg = $d('#cloud-msg');
  const actions = [$d('#cloud-in'), $d('#cloud-up'), $d('#cloud-link')];
  $d('[data-x]').onclick = () => dialog.close();

  const account = document.createElement('dialog');
  account.className = 'cloud-dialog';
  account.innerHTML = `<form method="dialog"><div class="dialog-top"><h2>Cloud sync</h2><button type="button" data-x aria-label="Close">×</button></div>
    <p id="cloud-who"></p>
    <button type="button" class="primary" id="cloud-now">Sync now</button>
    <div id="cloud-tg" hidden><p id="cloud-tg-text"></p>
      <a id="cloud-tg-link" class="secondary" target="_blank" rel="noopener" hidden>Connect Telegram</a>
      <button type="button" class="secondary" id="cloud-tg-off" hidden>Turn off Telegram report</button></div>
    <details id="cloud-pw"><summary>Change password</summary>
      <label>New password<input id="cloud-newpass" type="password" minlength="6" autocomplete="new-password" placeholder="At least 6 characters"></label>
      <button type="button" class="secondary" id="cloud-setpass">Save password</button></details>
    <div class="cloud-alt"><button type="button" id="cloud-out">Sign out</button></div>
    <p id="cloud-amsg" hidden></p></form>`;
  document.body.append(account);
  const $a = s => account.querySelector(s);
  $a('[data-x]').onclick = () => account.close();

  const say = (el, text, ok) => { el.hidden = false; el.className = ok ? 'sent' : ''; el.textContent = text; };
  function friendly(error) {
    const m = String(error?.message || error);
    if (/rate limit/i.test(m)) return 'Too many emails sent. Wait about an hour, or sign in with a password.';
    if (/invalid login credentials/i.test(m)) return 'Wrong email or password. New here? Tap "Create account". Signed up with a login link before? Sign in with the link once, then set a password from the ☁ button.';
    if (/already registered/i.test(m)) return 'This email already has an account. Use Sign in.';
    if (/email not confirmed/i.test(m)) return 'Email not confirmed yet. Open the confirmation email first.';
    return m;
  }

  async function run(kind) {
    if (!client) return;
    const e = email.value.trim(), p = pass.value;
    if (!email.reportValidity()) return;
    if (kind !== 'link' && p.length < 6) return say(msg, 'Enter a password of at least 6 characters.');
    actions.forEach(b => (b.disabled = true));
    say(msg, kind === 'link' ? 'Sending…' : 'Please wait…', true);
    try {
      if (kind === 'in') {
        const { error } = await client.auth.signInWithPassword({ email: e, password: p });
        if (error) throw error;
      } else if (kind === 'up') {
        const { data, error } = await client.auth.signUp({ email: e, password: p });
        if (error) throw error;
        if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) throw new Error('already registered');
        if (!data.session) say(msg, `Account created. Open the confirmation email sent to ${e}, then sign in.`, true);
      } else {
        const { error } = await client.auth.signInWithOtp({ email: e, options: { emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        say(msg, `Link sent to ${e}. Open it on this device to finish signing in.`, true);
      }
    } catch (err) { say(msg, friendly(err)); } finally { actions.forEach(b => (b.disabled = false)); }
  }
  form.onsubmit = e => { e.preventDefault(); run('in'); };
  $d('#cloud-up').onclick = () => run('up');
  $d('#cloud-link').onclick = () => run('link');

  $a('#cloud-setpass').onclick = async () => {
    const p = $a('#cloud-newpass').value;
    if (p.length < 6) return say($a('#cloud-amsg'), 'Use at least 6 characters.');
    const { error } = await client.auth.updateUser({ password: p });
    if (error) return say($a('#cloud-amsg'), friendly(error));
    $a('#cloud-newpass').value = '';
    $a('#cloud-pw').open = false;
    say($a('#cloud-amsg'), 'Password saved. You can now sign in with email and password on any device.', true);
  };
  $a('#cloud-now').onclick = () => { account.close(); sync(); };

  // Telegram daily report (see supabase/telegram-connect.sql).
  let tgWait = null;
  async function refreshTelegram() {
    const box = $a('#cloud-tg'), text = $a('#cloud-tg-text'), link = $a('#cloud-tg-link'), off = $a('#cloud-tg-off');
    const { data: on, error } = await client.rpc('telegram_status');
    if (error) { box.hidden = true; return; } // not set up on the server
    box.hidden = false;
    if (on) {
      clearInterval(tgWait); tgWait = null;
      text.className = 'sent'; text.textContent = '✅ Daily report on Telegram is on. It arrives every night at 10 PM.';
      link.hidden = true; off.hidden = false;
      return;
    }
    off.hidden = true;
    if (tgWait) return; // keep the link already opened
    const { data: code, error: e2 } = await client.rpc('telegram_link_code');
    if (e2) { box.hidden = true; return; }
    text.className = ''; text.textContent = 'Get your food report on Telegram every night at 10 PM.';
    link.href = `https://t.me/${TELEGRAM_BOT}?start=${code}`; link.hidden = false;
  }
  $a('#cloud-tg-link').onclick = () => {
    $a('#cloud-tg-text').textContent = 'In Telegram, tap Start. This updates within a minute…';
    clearInterval(tgWait);
    const until = Date.now() + 3 * 60 * 1000;
    tgWait = setInterval(() => {
      if (!account.open || Date.now() > until) { clearInterval(tgWait); tgWait = null; return; }
      refreshTelegram();
    }, 5000);
  };
  $a('#cloud-tg-off').onclick = async () => {
    const { error } = await client.rpc('telegram_disconnect');
    if (error) return say($a('#cloud-amsg'), friendly(error));
    refreshTelegram();
  };
  $a('#cloud-out').onclick = async () => { await client.auth.signOut(); account.close(); };

  btn.onclick = () => {
    if (!client) return;
    if (!user) { msg.hidden = true; dialog.showModal(); email.focus(); return; }
    $a('#cloud-who').textContent = `Signed in as ${user.email}. Your data stays saved in this browser and in the cloud.`;
    $a('#cloud-amsg').hidden = true;
    $a('#cloud-pw').open = false;
    $a('#cloud-tg').hidden = true;
    account.showModal();
    refreshTelegram();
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
        if (dialog.open) dialog.close();
        setTimeout(sync, 0);
      }
    });
  };
  document.head.append(lib);

  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
  addEventListener('online', () => sync());
})();
