/* Tossup accounts. Optional: a username and password keep XP, badges and streaks safe and on every phone.
   This phone stays the working copy. Each save sends only what changed here since the last one,
   so games played on two phones add up instead of replacing each other. */
(root => {
const SUMS = ['xp', 'right', 'pow', 'clean', 'wins', 'hard', 'games'], BEST = ['run', 'days'];
const num = x => Math.max(0, Number(x) || 0), obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
const copy = x => JSON.parse(JSON.stringify(x));
const dayAfter = (a, b) => { try { return TP.yesterday(b) === a; } catch { return false; } };
const laterDaily = (a, b) => {
  if (!a || !a.d) return b || null; if (!b || !b.d) return a;
  if (a.d === b.d) return num(a.run) > num(b.run) || (num(a.run) === num(b.run) && num(a.pts) >= num(b.pts)) ? a : b;
  const [old, late] = a.d < b.d ? [a, b] : [b, a];
  return dayAfter(old.d, late.d) ? { ...late, run: Math.max(num(late.run), num(old.run) + 1) } : late;
};
/* saved + (here - base) */
const merge = (saved, here, base) => {
  saved = obj(saved); here = obj(here); base = obj(base);
  const s = obj(saved.tot), h = obj(here.tot), b = obj(base.tot), tot = {}, rec = {};
  for (const k of SUMS) tot[k] = num(s[k]) + Math.max(0, num(h[k]) - num(b[k]));
  for (const k of BEST) tot[k] = Math.max(num(s[k]), num(h[k]));
  for (const c of new Set([...Object.keys(obj(saved.rec)), ...Object.keys(obj(here.rec))])) rec[c] = [0, 1].map(i => num(saved.rec?.[c]?.[i]) + Math.max(0, num(here.rec?.[c]?.[i]) - num(base.rec?.[c]?.[i])));
  const daily = laterDaily(saved.daily, here.daily); if (daily) tot.days = Math.max(tot.days, num(daily.run));
  return { tot, rec, badges: [...new Set([...(saved.badges || []), ...(here.badges || [])])], daily, seen: [...new Set([...(saved.seen || []), ...(here.seen || [])])].slice(-6000), name: here.name || saved.name || '' };
};
root.TMerge = merge;
if (!root.document) return;

const URL_ = 'https://yhpizlaizykhecgrldez.supabase.co', KEY = 'sb_publishable_ufiKvtIR3MfdK-mBbeddcQ_2vaAxJI6';
/* Supabase's public key for this project, filled in by the build. */
const ANON = '__PUBLIC_ANON_KEY__';
const $ = id => document.getElementById(id);
const get = k => { try { return JSON.parse(localStorage.getItem('tossup.' + k)); } catch { return null; } };
const put = (k, v) => { try { v === null ? localStorage.removeItem('tossup.' + k) : localStorage.setItem('tossup.' + k, JSON.stringify(v)); } catch {} };
const KEYS = ['tot', 'rec', 'badges', 'daily', 'seen', 'name'];
const local = () => Object.fromEntries(KEYS.map(k => [k, get(k)]));
const keep = s => KEYS.forEach(k => { if (k !== 'name') put(k, s[k] ?? null); else if (!get('name') && s.name) { put('name', s.name); $('name').value = s.name; } });
const emailOf = u => u + '@players.tossup-trivia.vercel.app';

let db = null, user = null, state = '', timer = 0, onChange = () => {}, mode = 'new', sure = false;
try { db = supabase.createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'tossup.auth' } }); if (!db.auth) db = null; } catch {}

