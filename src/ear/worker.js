/* Listens for one question's accepted answers, on this phone. No sound ever leaves it.
   Two small open-source word-spotting models (Apache 2.0, from the sherpa-onnx project) hear in parallel: one by sounds,
   one by letters. Each accepted answer is scored against the best thing the model could have heard instead, and the two
   scores are added. Nothing is written down as text, so rare names work as well as common words. */
(root => {
const BLANK = 0, LOW = -1e9;

/* ---------- sound to features: 80 mel bands every 10 ms, the same recipe the models were trained on ---------- */
const N = 512, WIN = 400, HOP = 160;
const povey = Float32Array.from({ length: WIN }, (_, i) => (.5 - .5 * Math.cos(2 * Math.PI * i / (WIN - 1))) ** .85);
const mel = f => 1127 * Math.log(1 + f / 700);
const bands = (() => {
  const lo = mel(20), step = (mel(7600) - lo) / 81;
  return Array.from({ length: 80 }, (_, b) => { const l = lo + b * step, c = l + step, r = c + step, w = []; for (let k = 0; k < N / 2; k++) { const m = mel(k * 16000 / N); if (m > l && m < r) w.push([k, m <= c ? (m - l) / (c - l) : (r - m) / (r - c)]); } return w; });
})();
const cosT = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), sinT = Float64Array.from({ length: N / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / N));
const rev = Uint16Array.from({ length: N }, (_, i) => { let r = 0; for (let b = 0; b < 9; b++) r |= ((i >> b) & 1) << (8 - b); return r; });
const re = new Float64Array(N), im = new Float64Array(N);
const features = (x, at, out, o) => {
  let mean = 0; for (let i = 0; i < WIN; i++) mean += x[at + i]; mean /= WIN;
  re.fill(0); im.fill(0);
  for (let i = 0; i < WIN; i++) { const v = x[at + i] - mean, p = x[at + (i ? i - 1 : 0)] - mean; re[rev[i]] = (v - .97 * p) * povey[i]; }
  for (let s = 2; s <= N; s *= 2) { const h = s / 2, q = N / s; for (let i = 0; i < N; i += s) for (let k = 0; k < h; k++) { const a = i + k, b = a + h, c = cosT[k * q], d = sinT[k * q], u = re[b] * c - im[b] * d, v = re[b] * d + im[b] * c; re[b] = re[a] - u; im[b] = im[a] - v; re[a] += u; im[a] += v; } }
  for (let b = 0; b < 80; b++) { let e = 0; for (const [k, w] of bands[b]) e += w * (re[k] * re[k] + im[k] * im[k]); out[o + b] = Math.log(Math.max(e, 1.1920929e-7)); }
};

/* ---------- one model ---------- */
class Model {
  constructor(ort, e, d, j) { this.ort = ort; this.e = e; this.d = d; this.j = j; this.in = e.inputNames.slice(1); this.out = e.outputNames; }
  static async load(ort, get) {
    const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }, files = await Promise.all(['encoder', 'decoder', 'joiner'].map(n => get(n + '.onnx'))), s = [];
    for (const f of files) s.push(await ort.InferenceSession.create(f, o));
    return new Model(ort, ...s);
  }
  /* Every accepted answer becomes a chain of states. This runs once per question. */
  async aim(targets) {
    this.t = targets.filter(t => t.w.length).map(t => ({ ...t, P: new Float64Array(t.w.length + 1).fill(LOW), best: LOW }));
    const ctx = [[BLANK, BLANK]]; this.t.forEach(t => { t.at = ctx.length; t.w.forEach((_, i) => ctx.push(i === 0 ? [BLANK, BLANK] : i === 1 ? [BLANK, t.w[0]] : [t.w[i - 2], t.w[i - 1]])); });
    this.D = await this.decode(ctx); this.S = ctx.length;
    this.c = [BLANK, BLANK]; this.g = this.D.slice(0, 320); this.st = null;
  }
  async decode(ctx) { const t = new this.ort.Tensor('int64', BigInt64Array.from(ctx.flat().map(BigInt)), [ctx.length, 2]); return (await this.d.run({ [this.d.inputNames[0]]: t }))[this.d.outputNames[0]].data; }
  async join(E, D, n) { const T = this.ort.Tensor, [a, b] = this.j.inputNames, l = (await this.j.run({ [a]: new T('float32', E, [n, 320]), [b]: new T('float32', D, [n, 320]) }))[this.j.outputNames[0]].data, V = l.length / n; for (let r = 0; r < n; r++) { let m = -Infinity, s = 0; for (let v = 0; v < V; v++) m = Math.max(m, l[r * V + v]); for (let v = 0; v < V; v++) s += Math.exp(l[r * V + v] - m); s = m + Math.log(s); for (let v = 0; v < V; v++) l[r * V + v] -= s; } return [l, V]; }
  async hear(x) {
    const T = this.ort.Tensor, f = { x: new T('float32', x, [1, 45, 80]) };
    if (!this.st) { this.st = {}; for (const n of this.in) { const m = SHAPE(this.e, n); this.st[n] = m.type === 'int64' ? new T('int64', new BigInt64Array(m.size), m.dims) : new T('float32', new Float32Array(m.size), m.dims); } }
    const r = await this.e.run({ ...f, ...this.st }), E = r[this.out[0]], n = E.data.length / 320;
    this.in.forEach((k, i) => this.st[k] = r[this.out[i + 1]]);
    /* What each state of each answer thinks of each moment */
    const A = this.S - 1, big = new Float32Array(n * A * 320), dd = new Float32Array(n * A * 320), tail = this.D.subarray(320);
    for (let t = 0; t < n; t++) for (let s = 0; s < A; s++) big.set(E.data.subarray(t * 320, t * 320 + 320), (t * A + s) * 320);
    for (let t = 0; t < n; t++) dd.set(tail, t * A * 320);
    const [L, V] = await this.join(big, dd, n * A);
    for (let t = 0; t < n; t++) {
      let free = 0;                                   // the best the model can do with no answer in mind
      for (let k = 0; k < 2; k++) { const [l] = await this.join(E.data.slice(t * 320, t * 320 + 320), this.g, 1); let b = 0; for (let v = 1; v < V; v++) if (l[v] > l[b]) b = v; free += l[b]; if (!b) break; this.c = [this.c[1], b]; this.g = Float32Array.from(await this.decode([this.c])); }
      for (const g of this.t) {
        const n = g.w.length, P = g.P, Q = new Float64Array(n + 1).fill(LOW), lp = (s, v) => L[(t * A + g.at - 1 + s) * V + v]; P[0] = 0;
        for (let i = 0; i < n; i++) { if (P[i] <= LOW) continue; const go = P[i] + lp(i, g.w[i]) - free; Q[i + 1] = Math.max(Q[i + 1], go); if (i) Q[i] = Math.max(Q[i], P[i] + lp(i, BLANK) - free); if (i + 1 < n) Q[i + 2] = Math.max(Q[i + 2], go + lp(i + 1, g.w[i + 1])); }
        g.best = Math.max(g.best, Q[n] / n); Q[n] = LOW; g.P = Q;
      }
    }
  }
}
const SHAPE = (s, n) => { const m = s.inputMetadata.find(x => x.name === n), dims = m.shape.map(d => typeof d === 'number' ? d : 1); return { type: m.type, dims, size: dims.reduce((a, b) => a * b, 1) }; };

