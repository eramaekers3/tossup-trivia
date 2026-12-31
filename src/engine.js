/* Tossup game engine: answer judging, the host's state machine and bots. No DOM in here. */
(root => {
const END_MS = 7000, ANS_MS = 14000, REVEAL_MS = 10000, MAX_PLAYERS = 20;

const parts = q => { const [a, b] = q.q.split(' * '); const p = a.split(' '), r = b.split(' '); return { words: p.concat(r), power: p.length }; };

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ')
  .trim().replace(/^(the|a|an) /, '').trim();

const lev = (a, b) => {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i), pp = null;
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1]));
      if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], pp[j - 2] + 1);
    }
    pp = prev; prev = cur;
  }
  return prev[b.length];
};

const accepted = q => {
  const m = q.a.match(/_(.+?)_/), out = [q.a.replace(/_/g, '')];
  if (m) out.push(m[1]);
  return [...new Set(out.concat(q.x).map(norm))];
};

/* Real answers that sit one typo away from another one. */
const NEAR = ['manet', 'iran', 'iraq', 'mitosis', 'slovakia', 'slovenia', 'austria', 'australia', 'niger', 'nigeria', 'gambia', 'zambia', 'iliad', 'aeneid', 'charles i', 'henry vii', 'henry viii', 'james i', 'mary i', 'elizabeth ii', 'napoleon iii', 'plutonium', 'neptunium', 'george', 'hume', 'marx', 'wells', 'pluto', 'plato', 'silicon', 'silicone', 'mauritania', 'mauritius', 'dominica', 'proton', 'photon', 'mars', 'troposphere', 'mahabharata', 'hagia sophia'];
let known = null;
const setBank = qs => { known = new Set(NEAR); qs.forEach(q => accepted(q).forEach(k => known.add(k))); };

const judge = (q, text) => {
  const g = norm(text);
  if (!g) return false;
  const ok = accepted(q);
  if (ok.includes(g)) return true;
  const squash = s => s.replace(/ /g, '');
  if (ok.some(k => squash(k) === squash(g))) return true;
  if (known && known.has(g)) return false;
  return ok.some(k => {
    const n = k.length;
    if (/\d/.test(k) || k[0] !== g[0]) return false;
    const max = n <= 4 ? 0 : n <= 8 ? 1 : n <= 13 ? 2 : 3;
    return Math.abs(n - g.length) <= max && lev(k, g) <= max;
  });
};

/* Speech comes back with filler words, several guesses at once and odd spellings. */
const FILL = /^(is it|it is|its|is that|what is|who is|what are|whats|whos|um|uh|oh|i think|i think its|maybe|the answer is|answer is|that is|thats|like|i know|probably)\s+(the |a |an )?/;
const sound = s => { const t = s.replace(/ /g, '').replace(/ph/g, 'f').replace(/[cqk]+h?/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/[wh]/g, ''); return t[0] + t.slice(1).replace(/[aeiouy]/g, '').replace(/(.)\1+/g, '$1'); };

const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pool = (qs, set) => qs.filter(q => set.c.includes(q.c) && set.d.includes(q.d));

/* Every category has a usual kind of answer: countries in geography, authors and titles in literature, people in history.
   Those are marked `s` in questions.json and get about one place in four. The rest take turns by named round. */
const USUAL = 4;
const blend = (ids, qs, mix, off) => {
  const by = {}, other = [], usual = ids.filter(i => qs[i].s), out = [];
  ids.forEach(i => { if (!qs[i].s) (by[qs[i].r || ''] = by[qs[i].r || ''] || []).push(i); });
  while (Object.keys(by).length) for (const r of mix(Object.keys(by))) { other.push(by[r].shift()); if (!by[r].length) delete by[r]; }
  for (let n = off; usual.length || other.length; n++) { const l = n % USUAL ? other : usual; out.push((l.length ? l : l === usual ? other : usual).shift()); }
  return out;
};
/* The freshest questions first, blended within each level of freshness. */
const byFresh = (ids, qs, w) => {
  const level = new Map(); ids.forEach(i => { const k = Math.floor(w.get(i) || 0); level.set(k, (level.get(k) || []).concat(i)); });
  return [...level.keys()].sort((a, b) => a - b).flatMap(k => blend(level.get(k), qs, shuffle, Math.random() * USUAL | 0));
};

