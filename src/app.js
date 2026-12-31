/* Tossup: screens and live play.
   Every player publishes one small presence object. The host's also holds `g`, the whole game,
   so late joiners and reconnecting players always see the current state. If the host drops,
   the next player takes over from the last `g` they saw. */
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const CATS = { lit: 'Literature', his: 'History', sci: 'Science and math', art: 'Fine arts', geo: 'Geography', myt: 'Religion and myth', soc: 'Philosophy and social science', pop: 'Pop culture and sports' };
const LEVELS = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
const COLORS = ['#f3ea6b', '#ff9f8a', '#7fdfc2', '#bcaaff', '#ffca57', '#84caff', '#f7abd9', '#a5d565'];
const FLAME = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + TP.BADGES[1].i + '"/></svg>';
const store = (area, k, v) => { try { if (v === undefined) return JSON.parse(window[area].getItem(k)); if (v === null) window[area].removeItem(k); else window[area].setItem(k, JSON.stringify(v)); } catch { return null; } };
const LS = (k, v) => store('localStorage', 'tossup.' + k, v), SS = (k, v) => store('sessionStorage', 'tossup.' + k, v);

let QS = [], net = null, me = {}, g = null, host = null, off = 0;
let sound = LS('sound') !== false, busy = false, pending = '', sentKey = '', lastBeep = '', hostPeer = '', seenNow = 0, lostAt = 0, pub = '', pubAt = 0, soloMode = false, counted = '';
const pid = SS('pid') || 'p' + Math.random().toString(36).slice(2, 7); SS('pid', pid);

const note = (t, ms = 7000) => { $('note').textContent = t; $('note').hidden = !t; clearTimeout(note.t); if (t && ms) note.t = setTimeout(() => $('note').hidden = true, ms); };
let cur = 'home';
const show = id => { if (cur === id) return; cur = id; FX.wipe(() => { for (const x of ['home', 'lobby', 'game', 'end', 'carset', 'car']) $(x).hidden = x !== id; $('leave').hidden = id === 'home'; $('prof').hidden = id !== 'home'; $('app').scrollTo(0, 0); if (id === 'home') FX.home(); else enterScreen(id); }); };
const enterScreen = id => { if (id === 'lobby' || id === 'carset') FX.rise(document.querySelectorAll(`#${id} .head>*, #${id} .cols>.card`), 90, 60, 120); if (id === 'car') FX.pop($('cring'), .3, 1000, 200); };
const colorOf = id => COLORS[Math.max(0, Object.keys(g.sc).indexOf(id)) % COLORS.length];
const av = id => `<span class="av" style="background:${colorOf(id)}">${esc((g.sc[id]?.n || '?')[0].toUpperCase())}</span>`;
const nm = id => id === pid ? 'You' : g.sc[id]?.n || 'Someone';
const key = () => g.gid + ':' + g.qi;
let pressed = 0, resent = 0, held = false, beat = '', beatBy = '';
const hostNow = () => Date.now() - off;

/* ---------- sound ---------- */
let ac;
const beep = (f, d = .16, type = 'square') => { if (!sound) return; try { ac = ac || new AudioContext(); ac.resume(); const o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(.07, ac.currentTime); v.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d); o.connect(v).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch {} };
const paintSnd = () => { $('snd').setAttribute('aria-pressed', sound); };
$('snd').onclick = () => { sound = !sound; LS('sound', sound); paintSnd(); beep(520); };

/* ---------- connections ---------- */
const localNet = () => ({ peers: () => [{ peer: 'me', mine: true, p: me }], set() {}, leave() {} });
const set = patch => { for (const k in patch) if (patch[k] === null) delete me[k]; else me[k] = patch[k]; net?.set(patch); };

const myName = () => { const n = $('name').value.trim().slice(0, 14) || 'Player ' + pid.slice(-2).toUpperCase(); LS('name', $('name').value.trim()); return n; };
const validG = x => x && typeof x === 'object' && x.sc && typeof x.sc === 'object' && x.set && Array.isArray(x.set.c) && Array.isArray(x.set.d) && Array.isArray(x.deck) && Array.isArray(x.log) && Array.isArray(x.out) && Array.isArray(x.hist) && x.deck.every(i => QS[i]) && ['lobby', 'read', 'buzz', 'reveal', 'end'].includes(x.ph);

const connect = async code => {
  note('Connecting…', 0);
  try { const r = await TossupNet.open(code.toLowerCase()); note(''); return r; }
  catch (e) { console.warn(e); note('Couldn’t connect. Check your internet and try again.', 10000); return null; }
};
/* Which questions this person has already had, oldest first, and a compact copy to share with the host. */
const markSeen = id => { const a = (LS('seen') || []).filter(x => x !== id); a.push(id); LS('seen', a.slice(-6000)); };
const packSeen = () => { const b = new Uint8Array(Math.ceil(QS.length / 8)); (LS('seen') || []).forEach(i => { if (QS[i]) b[i >> 3] |= 1 << (i & 7); }); return btoa(String.fromCharCode(...b)); };
const worn = packs => {
  const m = new Map(), mine = LS('seen') || [];
  mine.forEach((id, i) => m.set(id, 1 + i / mine.length * .9));
  packs.forEach(p => { try { const s = atob(String(p).slice(0, 1200)); for (let i = 0; i < s.length * 8; i++) if (s.charCodeAt(i >> 3) >> (i & 7) & 1) m.set(i, (m.get(i) || 0) + 1); } catch {} });
  return m;
};
const totals = () => ({ ...TP.blank(), ...LS('tot') });
const reset = () => { pending = sentKey = beat = beatBy = lastBeep = pub = hostPeer = counted = ''; off = 0; seenNow = 0; pubAt = 0; lostAt = Date.now(); };
const enter = (n, code) => { reset(); net = n; me = {}; set({ pid, nm: myName(), lv: TP.level(totals().xp).n, sn: packSeen() }); if (code) { me.code = code; try { location.hash = 'game-' + code; } catch {} SS('room', code); } };
const becomeHost = game => { g = game; host = new TU.Host(g, QS, pid); off = 0; };