/* ---------- one listening turn ---------- */
class Ear {
  constructor(models) { this.m = models; }
  /* words: [{ k: 'ok', p: [sound ids], b: [letter ids] }, ...] */
  async start(words, rate) {
    this.words = words; this.rate = rate; this.x = new Float32Array(16000 * 40); this.n = 4800; this.f = 0; this.F = []; this.pos = 0; this.held = new Float32Array(0); this.loud = .02; this.done = false; this.since = 0;
    await this.m[0].aim(words.map((w, i) => ({ i, w: w.p }))); await this.m[1].aim(words.map((w, i) => ({ i, w: w.b })));
  }
  add(pcm) {   // any sample rate in, 16 kHz out, at a steady level
    const a = new Float32Array(this.held.length + pcm.length); a.set(this.held); a.set(pcm, this.held.length);
    const r = this.rate / 16000, h = Math.ceil(8 * r); let p = this.pos;
    for (; p + h < a.length && this.n < this.x.length; p += r) {
      let v = 0; if (r === 1) v = a[p]; else { const c = Math.floor(p); let W = 0; for (let k = Math.max(0, c - h + 1); k <= c + h; k++) { const d = (k - p) / r, w = Math.abs(d) >= 8 ? 0 : (d === 0 ? 1 : Math.sin(Math.PI * d * .95) / (Math.PI * d * .95)) * (.5 + .5 * Math.cos(Math.PI * d / 8)); v += a[k] * w; W += w; } v /= W || 1; }
      this.x[this.n++] = v;
    }
    const cut = Math.max(0, Math.floor(p) - h); this.held = a.slice(cut); this.pos = p - cut;
  }
  async listen() {
    while (this.f * HOP - 120 + WIN <= this.n) {
      const at = Math.max(0, this.f * HOP - 120), y = new Float32Array(80); let e = 0;
      for (let i = 0; i < WIN; i++) e = Math.max(e, Math.abs(this.x[at + i])); this.loud = Math.max(this.loud * .997, e);
      features(this.x, at, y, 0); const g = 2 * Math.log(.5 / Math.max(this.loud, .004)); for (let b = 0; b < 80; b++) y[b] = Math.max(-15.95, y[b] + g);
      this.F.push(y); this.f++;
    }
    while (this.F.length >= 45) { const x = new Float32Array(45 * 80); for (let i = 0; i < 45; i++) x.set(this.F[i], i * 80); this.F.splice(0, 32); await this.m[0].hear(x); await this.m[1].hear(x); }   // never at once: they share memory, and running together corrupts it
    return this.score();
  }
  /* Best score so far for each kind of word. Very short answers turn up inside other words, so they have to be clearer. */
  score() { const r = {}; this.words.forEach((w, i) => { const s = this.m.map(m => m.t.find(t => t.i === i)?.best), v = (s[1] === undefined ? 2 * s[0] - 1 : s[0] === undefined ? 2 * s[1] - 1 : s[0] + s[1]) - (w.k !== 'ok' ? 0 : w.p.length < 3 ? 3 : w.p.length < 4 ? 1 : 0); r[w.k] = Math.max(r[w.k] ?? LOW, v); }); return r; }
  /* What was said, if anything. An answer waits a moment, so a different one that sounds like it ("Kansas" for "Canada") can win. */
  decide(end) {
    const s = this.score(), hit = Object.keys(NEED).filter(k => s[k] > NEED[k]).sort((a, b) => s[b] - NEED[b] - s[a] + NEED[a])[0];
    if (hit !== 'ok') return hit;
    this.since = this.since || this.n; return (end || this.n - this.since >= 6400) && !(s.not > s.ok + 2) ? hit : undefined;
  }
}
/* How sure to be. Tuned on 220 spoken answers over car noise: 99% heard, about 2% false alarms. Commands need to be surer. */
const NEED = { ok: -7, skip: -2, repeat: -2, pause: -2, resume: -3 };
root.TEar = { Model, Ear };