const locked = f => navigator.locks ? navigator.locks.request('tossup-save', f) : f();
let chain = Promise.resolve();
/* Returns true once everything on this phone is in the account. */
const save = () => {
  clearTimeout(timer);
  if (!db || !user) return Promise.resolve(false);
  state = state === 'saved' ? state : 'saving'; paint();
  return chain = chain.then(() => locked(saveNow)).then(ok => { state = ok ? 'saved' : 'waiting'; if (!ok && user) timer = setTimeout(save, 30000); paint(); onChange(); return ok; });
};
const saveNow = async () => {
  try {
    for (let i = 0; i < 5; i++) {
      if (!user) return false;
      const acc = get('acc'); if (!acc || acc.id !== user.id) return false;
      const { data: row, error } = await db.from('player_stats').select('stats,version').eq('user_id', user.id).maybeSingle();
      if (error) throw error;
      const saved = row ? row.stats : {}, ops = saved.ops || [];
      /* The last save may have landed even though its answer never got back to us. */
      if (acc.pend) { if (ops.includes(acc.pend.n)) acc.base = acc.pend.snap; acc.pend = null; }
      const here = copy(local()), out = merge(saved, here, acc.base), same = { ...out, ops };
      const start = { tot: here.tot, rec: here.rec };
      if (row && canon(same) === canon({ ...saved, ops })) return settle(acc, out, start);
      const n = Math.random().toString(36).slice(2, 12);
      acc.pend = { n, snap: start }; put('acc', acc);
      const stats = { ...out, ops: [...ops, n].slice(-12) };
      const { data, error: e } = row
        ? await db.from('player_stats').update({ stats, version: row.version + 1, updated_at: new Date().toISOString() }).eq('user_id', user.id).eq('version', row.version).select('version')
        : await db.from('player_stats').insert({ user_id: user.id, stats }).select('version');
      if (e && e.code !== '23505') throw e;
      if (!e && data && data.length) return settle(acc, out, start);
    }
  } catch (e) { console.warn('Not saved yet:', e.message); }
  return false;
};
const canon = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(i => [i, v[i]])) : v);
/* Anything won while the save was on its way is kept on top. */
const settle = (acc, out, start) => { if (!user || user.id !== acc.id) return false; const now = merge(out, local(), start); keep(now); acc.base = { tot: out.tot, rec: out.rec }; acc.pend = null; put('acc', acc); return true; };