const hostGame = async () => {
  const code = Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ'[Math.random() * 23 | 0]).join('');
  const n = await connect(code); if (!n) return;
  soloMode = false; enter(n, code); const x = TU.newGame(); Object.assign(x.set, LS('set') || {}); x.set.team = 0; becomeHost(x); SS('g', null);
};
const joinGame = async (code, quiet) => {
  code = code.toUpperCase().replace(/[^A-Z]/g, '');
  if (code.length !== 4) return note('Room codes are four letters.');
  const n = await connect(code); if (!n) return;
  const saved = SS('room') === code ? SS('g') : null;
  soloMode = false; g = null; host = null; enter(n, code); note('Looking for the game…', 0);
  const t = Date.now();
  while (Date.now() - t < 90000 && !g && net === n) { if (Date.now() - t > 6000) { if (quiet) break; note('Nobody is hosting room ' + code + ' yet. Waiting for the host… check the code, or tap Join again to stop.', 0); } await new Promise(r => setTimeout(r, 150)); if (!g && saved && validG(saved) && Date.now() - t > 3000) { becomeHost(saved); g.ep++; host.resume(Date.now()); } }
  if (net !== n) return;
  if (!g) { leave(); note(quiet ? '' : 'No game is running in room ' + code + '. Check the code with your host.'); } else note('');
};
const soloGame = () => { soloMode = true; enter(localNet()); const x = TU.newGame(); Object.assign(x.set, LS('set') || {}); x.set.team = 0; becomeHost(x); host.sync(players()); host.addBot(); host.addBot(); };
const dailyGame = () => { soloMode = true; enter(localNet()); const x = TU.newGame(); Object.assign(x.set, { n: 10, d: [1, 2, 3], ms: 330, team: 0, mult: 0 }); x.daily = TP.dateKey(); becomeHost(x); host.sync(players()); host.start(Date.now(), null, TU.dailyDeck(QS, x.daily)); };
const leave = () => { car?.quit(); car = null; lock(false); net?.leave(); net = null; g = host = null; me = {}; SS('room', null); SS('g', null); try { if (location.hash) location.hash = 'start'; } catch {} note(''); show('home'); paintHome(); };
let car = null;
const guard = fn => async (...a) => { if (busy) { if (net && !g) leave(); return; } busy = true; try { await fn(...a); } finally { busy = false; } };

/* ---------- live loop ---------- */
const players = () => { const seen = {}; return net.peers().map(x => ({ id: x.mine ? pid : String(x.p.pid || ''), p: x.p })).filter(x => /^p[a-z0-9]{1,6}$/.test(x.id) && !seen[x.id] && (seen[x.id] = 1)); };

const loop = () => {
  if (!net) return;
  const now = Date.now(), others = net.peers().filter(x => !x.mine && validG(x.p.g)).sort((a, b) => b.p.g.ep - a.p.g.ep || (a.peer < b.peer ? -1 : 1)), top = others[0];
  if (host && top && !soloMode) {
    const mine = net.peers().find(x => x.mine)?.peer || '';
    if (top.p.g.ep > g.ep || (top.p.g.ep === g.ep && top.peer < mine)) { host = null; set({ g: null }); SS('g', null); hostPeer = ''; }
  }
  if (host) {
    host.tick(players(), now);
    const s = JSON.stringify({ ...g, now: 0 });
    if (!soloMode && (s !== pub || now - pubAt > 3000)) { pub = s; pubAt = now; g.now = now; const copy = JSON.parse(JSON.stringify(g)); set({ g: copy }); SS('g', copy); }
  } else if (top) {
    if (top.peer !== hostPeer) { hostPeer = top.peer; off = now - top.p.g.now; }
    if (top.p.g.now !== seenNow) { seenNow = top.p.g.now; lostAt = now; off = Math.min(off, now - seenNow); }
    net.sync?.(top.peer); const c = net.clock?.(); if (c) { off = c.off; const r = Math.max(20, Math.round(c.lag / 40) * 40); if (Math.abs((me.r || 0) - r) >= 40) set({ r }); }
    g = top.p.g;
  }
  if (!host && g) {
    const ids = players().map(x => x.id).filter(id => g.sc[id] && !(top && top.p.pid === id)).sort(), rank = Math.max(0, ids.indexOf(pid));
    const left = net.left?.(hostPeer), patience = left ? 1500 : g.ph === 'lobby' ? 60000 : 13000;
    if (now - lostAt > patience + rank * 2500) {
      const c = JSON.parse(JSON.stringify(g)); c.ep++; becomeHost(c); host.resume(now); note('The host dropped out, so you’re hosting now.');
    }
  }
  if (g) try { draw(); } catch (e) { console.error(e); }
};

/* ---------- drawing ---------- */
const html = (el, h) => { if (el._h !== h) { el.innerHTML = h; el._h = h; } };
const text = (id, t) => { const el = $(id); if (el.textContent !== t) el.textContent = t; };
const teamName = t => t ? 'Red team' : 'Blue team';
const teams = () => [0, 1].map(t => Object.values(g.sc).filter(p => p.t === t).reduce((a, p) => a + p.s, 0));

const draw = () => {
  if (g.ph === 'lobby') return drawLobby();
  if (g.ph === 'end') return drawEnd();
  drawGame();
};