/* ---------- running as a worker ---------- */
if (typeof importScripts === 'undefined') return;
let ear = null, id = 0, queue = Promise.resolve();
const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f + ' ' + r.status); return new Uint8Array(await r.arrayBuffer()); };
const boot = async () => {
  importScripts('ort.wasm.min.js'); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL('./', location.href).href;
  ear = new Ear([await Model.load(ort, f => get('sounds/' + f)), await Model.load(ort, f => get('letters/' + f))]);
};
const step = f => { queue = queue.then(f).catch(e => postMessage({ error: String(e.message || e) })); };
const check = async (mine, end) => {
  await ear.listen(); if (mine !== id) return;
  const hit = ear.decide(end); if (hit) { ear.done = true; postMessage({ id: mine, hit }); }
};
onmessage = ({ data: d }) => {
  if (d.load) step(async () => { if (!ear) await boot(); postMessage({ ready: 1 }); });
  if (d.start) { id = d.start; step(async () => { await ear.start(d.words, d.rate); }); }
  if (d.stop) id = 0;
  if (d.flush) step(async () => { if (d.flush === id && !ear.done) { ear.add(new Float32Array(Math.round(ear.rate * .5))); await check(d.flush, true); if (d.flush === id && !ear.done) postMessage({ id: d.flush, idle: 1 }); } });
  if (d.pcm) { const mine = d.id; step(async () => {
    if (mine !== id || ear.done) return; ear.add(d.pcm); await check(mine);
  }); }
};
})(typeof self === 'undefined' ? globalThis : self);
