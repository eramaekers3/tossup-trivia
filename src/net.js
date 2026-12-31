/* Live rooms over Supabase Realtime broadcast. Rooms themselves store nothing:
   each player re-sends one small state object, and a room vanishes when everyone leaves. */
{
const URL_ = 'https://yhpizlaizykhecgrldez.supabase.co', KEY = 'sb_publishable_ufiKvtIR3MfdK-mBbeddcQ_2vaAxJI6';
let client;
window.TossupNet = {
  open(code) {
    client = client || supabase.createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const peer = Math.random().toString(36).slice(2, 12), others = {}, gone = new Set();
    let mine = {}, up = false, last = 0, timer = 0, closed = false;
    const ch = client.channel('tossup-' + code, { config: { broadcast: { self: false, ack: false } } });
    const raw = (event, payload) => { if (up && !closed) ch.send({ type: 'broadcast', event, payload }); };
    const push = () => { clearTimeout(timer); timer = 0; last = Date.now(); raw('p', { peer, p: mine }); };
    const soon = gap => { if (gap === 0) return push(); const wait = Math.max(0, last + gap - Date.now()); if (!timer) timer = setTimeout(push, wait); };
    const obj = x => x && typeof x === 'object' && !Array.isArray(x);
    ch.on('broadcast', { event: 'p' }, ({ payload: m }) => {
      if (!obj(m) || !/^[a-z0-9]{4,12}$/.test(m.peer) || m.peer === peer || !obj(m.p)) return;
      if (!others[m.peer] && Object.keys(others).length >= 40) return;
      others[m.peer] = { p: m.p, t: Date.now() }; gone.delete(m.peer);
    });
    /* A newcomer says hi: the host answers at once, everyone else spreads out over a few seconds. */
    ch.on('broadcast', { event: 'hi' }, () => setTimeout(push, mine.g ? 0 : 400 + Math.random() * 3000));
    ch.on('broadcast', { event: 'bye' }, ({ payload: m }) => { if (m && others[m.peer]) { delete others[m.peer]; gone.add(m.peer); } });
    /* Clock check with the host: ask what time it is there, and halve the round trip. The quickest reply is the most exact. */
    let clk = '', best = [], tick = 0;
    const ask = () => { if (clk) raw('t', { to: clk, me: peer, c: Date.now() }); };
    ch.on('broadcast', { event: 't' }, ({ payload: m }) => { if (m && m.to === peer) raw('u', { to: m.me, from: peer, c: m.c, h: Date.now() }); });
    ch.on('broadcast', { event: 'u' }, ({ payload: m }) => {
      if (!m || m.to !== peer || m.from !== clk || !(m.c > 0) || !(m.h > 0)) return;
      const now = Date.now(), rtt = now - m.c; if (rtt < 0 || rtt > 5000) return;
      best.push({ rtt, off: now - rtt / 2 - m.h }); if (best.length > 8) best.shift();
    });
    const beat = setInterval(() => { if (clk && (best.length < 5 || ++tick % 20 === 0)) ask(); if (Date.now() - last > 7500) push(); for (const k in others) if (Date.now() - others[k].t > 26000) delete others[k]; }, 1000);
    const bye = () => raw('bye', { peer });
    addEventListener('pagehide', bye);
    addEventListener('pageshow', e => { if (e.persisted && !closed) push(); });
    const room = {
      set(patch) { for (const k in patch) if (patch[k] === null) delete mine[k]; else mine[k] = patch[k]; const typing = patch.a && !patch.a.f && !('b' in patch); soon(typing ? 700 : 0); },
      peers: () => [{ peer, mine: true, p: mine }, ...Object.entries(others).map(([k, v]) => ({ peer: k, mine: false, p: v.p }))],
      left: id => gone.has(id),
      sync(id) { if (id !== clk) { clk = id; best = []; ask(); setTimeout(ask, 250); setTimeout(ask, 550); } },
      /* off: how far this clock runs ahead of the host's. lag: a normal round trip. */
      clock() { if (!best.length) return null; const s = best.slice().sort((a, b) => a.rtt - b.rtt); return { off: s[0].off, lag: s[s.length >> 1].rtt }; },
      leave() { bye(); closed = true; clearInterval(beat); clearTimeout(timer); removeEventListener('pagehide', bye); setTimeout(() => client.removeChannel(ch), 300); }
    };
    return new Promise((ok, no) => {
      const t = setTimeout(() => { room.leave(); no(new Error('timeout')); }, 12000);
      ch.subscribe(s => { up = s === 'SUBSCRIBED'; if (up) { clearTimeout(t); raw('hi', {}); push(); ok(room); } });
    });
  }
};
}