const OPT = { d: Object.entries(LEVELS).map(([v, l]) => [+v, l]), c: Object.entries(CATS), n: [[10, '10'], [20, '20'], [30, '30']], ms: [[430, 'Relaxed'], [330, 'Standard'], [230, 'Fast']], team: [[0, 'Every player for themselves'], [1, 'Two teams']], mult: [[0, 'Same for all'], [1, 'Bonus'], [2, 'Multiplier']] };
const PAYS = ['Every question pays 15 early or 10 later.', 'Medium questions pay 5 extra, and hard ones pay 10 extra.', 'Medium questions pay double, and hard ones pay triple.'];
const extra = (d, m) => d > 1 && m ? m === 1 ? `, +${(d - 1) * 5}` : `, ×${d}` : '';
for (const k in OPT) $('o-' + k).onclick = e => {
  const i = e.target.dataset?.i; if (i === undefined || !host) return;
  const v = OPT[k][i][0], s = g.set;
  if (Array.isArray(s[k])) { const next = s[k].includes(v) ? s[k].filter(x => x !== v) : s[k].concat(v); if (next.length) s[k] = next; else note('Keep at least one selected.', 2500); } else s[k] = v;
  LS('set', s); draw(); FX.pop($('o-' + k).children[i], .8, 600);
};
const drawLobby = () => {
  show('lobby');
  text('lt', soloMode ? 'Practice game' : 'Game room');
  $('rcw').hidden = soloMode; FX.letters($('rc'), me.code || '', 260);
  text('lh', soloMode ? 'Pick your questions and opponents.' : host ? 'Send the invite link, or have people type this code.' : 'The host is choosing the questions.');
  const s = g.set;
  for (const k in OPT) html($('o-' + k), OPT[k].map(([v, l], i) => `<button data-i="${i}" ${k === 'c' ? `style="--c:var(--${v})" ` : ''}aria-pressed="${Array.isArray(s[k]) ? s[k].includes(v) : (s[k] || 0) === v}" ${host ? '' : 'disabled'}>${l}</button>`).join(''));
  text('omt', PAYS[s.mult || 0] + (s.mult ? ' A wrong early buzz still costs 5.' : ''));
  FX.flip($('pls'), Object.keys(g.sc).map(id => { const p = g.sc[id]; return `<div class="pl" data-id="${esc(id)}">${av(id)}<span>${esc(p.n)}${id === pid ? ' (you)' : ''}</span><small>${s.team ? teamName(p.t) : p.b ? 'Bot' : 'Level ' + (Number(p.l) || 1)}</small></div>`; }).join(''));
  document.querySelectorAll('.hostonly').forEach(b => b.hidden = !host);
  $('dropb').disabled = !Object.values(g.sc).some(p => p.b); $('addb').disabled = Object.values(g.sc).filter(p => p.b).length >= 6;
  $('myteam').hidden = !s.team;
  const have = TU.pool(QS, s).length;
  text('cnt', have < s.n ? `Only ${have} questions match, so the game will be shorter.` : `${have} questions match`);
  $('start').hidden = !host;
};
$('inv').onclick = async () => {
  const url = location.origin + location.pathname + '#game-' + me.code;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: 'Tossup trivia', text: 'Join my trivia game. Room code: ' + me.code, url }); } catch {} return; }
  try { await navigator.clipboard.writeText(url); note('Invite link copied.', 3000); } catch { note('Send this link: ' + url, 20000); }
};
$('addb').onclick = () => { host?.addBot(); draw(); };
$('dropb').onclick = () => { host?.dropBot(); draw(); };
$('myteam').onclick = () => { set({ tm: g.sc[pid]?.t ? 0 : 1 }); if (host) loop(); };
$('start').onclick = () => { if (!host) return; beep(660); if (host.start(Date.now(), worn(net.peers().filter(x => !x.mine && x.p.sn).map(x => x.p.sn)))) loop(); };

const posNow = () => { const N = TU.parts(QS[g.deck[g.qi]]).words.length; return g.ph === 'read' ? Math.max(g.w0, Math.min(N, g.w0 + Math.floor(Math.max(0, hostNow() - g.t0) / g.set.ms))) : g.w0; };
const isOut = () => g.out.some(o => o === pid || (g.set.team && g.sc[o]?.t === g.sc[pid]?.t));