/* Spreads categories evenly. `worn` maps a question id to how familiar it is to the people playing; the freshest come first. */
const makeDeck = (qs, set, worn) => {
  const by = {}, w = worn || new Map();
  shuffle(pool(qs, set)).sort((a, b) => (w.get(a.id) || 0) - (w.get(b.id) || 0)).forEach(q => (by[q.c] = by[q.c] || []).push(q.id));
  for (const c in by) by[c] = byFresh(by[c], qs, w);
  const deck = [], said = new Set(); let cats = shuffle(Object.keys(by));
  while (deck.length < set.n && cats.length) {
    /* A category that has run out of fresh questions waits while others still have some. */
    const f = c => w.get(by[c][0]) || 0, low = Math.floor(Math.min(...cats.map(f)));
    for (const c of cats) if (deck.length < set.n && by[c].length && Math.floor(f(c)) <= low) {
      const id = by[c].shift(), a = norm(qs[id].a);
      if (said.has(a) && by[c].length && set.n <= 100) continue;   // the same answer won't come up twice in one game
      said.add(a); deck.push(id);
    }
    cats = shuffle(cats.filter(c => by[c].length));
  }
  return deck;
};

/* The same ten questions for everyone on a given date, easy to hard, eight categories. It walks through a fixed
   shuffled list, so the daily doesn't repeat itself for months. */
const dailyDeck = (qs, date) => {
  let h = 20261228; const rnd = () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const mix = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const cats = mix([...new Set(qs.map(q => q.c))].sort()), [y, m, d] = date.split('-').map(Number), day = Math.round(Date.UTC(y, m - 1, d) / 864e5);
  const list = lv => { const by = cats.map((c, n) => { const ids = mix(qs.filter(q => q.c === c && q.d === lv).map(q => q.id)); return blend(ids, qs, mix, n).slice(0, Math.ceil(ids.filter(i => !qs[i].s).length * USUAL / (USUAL - 1))); }), out = []; for (let i = 0; i < Math.max(...by.map(b => b.length)); i++) by.forEach(b => b[i] !== undefined && out.push(b[i])); return out; };
  const take = (lv, n, shift) => { const l = list(lv); return Array.from({ length: n }, (_, i) => l[(day * n + shift + i) % l.length]); };
  return take(1, 4, 0).concat(take(2, 4, 4), take(3, 2, 0));
};

const newGame = () => ({ ep: 1, gid: Math.random().toString(36).slice(2, 7), ph: 'lobby',
  set: { c: ['lit', 'his', 'sci', 'art', 'geo', 'myt', 'soc', 'pop'], d: [1, 2], n: 10, ms: 330, team: 0, mult: 0 },
  deck: [], qi: 0, t0: 0, w0: 0, who: null, out: [], log: [], sc: {}, hist: [], hold: 0, now: 0 });

const BOTS = ['Dewey', 'Margin Al', 'Ency Clopedia', 'Footnote Fred', 'Ibid', 'Prof. Quill'];

class Host {
  constructor(g, qs, me) { this.g = g; this.me = me; this.qs = qs; this.plan = {}; }
  key() { return this.g.gid + ':' + this.g.qi; }
  q() { return this.qs[this.g.deck[this.g.qi]]; }
  pos(now) { const g = this.g, N = parts(this.q()).words.length; return Math.max(0, Math.min(N, g.w0 + Math.floor(Math.max(0, now - g.t0) / g.set.ms))); }

  addBot() {
    const sc = this.g.sc, used = Object.values(sc).map(p => p.n);
    if (Object.keys(sc).length >= MAX_PLAYERS) return;
    const n = BOTS.find(b => !used.includes(b)); if (!n) return;
    sc['b' + Math.random().toString(36).slice(2, 5)] = { n, s: 0, t: this.smallTeam(), b: 1, on: 1, c: [0, 0, 0] };
  }
  dropBot() { const sc = this.g.sc, id = Object.keys(sc).reverse().find(k => sc[k].b); if (id) delete sc[id]; }
  smallTeam() { const t = [0, 0]; Object.values(this.g.sc).forEach(p => t[p.t]++); return t[0] <= t[1] ? 0 : 1; }

