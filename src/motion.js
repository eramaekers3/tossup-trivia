/* Tossup motion: springs, particles, screen wipes and the opening. Every effect is skipped under Reduce Motion. */
(root => {
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const canSpring = CSS.supports('transition-timing-function', 'linear(0,1)');
/* A damped spring sampled into a CSS easing; older browsers get a plain overshoot curve. */
const curve = (damp, freq) => canSpring ? 'linear(' + Array.from({ length: 41 }, (_, i) => { const t = i / 40; return i === 40 ? 1 : +(1 - Math.exp(-damp * t) * Math.cos(freq * t)).toFixed(4); }).join(',') + ')' : 'cubic-bezier(.34,1.56,.64,1)';
const SPRING = curve(6.5, 12), SOFT = curve(7, 7), OUT = 'cubic-bezier(.16,1,.3,1)', INOUT = 'cubic-bezier(.76,0,.24,1)';
document.documentElement.style.setProperty('--spring', SPRING);
const go = (el, frames, ms, easing = SPRING, delay = 0, more = {}) => { if (!el || calm()) return null; try { return el.animate(frames, { duration: ms, easing, delay, fill: 'backwards', ...more }); } catch { return null; } };
const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; };

/* ---------- particles, on one canvas that only runs while something is moving ---------- */
let cv, cx, bits = [], raf = 0, last = 0;
const step = t => {
  const dt = Math.min(.034, (t - last) / 1000 || .016); last = t;
  cx.setTransform(cv.k, 0, 0, cv.k, 0, 0); cx.clearRect(0, 0, innerWidth, innerHeight);
  bits = bits.filter(b => (b.life -= dt) > 0 && b.y < innerHeight + 60);
  for (const b of bits) {
    if ((b.wait -= dt) > 0) { b.life += dt; continue; }
    const drag = Math.exp(-b.drag * dt); b.vx *= drag; b.vy = b.vy * drag + b.g * dt; b.x += b.vx * dt + Math.sin(b.life * 6 + b.p) * b.sway * dt; b.y += b.vy * dt; b.a += b.va * dt;
    cx.save(); cx.translate(b.x, b.y); cx.rotate(b.a); cx.globalAlpha = Math.min(1, b.life * 3); cx.fillStyle = b.c;
    if (b.k) { cx.beginPath(); cx.arc(0, 0, b.s * Math.min(1, b.life * 2.2) / 2, 0, 7); cx.fill(); } else { cx.scale(1, Math.cos(b.life * 9 + b.p)); cx.fillRect(-b.s / 2, -b.s * .7, b.s, b.s * 1.4); }
    cx.restore();
  }
  if (bits.length) raf = requestAnimationFrame(step); else { raf = 0; cx.clearRect(0, 0, innerWidth, innerHeight); }
};
const add = list => {
  if (calm() || document.hidden) return;
  if (!cv) { cv = document.getElementById('fx'); cx = cv.getContext('2d'); }
  const k = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(innerWidth * k) || cv.height !== Math.round(innerHeight * k)) { cv.width = Math.round(innerWidth * k); cv.height = Math.round(innerHeight * k); } cv.k = k;
  bits = bits.concat(list).slice(-420); if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
};
const COLORS = ['#f3ea6b', '#ff9f8a', '#7fdfc2', '#bcaaff', '#ffca57', '#84caff', '#f7abd9', '#a5d565'];
const R = (a, b) => a + Math.random() * (b - a);
const burst = (x, y, n = 26, colors = COLORS, power = 560) => add(Array.from({ length: n }, (_, i) => { const a = i / n * 6.283 + R(-.2, .2), v = power * R(.45, 1); return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 520, drag: 3.2, sway: 0, s: R(6, 14), a: 0, va: R(-9, 9), life: R(.55, 1), wait: 0, p: R(0, 6), k: i % 3, c: colors[i % colors.length] }; }));
const confetti = () => add([0, 1].flatMap(side => Array.from({ length: 80 }, (_, i) => { const a = side ? R(-2.5, -1.9) : R(-1.25, -.65), v = R(.75, 1.5) * Math.min(1350, innerHeight * 1.5); return { x: side ? innerWidth + 10 : -10, y: innerHeight * .82, vx: Math.cos(a) * v * .8, vy: Math.sin(a) * v, g: 640, drag: 1.35, sway: 70, s: R(7, 13), a: R(0, 6), va: R(-8, 8), life: R(2.6, 4.2), wait: (i % 4) * .16, p: R(0, 6), k: i % 5 === 0, c: COLORS[i % 8] }; })));