const drawGame = () => {
  show('game');
  const q = QS[g.deck[g.qi]], { words, power } = TU.parts(q), N = words.length, k = key(), pos = posNow(), end = g.ph === 'reveal', now = hostNow(), T = teams();
  if (drawGame.k !== k) { dealCard(words, power); drawGame.k = k; drawGame.c = q.c; markSeen(q.id); $('ai').value = ''; pending = ''; if (me.b || me.a) set({ b: null, a: null }); }

  const ids = Object.keys(g.sc).sort((a, b) => g.sc[b].s - g.sc[a].s);
  const was = drawGame.s || {}; drawGame.s = Object.fromEntries(ids.map(id => [id, Number(g.sc[id].s) || 0]));
  FX.flip($('sb'), (g.set.team ? T.map((s, t) => `<span class="sc" style="padding-left:14px;border-radius:12px">${teamName(t)} <b>${s}</b></span>`).join('') : '') +
    ids.map(id => { const p = g.sc[id]; return `<span data-id="${esc(id)}" class="sc ${p.on ? '' : 'off'} ${g.out.includes(id) ? 'out' : ''} ${g.who === id ? 'hot' : ''} ${id === pid ? 'me' : ''}">${av(id)}<span>${esc(p.n)}</span><b>${Number(p.s) || 0}</b>${p.k >= 2 ? `<em>${FLAME}${Number(p.k)}</em>` : ''}</span>`; }).join(''));
  for (const c of $('sb').children) { const id = c.dataset.id; if (id in was && was[id] !== drawGame.s[id]) { const up = drawGame.s[id] > was[id]; FX.count(c.querySelector('b'), drawGame.s[id], was[id], 700); FX.go(c, up ? [{ transform: 'none' }, { transform: 'translateY(-7px) scale(1.12)' }, { transform: 'none' }] : [{ transform: 'none' }, { transform: 'translateY(5px) scale(.9)' }, { transform: 'none' }], 620, FX.SOFT); } }
  html($('tr'), g.deck.map((_, i) => `<i class="${i === g.qi ? 'n' : i > g.qi ? '' : g.hist[i] && g.hist[i][0] === pid ? 'w' : 'x'}"></i>`).join(''));
  $('qc').style.setProperty('--c', `var(--${q.c})`);
  text('qn', `${g.qi + 1} of ${g.deck.length}`); text('qk', `${q.r || CATS[q.c]}, ${LEVELS[q.d].toLowerCase()}${extra(q.d, g.set.mult)}`);
  const ws = $('qt').children; for (let i = 0; i < N; i++) { const c = (i < power ? 'b ' : '') + (i < pos ? 'on' : end ? 'un' : ''); if (ws[i].className !== c) ws[i].className = c; }

  const mine = g.who === pid, trying = pending === k && !mine && g.ph === 'read' && !isOut();
  /* Only once the game has ruled does anyone's answer box open. Whoever lost is told by how much. */
  if (pending === k && ((g.who && !mine) || end)) { pending = ''; if (g.who && g.at) { const d = pressed - g.at; beat = k + g.log.length; beatBy = d < 0 ? 'Your buzz got here too late to count, so NAME got it' : d < 30 ? 'So close! NAME got it by a hair' : `NAME beat you by ${(d / 1000).toFixed(2)} seconds`; } set({ b: null }); $('ai').blur(); $('ai').value = ''; }
  if (trying && Date.now() - resent > 700) { resent = Date.now(); set({ b: me.b }); }
  if (mine && pending === k) { pending = ''; const m = FX.mid($('qc')); FX.burst(m[0], m[1], 30, ['#ff4f38', '#ff4f38', '#f7f6f3'], 780); navigator.vibrate?.([20, 40, 40]); beep(620, .18); }
  let frac = 0, span = 0, msg = '';
  if (g.ph === 'buzz') {
    span = TU.ANS_MS; frac = 1 - (now - g.t0) / span;
    const live = net.peers().find(x => x.p.pid === g.who)?.p.a, typed = live && live.q === k ? String(live.t || '').slice(0, 40) : '';
    const next = g.race && g.race[0], lost = beat === k + g.log.length;
    msg = mine ? 'You’re in. What’s your answer?' : lost ? beatBy.replace('NAME', nm(g.who)) + (typed ? ': ' + typed : '.') : `${nm(g.who)} buzzed${typed ? ': ' + typed : next && g.sc[next[0]] ? `, ${next[1] < 30 ? 'a hair' : (next[1] / 1000).toFixed(2) + ' seconds'} ahead of ${nm(next[0])}.` : '…'}`;
  } else if (g.ph === 'read') {
    const done = g.t0 + (N - g.w0) * g.set.ms, last = g.log[g.log.length - 1];
    if (now > done) { span = TU.END_MS; frac = 1 - (now - done) / span; msg = 'Last chance to buzz.'; }
    else if (last && now < g.t0 + 2200) msg = `${nm(last.p)} said “${last.a || 'nothing'}”. Not it${last.pts ? ', ' + String(last.pts).replace('-', '−') : ''}.`;
    else if (now < g.t0) msg = 'Get ready…';
    else if (isOut()) msg = g.out.includes(pid) ? 'You’re locked out of this one.' : 'Your team is locked out of this one.';
  } else if (end) { span = g.hold ? 0 : TU.REVEAL_MS; frac = g.hold ? 1 : 1 - (now - g.t0) / span; msg = g.hold ? 'Paused by the host.' : g.qi + 1 < g.deck.length ? 'Next question coming up.' : 'Final scores coming up.'; }
  if (trying) msg = 'Checking who was first…';
  countdown(Math.max(0, Math.min(1, frac)), span);
  text('st', msg);

  const won = mine && g.ph === 'buzz', form = !held && (won || trying);
  $('af').classList.toggle('wait', !won); const ph = won ? 'Type your answer' : 'Checking…'; if ($('ai').placeholder !== ph) $('ai').placeholder = ph;
  $('af').hidden = !form; $('as').disabled = !mine || sentKey === k;
  if (mine && !held && document.activeElement !== $('ai') && sentKey !== k && drawGame.f !== k) { drawGame.f = k; $('ai').focus(); }
  if (!mine && !trying && drawGame.f === k && g.ph !== 'buzz') $('ai').blur();
  if (form && won && !drawGame.form) FX.go($('af'), [{ transform: 'scale(.4,.6)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }], 650);
  drawGame.form = form && won;
  const back = $('bz').hidden && !(form || end); $('bz').hidden = !held && (form || end); if (back) FX.pop($('bz'), .2, 850);
  const can = g.ph === 'read' && now >= g.t0 && !isOut() && !!g.sc[pid];
  if ($('bz').disabled === can && !held) { $('bz').disabled = !can; $('bz').classList.toggle('live', can); if (can && !$('bz').hidden) { FX.pop($('bz').firstElementChild, .7, 800); const m = FX.mid($('bz')); FX.shock(m[0], m[1], m[2], '#ff4f38', 1); } }
  const lab = !can && isOut() ? 'Locked out' : can ? 'Buzz' : 'Wait'; if (!held) if ($('bz').firstElementChild.textContent !== lab) $('bz').firstElementChild.textContent = lab;
  $('rv').hidden = !end; $('hc').hidden = !(end && host); text('hd', g.hold ? 'Resume' : 'Pause'); text('nx', g.qi + 1 < g.deck.length ? 'Next question' : 'See results');
  if (end) {
    FX.letters($('an'), q.a.replace(/_/g, ''), 120);
    html($('lg'), g.log.map((e, i) => `<div class="lg"><b class="${e.ok ? 'y' : 'n'}">${e.pts > 0 ? '+' + Number(e.pts) : e.pts < 0 ? '−' + -Number(e.pts) : '0'}</b><span>${esc(nm(e.p))}: ${esc(e.a || 'no answer')}</span>${host && g.sc[e.p] && !g.sc[e.p].b && !(soloMode && e.ok) ? `<button data-i="${i}">${e.ok ? 'Mark wrong' : 'Accept it'}</button>` : ''}</div>`).join('') || '<div class="lg">Nobody got this one.</div>');
  }
  const hit = end && g.log.find(e => e.ok && e.p === pid), run = Number(g.sc[pid]?.k) || 0;
  const fresh = hit && $('pop').hidden; $('pop').hidden = !hit; if (hit) html($('pop'), `+${Number(hit.pts)}${run >= 2 ? `<small>${run} in a row</small>` : ''}`);
  if (fresh) { FX.go($('pop'), [{ transform: 'scale(0) rotate(-50deg)' }, { transform: 'none' }], 900, FX.SPRING, 160); setTimeout(() => { if (!$('pop').hidden && !$('game').hidden) { const m = FX.mid($('pop')); FX.burst(m[0], m[1], (hit.b || hit.pts) === 15 ? 46 : 28, undefined, (hit.b || hit.pts) === 15 ? 760 : 560); FX.shock(m[0], m[1], m[2], '#f7f6f3', 2); } }, 260); }
  const ev = k + g.ph + g.log.length;
  if (ev !== lastBeep) {
    const l = g.log[g.log.length - 1];
    if (lastBeep) { if (g.ph === 'buzz' && !mine) FX.go($('qc'), [{ transform: 'none' }, { transform: 'scale(.965)' }, { transform: 'none' }], 420, FX.SOFT); if (g.ph === 'read' && l) FX.shake($('qc'), l.p === pid ? 16 : 9); if (end) FX.go($('rv'), [{ transform: 'translateY(70px) scale(.9)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }], 800, FX.SOFT); if (end && hit) navigator.vibrate?.(40); if (g.ph === 'buzz' && !mine) beep(300); else if (end) l?.ok ? (beep(660, .12, 'triangle'), setTimeout(beep, 120, 880, .25, 'triangle')) : beep(180, .3); else if (g.ph === 'read' && l) beep(150, .3); }
    lastBeep = ev;
  }
  if (end) $('ai').blur();
};

/* The old question slides off to the side and the next one is waiting behind it. Words sit in place, hidden, until they are read. */
const dealCard = (words, power) => {
  const c = $('qc');
  if (drawGame.k && !FX.calm() && !$('game').hidden) {
    const b = c.getBoundingClientRect(), o = document.createElement('div');
    o.style.cssText = `position:fixed;left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;z-index:30;border-radius:28px;pointer-events:none;background:var(--${drawGame.c})`;
    document.body.append(o); const a = FX.go(o, [{ transform: 'none' }, { transform: `translateX(${-b.right - 20}px)` }], 420, 'cubic-bezier(.5,0,.2,1)'); if (a) a.onfinish = () => o.remove(); else o.remove();
  }
  $('an').dataset.t = '';
  $('qt').innerHTML = words.map((w, i) => `<span class="${i < power ? 'b ' : ''}">${esc(w)}</span>`).join(' ');
  FX.go(c, [{ transform: drawGame.k ? 'scale(.94)' : 'translateX(110vw)' }, { transform: 'none' }], drawGame.k ? 420 : 520, 'cubic-bezier(.2,.8,.2,1)', drawGame.k ? 60 : 260);
};

/* One long glide to empty, run by the browser at full frame rate. It only restarts if the clock really changed. */
let glide = null;
const countdown = (f, span) => {
  const el = $('tm').firstElementChild, now = performance.now();
  if (glide && glide.span === span && Math.abs(Math.max(0, glide.f - (span ? (now - glide.at) / span : 0)) - f) < .035) return;
  glide?.a?.cancel(); glide = { span, f, at: now, a: null }; el.style.transform = `scaleX(${span ? 0 : f})`;
  if (span && f > 0) glide.a = el.animate([{ transform: `scaleX(${f})` }, { transform: 'scaleX(0)' }], { duration: f * span, easing: 'linear', fill: 'forwards' });
};

/* Keep the answer box above the phone's keyboard. */
const vv = window.visualViewport;
const fit = () => {
  if (!vv) return;
  const el = document.activeElement, on = /^INPUT$/.test(el?.tagName || '') && document.documentElement.clientHeight - vv.height > 120 && vv.scale < 1.05, R = document.documentElement, was = R.classList.contains('kb');
  R.classList.toggle('kb', on); R.classList.toggle('ans', on && el === $('ai'));
  if (on) { R.style.setProperty('--vh', vv.height + 'px'); R.style.setProperty('--vt', vv.offsetTop + 'px'); }
  if (on && !was) requestAnimationFrame(() => { if (el === $('ai')) { const w = $('qt').querySelectorAll('.on'); const l = w[w.length - 1]; if (l) $('qt').scrollTop = l.offsetTop - $('qt').offsetTop - $('qt').clientHeight + l.offsetHeight * 2; } else if ($('app').contains(el)) el.scrollIntoView({ block: 'center' }); });
};
if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); addEventListener('focusin', () => setTimeout(fit, 60)); addEventListener('focusout', () => setTimeout(fit, 60)); }

/* A press counts from the moment the finger lands. The keyboard can only be opened once it lifts, so until then the button stays put. */
const buzz = touch => {
  if (!g || g.ph !== 'read' || isOut() || $('bz').disabled || $('bz').hidden || pending === key()) return;
  pressed = hostNow(); pending = key(); sentKey = ''; beat = ''; resent = Date.now(); held = !!touch;
  const m = FX.mid($('bz')); FX.shock(m[0], m[1], m[2] * .84, '#ff4f38', 3); navigator.vibrate?.(25); beep(420, .12); $('ai').value = '';
  set({ b: { q: pending, at: Math.round(pressed) }, a: null });
  if (!touch) openBox(); loop();
};
const openBox = () => { held = false; if (pending !== key() && g?.who !== pid) return; $('af').hidden = false; $('bz').hidden = true; $('ai').focus({ preventScroll: true }); };
$('bz').onpointerdown = e => { if (e.button) return; if (e.pointerType === 'mouse') { e.preventDefault(); buzz(); } else buzz(true); };
$('bz').onclick = () => { if (held) { openBox(); loop(); } else buzz(); };
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { if (held) setTimeout(() => { if (held) { held = false; loop(); } }, 80); });
addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat && !$('game').hidden && !/INPUT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); buzz(); } });
$('ai').oninput = () => { if (g && g.who === pid && g.ph === 'buzz') set({ a: { q: key(), t: $('ai').value.slice(0, 60) } }); };
$('af').onsubmit = e => { e.preventDefault(); if (!g || g.who !== pid || sentKey === key()) return; if (!$('ai').value.trim()) return; sentKey = key(); pending = ''; set({ a: { q: key(), t: $('ai').value.slice(0, 60), f: 1 } }); loop(); };
$('nx').onclick = () => { if (host && g.ph === 'reveal') { host.next(Date.now()); loop(); } };
$('hd').onclick = () => { if (!host) return; g.hold = g.hold ? 0 : 1; if (!g.hold) g.t0 = Date.now() - TU.REVEAL_MS + 3000; loop(); };
$('lg').onclick = e => { if (host && e.target.dataset?.i !== undefined) { host.flip(+e.target.dataset.i); g.hold = 1; loop(); } };