const call = async body => { const r = await fetch(URL_ + '/functions/v1/account', { method: 'POST', headers: { 'content-type': 'application/json', apikey: ANON, authorization: 'Bearer ' + ANON }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'server'); return j; };
const login = async (u, p) => {
  const { data, error } = await db.auth.signInWithPassword({ email: emailOf(u), password: p });
  if (error) throw new Error(error.status === 400 ? 'match' : error.status === 429 ? 'busy' : 'net');
  const acc = get('acc');
  if (!acc || acc.id !== data.user.id) { if (acc) clear(); put('acc', { id: data.user.id, u, base: {}, pend: null }); }
  user = data.user; if (!$('name').value.trim() && !get('name')) { /* the account's own name wins, if it has one */ await save(); if (!get('name')) { put('name', u); $('name').value = u; } }
  return save();
};
const clear = () => { KEYS.forEach(k => put(k, null)); put('acc', null); put('last', null); $('name').value = ''; };
const SAY = { username: 'Use 3 to 14 letters, numbers or underscores for the username.', password: 'Use a password with at least 8 characters.', taken: 'That username is taken. Try another one.', match: 'That username and password don’t match.', busy: 'Too many tries. Wait a few minutes, then try again.', signin: 'Log in again first.', server: 'Something went wrong on our side. Try again.' };
const oops = e => SAY[e.message] || 'Couldn’t connect. Check your internet and try again.';

/* ---------- on screen ---------- */
const uname = () => get('acc')?.u || '';
const paint = () => {
  const b = $('acct'); if (!b) return; b.hidden = !db;
  b.className = user ? '' : 'go'; b.textContent = user ? `${uname()} · ${{ saved: 'Stats saved', saving: 'Saving…', waiting: 'Saves when you’re online' }[state] || 'Saving…'}` : get('acc') ? 'Log in again to save' : 'Save your stats';
  if (user && $('acd').open) $('acs').textContent = { saved: 'Your stats are saved. Log in on any phone to pick up where you left off.', waiting: 'Your latest games are on this phone. They’ll save when you’re back online.' }[state] || 'Saving…';
};
const view = m => {
  mode = m; sure = false; const inn = m === 'in', acct = m === 'acct', pw = m === 'pw';
  $('ach').textContent = acct ? uname() : pw ? 'New password' : inn ? 'Log in' : 'Save your stats';
  $('acs').textContent = acct ? '' : pw ? 'You’ll use this next time you log in.' : inn ? 'Any progress on this phone gets added to your account.' : 'Your XP, badges and streaks stay safe and follow you to any phone. No email needed.';
  $('acf').hidden = acct; $('acm').hidden = !acct; $('acu').parentNode.hidden = pw; $('acu').required = !pw;
  $('acp').autocomplete = inn ? 'current-password' : 'new-password'; $('acp').value = ''; $('ach2').hidden = inn; $('ach2').textContent = 'At least 8 characters. It can’t be reset by email, so pick one you’ll remember.';
  $('acgo').textContent = pw ? 'Change password' : inn ? 'Log in' : 'Create account'; $('acsw').hidden = pw; $('acsw').textContent = inn ? 'Create an account instead' : 'I have an account';
  $('acdel').textContent = 'Delete account'; $('ace').textContent = ''; paint();
};
const open = m => { view(m || (user ? 'acct' : get('acc') ? 'in' : 'new')); if (get('acc') && !user) $('acu').value = uname(); if (!$('acd').open) $('acd').showModal(); if (user) save(); };
const busy = on => { for (const b of $('acd').querySelectorAll('button')) if (b.id !== 'acx') b.disabled = on; };
const run = async f => { busy(true); $('ace').textContent = ''; try { await f(); } catch (e) { $('ace').textContent = oops(e); } busy(false); };
$('acct').onclick = () => open();
$('acx').onclick = () => $('acd').close();
$('acd').onclick = e => { if (e.target === $('acd')) $('acd').close(); };
$('acsw').onclick = () => { const u = $('acu').value; view(mode === 'in' ? 'new' : 'in'); $('acu').value = u; };
$('acf').onsubmit = e => { e.preventDefault(); run(async () => {
  const u = $('acu').value.trim().toLowerCase(), p = $('acp').value;
  if (mode !== 'pw' && !/^[a-z0-9_]{3,14}$/.test(u)) throw new Error('username');
  if (mode !== 'in' && p.length < 8) throw new Error('password');
  if (mode === 'pw') { const { error } = await db.auth.updateUser({ password: p }); if (error && error.code !== 'same_password') throw new Error(error.code === 'weak_password' ? 'password' : /session|auth/i.test(error.name + error.message) && error.status ? 'signin' : 'net'); view('acct'); $('acs').textContent = 'Password changed.'; return; }
  if (mode === 'new') { await call({ do: 'create', username: u, password: p }); }
  await login(u, p); view('acct'); onChange(true);
}); };
$('acpw').onclick = () => view('pw');
$('acout').onclick = () => run(async () => { if (!await save()) throw new Error('net'); user = null; await db.auth.signOut({ scope: 'local' }); clear(); state = ''; $('acd').close(); paint(); onChange(); });
$('acdel').onclick = () => { if (!sure) { sure = true; $('acdel').textContent = 'Tap again to delete for good'; $('ace').textContent = 'This erases your account, XP, badges and streaks. It can’t be undone.'; return; }
  run(async () => { const { data } = await db.auth.getSession(); if (!data.session) throw new Error('signin'); await call({ do: 'delete', token: data.session.access_token }); user = null; await db.auth.signOut({ scope: 'local' }).catch(() => {}); clear(); state = ''; $('acd').close(); paint(); onChange(); }); };

root.TAcc = {
  on: f => { onChange = f; }, open, guest: () => !!db && !user,
  touch: () => { if (user) { state = 'saving'; paint(); clearTimeout(timer); timer = setTimeout(save, 2500); } }
};
paint();
if (db) {
  db.auth.getSession().then(({ data }) => { const s = data?.session, acc = get('acc'); if (s && acc && acc.id === s.user.id) { user = s.user; save(); } paint(); }).catch(() => {});
  db.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && user) { user = null; state = ''; paint(); } });
  addEventListener('online', () => user && save());
  addEventListener('visibilitychange', () => { if (user && (!document.hidden || state === 'saving')) save(); });
}
})(typeof window === 'undefined' ? globalThis : window);