/* Rings thrown off a circle, as if the press moved the air. */
const shock = (x, y, size, color = '#ff4f38', n = 3) => { if (calm()) return; for (let i = 0; i < n; i++) { const e = document.createElement('i'); e.className = 'shock'; e.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;border-color:${color}`; document.body.append(e); const a = go(e, [{ transform: 'scale(.8)', opacity: .9 }, { transform: `scale(${2.1 + i * .75})`, opacity: 0 }], 720 + i * 130, OUT, i * 80); if (a) a.onfinish = () => e.remove(); else e.remove(); } };
const shake = (el, d = 9) => go(el, [0, -1, 1, -.7, .6, -.3, .15, 0].map(k => ({ transform: `translateX(${k * d}px) rotate(${k * d * .06}deg)` })), 480, 'ease-out');
const quake = () => go(document.getElementById('app'), [[0, 0], [-3, 4], [4, -3], [-2, -2], [2, 1], [0, 0]].map(([x, y]) => ({ transform: `translate(${x}px,${y}px)` })), 260, 'linear');
const pop = (el, from = .6, ms = 700, delay = 0) => go(el, [{ transform: `scale(${from})`, opacity: 0 }, { opacity: 1, offset: .25 }, { transform: 'none', opacity: 1 }], ms, SPRING, delay);
const rise = (els, gap = 55, y = 46, delay = 0) => [...els].forEach((e, i) => go(e, [{ transform: `translateY(${y}px) scale(.94)`, opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }], 900, SOFT, delay + i * gap));

/* Letters that tumble in one after another. The full text stays readable to screen readers. */
const letters = (el, t, delay = 0) => {
  if (el.dataset.t === t) return; el.dataset.t = t;
  if (calm()) { el.textContent = t; return; }
  el.setAttribute('aria-label', t); el.textContent = ''; let n = 0;
  t.split(' ').forEach((w, i) => { if (i) el.append(' '); const s = document.createElement('span'); s.style.cssText = 'display:inline-block;white-space:nowrap'; s.setAttribute('aria-hidden', 'true'); for (const c of w) { const l = document.createElement('span'); l.textContent = c; l.style.display = 'inline-block'; s.append(l); go(l, [{ transform: 'translateY(.9em) rotate(18deg) scale(.5)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }], 760, SPRING, delay + n++ * Math.min(28, 420 / t.length)); } el.append(s); });
};
const count = (el, to, from = 0, ms = 900, before = '', after = '') => { if (calm() || from === to) { el.textContent = before + to + after; return; } const t0 = performance.now(), id = el._c = {}; const f = t => { if (el._c !== id || !el.isConnected) return; const k = Math.max(0, Math.min(1, (t - t0) / ms)); el.textContent = before + Math.round(from + (to - from) * (1 - (1 - k) ** 4)) + after; if (k < 1) requestAnimationFrame(f); }; el.textContent = before + from + after; requestAnimationFrame(f); };

/* Swaps innerHTML while items marked data-id slide from where they were, and new ones spring in. */
const flip = (el, h) => {
  if (el._h === h) return; const was = {}; if (!calm()) for (const c of el.children) if (c.dataset.id) was[c.dataset.id] = c.getBoundingClientRect();
  const first = el._h === undefined; el.innerHTML = h; el._h = h; if (calm()) return;
  [...el.children].forEach((c, i) => { const o = was[c.dataset.id], n = c.getBoundingClientRect(); if (!c.dataset.id) return; if (!o) pop(c, .5, 700, first ? i * 70 : 0); else if (Math.abs(o.left - n.left) + Math.abs(o.top - n.top) > 2) go(c, [{ transform: `translate(${o.left - n.left}px,${o.top - n.top}px)` }, { transform: 'none' }], 700, SOFT); });
};

/* ---------- moving between screens: the next one opens as a circle from wherever you tapped ---------- */
let tap = null; addEventListener('pointerdown', e => { tap = [e.clientX, e.clientY, Date.now()]; }, true);
const wipe = swap => {
  const h = document.documentElement;
  if (!document.startViewTransition || calm() || document.hidden || h.classList.contains('boot')) { swap(); return; }
  const [x, y] = tap && Date.now() - tap[2] < 1500 ? tap : [innerWidth / 2, innerHeight / 2];
  h.style.setProperty('--x', x + 'px'); h.style.setProperty('--y', y + 'px'); h.style.setProperty('--rad', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 'px');
  const t = document.startViewTransition(swap); t.ready.catch(() => {}); t.finished.catch(() => {});
};

/* ---------- the opening: the buzzer lands, gets pressed, floods the screen and opens onto the game ---------- */
const boot = async ready => {
  const h = document.documentElement, b = document.getElementById('boot'), app = document.getElementById('app');
  const done = () => { h.classList.remove('boot'); app.style.clipPath = ''; b.remove(); };
  if (!h.classList.contains('boot')) return b?.remove();
  if (calm()) { await ready; return done(); }
  const wait = ms => new Promise(r => setTimeout(r, ms)), [red, two, three] = b.querySelectorAll('.fl'), ring = b.querySelector('.rg');
  const X = innerWidth / 2, Y = innerHeight / 2, far = Math.hypot(X, Y) + 30, z = ring.offsetWidth, r0 = z * .42, at = r => `circle(${r}px at ${X}px ${Y}px)`;
  const clip = (el, a, c, ms, ease, delay = 0) => { el.style.clipPath = at(c); return el.animate([{ clipPath: at(a) }, { clipPath: at(c) }], { duration: ms, easing: ease, delay, fill: 'backwards' }).finished.catch(() => {}); };
  go(ring, [{ transform: 'scale(0)' }, { transform: 'none' }], 900, SPRING); ring.style.opacity = 1;
  clip(red, 0, r0, 900, SPRING, 130);
  await Promise.all([wait(950), Promise.race([ready, wait(6000)])]);
  await clip(red, r0, r0 * .8, 150, 'cubic-bezier(.3,0,.2,1)');
  shock(X, Y, z, '#ff4f38', 4); burst(X, Y, 34, ['#ff4f38', '#f7f6f3', '#f3ea6b'], 900); go(ring, [{ transform: 'none' }, { transform: 'scale(.94)' }, { transform: 'scale(1.06)' }, { transform: 'none' }], 320, 'ease-out');
  await wait(70);
  clip(red, r0 * .8, far, 620, INOUT); clip(two, 0, far, 640, INOUT, 190); clip(three, 0, far, 640, INOUT, 290);
  setTimeout(() => home(), 560);
  await clip(app, 0, far, 780, INOUT, 400);
  done();
};
/* The start screen assembles itself. */
const home = () => {
  const q = s => document.querySelectorAll(s);
  rise(q('#friends, #day, #prac, #drv, #home>.card, #home>.cols>.card'), 60, 70);
  rise(q('#friends h1, #friends p, #friends .play>*'), 70, 34, 160);
  go(document.getElementById('disc'), [{ transform: 'translate(60%,-60%) rotate(80deg) scale(.4)' }, { transform: 'none' }], 1300, SOFT, 120);
  [...q('.sq i')].forEach((e, i) => pop(e, 0, 600, 420 + i * 45)); [...q('.bd span')].forEach((e, i) => go(e, [{ transform: 'rotateY(180deg) scale(.3)' }, { transform: 'none' }], 800, SPRING, 500 + i * 50));
  go(document.querySelector('#drv svg'), [{ transform: 'translateX(130%)' }, { transform: 'none' }], 1300, OUT, 380);
};
root.FX = { calm, go, mid, burst, confetti, shock, shake, quake, pop, rise, letters, count, flip, wipe, boot, home, SPRING, SOFT, OUT, INOUT, COLORS };
})(window);
