/* Tossup car mode: questions are read aloud and answered by voice, hands-free.
   Each question has three clues worth 15, 10 and 5. After each clue the game listens for a moment.

   Phones turn other sound down while a microphone is open, so the two never overlap: the microphone opens only for the
   player's turn, closes completely, and the sound gets a moment to come back before the next word is spoken. Everything the
   game plays, chimes included, goes through one audio player as one joined clip per turn. */
(root => {
const PTS = [15, 10, 5];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const within = (p, ms) => Promise.race([p, sleep(ms).then(() => Promise.reject(new Error('slow')))]);
const pick = a => a[Math.floor(Math.random() * a.length)];
/* iPhone needs telling whether the page is playing or listening. Other browsers ignore this. */
const session = type => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch {} };

/* ---------- the phone's own voices ---------- */
const canTalk = () => 'speechSynthesis' in root;
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|fred|junior|kathy|ralph/i;
const rank = v => (/natural|premium|enhanced|neural|siri/i.test(v.name) ? 0 : /google|samantha|ava|allison|aaron|nicky|zoe|evan/i.test(v.name) ? 1 : 2) + (v.lang.replace('_', '-') === 'en-US' ? 0 : .5);
const voices = () => (canTalk() ? speechSynthesis.getVoices() : []).filter(v => /^en/i.test(v.lang) && !NOVELTY.test(v.name)).sort((a, b) => rank(a) - rank(b));
const PLACE = { US: 'American', GB: 'British', AU: 'Australian', IE: 'Irish', IN: 'Indian', ZA: 'South African', CA: 'Canadian', NZ: 'New Zealand', SCOTLAND: 'Scottish' };
const label = v => { const p = PLACE[(v.lang.split(/[-_]/)[1] || '').toUpperCase()], n = v.name.replace(/^(Google|Microsoft) /, '').replace(/ (Online|\(|- ).*$/, '').trim(); return p && !/english/i.test(n) ? `${n}, ${p}` : n; };
let keep = null;
const phone = (text, o) => new Promise(done => {
  if (!canTalk() || !text) return done();
  const u = keep = new SpeechSynthesisUtterance(text), v = voices().find(x => x.name === o.voice) || voices()[0];
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
  u.rate = o.rate || 1;
  let over = false; const end = () => { if (!over) { over = true; clearTimeout(t); done(); } };
  const t = setTimeout(() => { speechSynthesis.cancel(); end(); }, 5000 + text.split(' ').length * 750 / u.rate);
  u.onend = u.onerror = end; speechSynthesis.speak(u);
});

/* ---------- the recorded voice ----------
   Every line is recorded ahead of time (see voice/). Each file holds several clips back to back, and index.json says where
   each one starts. A line is plain text, a chime or silence like "~yes", or { q, part, t } for a piece of a question. */
const REC = { michael: 'Michael' }, DIR = 'voice/michael/', V = '?v=5';   // Raise V when the recordings change.
const isRec = o => !o.voice || o.voice in REC;
let index = null, asking = null;
const files = new Map();
const ready = () => index ? Promise.resolve(index) : asking = asking || fetch(DIR + 'index.json' + V).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(x => index = x).catch(() => asking = null);
const file = f => {
  let p = files.get(f);
  if (!p) { p = fetch(DIR + f + V).then(r => r.ok ? r.blob() : Promise.reject(r.status)); files.set(f, p); p.catch(() => files.delete(f)); if (files.size > 16) for (const k of files.keys()) if (k.includes('/')) { files.delete(k); break; } }
  return p;
};
const clip = async line => {
  let f, at;
  if (typeof line === 'object') { f = `q/${line.q}.mp3`; at = index.q[line.q]?.slice(line.part, line.part + 2); }
  else if (index.core[line]) { f = 'core.mp3'; at = index.core[line]; }
  else if (index.scores[line]) { f = 'scores.mp3'; at = index.scores[line]; }
  else { const n = Object.keys(index.names).find(n => line.startsWith(n) && index.lines.includes(line.slice(n.length))), i = n && index.lines.indexOf(line.slice(n.length)); if (n) { f = `n/${n}.mp3`; at = index.names[n].slice(i, i + 2); } }
  if (!at) throw new Error('no clip');
  return (await file(f)).slice(at[0], at[1]);
};
const fetchAhead = ids => { if (index) for (const id of ids) if (index.q[id]) file(`q/${id}.mp3`).catch(() => {}); };

/* ---------- the one player ---------- */
const player = typeof Audio === 'undefined' ? null : new Audio();
if (player) player.preload = 'auto';
let stopNow = null, turn = 0;
const play = (blob, rate) => new Promise((done, fail) => {
  const url = URL.createObjectURL(blob), began = Date.now(), most = blob.size / 4 / rate + 6000; let last = -1, still = 0;
  const end = f => { if (stopNow !== stop) return; stopNow = null; clearInterval(t); player.onended = player.onerror = null; player.pause(); URL.revokeObjectURL(url); f(); };
  const stop = () => end(done);
  /* If the phone pauses us, for a route change or another app, carry on from the same spot. */
  const t = setInterval(() => {
    if (Date.now() - began > most) return end(done);
    still = player.currentTime === last ? still + 1 : 0; last = player.currentTime;
    if (still >= 3) { still = 0; player.play().catch(() => {}); }
  }, 200);
  stopNow = stop; player.onended = stop; player.onerror = () => end(fail);
  player.src = url; player.volume = 1; player.defaultPlaybackRate = player.playbackRate = rate;
  player.play().catch(e => { if (e.name !== 'AbortError') end(fail); });
});
/* Phones only let a page play sound after a tap, so one silent clip is played inside it. */
const unlock = () => { session('playback'); ready().then(x => { if (x) { file('core.mp3').catch(() => {}); file('scores.mp3').catch(() => {}); } }); if (player && !stopNow) { player.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA=='; player.play().catch(() => {}); } };

const words = lines => lines.filter(l => typeof l === 'object' || l[0] !== '~').map(l => typeof l === 'object' ? l.t : l).join(' ');
const join = async lines => { await within(ready(), 4000); if (!index) throw new Error('offline'); return new Blob(await within(Promise.all(lines.map(clip)), 4000), { type: 'audio/mpeg' }); };
const speak = async (lines, o) => {
  lines = [].concat(lines); hush(); const mine = ++turn, rate = o.rate || 1;
  if (isRec(o) && player) {
    try { const b = await join(lines); if (turn === mine) await play(b, rate); return; } catch { if (turn !== mine) return; }
    return phone(words(lines), { rate });
  }
  /* A phone voice, with the chimes around it */
  const a = lines.findIndex(l => l[0] !== '~'), z = lines[lines.length - 1];
  for (const part of [lines.slice(0, a), null, z[0] === '~' ? [z] : []]) {
    if (turn !== mine) return;
    if (!part) await phone(words(lines), o); else if (part.length && player) await join(part).then(b => turn === mine && play(b, 1)).catch(() => {});
  }
};
const hush = () => { turn++; stopNow?.(); if (canTalk()) speechSynthesis.cancel(); };

/* ---------- listening ----------
   ear/worker.js spots the accepted answers on the phone itself. It can miss a word or mishear one, but it never goes deaf
   the way the browser's own speech recognition does on newer iPhones. */
const canHear = () => !!(navigator.mediaDevices?.getUserMedia && root.Worker && root.WebAssembly && root.AudioContext && root.AudioWorkletNode);
let ear = null, book = null, warm = null, onEar = null, turns = 0, micId = '';
const wake = () => warm = warm || (async () => {
  const w = new Worker('ear/worker.js?v=2'), up = new Promise((ok, no) => { w.onmessage = ({ data: d }) => d.ready ? ok() : d.error ? fail(d.error) : onEar?.(d); w.onerror = e => fail(e.message || 'worker');
    /* If it ever breaks, throw it away, so the next turn starts a fresh one. */
    const fail = m => { no(new Error(m)); w.terminate(); if (ear === w) { ear = warm = null; onEar?.({ error: m }); } }; });
  w.postMessage({ load: 1 }); [book] = await Promise.all([fetch('ear/words.json?v=4').then(r => r.json()), up]); ear = w;
})().catch(e => { warm = null; throw e; });

let mic = null;
const closeMic = () => { const m = mic; mic = null; if (!m) return; try { m.node?.port && (m.node.port.onmessage = null); m.node?.disconnect(); } catch {} m.stream?.getTracks().forEach(t => t.stop()); m.ctx?.close().catch(() => {}); session('playback'); };
const openMic = async onSound => {
  closeMic(); const m = mic = {}; session('play-and-record');
  /* Phone-call processing is what makes phones duck other sound, so ask for the plain microphone. */
  const plain = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 };
  const s = await navigator.mediaDevices.getUserMedia({ audio: micId ? { ...plain, deviceId: { ideal: micId } } : plain });
  if (mic !== m) { s.getTracks().forEach(t => t.stop()); return null; }
  m.stream = s; m.ctx = new AudioContext(); if (m.ctx.state !== 'running') m.ctx.resume().catch(() => {});
  await m.ctx.audioWorklet.addModule('ear/mic.js'); if (mic !== m) return null;
  m.node = new AudioWorkletNode(m.ctx, 'mic', { numberOfOutputs: 1 }); m.node.port.onmessage = e => { if (mic === m) onSound(e.data); };
  const off = m.ctx.createGain(); off.gain.value = 0; m.ctx.createMediaStreamSource(s).connect(m.node).connect(off).connect(m.ctx.destination);
  return m;
};
/* Must run inside the tap that starts the game, so the phone can ask for the microphone. */
const prime = async () => {
  if (!canHear()) return false;
  try {
    const m = await within(openMic(() => {}), 30000); if (!m) return false;
    /* In a car, the phone's own microphone keeps Bluetooth from dropping to phone-call quality. */
    micId = (await navigator.mediaDevices.enumerateDevices()).find(d => d.kind === 'audioinput' && /iphone|ipad|built-?in|speakerphone/i.test(d.label))?.deviceId || '';
    closeMic(); return true;
  } catch { closeMic(); return false; }
};
/* Resolves { ok }, { cmd }, { dead } when the microphone fails, or {} when time runs out. Wrong guesses don't end the turn. */
const listen = (ms, q, o) => new Promise(done => {
  if (!ear) return done({ dead: 'not ready' });
  const id = ++turns; let over = false, first = 0, until = 0, floor = 1, loud = 0, silent = 0, timer = null;
  const end = r => { if (over) return; over = true; clearInterval(timer); clearTimeout(slow); if (onEar === hear) onEar = null; ear?.postMessage({ stop: 1 }); closeMic(); done(r); };
  const hear = d => { if (d.error) return end({ dead: d.error }); if (d.id !== id) return; if (d.hit) end(d.hit === 'ok' ? { ok: true } : { cmd: d.hit }); else if (d.idle) end({}); };
  const slow = setTimeout(() => { if (!first) end({ dead: 'no sound' }); }, 6000);
  const cmds = Object.entries(book.cmd).filter(([k]) => q ? k !== 'resume' : k === 'resume').flatMap(([k, v]) => v.map(([p, b]) => ({ k, p, b })));
  onEar = hear;
  openMic(x => {
    if (over) return;
    if (!first) { first = Date.now(); until = first + ms; ear.postMessage({ start: id, rate: mic.ctx.sampleRate, words: (q ? book.q[q.id].map(([p, b]) => ({ k: 'ok', p, b })).concat(book.near[q.id].map(n => ({ k: 'not', p: book.q[n][0][0], b: book.q[n][0][1] }))) : []).concat(cmds) }); }
    let e = 0; for (let i = 0; i < x.length; i += 4) e += x[i] * x[i]; e = Math.sqrt(e * 4 / x.length);
    if (e === 0) { if ((silent += x.length) > mic.ctx.sampleRate * 2.5) return end({ dead: 'muted' }); } else { silent = 0; floor = Math.min(floor * 1.01, e); if (e > floor * 3.5) loud = Date.now(); }
    ear.postMessage({ pcm: x, id }, [x.buffer]);
  }).then(m => { if (!m && !over) end({}); }, e => end({ dead: e.name || 'mic' }));
  let last = false;
  timer = setInterval(() => {
    if (!first || last) return; const now = Date.now();
    /* Never cut someone off mid-answer, but don't wait forever for a noisy car. */
    if (now > until && (now - loud > 500 || now > until + 2500)) { last = true; closeMic(); ear.postMessage({ flush: id }); setTimeout(() => end({}), 900); }
    o.left?.(Math.max(0, (until - now) / ms));
  }, 100);
  listen.stop = () => end({});
});

const clues = q => { const [a, b] = q.q.split(' * '), [m, l] = b.split(' For 10 points, '); return [a, m, l[0].toUpperCase() + l.slice(1)]; };
const plain = q => q.a.replace(/_/g, '');

/* ---------- the game ---------- */
class Car {
  constructor(o) { Object.assign(this, o); this.i = -1; this.right = 0; this.pow = 0; this.live = true; this.hook = null; this.queued = null; this.log = []; this.misses = 0; }
  /* A tap or a steering wheel button. It ends whatever is being said or listened for. */
  press(cmd) { const h = this.hook; if (h) { this.hook = null; h({ cmd }); } else this.queued = cmd; }
  async act(start) {
    if (this.queued) { const cmd = this.queued; this.queued = null; return { cmd }; }
    const r = await Promise.race([start(), new Promise(r => this.hook = r)]); this.hook = null;
    if (r?.cmd) { hush(); listen.stop?.(); }
    return r || {};
  }
  /* After the microphone has been open, the first moments of a clip are silence, so the volume is back before any words. */
  say(lines) { const lead = this.ducked ? ['~900'] : []; this.ducked = false; return speak(lead.concat(lines), this); }
  async hear(ms, q) {
    this.ducked = true; const r = await this.act(() => listen(ms, q, { left: f => this.show({ left: f }) }));
    if (r.dead) await within(wake(), 8000).catch(() => {});
    if (r.dead && ++this.misses > 1) { this.mic = false; this.lost(); } else if (!r.dead) this.misses = 0;
    return r;
  }
  /* Steering wheel and headphone buttons: play or pause, and next to skip. */
  wheel(on) {
    const m = navigator.mediaSession; if (!m) return;
    try { m.metadata = on && root.MediaMetadata ? new MediaMetadata({ title: 'Tossup trivia', artist: 'Car mode', artwork: [{ src: 'buzzer-512.png', sizes: '512x512', type: 'image/png' }] }) : null; } catch {}
    for (const [k, c] of [['pause', 'pause'], ['play', 'resume'], ['nexttrack', 'skip'], ['previoustrack', 'repeat']]) try { m.setActionHandler(k, on ? () => this.press(c) : null); } catch {}
  }
  quit() { this.wheel(false); this.live = false; this.press('quit'); hush(); listen.stop?.(); closeMic(); }
  async paused() {
    this.show({ mode: 'paused' });
    while (this.live) {
      const r = this.mic && !document.hidden ? await this.hear(20000, null) : await this.act(() => sleep(this.mic ? 500 : 1e8));
      if (['resume', 'pause', 'quit', 'got'].includes(r.cmd)) return;
    }
  }
  /* How to say a name: recorded if we have it, "Player 2" if we don't. The phone's own voice can say any name. */
  called(p) { return !isRec(this) || !index ? p.n : Object.keys(index.names).find(n => n.toLowerCase() === p.n.toLowerCase()) || `Player ${this.players.indexOf(p) + 1}`; }
  async run() {
    const team = this.players.length < 2; this.ducked = this.mic;
    this.wheel(true); this.show({ mode: 'talk', stage: -1 }); fetchAhead(this.deck.slice(0, 3).map(d => this.qs[d].id));
    await this.act(() => this.say(this.mic ? 'Welcome to Tossup! Say your answer after each clue. If you need me, just say repeat, skip, or pause. Here we go!' : 'Welcome to Tossup! Call out your answers after each clue. Here we go!'));
    for (this.i = 0; this.live && this.i < this.deck.length; this.i++) {
      const q = this.q = this.qs[this.deck[this.i]], parts = clues(q), who = this.players[this.i % this.players.length];
      this.who = who; this.asked(q); fetchAhead(this.deck.slice(this.i, this.i + 4).map(d => this.qs[d].id));
      let won = -1, s = 0, intro = [team ? this.i < 60 ? pick([`Question ${this.i + 1}.`, `Number ${this.i + 1}.`]) : 'Next question.' : `${this.called(who)}, you’re up.`, this.cats[q.c] + '.', ...(q.r ? [/\W$/.test(q.r) ? q.r : q.r + '.'] : []), '~300'];
      while (this.live && s < 3 && won < 0) {
        this.show({ mode: 'talk', stage: s, q, text: parts.slice(0, s + 1), who, team });
        const lines = [...intro, { q: q.id, part: s, t: parts[s] }, '~go'];
        let r = await this.act(() => this.say(lines)); if (r.cmd !== 'pause') intro = [];
        if (!r.cmd && this.live) {
          this.show({ mode: this.mic ? 'listen' : 'think', left: 1 }); const ms = s === 2 ? 8000 : 5000;
          r = this.mic ? await this.hear(ms, q) : await this.act(() => sleep(ms));
        }
        if (r.ok || r.cmd === 'got') won = s;
        else if (r.cmd === 'skip') s = 3;
        else if (r.cmd === 'pause') await this.paused();
        else if (!['repeat', 'resume'].includes(r.cmd) && !r.dead) s++;
      }
      if (!this.live) return;
      const pts = won < 0 ? 0 : TU.worth(PTS[won], q.d, this.mult);
      if (pts) { who.s += pts; this.right++; if (won === 0) this.pow++; }
      this.log.push([q, pts, who]); this.done(q, pts, won === 0);
      this.show({ mode: pts ? 'yes' : 'no', q, pts, answer: plain(q), text: parts });
      const answer = { q: q.id, part: 3, t: plain(q) + '.' }, wait = this.ducked ? '~300' : '~150'; this.ducked = false;
      const lines = pts ? [wait, '~yes', '~150', pick(won === 0 ? ['Wow, first clue!', 'Yes! So fast!', 'Nailed it!'] : ['Correct!', 'Yes!', 'That’s it!', 'You got it!']), answer, `${pts} points.`]
        : [wait, '~no', '~150', pick(['Oh, tough one.', 'So close.', 'Not this time.']), 'The answer is…', answer];
      if ((this.i + 1) % 5 === 0 && this.i + 1 < this.deck.length) lines.push('~300', ...this.score());
      const r = await this.act(() => this.say([...lines, '~900']));
      if (r.cmd === 'pause') await this.paused();
    }
    if (this.live) { this.live = false; closeMic(); this.wheel(false); this.finish(); await speak(['And that’s the game!', ...this.score()], this); }
  }
  score() {
    const p = this.players.slice().sort((a, b) => b.s - a.s), n = p[0].s;
    if (p.length < 2) return [n > 600 ? 'You are racking up the points!' : `You have ${n} points.`];
    if (!isRec(this)) return [p[0].s === p[1].s ? 'It’s tied at the top.' : `${p[0].n} is in the lead.`, p.map(x => `${x.n}, ${x.s}`).join('. ') + '.'];
    return [p[0].s === p[1].s ? 'It’s tied at the top.' : `${this.called(p[0])} is in the lead.`, ...(n > 600 ? [] : [`With ${n} points.`])];
  }
}
root.TCar = { Car, REC, PTS, unlock, ready, wake, prime, voices, label, canTalk, canHear, speak, hush, clues };
})(window);