  start(now, worn, deck) {
    const g = this.g;
    g.deck = deck || makeDeck(this.qs, g.set, worn);
    if (!g.deck.length) return false;
    g.gid = Math.random().toString(36).slice(2, 7); g.hist = []; g.qi = -1; g.hold = 0;
    for (const p of Object.values(g.sc)) { p.s = 0; p.c = [0, 0, 0]; p.k = 0; p.m = 0; }
    this.next(now, 1800);
    return true;
  }
  next(now, lead = 900) {
    const g = this.g;
    if (g.qi + 1 >= g.deck.length) { g.ph = 'end'; g.t0 = now; return; }
    Object.assign(g, { qi: g.qi + 1, ph: 'read', t0: now + lead, w0: 0, who: null, out: [], log: [], hold: 0 });
    this.plan = {};
  }
  toLobby() { Object.assign(this.g, { ph: 'lobby', deck: [], qi: 0, log: [], out: [], who: null, hist: [] }); }

  /* After taking over from another device: replay the current step on this clock. */
  resume(now) { const g = this.g; if (g.ph === 'buzz') { g.ph = 'read'; g.who = null; } g.t0 = now + 800; this.plan = {}; }

  botPlan(id) {
    if (this.plan[id]) return this.plan[id];
    const q = this.q(), { words } = parts(q), N = words.length, know = Math.random() < [0, .72, .5, .32][q.d];
    const w = know ? Math.round(N * (.42 + Math.random() * .62)) : Math.random() < .16 ? Math.round(N * (.5 + Math.random() * .4)) : 1e9;
    const same = this.qs.filter(x => (q.r ? x.r === q.r : x.c === q.c && !x.r && x.s === q.s) && x.id !== q.id);
    return this.plan[id] = { w, wait: 1300 + Math.random() * 1800, lag: Math.random() * 1500,
      t: (know ? q.a : same[Math.random() * same.length | 0].a).replace(/_/g, '') };
  }

  sync(players) {
    const g = this.g, here = new Set();
    for (const { id, p } of players) {
      if (here.has(id)) continue;
      here.add(id);
      let s = g.sc[id];
      if (!s) {
        if (Object.keys(g.sc).length >= MAX_PLAYERS) continue;
        s = g.sc[id] = { n: '', s: 0, t: this.smallTeam(), on: 1, c: [0, 0, 0] };
      }
      s.n = String(p.nm || 'Player').slice(0, 14);
      s.l = Math.max(1, Math.min(99, Number(p.lv) | 0));
      if (p.tm === 0 || p.tm === 1) s.t = p.tm;
    }
    for (const id in g.sc) {
      const s = g.sc[id];
      s.on = s.b || here.has(id) ? 1 : 0;
      if (!s.on && g.ph === 'lobby') delete g.sc[id];
    }
  }
  isOut(id) { const g = this.g; return g.out.some(o => o === id || (g.set.team && g.sc[o] && g.sc[id] && g.sc[o].t === g.sc[id].t)); }

