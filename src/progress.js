/* Tossup progress: XP, levels, badges and the daily challenge. Kept on this phone, and in the player’s account if they have one. */
(root => {
const CATS = ['lit', 'his', 'sci', 'art', 'geo', 'myt', 'soc', 'pop'];
const RANKS = [[1, 'Rookie'], [3, 'Contender'], [5, 'Scholar'], [8, 'Captain'], [12, 'Champion'], [16, 'Grand master'], [20, 'Legend']];
const need = l => 50 * l * (l - 1);
const level = xp => { const n = Math.floor((1 + Math.sqrt(1 + xp / 12.5)) / 2); return { n, rank: RANKS.filter(r => r[0] <= n).pop()[1], at: xp - need(n), of: need(n + 1) - need(n) }; };

const I = { bolt: 'M13 2 5 13h5l-1 9 8-12h-5z', flame: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 1-3 0-6 2-10z', shield: 'M12 2l8 3v6c0 5-3 9-8 11-5-2-8-6-8-11V5z', cup: 'M7 3h10v2h3c0 4-1 6-4 7-1 1-2 2-3 2v3h4v3H7v-3h4v-3c-1 0-2-1-3-2-3-1-4-3-4-7h3z', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', star: 'M12 2l3 7 7 .6-5.300 4.700L18.300 22 12 18l-6.300 4 1.600-7.700L2 9.600 9 9z', day: 'M7 2h2v2h6V2h2v2h3v17H4V4h3zM6 10v9h12v-9z', ton: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.500 14.500-4-4 1.500-1.500 2.500 2.500 5.500-5.500 1.500 1.500z' };
const BADGES = [
  { id: 'power', n: 'First power', t: 'Answer during the bold clues', i: I.bolt, ok: x => x.tot.pow >= 1, p: x => [x.tot.pow, 1] },
  { id: 'streak', n: 'On fire', t: 'Get 3 right in a row', i: I.flame, ok: x => x.tot.run >= 3, p: x => [x.tot.run, 3] },
  { id: 'clean', n: 'Clean sheet', t: '5 right and no negs in one game', i: I.shield, ok: x => x.tot.clean >= 1, p: x => [x.tot.clean, 1] },
  { id: 'win', n: 'Winner', t: 'Finish first', i: I.cup, ok: x => x.tot.wins >= 1, p: x => [x.tot.wins, 1] },
  { id: 'all', n: 'Well rounded', t: 'Get one right in every category', i: I.grid, ok: x => x.cats >= 8, p: x => [x.cats, 8] },
  { id: 'hard', n: 'Hard hitter', t: 'Get 10 hard questions right', i: I.star, ok: x => x.tot.hard >= 10, p: x => [x.tot.hard, 10] },
  { id: 'daily', n: 'Regular', t: 'Play the daily 3 days running', i: I.day, ok: x => x.tot.days >= 3, p: x => [x.tot.days, 3] },
  { id: 'ton', n: 'Century', t: 'Get 100 questions right', i: I.ton, ok: x => x.tot.right >= 100, p: x => [x.tot.right, 100] }
];
const blank = () => ({ xp: 0, right: 0, pow: 0, run: 0, clean: 0, wins: 0, hard: 0, days: 0, games: 0 });
const view = (tot, rec) => ({ tot, cats: CATS.filter(c => rec[c] && rec[c][0] > 0).length });
const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const yesterday = k => { const [y, m, d] = k.split('-').map(Number); return dateKey(new Date(y, m - 1, d - 1)); };

/* Adds one finished game. Returns the new records and what to celebrate. */
const finish = ({ g, pid, qs, tot, rec, badges, daily }) => {
  tot = { ...blank(), ...tot }; rec = JSON.parse(JSON.stringify(rec || {})); badges = (badges || []).slice();
  const me = g.sc[pid], ids = Object.keys(g.sc), before = level(tot.xp);
  let right = 0, hard = 0;
  g.deck.forEach((d, i) => { const q = qs[d], x = rec[q.c] = rec[q.c] || [0, 0]; x[1]++; if (g.hist[i] && g.hist[i][0] === pid) { x[0]++; right++; if (q.d === 3) hard++; } });
  const team = t => ids.filter(i => g.sc[i].t === t).reduce((a, i) => a + g.sc[i].s, 0);
  const won = ids.length > 1 && me.s > 0 && (g.set.team ? team(me.t) > team(1 - me.t) : ids.every(i => i === pid || g.sc[i].s < me.s));
  const lines = [['Points', Math.max(0, me.s)], ['Correct answers', right * 5]];
  if (won) lines.push(['Win', 25]);
  if (g.daily && (!daily || daily.d !== g.daily)) {
    lines.push(['Daily challenge', 30]);
    daily = { d: g.daily, pts: me.s, grid: g.deck.map((_, i) => g.hist[i] ? g.hist[i][1] : 0), run: daily && daily.d === yesterday(g.daily) ? daily.run + 1 : 1 };
    tot.days = Math.max(tot.days, daily.run);
  }
  const gain = lines.reduce((a, l) => a + l[1], 0);
  tot.xp += gain; tot.right += right; tot.hard += hard; tot.pow += me.c[0]; tot.games++; tot.run = Math.max(tot.run, me.m || 0);
  if (won) tot.wins++; if (right >= 5 && !me.c[2]) tot.clean++;
  const x = view(tot, rec), fresh = BADGES.filter(b => !badges.includes(b.id) && b.ok(x));
  fresh.forEach(b => badges.push(b.id));
  return { tot, rec, badges, daily, won, gain, lines, fresh, before, after: level(tot.xp) };
};
root.TP = { level, BADGES, blank, view, dateKey, yesterday, finish };
})(typeof window === 'undefined' ? globalThis : window);
