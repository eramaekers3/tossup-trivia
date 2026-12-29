/* Tossup car mode: questions are read aloud and answered by voice, hands-free.
   Each question has three clues worth 15, 10 and 5. After each clue the game listens for a moment.
   Speech in and out both come from the browser; without a microphone it still reads, waits and reveals. */
(root => {
const SR = root.SpeechRecognition || root.webkitSpeechRecognition;
const PTS = [15, 10, 5];
const canTalk = () => 'speechSynthesis' in root;
const canHear = () => !!SR;
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- speaking ---------- */
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|fred|junior|kathy|ralph/i;
const rank = v => (/natural|premium|enhanced|neural|siri/i.test(v.name) ? 0 : /google|samantha|ava|allison|aaron|nicky|zoe|evan/i.test(v.name) ? 1 : 2) + (v.lang.replace('_', '-') === 'en-US' ? 0 : .5);
const voices = () => (canTalk() ? speechSynthesis.getVoices() : []).filter(v => /^en/i.test(v.lang) && !NOVELTY.test(v.name)).sort((a, b) => rank(a) - rank(b));
let keep = null;
const PLACE = { US: 'American', GB: 'British', AU: 'Australian', IE: 'Irish', IN: 'Indian', ZA: 'South African', CA: 'Canadian', NZ: 'New Zealand', SCOTLAND: 'Scottish' };
const label = v => { const p = PLACE[(v.lang.split(/[-_]/)[1] || '').toUpperCase()], n = v.name.replace(/^(Google|Microsoft) /, '').replace(/ (Online|\(|- ).*$/, '').trim(); return p && !/english/i.test(n) ? `${n}, ${p}` : n; };
/* A flat delivery is what makes a reader sound like a machine, so each kind of line gets its own pitch and pace. */
const MOOD = { up: [1.18, 1.06], yes: [1.25, 1.08], no: [.92, .95], end: [1.08, .97] };
const pick = a => a[Math.floor(Math.random() * a.length)];
const phone = (text, o, mood) => new Promise(done => {
  if (!canTalk() || !text) return done();
  const u = keep = new SpeechSynthesisUtterance(text), v = voices().find(x => x.name === o.voice) || voices()[0];
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
  const [pitch, pace] = MOOD[mood] || [1.03, 1]; u.pitch = pitch; u.rate = (o.rate || 1) * pace;
  let over = false; const end = () => { if (!over) { over = true; clearTimeout(t); done(); } };
  const t = setTimeout(end, 5000 + text.split(' ').length * 750 / u.rate);
  u.onend = u.onerror = end; speechSynthesis.speak(u);
});

/* ---------- recorded voice ----------
   Every line is recorded ahead of time (see voice/). Each file holds several clips back to back, and index.json says where
   each one starts. Anything missing, or out of reach in a tunnel, is read by the phone's own voice instead. */
const REC = { michael: 'Michael' };
const isRec = o => !o.voice || o.voice in REC;
let index = null, asking = null, cur = null, turn = 0;
const player = typeof Audio === 'undefined' ? null : new Audio(), files = new Map();
const ready = () => index ? Promise.resolve(index) : asking = asking || fetch('voice/michael/index.json').then(r => r.ok ? r.json() : Promise.reject(r.status)).then(x => index = x).catch(() => asking = null);
const file = f => {
  let p = files.get(f);
  if (!p) { p = fetch('voice/michael/' + f).then(r => r.ok ? r.blob() : Promise.reject(r.status)); files.set(f, p); p.catch(() => files.delete(f)); if (files.size > 14) for (const k of files.keys()) if (k !== 'core.mp3' && k !== 'scores.mp3') { files.delete(k); break; } }
  return p;
};
const within = (p, ms) => Promise.race([p, sleep(ms).then(() => Promise.reject('slow'))]);
/* A line is plain text, or { q, part, t } for a piece of a question. */
const clip = async line => {
  if (!index) return null;
  if (typeof line === 'object') { const at = index.q[line.q]; return at ? (await file(`q/${line.q}.mp3`)).slice(at[line.part], at[line.part + 1], 'audio/mpeg') : null; }
  for (const k of ['core', 'scores']) { const at = index[k][line]; if (at) return (await file(k + '.mp3')).slice(at[0], at[1], 'audio/mpeg'); }
  const n = Object.keys(index.names).find(n => line.startsWith(n) && index.lines.includes(line.slice(n.length)));
  if (!n) return null;
  const i = index.lines.indexOf(line.slice(n.length));
  return !index.names[n] ? null : (await file(`n/${n}.mp3`)).slice(index.names[n][i], index.names[n][i + 1], 'audio/mpeg');
};
const play = (blob, rate) => new Promise((done, fail) => {
  const url = URL.createObjectURL(blob), end = f => () => { if (cur !== stop) return; cur = null; clearTimeout(t); player.onended = player.onerror = null; URL.revokeObjectURL(url); f(); }, stop = () => { player.pause(); end(done)(); };
  cur = stop; const t = setTimeout(() => cur === stop && stop(), blob.size / 4 / rate + 4000);
  player.onended = end(done); player.onerror = end(fail);
  player.src = url; player.defaultPlaybackRate = player.playbackRate = rate; player.play().catch(end(fail));
});
/* Phones only let a page play sound after a tap, so one silent clip is played inside it. */
const unlock = () => { ready().then(x => x && file('core.mp3').catch(() => {})); if (player) { player.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA=='; player.play().catch(() => {}); } };
const fetchAhead = ids => { if (index) for (const id of ids) if (id !== undefined && index.q[id]) file(`q/${id}.mp3`).catch(() => {}); };
const words = line => typeof line === 'object' ? line.t : line;
const speak = async (lines, o, mood) => {
  lines = [].concat(lines); const mine = ++turn;
  if (!isRec(o) || !player) return phone(lines.map(words).join(' '), o, mood);
  await within(ready(), 4000).catch(() => {});
  for (const line of lines) {
    let b = null; try { b = await within(clip(line), 3500); } catch {}
    if (turn !== mine) return;
    try { if (!b) throw 0; await play(b, o.rate || 1); } catch { if (turn === mine) await phone(words(line), { rate: o.rate }, mood); }
    if (turn !== mine) return;
  }
};
const hush = () => { turn++; cur?.(); if (canTalk()) speechSynthesis.cancel(); };

/* ---------- listening ---------- */
const CMD = { skip: 'skip', pass: 'skip', next: 'skip', 'next question': 'skip', 'skip it': 'skip', 'i give up': 'skip', repeat: 'repeat', 'say again': 'repeat', 'repeat that': 'repeat', 'say that again': 'repeat', pause: 'pause', stop: 'pause', 'pause game': 'pause', resume: 'resume', 'keep going': 'resume', continue: 'resume', start: 'resume' };
let rec = null;
const deaf = () => { const r = rec; rec = null; if (r) { r.onresult = r.onend = r.onerror = r.onstart = null; try { r.abort(); } catch {} } };
/* Resolves {ok}, {cmd}, {dead} when the microphone is refused, or {} when time runs out. Wrong guesses don't end the turn. */
const listen = (ms, ok, o) => new Promise(done => {
  let over = false, until = Date.now() + ms, quick = 0, began = 0, timer;
  const end = r => { if (over) return; over = true; clearInterval(timer); deaf(); done(r); };
  const go = () => {
    if (over) return;
    const r = rec = new SR(); r.lang = 'en-US'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 5;
    began = Date.now();
    r.onstart = () => { o.open?.(); };
    r.onresult = e => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i], alts = Array.from(res, a => a.transcript.trim());
        o.heard?.(alts[0]);
        if (ok && ok(alts)) return end({ ok: alts[0] });
        const c = res.isFinal && alts.map(a => CMD[a.toLowerCase().replace(/[^a-z ]/g, '').trim()]).find(Boolean);
        if (c) return end({ cmd: c });
        if (!res.isFinal) until = Math.max(until, Date.now() + 1800);
      }
    };
    r.onerror = e => { if (/not-allowed|service-not-allowed|audio-capture|language/.test(e.error)) end({ dead: e.error }); };
    r.onend = () => { if (over) return; quick = Date.now() - began < 400 ? quick + 1 : 0; if (quick > 4) return end({ dead: 'unavailable' }); setTimeout(go, 120); };
    try { r.start(); } catch { setTimeout(() => { if (rec === r) go(); }, 250); }
  };
  timer = setInterval(() => { o.left?.(Math.max(0, (until - Date.now()) / ms)); if (Date.now() > until) end({}); }, 100);
  go();
});
/* Must run inside the tap that starts the game, so the phone can ask for the microphone. */
const prime = () => new Promise(done => {
  if (!SR) return done(false);
  const r = new SR(), t = setTimeout(() => fin(false), 25000);
  const fin = v => { clearTimeout(t); r.onstart = r.onerror = r.onend = null; try { r.abort(); } catch {} setTimeout(() => done(v), 250); };
  r.onstart = () => fin(true); r.onerror = e => fin(e.error === 'no-speech' || e.error === 'aborted'); r.onend = () => fin(false);
  try { r.start(); } catch { fin(false); }
});

const clues = q => { const [a, b] = q.q.split(' * '), [m, l] = b.split(' For 10 points, '); return [a, m, l[0].toUpperCase() + l.slice(1)]; };
const plain = q => q.a.replace(/_/g, '');

/* ---------- the game ---------- */
class Car {
  constructor(o) { Object.assign(this, o); this.i = -1; this.right = 0; this.pow = 0; this.live = true; this.hook = null; this.log = []; }
  press(cmd) { const h = this.hook; if (h) { this.hook = null; h({ cmd }); } else this.queued = cmd; }
  /* Any command drops the lines still waiting to be said. */
  act(p) { if (this.queued) { const cmd = this.queued; this.queued = null; this.turn = null; hush(); deaf(); return Promise.resolve({ cmd }); } return Promise.race([p, new Promise(r => this.hook = r)]).then(r => { this.hook = null; if (r && r.cmd) { this.turn = null; hush(); deaf(); } return r || {}; }); }
  say(t, mood) { return speak(t, this, mood); }
  quit() { this.live = false; hush(); deaf(); this.press('quit'); }
  async paused() {
    this.show({ mode: 'paused' });
    while (this.live) {
      const r = await this.act(this.mic ? listen(20000, null, {}) : new Promise(() => {}));
      if (r.dead) this.mic = false;
      if (['resume', 'pause', 'quit', 'got'].includes(r.cmd)) return;
    }
  }
  /* How to say a name: recorded if we have it, "Player 2" if we don't. The phone's own voice can say any name. */
  called(p) { return !isRec(this) || !index ? p.n : Object.keys(index.names).find(n => n.toLowerCase() === p.n.toLowerCase()) || `Player ${this.players.indexOf(p) + 1}`; }
  async run() {
    const team = this.players.length < 2;
    this.show({ mode: 'talk', stage: -1 });
    await this.act(this.say(this.mic ? 'Welcome to Tossup. Say your answer after each clue. If you need me, just say repeat, skip, or pause. Here we go!' : 'Welcome to Tossup! Call out your answers after each clue. Here we go!', 'up'));
    for (this.i = 0; this.live && this.i < this.deck.length; this.i++) {
      const q = this.q = this.qs[this.deck[this.i]], parts = clues(q), who = this.players[this.i % this.players.length];
      this.who = who; this.asked(q);
      let won = -1, s = 0, intro = [team ? this.i < 60 ? pick([`Question ${this.i + 1}.`, `Number ${this.i + 1}.`]) : 'Next question.' : `${this.called(who)}, you’re up.`, this.cats[q.c] + '.'];
      fetchAhead(this.deck.slice(this.i, this.i + 3).map(d => this.qs[d].id));
      while (this.live && s < 3 && won < 0) {
        this.show({ mode: 'talk', stage: s, q, text: parts.slice(0, s + 1), who, team });
        let r = await this.act((async () => { const t = this.turn = {}; if (intro) { await this.say(intro, 'up'); await sleep(180); } if (this.live && this.turn === t) return this.say({ q: q.id, part: s, t: parts[s] }, s === 2 ? 'end' : ''); })()); intro = '';
        if (!r.cmd && this.live) {
          this.show({ mode: this.mic ? 'listen' : 'think' });
          const ms = s === 2 ? 7000 : 4500;
          r = await this.act(this.mic ? listen(ms, a => TU.judgeSpoken(q, a), { open: this.ding, heard: t => this.show({ heard: t }), left: f => this.show({ left: f }) }) : sleep(ms));
          if (r.dead) { this.mic = false; this.lost(); }
        }
        if (r.ok || r.cmd === 'got') won = s;
        else if (r.cmd === 'skip') s = 3;
        else if (r.cmd === 'pause') { await this.paused(); }
        else if (r.cmd !== 'repeat') s++;
      }
      if (!this.live) return;
      const pts = won < 0 ? 0 : TU.worth(PTS[won], q.d, this.mult);
      if (pts) { who.s += pts; this.right++; if (won === 0) this.pow++; }
      this.log.push([q, pts, who]); this.done(q, pts, won === 0);
      this.show({ mode: pts ? 'yes' : 'no', q, pts, answer: plain(q), text: parts });
      this.chime(!!pts);
      const t = this.turn = {};
      let r = await this.act(sleep(450).then(() => this.live && this.turn === t && this.say(pts ? [pick(won === 0 ? ['Wow, first clue!', 'Yes! So fast!', 'Nailed it!'] : ['Correct!', 'Yes!', 'That’s it!', 'You got it!']), { q: q.id, part: 3, t: plain(q) + '.' }, `${pts} points.`] : [pick(['Oh, tough one.', 'So close.', 'Not this time.']), 'The answer is…', { q: q.id, part: 3, t: plain(q) + '.' }], pts ? 'yes' : 'no')).then(() => sleep(900)));
      if (r.cmd === 'pause') await this.paused();
      if (this.live && (this.i + 1) % 5 === 0 && this.i + 1 < this.deck.length) await this.act(this.say(this.score(), 'up'));
    }
    if (this.live) { this.live = false; this.finish(); await speak(['And that’s the game!', ...this.score()], this, 'up'); }
  }
  score() {
    const p = this.players.slice().sort((a, b) => b.s - a.s), n = p[0].s;
    if (p.length < 2) return [n > 600 ? 'You are racking up the points!' : `You have ${n} points.`];
    if (!isRec(this)) return [p[0].s === p[1].s ? 'It’s tied at the top.' : `${p[0].n} is in the lead.`, p.map(x => `${x.n}, ${x.s}`).join('. ') + '.'];
    return [p[0].s === p[1].s ? 'It’s tied at the top.' : `${this.called(p[0])} is in the lead.`, ...(n > 600 ? [] : [`With ${n} points.`])];
  }
}
root.TCar = { REC, unlock, ready, Car, prime, voices, label, canTalk, canHear, speak, hush, clues, PTS };
})(window);