  tick(players, now) {
    const g = this.g;
    this.sync(players);
    if (g.ph === 'lobby' || g.ph === 'end') return;
    const q = this.q(), { words, power } = parts(q), N = words.length, key = this.key();
    const byId = Object.fromEntries(players.map(x => [x.id, x.p]));

    if (g.ph === 'read') {
      const pos = this.pos(now), done = g.t0 + (N - g.w0) * g.set.ms;
      const live = Object.keys(g.sc).filter(id => g.sc[id].on && !this.isOut(id));
      if (!live.length) return this.reveal(now);
      const bz = [];
      if (now >= g.t0) for (const id of live) {
        if (g.sc[id].b) { const pl = this.botPlan(id); if (pos >= pl.w || (pl.w <= N * 1.1 && now > done + pl.lag)) bz.push([id, Math.min(now, Math.max(g.t0, g.t0 + (pl.w - g.w0) * g.set.ms))]); }
        else {
          const b = byId[id] && byId[id].b; if (!b || b.q !== key) continue;
          const at = Number(b.at) || now; if (at < g.t0 - 50) continue;   // left over from before the last wrong answer
          bz.push([id, Math.min(now, Math.max(now - 2500, at))]);
        }
      }
      if (bz.length) {
        /* `at` is when each finger landed, on the host's clock. Before naming a winner, wait long enough for an earlier press
           on the slowest connection to get here. */
        bz.sort((a, b) => a[1] - b[1] || Math.random() - .5);
        const slow = live.filter(id => !g.sc[id].b && id !== this.me).map(id => { const r = byId[id] && byId[id].r; return r > 0 ? r / 2 + 130 : 350; });
        const [who, at] = bz[0];
        if (now >= at + Math.min(800, Math.max(0, ...slow))) Object.assign(g, { ph: 'buzz', who, at, w0: this.pos(at), t0: now, race: bz.slice(1, 4).map(x => [x[0], Math.round(x[1] - at)]) });
      } else if (now > done + END_MS) this.reveal(now);
    } else if (g.ph === 'buzz') {
      const id = g.who, s = g.sc[id];
      if (s && s.b) { const pl = this.botPlan(id); if (now - g.t0 > pl.wait) this.rule(pl.t, now, N, power); return; }
      const a = byId[id] && byId[id].a, mine = a && a.q === key ? a : null;
      if (mine && mine.f) this.rule(mine.t, now, N, power);
      else if (!s || !s.on || now - g.t0 > ANS_MS) this.rule(mine ? mine.t : '', now, N, power);
    } else if (g.ph === 'reveal' && !g.hold && now - g.t0 > REVEAL_MS) this.next(now);
  }

  rule(text, now, N, power) {
    const g = this.g, id = g.who, ok = judge(this.q(), text), early = g.w0 < N;
    const b = g.w0 <= power ? 15 : 10, win = worth(b, this.q().d, g.set.mult), pts = ok ? win : early ? -5 : 0;
    g.log.push({ p: id, a: String(text || '').slice(0, 40), ok: +ok, pts, win, b, miss: early ? -5 : 0 });
    this.score(id, pts, 1, b); this.run(id, ok);
    if (ok) { g.hist[g.qi] = [id, pts]; return this.reveal(now); }
    g.out.push(id);
    Object.assign(g, { ph: 'read', who: null, t0: now + 1100 });
  }
  /* c counts powers, tens and negs, whatever each one was worth. */
  score(id, pts, k, b) {
    const s = this.g.sc[id]; if (!s) return;
    s.s += pts * k;
    const i = pts > 0 ? b === 15 ? 0 : 1 : pts < 0 ? 2 : -1;
    if (i >= 0) s.c[i] += k;
  }
  /* Correct answers in a row: k is the current run, m the best this game. */
  run(id, ok) { const s = this.g.sc[id]; if (s) { s.k = ok ? (s.k || 0) + 1 : 0; s.m = Math.max(s.m || 0, s.k); } }
  reveal(now) { const g = this.g; g.ph = 'reveal'; g.t0 = now; g.who = null; if (!g.hist[g.qi]) g.hist[g.qi] = 0; }
  /* The host can overrule the spelling checker either way. */
  flip(i) {
    const g = this.g, e = g.log[i]; if (!e || g.ph !== 'reveal') return;
    this.score(e.p, e.pts, -1, e.b);
    e.ok = e.ok ? 0 : 1; e.pts = e.ok ? e.win : e.miss;
    this.score(e.p, e.pts, 1, e.b); this.run(e.p, e.ok);
    const w = g.log.find(x => x.ok); g.hist[g.qi] = w ? [w.p, w.pts] : 0;
  }
}

/* Harder questions can pay more: 0 the same for all, 1 adds 5 per level, 2 multiplies by the level. */
const worth = (b, d, m) => m === 1 ? b + (d - 1) * 5 : m === 2 ? b * d : b;

root.TU = { worth, parts, norm, lev, judge, setBank, pool, makeDeck, dailyDeck, newGame, Host, END_MS, ANS_MS, REVEAL_MS, MAX_PLAYERS };
})(typeof window === 'undefined' ? globalThis : window);