const icon = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const confetti = FX.confetti;
const award = () => {
  counted = g.gid; $('gain').hidden = true;
  if (LS('last') === g.gid || !g.sc[pid]) return;
  const f = TP.finish({ g, pid, qs: QS, tot: LS('tot'), rec: LS('rec'), badges: LS('badges'), daily: LS('daily') });
  LS('last', g.gid); LS('tot', f.tot); LS('rec', f.rec); LS('badges', f.badges); if (f.daily) LS('daily', f.daily); TAcc.touch();
  const up = f.after.n > f.before.n, a = f.after;
  $('gain').innerHTML = `<div class="big" id="gx">+${f.gain} XP</div><span class="bar"><i style="width:${up ? 0 : f.before.at / f.before.of * 100}%"></i></span><p>${up ? `Level up! You’re now level ${a.n}, ${a.rank}.` : `Level ${a.n}, ${a.rank}. ${a.of - a.at} XP to level ${a.n + 1}.`}</p><ul>${f.lines.map(l => `<li><span>${l[0]}</span><span>+${l[1]}</span></li>`).join('')}</ul>` +
    f.fresh.map(b => `<div class="nb">${icon(b.i)}<span>New badge: ${b.n}<small>${b.t}</small></span></div>`).join('') + (TAcc.guest() ? '<button id="gsv">Save your stats</button>' : '');
  if ($('gsv')) $('gsv').onclick = () => TAcc.open();
  $('gain').hidden = false; 
  FX.count($('gx'), f.gain, 0, 1500, '+', ' XP'); FX.go($('gain'), [{ transform: 'translateY(80px) rotate(-3deg) scale(.85)' }, { transform: 'none' }], 1000, FX.SOFT, 200); FX.rise($('gain').querySelectorAll('li'), 110, 20, 500); [...$('gain').querySelectorAll('.nb')].forEach((e, i) => { FX.go(e, [{ transform: 'perspective(600px) rotateX(-95deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 900, FX.SPRING, 1000 + i * 220); FX.go(e.querySelector('svg'), [{ transform: 'rotate(-200deg) scale(0)' }, { transform: 'none' }], 900, FX.SPRING, 1200 + i * 220); });
  setTimeout(() => { const b = $('gain').querySelector('.bar i'); if (b) b.style.width = a.at / a.of * 100 + '%'; }, 250);
  if (f.won || up || f.fresh.length) { confetti(); [523, 659, 784, 1047].forEach((n, i) => setTimeout(beep, i * 110, n, .22, 'triangle')); }
  set({ lv: a.n, sn: packSeen() });
};
const drawEnd = () => {
  show('end');
  const ids = Object.keys(g.sc).sort((a, b) => g.sc[b].s - g.sc[a].s), T = teams(), best = g.sc[ids[0]], tie = ids.length > 1 && g.sc[ids[1]].s === best.s;
  const mineS = Number(g.sc[pid]?.s) || 0;
  FX.letters($('et'), g.daily ? `${mineS} points today.` : ids.length === 1 ? `${mineS} points.` : g.set.team ? (T[0] === T[1] ? 'It’s a tie.' : `${teamName(T[1] > T[0] ? 1 : 0)} wins, ${Math.max(...T)} to ${Math.min(...T)}.`) : tie ? 'It’s a tie at the top.' : ids[0] === pid ? 'You win!' : `${best?.n || 'Nobody'} wins.`);
  const max = Math.max(1, ...ids.map(id => g.sc[id].s));
  html($('rs'), ids.map(id => { const p = g.sc[id], c = p.c || [0, 0, 0]; return `<div class="res" style="--c:${colorOf(id)}">${av(id)}<div class="t"><span>${esc(p.n)}${id === pid ? ' (you)' : ''}</span><span>${Number(p.s)}</span></div><span class="bar"><i style="width:${Math.max(0, p.s) / max * 100}%"></i></span><small>${['power', 'ten', 'neg'].map((w, i) => Number(c[i]) + ' ' + w + (c[i] === 1 ? '' : 's')).join(', ')}${p.m >= 2 ? `, best run ${Number(p.m)}` : ''}</small></div>`; }).join(''));
  html($('rvw'), g.deck.map((d, i) => { const q = QS[d], h = g.hist[i]; return `<details style="--c:var(--${q.c})"><summary>${esc(q.a.replace(/_/g, ''))}<span>${h ? esc(nm(h[0])) + ' +' + Number(h[1]) : 'Nobody'}</span></summary><p>${esc(q.q.replace(' * ', ' '))}</p></details>`; }).join(''));
  if (drawEnd.g !== g.gid) { drawEnd.g = g.gid; FX.rise(document.querySelectorAll('#rs .res'), 130, 40, 250); FX.rise([...document.querySelectorAll('#rvw details')].slice(0, 12), 45, 26, 500); document.querySelectorAll('#rs .t span:last-child').forEach(e => FX.count(e, +e.textContent, 0, 1300)); }
  $('again').hidden = !host || !!g.daily; $('shr').hidden = !g.daily;
  if (counted !== g.gid) award();
};
const share = async txt => {
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ text: txt }); } catch {} return; }
  try { await navigator.clipboard.writeText(txt); note('Copied. Paste it anywhere.', 3000); } catch { note(txt, 20000); }
};
const shareDaily = () => {
  const d = LS('daily'); if (!d) return;
  const [y, m, n] = d.d.split('-').map(Number), when = new Date(y, m - 1, n).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  share(`Tossup daily, ${when}: ${d.pts} points\n${d.grid.map(p => p === 15 ? '🟨' : p === 10 ? '🟩' : '⬛').join('')}\n${location.origin}`);
};
$('shr').onclick = shareDaily;
$('again').onclick = () => { if (host) { host.toLobby(); loop(); } };
$('quit').onclick = $('leave').onclick = leave;

/* ---------- start screen ---------- */
const paintName = () => { const n = LS('name') || ''; text('pnm', n || 'Add name'); $('prof').setAttribute('aria-label', `${n || 'Add your name'}. Level ${$('lvn').textContent}. Open your profile`); };
const paintHome = () => {
  const r = LS('rec') || {}, ks = Object.keys(CATS).filter(k => r[k]), t = totals(), l = TP.level(t.xp), have = LS('badges') || [], d = LS('daily'), today = TP.dateKey(), done = d && d.d === today;
  text('lvn', l.n); $('arc').setAttribute('stroke-dasharray', `${l.at / l.of * 100} 100`); $('arc').style.opacity = l.at ? 1 : 0;
  text('xp', `${l.of - l.at} XP to level ${l.n + 1}`); text('pflv', `Level ${l.n}, ${l.rank}`); $('pfb').style.width = l.at / l.of * 100 + '%';
  paintName();
  const live = d && (done || d.d === TP.yesterday(today)) ? d.run : 0;
  text('dt', done ? `${d.pts} points today.${live > 1 ? ` ${live} days in a row.` : ' Back tomorrow.'}` : live ? `Keep your ${live}-day run going.` : 'Ten questions, the same for everyone.');
  html($('dg'), Array.from({ length: 10 }, (_, i) => `<i style="--i:${i}" class="${done ? d.grid[i] === 15 ? 'a' : d.grid[i] === 10 ? 'b' : '' : ''}"></i>`).join(''));
  $('day').classList.toggle('todo', !done);
  text('daily', done ? 'Share result' : 'Play today');
  const x = TP.view(t, r);
  html($('bdg'), TP.BADGES.map((b, i) => { const on = have.includes(b.id), p = b.p(x); return `<div class="bd ${on ? 'on' : ''}" style="--c:${COLORS[i]}"><span>${icon(b.i)}</span><b>${b.n}</b>${b.t}${!on && p[1] > 1 ? ` (${Math.min(p[0], p[1])}/${p[1]})` : ''}</div>`; }).join(''));
  const seenQ = ks.reduce((a, k) => a + Number(r[k][1]), 0), gotQ = ks.reduce((a, k) => a + Number(r[k][0]), 0);
  html($('sts'), [['Games', t.games], ['Correct', t.right], ['Accuracy', seenQ ? Math.round(gotQ / seenQ * 100) + '%' : '0%'], ['Powers', t.pow], ['Wins', t.wins], ['Best streak', t.run]].map(x => `<div><b>${x[1]}</b>${x[0]}</div>`).join(''));
  html($('rec'), ks.length ? ks.map(k => `<div class="rec"><span>${CATS[k]}</span><span>${Number(r[k][0])} of ${Number(r[k][1])}</span><span class="bar"><i style="width:${r[k][0] / r[k][1] * 100}%;background:var(--${k})"></i></span></div>`).join('') : `<p style="margin-top:12px;color:var(--soft)">Finish a game to see where you’re strongest. There are ${QS.length || 'hundreds of'} questions in ${Object.keys(CATS).length} categories.</p>`);
};
$('daily').onclick = guard(async () => { await loaded; if (!QS.length) return; const d = LS('daily'); if (d && d.d === TP.dateKey()) return shareDaily(); dailyGame(); loop(); });
$('host').onclick = () => named(guard(hostGame));
$('solo').onclick = guard(async () => { await loaded; if (!QS.length) return; soloGame(); loop(); });
$('joinf').onsubmit = e => { e.preventDefault(); if ($('code').value.trim().length < 4) return guard(joinGame)($('code').value); named(() => guard(joinGame)($('code').value)); };

/* ---------- profile ---------- */
/* Friends need to know who's who, so the first shared game asks for a name. Closing the sheet plays without one. */
let then = null;
const named = f => LS('name') ? f() : openProfile(f);
const openProfile = f => { then = f || null; $('pfd').classList.toggle('ask', !!f); text('pfh', f ? 'What’s your name?' : 'Your profile'); $('name').value = LS('name') || ''; $('pfd').showModal(); if (f) $('name').focus(); else $('pfx').focus(); };
$('prof').onclick = () => openProfile();
$('pfx').onclick = () => $('pfd').close();
$('pfd').onclick = e => { if (e.target === $('pfd')) { then = null; $('pfd').close(); } };
$('pfin').onsubmit = e => { e.preventDefault(); $('pfd').close(); };
$('pfd').onclose = () => { LS('name', $('name').value.trim()); paintName(); TAcc.touch(); const f = then; then = null; if (f) f(); };
$('acct').addEventListener('click', () => { then = null; $('pfd').close(); });
/* ---------- car mode ---------- */
let wake = null;
const lock = async on => { try { if (on) wake = await navigator.wakeLock?.request('screen'); else { await wake?.release(); wake = null; } } catch {} };
const CO = { d: OPT.d, c: OPT.c, n: [[10, '10'], [20, '20'], [500, 'Until we stop']], r: [[.88, 'Slow'], [1, 'Normal'], [1.15, 'Fast']], mult: OPT.mult };
const cs = { c: Object.keys(CATS), d: [1, 2], n: 20, r: 1, mult: 0, mic: 1, voice: '', who: '', ...LS('car') };
if (!cs.rv) { cs.rv = 1; cs.voice = ''; } // Everyone starts on the recorded voice once.
const paintCar = () => {
  for (const k in CO) html($('c-' + k), CO[k].map(([v, l], i) => `<button data-i="${i}" ${k === 'c' ? `style="--c:var(--${v})"` : ''} aria-pressed="${Array.isArray(cs[k]) ? cs[k].includes(v) : cs[k] === v}">${l}</button>`).join(''));
  text('cmut', cs.mult ? PAYS[cs.mult] : 'Clues are worth 15, 10, then 5.');
  $('cmic').setAttribute('aria-pressed', !!cs.mic && TCar.canHear()); $('cmic').disabled = !TCar.canHear();
  text('cmic', cs.mic && TCar.canHear() ? 'On' : 'Off');
  text('cmt', !TCar.canHear() ? 'This browser can’t listen, so a passenger taps “Got it” instead.' : cs.mic ? 'Say your answer after each clue. Your phone listens for it by itself, and nothing is recorded or sent anywhere. Setting this up takes about 15 MB the first time.' : 'The game reads and waits. A passenger taps “Got it.”');
  const vs = TCar.voices().slice(0, 8).map(v => [v.name, TCar.label(v)]), all = [...Object.entries(TCar.REC), ...vs], now = all.some(v => v[0] === cs.voice) ? cs.voice : all[0][0];
  html($('cvo'), all.map(([v, l]) => `<button data-v="${esc(v)}" aria-pressed="${v === now}">${esc(l)}</button>`).join(''));
  text('cvt', now in TCar.REC ? 'Michael is recorded, so he sounds the most natural. Tap a voice to hear it.' : 'This is one of your phone’s own voices. Tap a voice to hear it.');
};
const saveCar = () => { LS('car', cs); paintCar(); };
for (const k in CO) $('c-' + k).onclick = e => { const i = e.target.dataset?.i; if (i === undefined) return; const v = CO[k][i][0]; if (Array.isArray(cs[k])) { const n = cs[k].includes(v) ? cs[k].filter(x => x !== v) : cs[k].concat(v); if (n.length) cs[k] = n; } else cs[k] = v; saveCar(); FX.pop($('c-' + k).children[i], .8, 600); };
$('cmic').onclick = () => { cs.mic = cs.mic ? 0 : 1; saveCar(); };
$('cvo').onclick = e => { const b = e.target.closest('button'); if (!b) return; cs.voice = b.dataset.v; saveCar(); TCar.hush(); if (cs.voice in TCar.REC) TCar.unlock(); TCar.speak('Fifteen points on the line. Ready?', { voice: cs.voice, rate: cs.r }); };
$('cwho').value = cs.who; $('cwho').onchange = () => { cs.who = $('cwho').value; LS('car', cs); };
if (TCar.canTalk()) speechSynthesis.addEventListener?.('voiceschanged', () => { if (!$('carset').hidden) paintCar(); });
$('drive').onclick = () => { paintCar(); show('carset'); TCar.ready(); if (cs.mic && TCar.canHear()) TCar.wake().catch(() => {}); };

const view = {};
const drawCar = p => {
  Object.assign(view, p); const v = view, q = v.q;
  if (p.mode === 'talk') v.left = 1;
  $('car').dataset.m = v.mode; if (q) $('cq').style.setProperty('--c', `var(--${q.c})`);
  html($('cps'), (v.players || []).map((x, i) => `<span class="sc ${v.who === x && v.players.length > 1 ? 'me' : ''}"><span class="av" style="background:${COLORS[i % 8]}">${esc(x.n[0].toUpperCase())}</span><span>${esc(x.n)}</span><b>${x.s}</b></span>`).join(''));
  html($('cst'), TCar.PTS.map(n => q ? TU.worth(n, q.d, cs.mult) : n).map((n, i) => `<i class="${i === v.stage ? 'on' : i < v.stage ? 'by' : ''}">${n}</i>`).join(''));
  text('ccat', q ? q.r || CATS[q.c] : 'Car mode'); text('cno', car && car.i >= 0 ? car.deck.length > 400 ? `Question ${car.i + 1}` : `${car.i + 1} of ${car.deck.length}` : '');
  const fin = v.mode === 'yes' || v.mode === 'no';
  const big0 = $('cbig').textContent;
  text('cbig', fin ? v.answer : v.mode === 'listen' ? 'Say it' : v.mode === 'think' ? 'Any guesses?' : v.mode === 'paused' ? 'Paused' : v.who && !v.team && q ? v.who.n : 'Listen');
  if ($('cbig').textContent !== big0) FX.pop($('cbig'), .5, 750);
  if (p.mode === 'yes') { const m = FX.mid($('cring')); FX.burst(m[0], m[1], 50, undefined, 820); FX.shock(m[0], m[1], 220, '#17171a', 3); } if (p.mode === 'no') FX.shake($('cq'), 10); if (p.stage === 0) FX.go($('cq'), [{ transform: 'translateX(110%)' }, { transform: 'none' }], 520, 'cubic-bezier(.2,.8,.2,1)');
  text('csub', v.mode === 'yes' ? `+${v.pts}` : v.mode === 'no' ? 'Nobody got it' : v.mode === 'paused' ? 'Tap Resume or say “resume.”' : v.mode === 'listen' ? `For ${TU.worth(TCar.PTS[v.stage], q.d, cs.mult)} points` : '');
  text('ctx', (v.text || []).join(' '));
  $('cring').style.setProperty('--f', v.mode === 'listen' ? v.left : 1);
  text('cpa', v.mode === 'paused' ? 'Resume' : 'Pause'); $('cgo').disabled = fin || v.mode === 'paused' || !q; $('csk').disabled = $('cre').disabled = $('cgo').disabled;
};
$('cgo').onclick = () => car?.press('got'); $('csk').onclick = () => car?.press('skip'); $('cre').onclick = () => car?.press('repeat'); $('cpa').onclick = () => car?.press(view.mode === 'paused' ? 'resume' : 'pause');
addEventListener('visibilitychange', () => { if (!car?.live) return; if (document.hidden) { if (view.mode !== 'paused') car.press('pause'); } else lock(true); });

const startCar = guard(async () => {
  await loaded; if (!QS.length) return;
  if (!TCar.canTalk() && !window.Audio) return note('This browser can’t read aloud. Open the page in Chrome or Safari.', 9000);
  cs.who = $('cwho').value; LS('car', cs);
  TCar.hush(); if (TCar.canTalk()) speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); TCar.unlock(); lock(true);
  let mic = cs.mic && TCar.canHear();
  if (mic) {
    note('Allow the microphone so you can answer by voice.', 0); mic = await TCar.prime();
    if (!mic) note('No microphone, so a passenger can tap “Got it.”', 9000);
    else { note('Getting ready to listen…', 0); mic = await Promise.race([TCar.wake().then(() => true, () => false), new Promise(r => setTimeout(r, 45000, false))]); note(mic ? '' : 'Couldn’t set up voice answers, so a passenger can tap “Got it.”', 9000); }
  }
  const names = [...new Set(cs.who.split(/[,\n]| and /).map(x => x.trim().slice(0, 14)).filter(Boolean))].slice(0, 8);
  const ps = (names.length > 1 ? names : [names[0] || 'Your car']).map(n => ({ n, s: 0 }));
  for (const k in view) delete view[k]; view.players = ps;
  show('car');
  car = new TCar.Car({ qs: QS, deck: TU.makeDeck(QS, { c: cs.c, d: cs.d, n: cs.n }, worn([])), players: ps, mic, voice: cs.voice === '' || cs.voice in TCar.REC || TCar.voices().some(v => v.name === cs.voice) ? cs.voice : '', rate: cs.r, mult: cs.mult, cats: CATS, show: drawCar,
    asked: q => markSeen(q.id),
    lost: () => note('The microphone stopped working, so a passenger can tap “Got it.”', 9000),
    done: (q, pts, first) => { const rec = LS('rec') || {}, x = rec[q.c] = rec[q.c] || [0, 0], t = totals(); x[1]++; if (pts) { x[0]++; t.right++; t.xp += pts + 5; if (first) t.pow++; if (q.d === 3) t.hard++; } LS('rec', rec); LS('tot', t); TAcc.touch(); },
    finish: () => { lock(false); const c = car, top = ps.slice().sort((a, b) => b.s - a.s); Object.assign(view, { mode: 'end' }); $('car').dataset.m = 'end'; text('cbig', ps.length > 1 ? top[0].s === top[1].s ? 'It’s a tie' : `${top[0].n} wins` : `${ps[0].s} points`); text('csub', `${c.right} of ${c.deck.length} right`); text('ctx', ''); confetti(); } });
  drawCar({ mode: 'talk', stage: -1, team: ps.length < 2 });
  car.run();
});
$('cstart').onclick = startCar; $('cmore').onclick = startCar;

$('name').value = LS('name') || '';
paintSnd(); paintHome();
TAcc.on(() => { paintHome(); if (!TAcc.guest() && $('gsv')) $('gsv').remove(); if (net) set({ lv: TP.level(totals().xp).n }); });
const loaded = fetch('questions.json').then(r => r.json()).then(q => { QS = q; TU.setBank(q); paintHome(); }).catch(() => note('The questions didn’t load. Refresh the page to try again.', 0));
const bootGame = guard(async () => {
  await loaded;
  const m = location.hash.match(/^#game-([A-Z]{4})$/i); if (!m) return;
  $('code').value = m[1].toUpperCase();
  if (SS('room') === m[1].toUpperCase()) return joinGame(m[1], true);
  $('joinf').classList.add('hot');
  note('You’re invited to game ' + m[1].toUpperCase() + '. Tap Join to play.', 0);
});
bootGame();
FX.boot(loaded);
setInterval(loop, 80);
addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });
}
