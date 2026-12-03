import aboutTimeCoupleUrl from '../assets/about-time-couple.webp';
import aboutTimeUmbrellaUrl from '../assets/about-time-umbrella.webp';
import motuMemeUrl from '../assets/motu-meme.webp';

/* ------------------------------------------------------------------
   heroes.js — ONE big signature VFX per film.

   Each hero is a factory (A, opts) => { update(dt), draw() } where A is
   the engine toolkit (ctx, W, H, BAR, K, DPR, sprite, burst, glitch…).
   The engine fades heroes in/out through `this.fa` (0…1) and sets
   `this.ending` when the reel is over. Heroes draw behind the logo.
   `side` (−1 left / 1 right) pins side-placed heroes; default random.
------------------------------------------------------------------- */
  const TAU = Math.PI * 2;
  const R = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sm = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const pick = a => a[(Math.random() * a.length) | 0];
  const rgbOf = h => { h = h.replace('#', ''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgba = (h, a) => { const [r, g, b] = rgbOf(h); return `rgba(${r},${g},${b},${a})`; };
  const HEROES = {};
  const def = (n, f) => { HEROES[n] = f; };

  /* ---------- toolkit ---------- */
  function G(A) { // picture area between the letterbox bars
    const top = A.BAR, ch = A.H - 2 * A.BAR;
    return { W: A.W, H: A.H, top, ch, bot: top + ch, cx: A.W / 2, cy: top + ch / 2, K: A.K };
  }
  function pen(A, comp) {
    const c = A.ctx; c.setTransform(A.DPR, 0, 0, A.DPR, 0, 0);
    c.globalCompositeOperation = comp || 'source-over'; c.globalAlpha = 1; c.shadowBlur = 0; c.shadowColor = 'transparent';
    c.lineCap = 'round'; c.lineJoin = 'round';
    return c;
  }
  function glow(c, x, y, r, col, a) {
    if (!(r > 0) || !(a > 0)) return;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(0.3, rgba(col, a * 0.45)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  function grad(g, stops) { stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s))); return g; }
  const lin = (c, x0, y0, x1, y1, stops) => grad(c.createLinearGradient(x0, y0, x1, y1), stops);
  const rad = (c, x, y, r0, r1, stops, fx = x, fy = y) => grad(c.createRadialGradient(fx, fy, r0, x, y, r1), stops);
  function path(c, pts) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); }
  function boltPts(x0, y0, x1, y1, rough = 0.2, it = 6) {
    let pts = [[x0, y0], [x1, y1]], off = Math.hypot(x1 - x0, y1 - y0) * rough;
    for (let i = 0; i < it; i++) {
      const np = [pts[0]];
      for (let j = 1; j < pts.length; j++) {
        const [ax, ay] = pts[j - 1], [bx, by] = pts[j], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, o = R(-off, off);
        np.push([(ax + bx) / 2 - (dy / l) * o, (ay + by) / 2 + (dx / l) * o]); np.push(pts[j]);
      }
      pts = np; off *= 0.55;
    }
    return pts;
  }
  function bolt(x0, y0, x1, y1, n = 2, rough = 0.2) { // main bolt + branches
    const main = boltPts(x0, y0, x1, y1, rough), out = [main], base = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0);
    for (let b = 0; b < n; b++) {
      const [bx, by] = main[(R(0.15, 0.7) * main.length) | 0], a = base + R(-0.9, 0.9), l = L * R(0.12, 0.32);
      out.push(boltPts(bx, by, bx + Math.cos(a) * l, by + Math.sin(a) * l, 0.25, 4));
    }
    return out;
  }
  function drawBolt(c, pts, col, w, K, a = 1) {
    c.globalAlpha = a; c.shadowColor = col; c.shadowBlur = 24 * K; path(c, pts);
    c.strokeStyle = col; c.lineWidth = w * K; c.stroke(); c.shadowBlur = 0;
    c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1, w * 0.38 * K); c.stroke(); c.globalAlpha = 1;
  }
  function star4(c, x, y, r, a, col = '#ffffff') { // lens glint
    if (a <= 0) return;
    c.globalAlpha = 1; glow(c, x, y, r * 0.7, col, a * 0.7);
    c.globalAlpha = a; c.fillStyle = col; c.beginPath();
    c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r);
    c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.fill(); c.globalAlpha = 1;
  }
  const TEST_SIDE = typeof location !== 'undefined' ? +new URLSearchParams(location.search).get('side') || 0 : 0; // ?side=-1|1 pins side props (testing)
  const sideOf = o => o.side || TEST_SIDE || (Math.random() < 0.5 ? -1 : 1);
  /* fixed-rate emitter: how many to emit this frame for `rate` per second (frame-rate independent) */
  const every = (o, key, rate, dt) => { o[key] = (o[key] || 0) + rate * dt; const n = o[key] | 0; o[key] -= n; return n; };
  const sideX = (g, s, k = 0.31) => g.cx + s * g.W * k;
  function inLogo(A, x, y, pad = 1) { const z = A.logo(), dx = (x - z.x) / (z.rx * pad), dy = (y - z.y) / (z.ry * pad); return dx * dx + dy * dy < 1; }
  function shape(A, spec, px) { return A.sprite(spec, px); }
  function blit(c, img, x, y, size, rot = 0, sx = 1, a = 1) {
    c.save(); c.globalAlpha *= a; c.translate(x, y); c.rotate(rot); c.scale(sx, 1);
    const d = size * 1.28; c.drawImage(img, -d / 2, -d / 2, d, d); c.restore();
  }

  /* Volumetric fire: many soft additive puffs that cool white → colour → dark as they rise */
  /* With WebGL, Fire / Smoke / Sparks keep the same interface but emit GPU particles (motion solved on
     the GPU, HDR so they bloom). `draw(c, fa)` only records the scene fade for the next emissions. */
  const tintOf = pal => pal[Math.min(pal.length - 1, Math.floor(pal.length * 0.6))];
  function GpuFire(A, pal, o) {
    let fa = 0; const color = tintOf(pal);
    return {
      ps: [], o,
      add(x, y, vx, vy, s, life) {
        const K = A.K;
        A.gpu.emit('fire', { x, y, vx, vy, gy: -o.buoy * K, drag: o.drag, turb: o.turb * K * 0.5, life, size0: s, size1: s * (1 + o.grow), color, intensity: 1.6 * o.alpha * fa });
      },
      update() {}, draw(c, f) { fa = f; }, clear() { A.gpu.clear(); },
    };
  }
  function Fire(A, pal, opt) {
    const o = Object.assign({ buoy: 300, turb: 70, drag: 0.7, grow: 1.3, alpha: 0.85, max: 800 }, opt);
    if (A.gpu) return GpuFire(A, pal, o);
    const imgs = [], ps = [];
    const img = i => imgs[i] || (imgs[i] = A.sprite({ s: 'glow', c: pal[i] }, 128));
    return {
      ps, o,
      add(x, y, vx, vy, s, life) { if (ps.length < o.max) ps.push({ x, y, vx, vy, s, life, age: 0, ph: R(0, TAU), f: R(3, 7) }); },
      update(dt) {
        const K = A.K, d = Math.max(0, 1 - o.drag * dt);
        for (let i = ps.length - 1; i >= 0; i--) {
          const p = ps[i]; p.age += dt;
          if (p.age >= p.life) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
          p.vy -= o.buoy * K * dt; p.vx += Math.sin(p.age * p.f + p.ph) * o.turb * K * dt;
          p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt;
        }
      },
      draw(c, fa) {
        c.globalCompositeOperation = 'lighter';
        const n = pal.length - 1;
        for (const p of ps) {
          const t = p.age / p.life, k = Math.min(n - 1e-6, t * n), i0 = k | 0, w = k - i0;
          const size = p.s * (1 + o.grow * t) * Math.min(1, 0.35 + t * 7), d = size * 1.28;
          const al = Math.pow(1 - t, 1.15) * o.alpha * fa;
          c.globalAlpha = al * (1 - w); c.drawImage(img(i0), p.x - d / 2, p.y - d / 2, d, d);
          if (w > 0.04) { c.globalAlpha = al * w; c.drawImage(img(i0 + 1), p.x - d / 2, p.y - d / 2, d, d); }
        }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      },
      clear() { ps.length = 0; },
    };
  }
  /* Smoke: soft grey puffs, normal blending */
  function Smoke(A, col, opt) {
    const o = Object.assign({ buoy: 40, drag: 0.6, grow: 2.2, alpha: 0.35, max: 200 }, opt), ps = [];
    if (A.gpu) { let fa = 0; return { add(x, y, vx, vy, s, life) { A.gpu.emit('smoke', { x, y, vx, vy, gy: -o.buoy * A.K, drag: o.drag, life, size0: s, size1: s * (1 + o.grow), color: col, intensity: o.alpha * 1.4 * fa }); }, update() {}, draw(c, f) { fa = f; }, clear() { A.gpu.clear(); } }; }
    let im = null;
    return {
      add(x, y, vx, vy, s, life) { if (ps.length < o.max) ps.push({ x, y, vx, vy, s, life, age: 0, rot: R(0, TAU) }); },
      update(dt) {
        const d = Math.max(0, 1 - o.drag * dt);
        for (let i = ps.length - 1; i >= 0; i--) {
          const p = ps[i]; p.age += dt;
          if (p.age >= p.life) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
          p.vy -= o.buoy * A.K * dt; p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt;
        }
      },
      draw(c, fa) {
        im = im || A.sprite({ s: 'puff', c: col }, 128);
        for (const p of ps) {
          const t = p.age / p.life, d = p.s * (1 + o.grow * t) * 1.28;
          c.globalAlpha = Math.sin(Math.PI * Math.min(1, t * 1.2)) * o.alpha * fa;
          c.drawImage(im, p.x - d / 2, p.y - d / 2, d, d);
        }
        c.globalAlpha = 1;
      },
      clear() { ps.length = 0; },
    };
  }
  /* Sparks: short glowing streaks with gravity */
  function Sparks(A) {
    const ps = [];
    if (A.gpu) { let fa = 0; return { ps, add(x, y, vx, vy, life, col, w = 2, g = 500, drag = 1) { A.gpu.emit('spark', { x, y, vx, vy, gy: g * A.K, drag, life, size: w * A.K * 1.3, color: col, intensity: 3 * fa }); }, update() {}, draw(c, f) { fa = f; }, clear() {} }; }
    return {
      ps,
      add(x, y, vx, vy, life, col, w = 2, g = 500, drag = 1) { if (ps.length < 400) ps.push({ x, y, vx, vy, life, age: 0, col, w, g, drag }); },
      update(dt) {
        for (let i = ps.length - 1; i >= 0; i--) {
          const p = ps[i]; p.age += dt;
          if (p.age >= p.life) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
          const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy = p.vy * d + p.g * A.K * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        }
      },
      draw(c, fa) {
        c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
        for (const p of ps) {
          const t = p.age / p.life; c.globalAlpha = (1 - t) * fa; c.strokeStyle = p.col; c.lineWidth = p.w * A.K * (1 - t * 0.6);
          c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); c.stroke();
        }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      },
      clear() { ps.length = 0; },
    };
  }
  /* small offscreen canvas helper (pre-rendered static art) */
  function offscreen(w, h, fn) { const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.ceil(w)); cv.height = Math.max(1, Math.ceil(h)); fn(cv.getContext('2d'), cv.width, cv.height); return cv; }

  /* ---------- illustration kit ----------
     Props are painted once into offscreen canvases (layered gradients, inner shadows, rim light,
     specular, grain) and only blitted per frame. Art is rebuilt when its size or the DPR changes.
     Shape paths are functions P(c) that ADD subpaths (no beginPath), so they can be reused for
     fills, clips and the inner-shadow trick. shadowBlur is fine here: these are not the main layer. */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function Art(A) {
    const m = new Map();
    return (name, w, h, fn, tag = '') => { // tag: anything else the art depends on (e.g. its position)
      const d = A.DPR, key = `${Math.round(w)}x${Math.round(h)}@${d.toFixed(3)}${tag}`;
      let e = m.get(name);
      if (!e || e.key !== key) e = { key, cv: offscreen(w * d, h * d, c => { c.scale(d, d); c.__d = d; c.__w = w; c.__h = h; c.lineCap = 'round'; c.lineJoin = 'round'; fn(c, w, h); }) }, m.set(name, e);
      return e.cv;
    };
  }
  const dpr = c => c.__d || 1;
  const fontsTag = () => (typeof document !== 'undefined' && document.fonts?.check('italic 500 20px "Playfair Display"') ? '+f' : ''); // repaint lettering once web fonts load
  function fillP(c, P, style, comp) { c.save(); if (comp) c.globalCompositeOperation = comp; c.beginPath(); P(c); c.fillStyle = style; c.fill(); c.restore(); }
  /* soft shading on the INSIDE of a shape: the blurred shadow of everything outside it.
     Offset it to get a one-sided rim light / occlusion (e.g. dx,dy = +3,+3 lights the top-left edge). */
  let scratch = null; // mask canvas for inner(): 'everything outside the shape', so overlapping lobes work too
  function inner(c, P, col, blur, dx = 0, dy = 0) {
    const d = dpr(c), W = c.canvas.width, H = c.canvas.height, BIG = W + H + 1000;
    if (!scratch) scratch = document.createElement('canvas');
    if (scratch.width < W || scratch.height < H) { scratch.width = Math.max(scratch.width, W); scratch.height = Math.max(scratch.height, H); }
    const m = scratch.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, scratch.width, scratch.height);
    m.fillStyle = '#000'; m.fillRect(0, 0, W, H);
    m.setTransform(c.getTransform()); m.globalCompositeOperation = 'destination-out'; m.beginPath(); P(m); m.fill();
    c.save(); c.beginPath(); P(c); c.clip();
    c.setTransform(1, 0, 0, 1, 0, 0); c.shadowColor = col; c.shadowBlur = blur * d; c.shadowOffsetX = dx * d + BIG; c.shadowOffsetY = dy * d;
    c.drawImage(scratch, 0, 0, W, H, -BIG, 0, W, H);
    c.restore();
  }
  /* paint anything clipped to a shape */
  function within(c, P, fn) { c.save(); c.beginPath(); P(c); c.clip(); fn(c); c.restore(); }
  function sheen(c, P, style, comp = 'source-over', a = 1) { within(c, P, c => { c.globalCompositeOperation = comp; c.globalAlpha = a; c.fillStyle = style; c.fillRect(-5e3, -5e3, 1e4, 1e4); }); }
  /* blurred drop shadow of a shape (cast onto whatever is behind) */
  function drop(c, P, col, blur, dx = 0, dy = 0) {
    const d = dpr(c); c.save(); c.shadowColor = col; c.shadowBlur = blur * d; c.shadowOffsetX = dx * d + 1e4 * d; c.shadowOffsetY = dy * d;
    c.translate(-1e4, 0); c.beginPath(); P(c); c.fillStyle = '#000'; c.fill(); c.restore();
  }
  /* soft elliptical shadow where an object meets the ground */
  function contact(c, x, y, rx, ry, a = 0.6, col = '0,0,0') {
    c.save(); c.translate(x, y); c.scale(1, ry / rx);
    c.fillStyle = rad(c, 0, 0, 0, rx, [`rgba(${col},${a})`, [0.45, `rgba(${col},${a * 0.5})`], `rgba(${col},0)`]);
    c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill(); c.restore();
  }
  /* soft specular highlight (an ellipse that fades out) */
  function spec(c, x, y, rx, ry, rot = 0, a = 0.9, col = '255,255,255') {
    if (!(rx > 0) || !(ry > 0)) return;
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(1, ry / rx);
    c.fillStyle = rad(c, 0, 0, 0, rx, [`rgba(${col},${a})`, [0.3, `rgba(${col},${a * 0.55})`], `rgba(${col},0)`]);
    c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill(); c.restore();
  }
  /* fine wavy grain (wood, brushed metal, cardboard), drawn into the current clip */
  function grain(c, rnd, x0, y0, w, h, n, col, lw, wav = 0.02, ang = 0) {
    c.save(); c.translate(x0 + w / 2, y0 + h / 2); c.rotate(ang); c.strokeStyle = col; c.lineWidth = lw;
    const L = Math.hypot(w, h);
    for (let i = 0; i < n; i++) {
      const y = (rnd() - 0.5) * L, a = rnd() * 0.5 + 0.2, ph = rnd() * TAU, f = 3 + rnd() * 6;
      c.globalAlpha = a; c.beginPath();
      for (let k = 0; k <= 24; k++) { const u = k / 24, x = (u - 0.5) * L; c.lineTo(x, y + Math.sin(u * f + ph) * L * wav); }
      c.stroke();
    }
    c.restore();
  }
  function speckle(c, rnd, x0, y0, w, h, n, cols, r0, r1) {
    for (let i = 0; i < n; i++) { c.fillStyle = cols[(rnd() * cols.length) | 0]; c.beginPath(); c.arc(x0 + rnd() * w, y0 + rnd() * h, r0 + rnd() * (r1 - r0), 0, TAU); c.fill(); }
  }
  /* metals as stops across a surface (dark core, bright reflection band, rim) */
  const GOLD = ['#2e1d04', '#7a5414', '#d9a83a', '#fff1bd', '#e8c25a', '#9a6e1c', '#c8962e', '#3a2606'];
  const BRASS = ['#2a1c08', '#6e5020', '#c79a48', '#f6e2a6', '#b8893a', '#6a4a18', '#a8823c', '#2a1a08'];
  const STEEL = ['#1e2228', '#565f6c', '#aeb8c6', '#f2f6fb', '#c6ced9', '#6d7684', '#9aa4b2', '#2a2f36'];
  const metal = (c, x0, y0, x1, y1, pal) => lin(c, x0, y0, x1, y1, pal);
  /* a cut gem: dark girdle, coloured body, table facets, a hot specular */
  function gem(c, x, y, r, col, dark, hi = '#ffffff') {
    c.save(); c.translate(x, y);
    contact(c, r * 0.1, r * 0.25, r * 1.25, r * 1.1, 0.55);
    c.fillStyle = rad(c, 0, 0, 0, r, [hi, [0.25, col], [0.8, dark], '#05030a'], -r * 0.3, -r * 0.35); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = Math.max(0.5, r * 0.07); c.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; c.moveTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45); c.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95); }
    c.stroke(); c.beginPath(); for (let i = 0; i <= 8; i++) { const a = (i / 8) * TAU + 0.2; c.lineTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45); } c.strokeStyle = 'rgba(255,255,255,0.45)'; c.stroke();
    spec(c, -r * 0.35, -r * 0.4, r * 0.38, r * 0.22, -0.6, 1);
    c.fillStyle = 'rgba(255,255,255,0.95)'; c.beginPath(); c.arc(-r * 0.38, -r * 0.42, r * 0.1, 0, TAU); c.fill();
    c.restore();
  }
  /* recolour a pre-rendered canvas to one flat colour, keeping its alpha (for light that changes colour) */
  function Tint() {
    const cv = document.createElement('canvas'), c = cv.getContext('2d');
    return (src, col) => {
      if (cv.width !== src.width || cv.height !== src.height) { cv.width = src.width; cv.height = src.height; }
      c.globalCompositeOperation = 'copy'; c.drawImage(src, 0, 0);
      c.globalCompositeOperation = 'source-in'; c.fillStyle = col; c.fillRect(0, 0, cv.width, cv.height);
      return cv;
    };
  }
  /* blit a pre-rendered canvas centred at (x,y) with its CSS size */
  function put(c, cv, x, y, w, h, rot = 0, sx = 1, sy = 1, a = 1) {
    if (a <= 0) return;
    c.save(); c.globalAlpha *= a; c.translate(x, y); if (rot) c.rotate(rot); if (sx !== 1 || sy !== 1) c.scale(sx, sy);
    c.drawImage(cv, -w / 2, -h / 2, w, h); c.restore();
  }

  /* =================================================================
     1  Notting Hill — the blue door swings open, warm light spills out
     ================================================================= */
  /* A London townhouse entrance at night: rusticated stucco, pilasters and an arched fanlight with
     sunburst glazing bars, stone steps and iron railings; a gloss-blue four-panel door with brass.
     Painted once; the leaf is drawn in perspective strips as it swings into a lamplit hall. */
  function paintFacade(c, L) {
    const { x, x0, w, h, y0, yb, fr, bot, s } = L, rnd = rng(41);
    const wx0 = x0 - w * 1.15, wx1 = x0 + w * 2.15, wy0 = y0 - fr - w * 0.75;
    // rusticated stucco wall, fading into the night
    c.save();
    c.fillStyle = lin(c, 0, wy0, 0, bot, ['#8d8a86', '#a7a39c', '#8f8b84']); c.fillRect(wx0, wy0, wx1 - wx0, bot - wy0);
    c.strokeStyle = 'rgba(40,40,48,0.45)'; c.lineWidth = Math.max(1, w * 0.012);
    for (let yy = yb - w * 0.2; yy > wy0; yy -= w * 0.2) { c.beginPath(); c.moveTo(wx0, yy); c.lineTo(wx1, yy); c.stroke(); }
    c.strokeStyle = 'rgba(255,250,240,0.25)'; c.lineWidth = Math.max(0.6, w * 0.006);
    for (let yy = yb - w * 0.2 + w * 0.015; yy > wy0; yy -= w * 0.2) { c.beginPath(); c.moveTo(wx0, yy); c.lineTo(wx1, yy); c.stroke(); }
    speckle(c, rnd, wx0, wy0, wx1 - wx0, bot - wy0, 900, ['rgba(0,0,0,0.08)', 'rgba(255,255,255,0.06)'], 0.4, 1.6);
    c.globalCompositeOperation = 'destination-in'; // vignette the wall away
    c.fillStyle = rad(c, x, y0 + h * 0.25, w * 0.6, w * 1.75, ['rgba(0,0,0,1)', [0.55, 'rgba(0,0,0,0.55)'], 'rgba(0,0,0,0)']); c.fillRect(wx0, wy0, wx1 - wx0, bot - wy0);
    c.restore();
    // pilasters with capitals and bases
    for (const sd of [-1, 1]) {
      const px = sd < 0 ? x0 - w * 0.24 : x0 + w * 1.04, pw = w * 0.2;
      const P = c => c.rect(px, y0 - fr * 0.2, pw, yb - y0 + fr * 0.2);
      fillP(c, P, lin(c, px, 0, px + pw, 0, ['#b9b4aa', '#ece7dc', '#f4f0e6', '#d7d1c4', '#9d978b']));
      inner(c, P, 'rgba(60,60,70,0.45)', w * 0.03, -w * 0.01, 0);
      c.fillStyle = lin(c, 0, y0 - fr * 0.32, 0, y0 - fr * 0.12, ['#f7f3ea', '#c8c2b4']); c.fillRect(px - w * 0.03, y0 - fr * 0.32, pw + w * 0.06, fr * 0.14);
      c.fillStyle = 'rgba(40,40,50,0.35)'; c.fillRect(px - w * 0.03, y0 - fr * 0.18, pw + w * 0.06, fr * 0.04);
      c.fillStyle = lin(c, 0, yb - w * 0.12, 0, yb, ['#ddd7ca', '#a8a294']); c.fillRect(px - w * 0.025, yb - w * 0.12, pw + w * 0.05, w * 0.12);
    }
    // entablature and cornice over the arch
    const ey = y0 - fr - w * 0.12;
    c.fillStyle = lin(c, 0, ey - w * 0.16, 0, ey + w * 0.04, ['#f8f4ec', '#e2dccf', '#bdb7a9']); c.fillRect(x0 - w * 0.32, ey - w * 0.12, w * 1.64, w * 0.16);
    c.fillStyle = lin(c, 0, ey - w * 0.2, 0, ey - w * 0.1, ['#fbf8f2', '#d0cabb']); c.fillRect(x0 - w * 0.38, ey - w * 0.2, w * 1.76, w * 0.08);
    c.fillStyle = 'rgba(20,22,30,0.4)'; c.fillRect(x0 - w * 0.38, ey - w * 0.12, w * 1.76, w * 0.03);
    for (let i = 0; i < 14; i++) { c.fillStyle = 'rgba(40,40,50,0.3)'; c.fillRect(x0 - w * 0.3 + i * w * 0.12, ey - w * 0.09, w * 0.05, w * 0.04); } // dentils
    // the arch: moulded archivolt and keystone
    const arch = c => { c.moveTo(x0 - w * 0.06, y0); c.arc(x, y0, fr + w * 0.06, Math.PI, 0); c.lineTo(x0 + w * 1.06, yb); c.lineTo(x0 - w * 0.06, yb); c.closePath(); };
    fillP(c, arch, lin(c, x0, 0, x0 + w, 0, ['#d9d3c6', '#f2ede3', '#d2ccbe']));
    c.lineWidth = w * 0.025; c.strokeStyle = 'rgba(60,60,70,0.35)'; c.beginPath(); c.arc(x, y0, fr + w * 0.03, Math.PI, 0); c.stroke();
    const kp = c => { c.moveTo(x - w * 0.07, y0 - fr - w * 0.08); c.lineTo(x + w * 0.07, y0 - fr - w * 0.08); c.lineTo(x + w * 0.05, y0 - fr + w * 0.04); c.lineTo(x - w * 0.05, y0 - fr + w * 0.04); c.closePath(); };
    fillP(c, kp, lin(c, x - w * 0.07, 0, x + w * 0.07, 0, ['#cfc9bb', '#faf6ee', '#bdb6a8'])); inner(c, kp, 'rgba(50,50,60,0.4)', w * 0.02, -w * 0.006, -w * 0.006);
    // the opening (dark until the door opens), fanlight glass at night
    const open = c => { c.moveTo(x0, yb); c.lineTo(x0, y0); c.arc(x, y0, fr, Math.PI, 0); c.lineTo(x0 + w, yb); c.closePath(); };
    fillP(c, open, '#07060a');
    inner(c, open, 'rgba(0,0,0,0.9)', w * 0.08, 0, w * 0.03);
    c.beginPath(); c.moveTo(x0 + w * 0.04, y0); c.arc(x, y0, fr * 0.92, Math.PI, 0); c.closePath();
    c.fillStyle = lin(c, x - fr, y0 - fr, x + fr, y0, ['#28344a', '#3c4a62', '#1a2232']); c.fill();
    paintFanBars(c, x, y0, fr, w);
    // a London street-name plate on the wall above the door
    const sw = w * 2.3, sh = w * 0.4, sx0 = x - sw / 2, sy0 = y0 - fr - w * 0.72;
    const plate = c => { const r = sh * 0.08; c.moveTo(sx0 + r, sy0); c.arcTo(sx0 + sw, sy0, sx0 + sw, sy0 + sh, r); c.arcTo(sx0 + sw, sy0 + sh, sx0, sy0 + sh, r); c.arcTo(sx0, sy0 + sh, sx0, sy0, r); c.arcTo(sx0, sy0, sx0 + sw, sy0, r); c.closePath(); };
    drop(c, plate, 'rgba(0,0,0,0.5)', w * 0.03, w * 0.01, w * 0.02);
    fillP(c, plate, lin(c, sx0, sy0, sx0 + sw, sy0 + sh, ['#ffffff', '#ecebe6', '#d6d4cc']));
    c.strokeStyle = '#141414'; c.lineWidth = sh * 0.05; c.strokeRect(sx0 + sh * 0.08, sy0 + sh * 0.08, sw - sh * 0.16, sh - sh * 0.16);
    c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = '#141414'; c.font = `700 ${sh * 0.36}px Inter, "Helvetica Neue", Arial, sans-serif`;
    if (c.letterSpacing !== undefined) c.letterSpacing = `${sh * 0.02}px`;
    // the couple's own street: name in black, the wedding date in red where the postcode would be
    const SF = px => `700 ${px}px Inter, "Helvetica Neue", Arial, sans-serif`, pad = sh * 0.3, gap = sh * 0.35;
    c.font = SF(sh * 0.28); const codeW = c.measureText('DEC05').width;
    const codeX = sx0 + sw - pad - codeW / 2, nameRoom = sw - pad * 2 - codeW - gap;
    c.font = SF(sh * 0.32); const nameS = Math.min(1, nameRoom / c.measureText('NISHIMURA HILL').width);
    c.font = SF(sh * 0.32 * nameS); c.fillText('NISHIMURA HILL', sx0 + pad + nameRoom / 2, sy0 + sh * 0.52);
    c.fillStyle = '#c81e1e'; c.font = SF(sh * 0.28); c.fillText('DEC05', codeX, sy0 + sh * 0.53);
    if (c.letterSpacing !== undefined) c.letterSpacing = '0px';
    for (const sx of [sx0 + sh * 0.04, sx0 + sw - sh * 0.04]) { c.fillStyle = '#9a9a96'; c.beginPath(); c.arc(sx, sy0 + sh / 2, sh * 0.025, 0, TAU); c.fill(); }
    // steps and railings
    const st = [[yb, yb + h * 0.05, w * 0.2], [yb + h * 0.05, bot + 2, w * 0.36]];
    for (const [ya, yz, ov] of st) {
      const tp = c => c.rect(x0 - ov, ya, w + ov * 2, h * 0.012);
      fillP(c, tp, lin(c, 0, ya, 0, ya + h * 0.012, ['#e4dfd4', '#b5afa2']));
      const fp = c => c.rect(x0 - ov, ya + h * 0.012, w + ov * 2, yz - ya - h * 0.012);
      fillP(c, fp, lin(c, 0, ya, 0, yz, ['#a49e92', '#6e6a62']));
      within(c, fp, c => speckle(c, rnd, x0 - ov, ya, w + ov * 2, yz - ya, 140, ['rgba(0,0,0,0.15)', 'rgba(255,255,255,0.08)'], 0.4, 1.2));
      contact(c, x, ya + h * 0.014, w * 0.7, h * 0.012, 0.35);
    }
    const rx0 = s > 0 ? x0 + w * 1.32 : x0 - w * 0.32, rdir = s > 0 ? 1 : -1;
    for (let i = 0; i < 6; i++) {
      const rx = rx0 + rdir * i * w * 0.14, ry0 = yb - h * 0.42, ry1 = bot;
      c.fillStyle = lin(c, rx - w * 0.015, 0, rx + w * 0.015, 0, ['#05060a', '#3a4050', '#0a0c12']); c.fillRect(rx - w * 0.012, ry0, w * 0.024, ry1 - ry0);
      c.beginPath(); c.moveTo(rx, ry0 - w * 0.09); c.lineTo(rx + w * 0.03, ry0 - w * 0.02); c.lineTo(rx, ry0 + w * 0.005); c.lineTo(rx - w * 0.03, ry0 - w * 0.02); c.closePath(); c.fillStyle = '#1a1e28'; c.fill();
    }
    c.fillStyle = '#0c0e14'; c.fillRect(Math.min(rx0, rx0 + rdir * w * 0.7) - w * 0.02, yb - h * 0.38, w * 0.74, w * 0.03); c.fillRect(Math.min(rx0, rx0 + rdir * w * 0.7) - w * 0.02, bot - h * 0.06, w * 0.74, w * 0.025);
  }
  function paintFanBars(c, x, y0, fr, w) {
    c.strokeStyle = '#f2ede2'; c.lineWidth = w * 0.022; c.beginPath();
    for (let i = 1; i < 8; i++) { const a = Math.PI + (i * Math.PI) / 8; c.moveTo(x + Math.cos(a) * fr * 0.3, y0 + Math.sin(a) * fr * 0.3); c.lineTo(x + Math.cos(a) * fr * 0.92, y0 + Math.sin(a) * fr * 0.92); }
    c.moveTo(x + fr * 0.3, y0); c.arc(x, y0, fr * 0.3, 0, Math.PI, true); c.moveTo(x + fr * 0.62, y0); c.arc(x, y0, fr * 0.62, 0, Math.PI, true); c.stroke();
    c.fillStyle = lin(c, 0, y0 - w * 0.03, 0, y0 + w * 0.04, ['#faf6ee', '#c9c3b5']); c.fillRect(x - fr, y0 - w * 0.025, fr * 2, w * 0.06); // transom
  }
  /* the lamplit hall seen through the doorway: warm walls, a pendant lamp, chequered tiles in perspective */
  function paintHall(c, L) {
    const { x, x0, w, h, y0, yb, fr } = L, vy = y0 + h * 0.5;
    c.fillStyle = lin(c, 0, y0 - fr, 0, yb, ['#ffd99a', '#f0b060', '#c87a38']); c.fillRect(x0, y0 - fr, w, h + fr);
    c.fillStyle = rad(c, x, y0 + h * 0.18, 0, h * 0.7, ['rgba(255,250,225,1)', 'rgba(255,214,150,0.6)', 'rgba(120,60,20,0)']); c.fillRect(x0, y0 - fr, w, h + fr);
    c.fillStyle = 'rgba(120,60,25,0.35)'; c.fillRect(x - w * 0.18, y0 + h * 0.08, w * 0.36, h * 0.44); // a far doorway
    c.fillStyle = 'rgba(255,240,200,0.55)'; c.fillRect(x - w * 0.14, y0 + h * 0.11, w * 0.28, h * 0.4);
    c.strokeStyle = 'rgba(70,35,10,0.6)'; c.lineWidth = w * 0.01; c.beginPath(); c.moveTo(x, y0 - fr * 0.2); c.lineTo(x, y0 + h * 0.06); c.stroke();
    c.fillStyle = '#fff6dc'; c.beginPath(); c.ellipse(x, y0 + h * 0.08, w * 0.06, w * 0.035, 0, 0, TAU); c.fill();
    // tiles: rows that converge on the far wall
    const fy = y0 + h * 0.52;
    for (let r = 0; r < 9; r++) {
      const v0 = r / 9, v1 = (r + 1) / 9, ya = fy + (yb - fy) * v0 * v0, yz = fy + (yb - fy) * v1 * v1;
      for (let k = -6; k < 6; k++) {
        if ((k + r) % 2) continue;
        const sp = (v) => w * (0.25 + 0.85 * v * v);
        c.beginPath(); c.moveTo(x + k * sp(v0) / 6, ya); c.lineTo(x + (k + 1) * sp(v0) / 6, ya); c.lineTo(x + (k + 1) * sp(v1) / 6, yz); c.lineTo(x + k * sp(v1) / 6, yz); c.closePath();
        c.fillStyle = 'rgba(40,20,10,0.55)'; c.fill();
      }
    }
    c.fillStyle = lin(c, 0, fy, 0, yb, ['rgba(255,220,160,0.25)', 'rgba(255,220,160,0)']); c.fillRect(x0, fy, w, yb - fy);
    void vy;
  }
  /* the door leaf, face on (w × h), knob on the free edge (right unless mirrored) */
  function paintDoorLeaf(c, w, h, mirror) {
    c.save(); if (mirror) { c.translate(w, 0); c.scale(-1, 1); }
    const rnd = rng(43);
    c.fillStyle = lin(c, 0, 0, w, 0, ['#173c74', '#2458a4', '#2a63b4', '#1d4c90', '#133260']); c.fillRect(0, 0, w, h);
    grain(c, rnd, 0, 0, w, h, 30, 'rgba(0,10,30,0.18)', 0.8, 0.003, Math.PI / 2);
    const panel = (u0, v0, u1, v1) => { // raised & fielded: four bevels around a flat field
      const X0 = u0 * w, Y0 = v0 * h, X1 = u1 * w, Y1 = v1 * h, b = w * 0.055;
      const q = (pts, col) => { c.beginPath(); pts.forEach(([a, d], i) => (i ? c.lineTo(a, d) : c.moveTo(a, d))); c.closePath(); c.fillStyle = col; c.fill(); };
      c.fillStyle = 'rgba(5,15,35,0.55)'; c.fillRect(X0 - w * 0.012, Y0 - w * 0.012, X1 - X0 + w * 0.024, Y1 - Y0 + w * 0.024); // moulding shadow
      q([[X0, Y0], [X1, Y0], [X1 - b, Y0 + b], [X0 + b, Y0 + b]], '#3d78c8');
      q([[X0, Y0], [X0 + b, Y0 + b], [X0 + b, Y1 - b], [X0, Y1]], '#3470bc');
      q([[X1, Y0], [X1, Y1], [X1 - b, Y1 - b], [X1 - b, Y0 + b]], '#163a70');
      q([[X0, Y1], [X0 + b, Y1 - b], [X1 - b, Y1 - b], [X1, Y1]], '#112e5a');
      c.fillStyle = lin(c, X0, Y0, X1, Y1, ['#2c66b6', '#2456a0', '#1c4688']); c.fillRect(X0 + b, Y0 + b, X1 - X0 - 2 * b, Y1 - Y0 - 2 * b);
      c.strokeStyle = 'rgba(160,200,255,0.35)'; c.lineWidth = Math.max(0.6, w * 0.006); c.strokeRect(X0 + b, Y0 + b, X1 - X0 - 2 * b, Y1 - Y0 - 2 * b);
    };
    panel(0.12, 0.06, 0.46, 0.44); panel(0.54, 0.06, 0.88, 0.44); panel(0.12, 0.6, 0.46, 0.94); panel(0.54, 0.6, 0.88, 0.94);
    // gloss: a long soft reflection down the leaf
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = lin(c, w * 0.15, 0, w * 0.4, 0, ['rgba(120,160,220,0)', 'rgba(140,180,240,0.16)', 'rgba(120,160,220,0)']); c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    // brass: letter plate, knob, knocker, keyhole escutcheon
    const brass = (x0, y0, x1, y1) => metal(c, x0, y0, x1, y1, BRASS);
    c.fillStyle = brass(w * 0.32, 0, w * 0.68, 0); c.fillRect(w * 0.32, h * 0.495, w * 0.36, h * 0.05);
    c.fillStyle = '#1a1206'; c.fillRect(w * 0.35, h * 0.513, w * 0.3, h * 0.014);
    c.fillStyle = 'rgba(255,240,200,0.6)'; c.fillRect(w * 0.33, h * 0.497, w * 0.34, h * 0.004);
    const kx = w * 0.84, ky = h * 0.53, kr = w * 0.05;
    contact(c, kx + kr * 0.3, ky + kr * 0.5, kr * 1.4, kr * 0.9, 0.5);
    c.beginPath(); c.arc(kx, ky, kr, 0, TAU); c.fillStyle = rad(c, kx, ky, 0, kr, ['#fff4c8', '#d9b050', '#6a4a14'], kx - kr * 0.35, ky - kr * 0.4); c.fill();
    spec(c, kx - kr * 0.35, ky - kr * 0.4, kr * 0.3, kr * 0.18, -0.5, 0.9);
    const nx = w * 0.5, ny = h * 0.29, nr = w * 0.075;
    c.beginPath(); c.ellipse(nx, ny - nr * 0.9, nr * 0.32, nr * 0.42, 0, 0, TAU); c.fillStyle = brass(nx - nr, 0, nx + nr, 0); c.fill();
    contact(c, nx + nr * 0.2, ny + nr * 0.3, nr * 1.2, nr * 1.1, 0.45);
    c.lineWidth = nr * 0.28; c.strokeStyle = brass(nx - nr, ny - nr, nx + nr, ny + nr); c.beginPath(); c.arc(nx, ny, nr, 0, TAU); c.stroke();
    c.lineWidth = nr * 0.06; c.strokeStyle = 'rgba(255,245,210,0.7)'; c.beginPath(); c.arc(nx, ny, nr * 1.05, Math.PI * 1.1, Math.PI * 1.55); c.stroke();
    c.fillStyle = brass(kx - kr, 0, kx + kr, 0); c.beginPath(); c.ellipse(kx, h * 0.6, kr * 0.4, kr * 0.65, 0, 0, TAU); c.fill(); c.fillStyle = '#0e0a04'; c.fillRect(kx - kr * 0.08, h * 0.6 - kr * 0.25, kr * 0.16, kr * 0.4);
    c.restore();
    c.strokeStyle = 'rgba(5,14,32,0.9)'; c.lineWidth = Math.max(1, w * 0.012); c.strokeRect(0, 0, w, h);
  }
  /* ---------- the monogram's heartbeat (Notting Hill): every 8–12 s a "ba-dum" — styles.css plays the pulse,
     aura and the spark where the T threads through the N (.fx-spark); here we time it and, on the second
     beat, spray a few warm GPU sparks from that crossing so they bloom out past the gold strokes ---------- */
  def('heartbeat', (A, o) => {
    const mark = document.querySelector('.mark'), logo = document.querySelector('.logo');
    const CROSS = [(705 + 30) / 1290, (497 + 30) / 1150]; // the crossing, as a fraction of the logo's viewBox
    let t = 0, next = o.first ?? R(3.5, 5), sparkAt = -1, clearAt = -1;
    const beat = () => { mark.classList.remove('beat'); void mark.offsetWidth; mark.classList.add('beat'); };
    return {
      update(dt) {
        t += dt;
        if (this.ending) { if (clearAt > 0) { mark.classList.remove('beat'); clearAt = -1; } return; }
        if (t >= next && this.fa > 0.95) { beat(); sparkAt = t + 0.4; clearAt = t + 2.8; next = t + R(o.every?.[0] ?? 8, o.every?.[1] ?? 12); }
        if (sparkAt > 0 && t >= sparkAt) {
          sparkAt = -1;
          const r = logo.getBoundingClientRect();
          A.burst(r.left + r.width * CROSS[0], r.top + r.height * CROSS[1], { c: ['#ffe2b0', '#ffb3c8', '#fff4dc'], n: [24, 34], speed: [140, 380], g: -40, drag: 2.2, life: [0.6, 1.3], size: [5, 11] });
        }
        if (clearAt > 0 && t >= clearAt) { mark.classList.remove('beat'); clearAt = -1; }
      },
      draw() {},
    };
  });

  /* Goblet of Fire: Priori Incantatem on the monogram. A green spark fizzes at the N's left tail and a red one at
     the T's right tail; each shoots a crackling beam and they lock at the middle in a struggling golden bead that
     sprays sparks, throws off shock rings, and keeps popping out blue souls that fly off round the scene. Drawn in the
     .props SVG (index.html), which shares the logo's viewBox, so it sits ON the letters; the sparks are GPU particles. */
  def('priori', (A, o) => {
    const NS = 'http://www.w3.org/2000/svg', host = document.querySelector('.props'), logo = document.querySelector('.logo');
    const TIP_N = [235, 605], TIP_T = [1222, 460], DIR = [TIP_T[0] - TIP_N[0], TIP_T[1] - TIP_N[1]];
    const BEAM = { n: ['#22ff66', '#8affaa', '#effff2'], t: ['#ff2626', '#ff8a70', '#fff2ea'] };
    const SPARK = { n: ['#5dff8c', '#c8ffd6', '#1fe060'], t: ['#ff5a4a', '#ffd0c6', '#ff2020'] };
    const el = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent?.appendChild(e); return e; };
    const root = el('g', { class: 'fx-priori', opacity: 0 }, host);
    root.innerHTML = `
      <defs>
        <radialGradient id="pri-bead"><stop offset="0" stop-color="#fffdf2"/><stop offset="0.3" stop-color="#ffe7a0" stop-opacity="0.9"/><stop offset="0.65" stop-color="#ffb43c" stop-opacity="0.35"/><stop offset="1" stop-color="#ff9a20" stop-opacity="0"/></radialGradient>
        <radialGradient id="pri-fn"><stop offset="0" stop-color="#f2fff4"/><stop offset="0.3" stop-color="#4dff86" stop-opacity="0.8"/><stop offset="1" stop-color="#00ff55" stop-opacity="0"/></radialGradient>
        <radialGradient id="pri-ft"><stop offset="0" stop-color="#fff4f0"/><stop offset="0.3" stop-color="#ff4a3a" stop-opacity="0.8"/><stop offset="1" stop-color="#ff1a1a" stop-opacity="0"/></radialGradient>
        <filter id="pri-blur" filterUnits="userSpaceOnUse" x="-400" y="-400" width="2100" height="1950"><feGaussianBlur stdDeviation="12"/></filter>
      </defs>`;
    const ringsG = el('g', {}, root), art = Art(A);
    const beam = k => { const g = el('g', {}, root); return { g,
      glow: el('path', { fill: 'none', stroke: BEAM[k][0], 'stroke-width': 72, 'stroke-linecap': 'round', filter: 'url(#pri-blur)', opacity: 0.8 }, g),
      mid: el('path', { fill: 'none', stroke: BEAM[k][1], 'stroke-width': 19, 'stroke-linecap': 'round', opacity: 0.9 }, g),
      core: el('path', { fill: 'none', stroke: BEAM[k][2], 'stroke-width': 7, 'stroke-linecap': 'round' }, g),
      // stray filaments of the spell crackling round the beam
      arcs: [0, 1].map(() => el('path', { fill: 'none', stroke: BEAM[k][1], 'stroke-width': 2.5, 'stroke-linecap': 'round' }, g)) }; };
    const bN = beam('n'), bT = beam('t');
    const flare = (id, [x, y]) => { const g = el('g', {}, root), s = el('g', {}, g); g.setAttribute('transform', `translate(${x} ${y})`); el('circle', { r: 90, fill: `url(#${id})` }, s);
      el('path', { d: 'M0,-60 C4,-10 10,-4 60,0 C10,4 4,10 0,60 C-4,10 -10,4 -60,0 C-10,-4 -4,-10 0,-60Z', fill: '#fffdf6' }, s); return s; };
    const fN = flare('pri-fn', TIP_N), fT = flare('pri-ft', TIP_T);
    const beadGlow = el('circle', { fill: 'url(#pri-bead)' }, root), bead = el('circle', { fill: '#fffaf0' }, root);

    const toScreen = ([x, y]) => { const r = logo.getBoundingClientRect(); return [r.left + (x + 30) / 1290 * r.width, r.top + (y + 30) / 1150 * r.height]; };
    const lerp = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
    // a crackling line from `from` to `to`: wavering, pinned at both ends, re-jittered every frame
    const path = (from, to, t, seed, amp = 1) => {
      const dx = to[0] - from[0], dy = to[1] - from[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, N = 26;
      let d = '';
      for (let i = 0; i <= N; i++) {
        const u = i / N, env = Math.sqrt(Math.sin(Math.PI * u)), w = (Math.sin(u * 11 + t * 21 + seed) * 7 + Math.sin(u * 27 - t * 37 + seed * 2) * 3.5 + (Math.random() - 0.5) * 9) * env * amp;
        d += `${i ? 'L' : 'M'}${(from[0] + dx * u + nx * w).toFixed(1)},${(from[1] + dy * u + ny * w).toFixed(1)}`;
      }
      return d;
    };
    const setBeam = (b, from, to, t, seed, a) => {
      const d = path(from, to, t, seed);
      for (const p of [b.glow, b.mid, b.core]) p.setAttribute('d', d);
      const surge = 0.85 + 0.3 * Math.random(); // the beams pulse and surge every frame
      b.glow.setAttribute('stroke-width', (72 * surge).toFixed(1)); b.mid.setAttribute('stroke-width', (19 * surge).toFixed(1));
      b.arcs.forEach((p, i) => { p.setAttribute('d', path(from, to, t * 1.7, seed + 5 + i * 3, 4.5)); p.setAttribute('opacity', (Math.random() < 0.7 ? R(0.3, 0.9) : 0).toFixed(2)); });
      b.g.setAttribute('opacity', a.toFixed(3));
    };

    // shock rings live while the beams are locked; souls (screen space, on the scene canvas) outlive the cast
    const rings = [], souls = [];
    const SOUL = ['#eaf7ff', '#5cc4ff', '#1f6dff'];
    const addSoul = J => {
      const [x, y] = toScreen(J), K = G(A).K, a = R(0, TAU);
      souls.push({ x, y, h: a, sp: R(240, 380) * K, age: 0, life: R(3.5, 5), ph: R(0, TAU), turn: R(1.2, 2.2) * (Math.random() < 0.5 ? -1 : 1), size: R(16, 24) * K, trail: [] });
      // the pop: a burst of blue sparks and a quick ring of light
      A.burst(x, y, { c: SOUL, n: [12, 18], speed: [140, 360], g: 0, drag: 3, life: [0.3, 0.7], size: [3, 8] });
    };
    // one cast: sparks 0–0.7 s, beams fly 0.7–1.15, locked and fighting until 5.6, all fades by 6.6
    const T_SHOOT = 0.7, T_MEET = 1.15, T_FADE = 5.6, T_END = 6.6;
    let t = 0, next = o.first ?? R(4.5, 6), cast = -1, fizz = 0, spray = 0, crack = 0, ringAt = 0, soulAt = 0, J = lerp(TIP_N, TIP_T, 0.5);
    return {
      update(dt) {
        t += dt;
        if (cast >= 0) cast += dt;
        else if (!this.ending && t >= next && this.fa > 0.95) { cast = 0; fizz = spray = crack = 0; ringAt = soulAt = T_MEET; }
        const ct = cast, live = cast >= 0 && ct < T_FADE;
        // the junction: dead centre when they meet, then shoved back and forth along the beams
        const shove = 0.08 * Math.sin(t * 2.3) + 0.035 * Math.sin(t * 6.1 + 1) + 0.015 * Math.sin(t * 17);
        J = lerp(TIP_N, TIP_T, 0.5 + shove * sm(T_MEET, T_MEET + 0.6, Math.max(0, ct)));
        if (live) {
          // the wands fizz: hard while charging, then steadily while they pour the spell out
          if ((fizz -= dt) <= 0) {
            fizz = ct < T_SHOOT ? R(0.06, 0.12) : R(0.12, 0.22);
            for (const [tip, k] of [[TIP_N, 'n'], [TIP_T, 't']]) A.burst(...toScreen(tip), { c: SPARK[k], n: ct < T_SHOOT ? [6, 10] : [2, 5], speed: [60, 240], g: 60, drag: 2.5, life: [0.3, 0.7], size: [3, 7] });
          }
          if (ct >= T_MEET) {
            // the lock: a fountain of gold and white sparks pouring off the contact point…
            if ((spray -= dt) <= 0) { spray = 0.035; A.burst(...toScreen(J), { c: ['#fff8e0', '#ffd27a', '#ffb040', '#ffffff'], n: [4, 8], speed: [180, 560], g: 180, drag: 1.6, life: [0.4, 1.1], size: [3, 8] }); }
            // …sparks crackling off both beams along their length…
            if ((crack -= dt) <= 0) {
              crack = R(0.05, 0.1);
              const uN = R(0.15, 0.95), uT = R(0.15, 0.95);
              A.burst(...toScreen(lerp(TIP_N, J, uN)), { c: SPARK.n, n: [2, 5], speed: [60, 200], g: 80, drag: 2.2, life: [0.25, 0.6], size: [2, 6] });
              A.burst(...toScreen(lerp(TIP_T, J, uT)), { c: SPARK.t, n: [2, 5], speed: [60, 200], g: 80, drag: 2.2, life: [0.25, 0.6], size: [2, 6] });
            }
            // …shock rings from the bead, and blue souls popping out of it
            if (ct >= ringAt) { ringAt = ct + R(0.35, 0.7); rings.push({ x: J[0], y: J[1], age: 0, life: 0.7, el: el('circle', { fill: 'none', stroke: '#fff0c4' }, ringsG) }); }
            if (ct >= soulAt) { soulAt = ct + R(0.8, 1.0); addSoul(J); }
          }
          if (ct - dt < T_MEET && ct >= T_MEET) A.burst(...toScreen(J), { c: ['#fff4d0', '#ffd27a', '#ffb040'], n: [40, 56], speed: [200, 560], g: 40, drag: 2, life: [0.6, 1.4], size: [4, 11] });
        }
        if (cast >= T_END) { cast = -1; next = t + R(o.every?.[0] ?? 8, o.every?.[1] ?? 11); }
        // the souls: each pops out of the bead, then flies off on its own wandering course round the scene,
        // weaving and banking, steered back if it nears the edge, trailing light, and fades out
        const g = G(A);
        for (const s of souls) {
          s.age += dt;
          const toC = Math.atan2(g.H * 0.45 - s.y, g.W / 2 - s.x), edge = Math.max(0, 1 - Math.min(s.x, g.W - s.x, s.y, g.H - s.y) / (g.ch * 0.18));
          let dh = Math.sin(s.age * s.turn + s.ph) * 2.2 + Math.sin(s.age * 4.3 + s.ph * 2) * 0.9;
          dh += Math.atan2(Math.sin(toC - s.h), Math.cos(toC - s.h)) * 3 * edge; // turn for home near the edge
          s.h += dh * dt;
          const sp = s.sp * (0.35 + 0.65 * sm(0, 0.35, s.age)); // a beat to pop, then away
          s.x += Math.cos(s.h) * sp * dt; s.y += Math.sin(s.h) * sp * dt;
          s.trail.unshift([s.x, s.y]); if (s.trail.length > 30) s.trail.pop();
          if (Math.random() < dt * 6 && A.gpu) A.gpu.emit('glow', { x: s.x, y: s.y, vx: R(-20, 20), vy: R(-20, 20), drag: 1, life: R(0.4, 0.8), size: s.size * R(0.3, 0.6), color: '#5cc4ff', intensity: 1.5 });
        }
        for (let i = souls.length - 1; i >= 0; i--) if (souls[i].age >= souls[i].life) souls.splice(i, 1);
        for (const r of rings) r.age += dt;
        for (let i = rings.length - 1; i >= 0; i--) if (rings[i].age >= rings[i].life) { rings[i].el.remove(); rings.splice(i, 1); }
      },
      draw() {
        const on = cast >= 0, ct = cast;
        const fade = on ? 1 - sm(T_FADE, T_END, ct) : 0;
        root.setAttribute('opacity', (fade * this.fa).toFixed(3));
        // the sparks at the tips: a flickering star that swells while it charges and blazes while it pours
        const ch = sm(0, T_SHOOT, ct), fl = 0.75 + 0.25 * Math.sin(t * 41) * Math.sin(t * 17);
        for (const [g, ph] of [[fN, 0], [fT, 1.7]]) { const k = on ? (0.35 + 0.65 * ch) * (0.8 + 0.25 * Math.sin(t * 29 + ph)) * fade : 0; g.setAttribute('transform', `scale(${k.toFixed(3)}) rotate(${((t * 90 + ph * 40) % 360).toFixed(1)})`); g.setAttribute('opacity', fl.toFixed(3)); }
        // the beams fly out from the tips and meet at the junction
        const fly = on ? clamp((ct - T_SHOOT) / (T_MEET - T_SHOOT), 0, 1) : 0, e = fly * fly;
        setBeam(bN, TIP_N, lerp(TIP_N, J, e), t, 0.3, fly > 0 ? fade : 0); setBeam(bT, TIP_T, lerp(TIP_T, J, e), t, 2.1, fly > 0 ? fade : 0);
        // the bead where they lock: blinding on contact, then a throbbing knot of gold
        const lock = on && ct >= T_MEET ? fade : 0, hit = ct >= T_MEET ? Math.exp(-(ct - T_MEET) * 4) : 0;
        const br = lock * (38 + 10 * Math.sin(t * 13) + 6 * Math.random() + 80 * hit);
        for (const [c, k] of [[bead, 0.45], [beadGlow, 3.4]]) { c.setAttribute('cx', J[0].toFixed(1)); c.setAttribute('cy', J[1].toFixed(1)); c.setAttribute('r', Math.max(0, br * k + (k > 1 ? 50 * lock : 0)).toFixed(1)); }
        for (const r of rings) { const u = r.age / r.life; r.el.setAttribute('cx', r.x.toFixed(1)); r.el.setAttribute('cy', r.y.toFixed(1)); r.el.setAttribute('r', (30 + 190 * (1 - (1 - u) * (1 - u))).toFixed(1)); r.el.setAttribute('stroke-width', (10 * (1 - u)).toFixed(2)); r.el.setAttribute('opacity', (0.8 * (1 - u)).toFixed(3)); }
        // the souls, on the scene canvas: a soft blue orb, popping in with an overshoot, and a tapering trail
        if (souls.length) {
          const c = pen(A), orb = art('soul', 64, 64, c => { glow(c, 32, 32, 32, SOUL[1], 1); glow(c, 32, 32, 13, SOUL[0], 1); });
          c.globalCompositeOperation = 'lighter';
          for (const s of souls) {
            const fadeIn = sm(0, 0.08, s.age), fadeOut = 1 - sm(s.life - 1, s.life, s.age), a = fadeIn * fadeOut * this.fa;
            const p = s.age < 0.3 ? 1 + 0.8 * Math.sin(Math.PI * s.age / 0.3) * (1 - s.age / 0.3) : 1; // the pop: swells past full size and settles
            if (s.age < 0.35) { const u = s.age / 0.35; c.strokeStyle = rgba(SOUL[1], 0.8 * (1 - u)); c.lineWidth = 3 * (1 - u) + 0.5; c.beginPath(); c.arc(s.trail[0][0], s.trail[0][1], s.size * (1 + 4 * u), 0, TAU); c.stroke(); }
            for (let i = s.trail.length - 1; i >= 1; i--) { const k = 1 - i / s.trail.length, [tx, ty] = s.trail[i]; put(c, orb, tx, ty, s.size * 2.4 * k, s.size * 2.4 * k, 0, 1, 1, a * 0.55 * k); }
            const [hx, hy] = s.trail[0], fl = 0.9 + 0.1 * Math.sin(t * 23 + s.ph);
            put(c, orb, hx, hy, s.size * 4.2 * p * fl, s.size * 4.2 * p * fl, 0, 1, 1, a);
          }
          c.globalCompositeOperation = 'source-over';
        }
      },
      dispose() { root.remove(); },
    };
  });

  def('door', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    const motes = Array.from({ length: 24 }, () => ({ u: Math.random(), v: Math.random(), sp: R(0.012, 0.04), ph: R(0, TAU), r: R(1.2, 2.8) }));
    // once fully open, gusts of wind catch the door: it swings back a little and settles, wobbling on its hinges
    let gustAt = R(7.2, 8), gustT = -1, gustA = 0;
    const sway = () => (gustT < 0 ? 0 : gustA * Math.exp(-gustT / 1.6) * Math.sin(TAU * gustT / 2) * Math.min(1, gustT * 6));
    return {
      update(dt) {
        t += dt; for (const m of motes) { m.u = (m.u + m.sp * dt) % 1; m.ph += dt * 0.7; }
        if (gustT >= 0) gustT += dt;
        if (t >= gustAt) { gustT = 0; gustA = R(0.26, 0.36); gustAt = t + R(4.5, 7.5); }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        const h = g.ch * 0.6, w = h * 0.44, x = sideX(g, s, 0.3), yb = g.bot - g.ch * 0.07, x0 = x - w / 2, y0 = yb - h, fr = w / 2;
        const open = sm(1.2, 6.5, t), dir = -s, L = g.W * 0.62;
        const bx0 = x0 - w * 1.2, by0 = y0 - fr - w * 0.8, bw = w * 3.4, bh = g.bot - by0 + 2, tag = `${Math.round(bx0)},${Math.round(by0)}`;
        const lay = { x, x0, w, h, y0, yb, fr, bot: g.bot, s };
        const facade = art('facade', bw, bh, c => { c.translate(-bx0, -by0); paintFacade(c, lay); }, tag + fontsTag());
        const hall = art('hall', bw, bh, c => { c.translate(-bx0, -by0); paintHall(c, lay); }, tag);
        const fan = art('fan', bw, bh, c => { // the fanlight lit from inside
          c.translate(-bx0, -by0); c.beginPath(); c.moveTo(x0 + w * 0.04, y0); c.arc(x, y0, fr * 0.92, Math.PI, 0); c.closePath();
          c.fillStyle = rad(c, x, y0, 0, fr, ['#fff3d0', '#ffcf80', '#e89a48']); c.fill(); paintFanBars(c, x, y0, fr, w);
        }, tag);
        const leaf = art('leaf', w, h, c => paintDoorLeaf(c, w, h, s > 0));
        c.globalAlpha = f; c.drawImage(facade, bx0, by0, bw, bh);
        // the hall, revealed as the leaf swings in
        c.save(); c.beginPath(); c.moveTo(x0, yb); c.lineTo(x0, y0); c.lineTo(x0 + w, y0); c.lineTo(x0 + w, yb); c.closePath(); c.clip();
        c.globalAlpha = f * Math.min(1, open * 1.6); c.drawImage(hall, bx0, by0, bw, bh); c.restore();
        c.globalAlpha = f * (0.3 + 0.7 * open); c.drawImage(fan, bx0, by0, bw, bh);
        // the leaf: hinged on the outer side, swinging INTO the hall. Seen in perspective from the street
        // (eye level at the hall's vanishing point), its free edge recedes: it shrinks toward the eye line,
        // so the top edge slopes down and the bottom edge lifts off the step, and it slides toward the centre.
        const ang = open * 1.25 - sway() + 0.015 * Math.sin(t * 0.9) * open, cs = Math.cos(ang), sn = Math.sin(ang), hingeLeft = s < 0, hx = hingeLeft ? x0 : x0 + w, hd = hingeLeft ? 1 : -1;
        const eye = y0 + h * 0.5, PK = u => 1 / (1 + 0.75 * sn * u); // depth u·sin(angle) → perspective scale
        const PX = u => x + (hx + hd * u * w * cs - x) * PK(u), TOP = u => eye + (y0 - eye) * PK(u), BOT = u => eye + (yb - eye) * PK(u);
        const N = 48, iw = leaf.width, ih = leaf.height, sw = iw / N;
        c.save(); c.beginPath(); c.rect(x0, y0 - fr, w, h + fr); c.clip(); // inside the house: never past the frame
        c.globalAlpha = f;
        for (let i = 0; i < N; i++) { // each strip sheared so its top follows the receding edge (no stair-steps)
          const u0 = i / N, u1 = (i + 1) / N, um = (u0 + u1) / 2, a = PX(u0), b = PX(u1), uL = a < b ? u0 : u1, uR = a < b ? u1 : u0;
          const src = hingeLeft ? u0 : 1 - u1, dw = Math.abs(b - a) + 0.6;
          c.save(); c.transform(dw / sw, (TOP(uR) - TOP(uL)) / sw, 0, (BOT(um) - TOP(um)) / ih, Math.min(a, b), TOP(uL));
          c.drawImage(leaf, src * iw, 0, sw, ih, 0, 0, sw, ih); c.restore();
        }
        if (sn > 0.02) { // turning away from the street light: darker, its inner edge catching the hall light
          c.fillStyle = `rgba(0,4,14,${0.5 * sn * f})`; c.beginPath(); c.moveTo(hx, y0); c.lineTo(PX(1), TOP(1)); c.lineTo(PX(1), BOT(1)); c.lineTo(hx, yb); c.closePath(); c.fill();
          const ex = PX(1), et = w * 0.06 * sn * hd * PK(1); c.fillStyle = `rgba(255,214,150,${0.55 * f})`; c.fillRect(Math.min(ex, ex + et), TOP(1), Math.abs(et), BOT(1) - TOP(1));
        }
        c.restore();
        // light pouring out toward the centre
        if (open > 0.01) {
          c.globalCompositeOperation = 'lighter';
          let gr = lin(c, x, 0, x + dir * L, 0, [`rgba(255,205,140,${0.2 * open * f})`, 'rgba(255,205,140,0)']);
          c.fillStyle = gr; c.beginPath(); c.moveTo(x, y0 - fr * 0.6); c.lineTo(x + dir * L, y0 - h * 0.5); c.lineTo(x + dir * L, g.bot + h * 0.3); c.lineTo(x, yb); c.closePath(); c.fill();
          for (let i = 0; i < 4; i++) {
            const tilt = 0.14 * (i - 1.5) + 0.05 * Math.sin(t * 0.35 + i * 2), y1 = y0 + h * (0.2 + 0.2 * i), ey = y1 + Math.tan(tilt) * L;
            gr = lin(c, x, y1, x + dir * L, ey, [`rgba(255,228,175,${0.1 * open * f})`, 'rgba(255,228,175,0)']);
            c.fillStyle = gr; c.beginPath(); c.moveTo(x, y1 - h * 0.04); c.lineTo(x + dir * L, ey - h * 0.16); c.lineTo(x + dir * L, ey + h * 0.16); c.lineTo(x, y1 + h * 0.04); c.closePath(); c.fill();
          }
          // a warm pool on the steps and the reveal
          gr = lin(c, 0, yb, 0, g.bot, [`rgba(255,200,130,${0.3 * open * f})`, 'rgba(255,200,130,0.05)']);
          c.fillStyle = gr; c.beginPath(); c.moveTo(x0, yb); c.lineTo(x0 + w, yb); c.lineTo(x + w * 1.4 * (dir > 0 ? 1.6 : 0.6), g.bot); c.lineTo(x - w * 1.4 * (dir > 0 ? 0.6 : 1.6), g.bot); c.closePath(); c.fill();
          glow(c, x, yb - h * 0.3, w * 1.4, '#ffb870', 0.18 * open * f);
          for (const m of motes) {
            const px = x + dir * m.u * L * 0.75, py = y0 + h * (0.1 + 0.85 * m.v) + Math.sin(m.ph) * 10 * K;
            glow(c, px, py, m.r * 3 * K, '#ffe2b0', 0.55 * open * f * Math.sin(Math.PI * m.u));
          }
          c.globalCompositeOperation = 'source-over';
        }
        c.globalAlpha = 1;
      },
    };
  });

  /* =================================================================
     2  Goblet of Fire — the Goblet's blue fire flares red and spits a name
     ================================================================= */
  /* the Goblet (after the film): a deep conical cup of rough adze-carved wood, pale where the flame lights it and
     charred toward the foot, a crack down its side and a band of runes between two incised lines under the rim;
     a gnarled, burnt stem; a carved Gothic base of lancet arches and pinnacles.
     u = total height; h = height fraction (0 = foot, 1 = rim). The bowl runs from BOWL0 to the rim. */
  const BOWL0 = 0.4, GOB_E = 0.16; // GOB_E: how much of the top we see (rings are ellipses with ry = r × GOB_E)
  const gobR = h => { const t = clamp((h - BOWL0) / (1 - BOWL0), 0, 1); return 0.066 + 0.264 * (1 - Math.pow(1 - t, 1.85)) + 0.008 * sm(0.965, 1, h); };
  function gobletP(x, yb, u) { // the bowl's silhouette: sides, the far half of the rim, a rounded bottom
    return c => {
      const N = 80, r0 = gobR(BOWL0) * u, yB = yb - BOWL0 * u;
      c.moveTo(x - r0, yB);
      for (let i = 0; i <= N; i++) { const h = BOWL0 + (1 - BOWL0) * i / N; c.lineTo(x - gobR(h) * u, yb - h * u); }
      c.ellipse(x, yb - u, gobR(1) * u, gobR(1) * u * GOB_E, 0, Math.PI, TAU);
      for (let i = N; i >= 0; i--) { const h = BOWL0 + (1 - BOWL0) * i / N; c.lineTo(x + gobR(h) * u, yb - h * u); }
      c.ellipse(x, yB, r0, r0 * 0.75, 0, 0, Math.PI); c.closePath();
    };
  }
  const RUNES = (() => { const r = rng(7), out = []; for (let i = 0; i < 24; i++) { const s = [[0, -1, 0, 1]]; for (let k = 0; k < 2 + (r() * 2 | 0); k++) { const y0 = r() * 1.6 - 0.8, d = r() < 0.5 ? -1 : 1; s.push(r() < 0.6 ? [0, y0, d * 0.6, y0 + (r() < 0.5 ? -0.5 : 0.5)] : [0, y0, d * 0.55, y0]); } out.push(s); } return out; })();
  const RUNE_H = 0.937, RUNE_BANDS = [0.902, 0.972];
  /* a point on the bowl's surface at height h and angle th (0 = facing us, ±90° = the silhouette); 3rd value: facing */
  const gobAt = (x, yb, u, h, th) => { const r = gobR(h) * u; return [x + Math.sin(th) * r, yb - h * u + Math.cos(th) * r * GOB_E, Math.cos(th)]; };
  const ring = (c, x, yb, u, h, a0 = -Math.PI / 2, a1 = Math.PI / 2, n = 30) => { c.beginPath(); for (let k = 0; k <= n; k++) { const [px, py] = gobAt(x, yb, u, h, a0 + (a1 - a0) * k / n); k ? c.lineTo(px, py) : c.moveTo(px, py); } };
  /* the pedestal (after the full prop): a tall star-shaped column with recessed lancet panels, flared at the foot,
     under a wide star-shaped cap; on it a Gothic lantern — an octagonal tower of pointed arches ringed by small
     spires — and a short neck up into the bowl. h < 0 runs below the cup's foot line (yb). */
  const GOB_S = 0.4, PED_H = 0.8, PED_E = 0.24; // GOB_S: the cup's height (× screen height) // column height below yb (× u); we look down on the base a little more than on the rim
  const PED_LIGHT = [-0.55, 0.83]; // light from the front-left, in (x, z)
  const pedPal = (k, a = 1) => { const lo = [42, 24, 11], hi = [222, 182, 132], m = clamp(k, 0, 1); return `rgba(${lo.map((v, i) => Math.round(v + (hi[i] - v) * m)).join(',')},${a})`; };
  /* a vertical prism whose cross-section is a star (n points, outer/inner radius; ro === ri gives a polygon),
     from height h0 (radii r0) to h1 (radii r1, so it can flare). Faces are shaded by how they turn to the light,
     drawn far to near; `face(c, quad, lum)` can carve into each visible face. Returns the top outline. */
  function starPrism(c, x, yb, u, n, h0, h1, ro0, ri0, ro1, ri1, rot = 0, face = null, top = true) {
    const V = (h, ro, ri) => Array.from({ length: 2 * n }, (_, i) => { const a = rot + Math.PI * i / n, r = i % 2 ? ri : ro; return [x + Math.sin(a) * r * u, yb - h * u + Math.cos(a) * r * u * PED_E, Math.sin(a) * r, Math.cos(a) * r]; });
    const B = V(h0, ro0, ri0), T = V(h1, ro1, ri1), faces = [];
    for (let i = 0; i < 2 * n; i++) {
      const j = (i + 1) % (2 * n), ex = T[j][2] - T[i][2], ez = T[j][3] - T[i][3], L = Math.hypot(ex, ez) || 1;
      let nx = ez / L, nz = -ex / L; const mx = (T[i][2] + T[j][2]) / 2, mz = (T[i][3] + T[j][3]) / 2; if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; }
      if (nz > -0.05) faces.push({ q: [T[i], T[j], B[j], B[i]], z: mz, lum: 0.18 + 0.82 * Math.max(0, nx * PED_LIGHT[0] + nz * PED_LIGHT[1]) });
    }
    faces.sort((a, b) => a.z - b.z);
    for (const f of faces) {
      const [a, b, d, e] = f.q, P = c => { c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.lineTo(e[0], e[1]); c.closePath(); };
      fillP(c, P, lin(c, 0, a[1], 0, e[1], [pedPal(f.lum * 1.05), pedPal(f.lum * 0.8)]));
      if (face) face(c, f.q, f.lum);
      c.strokeStyle = 'rgba(20,10,4,0.35)'; c.lineWidth = u * 0.0018; c.beginPath(); P(c); c.stroke();
    }
    if (top) { // the top face, seen from a little above
      const P = c => { T.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); };
      fillP(c, P, pedPal(0.9)); c.strokeStyle = 'rgba(255,235,200,0.35)'; c.lineWidth = u * 0.0025; c.beginPath(); P(c); c.stroke();
    }
    return T;
  }
  /* a point on a face quad [topL, topR, botR, botL] at (s across, t down) */
  const onQuad = (q, s, t) => { const [a, b, d, e] = q, tx = a[0] + (b[0] - a[0]) * s, ty = a[1] + (b[1] - a[1]) * s, bx = e[0] + (d[0] - e[0]) * s, by = e[1] + (d[1] - e[1]) * s; return [tx + (bx - tx) * t, ty + (by - ty) * t]; };
  /* a recessed lancet (pointed arch) cut into a face, between t0 and t1 down it */
  function lancet(c, q, lum, u, t0, t1, inset = 0.2) {
    const w = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]); if (w < u * 0.03) return;
    const [l0, r0] = [inset, 1 - inset], ta = t0 + (t1 - t0) * 0.14;
    const pts = [onQuad(q, l0, t1), onQuad(q, l0, ta), onQuad(q, 0.5, t0), onQuad(q, r0, ta), onQuad(q, r0, t1)];
    const P = c => { c.moveTo(...pts[0]); c.lineTo(...pts[1]); c.quadraticCurveTo(...onQuad(q, l0, t0 + (ta - t0) * 0.2), ...pts[2]); c.quadraticCurveTo(...onQuad(q, r0, t0 + (ta - t0) * 0.2), ...pts[3]); c.lineTo(...pts[4]); c.closePath(); };
    fillP(c, P, pedPal(lum * 0.45));
    c.strokeStyle = pedPal(Math.min(1, lum * 1.25), 0.8); c.lineWidth = u * 0.002; c.beginPath(); c.moveTo(...pts[1]); c.lineTo(...pts[0]); c.stroke(); // the lit jamb
  }
  function paintPedestal(c, x, yb, u, rnd) {
    const foot = -PED_H;
    contact(c, x, yb - foot * u, 0.3 * u, 0.3 * u * PED_E * 1.2, 0.85);
    // flared foot, the long column with its lancet panels, and the wide star cap
    starPrism(c, x, yb, u, 8, foot, foot + 0.07, 0.2, 0.15, 0.15, 0.106, 0.2, null, false);
    starPrism(c, x, yb, u, 8, foot + 0.07, -0.02, 0.15, 0.106, 0.15, 0.106, 0.2, (c, q, lum) => { lancet(c, q, lum, u, 0.06, 0.42, 0.22); lancet(c, q, lum, u, 0.52, 0.94, 0.22); }, false);
    starPrism(c, x, yb, u, 8, -0.02, 0.06, 0.16, 0.112, 0.27, 0.17, 0.2, null, false); // the cap flares out…
    starPrism(c, x, yb, u, 8, 0.06, 0.095, 0.27, 0.17, 0.27, 0.17, 0.2); // …to a thick star plate
    // the lantern: moulded foot, octagonal tower of lancets, a ring of spires, a neck into the bowl
    starPrism(c, x, yb, u, 4, 0.095, 0.125, 0.1, 0.1, 0.1, 0.1, Math.PI / 8);
    starPrism(c, x, yb, u, 4, 0.125, 0.3, 0.082, 0.082, 0.082, 0.082, Math.PI / 8, (c, q, lum) => lancet(c, q, lum, u, 0.1, 0.95, 0.2), false);
    const ring = starPrism(c, x, yb, u, 4, 0.3, 0.325, 0.098, 0.098, 0.098, 0.098, Math.PI / 8);
    // the neck (a plain turned shaft, mostly hidden by the bowl's round bottom)
    const nP = c => { c.rect(x - 0.042 * u, yb - 0.4 * u, 0.084 * u, 0.08 * u); };
    fillP(c, nP, lin(c, x - 0.042 * u, 0, x + 0.042 * u, 0, [pedPal(0.85), pedPal(0.55), pedPal(0.2)]));
    // spires on the ring's corners (far ones first, so the near ones overlap them)
    const spires = ring.map(([px, py, sx, sz]) => ({ px, py, sz })).sort((a, b) => a.sz - b.sz);
    for (const { px, py, sz } of spires) {
      const k = 0.55 + 0.45 * (sz / 0.098 * 0.5 + 0.5), w = u * 0.012 * k, h = u * 0.075 * k;
      const S = c => { c.moveTo(px - w, py); c.lineTo(px - w * 0.8, py - h * 0.45); c.lineTo(px, py - h); c.lineTo(px + w * 0.8, py - h * 0.45); c.lineTo(px + w, py); c.closePath(); };
      fillP(c, S, lin(c, px - w, 0, px + w, 0, [pedPal(0.95), pedPal(0.5), pedPal(0.2)]));
      c.fillStyle = pedPal(1); c.beginPath(); c.arc(px, py - h, u * 0.004 * k, 0, TAU); c.fill();
    }
    // grain over the whole pedestal, and a little grime toward the foot
    c.save(); c.globalCompositeOperation = 'source-atop';
    grain(c, rnd, x - 0.3 * u, yb - 0.4 * u, 0.6 * u, (PED_H + 0.42) * u, 90, 'rgba(40,20,6,0.22)', u * 0.002, 0.01, Math.PI / 2);
    c.fillStyle = lin(c, 0, yb, 0, yb + PED_H * u, ['rgba(0,0,0,0)', 'rgba(10,4,1,0.4)']); c.fillRect(x - 0.35 * u, yb, 0.7 * u, PED_H * u + 10);
    c.restore();
  }
  function paintGoblet(c, x, yb, u) {
    const rnd = rng(11), P = gobletP(x, yb, u), rim = gobR(1) * u, ry = rim * GOB_E;
    const WOOD = ['#100602', '#3e200c', '#8a5428', '#c98a4e', '#ebbd84', '#d39e64', '#8a5a30', '#331a08', '#0c0502'];
    paintPedestal(c, x, yb, u, rnd);
    // the bowl: cylindrical shading, lit from the fire above
    drop(c, P, 'rgba(0,0,0,0.65)', u * 0.03, u * 0.01, u * 0.02);
    fillP(c, P, lin(c, x - rim, 0, x + rim, 0, WOOD));
    within(c, P, c => {
      grain(c, rnd, x - rim, yb - u, rim * 2, u * 0.65, 60, 'rgba(40,20,6,0.35)', u * 0.002, 0.01, Math.PI / 2);
      // adze facets: a dense skin of small interlocking scoops — each catches light on its lower lip and
      // holds a shadow under its upper edge (arcs, not rings, so it reads hammered rather than bubbly)
      for (let i = 0; i < 1100; i++) {
        const h = BOWL0 + 0.015 + rnd() * (RUNE_BANDS[0] - 0.012 - BOWL0 - 0.015), th = (rnd() * 2 - 1) * Math.PI / 2;
        const [px, py, cs] = gobAt(x, yb, u, h, th); if (cs < 0.12) continue;
        const w = u * (0.009 + rnd() * 0.011) * cs, hh = u * (0.006 + rnd() * 0.005);
        c.lineWidth = u * 0.0026; c.strokeStyle = `rgba(28,12,3,${(0.18 + rnd() * 0.22).toFixed(2)})`; c.beginPath(); c.ellipse(px, py, w, hh, 0, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
        c.lineWidth = u * 0.002; c.strokeStyle = `rgba(255,228,185,${(0.1 + rnd() * 0.2).toFixed(2)})`; c.beginPath(); c.ellipse(px, py - hh * 0.3, w * 0.85, hh, 0, Math.PI * 0.2, Math.PI * 0.8); c.stroke();
      }
      // charring: soot creeping up from the foot and in from the far edges
      c.fillStyle = lin(c, 0, yb - u, 0, yb - BOWL0 * u, ['rgba(0,0,0,0)', [0.55, 'rgba(10,5,2,0.15)'], 'rgba(8,4,2,0.8)']); c.fillRect(x - rim, yb - u * 1.05, rim * 2, u * 0.7);
      for (let i = 0; i < 14; i++) { const h = R(BOWL0, 0.75), th = R(-1.5, 1.5) * (i % 3 ? 1 : 0.4), [px, py] = gobAt(x, yb, u, h, th); c.fillStyle = rad(c, px, py, 0, u * R(0.03, 0.08), ['rgba(8,4,2,0.55)', 'rgba(8,4,2,0)']); c.fillRect(px - u * 0.1, py - u * 0.1, u * 0.2, u * 0.2); }
      // the crack: from the rim, jagged, down the left of centre
      let [cx0, cy0] = gobAt(x, yb, u, 0.995, -0.32); const crack = [[cx0, cy0]];
      for (let h = 0.98; h > 0.58; h -= 0.025) { const [px, py] = gobAt(x, yb, u, h, -0.32 + (rnd() - 0.5) * 0.06 + (0.98 - h) * 0.15); crack.push([px, py]); }
      for (const [col, ox, lw] of [['rgba(255,220,170,0.3)', u * 0.003, 0.002], ['rgba(10,4,1,0.95)', 0, 0.0045]]) { c.strokeStyle = col; c.lineWidth = u * lw; c.beginPath(); crack.forEach(([px, py], i) => (i ? c.lineTo(px + ox, py) : c.moveTo(px + ox, py))); c.stroke(); }
      // two incised lines and the runes between them
      for (const h of RUNE_BANDS) for (const [col, dy, lw] of [['rgba(10,4,1,0.8)', 0, 0.005], ['rgba(240,205,160,0.35)', u * 0.004, 0.003]]) { c.strokeStyle = col; c.lineWidth = u * lw; ring(c, x, yb + dy, u, h); c.stroke(); }
      c.fillStyle = 'rgba(30,14,4,0.25)'; c.beginPath(); ring(c, x, yb, u, RUNE_BANDS[1]); for (let k = 30; k >= 0; k--) { const [px, py] = gobAt(x, yb, u, RUNE_BANDS[0], -Math.PI / 2 + Math.PI * k / 30); c.lineTo(px, py); } c.fill();
      for (let k = -11; k <= 11; k++) {
        const th = (k / 11.6) * Math.PI / 2, [px, py, cs] = gobAt(x, yb, u, RUNE_H, th), s = u * 0.024, rr = RUNES[(k + 24) % RUNES.length];
        for (const [col, off, lw] of [['rgba(4,2,0,0.9)', 0, 0.006], ['rgba(240,205,160,0.3)', u * 0.003, 0.0025]]) {
          c.strokeStyle = col; c.lineWidth = u * lw * Math.max(0.4, cs); c.beginPath();
          for (const [a, b, d, e] of rr) { c.moveTo(px + a * s * 0.5 * cs + off, py + b * s); c.lineTo(px + d * s * 0.5 * cs + off, py + e * s); }
          c.stroke();
        }
      }
    });
    inner(c, P, 'rgba(0,0,0,0.75)', u * 0.035, -u * 0.01, 0); // occlusion round the far side
    // the opening: a thick lip and the dark well
    c.beginPath(); c.ellipse(x, yb - u, rim * 0.92, ry * 0.92, 0, 0, TAU); c.fillStyle = rad(c, x, yb - u, 0, rim, ['#020309', '#0a0e22', '#1a1208']); c.fill();
    c.lineWidth = u * 0.022; c.strokeStyle = lin(c, x - rim, 0, x + rim, 0, ['#1a0e05', '#6a4a2c', '#c9a47a', '#8a6444', '#140a04']); c.beginPath(); c.ellipse(x, yb - u, rim * 0.96, ry * 0.96, 0, 0, TAU); c.stroke();
  }
  /* the light the flame throws on it: rim, upper bowl and the runes (drawn additively, tinted) */
  function paintGobletLight(c, x, yb, u, col) {
    const P = gobletP(x, yb, u), rim = gobR(1) * u, ry = rim * GOB_E;
    within(c, P, c => {
      c.fillStyle = lin(c, 0, yb - u, 0, yb - u * 0.6, [rgba(col, 0.26), rgba(col, 0.05), rgba(col, 0)]); c.fillRect(x - rim, yb - u * 1.1, rim * 2, u * 0.55);
      c.fillStyle = lin(c, x - rim, 0, x + rim, 0, [rgba(col, 0.28), rgba(col, 0), rgba(col, 0), rgba(col, 0.28)]); c.fillRect(x - rim, yb - u * 1.1, rim * 2, u * 0.7);
      for (let k = -11; k <= 11; k++) { // the runes catch the firelight
        const th = (k / 11.6) * Math.PI / 2, [px, py, cs] = gobAt(x, yb, u, RUNE_H, th), s = u * 0.024, rr = RUNES[(k + 24) % RUNES.length];
        c.strokeStyle = rgba(col, 0.55 * cs); c.lineWidth = u * 0.004 * Math.max(0.4, cs); c.beginPath();
        for (const [a, b, d, e] of rr) { c.moveTo(px + a * s * 0.5 * cs, py + b * s); c.lineTo(px + d * s * 0.5 * cs, py + e * s); }
        c.stroke();
      }
    });
    c.lineWidth = u * 0.014; c.strokeStyle = rgba(col, 1); c.beginPath(); c.ellipse(x, yb - u, rim * 0.96, ry * 0.96, 0, 0.15, Math.PI - 0.15); c.stroke();
    c.lineWidth = u * 0.006; c.strokeStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(x, yb - u, rim * 0.96, ry * 0.96, 0, 0.5, Math.PI - 0.5); c.stroke();
  }
  /* the slip of parchment the Goblet spits out: torn, aged, scorched at the edges, a name hand-lettered in ink */
  const GOBLET_NAMES = [['TANAKAN', 'PRAMOT'], ['MISAKHI', 'NISHIMURA']];
  function paintNameSlip(c, w, h, name, seed) {
    const rnd = rng(seed), P = c => { c.moveTo(w * 0.04, h * 0.1); for (let i = 0; i <= 14; i++) c.lineTo(w * (0.04 + 0.92 * i / 14), h * (0.08 + (rnd() - 0.5) * 0.07)); for (let i = 0; i <= 8; i++) c.lineTo(w * (0.96 + (rnd() - 0.5) * 0.04), h * (0.08 + 0.84 * i / 8)); for (let i = 14; i >= 0; i--) c.lineTo(w * (0.04 + 0.92 * i / 14), h * (0.92 + (rnd() - 0.5) * 0.07)); for (let i = 8; i >= 0; i--) c.lineTo(w * (0.04 + (rnd() - 0.5) * 0.04), h * (0.08 + 0.84 * i / 8)); c.closePath(); };
    fillP(c, P, rad(c, w * 0.48, h * 0.45, 0, w * 0.6, ['#f3e4c0', '#e0c896', '#b08a52']));
    within(c, P, c => {
      speckle(c, rnd, 0, 0, w, h, 200, ['rgba(120,80,30,0.14)', 'rgba(255,255,240,0.18)'], 0.3, 1.2);
      c.strokeStyle = 'rgba(120,90,50,0.25)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(w * 0.5 + (rnd() - 0.5) * 4, 0); c.lineTo(w * 0.5 + (rnd() - 0.5) * 4, h); c.stroke(); // a fold
      c.fillStyle = rad(c, w * 0.95, h * 0.9, 0, w * 0.3, ['rgba(40,14,0,0.75)', 'rgba(60,24,0,0)']); c.fillRect(0, 0, w, h); // a scorched corner
    });
    inner(c, P, 'rgba(70,26,0,0.9)', w * 0.035, 0, 0); // scorched edges
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#2a1608';
    const fs = h * 0.25; c.font = `500 ${fs}px "Playfair Display", Georgia, serif`;
    for (const [i, line] of name.entries()) {
      const tw = c.measureText(line).width, sx = Math.min(1, (w * 0.82) / tw);
      c.save(); c.translate(w * 0.5 + (rnd() - 0.5) * 2, h * (0.36 + 0.3 * i)); c.rotate((rnd() - 0.5) * 0.04); c.scale(sx, 1); c.fillText(line, 0, 0); c.restore();
    }
  }
  const GOB_UP = 0.36; // the cup's foot sits this far (× its height) above the frame's bottom: the star cap shows, the column runs off screen
  def('goblet', (A, o) => {
    const s = sideOf(o); let t = 0, acc = 0, flare = 0, nextFlare = R(3.5, 5);
    const blue = Fire(A, ['#e6f8ff', '#a8e2ff', '#5ab4ff', '#2f6cff', '#16248a'], { buoy: 620, turb: 110, grow: 0.7, alpha: 0.75, max: 700 });
    const red = Fire(A, ['#ffffff', '#ffe7a0', '#ff8a3a', '#ff3018', '#5a0808'], { buoy: 700, turb: 120, grow: 0.9, alpha: 0.85, max: 400 });
    const names = [], art = Art(A);
    let flames = null, eAcc = 0, sAcc = 0, who = Math.random() < 0.5 ? 0 : 1;
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K, S = g.ch * GOB_S, x = sideX(g, s, 0.3), rimY = g.bot - GOB_UP * S - S;
        if (A.gpu) { // volumetric blue fire, a red flame that takes over on each flare, and rising blue embers
          // the film's fire: tall, cyan, wispy — a broad body plus a taller, more turbulent sheet of licks on top
          const CYAN = ['#bfeeff', '#5fc8ff', '#1f74f0', '#081a5c']; // no white-hot core: the film's fire is translucent cyan
          if (!flames) flames = [A.gpu.flame({ colors: CYAN, speed: 1.05, shape: 0.6, turbulence: 1.6, intensity: 0.38 }), A.gpu.flame({ colors: CYAN, speed: 0.8, shape: 0.4, turbulence: 2.6, intensity: 0.7 }), A.gpu.flame({ palette: 'red', speed: 1.35 })];
          const fr = clamp(flare / 0.6, 0, 1);
          flames[0].set({ x, y: rimY + 0.02 * S, w: 0.62 * S, h: 1.0 * S, alpha: 0.7 * this.fa * (1 - 0.5 * fr) });
          flames[1].set({ x: x + Math.sin(t * 0.6) * 0.03 * S, y: rimY + 0.02 * S, w: 0.95 * S, h: 1.65 * S, alpha: 0.85 * this.fa * (1 - 0.6 * fr) });
          flames[2].set({ x, y: rimY + 0.02 * S, w: 0.95 * S, h: 1.45 * S, alpha: this.fa * fr });
          // blue smoke curling off the top of the fire
          sAcc += dt * 5;
          while (sAcc >= 1 && !this.ending) { sAcc--; A.gpu.emit('smoke', { x: x + R(-0.15, 0.15) * S, y: rimY - R(0.8, 1.4) * S, vx: R(-20, 20) * K, vy: -R(30, 60) * K, drag: 0.3, life: R(3, 5), size0: R(0.15, 0.25) * S, size1: R(0.5, 0.8) * S, color: '#22345e' }); }
          eAcc += dt * 18;
          while (eAcc >= 1 && !this.ending) { eAcc--; A.gpu.emit('spark', { x: x + R(-0.2, 0.2) * S, y: rimY - R(0.2, 0.9) * S, vx: R(-30, 30) * K, vy: -R(120, 240) * K, gy: -40 * K, drag: 0.4, turb: 30 * K, life: R(1.2, 2.4), size: R(2, 3.5) * K, color: '#7fb0ff', intensity: 3 }); }
        }
        acc += dt * (A.gpu ? (flare > 0 ? 4 : 6) : flare > 0 ? 120 : 230);
        while (acc >= 1) { acc--; const sp = (R(-1, 1) + R(-1, 1)) / 2; blue.add(x + sp * 0.27 * S, rimY, R(-25, 25) * K, -R(40, 150) * K, R(0.08, 0.14) * S, R(0.45, 1.1)); }
        if (flare > 0) {
          flare -= dt;
          for (let i = 0; i < 6; i++) red.add(x + R(-0.22, 0.22) * S, rimY, R(-60, 60) * K, -R(120, 320) * K, R(0.1, 0.18) * S, R(0.5, 1.1));
        } else if (!this.ending && (nextFlare -= dt) <= 0) {
          flare = 0.6; nextFlare = R(5.5, 8); who = 1 - who; // the two names take turns
          names.push({ who, x, y: rimY, vx: -s * R(120, 160) * K, vy: -R(760, 840) * K, rot: 0, age: 0, glide: false,
            ph: R(0, TAU), swing: R(1.7, 2.4), amp: R(110, 160), flip: 0, spin: R(6, 9) * (Math.random() < 0.5 ? -1 : 1), yaw: R(0, TAU) }); // shoots up tumbling, then flutters down
          A.burst(x, rimY, { c: ['#ff5a2a', '#ffb04a', '#ffffff'], n: [26, 36], g: 300, drag: 1.2, speed: [200, 520], dir: -Math.PI / 2, spread: 0.7, life: [0.6, 1.3] });
        }
        blue.update(dt); red.update(dt);
        // the wind: a light steady drift from the goblet toward the middle of the screen, with slow gusts that come and go
        const gust = Math.sin(t * 0.29 + 0.7) * Math.max(0, Math.sin(t * 0.13 + 1.9)), wind = -K * s * (30 + 150 * gust);
        for (const n of names) {
          n.age += dt;
          if (!n.glide) { // thrown up out of the fire, tumbling end over end, until gravity turns it round
            n.vx *= Math.exp(-0.7 * dt); n.vy += 1150 * K * dt; n.x += n.vx * dt; n.y += n.vy * dt;
            n.flip += n.spin * dt; n.rot += n.spin * 0.08 * dt;
            if (n.vy > 0) n.glide = true;
          } else { // a falling sheet of paper: a pendulum glide that sinks fastest mid-swing and stalls at each end
            n.ph += n.swing * dt;
            const cs = Math.cos(n.ph), sn = Math.sin(n.ph);
            const vxT = wind + n.amp * K * cs, vyT = K * (50 + 130 * cs * cs - 20 * sn * sn);
            n.vx += (vxT - n.vx) * Math.min(1, 2.4 * dt); n.vy += (vyT - n.vy) * Math.min(1, 2.8 * dt);
            n.x += n.vx * dt; n.y += n.vy * dt;
            n.rot += (0.42 * sn + -0.12 * gust * s - n.rot) * Math.min(1, 3 * dt); // pitches up at the end of each swing, leans into the wind
            // flips: a tumble now and then (more in a gust), that slows and settles face-up again
            if (Math.abs(n.spin) < 1.5 && Math.random() < dt * (0.08 + 0.5 * Math.abs(gust))) n.spin = R(5, 8) * (n.vx < 0 ? -1 : 1);
            n.spin *= Math.exp(-0.9 * dt); n.flip += n.spin * dt;
            if (Math.abs(n.spin) < 1.5) n.flip += (Math.round(n.flip / TAU) * TAU - n.flip) * Math.min(1, 1.4 * dt);
          }
        }
        for (let i = names.length - 1; i >= 0; i--) if (names[i].y > g.H + g.ch * 0.15 || names[i].x < -g.ch * 0.3 || names[i].x > g.W + g.ch * 0.3) names.splice(i, 1); // flutters down and out of the bottom of the screen
      },
      dispose() { flames?.forEach(fl => fl.remove()); flames = null; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, S = g.ch * GOB_S, x = sideX(g, s, 0.3), yb = g.bot - GOB_UP * S, rimY = yb - S;
        const fl = 0.85 + 0.15 * Math.sin(t * 17) * Math.sin(t * 7.3), fr = clamp(flare / 0.6, 0, 1);
        const aw = S * 0.82, ah = S * (1.26 + PED_H), ax = aw / 2, ay = S * 1.06; // art box: the cup's foot line at (ax, ay), the pedestal below it
        const body = art('body', aw, ah, c => paintGoblet(c, ax, ay, S));
        const litB = art('litB', aw, ah, c => paintGobletLight(c, ax, ay, S, '#6fa8ff'));
        const litR = art('litR', aw, ah, c => paintGobletLight(c, ax, ay, S, '#ff6a2a'));
        c.globalCompositeOperation = 'lighter';
        glow(c, x, rimY - S * 0.3, g.ch * 0.75, '#2f62ff', 0.09 * fl * f);
        if (fr > 0) glow(c, x, rimY - S * 0.3, g.ch * 0.7, '#ff4a1a', 0.3 * fr * f);
        glow(c, x, yb, S * 0.6, '#3d8bff', 0.1 * fl * f); // light pooling on the star cap
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        c.drawImage(body, x - ax, yb - ay, aw, ah);
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = f * fl * (1 - 0.7 * fr); c.drawImage(litB, x - ax, yb - ay, aw, ah);
        if (fr > 0) { c.globalAlpha = f * fr; c.drawImage(litR, x - ax, yb - ay, aw, ah); }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        blue.draw(c, f); red.draw(c, f);
        // a real slip: about a third of the rim across, small enough to flutter, still readable
        const pw = g.ch * 0.15, ph = pw * 0.56;
        for (const n of names) {
          // seen in 3D: tipping about its long axis squashes it top-to-bottom (past edge-on we see the blank back),
          // with a little yaw as it swings; the side turned away from us falls into shade
          const tip = Math.cos(n.flip + 0.5 * Math.sin(n.ph)), yaw = 0.82 + 0.18 * Math.cos(n.yaw + n.age * 1.3);
          const back = tip < 0, sy = Math.max(0.05, Math.abs(tip));
          const img = back ? art('slipBack' + n.who, pw, ph, c => paintNameSlip(c, pw, ph, [], 263 + n.who * 31), 'back')
            : art('name' + n.who, pw, ph, c => paintNameSlip(c, pw, ph, GOBLET_NAMES[n.who], 263 + n.who * 31), fontsTag());
          const a = f, hot = 1 - sm(0.2, 1.6, n.age); // its edges glow as it leaves the fire, then cool
          c.globalCompositeOperation = 'lighter'; glow(c, n.x, n.y, pw * (0.7 + 0.5 * hot), '#ff7a2a', (0.08 + 0.4 * hot) * a); c.globalCompositeOperation = 'source-over';
          put(c, img, n.x, n.y, pw, ph, n.rot, yaw, sy * (back ? -1 : 1), a);
          const shade = (1 - sy) * 0.55 + (back ? 0.12 : 0); // turning edge-on darkens it
          if (shade > 0.02) put(c, art('slipDark' + n.who, pw, ph, c => { paintNameSlip(c, pw, ph, [], 263 + n.who * 31); c.globalCompositeOperation = 'source-atop'; c.fillStyle = '#120a04'; c.fillRect(0, 0, pw, ph); }, 'dark'), n.x, n.y, pw, ph, n.rot, yaw, sy * (back ? -1 : 1), a * shade);
        }
      },
    };
  });

  /* =================================================================
     3  About Time — the red-dress wedding blown apart by the storm. We look out from under the marquee: its
        scalloped canvas thrashes, the festoon lights swing, ribbons stream off the tent poles, rain drives in
        sideways, and Tim and Mary stand laughing on the lawn under one umbrella that sways in the gusts.
        Every motion is driven by ONE scene clock (ABOUT.st, advanced at ABOUT.ts), so the time-travel gimmick
        (`timeRewind`) can freeze the rain in mid-air and run the whole storm backwards.
     ================================================================= */
  const aboutTimeCouple = new Image();
  aboutTimeCouple.src = aboutTimeCoupleUrl;
  const aboutTimeUmbrella = new Image();
  aboutTimeUmbrella.src = aboutTimeUmbrellaUrl;
  const ABOUT_UMBRELLA_GRIP = { x: 769, y: 1030 }; // the cutout ends at the top of the fist
  const ABOUT_UMBRELLA_CANOPY = 526; // split the image just below the lowest rib tip
  const ABOUT_UMBRELLA_SHORTEN = 125; // shorten only the shaft, in source-image pixels
  const ABOUT_COUPLE_GRIP = { x: 381, y: 455 }; // center of Tim's fist in the source image
  const ABOUT = { ts: 1, st: 0 }; // scene time scale (1 normal, 0 frozen, < 0 rewinding) and the scene clock
  const hash1 = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  /* the wind, a pure function of scene time (so it rewinds too): a breeze, flurries, and a gust every ~7 s */
  const GUST_P = 7;
  function gustAt(st) {
    let w = 0; const k0 = Math.floor(st / GUST_P);
    for (let k = k0 - 1; k <= k0 + 1; k++) {
      const c = k * GUST_P + 2 + hash1(k) * 3, pk = 0.5 + 0.5 * hash1(k + 71);
      w = Math.max(w, sm(c - 0.9, c, st) * (1 - sm(c + 1.4, c + 3.2, st)) * pk);
    }
    return w;
  }
  const windAt = st => 0.16 + 0.06 * Math.sin(st * 1.7) + 0.04 * Math.sin(st * 4.3 + 1) + 0.35 * gustAt(st); // an evening breeze

  /* a golden evening beyond the marquee: sky, the headland and sea, and the lawn in the low sun */
  function paintStormSky(c, w, h) {
    const hz = h * 0.6, rnd = rng(23);
    c.fillStyle = lin(c, 0, 0, 0, hz, ['#4a6aa8', '#7c88c0', '#c49ab8', '#f4b494', '#ffd49a']); c.fillRect(0, 0, w, hz + 2);
    c.fillStyle = lin(c, 0, hz - h * 0.06, 0, hz + h * 0.04, ['rgba(255,200,140,0)', 'rgba(150,150,190,0.5)', 'rgba(110,120,160,0.7)']); c.fillRect(0, hz - h * 0.06, w, h * 0.1); // the sea, catching the sky
    c.fillStyle = lin(c, 0, hz - h * 0.06, 0, hz + h * 0.02, ['#6a6a8a', '#4a5268']); c.beginPath(); c.moveTo(0, hz + h * 0.02);
    for (let i = 0; i <= 24; i++) { const u = i / 24; c.lineTo(u * w, hz - h * (0.02 + 0.035 * Math.sin(u * 5.3 + 1) * Math.sin(u * 2.1) + 0.012 * rnd())); }
    c.lineTo(w, h); c.lineTo(0, h); c.fill();
    // the lawn: grass in the low gold light, long and soft
    c.fillStyle = lin(c, 0, hz, 0, h, ['#6a7a3a', '#4a6a2e', '#3a5a26']); c.fillRect(0, hz + h * 0.015, w, h);
    c.fillStyle = lin(c, 0, hz, 0, h, ['rgba(255,200,120,0.35)', 'rgba(255,190,120,0.12)', 'rgba(255,190,120,0)']); c.fillRect(0, hz, w, h);
    speckle(c, rnd, 0, hz + h * 0.03, w, h, (w * h) / 200, ['rgba(140,170,70,0.35)', 'rgba(30,50,20,0.3)', 'rgba(255,220,150,0.14)'], 0.5, 1.6);
  }
  /* a wide strip of soft evening cloud, pink and gold underneath, tiled and scrolled with the breeze */
  function paintClouds(c, w, h) {
    const rnd = rng(77);
    for (let i = 0; i < 34; i++) {
      const x = rnd() * w, y = h * (0.2 + rnd() * 0.6), r = h * (0.1 + rnd() * 0.22), k = y / h;
      for (const dx of [-w, 0, w]) { c.fillStyle = rad(c, x + dx, y, 0, r, [`rgba(255,${(200 + 30 * (1 - k)) | 0},${(190 - 40 * k) | 0},0.35)`, 'rgba(255,200,170,0)']); c.beginPath(); c.ellipse(x + dx, y, r * 2.2, r * 0.45, 0, 0, TAU); c.fill(); }
    }
  }

  def('stormWedding', (A, o) => {
    const s = sideOf(o), art = Art(A); let flash = 0, nextFlash = R(6, 10), pt = 0;
    ABOUT.st = 0; ABOUT.ts = 1;
    // rain: each drop has a depth z (far ones slower, thinner, dimmer); positions are in picture fractions
    const rain = Array.from({ length: 460 }, () => ({ u: Math.random() * 1.3 - 0.15, v: Math.random(), z: R(0.25, 1) }));
    const ripples = [];
    const petals = Array.from({ length: 34 }, (_, i) => ({ u: Math.random(), v: R(0.35, 1), z: R(0.5, 1.2), ph: R(0, TAU), sp: R(2, 5), c: pick(['#c8202e', '#e8404a', '#f6d0d4', '#fff4e6']), big: i < 8 }));
    const ribbons = [-1, 1].flatMap(sd => [0, 1, 2].map(k => ({ sd, k, c: ['#fff4e6', '#f0b8c0', '#c8202e'][k] })));
    let st = 0;
    return {
      update(dt) {
        const ts = ABOUT.ts, g = G(A), sdt = dt * ts; st += sdt; ABOUT.st = st; pt += dt;
        const w = windAt(st), dir = s;
        // the rain falls along the wind: its speed (in picture heights / s) and slant, all scaled by scene time
        for (const d of rain) {
          const vy = 1.25 + 0.9 * d.z, vx = dir * (0.18 + 0.55 * w) * vy * (g.ch / g.W);
          d.u += vx * sdt; d.v += vy * sdt;
          if (d.v > 1.02) { if (ts > 0 && d.z > 0.55 && ripples.length < 70) ripples.push({ u: d.u, v: R(0.7, 1), age: 0 }); d.v -= 1.08; d.u = Math.random() * 1.3 - 0.15; }
          else if (d.v < -0.06) { d.v += 1.08; d.u = Math.random() * 1.3 - 0.15; }
          if (d.u > 1.15) d.u -= 1.3; else if (d.u < -0.15) d.u += 1.3;
        }
        for (const r of ripples) r.age += sdt;
        for (let i = ripples.length - 1; i >= 0; i--) if (ripples[i].age > 0.6 || ripples[i].age < 0) ripples.splice(i, 1);
        for (const p of petals) {
          p.u += dir * (0.05 + 0.32 * w) * p.z * sdt + Math.sin(st * 1.3 + p.ph) * 0.01 * sdt;
          p.v += (0.05 + 0.04 * Math.sin(st * p.sp + p.ph) - 0.06 * gustAt(st)) * p.z * sdt;
          if (p.u > 1.08) p.u -= 1.16; else if (p.u < -0.08) p.u += 1.16;
          if (p.v > 1.04) p.v -= 0.7; else if (p.v < 0.3) p.v += 0.7;
        }
        // sheet lightning far out to sea, only while time runs forwards
        flash = Math.max(0, flash - dt * 3.5);
        if (false && (nextFlash -= dt) <= 0) { flash = 1; nextFlash = R(9, 16); setTimeout(() => (flash = Math.max(flash, 0.7)), 140); }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, w = windAt(st), dir = s, ts = ABOUT.ts;
        // the storm beyond, clouds racing with the wind (scene time, so they run back when time does)
        c.globalAlpha = f; c.drawImage(art('sky', g.W, g.ch, paintStormSky), 0, g.top, g.W, g.ch);
        const cl = art('clouds', g.W, g.ch * 0.55, paintClouds), off = ((st * 0.035 * g.W * dir) % g.W + g.W) % g.W;
        { const sx = sideX(g, -s, 0.24), sy = g.top + g.ch * 0.52; c.globalCompositeOperation = 'lighter'; glow(c, sx, sy, g.ch * 0.6, '#ffb070', 0.3 * f); glow(c, sx, sy, g.ch * 0.12, '#fff0c8', 0.7 * f); c.fillStyle = `rgba(255,244,214,${f})`; c.beginPath(); c.arc(sx, sy, g.ch * 0.03, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over'; } // the low sun
        c.drawImage(cl, off - g.W, g.top, g.W, g.ch * 0.55); c.drawImage(cl, off, g.top, g.W, g.ch * 0.55);
        if (flash > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = f * flash * 0.5; c.fillStyle = lin(c, 0, g.top, 0, g.top + g.ch * 0.62, ['rgba(170,190,255,0.7)', 'rgba(170,190,255,0.25)', 'rgba(170,190,255,0)']); c.fillRect(0, g.top, g.W, g.ch * 0.62); c.globalCompositeOperation = 'source-over'; }
        // puddle ripples on the lawn (they shrink back into the ground when time runs backwards)
        c.globalAlpha = f; c.lineWidth = Math.max(1, 1.2 * K);
        if (false) for (const r of ripples) { const k = clamp(r.age / 0.6, 0, 1), y = g.top + r.v * g.ch, rr = (4 + 22 * k) * K * (0.5 + (r.v - 0.7) * 2); c.strokeStyle = `rgba(255,210,170,${0.35 * (1 - k)})`; c.beginPath(); c.ellipse(r.u * g.W, y, rr, rr * 0.22, 0, 0, TAU); c.stroke(); }
        // the couple, on the lawn just outside the marquee
        const H = g.ch * 0.56, z = A.logo(), y = g.bot - g.ch * 0.03;
        const x = s > 0 ? Math.max(sideX(g, s, 0.31), z.x + z.rx + H * 0.24) : Math.min(sideX(g, s, 0.31), z.x - z.rx - H * 0.24); // clear of the monogram
        if (aboutTimeCouple.complete && aboutTimeCouple.naturalWidth) {
          const scale = H / aboutTimeCouple.naturalHeight;
          const gripY = ABOUT_COUPLE_GRIP.y * scale - H;
          // Lean into gusts and breathe around the feet, which stay planted at y = 0.
          const lean = 0.021 * w + 0.004 * Math.sin(st * 1.6);
          const breath = 1 + 0.006 * Math.sin(st * 1.9);
          const handX = -lean * gripY, handY = breath * gripY;
          const umbrellaReady = false; // no umbrella on a fine evening
          const umbrellaWidth = H * 0.8;
          const umbrellaScale = umbrellaReady ? umbrellaWidth / aboutTimeUmbrella.naturalWidth : 0;
          const umbrellaLeft = -ABOUT_UMBRELLA_GRIP.x * umbrellaScale;
          const canopyTop = (ABOUT_UMBRELLA_SHORTEN - ABOUT_UMBRELLA_GRIP.y) * umbrellaScale;
          const rot = 0.32 + w * (0.028 * Math.sin(st * 7.3) + 0.006 * Math.sin(st * 17));
          contact(c, x + dir * H * 0.05, y, H * 0.38, H * 0.045, 0.6 * f);
          c.save();
          c.translate(x, y);
          c.scale(dir, 1);
          c.globalAlpha = f;

          // Let their hair overlap the back of the canopy when they tuck underneath.
          if (umbrellaReady) {
            c.save();
            c.translate(handX, handY);
            c.rotate(rot);
            c.drawImage(aboutTimeUmbrella, 0, 0, aboutTimeUmbrella.naturalWidth, ABOUT_UMBRELLA_CANOPY,
              umbrellaLeft, canopyTop, umbrellaWidth, ABOUT_UMBRELLA_CANOPY * umbrellaScale);
            c.restore();
          }

          c.save();
          c.transform(1, 0, -lean, breath, 0, 0);
          c.drawImage(aboutTimeCouple, -ABOUT_COUPLE_GRIP.x * scale, -H, aboutTimeCouple.naturalWidth * scale, H);
          c.restore();

          if (umbrellaReady) {
            const shaftTop = ABOUT_UMBRELLA_CANOPY - 1;
            const shaftHeight = aboutTimeUmbrella.naturalHeight - shaftTop;
            c.translate(handX, handY);
            c.rotate(rot);
            c.drawImage(aboutTimeUmbrella, 0, shaftTop, aboutTimeUmbrella.naturalWidth, shaftHeight,
              umbrellaLeft, canopyTop + shaftTop * umbrellaScale, umbrellaWidth, (shaftHeight - ABOUT_UMBRELLA_SHORTEN) * umbrellaScale);
          }
          c.restore();
        }
        // the rain: three depths, each one batched path; streak length follows speed, so frozen drops hang as beads
        const sp = Math.abs(ts);
        if (o.rain) for (const [z0, z1, a, wd] of [[0, 0.5, 0.18, 0.8], [0.5, 0.8, 0.28, 1.1], [0.8, 1.01, 0.4, 1.6]]) {
          c.strokeStyle = `rgba(200,215,235,${a})`; c.lineWidth = wd * K * (sp < 0.3 ? 1.6 : 1); c.beginPath();
          for (const d of rain) {
            if (d.z < z0 || d.z >= z1) continue;
            const vy = 1.25 + 0.9 * d.z, vx = dir * (0.18 + 0.55 * w) * vy, L = 0.028 * sp + 0.003, x0 = d.u * g.W, y0 = g.top + d.v * g.ch;
            c.moveTo(x0, y0); c.lineTo(x0 - vx * L * g.ch * Math.sign(ts || 1), y0 - vy * L * g.ch * Math.sign(ts || 1));
          }
          c.globalAlpha = f; c.stroke();
        }
        // petals and confetti whipping across: tumbling, flipping in 3D
        for (const p of petals) {
          const px = p.u * g.W, py = g.top + p.v * g.ch, sz = (p.big ? 9 : 5) * K * p.z, flip = Math.cos(st * p.sp * 1.7 + p.ph), rot = st * p.sp + p.ph;
          c.save(); c.translate(px, py); c.rotate(rot); c.scale(1, Math.max(0.12, Math.abs(flip)));
          c.globalAlpha = f * 0.9; c.fillStyle = flip > 0 ? p.c : '#5a0a10'; c.beginPath(); c.ellipse(0, 0, sz, sz * 0.62, 0, 0, TAU); c.fill(); c.restore();
        }
        // the marquee: its tent poles at the edges with ribbons streaming, the scalloped valance thrashing overhead
        const top = g.top, vb = top + g.ch * 0.11;
        for (const sd of [-1, 1]) {
          const px = sd < 0 ? g.W * 0.025 : g.W * 0.975, pw = g.W * 0.012;
          c.fillStyle = lin(c, px - pw, 0, px + pw, 0, ['#1a120a', '#6a5038', '#2a1c10']); c.fillRect(px - pw, top, pw * 2, g.ch);
          c.fillStyle = 'rgba(255,190,130,0.25)'; c.fillRect(px - pw * 0.2, top, pw * 0.3, g.ch);
        }
        for (const rb of ribbons) {
          const px = rb.sd < 0 ? g.W * 0.025 : g.W * 0.975, py = vb + g.ch * (0.02 + rb.k * 0.012), L = g.ch * (0.16 + rb.k * 0.04), wd = g.ch * 0.012;
          const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14, wave = Math.sin(st * 11 - u * 9 + rb.k * 2 + rb.sd) * L * 0.07 * u * (0.4 + w); pts.push([px + dir * u * L * (0.35 + 0.65 * w), py + u * L * (0.85 - 0.8 * w) + wave]); }
          c.globalAlpha = f; c.strokeStyle = rb.c; c.lineWidth = wd; c.lineCap = 'butt'; path(c, pts); c.stroke();
          c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = wd * 0.35; c.stroke(); c.lineCap = 'round';
        }
        // the valance: canvas pleats lit warm from below by the lights; its scalloped hem billows and snaps in the gusts
        const N = 11, sc = g.W / N, val = c => {
          c.moveTo(-10, top - 10); c.lineTo(g.W + 10, top - 10);
          for (let i = N; i >= 0; i--) {
            const u = i / N, bil = (0.35 * w + 0.12) * Math.sin(st * 6.5 - u * 7 * dir) + 0.3 * w * Math.sin(st * 13 - u * 13 * dir) * 0.4;
            const yh = vb - g.ch * 0.04 * bil - g.ch * 0.02 * w, xh = i * sc + dir * sc * 0.08 * w;
            if (i === N) c.lineTo(g.W + 10, yh); else c.quadraticCurveTo(xh + sc / 2, yh + g.ch * (0.05 - 0.02 * w), xh, yh);
          }
          c.lineTo(-10, vb); c.closePath();
        };
        fillP(c, val, lin(c, 0, top, 0, vb + g.ch * 0.05, ['#2a2018', '#8a7458', '#e8d8b8', '#f6e8cc']));
        within(c, val, c => { c.strokeStyle = 'rgba(60,40,20,0.35)'; c.lineWidth = Math.max(1, sc * 0.04); for (let i = 0; i <= N; i++) { const xx = i * sc + dir * sc * 0.08 * w; c.beginPath(); c.moveTo(xx + sc * 0.5, top); c.lineTo(xx, vb + g.ch * 0.06); c.stroke(); } });
        c.globalAlpha = f * 0.6; c.strokeStyle = 'rgba(255,220,170,0.8)'; c.lineWidth = Math.max(1, 1.5 * K); c.beginPath(); val(c); c.stroke(); c.globalAlpha = f;
        // festoon lights: two strings hanging from the valance, swinging with the wind, each bulb on its own drop
        const bulb = A.sprite({ s: 'bokeh', c: '#ffd59a' }, 128);
        for (const [row, y0, sag] of [[0, 0.135, 0.07], [1, 0.2, 0.09]]) {
          const pts = [], n = 14, sway = g.ch * 0.02 * (w * dir + 0.4 * Math.sin(st * 2.1 + row));
          for (let i = 0; i <= n; i++) { const u = i / n, k = 4 * u * (1 - u); pts.push([u * g.W + sway * k * 0.8, top + g.ch * (y0 + sag * k) - Math.abs(sway) * k * 0.3]); }
          c.globalAlpha = f; c.strokeStyle = '#1a1410'; c.lineWidth = Math.max(1, 1.4 * K); path(c, pts); c.stroke();
          c.globalCompositeOperation = 'lighter';
          for (let i = 1; i < n; i++) {
            const [bx, by] = pts[i], sw = Math.sin(st * 4 + i * 1.3 + row) * 0.2 * (0.3 + w) + 0.35 * w * dir, ly = g.ch * 0.018;
            const lx = bx + Math.sin(sw) * ly, lyy = by + Math.cos(sw) * ly, flick = 0.85 + 0.15 * Math.sin(pt * 23 + i * 7) * Math.sin(pt * 9 + i);
            c.globalAlpha = 1; glow(c, lx, lyy, g.ch * 0.1, '#ffa860', 0.22 * f * flick); glow(c, lx, lyy, g.ch * 0.022, '#ffe6b8', 0.9 * f * flick);
            c.globalAlpha = f * 0.35 * flick; blit(c, bulb, lx, lyy, g.ch * (0.05 + row * 0.012));
          }
          c.globalCompositeOperation = 'source-over';
        }
        c.globalAlpha = 1;
      },
      dispose() { ABOUT.ts = 1; },
    };
  });

  /* About Time: Tim's gift. Every 9–13 s time stops — the rain hangs in the air — then runs backwards: a clock face
     of light rings the monogram with its hands whirling anticlockwise, light runs back along the letters, the
     letters trail afterimages, and the storm rewinds (rain rising, the dress and umbrella un-blowing) until it
     snaps forward again in a flash. Drawn in the .props SVG (on the letters); drives ABOUT.ts for the scene. */
  def('timeRewind', (A, o) => {
    const NS = 'http://www.w3.org/2000/svg', host = document.querySelector('.props'), logo = document.querySelector('.logo');
    const C = [615, 540], RAD = 700;
    const el = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent?.appendChild(e); return e; };
    const root = el('g', { class: 'fx-rewind', opacity: 0 }, host);
    root.innerHTML = `<defs><filter id="rw-blur" filterUnits="userSpaceOnUse" x="-500" y="-500" width="2300" height="2200"><feGaussianBlur stdDeviation="10"/></filter>
      <radialGradient id="rw-flash"><stop offset="0" stop-color="#fffaf0"/><stop offset="0.3" stop-color="#ffe2b0" stop-opacity="0.7"/><stop offset="1" stop-color="#ffb060" stop-opacity="0"/></radialGradient></defs>`;
    const ds = ['mN', 'mTs', 'mTb'].map(id => document.getElementById(id).getAttribute('d'));
    // afterimages: copies of the letters that lag behind in time
    const echoes = [0, 1, 2].map(i => { const g = el('g', { fill: ['#b8683a', '#9a4a5a', '#6a3a6a'][i], opacity: 0 }, root); ds.forEach(d => el('path', { d }, g)); return g; }); // deep amber, rose and plum: they read on the bright evening sky
    // the clock: a faint smoky face, 60 ticks (12 long) and two hands in dark bronze with a thin gold edge, so it reads on the bright evening sky
    const clock = el('g', { opacity: 0 }, root);
    el('circle', { cx: C[0], cy: C[1], r: RAD + 60, fill: '#2a1428', opacity: 0.2, filter: 'url(#rw-blur)' }, clock);
    const dial = el('g', {}, clock);
    let ticks = '';
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, big = i % 5 === 0, r0 = RAD - (big ? 60 : 26); ticks += `M${(C[0] + Math.cos(a) * r0).toFixed(1)},${(C[1] + Math.sin(a) * r0).toFixed(1)}L${(C[0] + Math.cos(a) * RAD).toFixed(1)},${(C[1] + Math.sin(a) * RAD).toFixed(1)}`; }
    for (const [sw, op, filt, col] of [[22, 0.3, 'url(#rw-blur)', '#2a1020'], [9, 0.95, '', '#4a2418'], [3, 0.9, '', '#e8b060']]) el('path', { d: ticks, stroke: col, 'stroke-width': sw, 'stroke-linecap': 'round', opacity: op, ...(filt ? { filter: filt } : {}) }, dial);
    el('circle', { cx: C[0], cy: C[1], r: RAD + 30, fill: 'none', stroke: '#4a2418', 'stroke-width': 7, opacity: 0.8 }, dial); el('circle', { cx: C[0], cy: C[1], r: RAD + 30, fill: 'none', stroke: '#e8b060', 'stroke-width': 2, opacity: 0.8 }, dial);
    const hand = (len, wd) => { const g = el('g', {}, clock); for (const [sw, op, filt, col] of [[wd * 4, 0.3, 'url(#rw-blur)', '#2a1020'], [wd * 1.4, 1, '', '#3a1a14'], [wd * 0.4, 0.9, '', '#f0c070']]) el('path', { d: `M${C[0]},${C[1] + 40}L${C[0]},${C[1] - len}`, stroke: col, 'stroke-width': sw, 'stroke-linecap': 'round', opacity: op, ...(filt ? { filter: filt } : {}) }, g); return g; };
    const hourH = hand(380, 14), minH = hand(600, 8);
    // light running back along the letters' outlines
    const traces = ds.map(d => { const g = el('g', {}, root); return [el('path', { d, fill: 'none', stroke: '#c0602a', 'stroke-width': 26, pathLength: 1000, 'stroke-dasharray': '140 860', filter: 'url(#rw-blur)', 'stroke-linecap': 'round' }, g), el('path', { d, fill: 'none', stroke: '#fff2d0', 'stroke-width': 6, pathLength: 1000, 'stroke-dasharray': '140 860', 'stroke-linecap': 'round' }, g)]; });
    const flashC = el('circle', { cx: C[0], cy: C[1], r: 0, fill: 'url(#rw-flash)' }, root);
    const toScreen = ([x, y]) => { const r = logo.getBoundingClientRect(); return [r.left + (x + 30) / 1290 * r.width, r.top + (y + 30) / 1150 * r.height]; };

    // one jump: time slows to a stop (0–0.6), hangs (–0.9), runs back, faster and faster (–3.2), snaps forward (3.2)
    const T_STOP = 0.6, T_BACK = 0.9, T_SNAP = 3.2, T_END = 4.2;
    let t = 0, next = o.first ?? R(4.5, 5.5), cast = -1, hourA = 0, minA = 0, trace = 0, snapped = false;
    if (import.meta.env?.DEV) window.__rewind = () => { next = t; }; // dev: fire a time jump now
    const tsAt = ct => ct < T_STOP ? 1 - sm(0, T_STOP, ct) : ct < T_BACK ? 0 : ct < T_SNAP ? -2.4 * sm(T_BACK, T_BACK + 1, ct) * (1 - 0.4 * sm(T_SNAP - 0.5, T_SNAP, ct)) : 1;
    return {
      update(dt) {
        t += dt;
        if (cast >= 0) cast += dt;
        else if (!this.ending && t >= next && this.fa > 0.95) { cast = 0; snapped = false; minA = hourA = 0; trace = 0; }
        if (cast >= 0) {
          ABOUT.ts = this.ending ? 1 : tsAt(cast);
          const back = Math.min(0, ABOUT.ts);
          minA += back * dt * 1.4 * TAU; hourA += back * dt * 0.12 * TAU; trace += back * dt * 420;
          if (!snapped && cast >= T_SNAP) {
            snapped = true;
            const [x, y] = toScreen([705, 497]);
            A.burst(x, y, { c: ['#fff6e0', '#ffd890', '#ffb060'], n: [36, 50], speed: [200, 620], g: 60, drag: 2.2, life: [0.5, 1.2], size: [4, 10] });
          }
          if (cast >= T_END) { cast = -1; ABOUT.ts = 1; next = t + R(o.every?.[0] ?? 9, o.every?.[1] ?? 13); }
        }
      },
      draw() {
        const on = cast >= 0, ct = cast;
        const show = on ? sm(0, 0.5, ct) * (1 - sm(T_SNAP, T_SNAP + 0.5, ct)) : 0;
        root.setAttribute('opacity', (this.fa * (on ? 1 : 0)).toFixed(3));
        if (!on) return;
        // the clock appears as time stops; when it snaps forward it flies outward and is gone
        const out = sm(T_SNAP, T_END, ct);
        clock.setAttribute('opacity', (show * 0.85 + (ct >= T_SNAP ? (1 - out) * 0.6 : 0)).toFixed(3));
        clock.setAttribute('transform', `translate(${C[0]} ${C[1]}) scale(${(0.92 + 0.08 * sm(0, 0.6, ct) + 0.5 * out).toFixed(3)}) translate(${-C[0]} ${-C[1]})`);
        dial.setAttribute('transform', `rotate(${(minA * 180 / Math.PI * 0.05).toFixed(2)} ${C[0]} ${C[1]})`);
        hourH.setAttribute('transform', `rotate(${(hourA * 180 / Math.PI + 300).toFixed(2)} ${C[0]} ${C[1]})`);
        minH.setAttribute('transform', `rotate(${(minA * 180 / Math.PI).toFixed(2)} ${C[0]} ${C[1]})`);
        // light runs backwards round each letter while time does
        const run = sm(T_BACK - 0.2, T_BACK + 0.3, ct) * (1 - sm(T_SNAP - 0.1, T_SNAP + 0.2, ct));
        traces.forEach((tr, i) => tr.forEach(p => { p.setAttribute('stroke-dashoffset', (-trace + i * 333).toFixed(1)); p.setAttribute('opacity', run.toFixed(3)); }));
        // afterimages trail behind the letters, further the faster time runs back
        const sp = -Math.min(0, ABOUT.ts);
        echoes.forEach((e, i) => { const d = (i + 1) * 22 * sp + Math.sin(t * 30 + i) * 3 * sp; e.setAttribute('transform', `translate(${(-d).toFixed(1)} ${(d * 0.15).toFixed(1)})`); e.setAttribute('opacity', (run * 0.32 / (i + 1)).toFixed(3)); });
        // the jump forward: a flash at the heart of the monogram
        const fl = ct >= T_SNAP ? Math.exp(-(ct - T_SNAP) * 5) : 0;
        flashC.setAttribute('r', (fl > 0.01 ? 200 + 700 * (1 - fl) : 0).toFixed(1)); flashC.setAttribute('opacity', fl.toFixed(3));
      },
      dispose() { root.remove(); ABOUT.ts = 1; },
    };
  });

  /* =================================================================
     4  Beauty and the Beast — the enchanted rose under its glass, losing a petal
     ================================================================= */
  /* one rose petal, base at the origin pointing up (w = half width, h = height): velvet body darkening
     into the heart, a rolled lip catching the light, faint veins */
  function rosePetal(c, x, y, w, h, rot, pal, lip = 1) {
    const P = c => {
      c.moveTo(0, 0); c.bezierCurveTo(w * 0.62, -h * 0.04, w * 0.72, -h * 0.6, w * 0.52, -h * 0.86);
      c.bezierCurveTo(w * 0.3, -h * 1.1, -w * 0.3, -h * 1.1, -w * 0.52, -h * 0.86);
      c.bezierCurveTo(-w * 0.72, -h * 0.6, -w * 0.62, -h * 0.04, 0, 0);
    };
    c.save(); c.translate(x, y); c.rotate(rot);
    fillP(c, P, lin(c, 0, 0, 0, -h, [pal[0], [0.45, pal[1]], [0.85, pal[2]], pal[3]]));
    within(c, P, c => {
      c.fillStyle = lin(c, -w * 0.7, 0, w * 0.7, 0, ['rgba(20,0,6,0.45)', 'rgba(20,0,6,0)', 'rgba(20,0,6,0)', 'rgba(20,0,6,0.45)']); c.fillRect(-w, -h * 1.1, w * 2, h * 1.2);
      c.strokeStyle = 'rgba(40,0,10,0.22)'; c.lineWidth = Math.max(0.5, w * 0.025);
      for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(0, -h * 0.02); c.quadraticCurveTo(i * w * 0.12, -h * 0.5, i * w * 0.2, -h * 0.92); c.stroke(); }
      // the rolled lip: a lighter band and a bright edge
      c.lineWidth = h * 0.1 * lip; c.strokeStyle = pal[3]; c.globalAlpha = 0.85;
      c.beginPath(); c.moveTo(-w * 0.56, -h * 0.82); c.bezierCurveTo(-w * 0.3, -h * 1.03, w * 0.3, -h * 1.03, w * 0.56, -h * 0.82); c.stroke();
      c.globalAlpha = 1; c.lineWidth = Math.max(0.8, h * 0.025); c.strokeStyle = 'rgba(255,190,200,0.75)';
      c.beginPath(); c.moveTo(-w * 0.5, -h * 0.87); c.bezierCurveTo(-w * 0.29, -h * 1.08, w * 0.29, -h * 1.08, w * 0.5, -h * 0.87); c.stroke();
    });
    inner(c, P, 'rgba(25,0,8,0.7)', h * 0.18, 0, -h * 0.06);
    c.restore();
  }
  const RED = { back: ['#2a0008', '#6a0718', '#a8122c', '#d8445a'], mid: ['#3a000c', '#8a0c22', '#c41a34', '#ec4a62'], front: ['#45000e', '#9a0e26', '#d8243e', '#f2566c'] };
  /* The rose is modelled, not drawn: ~20 petals set round the stem at the golden angle, tight and upright in the
     middle and opening out (bigger, tilted, lips rolled back) towards the outside, like a real bloom. Each petal is
     a curved, cupped strip in 3D, projected for a camera a little above, sorted back to front and shaded by whether
     we see its sunlit outside or its velvety inside. y = where the bloom sits on the stem; r = its radius. */
  function paintRose(c, x, y, r) {
    const N = 26, GA = 2.39996, el = 0.32, ce = Math.cos(el), se = Math.sin(el);
    const P3 = q => [x + q[0], y - q[1] * ce + q[2] * se], depth = q => q[2] * ce + q[1] * se;
    const L = (() => { const v = [-0.45, 0.75, 0.55], m = Math.hypot(...v); return v.map(e => e / m); })(), V = [0, se, ce];
    // sepals under the bloom
    for (const [a, l] of [[-2.4, 0.55], [-0.75, 0.55], [-1.6, 0.4], [-2.95, 0.45], [-0.2, 0.45]]) {
      c.save(); c.translate(x, y + r * 0.06); c.rotate(-a - Math.PI / 2);
      c.beginPath(); c.moveTo(-r * 0.07, 0); c.quadraticCurveTo(-r * 0.08, r * l * 0.6, r * 0.03, r * l); c.quadraticCurveTo(r * 0.02, r * l * 0.5, r * 0.07, 0); c.closePath();
      c.fillStyle = lin(c, -r * 0.07, 0, r * 0.07, 0, ['#0c240e', '#3a7430', '#12321a']); c.fill(); c.restore();
    }
    const quads = [], rims = [];
    const NU = 14, NV = 12;
    for (let i = 0; i < N; i++) {
      const k = i / (N - 1), th = i * GA + 0.6;
      const h = r * (0.86 + 0.18 * k) * (0.94 + 0.12 * hash1(i * 7.3)), half = lerp(1.75, 1.0, k), r0 = r * (0.02 + 0.08 * k), e = h * lerp(0.05, 0.78, Math.pow(k, 1.5)), lift = lerp(1, 0.66, k), curl = lerp(0.12, 0.55, k);
      const pt = (u, v) => {
        const a = th + u * half * (0.3 + 0.7 * Math.sin(Math.min(1, v * 1.5) * Math.PI / 2));
        let rad = r0 + e * Math.sin(Math.min(1, v * 1.25) * Math.PI / 2) + h * 0.08 * (1 - u * u) * Math.sin(Math.PI * v), up = h * v * lift - h * 0.16 * u * u * v * v * v; // round-bellied, cupped across, a rounded top
        if (v > 0.74) { const t = (v - 0.74) / 0.26; rad += curl * h * 0.32 * t * t; up -= curl * h * 0.12 * t * t; } // lip rolls back
        return [rad * Math.cos(a), up, rad * Math.sin(a)];
      };
      const G_ = []; for (let j = 0; j <= NV; j++) { const row = []; for (let m = 0; m <= NU; m++) row.push(pt(-1 + 2 * m / NU, j / NV)); G_.push(row); }
      for (let j = 0; j < NV; j++) for (let m = 0; m < NU; m++) {
        const q0 = G_[j][m], q1 = G_[j][m + 1], q2 = G_[j + 1][m + 1], q3 = G_[j + 1][m];
        const du = [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]], dv = [q3[0] - q0[0], q3[1] - q0[1], q3[2] - q0[2]];
        let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]; const nl = Math.hypot(...n) || 1; n = n.map(e_ => e_ / nl);
        const inside = n[0] * V[0] + n[1] * V[1] + n[2] * V[2] < 0; if (inside) n = n.map(e_ => -e_);
        const v = (j + 0.5) / NV, diff = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
        const occ = lerp(0.45, 1, Math.pow(k, 0.6)) * lerp(0.55, 1, v); // deep in the bloom and near the base is darker
        const uu = Math.abs(-1 + 2 * (m + 0.5) / NU), lum = (0.18 + 0.82 * diff) * occ * (inside ? 0.8 : 1) * (1 - 0.45 * uu * uu * uu); // petal edges tuck into shadow
        quads.push({ z: depth([(q0[0] + q2[0]) / 2, (q0[1] + q2[1]) / 2, (q0[2] + q2[2]) / 2]) + k * 1e-3, pts: [q0, q1, q2, q3].map(P3), lum, v, inside });
      }
      rims.push({ z: depth(pt(0, 1)) + 1e-4, pts: G_[NV].map(P3), k });
    }
    quads.sort((a, b) => a.z - b.z);
    let ri = 0; rims.sort((a, b) => a.z - b.z);
    for (const q of quads) {
      while (ri < rims.length && rims[ri].z < q.z - r * 0.05) ri++;
      const l = q.lum, sat = q.inside ? 1 : 0.95;
      const col = `rgb(${Math.round(clamp(40 + 230 * l, 0, 255))},${Math.round(clamp(4 + 40 * l * l * sat, 0, 255))},${Math.round(clamp(14 + 60 * l * l, 0, 255))})`;
      c.beginPath(); q.pts.forEach(([sx, sy], j) => j ? c.lineTo(sx, sy) : c.moveTo(sx, sy)); c.closePath();
      c.fillStyle = col; c.fill(); c.strokeStyle = col; c.lineWidth = Math.max(0.6, r * 0.006); c.stroke(); // seal the seams
      if (q.v > 0.9) { c.strokeStyle = `rgba(255,170,185,${0.15 + 0.35 * l})`; c.lineWidth = Math.max(0.5, r * 0.01); c.beginPath(); c.moveTo(...q.pts[3]); c.lineTo(...q.pts[2]); c.stroke(); } // rim catching light
    }
  }
  function paintLeaf(c, x, y, L, rot, flip) {
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(1, flip);
    const P = c => { c.moveTo(0, 0); for (let i = 0; i <= 10; i++) { const u = i / 10, wv = Math.sin(Math.PI * u) * L * 0.26 * (1 + (i % 2) * 0.12); c.lineTo(u * L, -wv); } c.quadraticCurveTo(L * 0.5, L * 0.2, 0, 0); };
    fillP(c, P, lin(c, 0, -L * 0.25, 0, L * 0.12, ['#4a8a34', '#24561f', '#0e2c10']));
    within(c, P, c => { c.strokeStyle = 'rgba(200,255,170,0.35)'; c.lineWidth = L * 0.025; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * 0.5, -L * 0.05, L, 0); c.stroke(); c.lineWidth = L * 0.012; for (let i = 1; i < 6; i++) { const u = i / 6.5; c.moveTo(u * L, -L * 0.03 * (1 - u)); c.lineTo(u * L + L * 0.12, -L * 0.18 * Math.sin(Math.PI * u)); } c.stroke(); });
    inner(c, P, 'rgba(0,20,0,0.6)', L * 0.08, 0, L * 0.03);
    c.restore();
  }
  /* a turned (lathe) solid seen from a little above: prof = [[v, r], ...] from top (v=0) to bottom (v=1), r as a
     fraction of R. Each band is shaded by its slope (faces turned up catch the light), ridges get a bright line. */
  function lathe(c, cx, top, H, R, prof, pal, E = 0.13, topCol) {
    const X = q => q[1] * R, Y = q => top + q[0] * H;
    for (let i = 0; i < prof.length - 1; i++) {
      const a = prof[i], b = prof[i + 1], ra = X(a), rb = X(b), ya = Y(a), yb = Y(b);
      if (yb - ya < 0.01 && Math.abs(rb - ra) < 0.01) continue;
      const band = c => { c.moveTo(cx - ra, ya); c.ellipse(cx, ya, ra, ra * E, 0, Math.PI, 0, true); c.lineTo(cx + rb, yb); c.ellipse(cx, yb, rb, rb * E, 0, 0, Math.PI); c.closePath(); };
      fillP(c, band, metal(c, cx - Math.max(ra, rb), 0, cx + Math.max(ra, rb), 0, pal));
      const slope = (rb - ra) / Math.max(1e-3, yb - ya + Math.abs(rb - ra) * 0.3); // + widening downward = faces up
      if (slope > 0.05) fillP(c, band, `rgba(255,240,210,${Math.min(0.35, slope * 0.25)})`);
      else if (slope < -0.05) fillP(c, band, `rgba(10,4,0,${Math.min(0.45, -slope * 0.3)})`);
    }
    for (let i = 1; i < prof.length - 1; i++) { // turned ridges
      const q = prof[i], rr = X(q), yy = Y(q);
      c.strokeStyle = 'rgba(255,245,215,0.35)'; c.lineWidth = Math.max(0.6, H * 0.008); c.beginPath(); c.ellipse(cx, yy, rr, rr * E, 0, 0.15, Math.PI - 0.15); c.stroke();
    }
    const t = prof[0]; c.beginPath(); c.ellipse(cx, Y(t), X(t), X(t) * E, 0, 0, TAU); c.fillStyle = topCol || metal(c, cx - X(t), 0, cx + X(t), 0, pal); c.fill(); // top face
  }
  /* the bell jar: a glass dome on a gilded mahogany base, drawn as back (behind the rose) and front (over it) */
  function jarP(x, jb, jt, jw) { return c => { c.moveTo(x - jw, jb); c.lineTo(x - jw, jt + jw * 0.9); c.ellipse(x, jt + jw * 0.9, jw, jw * 0.9, 0, Math.PI, TAU); c.lineTo(x + jw, jb); c.ellipse(x, jb, jw, jw * 0.12, 0, 0, Math.PI); c.closePath(); }; }
  function paintJarBack(c, x, jb, jt, jw, yb, wj, hj) {
    const rnd = rng(5);
    // base: a small gilded turned stand, the glass seated in its top
    const bh = yb - jb, R = jw * 1.06, AGOLD = ['#1e1204', '#5a3a10', '#a87a2c', '#d8b060', '#8a6020', '#3a2408', '#7a5418', '#1a0e02'];
    contact(c, x, yb - bh * 0.05, R * 1.25, R * 0.22, 0.75);
    lathe(c, x, jb, bh, R, [[0, 0.9], [0.1, 0.94], [0.16, 0.86], [0.3, 0.8], [0.42, 0.86], [0.5, 0.78], [0.62, 0.7], [0.74, 0.86], [0.84, 1.0], [0.92, 1.03], [1, 1.0]], AGOLD, 0.13,
      rad(c, x, jb, 0, jw, ['#5a3210', '#3a1e08', '#2a1404']));
    c.fillStyle = '#e8c878'; for (let i = -12; i <= 12; i++) { const th = (i / 13) * Math.PI / 2, px = x + Math.sin(th) * R * 0.78, py = jb + bh * 0.62 + Math.cos(th) * R * 0.78 * 0.13; c.globalAlpha = 0.25 + 0.4 * Math.cos(th); c.beginPath(); c.arc(px, py, bh * 0.035 * Math.cos(th) + 0.3, 0, TAU); c.fill(); } c.globalAlpha = 1; // bead row
    // glass: the far wall and its rim on the base
    c.beginPath(); c.ellipse(x, jb, jw, jw * 0.12, 0, Math.PI, TAU); c.strokeStyle = 'rgba(200,225,255,0.35)'; c.lineWidth = jw * 0.03; c.stroke();
    fillP(c, jarP(x, jb, jt, jw), lin(c, x - jw, 0, x + jw, 0, ['rgba(190,215,240,0.16)', 'rgba(190,215,240,0.03)', 'rgba(190,215,240,0.01)', 'rgba(190,215,240,0.03)', 'rgba(190,215,240,0.14)']));
  }
  function paintJarFront(c, x, jb, jt, jw) {
    const P = jarP(x, jb, jt, jw);
    inner(c, P, 'rgba(225,240,255,0.55)', jw * 0.1); // fresnel: glass reads brighter at grazing angles
    within(c, P, c => {
      c.globalCompositeOperation = 'lighter';
      // a tall window reflection, bent round the curve
      c.fillStyle = lin(c, x - jw * 0.78, 0, x - jw * 0.5, 0, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.32)', 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0)']);
      c.beginPath(); c.moveTo(x - jw * 0.78, jb - jw * 0.15); c.lineTo(x - jw * 0.78, jt + jw * 0.85); c.quadraticCurveTo(x - jw * 0.72, jt + jw * 0.3, x - jw * 0.35, jt + jw * 0.12); c.lineTo(x - jw * 0.3, jt + jw * 0.22); c.quadraticCurveTo(x - jw * 0.55, jt + jw * 0.45, x - jw * 0.52, jt + jw * 0.9); c.lineTo(x - jw * 0.52, jb - jw * 0.15); c.closePath(); c.fill();
      c.fillStyle = lin(c, x + jw * 0.62, 0, x + jw * 0.8, 0, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.18)', 'rgba(255,255,255,0)']); c.fillRect(x + jw * 0.62, jt + jw * 0.8, jw * 0.18, jb - jt - jw);
      spec(c, x - jw * 0.3, jt + jw * 0.25, jw * 0.22, jw * 0.07, -0.5, 0.55);
    });
    // thick glass lip at the bottom, finial knob on top
    c.beginPath(); c.ellipse(x, jb, jw, jw * 0.12, 0, 0, Math.PI); c.strokeStyle = 'rgba(225,240,255,0.6)'; c.lineWidth = jw * 0.04; c.stroke();
    const ky = jt - jw * 0.02, kr = jw * 0.11;
    c.fillStyle = lin(c, x - kr * 0.5, 0, x + kr * 0.5, 0, ['rgba(200,225,255,0.5)', 'rgba(200,225,255,0.15)', 'rgba(200,225,255,0.45)']); c.fillRect(x - kr * 0.45, ky, kr * 0.9, jw * 0.08);
    c.fillStyle = rad(c, x, ky - kr * 0.6, 0, kr, ['rgba(255,255,255,0.9)', 'rgba(210,230,255,0.35)', 'rgba(210,230,255,0.55)'], x - kr * 0.35, ky - kr); c.beginPath(); c.arc(x, ky - kr * 0.6, kr, 0, TAU); c.fill();
  }
  /* a marble pedestal in the west wing: plinth, fluted column, gilt-edged top; origin top-left, w wide, h tall */
  function paintMarblePedestal(c, w, h) { // origin top-left, w wide, h tall: a turned marble baluster
    const MARB = ['#221a18', '#564a44', '#958a80', '#c4b9ae', '#857a70', '#2a2220'];
    lathe(c, w / 2, h * 0.07, h * 0.93, w * 0.5, [[0, 0.98], [0.05, 0.98], [0.07, 0.8], [0.11, 0.62], [0.17, 0.5], [0.24, 0.4], [0.4, 0.5], [0.56, 0.62], [0.68, 0.52], [0.76, 0.42], [0.8, 0.6], [0.86, 0.82], [0.9, 0.92], [1, 0.92]], MARB, 0.12,
      rad(c, w / 2, h * 0.07, 0, w * 0.5, ['#6a5e56', '#8a7e74', '#a89c92']));
    const rnd = rng(77); within(c, c => c.rect(0, 0, w, h), c => { c.globalCompositeOperation = 'source-atop'; grain(c, rnd, 0, h * 0.1, w, h * 0.85, 7, 'rgba(80,60,60,0.18)', 0.7, 0.1, 1.1); }); // veining, only on the stone
  }
  const petalArt = (art, r) => art('petal', r, r, c => { rosePetal(c, r / 2, r * 0.95, r * 0.42, r * 0.9, 0, RED.mid, 1.3); });
  def('rose', (A, o) => {
    const s = sideOf(o); let t = 0, next = R(2.5, 4); const fallen = [], falling = [], art = Art(A);
    const motes = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * TAU, r: R(0.25, 0.42), sp: R(0.3, 0.6), y: R(-0.2, 0.25), ph: R(0, TAU) }));
    return {
      update(dt) {
        t += dt;
        if (!this.ending && (next -= dt) <= 0 && fallen.length < 7) { next = R(3.5, 5.5); falling.push({ u: R(-0.08, 0.08), v: 0, rot: R(0, TAU), vr: R(-2, 2), age: 0, rest: R(-0.28, 0.28) }); }
        for (let i = falling.length - 1; i >= 0; i--) {
          const p = falling[i]; p.age += dt; p.v += dt * 0.11; p.u += Math.sin(p.age * 2.4) * dt * 0.06; p.rot += p.vr * dt;
          if (p.v >= 0.5) { fallen.push({ u: p.rest, rot: R(-0.5, 0.5) + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1), sx: R(0.35, 0.6) }); falling.splice(i, 1); }
        }
        for (const m of motes) m.a += m.sp * dt;
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        const ph = g.ch * 0.25, hj = g.ch * 0.5, wj = hj * 0.5, x = sideX(g, s, 0.3), floor = g.bot - g.ch * 0.05, yb = floor - ph * 0.93, bloomY = yb - hj * 0.58, br = wj * 0.3;
        const jt = yb - hj * 0.98, jb = yb - hj * 0.15, jw = wj * 0.5, sy = jb - hj * 0.005;
        const aw = wj * 1.4, ah = hj * 1.04, ax = aw / 2, ay = hj * 1.02, ox = x - ax, oy = yb - ay; // art box
        const back = art('back', aw, ah, c => paintJarBack(c, ax, jb - oy, jt - oy, jw, ay, wj, hj));
        const plant = art('plant', aw, ah, c => {
          const X = ax, SY = sy - oy, BY = bloomY - oy;
          c.strokeStyle = lin(c, X - wj * 0.03, 0, X + wj * 0.03, 0, ['#0a240c', '#2f6a2a', '#0e2c10']); c.lineWidth = wj * 0.032;
          c.beginPath(); c.moveTo(X, SY); c.bezierCurveTo(X - wj * 0.06, SY - hj * 0.15, X + wj * 0.07, SY - hj * 0.3, X, BY + br * 0.5); c.stroke();
          c.fillStyle = '#4a2a12'; for (const [u, sd] of [[0.2, 1], [0.38, -1], [0.55, 1], [0.7, -1]]) { const yy = SY - (SY - BY) * u, xx = X + Math.sin(u * 5) * wj * 0.03; c.beginPath(); c.moveTo(xx, yy - wj * 0.012); c.lineTo(xx + sd * wj * 0.05, yy - wj * 0.03); c.lineTo(xx, yy + wj * 0.012); c.fill(); }
          paintLeaf(c, X - wj * 0.005, SY - hj * 0.17, wj * 0.3, Math.PI + 0.55, -1);
          paintLeaf(c, X + wj * 0.02, SY - hj * 0.3, wj * 0.27, -0.5, 1);
          paintRose(c, X, BY + br * 0.42, br);
        });
        const front = art('front', aw, ah, c => paintJarFront(c, ax, jb - oy, jt - oy, jw));
        const pet = petalArt(art, br * 0.5);
        const pw = wj * 1.2, ped = art('ped', pw, ph * 1.02, c => paintMarblePedestal(c, pw, ph));
        const pulse = 0.8 + 0.2 * Math.sin(t * 1.6);
        // yb is the centre of the pedestal's top face (lathe top at 7% of ph), so the jar stand sits on it, not behind it
        c.globalAlpha = f; contact(c, x, floor, pw * 0.7, pw * 0.08, 0.6);
        c.globalAlpha = 0.22 * f; c.save(); c.translate(x, floor); c.scale(1, -1); c.drawImage(ped, -pw / 2, -ph * 0.02, pw, ph * 0.5); c.restore(); // reflection in the marble
        c.globalAlpha = f; c.drawImage(ped, x - pw / 2, floor - ph, pw, ph * 1.02);
        c.globalCompositeOperation = 'lighter';
        glow(c, x, bloomY, hj * 0.75, '#ff3a6a', 0.2 * pulse * f);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        c.drawImage(back, ox, oy, aw, ah);
        c.globalCompositeOperation = 'lighter'; glow(c, x, bloomY, br * 2.4, '#ff6a8a', 0.22 * pulse * f); c.globalCompositeOperation = 'source-over';
        c.drawImage(plant, ox, oy, aw, ah);
        c.globalCompositeOperation = 'lighter'; glow(c, x, bloomY - br * 0.3, br * 1.1, '#ffb0c0', 0.25 * pulse * f); c.globalCompositeOperation = 'source-over';
        const ps = br * 0.5;
        for (const p of fallen) put(c, pet, x + p.u * wj, sy + ps * 0.12, ps, ps, p.rot, p.sx, 1, f);
        for (const p of falling) put(c, pet, x + p.u * wj, bloomY + br * 0.3 + p.v * (sy - bloomY - br * 0.3) / 0.5, ps, ps, p.rot, Math.cos(p.age * 3.1), 1, f);
        c.globalAlpha = f; c.drawImage(front, ox, oy, aw, ah);
        c.globalCompositeOperation = 'lighter';
        for (const m of motes) {
          const mx = x + Math.cos(m.a) * jw * m.r * 1.6, my = bloomY + m.y * hj * 0.4 + Math.sin(m.a * 2 + m.ph) * 6 * K;
          glow(c, mx, my, 9 * K, '#ffd0dc', f * (0.45 + 0.35 * Math.sin(t * 3 + m.ph)));
        }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      },
    };
  });

  /* As the enchantment lifts, a rose-colored light sweeps the monogram and turns gold. */
  def('roseEnchantment', () => {
    const ns = 'http://www.w3.org/2000/svg';
    const root = document.createElementNS(ns, 'g');
    root.setAttribute('class', 'fx-rose-enchantment');
    root.setAttribute('opacity', '0');
    document.querySelector('.props').appendChild(root);

    const fills = [];
    const traces = [];
    for (const id of ['mN', 'mTs', 'mTb']) {
      const d = document.getElementById(id).getAttribute('d');
      const fill = document.createElementNS(ns, 'path');
      fill.setAttribute('d', d);
      fill.setAttribute('fill', '#ffc777');
      root.appendChild(fill);
      fills.push(fill);

      const trace = document.createElementNS(ns, 'path');
      trace.setAttribute('d', d);
      trace.setAttribute('fill', 'none');
      trace.setAttribute('pathLength', '1000');
      trace.setAttribute('stroke-linecap', 'round');
      trace.setAttribute('stroke-dasharray', '210 790');
      root.appendChild(trace);
      traces.push(trace);
    }

    const pulse = document.createElementNS(ns, 'circle');
    pulse.setAttribute('cx', '705');
    pulse.setAttribute('cy', '497');
    pulse.setAttribute('fill', 'none');
    pulse.setAttribute('stroke', '#ffe4a0');
    pulse.setAttribute('stroke-width', '5');
    root.appendChild(pulse);

    let time = 0, next = R(4.5, 5.0), cast = -Infinity;
    return {
      update(dt) {
        time += dt;
        if (!this.ending && this.fa > 0.95 && time >= next) {
          cast = time;
          next = time + R(8, 13);
        }
      },
      draw() {
        const age = time - cast;
        const visible = age < 2.8;
        const opacity = visible ? this.fa * sm(0, 0.12, age) * (1 - sm(1.65, 2.8, age)) : 0;
        root.setAttribute('opacity', opacity.toFixed(3));
        if (!visible) return;

        const warm = sm(0.35, 1.05, age);
        const wave = sm(0.12, 2.25, age) * 1000;
        const stroke = `rgb(255, ${Math.round(lerp(100, 237, warm))}, ${Math.round(lerp(147, 173, warm))})`;
        const shine = 0.32 * warm * (1 - sm(1.28, 2.8, age));
        fills.forEach(fill => fill.setAttribute('opacity', shine.toFixed(3)));
        traces.forEach((trace, i) => {
          trace.setAttribute('stroke', stroke);
          trace.setAttribute('stroke-width', (7 + 9 * Math.sin(Math.PI * sm(0.12, 2.8, age))).toFixed(2));
          trace.setAttribute('stroke-dashoffset', (i * 115 - wave).toFixed(1));
        });
        const ring = sm(0.72, 1.58, age);
        pulse.setAttribute('r', (17 + ring * 122).toFixed(1));
        pulse.setAttribute('opacity', (0.75 * sm(0.72, 0.9, age) * (1 - ring)).toFixed(3));
      },
      dispose() { root.remove(); },
    };
  });

  /* =================================================================
     5  Back to the Future — the clock tower: lightning down the cable, 88 mph, twin trails of fire
     ================================================================= */
  /* Hill Valley, 1955, the night of the storm: low cloud, the dark roofline of the square, a wet street and the
     lamppost the cable is tied to. Painted once, and kept dim so the logo stays the brightest thing on screen. */
  function paintHillValley(c, g, q) {
    const rnd = rng(163), gy = q.gy, sw = q.base;
    // dawn, a moment before sunrise: deep blue overhead warming through lilac and rose to a gold horizon
    c.fillStyle = lin(c, 0, g.top, 0, sw, ['#1a2550', '#3a3f78', '#7a5f96', '#c87a8e', '#f0a07a', '#ffc98a']); c.fillRect(0, 0, g.W, sw + 2);
    const sx = g.W * 0.7; // where the sun is about to rise, behind the rooftops
    c.save(); c.translate(sx, sw); c.scale(1, 0.45); c.fillStyle = rad(c, 0, 0, 0, g.W * 0.55, ['rgba(255,236,190,0.95)', 'rgba(255,200,140,0.5)', 'rgba(255,170,130,0.15)', 'rgba(255,170,130,0)']); c.fillRect(-g.W, -g.ch * 3, g.W * 2, g.ch * 4); c.restore();
    speckle(c, rnd, 0, g.top, g.W, g.ch * 0.22, 40, ['rgba(255,255,255,0.7)', 'rgba(220,230,255,0.5)'], 0.4, 1); // the last stars
    for (let i = 0; i < 26; i++) { // long dawn clouds, lit pink-gold from beneath by the coming sun
      const x = rnd() * g.W, y = g.top + g.ch * (0.08 + rnd() * 0.5), r = g.ch * (0.06 + rnd() * 0.14), warm = (y - g.top) / g.ch;
      c.save(); c.translate(x, y); c.scale(3, 0.32);
      c.fillStyle = rad(c, 0, r * 0.3, 0, r, [`rgba(${warm > 0.35 ? '255,190,150' : '210,140,170'},0.42)`, `rgba(${warm > 0.35 ? '255,190,150' : '150,110,160'},0)`]); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.restore();
    }
    // the square's roofline: shopfronts, the odd lit window
    const wins = []; c.beginPath(); c.moveTo(0, sw);
    for (let x = 0; x < g.W;) {
      const w = g.ch * (0.1 + rnd() * 0.16), top = sw - g.ch * (0.07 + rnd() * 0.13); c.lineTo(x, top); c.lineTo(x + w, top);
      for (let k = 0; k < 3; k++) if (rnd() < 0.3) wins.push([x + w * (0.12 + 0.28 * k), top + (sw - top) * (0.2 + rnd() * 0.35), w * 0.14, g.ch * 0.022]);
      x += w;
    }
    c.lineTo(g.W, sw); c.closePath(); c.fillStyle = lin(c, 0, sw - g.ch * 0.2, 0, sw, ['#3a2e48', '#2a2238']); c.fill();
    for (const [wx, wy, ww, wh] of wins) { c.fillStyle = `rgba(255,200,130,${0.2 + rnd() * 0.3})`; c.fillRect(wx, wy, ww, wh); }
    // far sidewalk and kerb, then the wet street running to the bottom of the frame
    c.fillStyle = '#4a3c4c'; c.fillRect(0, sw, g.W, gy - g.ch * 0.012 - sw);
    c.fillStyle = 'rgba(255,210,170,0.3)'; c.fillRect(0, gy - g.ch * 0.014, g.W, Math.max(1, g.ch * 0.003));
    c.fillStyle = lin(c, 0, gy - g.ch * 0.012, 0, g.H, ['#5a4654', '#3e3240', '#2a2230']); c.fillRect(0, gy - g.ch * 0.012, g.W, g.H);
    speckle(c, rnd, 0, gy, g.W, g.H - gy, (g.W * (g.H - gy)) / 50, ['rgba(255,255,255,0.04)', 'rgba(0,0,0,0.3)'], 0.4, 1.2);
    c.fillStyle = lin(c, 0, gy, 0, g.H, ['rgba(255,190,140,0.22)', 'rgba(255,190,140,0)']); c.fillRect(0, gy, g.W, g.H - gy); // dawn sheen on the road
    c.save(); c.translate(g.W * 0.7, gy); c.scale(1, 0.25); c.fillStyle = rad(c, 0, 0, 0, g.W * 0.3, ['rgba(255,210,150,0.3)', 'rgba(255,210,150,0)']); c.fillRect(-g.W, -g.ch, g.W * 2, g.ch * 2); c.restore();
    paintLamp(c, q.LX, sw, q.Hp, -q.armL); // arm reaching right, toward the logo
    c.fillStyle = lin(c, 0, gy, 0, gy + g.ch * 0.12, ['rgba(255,200,130,0.12)', 'rgba(255,200,130,0)']); c.fillRect(q.LX - g.ch * 0.012, gy, g.ch * 0.024, g.ch * 0.12); // its reflection
  }
  /* a 1950s cast-iron street lamp: fluted post, a scrolled bracket arm (the cable is tied to its tip; armL < 0 reaches right), globe lamp */
  function paintLamp(c, x, base, H, armL) {
    const IRON = ['#050608', '#1c2026', '#3c444e', '#14171c', '#060709'], w = H * 0.026;
    c.fillStyle = lin(c, x - w * 1.8, 0, x + w * 1.8, 0, IRON); c.beginPath(); c.moveTo(x - w * 1.8, base); c.lineTo(x - w * 1.3, base - H * 0.1); c.lineTo(x + w * 1.3, base - H * 0.1); c.lineTo(x + w * 1.8, base); c.fill();
    c.fillStyle = lin(c, x - w, 0, x + w, 0, IRON); c.beginPath(); c.moveTo(x - w * 0.9, base - H * 0.1); c.lineTo(x - w * 0.55, base - H * 0.93); c.lineTo(x + w * 0.55, base - H * 0.93); c.lineTo(x + w * 0.9, base - H * 0.1); c.fill();
    for (const k of [0.1, 0.42, 0.88]) { c.fillStyle = lin(c, x - w * 1.2, 0, x + w * 1.2, 0, IRON); c.fillRect(x - w * 1.15, base - H * k - H * 0.012, w * 2.3, H * 0.024); }
    const ay = base - H * 0.86;
    c.strokeStyle = '#1e232a'; c.lineWidth = H * 0.012; c.beginPath(); c.moveTo(x, ay); c.lineTo(x - armL, ay); c.stroke();
    c.lineWidth = H * 0.007; c.beginPath(); c.moveTo(x, ay + H * 0.06); c.bezierCurveTo(x - armL * 0.3, ay + H * 0.06, x - armL * 0.6, ay + H * 0.03, x - armL * 0.72, ay); c.stroke();
    c.beginPath(); c.arc(x - armL * 0.4, ay + H * 0.03, H * 0.013, 0, TAU); c.stroke(); // scroll curl
    c.fillStyle = '#2a2e34'; c.fillRect(x - armL - H * 0.008, ay - H * 0.006, H * 0.016, H * 0.026); // insulator
    const ly = base - H * 0.96;
    glow(c, x, ly, H * 0.35, '#ffcf8a', 0.14);
    c.fillStyle = rad(c, x, ly, 0, H * 0.04, ['#fff4dc', '#ffd9a0', '#c88a40'], x - H * 0.012, ly - H * 0.012); c.beginPath(); c.ellipse(x, ly, H * 0.032, H * 0.04, 0, 0, TAU); c.fill();
    c.fillStyle = '#14171c'; c.beginPath(); c.moveTo(x - H * 0.04, ly - H * 0.03); c.quadraticCurveTo(x, ly - H * 0.085, x + H * 0.04, ly - H * 0.03); c.closePath(); c.fill(); c.fillRect(x - H * 0.004, ly - H * 0.1, H * 0.008, H * 0.02);
  }
  /* the time machine, side-on, facing +x (length L, ground at y = 0, everything above is negative y):
     brushed stainless wedge, gull-wing door seams, louvered rear window, the coils and cables of the
     time circuits, a fusion generator on the deck, blue flux-light along the sills */
  const DMC = { rearW: 0.205, frontW: 0.79, wr: 0.074 };
  function dmcP(x0, gy, L) {
    const X = u => x0 + u * L, Y = v => gy - v * L;
    return c => {
      c.moveTo(X(0.005), Y(0.07)); c.lineTo(X(0.0), Y(0.14)); c.lineTo(X(0.035), Y(0.158)); c.lineTo(X(0.17), Y(0.168));
      c.lineTo(X(0.38), Y(0.262)); c.lineTo(X(0.585), Y(0.268)); c.lineTo(X(0.735), Y(0.18)); c.lineTo(X(0.97), Y(0.142)); c.lineTo(X(1.0), Y(0.118)); c.lineTo(X(0.995), Y(0.072));
      c.lineTo(X(DMC.frontW + 0.092), Y(0.07)); c.arc(X(DMC.frontW), Y(DMC.wr), DMC.wr * 1.18 * L, -0.1, Math.PI + 0.1, true);
      c.lineTo(X(DMC.rearW + 0.092), Y(0.066)); c.arc(X(DMC.rearW), Y(DMC.wr), DMC.wr * 1.18 * L, -0.1, Math.PI + 0.1, true);
      c.closePath();
    };
  }
  function paintDMC(c, x0, gy, L) {
    const rnd = rng(211), X = u => x0 + u * L, Y = v => gy - v * L, P = dmcP(x0, gy, L);
    // stainless: it mirrors the night — dark sky above the shoulder, a bright horizon line, the dark lot below
    fillP(c, P, lin(c, 0, Y(0.27), 0, Y(0.06), ['#5a6270', '#8a94a4', [0.42, '#c8d2de'], [0.47, '#f2f6fb'], [0.52, '#6a7280'], [0.8, '#3a4048'], '#1a1d22']));
    within(c, P, c => {
      grain(c, rnd, X(0), Y(0.28), L, 0.24 * L, 90, 'rgba(255,255,255,0.08)', 0.6, 0.0015);
      grain(c, rnd, X(0), Y(0.28), L, 0.24 * L, 60, 'rgba(0,0,0,0.12)', 0.6, 0.0015);
      // black sill strip, and the flux-light running along it
      c.fillStyle = '#121418'; c.beginPath(); c.moveTo(X(0), Y(0.095)); c.lineTo(X(1), Y(0.095)); c.lineTo(X(1), Y(0.06)); c.lineTo(X(0), Y(0.06)); c.fill();
      // side window (dark glass with a sky reflection), door seams, louvres on the rear glass
      c.beginPath(); c.moveTo(X(0.455), Y(0.252)); c.lineTo(X(0.585), Y(0.26)); c.lineTo(X(0.71), Y(0.188)); c.lineTo(X(0.455), Y(0.188)); c.closePath();
      c.fillStyle = lin(c, 0, Y(0.26), 0, Y(0.188), ['#3a4656', '#141a22', '#0a0e14']); c.fill();
      c.fillStyle = 'rgba(200,220,255,0.18)'; c.beginPath(); c.moveTo(X(0.5), Y(0.252)); c.lineTo(X(0.56), Y(0.256)); c.lineTo(X(0.5), Y(0.19)); c.lineTo(X(0.47), Y(0.19)); c.fill();
      c.strokeStyle = 'rgba(10,12,16,0.75)'; c.lineWidth = L * 0.003;
      c.beginPath(); c.moveTo(X(0.43), Y(0.26)); c.lineTo(X(0.43), Y(0.1)); c.lineTo(X(0.735), Y(0.1)); c.lineTo(X(0.735), Y(0.18)); c.stroke(); // gull-wing door
      c.beginPath(); c.moveTo(X(0.04), Y(0.13)); c.lineTo(X(0.97), Y(0.13)); c.stroke(); // shoulder crease
      for (let i = 0; i < 9; i++) { const u = 0.18 + i * 0.022; c.fillStyle = '#0e1014'; c.beginPath(); c.moveTo(X(u), Y(0.172 + (u - 0.17) * 0.45)); c.lineTo(X(u + 0.012), Y(0.176 + (u - 0.17) * 0.45)); c.lineTo(X(u + 0.012), Y(0.163 + (u - 0.17) * 0.45)); c.lineTo(X(u), Y(0.16 + (u - 0.17) * 0.45)); c.fill(); }
      // cables and conduits of the time circuits along the lower body
      for (const [col, v] of [['#d86a1a', 0.105], ['#1a1a1a', 0.112], ['#c8a030', 0.118]]) { c.strokeStyle = col; c.lineWidth = L * 0.006; c.beginPath(); c.moveTo(X(0.02), Y(v)); c.bezierCurveTo(X(0.2), Y(v + 0.01), X(0.35), Y(v - 0.01), X(0.42), Y(v)); c.stroke(); }
    });
    inner(c, P, 'rgba(230,240,255,0.6)', L * 0.008, 0, L * 0.006);
    inner(c, P, 'rgba(0,0,0,0.6)', L * 0.03, 0, -L * 0.012);
    // the rear: vents and coils, a fusion generator on the deck
    for (let i = 0; i < 3; i++) { const vx = X(0.03 + i * 0.035), vy = Y(0.185); c.fillStyle = lin(c, vx - L * 0.012, 0, vx + L * 0.012, 0, STEEL); c.fillRect(vx - L * 0.012, vy - L * 0.03, L * 0.024, L * 0.035); for (let k = 0; k < 4; k++) { c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(vx - L * 0.012, vy - L * 0.026 + k * L * 0.008, L * 0.024, L * 0.002); } }
    c.fillStyle = lin(c, X(0.1), 0, X(0.15), 0, ['#9a9a96', '#f4f2ec', '#b8b6b0']); c.fillRect(X(0.105), Y(0.215), L * 0.04, L * 0.05);
    c.fillStyle = '#2a2a2a'; c.fillRect(X(0.1), Y(0.222), L * 0.05, L * 0.01);
    // lamps: amber front, red rear
    c.fillStyle = '#ffe6a0'; c.fillRect(X(0.975), Y(0.128), L * 0.022, L * 0.012);
    c.fillStyle = '#c81818'; c.fillRect(X(0.0), Y(0.135), L * 0.012, L * 0.02);
    contact(c, X(0.5), gy, L * 0.55, L * 0.03, 0.8);
  }
  function paintWheel(c, x, y, r) {
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = rad(c, x, y, r * 0.6, r, ['#2a2a2e', '#141416', '#050506']); c.fill();
    c.beginPath(); c.arc(x, y, r * 0.62, 0, TAU); c.fillStyle = rad(c, x, y, 0, r * 0.62, ['#e8eef6', '#9aa4b2', '#4a525e'], x - r * 0.2, y - r * 0.25); c.fill();
    c.fillStyle = '#1a1c20'; for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; c.save(); c.translate(x, y); c.rotate(a); c.fillRect(r * 0.2, -r * 0.035, r * 0.36, r * 0.07); c.restore(); } // turbine slots
    c.beginPath(); c.arc(x, y, r * 0.16, 0, TAU); c.fillStyle = rad(c, x, y, 0, r * 0.16, ['#ffffff', '#8a94a4']); c.fill();
  }
  /* The clock-tower finale. A cable runs from the T's tail (the clock tower) down to a lamppost and across the
     street. The DeLorean races in with its hook pole raised; lightning strikes the monogram, the current races
     down the cable and meets the hook just as the car gets there — a flash, and it's gone, leaving twin trails of
     fire and the snapped cable swinging. The strike on the letters is drawn in the .props SVG (on the logo). */
  def('clockTower', (A, o) => {
    const NS = 'http://www.w3.org/2000/svg', host = document.querySelector('.props'), logo = document.querySelector('.logo');
    const ROD = [1142, 2], TAIL_T = [378, 1070]; // lightning strikes the N's top tail, the monogram's highest point (a lightning rod); the cable is tied to the T's bottom tail
    const toScreen = ([x, y]) => { const r = logo.getBoundingClientRect(); return [r.left + (x + 30) / 1290 * r.width, r.top + (y + 30) / 1150 * r.height]; };
    const el = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent?.appendChild(e); return e; };
    const root = el('g', { class: 'fx-clocktower', opacity: 0 }, host);
    root.innerHTML = `<defs><filter id="ct-blur" filterUnits="userSpaceOnUse" x="-400" y="-400" width="2100" height="1950"><feGaussianBlur stdDeviation="16"/></filter>
      <radialGradient id="ct-flare"><stop offset="0" stop-color="#ffffff"/><stop offset="0.3" stop-color="#cfeaff" stop-opacity="0.85"/><stop offset="1" stop-color="#5ab0ff" stop-opacity="0"/></radialGradient></defs>`;
    const halo = el('g', { filter: 'url(#ct-blur)' }, root), body = el('g', {}, root), crawl = el('g', {}, root), fills = [], traces = [];
    for (const id of ['mN', 'mTs', 'mTb']) {
      const d = document.getElementById(id).getAttribute('d');
      el('path', { d, fill: '#8fd0ff' }, halo);
      fills.push(el('path', { d, fill: '#eef8ff' }, body));
      for (let k = 0; k < 2; k++) traces.push(el('path', { d, fill: 'none', stroke: '#e6f6ff', 'stroke-width': 5, 'stroke-linecap': 'round', pathLength: 1000, 'stroke-dasharray': '45 955' }, crawl));
    }
    const flare = el('circle', { cx: ROD[0], cy: ROD[1], r: 0, fill: 'url(#ct-flare)' }, root);

    // one run: the car enters at 0, lightning strikes at T_S, the current reaches the hook at T_C, gone at T_GO
    const T_S = 3.0, T_P = 3.3, T_C = 4.0, T_GO = 4.22, HOOK = 0.14, RUN = 1.8; // T_P: the current leaves the T down the cable; RUN: the car's dash in
    let t = 0, next = o.first ?? 1.0, ev = null, strike = null;
    const art = Art(A), tint = Tint();
    const fire = Fire(A, ['#ffffff', '#ffe08a', '#ff9a2a', '#ff4a12', '#4a1004'], { buoy: 340, turb: 80, grow: 1.1, alpha: 0.9, max: 1000 });
    const smoke = Smoke(A, '#2a2226', { alpha: 0.25, buoy: 30 });
    const rain = Array.from({ length: 64 }, () => ({ x: Math.random(), y: Math.random(), s: R(0.7, 1.3) }));
    const geo = () => {
      const g = G(A), L = Math.min(g.W * 0.22, g.ch * 0.42), gy = g.bot - g.ch * 0.14, base = gy - g.ch * 0.035, Hp = g.ch * 0.42, LX = g.W * 0.15, armL = Hp * 0.17;
      // the lamp stands before the logo (left), its arm reaching toward it; the street span runs from the arm tip toward us
      const a = toScreen(TAIL_T), st = toScreen(ROD), b = [LX + armL, base - Hp * 0.86], d = [b[0] + g.ch * 0.22, g.H + g.ch * 0.1];
      const hookH = L * 0.6, hy = gy - hookH, cp = [lerp(b[0], d[0], (hy - b[1]) / (d[1] - b[1])), hy];
      return { g, L, gy, base, Hp, LX, armL, a, st, b, d, cp, hookH };
    };
    // the cable from the clock down to the lamp (a sagging curve), then on to where the hook will catch it
    const route = q => {
      const [ax, ay] = q.a, [bx, by] = q.b, mx = (ax + bx) / 2, my = Math.max(ay, by) + q.g.ch * 0.07, pts = []; // sags below both ends, clear of the N
      for (let i = 0; i <= 24; i++) { const u = i / 24, w = 1 - u; pts.push([w * w * ax + 2 * w * u * mx + u * u * bx, w * w * ay + 2 * w * u * my + u * u * by]); }
      const span = pts.length; for (let i = 1; i <= 8; i++) pts.push([lerp(bx, q.cp[0], i / 8), lerp(by, q.cp[1], i / 8)]);
      const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { pts, cum, span };
    };
    const along = (r, s) => { // point at arc length s
      let i = 1; while (i < r.cum.length - 1 && r.cum[i] < s) i++;
      const u = clamp((s - r.cum[i - 1]) / ((r.cum[i] - r.cum[i - 1]) || 1), 0, 1); return [lerp(r.pts[i - 1][0], r.pts[i][0], u), lerp(r.pts[i - 1][1], r.pts[i][1], u)];
    };
    const frontAt = (q, age) => { const xs = -q.L * 0.05, xc = q.cp[0] + (1 - HOOK) * q.L; return xs + (xc - xs) * Math.pow(Math.max(0, (age - (T_C - RUN)) / RUN), 1.6); };
    const sky = (q, g) => { const [x1, y1] = q.st, x0 = x1 + g.W * R(0.02, 0.09), y0 = g.top - 10 * g.K; // a bolt out of the storm onto the T's tail (clear of the studio line)
      if (A.gpu) A.gpu.bolt(x0, y0, x1, y1, { color: '#cfe8ff', width: 20 * g.K, life: 0.28, forks: 3, rough: 0.22 }); else strike = { age: 0, b: bolt(x0, y0, x1, y1, 3, 0.22) }; };
    const cross = (age, dt, at) => age - dt < at && age >= at;

    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K;
        for (const r of rain) { r.y += dt * 1.5 * r.s; r.x -= dt * 0.05 * r.s; if (r.y > 1) { r.y -= 1; r.x = Math.random() * 1.1; } }
        if (strike && (strike.age += dt) > 0.14) strike = null;
        if (!ev && !this.ending && this.fa > 0.95 && (next -= dt) <= 0) ev = { age: 0, pts: [], last: null, arcs: [], gone: false };
        if (ev) {
          ev.age += dt; const q = geo(), age = ev.age;
          if (!ev.gone) {
            const front = frontAt(q, age), x0 = front - q.L, rearX = x0 + DMC.rearW * q.L;
            // lightning: a strike and two quick re-strikes on the clock, sparks off the T's tail
            for (const at of [T_S, T_S + 0.12, T_S + 0.27]) if (cross(age, dt, at)) { sky(q, g); A.burst(...q.st, { c: ['#ffffff', '#cfe8ff', '#7fc0ff'], n: [14, 22], speed: [120, 420], g: 260, drag: 1.6, life: [0.3, 0.8], size: [2, 6] }); }
            // the current running down the cable: sparks and little arcs round its head
            if (age >= T_P && age < T_C) {
              const r = route(q), [hx, hy] = along(r, r.cum[r.cum.length - 1] * sm(T_P, T_C, age) ** 1.2);
              for (let i = every(ev, 'run', 26, dt); i-- > 0;) {
                const a = R(0, TAU), l = R(14, 40) * K;
                if (A.gpu) A.gpu.bolt(hx, hy, hx + Math.cos(a) * l, hy + Math.sin(a) * l, { color: '#9fd4ff', width: 9 * K, life: 0.1, forks: 1, rough: 0.35 });
                else ev.arcs.push({ pts: boltPts(hx, hy, hx + Math.cos(a) * l, hy + Math.sin(a) * l, 0.3, 4), age: 0 });
              }
              if (Math.random() < dt * 14) A.burst(hx, hy, { c: ['#ffffff', '#bfe6ff', '#ffe6a0'], n: [2, 4], speed: [60, 220], g: 420, drag: 1.2, life: [0.25, 0.6], size: [2, 4] });
            }
            if (cross(age, dt, T_C)) { // the hook catches it
              A.gpu?.emit('glow', { x: q.cp[0], y: q.cp[1], life: 0.3, size: g.ch * 0.18, color: '#cfeaff', intensity: 1.3 });
              A.burst(q.cp[0], q.cp[1], { c: ['#ffffff', '#cfe8ff', '#ffd27a'], n: [26, 36], speed: [160, 520], g: 380, drag: 1.4, life: [0.3, 0.9], size: [2, 6] });
            }
            if (age >= T_C) for (let i = every(ev, 'arc', 70, dt); i-- > 0;) { // electricity pouring over the body
              const u = R(0.05, 0.95), cx = x0 + u * q.L, cy = q.gy - q.L * R(0.08, 0.24), a = R(0, TAU), l = R(30, 110) * K;
              if (A.gpu) A.gpu.bolt(cx, cy, cx + Math.cos(a) * l, cy + Math.sin(a) * l, { color: '#9fd4ff', width: 14 * K, life: 0.12, forks: 1, rough: 0.35 });
              else ev.arcs.push({ pts: boltPts(cx, cy, cx + Math.cos(a) * l, cy + Math.sin(a) * l, 0.3, 5), age: 0 });
            }
            if (age >= T_GO) { // gone: a flash and a shockwave where it was, the cable snaps
              ev.gone = true; ev.vx = front - q.L * 0.5; ev.vy = q.gy - q.L * 0.14; ev.cut = q.cp.slice();
              ev.run = { x: rearX, last: rearX, sp: (front - frontAt(q, age - 0.05)) / 0.05 }; // the trails race on ahead at the car's speed: where it went
              A.gpu?.emit('glow', { x: ev.vx, y: ev.vy, life: 0.5, size: g.ch * 0.35, color: '#bfe6ff', intensity: 0.9 });
              A.burst(ev.vx, ev.vy, { c: ['#bfe6ff', '#ffffff', '#9fd4ff'], n: [30, 44], g: 200, speed: [200, 600] });
            }
          } else {
            const run = ev.run; // twin trails of fire racing on into the future, from where it vanished to off the screen
            if (run.x < g.W + 60 * K) {
              run.sp += 2600 * K * dt; run.x += run.sp * dt;
              while (run.x - run.last > 9 * K) { run.last += 9 * K; for (const y of [q.gy, q.gy - g.ch * 0.022]) ev.pts.push({ x: run.last, y, born: age }); }
            }
            for (const p of ev.pts) {
              const k = Math.exp(-(age - p.born) / 1.8);
              if (Math.random() < dt * 6 * k) fire.add(p.x + R(-5, 5) * K, p.y, R(-8, 8) * K, -R(20, 60) * K, R(14, 28) * K * (0.6 + 0.4 * k), R(0.3, 0.7));
              if (Math.random() < dt * 0.6 * k) smoke.add(p.x, p.y - 20 * K, 0, -R(10, 30) * K, R(30, 50) * K, R(1.5, 2.5));
            }
            const e = this.dangle(q, age - T_GO); // the snapped end spits sparks as it swings
            if (age - T_GO < 0.9 && Math.random() < dt * 16) A.burst(e[0], e[1], { c: ['#ffffff', '#bfe6ff', '#ffd27a'], n: [2, 5], speed: [80, 260], g: 420, drag: 1.2, life: [0.3, 0.7], size: [2, 5] });
          }
          for (const a of ev.arcs) a.age += dt; ev.arcs = ev.arcs.filter(a => a.age < 0.12);
          if (age > T_GO + 5.5) { ev = null; next = R(1.5, 3); }
        }
        fire.update(dt); smoke.update(dt);
      },
      // the cable's free end after it snaps: a pendulum from the lamp's arm, swinging down and settling
      dangle(q, u) {
        const [bx, by] = q.b, [cx, cy] = ev.cut, l = Math.hypot(cx - bx, cy - by), a0 = Math.atan2(cy - by, cx - bx), down = Math.PI / 2;
        const a = down + (a0 - down) * Math.cos(u * 3.2) * Math.exp(-u / 1.4) - 0.5 * Math.sin(u * 3.2) * Math.exp(-u / 0.8);
        return [bx + Math.cos(a) * l, Math.min(q.gy - 2, by + Math.sin(a) * l)];
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, q = geo(), age = ev ? ev.age : -1;
        const bg = art('bg', g.W, g.H, c => paintHillValley(c, g, q), `${g.top | 0}`);
        c.globalAlpha = f; c.drawImage(bg, 0, 0, g.W, g.H); c.globalAlpha = 1;
        smoke.draw(c, f);
        // the cable: clock to lamp always; the span across the street is strung for each run, snapped after it
        const r = route(q), wire = (pts, a) => { if (a <= 0) return; path(c, pts); c.strokeStyle = `rgba(52,58,70,${0.95 * a * f})`; c.lineWidth = 2.6 * K; c.stroke(); c.strokeStyle = `rgba(175,192,220,${0.4 * a * f})`; c.lineWidth = 0.9 * K; c.stroke(); }; // wet cable catching the lamp and sky
        wire(r.pts.slice(0, r.span), 1);
        c.fillStyle = `rgba(20,22,26,${f})`; c.beginPath(); c.arc(q.a[0], q.a[1], 3.5 * K, 0, TAU); c.fill(); // clamp on the T's tail
        const strung = ev && !ev.gone ? sm(0, 0.8, age) : 0;
        if (strung > 0) wire([q.b, q.d], strung);
        if (ev && ev.gone) {
          const u = age - T_GO, e = this.dangle(q, u), fade = 1 - sm(3, 5, u), lo = u * u * g.ch * 2.2;
          wire([q.b, [(q.b[0] + e[0]) / 2, Math.max(q.b[1], e[1]) + 6 * K], e], fade);
          if (u < 0.6) wire([[ev.cut[0], ev.cut[1] + lo], [q.d[0], q.d[1] + lo]], 1 - u / 0.6); // the far end drops away
        }
        // the car, hook pole up, racing in
        if (ev && !ev.gone) {
          const L = q.L, front = frontAt(q, age), x0 = front - L, charge = sm(T_C - 0.05, T_GO, age);
          const body = art('car', L * 1.02, L * 0.32, c => paintDMC(c, L * 0.01, L * 0.3, L)), wh = art('wheel', L * 0.17, L * 0.17, c => paintWheel(c, L * 0.085, L * 0.085, DMC.wr * L));
          const spd = sm(0.5, T_C, age);
          c.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 6; i++) { const yy = q.gy - L * (0.05 + i * 0.035), len = L * (0.5 + 0.4 * Math.sin(i * 2.3 + t * 9)) * spd; c.fillStyle = lin(c, x0, 0, x0 - len, 0, [`rgba(160,200,255,${0.16 * spd * f})`, 'rgba(160,200,255,0)']); c.fillRect(x0 - len, yy, len, 2 * K); }
          glow(c, x0 + L * 0.5, q.gy - L * 0.12, L * 0.8, '#7fbfff', 0.4 * charge * f);
          c.globalCompositeOperation = 'source-over';
          c.save(); c.translate(x0, q.gy); c.globalAlpha = f;
          // the hook pole on the back, with its lead running down into the time circuits
          const hx = HOOK * L, hy = -q.hookH;
          c.strokeStyle = '#121418'; c.lineWidth = L * 0.013; c.beginPath(); c.moveTo(L * 0.1, -L * 0.2); c.lineTo(hx, hy); c.stroke();
          c.strokeStyle = '#a8b2c0'; c.lineWidth = L * 0.006; c.stroke();
          c.strokeStyle = '#121418'; c.lineWidth = L * 0.01; c.beginPath(); c.arc(hx + L * 0.022, hy, L * 0.022, Math.PI, Math.PI * 1.95); c.stroke(); // the hook
          c.strokeStyle = '#d86a1a'; c.lineWidth = L * 0.005; c.beginPath(); c.moveTo(L * 0.1, -L * 0.2); c.quadraticCurveTo(L * 0.06, -L * 0.16, L * 0.03, -L * 0.17); c.stroke();
          c.drawImage(body, -L * 0.01, -L * 0.3, L * 1.02, L * 0.32);
          const spin = front / (DMC.wr * L);
          for (const u of [DMC.rearW, DMC.frontW]) put(c, wh, u * L, -DMC.wr * L, L * 0.17, L * 0.17, spin, 1, 1, f);
          c.globalCompositeOperation = 'lighter';
          c.fillStyle = `rgba(120,200,255,${(0.25 + 0.75 * charge) * f})`; c.fillRect(L * 0.02, -L * 0.092, L * 0.95, L * 0.008); // flux light along the sill
          if (charge > 0) { c.globalAlpha = charge * f; c.drawImage(tint(body, '#dff2ff'), -L * 0.01, -L * 0.3, L * 1.02, L * 0.32); c.globalAlpha = 1; }
          c.restore(); c.globalCompositeOperation = 'source-over';
        }
        c.globalCompositeOperation = 'lighter';
        // the current: the cable lit from the clock down to its head, a bright bead at the front
        if (ev && age >= T_P && age < T_C + 0.1) {
          const s = r.cum[r.cum.length - 1] * sm(T_P, T_C, age) ** 1.2, lit = r.pts.filter((_, i) => r.cum[i] <= s), [hx, hy] = along(r, s);
          lit.push([hx, hy]);
          if (lit.length > 1) { path(c, lit); c.strokeStyle = `rgba(120,190,255,${0.35 * f})`; c.lineWidth = 7 * K; c.stroke(); c.strokeStyle = `rgba(235,248,255,${0.9 * f})`; c.lineWidth = 2 * K; c.stroke(); }
          glow(c, hx, hy, 46 * K, '#bfe6ff', 0.9 * f); glow(c, hx, hy, 12 * K, '#ffffff', f);
        }
        // the sky lighting up with each strike
        if (ev) {
          const fl = Math.max(...[T_S, T_S + 0.12, T_S + 0.27].map(at => (age >= at ? Math.exp(-(age - at) / 0.12) : 0)), age >= T_GO ? 0.6 * Math.exp(-(age - T_GO) / 0.25) : 0);
          if (fl > 0.01) { c.globalAlpha = 0.22 * fl * f; c.fillStyle = '#bcd8ff'; c.fillRect(0, 0, g.W, g.H); c.globalAlpha = 1; }
        }
        if (strike) for (const b of strike.b) drawBolt(c, b, '#cfe8ff', 3.2, K, f);
        if (ev && ev.gone) {
          const k = clamp(1 - (age - T_GO) / 0.7, 0, 1);
          if (k > 0) {
            glow(c, ev.vx, ev.vy, g.ch * 0.22 * (1.2 - k * 0.4), '#9fd4ff', 0.4 * k * f); glow(c, ev.vx, ev.vy, g.ch * 0.06, '#ffffff', 0.7 * k * f);
            c.strokeStyle = `rgba(200,235,255,${0.6 * k * f})`; c.lineWidth = 3 * K; c.beginPath(); c.ellipse(ev.vx, ev.vy, g.ch * 0.6 * (1 - k), g.ch * 0.16 * (1 - k), 0, 0, TAU); c.stroke();
          }
          for (let i = 0; i < ev.pts.length; i += 6) { const p = ev.pts[i]; glow(c, p.x, p.y, 34 * K, '#ff6a1a', 0.18 * Math.exp(-(age - p.born) / 2.5) * f); } // scorch glow under the trails
          if (ev.run.x < g.W + 60 * K) for (const y of [q.gy, q.gy - g.ch * 0.022]) { glow(c, ev.run.x, y - 6 * K, 60 * K, '#ffb050', 0.8 * f); glow(c, ev.run.x, y - 4 * K, 16 * K, '#ffffff', f); } // the racing heads
        }
        if (ev) for (const a of ev.arcs) drawBolt(c, a.pts, '#9fd4ff', 2.4, K, f);
        c.globalCompositeOperation = 'source-over';
        fire.draw(c, f);
        // on the monogram: the letters flash electric white-blue, current crawls along the strokes, the tail flares
        const sa = age - T_S, on = ev && sa >= 0 && sa < 2.2;
        root.setAttribute('opacity', on ? f.toFixed(3) : '0');
        if (on) {
          const flick = sa < 0.45 ? 0.55 + 0.45 * Math.random() : 1;
          const env = Math.max(...[0, 0.12, 0.27].map(d => (sa >= d ? Math.exp(-(sa - d) / 0.35) : 0))) * flick;
          fills.forEach(p => p.setAttribute('opacity', (0.7 * env).toFixed(3)));
          halo.setAttribute('opacity', Math.min(1, 0.25 + env).toFixed(3));
          crawl.setAttribute('opacity', (sm(0, 0.08, sa) * (1 - sm(1.2, 2.2, sa)) * (0.6 + 0.4 * Math.random())).toFixed(3));
          traces.forEach((p, i) => p.setAttribute('stroke-dashoffset', (-(sa * 950) - i * 170).toFixed(1)));
          const fr = sa < 1.0 ? 1 : 1 - sm(1.0, 1.6, sa);
          flare.setAttribute('r', ((60 + 50 * env + 20 * Math.random()) * fr).toFixed(1)); flare.setAttribute('opacity', fr.toFixed(3));
        }
      },
      dispose() { root.remove(); },
    };
  });

  /* =================================================================
     6  Spider-Man 2 — the train fight: an elevated train racing through the city at night. Webs shoot from
        the front of the lead car and anchor on the monogram; they stretch taut, sparks pour off the wheels,
        and the train drags to a stop — then the webs let go and it runs on.
     ================================================================= */
  /* the night city, one tileable strip of skyline (w wide, ground at h): flat-topped towers, water tanks on the
     roofs, a scatter of lit windows. `far` is the hazier, bluer back row. */
  /* a clear New York morning: deep blue overhead to a pale haze at the horizon, a few fair-weather clouds, the sun up to one side */
  function paintDaySky(c, g, seed, n = 9, band = [0.1, 0.38]) {
    const rnd = rng(seed);
    c.fillStyle = lin(c, 0, 0, 0, g.H, ['#3f7cc8', '#6a9ed8', '#9cc0e8', '#cfe0f0', '#e6eef4']); c.fillRect(0, 0, g.W, g.H);
    glow(c, g.W * 0.84, g.top + g.ch * 0.1, g.ch * 0.6, '#fff6dc', 0.5);
    for (let i = 0; i < n; i++) { // cumulus: clusters of soft puffs, bright tops, a blue-grey underside
      const x = rnd() * g.W, y = g.top + g.ch * (band[0] + rnd() * band[1]), sz = g.ch * (0.04 + rnd() * 0.05);
      for (let k = 0; k < 7; k++) {
        const px = x + (k - 3) * sz * (0.7 + rnd() * 0.4), py = y - Math.sin((k / 6) * Math.PI) * sz * (0.5 + rnd() * 0.5), r = sz * (0.8 + rnd() * 0.6);
        c.fillStyle = rad(c, px, py - r * 0.2, 0, r, ['rgba(255,255,255,0.85)', 'rgba(245,248,255,0.6)', 'rgba(220,232,248,0)']); c.beginPath(); c.arc(px, py, r, 0, TAU); c.fill();
      }
      c.save(); c.translate(x, y + sz * 0.15); c.scale(3.4, 0.5); c.fillStyle = rad(c, 0, 0, 0, sz, ['rgba(170,188,215,0.28)', 'rgba(170,188,215,0)']); c.beginPath(); c.arc(0, 0, sz, 0, TAU); c.fill(); c.restore(); // a soft blue-grey underside
    }
  }
  function paintCityRow(c, w, h, seed, far, day) {
    if (day) return paintCityRowDay(c, w, h, seed, far);
    const rnd = rng(seed), body = far ? '#141a2a' : '#0b0e17', lit = far ? 'rgba(200,190,170,' : 'rgba(255,196,120,';
    for (let x = -w * 0.02; x < w;) {
      const bw = h * (far ? 0.12 + rnd() * 0.18 : 0.14 + rnd() * 0.22), top = h * (far ? 0.25 + rnd() * 0.5 : 0.35 + rnd() * 0.5);
      c.fillStyle = body; c.fillRect(x, top, bw + 1, h - top);
      if (rnd() < 0.3) { c.fillRect(x + bw * 0.42, top - h * 0.06, bw * 0.16, h * 0.06); } // a spire or stair tower
      if (!far && rnd() < 0.35) { const tx = x + bw * (0.2 + rnd() * 0.5), tw = bw * 0.16; c.fillRect(tx, top - tw * 1.1, tw, tw * 0.9); c.beginPath(); c.moveTo(tx - tw * 0.1, top - tw * 1.1); c.lineTo(tx + tw / 2, top - tw * 1.5); c.lineTo(tx + tw * 1.1, top - tw * 1.1); c.fill(); c.fillRect(tx + tw * 0.1, top - tw * 0.2, tw * 0.1, tw * 0.2); c.fillRect(tx + tw * 0.8, top - tw * 0.2, tw * 0.1, tw * 0.2); } // water tank
      const ww = h * 0.012, wh = h * 0.016;
      for (let y = top + h * 0.03; y < h - wh; y += wh * 2.2) for (let xx = x + bw * 0.08; xx < x + bw * 0.92 - ww; xx += ww * 2.4) if (rnd() < (far ? 0.12 : 0.16)) { c.fillStyle = lit + (0.25 + rnd() * 0.45) + ')'; c.fillRect(xx, y, ww, wh); }
      x += bw + h * rnd() * 0.02;
    }
  }
  /* the same skyline by day (same seed, same towers): sunlit faces on the left, glass windows holding the sky, haze on the far row */
  function paintCityRowDay(c, w, h, seed, far) {
    const rnd = rng(seed), body = far ? ['#b4c4d8', '#9aaec6'] : ['#7a8aa0', '#56657c'], glass = far ? 'rgba(220,234,250,' : 'rgba(170,205,240,';
    for (let x = -w * 0.02; x < w;) {
      const bw = h * (far ? 0.12 + rnd() * 0.18 : 0.14 + rnd() * 0.22), top = h * (far ? 0.25 + rnd() * 0.5 : 0.35 + rnd() * 0.5);
      c.fillStyle = lin(c, 0, top, 0, h, body); c.fillRect(x, top, bw + 1, h - top);
      c.fillStyle = far ? 'rgba(255,250,235,0.25)' : 'rgba(255,240,215,0.28)'; c.fillRect(x, top, bw * 0.3, h - top); // the sunlit face
      c.fillStyle = 'rgba(30,40,60,0.12)'; c.fillRect(x + bw * 0.82, top, bw * 0.18, h - top); // the shaded edge
      c.fillStyle = lin(c, 0, top, 0, h, body);
      if (rnd() < 0.3) { c.fillRect(x + bw * 0.42, top - h * 0.06, bw * 0.16, h * 0.06); }
      if (!far && rnd() < 0.35) { const tx = x + bw * (0.2 + rnd() * 0.5), tw = bw * 0.16; c.fillStyle = '#6a5a4a'; c.fillRect(tx, top - tw * 1.1, tw, tw * 0.9); c.beginPath(); c.moveTo(tx - tw * 0.1, top - tw * 1.1); c.lineTo(tx + tw / 2, top - tw * 1.5); c.lineTo(tx + tw * 1.1, top - tw * 1.1); c.fill(); } // a water tower
      const ww = h * 0.012, wh = h * 0.016;
      for (let y = top + h * 0.03; y < h - wh; y += wh * 2.2) for (let xx = x + bw * 0.08; xx < x + bw * 0.92 - ww; xx += ww * 2.4) { const r0 = rnd(); if (r0 < (far ? 0.5 : 0.7)) { c.fillStyle = r0 < 0.1 ? 'rgba(40,50,70,0.35)' : glass + (0.2 + rnd() * 0.35) + ')'; c.fillRect(xx, y, ww, wh); } }
      x += bw + h * rnd() * 0.02;
    }
    if (far) { c.fillStyle = lin(c, 0, 0, 0, h, ['rgba(215,228,242,0)', 'rgba(215,228,242,0.4)']); c.fillRect(0, 0, w, h); } // haze
  }
  /* one bay of the elevated line (P wide): the deck girder with its rivets, X-bracing below, a column at x=0 */
  function paintElBay(c, P, h, deck) {
    const IRON = ['#0c0e12', '#262a32', '#3a3f48', '#1a1d22', '#08090b'];
    c.fillStyle = lin(c, 0, 0, 0, deck, ['#2a2e36', '#1a1d23', '#101216']); c.fillRect(0, 0, P + 1, deck); // deck girder
    c.fillStyle = 'rgba(140,150,170,0.25)'; c.fillRect(0, 0, P + 1, Math.max(1, deck * 0.05));
    c.fillStyle = 'rgba(180,190,210,0.18)'; for (let x = deck * 0.3; x < P; x += deck * 0.5) for (const y of [deck * 0.2, deck * 0.8]) { c.beginPath(); c.arc(x, y, deck * 0.04, 0, TAU); c.fill(); }
    c.strokeStyle = '#14171c'; c.lineWidth = deck * 0.12; // the truss under it
    for (let x = 0; x < P; x += P / 3) { c.beginPath(); c.moveTo(x, deck); c.lineTo(x + P / 3, deck * 2.1); c.moveTo(x + P / 3, deck); c.lineTo(x, deck * 2.1); c.stroke(); }
    c.fillStyle = '#14171c'; c.fillRect(0, deck * 2.05, P + 1, deck * 0.16);
    const cw = deck * 0.7; c.fillStyle = lin(c, -cw / 2, 0, cw / 2, 0, IRON); c.fillRect(-cw / 2, 0, cw, h); c.fillRect(P - cw / 2, 0, cw, h); // the columns (half at each edge, so bays tile)
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(-cw * 0.9, deck * 2.2, cw * 1.8, deck * 0.2); c.fillRect(P - cw * 0.9, deck * 2.2, cw * 1.8, deck * 0.2);
  }
  /* a stainless NYC subway car at night, side-on, facing +x (w × h; the wheels, drawn live, touch y = h).
     Roof with A/C housings, letterboard with the route bullet and an LED sign, lit windows looking into the
     car (ceiling lights, grab poles, seats, a few riders), door pairs, fluted lower sides, skirt, and the
     trucks' frames and springs. `lead` gives it the cab end. */
  const CAR = { roof: 0.07, top: 0.1, winT: 0.24, winB: 0.5, bot: 0.8, truck: [0.14, 0.86], axle: 0.045, wr: 0.068 };
  function paintCar(c, w, h, lead, seed) {
    const rnd = rng(seed), Y = k => h * k, bt = Y(CAR.top), bb = Y(CAR.bot), r = h * 0.03;
    // roof: a rounded cap with two A/C housings
    c.fillStyle = lin(c, 0, Y(0.01), 0, Y(CAR.roof + 0.04), ['#2e333b', '#4a515b', '#22262c']);
    c.beginPath(); c.moveTo(w * 0.01, Y(CAR.roof + 0.04)); c.quadraticCurveTo(w * 0.01, Y(CAR.roof - 0.02), w * 0.04, Y(CAR.roof - 0.025)); c.lineTo(w * 0.96, Y(CAR.roof - 0.025)); c.quadraticCurveTo(w * 0.99, Y(CAR.roof - 0.02), w * 0.99, Y(CAR.roof + 0.04)); c.fill();
    for (const u of [0.24, 0.76]) { c.fillStyle = lin(c, 0, Y(0.005), 0, Y(CAR.roof), ['#555c66', '#2c3036']); c.beginPath(); c.moveTo(w * (u - 0.08), Y(CAR.roof)); c.lineTo(w * (u - 0.07), Y(0.01)); c.lineTo(w * (u + 0.07), Y(0.01)); c.lineTo(w * (u + 0.08), Y(CAR.roof)); c.fill(); c.fillStyle = 'rgba(0,0,0,0.4)'; for (let k = 0; k < 6; k++) c.fillRect(w * (u - 0.05 + k * 0.018), Y(0.022), w * 0.008, Y(0.035)); }
    // the body shell
    const P = c => { c.moveTo(r, bt); c.lineTo(w - r, bt); c.quadraticCurveTo(w, bt, w, bt + r); c.lineTo(w, bb); c.lineTo(0, bb); c.lineTo(0, bt + r); c.quadraticCurveTo(0, bt, r, bt); c.closePath(); };
    fillP(c, P, lin(c, 0, bt, 0, bb, ['#262a31', '#5d646f', '#7c838e', '#3e444d', '#5a616c', '#444a53', '#2a2e35', '#1a1c21']));
    within(c, P, c => {
      c.fillStyle = 'rgba(255,255,255,0.05)'; for (let x = w * 0.06; x < w; x += w * 0.115) c.fillRect(x, bt, 1, bb - bt); // panel seams
      for (let y = Y(0.56); y < Y(0.76); y += Y(0.022)) { c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(0, y, w, Y(0.006)); c.fillStyle = 'rgba(200,210,225,0.1)'; c.fillRect(0, y + Y(0.008), w, Y(0.004)); } // fluting
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, Y(0.205), w, Y(0.008)); c.fillRect(0, Y(0.535), w, Y(0.008)); // belt rails
      c.fillStyle = '#121417'; c.fillRect(0, bb - Y(0.035), w, Y(0.035)); // skirt
      // inside the car, seen through glass: ceiling light, poles, seat backs, a rider or two
      const glass = (x, y, ww, wh, door) => {
        const gp = c => { const rr = Math.min(ww, wh) * 0.12; c.moveTo(x + rr, y); c.arcTo(x + ww, y, x + ww, y + wh, rr); c.arcTo(x + ww, y + wh, x, y + wh, rr); c.arcTo(x, y + wh, x, y, rr); c.arcTo(x, y, x + ww, y, rr); c.closePath(); };
        c.save(); c.shadowColor = 'rgba(0,0,0,0.8)'; c.shadowBlur = h * 0.02; fillP(c, gp, '#0d0e10'); c.restore(); // rubber gasket
        within(c, gp, c => {
          c.fillStyle = lin(c, 0, y, 0, y + wh, ['#f2e0b4', '#d9bd86', '#a88a58', '#6a5636']); c.fillRect(x, y, ww, wh);
          c.fillStyle = 'rgba(255,250,230,0.55)'; c.fillRect(x, y, ww, wh * 0.08); // the strip light
          c.fillStyle = 'rgba(40,32,22,0.55)'; for (let px = x + ww * 0.3; px < x + ww; px += ww * 0.6) c.fillRect(px, y, Math.max(1, ww * 0.025), wh); // grab poles
          if (!door) { c.fillStyle = 'rgba(30,24,18,0.6)'; c.fillRect(x, y + wh * 0.78, ww, wh * 0.22); } // seat backs
          if (rnd() < (door ? 0.25 : 0.45)) { const hx = x + ww * (0.2 + rnd() * 0.6), hy = y + wh * (door ? 0.35 : 0.55), hr = wh * (door ? 0.09 : 0.13); c.fillStyle = 'rgba(28,22,18,0.75)'; c.beginPath(); c.arc(hx, hy, hr, 0, TAU); c.fill(); c.beginPath(); c.ellipse(hx, hy + hr * 2.4, hr * 2, hr * 1.5, 0, Math.PI, 0); c.fill(); c.fillRect(hx - hr * 2, hy + hr * 2.4, hr * 4, wh); } // a rider
          c.fillStyle = 'rgba(255,255,255,0.1)'; c.beginPath(); c.moveTo(x + ww * 0.1, y); c.lineTo(x + ww * 0.35, y); c.lineTo(x + ww * 0.05, y + wh); c.lineTo(x - ww * 0.2, y + wh); c.fill(); // reflection on the glass
        });
      };
      const doors = [0.2, 0.5, 0.8];
      for (const d of doors) { // door pairs, recessed slightly, with tall windows
        c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(w * (d - 0.047), Y(0.13), w * 0.094, bb - Y(0.13) - Y(0.035));
        c.fillStyle = lin(c, 0, Y(0.14), 0, bb, ['#575e68', '#6c737e', '#3a4048']); c.fillRect(w * (d - 0.044), Y(0.14), w * 0.088, bb - Y(0.14) - Y(0.04));
        c.fillStyle = '#16181c'; c.fillRect(w * d - 0.6, Y(0.14), 1.2, bb - Y(0.18));
        glass(w * (d - 0.035), Y(0.2), w * 0.026, Y(0.3), true); glass(w * (d + 0.009), Y(0.2), w * 0.026, Y(0.3), true);
      }
      for (let i = 0; i < 9; i++) { const u = 0.035 + i * 0.105; if (doors.some(d => Math.abs(u + 0.04 - d) < 0.07)) continue; glass(w * u, Y(CAR.winT), w * 0.08, Y(CAR.winB - CAR.winT), false); }
      // letterboard: route bullet and an amber LED sign by the middle door, the car number
      const by = Y(0.165), br = Y(0.035);
      c.fillStyle = '#d82a2a'; c.beginPath(); c.arc(w * 0.62, by, br, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.font = `bold ${br * 1.3}px Helvetica, Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('1', w * 0.62, by + br * 0.08);
      c.fillStyle = '#0a0a0b'; c.fillRect(w * 0.65, by - br * 0.7, w * 0.09, br * 1.4); c.fillStyle = '#ffa030'; c.font = `${br * 0.95}px "Courier New", monospace`; c.textAlign = 'left'; c.fillText('SOUTH FERRY', w * 0.655, by + br * 0.05);
      c.fillStyle = 'rgba(10,12,14,0.6)'; c.font = `bold ${br}px Helvetica, Arial, sans-serif`; c.fillText(String(6000 + ((seed * 37) % 900)), w * 0.06, by);
      if (lead) { // the cab end: storm-door window, cab window, headlights and amber/red markers, anticlimber
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(w * 0.955, bt, w * 0.045, bb - bt);
        glass(w * 0.963, Y(0.2), w * 0.03, Y(0.3), true);
        c.fillStyle = '#fffbe8'; for (const y of [Y(0.64), Y(0.7)]) { c.beginPath(); c.arc(w * 0.993, y, Y(0.022), 0, TAU); c.fill(); }
        c.fillStyle = '#ff4a2a'; c.fillRect(w * 0.986, Y(0.125), w * 0.012, Y(0.03));
      }
    });
    inner(c, P, 'rgba(0,0,0,0.6)', h * 0.05, 0, -h * 0.02);
    inner(c, P, 'rgba(190,205,230,0.35)', h * 0.012, 0, h * 0.008); // a cool rim along the roofline
    // anticlimber / coupler at the ends
    c.fillStyle = '#1a1c20'; c.fillRect(lead ? w * 0.99 : w * 0.985, bb - Y(0.1), w * 0.015, Y(0.05)); c.fillRect(-w * 0.005, bb - Y(0.1), w * 0.015, Y(0.05));
    // under the car: equipment boxes, trucks (frames, springs, axle boxes); the wheels are drawn live
    c.fillStyle = lin(c, 0, bb, 0, bb + Y(0.08), ['#14161a', '#0a0b0d']); c.fillRect(w * 0.24, bb, w * 0.52, Y(0.08));
    c.fillStyle = 'rgba(255,255,255,0.05)'; for (let x = w * 0.26; x < w * 0.74; x += w * 0.03) c.fillRect(x, bb + Y(0.01), 1, Y(0.06));
    for (const u of CAR.truck) {
      const x = w * u;
      c.fillStyle = '#121418'; c.fillRect(x - w * 0.075, bb + Y(0.02), w * 0.15, Y(0.06)); // frame
      c.strokeStyle = '#3a3f46'; c.lineWidth = Y(0.008); for (const s2 of [-1, 1]) { const sx = x + s2 * w * 0.012; c.beginPath(); for (let k = 0; k <= 6; k++) c.lineTo(sx + (k % 2 ? w * 0.006 : -w * 0.006), bb + Y(0.02) + k * Y(0.008)); c.stroke(); } // springs
      for (const d of [-1, 1]) { c.fillStyle = '#2a2e34'; c.fillRect(x + d * w * CAR.axle - w * 0.012, h - Y(CAR.wr) - Y(0.02), w * 0.024, Y(0.04)); } // axle boxes
      c.fillStyle = '#5a5f66'; c.fillRect(x + w * 0.072, h - Y(0.035), w * 0.02, Y(0.012)); // third-rail shoe
    }
  }
  /* a wheel, live (it spins): a disc with a rim, web holes and a hub; smeared into rings at speed */
  function drawWheel(c, x, y, r, ang, blur) {
    c.fillStyle = rad(c, x, y, 0, r, ['#5a6068', '#3a3f46', '#1a1c20', '#0a0b0c']); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    if (blur < 0.9) { c.fillStyle = `rgba(8,9,10,${0.8 * (1 - blur)})`; for (let k = 0; k < 6; k++) { const a = ang + (k / 6) * TAU; c.beginPath(); c.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.14, 0, TAU); c.fill(); } }
    c.strokeStyle = 'rgba(150,160,175,0.5)'; c.lineWidth = r * 0.12; c.beginPath(); c.arc(x, y, r * 0.88, 0, TAU); c.stroke();
    c.fillStyle = '#8a929c'; c.beginPath(); c.arc(x, y, r * 0.18, 0, TAU); c.fill();
  }
  def('trainFight', (A, o) => {
    const NS = 'http://www.w3.org/2000/svg', logo = document.querySelector('.logo'), tag = document.querySelector('.tag-text');
    const toScreen = ([x, y]) => { const r = logo.getBoundingClientRect(); return [r.left + (x + 30) / 1290 * r.width, r.top + (y + 30) / 1150 * r.height]; };
    // where the webs stick: five points across the monogram, three along the hashtag (u across, v down its box)
    const ANCHORS = [{ L: [1142, 2] }, { L: [1222, 460] }, { L: [705, 497] }, { L: [235, 605] }, { L: [378, 1070] }, { T: [0.08, 0.5] }, { T: [0.5, 0.45] }, { T: [0.93, 0.5] }];
    const anchorAt = a => { if (a.L) return toScreen(a.L); const r = tag.getBoundingClientRect(); return [r.left + r.width * a.T[0], r.top + r.height * a.T[1]]; };
    // the splats sit over the letters and the hashtag text, so they get their own overlay in screen pixels
    const el = (n, at, parent) => { const e = document.createElementNS(NS, n); for (const k in at) e.setAttribute(k, at[k]); parent?.appendChild(e); return e; };
    const over = el('svg', { class: 'fx-web-splats', style: 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;overflow:visible' }); document.body.appendChild(over);
    const splats = ANCHORS.map((a, i) => {
      const g = el('g', { opacity: 0 }, over), s = el('g', {}, g), rnd = rng(31 + i * 7);
      el('circle', { r: 1, fill: '#ffffff', opacity: 0.14 }, s);
      let d = ''; const N = 8 + (i % 3), sp = [];
      for (let k = 0; k < N; k++) { const a2 = (k / N) * TAU + rnd() * 0.5, l = 0.75 + rnd() * 0.35; sp.push([a2, l]); d += `M0,0L${(Math.cos(a2) * l).toFixed(3)},${(Math.sin(a2) * l).toFixed(3)}`; }
      for (const rr of [0.28, 0.52]) { d += 'M'; [...sp, sp[0]].forEach(([a2], k) => { const pa = k ? sp[k - 1][0] : a2, mid = (pa + (a2 < pa ? a2 + TAU : a2)) / 2; d += `${k ? 'Q' + (Math.cos(mid) * rr * 0.8).toFixed(3) + ',' + (Math.sin(mid) * rr * 0.8).toFixed(3) + ' ' : ''}${(Math.cos(a2) * rr).toFixed(3)},${(Math.sin(a2) * rr).toFixed(3)}`; }); }
      el('path', { d, fill: 'none', stroke: '#f4f7ff', 'stroke-width': 0.08, 'stroke-linecap': 'round', opacity: 0.9 }, s);
      return { g, s };
    });

    // one stop: the webs fire one after another from T_W, each sticks SHOT later; the brakes bite from the first
    // catch until T_STOP; held; released at T_REL; back up to speed by T_END
    const T_W = ANCHORS.map((_, i) => 1.2 + i * 0.22), SHOT = 0.18, T_STOP = 5.2, T_REL = 6.7, T_END = 8.5, B0 = T_W[0] + SHOT;
    let t = 0, next = o.first ?? 3.3, ct = -1, s = 0, v = 1, spark = 0;
    const art = Art(A), sparks = [];
    const geo = () => {
      const g = G(A), rail = g.bot - g.ch * 0.13, h = g.ch * 0.13, w = h * 4.3, deck = g.ch * 0.035, front = g.W * 0.86, gap = h * 0.08;
      return { g, rail, h, w, deck, front, gap, hand: [front + g.ch * 0.004, rail - h * 0.86] };
    };
    const speedAt = c => c < B0 ? 1 : c < T_STOP ? 1 - sm(B0, T_STOP, c) : c < T_REL + 0.3 ? 0 : sm(T_REL + 0.3, T_END, c);
    const biteAt = c => c > B0 && c < T_STOP ? Math.sin(Math.PI * clamp((c - B0) / (T_STOP - B0), 0, 1)) : 0;
    // a web line: three twisted strands from the hand toward its anchor, sagging when slack
    function web(c, K, a, b, u, slack, alpha, ph) {
      if (alpha <= 0 || u <= 0) return;
      const ex = lerp(a[0], b[0], u), ey = lerp(a[1], b[1], u), dx = ex - a[0], dy = ey - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      const mx = (a[0] + ex) / 2, my = (a[1] + ey) / 2 + slack * L * 0.12;
      c.globalCompositeOperation = 'lighter'; c.strokeStyle = `rgba(200,220,255,${0.1 * alpha})`; c.lineWidth = 5 * K; c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(mx, my, ex, ey); c.stroke(); c.globalCompositeOperation = 'source-over';
      for (let k = 0; k < 3; k++) {
        c.strokeStyle = `rgba(236,240,250,${(0.72 - k * 0.16) * alpha})`; c.lineWidth = (1.3 - k * 0.3) * K; c.beginPath();
        for (let i = 0; i <= 20; i++) { const q = i / 20, w2 = 1 - q, x = w2 * w2 * a[0] + 2 * w2 * q * mx + q * q * ex, y = w2 * w2 * a[1] + 2 * w2 * q * my + q * q * ey, tw = Math.sin(q * 16 + k * 2.1 + ph) * 1.2 * K * Math.sin(Math.PI * q); i ? c.lineTo(x + nx * tw, y + ny * tw) : c.moveTo(x, y); }
        c.stroke();
      }
    }
    const cars = q => { const out = []; for (let i = 0, x = q.front - q.w; x + q.w > -q.w * 0.1; i++, x -= q.w + q.gap) out.push({ i, x }); return out; };
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K, q = geo();
        if (ct >= 0) ct += dt; else if (!this.ending && this.fa > 0.95 && t >= next) ct = 0;
        v = speedAt(ct); const vs = v * g.W * 1.6; s += vs * dt; // the city slides by at 1.6 screen-widths a second at full tilt
        if (ct >= 0) {
          ANCHORS.forEach((a, i) => { if (ct - dt < T_W[i] + SHOT && ct >= T_W[i] + SHOT) { const p = anchorAt(a); A.burst(p[0], p[1], { c: ['#ffffff', '#e8eeff'], n: [6, 10], speed: [50, 180], g: 120, drag: 2, life: [0.3, 0.6], size: [2, 4] }); } });
          // brakes: showers of sparks off the wheels, streaking back along the rail (the rail is moving past)
          const bite = biteAt(ct);
          if (bite > 0.05) for (let n = every(this, 'sp', 180 * bite, dt); n-- > 0;) {
            const cs = cars(q), cr = cs[(Math.random() * Math.min(3, cs.length)) | 0], u = pick(CAR.truck) + pick([-CAR.axle, CAR.axle]), x = cr.x + q.w * u + R(-3, 3) * K;
            if (x < -20 || x > g.W + 20) continue;
            sparks.push({ x, y: q.rail, vx: -vs * R(0.4, 0.9) - R(0, 200) * K, vy: -R(60, 420) * K, age: 0, life: R(0.18, 0.5) });
          }
          if (ct >= T_END) { ct = -1; next = t + R(2, 4); }
        }
        for (const p of sparks) { p.age += dt; p.vy += 1400 * K * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y > q.rail + q.deck * 0.5 && p.vy > 0) { p.vy *= -0.3; p.y = q.rail + q.deck * 0.5; } }
        for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].age > sparks[i].life) sparks.splice(i, 1);
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, q = geo(), bite = biteAt(ct);
        // sky and two rows of skyline sliding at their own depths, smeared a little at speed
        const sky = art('sky', g.W, g.H, c => { if (o.day) return paintDaySky(c, g, 9); c.fillStyle = lin(c, 0, 0, 0, g.H, ['#05060c', '#0b0e1c', '#161a2c', '#1e1c2a']); c.fillRect(0, 0, g.W, g.H); const rnd = rng(9); for (let i = 0; i < 24; i++) { c.save(); c.translate(rnd() * g.W, g.top + rnd() * g.ch * 0.5); c.scale(2.4, 0.5); c.fillStyle = rad(c, 0, 0, 0, g.ch * 0.15, ['rgba(70,70,110,0.10)', 'rgba(70,70,110,0)']); c.beginPath(); c.arc(0, 0, g.ch * 0.15, 0, TAU); c.fill(); c.restore(); } });
        c.globalAlpha = f; c.drawImage(sky, 0, 0, g.W, g.H);
        for (const [n, k, seed, far, hh] of [['far', 0.06, 9, true, g.ch * 0.62], ['near', 0.2, 21, false, g.ch * 0.5]]) {
          const tw = g.W * 1.6, img = art(n, tw, hh, c => paintCityRow(c, tw, hh, seed, far, o.day)), y = q.rail - g.ch * 0.02 - hh, off = -((s * k) % tw), smear = v * k * 40 * K;
          for (const [dx, a] of smear > 1 ? [[0, 0.6], [smear * 0.5, 0.25], [smear, 0.15]] : [[0, 1]]) { c.globalAlpha = f * a; for (let x = off + dx; x < g.W + dx; x += tw) c.drawImage(img, x, y, tw, hh); }
        }
        c.globalAlpha = f;
        // the el: bays sliding past at full speed under the train; the running rail catching the light
        const P = g.W * 0.3, bay = art('bay', P, g.H - q.rail, c => paintElBay(c, P, g.H - q.rail, q.deck));
        if (o.day) { c.fillStyle = lin(c, 0, q.rail, 0, g.H, ['#5a6476', '#3a4252', '#262c38']); c.fillRect(0, q.rail, g.W, g.H - q.rail); } // the street in the el's shadow below
        for (let x = -((s % P) + P); x < g.W + P; x += P) c.drawImage(bay, x, q.rail, P, g.H - q.rail);
        c.fillStyle = `rgba(150,160,180,${0.5 * f})`; c.fillRect(0, q.rail - 1.2 * K, g.W, 1.6 * K);
        // the train
        const bob = Math.sin(t * 13) * 0.6 * K * v, cs = cars(q), wr = CAR.wr * q.h, blur = clamp(v * 1.4, 0, 1), ang = s / wr;
        c.globalCompositeOperation = 'lighter';
        glow(c, q.front + q.h * 0.5, q.rail - q.h * 0.3, q.h * 1.8, '#fff2d0', 0.14 * f); // headlight throw
        for (const cr of cs) for (let i = 0; i < 6; i++) glow(c, cr.x + q.w * (0.1 + i * 0.16), q.rail + q.deck * 0.6, q.h * 0.45, '#ffcf8a', (o.day ? 0 : 0.05) * f); // window light spilling on the girder
        c.globalCompositeOperation = 'source-over';
        for (const cr of cs) {
          const y0 = q.rail - q.h + bob * (cr.i % 2 ? -1 : 1);
          if (cr.i) { c.fillStyle = '#0b0c0e'; c.fillRect(cr.x + q.w, y0 + q.h * 0.2, q.gap, q.h * 0.55); c.fillStyle = 'rgba(255,255,255,0.06)'; for (let k = 1; k < 5; k++) c.fillRect(cr.x + q.w + q.gap * k / 5, y0 + q.h * 0.2, 1, q.h * 0.55); } // the gangway bellows
          const img = art(cr.i ? `car${cr.i % 2}` : 'lead', q.w, q.h, c => { paintCar(c, q.w, q.h, !cr.i, 3 + cr.i % 2); if (o.day) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = lin(c, 0, 0, 0, q.h, ['rgba(235,242,252,0.42)', 'rgba(210,222,240,0.3)', 'rgba(120,135,160,0.1)']); c.fillRect(0, 0, q.w, q.h); c.globalCompositeOperation = 'source-over'; } }); // by day the stainless takes the sky
          c.drawImage(img, cr.x, y0, q.w, q.h);
          // the passing el columns reflected in the stainless, sliding back along the side
          c.save(); c.beginPath(); c.rect(cr.x, y0 + q.h * CAR.top, q.w, q.h * (CAR.bot - CAR.top)); c.clip(); c.globalCompositeOperation = 'lighter';
          for (let x = -((s * 1.0) % P); x < g.W + P; x += P) if (x > cr.x - P * 0.2 && x < cr.x + q.w + P * 0.2) { c.fillStyle = lin(c, x - q.h * 0.4, 0, x + q.h * 0.4, 0, ['rgba(170,185,210,0)', `rgba(170,185,210,${0.09 * f})`, 'rgba(170,185,210,0)']); c.fillRect(x - q.h * 0.4, y0, q.h * 0.8, q.h); }
          c.restore();
          for (const u of CAR.truck) for (const d of [-CAR.axle, CAR.axle]) drawWheel(c, cr.x + q.w * (u + d), q.rail - wr, wr, ang, blur);
          if (bite > 0) { c.globalCompositeOperation = 'lighter'; for (const u of CAR.truck) glow(c, cr.x + q.w * u, q.rail - wr * 0.3, q.h * 0.45, '#ff8a30', 0.4 * bite * f); c.globalCompositeOperation = 'source-over'; } // brake shoes glowing
        }
        // the sparks: short streaks along their flight, white-hot cooling to orange
        c.globalCompositeOperation = 'lighter'; c.lineWidth = 1.6 * K;
        for (const p of sparks) { const k = p.age / p.life; c.strokeStyle = k < 0.3 ? `rgba(255,248,220,${f})` : `rgba(255,${Math.round(200 - 140 * k)},${Math.round(90 - 80 * k)},${(1 - k) * f})`; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025); c.stroke(); }
        c.globalCompositeOperation = 'source-over';
        // the webs, from his hands at the front of the train to the letters and the hashtag
        const ends = ANCHORS.map(anchorAt), rank = ends.map(e => ends.filter(o => o[1] < e[1]).length);
        ANCHORS.forEach((a, i) => {
          // the webs leave from all down the cab end: the highest anchor from the top, the lowest from near the coupler, so they fan without crossing
          const b = ends[i], k = rank[i] / (ANCHORS.length - 1), hand = [q.front + q.h * 0.01, lerp(q.rail - q.h * 0.86, q.rail - q.h * 0.28, k) + bob];
          const shot = ct >= 0 ? sm(T_W[i], T_W[i] + SHOT, ct) : 0, rel = ct >= T_REL ? clamp((ct - T_REL - i * 0.04) / 0.7, 0, 1) : 0;
          const stuck = ct >= T_W[i] + SHOT, quiver = stuck && ct < T_REL ? Math.abs(Math.sin(t * 38 + i * 1.7)) * 0.02 * bite : 0;
          const slack = !stuck ? 0.12 : rel > 0 ? 0.1 + rel * 1.3 : quiver + 0.03 * (1 - bite);
          web(c, K, hand, b, shot, slack, f * (1 - rel), t * 3 + i);
          const sp = splats[i];
          if (stuck && rel < 1) {
            const pop = sm(T_W[i] + SHOT, T_W[i] + SHOT + 0.18, ct), R0 = (a.T ? 17 : 20) * K * (0.4 + 0.6 * pop + 0.12 * Math.sin(Math.PI * pop));
            sp.g.setAttribute('opacity', (f * (1 - rel)).toFixed(3)); sp.g.setAttribute('transform', `translate(${b[0].toFixed(1)} ${b[1].toFixed(1)}) scale(${R0.toFixed(2)})`);
          } else sp.g.setAttribute('opacity', '0');
        });
        c.globalAlpha = 1;
      },
      dispose() { over.remove(); },
    };
  });

  /* =================================================================
     7  Spider-Man: Brand New Day — spider-sense. A rooftop view of the city at night, patrol lights flashing low in the streets;
        a great orb web is spun behind the monogram, radials first, then the capture spiral winding outward.
        Then the sense fires: time slows (the drifting dust all but stops), the tingle flares around the logo,
        and the sense runs through the web: red and blue pulses race out along every radial from the hub to the
        frame's edge, lighting each ring of the spiral as they pass while the silk thrums.
     ================================================================= */
  def('spiderSense', (A, o) => {
    const logo = document.querySelector('.logo'), tag = document.querySelector('.tag-text');
    const rnd = rng(77), NR = 18, NK = 27, radials = [];
    for (let i = 0; i < NR; i++) radials.push({ a: (i / NR) * TAU + (rnd() - 0.5) * 0.16, L: 0.9 + rnd() * 0.1, d: rnd() * 0.16, col: i % 2 ? '80,160,255' : '255,60,80' });
    const dew = []; for (let k = 3; k <= NK; k++) for (let i = 0; i < NR; i++) if (rnd() < 0.08) dew.push({ k, i, ph: rnd() * TAU });
    const SPIN0 = 0.3, SPOKES = 1.3, RINGS = 3.0, DUR = 2.6, RUN = 1.25, WAVES = [0, 0.5];
    const motes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), vx: R(-0.006, 0.012), vy: R(-0.004, 0.008), r: R(0.6, 1.8), ph: R(0, TAU) }));
    // two patrol cars on the streets below, one off to the left and one to the right, hidden behind the nearest
    // row of rooftops: their light bars glow up from behind it. Two flashes of red, two of blue, round and round.
    const cars = [-1, 1].map(side => ({ side, u: R(0, TAU), v: R(0.08, 0.14), ph: side < 0 ? 0 : 0.37, rate: R(0.95, 1.1) }));
    const bar = p => { const on = (a, b) => sm(a - 0.015, a, p) * (1 - sm(b, b + 0.05, p)); return [on(0, 0.1) + on(0.16, 0.26), on(0.5, 0.6) + on(0.66, 0.76)]; }; // [red, blue]
    let t = 0, ts = -1, next = o.first ?? 4.8, st = -1, slow = 1;
    const art = Art(A);
    const env = () => st < 0 ? 0 : sm(0, 0.08, st) * (1 - sm(1.2, DUR, st));
    return {
      update(dt) {
        t += dt;
        // the web's own clock: it starts spinning once the scene has faded in, and slows with everything else under the sense
        if (ts >= 0) ts += dt * slow; else if (this.fa > 0.9) ts = 0;
        if (st >= 0) { st += dt; if (st > DUR) { st = -1; next = ts + R(8, 13); } }
        else if (!this.ending && ts >= next) st = 0;
        slow = 1 - 0.95 * env(); // time slows while the sense is up
        for (const m of motes) { m.x = (m.x + m.vx * dt * slow + 1) % 1; m.y = (m.y + m.vy * dt * slow + 1) % 1; m.ph += dt * slow; }
        for (const k of cars) { k.u += k.v * dt * slow; k.ph = (k.ph + k.rate * dt * slow) % 1; } // the strobes freeze mid-flash when time slows
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, e = env(), U = g.ch;
        // the city from a rooftop: night sky and the far, hazy row of towers; the near row is painted separately so
        // the patrol lights can glow up from behind it
        const NH = U * 0.36, bg = art('bg', g.W, g.H, c => {
          if (o.day) paintDaySky(c, g, 14, 5, [0.04, 0.16]); else { c.fillStyle = lin(c, 0, 0, 0, g.H, ['#03040a', '#070a18', '#0e1226', '#161628']); c.fillRect(0, 0, g.W, g.H); }
          const hh = U * 0.5; c.save(); c.translate(0, g.bot - U * 0.02 - hh); paintCityRow(c, g.W, hh, 9, true, o.day); c.restore();
          if (!o.day) { c.fillStyle = lin(c, 0, g.bot - U * 0.45, 0, g.bot, ['rgba(60,70,120,0)', 'rgba(60,70,120,0.12)']); c.fillRect(0, g.bot - U * 0.45, g.W, U * 0.45); } // city glow in the haze
        }), nearRow = art('near', g.W, NH, c => paintCityRow(c, g.W, NH, 21, false, o.day));
        c.globalAlpha = f; c.drawImage(bg, 0, 0, g.W, g.H);
        // the patrol lights, low in the streets left and right: a small pool of colour lighting the far towers' feet
        c.globalCompositeOperation = 'lighter';
        for (const k of cars) {
          const x = g.W * (k.side < 0 ? 0.1 + 0.18 * (0.5 + 0.5 * Math.sin(k.u)) : 0.72 + 0.18 * (0.5 + 0.5 * Math.sin(k.u))), [red, blue] = bar(k.ph);
          for (const [I, col] of [[red * 1.2, '255,40,60'], [blue, '50,120,255']]) {
            if (I < 0.01) continue;
            const y0 = g.H - U * 0.03, R0 = U * 0.24;
            c.save(); c.translate(x, y0); c.scale(2.2, 1);
            c.fillStyle = rad(c, 0, 0, 0, R0, [`rgba(${col},${0.42 * I * f})`, `rgba(${col},${0.14 * I * f})`, `rgba(${col},0)`]); c.beginPath(); c.arc(0, 0, R0, 0, TAU); c.fill();
            c.restore();
            glow(c, x + (col[0] === '2' ? -1 : 1) * U * 0.006, g.H - U * 0.09, U * 0.035, `rgb(${col})`, 0.7 * I * f); // the light bar, seen only through gaps in the rooftops
          }
        }
        c.globalCompositeOperation = 'source-over';
        c.drawImage(nearRow, 0, g.H - NH, g.W, NH);
        if (e > 0) { // the world dims and the edges go red while the sense is up
          c.fillStyle = `rgba(3,4,12,${0.4 * e * f})`; c.fillRect(0, 0, g.W, g.H);
          c.fillStyle = rad(c, g.cx, g.cy, g.ch * 0.35, Math.hypot(g.W, g.H) * 0.6, ['rgba(180,20,40,0)', `rgba(180,20,40,${0.22 * e * f})`]); c.fillRect(0, 0, g.W, g.H);
        }
        // dust hanging in the air: drifts, then all but stops
        c.globalCompositeOperation = 'lighter';
        for (const m of motes) { const x = m.x * g.W, y = g.top + m.y * g.ch, a = (0.25 + 0.2 * Math.sin(m.ph * 1.3)) * f; glow(c, x, y, m.r * 3 * K, '#c8d4ff', a * 0.5); c.fillStyle = `rgba(220,228,255,${a})`; c.fillRect(x, y, m.r * K, m.r * K); }
        c.globalCompositeOperation = 'source-over';

        // the orb web, hub behind the monogram
        const r = logo.getBoundingClientRect(), tr = tag.getBoundingClientRect(), hx = r.left + r.width / 2, hy = r.top + r.height * 0.5;
        const sway = Math.sin(t * 0.7) * 3 * K * slow;
        const ends = radials.map(q => Math.hypot(g.W, g.H) * 0.62 * q.L), // long enough to run off every edge of the frame
          ringR = k => U * (0.06 + 0.028 * Math.pow(k, 1.18));
        // the sense front along radial i (distance from the hub) for each wave, or -1
        const front = (i, w) => { if (st < 0) return -1; const u = (st - WAVES[w] - radials[i].d) / RUN; return u <= 0 || u > 1.15 ? -1 : (1 - Math.pow(1 - Math.min(u, 1), 1.6)) * ends[i] * (u > 1 ? 1 + (u - 1) : 1); };
        const lit = (i, d) => { let v = 0; for (let w = 0; w < WAVES.length; w++) { const p = front(i, w); if (p < 0) continue; const z = (p - d) / (U * 0.06); v = Math.max(v, (z >= 0 ? Math.exp(-z * 1.3) : Math.exp(-z * z * 4)) * (w ? 0.6 : 1)); } return v; };
        const thrum = (i, d) => e * 2.5 * K * Math.sin(t * 46 + i * 1.7 + d * 0.05) * (lit(i, d) > 0.02 ? 1 : 0.3);
        const pt = (i, d) => { const q = radials[i], k = d / U, v = thrum(i, d); return [hx + Math.cos(q.a) * d - Math.sin(q.a) * v + sway * k, hy + Math.sin(q.a) * d + Math.cos(q.a) * v + sway * 0.5 * k]; };
        const spokes = ts < 0 ? 0 : sm(SPIN0, SPIN0 + SPOKES, ts), wind = ts < 0 ? 0 : clamp((ts - SPIN0 - SPOKES * 0.7) / RINGS, 0, 1) * NK;
        const clearText = y => sm(g.top + U * 0.04, g.top + U * 0.13, y) * (1 - sm(g.bot - U * 0.2, g.bot - U * 0.11, y)); // the sense stays off the studio line and the caption
        const base = 0.24 * f, hole = Math.max(r.width, r.height) * 0.36; // fainter right under the letters
        const fadeIn = d => 0.35 + 0.65 * sm(hole * 0.6, hole * 1.3, d);
        c.lineWidth = Math.max(0.8, 1.05 * K);
        // radials
        radials.forEach((q, i) => {
          const L = ends[i] * spokes; if (L <= 0) return;
          c.beginPath(); for (let j = 0; j <= 24; j++) { const [x, y] = pt(i, L * j / 24); j ? c.lineTo(x, y) : c.moveTo(x, y); }
          if (o.day) { c.strokeStyle = `rgba(30,45,70,${base * 1.5})`; c.lineWidth = Math.max(1.4, 2.2 * K); c.stroke(); c.lineWidth = Math.max(0.8, 1.05 * K); } // silk against a bright sky: a faint dark edge so it reads
          c.strokeStyle = `rgba(${o.day ? '255,255,255' : '225,235,255'},${base * (o.day ? 3.6 : 1.1)})`; c.stroke();
        });
        // the capture spiral, wound outward ring by ring, sagging toward the hub between radials
        for (let k = 1; k <= Math.min(NK, Math.ceil(wind)); k++) {
          const rr = ringR(k), frac = k <= Math.floor(wind) ? 1 : wind - Math.floor(wind), segs = Math.floor(NR * frac);
          for (let i = 0; i < segs; i++) {
            const j = (i + 1) % NR; if (rr > ends[i] || rr > ends[j]) continue;
            const [x1, y1] = pt(i, rr), [x2, y2] = pt(j, rr), mx = (x1 + x2) / 2 + (hx - (x1 + x2) / 2) * 0.07, my = (y1 + y2) / 2 + (hy - (y1 + y2) / 2) * 0.07;
            const l = Math.max(lit(i, rr), lit(j, rr)) * clearText((y1 + y2) / 2);
            c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(mx, my, x2, y2);
            if (o.day) { c.strokeStyle = `rgba(30,45,70,${base * 1.3 * fadeIn(rr)})`; c.lineWidth = Math.max(1.4, 2.2 * K); c.stroke(); c.lineWidth = Math.max(0.8, 1.05 * K); }
            c.strokeStyle = `rgba(${o.day ? '255,255,255' : '225,235,255'},${base * (o.day ? 3.4 : 1) * fadeIn(rr)})`; c.stroke();
            if (l > 0.03) { // the ring flares as the sense passes
              c.globalCompositeOperation = 'lighter';
              for (const [w, col, al] of [[4, radials[i].col, 0.35], [1.4, '255,250,250', 0.8]]) { c.lineWidth = w * K; c.strokeStyle = `rgba(${col},${al * l * f})`; c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(mx, my, x2, y2); c.stroke(); }
              c.globalCompositeOperation = 'source-over'; c.lineWidth = Math.max(0.8, 1.05 * K);
            }
          }
        }
        // dew on the spiral, catching the light (and the sense)
        for (const d of dew) {
          if (d.k > wind) continue; const rr = ringR(d.k); if (rr > ends[d.i]) continue;
          const [x, y] = pt(d.i, rr), tw = 0.5 + 0.5 * Math.sin(t * 2.2 * slow + d.ph), l = lit(d.i, rr) * clearText(y);
          c.globalCompositeOperation = 'lighter'; glow(c, x, y, (6 + 10 * l) * K, l > 0.1 ? `rgb(${radials[d.i].col})` : '#e8f4ff', (0.3 * tw + 0.7 * l) * f);
          const dr = 3.6 * K, img = art('dew', 12 * K, 12 * K, c => paintDew(c, 6 * K, 6 * K, 4.6 * K));
          c.globalCompositeOperation = 'source-over'; c.globalAlpha = f * fadeIn(rr); c.drawImage(img, x - dr * 1.3, y - dr * 1.1, dr * 2.6, dr * 2.6); c.globalAlpha = f;
        }
        // the sense racing out along each radial: a lit trail and a hot head, red and blue by turns
        if (st >= 0) {
          c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
          radials.forEach((q, i) => {
            for (let w = 0; w < WAVES.length; w++) {
              const p = front(i, w); if (p <= 0) continue;
              const fade = (w ? 0.6 : 1) * (1 - sm(ends[i] * 0.9, ends[i] * 1.15, p)) * clearText(pt(i, Math.min(p, ends[i]))[1]), p2 = Math.min(p, ends[i]), tail = Math.max(0, p2 - U * 0.22);
              for (const [lw, col, al] of [[5, q.col, 0.3], [1.6, '255,245,245', 0.75]]) {
                c.lineWidth = lw * K; c.beginPath();
                for (let j = 0; j <= 10; j++) { const [x, y] = pt(i, lerp(tail, p2, j / 10)); j ? c.lineTo(x, y) : c.moveTo(x, y); }
                const [x0, y0] = pt(i, tail), [x1, y1] = pt(i, p2); c.strokeStyle = lin(c, x0, y0, x1, y1, [`rgba(${col},0)`, `rgba(${col},${al * fade * f})`]); c.stroke();
              }
              const [x, y] = pt(i, p2); glow(c, x, y, 16 * K, `rgb(${q.col})`, 0.7 * fade * f); glow(c, x, y, 5 * K, '#ffffff', 0.9 * fade * f);
            }
          });
          c.globalCompositeOperation = 'source-over';
        }
        // the tingle: pairs of wavering strokes flaring out around the logo and the hashtag
        if (e > 0.02) {
          const cx = hx, cy = (r.top + tr.bottom) / 2, rx = Math.max(r.width, tr.width) * 0.6, ry = (tr.bottom - r.top) * 0.6, jit = Math.sin(t * 50) * 0.5 + 0.5;
          c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
          for (let k = 0; k < 14; k++) {
            const th = (k / 14) * TAU + 0.11, ca = Math.cos(th), sa = Math.sin(th), out = (1 + 0.08 * sm(0, 0.3, st)) * (1 + 0.02 * jit);
            const x0 = cx + ca * rx * out, y0 = cy + sa * ry * out, len = g.ch * 0.07;
            if (y0 + sa * len < g.top + g.ch * 0.09 || y0 + sa * len > g.bot - g.ch * 0.13) continue; // clear of the studio line and the caption
            for (const side of [-1, 1]) {
              const ox = -sa * side * 7 * K, oy = ca * side * 7 * K;
              for (const [dx, col, w, al] of [[-2 * K, '255,60,80', 3, 0.5], [2 * K, '80,170,255', 3, 0.5], [0, '255,250,245', 1.6, 0.95]]) {
                c.strokeStyle = `rgba(${col},${al * e * f})`; c.lineWidth = w * K; c.beginPath();
                for (let j = 0; j <= 10; j++) { const q = j / 10, wv = Math.sin(q * TAU * 1.5 + t * 20 + k) * 3 * K, x = x0 + ox + dx + ca * len * q - sa * wv, y = y0 + oy + sa * len * q + ca * wv; j ? c.lineTo(x, y) : c.moveTo(x, y); }
                c.stroke();
              }
            }
          }
          c.globalCompositeOperation = 'source-over';
        }
        // the monogram itself splits red/blue for a beat
        if (e > 0.02) logo.style.filter = `drop-shadow(${(3 * e).toFixed(2)}px 0 rgba(255,40,70,${(0.7 * e).toFixed(2)})) drop-shadow(${(-3 * e).toFixed(2)}px 0 rgba(60,160,255,${(0.7 * e).toFixed(2)}))`;
        else if (!o.day) logo.style.filter = ''; // by day the bright-logo shadow owns the filter between flashes
        c.globalAlpha = 1; c.lineCap = 'butt';
      },
      dispose() { logo.style.filter = ''; },
    };
  });

  /* =================================================================
     7b dew-covered webs spun across the corners (no longer used by a film; paintDew is shared with spiderSense)
     ================================================================= */
  function buildWeb(corner) {
    const hub = corner === 0 ? [0.2, 0.2] : [-0.2, -0.2], radials = [], n = 15;
    for (let i = 0; i < n; i++) radials.push({ a: (i / n) * TAU + R(-0.08, 0.08), L: R(0.85, 1) });
    const dew = [];
    for (let k = 1; k <= 16; k++) for (let i = 0; i < n; i++) if (Math.random() < 0.16) dew.push({ k, i, ph: R(0, TAU) });
    return { corner, hub, radials, dew };
  }
  /* a dew drop on silk: a tiny lens (dark rim, the city's light gathered at its base, a hot specular) */
  function paintDew(c, x, y, r) {
    c.fillStyle = rad(c, x, y + r * 0.2, 0, r, ['rgba(200,225,255,0.55)', 'rgba(120,150,200,0.3)', 'rgba(20,30,60,0.75)', 'rgba(20,30,60,0)']); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = rad(c, x, y + r * 0.45, 0, r * 0.5, ['rgba(255,200,220,0.9)', 'rgba(255,150,180,0)']); c.beginPath(); c.ellipse(x, y + r * 0.45, r * 0.55, r * 0.3, 0, 0, TAU); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(x - r * 0.3, y - r * 0.35, r * 0.22, r * 0.16, -0.6, 0, TAU); c.fill();
  }
  def('web', A => {
    let t = 0; const webs = [buildWeb(0), buildWeb(1)], art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, U = g.ch;
        const grow = sm(0, 1.6, t), spin = clamp((t - 1) / 3.5, 0, 1), light = t * 0.25;
        for (const w of webs) {
          const ax = w.corner === 0 ? 0 : g.W, ay = w.corner === 0 ? g.top : g.bot;
          const hx = ax + w.hub[0] * U, hy = ay + w.hub[1] * U, sway = Math.sin(t * 0.8 + w.corner * 2) * 4 * K;
          const reach = a => { // distance from the hub to the screen edge along a
            const dx = Math.cos(a), dy = Math.sin(a); let d = U * 0.95;
            if (dx < 0) d = Math.min(d, (hx - 0) / -dx); if (dx > 0) d = Math.min(d, (g.W - hx) / dx);
            if (dy < 0) d = Math.min(d, (hy - g.top) / -dy); if (dy > 0) d = Math.min(d, (g.bot - hy) / dy);
            return d;
          };
          const pt = (i, r) => { const q = w.radials[i], d = Math.min(r, reach(q.a) * q.L), k = d / (U * 0.9); return [hx + Math.cos(q.a) * d + sway * k, hy + Math.sin(q.a) * d + sway * 0.5 * k, d >= r - 0.5]; };
          c.lineWidth = Math.max(0.8, 1.1 * K);
          // radials
          for (let i = 0; i < w.radials.length; i++) {
            const q = w.radials[i], L = reach(q.a) * q.L * grow, [ex, ey] = pt(i, L);
            c.strokeStyle = `rgba(230,240,255,${0.3 * f})`; c.beginPath(); c.moveTo(hx, hy); c.lineTo(ex, ey); c.stroke();
          }
          // capture spiral with sag, iridescent where the light catches it
          const rings = Math.floor(16 * spin), ringFrac = 16 * spin - rings;
          for (let k = 1; k <= Math.min(16, rings + 1); k++) {
            const r = U * 0.035 * Math.pow(k, 1.12), segs = k <= rings ? w.radials.length : Math.floor(w.radials.length * ringFrac);
            for (let i = 0; i < segs; i++) {
              const j = (i + 1) % w.radials.length, [x1, y1, ok1] = pt(i, r), [x2, y2, ok2] = pt(j, r);
              if (!ok1 || !ok2) continue;
              const mx = (x1 + x2) / 2 + (hx - (x1 + x2) / 2) * 0.07, my = (y1 + y2) / 2 + (hy - (y1 + y2) / 2) * 0.07;
              const segA = Math.atan2(y2 - y1, x2 - x1), shine = Math.pow(Math.max(0, Math.cos(2 * (segA - light))), 10);
              c.strokeStyle = `rgba(230,240,255,${(0.26 + 0.6 * shine) * f})`;
              c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(mx, my, x2, y2); c.stroke();
            }
          }
          c.globalCompositeOperation = 'lighter';
          for (const d of w.dew) {
            if (d.k > rings) continue;
            const r = U * 0.035 * Math.pow(d.k, 1.12), [x, y, ok] = pt(d.i, r);
            if (!ok) continue;
            const tw = 0.5 + 0.5 * Math.sin(t * 2.2 + d.ph);
            glow(c, x, y, 7 * K, '#e8f4ff', 0.35 * f * tw);
            const dr = 4 * K * (0.8 + (d.ph % 1) * 0.6), dew = art('dew', 12 * K, 12 * K, c => paintDew(c, 6 * K, 6 * K, 4.6 * K));
            c.globalCompositeOperation = 'source-over'; c.globalAlpha = f; c.drawImage(dew, x - dr * 1.3, y - dr * 1.1, dr * 2.6, dr * 2.6); c.globalAlpha = 1; c.globalCompositeOperation = 'lighter';
          }
          c.globalCompositeOperation = 'source-over';
        }
      },
    };
  });

  /* =================================================================
     8  Mr. & Mrs. Smith — the logo in a sniper scope; lock, shot, cracked glass
     ================================================================= */
  /* the scope seen from behind the eyepiece: ribbed rubber eyecup, machined tube with lathe rings,
     a bevelled lens edge and the coloured reflections of its coatings */
  function paintScope(c, x, y, r) {
    const ring = (r0, r1) => c => { c.arc(x, y, r1, 0, TAU); c.moveTo(x + r0, y); c.arc(x, y, r0, 0, TAU, true); };
    const cup = ring(r * 1.16, r * 1.4);
    fillP(c, cup, rad(c, x, y, r * 1.16, r * 1.4, ['#1a1b1e', '#2a2c30', '#0c0c0e']));
    within(c, cup, c => { c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = r * 0.012; for (let i = 0; i < 90; i++) { const a = (i / 90) * TAU; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 1.18, y + Math.sin(a) * r * 1.18); c.lineTo(x + Math.cos(a) * r * 1.38, y + Math.sin(a) * r * 1.38); c.stroke(); } });
    sheen(c, cup, lin(c, x - r, y - r, x + r, y + r, ['rgba(255,255,255,0.1)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.4)']));
    const tube = ring(r, r * 1.16);
    fillP(c, tube, lin(c, x - r, y - r, x + r, y + r, ['#5a5e66', '#2a2c32', '#121316', '#3a3d44']));
    within(c, tube, c => { for (let k = 0; k < 9; k++) { c.strokeStyle = k % 2 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.4)'; c.lineWidth = r * 0.006; c.beginPath(); c.arc(x, y, r * (1.01 + k * 0.017), 0, TAU); c.stroke(); } });
    inner(c, tube, 'rgba(0,0,0,0.8)', r * 0.05, 0, 0);
    c.lineWidth = r * 0.012; c.strokeStyle = 'rgba(220,225,235,0.45)'; c.beginPath(); c.arc(x, y, r * 1.005, Math.PI * 1.05, Math.PI * 1.7); c.stroke();
    // inside the glass: falloff toward the edge, coating reflections
    c.fillStyle = rad(c, x, y, r * 0.62, r, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)']); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    for (const [a0, a1, col, rr, w] of [[1.1, 1.45, '120,255,215', 0.82, 0.1], [0.12, 0.38, '255,120,220', 0.88, 0.06], [1.55, 1.62, '255,255,255', 0.9, 0.02]]) { c.strokeStyle = `rgba(${col},0.1)`; c.lineWidth = r * w; c.beginPath(); c.arc(x - r * 0.06, y - r * 0.06, r * rr, Math.PI * a0, Math.PI * a1); c.stroke(); }
  }
  def('scope', A => {
    let t = 0, next = 4, lock = -1, flash = 0, kick = 0; const cracks = [], art = Art(A);
    return {
      update(dt) {
        t += dt; flash = Math.max(0, flash - dt * 3); kick *= Math.max(0, 1 - dt * 6);
        if (lock >= 0) {
          lock += dt;
          if (lock > 1.1 && lock - dt <= 1.1) {
            flash = 1; kick = 1; const g = G(A), r = g.ch * 0.47;
            let px, py; for (let i = 0; i < 20; i++) { const a = R(0, TAU), d = R(0.55, 0.85) * r; px = g.cx + Math.cos(a) * d; py = g.cy + Math.sin(a) * d; if (!inLogo(A, px, py, 1.05)) break; }
            const lines = Array.from({ length: 11 }, () => { const a = R(0, TAU), l = R(0.05, 0.16) * g.ch; return boltPts(0, 0, Math.cos(a) * l, Math.sin(a) * l, 0.12, 3); });
            cracks.push({ x: px, y: py, lines, age: 0 });
          }
          if (lock > 2) lock = -1;
        } else if (!this.ending && (next -= dt) <= 0) { lock = 0; next = R(5, 7); }
        for (const k of cracks) k.age += dt;
        while (cracks.length && cracks[0].age > 3.5) cracks.shift();
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        const zoom = lock >= 0 ? 1 + 0.05 * (1 - sm(0, 0.9, lock)) : 1;
        const r = g.ch * 0.47 * zoom, x = g.cx + Math.sin(t * 0.6) * 6 * K, y = g.cy + Math.cos(t * 0.45) * 5 * K - kick * 14 * K;
        const red = lock >= 0.9 && lock < 1.8;
        // outside the scope: darkness
        c.fillStyle = `rgba(0,0,0,${0.72 * f})`; c.beginPath(); c.rect(0, 0, g.W, g.H); c.arc(x, y, r, 0, TAU, true); c.fill();
        // housing (painted once at rest size, scaled with the zoom)
        const r1 = g.ch * 0.47, B = r1 * 2.9, hs = art('scope', B, B, c => paintScope(c, B / 2, B / 2, r1));
        c.globalAlpha = f; c.drawImage(hs, x - B / 2 * zoom, y - B / 2 * zoom, B * zoom, B * zoom); c.globalAlpha = 1;
        // reticle: heavy posts, fine wires, mil-dots, range ticks
        const col = red ? `rgba(255,59,59,${0.95 * f})` : `rgba(235,240,245,${0.7 * f})`;
        c.strokeStyle = col; c.fillStyle = col;
        if (red) { c.shadowColor = '#ff3b3b'; c.shadowBlur = 10 * K; }
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2, dx = Math.cos(a), dy = Math.sin(a);
          c.lineWidth = 5 * K; c.beginPath(); c.moveTo(x + dx * r, y + dy * r); c.lineTo(x + dx * r * 0.74, y + dy * r * 0.74); c.stroke();
          c.lineWidth = 1.3 * K; c.beginPath(); c.moveTo(x + dx * r * 0.74, y + dy * r * 0.74); c.lineTo(x + dx * r * 0.6, y + dy * r * 0.6); c.stroke();
          for (let k = 0; k < 6; k++) { const d = r * (0.63 + k * 0.022); c.beginPath(); c.arc(x + dx * d, y + dy * d, 1.8 * K, 0, TAU); c.fill(); }
        }
        c.shadowBlur = 0; c.lineWidth = 1 * K; c.strokeStyle = `rgba(235,240,245,${0.3 * f})`; c.beginPath();
        for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, l = i % 6 ? 0.025 : 0.05; c.moveTo(x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * 0.97); c.lineTo(x + Math.cos(a) * r * (0.97 - l), y + Math.sin(a) * r * (0.97 - l)); }
        c.stroke();
        // shattered glass
        for (const k of cracks) {
          const a = f * (1 - sm(2.2, 3.5, k.age)) * sm(0, 0.05, k.age);
          c.strokeStyle = `rgba(235,245,255,${0.65 * a})`; c.lineWidth = 1.2 * K;
          for (const l of k.lines) { c.beginPath(); l.forEach(([px, py], i) => (i ? c.lineTo(k.x + px, k.y + py) : c.moveTo(k.x + px, k.y + py))); c.stroke(); }
          for (const rr of [0.03, 0.06]) { c.beginPath(); c.arc(k.x, k.y, rr * g.ch, R(0, 1), R(3, 6)); c.stroke(); }
          c.globalCompositeOperation = 'lighter'; glow(c, k.x, k.y, 0.03 * g.ch, '#ffffff', 0.5 * a); c.globalCompositeOperation = 'source-over';
        }
        if (flash > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = flash * flash * 0.3 * f; c.fillStyle = '#fff2dc'; c.fillRect(0, 0, g.W, g.H); }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      },
    };
  });

  /* =================================================================
     9  Avengers: Endgame — "On your left." The ruined compound at dusk, smoke and ash over the battlefield; sling-
        ring portals spark open one after another across the field (the first on the left), each showing the
        light of another world with an army's silhouette in it, light pouring out onto the ground. Last, a portal
        rings the monogram itself. They hold, then close in reverse and the field waits for the next wave.
     ================================================================= */
  // what's through each portal: the sky, the ground and the army's silhouette of another place
  const PORTAL_WORLDS = [
    { sky: ['#fff0c8', '#ffc870', '#e08a30'], ground: '#4a2e14', rim: '255,190,110' }, // the savanna at sunset
    { sky: ['#e8f6ff', '#9ad0f0', '#4a8ac0'], ground: '#1a3040', rim: '160,210,255' }, // a cold northern coast
    { sky: ['#ffe0c0', '#f09060', '#a84028'], ground: '#3a1a10', rim: '255,150,100' }, // a burning red dusk
    { sky: ['#f4e8ff', '#c0a0f0', '#7050b0'], ground: '#24183a', rim: '210,180,255' }, // a violet otherworld
  ];
  function paintPortalWorld(c, s, w) {
    const rnd = rng(301 + w.ground.length * 7 + w.sky[2].charCodeAt(3)), hz = s * 0.64;
    c.fillStyle = lin(c, 0, 0, 0, hz, w.sky); c.fillRect(0, 0, s, hz);
    glow(c, s * 0.5, hz, s * 0.4, w.sky[0], 0.5); // the low sun behind them
    c.fillStyle = lin(c, 0, hz, 0, s, [w.ground, '#0a0806']); c.fillRect(0, hz, s, s - hz);
    // the army: a long ragged line of figures on the horizon, a few big ones near the front
    c.fillStyle = '#0a0806';
    for (let x = 0; x < s;) { const h = s * (0.025 + rnd() * 0.03), wd = h * 0.32; c.fillRect(x, hz - h, wd, h + 1); c.beginPath(); c.arc(x + wd / 2, hz - h - wd * 0.45, wd * 0.5, 0, TAU); c.fill(); if (rnd() < 0.12) c.fillRect(x + wd * 0.8, hz - h * 1.5, s * 0.004, h * 1.5); x += wd * (1.4 + rnd() * 1.6); }
    for (let i = 0; i < 6; i++) { const x = s * (0.1 + rnd() * 0.8), h = s * (0.12 + rnd() * 0.12), wd = h * 0.3, y = hz + s * (0.1 + rnd() * 0.12); c.beginPath(); c.moveTo(x - wd * 0.5, y); c.lineTo(x - wd * 0.35, y - h * 0.55); c.lineTo(x - wd * 0.55, y - h * 0.82); c.lineTo(x + wd * 0.55, y - h * 0.82); c.lineTo(x + wd * 0.35, y - h * 0.55); c.lineTo(x + wd * 0.5, y); c.fill(); c.beginPath(); c.arc(x, y - h * 0.9, wd * 0.28, 0, TAU); c.fill(); }
  }
  // the battlefield: smoke-dark sky glowing dusky orange at the horizon, the compound's broken walls, rubble
  function paintBattlefield(c, g) {
    const rnd = rng(271), hz = g.bot - g.ch * 0.3;
    c.fillStyle = lin(c, 0, g.top, 0, hz, ['#2a2850', '#4a3a68', '#8a5070', '#d0785a', '#f4a860', '#ffd088']); c.fillRect(0, 0, g.W, hz); // an evening sky after the battle: violet overhead, a blazing gold horizon
    c.save(); c.translate(g.W * 0.35, hz); c.scale(1, 0.4); c.fillStyle = rad(c, 0, 0, 0, g.W * 0.5, ['rgba(255,236,190,0.9)', 'rgba(255,190,120,0.4)', 'rgba(255,170,110,0)']); c.fillRect(-g.W, -g.ch * 3, g.W * 2, g.ch * 4); c.restore(); // the setting sun behind the ruins
    for (let i = 0; i < 36; i++) { // smoke banks, some lit from below by fires
      const x = rnd() * g.W, y = g.top + rnd() * (hz - g.top), r = g.ch * (0.08 + rnd() * 0.18), lit = (y - g.top) / (hz - g.top);
      c.save(); c.translate(x, y); c.scale(2.4, 0.6); c.fillStyle = rad(c, 0, 0, 0, r, [`rgba(${Math.round(110 + 140 * lit)},${Math.round(80 + 90 * lit)},${Math.round(110 - 30 * lit)},0.3)`, 'rgba(120,80,100,0)']); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.restore(); // cloud banks lit rose and gold from below
    }
    // the compound's ruins on the horizon: broken wall stubs, a leaning frame, girders
    c.fillStyle = '#2a1c1c'; c.beginPath(); c.moveTo(0, hz);
    for (let x = 0; x <= g.W; x += g.ch * 0.02) { const h = rnd() < 0.2 ? g.ch * (0.025 + rnd() * 0.075) : g.ch * (0.003 + rnd() * 0.014); c.lineTo(x, hz - h); c.lineTo(x + g.ch * 0.012, hz - h * (0.6 + rnd() * 0.4)); }
    c.lineTo(g.W, hz); c.closePath(); c.fill();
    c.strokeStyle = '#2a1c1c'; c.lineWidth = Math.max(1.5, g.ch * 0.004);
    for (let i = 0; i < 14; i++) { const x = rnd() * g.W, h = g.ch * (0.04 + rnd() * 0.08), lean = (rnd() - 0.5) * h * 0.6; c.beginPath(); c.moveTo(x, hz); c.lineTo(x + lean, hz - h); c.stroke(); }
    // the ground: churned dirt running toward the camera, darker in front, scattered rubble
    c.fillStyle = lin(c, 0, hz, 0, g.H, ['#8a5a40', '#5a3a2a', '#2e1e16']); c.fillRect(0, hz, g.W, g.H - hz); // churned ground in the warm light
    speckle(c, rnd, 0, hz, g.W, g.H - hz, (g.W * (g.H - hz)) / 60, ['rgba(0,0,0,0.35)', 'rgba(120,90,70,0.12)'], 0.5, 1.8);
    for (let i = 0; i < 40; i++) { const d = rnd(), y = hz + (g.H - hz) * Math.pow(d, 1.3), s = g.ch * (0.004 + 0.03 * d) * (0.5 + rnd()), x = rnd() * g.W; c.fillStyle = '#2a1a12'; c.beginPath(); c.ellipse(x, y, s * 1.6, s * 0.6, 0, Math.PI, TAU); c.fill(); }
    c.fillStyle = lin(c, 0, hz - g.ch * 0.06, 0, hz + g.ch * 0.04, ['rgba(255,190,110,0)', 'rgba(255,190,110,0.3)', 'rgba(255,190,110,0)']); c.fillRect(0, hz - g.ch * 0.06, g.W, g.ch * 0.1); // sunset glow along the horizon
    c.fillStyle = rad(c, g.cx, g.cy, 0, g.ch * 0.55, ['rgba(40,20,40,0.32)', 'rgba(40,20,40,0)']); c.fillRect(0, 0, g.W, g.H); // a soft shade behind the logo
  }
  def('endgamePortals', (A, o) => {
    const logo = document.querySelector('.logo'), art = Art(A);
    // where portals can open: [x across the frame, depth 0 = on the horizon .. 1 = close], left and right of the logo
    const SLOTS = [[0.1, 0.92], [0.24, 0.5], [0.33, 0.12], [0.06, 0.3], [0.9, 0.88], [0.77, 0.52], [0.67, 0.12], [0.95, 0.32], [0.17, 0.05], [0.84, 0.06]];
    let t = 0, c0 = -1, next = o.first ?? 2.2, ports = [], T_RING = 0, T_CLOSE = 0, T_END = 0, rot = 0;
    const easeBack = x => { x = clamp(x, 0, 1); const k = 1.6; return 1 + (k + 1) * Math.pow(x - 1, 3) + k * Math.pow(x - 1, 2); };
    function wave(g) {
      const rest = SLOTS.slice(1).sort(() => Math.random() - 0.5).slice(0, 5), pick6 = [SLOTS[0], ...rest];
      ports = pick6.map(([x, d], i) => ({ x: x + R(-0.02, 0.02), d: clamp(d + R(-0.06, 0.06), 0, 1), w: i === 0 ? 0 : (i % PORTAL_WORLDS.length), t0: 0.2 + i * 0.42, spin: pick([-1, 1]), burst: false }));
      // and a scatter of small ones opening across the sky (fliers coming through), clear of the logo and the studio line
      const lr = logo.getBoundingClientRect(), lx = lr.left + lr.width / 2, ly = lr.top + lr.height / 2, lR = Math.max(lr.width, lr.height) * 0.78, hz = g.bot - g.ch * 0.3;
      for (let n = 0, tries = 0; n < 8 && tries < 300; tries++) {
        const x = R(0.04, 0.96) * g.W, y = R(g.top + g.ch * 0.14, hz - g.ch * 0.07), r = g.ch * R(0.01, 0.024);
        if (Math.hypot(x - lx, (y - ly) * 1.2) < lR + r * 3 || ports.some(p => p.sky && Math.hypot(p.sx - x, p.sy - y) < g.ch * 0.14)) continue;
        ports.push({ sky: true, sx: x, sy: y, sr: r, d: -1 + r / g.ch, w: (n + 1) % PORTAL_WORLDS.length, t0: 0.5 + n * 0.24 + R(0, 0.15), spin: pick([-1, 1]), burst: false }); n++;
      }
      const order = [...ports].sort((a, b) => a.t0 - b.t0);
      T_RING = order[order.length - 1].t0 + 0.7; T_CLOSE = T_RING + 6; T_END = T_CLOSE + order.length * 0.1 + 1;
      order.forEach((p, i) => { p.tc = (order.length - 1 - i) * 0.1; });
    }
    const openOf = (t0, tc) => c0 < t0 ? 0 : c0 < T_CLOSE + tc ? easeBack((c0 - t0) / 0.7) : 1 - sm(T_CLOSE + tc, T_CLOSE + tc + 0.5, c0);
    const place = (g, p) => { if (p.sky) return { x: p.sx, y: p.sy, r: p.sr }; const hz = g.bot - g.ch * 0.3, r = g.ch * (0.03 + 0.07 * p.d), gy = lerp(hz, g.bot - g.ch * 0.08, p.d); return { x: p.x * g.W, y: gy - r * 1.02, r }; };
    const ringGeo = () => { const lr = logo.getBoundingClientRect(); return { x: lr.left + lr.width / 2, y: lr.top + lr.height / 2, r: Math.max(lr.width, lr.height) * 0.64 }; };
    const shed = (g, x, y, r, k, dt, n, sc) => { // sparks thrown off the spinning rim, falling away
      if (!A.gpu || k <= 0.02) return;
      for (let i = every(sc, 'sp', n * k, dt); i-- > 0;) { const a = R(0, TAU), rr = r * k * R(0.97, 1.03), v = R(120, 360) * g.K * (0.5 + r / (g.ch * 0.2)), sgn = sc.spin || 1; A.gpu.emit('spark', { x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr, vx: -Math.sin(a) * v * sgn, vy: Math.cos(a) * v * sgn, gy: 520 * g.K, drag: 1.4, life: R(0.25, 0.7), size: R(1.4, 3) * g.K, color: pick(['#ffb03a', '#ffd36b', '#ff8a1a', '#fff2c8']), intensity: 3 * this_fa }); }
    };
    let this_fa = 0; const ringSc = { spin: 1 };
    function rim(c, x, y, r, k, K, spin) { // the burning ring: short arcs streaming round it
      const n = Math.round(30 + r * 0.9), w = clamp(r / 60, 0.6, 1.6);
      for (let i = 0; i < n; i++) {
        const a = spin * rot + (i / n) * TAU + R(-0.04, 0.04), len = R(0.05, 0.24), rr = r * R(0.965, 1.035);
        c.globalAlpha = R(0.4, 1) * k * this_fa; c.strokeStyle = pick(['#fff2c8', '#ffd36b', '#ffb03a', '#ff8a1a']); c.lineWidth = R(1, 2.6) * K * w; c.beginPath(); c.arc(x, y, rr, a, a + len); c.stroke();
      }
      c.globalAlpha = 1; glow(c, x, y, r * 1.35, '#ff9a3a', 0.18 * k * this_fa);
    }
    return {
      update(dt) {
        t += dt; rot += dt * 3.4; this_fa = this.fa; const g = G(A);
        if (c0 >= 0) { c0 += dt; if (c0 > T_END) { c0 = -1; next = t + R(1.5, 3); } }
        else if (!this.ending && this.fa > 0.9 && t >= next) { wave(g); c0 = 0; }
        if (c0 < 0) return;
        for (const p of ports) {
          const k = openOf(p.t0, p.tc), q = place(g, p);
          if (!p.burst && k > 0.05) { p.burst = true; A.burst(q.x, q.y, { c: ['#ffd36b', '#ffb03a', '#fff2c8'], n: p.sky ? [5, 8] : [14, 22], speed: [80, 260], g: 400, drag: 1.5, life: [0.3, 0.7], size: [1.5, 3] }); }
          shed(g, q.x, q.y, q.r, k, dt, 30 + q.r * 1.2, p);
        }
        const rg = ringGeo(), rk = openOf(T_RING, ports.length * 0.1 + 0.1);
        shed(g, rg.x, rg.y, rg.r, rk, dt, 220, ringSc);
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        const bg = art('bg', g.W, g.H, c => paintBattlefield(c, g), `${g.top | 0}`);
        c.globalAlpha = f; c.drawImage(bg, 0, 0, g.W, g.H); c.globalAlpha = 1;
        if (c0 >= 0) {
          for (const p of [...ports].sort((a, b) => a.d - b.d)) {
            const k = openOf(p.t0, p.tc); if (k <= 0.01) continue;
            const q = place(g, p), w = PORTAL_WORLDS[p.w], r = q.r * k;
            // light pouring out across the ground in front of it
            c.globalCompositeOperation = 'lighter';
            if (!p.sky) { c.save(); c.translate(q.x, q.y + q.r * 1.02); c.scale(2.6, 0.45); c.fillStyle = rad(c, 0, 0, 0, q.r * 1.4, [`rgba(${w.rim},${0.35 * k * f})`, `rgba(${w.rim},0)`]); c.beginPath(); c.arc(0, 0, q.r * 1.4, 0, TAU); c.fill(); c.restore(); }
            glow(c, q.x, q.y, r * 1.8, `rgb(${w.rim})`, 0.12 * k * f);
            c.globalCompositeOperation = 'source-over';
            // the world on the other side
            const S = 256, img = art(`world${p.w}`, S, S, c => paintPortalWorld(c, S, w));
            c.save(); c.beginPath(); c.arc(q.x, q.y, r * 0.98, 0, TAU); c.clip(); c.globalAlpha = f * clamp(k * 1.4, 0, 1) * (p.sky ? 0.6 : 0.8); c.drawImage(img, q.x - q.r, q.y - q.r, q.r * 2, q.r * 2); c.globalAlpha = f; c.fillStyle = rad(c, q.x, q.y, r * 0.55, r, ['rgba(10,6,4,0)', 'rgba(10,6,4,0.55)']); c.fillRect(q.x - r, q.y - r, r * 2, r * 2); c.restore(); // darker toward the rim, so it reads as a hole, not a lamp
            c.globalCompositeOperation = 'lighter'; rim(c, q.x, q.y, r, Math.min(1, k), K, p.spin); c.globalCompositeOperation = 'source-over';
          }
          // last, a ring opens round the monogram itself, its fire lighting the letters
          const rg = ringGeo(), rk = openOf(T_RING, ports.length * 0.1 + 0.1);
          if (rk > 0.01) { c.globalCompositeOperation = 'lighter'; c.fillStyle = rad(c, rg.x, rg.y, rg.r * 0.6 * rk, rg.r * rk, ['rgba(255,150,60,0)', `rgba(255,150,60,${0.12 * rk * f})`]); c.beginPath(); c.arc(rg.x, rg.y, rg.r * rk, 0, TAU); c.fill(); rim(c, rg.x, rg.y, rg.r * rk, Math.min(1, rk), K, 1); c.globalCompositeOperation = 'source-over'; }
          logo.style.filter = rk > 0.02 ? `drop-shadow(0 0 ${(10 * rk).toFixed(1)}px rgba(255,150,60,${(0.55 * Math.min(1, rk) * f).toFixed(2)}))` : '';
        } else logo.style.filter = '';
      },
      dispose() { logo.style.filter = ''; },
    };
  });

  /* =================================================================
     9b a sling-ring portal opening around the logo (no longer used by a film)
     ================================================================= */
  def('portal', A => {
    let t = 0, rot = 0, acc = 0; const sp = Sparks(A);
    return {
      update(dt) {
        t += dt; rot += dt * 3.6; const g = G(A), K = g.K, open = sm(0.3, 2.2, t) * this.fa, r = g.ch * 0.45 * open;
        acc += dt * 260 * open;
        while (acc >= 1) {
          acc--; const a = R(0, TAU), v = R(160, 420) * K;
          sp.add(g.cx + Math.cos(a) * r, g.cy + Math.sin(a) * r, -Math.sin(a) * v + Math.cos(a) * 40 * K, Math.cos(a) * v + Math.sin(a) * 40 * K, R(0.25, 0.75), pick(['#ffb03a', '#ffd36b', '#ff8a1a', '#fff2c8']), R(1.5, 3), 520, 1.3);
        }
        if (A.gpu && open > 0.02) { // the rim itself: fast tangential streaks that crackle round the ring, plus HDR glow
          this.arc = (this.arc || 0) + dt * 900 * open;
          while (this.arc >= 1) {
            this.arc--; const a = R(0, TAU), v = R(500, 1100) * K, rr = r * R(0.97, 1.03);
            A.gpu.emit('spark', { x: g.cx + Math.cos(a) * rr, y: g.cy + Math.sin(a) * rr, vx: -Math.sin(a) * v, vy: Math.cos(a) * v, drag: 3, life: R(0.08, 0.2), size: R(2, 4) * K, color: pick(['#ffb03a', '#ffd36b', '#fff2c8']), intensity: 3.5 * this.fa });
          }
          this.halo = (this.halo || 0) + dt * 50 * open;
          while (this.halo >= 1) { this.halo--; const a = R(0, TAU); A.gpu.emit('glow', { x: g.cx + Math.cos(a) * r, y: g.cy + Math.sin(a) * r, life: R(0.3, 0.6), size: g.ch * R(0.06, 0.12), color: '#ff9a3a', intensity: 0.9 * this.fa }); }
        }
        sp.update(dt);
      },
      draw() {
        const g = G(A), c = pen(A, 'lighter'), f = this.fa, K = g.K, open = sm(0.3, 2.2, t) * f;
        const r = g.ch * 0.45 * open, x = g.cx, y = g.cy;
        if (r < 2) return;
        c.fillStyle = rad(c, x, y, r * 0.8, r * 1.3, ['rgba(255,140,40,0)', `rgba(255,150,50,${0.3 * open})`, 'rgba(255,110,30,0)']);
        c.beginPath(); c.arc(x, y, r * 1.3, 0, TAU); c.fill();
        c.fillStyle = rad(c, x, y, 0, r, ['rgba(255,190,120,0)', [0.85, 'rgba(255,190,120,0)'], `rgba(255,190,120,${0.08 * open})`]); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
        for (const [n, dirn, rr, wmax] of A.gpu ? [[110, 1, 1, 3.5], [50, -1, 0.94, 2]] : [[170, 1, 1, 4], [90, -1, 0.94, 2.2]]) {
          for (let i = 0; i < n; i++) {
            const a = dirn * rot + (i / n) * TAU + R(-0.03, 0.03), len = R(0.04, 0.2), rad2 = r * rr * R(0.965, 1.035);
            c.globalAlpha = R(0.35, 1) * open; c.strokeStyle = pick(['#fff2c8', '#ffd36b', '#ffb03a', '#ff8a1a']);
            c.lineWidth = R(1.2, wmax) * K; c.beginPath(); c.arc(x, y, rad2, a, a + len); c.stroke();
          }
        }
        c.globalAlpha = 1; sp.draw(c, f);
      },
    };
  });

  /* =================================================================
     10  Everything Everywhere All at Once — the Everything Bagel
     ================================================================= */
  /* a black, everything-seasoned bagel: the crust and seeds turn (one rotating painted layer), the
     torus lighting stays put on top (crown highlight, occluded inner and outer edges) */
  function paintBagelCrust(c, x, y, R0, R1) {
    const rnd = rng(113), ring = c => { c.arc(x, y, R1, 0, TAU); c.moveTo(x + R0, y); c.arc(x, y, R0, 0, TAU, true); };
    fillP(c, ring, rad(c, x, y, R0, R1, ['#17120f', '#2e2622', '#3a302a', '#2a221e', '#120e0c']));
    within(c, ring, c => {
      speckle(c, rnd, x - R1, y - R1, R1 * 2, R1 * 2, 2200, ['rgba(0,0,0,0.35)', 'rgba(90,70,55,0.25)', 'rgba(60,45,35,0.3)'], 0.5, 2.2);
      c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1;
      for (let i = 0; i < 40; i++) { const a = rnd() * TAU, d = R0 + (0.2 + rnd() * 0.6) * (R1 - R0), l = (R1 - R0) * (0.05 + rnd() * 0.12); c.beginPath(); c.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); c.lineTo(x + Math.cos(a + l / d) * (d + (rnd() - 0.5) * l), y + Math.sin(a + l / d) * (d + (rnd() - 0.5) * l)); c.stroke(); } // crust cracks
    });
    const sz = (R1 - R0) * 0.045;
    for (let i = 0; i < 620; i++) { // sesame, poppy, onion flakes, salt
      const a = rnd() * TAU, d = R0 + (0.08 + 0.84 * Math.pow(rnd(), 0.8)) * (R1 - R0), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, k = rnd();
      c.save(); c.translate(px, py); c.rotate(rnd() * TAU);
      if (k < 0.45) { c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(sz * 0.2, sz * 0.25, sz * 1.1, sz * 0.55, 0, 0, TAU); c.fill(); c.fillStyle = lin(c, 0, -sz * 0.5, 0, sz * 0.5, ['#fff8e6', '#e8dcc0', '#b8a888']); c.beginPath(); c.ellipse(0, 0, sz, sz * 0.5, 0, 0, TAU); c.fill(); }
      else if (k < 0.8) { c.fillStyle = '#0a0a10'; c.beginPath(); c.arc(0, 0, sz * 0.32, 0, TAU); c.fill(); c.fillStyle = 'rgba(160,170,200,0.5)'; c.beginPath(); c.arc(-sz * 0.1, -sz * 0.1, sz * 0.1, 0, TAU); c.fill(); }
      else if (k < 0.93) { c.fillStyle = 'rgba(200,150,80,0.85)'; c.beginPath(); c.moveTo(-sz, 0); c.quadraticCurveTo(0, -sz * 0.9, sz * 1.1, sz * 0.1); c.quadraticCurveTo(0, -sz * 0.2, -sz, 0); c.fill(); }
      else { c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(-sz * 0.3, -sz * 0.3, sz * 0.6, sz * 0.6); }
      c.restore();
    }
  }
  function paintBagelLight(c, x, y, R0, R1) {
    const ring = c => { c.arc(x, y, R1, 0, TAU); c.moveTo(x + R0, y); c.arc(x, y, R0, 0, TAU, true); };
    sheen(c, ring, rad(c, x, y, R0, R1, ['rgba(0,0,0,0.8)', [0.22, 'rgba(0,0,0,0.25)'], [0.5, 'rgba(255,235,215,0.08)'], [0.78, 'rgba(0,0,0,0.25)'], 'rgba(0,0,0,0.85)']));
    sheen(c, ring, lin(c, x - R1, y - R1, x + R1, y + R1, ['rgba(255,236,215,0.22)', 'rgba(255,236,215,0)', [0.6, 'rgba(0,0,0,0.1)'], 'rgba(0,0,0,0.55)']));
    within(c, ring, c => { // the glossy crown catches the key light
      const rm = (R0 + R1) / 2; c.lineCap = 'round';
      for (const [w, a] of [[0.28, 0.08], [0.14, 0.12], [0.05, 0.22]]) { c.strokeStyle = `rgba(255,240,220,${a})`; c.lineWidth = (R1 - R0) * w; c.beginPath(); c.arc(x, y, rm - (R1 - R0) * 0.06, Math.PI * 1.02, Math.PI * 1.48); c.stroke(); }
      c.strokeStyle = 'rgba(190,160,255,0.18)'; c.lineWidth = (R1 - R0) * 0.06; c.beginPath(); c.arc(x, y, R0 + (R1 - R0) * 0.04, 0, TAU); c.stroke(); // the void's light on the inner lip
    });
  }
  function paintGoogly(c, x, y, r) {
    contact(c, x + r * 0.15, y + r * 0.25, r * 1.2, r * 1.1, 0.5);
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = rad(c, x, y, 0, r, ['#ffffff', '#f2f2f6', '#b8b8c4'], x - r * 0.3, y - r * 0.35); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = r * 0.06; c.stroke();
  }
  function paintGooglyDome(c, x, y, r) { spec(c, x - r * 0.35, y - r * 0.4, r * 0.35, r * 0.18, -0.6, 0.9); c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = r * 0.05; c.beginPath(); c.arc(x, y, r * 0.93, Math.PI * 0.15, Math.PI * 0.6); c.stroke(); }
  function paintRock(c, x, y, r) {
    const rnd = rng(127), pts = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * TAU, rr = r * (0.75 + rnd() * 0.3); return [x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85]; });
    const P = c => { pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); };
    fillP(c, P, rad(c, x, y, 0, r, ['#a8a49c', '#76726a', '#3e3c38'], x - r * 0.35, y - r * 0.4));
    within(c, P, c => { speckle(c, rnd, x - r, y - r, r * 2, r * 2, 60, ['rgba(0,0,0,0.3)', 'rgba(255,255,255,0.18)'], 0.4, 1.4); for (let i = 0; i < 4; i++) { c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = r * 0.04; c.beginPath(); c.moveTo(pts[i * 2][0], pts[i * 2][1]); c.lineTo(x + (rnd() - 0.5) * r * 0.4, y + (rnd() - 0.5) * r * 0.4); c.stroke(); } });
    inner(c, P, 'rgba(0,0,0,0.6)', r * 0.25, -r * 0.08, -r * 0.1);
  }
  def('bagel', A => {
    let t = 0, verse = 0, next = R(4, 6); const art = Art(A);
    const things = Array.from({ length: 5 }, (_, i) => ({ a: (i / 5) * TAU, d: R(1.05, 1.25), sp: R(0.15, 0.3), k: i % 2 ? 'googly' : 'rock', rot: R(0, TAU), vr: R(-1, 1), jig: R(0, TAU) }));
    return {
      update(dt) {
        t += dt; verse = Math.max(0, verse - dt * 3);
        if (!this.ending && (next -= dt) <= 0) { verse = 1; next = R(4.5, 7); }
        for (const th of things) { th.a += th.sp * dt; th.rot += th.vr * dt; th.jig += dt * 7; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, x = g.cx, y = g.cy, R1 = g.ch * 0.5, R0 = g.ch * 0.31, rot = t * 0.12, B = R1 * 2.04;
        const crust = art('crust', B, B, c => paintBagelCrust(c, B / 2, B / 2, R0, R1)), light = art('light', B, B, c => paintBagelLight(c, B / 2, B / 2, R0, R1));
        const ring = (ox, oy) => { c.beginPath(); c.arc(x + ox, y + oy, R1, 0, TAU); c.arc(x + ox, y + oy, R0, 0, TAU, true); };
        if (verse > 0) { // chromatic split as it jumps verses
          c.globalCompositeOperation = 'lighter';
          ring(-10 * K * verse, 0); c.fillStyle = `rgba(255,40,90,${0.35 * verse * f})`; c.fill();
          ring(10 * K * verse, 0); c.fillStyle = `rgba(40,210,255,${0.35 * verse * f})`; c.fill();
          c.globalCompositeOperation = 'source-over';
        }
        put(c, crust, x, y, B, B, rot, 1, 1, f);
        c.globalAlpha = f; c.drawImage(light, x - B / 2, y - B / 2, B, B);
        // the void in the middle and its glowing event horizon
        c.fillStyle = `rgba(0,0,0,${0.92 * f})`; c.beginPath(); c.arc(x, y, R0 * 0.985, 0, TAU); c.fill();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = `rgba(220,190,255,${0.75 * f})`; c.lineWidth = 2.2 * K; c.beginPath(); c.arc(x, y, R0, 0, TAU); c.stroke();
        for (let i = 0; i < 3; i++) { // accretion swirl
          const a = -t * (1.5 + i * 0.4) + i * 2.1;
          c.strokeStyle = `rgba(${['255,110,213', '123,220,255', '255,227,107'][i]},${0.35 * f})`; c.lineWidth = 2 * K;
          c.beginPath(); c.arc(x, y, R0 * (0.96 - i * 0.025), a, a + 1.4); c.stroke();
        }
        c.globalCompositeOperation = 'source-over';
        const er = g.ch * 0.03, eye = art('eye', er * 2.6, er * 2.6, c => paintGoogly(c, er * 1.3, er * 1.3, er)), dome = art('dome', er * 2.6, er * 2.6, c => paintGooglyDome(c, er * 1.3, er * 1.3, er)), rock = art('rock', er * 2.6, er * 2.6, c => paintRock(c, er * 1.3, er * 1.3, er));
        for (const th of things) {
          const d = R1 * th.d, tx = x + Math.cos(th.a) * d, ty = y + Math.sin(th.a) * d * 0.92;
          if (th.k === 'rock') { put(c, rock, tx, ty, er * 2.6, er * 2.6, th.rot, 1, 1, f); continue; }
          put(c, eye, tx, ty, er * 2.6, er * 2.6, 0, 1, 1, f);
          const px = tx + Math.sin(th.jig) * er * 0.12, py = ty + er * 0.38 + Math.abs(Math.cos(th.jig)) * er * 0.05; // the pupil rattles at the bottom
          c.fillStyle = `rgba(10,10,12,${f})`; c.beginPath(); c.arc(px, py, er * 0.5, 0, TAU); c.fill();
          put(c, dome, tx, ty, er * 2.6, er * 2.6, 0, 1, 1, f);
        }
      },
    };
  });

  /* ---------- the Everything Bagel scene (after the film's still): a dark slate bagel hangs in a backlit storm, white light
     blazing through its small hole behind the monogram, black flakes in orbit, and shards of other universes flickering open ---------- */
  // the universes glimpsed through the shards (each painted once into a square)
  const VERSES = [
    s => { // hot-dog-fingers: a soft pastel room, a hand of floppy hot dogs at the piano
      const c = s.c, S = s.S, rnd = rng(611);
      c.fillStyle = lin(c, 0, 0, 0, S, ['#ffd6e0', '#ffb8c8', '#f49ab0']); c.fillRect(0, 0, S, S);
      glow(c, S * 0.3, S * 0.2, S * 0.6, '#fff4e0', 0.5);
      c.fillStyle = '#1a1418'; c.fillRect(0, S * 0.74, S, S * 0.26); // the piano
      for (let i = 0; i < 14; i++) { c.fillStyle = '#fbf6ee'; c.fillRect(i * S / 14 + 1, S * 0.74, S / 14 - 2, S * 0.2); if (i % 7 !== 2 && i % 7 !== 6) { c.fillStyle = '#100c10'; c.fillRect((i + 0.68) * S / 14, S * 0.74, S / 28, S * 0.12); } }
      const px = S * 0.5, py = S * 0.4; // the palm, fingers drooping down onto the keys
      c.fillStyle = lin(c, px - S * 0.2, 0, px + S * 0.2, 0, ['#e8b090', '#f4c8a8', '#d89a78']); c.beginPath(); c.ellipse(px, py, S * 0.17, S * 0.13, 0, 0, TAU); c.fill();
      for (let i = 0; i < 4; i++) {
        const x0 = px - S * 0.13 + i * S * 0.088, sw = (i - 1.5) * S * 0.03;
        c.lineCap = 'round'; c.strokeStyle = '#8a3a1a'; c.lineWidth = S * 0.075; c.beginPath(); c.moveTo(x0, py + S * 0.06); c.quadraticCurveTo(x0 + sw, py + S * 0.2, x0 + sw * 1.6, py + S * 0.36); c.stroke();
        c.strokeStyle = '#c4582a'; c.lineWidth = S * 0.06; c.stroke();
        c.strokeStyle = 'rgba(255,200,150,0.55)'; c.lineWidth = S * 0.014; c.beginPath(); c.moveTo(x0 - S * 0.015, py + S * 0.08); c.quadraticCurveTo(x0 + sw - S * 0.015, py + S * 0.2, x0 + sw * 1.6 - S * 0.015, py + S * 0.33); c.stroke();
      }
      speckle(c, rnd, 0, 0, S, S * 0.7, 30, ['rgba(255,255,255,0.35)'], 0.6, 1.6);
    },
    s => { // the rock universe: a quiet canyon rim under a huge sky, two rocks side by side
      const c = s.c, S = s.S, rnd = rng(613), hz = S * 0.6;
      c.fillStyle = lin(c, 0, 0, 0, hz, ['#5a9ad8', '#9cc8ec', '#e8e0c8']); c.fillRect(0, 0, S, hz);
      c.fillStyle = '#b07850'; c.beginPath(); c.moveTo(0, hz); for (let x = 0; x <= S; x += S / 12) c.lineTo(x, hz - S * (0.02 + rnd() * 0.06)); c.lineTo(S, hz + 2); c.lineTo(0, hz + 2); c.fill();
      c.fillStyle = lin(c, 0, hz, 0, S, ['#9a6440', '#6a3e24', '#3a2214']); c.beginPath(); c.moveTo(0, S * 0.7); c.quadraticCurveTo(S * 0.5, S * 0.64, S, S * 0.72); c.lineTo(S, S); c.lineTo(0, S); c.fill();
      c.fillStyle = 'rgba(160,100,60,0.6)'; c.fillRect(0, hz, S, S * 0.1);
      for (const [x, r] of [[0.38, 0.1], [0.62, 0.085]]) { const rx = S * x, rr = S * r, ry = S * 0.68 - rr * 0.6; paintRock(c, rx, ry, rr); for (const d of [-1, 1]) { const ex = rx + d * rr * 0.3, ey = ry - rr * 0.2, er = rr * 0.22; c.fillStyle = '#fff'; c.beginPath(); c.arc(ex, ey, er, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(ex + d * er * 0.2, ey + er * 0.35, er * 0.5, 0, TAU); c.fill(); } }
    },
    s => { // the movie star: night premiere, red carpet, flashbulbs and neon
      const c = s.c, S = s.S, rnd = rng(617);
      c.fillStyle = lin(c, 0, 0, 0, S, ['#0a0612', '#1a0c24', '#2a0a18']); c.fillRect(0, 0, S, S);
      for (let i = 0; i < 26; i++) glow(c, rnd() * S, rnd() * S * 0.55, S * (0.04 + rnd() * 0.08), pick(['#ff4fd2', '#4fe3ff', '#ffd24f', '#ff6a4f']), 0.5);
      c.fillStyle = lin(c, 0, S * 0.55, 0, S, ['#7a0a14', '#c81a28', '#e02a34']); c.beginPath(); c.moveTo(S * 0.44, S * 0.55); c.lineTo(S * 0.56, S * 0.55); c.lineTo(S * 0.95, S); c.lineTo(S * 0.05, S); c.fill();
      c.fillStyle = '#05030a'; for (const sd of [-1, 1]) for (let i = 0; i < 6; i++) { const x = S * 0.5 + sd * S * (0.2 + i * 0.07), h = S * (0.16 + rnd() * 0.06); c.fillRect(x - S * 0.02, S * 0.92 - h, S * 0.04, h); c.beginPath(); c.arc(x, S * 0.92 - h - S * 0.02, S * 0.022, 0, TAU); c.fill(); }
      for (let i = 0; i < 7; i++) star4(c, S * (0.1 + rnd() * 0.8), S * (0.5 + rnd() * 0.25), S * 0.06, 0.9);
      c.fillStyle = '#f4e0c0'; c.beginPath(); c.moveTo(S * 0.5, S * 0.58); c.lineTo(S * 0.47, S * 0.86); c.lineTo(S * 0.53, S * 0.86); c.fill(); c.beginPath(); c.arc(S * 0.5, S * 0.56, S * 0.022, 0, TAU); c.fill(); // her, in a gown
    },
    s => { // the laundromat: a row of front-loaders under flickering tubes
      const c = s.c, S = s.S;
      c.fillStyle = lin(c, 0, 0, 0, S, ['#e8f0d8', '#c8d8b8', '#90a888']); c.fillRect(0, 0, S, S);
      for (let i = 0; i < 3; i++) { c.fillStyle = '#ffffff'; c.fillRect(S * (0.1 + i * 0.3), S * 0.06, S * 0.22, S * 0.03); glow(c, S * (0.21 + i * 0.3), S * 0.08, S * 0.2, '#f4ffe8', 0.4); }
      c.fillStyle = '#d8d8d0'; c.fillRect(0, S * 0.42, S, S * 0.42); c.fillStyle = '#5a6a5a'; c.fillRect(0, S * 0.84, S, S * 0.16);
      for (let i = 0; i < 4; i++) { const x = S * (0.13 + i * 0.25), y = S * 0.63; c.fillStyle = '#b8b8b0'; c.beginPath(); c.arc(x, y, S * 0.1, 0, TAU); c.fill(); c.fillStyle = lin(c, x - S * 0.08, y - S * 0.08, x + S * 0.08, y + S * 0.08, ['#4a7a9a', '#1a3a5a']); c.beginPath(); c.arc(x, y, S * 0.078, 0, TAU); c.fill(); spec(c, x - S * 0.03, y - S * 0.035, S * 0.03, S * 0.015, -0.6, 0.7); c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = S * 0.006; c.beginPath(); c.moveTo(x - S * 0.12, S * 0.45); c.lineTo(x - S * 0.12, S * 0.83); c.stroke(); }
    },
    s => { // the IRS: beige cubicle, fluorescent glare, towers of receipts
      const c = s.c, S = s.S, rnd = rng(619);
      c.fillStyle = lin(c, 0, 0, 0, S, ['#d8ccae', '#bca880', '#8a7652']); c.fillRect(0, 0, S, S);
      c.fillStyle = 'rgba(255,255,240,0.6)'; c.fillRect(S * 0.15, S * 0.04, S * 0.7, S * 0.04);
      c.fillStyle = '#6a5a40'; c.fillRect(0, S * 0.7, S, S * 0.3);
      for (let k = 0; k < 4; k++) { const x = S * (0.12 + k * 0.22), h = S * (0.2 + rnd() * 0.3); for (let j = 0; j < h / (S * 0.012); j++) { c.fillStyle = j % 2 ? '#fbf8ee' : '#e8e2d0'; c.fillRect(x + (rnd() - 0.5) * S * 0.015, S * 0.7 - j * S * 0.012, S * 0.16, S * 0.012); } }
    },
  ];
  // a jagged shard of broken glass, as points around (0,0) for a size r
  const shardPts = (rnd, r) => { const n = 5 + ((rnd() * 3) | 0), a0 = rnd() * TAU; return Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * TAU + (rnd() - 0.5) * 0.6, d = r * (0.55 + rnd() * 0.5); return [Math.cos(a) * d, Math.sin(a) * d]; }); };
  // the storm the bagel hangs in: bright, backlit cloud banks wound into a slow vortex round it (painted square, turned as one)
  function paintVortex(c, S, R1) {
    const rnd = rng(641), x = S / 2, y = S / 2;
    c.fillStyle = rad(c, x, y, R1 * 0.9, S * 0.55, ['#5a6878', [0.2, '#2c3644'], [0.5, '#161c26'], '#0a0d14']); c.fillRect(0, 0, S, S);
    for (let i = 0; i < 110; i++) { // cloud banks: a dark underside, then the lit body, stretched along the swirl
      const d = R1 * (0.95 + Math.pow(rnd(), 0.7) * 2.6), a = rnd() * TAU, r = R1 * (0.12 + rnd() * 0.32) * (0.6 + d / (R1 * 3)), lit = clamp(1.25 - d / (R1 * 2.6), 0.15, 1);
      c.save(); c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d); c.rotate(a + Math.PI / 2 + 0.35); c.scale(2.3, 0.75);
      c.fillStyle = rad(c, r * 0.15, r * 0.35, 0, r, [`rgba(60,72,90,${0.28 * (1.1 - lit)})`, 'rgba(60,72,90,0)']); c.beginPath(); c.arc(r * 0.15, r * 0.35, r, 0, TAU); c.fill();
      const l = Math.round(90 + 90 * lit), b = Math.round(110 + 90 * lit);
      c.fillStyle = rad(c, 0, 0, 0, r, [`rgba(${l},${l + 4},${b},${0.1 + 0.16 * lit})`, [0.55, `rgba(${l},${l + 4},${b},${0.06 * lit + 0.02})`], `rgba(${l},${l},${b},0)`]); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
      c.restore();
    }
    c.fillStyle = rad(c, x, y, R1 * 0.95, R1 * 1.5, ['rgba(225,238,255,0.4)', 'rgba(200,220,255,0)']); c.fillRect(0, 0, S, S); // the backlight blazing round its rim
  }
  // the bagel itself, face on: dark slate crust crowded with seeds (this layer turns)…
  function paintSlateCrust(c, x, y, R1, R0) {
    const rnd = rng(653), disc = c => { c.arc(x, y, R1, 0, TAU); c.moveTo(x + R0, y); c.arc(x, y, R0, 0, TAU, true); };
    fillP(c, disc, rad(c, x, y, R0, R1, ['#5e7276', '#4a5c62', '#38484e', '#263238']));
    within(c, disc, c => {
      speckle(c, rnd, x - R1, y - R1, R1 * 2, R1 * 2, 5200, ['rgba(0,0,0,0.35)', 'rgba(150,175,185,0.12)', 'rgba(20,28,34,0.5)'], 0.4, 1.8); // the bready grain
      for (let i = 0; i < 900; i++) { // seeds and flakes pressed into the crust, a few catching the light
        const a = rnd() * TAU, d = R0 + Math.sqrt(rnd()) * (R1 - R0), sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d, s = R1 * (0.006 + rnd() * 0.016), k = rnd();
        c.save(); c.translate(sx, sy); c.rotate(rnd() * TAU);
        c.fillStyle = k < 0.88 ? '#101418' : k < 0.97 ? 'rgba(122,140,146,0.7)' : 'rgba(220,232,240,0.55)'; c.beginPath(); c.ellipse(0, 0, s, s * (0.4 + rnd() * 0.4), 0, 0, TAU); c.fill();
        if (k < 0.88) { c.fillStyle = 'rgba(160,190,205,0.18)'; c.beginPath(); c.ellipse(-s * 0.2, -s * 0.15, s * 0.6, s * 0.18, 0, 0, TAU); c.fill(); }
        c.restore();
      }
    });
    for (let i = 0; i < 260; i++) { // a ragged edge: crumbs standing proud of the rim
      const a = rnd() * TAU, d = R1 * (0.985 + rnd() * 0.03), s = R1 * (0.006 + rnd() * 0.014);
      c.fillStyle = rnd() < 0.8 ? '#0c1216' : '#3a4a52'; c.beginPath(); c.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, s, s * 0.6, rnd() * TAU, 0, TAU); c.fill();
    }
  }
  // …and its lighting, which stays put: rounded like a torus seen face on, backlit at the rim, lit from the hole
  function paintSlateLight(c, x, y, R1, R0) {
    const disc = c => { c.arc(x, y, R1, 0, TAU); c.moveTo(x + R0, y); c.arc(x, y, R0, 0, TAU, true); };
    sheen(c, disc, rad(c, x, y, R0, R1, ['rgba(200,225,255,0.1)', [0.08, 'rgba(160,190,220,0.04)'], [0.2, 'rgba(0,0,0,0)'], [0.72, 'rgba(0,0,0,0.1)'], 'rgba(0,0,0,0.45)']));
    sheen(c, disc, lin(c, x - R1, y - R1, x + R1, y + R1, ['rgba(220,235,255,0.16)', 'rgba(220,235,255,0)', [0.65, 'rgba(0,0,0,0.05)'], 'rgba(0,0,0,0.3)']));
    inner(c, disc, 'rgba(230,240,255,0.55)', R1 * 0.03, R1 * 0.006, R1 * 0.008); // the rim catching the sky behind it
    c.save(); c.lineCap = 'round';
    for (const [w, a] of [[R1 * 0.05, 0.08], [R1 * 0.015, 0.25], [R1 * 0.004, 0.6]]) { c.strokeStyle = `rgba(240,246,255,${a})`; c.lineWidth = w; c.beginPath(); c.arc(x, y, R1 * 0.995, -Math.PI * 0.95, -Math.PI * 0.05); c.stroke(); }
    c.restore();
  }
  def('everythingBagel', (A, o) => {
    const art = Art(A), logo = document.querySelector('.logo');
    let t = 0, rot = 0, cloudRot = 0, nextShard = 0.6;
    const shards = [], flakes = [];
    const hub = () => { const r = logo.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.5 }; };
    const size = g => ({ R1: g.ch * 0.4, R0: g.ch * 0.035 });
    const textBoxes = () => ['.studio', '.caption'].map(q => document.querySelector(q)?.getBoundingClientRect()).filter(r => r && r.width);
    function flake(g, any) { // a black flake in orbit: most crowd a band just outside the rim, a few far out in the storm
      const { R1 } = size(g), far = Math.random() < 0.15, d = far ? R1 * R(1.4, 2.6) : R1 * (1.02 + Math.pow(Math.random(), 2) * 0.4);
      return { a: R(0, TAU), d, va: R(0.05, 0.12) * (R1 / d), dd: R(-4, 4), s: g.ch * R(0.003, far ? 0.012 : 0.008), e: R(0.35, 0.8), rot: R(0, TAU), vr: R(-1.5, 1.5), front: !far && Math.random() < 0.25, age: any ? 1 : 0 };
    }
    function spawnShard(g) {
      const h = hub(), { R1 } = size(g), tb = textBoxes();
      for (let tries = 0; tries < 40; tries++) {
        const r = g.ch * R(0.1, 0.17), x = R(r, g.W - r), y = R(g.top + r * 0.8, g.bot - r * 0.8);
        if (Math.hypot(x - h.x, y - h.y) < R1 * 1.08 + r * 0.6 || shards.some(s => Math.hypot(s.x - x, s.y - y) < (s.r + r) * 1.05)) continue; // clear of the bagel and each other
        if (tb.some(b => x + r > b.left - 20 && x - r < b.right + 20 && y + r > b.top - 10 && y - r < b.bottom + 10)) continue; // and of the text
        const seed = (Math.random() * 1e6) | 0, rnd = rng(seed);
        shards.push({ x, y, r, pts: shardPts(rnd, r), v: pick(VERSES.map((_, i) => i).filter(i => !shards.some(s => s.v === i))), life: R(1.6, 3), age: 0, rot: R(-0.3, 0.3), dx: R(-6, 6), dy: R(-4, 4), seed });
        return;
      }
    }
    return {
      update(dt) {
        t += dt; rot += dt * 0.05; cloudRot += dt * 0.012; const g = G(A);
        if (!flakes.length) for (let i = 0; i < 340; i++) flakes.push(flake(g, true));
        const { R1 } = size(g); for (const k of flakes) { k.a += k.va * dt; k.rot += k.vr * dt; k.d += k.dd * dt * g.K; k.age += dt; if ((k.d < R1 * 1.01 && k.dd < 0) || (k.d > R1 * 2.8 && k.dd > 0)) k.dd = -k.dd; }
        if (!this.ending && this.fa > 0.5 && (nextShard -= dt) <= 0 && shards.length < 5) { spawnShard(g); nextShard = R(0.5, 1.1); }
        for (let i = shards.length; i--;) { const s = shards[i]; s.age += dt; if (s.age > s.life) shards.splice(i, 1); }
        if (A.gpu && this.fa > 0.3) { const h = hub(); for (let n = every(this, 'gl', 6, dt); n-- > 0;) A.gpu.emit('glow', { x: h.x + R(-3, 3), y: h.y + R(-3, 3), life: R(0.4, 0.9), size: g.ch * R(0.03, 0.05), color: '#eaf4ff', intensity: 0.3 * this.fa }); } // the hole's light, breathing
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, h = hub(), { R0, R1 } = size(g), B = R1 * 2.08;
        // the storm, turning very slowly round the bagel
        const S = Math.ceil(Math.hypot(g.W, g.H) * 1.05), sky = art('vortex', S / 2, S / 2, (c, w) => paintVortex(c, w, R1 / 2));
        put(c, sky, h.x, h.y, S, S, cloudRot, 1, 1, f);
        c.fillStyle = rad(c, h.x, h.y, R1 * 1.3, Math.hypot(g.W, g.H) * 0.62, ['rgba(20,26,36,0)', `rgba(20,26,36,${0.5 * f})`]); c.fillRect(0, 0, g.W, g.H); // darker toward the frame
        // dusk under the studio line and the caption, so the bright storm never washes out the text
        for (const r of textBoxes()) { const x = r.left + r.width / 2, y = r.top + r.height / 2, rx = r.width * 0.8 + g.ch * 0.1, ry = r.height + g.ch * 0.05; c.save(); c.translate(x, y); c.scale(1, ry / rx); c.fillStyle = rad(c, 0, 0, 0, rx, [`rgba(14,18,26,${0.7 * f})`, [0.55, `rgba(14,18,26,${0.45 * f})`], 'rgba(14,18,26,0)']); c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill(); c.restore(); }
        // shards of other universes, cut in and out like bad reception
        for (const s of shards) {
          const u = s.age / s.life, on = u < 0.08 || u > 0.9 ? (((s.age * 40) | 0) % 2) : 1;
          if (!on) continue;
          const split = u < 0.12 || u > 0.86 ? 6 * K : 0, VS = 256, img = art(`verse${s.v}`, VS, VS, (c, w) => VERSES[s.v]({ c, S: w }));
          const P = c => { s.pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); };
          c.save(); c.translate(s.x + s.dx * u, s.y + s.dy * u); c.rotate(s.rot);
          c.save(); c.shadowColor = 'rgba(20,30,45,0.5)'; c.shadowBlur = 14 * K; c.beginPath(); P(c); c.fillStyle = '#000'; c.globalAlpha = 0.5 * f; c.fill(); c.restore();
          if (split) { for (const [dx, col] of [[-split, 'rgba(255,40,90,0.5)'], [split, 'rgba(40,210,255,0.5)']]) { c.save(); c.translate(dx, 0); c.beginPath(); P(c); c.fillStyle = col; c.globalAlpha = f; c.fill(); c.restore(); } }
          c.save(); c.beginPath(); P(c); c.clip(); c.globalAlpha = f; c.drawImage(img, -s.r, -s.r, s.r * 2, s.r * 2);
          c.fillStyle = lin(c, -s.r, -s.r, s.r, s.r, ['rgba(255,255,255,0.25)', 'rgba(255,255,255,0)', [0.6, 'rgba(0,0,0,0)'], 'rgba(0,0,0,0.3)']); c.fillRect(-s.r, -s.r, s.r * 2, s.r * 2); c.restore();
          c.globalAlpha = f; c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 1.4 * K; c.beginPath(); P(c); c.stroke();
          c.restore();
        }
        const flakeAt = k => { const x = h.x + Math.cos(k.a) * k.d, y = h.y + Math.sin(k.a) * k.d * 0.96; c.save(); c.translate(x, y); c.rotate(k.rot); c.globalAlpha = f * Math.min(1, k.age); c.beginPath(); c.ellipse(0, 0, k.s, k.s * k.e, 0, 0, TAU); c.fill(); c.restore(); };
        c.fillStyle = '#0c1014'; for (const k of flakes) if (!k.front) flakeAt(k);
        // the bagel: crust turning, lighting fixed
        const crust = art('slate', B, B, c => paintSlateCrust(c, B / 2, B / 2, R1, R0)), light = art('slateL', B, B, c => paintSlateLight(c, B / 2, B / 2, R1, R0));
        put(c, crust, h.x, h.y, B, B, rot, 1, 1, f);
        c.globalAlpha = f; c.drawImage(light, h.x - B / 2, h.y - B / 2, B, B); c.globalAlpha = 1;
        // the small hole, blazing: a white core, a bloom spilling over the crust, thin flare rays
        // the middle of the crust in shadow, so the gold letters read against it
        c.fillStyle = rad(c, h.x, h.y, 0, R1 * 0.62, [`rgba(6,9,12,${0.62 * f})`, [0.6, `rgba(6,9,12,${0.4 * f})`], 'rgba(6,9,12,0)']); c.beginPath(); c.arc(h.x, h.y, R1 * 0.62, 0, TAU); c.fill();
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = rad(c, h.x, h.y, 0, R0 * 2.4, [`rgba(255,255,255,${0.6 * f})`, [0.25, `rgba(240,248,255,${0.35 * f})`], [0.55, `rgba(200,225,255,${0.08 * f})`], 'rgba(180,210,255,0)']); c.beginPath(); c.arc(h.x, h.y, R0 * 2.4, 0, TAU); c.fill();
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU + t * 0.04 + Math.sin(i * 7.3) * 0.15, L = R0 * (1.8 + 1.4 * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 2.1))) * (i % 2 ? 0.7 : 1.1);
          c.strokeStyle = lin(c, h.x, h.y, h.x + Math.cos(a) * L, h.y + Math.sin(a) * L, [`rgba(255,255,255,${0.18 * f})`, 'rgba(220,235,255,0)']); c.lineWidth = (i % 2 ? 1 : 1.6) * K;
          c.beginPath(); c.moveTo(h.x, h.y); c.lineTo(h.x + Math.cos(a) * L, h.y + Math.sin(a) * L); c.stroke();
        }
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#0a0e12'; for (const k of flakes) if (k.front) flakeAt(k);
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- the logo gimmick: a googly eye slaps onto the monogram, which verse-jumps — copies of the letters
     in other universes' styles burst out from it, jitter, and snap back; the eye pops off. Drawn in the .props SVG. ---------- */
  def('verseJump', (A, o) => {
    const NS = 'http://www.w3.org/2000/svg', host = document.querySelector('.props'), logo = document.querySelector('.logo');
    const el = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent?.appendChild(e); return e; };
    const root = el('g', { class: 'fx-verse' }, host);
    const ds = ['mN', 'mTs', 'mTb'].map(id => document.getElementById(id).getAttribute('d'));
    const C = [615, 540];
    // the other selves: flat pink, cyan outline, dashed yellow, rock grey, a white sketch
    const STY = [{ fill: '#ff6ad5' }, { fill: 'none', stroke: '#7bdcff', 'stroke-width': 10 }, { fill: 'none', stroke: '#ffe36b', 'stroke-width': 9, 'stroke-dasharray': '18 14' }, { fill: '#8a857c' }, { fill: 'none', stroke: '#ffffff', 'stroke-width': 5 }, { fill: '#7b5cff' }];
    const copies = STY.map(st => { const g = el('g', { opacity: 0 }, root); ds.forEach(d => el('path', { d, ...st }, g)); return g; });
    const eye = el('g', { opacity: 0 }, root);
    el('circle', { cx: 0, cy: 0, r: 115, fill: '#f6f6f8', stroke: '#2a2a30', 'stroke-width': 7 }, eye);
    const pupil = el('circle', { cx: 0, cy: 42, r: 56, fill: '#0c0c10' }, eye);
    el('ellipse', { cx: -40, cy: -46, rx: 36, ry: 18, fill: '#fff', opacity: 0.9, transform: 'rotate(-35 -24 -28)' }, eye);
    const EYE = [705, 497];
    const toScreen = ([x, y]) => { const r = logo.getBoundingClientRect(); return [r.left + (x + 30) / 1290 * r.width, r.top + (y + 30) / 1150 * r.height]; };
    // timeline (s): eye drops in 0–0.35, wobbles; the split 1.0–1.35, holds jittering to 2.6, snaps back by 2.8; eye pops off 2.8–3.6
    const T_SLAP = 0.35, T_OUT = 1.0, T_HOLD = 1.35, T_BACK = 2.6, T_SNAP = 2.8, T_END = 3.7;
    let t = 0, next = o.first ?? R(4.3, 5), cast = -1, dirs = [], jig = 0, slapped = false, snapped = false;
    if (import.meta.env?.DEV) window.__verse = () => { next = t; };
    function reset() { for (const g of copies) g.setAttribute('opacity', 0); eye.setAttribute('opacity', 0); logo.style.filter = ''; }
    return {
      update(dt) {
        t += dt; jig += dt;
        if (cast >= 0) { cast += dt; if (cast > T_END) { cast = -1; reset(); next = t + R(8, 13); } }
        else if (!this.ending && this.fa > 0.95 && t >= next) {
          cast = 0; slapped = snapped = false;
          const a0 = R(0, TAU); dirs = copies.map((_, i) => { const a = a0 + (i / copies.length) * TAU + R(-0.2, 0.2); return { x: Math.cos(a) * R(240, 380), y: Math.sin(a) * R(170, 270), r: R(-14, 14), s: R(0.86, 1.1) }; });
        }
        if (cast < 0) return;
        if (!slapped && cast >= T_SLAP) { slapped = true; const [x, y] = toScreen(EYE); A.burst(x, y, { c: ['#ffffff', '#ff6ad5', '#7bdcff'], n: [10, 16], speed: [120, 320], g: 300, drag: 2, life: [0.3, 0.6], size: [2, 4] }); }
        if (!snapped && cast >= T_SNAP) { snapped = true; const [x, y] = toScreen([705, 497]); A.burst(x, y, { c: ['#ffffff', '#ffe36b', '#ff6ad5', '#7bdcff'], n: [30, 44], speed: [200, 600], g: 80, drag: 2.2, life: [0.4, 1], size: [3, 7] }); }
      },
      draw() {
        if (cast < 0) return;
        const ct = cast, f = this.fa;
        // the eye: drops from above with a squash, its pupil rattling; pops off and falls away at the snap
        let ex = EYE[0], ey = EYE[1], es = 1, sy = 1, eo = 1, er = 0;
        if (ct < T_SLAP) { const u = ct / T_SLAP; ey = EYE[1] - 700 * (1 - u * u); es = 1.6 - 0.6 * u; }
        else if (ct < T_SLAP + 0.25) { const u = (ct - T_SLAP) / 0.25; sy = 1 - 0.3 * Math.sin(u * Math.PI); es = 1 + 0.15 * Math.sin(u * Math.PI); }
        if (ct > T_SNAP) { const u = (ct - T_SNAP) / (T_END - T_SNAP); ex += 260 * u; ey += -320 * u + 900 * u * u; er = 400 * u; eo = 1 - u; }
        eye.setAttribute('opacity', (eo * f).toFixed(3));
        eye.setAttribute('transform', `translate(${ex.toFixed(1)} ${ey.toFixed(1)}) rotate(${er.toFixed(1)}) scale(${es.toFixed(3)} ${(es * sy).toFixed(3)})`);
        const pj = ct * 22; pupil.setAttribute('cx', (Math.sin(pj) * 15).toFixed(1)); pupil.setAttribute('cy', (42 + Math.abs(Math.cos(pj * 1.3)) * 10).toFixed(1));
        // the other selves
        const out = ct < T_OUT ? 0 : ct < T_HOLD ? 1 - Math.pow(1 - (ct - T_OUT) / (T_HOLD - T_OUT), 3) : ct < T_BACK ? 1 : ct < T_SNAP ? 1 - Math.pow((ct - T_BACK) / (T_SNAP - T_BACK), 2) : 0;
        copies.forEach((g, i) => {
          const d = dirs[i], jx = out > 0.9 ? (((jig * 24 + i * 7) | 0) % 3 - 1) * 8 : 0, jy = out > 0.9 ? (((jig * 19 + i * 5) | 0) % 3 - 1) * 6 : 0;
          const x = d.x * out + jx, y = d.y * out + jy, s = 1 + (d.s - 1) * out;
          g.setAttribute('opacity', (out > 0.01 ? Math.min(1, out * 1.6) * 0.85 * f : 0).toFixed(3));
          g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(d.r * out).toFixed(1)} ${C[0]} ${C[1]}) translate(${C[0]} ${C[1]}) scale(${s.toFixed(3)}) translate(${-C[0]} ${-C[1]})`);
        });
        // the real letters fringe red/cyan while they're split, flash white on the snap
        const flash = ct > T_SNAP ? Math.max(0, 1 - (ct - T_SNAP) / 0.4) : 0;
        logo.style.filter = out > 0.05 ? `drop-shadow(${(5 * out).toFixed(1)}px 0 0 rgba(255,40,90,0.8)) drop-shadow(${(-5 * out).toFixed(1)}px 0 0 rgba(40,210,255,0.8))` : flash > 0 ? `brightness(${(1 + flash * 1.2).toFixed(2)}) drop-shadow(0 0 ${(14 * flash).toFixed(1)}px rgba(255,255,255,0.9))` : '';
      },
      dispose() { reset(); root.remove(); },
    };
  });

  /* ---------- Barbieland at nine in the morning: a clear bright sky with the sun high on the left, cumulus on the horizon,
     hazy hills, a pink street of Dreamhouses lit by real sunlight (soft shadows falling to the right, glossy plastic, glass
     railings), Barbie's own on the right with a pool full of caustics in front, palms swaying, dust in the light ---------- */
  const BL = { hz: 0.66, ground: 0.8, sun: [0.13, 0.07] }; // horizon, front of the street, the sun (fractions of width, picture height)
  function cumulus(c, rnd, x, y, w, h, shade = 1) { // a volumetric cloud: shadowed puffs, then sunlit ones offset toward the sun
    const puffs = Array.from({ length: 16 }, () => { const u = rnd(); return [x + (u - 0.5) * w, y - Math.sin(u * Math.PI) * h * (0.35 + rnd() * 0.45), h * (0.22 + rnd() * 0.24)]; });
    for (const [px, py, r] of puffs) { c.fillStyle = rad(c, px, py, 0, r, [`rgba(${170 - 20 * shade},${190 - 15 * shade},${215 - 5 * shade},0.85)`, [0.7, 'rgba(180,200,225,0.55)'], 'rgba(190,210,235,0)']); c.beginPath(); c.arc(px, py, r, 0, TAU); c.fill(); }
    for (const [px, py, r] of puffs) { const lx = px - r * 0.22, ly = py - r * 0.28; c.fillStyle = rad(c, lx, ly, 0, r * 0.85, ['rgba(255,255,255,0.95)', [0.55, 'rgba(250,252,255,0.7)'], 'rgba(240,246,255,0)']); c.beginPath(); c.arc(lx, ly, r * 0.85, 0, TAU); c.fill(); }
    c.fillStyle = lin(c, 0, y - h * 0.1, 0, y + h * 0.15, ['rgba(160,180,210,0)', 'rgba(150,172,205,0.45)']); c.beginPath(); c.ellipse(x, y, w * 0.48, h * 0.16, 0, 0, TAU); c.fill(); // flat grey base
  }
  function paintBarbieSky(c, g) {
    const rnd = rng(721), Y = v => g.top + v * g.ch, hz = Y(BL.hz), sx = g.W * BL.sun[0], sy = Y(BL.sun[1]);
    c.fillStyle = lin(c, 0, 0, 0, hz, ['#1c6cd4', [0.4, '#4c9df0'], [0.8, '#9fd2f8'], '#d6eefc']); c.fillRect(0, 0, g.W, hz + 4);
    c.fillStyle = rad(c, sx, sy, 0, g.W * 0.7, ['rgba(255,252,235,0.75)', [0.15, 'rgba(255,248,225,0.35)'], [0.5, 'rgba(230,242,255,0.1)'], 'rgba(230,242,255,0)']); c.fillRect(0, 0, g.W, hz + 4); // the sky brightening toward the sun
    // cumulus banked along the horizon, clear of the middle where the hashtag sits
    for (const [u, w, h] of [[0.06, 0.2, 0.16], [0.22, 0.16, 0.12], [0.8, 0.22, 0.18], [0.95, 0.16, 0.13], [0.36, 0.1, 0.07], [0.66, 0.1, 0.08]]) cumulus(c, rnd, g.W * u, hz - g.ch * 0.06, g.W * w, g.ch * h);
    // far range: blue with distance, sunlit on the left faces
    const ridge = (base, amp, n, seed, top, bot, lit) => {
      const r2 = rng(seed), pts = []; let x = -20; while (x < g.W + 40) { pts.push([x, base - amp * (0.4 + r2() * 0.6)]); x += g.W / n * (0.5 + r2() * 0.7); }
      const P = c => { c.moveTo(-20, g.H); pts.forEach(([a, b], i) => { if (!i) c.lineTo(a, b); else { const [pa, pb] = pts[i - 1]; c.quadraticCurveTo((pa + a) / 2, Math.min(pb, b) - amp * 0.3, a, b); } }); c.lineTo(g.W + 40, g.H); c.closePath(); };
      fillP(c, P, lin(c, 0, base - amp, 0, base + g.ch * 0.1, [top, bot]));
      if (lit) within(c, P, c => { for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i]; c.fillStyle = rad(c, a - amp * 0.4, b + amp * 0.2, 0, amp * 1.4, [lit, 'rgba(255,255,255,0)']); c.beginPath(); c.arc(a - amp * 0.4, b + amp * 0.2, amp * 1.4, 0, TAU); c.fill(); } });
    };
    ridge(hz - g.ch * 0.005, g.ch * 0.09, 6, 723, '#9cc0dc', '#b4d2e8', 'rgba(255,255,255,0.22)');
    ridge(hz + g.ch * 0.03, g.ch * 0.06, 8, 727, '#7cbf7a', '#4e9a5c', 'rgba(230,255,200,0.3)');
    within(c, c => c.rect(0, hz - g.ch * 0.05, g.W, g.ch * 0.2), c => { for (let i = 0; i < 70; i++) { const x = rnd() * g.W, y = hz + g.ch * (0.02 + rnd() * 0.11), r = g.ch * (0.003 + rnd() * 0.005); c.fillStyle = 'rgba(46,104,64,0.75)'; c.beginPath(); c.ellipse(x, y, r * 1.3, r, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(140,200,120,0.35)'; c.beginPath(); c.arc(x - r * 0.4, y - r * 0.3, r * 0.5, 0, TAU); c.fill(); } }); // trees on the slopes
    c.fillStyle = lin(c, 0, hz - g.ch * 0.08, 0, hz + g.ch * 0.14, ['rgba(220,238,252,0)', 'rgba(220,238,252,0.35)', 'rgba(220,238,252,0)']); c.fillRect(0, hz - g.ch * 0.08, g.W, g.ch * 0.22); // morning haze
    // the street: sunlit pink paving, faint tile joints running toward the camera, the white kerb
    const gy = Y(BL.ground);
    c.fillStyle = lin(c, 0, gy, 0, g.H, ['#ffc2dc', '#f590c0', '#d8609e']); c.fillRect(0, gy, g.W, g.H - gy);
    c.strokeStyle = 'rgba(200,70,140,0.12)'; c.lineWidth = 1;
    for (let i = -20; i <= 20; i++) { c.beginPath(); c.moveTo(g.cx + i * g.W * 0.03, gy); c.lineTo(g.cx + i * g.W * 0.12, g.H); c.stroke(); }
    for (let k = 1; k < 7; k++) { const y = gy + (g.H - gy) * Math.pow(k / 7, 1.6); c.beginPath(); c.moveTo(0, y); c.lineTo(g.W, y); c.stroke(); }
    c.fillStyle = '#fff'; c.fillRect(0, gy - g.ch * 0.007, g.W, g.ch * 0.01); c.fillStyle = 'rgba(200,80,140,0.35)'; c.fillRect(0, gy + g.ch * 0.003, g.W, g.ch * 0.004);
  }
  // a Dreamhouse in daylight: open at the front like a doll's house, sun from the upper left
  function paintDreamhouse(c, x0, yb, w, h, pal, big) {
    const floors = big ? 3 : 2, H0 = h * 0.84, fh = H0 / floors, slab = h * 0.035, side = w * 0.18, rx = x0 + side, rw = w - side, ty = yb - H0;
    // its shadow, cast long to the right across the paving
    const shP = c => { c.moveTo(x0 + w * 0.05, yb); c.lineTo(x0 + w * 1.02, yb); c.lineTo(x0 + w * 1.02 + h * 0.45, yb + h * 0.14); c.lineTo(x0 + w * 0.05 + h * 0.45, yb + h * 0.14); c.closePath(); };
    c.save(); c.filter = `blur(${h * 0.02 * dpr(c)}px)`; fillP(c, shP, 'rgba(150,40,110,0.28)'); c.restore();
    // side wall facing the sun: bright, with pink trim and porthole windows of blue glass
    const sideP = c => c.rect(x0, ty, side, H0);
    fillP(c, sideP, lin(c, x0, 0, x0 + side, 0, ['#ffffff', '#f6eef4']));
    inner(c, sideP, 'rgba(120,60,100,0.25)', side * 0.2, -side * 0.08, 0);
    c.fillStyle = pal.trim; c.fillRect(x0, ty, side, slab * 0.8); for (let f = 1; f < floors; f++) c.fillRect(x0, yb - f * fh - slab * 0.4, side, slab * 0.5);
    for (let f = 0; f < floors; f++) {
      const wx = x0 + side / 2, wy = yb - f * fh - fh * 0.55, wr = Math.min(side, fh) * 0.24;
      c.fillStyle = rad(c, wx, wy, 0, wr, ['#bfe6ff', '#5aa8e0', '#2a6aa8'], wx - wr * 0.4, wy - wr * 0.4); c.beginPath(); c.arc(wx, wy, wr, 0, TAU); c.fill();
      spec(c, wx - wr * 0.35, wy - wr * 0.35, wr * 0.45, wr * 0.2, -0.7, 0.9);
      c.strokeStyle = pal.trim; c.lineWidth = wr * 0.3; c.beginPath(); c.arc(wx, wy, wr, 0, TAU); c.stroke();
    }
    for (let f = 0; f < floors; f++) {
      const ry = yb - (f + 1) * fh, fy = ry + fh, u = fh, room = c => c.rect(rx, ry, rw, fh);
      fillP(c, room, lin(c, 0, ry, 0, fy, [pal.wall[0], pal.wall[1]]));
      within(c, room, c => {
        c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = Math.max(1, rw * 0.004); for (let k = 1; k < 6; k++) { c.beginPath(); c.moveTo(rx + rw * k / 6, ry); c.lineTo(rx + rw * k / 6, fy); c.stroke(); } // wallpaper stripes
        const kind = big ? ['sofa', 'closet', 'bed'][f] : ['sofa', 'bed'][f];
        const gloss = (x, y, ww, hh) => spec(c, x + ww * 0.3, y + hh * 0.25, ww * 0.28, hh * 0.12, 0, 0.55);
        if (kind === 'bed') { const hx = rx + rw * 0.3, hy = fy - u * 0.52, hs = u * 0.22; c.fillStyle = lin(c, hx - hs, hy - hs, hx + hs, hy + hs, ['#ff5aa8', '#d0106a']); c.beginPath(); c.moveTo(hx, hy + hs); c.bezierCurveTo(hx - hs * 1.4, hy, hx - hs * 0.8, hy - hs * 1.2, hx, hy - hs * 0.4); c.bezierCurveTo(hx + hs * 0.8, hy - hs * 1.2, hx + hs * 1.4, hy, hx, hy + hs); c.fill(); spec(c, hx - hs * 0.5, hy - hs * 0.4, hs * 0.35, hs * 0.18, -0.6, 0.8); c.fillStyle = '#fff'; c.fillRect(rx + rw * 0.16, fy - u * 0.26, rw * 0.5, u * 0.14); c.fillStyle = lin(c, 0, fy - u * 0.16, 0, fy, ['#ff8ac8', '#e0508e']); c.fillRect(rx + rw * 0.16, fy - u * 0.16, rw * 0.5, u * 0.16); gloss(rx + rw * 0.16, fy - u * 0.26, rw * 0.5, u * 0.26); }
        else if (kind === 'closet') { c.fillStyle = '#fff'; c.fillRect(rx + rw * 0.08, fy - u * 0.82, rw * 0.62, u * 0.04); for (let k = 0; k < 7; k++) { const dx = rx + rw * (0.12 + k * 0.08), col = ['#ff2a8a', '#ffe14d', '#4fd2ff', '#ffffff', '#c060ff', '#ff8a3a', '#ff4fa3'][k]; c.fillStyle = lin(c, dx - rw * 0.03, 0, dx + rw * 0.03, 0, [col, col, 'rgba(0,0,0,0.25)']); c.beginPath(); c.moveTo(dx, fy - u * 0.78); c.lineTo(dx - rw * 0.03, fy - u * 0.3); c.lineTo(dx + rw * 0.03, fy - u * 0.3); c.closePath(); c.fill(); } c.fillStyle = '#ffe8f4'; c.fillRect(rx + rw * 0.76, fy - u * 0.6, rw * 0.14, u * 0.6); c.fillStyle = rad(c, rx + rw * 0.83, fy - u * 0.75, 0, u * 0.13, ['#e8f8ff', '#9ad0f0']); c.beginPath(); c.ellipse(rx + rw * 0.83, fy - u * 0.75, rw * 0.05, u * 0.13, 0, 0, TAU); c.fill(); spec(c, rx + rw * 0.82, fy - u * 0.8, rw * 0.015, u * 0.05, 0, 0.9); }
        else { c.fillStyle = lin(c, 0, fy - u * 0.44, 0, fy, ['#ff7ac0', '#ff4fa3', '#d02a80']); c.fillRect(rx + rw * 0.2, fy - u * 0.44, rw * 0.46, u * 0.44); c.fillRect(rx + rw * 0.17, fy - u * 0.36, rw * 0.06, u * 0.36); c.fillRect(rx + rw * 0.63, fy - u * 0.36, rw * 0.06, u * 0.36); c.fillStyle = 'rgba(120,10,60,0.35)'; c.fillRect(rx + rw * 0.23, fy - u * 0.3, rw * 0.4, u * 0.02); gloss(rx + rw * 0.2, fy - u * 0.44, rw * 0.46, u * 0.44); c.fillStyle = rad(c, rx + rw * 0.82, fy - u * 0.5, 0, u * 0.14, ['#8af0ea', '#20b0a8'], rx + rw * 0.79, fy - u * 0.55); c.beginPath(); c.arc(rx + rw * 0.82, fy - u * 0.5, u * 0.14, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.fillRect(rx + rw * 0.81, fy - u * 0.38, rw * 0.02, u * 0.38); }
        // sunlight falling in from the upper left: a slanted bright patch across wall and floor
        c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,236,210,0.22)'; c.beginPath(); c.moveTo(rx, ry + u * 0.1); c.lineTo(rx + rw * 0.35, ry + u * 0.1); c.lineTo(rx + rw * 0.75, fy); c.lineTo(rx + rw * 0.25, fy); c.closePath(); c.fill(); c.globalCompositeOperation = 'source-over';
        c.fillStyle = lin(c, 0, ry, 0, ry + u * 0.25, ['rgba(90,10,60,0.4)', 'rgba(90,10,60,0)']); c.fillRect(rx, ry, rw, u * 0.25); // shadow under the ceiling slab
        c.fillStyle = lin(c, rx, 0, rx + rw * 0.12, 0, ['rgba(90,10,60,0.25)', 'rgba(90,10,60,0)']); c.fillRect(rx, ry, rw * 0.12, fh); // and in the inside corner
      });
      // the slab above: white, lit on top, its front edge in shade
      c.fillStyle = lin(c, 0, ry - slab / 2, 0, ry + slab / 2, ['#ffffff', '#f4e8f0', '#d8c0d0']); c.fillRect(rx - w * 0.02, ry - slab / 2, rw + w * 0.05, slab);
      if (f > 0) { // glass railing along the open front, reflecting the sky in diagonal streaks
        const gy0 = fy - u * 0.24, glass = c => c.rect(rx, gy0, rw + w * 0.02, u * 0.24);
        fillP(c, glass, 'rgba(190,230,255,0.28)');
        within(c, glass, c => { c.fillStyle = 'rgba(255,255,255,0.45)'; for (let k = 0; k < 5; k++) { const sx = rx + rw * (0.1 + k * 0.22); c.beginPath(); c.moveTo(sx, gy0); c.lineTo(sx + rw * 0.05, gy0); c.lineTo(sx - rw * 0.02, fy); c.lineTo(sx - rw * 0.07, fy); c.fill(); } });
        c.fillStyle = '#fff'; c.fillRect(rx, gy0 - slab * 0.25, rw + w * 0.02, slab * 0.3);
      }
    }
    c.fillStyle = lin(c, 0, yb - slab / 2, 0, yb + slab / 2, ['#ffffff', '#e8d8e4']); c.fillRect(rx - w * 0.02, yb - slab / 2, rw + w * 0.05, slab); // the ground slab
    // the roof parapet and a striped awning casting its shade
    c.fillStyle = lin(c, 0, ty - slab * 1.2, 0, ty + slab * 0.2, ['#ffffff', '#ead8e4']); c.fillRect(x0 - w * 0.02, ty - slab * 1.2, w * 1.05, slab * 1.4);
    const ax = x0 + w * 0.55, aw = w * 0.36, ah = h * 0.1;
    c.fillStyle = 'rgba(120,40,90,0.25)'; c.fillRect(ax + aw * 0.06, ty - slab - ah * 0.45, aw, ah * 0.08);
    for (let k = 0; k < 6; k++) { c.fillStyle = k % 2 ? '#ffffff' : pal.trim; c.beginPath(); c.moveTo(ax + aw * k / 6, ty - slab - ah); c.lineTo(ax + aw * (k + 1) / 6, ty - slab - ah); c.lineTo(ax + aw * (k + 1) / 6 + aw * 0.02, ty - slab - ah * 0.45); c.lineTo(ax + aw * k / 6 + aw * 0.02, ty - slab - ah * 0.45); c.fill(); }
    c.fillStyle = lin(c, 0, ty - slab - ah, 0, ty - slab - ah * 0.45, ['rgba(255,255,255,0.35)', 'rgba(100,20,70,0.18)']); c.fillRect(ax, ty - slab - ah, aw * 1.03, ah * 0.55);
    c.fillStyle = '#fff'; c.fillRect(ax + aw * 0.08, ty - slab - ah * 0.45, w * 0.01, ah * 0.45); c.fillRect(ax + aw * 0.92, ty - slab - ah * 0.45, w * 0.01, ah * 0.45);
    if (big) { // the couple's name in rooftop letters, sized to fit between the corner and the awning
      const fs0 = h * 0.09; c.font = `italic 900 ${fs0}px Georgia, serif`; const fs = Math.min(fs0, fs0 * (w * 0.46) / c.measureText('MiMeen').width);
      c.font = `italic 900 ${fs}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; const tx = x0 + w * 0.29, tb = ty - slab * 1.2;
      c.fillStyle = 'rgba(120,30,80,0.3)'; c.fillText('MiMeen', tx + fs * 0.05, tb + fs * 0.05); // shadow on the parapet
      c.fillStyle = lin(c, 0, tb - fs * 0.75, 0, tb, ['#ffd0ea', pal.trim]); c.fillText('MiMeen', tx, tb);
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = Math.max(0.6, fs * 0.03); c.strokeText('MiMeen', tx, tb);
    }
    // gloss: the sun's reflection sliding down the plastic edge of each slab
    c.globalCompositeOperation = 'lighter'; for (let f = 0; f <= floors; f++) spec(c, rx + rw * 0.25, yb - f * fh - slab * 0.2, rw * 0.18, slab * 0.25, 0, 0.5); c.globalCompositeOperation = 'source-over';
  }
  // palms in two parts: a trunk, and a crown that sways about its top
  function paintPalmTrunk(c, x, yb, h, lean) {
    for (let i = 0; i < 26; i++) { const u0 = i / 26, u1 = (i + 1) / 26, p = u => [x + lean * h * u * u, yb - h * u], [a, b] = p(u0), [a1, b1] = p(u1), wd = h * (0.05 - 0.022 * u0);
      c.strokeStyle = lin(c, a - wd / 2, 0, a + wd / 2, 0, ['#e0b890', '#a8785a', '#6a4838']); c.lineWidth = wd; c.lineCap = 'butt'; c.beginPath(); c.moveTo(a, b); c.lineTo(a1, b1 - 1); c.stroke();
      c.strokeStyle = 'rgba(70,40,30,0.4)'; c.lineWidth = Math.max(1, wd * 0.08); c.beginPath(); c.moveTo(a - wd / 2, b); c.lineTo(a + wd / 2, b - wd * 0.12); c.stroke(); }
  }
  function paintPalmCrown(c, x, y, L) {
    for (let k = 0; k < 11; k++) { // fronds: an arching rib with leaflets, sunlit on the left
      const a = -Math.PI / 2 + (k - 5) * 0.33 + (k > 5 ? 0.25 : -0.25), len = L * (0.85 + ((k * 7) % 3) * 0.08), droop = Math.abs(Math.cos(a)) * 0.5 + 0.1, lit = Math.cos(a + Math.PI * 0.75) * 0.5 + 0.5;
      const pt = s => [x + Math.cos(a) * len * s, y + Math.sin(a) * len * s * 0.6 + len * droop * s * s];
      for (let i = 2; i <= 22; i++) { const s = i / 22, [px, py] = pt(s), [qx, qy] = pt(s - 0.04), tx = px - qx, ty2 = py - qy, nl = Math.hypot(tx, ty2) || 1, nx = -ty2 / nl, ny = tx / nl, ll = len * 0.17 * Math.sin(s * Math.PI * 0.9 + 0.2);
        for (const sd of [-1, 1]) { c.strokeStyle = sd < 0 ? `rgb(${Math.round(60 + 90 * lit)},${Math.round(140 + 80 * lit)},${Math.round(80 + 40 * lit)})` : `rgb(${Math.round(30 + 50 * lit)},${Math.round(100 + 60 * lit)},${Math.round(60 + 20 * lit)})`; c.lineWidth = len * 0.022; c.beginPath(); c.moveTo(px, py); c.lineTo(px + (nx * sd + tx / nl * 0.6) * ll, py + (ny * sd + ty2 / nl * 0.6) * ll + ll * 0.3); c.stroke(); } }
      c.strokeStyle = '#d0e8a0'; c.lineWidth = len * 0.012; c.beginPath(); for (let i = 0; i <= 22; i++) { const [px, py] = pt(i / 22); i ? c.lineTo(px, py) : c.moveTo(px, py); } c.stroke();
    }
    for (const [dx, dy] of [[-0.06, 0.02], [0.05, 0.03], [0, 0.07]]) { c.fillStyle = rad(c, x + dx * L, y + dy * L, 0, L * 0.06, ['#9a6a3a', '#4a2a1a'], x + dx * L - L * 0.02, y + dy * L - L * 0.02); c.beginPath(); c.arc(x + dx * L, y + dy * L, L * 0.055, 0, TAU); c.fill(); }
  }
  def('barbieland', (A, o) => {
    const art = Art(A);
    let t = 0;
    const clouds = Array.from({ length: 4 }, (_, i) => ({ u: i / 4 + R(-0.05, 0.05), v: R(0.06, 0.16), s: R(0.8, 1.2), sp: R(0.003, 0.006), seed: 731 + i }));
    const motes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), vx: R(-0.004, 0.008), vy: R(-0.006, 0.004), ph: R(0, TAU), s: R(0.6, 1.6) }));
    return {
      update(dt) {
        t += dt;
        for (const cl of clouds) { cl.u += cl.sp * dt; if (cl.u > 1.2) cl.u = -0.2; }
        for (const m of motes) { m.x = (m.x + m.vx * dt + 1) % 1; m.y = (m.y + m.vy * dt + 1) % 1; m.ph += dt * 1.5; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, Y = v => g.top + v * g.ch, hz = Y(BL.hz), gy = Y(BL.ground), sx = g.W * BL.sun[0], sy = Y(BL.sun[1]);
        c.globalAlpha = f; c.drawImage(art('sky', g.W, g.H, c => paintBarbieSky(c, g), `${g.top | 0}`), 0, 0, g.W, g.H);
        { const r = document.querySelector('.caption')?.getBoundingClientRect(); if (r && r.width) { const x = r.left + r.width / 2, y = r.top + r.height / 2, rx = r.width * 0.8 + g.ch * 0.1, ry = r.height + g.ch * 0.05; c.save(); c.translate(x, y); c.scale(1, ry / rx); c.fillStyle = rad(c, 0, 0, 0, rx, ['rgba(120,20,80,0.55)', [0.55, 'rgba(120,20,80,0.35)'], 'rgba(120,20,80,0)']); c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill(); c.restore(); } } // shade on the paving under the caption
        // fair-weather clouds drifting high up, out of the logo's way
        for (const cl of clouds) { const cw = g.W * 0.2 * cl.s, chh = g.ch * 0.12 * cl.s; c.drawImage(art(`cu${cl.seed}`, cw, chh * 1.4, (cc, w, h) => cumulus(cc, rng(cl.seed), w / 2, h * 0.85, w * 0.9, h * 0.75, 0.6)), cl.u * g.W - cw / 2, Y(cl.v) - chh, cw, chh * 1.4); }
        // the sun: a hot white core with a wide bloom, and soft rays reaching across the frame
        c.globalCompositeOperation = 'lighter';
        glow(c, sx, sy, g.ch * 0.5, '#fff6dc', 0.35 * f); glow(c, sx, sy, g.ch * 0.12, '#ffffff', 0.9 * f);
        for (let i = 0; i < 7; i++) { const a = 0.15 + i * 0.13 + Math.sin(t * 0.3 + i) * 0.02, L = g.W * 0.9, wd = 0.018 + 0.01 * Math.sin(t * 0.5 + i * 2); c.fillStyle = lin(c, sx, sy, sx + Math.cos(a) * L, sy + Math.sin(a) * L, [`rgba(255,246,220,${0.09 * f})`, 'rgba(255,246,220,0)']); c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(a - wd) * L, sy + Math.sin(a - wd) * L); c.lineTo(sx + Math.cos(a + wd) * L, sy + Math.sin(a + wd) * L); c.closePath(); c.fill(); }
        c.globalCompositeOperation = 'source-over';
        // the street of Dreamhouses: two friends' on the left, Barbie's, bigger, on the right
        const small = [{ x: 0.02, w: 0.12, h: 0.3, pal: { wall: ['#e0c8ff', '#b890f0'], trim: '#9a5ae0' } }, { x: 0.16, w: 0.11, h: 0.27, pal: { wall: ['#b8fae8', '#6ad8c8'], trim: '#20b0a0' } }];
        for (const s of small) { const W2 = g.W * s.w, H2 = g.ch * s.h, AW = W2 * 1.1 + H2 * 0.5, AH = H2 * 1.5; c.drawImage(art(`house${s.x}`, AW, AH, (cc, w, h) => paintDreamhouse(cc, W2 * 0.04, H2 * 1.32, W2, H2, s.pal, false)), g.W * s.x - W2 * 0.04, gy - H2 * 1.32, AW, AH); }
        const BW = g.W * 0.27, BH = g.ch * 0.5, bx = g.W * 0.7, BAW = BW * 1.1 + BH * 0.5, BAH = BH * 1.5;
        c.drawImage(art('dreamhouse', BAW, BAH, (cc, w, h) => paintDreamhouse(cc, BW * 0.04, BH * 1.32, BW, BH, { wall: ['#ffb0dc', '#ff6ab4'], trim: '#ff2a8a' }, true)), bx - BW * 0.04, gy - BH * 1.32, BAW, BAH);
        // the soft shadows of the pool and the palms on the paving (static: painted once)
        { const px0 = bx + BW * 0.62, py0 = gy + g.ch * 0.085, pw0 = BW * 0.44, ph0 = g.ch * 0.05;
          c.drawImage(art('shadows', g.W, g.H, cc => { cc.filter = `blur(${4 * A.DPR}px)`;
            cc.fillStyle = 'rgba(150,40,110,0.25)'; cc.beginPath(); cc.ellipse(px0 + pw0 * 0.08, py0 + ph0 * 0.2, pw0 * 1.1, ph0 * 1.4, 0, 0, TAU); cc.fill();
            for (const [u, hh] of [[0.29, 0.36], [0.985, 0.42], [0.675, 0.3]]) { const H2 = g.ch * hh; cc.fillStyle = 'rgba(150,40,110,0.22)'; cc.beginPath(); cc.ellipse(g.W * u + H2 * 0.35, gy + g.ch * 0.04, H2 * 0.4, g.ch * 0.015, 0.1, 0, TAU); cc.fill(); }
          }, `${g.top | 0}`), 0, 0, g.W, g.H); }
        // the pool: coping, sky reflected at the far edge, deep turquoise in front, caustics dancing on the floor
        const px = bx + BW * 0.62, py = gy + g.ch * 0.085, pw = BW * 0.44, ph = g.ch * 0.05, pool = c => c.ellipse(px, py, pw, ph, 0, 0, TAU);
        c.fillStyle = lin(c, 0, py - ph * 1.3, 0, py + ph * 1.3, ['#ffffff', '#f2e4ec']); c.beginPath(); c.ellipse(px, py, pw * 1.07, ph * 1.32, 0, 0, TAU); c.fill();
        fillP(c, pool, lin(c, 0, py - ph, 0, py + ph, ['#c8f0ff', '#48d8e8', '#10a0c0', '#0a7aa8']));
        within(c, pool, c => {
          c.globalCompositeOperation = 'lighter'; c.lineWidth = 1.4 * K;
          for (let set = 0; set < 2; set++) for (let i = 0; i < 12; i++) { // two crossing families of wavy lines make the caustic net
            c.strokeStyle = `rgba(220,255,255,${0.22 * f})`; c.beginPath();
            for (let k = 0; k <= 24; k++) { const s = k / 24, along = -pw + s * pw * 2, off = -ph + (i + 0.5) * ph * 2 / 12, w2 = Math.sin(s * 9 + t * (1.4 + set * 0.5) + i * 1.7) * ph * 0.12 + Math.sin(s * 23 - t * 2.2 + i) * ph * 0.05;
              const xx = set ? px + along : px + along * 0.98 + off * 2, yy = set ? py + off + w2 : py + off * 0.4 + w2 + along * 0.03; k ? c.lineTo(xx, yy) : c.moveTo(xx, yy); }
            c.stroke();
          }
          c.globalCompositeOperation = 'source-over';
          c.fillStyle = lin(c, 0, py - ph, 0, py - ph * 0.3, ['rgba(0,60,90,0.5)', 'rgba(0,60,90,0)']); c.fillRect(px - pw, py - ph, pw * 2, ph * 0.7); // the coping's shadow on the water's far edge
        });
        // palms, their crowns swaying a little in the breeze
        for (const [u, hh, lean, ph2] of [[0.29, 0.36, 0.1, 0], [0.985, 0.42, -0.18, 1.7], [0.675, 0.3, -0.06, 3.1]]) {
          const H2 = g.ch * hh, bx2 = g.W * u, by = gy + g.ch * 0.01, S2 = H2 * 1.4;
          c.drawImage(art(`trunk${u}`, S2, S2, (cc, w) => paintPalmTrunk(cc, w / 2, w * 0.98, H2, lean)), bx2 - S2 / 2, by - S2 * 0.98, S2, S2);
          const tx = bx2 + lean * H2, ty2 = by - H2, L = H2 * 0.42, CS = L * 2.6, sway = Math.sin(t * 0.9 + ph2) * 0.03 + Math.sin(t * 2.3 + ph2) * 0.008;
          c.save(); c.translate(tx, ty2); c.rotate(sway); c.drawImage(art(`crown${u}`, CS, CS, (cc, w) => paintPalmCrown(cc, w / 2, w / 2, L)), -CS / 2, -CS / 2, CS, CS); c.restore();
        }
        // dust and pollen drifting in the sunlight, and glints off the water and the plastic
        c.globalCompositeOperation = 'lighter';
        for (const m of motes) { const x = m.x * g.W, y = g.top + m.y * g.ch, near = clamp(1 - Math.hypot(x - sx, y - sy) / (g.W * 0.8), 0, 1), a = (0.25 + 0.75 * near) * (0.5 + 0.5 * Math.sin(m.ph)) * f; if (a > 0.05) glow(c, x, y, m.s * 3 * K, '#fff4d8', a * 0.6); }
        c.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 7; i++) { const k = (t * 0.7 + i * 0.29) % 1, a = Math.pow(Math.sin(k * Math.PI), 3); if (a > 0.05) star4(c, [px - pw * 0.5, px - pw * 0.1, px + pw * 0.35, px + pw * 0.6, bx + BW * 0.5, bx + BW * 0.2, bx + BW * 0.7][i], [py - ph * 0.3, py + ph * 0.2, py - ph * 0.1, py + ph * 0.3, gy - BH * 0.84, gy - BH * 0.3, gy - BH * 0.55][i], g.ch * 0.022 * a, a * f); }
        // a faint lens flare: ghosts strung from the sun through the middle of the frame
        c.globalCompositeOperation = 'lighter';
        for (const [k, r, col, a] of [[0.55, 0.03, '#ffe8c0', 0.12], [0.85, 0.05, '#c0e0ff', 0.08], [1.3, 0.02, '#ffd0f0', 0.14], [1.6, 0.08, '#d0f0ff', 0.05]]) { const fx = sx + (g.cx - sx) * k * 1.4, fy = sy + (g.cy - sy) * k * 1.4; glow(c, fx, fy, g.ch * r, col, a * f); }
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- the logo gimmick: a "Hi Barbie!" sweep of light runs across the monogram, turning it glossy hot pink,
     sparkles pop on the letters, then the sweep runs on and leaves it gold again. Drawn in the .props SVG. ---------- */
  def('hiBarbie', (A, o) => {
    const NS = 'http://www.w3.org/2000/svg', host = document.querySelector('.props'), logo = document.querySelector('.logo');
    const el = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent?.appendChild(e); return e; };
    const root = el('g', { class: 'fx-barbie', opacity: 0 }, host);
    root.innerHTML = `<defs><linearGradient id="hb-pink" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1225" y2="1089"><stop offset="0" stop-color="#ffb8e0"/><stop offset="0.35" stop-color="#ff4fa8"/><stop offset="0.62" stop-color="#e0157e"/><stop offset="0.85" stop-color="#ff8ac8"/><stop offset="1" stop-color="#d01070"/></linearGradient>
      <clipPath id="hb-clip"><polygon id="hb-poly" points="0,0 0,0 0,0"/></clipPath><clipPath id="hb-bandclip"><polygon id="hb-band" points="0,0 0,0 0,0"/></clipPath>
      <filter id="hb-blur" filterUnits="userSpaceOnUse" x="-200" y="-200" width="1700" height="1500"><feGaussianBlur stdDeviation="6"/></filter></defs>`;
    const ds = ['mN', 'mTs', 'mTb'].map(id => document.getElementById(id).getAttribute('d'));
    const pinkG = el('g', { 'clip-path': 'url(#hb-clip)' }, root);
    ds.forEach(d => el('path', { d, fill: 'url(#hb-pink)' }, pinkG));
    const shine = el('g', { 'clip-path': 'url(#hb-clip)', opacity: 0.55 }, root); // a glossy highlight along the top of each stroke
    ds.forEach(d => el('path', { d, fill: 'none', stroke: '#ffffff', 'stroke-width': 4, transform: 'translate(-3 -4)', opacity: 0.8 }, shine));
    const band = el('g', { 'clip-path': 'url(#hb-bandclip)' }, root);
    ds.forEach(d => el('path', { d, fill: '#fff6fb', filter: 'url(#hb-blur)' }, band)); ds.forEach(d => el('path', { d, fill: '#ffffff' }, band));
    const poly = root.querySelector('#hb-poly'), bandP = root.querySelector('#hb-band');
    const measure = ds.map(d => el('path', { d, fill: 'none' }, root));
    const STAR = 'M0,-60 C4,-10 10,-4 60,0 C10,4 4,10 0,60 C-4,10 -10,4 -60,0 C-10,-4 -4,-10 0,-60Z';
    const stars = Array.from({ length: 12 }, () => { const g = el('g', { opacity: 0 }, root); el('path', { d: STAR, fill: '#ffffff' }, g); el('circle', { r: 14, fill: '#fff' }, g); return { g, x: 0, y: 0, t0: 0, s: 1 }; });
    const SL = 0.35; // the sweep's slant
    const cut = (p) => { // everything left of a slanted line at x = p (at y = 500)
      const x0 = p - 700 * SL, x1 = p + 800 * SL; return `-500,-200 ${x0},-200 ${x1},1300 -500,1300`;
    };
    const cutR = (p) => { const x0 = p - 700 * SL, x1 = p + 800 * SL; return `${x0},-200 1800,-200 1800,1300 ${x1},1300`; };
    const bandAt = (p) => { const w = 70, x0 = p - 700 * SL, x1 = p + 800 * SL; return `${x0 - w},-200 ${x0 + w * 0.4},-200 ${x1 + w * 0.4},1300 ${x1 - w},1300`; };
    const toScreen = ([x, y]) => { const r = logo.getBoundingClientRect(); return [r.left + (x + 30) / 1290 * r.width, r.top + (y + 30) / 1150 * r.height]; };
    const T_IN = 0.9, T_HOLD = 2.8, T_OUT = 3.7, T_END = 4.0, P0 = -250, P1 = 1450;
    let t = 0, next = o.first ?? R(4.3, 5), cast = -1, lastBurst = 0;
    if (import.meta.env?.DEV) window.__barbie = () => { next = t; };
    return {
      update(dt) {
        t += dt;
        if (cast >= 0) { cast += dt; if (cast > T_END) { cast = -1; root.setAttribute('opacity', 0); next = t + R(8, 13); } }
        else if (!this.ending && this.fa > 0.95 && t >= next) {
          cast = 0; lastBurst = 0;
          stars.forEach((s, i) => { const m = measure[i % 3], L = m.getTotalLength(), pt = m.getPointAtLength(Math.random() * L); s.x = pt.x; s.y = pt.y; s.t0 = T_IN * 0.6 + Math.random() * (T_HOLD - T_IN); s.s = R(0.6, 1.2); });
        }
        if (cast < 0) return;
        const sweeping = cast < T_IN || (cast > T_HOLD && cast < T_OUT);
        if (sweeping && cast - lastBurst > 0.12) { // pink sparkles thrown off the leading edge
          lastBurst = cast; const u = cast < T_IN ? cast / T_IN : (cast - T_HOLD) / (T_OUT - T_HOLD), p = P0 + (P1 - P0) * u, y = R(100, 1000), [x, yy] = toScreen([p + (y - 500) * SL, y]);
          A.burst(x, yy, { c: ['#ffffff', '#ff9ad0', '#ff4fa8'], n: [4, 7], speed: [60, 200], g: 120, drag: 2, life: [0.4, 0.8], size: [2, 4] });
        }
      },
      draw() {
        if (cast < 0) return;
        const ct = cast, f = this.fa;
        root.setAttribute('opacity', f.toFixed(3));
        if (ct < T_IN) { const p = P0 + (P1 - P0) * sm(0, 1, ct / T_IN); poly.setAttribute('points', cut(p)); bandP.setAttribute('points', bandAt(p)); }
        else if (ct < T_HOLD) { poly.setAttribute('points', cut(P1)); bandP.setAttribute('points', bandAt(-2000)); }
        else { const p = P0 + (P1 - P0) * sm(0, 1, Math.min(1, (ct - T_HOLD) / (T_OUT - T_HOLD))); poly.setAttribute('points', cutR(p)); bandP.setAttribute('points', ct < T_OUT ? bandAt(p) : bandAt(-2000)); }
        for (const s of stars) { const u = (ct - s.t0) / 0.5, a = u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0; s.g.setAttribute('opacity', a.toFixed(3)); s.g.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${(u * 45).toFixed(1)}) scale(${(s.s * a).toFixed(3)})`); }
      },
      dispose() { root.remove(); },
    };
  });

  /* =================================================================
     11  Barbie — the logo boxed up like a doll in her pink display box
     ================================================================= */
  /* glossy pink card with an arched header plaque, white pinstripes, a deep window whose inner walls
     recede toward the logo, a side panel giving the box its depth, crinkled cellophane */
  function paintDollBox(c, L) {
    const { cx, x0, y0, w, h, T, ox, oy, ow, oh, rr } = L, rnd = rng(53);
    const outer = c => {
      c.moveTo(ox + rr, oy + T * 0.6); c.quadraticCurveTo(cx, oy - T * 1.3, ox + ow - rr, oy + T * 0.6);
      c.quadraticCurveTo(ox + ow, oy + T * 0.6, ox + ow, oy + T * 0.6 + rr); c.lineTo(ox + ow, oy + oh - rr); c.quadraticCurveTo(ox + ow, oy + oh, ox + ow - rr, oy + oh);
      c.lineTo(ox + rr, oy + oh); c.quadraticCurveTo(ox, oy + oh, ox, oy + oh - rr); c.lineTo(ox, oy + T * 0.6 + rr); c.quadraticCurveTo(ox, oy + T * 0.6, ox + rr, oy + T * 0.6); c.closePath();
    };
    const win = c => { c.moveTo(x0 + rr, y0); c.lineTo(x0 + w - rr, y0); c.lineTo(x0 + w, y0 + rr); c.lineTo(x0 + w, y0 + h - rr); c.lineTo(x0 + w - rr, y0 + h); c.lineTo(x0 + rr, y0 + h); c.lineTo(x0, y0 + h - rr); c.lineTo(x0, y0 + rr); c.closePath(); };
    const card = c => { outer(c); win(c); };
    // side panel (the box's depth), seen to the right
    const dx = T * 0.6, dy = -T * 0.4;
    const side = c => { c.moveTo(ox + ow, oy + T * 0.6 + rr); c.lineTo(ox + ow + dx, oy + T * 0.6 + rr + dy); c.lineTo(ox + ow + dx, oy + oh - rr + dy); c.lineTo(ox + ow, oy + oh); c.closePath(); };
    drop(c, outer, 'rgba(60,0,30,0.55)', T * 1.2, T * 0.3, T * 0.6);
    fillP(c, side, lin(c, ox + ow, 0, ox + ow + dx, 0, ['#a00c58', '#5a0430']));
    // card face
    c.save(); c.beginPath(); card(c); c.clip('evenodd');
    c.fillStyle = lin(c, 0, oy, 0, oy + oh, ['#ff8ccc', '#ff4fa8', '#e81c86', '#ff4aa6']); c.fillRect(ox - T, oy - T * 2, ow + T * 2, oh + T * 3);
    grain(c, rnd, ox, oy, ow, oh, 120, 'rgba(255,255,255,0.05)', 0.6, 0.002);
    c.fillStyle = lin(c, ox, 0, ox + ow, 0, ['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)', [0.7, 'rgba(255,255,255,0.05)'], 'rgba(120,0,60,0.18)']); c.fillRect(ox - T, oy - T * 2, ow + T * 2, oh + T * 3);
    for (let i = 0; i < 26; i++) { const u = i / 26; c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = T * 0.12; c.beginPath(); c.moveTo(ox + u * ow * 1.6 - ow * 0.3, oy - T); c.lineTo(ox + u * ow * 1.6 - ow * 0.6, oy + oh); c.stroke(); } // subtle diagonal stripes
    c.restore();
    inner(c, outer, 'rgba(255,220,240,0.8)', T * 0.25, T * 0.08, T * 0.1);
    inner(c, outer, 'rgba(120,0,60,0.6)', T * 0.4, -T * 0.1, -T * 0.12);
    // the window's inner walls, receding toward the back of the box
    const d = T * 0.75;
    const walls = [
      [[x0, y0 + rr], [x0 + rr, y0], [x0 + w - rr, y0], [x0 + w, y0 + rr], [x0 + w - d, y0 + rr + d * 0.6], [x0 + d, y0 + rr + d * 0.6], '#f070b4', '#c0146c'],
      [[x0, y0 + rr], [x0 + d, y0 + rr + d * 0.6], [x0 + d, y0 + h - rr - d * 0.6], [x0, y0 + h - rr], '#ff6ab8', '#c0146c'],
      [[x0 + w, y0 + rr], [x0 + w - d, y0 + rr + d * 0.6], [x0 + w - d, y0 + h - rr - d * 0.6], [x0 + w, y0 + h - rr], '#b80e64', '#7a0640'],
      [[x0, y0 + h - rr], [x0 + rr, y0 + h], [x0 + w - rr, y0 + h], [x0 + w, y0 + h - rr], [x0 + w - d, y0 + h - rr - d * 0.6], [x0 + d, y0 + h - rr - d * 0.6], '#9a0a52', '#5a0430'],
    ];
    for (const wl of walls) {
      const pts = wl.slice(0, -2), [c1, c2] = wl.slice(-2), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      c.beginPath(); pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath();
      c.fillStyle = lin(c, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), [c1, c2]); c.fill();
    }
    c.beginPath(); c.moveTo(x0 + d, y0 + rr + d * 0.6); c.lineTo(x0 + w - d, y0 + rr + d * 0.6); c.lineTo(x0 + w - d, y0 + h - rr - d * 0.6); c.lineTo(x0 + d, y0 + h - rr - d * 0.6); c.closePath();
    c.strokeStyle = 'rgba(80,0,40,0.5)'; c.lineWidth = T * 0.06; c.stroke();
    // white pinstripe border round the window, a gold one inside it
    c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = T * 0.09;
    c.beginPath(); c.moveTo(x0 + rr, y0 - T * 0.22); c.lineTo(x0 + w - rr, y0 - T * 0.22); c.lineTo(x0 + w + T * 0.22, y0 + rr); c.lineTo(x0 + w + T * 0.22, y0 + h - rr); c.lineTo(x0 + w - rr, y0 + h + T * 0.22); c.lineTo(x0 + rr, y0 + h + T * 0.22); c.lineTo(x0 - T * 0.22, y0 + h - rr); c.lineTo(x0 - T * 0.22, y0 + rr); c.closePath(); c.stroke();
    c.strokeStyle = 'rgba(255,215,120,0.85)'; c.lineWidth = T * 0.04; c.stroke();
    // header plaque
    const py = oy + T * 0.7, pw = w * 0.42, ph = T * 1.05;
    const plq = c => { c.moveTo(cx - pw, py + ph * 0.5); c.quadraticCurveTo(cx - pw, py - ph * 0.2, cx - pw * 0.6, py - ph * 0.25); c.quadraticCurveTo(cx, py - ph * 0.7, cx + pw * 0.6, py - ph * 0.25); c.quadraticCurveTo(cx + pw, py - ph * 0.2, cx + pw, py + ph * 0.5); c.quadraticCurveTo(cx, py + ph * 0.85, cx - pw, py + ph * 0.5); c.closePath(); };
    drop(c, plq, 'rgba(90,0,45,0.5)', T * 0.3, 0, T * 0.15);
    fillP(c, plq, lin(c, 0, py - ph, 0, py + ph, ['#ffffff', '#ffe4f2', '#ffc2e2']));
    inner(c, plq, 'rgba(220,40,140,0.45)', T * 0.2, 0, -T * 0.06);
    c.lineWidth = T * 0.05; c.strokeStyle = '#ff4fa8'; c.beginPath(); plq(c); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `italic 500 ${T * 0.72}px "Playfair Display", Georgia, serif`; c.fillStyle = '#e0157e'; c.fillText('Just Married', cx, py + ph * 0.08);
    c.font = `500 ${T * 0.26}px Inter, sans-serif`; c.fillStyle = '#ffffff';
    if (c.letterSpacing !== undefined) c.letterSpacing = `${T * 0.08}px`;
    c.fillText('05 · 12 · 2026', cx, oy + oh - T * 0.5);
    if (c.letterSpacing !== undefined) c.letterSpacing = '0px';
    c.fillStyle = '#ffffff';
    for (const sd of [-1, 1]) for (let i = 1; i <= 3; i++) { // hearts either side of the plaque
      const hx = cx + sd * (pw + T * 0.45 * i), hy = oy + T * 0.7 + i * T * 0.12, sz = T * (0.34 - i * 0.05);
      c.beginPath(); c.moveTo(hx, hy + sz * 0.9); c.bezierCurveTo(hx - sz * 1.2, hy, hx - sz * 0.7, hy - sz * 1.1, hx, hy - sz * 0.4); c.bezierCurveTo(hx + sz * 0.7, hy - sz * 1.1, hx + sz * 1.2, hy, hx, hy + sz * 0.9); c.fill();
    }
    // cellophane: faint sheen and crinkles
    within(c, win, c => {
      c.fillStyle = lin(c, x0, y0, x0 + w, y0 + h, ['rgba(255,255,255,0.08)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.04)']); c.fillRect(x0, y0, w, h);
      c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = T * 0.04;
      for (let i = 0; i < 7; i++) { const yy = y0 + h * rnd(), xx = x0 + w * rnd(); c.beginPath(); c.moveTo(xx - w * 0.15, yy); c.quadraticCurveTo(xx, yy - h * 0.04, xx + w * 0.15, yy + h * 0.02); c.stroke(); }
    });
  }
  def('barbieBox', A => {
    let t = 0; const art = Art(A);
    const glints = Array.from({ length: 7 }, () => ({ u: Math.random(), side: (Math.random() * 4) | 0, ph: R(0, TAU), sp: R(0.8, 1.6) }));
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        const w = g.ch * 0.82, h = g.ch * 0.8, x0 = g.cx - w / 2, y0 = g.cy - h / 2 + g.ch * 0.04, T = g.ch * 0.045, rr = T * 0.8;
        const ox = x0 - T, oy = y0 - T * 2.1, ow = w + 2 * T, oh = h + T * 3.1;
        const bx = ox - T * 1.5, by = oy - T * 2, bw = ow + T * 4, bh = oh + T * 3.5;
        const L = { cx: g.cx, x0, y0, w, h, T, ox, oy, ow, oh, rr };
        const box = art('box', bw, bh, c => { c.translate(-bx, -by); paintDollBox(c, L); }, `${Math.round(bx)},${Math.round(by)}${fontsTag()}`);
        c.globalCompositeOperation = 'lighter'; glow(c, g.cx, g.cy, g.ch * 0.85, '#ff4fa3', 0.14 * f); c.globalCompositeOperation = 'source-over';
        c.globalAlpha = f; c.drawImage(box, bx, by, bw, bh);
        // the travelling glare on the cellophane
        c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip();
        const u = ((t * 0.22) % 1.6) - 0.3, gx = x0 + u * (w + h);
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = lin(c, gx - h, y0, gx, y0 + h, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0)']);
        c.beginPath(); c.moveTo(gx - h * 0.2, y0); c.lineTo(gx + h * 0.05, y0); c.lineTo(gx - h + h * 0.05, y0 + h); c.lineTo(gx - h - h * 0.2, y0 + h); c.closePath(); c.fill();
        c.restore();
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1;
        for (const gl of glints) {
          const p = [[ox + gl.u * ow, oy + T * 0.5], [ox + ow, oy + gl.u * oh], [ox + gl.u * ow, oy + oh], [ox, oy + gl.u * oh]][gl.side];
          star4(c, p[0], p[1], 16 * K, f * Math.max(0, Math.sin(t * gl.sp + gl.ph)) ** 6);
        }
        c.globalCompositeOperation = 'source-over';
      },
    };
  });

  /* =================================================================
     12  Super Mario Bros. — a giant Super Star, spinning, flashing rainbow
     ================================================================= */
  /* a puffy five-point star with a bevel: every arm split along its ridge into a lit and a shaded face */
  function starPts(S, rIn = 0.5) { const p = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? S * rIn : S, a = -Math.PI / 2 + (i * Math.PI) / 5; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return p; }
  function roundStarP(S) { // rounded tips and soft valleys
    const p = starPts(S, 0.52);
    return c => {
      for (let i = 0; i < 10; i++) {
        const [x, y] = p[i], [nx, ny] = p[(i + 1) % 10], [px, py] = p[(i + 9) % 10], k = i % 2 ? 0.12 : 0.2;
        const ax = x + (px - x) * k, ay = y + (py - y) * k, bx = x + (nx - x) * k, by = y + (ny - y) * k;
        i ? c.lineTo(ax, ay) : c.moveTo(ax, ay); c.quadraticCurveTo(x, y, bx, by);
      }
      c.closePath();
    };
  }
  function paintStar(c, x, y, S, face) {
    c.save(); c.translate(x, y);
    const P = roundStarP(S), p = starPts(S * 0.97, 0.52), L = -2.2;
    drop(c, P, 'rgba(60,20,0,0.5)', S * 0.08, 0, S * 0.04);
    fillP(c, P, face ? '#ffcc1a' : '#f0b000');
    within(c, P, c => {
      for (let i = 0; i < 10; i += 2) for (const side of [-1, 1]) { // two faces per arm
        const [tx, ty] = p[i], [vx, vy] = p[(i + side + 10) % 10], ma = Math.atan2((ty + vy) / 2, (tx + vx) / 2), br = Math.cos(ma - L);
        c.beginPath(); c.moveTo(0, S * 0.04); c.lineTo(tx * 1.1, ty * 1.1); c.lineTo(vx * 1.15, vy * 1.15); c.closePath();
        c.fillStyle = br > 0 ? `rgba(255,252,210,${0.55 * br})` : `rgba(170,70,0,${-0.5 * br})`; c.fill();
      }
      c.fillStyle = rad(c, 0, 0, S * 0.15, S * 1.05, ['rgba(255,255,230,0.35)', 'rgba(255,255,230,0)', 'rgba(150,60,0,0.35)']); c.fillRect(-S, -S, S * 2, S * 2);
    });
    inner(c, P, 'rgba(255,250,215,0.9)', S * 0.05, S * 0.025, S * 0.03);
    inner(c, P, 'rgba(150,55,0,0.8)', S * 0.08, -S * 0.03, -S * 0.04);
    c.lineWidth = S * 0.045; c.strokeStyle = face ? '#e07a00' : '#c06800'; c.beginPath(); P(c); c.stroke();
    spec(c, -S * 0.42, -S * 0.36, S * 0.2, S * 0.09, -0.6, 0.85);
    if (face) for (const ex of [-0.15, 0.15]) {
      c.fillStyle = '#121010'; c.beginPath(); c.ellipse(ex * S, -S * 0.02, S * 0.065, S * 0.17, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.ellipse(ex * S - S * 0.015, -S * 0.1, S * 0.022, S * 0.045, 0, 0, TAU); c.fill();
    }
    c.restore();
  }
  def('powerStar', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A), tint = Tint();
    const glints = Array.from({ length: 7 }, () => ({ a: R(0, TAU), d: R(1.2, 1.9), ph: R(0, TAU), sp: R(1, 2) }));
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, S = g.ch * 0.24, x = sideX(g, s, 0.3), y = g.cy - g.ch * 0.03 + Math.sin(t * 2) * g.ch * 0.03;
        const hue = (t * 120) % 360, sx = Math.cos(t * 1.5), B = S * 2.3;
        const front = art('front', B, B, c => paintStar(c, B / 2, B / 2, S, true)), back = art('back', B, B, c => paintStar(c, B / 2, B / 2, S, false));
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = rad(c, x, y, S * 0.3, S * 2.3, [`hsla(${hue},100%,70%,${0.45 * f})`, `hsla(${(hue + 90) % 360},100%,60%,${0.18 * f})`, 'hsla(0,0%,0%,0)']);
        c.beginPath(); c.arc(x, y, S * 2.3, 0, TAU); c.fill();
        c.globalCompositeOperation = 'source-over';
        put(c, sx > 0 ? front : back, x, y, B, B, 0, Math.max(0.06, Math.abs(sx)), 1, f);
        c.globalCompositeOperation = 'lighter'; // the rainbow flash running over it
        put(c, tint(front, `hsl(${hue},100%,60%)`), x, y, B, B, 0, Math.max(0.06, Math.abs(sx)), 1, 0.4 * f);
        for (const gl of glints) star4(c, x + Math.cos(gl.a + t * 0.3) * S * gl.d, y + Math.sin(gl.a + t * 0.3) * S * gl.d, 18 * K, f * Math.max(0, Math.sin(t * gl.sp + gl.ph)) ** 4, '#fff6c8');
        c.globalCompositeOperation = 'source-over';
      },
    };
  });

  /* =================================================================
     13  Zootopia 2 — a big polished ZPD badge catching the light
     ================================================================= */
  function shieldPath(c, x, y, S) {
    c.moveTo(x, y - S * 0.9); c.quadraticCurveTo(x + S * 0.18, y - S * 0.98, x + S * 0.36, y - S * 0.86); c.quadraticCurveTo(x + S * 0.54, y - S * 0.98, x + S * 0.74, y - S * 0.9);
    c.quadraticCurveTo(x + S * 0.8, y - S * 0.2, x + S * 0.62, y + S * 0.3); c.quadraticCurveTo(x + S * 0.4, y + S * 0.75, x, y + S);
    c.quadraticCurveTo(x - S * 0.4, y + S * 0.75, x - S * 0.62, y + S * 0.3); c.quadraticCurveTo(x - S * 0.8, y - S * 0.2, x - S * 0.74, y - S * 0.9);
    c.quadraticCurveTo(x - S * 0.54, y - S * 0.98, x - S * 0.36, y - S * 0.86); c.quadraticCurveTo(x - S * 0.18, y - S * 0.98, x, y - S * 0.9); c.closePath();
  }
  function arcText(c, str, x, y, r, a0, a1, size, col) {
    c.save(); c.font = `bold ${size}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col;
    const n = str.length;
    for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * (i + 0.5) / n; c.save(); c.translate(x + Math.cos(a) * r, y + Math.sin(a) * r); c.rotate(a + (a1 > a0 ? Math.PI / 2 : -Math.PI / 2)); c.fillText(str[i], 0, 0); c.restore(); }
    c.restore();
  }
  function paintBadge(c, x, y, S) {
    const rnd = rng(23), P = c => shieldPath(c, x, y, S), Pin = c => shieldPath(c, x, y + S * 0.02, S * 0.86);
    drop(c, P, 'rgba(0,0,0,0.55)', S * 0.08, S * 0.03, S * 0.06);
    // gold body: a raised, polished rim and a recessed, engine-turned field
    fillP(c, P, lin(c, x - S, y - S, x + S, y + S, ['#5a3c0a', '#f6dd8a', '#b8892a', '#fff3c4', '#8a6418', '#e8c25a', '#6a4a10']));
    inner(c, P, 'rgba(255,245,200,0.9)', S * 0.03, S * 0.012, S * 0.015);
    inner(c, P, 'rgba(60,35,0,0.7)', S * 0.04, -S * 0.012, -S * 0.015);
    fillP(c, Pin, lin(c, x - S, y - S, x + S, y + S, ['#8a6418', '#e8c25a', '#b8892a', '#f6dd8a', '#a07a20']));
    within(c, Pin, c => { // guilloché: fine engraved rays
      c.strokeStyle = 'rgba(90,60,10,0.35)'; c.lineWidth = S * 0.006;
      for (let i = 0; i < 90; i++) { const a = (i / 90) * TAU; c.beginPath(); c.moveTo(x, y - S * 0.1); c.lineTo(x + Math.cos(a) * S * 1.2, y - S * 0.1 + Math.sin(a) * S * 1.2); c.stroke(); }
      c.strokeStyle = 'rgba(255,240,190,0.25)'; for (let i = 0; i < 90; i++) { const a = ((i + 0.5) / 90) * TAU; c.beginPath(); c.moveTo(x, y - S * 0.1); c.lineTo(x + Math.cos(a) * S * 1.2, y - S * 0.1 + Math.sin(a) * S * 1.2); c.stroke(); }
    });
    inner(c, Pin, 'rgba(50,30,0,0.75)', S * 0.035, S * 0.012, S * 0.016);
    inner(c, Pin, 'rgba(255,240,190,0.6)', S * 0.02, -S * 0.008, -S * 0.01);
    // blue enamel ring with lettering, and a raised star in the middle
    const my = y - S * 0.1, R1 = S * 0.46, R0 = S * 0.31;
    c.beginPath(); c.arc(x, my, R1 + S * 0.035, 0, TAU); c.fillStyle = metal(c, x - R1, my - R1, x + R1, my + R1, GOLD); c.fill();
    c.beginPath(); c.arc(x, my, R1, 0, TAU); c.arc(x, my, R0, 0, TAU, true); c.fillStyle = rad(c, x, my, R0, R1, ['#123a8a', '#2f6bc0', '#0e2a6a']); c.fill();
    spec(c, x - R1 * 0.5, my - R1 * 0.62, R1 * 0.4, R1 * 0.1, -0.5, 0.5);
    arcText(c, 'ZOOTOPIA', x, my, (R0 + R1) / 2, -Math.PI * 0.86, -Math.PI * 0.14, S * 0.085, '#f6dd8a');
    arcText(c, 'POLICE DEPT', x, my, (R0 + R1) / 2, Math.PI * 0.88, Math.PI * 0.12, S * 0.075, '#f6dd8a');
    for (const a of [Math.PI, 0]) { c.fillStyle = '#f6dd8a'; c.beginPath(); c.arc(x + Math.cos(a) * (R0 + R1) / 2, my, S * 0.018, 0, TAU); c.fill(); }
    c.beginPath(); c.arc(x, my, R0, 0, TAU); c.fillStyle = rad(c, x, my, 0, R0, ['#fff1bd', '#d9a83a', '#8a6418']); c.fill();
    c.lineWidth = S * 0.02; c.strokeStyle = '#6a4a10'; c.stroke();
    paintStar(c, x, my + S * 0.005, R0 * 0.82, false);
    // ribbon banner
    const by = y + S * 0.5, bw = S * 0.5, bh = S * 0.15;
    for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(x + sd * bw * 0.86, by - bh * 0.35); c.lineTo(x + sd * bw * 1.18, by - bh * 0.2); c.lineTo(x + sd * bw * 1.05, by + bh * 0.3); c.lineTo(x + sd * bw * 1.2, by + bh * 0.75); c.lineTo(x + sd * bw * 0.86, by + bh * 0.6); c.closePath(); c.fillStyle = '#8a6418'; c.fill(); }
    const rb = c => { c.moveTo(x - bw, by - bh * 0.5); c.quadraticCurveTo(x, by - bh * 0.85, x + bw, by - bh * 0.5); c.lineTo(x + bw, by + bh * 0.5); c.quadraticCurveTo(x, by + bh * 0.15, x - bw, by + bh * 0.5); c.closePath(); };
    fillP(c, rb, lin(c, 0, by - bh, 0, by + bh, ['#fff3c4', '#e8c25a', '#a07a20']));
    inner(c, rb, 'rgba(70,40,0,0.6)', S * 0.02, 0, -S * 0.01);
    c.font = `bold ${S * 0.13}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(255,245,200,0.7)'; c.fillText('Z P D', x, by - bh * 0.1 + S * 0.006); c.fillStyle = '#3a2606'; c.fillText('Z P D', x, by - bh * 0.1);
    speckle(c, rnd, x - S * 0.7, y - S, S * 1.4, S * 2, 40, ['rgba(255,255,255,0.5)'], 0.3, 0.8);
  }
  def('badge', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, S = g.ch * 0.27, x = sideX(g, s, 0.3), y = g.cy + Math.sin(t * 1.2) * g.ch * 0.015;
        const tilt = Math.cos(Math.sin(t * 0.6) * 0.45), B = S * 2.3, badge = art('badge', B, B, c => paintBadge(c, B / 2, B / 2, S));
        c.globalCompositeOperation = 'lighter'; glow(c, x, y, S * 1.9, '#ffd36b', 0.16 * f); c.globalCompositeOperation = 'source-over';
        put(c, badge, x, y, B, B, 0, tilt, 1, f);
        // sweeping glint
        c.save(); c.translate(x, y); c.scale(tilt, 1); c.translate(-x, -y); c.beginPath(); shieldPath(c, x, y, S); c.clip(); c.globalCompositeOperation = 'lighter';
        const u = ((t % 4.5) / 1.3) * 2.4 - 1.2, bx = x + u * S * 1.4;
        c.fillStyle = lin(c, bx - S * 0.25, 0, bx + S * 0.25, 0, ['rgba(255,255,255,0)', `rgba(255,250,225,${0.6 * f})`, 'rgba(255,255,255,0)']);
        c.beginPath(); c.moveTo(bx - S * 0.15, y - S * 1.1); c.lineTo(bx + S * 0.15, y - S * 1.1); c.lineTo(bx - S * 0.45, y + S * 1.1); c.lineTo(bx - S * 0.75, y + S * 1.1); c.closePath(); c.fill();
        c.restore();
        const gt = (t % 4.5) - 1.35; if (gt > 0 && gt < 0.5) { c.globalCompositeOperation = 'lighter'; star4(c, x + S * 0.55 * tilt, y - S * 0.75, S * 0.28, f * Math.sin((gt / 0.5) * Math.PI)); }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      },
    };
  });

  /* =================================================================
     16  Puss in Boots: The Last Wish — the Wishing Star streaks past
     ================================================================= */
  def('wishingStar', A => {
    let t = 0, cm = null, next = 0.8; const dust = [], art = Art(A);
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K;
        if (!cm && !this.ending && (next -= dt) <= 0) {
          const d = Math.random() < 0.5 ? 1 : -1;
          cm = { age: 0, dur: R(5, 6), d, x0: d > 0 ? -0.12 * g.W : 1.12 * g.W, y0: g.top + g.ch * R(0.04, 0.12), x1: d > 0 ? 1.12 * g.W : -0.12 * g.W, y1: g.top + g.ch * R(0.3, 0.42), hist: [] };
        }
        if (cm) {
          cm.age += dt; const u = cm.age / cm.dur;
          const x = lerp(cm.x0, cm.x1, u), y = lerp(cm.y0, cm.y1, u) - Math.sin(u * Math.PI) * g.ch * 0.1;
          cm.hist.push([x, y]); if (cm.hist.length > 80) cm.hist.shift();
          if (A.gpu) {
            for (let i = every(this, 'head', 40, dt); i-- > 0;) A.gpu.emit('glow', { x, y, life: 0.25, size: g.ch * R(0.12, 0.18), color: '#ffe6a8', intensity: 1.1 * this.fa });
            for (let i = every(this, 'wake', 90, dt); i-- > 0;) A.gpu.emit('spark', { x: x + R(-12, 12) * K, y: y + R(-12, 12) * K, vx: R(-30, 30) * K, vy: R(10, 50) * K, gy: 30 * K, drag: 0.6, turb: 20 * K, life: R(1.2, 2.6), size: R(1.5, 3) * K, color: pick(['#ffd36b', '#fff1c2', '#ffb070']), intensity: 2.6 * this.fa });
          } else if (Math.random() < dt * 40) dust.push({ x: x + R(-10, 10) * K, y: y + R(-10, 10) * K, vy: R(10, 40) * K, vx: R(-15, 15) * K, age: 0, life: R(1.5, 3), ph: R(0, TAU) });
          if (u >= 1) { cm = null; next = R(1.2, 2.5); }
        }
        for (let i = dust.length - 1; i >= 0; i--) { const p = dust[i]; p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.age > p.life) dust.splice(i, 1); }
      },
      draw() {
        const g = G(A), c = pen(A, 'lighter'), f = this.fa, K = g.K;
        for (const p of dust) glow(c, p.x, p.y, 7 * K, '#ffe6a8', f * (1 - p.age / p.life) * (0.5 + 0.5 * Math.sin(t * 9 + p.ph)));
        if (!cm || cm.hist.length < 3) return;
        const h = cm.hist, n = h.length, [hx, hy] = h[n - 1];
        for (const [col, wk, off] of [['255,214,120', 1, 0], ['255,170,200', 0.45, 7], ['150,200,255', 0.45, -7]]) {
          for (let i = 1; i < n; i++) {
            const k = i / n; c.globalAlpha = f * k * k * 0.9; c.strokeStyle = `rgb(${col})`; c.lineWidth = g.ch * 0.045 * k * wk;
            c.beginPath(); c.moveTo(h[i - 1][0], h[i - 1][1] + off * K * (1 - k)); c.lineTo(h[i][0], h[i][1] + off * K * (1 - k)); c.stroke();
          }
        }
        c.globalAlpha = 1;
        glow(c, hx, hy, g.ch * 0.2, '#ffd36b', 0.55 * f);
        glow(c, hx, hy, g.ch * 0.06, '#ffffff', f);
        const SR = g.ch * 0.045, core = art('core', SR * 2.4, SR * 2.4, c => { c.translate(SR * 1.2, SR * 1.2); c.beginPath(); starPts(SR, 0.42).forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); c.fillStyle = rad(c, 0, 0, 0, SR, ['#ffffff', '#fff4c8', '#ffcf5a', '#ff9a2a']); c.fill(); });
        put(c, core, hx, hy, SR * 2.4, SR * 2.4, t * 1.6, 1, 1, f);
        for (let i = 0; i < 4; i++) {
          const a = t * 0.8 + (i * Math.PI) / 2, l = g.ch * (i % 2 ? 0.1 : 0.16);
          c.strokeStyle = lin(c, hx, hy, hx + Math.cos(a) * l, hy + Math.sin(a) * l, [`rgba(255,250,230,${f})`, 'rgba(255,220,150,0)']);
          c.lineWidth = 3 * K; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.cos(a) * l, hy + Math.sin(a) * l); c.stroke();
        }
      },
    };
  });

  /* =================================================================
     17  Masters of the Universe — "By the power of Grayskull!"
     ================================================================= */
  /* the Power Sword (after the reference prop): a broad mirror-chrome blade with a diamond section (one face bright, one in
     shadow), straight edges that run two-thirds of the way then taper long to the point; a silver crossguard of two open
     square frames, engraved, with a point running up the blade; a tan leather grip bound in a spiral; a silver cap pommel */
  function swordBladeP(x, tip, guard, bw) { const sh = tip + bw * 1.15; return c => { c.moveTo(x, tip); c.lineTo(x + bw * 0.34, sh); c.lineTo(x + bw * 0.5, guard); c.lineTo(x - bw * 0.5, guard); c.lineTo(x - bw * 0.34, sh); c.closePath(); }; }
  const CHROME = ['#2a2c34', '#f4f6fa', '#9aa0ac', '#ffffff', '#5a5e6a', '#d8dce4', '#1a1c22'];
  function paintSword(c, x, tip, guard, bw, gw, gripL) {
    const rnd = rng(3), blade = swordBladeP(x, tip, guard, bw), L = guard - tip, sh = tip + bw * 1.15;
    // blade: the left face bright chrome, the right face darker, a hard ridge between; sky and ground reflected in bands down its length
    fillP(c, blade, lin(c, x - bw * 0.5, 0, x + bw * 0.5, 0, ['#c8ccd8', [0.06, '#ffffff'], [0.25, '#dfe2ea'], [0.42, '#f6f7fb'], [0.5, '#ffffff'], [0.505, '#6a6e7c'], [0.65, '#8a8e9c'], [0.85, '#4a4e5c'], [0.94, '#9aa0b0'], [1, '#2a2c36']]));
    within(c, blade, c => {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = lin(c, 0, tip, 0, guard, ['#ffffff', [0.18, '#c8c4dc'], [0.3, '#ffffff'], [0.48, '#8a86a4'], [0.56, '#ffffff'], [0.74, '#b4b0cc'], [0.86, '#ffffff'], '#9894b4']); c.fillRect(x - bw, tip, bw * 2, L);
      c.globalCompositeOperation = 'source-over';
      grain(c, rnd, x - bw * 0.5, tip, bw, L, 30, 'rgba(255,255,255,0.08)', 0.6, 0.002, Math.PI / 2);
      // the ridge: the bevels meet in a hard line down the middle, converging to the point
      c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = Math.max(0.8, bw * 0.025); c.beginPath(); c.moveTo(x - bw * 0.01, tip + bw * 0.2); c.lineTo(x - bw * 0.01, guard); c.stroke();
      c.strokeStyle = 'rgba(20,22,30,0.55)'; c.lineWidth = Math.max(0.6, bw * 0.018); c.beginPath(); c.moveTo(x + bw * 0.015, tip + bw * 0.2); c.lineTo(x + bw * 0.015, guard); c.stroke();
      // the taper bevels catching light across the point
      c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.moveTo(x, tip); c.lineTo(x - bw * 0.34, sh); c.lineTo(x - bw * 0.22, sh + bw * 0.1); c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.moveTo(x, tip); c.lineTo(x + bw * 0.34, sh); c.lineTo(x + bw * 0.22, sh + bw * 0.1); c.closePath(); c.fill();
      // edge bevels: a thin bright line inside each edge
      c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = Math.max(0.6, bw * 0.02);
      c.beginPath(); c.moveTo(x - bw * 0.24, sh + bw * 0.15); c.lineTo(x - bw * 0.4, guard); c.moveTo(x + bw * 0.24, sh + bw * 0.15); c.lineTo(x + bw * 0.4, guard); c.stroke();
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) { const yy = tip + L * (0.1 + rnd() * 0.8); glow(c, x - bw * 0.25, yy, bw * (0.3 + rnd() * 0.4), '#ffffff', 0.35); }
      c.globalCompositeOperation = 'source-over';
    });
    c.lineWidth = Math.max(0.7, bw * 0.025); c.strokeStyle = 'rgba(20,22,30,0.75)'; c.beginPath(); blade(c); c.stroke();
    // grip: tan leather, a spiral wrap, silver ferrules
    const gy = guard + bw * 0.8, gr = c => { c.moveTo(x - bw * 0.27, gy); c.lineTo(x + bw * 0.27, gy); c.lineTo(x + bw * 0.3, gy + gripL); c.lineTo(x - bw * 0.3, gy + gripL); c.closePath(); };
    fillP(c, gr, lin(c, x - bw * 0.27, 0, x + bw * 0.27, 0, ['#5a2a10', '#c8743a', '#e8a060', '#a85a26', '#3a1806']));
    within(c, gr, c => { for (let yy = gy - bw; yy < gy + gripL + bw; yy += bw * 0.3) {
      c.fillStyle = lin(c, 0, yy, 0, yy + bw * 0.3, ['rgba(40,14,0,0.6)', 'rgba(255,210,160,0.18)', 'rgba(40,14,0,0.35)']);
      c.beginPath(); c.moveTo(x - bw * 0.4, yy); c.lineTo(x + bw * 0.4, yy + bw * 0.2); c.lineTo(x + bw * 0.4, yy + bw * 0.42); c.lineTo(x - bw * 0.4, yy + bw * 0.24); c.closePath(); c.fill(); } });
    const ferrule = (y0, h) => { const P = c => c.rect(x - bw * 0.3, y0, bw * 0.6, h); fillP(c, P, lin(c, x - bw * 0.3, 0, x + bw * 0.3, 0, CHROME)); c.strokeStyle = 'rgba(20,22,30,0.6)'; c.lineWidth = Math.max(0.6, bw * 0.02); c.strokeRect(x - bw * 0.3, y0, bw * 0.6, h); };
    ferrule(gy - bw * 0.12, bw * 0.2); ferrule(gy + gripL - bw * 0.08, bw * 0.2);
    // crossguard: a central block, and on each side an open square frame with concave sides and spurred corners
    const SIL = lin(c, x - gw, guard - bw * 1.6, x + gw, guard + bw * 1.4, ['#f8f9fc', '#9ca2ae', '#e2e5ec', '#5a5e6a', '#c8ccd6', '#2a2c34']);
    const frame = sd => { const ix = x + sd * bw * 0.6, ox = x + sd * bw * 1.85, t = bw * 0.26;
      const outer = [[ix, guard - bw * 0.72], [ox + sd * bw * 0.12, guard - bw * 1.32], [ox, guard + bw * 1.0], [ix, guard + bw * 0.62]];
      const ring = (pts, k) => c => { c.moveTo(pts[0][0], pts[0][1]); for (let i = 0; i < 4; i++) { const p0 = pts[i], p1 = pts[(i + 1) % 4], mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, cx0 = x + sd * bw * 1.2, cy0 = guard - bw * 0.15; c.quadraticCurveTo(lerp(mx, cx0, k), lerp(my, cy0, k), p1[0], p1[1]); } c.closePath(); };
      const inset = outer.map(([px, py]) => { const cx0 = x + sd * bw * 1.2, cy0 = guard - bw * 0.15, d = Math.hypot(px - cx0, py - cy0); return [px + (cx0 - px) / d * t * 1.6, py + (cy0 - py) / d * t * 1.6]; });
      const mid = outer.map((p, i) => [(p[0] + inset[i][0]) / 2, (p[1] + inset[i][1]) / 2]);
      return { P: c => { ring(outer, 0.22)(c); ring(inset, 0.3)(c); }, M: ring(mid, 0.26), corners: outer.slice(1, 3) }; };
    for (const sd of [-1, 1]) { const { P, M, corners } = frame(sd);
      c.save(); c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = bw * 0.4; c.shadowOffsetY = bw * 0.2; c.fillStyle = SIL; c.beginPath(); P(c); c.fill('evenodd'); c.restore();
      // the engraved band: a dark channel round the middle of the frame, curls inlaid along it
      c.save(); c.beginPath(); P(c); c.clip('evenodd');
      c.strokeStyle = 'rgba(40,42,52,0.45)'; c.lineWidth = bw * 0.1; c.beginPath(); M(c); c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = Math.max(0.5, bw * 0.02); c.stroke();
      c.strokeStyle = 'rgba(40,42,52,0.6)'; c.lineWidth = Math.max(0.5, bw * 0.02); for (let k = 0; k < 14; k++) { const px = lerp(x + sd * bw * 0.7, x + sd * bw * 1.85, rnd()), py = lerp(guard - bw * 1.2, guard + bw * 0.9, rnd()); c.beginPath(); c.arc(px, py, bw * 0.05, rnd() * TAU, rnd() * TAU + 3.5); c.stroke(); }
      c.restore();
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = Math.max(0.6, bw * 0.025); c.beginPath(); P(c); c.stroke();
      c.strokeStyle = 'rgba(20,22,30,0.55)'; c.lineWidth = Math.max(0.6, bw * 0.018); c.stroke();
      // spurs at the outer corners
      for (const [px, py] of corners) { c.beginPath(); c.arc(px, py, bw * 0.14, 0, TAU); c.fillStyle = rad(c, px, py, 0, bw * 0.14, ['#ffffff', '#a8aeba', '#3a3c46'], px - bw * 0.05, py - bw * 0.05); c.fill(); } }
    // the central block, and its point running up onto the blade
    const blk = c => { c.moveTo(x - bw * 0.62, guard - bw * 0.8); c.lineTo(x - bw * 0.22, guard - bw * 0.9); c.lineTo(x, guard - bw * 2.0); c.lineTo(x + bw * 0.22, guard - bw * 0.9); c.lineTo(x + bw * 0.62, guard - bw * 0.8); c.lineTo(x + bw * 0.62, guard + bw * 0.72); c.lineTo(x - bw * 0.62, guard + bw * 0.72); c.closePath(); };
    drop(c, blk, 'rgba(0,0,0,0.55)', bw * 0.3, 0, bw * 0.15); fillP(c, blk, lin(c, x - bw * 0.62, 0, x + bw * 0.62, 0, ['#e8ebf2', '#ffffff', '#a8aeba', '#5a5e6a', '#2a2c34']));
    c.strokeStyle = 'rgba(30,32,40,0.7)'; c.lineWidth = Math.max(0.6, bw * 0.03); c.beginPath(); c.moveTo(x, guard - bw * 1.6); c.lineTo(x, guard + bw * 0.5); c.moveTo(x - bw * 0.45, guard - bw * 0.3); c.lineTo(x + bw * 0.45, guard - bw * 0.3); c.moveTo(x - bw * 0.45, guard + bw * 0.3); c.lineTo(x + bw * 0.45, guard + bw * 0.3); c.stroke();
    c.strokeStyle = 'rgba(20,22,30,0.7)'; c.lineWidth = Math.max(0.6, bw * 0.025); c.beginPath(); blk(c); c.stroke();
    // pommel: a flared silver cap with a ball
    const py = gy + gripL + bw * 0.12, pm = c => { c.moveTo(x - bw * 0.28, py); c.lineTo(x + bw * 0.28, py); c.quadraticCurveTo(x + bw * 0.5, py + bw * 0.25, x + bw * 0.42, py + bw * 0.5); c.lineTo(x - bw * 0.42, py + bw * 0.5); c.quadraticCurveTo(x - bw * 0.5, py + bw * 0.25, x - bw * 0.28, py); c.closePath(); };
    fillP(c, pm, lin(c, x - bw * 0.5, 0, x + bw * 0.5, 0, CHROME)); c.strokeStyle = 'rgba(20,22,30,0.6)'; c.lineWidth = Math.max(0.6, bw * 0.02); c.beginPath(); pm(c); c.stroke();
    c.beginPath(); c.arc(x, py + bw * 0.68, bw * 0.24, 0, TAU); c.fillStyle = rad(c, x, py + bw * 0.68, 0, bw * 0.24, ['#ffffff', '#b8bcc8', '#3a3c46'], x - bw * 0.08, py + bw * 0.6); c.fill();
  }
  def('powerSword', (A, o) => {
    const s = sideOf(o); let t = 0, next = o.first ?? 1.2, strike = null, charge = 0, crawl = [], flood = 0; const art = Art(A);
    const SZ = o.size ?? 0.86, EV = o.every || [2.4, 3.8];
    const geom = g => { const Hs = g.ch * SZ, x = sideX(g, s, o.k ?? 0.3), tip = g.top + g.ch * (o.top ?? 0.06); return { Hs, x, tip, guard: tip + Hs * (o.blade ?? 0.64), bw: g.ch * 0.045 * SZ / 0.86 * (o.wide ?? 1) }; };
    /* the logo gimmick (o.flood): the strike's power arcs from the sword's tip into the monogram and floods the letters with light */
    let svg = null;
    if (o.flood) {
      const NS = 'http://www.w3.org/2000/svg', host = document.querySelector('.props'), el = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent?.appendChild(e); return e; };
      const root = el('g', { class: 'fx-grayskull', opacity: 0 }, host);
      root.innerHTML = '<defs><filter id="gs-blur" filterUnits="userSpaceOnUse" x="-200" y="-200" width="1700" height="1500"><feGaussianBlur stdDeviation="16"/></filter></defs>';
      const ds = ['mN', 'mTs', 'mTb'].map(id => document.getElementById(id).getAttribute('d'));
      const halo = el('g', { filter: 'url(#gs-blur)' }, root); ds.forEach(d => el('path', { d, fill: 'none', stroke: '#b07bff', 'stroke-width': 46 }, halo));
      const fillG = el('g', {}, root); ds.forEach(d => el('path', { d, fill: '#efe4ff' }, fillG));
      svg = { root, halo, fillG };
    }
    if (import.meta.env?.DEV && o.flood) window.__power = () => { next = 0; };
    return {
      update(dt) {
        t += dt; charge = Math.max(0, charge - dt * 0.45); flood = Math.max(0, flood - dt * 0.42); const g = G(A), K = g.K, q = geom(g);
        if (svg) { const k = flood * flood * this.fa, pulse = 0.85 + 0.15 * Math.sin(t * 40); svg.root.setAttribute('opacity', (Math.min(1, k * 1.3) * pulse).toFixed(3)); svg.fillG.setAttribute('opacity', Math.min(1, flood * 1.6 - 0.2).toFixed(3)); }
        if (strike) { strike.age += dt; if (strike.age > 0.45) strike = null; }
        if (!strike && !this.ending && (next -= dt) <= 0) {
          next = R(EV[0], EV[1]);
          const sx0 = q.x + R(-0.15, 0.15) * g.W;
          if (o.flood) { flood = 1; PS_STRIKE.n++; const z = A.logo(); if (A.gpu) for (let k = 0; k < 2; k++) A.gpu.bolt(q.x, q.tip + q.bw * 2, z.x + R(-0.3, 0.3) * z.rx, z.y + R(-0.3, 0.3) * z.ry, { color: '#d6b6ff', width: 22 * K, life: 0.45, forks: 2, rough: 0.28, intensity: 1.5 }); A.gpu?.emit('glow', { x: z.x, y: z.y, life: 0.8, size: g.ch * 0.7, color: '#c8a8ff', intensity: 1.6 }); }
          if (A.gpu) {
            strike = { age: 0, b: [] };
            A.gpu.bolt(sx0, g.top - 20 * K, q.x, q.tip, { color: '#d6b6ff', width: 50 * K, life: 0.5, forks: 3, rough: 0.22, intensity: 1.7 });
            A.gpu.emit('glow', { x: q.x, y: q.tip, life: 0.6, size: g.ch * 0.45, color: '#e8d6ff', intensity: 3 });
          } else strike = { age: 0, b: bolt(sx0, g.top - 20 * K, q.x, q.tip, 3, 0.22) };
          charge = 1; A.burst(q.x, q.tip, { c: ['#e8d6ff', '#ffffff', '#b07bff'], n: [24, 34], g: 200, speed: [150, 420] });
        }
        for (const a of crawl) a.age += dt; crawl = crawl.filter(a => a.age < 0.1);
        if (charge > 0.15 && Math.random() < dt * 30 * charge) {
          const v0 = R(0, 0.95), v1 = clamp(v0 + R(-0.15, 0.15), 0, 1), side = Math.random() < 0.5 ? -1 : 1;
          const y0 = lerp(q.tip, q.guard, v0), y1 = lerp(q.tip, q.guard, v1);
          if (A.gpu) A.gpu.bolt(q.x + side * q.bw * v0 * 0.6, y0, q.x + side * q.bw * (0.6 + R(0, 1.2)), y1, { color: '#d6b6ff', width: 12 * K, life: 0.12, forks: 0, rough: 0.4 });
          else crawl.push({ pts: boltPts(q.x + side * q.bw * v0 * 0.6, y0, q.x + side * q.bw * (0.6 + R(0, 1.2)), y1, 0.4, 4), age: 0 });
        }
        if (A.gpu && charge > 0.05) for (let i = 0; i < 2; i++) A.gpu.emit('glow', { x: q.x + R(-0.3, 0.3) * q.bw, y: lerp(q.tip, q.guard, Math.random()), life: 0.15, size: q.bw * R(2.5, 4), color: '#cfa8ff', intensity: 0.7 * charge * charge * this.fa });
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, q = geom(g), { x, tip, guard, bw } = q, ch = charge;
        const gw = g.ch * 0.15 * SZ / 0.86, gripL = g.ch * 0.13 * SZ / 0.86, aw = gw * 2.3, ah = guard - tip + bw * 2.2 + gripL + bw * 0.6, ax = aw / 2, ay = bw * 0.1; // art box, tip at (ax, ay)
        const sword = art('sword', aw, ah, c => paintSword(c, ax, ay, ay + guard - tip, bw, gw, gripL));
        const hot = art('hot', aw, ah, c => { // the blade filled with light, for the charge
          const P = swordBladeP(ax, ay, ay + guard - tip, bw);
          fillP(c, P, lin(c, ax - bw * 0.5, 0, ax + bw * 0.5, 0, ['#b07bff', '#f4eaff', '#ffffff', '#f4eaff', '#b07bff']));
        });
        c.globalCompositeOperation = 'lighter';
        glow(c, x, (tip + guard) / 2, g.ch * 0.6, '#9b59ff', (0.12 + 0.25 * ch * ch) * f);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        c.drawImage(sword, x - ax, tip - ay, aw, ah);
        // the charge: the blade itself turns to light
        c.globalCompositeOperation = 'lighter';
        if (ch > 0.02) {
          c.globalAlpha = f * ch * ch * 0.7; c.drawImage(hot, x - ax, tip - ay, aw, ah); c.globalAlpha = 1;
          glow(c, x, tip, g.ch * 0.18 * ch, '#ffffff', ch * ch * f);
          if (!A.gpu) { c.strokeStyle = `rgba(220,200,255,${0.5 * ch * f})`; c.lineWidth = bw * (0.6 + 1.4 * ch); c.beginPath(); c.moveTo(x, tip); c.lineTo(x, guard); c.stroke(); }
        }
        glow(c, x, guard, bw * 1.4, '#e0d0ff', 0.5 * ch * f); // the guard catches the lightning
        for (const a of crawl) drawBolt(c, a.pts, '#d6b6ff', 1.6, K, f);
        if (strike) {
          const k = strike.age < 0.08 || (strike.age > 0.14 && strike.age < 0.22) ? 1 : 0.45, fade = 1 - strike.age / 0.45;
          strike.b.forEach((pts, i) => drawBolt(c, pts, '#d6b6ff', i ? 2.2 : 5, K, k * fade * f));
          c.globalAlpha = 0.18 * fade * f; c.fillStyle = '#e8d6ff'; c.fillRect(0, 0, g.W, g.H); c.globalAlpha = 1;
        }
        c.globalCompositeOperation = 'source-over';
      },
      dispose() { svg?.root.remove(); },
    };
  });

  /* =================================================================
     18  Dungeons & Dragons — a torrent of dragon fire across the sky
     ================================================================= */
  /* the dragon (facing +x, mouth at the origin): a horned, armoured head with jaws open, a neck
     curving back off-screen, frills and scales; lit from below by its own fire */
  function paintDragon(c, ox, oy, H) {
    const rnd = rng(157), X = u => ox + u * H, Y = v => oy + v * H;
    const neck = c => { c.moveTo(X(-0.55), Y(-0.22)); c.bezierCurveTo(X(-1.0), Y(-0.45), X(-1.45), Y(-0.9), X(-1.7), Y(-1.5)); c.lineTo(X(-2.4), Y(-1.5)); c.lineTo(X(-2.4), Y(0.5)); c.bezierCurveTo(X(-1.7), Y(0.3), X(-1.1), Y(0.35), X(-0.5), Y(0.18)); c.closePath(); };
    const head = c => { // upper jaw/skull
      c.moveTo(X(0.02), Y(-0.05)); c.lineTo(X(-0.08), Y(-0.16)); c.quadraticCurveTo(X(-0.3), Y(-0.3), X(-0.55), Y(-0.36)); c.lineTo(X(-0.72), Y(-0.34)); c.quadraticCurveTo(X(-0.82), Y(-0.2), X(-0.7), Y(-0.05)); c.lineTo(X(-0.35), Y(-0.04)); c.closePath();
    };
    const jaw = c => { c.moveTo(X(-0.02), Y(0.1)); c.quadraticCurveTo(X(-0.2), Y(0.12), X(-0.42), Y(0.24)); c.lineTo(X(-0.62), Y(0.2)); c.quadraticCurveTo(X(-0.6), Y(0.08), X(-0.45), Y(0.04)); c.lineTo(X(-0.1), Y(0.04)); c.closePath(); };
    const hide = (P, y0, y1) => { fillP(c, P, lin(c, 0, Y(y0), 0, Y(y1), ['#2a1418', '#160a0c', '#0a0406'])); within(c, P, c => { for (let i = 0; i < 260; i++) { const sx = X(-2.4 + rnd() * 2.5), sy = Y(-1.5 + rnd() * 2), r = H * (0.012 + rnd() * 0.02); c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = H * 0.004; c.beginPath(); c.arc(sx, sy, r, 0.2, Math.PI - 0.2); c.stroke(); c.strokeStyle = 'rgba(120,60,50,0.18)'; c.beginPath(); c.arc(sx, sy - H * 0.003, r, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); } }); };
    hide(neck, -1.5, 0.5);
    for (let i = 0; i < 7; i++) { // neck frills
      const u = i / 7, px = -0.62 - u * 1.0, py = -0.3 - u * u * 1.1, a = -2.0 - u * 0.4;
      c.beginPath(); c.moveTo(X(px), Y(py)); c.lineTo(X(px + Math.cos(a) * 0.22), Y(py + Math.sin(a) * 0.22)); c.lineTo(X(px - 0.12), Y(py + 0.06)); c.closePath(); c.fillStyle = '#1a0a0c'; c.fill();
    }
    hide(jaw, 0, 0.25); hide(head, -0.36, 0);
    // horns sweeping back, brow, glowing eye, nostril, teeth
    for (const [hx, hy, l, w] of [[-0.6, -0.33, 0.6, 0.07], [-0.66, -0.28, 0.45, 0.05]]) {
      c.beginPath(); c.moveTo(X(hx + 0.06), Y(hy)); c.quadraticCurveTo(X(hx - l * 0.6), Y(hy - l * 0.35), X(hx - l), Y(hy - l * 0.2)); c.quadraticCurveTo(X(hx - l * 0.5), Y(hy - l * 0.12), X(hx - 0.04), Y(hy + w)); c.closePath();
      c.fillStyle = lin(c, X(hx), 0, X(hx - l), 0, ['#3a2a22', '#8a7058', '#c8b090']); c.fill();
    }
    c.beginPath(); c.ellipse(X(-0.48), Y(-0.24), H * 0.05, H * 0.022, -0.2, 0, TAU); c.fillStyle = rad(c, X(-0.48), Y(-0.24), 0, H * 0.05, ['#fff6c0', '#ffb030', '#a03008']); c.fill();
    c.fillStyle = '#050203'; c.beginPath(); c.ellipse(X(-0.47), Y(-0.24), H * 0.008, H * 0.02, 0, 0, TAU); c.fill();
    c.fillStyle = '#e8dcc0';
    for (let i = 0; i < 7; i++) { const u = 0.07 + i * 0.05 + (i % 2) * 0.01, l = i % 3 ? 0.04 : 0.07; c.beginPath(); c.moveTo(X(-u), Y(-0.045 + u * 0.02)); c.lineTo(X(-u - 0.01), Y(-0.045 + l)); c.lineTo(X(-u - 0.025), Y(-0.045 + u * 0.02)); c.fill(); c.beginPath(); c.moveTo(X(-u - 0.01), Y(0.055 + u * 0.1)); c.lineTo(X(-u - 0.02), Y(0.055 + u * 0.1 - l * 0.8)); c.lineTo(X(-u - 0.035), Y(0.06 + u * 0.1)); c.fill(); }
    // the fire's light: throat, jaw and the underside of everything
    const all = c => { neck(c); head(c); jaw(c); };
    inner(c, all, 'rgba(255,140,50,0.85)', H * 0.05, 0, -H * 0.035);
    inner(c, all, 'rgba(255,90,30,0.4)', H * 0.15, 0, -H * 0.06);
    c.fillStyle = rad(c, X(0), Y(0.03), 0, H * 0.35, ['rgba(255,230,150,0.9)', 'rgba(255,140,50,0.4)', 'rgba(255,90,30,0)']); c.beginPath(); c.moveTo(X(0.02), Y(-0.05)); c.lineTo(X(-0.4), Y(-0.04)); c.lineTo(X(-0.45), Y(0.04)); c.lineTo(X(-0.02), Y(0.1)); c.closePath(); c.fill();
  }
  def('dragonFire', A => {
    let t = 0, jet = null, next = 1; const art = Art(A);
    const fire = Fire(A, ['#ffffff', '#fff1a8', '#ffb04a', '#ff5a1a', '#7a1a08', '#2a0a04'], { buoy: 110, turb: 140, drag: 0.85, grow: 3.4, alpha: A.gpu ? 1.15 : 0.8, max: 900 });
    const big = A.gpu ? 1.8 : 1; // GPU puffs are softer-edged, so the jet needs bigger ones to read as a torrent
    const mouth = (g, sd) => [sd < 0 ? 0.14 * g.W : 0.86 * g.W, g.top + g.ch * 0.19];
    const aim = j => { const sweep = lerp(0.2, -0.1, sm(0, j.dur, j.age)); return (j.sd < 0 ? 0 : Math.PI) + (j.sd < 0 ? sweep : -sweep); };
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K;
        if (!jet && !this.ending && (next -= dt) <= 0) { const sd = Math.random() < 0.5 ? -1 : 1; jet = { age: 0, dur: 3.2, sd, acc: 0 }; }
        if (jet) {
          jet.age += dt;
          if (jet.age > 0.35 && jet.age < jet.dur) { // the head lunges in, then breathes
            const [sx, sy] = mouth(g, jet.sd), base = aim(jet);
            jet.acc += dt * 280;
            while (jet.acc >= 1) { jet.acc--; const a = base + R(-0.07, 0.07), v = R(780, 1050) * K; fire.add(sx, sy + R(-8, 8) * K, Math.cos(a) * v, Math.sin(a) * v, g.ch * R(0.025, 0.045) * big, R(0.9, 1.5));
              if (A.gpu && Math.random() < 0.25) A.gpu.emit('spark', { x: sx, y: sy, vx: Math.cos(a + R(-0.15, 0.15)) * v * 1.1, vy: Math.sin(a + R(-0.15, 0.15)) * v * 1.1, gy: 260 * K, drag: 0.9, life: R(0.8, 1.6), size: R(2.5, 4) * K, color: pick(['#ffb04a', '#ffd36b']), intensity: 3 }); }
          }
          if (jet.age > jet.dur + 1.5) { jet = null; next = R(2, 3.5); }
        }
        fire.update(dt);
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 0.3;
        if (jet && jet.age < jet.dur + 0.8) {
          const k = sm(0.3, 0.6, jet.age) * (1 - sm(jet.dur, jet.dur + 0.8, jet.age)) * (0.85 + 0.15 * Math.sin(t * 23));
          c.globalCompositeOperation = 'lighter';
          c.fillStyle = lin(c, 0, g.top, 0, g.top + g.ch * 0.7, [`rgba(255,120,40,${0.3 * k * f})`, 'rgba(255,120,40,0)']); c.fillRect(0, g.top, g.W, g.ch * 0.7);
          c.globalCompositeOperation = 'source-over';
        }
        if (jet && jet.age < jet.dur + 1.4) {
          const dragon = art('dragon', H * 2.5, H * 2.1, c => paintDragon(c, H * 2.45, H * 1.55, H));
          const inn = sm(0, 0.4, jet.age) * (1 - sm(jet.dur + 0.3, jet.dur + 1.3, jet.age)), [mx, my] = mouth(g, jet.sd), back = (1 - inn) * H * 1.4;
          const a = aim(jet), rot = jet.sd < 0 ? a : a - Math.PI;
          c.save(); c.translate(mx + jet.sd * back, my - (1 - inn) * H * 0.3); c.rotate(rot * 0.6); c.scale(-jet.sd, 1); c.globalAlpha = f;
          c.drawImage(dragon, -H * 2.45, -H * 1.55, H * 2.5, H * 2.1); c.restore(); c.globalAlpha = 1;
        }
        fire.draw(c, f);
      },
    };
  });

  /* =================================================================
     20  Edge of Tomorrow — a dropship falls in flames… and the day resets
     ================================================================= */
  /* a UDF dropship (pointing +x): armoured slab-sided hull, angular cockpit, stub wings carrying big
     ducted-fan engine pods, a tail fin; gunmetal with panel lines, hazard stripes and its own fire light */
  function paintDropship(c, x, y, S) {
    const rnd = rng(61);
    const hull = c => { c.moveTo(x + S * 1.35, y + S * 0.02); c.lineTo(x + S * 1.05, y - S * 0.2); c.lineTo(x + S * 0.6, y - S * 0.3); c.lineTo(x - S * 0.9, y - S * 0.3); c.lineTo(x - S * 1.25, y - S * 0.12); c.lineTo(x - S * 1.25, y + S * 0.18); c.lineTo(x - S * 0.8, y + S * 0.3); c.lineTo(x + S * 0.9, y + S * 0.28); c.closePath(); };
    const fin = c => { c.moveTo(x - S * 0.75, y - S * 0.28); c.lineTo(x - S * 1.2, y - S * 0.72); c.lineTo(x - S * 1.38, y - S * 0.7); c.lineTo(x - S * 1.2, y - S * 0.12); c.closePath(); };
    const pod = (py, k) => c => { c.moveTo(x - S * 0.45, py - S * 0.2 * k); c.lineTo(x + S * 0.25, py - S * 0.2 * k); c.quadraticCurveTo(x + S * 0.36, py, x + S * 0.25, py + S * 0.2 * k); c.lineTo(x - S * 0.45, py + S * 0.2 * k); c.quadraticCurveTo(x - S * 0.52, py, x - S * 0.45, py - S * 0.2 * k); c.closePath(); };
    const gm = (y0, y1) => lin(c, 0, y0, 0, y1, ['#5c6460', '#3a403e', '#262a2a', '#14171a']);
    // far pod and wing (behind the hull)
    fillP(c, c => c.rect(x - S * 0.3, y - S * 0.62, S * 0.32, S * 0.4), '#1c2022');
    const far = pod(y - S * 0.7, 0.8); fillP(c, far, gm(y - S * 0.9, y - S * 0.5)); inner(c, far, 'rgba(0,0,0,0.7)', S * 0.08, 0, -S * 0.04);
    fillP(c, fin, gm(y - S * 0.72, y - S * 0.12)); inner(c, fin, 'rgba(180,190,180,0.35)', S * 0.04, S * 0.02, S * 0.02);
    // hull
    fillP(c, hull, gm(y - S * 0.3, y + S * 0.3));
    within(c, hull, c => {
      c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = Math.max(0.6, S * 0.012);
      for (const u of [-0.75, -0.35, 0.05, 0.45]) { c.beginPath(); c.moveTo(x + u * S, y - S * 0.32); c.lineTo(x + u * S, y + S * 0.32); c.stroke(); }
      c.beginPath(); c.moveTo(x - S * 1.3, y - S * 0.02); c.lineTo(x + S * 1.2, y - S * 0.04); c.stroke();
      c.fillStyle = 'rgba(200,205,195,0.12)'; c.fillRect(x - S * 1.3, y - S * 0.3, S * 2.7, S * 0.06);
      for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#1a1a14' : '#c8a020'; c.beginPath(); c.moveTo(x - S * 1.22 + i * S * 0.08, y + S * 0.3); c.lineTo(x - S * 1.16 + i * S * 0.08, y + S * 0.3); c.lineTo(x - S * 1.04 + i * S * 0.08, y + S * 0.1); c.lineTo(x - S * 1.1 + i * S * 0.08, y + S * 0.1); c.closePath(); c.fill(); }
      speckle(c, rnd, x - S * 1.3, y - S * 0.3, S * 2.6, S * 0.6, 120, ['rgba(0,0,0,0.25)', 'rgba(220,220,210,0.12)'], 0.3, 0.9);
      c.font = `bold ${S * 0.12}px Inter, sans-serif`; c.fillStyle = 'rgba(210,210,200,0.55)'; c.fillText('UDF-07', x - S * 0.6, y + S * 0.18);
    });
    inner(c, hull, 'rgba(190,200,190,0.35)', S * 0.05, S * 0.02, S * 0.025);
    inner(c, hull, 'rgba(0,0,0,0.6)', S * 0.1, 0, -S * 0.05);
    // cockpit glazing
    const cp = c => { c.moveTo(x + S * 1.02, y - S * 0.19); c.lineTo(x + S * 0.68, y - S * 0.27); c.lineTo(x + S * 0.62, y - S * 0.12); c.lineTo(x + S * 1.15, y - S * 0.08); c.closePath(); };
    fillP(c, cp, lin(c, x + S * 0.6, y - S * 0.27, x + S * 1.1, y - S * 0.08, ['#0a1418', '#3a5a64', '#0e1a20'])); spec(c, x + S * 0.82, y - S * 0.2, S * 0.12, S * 0.025, -0.25, 0.5);
    // near wing + pod, nacelle intake glowing
    fillP(c, c => { c.moveTo(x - S * 0.2, y + S * 0.15); c.lineTo(x + S * 0.12, y + S * 0.15); c.lineTo(x + S * 0.02, y + S * 0.55); c.lineTo(x - S * 0.28, y + S * 0.55); c.closePath(); }, gm(y + S * 0.15, y + S * 0.55));
    const near = pod(y + S * 0.68, 1); fillP(c, near, gm(y + S * 0.48, y + S * 0.88));
    within(c, near, c => { c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = S * 0.012; for (const u of [-0.3, -0.05, 0.15]) { c.beginPath(); c.moveTo(x + u * S, y + S * 0.45); c.lineTo(x + u * S, y + S * 0.9); c.stroke(); } });
    inner(c, near, 'rgba(190,200,190,0.35)', S * 0.04, S * 0.015, S * 0.02); inner(c, near, 'rgba(0,0,0,0.6)', S * 0.08, 0, -S * 0.04);
    c.fillStyle = '#0a0c0e'; c.beginPath(); c.ellipse(x - S * 0.47, y + S * 0.68, S * 0.06, S * 0.18, 0, 0, TAU); c.fill();
  }
  def('dropship', (A, o) => {
    let t = 0, ship = null, next = 0.8, boom = null, resetIn = -1, flash = 0; const art = Art(A);
    const fire = Fire(A, ['#ffffff', '#ffe08a', '#ff9a2a', '#ff4a12', '#3a0e04'], { buoy: 200, turb: 90, grow: 1.6, alpha: 0.85, max: 900 });
    const smoke = Smoke(A, '#2e2a2c', { alpha: 0.4, buoy: 25, grow: 2.6, max: 260 });
    return {
      update(dt) {
        t += dt; flash = Math.max(0, flash - dt * 1.3); const g = G(A), K = g.K;
        if (!ship && !boom && resetIn < 0 && !this.ending && (next -= dt) <= 0) {
          const d = o.side ? -o.side : Math.random() < 0.5 ? 1 : -1; // crashes on the far side from the soldier
          ship = { age: 0, dur: 2.6, d, x0: g.cx + d * g.W * 0.62, y0: g.top + g.ch * 0.02, x1: g.cx + d * g.W * R(0.24, 0.34), y1: g.bot - g.ch * 0.06, x: 0, y: 0, ang: 0 }; // dives on one side, clear of the logo
        }
        if (ship) {
          ship.age += dt; const u = Math.pow(ship.age / ship.dur, 1.35), px = ship.x, py = ship.y;
          ship.x = lerp(ship.x0, ship.x1, u); ship.y = lerp(ship.y0, ship.y1, u * u * 0.6 + u * 0.4);
          ship.ang = Math.atan2(ship.y - py, ship.x - px) || 0;
          const S = g.ch * 0.1, ex = ship.x - Math.cos(ship.ang) * S * 0.6, ey = ship.y - Math.sin(ship.ang) * S * 0.6 + S * 0.3;
          for (let i = 0; i < 5; i++) fire.add(ex + R(-6, 6) * K, ey + R(-6, 6) * K, -Math.cos(ship.ang) * R(40, 140) * K, -Math.sin(ship.ang) * R(40, 140) * K, g.ch * R(0.02, 0.035), R(0.4, 0.9));
          if (Math.random() < dt * 30) smoke.add(ex, ey, -Math.cos(ship.ang) * 40 * K, -Math.sin(ship.ang) * 40 * K, g.ch * R(0.03, 0.05), R(2, 3.5));
          if (ship.age >= ship.dur) {
            boom = { x: ship.x, y: ship.y, age: 0 }; ship = null; resetIn = 2.2;
            for (let i = 0; i < 160; i++) { const a = R(Math.PI, TAU), v = R(100, 520) * K; fire.add(boom.x, boom.y, Math.cos(a) * v, Math.sin(a) * v * 0.8, g.ch * R(0.03, 0.06), R(0.6, 1.4)); }
            for (let i = 0; i < 18; i++) smoke.add(boom.x + R(-30, 30) * K, boom.y, R(-60, 60) * K, -R(30, 110) * K, g.ch * R(0.05, 0.09), R(2.5, 4));
            A.burst(boom.x, boom.y, { c: ['#ffd36b', '#ffffff', '#ff7a1a'], n: [30, 44], g: 500, speed: [250, 620], dir: -Math.PI / 2, spread: 1.2 });
          }
        }
        if (boom) { boom.age += dt; if (boom.age < 1.2 && Math.random() < 0.5) fire.add(boom.x + R(-40, 40) * K, boom.y, R(-30, 30) * K, -R(60, 200) * K, g.ch * R(0.03, 0.05), R(0.5, 1)); }
        if (resetIn >= 0) {
          resetIn -= dt;
          if (resetIn < 0) { // "Live. Die. Repeat."
            flash = 1; A.glitch(0.5); fire.clear(); smoke.clear(); boom = null; next = 0.9;
          }
        }
        fire.update(dt); smoke.update(dt);
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        smoke.draw(c, f);
        if (boom) {
          const k = boom.age;
          c.globalCompositeOperation = 'lighter';
          glow(c, boom.x, boom.y, g.ch * 0.6 * Math.min(1, k * 3), '#ff8a3a', 0.45 * Math.max(0, 1 - k / 2) * f);
          c.strokeStyle = `rgba(255,220,180,${0.5 * Math.max(0, 1 - k) * f})`; c.lineWidth = 3 * K;
          c.beginPath(); c.ellipse(boom.x, boom.y, g.W * 0.4 * k, g.ch * 0.08 * k, 0, 0, TAU); c.stroke();
          c.globalCompositeOperation = 'source-over';
        }
        fire.draw(c, f);
        if (ship) {
          const S = g.ch * 0.1, B = S * 3.2, img = art('ship', B, B, c => paintDropship(c, B / 2, B / 2, S));
          const up = Math.cos(ship.ang) < 0 ? -1 : 1; // keep it right way up whichever way it dives
          c.save(); c.translate(ship.x, ship.y); c.rotate(ship.ang); c.scale(1, up); c.globalAlpha = f; c.drawImage(img, -B / 2, -B / 2, B, B);
          c.globalCompositeOperation = 'lighter'; // lit from below by its own fire
          c.fillStyle = lin(c, 0, S * 0.9 * up, 0, -S * 0.3 * up, [`rgba(255,130,40,${0.55 * f})`, 'rgba(255,130,40,0)']); c.beginPath(); c.ellipse(0, S * 0.2, S * 1.4, S * 0.8, 0, 0, TAU); c.fill();
          glow(c, -S * 0.5, S * 0.68, S * 0.45, '#ff9a4a', 0.9 * f); glow(c, -S * 0.5, -S * 0.7, S * 0.35, '#ff9a4a', 0.6 * f);
          c.restore();
        }
        if (flash > 0) {
          c.globalCompositeOperation = 'lighter'; c.globalAlpha = flash * flash * 0.6 * f; c.fillStyle = '#9fe4ff'; c.fillRect(0, 0, g.W, g.H);
          c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        }
      },
    };
  });

  /* =================================================================
     21  The Odyssey — a storm-tossed sea under the moon, a ship riding it
     ================================================================= */
  /* a Greek trireme (bow to +x): long low hull with a bronze ram, painted eye, the stern sweeping up
     into a curled aphlaston, mast and a square linen sail glowing with moonlight, shields on the rail */
  function paintTrireme(c, x, y, S) {
    const rnd = rng(83);
    // mast, yard and rigging (behind the sail)
    c.strokeStyle = '#1a140e'; c.lineWidth = S * 0.045; c.beginPath(); c.moveTo(x - S * 0.05, y - S * 0.05); c.lineTo(x - S * 0.05, y - S * 1.42); c.stroke();
    c.lineWidth = S * 0.008; c.strokeStyle = 'rgba(30,24,18,0.8)'; c.beginPath(); c.moveTo(x - S * 0.05, y - S * 1.42); c.lineTo(x + S * 1.05, y - S * 0.25); c.moveTo(x - S * 0.05, y - S * 1.42); c.lineTo(x - S * 1.1, y - S * 0.35); c.stroke();
    // the sail: linen bellying in the wind, lit from behind by the moon, a painted band and emblem
    const sail = c => { c.moveTo(x - S * 0.62, y - S * 1.28); c.quadraticCurveTo(x - S * 0.05, y - S * 1.2, x + S * 0.52, y - S * 1.3); c.quadraticCurveTo(x + S * 0.66, y - S * 0.8, x + S * 0.5, y - S * 0.36); c.quadraticCurveTo(x - S * 0.05, y - S * 0.5, x - S * 0.6, y - S * 0.38); c.quadraticCurveTo(x - S * 0.5, y - S * 0.85, x - S * 0.62, y - S * 1.28); c.closePath(); };
    fillP(c, sail, lin(c, x - S * 0.6, y - S * 1.3, x + S * 0.6, y - S * 0.4, ['#c8bea4', '#e6dcc2', '#a89c80', '#6a604c']));
    within(c, sail, c => {
      c.strokeStyle = 'rgba(80,66,44,0.3)'; c.lineWidth = S * 0.01;
      for (let i = -5; i <= 5; i++) { c.beginPath(); c.moveTo(x + i * S * 0.11, y - S * 1.3); c.quadraticCurveTo(x + i * S * 0.12 + S * 0.06, y - S * 0.85, x + i * S * 0.11, y - S * 0.38); c.stroke(); }
      c.fillStyle = 'rgba(120,30,20,0.85)'; c.beginPath(); c.moveTo(x - S * 0.7, y - S * 0.62); c.quadraticCurveTo(x, y - S * 0.74, x + S * 0.7, y - S * 0.6); c.lineTo(x + S * 0.7, y - S * 0.5); c.quadraticCurveTo(x, y - S * 0.64, x - S * 0.7, y - S * 0.52); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(110,30,20,0.8)'; c.lineWidth = S * 0.03; c.beginPath(); c.arc(x - S * 0.02, y - S * 0.95, S * 0.13, 0, TAU); c.stroke(); // a sun disc emblem
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; c.beginPath(); c.moveTo(x - S * 0.02 + Math.cos(a) * S * 0.17, y - S * 0.95 + Math.sin(a) * S * 0.17); c.lineTo(x - S * 0.02 + Math.cos(a) * S * 0.24, y - S * 0.95 + Math.sin(a) * S * 0.24); c.stroke(); }
      c.fillStyle = rad(c, x + S * 0.2, y - S * 1.05, 0, S * 0.7, ['rgba(255,255,245,0.35)', 'rgba(255,255,245,0)']); c.fillRect(x - S, y - S * 1.5, S * 2, S * 1.2);
    });
    inner(c, sail, 'rgba(40,32,20,0.5)', S * 0.06, -S * 0.02, -S * 0.03);
    c.fillStyle = '#1a140e'; c.fillRect(x - S * 0.68, y - S * 1.33, S * 1.24, S * 0.04);
    // hull
    const hull = c => {
      c.moveTo(x + S * 1.45, y + S * 0.08); // the ram, at the waterline
      c.lineTo(x + S * 1.12, y + S * 0.0); c.quadraticCurveTo(x + S * 1.2, y - S * 0.18, x + S * 1.32, y - S * 0.3); // stem post
      c.lineTo(x + S * 1.22, y - S * 0.32); c.quadraticCurveTo(x + S * 0.4, y - S * 0.12, x - S * 0.9, y - S * 0.2);
      c.bezierCurveTo(x - S * 1.25, y - S * 0.24, x - S * 1.38, y - S * 0.55, x - S * 1.22, y - S * 0.78); // stern sweeping up
      c.bezierCurveTo(x - S * 1.12, y - S * 0.9, x - S * 0.98, y - S * 0.82, x - S * 1.06, y - S * 0.72);
      c.bezierCurveTo(x - S * 1.14, y - S * 0.66, x - S * 1.18, y - S * 0.44, x - S * 1.0, y - S * 0.36);
      c.quadraticCurveTo(x - S * 1.05, y + S * 0.05, x - S * 0.8, y + S * 0.18); c.quadraticCurveTo(x + S * 0.2, y + S * 0.28, x + S * 1.15, y + S * 0.14); c.closePath();
    };
    fillP(c, hull, lin(c, 0, y - S * 0.4, 0, y + S * 0.3, ['#3a2a1c', '#22180e', '#100a06', '#060404']));
    within(c, hull, c => {
      grain(c, rnd, x - S * 1.4, y - S * 0.5, S * 2.9, S * 0.8, 24, 'rgba(0,0,0,0.4)', S * 0.006, 0.004);
      for (const v of [-0.1, 0.0, 0.08]) { c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = S * 0.012; c.beginPath(); c.moveTo(x - S * 1.0, y + v * S - S * 0.12); c.quadraticCurveTo(x + S * 0.3, y + v * S + S * 0.05, x + S * 1.2, y + v * S - S * 0.04); c.stroke(); }
      c.fillStyle = 'rgba(0,0,0,0.6)'; for (let i = 0; i < 13; i++) { const ox = x - S * 0.75 + i * S * 0.14; c.beginPath(); c.ellipse(ox, y - S * 0.02 + Math.pow((i - 6) / 6, 2) * S * 0.03, S * 0.025, S * 0.015, 0, 0, TAU); c.fill(); } // oar ports
    });
    inner(c, hull, 'rgba(190,210,235,0.55)', S * 0.04, -S * 0.02, S * 0.03); // moon rim on the upper edges
    // bronze ram, the painted eye
    fillP(c, c => { c.moveTo(x + S * 1.5, y + S * 0.09); c.lineTo(x + S * 1.14, y - S * 0.0); c.lineTo(x + S * 1.14, y + S * 0.15); c.closePath(); }, lin(c, 0, y, 0, y + S * 0.15, ['#c8a060', '#7a5a2a', '#3a2a10']));
    c.fillStyle = '#e8e0d0'; c.beginPath(); c.ellipse(x + S * 1.08, y - S * 0.12, S * 0.07, S * 0.035, -0.1, 0, TAU); c.fill();
    c.fillStyle = '#0a0806'; c.beginPath(); c.arc(x + S * 1.1, y - S * 0.12, S * 0.022, 0, TAU); c.fill();
    // round shields along the rail
    for (let i = 0; i < 9; i++) { const sx = x - S * 0.7 + i * S * 0.2, sy = y - S * 0.2 + Math.pow((i - 4) / 4, 2) * S * 0.02 - i * S * 0.004; c.beginPath(); c.arc(sx, sy, S * 0.07, 0, TAU); c.fillStyle = rad(c, sx, sy, 0, S * 0.07, ['#8a6a3a', '#4a3418', '#1a1208'], sx - S * 0.02, sy - S * 0.03); c.fill(); c.strokeStyle = 'rgba(200,215,235,0.35)'; c.lineWidth = S * 0.008; c.beginPath(); c.arc(sx, sy, S * 0.065, Math.PI * 1.1, Math.PI * 1.8); c.stroke(); }
    // stern lantern
    c.fillStyle = '#ffd98a'; c.beginPath(); c.arc(x - S * 1.02, y - S * 0.42, S * 0.025, 0, TAU); c.fill();
  }
  function paintMoon(c, x, y, r) {
    const rnd = rng(89);
    c.fillStyle = rad(c, x, y, r * 0.95, r * 2.6, ['rgba(180,205,240,0.25)', 'rgba(180,205,240,0)']); c.beginPath(); c.arc(x, y, r * 2.6, 0, TAU); c.fill();
    const P = c => c.arc(x, y, r, 0, TAU);
    fillP(c, P, rad(c, x, y, 0, r, ['#fbfcff', '#e2e8f2', '#c4ccd8'], x - r * 0.3, y - r * 0.3));
    within(c, P, c => {
      for (const [dx, dy, rr, a] of [[-0.3, -0.1, 0.32, 0.3], [0.2, -0.3, 0.22, 0.25], [0.25, 0.25, 0.3, 0.22], [-0.15, 0.4, 0.18, 0.2], [0.45, 0.05, 0.14, 0.2]]) { c.fillStyle = rad(c, x + dx * r, y + dy * r, 0, rr * r, [`rgba(120,130,150,${a})`, 'rgba(120,130,150,0)']); c.beginPath(); c.arc(x + dx * r, y + dy * r, rr * r, 0, TAU); c.fill(); }
      for (let i = 0; i < 26; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.9, cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d, cr = r * (0.02 + rnd() * 0.05); c.strokeStyle = 'rgba(110,120,140,0.35)'; c.lineWidth = cr * 0.4; c.beginPath(); c.arc(cx, cy, cr, 0, TAU); c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(cx, cy, cr, Math.PI * 0.1, Math.PI * 0.9); c.stroke(); }
    });
    inner(c, P, 'rgba(80,90,110,0.5)', r * 0.25, -r * 0.08, -r * 0.08);
  }
  function paintStormCloud(c, w, h, seed) { // billowing storm cloud, its top-right rims silvered by the moon
    const rnd = rng(seed), puffs = [];
    for (let i = 0; i < 34; i++) { const u = rnd(); puffs.push([w * (0.08 + 0.84 * u), h * (0.5 + 0.22 * rnd() - 0.12 * Math.sin(u * Math.PI)), h * (0.08 + 0.14 * rnd() * Math.sin(u * Math.PI) + 0.04)]); }
    const P = c => { for (const [px, py, pr] of puffs) { c.moveTo(px + pr * 1.5, py); c.ellipse(px, py, pr * 1.5, pr, 0, 0, TAU); } };
    c.save(); c.filter = `blur(${Math.max(2, h * 0.035) * dpr(c)}px)`;
    fillP(c, P, lin(c, 0, h * 0.2, 0, h * 0.9, ['#2a3446', '#161c28', '#0a0e16']));
    c.restore();
    c.save(); c.filter = `blur(${Math.max(1, h * 0.015) * dpr(c)}px)`; within(c, P, c => { for (const [px, py, pr] of puffs) { c.fillStyle = rad(c, px + pr * 0.4, py - pr * 0.5, 0, pr * 1.1, ['rgba(170,195,230,0.28)', 'rgba(170,195,230,0)']); c.beginPath(); c.arc(px, py, pr * 1.2, 0, TAU); c.fill(); } }); c.restore();
    c.globalCompositeOperation = 'destination-in'; c.fillStyle = lin(c, 0, 0, w, 0, ['rgba(0,0,0,0)', 'rgba(0,0,0,1)', [0.8, 'rgba(0,0,0,1)'], 'rgba(0,0,0,0)']); c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
  }
  def('stormSea', A => {
    let t = 0, bolt1 = null, next = R(3, 5), flash = 0; const art = Art(A);
    const wave = (g, i, x) => {
      const base = g.top + g.ch * (0.76 + i * 0.05), amp = g.ch * (0.03 + i * 0.011), k = (0.0036 - i * 0.0004) / g.K;
      const th = x * k + t * (0.7 + i * 0.25) + i * 1.7, s1 = Math.sin(th), crest = Math.pow((s1 + 1) / 2, 2.2) * 2 - 1;
      return base - amp * (crest + 0.35 * Math.sin(x * k * 2.3 - t * 0.9 + i));
    };
    return {
      update(dt) {
        t += dt; flash = Math.max(0, flash - dt * 2.2); const g = G(A);
        if (bolt1) { bolt1.age += dt; if (bolt1.age > 0.35) bolt1 = null; }
        if (!this.ending && (next -= dt) <= 0) { next = R(5, 8); flash = 1; const bx = R(0.06, 0.3) * g.W * (Math.random() < 0.5 ? 1 : -1) + (Math.random() < 0.5 ? 0 : g.W); const bx2 = clamp(bx, 20, g.W - 20);
          if (A.gpu) { bolt1 = { age: 0, b: [] }; A.gpu.bolt(bx2, g.top - 10, bx2 + R(-60, 60), g.top + g.ch * 0.74, { color: '#cfe6ff', width: 44 * g.K, life: 0.5, forks: 3, rough: 0.18, intensity: 1.6 }); }
          else bolt1 = { age: 0, b: bolt(bx2, g.top, bx2 + R(-60, 60), g.top + g.ch * 0.74, 2, 0.18) }; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, mx = g.W * 0.8, my = g.top + g.ch * 0.2, mr = g.ch * 0.07;
        const moon = art('moon', mr * 5.4, mr * 5.4, c => paintMoon(c, mr * 2.7, mr * 2.7, mr));
        const cw = g.ch * 0.9, chh = g.ch * 0.36, clouds = [0, 1, 2].map(i => art('cloud' + i, cw, chh, c => paintStormCloud(c, cw, chh, 90 + i)));
        const S = g.ch * 0.15, ship = art('ship', S * 3.2, S * 1.9, c => paintTrireme(c, S * 1.6, S * 1.5, S));
        c.globalAlpha = f; c.drawImage(moon, mx - mr * 2.7, my - mr * 2.7, mr * 5.4, mr * 5.4);
        for (let i = 0; i < 6; i++) { const cx = ((i / 6 + t * 0.006) % 1.2 - 0.1) * g.W, cy = g.top + g.ch * (0.02 + (i % 3) * 0.07); c.globalAlpha = Math.min(1, 0.75 * f * (1 + flash * 0.3)); c.drawImage(clouds[i % 3], cx - cw / 2, cy, cw, chh); }
        c.globalAlpha = 1;
        if (bolt1) { c.globalCompositeOperation = 'lighter'; bolt1.b.forEach((pts, i) => drawBolt(c, pts, '#cfe6ff', i ? 1.6 : 3.4, K, f * (bolt1.age < 0.1 || bolt1.age > 0.18 ? 1 : 0.4))); c.globalCompositeOperation = 'source-over'; }
        for (let i = 0; i < 5; i++) {
          c.beginPath(); c.moveTo(0, g.bot);
          for (let x = 0; x <= g.W + 16; x += 16) c.lineTo(x, wave(g, i, x));
          c.lineTo(g.W, g.bot); c.closePath();
          const lift = flash * 0.35;
          c.fillStyle = lin(c, 0, g.top + g.ch * (0.7 + i * 0.05), 0, g.bot, [`rgba(${30 + i * 6 + 60 * lift},${62 + i * 8 + 70 * lift},${84 + i * 8 + 80 * lift},${f})`, `rgba(${12 + i * 3},${28 + i * 4},${40 + i * 4},${f})`, `rgba(4,10,18,${f})`]); c.fill();
          // moonlight sheen on each swell, strongest under the moon
          c.save(); c.clip(); c.globalCompositeOperation = 'lighter';
          c.fillStyle = lin(c, mx - g.W * 0.25, 0, mx + g.W * 0.25, 0, ['rgba(150,180,220,0)', `rgba(150,180,220,${0.1 * f})`, 'rgba(150,180,220,0)']); c.fillRect(0, g.top + g.ch * 0.6, g.W, g.ch * 0.1 + i * g.ch * 0.05);
          c.restore();
          // wind-torn foam on the crests
          c.strokeStyle = `rgba(225,238,255,${(0.2 + i * 0.06) * f})`; c.lineWidth = (1.4 + i * 0.3) * K; c.beginPath();
          for (let x = 0; x <= g.W; x += 16) { const y = wave(g, i, x), yy = wave(g, i, x + 16); if (y < wave(g, i, x - 16) && y < yy) { c.moveTo(x - 18, y + 4); c.quadraticCurveTo(x - 4, y - 3, x + 12, y + 1); c.quadraticCurveTo(x + 18, y + 3, x + 22, y + 7); } }
          c.stroke();
          if (i === 2) { // moonlight path and the ship
            c.globalCompositeOperation = 'lighter';
            for (let k = 0; k < 26; k++) { const yy = g.top + g.ch * (0.74 + k * 0.01), w = g.ch * (0.02 + k * 0.004) * (0.5 + 0.5 * Math.sin(t * 3 + k * 1.7)); c.fillStyle = `rgba(200,220,255,${0.18 * f})`; c.fillRect(mx - w, yy, w * 2, 1.5 * K); }
            c.globalCompositeOperation = 'source-over';
            const sx = mx - g.W * 0.08 + Math.sin(t * 0.2) * g.W * 0.04, sy = wave(g, 2, sx) + S * 0.02, sl = Math.atan2(wave(g, 2, sx + 30) - wave(g, 2, sx - 30), 60);
            c.save(); c.translate(sx, sy); c.rotate(sl); c.globalAlpha = f;
            // oars dipping in rhythm, behind and in front of the hull
            const row = Math.sin(t * 2.6);
            c.strokeStyle = '#140e08'; c.lineWidth = S * 0.018;
            c.beginPath(); for (let k = 0; k < 13; k++) { const ox = -S * 0.75 + k * S * 0.14, a = 1.1 + row * 0.35; c.moveTo(ox, -S * 0.02); c.lineTo(ox - Math.cos(a) * S * 0.55, Math.sin(a) * S * 0.5); } c.stroke();
            c.drawImage(ship, -S * 1.6, -S * 1.5, S * 3.2, S * 1.9);
            c.restore();
            c.globalCompositeOperation = 'lighter'; glow(c, sx - S * 1.02 * Math.cos(sl), sy - S * 0.42, S * 0.25, '#ffc070', 0.5 * f); c.globalCompositeOperation = 'source-over';
          }
        }
        if (flash > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = flash * flash * 0.18 * f; c.fillStyle = '#cfe6ff'; c.fillRect(0, 0, g.W, g.H); }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      },
    };
  });

  /* =================================================================
     22  Project Hail Mary — a dimming sun and the infrared Petrova line
     ================================================================= */
  function paintSun(c, x, y, Rs, cells) {
    const rnd = rng(181), P = c => c.arc(x, y, Rs, 0, TAU);
    fillP(c, P, rad(c, x, y, 0, Rs, ['#fffbe6', [0.5, '#ffe08a'], [0.82, '#ffae48'], [0.95, '#f07a26'], '#c85418']));
    within(c, P, c => {
      for (let i = 0; i < 900; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * Rs, cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d, r = Rs * (0.02 + rnd() * 0.03); c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,235,0.12)' : 'rgba(170,70,10,0.12)'; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill(); }
      for (const cl of cells) { c.fillStyle = rad(c, x + cl.x * Rs, y + cl.y * Rs, 0, cl.r * Rs, [cl.lt ? 'rgba(255,255,230,0.14)' : 'rgba(150,60,10,0.14)', 'rgba(0,0,0,0)']); c.beginPath(); c.arc(x + cl.x * Rs, y + cl.y * Rs, cl.r * Rs, 0, TAU); c.fill(); }
      for (const [dx, dy, r] of [[-0.3, 0.2, 0.06], [-0.22, 0.26, 0.035], [-0.36, 0.14, 0.025], [0.35, -0.3, 0.03]]) { c.fillStyle = 'rgba(150,70,20,0.55)'; c.beginPath(); c.arc(x + dx * Rs, y + dy * Rs, r * Rs * 1.7, 0, TAU); c.fill(); c.fillStyle = 'rgba(60,20,5,0.85)'; c.beginPath(); c.arc(x + dx * Rs, y + dy * Rs, r * Rs, 0, TAU); c.fill(); } // sunspots: umbra in penumbra
    });
  }
  function paintVenus(c, x, y, r, s) { // a cloud-wrapped crescent, lit from the sun's side
    const P = c => c.arc(x, y, r, 0, TAU);
    fillP(c, P, rad(c, x + s * r * 0.45, y - r * 0.2, 0, r * 1.5, ['#fff6dc', '#e8d2a0', '#8a6a44', '#2a1c14']));
    within(c, P, c => { for (let i = 0; i < 5; i++) { c.strokeStyle = 'rgba(255,240,210,0.2)'; c.lineWidth = r * 0.08; c.beginPath(); c.ellipse(x, y + (i - 2) * r * 0.32, r * 1.1, r * 0.12, 0.2, 0, TAU); c.stroke(); } });
    inner(c, P, 'rgba(0,0,0,0.75)', r * 0.5, s * r * 0.5, 0);
  }
  def('petrova', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    const cells = Array.from({ length: 46 }, () => { const a = R(0, TAU), d = Math.sqrt(Math.random()) * 0.9; return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: R(0.08, 0.18), lt: Math.random() < 0.5, ph: R(0, TAU) }; });
    const motes = Array.from({ length: 46 }, () => ({ u: Math.random(), sp: R(0.03, 0.08), off: R(-1, 1), ph: R(0, TAU) }));
    return {
      update(dt) {
        t += dt; for (const m of motes) m.u = (m.u + m.sp * dt) % 1;
        if (!A.gpu) return;
        const g = G(A), K = g.K, Rs = g.ch * 0.16, x = sideX(g, s, 0.3), y = g.top + g.ch * 0.42;
        const px = g.cx - s * g.W * 0.42, py = g.top + g.ch * 0.14, x0 = x - s * Rs * 0.9, y0 = y - Rs * 0.3, qx = g.cx - s * g.W * 0.05, qy = g.top - g.ch * 0.05;
        for (let i = every(this, 'sun', 24, dt); i-- > 0;) A.gpu.emit('glow', { x, y, life: 0.35, size: Rs * R(3.2, 4.2), color: pick(['#ffd59a', '#ffb04a']), intensity: 0.3 * this.fa });
        if (every(this, 'ast', 20, dt)) for (const m of motes) { // Astrophage: infrared specks riding the line
          const u = m.u, bx = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * qx + u * u * px, by = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * qy + u * u * py;
          A.gpu.emit('glow', { x: bx + m.off * 5 * K, y: by, life: 0.14, size: R(10, 16) * K, color: '#ff4a6a', intensity: 1.6 * Math.sin(Math.PI * u) * this.fa });
        }
      },
      draw() {
        const g = G(A), c = pen(A, 'lighter'), f = this.fa, K = g.K, Rs = g.ch * 0.16, x = sideX(g, s, 0.3), y = g.top + g.ch * 0.42;
        const px = g.cx - s * g.W * 0.42, py = g.top + g.ch * 0.14;
        // Petrova line: sun → Venus
        const x0 = x - s * Rs * 0.9, y0 = y - Rs * 0.3, qx = g.cx - s * g.W * 0.05, qy = g.top - g.ch * 0.05;
        const B = u => [(1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * qx + u * u * px, (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * qy + u * u * py];
        const shimmer = 0.8 + 0.2 * Math.sin(t * 2.3);
        for (const [w, a] of [[16, 0.08], [6, 0.22], [1.8, 0.6]]) {
          c.strokeStyle = `rgba(255,70,110,${a * shimmer * f})`; c.lineWidth = w * K;
          c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(qx, qy, px, py); c.stroke();
        }
        for (const m of motes) { const [mx, my] = B(m.u); glow(c, mx + m.off * 5 * K, my + Math.sin(t * 2 + m.ph) * 4 * K, 7 * K, '#ff5a7a', 0.6 * f * Math.sin(Math.PI * m.u)); }
        // Venus
        c.globalCompositeOperation = 'source-over';
        const vr = g.ch * 0.032, venus = art('venus', vr * 2.2, vr * 2.2, c => paintVenus(c, vr * 1.1, vr * 1.1, vr, s));
        c.globalAlpha = f; c.drawImage(venus, px - vr * 1.1, py - vr * 1.1, vr * 2.2, vr * 2.2); c.globalAlpha = 1;
        c.globalCompositeOperation = 'lighter';
        glow(c, x, y, Rs * 4, '#ffb03a', 0.22 * f); glow(c, x, y, Rs * 2, '#fff2c8', 0.18 * f);
        // prominences
        for (let i = 0; i < 3; i++) {
          const a = t * 0.05 + i * 2.2, h = Rs * (0.25 + 0.12 * Math.sin(t * 0.8 + i)), ax = x + Math.cos(a) * Rs, ay = y + Math.sin(a) * Rs;
          c.strokeStyle = `rgba(255,110,60,${0.6 * f})`; c.lineWidth = 5 * K; c.shadowColor = '#ff6a2a'; c.shadowBlur = 14 * K;
          c.beginPath(); c.moveTo(ax + Math.cos(a + 1.4) * Rs * 0.15, ay + Math.sin(a + 1.4) * Rs * 0.15);
          c.quadraticCurveTo(x + Math.cos(a) * (Rs + h * 2), y + Math.sin(a) * (Rs + h * 2), ax + Math.cos(a - 1.4) * Rs * 0.15, ay + Math.sin(a - 1.4) * Rs * 0.15); c.stroke();
        }
        c.shadowBlur = 0; c.globalCompositeOperation = 'source-over';
        // the photosphere, painted once: limb darkening, granulation, a sunspot group; it turns slowly
        const sun = art('sun', Rs * 2.04, Rs * 2.04, c => paintSun(c, Rs * 1.02, Rs * 1.02, Rs, cells));
        put(c, sun, x, y, Rs * 2.04, Rs * 2.04, t * 0.01, 1, 1, f);
      },
    };
  });

  /* =================================================================
     23  Sinners — the juke joint burns: twin bonfires, embers to the sky
     ================================================================= */
  /* a pile of crossed logs, charred, cracks glowing (two layers: wood, and embers drawn additively) */
  function paintLogs(c, x, y, w, seed, embers) {
    const rnd = rng(seed), logs = [];
    for (let i = 0; i < 7; i++) logs.push({ a: (rnd() - 0.5) * 1.1 + (i % 2 ? 0.35 : -0.35), l: w * (0.45 + rnd() * 0.3), r: w * (0.035 + rnd() * 0.02), dx: (rnd() - 0.5) * w * 0.5, dy: -rnd() * w * 0.08 });
    for (const lg of logs) {
      c.save(); c.translate(x + lg.dx, y + lg.dy); c.rotate(lg.a);
      const P = c => { c.moveTo(-lg.l / 2, -lg.r); c.lineTo(lg.l / 2, -lg.r * 0.9); c.ellipse(lg.l / 2, 0, lg.r * 0.4, lg.r * 0.9, 0, -Math.PI / 2, Math.PI / 2); c.lineTo(-lg.l / 2, lg.r); c.ellipse(-lg.l / 2, 0, lg.r * 0.4, lg.r, 0, Math.PI / 2, Math.PI * 1.5); c.closePath(); };
      if (!embers) {
        fillP(c, P, lin(c, 0, -lg.r, 0, lg.r, ['#2a1c16', '#120a08', '#050303']));
        within(c, P, c => { c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = lg.r * 0.12; for (let k = 0; k < 9; k++) { const xx = -lg.l / 2 + rnd() * lg.l; c.beginPath(); c.moveTo(xx, -lg.r); c.lineTo(xx + lg.r * 0.4, lg.r); c.stroke(); } });
        c.beginPath(); c.ellipse(lg.l / 2, 0, lg.r * 0.4, lg.r * 0.9, 0, 0, TAU); c.fillStyle = rad(c, lg.l / 2, 0, 0, lg.r, ['#3a2a1c', '#1a0e08']); c.fill();
      } else { // glowing fissures and the hot underside
        within(c, P, c => {
          c.strokeStyle = 'rgba(255,120,30,0.9)'; c.lineWidth = lg.r * 0.12;
          for (let k = 0; k < 10; k++) { const xx = -lg.l / 2 + rnd() * lg.l, yy = (rnd() - 0.5) * lg.r * 1.4; c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + lg.r * (0.6 + rnd()), yy + (rnd() - 0.5) * lg.r * 0.5); c.stroke(); }
          c.fillStyle = lin(c, 0, -lg.r, 0, lg.r, ['rgba(255,90,20,0)', 'rgba(255,110,30,0.55)']); c.fillRect(-lg.l, -lg.r, lg.l * 2, lg.r * 2);
        });
        c.beginPath(); c.ellipse(lg.l / 2, 0, lg.r * 0.3, lg.r * 0.7, 0, 0, TAU); c.fillStyle = 'rgba(255,140,40,0.7)'; c.fill();
      }
      c.restore();
    }
    if (embers) { c.fillStyle = rad(c, x, y + w * 0.02, 0, w * 0.5, ['rgba(255,170,60,0.9)', 'rgba(255,90,20,0.4)', 'rgba(255,60,10,0)']); c.beginPath(); c.ellipse(x, y + w * 0.02, w * 0.5, w * 0.08, 0, 0, TAU); c.fill(); }
  }
  function drawLogs(A, art, g, f, t) {
    const c = A.ctx, w = g.W * 0.2, h = w * 0.5;
    for (const sd of [-1, 1]) {
      const bx = g.cx + sd * g.W * 0.36, by = g.bot - g.ch * 0.03, k = sd < 0 ? 'l' : 'r';
      const wood = art('wood' + k, w * 1.1, h, c => paintLogs(c, w * 0.55, h * 0.6, w, sd < 0 ? 167 : 173, false)), hot = art('hot' + k, w * 1.1, h, c => paintLogs(c, w * 0.55, h * 0.6, w, sd < 0 ? 167 : 173, true));
      c.globalAlpha = f; c.drawImage(wood, bx - w * 0.55, by - h * 0.6, w * 1.1, h);
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = f * (0.65 + 0.25 * Math.sin(t * 5.3 + sd) * Math.sin(t * 2.1)); c.drawImage(hot, bx - w * 0.55, by - h * 0.6, w * 1.1, h);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
  }
  def('bonfire2d', A => { // Canvas-2D version, used when WebGL is unavailable
    let t = 0, acc = 0, eacc = 0; const art = Art(A);
    const fire = Fire(A, ['#ffffff', '#ffe08a', '#ffa030', '#ff4a10', '#6a1206'], { buoy: 520, turb: 110, grow: 0.9, alpha: 0.85, max: 1000 });
    const sp = Sparks(A);
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K;
        acc += dt * 460; eacc += dt * 36;
        while (acc >= 1) { acc--; const sd = Math.random() < 0.5 ? -1 : 1, bx = g.cx + sd * g.W * 0.36, w = g.W * 0.11, u = (R(-1, 1) + R(-1, 1)) / 2; fire.add(bx + u * w, g.bot - g.ch * 0.01, R(-20, 20) * K, -R(40, 140) * K, g.ch * R(0.05, 0.09) * (1 - Math.abs(u) * 0.5), R(0.6, 1.4)); }
        while (eacc >= 1) { eacc--; const sd = Math.random() < 0.5 ? -1 : 1, bx = g.cx + sd * g.W * 0.36; sp.add(bx + R(-1, 1) * g.W * 0.08, g.bot - g.ch * 0.2, R(-60, 60) * K, -R(150, 340) * K, R(1.5, 3), pick(['#ffb04a', '#ffd36b', '#ff7a2a']), R(1.5, 2.8), -60, 0.3); }
        for (const p of sp.ps) p.vx += Math.sin(t * 3 + p.y * 0.02) * 60 * K * dt;
        fire.update(dt); sp.update(dt);
      },
      draw() {
        const g = G(A), c = pen(A, 'lighter'), f = this.fa;
        for (const sd of [-1, 1]) glow(c, g.cx + sd * g.W * 0.36, g.bot - g.ch * 0.15, g.ch * 0.8, '#ff5a1a', (0.22 + 0.06 * Math.sin(t * 13 + sd)) * f);
        c.globalCompositeOperation = 'source-over'; drawLogs(A, art, g, f, t); c.globalCompositeOperation = 'lighter';
        fire.draw(c, f); sp.draw(c, f);
      },
    };
  });

  /* GPU version: layered volumetric flames + ember streaks + smoke, glowing through the bloom pass */
  def('bonfire', (A, o) => {
    if (!A.gpu) return HEROES.bonfire2d(A, o);
    const gpu = A.gpu; let t = 0, flames = null; const art = Art(A);
    const acc = {}, tick = (k, rate, dt) => { acc[k] = (acc[k] || 0) + rate * dt; const n = acc[k] | 0; acc[k] -= n; return n; };
    const SIDES = [-1, 1];
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K, f = this.fa, base = g.bot + g.ch * 0.02;
        if (!flames) flames = SIDES.flatMap(() => [gpu.flame({ palette: 'fire' }), gpu.flame({ palette: 'fire', speed: 1.25 }), gpu.flame({ palette: 'red', speed: 0.85 })]);
        SIDES.forEach((sd, j) => {
          const bx = g.cx + sd * g.W * 0.36;
          flames[j * 3].set({ x: bx, y: base, w: g.W * 0.2, h: g.ch * 0.62, alpha: f });
          flames[j * 3 + 1].set({ x: bx - sd * g.W * 0.07, y: base, w: g.W * 0.11, h: g.ch * 0.42, alpha: f });
          flames[j * 3 + 2].set({ x: bx + sd * g.W * 0.08, y: base, w: g.W * 0.12, h: g.ch * 0.34, alpha: 0.9 * f });
        });
        if (this.ending) return;
        for (const sd of SIDES) {
          const bx = g.cx + sd * g.W * 0.36, k = sd < 0 ? 'l' : 'r';
          for (let i = tick('e' + k, 34, dt); i-- > 0;) gpu.emit('spark', { x: bx + R(-0.08, 0.08) * g.W, y: base - g.ch * R(0.1, 0.35), vx: R(-50, 50) * K, vy: -R(160, 340) * K, gy: -30 * K, drag: 0.35, life: R(1.6, 3.2), size: R(2.5, 4.5) * K, color: pick(['#ffb04a', '#ffd36b', '#ff7a2a']), intensity: 3 });
          for (let i = tick('p' + k, 50, dt); i-- > 0;) gpu.emit('fire', { x: bx + R(-0.07, 0.07) * g.W, y: base - g.ch * 0.02, vx: R(-20, 20) * K, vy: -R(60, 150) * K, gy: -280 * K, drag: 0.7, life: R(0.5, 1.1), size0: g.ch * R(0.05, 0.08), size1: g.ch * R(0.1, 0.16), color: '#ff5a14', intensity: 1.1 });
          for (let i = tick('s' + k, 7, dt); i-- > 0;) gpu.emit('smoke', { x: bx + R(-0.05, 0.05) * g.W, y: base - g.ch * 0.55, vx: R(-15, 15) * K, vy: -R(25, 55) * K, gy: -12 * K, drag: 0.3, life: R(3, 5), size0: g.ch * 0.12, size1: g.ch * 0.32, color: '#241c1e', intensity: 0.5 });
        }
      },
      draw() { // warm light the fires throw on the scene
        const g = G(A), c = pen(A, 'lighter'), f = this.fa;
        for (const sd of SIDES) glow(c, g.cx + sd * g.W * 0.36, g.bot - g.ch * 0.15, g.ch * 0.85, '#ff5a1a', (0.2 + 0.06 * Math.sin(t * 13 + sd)) * f);
        c.globalCompositeOperation = 'source-over'; drawLogs(A, art, g, f, t);
      },
      dispose() { flames?.forEach(fl => fl.remove()); flames = null; },
    };
  });

  /* =================================================================
     24  Coco — the glowing marigold bridge arching over everything
     ================================================================= */
  /* a marigold petal: ruffled, fan-shaped, deeper at the base, a lit frilled edge */
  function paintMarigoldPetal(c, x, y, r, col, dark) {
    const P = c => { c.moveTo(x, y + r * 0.5); c.quadraticCurveTo(x - r * 0.62, y + r * 0.1, x - r * 0.48, y - r * 0.32); for (let i = 0; i <= 6; i++) { const u = i / 6, a = Math.PI * (1.15 + 0.7 * u), rr = r * (0.52 + (i % 2) * 0.08); c.lineTo(x + Math.cos(a) * rr, y + r * 0.05 + Math.sin(a) * rr); } c.quadraticCurveTo(x + r * 0.62, y + r * 0.1, x, y + r * 0.5); c.closePath(); };
    fillP(c, P, lin(c, 0, y + r * 0.5, 0, y - r * 0.5, [dark, col, '#ffe08a']));
    within(c, P, c => { c.strokeStyle = 'rgba(120,40,0,0.35)'; c.lineWidth = r * 0.04; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x, y + r * 0.45); c.lineTo(x + i * r * 0.18, y - r * 0.4); c.stroke(); } });
    inner(c, P, 'rgba(110,30,0,0.55)', r * 0.15, 0, -r * 0.08);
  }
  def('marigoldBridge', A => {
    let t = 0, key = '', art = null, halo = null, acc = 0; const flow = [], falling = [];
    const P = (g, u) => { // cubic arch from bottom-left over the top to bottom-right
      const p0 = [-0.02 * g.W, g.bot + g.ch * 0.02], p1 = [0.16 * g.W, g.top - g.ch * 0.1], p2 = [0.84 * g.W, g.top - g.ch * 0.1], p3 = [1.02 * g.W, g.bot + g.ch * 0.02], v = 1 - u;
      return [v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0], v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1]];
    };
    const thick = (g, u) => g.ch * (0.08 - 0.035 * Math.sin(Math.PI * u));
    function render(g, dpr) {
      const W = g.W * dpr, H = g.H * dpr, cols = [['#ff9d1c', '#b84a06'], ['#ffb733', '#c85a08'], ['#ef7d0e', '#a03a04'], ['#ffc54a', '#d06a10'], ['#e86a0a', '#8a2a02']];
      const pets = cols.map(([a, b]) => offscreen(64, 64, c => paintMarigoldPetal(c, 32, 32, 30, a, b)));
      art = offscreen(W, H, c => {
        c.scale(dpr, dpr);
        for (let i = 0; i < 1500; i++) {
          const u = Math.random(), [x, y] = P(g, u), [x2, y2] = P(g, Math.min(1, u + 0.001)), a = Math.atan2(y2 - y, x2 - x) + Math.PI / 2, d = R(-0.5, 0.5) * thick(g, u);
          const k = (Math.random() * pets.length) | 0, under = d > 0.15 * thick(g, u), sz = g.ch * R(0.02, 0.034); // the arch's underside is in shadow
          put(c, pets[k], x + Math.cos(a) * d, y + Math.sin(a) * d, sz, sz, R(0, TAU), 1, 1, under ? 0.75 : 0.97);
          if (under) { c.globalAlpha = 0.35; c.fillStyle = '#5a1004'; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, sz * 0.4, 0, TAU); c.fill(); c.globalAlpha = 1; }
        }
      });
      halo = offscreen(W / 4, H / 4, c => { c.filter = 'blur(6px)'; c.drawImage(art, 0, 0, W / 4, H / 4); });
    }
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K;
        while (flow.length < 60) flow.push({ u: Math.random(), sp: R(0.03, 0.07) * (Math.random() < 0.5 ? 1 : -1), d: R(-0.4, 0.4), ph: R(0, TAU) });
        for (const p of flow) { p.u += p.sp * dt; if (p.u > 1) p.u -= 1; if (p.u < 0) p.u += 1; }
        acc += dt * 1.6;
        while (acc >= 1 && !this.ending) { acc--; const u = R(0.08, 0.92), [x, y] = P(g, u); falling.push({ x, y, vx: R(-20, 20) * K, vy: R(20, 40) * K, rot: R(0, TAU), vr: R(-2, 2), age: 0, c: pick(['#ff9d1c', '#ffb733', '#ef7d0e']) }); }
        for (let i = falling.length - 1; i >= 0; i--) { const p = falling[i]; p.age += dt; p.x += (p.vx + Math.sin(p.age * 2 + p.rot) * 30 * K) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; if (p.age > 6) falling.splice(i, 1); }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, k2 = g.W + 'x' + g.H + 'x' + A.DPR;
        if (key !== k2) { key = k2; render(g, A.DPR); }
        const pulse = 0.75 + 0.25 * Math.sin(t * 1.3);
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.9 * pulse * f; c.drawImage(halo, 0, 0, g.W * A.DPR, g.H * A.DPR);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f; c.drawImage(art, 0, 0);
        c.setTransform(A.DPR, 0, 0, A.DPR, 0, 0); c.globalAlpha = 1;
        c.globalCompositeOperation = 'lighter';
        const su = (t * 0.08) % 1, [sx, sy] = P(g, su); glow(c, sx, sy, g.ch * 0.18, '#ffb733', 0.35 * f);
        for (const p of flow) { const [x, y] = P(g, p.u); glow(c, x, y + p.d * thick(g, p.u), 9 * K, '#ffe08a', 0.7 * f * (0.5 + 0.5 * Math.sin(t * 4 + p.ph))); }
        c.globalCompositeOperation = 'source-over';
        for (const p of falling) blit(c, A.sprite({ s: 'petal', c: p.c, glow: 'rgba(255,150,40,0.8)' }, 64), p.x, p.y, g.ch * 0.026, p.rot, Math.cos(p.age * 3), f * (1 - sm(4.5, 6, p.age)));
      },
    };
  });

  /* =================================================================
     25  Lilo & Stitch — a Hawaiian sunset over the sea, palms swaying
     ================================================================= */
  /* palms painted once: a ringed, tapering trunk and a crown of pinnate fronds whose leaflets hang
     under gravity, coconuts at the heart; silhouettes rim-lit by the sun. The crown sways as one piece. */
  function palmGeom(bx, by, h, lean) { const tx = bx + lean * h * 0.35, ty = by - h; return { tx, ty, p: u => [bx + (tx - bx) * u + Math.sin(u * Math.PI) * lean * h * 0.1, by + (ty - by) * u] }; }
  function paintTrunk(c, bx, by, h, lean, sunDir) {
    const { p } = palmGeom(bx, by, h, lean), N = 30, wd = u => h * (0.038 - u * 0.02);
    const L = [], Rr = [];
    for (let i = 0; i <= N; i++) { const u = i / N, [x, y] = p(u), [x2, y2] = p(Math.min(1, u + 0.01)), a = Math.atan2(y2 - y, x2 - x) + Math.PI / 2; L.push([x + Math.cos(a) * wd(u), y + Math.sin(a) * wd(u)]); Rr.push([x - Math.cos(a) * wd(u), y - Math.sin(a) * wd(u)]); }
    const P = c => { L.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); for (let i = N; i >= 0; i--) c.lineTo(Rr[i][0], Rr[i][1]); c.closePath(); };
    fillP(c, P, '#120a10');
    within(c, P, c => { // ring scars
      for (let i = 1; i < N * 2; i++) { const u = i / (N * 2), [x, y] = p(u), w = wd(u); c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = h * 0.004; c.beginPath(); c.ellipse(x, y, w * 1.1, w * 0.25, 0, 0, Math.PI); c.stroke(); c.strokeStyle = 'rgba(120,60,50,0.25)'; c.beginPath(); c.ellipse(x, y - h * 0.004, w * 1.1, w * 0.25, 0, 0.2, Math.PI - 0.2); c.stroke(); }
    });
    inner(c, P, 'rgba(255,140,70,0.55)', h * 0.012, -sunDir * h * 0.01, 0);
  }
  function paintCrown(c, x, y, h, seed, sunDir) {
    const rnd = rng(seed), fronds = [];
    for (let i = 0; i < 11; i++) fronds.push({ a: -Math.PI / 2 + (i - 5) * 0.36 + (rnd() - 0.5) * 0.2, L: h * (0.32 + rnd() * 0.12) * (Math.abs(i - 5) > 4 ? 0.85 : 1) });
    fronds.sort((a, b) => Math.abs(b.a + Math.PI / 2) - Math.abs(a.a + Math.PI / 2)); // outer (drooping) ones behind
    const sil = '#0c070c';
    for (const fr of fronds) {
      const ca = Math.cos(fr.a), sa = Math.sin(fr.a), L = fr.L, droop = L * (0.25 + 0.5 * Math.abs(ca));
      const ex = x + ca * L, ey = y + sa * L * 0.55 + droop, mx = x + ca * L * 0.55, my = y + sa * L * 0.6 - L * 0.05;
      const Q = u => [(1 - u) * (1 - u) * x + 2 * (1 - u) * u * mx + u * u * ex, (1 - u) * (1 - u) * y + 2 * (1 - u) * u * my + u * u * ey];
      c.strokeStyle = sil; c.lineWidth = h * 0.008; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(mx, my, ex, ey); c.stroke();
      c.fillStyle = sil;
      for (let k = 2; k <= 30; k++) {
        const u = k / 30, [px, py] = Q(u), [qx, qy] = Q(Math.min(1, u + 0.02)), ta = Math.atan2(qy - py, qx - px), ll = L * 0.24 * Math.pow(Math.sin(Math.PI * Math.min(0.93, u * 0.88 + 0.05)), 0.7);
        for (const sd of [-1, 1]) {
          let la = ta + sd * 0.95; la += (Math.PI / 2 - la) * 0.35 * (0.5 + 0.5 * Math.sin(la)); // leaflets sag toward the ground
          const lx = px + Math.cos(la) * ll, ly = py + Math.sin(la) * ll + ll * 0.25, nx = -Math.sin(la) * h * 0.005, ny = Math.cos(la) * h * 0.005;
          c.beginPath(); c.moveTo(px + nx, py + ny); c.quadraticCurveTo((px + lx) / 2 + nx * 1.6, (py + ly) / 2 + ny * 1.6 + ll * 0.08, lx, ly); c.lineTo(px - nx, py - ny); c.closePath(); c.fill();
        }
      }
    }
    for (const [dx, dy] of [[-0.012, 0.012], [0.01, 0.016], [0, 0.026], [0.02, 0.006]]) { c.beginPath(); c.arc(x + dx * h, y + dy * h, h * 0.016, 0, TAU); c.fillStyle = rad(c, x + dx * h - sunDir * h * 0.006, y + dy * h - h * 0.006, 0, h * 0.016, ['#4a2a18', '#1a0c08', '#080406']); c.fill(); }
  }
  function paintIsland(c, g, hz, side) { // volcanic ridges on the horizon, hazy purple
    const rnd = rng(97), x0 = side > 0 ? g.W * 0.55 : 0, x1 = side > 0 ? g.W : g.W * 0.45;
    for (const [hk, col] of [[0.16, 'rgba(70,34,80,0.75)'], [0.1, 'rgba(46,20,56,0.9)']]) {
      c.beginPath(); c.moveTo(x0, hz);
      for (let i = 0; i <= 40; i++) { const u = i / 40, env = Math.sin(Math.PI * u) ** 0.6, xx = x0 + (x1 - x0) * u; c.lineTo(xx, hz - g.ch * hk * env * (0.65 + 0.35 * Math.sin(u * 17 + hk * 40) * rnd())); }
      c.lineTo(x1, hz); c.closePath(); c.fillStyle = col; c.fill();
    }
  }
  function paintSunsetSky(c, g, hz, sx, sr, side) {
    const rnd = rng(101);
    c.fillStyle = lin(c, 0, g.top, 0, hz, ['rgba(36,16,66,0.55)', 'rgba(120,40,100,0.45)', 'rgba(230,100,80,0.55)', 'rgba(255,170,90,0.7)']); c.fillRect(0, g.top, g.W, hz - g.top);
    c.save(); c.filter = `blur(${g.ch * 0.006 * dpr(c)}px)`;
    for (let i = 0; i < 11; i++) { // long, wispy sunset clouds, lit from below
      const cy = g.top + g.ch * (0.08 + rnd() * 0.5), cx = rnd() * g.W, cw = g.W * (0.12 + rnd() * 0.22), chh = g.ch * (0.01 + rnd() * 0.016), k = (cy - g.top) / (hz - g.top);
      c.fillStyle = lin(c, 0, cy - chh * 2, 0, cy + chh * 1.5, [`rgba(80,36,86,${0.5 - k * 0.2})`, `rgba(255,${120 + k * 60 | 0},${110 - k * 30 | 0},${0.3 + k * 0.3})`]);
      c.beginPath();
      for (let j = 0; j < 5; j++) { const ox = (rnd() - 0.5) * cw * 1.2, oy = (rnd() - 0.6) * chh * 1.6, rw = cw * (0.3 + rnd() * 0.5), rh = chh * (0.6 + rnd() * 0.8); c.moveTo(cx + ox + rw, cy + oy); c.ellipse(cx + ox, cy + oy, rw, rh, 0, 0, TAU); }
      c.fill();
    }
    c.restore();
    paintIsland(c, g, hz, -side);
    c.fillStyle = lin(c, 0, hz, 0, g.bot, ['rgba(60,30,60,1)', 'rgba(20,14,34,1)', 'rgba(6,8,20,1)']); c.fillRect(0, hz, g.W, g.bot - hz);
    c.fillStyle = 'rgba(255,190,120,0.5)'; c.fillRect(0, hz, g.W, Math.max(1, g.ch * 0.002));
  }
  def('tropicalSunset', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    const PALMS = [[0.03, 0.85, 0.55, 3], [0.11, 0.6, 0.3, 5], [0.97, 0.78, -0.5, 7]];
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, hz = g.top + g.ch * 0.8, sx = sideX(g, s, 0.25), sr = g.ch * 0.1, tag = `${g.top | 0}`;
        const sky = art('sky', g.W, g.ch, c => { c.translate(0, -g.top); paintSunsetSky(c, g, hz, sx, sr, s); }, tag);
        c.globalAlpha = f; c.drawImage(sky, 0, g.top, g.W, g.ch);
        c.globalCompositeOperation = 'lighter';
        glow(c, sx, hz - sr * 0.3, g.ch * 0.7, '#ff9a4a', 0.35 * f);
        c.save(); c.beginPath(); c.rect(0, g.top, g.W, hz - g.top); c.clip();
        c.fillStyle = rad(c, sx, hz - sr * 0.3, 0, sr, [`rgba(255,250,220,${f})`, `rgba(255,210,120,${f})`, `rgba(255,140,60,${0.9 * f})`]); c.beginPath(); c.arc(sx, hz - sr * 0.3, sr, 0, TAU); c.fill();
        c.restore();
        for (let k = 0; k < 30; k++) { // sun glitter on the water
          const yy = hz + 3 * K + k * (g.bot - hz) / 30, w = sr * (0.4 + k * 0.05) * (0.4 + 0.6 * Math.abs(Math.sin(t * 2.4 + k * 1.9)));
          c.fillStyle = `rgba(255,190,110,${0.5 * f * (1 - k / 34)})`; c.fillRect(sx - w + Math.sin(t + k) * 6 * K, yy, w * 2, 1.6 * K);
        }
        c.strokeStyle = `rgba(255,170,120,${0.12 * f})`; c.lineWidth = 1 * K; c.beginPath();
        for (let k = 0; k < 14; k++) { const yy = hz + (k + 1) * (g.bot - hz) / 15, ox = ((t * 20 + k * 97) % g.W); c.moveTo(ox, yy); c.lineTo(ox + g.W * 0.08, yy); }
        c.stroke();
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        for (const [u, hk, lean, seed] of PALMS) {
          const bx = g.W * u, h = g.ch * hk, sd = Math.sign(sx - bx), { tx, ty } = palmGeom(bx, g.bot, h, lean);
          const bw = h * 0.9, bxo = Math.min(bx, tx) - h * 0.1, byo = ty - h * 0.05;
          const trunk = art('trunk' + seed, bw, g.bot - byo + 4, c => { c.translate(-bxo, -byo); paintTrunk(c, bx, g.bot, h, lean, sd); }, `${bxo | 0},${byo | 0}`);
          const C = h * 1.05, crown = art('crown' + seed, C, C, c => paintCrown(c, C / 2, C * 0.4, h, seed, sd));
          c.drawImage(trunk, bxo, byo, bw, g.bot - byo + 4);
          put(c, crown, tx, ty + C * 0.1, C, C, Math.sin(t * 0.7 + seed) * 0.05, 1, 1, f);
        }
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Lilo & Stitch — a Hawaiian morning: palms in the sun, a green island, surf on the sand, a surfboard standing by ---------- */
  /* Painted once: a clear morning sky with sunlit cumulus; a lush volcanic island on the horizon (fluted green ridges, hazy valleys);
     the sea from pale horizon to deep blue to turquoise shallows; the beach (warm sand, ripples, shells, palm and board shadows);
     three palms lit from the sun's side (ringed tan trunks, green fronds with yellow-lit tops); a longboard stuck upright in the
     sand with a hibiscus decal, stripes and a lei draped over it.
     Per frame: the crowns sway, clouds drift, sun glitter dances under the sun, swells roll in and break, the swash runs up the
     sand and back leaving a glossy wet band, and a soft daylight glow sits behind the monogram (no dark veil). */
  const LS = { hz: 0.74, shore: 0.87, palms: [[0.03, 0.85, 0.55, 3], [0.11, 0.6, 0.3, 5], [0.97, 0.78, -0.5, 7]] };
  function paintTrunkDay(c, bx, by, h, lean, sd) {
    const { p } = palmGeom(bx, by, h, lean), N = 30, wd = u => h * (0.038 - u * 0.02), L = [], Rr = [];
    for (let i = 0; i <= N; i++) { const u = i / N, [x, y] = p(u), [x2, y2] = p(Math.min(1, u + 0.01)), a = Math.atan2(y2 - y, x2 - x) + Math.PI / 2; L.push([x + Math.cos(a) * wd(u), y + Math.sin(a) * wd(u)]); Rr.push([x - Math.cos(a) * wd(u), y - Math.sin(a) * wd(u)]); }
    const P = c => { L.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); for (let i = N; i >= 0; i--) c.lineTo(Rr[i][0], Rr[i][1]); c.closePath(); };
    const [x0] = p(0); fillP(c, P, lin(c, x0 - h * 0.04 * sd, 0, x0 + h * 0.04 * sd, 0, ['#5a4a3a', '#7a6a56', '#a8977c', '#c8b698']));
    within(c, P, c => { const r3 = rng(bx | 0); for (let i = 0; i < 260; i++) { const u = r3(), [x, y] = p(u), w = wd(u); c.fillStyle = r3() < 0.5 ? 'rgba(40,30,20,0.25)' : 'rgba(240,225,200,0.2)'; c.fillRect(x + (r3() - 0.5) * w * 2, y, h * 0.003, h * (0.004 + r3() * 0.01)); } for (let i = 1; i < N * 2; i++) { const u = i / (N * 2), [x, y] = p(u), w = wd(u); c.strokeStyle = `rgba(70,50,30,${0.18 + 0.14 * Math.sin(i * 2.3) ** 2})`; c.lineWidth = h * 0.003; c.beginPath(); c.ellipse(x, y, w * 1.1, w * 0.25, 0, 0, Math.PI); c.stroke(); c.strokeStyle = 'rgba(255,240,210,0.12)'; c.beginPath(); c.ellipse(x, y - h * 0.004, w * 1.1, w * 0.25, 0, 0.2, Math.PI - 0.2); c.stroke(); } });
  }
  function paintCrownDay(c, x, y, h, seed, sd) {
    const rnd = rng(seed), fronds = [];
    for (let i = 0; i < 12; i++) fronds.push({ a: -Math.PI / 2 + (i - 5.5) * 0.34 + (rnd() - 0.5) * 0.2, L: h * (0.32 + rnd() * 0.12) * (Math.abs(i - 5.5) > 4.5 ? 0.85 : 1) });
    fronds.sort((a, b) => Math.abs(b.a + Math.PI / 2) - Math.abs(a.a + Math.PI / 2));
    for (const fr of fronds) {
      const ca = Math.cos(fr.a), sa = Math.sin(fr.a), L = fr.L, droop = L * (0.25 + 0.5 * Math.abs(ca)), lit = 0.5 + 0.5 * ca * sd; // fronds toward the sun catch more light
      const ex = x + ca * L, ey = y + sa * L * 0.55 + droop, mx = x + ca * L * 0.55, my = y + sa * L * 0.6 - L * 0.05;
      const Q = u => [(1 - u) * (1 - u) * x + 2 * (1 - u) * u * mx + u * u * ex, (1 - u) * (1 - u) * y + 2 * (1 - u) * u * my + u * u * ey];
      c.strokeStyle = '#6a6a2a'; c.lineWidth = h * 0.008; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(mx, my, ex, ey); c.stroke();
      for (let k = 2; k <= 30; k++) {
        const u = k / 30, [px, py] = Q(u), [qx, qy] = Q(Math.min(1, u + 0.02)), ta = Math.atan2(qy - py, qx - px), ll = L * 0.24 * Math.pow(Math.sin(Math.PI * Math.min(0.93, u * 0.88 + 0.05)), 0.7);
        for (const s2 of [-1, 1]) {
          let la = ta + s2 * 0.95; la += (Math.PI / 2 - la) * 0.35 * (0.5 + 0.5 * Math.sin(la));
          const lx = px + Math.cos(la) * ll, ly = py + Math.sin(la) * ll + ll * 0.25, nx = -Math.sin(la) * h * 0.005, ny = Math.cos(la) * h * 0.005, up = s2 < 0 ? 1 : 0.55, k2 = clamp(lit * up * (0.7 + 0.3 * rnd()) + u * 0.1, 0, 1);
          c.fillStyle = `rgb(${(30 + 120 * k2) | 0},${(80 + 110 * k2) | 0},${(30 + 40 * k2) | 0})`;
          c.beginPath(); c.moveTo(px + nx, py + ny); c.quadraticCurveTo((px + lx) / 2 + nx * 1.6, (py + ly) / 2 + ny * 1.6 + ll * 0.08, lx, ly); c.lineTo(px - nx, py - ny); c.closePath(); c.fill();
        }
      }
    }
    for (const [dx, dy] of [[-0.012, 0.012], [0.01, 0.016], [0, 0.026], [0.02, 0.006]]) { c.beginPath(); c.arc(x + dx * h, y + dy * h, h * 0.016, 0, TAU); c.fillStyle = rad(c, x + dx * h + sd * h * 0.006, y + dy * h - h * 0.006, 0, h * 0.016, ['#c8a040', '#6a5a1a', '#3a3010']); c.fill(); }
  }
  function paintMorningSky(c, g, sx, sy, side) {
    const W = g.W, Y = v => g.top + v * g.ch, hz = Y(LS.hz), rnd = rng(808);
    c.fillStyle = lin(c, 0, 0, 0, hz, ['#2262b0', '#3c82c8', '#62a2d8', '#94c2de', '#c4dce6']); c.fillRect(0, 0, W, hz);
    c.fillStyle = rad(c, sx, sy, 0, g.ch * 0.8, ['rgba(255,250,230,0.35)', 'rgba(255,245,220,0.1)', 'rgba(255,245,220,0)']); c.fillRect(0, 0, W, hz); // the sky warms round the sun
    // the island: fluted volcanic ridges, greener near, bluer far
    const x0 = side > 0 ? -W * 0.02 : W * 0.6, x1 = side > 0 ? W * 0.4 : W * 1.02;
    for (const [hk, top, bot, seed] of [[0.17, '#7aa4b4', '#9cc0c8', 5], [0.12, '#3e7a5a', '#6aa07a', 9]]) {
      const r2 = rng(seed), pts = []; for (let i = 0; i <= 60; i++) { const u = i / 60, env = Math.pow(Math.sin(Math.PI * (side > 0 ? 0.15 + 0.85 * u : u * 0.85)), 0.7), xx = x0 + (x1 - x0) * u; pts.push([xx, hz - g.ch * hk * env * (0.7 + 0.3 * Math.sin(u * 13 + seed) * (0.6 + 0.4 * r2()))]); }
      const P = cc => { cc.moveTo(x0, hz); pts.forEach(p => cc.lineTo(...p)); cc.lineTo(x1, hz); cc.closePath(); };
      fillP(c, P, lin(c, 0, hz - g.ch * hk, 0, hz, [top, bot]));
      within(c, P, cc => { for (let i = 0; i < 70; i++) { const xx = x0 + (x1 - x0) * r2(); cc.strokeStyle = r2() < 0.5 ? 'rgba(20,50,30,0.25)' : 'rgba(220,240,200,0.18)'; cc.lineWidth = g.ch * (0.002 + r2() * 0.004); cc.beginPath(); cc.moveTo(xx, hz - g.ch * hk); cc.quadraticCurveTo(xx + (r2() - 0.5) * g.ch * 0.02, hz - g.ch * hk * 0.5, xx + (r2() - 0.5) * g.ch * 0.03, hz); cc.stroke(); } }); // the fluted pali
      c.fillStyle = lin(c, 0, hz - g.ch * hk * 0.4, 0, hz, ['rgba(220,236,240,0)', 'rgba(220,236,240,0.55)']); c.fillRect(Math.min(x0, x1), hz - g.ch * hk * 0.4, Math.abs(x1 - x0), g.ch * hk * 0.4); // haze at its foot
    }
    // the sea: pale at the horizon, deep blue, then turquoise over the sand
    const sh = Y(LS.shore); c.fillStyle = lin(c, 0, hz, 0, sh, [[0, '#94c0d4'], [0.25, '#2e7eae'], [0.6, '#1a88a2'], [1, '#3ebcb4']]); c.fillRect(0, hz, W, sh - hz + g.ch * 0.02);
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(0, hz, W, Math.max(1, g.ch * 0.0015));
    for (let i = 0; i < 260; i++) { const y = hz + Math.pow(rnd(), 1.4) * (sh - hz), k = (y - hz) / (sh - hz), w = g.ch * (0.01 + k * 0.06) * (0.4 + rnd()); c.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.08 + k * 0.1})` : `rgba(10,60,100,${0.08 + k * 0.12})`; c.fillRect(rnd() * W, y, w, Math.max(1, g.K * (0.6 + k * 1.5))); } // swell texture
    c.fillStyle = lin(c, 0, sh - g.ch * 0.04, 0, sh, ['rgba(120,230,215,0)', 'rgba(150,240,220,0.5)']); c.fillRect(0, sh - g.ch * 0.04, W, g.ch * 0.04); // shallows over the sand
  }
  function paintBeach(c, g, sx, board) { // the sand from the swash line down, with ripples, shells and shadows
    const W = g.W, Y = v => g.top + v * g.ch, rnd = rng(1959), sh = Y(LS.shore), K = g.K;
    const edge = x => sh + Math.sin(x / W * 7 + 0.5) * g.ch * 0.008 + Math.sin(x / W * 19) * g.ch * 0.003;
    const P = cc => { cc.moveTo(0, g.H); for (let x = 0; x <= W; x += 8 * K) cc.lineTo(x, edge(x)); cc.lineTo(W, g.H); cc.closePath(); };
    fillP(c, P, lin(c, 0, sh, 0, g.bot, ['#c8b490', '#e0caa0', '#d6b886', '#c4a06a']));
    within(c, P, cc => {
      for (let i = 0; i < 2600; i++) { cc.fillStyle = pick(['rgba(255,250,235,0.5)', 'rgba(150,110,60,0.25)', 'rgba(255,255,255,0.35)']); cc.fillRect(rnd() * W, sh + rnd() * (g.bot - sh), Math.max(1, K), Math.max(1, K)); } // grains
      for (let i = 0; i < 40; i++) { const y = sh + g.ch * 0.03 + rnd() * (g.bot - sh), x = rnd() * W, w = g.ch * (0.05 + rnd() * 0.1); cc.strokeStyle = 'rgba(160,120,70,0.18)'; cc.lineWidth = 1.2 * K; cc.beginPath(); cc.moveTo(x, y); cc.quadraticCurveTo(x + w / 2, y - g.ch * 0.004, x + w, y); cc.stroke(); cc.strokeStyle = 'rgba(255,250,230,0.3)'; cc.beginPath(); cc.moveTo(x, y - 1.5 * K); cc.quadraticCurveTo(x + w / 2, y - g.ch * 0.004 - 1.5 * K, x + w, y - 1.5 * K); cc.stroke(); } // wind ripples
      const shadow = (x, y, len, w) => { const dx = -Math.sign(sx - x) || 1; cc.fillStyle = 'rgba(60,70,110,0.22)'; cc.beginPath(); cc.ellipse(x + dx * len / 2, y, len / 2, w, 0, 0, TAU); cc.fill(); };
      for (const [u, hk] of LS.palms) shadow(W * u, g.bot - g.ch * 0.01, g.ch * hk * 0.5, g.ch * 0.02);
      shadow(W * board, Y(0.95), g.ch * 0.35, g.ch * 0.018);
      for (let i = 0; i < 9; i++) { const x = rnd() * W, y = sh + g.ch * (0.03 + rnd() * 0.1), s = g.ch * (0.006 + rnd() * 0.006); if (Math.abs(x - g.cx) < W * 0.15) continue; cc.fillStyle = pick(['#fff0e0', '#ffc8b0', '#f0e0d0']); cc.beginPath(); cc.ellipse(x, y, s, s * 0.7, rnd(), 0, TAU); cc.fill(); cc.strokeStyle = 'rgba(180,120,90,0.5)'; cc.lineWidth = 0.6 * K; for (let k = -2; k <= 2; k++) { cc.beginPath(); cc.moveTo(x, y + s * 0.6); cc.lineTo(x + k * s * 0.35, y - s * 0.5); cc.stroke(); } } // shells
    });
  }
  function paintSurfboard(c, L, sd) { // standing on its tail at (0,0), nose up at (0,-L); lit from the sd side
    const W = L * 0.27, hw = v => W / 2 * (v < 0.55 ? 0.82 + 0.18 * v / 0.55 : Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.55) / 0.45, 2.4))));
    const P = cc => { for (let i = 0; i <= 40; i++) { const v = i / 40; cc.lineTo(-hw(v), -v * L); } for (let i = 40; i >= 0; i--) { const v = i / 40; cc.lineTo(hw(v), -v * L); } cc.closePath(); };
    fillP(c, P, lin(c, -W / 2 * sd, 0, W / 2 * sd, 0, ['#a89e8a', '#e8e0cc', '#fffaf0', '#f6efe0']));
    within(c, P, cc => {
      for (const [v0, v1, col] of [[0.8, 0.86, '#e8452a'], [0.75, 0.78, '#1aa0a8'], [0.13, 0.16, '#1aa0a8'], [0.08, 0.12, '#e8452a']]) { cc.fillStyle = col; cc.fillRect(-W, -v1 * L, W * 2, (v1 - v0) * L); }
      cc.fillStyle = 'rgba(120,80,40,0.7)'; cc.fillRect(-L * 0.003, -L, L * 0.006, L); // the stringer
      const hx = 0, hy = -0.47 * L, r = W * 0.3; for (let k = 0; k < 5; k++) { const a = k * TAU / 5 - Math.PI / 2; cc.fillStyle = lin(cc, hx, hy, hx + Math.cos(a) * r, hy + Math.sin(a) * r, ['#c0103a', '#ff4a7a', '#ff8aa8']); cc.beginPath(); cc.ellipse(hx + Math.cos(a) * r * 0.5, hy + Math.sin(a) * r * 0.5, r * 0.5, r * 0.34, a, 0, TAU); cc.fill(); } // hibiscus
      cc.strokeStyle = '#ffd84a'; cc.lineWidth = W * 0.03; cc.beginPath(); cc.moveTo(hx, hy); cc.lineTo(hx + r * 0.3, hy - r * 0.55); cc.stroke(); cc.fillStyle = '#ffe070'; cc.beginPath(); cc.arc(hx + r * 0.3, hy - r * 0.55, W * 0.03, 0, TAU); cc.fill();
      cc.fillStyle = lin(cc, 0, 0, 0, 0, ['#000', '#000']); cc.fillStyle = lin(cc, -W / 2 * sd, 0, W / 2 * sd, 0, ['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.0)']); cc.fillRect(-W, -L, W * 2, L); // the shaded rail
      cc.globalCompositeOperation = 'lighter'; cc.fillStyle = lin(cc, 0, -L, 0, 0, ['rgba(255,255,255,0.0)', 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0.1)']); cc.fillRect(sd * W * 0.18 - W * 0.04, -L, W * 0.08, L); cc.globalCompositeOperation = 'source-over'; // gloss
    });
    c.strokeStyle = 'rgba(90,80,64,0.6)'; c.lineWidth = L * 0.004; c.beginPath(); P(c); c.stroke();
    // a lei draped over the board
    const ly = -0.66 * L, e = hw(0.66) * 0.96, rnd = rng(42), pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push([lerp(-e, e, u), ly + Math.sin(Math.PI * u) * L * 0.11]); } // hangs from rail to rail, so it wraps round the board
    for (const sd2 of [-1, 1]) { c.fillStyle = 'rgba(80,70,55,0.25)'; c.beginPath(); c.ellipse(sd2 * e, ly + L * 0.006, L * 0.012, L * 0.02, 0, 0, TAU); c.fill(); } // where it bends round the rails
    for (const [x, y] of pts) { c.fillStyle = 'rgba(90,60,50,0.22)'; c.beginPath(); c.arc(x + L * 0.003, y + L * 0.005, L * 0.017, 0, TAU); c.fill(); } // contact shadow on the board
    for (const [x, y] of pts) { const col = pick(['#ff4a86', '#ff8a3a', '#ffc81e', '#c04ad8', '#ff6a9a']), r = L * 0.017; for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + rnd(); c.fillStyle = col; c.beginPath(); c.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.6, r * 0.4, a, 0, TAU); c.fill(); } c.fillStyle = '#ffcc30'; c.beginPath(); c.arc(x, y, r * 0.25, 0, TAU); c.fill(); }
  }
  def('tropicalMorning', (A, o) => {
    const s = sideOf(o); let t = 0, mapTag = '', lm = null, lastF = ''; const art = Art(A);
    const logoEl = typeof document !== 'undefined' && document.querySelector('.logo');
    const CL = Array.from({ length: 8 }, (_, i) => ({ u: i / 8 + Math.random() * 0.08, v: R(0.06, 0.36), s: R(0.7, 1.3), sp: R(0.004, 0.008), seed: 40 + i }));
    return {
      update(dt) { t += dt; for (const k of CL) { k.u += k.sp * dt; if (k.u > 1.2) k.u -= 1.4; }
        if (logoEl) { const fs = `drop-shadow(0 1px 2px rgba(20,50,80,${(0.5 * this.fa).toFixed(2)})) drop-shadow(0 0 9px rgba(255,248,226,0.35))`; if (fs !== lastF) logoEl.style.filter = (lastF = fs); } },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, tag = `${g.top | 0}`, Y = v => g.top + v * g.ch, hz = Y(LS.hz), sh = Y(LS.shore);
        const sx = sideX(g, s, 0.26), sy = Y(0.1), board = 0.8;
        c.globalAlpha = f;
        c.drawImage(art('sky', g.W, g.H, cc => paintMorningSky(cc, g, sx, sy, s), tag + s), 0, 0, g.W, g.H);
        // the sun, high and white, with bloom
        c.globalCompositeOperation = 'lighter'; glow(c, sx, sy, g.ch * 0.4, '#fff2d0', 0.15 * f); glow(c, sx, sy, g.ch * 0.1, '#ffffff', 0.5 * f);
        c.fillStyle = `rgba(255,255,250,${f})`; c.beginPath(); c.arc(sx, sy, g.ch * 0.035, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over';
        // cumulus drifting slowly across, kept clear of the monogram
        for (const k of CL) { const cw = g.ch * 0.42 * k.s, chh = cw * 0.45, x = k.u * g.W, y = Y(k.v); if (Math.abs(x - g.cx) < g.ch * 0.35 && y > Y(0.18)) continue;
          c.globalAlpha = f * 0.95; c.drawImage(art('cl' + k.seed, cw, chh, (cc, w, h) => { const r2 = rng(k.seed); cc.filter = `blur(${Math.max(1, h * 0.03)}px)`;
            for (let i = 0; i < 18; i++) { const px = w * (0.18 + 0.64 * r2()), py = h * (0.45 + 0.25 * r2()), pr = Math.min(h * (0.16 + 0.18 * r2()) * (1.2 - Math.abs(px / w - 0.5)), px * 0.8, (w - px) * 0.8, py * 0.8, (h - py) * 0.8); cc.fillStyle = rad(cc, px - pr * 0.3, py - pr * 0.4, 0, pr, ['#ffffff', '#f0f5fa', '#b8cce0']); cc.beginPath(); cc.arc(px, py, pr, 0, TAU); cc.fill(); }
            }), x - cw / 2, y - chh / 2, cw, chh); }
        c.globalAlpha = f;
        // sun glitter dancing in a column under the sun, swells rolling in
        c.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 46; k++) { const v = k / 46, yy = lerp(hz + 2 * K, sh - g.ch * 0.02, v * v), w = g.ch * (0.008 + v * 0.05) * Math.max(0, Math.sin(t * 2.6 + k * 2.7)), xx = sx + Math.sin(k * 7.3 + t * 0.6) * g.ch * (0.04 + v * 0.18);
          c.fillStyle = `rgba(255,252,235,${0.7 * f * (1 - v * 0.6)})`; c.fillRect(xx - w, yy, w * 2, Math.max(1, (1 + v * 1.5) * K)); }
        for (let k = 0; k < 4; k++) { const ph = ((t * 0.07 + k / 4) % 1), yy = lerp(hz + g.ch * 0.03, sh - g.ch * 0.01, ph * ph), al = Math.sin(Math.PI * ph) * 0.5 * f; // a swell rolls in and whitens as it nears the sand
          c.strokeStyle = `rgba(255,255,255,${al * (0.3 + ph)})`; c.lineWidth = (0.8 + ph * 2.5) * K; c.beginPath(); for (let i = 0; i <= 40; i++) { const x = i / 40 * g.W, y = yy + Math.sin(i * 0.9 + k * 2 + t * 0.5) * g.ch * 0.002 * (1 + ph * 3); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
        c.globalCompositeOperation = 'source-over';
        // the beach, then the swash running up it and back
        c.drawImage(art('beach', g.W, g.H, cc => paintBeach(cc, g, sx, board), tag + s), 0, 0, g.W, g.H);
        const run = (0.5 + 0.5 * Math.sin(t * 0.55)) * g.ch * 0.03, edge = x => sh + Math.sin(x / g.W * 7 + 0.5) * g.ch * 0.008 + Math.sin(x / g.W * 19) * g.ch * 0.003, wl = x => edge(x) + run * (0.7 + 0.3 * Math.sin(x / g.W * 11 + t * 0.4));
        c.fillStyle = `rgba(150,130,100,${0.25 * f})`; c.beginPath(); c.moveTo(0, edge(0)); for (let x = 0; x <= g.W; x += 10 * K) c.lineTo(x, edge(x) + g.ch * 0.034); for (let x = g.W; x >= 0; x -= 10 * K) c.lineTo(x, edge(x)); c.fill(); // wet sand
        c.fillStyle = `rgba(120,220,215,${0.45 * f})`; c.beginPath(); for (let x = 0; x <= g.W; x += 10 * K) c.lineTo(x, wl(x)); for (let x = g.W; x >= 0; x -= 10 * K) c.lineTo(x, edge(x) - 2 * K); c.fill(); // the thin sheet of water
        c.strokeStyle = `rgba(255,255,255,${0.85 * f})`; c.lineWidth = 2 * K; c.beginPath(); for (let x = 0; x <= g.W; x += 10 * K) x ? c.lineTo(x, wl(x)) : c.moveTo(x, wl(x)); c.stroke(); // foam at its edge
        c.fillStyle = `rgba(255,255,255,${0.5 * f})`; for (let i = 0; i < 60; i++) { const x = ((i * 97.3) % 1) * g.W + (i * 37) % 60, y = wl(x) - (2 + (i % 5) * 1.6) * K; c.beginPath(); c.arc(x, y, (0.8 + (i % 3) * 0.5) * K, 0, TAU); c.fill(); } // lacy bubbles
        // the surfboard standing in the sand
        { const L = g.ch * 0.52, bx = g.W * board, by = Y(0.96), sd = Math.sign(sx - bx); c.save(); c.translate(bx, by); c.rotate(-0.07 * sd); c.drawImage(art('board', L * 0.5, L * 1.05, (cc, w, h) => { cc.translate(w / 2, h * 0.98); paintSurfboard(cc, L, sd); }, `${sd}`), -L * 0.25, -L * 1.05 * 0.98, L * 0.5, L * 1.05); c.restore();
          c.fillStyle = lin(c, 0, by - g.ch * 0.02, 0, by + g.ch * 0.02, ['#e8cc98', '#d8b47c']); c.beginPath(); c.ellipse(bx, by + g.ch * 0.004, L * 0.17, g.ch * 0.016, 0, Math.PI, TAU); c.fill(); } // the sand heaped round its tail
        // the palms, sunlit
        for (const [u, hk, lean, seed] of LS.palms) {
          const bx = g.W * u, h = g.ch * hk, sd = Math.sign(sx - bx) || 1, { tx, ty } = palmGeom(bx, g.bot, h, lean), bw = h * 0.9, bxo = Math.min(bx, tx) - h * 0.1, byo = ty - h * 0.05;
          const trunk = art('trunk' + seed, bw, g.bot - byo + 4, cc => { cc.translate(-bxo, -byo); paintTrunkDay(cc, bx, g.bot, h, lean, sd); }, `${bxo | 0},${byo | 0},${sd}`);
          const C = h * 1.05, crown = art('crown' + seed, C, C, cc => paintCrownDay(cc, C / 2, C * 0.4, h, seed, sd), `${sd}`);
          c.drawImage(trunk, bxo, byo, bw, g.bot - byo + 4); put(c, crown, tx, ty + C * 0.1, C, C, Math.sin(t * 0.7 + seed) * 0.05 + Math.sin(t * 1.9 + seed) * 0.012, 1, 1, f);
        }
        c.fillStyle = lin(c, 0, g.bot - g.ch * 0.16, 0, g.bot, ['rgba(70,50,30,0)', 'rgba(70,50,30,0.38)']); c.fillRect(0, g.bot - g.ch * 0.16, g.W, g.ch * 0.16 + 2); // a light shade under the title card
        // bright scene: a soft daylight glow behind the monogram instead of a dark veil
        if (mapTag !== tag + g.W) { lm = logoMap(); mapTag = tag + g.W; }
        if (lm) { c.save(); c.globalCompositeOperation = 'screen'; c.translate(lm.cx, lm.cy); c.scale(1.35, 1); const gr = lm.h * 0.9;
          c.fillStyle = rad(c, 0, 0, 0, gr, [`rgba(255,248,226,${0.24 * f})`, [0.45, `rgba(255,248,226,${0.12 * f})`], 'rgba(255,248,226,0)']); c.fillRect(-gr, -gr, gr * 2, gr * 2); c.restore(); }
        c.globalAlpha = 1;
      },
      dispose() { if (logoEl) logoEl.style.filter = ''; },
    };
  });

  /* =================================================================
     28  Thor: Love and Thunder — the Bifrost slams down behind the logo
     ================================================================= */
  /* the Bifrost's landing mark, seen from above: scorched circle, rings of interlaced knotwork and
     runes glowing amber (drawn squashed into perspective when used) */
  function paintBifrostMark(c, x, y, r) {
    const rnd = rng(191);
    c.fillStyle = rad(c, x, y, 0, r * 1.05, ['rgba(40,20,8,0.6)', 'rgba(30,14,6,0.4)', 'rgba(0,0,0,0)']); c.beginPath(); c.arc(x, y, r * 1.05, 0, TAU); c.fill();
    const amber = k => `rgba(255,${190 + k * 40 | 0},${90 + k * 60 | 0},${0.85})`;
    c.lineCap = 'round';
    for (const [k, lw] of [[1, 0.018], [0.93, 0.008], [0.62, 0.012], [0.56, 0.006], [0.3, 0.01]]) { c.strokeStyle = amber(k); c.lineWidth = r * lw; c.beginPath(); c.arc(x, y, r * k, 0, TAU); c.stroke(); }
    // knotwork band: two sine strands woven between the outer rings
    for (const ph of [0, Math.PI]) { c.strokeStyle = amber(0.5); c.lineWidth = r * 0.012; c.beginPath(); for (let i = 0; i <= 240; i++) { const a = (i / 240) * TAU, rr = r * (0.775 + 0.13 * Math.sin(a * 24 + ph)); i ? c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.stroke(); }
    c.font = `${r * 0.09}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = amber(1);
    const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; c.save(); c.translate(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45); c.rotate(a + Math.PI / 2); c.fillText(runes[i], 0, 0); c.restore(); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; c.strokeStyle = amber(0.7); c.lineWidth = r * 0.01; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.32, y + Math.sin(a) * r * 0.32); c.quadraticCurveTo(x + Math.cos(a + 0.35) * r * 0.5, y + Math.sin(a + 0.35) * r * 0.5, x + Math.cos(a + 0.7) * r * 0.32, y + Math.sin(a + 0.7) * r * 0.32); c.stroke(); }
    speckle(c, rnd, x - r, y - r, r * 2, r * 2, 400, ['rgba(255,200,120,0.25)', 'rgba(0,0,0,0.3)'], 0.5, 1.5);
  }
  def('bifrost', A => {
    let t = 0, b = null, next = 0.6; const cols = ['#ff5f7a', '#ffb03a', '#ffe36b', '#6aff9e', '#5fd4ff', '#b07bff'], art = Art(A);
    return {
      update(dt) {
        t += dt; const g = G(A);
        if (b) {
          b.age += dt;
          if (!b.hit && b.age > 0.16) {
            b.hit = true; A.burst(g.cx, b.y, { c: cols, n: [36, 50], g: 260, drag: 1.6, speed: [180, 520], dir: -Math.PI / 2, spread: 1.4, size: [5, 10] });
            A.gpu?.emit('glow', { x: g.cx, y: b.y, life: 0.7, size: g.ch * 0.6, color: '#ffffff', intensity: 1.2 });
          }
          const beam = sm(0, 0.12, b.age) * (1 - sm(2.6, 3.6, b.age));
          if (A.gpu && beam > 0.05) { // rainbow energy pouring down the beam, sparks swirling at its foot
            const K = g.K, w = g.ch * 0.12 * (0.7 + 0.3 * beam);
            b.acc = (b.acc || 0) + dt * 90 * beam;
            while (b.acc >= 1) {
              b.acc--; const u = R(-0.8, 0.8);
              A.gpu.emit('glow', { x: g.cx + u * w, y: g.top + R(0, 0.3) * g.ch, vy: R(900, 1500) * K, life: R(0.35, 0.6), size: w * R(0.3, 0.5), color: cols[Math.min(cols.length - 1, Math.floor(((u + 0.8) / 1.6) * cols.length))], intensity: 1.0 * beam * this.fa });
            }
            b.sw = (b.sw || 0) + dt * 70 * beam;
            while (b.sw >= 1) { b.sw--; const a = R(0, TAU), v = R(200, 420) * K; A.gpu.emit('spark', { x: g.cx + Math.cos(a) * g.W * 0.06, y: b.y + Math.sin(a) * g.ch * 0.02, vx: -Math.sin(a) * v, vy: -R(40, 160) * K, gy: 120 * K, drag: 1.2, life: R(0.4, 0.9), size: R(2, 3.5) * K, color: pick(cols), intensity: 3 * this.fa }); }
          }
          if (b.age > 5.5) b = null;
        }
        if (!b && !this.ending && (next -= dt) <= 0) { b = { age: 0, y: g.bot - g.ch * 0.06, hit: false }; next = R(1, 2); }
      },
      draw() {
        if (!b) return;
        const g = G(A), c = pen(A, 'lighter'), f = this.fa, K = g.K, x = g.cx;
        const beam = sm(0, 0.12, b.age) * (1 - sm(2.6, 3.6, b.age)), w = g.ch * 0.12 * (0.7 + 0.3 * beam), reach = g.top + (b.y - g.top) * sm(0, 0.16, b.age);
        if (beam > 0) {
          const gr = c.createLinearGradient(x - w, 0, x + w, 0); gr.addColorStop(0, 'rgba(0,0,0,0)');
          const bk = A.gpu ? 0.6 : 1; // with GPU bloom the beam glows by itself; drawn full-strength it floods the frame
          cols.forEach((cc, i) => gr.addColorStop(0.1 + (i / (cols.length - 1)) * 0.8, rgba(cc, 0.6 * bk * beam * f))); gr.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = gr; c.fillRect(x - w, g.top, w * 2, reach - g.top);
          c.fillStyle = lin(c, x - w * 0.25, 0, x + w * 0.25, 0, ['rgba(255,255,255,0)', `rgba(255,255,255,${0.95 * bk * beam * f})`, 'rgba(255,255,255,0)']); c.fillRect(x - w * 0.25, g.top, w * 0.5, reach - g.top);
          for (let i = 0; i < 14; i++) { // energy streaking down the beam
            const yy = g.top + ((t * 900 * K + i * 137) % (reach - g.top + 1)), xx = x + Math.sin(i * 7.1) * w * 0.7;
            c.fillStyle = `rgba(255,255,255,${0.5 * beam * f})`; c.fillRect(xx, yy, 2 * K, g.ch * 0.06);
          }
          glow(c, x, b.y, g.ch * 0.5, '#ffffff', 0.35 * bk * beam * f);
          c.globalAlpha = sm(0, 0.05, b.age) * (1 - sm(0.05, 0.4, b.age)) * 0.3 * f; c.fillStyle = '#ffffff'; c.fillRect(0, 0, g.W, g.H); c.globalAlpha = 1;
        }
        const rune = sm(0.12, 0.4, b.age) * (1 - sm(3.5, 5.5, b.age));
        if (rune > 0) { // Bifrost mark burned into the ground (painted once, foreshortened)
          const rx = g.W * 0.2, mark = art('mark', rx * 2.2, rx * 2.2, c => paintBifrostMark(c, rx * 1.1, rx * 1.1, rx));
          c.globalAlpha = rune * f; c.drawImage(mark, x - rx * 1.1, b.y - rx * 1.1 * (g.ch * 0.035 / rx), rx * 2.2, rx * 2.2 * (g.ch * 0.035 / rx)); c.globalAlpha = 1;
        }
      },
    };
  });

  /* =================================================================
     29  Hoppers — sunlight shafts through the forest canopy
     ================================================================= */
  /* the canopy: dark boughs and clusters of leaves; the leaves nearest the sun glow translucent green
     where the light comes through. Two painted layers sway against each other. */
  function paintLeafShape(c, x, y, L, a, col, vein) {
    c.save(); c.translate(x, y); c.rotate(a);
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(L * 0.3, -L * 0.28, L * 0.75, -L * 0.22, L, 0); c.bezierCurveTo(L * 0.75, L * 0.22, L * 0.3, L * 0.28, 0, 0); c.fillStyle = col; c.fill();
    if (vein) { c.strokeStyle = vein; c.lineWidth = Math.max(0.5, L * 0.03); c.beginPath(); c.moveTo(0, 0); c.lineTo(L * 0.95, 0); c.stroke(); }
    c.restore();
  }
  function paintCanopy(c, w, h, seed, sunX, layer) {
    const rnd = rng(seed);
    // boughs reaching in from the top edge
    for (let b = 0; b < 5; b++) {
      let x = rnd() * w, y = -h * 0.05, a = Math.PI / 2 + (rnd() - 0.5) * 1.4, wd = h * (layer ? 0.05 : 0.035);
      c.strokeStyle = layer ? '#070c06' : '#0c140a'; c.lineCap = 'round';
      for (let k = 0; k < 14; k++) {
        const nx = x + Math.cos(a) * h * 0.06, ny = y + Math.sin(a) * h * 0.035; c.lineWidth = wd; c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke();
        x = nx; y = ny; a += (rnd() - 0.5) * 0.5 + (a > Math.PI * 0.9 ? -0.15 : a < Math.PI * 0.1 ? 0.15 : 0); wd *= 0.9;
        if (y > h * 0.75) break;
      }
    }
    // leaf clusters, denser along the top
    const n = layer ? 520 : 380;
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = Math.pow(rnd(), 1.8) * h * 0.85, L = h * (0.05 + rnd() * 0.07) * (layer ? 1.2 : 0.9), a = rnd() * TAU;
      const lit = Math.max(0, 1 - Math.abs(x - sunX) / (w * 0.55)) * (1 - y / h) * (layer ? 0.6 : 1), k = rnd();
      const col = lit * k > 0.35 ? `rgba(${120 + lit * 90 | 0},${170 + lit * 60 | 0},${50 + lit * 30 | 0},0.95)` : layer ? '#0a1208' : `rgb(${16 + k * 14 | 0},${32 + k * 22 | 0},${14 + k * 8 | 0})`;
      paintLeafShape(c, x, y, L, a, col, lit * k > 0.35 ? 'rgba(60,90,20,0.6)' : null);
    }
  }
  def('godRays', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    const motes = Array.from({ length: 34 }, () => ({ u: Math.random(), v: Math.random(), ph: R(0, TAU), sp: R(0.01, 0.03) }));
    return {
      update(dt) { t += dt; for (const m of motes) { m.v = (m.v + m.sp * dt) % 1; m.ph += dt; } },
      draw() {
        const g = G(A), c = pen(A, 'lighter'), f = this.fa, K = g.K, sx = s < 0 ? -0.05 * g.W : 1.05 * g.W, sy = g.top - g.ch * 0.25;
        for (let i = 0; i < 7; i++) {
          const ang = Math.atan2(g.bot - sy, g.cx - sx) + (i - 3) * 0.11 + Math.sin(t * 0.2 + i) * 0.02, L = g.W * 1.3, wd = (0.03 + 0.02 * Math.sin(i * 3.1)) * (0.8 + 0.2 * Math.sin(t * 0.5 + i));
          const a = (0.07 + 0.05 * Math.sin(t * 0.4 + i * 1.3)) * f;
          c.fillStyle = lin(c, sx, sy, sx + Math.cos(ang) * L, sy + Math.sin(ang) * L, [`rgba(255,236,180,${a})`, `rgba(255,220,150,${a * 0.5})`, 'rgba(255,220,150,0)']);
          c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(ang - wd) * L, sy + Math.sin(ang - wd) * L); c.lineTo(sx + Math.cos(ang + wd) * L, sy + Math.sin(ang + wd) * L); c.closePath(); c.fill();
        }
        glow(c, sx, sy + g.ch * 0.1, g.ch * 0.8, '#ffe6a8', 0.25 * f);
        for (const m of motes) glow(c, m.u * g.W, g.top + m.v * g.ch, 5 * K, '#fff2c8', 0.5 * f * Math.max(0, Math.sin(t * 1.5 + m.ph)));
        c.globalCompositeOperation = 'source-over';
        const ch2 = g.ch * 0.34, sunU = s < 0 ? 0 : g.W * 1.1;
        const back = art('back', g.W * 1.1, ch2, c => paintCanopy(c, g.W * 1.1, ch2, 131, sunU, 0)), front = art('front', g.W * 1.1, ch2 * 1.1, c => paintCanopy(c, g.W * 1.1, ch2 * 1.1, 137, sunU, 1));
        c.globalAlpha = f;
        c.drawImage(back, -g.W * 0.05 + Math.sin(t * 0.5) * 6 * K, g.top - g.ch * 0.02, g.W * 1.1, ch2);
        c.drawImage(front, -g.W * 0.05 + Math.sin(t * 0.7 + 1) * 9 * K, g.top - g.ch * 0.06 + Math.sin(t * 0.9) * 3 * K, g.W * 1.1, ch2 * 1.1);
        c.globalAlpha = 1;
      },
    };
  });

  /* =================================================================
     30  Toy Story 5 — Andy's cloud wallpaper sky
     ================================================================= */
  /* printed wallpaper: a sky-blue ground with paper grain and faint seams, and the famous puffy clouds,
     flat-bottomed, crisp-edged, shaded soft blue underneath */
  function toyCloudP(x, y, S) {
    return c => {
      const lobes = [[-0.55, 0.06, 0.26], [-0.28, -0.14, 0.34], [0.08, -0.24, 0.4], [0.42, -0.06, 0.3], [0.62, 0.08, 0.2]];
      for (const [dx, dy, r] of lobes) { c.moveTo(x + (dx + r) * S, y + dy * S); c.arc(x + dx * S, y + dy * S, r * S, 0, TAU); }
      c.moveTo(x - 0.72 * S, y + 0.1 * S); c.rect(x - 0.72 * S, y - 0.05 * S, 1.48 * S, 0.24 * S);
    };
  }
  function paintToyCloud(c, x, y, S) {
    const P = toyCloudP(x, y, S);
    drop(c, P, 'rgba(30,70,130,0.25)', S * 0.04, S * 0.02, S * 0.04);
    fillP(c, P, lin(c, 0, y - S * 0.6, 0, y + S * 0.2, ['#ffffff', '#ffffff', '#eef6ff', '#c6defa']));
    inner(c, P, 'rgba(120,170,230,0.45)', S * 0.1, 0, -S * 0.06);
    inner(c, P, 'rgba(255,255,255,0.9)', S * 0.04, S * 0.01, S * 0.03);
    c.strokeStyle = 'rgba(150,190,235,0.5)'; c.lineWidth = S * 0.012; c.beginPath(); c.moveTo(x - 0.7 * S, y + 0.19 * S); c.lineTo(x + 0.74 * S, y + 0.19 * S); c.stroke();
  }
  function paintWallpaper(c, w, h) {
    const rnd = rng(149);
    c.fillStyle = lin(c, 0, 0, 0, h, ['#3d86d4', '#5aa0e4', '#6ab0ec']); c.fillRect(0, 0, w, h);
    speckle(c, rnd, 0, 0, w, h, (w * h) / 220, ['rgba(255,255,255,0.05)', 'rgba(0,30,80,0.05)'], 0.4, 1.1);
    c.strokeStyle = 'rgba(255,255,255,0.04)'; c.lineWidth = 1; for (let y = 0; y < h; y += 3) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    for (let i = 1; i < 6; i++) { const x = (i / 6) * w; c.fillStyle = 'rgba(0,30,80,0.12)'; c.fillRect(x, 0, 1.2, h); c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(x + 1.2, 0, 1, h); }
  }
  def('wallpaper', A => {
    let t = 0; const art = Art(A);
    const clouds = Array.from({ length: 9 }, (_, i) => ({ u: i / 9 + R(-0.03, 0.03), v: R(0.08, 0.9), s: R(0.14, 0.24), sp: R(0.006, 0.012), k: i % 3 }));
    return {
      update(dt) { t += dt; for (const cl of clouds) { cl.u += cl.sp * dt; if (cl.u > 1.15) { cl.u = -0.15; cl.v = R(0.08, 0.9); } } },
      draw() {
        const g = G(A), c = pen(A), f = this.fa;
        const paper = art('paper', g.W, g.ch, paintWallpaper), S0 = g.ch * 0.24, cloud = art('cloud', S0 * 1.7, S0 * 0.95, c => paintToyCloud(c, S0 * 0.85, S0 * 0.62, S0));
        c.globalAlpha = 0.78 * f; c.drawImage(paper, 0, g.top, g.W, g.ch);
        for (const cl of clouds) {
          const x = cl.u * g.W, y = g.top + cl.v * g.ch, S = cl.s * g.ch, near = inLogo(A, x, y, 1.1) ? 0.35 : 1, k = S / S0;
          c.globalAlpha = 0.97 * f * near; c.drawImage(cloud, x - S0 * 0.85 * k, y - S0 * 0.62 * k, S0 * 1.7 * k, S0 * 0.95 * k);
        }
        c.globalAlpha = 1;
        c.fillStyle = rad(c, g.cx, g.cy, g.ch * 0.1, g.ch * 0.55, [`rgba(10,20,40,${0.45 * f})`, 'rgba(10,20,40,0)']); c.fillRect(0, g.top, g.W, g.ch);
        c.fillStyle = rad(c, g.cx, g.cy, g.ch * 0.6, g.W * 0.75, ['rgba(10,15,30,0)', `rgba(10,15,30,${0.35 * f})`]); c.fillRect(0, g.top, g.W, g.ch); // the room's corners fall off
      },
    };
  });

  /* =================================================================
     32  Kung Fu Panda 4 — a golden chi dragon circling the logo
     ================================================================= */
  /* the chi dragon's head (facing +x), all golden light: snout with curled nostrils, open jaw,
     branching antlers, a flame-like mane, a bright eye (whiskers are drawn live, they stream) */
  function paintChiHead(c, x, y, H) {
    const X = u => x + u * H, Y = v => y + v * H;
    const gold = (a) => `rgba(255,214,120,${a})`;
    // mane: flame tongues sweeping back
    for (let i = 0; i < 9; i++) { const v = -0.55 + i * 0.14, l = 0.9 + Math.sin(i * 1.7) * 0.25; c.beginPath(); c.moveTo(X(-0.25), Y(v * 0.6)); c.quadraticCurveTo(X(-0.8), Y(v - 0.1), X(-0.25 - l), Y(v * 1.3 + 0.05)); c.quadraticCurveTo(X(-0.7), Y(v * 0.8 + 0.12), X(-0.2), Y(v * 0.6 + 0.12)); c.closePath(); c.fillStyle = lin(c, X(-0.2), 0, X(-1.2), 0, [gold(0.7), gold(0)]); c.fill(); }
    // antlers
    c.strokeStyle = gold(0.9); c.lineWidth = H * 0.07;
    for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(X(-0.15), Y(sd * 0.32)); c.quadraticCurveTo(X(-0.5), Y(sd * 0.75), X(-1.0), Y(sd * 0.85)); c.stroke(); c.lineWidth = H * 0.045; c.beginPath(); c.moveTo(X(-0.45), Y(sd * 0.65)); c.lineTo(X(-0.4), Y(sd * 0.98)); c.moveTo(X(-0.72), Y(sd * 0.8)); c.lineTo(X(-0.74), Y(sd * 1.08)); c.stroke(); c.lineWidth = H * 0.07; }
    // skull, upper jaw and snout
    const P = c => { c.moveTo(X(1.05), Y(-0.08)); c.quadraticCurveTo(X(1.12), Y(-0.28), X(0.85), Y(-0.3)); c.quadraticCurveTo(X(0.55), Y(-0.5), X(0.2), Y(-0.42)); c.quadraticCurveTo(X(-0.35), Y(-0.45), X(-0.4), Y(0)); c.quadraticCurveTo(X(-0.35), Y(0.42), X(0.1), Y(0.38)); c.lineTo(X(0.75), Y(0.2)); c.lineTo(X(0.35), Y(0.05)); c.closePath(); };
    fillP(c, P, rad(c, X(0.3), Y(-0.15), 0, H, ['#fff6d8', '#ffd27a', '#e89a30', '#a05a10']));
    inner(c, P, 'rgba(255,250,220,0.9)', H * 0.06, 0, H * 0.04);
    within(c, P, c => { c.strokeStyle = 'rgba(150,80,10,0.5)'; c.lineWidth = H * 0.025; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(X(0.05 + i * 0.12), Y(-0.05), H * 0.12, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); } });
    // lower jaw, open, with a row of teeth
    c.beginPath(); c.moveTo(X(0.3), Y(0.12)); c.lineTo(X(0.95), Y(0.42)); c.quadraticCurveTo(X(0.6), Y(0.6), X(0.05), Y(0.42)); c.closePath(); c.fillStyle = lin(c, 0, Y(0.1), 0, Y(0.6), ['#ffd27a', '#c87a20']); c.fill();
    c.fillStyle = '#fffaf0'; for (let i = 0; i < 5; i++) { const u = 0.4 + i * 0.1; c.beginPath(); c.moveTo(X(u), Y(0.14 + (u - 0.3) * 0.45)); c.lineTo(X(u + 0.03), Y(0.06 + (u - 0.3) * 0.45)); c.lineTo(X(u + 0.06), Y(0.15 + (u - 0.3) * 0.45)); c.fill(); }
    // nostril curl, brow, eye
    c.strokeStyle = 'rgba(160,80,10,0.8)'; c.lineWidth = H * 0.03; c.beginPath(); c.arc(X(0.92), Y(-0.2), H * 0.07, Math.PI * 0.2, Math.PI * 1.8); c.stroke();
    c.strokeStyle = gold(1); c.lineWidth = H * 0.05; c.beginPath(); c.moveTo(X(0.15), Y(-0.38)); c.quadraticCurveTo(X(0.35), Y(-0.55), X(0.55), Y(-0.36)); c.stroke();
    c.fillStyle = rad(c, X(0.36), Y(-0.2), 0, H * 0.1, ['#ffffff', '#fff0b0', '#e07a10']); c.beginPath(); c.ellipse(X(0.36), Y(-0.2), H * 0.1, H * 0.06, -0.2, 0, TAU); c.fill();
    c.fillStyle = '#5a2a04'; c.beginPath(); c.ellipse(X(0.38), Y(-0.2), H * 0.025, H * 0.05, 0, 0, TAU); c.fill();
  }
  def('chiDragon', A => {
    let t = 0; const motes = [], art = Art(A);
    const path2 = (g, ph) => [g.cx + Math.min(g.W * 0.4, g.ch * 0.95) * Math.cos(ph), g.cy - g.ch * 0.02 + g.ch * 0.42 * Math.sin(ph) + g.ch * 0.035 * Math.sin(ph * 3)];
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K, [hx, hy] = path2(g, t * 0.55);
        if (A.gpu) {
          if (every(this, 'body', 30, dt)) for (let k = 0; k <= 62; k += 3) { const [bx, by] = path2(g, t * 0.55 - k * 0.05), w = g.ch * 0.045 * (1 - Math.pow(k / 62, 1.5) * 0.8); A.gpu.emit('glow', { x: bx, y: by, life: 0.1, size: w * 3.2, color: '#ffc04a', intensity: 0.7 * this.fa }); }
          for (let i = every(this, 'chi', 50, dt); i-- > 0;) A.gpu.emit('spark', { x: hx + R(-20, 20) * K, y: hy + R(-20, 20) * K, vx: R(-40, 40) * K, vy: R(-60, 10) * K, drag: 0.8, turb: 25 * K, life: R(0.8, 1.8), size: R(1.5, 3) * K, color: pick(['#ffe6a8', '#ffc04a']), intensity: 2.6 * this.fa });
        } else if (Math.random() < dt * 30) motes.push({ x: hx + R(-20, 20) * K, y: hy + R(-20, 20) * K, vx: R(-20, 20) * K, vy: R(-30, 10) * K, age: 0, life: R(1, 2.2) });
        for (let i = motes.length - 1; i >= 0; i--) { const m = motes[i]; m.age += dt; m.x += m.vx * dt; m.y += m.vy * dt; if (m.age > m.life) motes.splice(i, 1); }
      },
      draw() {
        const g = G(A), c = pen(A, 'lighter'), f = this.fa, K = g.K, ph = t * 0.55, N = 62, W0 = g.ch * 0.045;
        const body = []; for (let k = 0; k <= N; k++) body.push(path2(g, ph - k * 0.05));
        for (let k = N; k >= 0; k -= 3) glow(c, body[k][0], body[k][1], W0 * 4, '#ffb03a', 0.06 * f);
        const img = A.sprite({ s: 'glow', c: '#ffcf5a' }, 128);
        for (let k = N; k >= 1; k--) {
          const [x, y] = body[k], taper = k < 6 ? 0.75 + k * 0.04 : 1 - Math.pow(k / N, 1.5) * 0.85, w = W0 * taper;
          c.globalAlpha = 0.55 * f; const d = w * 2.6 * 1.28; c.drawImage(img, x - d / 2, y - d / 2, d, d);
          if (k % 3 === 0) { // spine fins
            const [px, py] = body[k - 1], a = Math.atan2(py - y, px - x) - Math.PI / 2;
            c.globalAlpha = 1; c.fillStyle = `rgba(255,215,120,${0.55 * f})`;
            c.beginPath(); c.moveTo(x + Math.cos(a) * w * 0.6, y + Math.sin(a) * w * 0.6); c.lineTo(x + Math.cos(a) * w * 1.7 - Math.cos(a + Math.PI / 2) * w * 0.5, y + Math.sin(a) * w * 1.7 - Math.sin(a + Math.PI / 2) * w * 0.5); c.lineTo(x + Math.cos(a + Math.PI / 2) * w * 0.6, y + Math.sin(a + Math.PI / 2) * w * 0.6); c.fill();
          }
          if (k % 2 === 0) glow(c, x, y, w * 0.5, '#fff6d0', 0.4 * f);
        }
        c.globalAlpha = 1;
        // head: snout, horns, whiskers, eye
        const [hx, hy] = body[0], [nx, ny] = body[2], a = Math.atan2(hy - ny, hx - nx), H = W0 * 2.5;
        c.save(); c.translate(hx, hy); c.rotate(a);
        const head = art('head', H * 3.2, H * 2.4, c => paintChiHead(c, H * 1.9, H * 1.2, H));
        c.globalAlpha = f; c.drawImage(head, -H * 1.9, -H * 1.2, H * 3.2, H * 2.4); c.globalAlpha = 1;
        c.strokeStyle = `rgba(255,230,160,${0.9 * f})`; c.lineWidth = 3 * K;
        for (const sd of [-1, 1]) {
          c.lineWidth = 1.6 * K; c.beginPath(); c.moveTo(H * 0.9, sd * H * 0.2);
          for (let i = 1; i <= 10; i++) { const u = i / 10; c.lineTo(H * 0.9 - u * H * 3.2, sd * (H * 0.3 + u * H * 0.6) + Math.sin(t * 4 + u * 6) * H * 0.25 * u); }
          c.stroke(); c.lineWidth = 3 * K;
        }
        glow(c, H * 0.36, -H * 0.2, H * 0.25, '#ffffff', 0.8 * f);
        c.restore();
        glow(c, hx, hy, H * 2.4, '#ffb03a', 0.3 * f);
        for (const m of motes) glow(c, m.x, m.y, 6 * K, '#ffe6a8', 0.8 * f * (1 - m.age / m.life));
      },
    };
  });

  /* =================================================================
     ICONS — a recognisable character, power or prop per film, added to a
     scene's fx list next to its big effect (e.g. fx: [['web'], ['spiderSwing']])
     ================================================================= */
  /* a tapered limb from a to b (widths wa, wb), shaded across its width like a cylinder */
  function limb(c, a, b, wa, wb, cols, rim) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const P = c => { c.moveTo(a[0] + nx * wa, a[1] + ny * wa); c.lineTo(b[0] + nx * wb, b[1] + ny * wb); c.arc(b[0], b[1], wb, Math.atan2(ny, nx), Math.atan2(ny, nx) + Math.PI); c.lineTo(a[0] - nx * wa, a[1] - ny * wa); c.arc(a[0], a[1], wa, Math.atan2(-ny, -nx), Math.atan2(-ny, -nx) + Math.PI); c.closePath(); };
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, w = Math.max(wa, wb);
    fillP(c, P, lin(c, mx + nx * w, my + ny * w, mx - nx * w, my - ny * w, cols));
    return P;
  }

  /* ---------- Spider-Man: Brand New Day — swinging on a web line over the city ---------- */
  const SUIT = { red: ['#5a0410', '#c4122a', '#ff5a5a', '#a00c22', '#3a0208'], blue: ['#08143a', '#1a3c9a', '#5a8ae8', '#14307a', '#050c24'] };
  function paintSpidey(c, ox, oy, S) {
    const p = (x, y) => [ox + x * S, oy + y * S], w = k => k * S;
    const webs = (P, cx, cy) => within(c, P, c => { // the suit's web pattern
      c.strokeStyle = 'rgba(10,0,4,0.55)'; c.lineWidth = Math.max(0.6, S * 0.004);
      for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * S, cy + Math.sin(a) * S); c.stroke(); }
      for (let r = S * 0.03; r < S * 0.5; r += S * 0.03) { c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke(); }
    });
    const RIM = (P) => { inner(c, P, 'rgba(90,220,255,0.55)', S * 0.03, S * 0.012, 0); inner(c, P, 'rgba(255,80,200,0.45)', S * 0.03, -S * 0.012, 0); };
    // legs: blue, red boots; the far one first
    const legL = [p(-0.05, 0.52), p(-0.1, 0.72), p(-0.2, 0.9)], legR = [p(0.035, 0.52), p(0.17, 0.6), p(0.1, 0.78)];
    for (const [hip, knee, foot] of [legL, legR]) {
      RIM(limb(c, hip, knee, w(0.042), w(0.03), SUIT.blue)); RIM(limb(c, knee, foot, w(0.03), w(0.022), SUIT.blue));
      c.fillStyle = rad(c, knee[0] - w(0.01), knee[1] - w(0.01), 0, w(0.032), ['#3a6ad0', '#1a3c9a']); c.beginPath(); c.arc(knee[0], knee[1], w(0.029), 0, TAU); c.fill();
      const kb = [knee[0] + (foot[0] - knee[0]) * 0.4, knee[1] + (foot[1] - knee[1]) * 0.4], B = limb(c, kb, foot, w(0.027), w(0.024), SUIT.red); webs(B, foot[0], foot[1]); RIM(B);
    }
    // torso: a V of red chest over blue flanks, a red belt, the spider emblem
    const T = c => { c.moveTo(...p(-0.095, 0.285)); c.quadraticCurveTo(ox - w(0.01), oy + w(0.255), ...p(0.085, 0.27)); c.quadraticCurveTo(...p(0.075, 0.38), ...p(0.048, 0.47)); c.lineTo(...p(0.065, 0.55)); c.lineTo(...p(-0.078, 0.55)); c.lineTo(...p(-0.058, 0.47)); c.quadraticCurveTo(...p(-0.085, 0.38), ...p(-0.095, 0.285)); c.closePath(); };
    fillP(c, T, lin(c, ox - w(0.09), 0, ox + w(0.09), 0, SUIT.blue));
    const chest = c => { c.moveTo(...p(-0.07, 0.29)); c.lineTo(...p(0.065, 0.278)); c.quadraticCurveTo(...p(0.05, 0.4), ...p(0.03, 0.47)); c.lineTo(...p(0.05, 0.55)); c.lineTo(...p(-0.06, 0.55)); c.lineTo(...p(-0.04, 0.47)); c.quadraticCurveTo(...p(-0.058, 0.4), ...p(-0.07, 0.29)); c.closePath(); };
    fillP(c, chest, lin(c, ox - w(0.07), 0, ox + w(0.07), 0, SUIT.red)); webs(chest, ox - w(0.005), oy + w(0.36));
    c.fillStyle = '#120206'; const [sx, sy] = p(-0.005, 0.345); c.beginPath(); c.ellipse(sx, sy, w(0.009), w(0.018), 0, 0, TAU); c.fill(); c.lineWidth = w(0.004); c.strokeStyle = '#120206';
    for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(sx, sy - w(0.008) + i * w(0.006)); c.quadraticCurveTo(sx + sd * w(0.024), sy - w(0.024) + i * w(0.016), sx + sd * w(0.032), sy - w(0.008) + i * w(0.02)); c.stroke(); }
    RIM(T);
    // arms: the right one up on the web line, the left flung out to shoot
    const armR = [p(0.068, 0.28), p(0.035, 0.135), p(0, 0)], armL = [p(-0.085, 0.3), p(-0.2, 0.34), p(-0.3, 0.27)];
    for (const [sh, el, ha] of [armL, armR]) {
      const U = limb(c, sh, el, w(0.03), w(0.024), SUIT.red); webs(U, sh[0], sh[1]); RIM(U);
      const F = limb(c, el, ha, w(0.024), w(0.02), SUIT.red); webs(F, el[0], el[1]); RIM(F);
      c.fillStyle = rad(c, el[0] - w(0.008), el[1] - w(0.008), 0, w(0.026), ['#e8303e', '#a00c22']); c.beginPath(); c.arc(el[0], el[1], w(0.023), 0, TAU); c.fill();
    }
    c.fillStyle = '#c4122a'; for (const ha of [armR[2], armL[2]]) { c.beginPath(); c.arc(ha[0], ha[1], w(0.026), 0, TAU); c.fill(); } // fists
    // head: red mask, web lines from the nose, big white lenses edged in black
    const [hx, hy] = p(-0.022, 0.215), hr = w(0.058), H = c => c.ellipse(hx, hy, hr * 0.9, hr, -0.15, 0, TAU);
    fillP(c, H, rad(c, hx - hr * 0.3, hy - hr * 0.3, 0, hr * 1.3, ['#ff6a6a', '#c4122a', '#4a0410']));
    webs(H, hx, hy + hr * 0.25); RIM(H);
    for (const sd of [-1, 1]) {
      c.save(); c.translate(hx + sd * hr * 0.38, hy - hr * 0.05); c.rotate(sd * 0.55 - 0.15);
      c.beginPath(); c.moveTo(-hr * 0.28, hr * 0.12); c.quadraticCurveTo(-hr * 0.3, -hr * 0.3, sd * hr * 0.05, -hr * 0.3); c.quadraticCurveTo(hr * 0.32, -hr * 0.15, hr * 0.28, hr * 0.14); c.quadraticCurveTo(0, hr * 0.28, -hr * 0.28, hr * 0.12); c.closePath();
      c.fillStyle = '#0a0a0c'; c.fill(); c.lineWidth = hr * 0.08; c.strokeStyle = '#0a0a0c'; c.stroke();
      c.scale(0.78, 0.7); c.fillStyle = lin(c, 0, -hr * 0.3, 0, hr * 0.2, ['#ffffff', '#dfe8f4']); c.fill();
      c.restore();
    }
  }
  function paintSkyline(c, g, h0) { // night city: towers taller toward the edges (the logo keeps a clear sky), lit windows
    const rnd = rng(223), base = g.bot;
    for (const [layer, col, wa] of [[0, '#141a2e', 0.22], [1, '#0a0e1c', 0.45]]) {
      let x = -10;
      while (x < g.W + 10) {
        const bw = g.ch * (0.05 + rnd() * 0.07), e = Math.abs(x + bw / 2 - g.cx) / (g.W / 2), hh = g.ch * (0.06 + 0.26 * Math.pow(e, 1.3) * (0.6 + rnd() * 0.6)) * (layer ? 0.8 : 1.15);
        c.fillStyle = col; c.fillRect(x, base - hh, bw, hh);
        if (rnd() < 0.18 && e > 0.5) { c.beginPath(); c.moveTo(x + bw * 0.3, base - hh); c.lineTo(x + bw * 0.5, base - hh - g.ch * 0.08); c.lineTo(x + bw * 0.7, base - hh); c.fill(); } // a spire
        for (let wy = base - hh + g.ch * 0.012; wy < base - 4; wy += g.ch * 0.016) for (let wx = x + bw * 0.12; wx < x + bw - bw * 0.12; wx += g.ch * 0.012) if (rnd() < wa * 0.35) { c.fillStyle = rnd() < 0.7 ? 'rgba(255,214,150,0.75)' : 'rgba(170,210,255,0.7)'; c.fillRect(wx, wy, g.ch * 0.005, g.ch * 0.007); }
        x += bw + g.ch * 0.004;
      }
    }
    c.globalCompositeOperation = 'destination-in'; c.fillStyle = lin(c, 0, base - h0, 0, base, ['rgba(0,0,0,0.6)', 'rgba(0,0,0,1)']); c.fillRect(0, base - h0 * 1.4, g.W, h0 * 1.4); c.globalCompositeOperation = 'source-over';
  }
  def('spiderSwing', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, S = g.ch * 0.42;
        const sky = art('sky', g.W, g.ch * 0.5, c => { c.translate(0, -(g.bot - g.ch * 0.5)); paintSkyline(c, g, g.ch * 0.35); }, `${g.top | 0}`);
        c.globalAlpha = f; c.drawImage(sky, 0, g.bot - g.ch * 0.5, g.W, g.ch * 0.5);
        const fig = art('spidey', S * 0.7, S * 1.02, c => paintSpidey(c, S * 0.38, S * 0.06, S));
        // a pendulum swing from a web anchored above the frame
        const ax = sideX(g, s, 0.3), ay = g.top - g.ch * 0.08, Lr = g.ch * 0.42, th = 0.36 * Math.sin(t * 1.25), hx = ax + Math.sin(th) * Lr, hy = ay + Math.cos(th) * Lr;
        c.strokeStyle = `rgba(235,242,255,${0.85 * f})`; c.lineWidth = 1.8 * K; c.beginPath(); c.moveTo(ax, ay); c.lineTo(hx, hy); c.stroke();
        c.save(); c.translate(hx, hy); c.rotate(-th * 0.9); c.scale(-s, 1); c.globalAlpha = f; c.drawImage(fig, -S * 0.38, -S * 0.06, S * 0.7, S * 1.02); c.restore();
        // thwip: a second line shot from the free hand at the top of each swing
        const ph = (t * 1.25 / Math.PI) % 2, shot = ph > 0.35 && ph < 0.75 ? Math.sin(((ph - 0.35) / 0.4) * Math.PI) : 0;
        if (shot > 0) {
          const lx = 0.29 * S * s, ly = 0.3 * S, r = -th * 0.9, fx = hx + lx * Math.cos(r) - ly * Math.sin(r), fy = hy + lx * Math.sin(r) + ly * Math.cos(r), tx = fx + s * g.W * 0.12 * shot, ty = fy - g.ch * 0.35 * shot; // from the free hand
          c.strokeStyle = `rgba(235,242,255,${0.7 * shot * f})`; c.lineWidth = 1.4 * K; c.beginPath(); c.moveTo(fx, fy); c.lineTo(tx, ty); c.stroke();
        }
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Avengers: Endgame — the Infinity Gauntlet: stones ignite one by one, then the snap ---------- */
  const STONES = ['#3a8aff', '#ffd23a', '#ff2a3a', '#a24aff', '#3aff7a', '#ff8a2a']; // space, mind, reality, power, time, soul
  function gauntletGeom(x, y, S) {
    const fingers = [[-0.12, 0.27, -0.13], [-0.04, 0.32, -0.04], [0.04, 0.31, 0.04], [0.12, 0.25, 0.13]].map(([dx, l, a]) => ({ bx: x + dx * S, by: y - 0.6 * S, l: l * S, a }));
    return { fingers, thumb: { bx: x - 0.16 * S, by: y - 0.42 * S, l: 0.2 * S, a: -0.75 }, center: [x, y - 0.46 * S] };
  }
  function paintGauntlet(c, x, y, S) {
    const { fingers, thumb } = gauntletGeom(x, y, S);
    const plate = (P, x0, x1) => { fillP(c, P, lin(c, x0, 0, x1, 0, GOLD)); inner(c, P, 'rgba(255,240,190,0.7)', S * 0.012, S * 0.006, S * 0.008); inner(c, P, 'rgba(50,25,0,0.8)', S * 0.03, -S * 0.006, -S * 0.012); };
    // cuff with banded ridges
    const cuff = c => { c.moveTo(x - 0.19 * S, y); c.lineTo(x - 0.15 * S, y - 0.32 * S); c.lineTo(x + 0.15 * S, y - 0.32 * S); c.lineTo(x + 0.19 * S, y); c.closePath(); };
    plate(cuff, x - 0.19 * S, x + 0.19 * S);
    c.strokeStyle = 'rgba(60,30,0,0.6)'; c.lineWidth = S * 0.008; for (const v of [0.08, 0.16, 0.24]) { c.beginPath(); c.moveTo(x - (0.19 - v * 0.12) * S, y - v * S); c.lineTo(x + (0.19 - v * 0.12) * S, y - v * S); c.stroke(); }
    // thumb, fingers (three plated segments each), back of the hand
    const finger = (fd, w0) => {
      let px = fd.bx, py = fd.by; const segs = fd === thumb ? 2 : 3;
      for (let k = 0; k < segs; k++) {
        const l = fd.l / segs, a = fd.a + k * (fd === thumb ? 0.25 : 0.05) - Math.PI / 2, qx = px + Math.cos(a) * l, qy = py + Math.sin(a) * l, ww = w0 * (1 - k * 0.12);
        const P = limb(c, [px, py], [qx, qy], ww, ww * 0.9, GOLD); inner(c, P, 'rgba(50,25,0,0.75)', S * 0.02, 0, -S * 0.01); inner(c, P, 'rgba(255,240,190,0.6)', S * 0.01, S * 0.005, S * 0.005);
        px = qx; py = qy;
      }
    };
    finger(thumb, 0.045 * S);
    for (const fd of fingers) finger(fd, 0.038 * S);
    const hand = c => { c.moveTo(x - 0.16 * S, y - 0.3 * S); c.quadraticCurveTo(x - 0.2 * S, y - 0.5 * S, x - 0.17 * S, y - 0.62 * S); c.quadraticCurveTo(x, y - 0.68 * S, x + 0.17 * S, y - 0.62 * S); c.quadraticCurveTo(x + 0.2 * S, y - 0.5 * S, x + 0.16 * S, y - 0.3 * S); c.closePath(); };
    plate(hand, x - 0.2 * S, x + 0.2 * S);
    c.strokeStyle = 'rgba(70,40,0,0.55)'; c.lineWidth = S * 0.007; c.beginPath(); c.ellipse(x, y - 0.46 * S, S * 0.1, S * 0.12, 0, 0, TAU); c.stroke();
    // the stones in their settings (dark until they ignite)
    const sockets = [...fingers.map(fd => [fd.bx, fd.by + S * 0.03, 0.03]), [thumb.bx - S * 0.02, thumb.by - S * 0.06, 0.03], [x, y - 0.46 * S, 0.055]];
    sockets.forEach(([sx, sy, r], i) => { c.beginPath(); c.arc(sx, sy, r * S * 1.35, 0, TAU); c.fillStyle = rad(c, sx, sy, 0, r * S * 1.35, ['#fff1bd', '#a8761e', '#3a2606'], sx - r * S * 0.4, sy - r * S * 0.4); c.fill(); gem(c, sx, sy, r * S, STONES[i], '#0a0612', '#ffffff'); });
    return sockets;
  }
  def('gauntlet', (A, o) => {
    const s = sideOf(o); let t = 0, snapped = false; const art = Art(A), CY = 9;
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K, S = g.ch * 0.62, x = sideX(g, s, 0.3), y = g.bot + g.ch * 0.04, ph = t % CY;
        if (ph < dt) snapped = false;
        if (!snapped && ph > 5.4 && !this.ending) { // the snap
          snapped = true; const cx = x, cy = y - 0.75 * S;
          A.gpu?.emit('glow', { x: cx, y: cy, life: 0.9, size: g.ch * 1.3, color: '#fff2d0', intensity: 3 });
          A.burst(cx, cy, { c: STONES, n: [40, 56], g: 60, drag: 1.2, speed: [250, 700] });
        }
        if (A.gpu && ph > 5.5 && ph < 8) for (let i = every(this, 'dust', 60, dt); i-- > 0;) { const xx = R(0, 1) * g.W, yy = g.top + R(0.1, 1) * g.ch; if (!inLogo(A, xx, yy, 0.9)) A.gpu.emit('smoke', { x: xx, y: yy, vx: R(10, 40) * K, vy: -R(10, 40) * K, turb: 30 * K, drag: 0.2, life: R(2, 3.5), size0: R(3, 6) * K, size1: R(6, 10) * K, color: '#8a7a6a', intensity: 0.9 * this.fa }); }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, S = g.ch * 0.62, x = sideX(g, s, 0.3), y = g.bot + g.ch * 0.04, ph = t % CY;
        const B = S * 0.72, gt = art('g', B, S * 1.02, c => paintGauntlet(c, B / 2, S * 1.0, S));
        const sockets = [0, 1, 2, 3].map(i => { const fd = gauntletGeom(x, y, S).fingers[i]; return [fd.bx, fd.by + S * 0.03, 0.03]; });
        const th = gauntletGeom(x, y, S).thumb; sockets.push([th.bx - S * 0.02, th.by - S * 0.06, 0.03], [x, y - 0.46 * S, 0.055]);
        const fade = 1 - sm(7.6, 8.6, ph), snap = ph > 5.4 ? Math.max(0, 1 - (ph - 5.4) / 0.6) : 0;
        c.globalAlpha = f; c.drawImage(gt, x - B / 2, y - S, B, S * 1.02); c.globalAlpha = 1;
        c.globalCompositeOperation = 'lighter';
        sockets.forEach(([sx, sy, r], i) => { // each stone wakes in turn
          const on = sm(1 + i * 0.6, 1.4 + i * 0.6, ph) * fade, pulse = 0.85 + 0.15 * Math.sin(t * 5 + i);
          if (on <= 0) return;
          glow(c, sx, sy, r * S * 4, STONES[i], 0.55 * on * pulse * f); glow(c, sx, sy, r * S * 1.2, '#ffffff', 0.7 * on * f);
        });
        const all = sm(4.4, 5.2, ph) * fade;
        if (all > 0) { glow(c, x, y - 0.55 * S, S * 0.7, '#ffe6b0', 0.3 * all * f); for (let k = 0; k < 6; k++) { const a = t * 0.8 + k; c.strokeStyle = `rgba(255,240,210,${0.35 * all * f})`; c.lineWidth = 2 * K; c.beginPath(); c.arc(x, y - 0.5 * S, S * (0.32 + 0.04 * Math.sin(t * 3 + k)), a, a + 0.9); c.stroke(); } }
        if (snap > 0) { c.globalAlpha = snap * snap * 0.4 * f; c.fillStyle = '#fff6e0'; c.fillRect(0, 0, g.W, g.H); c.globalAlpha = 1; c.strokeStyle = `rgba(255,240,220,${0.8 * snap * f})`; c.lineWidth = 4 * K; c.beginPath(); c.arc(x, y - 0.75 * S, g.ch * 1.2 * (1 - snap), 0, TAU); c.stroke(); }
        c.globalCompositeOperation = 'source-over';
      },
    };
  });

  /* ---------- The Super Mario Bros. Movie — a warp pipe, ? blocks popping coins, a toadstool rising from the pipe ----------
     Every prop is painted once into a cached layer and lit like the scene: a low sun at the upper left (warm key on the
     left faces, cool sky fill on the right, green bounce from the meadow below). Per frame they are only blitted. */
  const PIPE = ['#05200a', [0.08, '#0f5a1c'], [0.2, '#2f9a38'], [0.27, '#c6ffb0'], [0.31, '#62d052'], [0.5, '#24892c'], [0.78, '#0f5a1c'], [0.93, '#0a3c14'], '#3c7a5a'];
  const PIPE_LIP = ['#06240c', [0.07, '#14661f'], [0.19, '#3aae42'], [0.25, '#e0ffd0'], [0.3, '#6ed85c'], [0.52, '#289430'], [0.8, '#11601c'], [0.94, '#0a4016'], '#4a8c68'];
  const pipeGeom = (x, y, w) => { const ro = w * 0.085, ri = w * 0.066; return { ro, ri, cy: y + ro, lipH: w * 0.25, bw: w * 0.42 }; };
  function paintPipe(c, x, y, w, h) { // y = top of the lip's rim
    const rnd = rng(77), { ro, ri, cy, lipH, bw } = pipeGeom(x, y, w), lipB = cy + lipH, bot = y + h;
    // body: a glossy painted cylinder
    const body = c => { c.moveTo(x - bw, lipB - ro * 0.6); c.lineTo(x - bw, bot); c.lineTo(x + bw, bot); c.lineTo(x + bw, lipB - ro * 0.6); c.closePath(); };
    fillP(c, body, lin(c, x - bw, 0, x + bw, 0, PIPE));
    within(c, body, c => {
      c.fillStyle = lin(c, 0, lipB, 0, lipB + w * 0.22, ['rgba(0,20,6,0.75)', 'rgba(0,20,6,0)']); c.fillRect(x - bw, lipB - ro, bw * 2, w * 0.25); // the lip's shadow
      c.fillStyle = lin(c, 0, bot - h * 0.55, 0, bot, ['rgba(150,230,90,0)', 'rgba(150,230,90,0.16)']); c.fillRect(x - bw, bot - h * 0.55, bw * 2, h * 0.55); // meadow bounce
      grain(c, rnd, x - bw, lipB, bw * 2, h, 40, 'rgba(255,255,255,0.05)', 0.6, 0.004, Math.PI / 2); // faint brushed streaks down the paint
      speckle(c, rnd, x - bw, lipB, bw * 2, h, 260, ['rgba(20,40,10,0.18)', 'rgba(255,255,230,0.12)', 'rgba(110,80,40,0.16)'], 0.3, 1.2); // dust and chips
      for (let i = 0; i < 7; i++) { const sx = x - bw + rnd() * bw * 2, sy = lipB + rnd() * h * 0.8; c.strokeStyle = 'rgba(210,255,200,0.22)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + (rnd() - 0.5) * w * 0.08, sy + rnd() * w * 0.05); c.stroke(); } // small scuffs
      c.fillStyle = lin(c, 0, bot - h * 0.35, 0, bot, ['rgba(30,24,10,0)', 'rgba(30,24,10,0.45)']); c.fillRect(x - bw, bot - h * 0.35, bw * 2, h * 0.35); // grime where it meets the ground
    });
    spec(c, x - bw * 0.42, lipB + h * 0.32, bw * 0.06, h * 0.4, 0, 0.55); // the sun's long reflection
    spec(c, x + bw * 0.72, lipB + h * 0.3, bw * 0.05, h * 0.36, 0, 0.18, '200,225,255'); // cool sky reflection on the far side
    // lip: a wider band with a rolled bottom edge
    const lip = c => { c.moveTo(x - w / 2, cy); c.lineTo(x - w / 2, lipB); c.ellipse(x, lipB, w / 2, ro, 0, Math.PI, 0, true); c.lineTo(x + w / 2, cy); c.ellipse(x, cy, w / 2, ro, 0, 0, Math.PI, false); c.closePath(); };
    drop(c, lip, 'rgba(0,25,8,0.55)', w * 0.05, 0, w * 0.03);
    fillP(c, lip, lin(c, x - w / 2, 0, x + w / 2, 0, PIPE_LIP));
    within(c, lip, c => {
      c.fillStyle = lin(c, 0, cy, 0, lipB + ro, ['rgba(255,255,230,0.18)', 'rgba(255,255,230,0)', 'rgba(0,30,8,0.35)']); c.fillRect(x - w, cy - ro, w * 2, lipH + ro * 3);
      speckle(c, rnd, x - w / 2, cy, w, lipH + ro, 90, ['rgba(20,40,10,0.2)', 'rgba(255,255,230,0.14)'], 0.3, 1.1);
    });
    c.strokeStyle = 'rgba(220,255,200,0.5)'; c.lineWidth = Math.max(0.8, w * 0.008); c.beginPath(); c.ellipse(x, lipB - w * 0.006, w / 2 - w * 0.01, ro, 0, Math.PI * 0.62, Math.PI * 0.96); c.stroke(); // rolled edge catching light
    spec(c, x - w * 0.27, cy + lipH * 0.5, w * 0.03, lipH * 0.42, 0, 0.75);
    // the rim and the dark mouth
    const rim = c => c.ellipse(x, cy, w / 2, ro, 0, 0, TAU);
    fillP(c, rim, lin(c, x - w / 2, cy - ro, x + w / 2, cy + ro, ['#d8ffc4', '#5ec850', '#1e7a26', '#0c4416']));
    const mouth = c => c.ellipse(x, cy + ro * 0.06, w / 2 - (ro - ri) * 2.2, ri, 0, 0, TAU);
    fillP(c, mouth, '#010a03');
    within(c, mouth, c => { c.fillStyle = lin(c, 0, cy - ri, 0, cy + ri, ['#2c7a30', [0.45, '#0a2e10'], '#000']); c.fillRect(x - w / 2, cy - ri, w, ri * 0.95); c.fillStyle = rad(c, x, cy + ri * 0.7, 0, w * 0.4, ['rgba(0,0,0,0.9)', 'rgba(0,0,0,0)']); c.fillRect(x - w / 2, cy - ri, w, ri * 2); }); // lit inner back wall falling into darkness
    c.strokeStyle = 'rgba(240,255,220,0.8)'; c.lineWidth = Math.max(0.8, w * 0.01); c.beginPath(); c.ellipse(x, cy, w / 2 - w * 0.006, ro - w * 0.004, 0, Math.PI * 1.05, Math.PI * 1.45); c.stroke(); // sunlit lip edge
    // the base: shaded like the meadow, with grass growing up over it
    c.fillStyle = lin(c, 0, bot - h * 0.67, 0, bot, ['rgba(8,40,24,0)', 'rgba(8,40,24,0.5)']); within(c, body, c => c.fillRect(x - bw, bot - h * 0.67, bw * 2, h * 0.67));
    for (let i = 0; i < 70; i++) { const gx = x - bw * 1.25 + rnd() * bw * 2.5, l = w * (0.04 + rnd() * 0.1), lean = (rnd() - 0.5) * w * 0.05; c.strokeStyle = ['#2a7a2a', '#4aa83c', '#9add6a', '#135a22'][(rnd() * 4) | 0]; c.lineWidth = 0.8 + rnd() * 1.4; c.beginPath(); c.moveTo(gx, bot); c.quadraticCurveTo(gx + lean * 0.4, bot - l * 0.6, gx + lean, bot - l); c.stroke(); }
  }
  function paintQBlock(c, x, y, s, used) { // a solid gold block with bevelled edges, rivets and an embossed "?"
    const rnd = rng(31), h = s / 2, b = s * 0.11, x0 = x - h, y0 = y - h;
    const P = c => c.rect(x0, y0, s, s);
    drop(c, P, 'rgba(20,10,0,0.35)', s * 0.08, s * 0.03, s * 0.05);
    fillP(c, P, used ? lin(c, x0, y0, x0 + s, y0 + s, ['#c08a58', '#8a5a30', '#5a3418']) : lin(c, x0, y0, x0 + s, y0 + s, ['#fff0a8', [0.35, '#ffc22a'], [0.75, '#e48e00'], '#a85a00']));
    const bev = (pts, col) => { c.beginPath(); pts.forEach(([a, b2], i) => (i ? c.lineTo(a, b2) : c.moveTo(a, b2))); c.closePath(); c.fillStyle = col; c.fill(); };
    bev([[x0, y0], [x0 + s, y0], [x0 + s - b, y0 + b], [x0 + b, y0 + b]], 'rgba(255,252,220,0.6)'); // top: in the sun
    bev([[x0, y0], [x0 + b, y0 + b], [x0 + b, y0 + s - b], [x0, y0 + s]], 'rgba(255,240,190,0.35)'); // left
    bev([[x0 + s, y0], [x0 + s, y0 + s], [x0 + s - b, y0 + s - b], [x0 + s - b, y0 + b]], 'rgba(120,50,0,0.4)'); // right
    bev([[x0, y0 + s], [x0 + b, y0 + s - b], [x0 + s - b, y0 + s - b], [x0 + s, y0 + s]], 'rgba(80,30,0,0.55)'); // bottom
    const F = c => c.rect(x0 + b, y0 + b, s - 2 * b, s - 2 * b);
    within(c, F, c => { speckle(c, rnd, x0, y0, s, s, 160, ['rgba(120,60,0,0.12)', 'rgba(255,255,220,0.14)'], 0.3, 1.2); grain(c, rnd, x0, y0, s, s, 18, 'rgba(255,240,200,0.08)', 0.5, 0.01, 0.1); c.fillStyle = rad(c, x0 + s * 0.3, y0 + s * 0.28, 0, s * 0.8, ['rgba(255,255,230,0.28)', 'rgba(255,255,230,0)']); c.fillRect(x0, y0, s, s); });
    inner(c, F, 'rgba(110,50,0,0.55)', s * 0.03, s * 0.015, s * 0.015);
    c.strokeStyle = 'rgba(70,30,0,0.55)'; c.lineWidth = Math.max(0.6, s * 0.012); c.strokeRect(x0 + 0.5, y0 + 0.5, s - 1, s - 1);
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const rx = x + dx * s * 0.33, ry = y + dy * s * 0.33, r = s * 0.038; c.fillStyle = rad(c, rx - r * 0.3, ry - r * 0.3, 0, r * 1.2, ['#fff6d0', '#c47a10', '#4a2400']); c.beginPath(); c.arc(rx, ry, r, 0, TAU); c.fill(); c.fillStyle = 'rgba(60,20,0,0.35)'; c.beginPath(); c.arc(rx + r * 0.5, ry + r * 0.6, r, 0, TAU); c.fill(); spec(c, rx - r * 0.3, ry - r * 0.35, r * 0.5, r * 0.35, 0, 0.9); }
    if (!used) {
      c.font = `900 ${s * 0.66}px Inter, Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = 'rgba(90,35,0,0.55)'; c.fillText('?', x + s * 0.035, y + s * 0.06); // recess shadow
      c.fillStyle = 'rgba(255,255,240,0.9)'; c.fillText('?', x - s * 0.012, y + s * 0.012); // lit upper-left bevel
      c.fillStyle = lin(c, 0, y - s * 0.3, 0, y + s * 0.3, ['#fffaf0', '#f2dcc0', '#d8b48a']); c.fillText('?', x, y + s * 0.025);
    }
    spec(c, x0 + s * 0.24, y0 + s * 0.1, s * 0.2, s * 0.03, 0, 0.7); // a glint along the top edge
  }
  function paintToadstool(c, x, y, r) { // a chunky, glossy game-style mushroom: big round cap, large white spots, short thick stem; y = foot
    const stem = c => { c.moveTo(x - r * 0.5, y - r * 0.08); c.bezierCurveTo(x - r * 0.62, y - r * 0.4, x - r * 0.52, y - r * 0.8, x - r * 0.46, y - r * 0.9); c.lineTo(x + r * 0.46, y - r * 0.9); c.bezierCurveTo(x + r * 0.52, y - r * 0.8, x + r * 0.62, y - r * 0.4, x + r * 0.5, y - r * 0.08); c.quadraticCurveTo(x, y + r * 0.06, x - r * 0.5, y - r * 0.08); c.closePath(); };
    fillP(c, stem, lin(c, x - r * 0.6, 0, x + r * 0.6, 0, ['#fffaf0', [0.3, '#fff2dc'], [0.72, '#e8d2b0'], '#b89c7c']));
    within(c, stem, c => { c.fillStyle = lin(c, 0, y - r * 0.9, 0, y - r * 0.55, ['rgba(120,50,30,0.5)', 'rgba(120,50,30,0)']); c.fillRect(x - r, y - r, r * 2, r * 0.5); c.fillStyle = lin(c, 0, y - r * 0.3, 0, y, ['rgba(120,200,90,0)', 'rgba(120,200,90,0.12)']); c.fillRect(x - r, y - r * 0.3, r * 2, r * 0.4); }); // shadow under the cap; green bounce
    spec(c, x - r * 0.28, y - r * 0.5, r * 0.08, r * 0.28, 0, 0.6);
    const cap = c => { c.moveTo(x - r * 1.12, y - r * 0.78); c.bezierCurveTo(x - r * 1.22, y - r * 2.1, x + r * 1.22, y - r * 2.1, x + r * 1.12, y - r * 0.78); c.quadraticCurveTo(x + r * 1.1, y - r * 0.6, x + r * 0.8, y - r * 0.62); c.quadraticCurveTo(x, y - r * 0.72, x - r * 0.8, y - r * 0.62); c.quadraticCurveTo(x - r * 1.1, y - r * 0.6, x - r * 1.12, y - r * 0.78); c.closePath(); };
    drop(c, cap, 'rgba(60,0,0,0.4)', r * 0.12, r * 0.04, r * 0.08);
    fillP(c, cap, rad(c, x - r * 0.35, y - r * 1.65, 0, r * 1.6, ['#ff8a78', [0.28, '#f2281e'], [0.72, '#c0120e'], '#6a0608']));
    within(c, cap, c => {
      for (const [dx, dy, rr, sq] of [[0, -1.6, 0.36, 0.78], [-0.78, -1.14, 0.3, 0.9], [0.8, -1.14, 0.3, 0.9], [-0.42, -0.86, 0.13, 0.7], [0.44, -0.86, 0.13, 0.7]]) {
        const sx = x + dx * r, sy = y + dy * r, R0 = rr * r;
        c.save(); c.translate(sx, sy); c.scale(1, sq);
        c.fillStyle = 'rgba(90,0,0,0.3)'; c.beginPath(); c.arc(R0 * 0.12, R0 * 0.18, R0 * 1.04, 0, TAU); c.fill();
        c.fillStyle = rad(c, -R0 * 0.3, -R0 * 0.35, 0, R0 * 1.15, ['#ffffff', [0.65, '#f6f2ee'], '#d2c8c4']); c.beginPath(); c.arc(0, 0, R0, 0, TAU); c.fill();
        c.restore();
      }
      c.fillStyle = lin(c, x - r, 0, x + r * 1.2, 0, ['rgba(255,220,180,0)', [0.62, 'rgba(255,220,180,0)'], 'rgba(60,70,170,0.26)']); c.fillRect(x - r * 1.3, y - r * 2.1, r * 2.6, r * 1.5); // sky fill on the shaded side
      c.fillStyle = lin(c, 0, y - r * 0.85, 0, y - r * 0.6, ['rgba(60,0,0,0)', 'rgba(60,0,0,0.4)']); c.fillRect(x - r * 1.3, y - r * 0.9, r * 2.6, r * 0.35); // the rim turning under
    });
    inner(c, cap, 'rgba(255,210,190,0.6)', r * 0.08, r * 0.03, r * 0.05);
    spec(c, x - r * 0.45, y - r * 1.68, r * 0.36, r * 0.15, -0.55, 0.75); spec(c, x - r * 0.55, y - r * 1.66, r * 0.09, r * 0.045, -0.55, 0.95);
  }
  function paintMarioCoin(c, x, y, r) { // a minted gold coin: rolled rim, recessed field, a raised bar, wear and a hot glint
    const rnd = rng(5), rx = r * 0.78;
    const disc = c => c.ellipse(x, y, rx, r, 0, 0, TAU);
    fillP(c, disc, lin(c, x - rx, y - r, x + rx, y + r, GOLD));
    const field = c => c.ellipse(x, y, rx * 0.78, r * 0.8, 0, 0, TAU);
    fillP(c, field, lin(c, x - rx, y - r, x + rx, y + r, ['#7a5414', '#c8962e', '#f0cf6e', '#b8862a', '#6a4810']));
    inner(c, field, 'rgba(50,30,0,0.75)', r * 0.08, r * 0.05, r * 0.06); // the rim's shadow into the field
    within(c, field, c => speckle(c, rnd, x - rx, y - r, rx * 2, r * 2, 80, ['rgba(60,30,0,0.2)', 'rgba(255,250,200,0.2)'], 0.2, 0.8));
    const bar = c => { const bw = rx * 0.17, bh = r * 0.52; c.moveTo(x - bw, y - bh + bw); c.arcTo(x - bw, y - bh, x, y - bh, bw); c.arcTo(x + bw, y - bh, x + bw, y - bh + bw, bw); c.lineTo(x + bw, y + bh - bw); c.arcTo(x + bw, y + bh, x, y + bh, bw); c.arcTo(x - bw, y + bh, x - bw, y + bh - bw, bw); c.closePath(); };
    drop(c, bar, 'rgba(50,25,0,0.6)', r * 0.06, r * 0.04, r * 0.05);
    fillP(c, bar, lin(c, x - rx * 0.17, 0, x + rx * 0.17, 0, ['#fff6c8', '#e8be4a', '#8a5e14']));
    c.strokeStyle = 'rgba(255,250,210,0.85)'; c.lineWidth = Math.max(0.6, r * 0.04); c.beginPath(); c.ellipse(x, y, rx * 0.97, r * 0.97, 0, Math.PI * 0.95, Math.PI * 1.55); c.stroke(); // lit rim edge
    spec(c, x - rx * 0.4, y - r * 0.5, rx * 0.3, r * 0.14, -0.9, 0.85);
  }
  def('marioWorld', (A, o) => {
    const s = -sideOf(o); let t = 0; const art = Art(A), coins = [];
    let bumpT = 1.5, bumped = [0, 0];
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K, bs = g.ch * 0.1, bx = sideX(g, s, 0.3), by = g.top + g.ch * 0.26;
        if ((bumpT -= dt) <= 0 && !this.ending) {
          bumpT = R(1.6, 2.6); const i = (Math.random() * 2) | 0; bumped[i] = 0.25;
          coins.push({ x: bx + (i ? 0.55 : -0.55) * bs * 1.05, y: by - bs * 0.6, vy: -900 * K, age: 0 });
          A.gpu?.emit('glow', { x: bx + (i ? 0.55 : -0.55) * bs * 1.05, y: by - bs * 0.6, life: 0.3, size: bs * 1.5, color: '#ffe27a', intensity: 1.2 });
          A.burst(bx + (i ? 0.55 : -0.55) * bs * 1.05, by - bs * 0.55, { c: ['#fff6d8', '#e8d8b0'], n: [4, 7], g: 300, speed: [40, 140], size: [1.5, 3], life: [0.3, 0.6] }); // a puff of dust off the knocked block
        }
        bumped = bumped.map(b => Math.max(0, b - dt));
        for (const cn of coins) { cn.age += dt; cn.vy += 2600 * K * dt; cn.y += cn.vy * dt; }
        for (let i = coins.length; i-- > 0;) { const cn = coins[i]; if (cn.vy > 120 * K) { coins.splice(i, 1); A.burst(cn.x, cn.y, { c: ['#fff6c8', '#ffe27a', '#ffffff'], n: [10, 14], g: 0, drag: 2, speed: [60, 180], size: [3, 7], life: [0.3, 0.6] }); A.gpu?.emit('glow', { x: cn.x, y: cn.y, life: 0.25, size: bs * 1.2, color: '#fff6c8', intensity: 1.4 }); } } // collected at the top of its arc, above the blocks
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, bs = g.ch * 0.1, bx = sideX(g, s, 0.3), by = g.top + g.ch * 0.26;
        const pw = g.ch * 0.2, ph = g.ch * 0.3, px = sideX(g, s, 0.33), py = g.bot - ph, pg = pipeGeom(px, py, pw);
        const pipe = art('pipe', pw * 1.3, ph + 2, c => paintPipe(c, pw * 0.65, 0, pw, ph)), mr = g.ch * 0.07, mush = art('mush', mr * 2.6, mr * 2.3, c => paintToadstool(c, mr * 1.3, mr * 2.2, mr));
        const blk = art('blk', bs * 1.3, bs * 1.3, c => paintQBlock(c, bs * 0.62, bs * 0.62, bs, false), `${(typeof document !== 'undefined' && document.fonts?.status) || ''}`), cn = art('coin', bs * 0.7, bs * 0.9, c => paintMarioCoin(c, bs * 0.35, bs * 0.45, bs * 0.38));
        c.globalAlpha = f; c.drawImage(pipe, px - pw * 0.65, py, pw * 1.3, ph + 2);
        // the toadstool rises out of the pipe's mouth, waits, and sinks again: seen above the rim and inside the opening
        const mph = t % 7, rise = sm(0.5, 1.4, mph) * (1 - sm(4.6, 5.5, mph));
        if (rise > 0.001) {
          c.save(); c.beginPath(); c.rect(px - pw, g.top - g.ch, pw * 2, pg.cy - g.top + g.ch); c.ellipse(px, pg.cy + pg.ro * 0.06, pw / 2 - (pg.ro - pg.ri) * 2.2, pg.ri, 0, 0, Math.PI); c.clip();
          const base = pg.cy + pg.ri * 0.4 + mr * 2.3 * (1 - rise);
          c.drawImage(mush, px - mr * 1.3, base - mr * 2.2, mr * 2.6, mr * 2.3);
          c.fillStyle = rad(c, px, pg.cy + pg.ri, 0, pw * 0.4, ['rgba(0,10,2,0.85)', 'rgba(0,10,2,0)']); c.fillRect(px - pw / 2, pg.cy - pg.ri * 0.3, pw, pg.ri * 2.5); // the mouth's darkness on its foot (only inside the opening)
          c.restore();
        }
        for (const k of coins) {
          const sx = Math.cos(k.age * 18), w = bs * 0.7, h = bs * 0.9, th = bs * 0.06 * Math.sqrt(1 - sx * sx);
          if (th > 0.5) { c.fillStyle = lin(c, 0, k.y - h / 2, 0, k.y + h / 2, ['#8a5e14', '#e8be4a', '#6a4810']); c.beginPath(); c.ellipse(k.x + Math.sign(sx) * th * 0.5, k.y, Math.max(th, Math.abs(sx) * w * 0.39), h * 0.42, 0, 0, TAU); c.fill(); } // the coin's milled edge as it turns
          put(c, cn, k.x - Math.sign(sx) * th * 0.5, k.y, w, h, 0, Math.max(0.05, Math.abs(sx)), 1, f);
          if (sx > 0.92) { c.globalCompositeOperation = 'lighter'; glow(c, k.x - w * 0.12, k.y - h * 0.2, w * 0.5, '#fff6d0', 0.5 * f); c.globalCompositeOperation = 'source-over'; } // catching the sun
        }
        for (let i = 0; i < 2; i++) { const b = bumped[i], lift = b > 0 ? Math.sin((1 - b / 0.25) * Math.PI) * bs * 0.25 : 0; c.drawImage(blk, bx + (i ? 0.55 : -0.55) * bs * 1.05 - bs * 0.62, by - lift - bs * 0.62, bs * 1.3, bs * 1.3); }
        c.globalAlpha = 1;
      },
    };
  });

  /* =================================================================
     The Super Mario Bros. Movie — a sunny day in the Mushroom Kingdom
     ================================================================= */
  /* A cinematic Mushroom Kingdom: low sun at the upper left, every surface lit from it (bright left faces, cool
     shaded right faces), atmospheric haze thickening with distance, grass and foliage texture, foreground bokeh.
     All of it is painted once into cached layers; per frame only the clouds, light shafts and motes move. */
  const MK_SUN = [0.17, 0.12];
  /* a smooth, soft-edged cumulus: one rounded silhouette (a few big puffs on a flat base) blurred once, shaded blue-grey
     underneath and lit white toward the sun; painted once into a cached layer */
  function softCloud(c, rnd, x, y, w, h, shade = 1) {
    const W = c.canvas.width, H = c.canvas.height, d = dpr(c), n = 6 + ((rnd() * 3) | 0);
    const puffs = Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n + (rnd() - 0.5) * 0.06, r = h * (0.32 + Math.sin(u * Math.PI) * 0.42 + rnd() * 0.1); return [x + (u - 0.5) * w * 0.82, y - r * 0.55, r]; });
    const shape = (cc, dx, dy, k) => { cc.beginPath(); for (const [px, py, r] of puffs) { cc.moveTo(px + dx + r * k, py + dy); cc.arc(px + dx, py + dy, r * k, 0, TAU); } cc.moveTo(x - w * 0.46 + dx, y + dy); cc.roundRect(x - w * 0.46 + dx, y - h * 0.3 + dy, w * 0.92, h * 0.3, h * 0.15); cc.fill(); };
    const layer = (blur, fn) => { const o = document.createElement('canvas'); o.width = W; o.height = H; const oc = o.getContext('2d'); oc.setTransform(c.getTransform()); fn(oc); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.filter = `blur(${blur * d}px)`; c.drawImage(o, 0, 0); c.restore(); };
    layer(h * 0.022, oc => { oc.fillStyle = `rgba(${178 - 18 * shade},${196 - 14 * shade},${224 - 6 * shade},0.95)`; shape(oc, 0, 0, 1); }); // shaded body
    layer(h * 0.04, oc => { oc.fillStyle = 'rgba(255,255,255,0.97)'; shape(oc, -h * 0.07, -h * 0.12, 0.9); }); // sunlit tops
    layer(h * 0.1, oc => { oc.fillStyle = 'rgba(255,250,235,0.5)'; for (const [px, py, r] of puffs) { oc.beginPath(); oc.arc(px - r * 0.3, py - r * 0.35, r * 0.45, 0, TAU); oc.fill(); } }); // warm highlights
    layer(h * 0.06, oc => { oc.fillStyle = lin(oc, 0, y - h * 0.25, 0, y + h * 0.05, ['rgba(140,165,205,0)', 'rgba(140,165,205,0.5)']); oc.beginPath(); oc.ellipse(x, y - h * 0.05, w * 0.44, h * 0.14, 0, 0, TAU); oc.fill(); }); // soft grey underside
  }
  function paintCastle(c, x, y, u, rnd) { // a fairy-tale castle: x centre, y base, u = a tenth of the tallest tower; lit from the upper left
    const stone = (x0, y0, w, h, shade) => { // dressed stone: each block its own tone, mortar with a lit lower lip, occlusion at the foot
      const P = c => c.rect(x0, y0, w, h), bh = u * 0.42, bw = u * 0.8;
      fillP(c, P, lin(c, x0, 0, x0 + w, 0, ['#fffdf6', '#fbeade', '#e6cac4', '#bea0aa']));
      within(c, P, c => {
        for (let r = 0; r * bh < h; r++) for (let k = -((r % 2) * 0.5); k * bw < w; k++) { const v = rnd(); if (v < 0.55) continue; c.fillStyle = v > 0.8 ? 'rgba(255,255,255,0.16)' : 'rgba(150,100,110,0.09)'; c.fillRect(x0 + k * bw, y0 + r * bh, bw, bh); }
        c.lineWidth = Math.max(0.5, u * 0.035);
        for (let r = 0; r * bh < h; r++) { const yy = y0 + r * bh; c.strokeStyle = 'rgba(130,85,95,0.2)'; c.beginPath(); c.moveTo(x0, yy); c.lineTo(x0 + w, yy); c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.moveTo(x0, yy + c.lineWidth); c.lineTo(x0 + w, yy + c.lineWidth); c.stroke(); c.strokeStyle = 'rgba(130,85,95,0.2)'; for (let k = (r % 2) * 0.5; k * bw < w; k++) { c.beginPath(); c.moveTo(x0 + k * bw, yy); c.lineTo(x0 + k * bw, yy + bh); c.stroke(); } }
        speckle(c, rnd, x0, y0, w, h, Math.round(w * h / (u * u) * 6), ['rgba(120,80,90,0.12)', 'rgba(255,255,255,0.14)'], 0.3, 0.9);
        c.fillStyle = lin(c, 0, y0 + h - u * 1.4, 0, y0 + h, ['rgba(80,60,100,0)', 'rgba(80,60,100,0.32)']); c.fillRect(x0, y0 + h - u * 1.4, w, u * 1.4);
        if (shade) { c.fillStyle = `rgba(70,60,130,${shade})`; c.fillRect(x0, y0, w, h); }
      });
      inner(c, P, 'rgba(100,60,90,0.4)', u * 0.15, -u * 0.12, 0);
      c.fillStyle = 'rgba(255,250,240,0.55)'; c.fillRect(x0, y0, Math.max(1, u * 0.06), h); // sunlit corner edge
    };
    const roof = (cx, by, w, h) => {
      const P = c => { c.moveTo(cx - w / 2, by); c.quadraticCurveTo(cx - w * 0.15, by - h * 0.55, cx, by - h); c.quadraticCurveTo(cx + w * 0.15, by - h * 0.55, cx + w / 2, by); c.quadraticCurveTo(cx, by + u * 0.25, cx - w / 2, by); c.closePath(); };
      c.fillStyle = lin(c, 0, by, 0, by + u * 0.9, ['rgba(60,30,60,0.4)', 'rgba(60,30,60,0)']); c.fillRect(cx - w * 0.45, by, w * 0.9, u * 0.9); // the eave's shadow on the wall
      drop(c, P, 'rgba(40,20,60,0.4)', u * 0.25, u * 0.1, u * 0.1);
      fillP(c, P, lin(c, cx - w / 2, 0, cx + w / 2, 0, ['#ff9aa8', '#ec3454', '#b3163a', '#640a26']));
      within(c, P, c => { // scalloped shingles, row by row, each catching light on its upper-left
        const rows = 11, sh = h / rows;
        for (let r = 0; r < rows; r++) {
          const yy = by - r * sh, half = (w / 2) * Math.pow(1 - r / rows, 0.75) + sh, n = Math.max(3, Math.round(half * 2 / (u * 0.42)));
          for (let k = 0; k <= n; k++) { const xx = cx - half + (k + (r % 2) * 0.5) * (half * 2 / n), sw = half / n;
            c.beginPath(); c.arc(xx, yy - sh * 0.2, sw * 0.95, 0, Math.PI); c.strokeStyle = 'rgba(80,0,30,0.32)'; c.lineWidth = Math.max(0.5, u * 0.045); c.stroke();
            c.beginPath(); c.arc(xx, yy - sh * 0.35, sw * 0.6, Math.PI * 0.6, Math.PI * 1.0); c.strokeStyle = 'rgba(255,220,230,0.25)'; c.lineWidth = Math.max(0.4, u * 0.03); c.stroke(); }
        }
        c.fillStyle = lin(c, cx - w / 2, 0, cx, 0, ['rgba(255,235,235,0.45)', 'rgba(255,235,235,0)']); c.fillRect(cx - w / 2, by - h, w * 0.5, h);
        c.fillStyle = lin(c, 0, by - h, 0, by, ['rgba(0,0,0,0)', 'rgba(70,0,30,0.22)']); c.fillRect(cx - w / 2, by - h, w, h);
      });
      c.strokeStyle = 'rgba(255,220,225,0.7)'; c.lineWidth = Math.max(0.6, u * 0.06); c.beginPath(); c.moveTo(cx, by - h); c.quadraticCurveTo(cx - w * 0.15, by - h * 0.55, cx - w / 2, by); c.stroke(); // lit hip
      const fin = c => { c.moveTo(cx, by - h - u * 0.55); c.quadraticCurveTo(cx + u * 0.18, by - h - u * 0.2, cx + u * 0.1, by - h + u * 0.05); c.lineTo(cx - u * 0.1, by - h + u * 0.05); c.quadraticCurveTo(cx - u * 0.18, by - h - u * 0.2, cx, by - h - u * 0.55); c.closePath(); };
      fillP(c, fin, lin(c, cx - u * 0.2, 0, cx + u * 0.2, 0, ['#fff3b0', '#e0a826', '#8a5a10'])); spec(c, cx - u * 0.06, by - h - u * 0.22, u * 0.05, u * 0.12, 0, 0.9); // gilded finial
      const eave = c => c.rect(cx - w * 0.54, by - u * 0.1, w * 1.08, u * 0.3);
      fillP(c, eave, lin(c, 0, by - u * 0.1, 0, by + u * 0.2, ['#f4e2e6', '#c8a8b4', '#8a6a80'])); c.strokeStyle = 'rgba(80,40,70,0.4)'; c.lineWidth = Math.max(0.5, u * 0.03); for (let k = 0; k < 14; k++) { const xx = cx - w * 0.5 + k * w / 13; c.beginPath(); c.moveTo(xx, by + u * 0.2); c.lineTo(xx, by + u * 0.32); c.stroke(); } // a corbelled eave
    };
    const crenel = (x0, y0, w) => { const n = Math.round(w / (u * 0.55)), bw = w / n; for (let i = 0; i < n; i += 2) { const P = c => c.rect(x0 + i * bw, y0 - u * 0.36, bw, u * 0.38); drop(c, P, 'rgba(60,40,80,0.3)', u * 0.08, u * 0.06, u * 0.06); fillP(c, P, lin(c, x0 + i * bw, 0, x0 + (i + 1) * bw, 0, ['#fffaf2', '#e8d0cc', '#c0a2aa'])); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(x0 + i * bw, y0 - u * 0.36, bw, u * 0.05); } c.fillStyle = '#e8d4d0'; c.fillRect(x0 - u * 0.1, y0 - u * 0.04, w + u * 0.2, u * 0.14); c.fillStyle = 'rgba(80,50,80,0.3)'; c.fillRect(x0 - u * 0.1, y0 + u * 0.1, w + u * 0.2, u * 0.08); }; // merlons on a string course
    const win = (cx, cy, w, h, lit) => {
      const P = (c, k = 1) => { const ww = w * k, hh = h * k; c.moveTo(cx - ww / 2, cy + hh / 2); c.lineTo(cx - ww / 2, cy); c.arc(cx, cy, ww / 2, Math.PI, 0); c.lineTo(cx + ww / 2, cy + hh / 2); c.closePath(); };
      fillP(c, c => P(c, 1.32), lin(c, cx - w, 0, cx + w, 0, ['#fffaf4', '#e8d2d0', '#bca0aa'])); // carved stone surround
      fillP(c, P, '#1a1430'); // the deep reveal
      const G0 = c => { const ww = w * 0.8, hh = h * 0.82, oy2 = h * 0.06; c.moveTo(cx - ww / 2 + w * 0.04, cy + hh / 2 + oy2); c.lineTo(cx - ww / 2 + w * 0.04, cy + oy2); c.arc(cx + w * 0.04, cy + oy2, ww / 2, Math.PI, 0); c.lineTo(cx + ww / 2 + w * 0.04, cy + hh / 2 + oy2); c.closePath(); };
      fillP(c, G0, lit ? rad(c, cx, cy + h * 0.2, 0, h * 0.7, ['#fff6c0', '#ffc860', '#c06a20']) : lin(c, cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, ['#bcd8ff', '#5a7ac0', '#2a3a7a', '#4a5aa0']));
      within(c, G0, c => { c.strokeStyle = lit ? 'rgba(90,40,10,0.7)' : 'rgba(30,30,60,0.8)'; c.lineWidth = Math.max(0.5, w * 0.07); c.beginPath(); c.moveTo(cx + w * 0.04, cy - h); c.lineTo(cx + w * 0.04, cy + h); c.moveTo(cx - w, cy + h * 0.12); c.lineTo(cx + w, cy + h * 0.12); c.stroke(); if (!lit) { c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.moveTo(cx - w, cy + h * 0.2); c.lineTo(cx - w * 0.2, cy - h); c.lineTo(cx, cy - h); c.lineTo(cx - w * 0.8, cy + h * 0.2); c.closePath(); c.fill(); } }); // mullion, transom, a sky glint
      if (lit) { c.save(); c.globalCompositeOperation = 'lighter'; glow(c, cx, cy + h * 0.1, w * 1.1, '#ffb850', 0.25); c.restore(); }
      c.fillStyle = lin(c, 0, cy + h / 2, 0, cy + h / 2 + u * 0.18, ['#fffaf2', '#b8a0a8']); c.fillRect(cx - w * 0.75, cy + h / 2, w * 1.5, u * 0.18); // sill
    };
    const pennant = (px, py, col) => { c.strokeStyle = '#d8c0a0'; c.lineWidth = u * 0.05; c.beginPath(); c.moveTo(px - u * 0.5, py); c.lineTo(px + u * 0.5, py); c.stroke(); const P = c => { c.moveTo(px - u * 0.42, py); c.lineTo(px + u * 0.42, py); c.lineTo(px + u * 0.42, py + u * 1.5); c.lineTo(px, py + u * 1.15); c.lineTo(px - u * 0.42, py + u * 1.5); c.closePath(); }; drop(c, P, 'rgba(60,30,60,0.35)', u * 0.12, u * 0.08, u * 0.08); fillP(c, P, lin(c, px - u * 0.42, 0, px + u * 0.42, 0, col)); within(c, P, c => { c.fillStyle = 'rgba(255,215,90,0.9)'; c.fillRect(px - u * 0.42, py + u * 0.08, u * 0.84, u * 0.08); c.beginPath(); c.arc(px, py + u * 0.62, u * 0.17, 0, TAU); c.fill(); }); };
    drop(c, c => c.ellipse(x + u * 1.2, y, u * 6.4, u * 0.55, 0, 0, TAU), 'rgba(20,50,20,0.5)', u * 0.6, 0, 0);
    // back to front: side towers, keep, central tower; the right-hand faces sit in shade
    for (const sd of [-1, 1]) { const tx = x + sd * 4.7 * u; stone(tx - 1.4 * u, y - 6.2 * u, 2.8 * u, 6.2 * u, sd > 0 ? 0.12 : 0); crenel(tx - 1.4 * u, y - 5.2 * u, 2.8 * u); roof(tx, y - 6.2 * u, 3.6 * u, 2.9 * u); win(tx, y - 4.1 * u, 0.75 * u, 1.3 * u, true); win(tx, y - 1.9 * u, 0.6 * u, 1.0 * u, false); }
    stone(x - 4 * u, y - 4 * u, 8 * u, 4 * u, 0); crenel(x - 4 * u, y - 4 * u, 8 * u);
    stone(x - 1.5 * u, y - 8 * u, 3 * u, 8 * u, 0); roof(x, y - 8 * u, 4.1 * u, 3.9 * u);
    c.fillStyle = 'rgba(70,50,120,0.22)'; c.fillRect(x + 0.2 * u, y - 8 * u, 1.3 * u, 8 * u); // the central tower's shaded side
    c.fillStyle = 'rgba(70,50,120,0.18)'; c.fillRect(x + 1.5 * u, y - 4 * u, 2.5 * u, 4 * u); // the keep, in the tower's shadow
    c.strokeStyle = '#6a4a3a'; c.lineWidth = u * 0.09; c.beginPath(); c.moveTo(x, y - 12.4 * u); c.lineTo(x, y - 13.5 * u); c.stroke();
    c.fillStyle = lin(c, x, 0, x + 1.2 * u, 0, ['#ff6a7a', '#c01838']); c.beginPath(); c.moveTo(x, y - 13.5 * u); c.quadraticCurveTo(x + 0.7 * u, y - 13.3 * u, x + 1.2 * u, y - 13.0 * u); c.quadraticCurveTo(x + 0.6 * u, y - 12.8 * u, x, y - 12.6 * u); c.closePath(); c.fill();
    win(x, y - 5.9 * u, 1 * u, 1.8 * u, false); win(x - 2.6 * u, y - 2.4 * u, 0.85 * u, 1.4 * u, true); win(x + 2.6 * u, y - 2.4 * u, 0.85 * u, 1.4 * u, true);
    pennant(x - 2.6 * u, y - 3.75 * u, ['#ff8aa0', '#d8204a', '#8a0c2a']); pennant(x + 2.6 * u, y - 3.75 * u, ['#ff8aa0', '#d8204a', '#8a0c2a']);
    // the gate: stone voussoirs around a planked oak door with iron bands and studs
    const door = c => { c.moveTo(x - 1.05 * u, y); c.lineTo(x - 1.05 * u, y - 1.7 * u); c.arc(x, y - 1.7 * u, 1.05 * u, Math.PI, 0); c.lineTo(x + 1.05 * u, y); c.closePath(); };
    for (let k = 0; k <= 8; k++) { const a = Math.PI + k / 8 * Math.PI, r0 = 1.05 * u, r1 = 1.5 * u; c.beginPath(); c.moveTo(x + Math.cos(a - 0.17) * r0, y - 1.7 * u + Math.sin(a - 0.17) * r0); c.lineTo(x + Math.cos(a - 0.17) * r1, y - 1.7 * u + Math.sin(a - 0.17) * r1); c.lineTo(x + Math.cos(a + 0.17) * r1, y - 1.7 * u + Math.sin(a + 0.17) * r1); c.lineTo(x + Math.cos(a + 0.17) * r0, y - 1.7 * u + Math.sin(a + 0.17) * r0); c.closePath(); c.fillStyle = k < 4 ? '#fff8f0' : '#dcc4c4'; c.fill(); c.strokeStyle = 'rgba(120,80,90,0.35)'; c.lineWidth = Math.max(0.5, u * 0.04); c.stroke(); }
    fillP(c, door, lin(c, x - 1.05 * u, 0, x + 1.05 * u, 0, ['#a8743c', '#7a4e24', '#4a2c12']));
    within(c, door, c => {
      c.strokeStyle = 'rgba(40,20,5,0.55)'; c.lineWidth = Math.max(0.5, u * 0.05); for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(x + k * u * 0.3, y - 3 * u); c.lineTo(x + k * u * 0.3, y); c.stroke(); }
      grain(c, rnd, x - u * 1.1, y - 2.8 * u, u * 2.2, u * 2.8, 30, 'rgba(255,220,170,0.1)', 0.5, 0.004, Math.PI / 2);
      for (const by2 of [y - 0.5 * u, y - 1.6 * u]) { c.fillStyle = lin(c, 0, by2 - u * 0.1, 0, by2 + u * 0.1, ['#6a6a72', '#2a2a30']); c.fillRect(x - 1.1 * u, by2 - u * 0.1, 2.2 * u, u * 0.2); for (let k = -3; k <= 3; k++) { c.fillStyle = '#9a9aa4'; c.beginPath(); c.arc(x + k * u * 0.3, by2, u * 0.05, 0, TAU); c.fill(); } }
      c.fillStyle = lin(c, 0, y - 2.8 * u, 0, y - 1.6 * u, ['rgba(20,10,0,0.55)', 'rgba(20,10,0,0)']); c.fillRect(x - 1.1 * u, y - 2.8 * u, 2.2 * u, 1.2 * u); // the arch's shadow
    });
    inner(c, door, 'rgba(20,10,0,0.7)', u * 0.15, u * 0.06, u * 0.1);
    c.strokeStyle = '#c8a040'; c.lineWidth = u * 0.06; c.beginPath(); c.arc(x + 0.45 * u, y - 1.0 * u, u * 0.14, 0, TAU); c.stroke(); // a ring pull
  }
  /* foliage: many small leaf clusters inside an elliptical crown, each shaded by which way it faces the sun (upper left),
     drawn dark to light so lit clusters sit on top; a broken leafy edge rather than a clean circle */
  const LEAF = [[23, 63, 34], [44, 120, 52], [92, 170, 70], [176, 226, 120]];
  const leafCol = (l, a = 1) => { const k = clamp(l, 0, 0.999) * (LEAF.length - 1), i = k | 0, f = k - i, A0 = LEAF[i], B0 = LEAF[i + 1]; return `rgba(${(A0[0] + (B0[0] - A0[0]) * f) | 0},${(A0[1] + (B0[1] - A0[1]) * f) | 0},${(A0[2] + (B0[2] - A0[2]) * f) | 0},${a})`; };
  function foliage(c, rnd, cx, cy, rx, ry, n) {
    const lobes = Array.from({ length: 5 }, () => { const a = rnd() * TAU, d = rnd() * 0.45; return [cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d * 0.8, rx * (0.5 + rnd() * 0.2), ry * (0.5 + rnd() * 0.2)]; });
    for (const [lx, ly, lrx, lry] of lobes) { c.fillStyle = leafCol(0.08); c.beginPath(); c.ellipse(lx, ly, lrx, lry, 0, 0, TAU); c.fill(); } // the crown's shaded mass
    const cl = [];
    for (let i = 0; i < n; i++) {
      const [lx, ly, lrx, lry] = lobes[(rnd() * lobes.length) | 0], a = rnd() * TAU, d = Math.sqrt(rnd()), px = lx + Math.cos(a) * lrx * d, py = ly + Math.sin(a) * lry * d;
      const nx = (px - cx) / rx, ny = (py - cy) / ry, rim = Math.min(1, Math.hypot(nx, ny));
      cl.push([px, py, rx * (0.09 + rnd() * 0.08), clamp(0.42 - 0.42 * nx - 0.5 * ny + rim * 0.12 + (rnd() - 0.5) * 0.22, 0.05, 0.98)]);
    }
    cl.sort((p, q) => p[3] - q[3]);
    for (const [px, py, r, l] of cl) {
      c.fillStyle = rad(c, px - r * 0.3, py - r * 0.35, 0, r * 1.1, [leafCol(l + 0.12), [0.6, leafCol(l)], leafCol(l - 0.25)]);
      c.beginPath(); for (let k = 0; k <= 7; k++) { const t = k / 7 * TAU, rr = r * (0.78 + rnd() * 0.3); c.lineTo(px + Math.cos(t) * rr, py + Math.sin(t) * rr); } c.fill();
      if (l > 0.6 && rnd() < 0.5) { c.fillStyle = leafCol(l + 0.25, 0.8); c.beginPath(); c.arc(px - r * 0.35, py - r * 0.4, r * 0.22, 0, TAU); c.fill(); } // a leaf catching the sun
    }
    for (let i = 0; i < n * 0.4; i++) { const a = rnd() * TAU, px = cx + Math.cos(a) * rx * (0.9 + rnd() * 0.15), py = cy + Math.sin(a) * ry * (0.9 + rnd() * 0.15), l = clamp(0.4 - 0.45 * Math.cos(a) - 0.5 * Math.sin(a), 0.05, 0.9); c.fillStyle = leafCol(l, 0.9); c.beginPath(); c.ellipse(px, py, rx * 0.04, rx * 0.025, a, 0, TAU); c.fill(); } // loose leaves breaking the outline
  }
  function tree(c, rnd, x, y, s, hazeCol, haze) { // a broadleaf tree lit from the upper left; painted alone, then hazed with distance
    const d = dpr(c), w = s * 1.0, h = s * 1.08, ox = w / 2, oy = h - s * 0.03;
    contact(c, x + s * 0.12, y, s * 0.36, s * 0.06, 0.4, '10,50,20');
    const cv = offscreen(w * d, h * d, oc => {
      oc.scale(d, d); oc.__d = d; oc.lineCap = 'round';
      const trunk = c => { c.moveTo(ox - s * 0.055, oy); c.quadraticCurveTo(ox - s * 0.03, oy - s * 0.25, ox - s * 0.02, oy - s * 0.5); c.lineTo(ox + s * 0.025, oy - s * 0.5); c.quadraticCurveTo(ox + s * 0.035, oy - s * 0.25, ox + s * 0.06, oy); c.closePath(); };
      fillP(oc, trunk, lin(oc, ox - s * 0.06, 0, ox + s * 0.06, 0, ['#8a6a48', '#5a4028', '#2e2014']));
      oc.strokeStyle = '#4a3420'; oc.lineWidth = s * 0.025; for (const k of [-1, 1]) { oc.beginPath(); oc.moveTo(ox, oy - s * 0.32); oc.quadraticCurveTo(ox + k * s * 0.08, oy - s * 0.42, ox + k * s * 0.14, oy - s * 0.5); oc.stroke(); } // the fork
      foliage(oc, rnd, ox, oy - s * 0.66, s * 0.4, s * 0.34, Math.round(40 + s * 0.6));
      oc.fillStyle = lin(oc, 0, oy - s * 0.4, 0, oy - s * 0.3, ['rgba(10,30,10,0)', 'rgba(10,30,10,0.35)']); oc.globalCompositeOperation = 'source-atop'; oc.fillRect(0, oy - s * 0.4, w, s * 0.12); // the crown's shadow on the trunk
      if (haze) { oc.globalAlpha = haze; oc.fillStyle = hazeCol; oc.fillRect(0, 0, w, h); }
    });
    c.drawImage(cv, x - ox, y - oy, w, h);
  }
  function tuft(c, rnd, x, y, h) { // a little clump of grass blades fanning out from one root, lit from the left
    const n = 5 + ((rnd() * 5) | 0);
    c.fillStyle = 'rgba(10,50,20,0.25)'; c.beginPath(); c.ellipse(x + h * 0.12, y, h * 0.32, h * 0.07, 0, 0, TAU); c.fill();
    for (let k = 0; k < n; k++) {
      const a = (k / (n - 1) - 0.5) * 1.3 + (rnd() - 0.5) * 0.3, l = h * (0.55 + rnd() * 0.45) * (1 - Math.abs(a) * 0.35), tx = x + Math.sin(a) * l, ty = y - Math.cos(a) * l, bw = h * 0.07;
      c.fillStyle = lin(c, 0, y, 0, ty, [a < 0 ? '#3c8a34' : '#1f6a2a', a < 0 ? '#b6ec7a' : '#58b448']);
      c.beginPath(); c.moveTo(x - bw, y); c.quadraticCurveTo(x + Math.sin(a) * l * 0.4 - bw * 0.5, y - Math.cos(a) * l * 0.55, tx, ty); c.quadraticCurveTo(x + Math.sin(a) * l * 0.4 + bw * 0.5, y - Math.cos(a) * l * 0.55, x + bw, y); c.closePath(); c.fill();
    }
  }
  function shrub(c, rnd, x, y, r) { // a low rounded bush sitting on the ground at y
    contact(c, x + r * 0.25, y, r * 1.2, r * 0.25, 0.45, '10,50,20');
    foliage(c, rnd, x, y - r * 0.6, r, r * 0.68, Math.round(16 + r * 0.8));
  }
  function paintMushroomKingdom(c, g) {
    const Y = v => g.top + v * g.ch, hz = Y(0.64), gy = Y(0.86), rnd = rng(2023), sx = g.W * MK_SUN[0], sy = Y(MK_SUN[1]);
    // sky: deep zenith to a warm, hazy horizon; the sun's scatter glows around it
    c.fillStyle = lin(c, 0, 0, 0, hz, ['#0c48b8', [0.3, '#1f6ed8'], [0.62, '#5aaaf0'], [0.88, '#a8d8fa'], '#e8f6ff']); c.fillRect(0, 0, g.W, hz + 4);
    c.fillStyle = rad(c, sx, sy, 0, g.W * 0.75, ['rgba(255,248,215,0.55)', [0.08, 'rgba(255,240,200,0.32)'], [0.3, 'rgba(255,226,180,0.12)'], 'rgba(255,220,170,0)']); c.fillRect(0, 0, g.W, hz + 4);
    for (let i = 0; i < 9; i++) { c.save(); c.translate(g.W * (0.1 + rnd() * 0.8), Y(0.05 + rnd() * 0.3)); c.rotate(-0.12 + rnd() * 0.1); c.scale(1, 0.05); c.fillStyle = rad(c, 0, 0, 0, g.W * (0.12 + rnd() * 0.12), ['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']); c.beginPath(); c.arc(0, 0, g.W * 0.24, 0, TAU); c.fill(); c.restore(); } // high cirrus streaks
    // a distant cloud bank along the horizon
    for (let i = 0; i < 9; i++) softCloud(c, rnd, g.W * (i / 8), hz - g.ch * 0.01, g.W * 0.2, g.ch * 0.09, 0.4);
    const haze = (a, k = 0.12) => { c.fillStyle = lin(c, 0, hz - g.ch * k, 0, g.H, [`rgba(205,230,250,0)`, `rgba(205,230,250,${a})`, `rgba(205,230,250,${a})`]); c.fillRect(0, hz - g.ch * k, g.W, g.H); };
    const range = (base, amp, n, seed, top, bot, lit, texture) => {
      const r2 = rng(seed), pts = []; let x = -60; while (x < g.W + 120) { pts.push([x, base - amp * (0.3 + r2() * 0.7)]); x += g.W / n * (0.6 + r2() * 0.8); }
      const P = c => { c.moveTo(-60, g.H + 10); c.lineTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [d, e] = pts[i]; c.quadraticCurveTo(a, b, (a + d) / 2, (b + e) / 2); } c.lineTo(g.W + 120, pts[pts.length - 1][1]); c.lineTo(g.W + 120, g.H + 10); c.closePath(); };
      fillP(c, P, lin(c, 0, base - amp, 0, base + g.ch * 0.1, [top, bot]));
      within(c, P, c => {
        c.fillStyle = lin(c, 0, 0, g.W, 0, [`rgba(255,248,210,${lit})`, `rgba(255,248,210,${lit * 0.25})`, 'rgba(30,50,110,0.22)']); c.fillRect(-60, base - amp * 1.2, g.W + 180, amp * 3 + g.ch); // sun on the left slopes, cool shade on the right
        for (const [px, py] of pts) { c.fillStyle = rad(c, px - amp * 0.5, py + amp * 0.3, 0, amp * 1.6, [`rgba(255,250,200,${lit * 0.9})`, 'rgba(255,250,200,0)']); c.beginPath(); c.arc(px - amp * 0.5, py + amp * 0.3, amp * 1.6, 0, TAU); c.fill(); }
        if (texture) for (let i = 0; i < texture; i++) { const x = rnd() * g.W, y = base - amp + rnd() * (amp * 2 + g.ch * 0.12), l = 2 + rnd() * 5; c.strokeStyle = rnd() > 0.5 ? 'rgba(200,255,150,0.16)' : 'rgba(10,70,30,0.18)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 3, y - l); c.stroke(); }
      });
      c.save(); c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [d, e] = pts[i]; c.quadraticCurveTo(a, b, (a + d) / 2, (b + e) / 2); } c.strokeStyle = `rgba(255,252,220,${lit * 0.9})`; c.lineWidth = 1.5; c.stroke(); c.restore(); // rim light along the ridge
      return pts;
    };
    range(hz, g.ch * 0.1, 5, 41, '#8fb4d8', '#a4c8dc', 0.2, 0); haze(0.5, 0.16);
    // the castle on its hill, hazy with distance
    const cxx = g.W * 0.8, u = g.ch * 0.03, hb = hz + g.ch * 0.045;
    // the castle stands on a broad hilltop: a level grass terrace held up by a stone retaining wall, steps, and a path down
    const yb = hb - g.ch * 0.115, tw = g.W * 0.15, wTop = yb + g.ch * 0.006, wBot = yb + g.ch * 0.042, ww = 7.4 * u;
    const hill = c => { c.moveTo(cxx - g.W * 0.34, g.H); c.bezierCurveTo(cxx - g.W * 0.26, yb + g.ch * 0.07, cxx - g.W * 0.21, yb + g.ch * 0.004, cxx - tw, yb + g.ch * 0.002); c.lineTo(cxx + tw, yb + g.ch * 0.002); c.bezierCurveTo(cxx + g.W * 0.21, yb + g.ch * 0.004, cxx + g.W * 0.26, yb + g.ch * 0.07, cxx + g.W * 0.34, g.H); c.closePath(); };
    drop(c, hill, 'rgba(40,70,110,0.25)', g.ch * 0.03, g.ch * 0.01, 0);
    fillP(c, hill, lin(c, cxx - g.W * 0.24, 0, cxx + g.W * 0.26, 0, ['#a6e676', [0.4, '#62c25a'], [0.75, '#3c9a4a'], '#2a7442']));
    within(c, hill, c => {
      c.fillStyle = lin(c, 0, yb, 0, yb + g.ch * 0.2, ['rgba(255,250,200,0.18)', 'rgba(255,250,200,0)']); c.fillRect(cxx - g.W * 0.4, yb, g.W * 0.8, g.ch * 0.2);
      for (let i = 0; i < 900; i++) { const x = cxx + (rnd() - 0.5) * g.W * 0.62, y = yb + rnd() * g.ch * 0.22, l = 2 + rnd() * 4; c.strokeStyle = rnd() > 0.5 ? 'rgba(210,255,150,0.2)' : 'rgba(10,70,30,0.2)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 1, y - l); c.stroke(); }
      // the path: from the steps, winding down the slope toward the meadow, widening as it nears
      c.lineCap = 'round';
      const path = c => { c.beginPath(); c.moveTo(cxx, wBot); c.bezierCurveTo(cxx, wBot + g.ch * 0.03, cxx - g.W * 0.06, wBot + g.ch * 0.035, cxx - g.W * 0.09, wBot + g.ch * 0.07); c.quadraticCurveTo(cxx - g.W * 0.11, wBot + g.ch * 0.1, cxx - g.W * 0.07, wBot + g.ch * 0.16); };
      for (const [lw, col] of [[u * 1.9, 'rgba(120,90,50,0.35)'], [u * 1.5, '#e8d2a0'], [u * 0.7, 'rgba(255,246,220,0.55)']]) { path(c); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); }
    });
    // shrubs along the foot of the wall, then the wall itself
    const wall = c => { c.moveTo(cxx - ww, wTop); c.lineTo(cxx + ww, wTop); c.lineTo(cxx + ww * 1.06, wBot); c.lineTo(cxx - ww * 1.06, wBot); c.closePath(); };
    drop(c, wall, 'rgba(20,50,30,0.45)', u * 0.6, u * 0.2, u * 0.4);
    fillP(c, wall, lin(c, cxx - ww, 0, cxx + ww, 0, ['#f2e6d8', '#d8c4b4', '#a8928a']));
    within(c, wall, c => {
      c.strokeStyle = 'rgba(110,80,70,0.3)'; c.lineWidth = Math.max(0.5, u * 0.04);
      for (let r = 0; r < 4; r++) { const yy = wTop + (wBot - wTop) * r / 4; c.beginPath(); c.moveTo(cxx - ww * 1.1, yy); c.lineTo(cxx + ww * 1.1, yy); c.stroke(); for (let k = -10; k <= 10; k++) { const xx = cxx + (k + (r % 2) * 0.5) * u * 0.75; c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx, yy + (wBot - wTop) / 4); c.stroke(); } }
      c.fillStyle = lin(c, 0, wTop, 0, wBot, ['rgba(40,30,60,0.35)', 'rgba(40,30,60,0)', 'rgba(40,30,60,0.2)']); c.fillRect(cxx - ww * 1.1, wTop, ww * 2.2, wBot - wTop); // shadow under the terrace lip
      for (let k = -1; k <= 1; k += 2) { c.fillStyle = 'rgba(80,60,90,0.18)'; c.fillRect(cxx + k * ww * 0.62 - u * 0.25, wTop, u * 0.5, wBot - wTop); } // buttresses
      // the steps, cut into the wall's centre
      const sw = u * 0.95; c.fillStyle = '#e8dccc'; c.fillRect(cxx - sw, wTop, sw * 2, wBot - wTop);
      for (let i = 0; i < 6; i++) { const yy = wTop + (wBot - wTop) * (i + 1) / 6; c.fillStyle = 'rgba(90,70,70,0.35)'; c.fillRect(cxx - sw, yy - u * 0.06, sw * 2, u * 0.07); c.fillStyle = 'rgba(255,255,250,0.5)'; c.fillRect(cxx - sw, yy, sw * 2, u * 0.04); }
    });
    c.fillStyle = lin(c, 0, wTop - u * 0.35, 0, wTop + u * 0.1, ['#8ad468', '#3c8a3e']); c.beginPath(); c.moveTo(cxx - ww - u * 0.2, wTop + u * 0.1); c.quadraticCurveTo(cxx, wTop - u * 0.5, cxx + ww + u * 0.2, wTop + u * 0.1); c.lineTo(cxx + ww + u * 0.2, wTop - u * 0.2); c.lineTo(cxx - ww - u * 0.2, wTop - u * 0.2); c.closePath(); c.fill(); // the terrace's grass lip
    for (let i = 0; i < 16; i++) { const sx = cxx + (i % 2 ? -1 : 1) * (u * 1.4 + rnd() * ww * 0.92); shrub(c, rnd, sx, wBot + u * 0.15, u * (0.4 + rnd() * 0.3)); } // shrubs at the wall's foot
    paintCastle(c, cxx, yb, u, rnd);
    c.fillStyle = lin(c, 0, yb - u * 0.4, 0, yb + u * 0.05, ['rgba(40,60,40,0)', 'rgba(40,60,40,0.3)']); c.fillRect(cxx - 6.4 * u, yb - u * 0.4, 12.8 * u, u * 0.45); // the castle's foot settling into the terrace
    c.fillStyle = rad(c, cxx, yb - g.ch * 0.085, 0, g.W * 0.16, ['rgba(190,220,248,0.16)', 'rgba(190,220,248,0)']); c.fillRect(cxx - g.W * 0.2, yb - g.ch * 0.4, g.W * 0.4, g.ch * 0.6); // aerial haze over the castle
    const mid = range(hz + g.ch * 0.08, g.ch * 0.08, 7, 47, '#68c05e', '#3a9a48', 0.3, 900); haze(0.16, 0.05);
    range(hz + g.ch * 0.16, g.ch * 0.06, 9, 53, '#54b84c', '#2c8a3c', 0.34, 1400);
    for (let i = 0; i < 700; i++) { const t = rnd(), y = hz + g.ch * (0.15 + t * 0.07), x = rnd() * g.W; tuft(c, rnd, x, y, g.ch * (0.006 + t * 0.008)); } // little tufts across the far field
    // the meadow: sun-lit grass blades, shadows, flowers
    const ground = c => c.rect(0, gy - g.ch * 0.02, g.W, g.H - gy + g.ch * 0.03);
    fillP(c, ground, lin(c, 0, gy, 0, g.H, ['#58c04c', '#379c42', '#1f6e34']));
    within(c, ground, c => {
      c.fillStyle = lin(c, 0, 0, g.W, 0, ['rgba(255,250,200,0.2)', 'rgba(255,250,200,0)', 'rgba(20,40,110,0.18)']); c.fillRect(0, gy - g.ch * 0.03, g.W, g.H);
      for (let i = 0; i < 4200; i++) { const t = rnd() ** 0.8, y = gy + (g.H - gy) * t, x = rnd() * g.W, l = 3 + t * 16, lean = (rnd() - 0.5) * 4 * (0.4 + t); c.strokeStyle = [`rgba(205,255,140,${0.16 + t * 0.2})`, `rgba(120,220,90,${0.18 + t * 0.2})`, `rgba(8,70,32,${0.2 + t * 0.25})`][(rnd() * 3) | 0]; c.lineWidth = 0.6 + t * 1.4; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + lean * 0.4, y - l * 0.6, x + lean, y - l); c.stroke(); }
      for (let i = 0; i < 1400; i++) { const t = rnd() ** 0.85, y = gy + (g.H - gy) * t, x = rnd() * g.W; tuft(c, rnd, x, y, g.ch * (0.012 + t * 0.03)); } // tufts, larger as they near
    });
    for (let i = 0; i < 90; i++) { const t = rnd() ** 0.9, x = rnd() * g.W, y = gy + (g.H - gy) * t + 4, s = 1.6 + t * 4.2, col = ['#ffffff', '#ffe14d', '#ff9ac8'][(rnd() * 3) | 0]; c.fillStyle = 'rgba(20,70,30,0.35)'; c.beginPath(); c.ellipse(x + s * 0.5, y + s * 0.3, s * 1.1, s * 0.4, 0, 0, TAU); c.fill(); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; c.fillStyle = col; c.beginPath(); c.arc(x + Math.cos(a) * s * 0.7, y + Math.sin(a) * s * 0.7 - s, s * 0.55, 0, TAU); c.fill(); } c.fillStyle = '#ffb81c'; c.beginPath(); c.arc(x, y - s, s * 0.4, 0, TAU); c.fill(); }
    // soft pipe shadow on the grass (the pipe is drawn by marioWorld)
    const pw = g.ch * 0.2, px = g.cx - g.W * 0.33; c.fillStyle = rad(c, px + pw * 0.3, g.bot - g.ch * 0.01, 0, pw, ['rgba(10,50,20,0.6)', 'rgba(10,50,20,0)']); c.save(); c.translate(0, 0); c.beginPath(); c.ellipse(px + pw * 0.3, g.bot - g.ch * 0.01, pw * 1.0, pw * 0.16, 0, 0, TAU); c.fill(); c.restore();
    // out-of-focus foreground bokeh and a dark base so the caption reads
    for (let i = 0; i < 26; i++) { const x = rnd() * g.W, y = g.bot - rnd() * g.ch * 0.07, r = g.ch * (0.012 + rnd() * 0.03); c.fillStyle = rad(c, x, y, 0, r, [`rgba(255,250,200,${0.18 + rnd() * 0.18})`, 'rgba(255,250,200,0)']); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.2, 0, g.bot, ['rgba(8,40,24,0)', 'rgba(8,40,24,0.55)']); c.fillRect(0, g.bot - g.ch * 0.2, g.W, g.ch * 0.2 + 2);
    // shade under the monogram so the gold reads on the bright sky
    c.fillStyle = rad(c, g.cx, g.cy - g.ch * 0.02, 0, g.ch * 0.62, ['rgba(8,30,100,0.62)', [0.55, 'rgba(8,30,100,0.32)'], 'rgba(8,30,100,0)']); c.fillRect(0, 0, g.W, g.H);
    c.fillStyle = lin(c, 0, 0, 0, g.ch * 0.15, ['rgba(5,25,90,0.4)', 'rgba(5,25,90,0)']); c.fillRect(0, 0, g.W, g.ch * 0.15 + g.top);
  }
  def('mushroomKingdom', (A, o) => {
    const art = Art(A); let t = 0;
    const clouds = Array.from({ length: 5 }, (_, i) => ({ u: i / 5 + R(-0.05, 0.05), v: R(0.05, 0.22), s: R(0.8, 1.25), sp: R(0.004, 0.009), seed: 811 + i }));
    const motes = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), vx: R(0.004, 0.012), vy: R(-0.008, 0.004), ph: R(0, TAU), s: R(0.5, 1.5) }));
    return {
      update(dt) { t += dt; for (const cl of clouds) { cl.u += cl.sp * dt; if (cl.u > 1.2) cl.u = -0.2; } for (const m of motes) { m.x = (m.x + m.vx * dt + 1) % 1; m.y = (m.y + m.vy * dt + 1) % 1; m.ph += dt * 1.2; } },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, sx = g.W * MK_SUN[0], sy = g.top + g.ch * MK_SUN[1];
        c.globalAlpha = f; c.drawImage(art('world', g.W, g.H, cc => paintMushroomKingdom(cc, g), `${g.top | 0}`), 0, 0, g.W, g.H);
        for (const cl of clouds) { const cw = g.W * 0.2 * cl.s, chh = g.ch * 0.12 * cl.s, pw = cw * 1.5, ph = chh * 2.6; c.drawImage(art(`cu${cl.seed}`, pw, ph, (cc, w, h) => softCloud(cc, rng(cl.seed), w / 2, h * 0.7, cw * 0.9, chh * 0.85, 0.6)), cl.u * g.W - pw / 2, g.top + cl.v * g.ch - ph * 0.62, pw, ph); }
        // the sun: a hot core and a wide bloom
        c.globalCompositeOperation = 'lighter';
        glow(c, sx, sy, g.ch * 0.5, '#fff2c8', 0.22 * f); glow(c, sx, sy, g.ch * 0.09, '#ffffff', 0.55 * f);
        for (const m of motes) { const x = m.x * g.W, y = g.top + m.y * g.ch, near = clamp(1 - Math.hypot(x - sx, y - sy) / (g.W * 0.9), 0, 1), a = (0.25 + 0.75 * near) * (0.4 + 0.6 * Math.sin(m.ph) ** 2) * f; if (a > 0.05) glow(c, x, y, m.s * 3 * K, '#fff6d0', a * 0.55); }
        for (const [k, r, col, a] of [[0.5, 0.03, '#ffe8c0', 0.12], [0.9, 0.05, '#c0e0ff', 0.08], [1.35, 0.02, '#ffd0f0', 0.12], [1.7, 0.09, '#d0f0ff', 0.05]]) glow(c, sx + (g.cx - sx) * k * 1.4, sy + (g.cy - sy) * k * 1.4, g.ch * r, col, a * f); // lens ghosts
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      },
    };
  });

  /* ---------- the logo gimmick: a Super Star pickup drops out of the race and flies into the monogram. The letters
     flash rainbow ("star power"), sparkles pop off them, then they settle back to gold. Drawn in the .props SVG. ---------- */
  def('starPower', (A, o) => {
    const NS = 'http://www.w3.org/2000/svg', host = document.querySelector('.props'), logo = document.querySelector('.logo');
    const el = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent?.appendChild(e); return e; };
    const root = el('g', { class: 'fx-starpower', opacity: 0 }, host);
    root.innerHTML = `<defs><linearGradient id="sp-rb" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1225" y2="1089">${Array.from({ length: 8 }, (_, i) => `<stop offset="${(i / 7).toFixed(3)}" stop-color="#f00"/>`).join('')}</linearGradient>
      <filter id="sp-blur" filterUnits="userSpaceOnUse" x="-200" y="-200" width="1700" height="1500"><feGaussianBlur stdDeviation="14"/></filter></defs>`;
    const stops = [...root.querySelectorAll('stop')];
    const ds = ['mN', 'mTs', 'mTb'].map(id => document.getElementById(id).getAttribute('d'));
    const halo = el('g', { filter: 'url(#sp-blur)', opacity: 0 }, root); ds.forEach(d => el('path', { d, fill: 'none', stroke: 'url(#sp-rb)', 'stroke-width': 40 }, halo));
    const letters = el('g', { opacity: 0 }, root); ds.forEach(d => el('path', { d, fill: 'url(#sp-rb)' }, letters));
    const rim = el('g', { opacity: 0 }, root); ds.forEach(d => el('path', { d, fill: 'none', stroke: '#ffffff', 'stroke-width': 4, transform: 'translate(-3 -4)' }, rim));
    const measure = ds.map(d => el('path', { d, fill: 'none' }, root));
    const STAR = 'M0,-60 C4,-10 10,-4 60,0 C10,4 4,10 0,60 C-4,10 -10,4 -60,0 C-10,-4 -4,-10 0,-60Z';
    const sparks = Array.from({ length: 14 }, () => { const g = el('g', { opacity: 0 }, root); const p = el('path', { d: STAR, fill: '#fff' }, g); return { g, p, x: 0, y: 0, t0: 0, s: 1 }; });
    const art = Art(A), toScreen = ([x, y]) => { const r = logo.getBoundingClientRect(); return [r.left + (x + 30) / 1290 * r.width, r.top + (y + 30) / 1150 * r.height]; };
    const T_FLY = 1.0, T_ON = 1.15, T_HOLD = 3.4, T_END = 4.3;
    let t = 0, next = o.first ?? R(4.4, 5.2), cast = -1, lastBurst = 0, path = null;
    if (import.meta.env?.DEV) window.__star = () => { next = t; };
    return {
      update(dt) {
        t += dt;
        if (cast >= 0) { cast += dt; if (cast > T_END) { cast = -1; root.setAttribute('opacity', 0); next = t + R(8, 13); } }
        else if (!this.ending && this.fa > 0.95 && t >= next) {
          cast = 0; lastBurst = 0; const g = G(A), z = A.logo();
          path = { x0: g.W * (Math.random() < 0.5 ? 0.1 : 0.9), y0: g.top + g.ch * 0.86, cx: g.W * R(0.3, 0.7), cy: g.top + g.ch * 0.08, x1: z.x, y1: z.y };
          sparks.forEach(s => { const m = measure[(Math.random() * 3) | 0], L = m.getTotalLength(), pt = m.getPointAtLength(Math.random() * L); s.x = pt.x; s.y = pt.y; s.t0 = T_ON + Math.random() * (T_HOLD - T_ON); s.s = R(0.6, 1.2); s.p.setAttribute('fill', `hsl(${(Math.random() * 360) | 0},100%,75%)`); });
          cast = 0.0001;
        }
        if (cast < 0) return;
        if (cast > T_ON && cast < T_HOLD && cast - lastBurst > 0.1) { lastBurst = cast; const m = measure[(Math.random() * 3) | 0], pt = m.getPointAtLength(Math.random() * m.getTotalLength()), [x, y] = toScreen([pt.x, pt.y]); A.burst(x, y, { c: ['#ff5a5a', '#ffd23a', '#5aff8a', '#5ac8ff', '#c05aff', '#ffffff'], n: [3, 6], speed: [60, 240], g: 140, drag: 2, life: [0.4, 0.9], size: [2, 5] }); }
        if (cast >= T_FLY && cast - dt < T_FLY) { const z = A.logo(), g = G(A); A.gpu?.emit('glow', { x: z.x, y: z.y, life: 0.6, size: g.ch * 0.9, color: '#fff6c8', intensity: 1.8 }); A.burst(z.x, z.y, { c: ['#fff6c8', '#ffd23a', '#ffffff'], n: [22, 30], speed: [200, 560], g: 0, drag: 2.2, life: [0.5, 1.1], size: [3, 7] }); }
      },
      draw() {
        if (cast < 0) return;
        const ct = cast, f = this.fa;
        if (ct < T_FLY) { // the star arcs in, spinning, growing as it nears
          const c = pen(A), g = G(A), u = sm(0, 1, ct / T_FLY), p = path, x = (1 - u) * (1 - u) * p.x0 + 2 * (1 - u) * u * p.cx + u * u * p.x1, y = (1 - u) * (1 - u) * p.y0 + 2 * (1 - u) * u * p.cy + u * u * p.y1;
          const S = g.ch * (0.05 + 0.04 * u), B = S * 2.6, front = art('f', B, B, cc => paintStar(cc, B / 2, B / 2, S, true), 'sp'), back = art('b', B, B, cc => paintStar(cc, B / 2, B / 2, S, false), 'sp'), sx = Math.cos(ct * 10);
          c.globalCompositeOperation = 'lighter'; glow(c, x, y, S * 2.8, '#ffe27a', 0.6 * f * Math.min(1, ct * 3)); c.globalCompositeOperation = 'source-over';
          c.globalAlpha = f * Math.min(1, ct * 4); put(c, sx > 0 ? front : back, x, y, B, B, 0, Math.max(0.08, Math.abs(sx)), 1, 1); c.globalAlpha = 1;
          if (Math.random() < 0.6) A.burst(x, y, { c: ['#ffe27a', '#ffffff', '#ff9ad0', '#7ad8ff'], n: [1, 2], speed: [10, 60], g: 0, drag: 1, life: [0.3, 0.6], size: [2, 4] });
          root.setAttribute('opacity', 0); return;
        }
        root.setAttribute('opacity', f.toFixed(3));
        const on = sm(T_FLY, T_ON + 0.1, ct) * (1 - sm(T_HOLD, T_END, ct)), pulse = 0.88 + 0.12 * Math.sin(ct * 22);
        stops.forEach((s, i) => s.setAttribute('stop-color', `hsl(${((i * 48 - ct * 360) % 360 + 360) % 360},100%,${58 + 6 * Math.sin(ct * 18 + i)}%)`));
        letters.setAttribute('opacity', (on * pulse).toFixed(3)); halo.setAttribute('opacity', (on * 0.9).toFixed(3)); rim.setAttribute('opacity', (on * 0.7).toFixed(3));
        for (const s of sparks) { const u = (ct - s.t0) / 0.5, a = u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0; s.g.setAttribute('opacity', a.toFixed(3)); s.g.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${(u * 45).toFixed(1)}) scale(${(s.s * a).toFixed(3)})`); }
      },
      dispose() { root.remove(); },
    };
  });

  /* =================================================================
     Zootopia 2 — a city of climate districts at golden hour, seen across the bay from the train line
     ================================================================= */
  /* Snow district on the left (ice domes, frosted towers, alpenglow peaks), rainforest towers in mist and a hazy downtown in
     the middle (kept dim under the logo), the desert district's glass dome and gold stepped tower on the right, the low sun
     behind it. A bay mirrors the skyline; a viaduct runs along the foot. All painted once; per frame only clouds, mist,
     glitter on the water and the train move. */
  const ZC = { hz: 0.655, deck: 0.8, sun: [0.76, 0.5] };
  const HAZE = [255, 206, 172]; // the warm golden-hour air
  const hazeFill = (c, x0, y0, w, h, a0, a1) => { c.fillStyle = lin(c, 0, y0, 0, y0 + h, [`rgba(${HAZE},${a0})`, `rgba(${HAZE},${a1})`]); c.fillRect(x0, y0, w, h); };
  /* a building as a real block: a glass front reflecting the sky, a side face (lit warm when it faces the sun on the
     right), floor lines, lit offices, setbacks, rooftop plant, a red beacon on the tall ones */
  function zooBox(c, rnd, x, base, w, h, o = {}) {
    const g = o.g, side = x < g.W * ZC.sun[0] ? 1 : -1, dw = w * (o.depth ?? 0.32), lift = dw * 0.35, lit = side > 0;
    const tiers = h > g.ch * 0.18 && rnd() < 0.7 ? [[w, h * 0.72], [w * 0.72, h * 0.28]] : [[w, h]];
    let y0 = base;
    for (const [tw, th] of tiers) {
      const xl = x - tw / 2, xr = x + tw / 2, top = y0 - th;
      const front = c => c.rect(xl, top, tw, th);
      const sideP = c => { const sx = side > 0 ? xr : xl; c.moveTo(sx, top); c.lineTo(sx + side * dw * (tw / w), top - lift * (tw / w)); c.lineTo(sx + side * dw * (tw / w), y0 - lift * (tw / w)); c.lineTo(sx, y0); c.closePath(); };
      // side face
      fillP(c, sideP, lin(c, 0, top, 0, y0, lit ? ['#ffd6a8', '#e8a078', '#8a6070'] : ['#5a5a88', '#43456e', '#2c2c50']));
      within(c, sideP, c => { c.strokeStyle = lit ? 'rgba(120,60,40,0.25)' : 'rgba(10,10,30,0.3)'; c.lineWidth = 0.6; const fl = Math.max(3, Math.round(th / (g.ch * 0.012))); for (let r = 1; r < fl; r++) { const yy = top + r * th / fl; c.beginPath(); c.moveTo(Math.min(xl, xr) - dw, yy + (side > 0 ? 0 : 0)); c.lineTo(Math.max(xl, xr) + dw, yy - lift); c.stroke(); } });
      // glass front: the sky's gradient, darker low, streaked with reflections
      fillP(c, front, lin(c, 0, top, 0, y0, o.glass || ['#c8b8d8', '#8a8ab8', '#4a4a78', '#2a2a50']));
      within(c, front, c => {
        const fl = Math.max(3, Math.round(th / (g.ch * 0.0075))), cols = Math.max(3, Math.round(tw / (g.ch * 0.006)));
        for (let r = 0; r < fl; r++) for (let k = 0; k < cols; k++) { const v = rnd(); if (v > 0.9) { c.fillStyle = `rgba(255,${200 + rnd() * 40 | 0},${130 + rnd() * 40 | 0},${0.5 + rnd() * 0.4})`; c.fillRect(xl + k * tw / cols + 0.5, top + r * th / fl + 0.5, tw / cols - 1, th / fl - 1); } else if (v < 0.2) { c.fillStyle = 'rgba(20,20,50,0.1)'; c.fillRect(xl + k * tw / cols, top + r * th / fl, tw / cols, th / fl); } }
        c.strokeStyle = 'rgba(20,20,40,0.35)'; c.lineWidth = 0.5; for (let r = 1; r < fl; r++) { const yy = top + r * th / fl; c.beginPath(); c.moveTo(xl, yy); c.lineTo(xr, yy); c.stroke(); } for (let k = 1; k < cols; k++) { const xx = xl + k * tw / cols; c.globalAlpha = 0.5; c.beginPath(); c.moveTo(xx, top); c.lineTo(xx, y0); c.stroke(); c.globalAlpha = 1; }
        c.fillStyle = 'rgba(255,230,210,0.16)'; c.beginPath(); c.moveTo(xl + tw * 0.1, top); c.lineTo(xl + tw * 0.35, top); c.lineTo(xl - tw * 0.1, y0); c.lineTo(xl - tw * 0.35, y0); c.closePath(); c.fill(); // a diagonal sheen
        c.fillStyle = lin(c, 0, top, 0, top + th * 0.3, ['rgba(255,220,190,0.28)', 'rgba(255,220,190,0)']); c.fillRect(xl, top, tw, th * 0.3);
      });
      if (lit) { c.fillStyle = 'rgba(255,224,170,0.85)'; c.fillRect(xr - 0.6, top, 1.2, th); } // the sunlit corner
      // the roof slab
      c.fillStyle = lit ? '#e8c0a0' : '#7a7090'; c.beginPath(); c.moveTo(xl, top); c.lineTo(xr, top); c.lineTo(xr + side * dw * (tw / w) * (side > 0 ? 1 : 0), top - lift * (tw / w)); c.lineTo(xl + side * dw * (tw / w) * (side < 0 ? 1 : 0), top - lift * (tw / w)); c.closePath(); c.fill();
      y0 = top;
    }
    if (rnd() < 0.6) { const bw = w * 0.25; c.fillStyle = '#6a6080'; c.fillRect(x - bw / 2, y0 - bw * 0.4, bw, bw * 0.4); c.fillStyle = 'rgba(255,220,180,0.5)'; c.fillRect(x + bw / 2 - 1, y0 - bw * 0.4, 1, bw * 0.4); } // rooftop plant
    if (h > g.ch * 0.2) { c.strokeStyle = '#4a4060'; c.lineWidth = Math.max(0.6, w * 0.03); c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y0 - h * 0.12); c.stroke(); c.fillStyle = '#ff3a3a'; c.beginPath(); c.arc(x, y0 - h * 0.12, Math.max(1, w * 0.04), 0, TAU); c.fill(); }
  }
  function zooDome(c, x, base, rx, ry, glass, rib, glow0) { // a glass dome: facets, ribs, the sky in its glass, a hot rim where the sun strikes
    const P = c => { c.moveTo(x - rx, base); c.ellipse(x, base, rx, ry, 0, Math.PI, 0); c.closePath(); };
    fillP(c, P, lin(c, x - rx, base - ry, x + rx, base, glass));
    within(c, P, c => {
      c.fillStyle = lin(c, 0, base - ry, 0, base, ['rgba(255,240,230,0.35)', 'rgba(255,240,230,0)', 'rgba(40,30,60,0.25)']); c.fillRect(x - rx, base - ry, rx * 2, ry);
      for (let k = 0; k < 40; k++) { const a = Math.PI + (k + 0.5) / 40 * Math.PI, rr = 0.2 + ((k * 7) % 5) / 6; c.fillStyle = k % 3 ? 'rgba(255,255,255,0.06)' : 'rgba(30,20,50,0.08)'; c.beginPath(); c.moveTo(x, base); c.lineTo(x + Math.cos(a) * rx, base + Math.sin(a) * ry); c.lineTo(x + Math.cos(a + 0.08) * rx, base + Math.sin(a + 0.08) * ry); c.closePath(); c.fill(); } // facet tones
      c.strokeStyle = rib; c.lineWidth = Math.max(0.6, rx * 0.007);
      for (let k = 1; k < 16; k++) { const a = Math.PI + k / 16 * Math.PI; c.beginPath(); c.moveTo(x, base - ry); c.quadraticCurveTo(x + Math.cos(a) * rx * 0.72, base - ry * 0.78, x + Math.cos(a) * rx, base); c.stroke(); }
      for (let k = 1; k < 8; k++) { c.beginPath(); c.ellipse(x, base, rx * Math.sqrt(1 - (k / 8) ** 2), ry * (1 - k / 8) + ry * 0.01, 0, Math.PI, 0); c.stroke(); }
      c.fillStyle = rad(c, x + rx * 0.5, base - ry * 0.55, 0, rx * 0.7, [glow0, 'rgba(255,255,255,0)']); c.fillRect(x - rx, base - ry, rx * 2, ry);
      spec(c, x - rx * 0.35, base - ry * 0.72, rx * 0.18, ry * 0.05, -0.5, 0.5);
    });
    c.strokeStyle = 'rgba(255,240,210,0.8)'; c.lineWidth = Math.max(0.8, rx * 0.012); c.beginPath(); c.ellipse(x, base, rx, ry, 0, Math.PI * 1.55, Math.PI * 1.99); c.stroke();
  }
  function zooRidge(rnd, x0, x1, base, peak, n) { // a jagged ridge line by midpoint displacement
    let pts = [[x0, base], [ (x0 + x1) / 2, peak], [x1, base]];
    let amp = (base - peak) * 0.35;
    for (let it = 0; it < n; it++) { const np = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; np.push([(ax + bx) / 2 + (rnd() - 0.5) * amp * 0.3, (ay + by) / 2 + (rnd() - 0.5) * amp]); np.push(pts[i]); } pts = np; amp *= 0.55; }
    return pts;
  }
  function paintZooMountains(c, g, rnd, hz) {
    const Y = v => g.top + v * g.ch;
    for (const [x0, x1, pk, a] of [[-0.12, 0.2, 0.27, 0.42], [0.06, 0.4, 0.35, 0.34], [-0.06, 0.12, 0.38, 0.22]]) {
      const pts = zooRidge(rnd, g.W * x0, g.W * x1, hz, Y(pk), 6), P = c => { path(c, pts); c.closePath(); };
      fillP(c, P, lin(c, 0, Y(pk), 0, hz, ['#9a94c4', '#7a78aa', '#a890a8']));
      within(c, P, c => {
        for (let i = 2; i < pts.length - 2; i++) { const [px, py] = pts[i]; if (py < pts[i - 1][1] && py < pts[i + 1][1] && py < pts[i - 2][1] && py < pts[i + 2][1]) { const L = (hz - py) * 0.9; c.fillStyle = lin(c, px - L * 0.05, 0, px + L * 0.6, 0, ['rgba(255,196,170,0)', 'rgba(255,196,170,0.55)', 'rgba(255,196,170,0)']); c.beginPath(); c.moveTo(px, py); c.lineTo(px + L * 0.75, hz); c.lineTo(px - L * 0.05, hz); c.closePath(); c.fill(); c.fillStyle = lin(c, px - L * 0.6, 0, px, 0, ['rgba(70,70,130,0)', 'rgba(70,70,130,0.28)']); c.beginPath(); c.moveTo(px, py); c.lineTo(px - L * 0.05, hz); c.lineTo(px - L * 0.7, hz); c.closePath(); c.fill(); } } // sunward faces in alpenglow, lee faces in cool shade
        const snow = Y(pk) + (hz - Y(pk)) * 0.26; c.fillStyle = lin(c, 0, Y(pk), 0, snow, ['rgba(255,248,250,0.85)', 'rgba(255,236,240,0.55)']); c.beginPath(); path(c, pts); for (let k = pts.length - 1; k >= 0; k--) { const [px] = pts[k]; c.lineTo(px, snow + Math.sin(px * 0.035) * g.ch * 0.02 + Math.sin(px * 0.11) * g.ch * 0.006); } c.closePath(); c.globalCompositeOperation = 'source-atop'; c.fill(); // snow above a softly wavering snowline
        c.globalCompositeOperation = 'source-atop'; for (let i = 2; i < pts.length - 2; i += 2) { const [px, py] = pts[i]; c.strokeStyle = 'rgba(80,80,130,0.3)'; c.lineWidth = 1; c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px - g.ch * 0.01, (py + hz) / 2, px - g.ch * 0.006, hz); c.stroke(); } // gullies
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = `rgba(${HAZE},${a})`; c.globalCompositeOperation = 'source-atop'; c.fillRect(g.W * x0, Y(pk) - 10, g.W * (x1 - x0), hz); c.globalCompositeOperation = 'source-over'; // distance haze
      });
    }
  }
  function paintZooRainTower(c, rnd, x, base, h, s) { // a living tower: trunk, tiers of leaves, hanging vines
    const T = base - h, w = s * 0.5;
    fillP(c, c => c.rect(x - w / 2, T, w, h), lin(c, x - w / 2, 0, x + w / 2, 0, ['#2a3a32', '#4a6050', '#a89878']));
    within(c, c => c.rect(x - w / 2, T, w, h), c => grain(c, rnd, x - w / 2, T, w, h, 12, 'rgba(255,240,200,0.12)', 0.6, 0.01, Math.PI / 2));
    for (let k = 0; k < 4; k++) { const cy = T + k * h * 0.24, cr = s * (2.0 - k * 0.25); foliage(c, rnd, x, cy, cr, cr * 0.42, Math.round(28 + cr * 0.4)); for (let v = 0; v < 6; v++) { const vx = x + (rnd() - 0.5) * cr * 1.6, vl = s * (0.5 + rnd() * 1.4); c.strokeStyle = 'rgba(40,90,40,0.6)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(vx, cy + cr * 0.25); c.quadraticCurveTo(vx + (rnd() - 0.5) * 3, cy + cr * 0.25 + vl * 0.5, vx + (rnd() - 0.5) * 4, cy + cr * 0.25 + vl); c.stroke(); } }
  }
  function paintZooSkyline(c, g) { // everything above the waterline, on its own layer (the bay mirrors it)
    const rnd = rng(2025), Y = v => g.top + v * g.ch, hz = Y(ZC.hz), u = g.ch / 100, box = (x, h, w, o = {}) => zooBox(c, rnd, x, hz, w, h, { g, ...o });
    // FAR: snowy ranges on the left, glowing dunes on the right, a ghost of downtown in between
    paintZooMountains(c, g, rnd, hz);
    c.fillStyle = lin(c, 0, Y(0.55), 0, hz, ['#ffd09a', '#f0a070']); c.beginPath(); c.moveTo(g.W * 0.56, hz); for (let k = 0; k <= 24; k++) { const xx = g.W * (0.56 + k * 0.019); c.lineTo(xx, Y(0.58 + Math.sin(k * 0.9) * 0.012 + Math.sin(k * 2.3) * 0.006)); } c.lineTo(g.W, hz); c.closePath(); c.fill();
    for (let i = 0; i < 22; i++) box(g.W * (0.36 + rnd() * 0.3), g.ch * (0.1 + rnd() * 0.16), u * (2.5 + rnd() * 3), { depth: 0.25, glass: ['#c8b0c8', '#b098b8'] });
    hazeFill(c, 0, Y(0.2), g.W, hz - Y(0.2), 0, 0.55);
    // MID: downtown proper, rainforest towers, the domes
    for (let i = 0; i < 16; i++) { const x = g.W * (0.38 + rnd() * 0.26), h = g.ch * (0.07 + rnd() * 0.12) * (1 - Math.abs(x / g.W - 0.5) * 1.2); box(x, h, u * (3.5 + rnd() * 3)); }
    for (let i = 0; i < 6; i++) paintZooRainTower(c, rnd, g.W * (0.255 + i * 0.024 + rnd() * 0.008), hz, g.ch * (0.2 + rnd() * 0.1), u * (2.4 + rnd() * 0.8));
    c.fillStyle = lin(c, 0, Y(0.42), 0, hz, ['rgba(240,240,235,0)', 'rgba(240,240,235,0.5)', 'rgba(240,240,235,0.2)']); c.fillRect(g.W * 0.22, Y(0.42), g.W * 0.2, hz - Y(0.42)); // rainforest mist
    zooDome(c, g.W * 0.205, hz, g.W * 0.05, g.ch * 0.09, ['#f4fbff', '#c8e2f8', '#8ab0da', '#5a80b8'], 'rgba(255,255,255,0.35)', 'rgba(255,220,200,0.4)');
    zooDome(c, g.W * 0.86, hz, g.W * 0.12, g.ch * 0.2, ['#fff2d0', '#f8c478', '#cc7e3c', '#8a4a2a'], 'rgba(255,232,190,0.42)', 'rgba(255,250,225,0.65)');
    hazeFill(c, 0, Y(0.35), g.W, hz - Y(0.35), 0.02, 0.32);
    // NEAR: the snow district's frosted towers and big ice dome, the desert's gold stepped tower and palms
    zooDome(c, g.W * 0.08, hz, g.W * 0.09, g.ch * 0.16, ['#f8fcff', '#cfe6fa', '#8ab0da', '#4a70a8'], 'rgba(255,255,255,0.4)', 'rgba(255,220,200,0.45)');
    for (const [px, ph, pw] of [[0.02, 0.2, 2.8], [0.135, 0.3, 3.4], [0.165, 0.22, 2.6], [0.235, 0.17, 2.8], [0.29, 0.13, 3.2]]) {
      box(g.W * px, g.ch * ph, u * pw, { depth: 0.4, glass: ['#e8f2ff', '#a8c4e8', '#6a86c0', '#3a4a80'] });
      const x = g.W * px, w = u * pw, T = hz - g.ch * ph; c.fillStyle = lin(c, 0, T - w * 1.4, 0, T, ['#ffffff', '#cfe0f6']); c.beginPath(); c.moveTo(x - w / 2, T); c.lineTo(x + w * 0.05, T - w * 1.5); c.lineTo(x + w / 2 + w * 0.15, T - w * 0.06); c.closePath(); c.fill(); c.fillStyle = 'rgba(255,200,180,0.55)'; c.beginPath(); c.moveTo(x + w * 0.05, T - w * 1.5); c.lineTo(x + w / 2 + w * 0.15, T - w * 0.06); c.lineTo(x + w * 0.1, T); c.closePath(); c.fill(); // ice spire, lit pink on its sun side
    }
    for (let i = 0; i < 220; i++) { const x = rnd() * g.W * 0.32, y = Y(0.45) + rnd() * (hz - Y(0.45)); c.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.5})`; c.fillRect(x, y, 1, 1); } // frost glints
    const zx = g.W * 0.7;
    for (let k = 0; k < 7; k++) { const w = u * (13 - k * 1.6), h = g.ch * 0.04, y0 = hz - (k + 1) * h, P = c => c.rect(zx - w / 2, y0, w, h);
      fillP(c, P, lin(c, zx - w / 2, 0, zx + w / 2, 0, ['#7a4a2a', '#c88a4a', '#f4c070', '#fff0c0']));
      within(c, P, c => { for (let q = 0; q < w / (u * 1.1); q++) { const v = rnd(); c.fillStyle = v > 0.55 ? 'rgba(255,226,150,0.9)' : 'rgba(70,35,15,0.4)'; c.fillRect(zx - w / 2 + u * 0.35 + q * u * 1.1, y0 + h * 0.3, u * 0.45, h * 0.42); } c.fillStyle = lin(c, 0, y0, 0, y0 + h, ['rgba(255,240,200,0.4)', 'rgba(60,30,10,0.25)']); c.fillRect(zx - w / 2, y0, w, h); });
      c.fillStyle = 'rgba(255,245,210,0.85)'; c.fillRect(zx - w / 2 - u * 0.3, y0 - u * 0.2, w + u * 0.6, u * 0.35); } // terraces with a lit lip
    c.fillStyle = lin(c, zx - u * 1.3, 0, zx + u * 1.3, 0, ['#a86a2a', '#ffe8a0', '#fff8e0']); c.beginPath(); c.moveTo(zx - u * 1.3, hz - g.ch * 0.28); c.lineTo(zx, hz - g.ch * 0.37); c.lineTo(zx + u * 1.3, hz - g.ch * 0.28); c.closePath(); c.fill();
    for (let i = 0; i < 12; i++) { const px = g.W * (0.6 + rnd() * 0.38), ph = g.ch * (0.07 + rnd() * 0.06), lean = (rnd() - 0.5) * u * 2.4, tx = px + lean * 1.5, ty = hz - ph;
      c.strokeStyle = lin(c, px - u, 0, px + u, 0, ['#3a2418', '#7a5038']); c.lineWidth = u * 0.45; c.beginPath(); c.moveTo(px, hz); c.quadraticCurveTo(px + lean, hz - ph * 0.5, tx, ty); c.stroke();
      for (let k = 0; k < 9; k++) { const a = Math.PI * (0.95 + k / 8 * 1.1), L = u * (3.2 + rnd() * 1.2); c.strokeStyle = k < 4 ? '#3a6030' : '#1e3a1e'; c.lineWidth = u * 0.3; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + Math.cos(a) * L * 0.6, ty + Math.sin(a) * L * 0.6 - u * 0.8, tx + Math.cos(a) * L, ty + Math.sin(a) * L * 0.5 + u * 1.2); c.stroke(); } } // palms, backlit
    hazeFill(c, 0, Y(0.5), g.W, hz - Y(0.5), 0, 0.12);
    // the promenade along the shore, its lamps just lit
    c.fillStyle = lin(c, 0, hz - u * 1, 0, hz, ['#f0d8c0', '#6a5a70']); c.fillRect(0, hz - u * 1, g.W, u * 1);
    for (let i = 0; i < 60; i++) { const x = (i + 0.5) / 60 * g.W; c.fillStyle = '#4a4058'; c.fillRect(x - 0.4, hz - u * 2.4, 0.8, u * 1.4); c.fillStyle = 'rgba(255,214,150,0.95)'; c.beginPath(); c.arc(x, hz - u * 2.5, u * 0.22, 0, TAU); c.fill(); }
  }
  /* golden-hour cloud bank: long, flattened, lit from below on the side toward the sun */
  function zooCloud(c, rnd, x, y, w, h, sunLeft) {
    const W = c.canvas.width, H = c.canvas.height, d = dpr(c), o = document.createElement('canvas'); o.width = W; o.height = H; const oc = o.getContext('2d'); oc.setTransform(c.getTransform());
    for (let i = 0; i < 70; i++) { const u0 = rnd(), bx = x + (u0 - 0.5) * w, by = y - Math.sin(u0 * Math.PI) * h * 0.3 + (rnd() - 0.5) * h * 0.3, r = h * (0.45 + rnd() * 0.4) * (0.45 + Math.sin(u0 * Math.PI) * 0.6);
      const warm = clamp(0.5 + (sunLeft ? -1 : 1) * (u0 - 0.5) * 0.8, 0, 1);
      oc.fillStyle = rad(oc, bx, by + r * 0.3, 0, r * 1.2, [`rgba(255,${190 + warm * 40 | 0},${150 + warm * 30 | 0},0.9)`, `rgba(${180 + warm * 40 | 0},${150 + warm * 30 | 0},${180 - warm * 20 | 0},0.75)`, 'rgba(160,140,180,0)']); oc.beginPath(); oc.ellipse(bx, by, r * 2.8, r * 0.9, 0, 0, TAU); oc.fill(); }
    oc.globalCompositeOperation = 'source-atop'; oc.fillStyle = lin(oc, 0, y - h * 0.5, 0, y + h * 0.3, ['rgba(150,140,190,0.45)', 'rgba(150,140,190,0)', 'rgba(255,200,150,0.5)']); oc.fillRect(x - w, y - h, w * 2, h * 2); // cool tops, sun-warmed bellies
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.filter = `blur(${h * 0.24 * d}px)`; c.drawImage(o, 0, 0); c.restore();
  }
  function paintZooCity(c, g) {
    const Y = v => g.top + v * g.ch, hz = Y(ZC.hz), deck = Y(ZC.deck), u = g.ch / 100, sx = g.W * ZC.sun[0], sy = Y(ZC.sun[1]), rnd = rng(31);
    c.fillStyle = lin(c, 0, 0, 0, hz, ['#1e3a7a', [0.3, '#4a64a8'], [0.58, '#c49ab0'], [0.82, '#ffbe8a'], '#ffe0a0']); c.fillRect(0, 0, g.W, hz + 2);
    c.fillStyle = rad(c, sx, sy, 0, g.W * 0.65, ['rgba(255,244,210,0.8)', [0.08, 'rgba(255,220,160,0.45)'], [0.35, 'rgba(255,180,130,0.14)'], 'rgba(255,180,130,0)']); c.fillRect(0, 0, g.W, hz + 2);
    for (const [cx0, cy0, cw, chh] of [[0.12, 0.3, 0.34, 0.05], [0.5, 0.2, 0.3, 0.035], [0.9, 0.34, 0.3, 0.05], [0.66, 0.42, 0.22, 0.03]]) zooCloud(c, rnd, g.W * cx0, Y(cy0), g.W * cw, g.ch * chh, cx0 > ZC.sun[0]); // static cloud banks low in the sky
    const sky = offscreen(c.canvas.width, c.canvas.height, oc => { oc.setTransform(c.getTransform()); oc.__d = c.__d; paintZooSkyline(oc, g); });
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(sky, 0, 0); c.restore();
    // the bay: deep blue in front, brighter toward the horizon (fresnel), the skyline mirrored in soft ripples
    c.fillStyle = lin(c, 0, hz, 0, g.H, ['#d8a890', '#7a6a98', '#2a3266', '#141a3a']); c.fillRect(0, hz, g.W, g.H - hz);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); const d = c.__d || 1, H0 = hz * d;
    c.filter = `blur(${1.2 * d}px)`;
    for (let yy = 0; yy < (g.H - hz) * d; yy += 2 * d) { const k = yy / ((g.H - hz) * d), off = (Math.sin(yy * 0.13) * 0.6 + Math.sin(yy * 0.041) * 0.4) * 1.6 * d * (1 + k * 3); c.globalAlpha = 0.55 * (1 - k * 0.6); c.drawImage(sky, 0, H0 - yy - 2 * d, sky.width, 2 * d, off, H0 + yy, sky.width, 2 * d); }
    c.filter = 'none'; c.globalAlpha = 1; c.restore();
    c.fillStyle = lin(c, 0, hz, 0, g.H, ['rgba(255,210,170,0.12)', 'rgba(30,40,90,0.3)', 'rgba(10,14,40,0.5)']); c.fillRect(0, hz, g.W, g.H - hz);
    c.fillStyle = 'rgba(255,240,220,0.5)'; c.fillRect(0, hz, g.W, 1); // the waterline
    for (let i = 0; i < 900; i++) { const t = rnd(), y = hz + (g.H - hz) * t * t, x = rnd() * g.W, l = u * (0.4 + t * 5); c.strokeStyle = rnd() < 0.5 ? `rgba(255,228,200,${0.06 + rnd() * 0.12})` : `rgba(10,14,40,${0.08 + rnd() * 0.12})`; c.lineWidth = 0.6 + t; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y); c.stroke(); } // ripples, light and dark
    for (let i = 0; i < 260; i++) { const t = rnd(), y = hz + (deck - hz) * t, spread = g.W * (0.01 + t * 0.07), x = sx + (rnd() - 0.5) * 2 * spread * (0.3 + rnd()), l = u * (0.6 + t * 2.4); c.strokeStyle = `rgba(255,236,190,${0.25 + rnd() * 0.5})`; c.lineWidth = 0.8 + t; c.beginPath(); c.moveTo(x - l / 2, y); c.lineTo(x + l / 2, y); c.stroke(); } // the sun's broken path on the water
    // the viaduct: a concrete box girder on round piers, its fascia warm in the sun, lamps along the rail
    const dh = u * 3.4;
    for (let k = 0; k <= 10; k++) { const px = g.W * (k / 10), pw = u * 2.4, P = c => c.rect(px - pw / 2, deck + dh, pw, g.H - deck - dh);
      fillP(c, P, lin(c, px - pw / 2, 0, px + pw / 2, 0, ['#3a3a58', '#6a6080', '#b8a0a0', '#5a5070']));
      c.fillStyle = lin(c, 0, deck + dh, 0, g.H, ['rgba(10,10,30,0.4)', 'rgba(10,10,30,0)', 'rgba(10,10,30,0.4)']); c.fillRect(px - pw / 2, deck + dh, pw, g.H - deck - dh);
      c.fillStyle = 'rgba(255,230,200,0.25)'; c.fillRect(px - pw / 2, g.top + g.ch * 0.93, pw, 1); } // waterline on each pier
    c.fillStyle = lin(c, 0, deck + dh, 0, deck + dh + u * 3, ['rgba(10,10,30,0.55)', 'rgba(10,10,30,0)']); c.fillRect(0, deck + dh, g.W, u * 3); // shadow under the deck
    const fascia = c => c.rect(0, deck, g.W, dh);
    fillP(c, fascia, lin(c, 0, deck, 0, deck + dh, ['#fff0dc', '#e0c4b0', '#9a8898', '#5a5070']));
    within(c, fascia, c => { c.strokeStyle = 'rgba(60,40,60,0.3)'; c.lineWidth = 0.8; for (let k = 0; k < 30; k++) { const x = g.W * k / 30; c.beginPath(); c.moveTo(x, deck); c.lineTo(x, deck + dh); c.stroke(); } speckle(c, rnd, 0, deck, g.W, dh, 900, ['rgba(80,60,70,0.12)', 'rgba(255,255,255,0.1)'], 0.3, 1); c.fillStyle = lin(c, 0, 0, g.W, 0, ['rgba(120,120,190,0.15)', 'rgba(255,200,150,0)', 'rgba(255,200,150,0.25)']); c.fillRect(0, deck, g.W, dh); });
    c.fillStyle = '#d8c0b0'; c.fillRect(0, deck - u * 0.45, g.W, u * 0.45); c.fillStyle = 'rgba(255,245,225,0.9)'; c.fillRect(0, deck - u * 0.45, g.W, Math.max(1, u * 0.12)); // the top edge, in sun
    c.fillStyle = '#5a5070'; for (let k = 0; k < 48; k++) c.fillRect(g.W * k / 47 - 0.5, deck - u * 1.9, 1, u * 1.5); c.fillRect(0, deck - u * 1.95, g.W, Math.max(1, u * 0.18)); // railing
    for (let k = 0; k < 8; k++) { const lx = g.W * (k + 0.5) / 8; c.fillStyle = '#3a3450'; c.fillRect(lx - 0.6, deck - u * 6, 1.2, u * 5.6); c.fillRect(lx - u * 0.6, deck - u * 6, u * 1.2, 1); c.fillStyle = '#fff0c8'; c.beginPath(); c.arc(lx + u * 0.5, deck - u * 5.8, u * 0.28, 0, TAU); c.fill(); } // lamp posts (their glow is drawn per frame)
    // shade so the caption and the logo read
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.22, 0, g.bot, ['rgba(10,12,40,0)', 'rgba(10,12,40,0.6)']); c.fillRect(0, g.bot - g.ch * 0.22, g.W, g.ch * 0.22 + 2);
    c.fillStyle = rad(c, g.cx, g.cy - g.ch * 0.02, 0, g.ch * 0.6, ['rgba(20,24,70,0.55)', [0.55, 'rgba(20,24,70,0.28)'], 'rgba(20,24,70,0)']); c.fillRect(0, 0, g.W, g.H);
  }
  function paintZooTrain(c, w, h) { // three sleek cars: pearl-white bodies with the sky in their flanks, a teal band, warm-lit windows, a glass nose
    const car = w / 3.08;
    for (let k = 0; k < 3; k++) {
      const x0 = k * car * 1.03, nose = k === 2, tail = k === 0;
      const P = c => { c.moveTo(x0 + (tail ? h * 0.3 : 0), h * 0.14); c.lineTo(x0 + car - (nose ? h * 1.1 : 0), h * 0.14); if (nose) c.bezierCurveTo(x0 + car - h * 0.2, h * 0.16, x0 + car, h * 0.45, x0 + car, h * 0.82); else c.lineTo(x0 + car, h * 0.82); c.lineTo(x0, h * 0.82); if (tail) c.quadraticCurveTo(x0, h * 0.18, x0 + h * 0.3, h * 0.14); c.closePath(); };
      drop(c, P, 'rgba(0,0,20,0.4)', h * 0.12, 0, h * 0.06);
      fillP(c, P, lin(c, 0, h * 0.14, 0, h * 0.82, ['#fff4e8', '#f4ecec', '#c8b8c8', '#8a7a98', '#4a4060']));
      within(c, P, c => {
        c.fillStyle = lin(c, 0, h * 0.14, 0, h * 0.3, ['rgba(255,214,170,0.7)', 'rgba(255,214,170,0)']); c.fillRect(x0, h * 0.14, car, h * 0.16); // sunset on the roof
        const wy = h * 0.3, wh = h * 0.24; c.fillStyle = lin(c, 0, wy, 0, wy + wh, ['#1a2a3a', '#0a1420']); c.fillRect(x0, wy, car, wh);
        for (let q = 0; q < 9; q++) { const wx = x0 + car * (0.04 + q * 0.105); c.fillStyle = lin(c, 0, wy, 0, wy + wh, ['rgba(255,236,190,0.95)', 'rgba(255,190,120,0.8)']); c.fillRect(wx, wy + wh * 0.12, car * 0.075, wh * 0.76); }
        c.fillStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.moveTo(x0, wy); c.lineTo(x0 + car, wy); c.lineTo(x0 + car, wy + wh * 0.3); c.lineTo(x0, wy + wh * 0.3); c.fill(); // glass reflection
        c.fillStyle = lin(c, 0, h * 0.58, 0, h * 0.66, ['#22c0b4', '#0a6a70']); c.fillRect(x0, h * 0.6, car, h * 0.07);
        c.fillStyle = 'rgba(255,255,255,0.75)'; c.fillRect(x0, h * 0.56, car, Math.max(0.6, h * 0.02)); // a crisp highlight along the flank
        c.fillStyle = lin(c, 0, h * 0.68, 0, h * 0.82, ['rgba(40,30,60,0)', 'rgba(40,30,60,0.45)']); c.fillRect(x0, h * 0.68, car, h * 0.14);
        if (nose) { const nx = x0 + car - h * 1.05; c.fillStyle = lin(c, nx, h * 0.2, x0 + car, h * 0.5, ['#0a1420', '#2a4a6a', '#a8c8e8']); c.beginPath(); c.moveTo(nx, h * 0.3); c.bezierCurveTo(x0 + car - h * 0.3, h * 0.24, x0 + car - h * 0.06, h * 0.38, x0 + car - h * 0.04, h * 0.52); c.lineTo(nx, h * 0.54); c.closePath(); c.fill(); spec(c, nx + h * 0.55, h * 0.33, h * 0.25, h * 0.04, 0.3, 0.7); }
      });
      c.fillStyle = '#1a1626'; c.fillRect(x0 + car * 0.08, h * 0.82, car * 0.84, h * 0.1); // bogies
    }
  }
  /* the couple, sitting on the train roof facing the sunset: backlit silhouettes rimmed in gold. He wears an orange
     fox-ear beanie, she a white bunny-ear headband. x = his hip, y = the roof. */
  function paintZooCouple(c, x, y, s) {
    const rim = (P, a = 0.95) => inner(c, P, `rgba(255,212,140,${a})`, s * 0.035, -s * 0.045, s * 0.01);
    const seated = (hx, k, lean) => c => { const S = s * k; c.moveTo(hx - 0.12 * S, y); c.quadraticCurveTo(hx - 0.17 * S, y - 0.35 * S, hx - 0.1 * S + lean, y - 0.6 * S); c.lineTo(hx + 0.07 * S + lean, y - 0.62 * S); c.quadraticCurveTo(hx + 0.13 * S, y - 0.44 * S, hx + 0.1 * S, y - 0.22 * S); c.lineTo(hx + 0.36 * S, y - 0.25 * S); c.quadraticCurveTo(hx + 0.43 * S, y - 0.21 * S, hx + 0.42 * S, y - 0.13 * S); c.lineTo(hx + 0.45 * S, y - 0.03 * S); c.lineTo(hx + 0.55 * S, y - 0.02 * S); c.lineTo(hx + 0.55 * S, y); c.closePath(); };
    const head = (hx, hy, r) => c => { c.moveTo(hx + r, hy); c.arc(hx, hy, r, 0, TAU); c.rect(hx - r * 0.35, hy + r * 0.6, r * 0.7, r * 0.8); };
    const bx = x + s * 0.2, bk = 0.9, bS = s * bk;
    // him: dark suit, his head bent toward hers
    const gHead = [x + s * 0.02, y - s * 0.76, s * 0.12];
    const gBody = seated(x, 1, 0), gH = head(...gHead);
    fillP(c, gBody, lin(c, x - s * 0.2, 0, x + s * 0.5, 0, ['#14101e', '#2a2236', '#3a2c3a'])); rim(gBody);
    fillP(c, gH, '#241c2a'); rim(gH);
    // the fox-ear beanie: a knit orange cap, two pointed ears with cream insides and dark tips
    const [hx, hy, hr] = gHead;
    const cap = c => { c.moveTo(hx - hr * 1.05, hy + hr * 0.05); c.arc(hx, hy, hr * 1.06, Math.PI * 1.02, Math.PI * 1.98); c.lineTo(hx + hr * 1.05, hy + hr * 0.15); c.quadraticCurveTo(hx, hy + hr * 0.3, hx - hr * 1.05, hy + hr * 0.05); c.closePath(); };
    const ear = (ex, tilt, back) => c => { c.moveTo(ex - hr * 0.42, hy - hr * 0.75); c.lineTo(ex + Math.sin(tilt) * hr * 1.0, hy - hr * 0.75 - Math.cos(tilt) * hr * 1.0); c.lineTo(ex + hr * 0.42, hy - hr * 0.8); c.closePath(); };
    for (const [ex, tilt, back] of [[hx - hr * 0.45, -0.35, 1], [hx + hr * 0.35, 0.15, 0]]) {
      const E = ear(ex, tilt); fillP(c, E, lin(c, ex - hr, 0, ex + hr, 0, back ? ['#8a3a10', '#c05a1a'] : ['#d86a20', '#ff9a40', '#ffc070'])); rim(E, 0.7);
      c.fillStyle = back ? '#a08070' : '#ffe8c8'; c.beginPath(); c.moveTo(ex - hr * 0.2, hy - hr * 0.8); c.lineTo(ex + Math.sin(tilt) * hr * 0.7, hy - hr * 0.8 - Math.cos(tilt) * hr * 0.65); c.lineTo(ex + hr * 0.2, hy - hr * 0.82); c.closePath(); c.fill();
      c.fillStyle = '#2a1408'; c.beginPath(); c.moveTo(ex + Math.sin(tilt) * hr * 0.72 - hr * 0.13, hy - hr * 0.75 - Math.cos(tilt) * hr * 0.72); c.lineTo(ex + Math.sin(tilt) * hr * 1.0, hy - hr * 0.75 - Math.cos(tilt) * hr * 1.0); c.lineTo(ex + Math.sin(tilt) * hr * 0.72 + hr * 0.15, hy - hr * 0.78 - Math.cos(tilt) * hr * 0.72); c.closePath(); c.fill(); // dark tips
    }
    fillP(c, cap, lin(c, hx - hr, hy - hr, hx + hr, hy, ['#b8501a', '#f08a30', '#ffb860'])); within(c, cap, c => { c.strokeStyle = 'rgba(120,40,10,0.35)'; c.lineWidth = Math.max(0.4, hr * 0.06); for (let k = -4; k <= 4; k++) { c.beginPath(); c.moveTo(hx + k * hr * 0.22, hy - hr * 1.1); c.lineTo(hx + k * hr * 0.24, hy + hr * 0.3); c.stroke(); } }); rim(cap, 0.8);
    c.fillStyle = '#c86a24'; c.beginPath(); c.moveTo(hx - hr * 1.06, hy + hr * 0.02); c.quadraticCurveTo(hx, hy + hr * 0.3, hx + hr * 1.06, hy + hr * 0.12); c.lineTo(hx + hr * 1.06, hy + hr * 0.32); c.quadraticCurveTo(hx, hy + hr * 0.5, hx - hr * 1.06, hy + hr * 0.24); c.closePath(); c.fill(); // ribbed brim
    const bHead = [bx + bS * 0.0, y - bS * 0.72, bS * 0.115];
    // her: a sunlit ivory gown spilling over the roof, her head resting on his shoulder
    const bBody = seated(bx, bk, -bS * 0.04), bH = head(bHead[0], bHead[1], bHead[2]);
    const skirt = c => { c.moveTo(bx - bS * 0.15, y - bS * 0.32); c.quadraticCurveTo(bx + bS * 0.15, y - bS * 0.34, bx + bS * 0.42, y - bS * 0.22); c.quadraticCurveTo(bx + bS * 0.62, y - bS * 0.1, bx + bS * 0.72, y); c.lineTo(bx - bS * 0.2, y); c.closePath(); };
    fillP(c, bBody, lin(c, bx - bS * 0.2, 0, bx + bS * 0.4, 0, ['#8a7078', '#d8c0b8', '#fff0e0'])); rim(bBody);
    fillP(c, skirt, lin(c, bx - bS * 0.2, 0, bx + bS * 0.7, 0, ['#a08888', '#f0dcd0', '#fff4e4'])); within(c, skirt, c => { c.strokeStyle = 'rgba(140,100,100,0.3)'; c.lineWidth = 0.6; for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(bx + bS * (0.0 + k * 0.08), y - bS * 0.3); c.quadraticCurveTo(bx + bS * (0.1 + k * 0.1), y - bS * 0.15, bx + bS * (0.05 + k * 0.12), y); c.stroke(); } }); rim(skirt, 0.9);
    fillP(c, bH, '#2e2430'); rim(bH);
    c.fillStyle = '#3a2820'; c.beginPath(); c.ellipse(bHead[0] - bHead[2] * 0.55, bHead[1] + bHead[2] * 0.4, bHead[2] * 0.5, bHead[2] * 0.42, 0, 0, TAU); c.fill(); // her hair, in a low bun
    // the bunny-ear headband: a thin band and two tall white ears with pink insides, the far one flopped back in the wind
    const [qx, qy, qr] = bHead;
    c.strokeStyle = '#f4e8ec'; c.lineWidth = Math.max(0.6, qr * 0.16); c.beginPath(); c.arc(qx, qy, qr * 1.04, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    const bunny = (ex, ang, L) => { const tx = ex + Math.sin(ang) * L, ty = qy - qr * 0.9 - Math.cos(ang) * L; return [c => { c.moveTo(ex - qr * 0.22, qy - qr * 0.85); c.quadraticCurveTo(ex - qr * 0.45 + Math.sin(ang) * L * 0.5, qy - qr - Math.cos(ang) * L * 0.55, tx, ty); c.quadraticCurveTo(ex + qr * 0.45 + Math.sin(ang) * L * 0.5, qy - qr - Math.cos(ang) * L * 0.45, ex + qr * 0.22, qy - qr * 0.85); c.closePath(); }, tx, ty]; };
    for (const [ex, ang, L, back] of [[qx - qr * 0.35, -0.75, qr * 2.4, 1], [qx + qr * 0.25, -0.1, qr * 2.7, 0]]) {
      const [E, tx, ty] = bunny(ex, ang, L); fillP(c, E, lin(c, ex - qr, 0, tx + qr, 0, back ? ['#b8a8b0', '#d8ccd0'] : ['#e8dce0', '#ffffff', '#fff6ee'])); rim(E, 0.6);
      c.fillStyle = back ? 'rgba(220,150,170,0.6)' : '#ffb4c8'; c.beginPath(); c.ellipse((ex + tx) / 2, (qy - qr + ty) / 2, qr * 0.18, L * 0.32, ang, 0, TAU); c.fill(); // pink inner
    }
  }
  def('zooCity', (A, o) => {
    const art = Art(A); let t = 0, trainT = 2.5, next = 14;
    const clouds = Array.from({ length: 3 }, (_, i) => ({ u: i / 3 + R(-0.05, 0.05), v: R(0.06, 0.16), s: R(0.8, 1.1), sp: R(0.002, 0.004), seed: 911 + i }));
    const mist = Array.from({ length: 4 }, (_, i) => ({ u: 0.2 + i * 0.06, sp: R(0.004, 0.01), v: R(0.5, 0.6) }));
    if (import.meta.env?.DEV) window.__train = () => { trainT = 0; };
    return {
      update(dt) { t += dt; trainT += dt; if (trainT > next && !this.ending) { trainT = 0; next = R(13, 16); } for (const cl of clouds) { cl.u += cl.sp * dt; if (cl.u > 1.25) cl.u = -0.25; } for (const m of mist) { m.u += m.sp * dt; if (m.u > 0.46) m.u = 0.18; } },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, u = g.ch / 100, hz = g.top + g.ch * ZC.hz, deck = g.top + g.ch * ZC.deck, sx = g.W * ZC.sun[0], sy = g.top + g.ch * ZC.sun[1];
        c.globalAlpha = f; c.drawImage(art('world', g.W, g.H, cc => paintZooCity(cc, g), `${g.top | 0}`), 0, 0, g.W, g.H);
        for (const cl of clouds) { const cw = g.W * 0.3 * cl.s, chh = g.ch * 0.045 * cl.s, pw = cw * 1.3, ph = chh * 5; const x = cl.u * g.W; c.globalAlpha = f * 0.9; c.drawImage(art(`zc${cl.seed}`, pw, ph, cc => zooCloud(cc, rng(cl.seed), pw / 2, ph * 0.55, cw, chh, false)), x - pw / 2, g.top + cl.v * g.ch - ph * 0.55, pw, ph); }
        c.globalAlpha = f;
        for (const m of mist) { c.fillStyle = rad(c, 0, 0, 0, 1, ['rgba(245,240,235,0.2)', 'rgba(245,240,235,0)']); c.save(); c.translate(m.u * g.W, g.top + m.v * g.ch); c.scale(g.W * 0.08, g.ch * 0.03); c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore(); }
        c.globalCompositeOperation = 'lighter';
        glow(c, sx, sy, g.ch * 0.4, '#ffd8a0', 0.3 * f); glow(c, sx, sy, g.ch * 0.06, '#fffaf0', 0.85 * f);
        for (let i = 0; i < 18; i++) { const ph = t * 1.4 + i * 2.1, x = sx + Math.sin(i * 7.3) * g.W * 0.04 * (1 + i * 0.12), y = hz + u * (1.5 + i * 0.75), a = Math.max(0, Math.sin(ph)) ** 8; if (a > 0.02) glow(c, x, y, u * (0.7 + i * 0.06), '#fff2d0', a * 0.9 * f); } // glitter on the sun's path
        for (let k = 0; k < 8; k++) { const lx = g.W * (k + 0.5) / 8 + u * 0.5, ly = deck - u * 5.8; glow(c, lx, ly, u * 2.2, '#ffd890', 0.35 * f); } // lamp glow
        c.globalCompositeOperation = 'source-over';
        // the train glides along the viaduct, left to right, its headlight leading
        const L = g.W * 0.55, th = u * 5.6, run = 14, top = th * 1.1;
        const pin = import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('train') : null; // dev: ?train=0.5 pins the train
        if (pin !== null || trainT < run) { const p = pin !== null ? +pin : trainT / run, x = -L + (g.W + L) * (p - 0.1 * Math.sin(p * TAU)); /* eases through the middle, so the couple lingers in view */ c.drawImage(art('train', L, th + top, cc => { cc.save(); cc.translate(0, top); paintZooTrain(cc, L, th); paintZooCouple(cc, L * 0.74, th * 0.14, th * 0.8); /* seated, about three quarters of the train's height */ cc.restore(); }), x, deck - th * 0.95 - top, L, th + top); c.globalCompositeOperation = 'lighter'; glow(c, x + L - th * 0.1, deck - th * 0.35, th * 1.2, '#fff4d0', 0.5 * f); c.globalCompositeOperation = 'source-over'; }
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Dungeons & Dragons — a d20 tumbles in and lands on a natural 20 ---------- */
  const D20 = (() => { // icosahedron: vertices, faces (CCW seen from outside), numbers with opposite faces summing to 21
    const P = (1 + Math.sqrt(5)) / 2, V = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) V.push([0, a, b * P], [a, b * P, 0], [b * P, 0, a]);
    const d = (i, j) => Math.hypot(V[i][0] - V[j][0], V[i][1] - V[j][1], V[i][2] - V[j][2]), F = [];
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) if (Math.abs(d(i, j) - 2) < 1e-6 && Math.abs(d(j, k) - 2) < 1e-6 && Math.abs(d(i, k) - 2) < 1e-6) {
      const a = V[i], b = V[j], cc = V[k], n = [(b[1] - a[1]) * (cc[2] - a[2]) - (b[2] - a[2]) * (cc[1] - a[1]), (b[2] - a[2]) * (cc[0] - a[0]) - (b[0] - a[0]) * (cc[2] - a[2]), (b[0] - a[0]) * (cc[1] - a[1]) - (b[1] - a[1]) * (cc[0] - a[0])];
      const m = [(a[0] + b[0] + cc[0]) / 3, (a[1] + b[1] + cc[1]) / 3, (a[2] + b[2] + cc[2]) / 3];
      F.push(n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0 ? [i, j, k] : [i, k, j]);
    }
    const cen = f => f.map(i => V[i]).reduce((s, v) => [s[0] + v[0] / 3, s[1] + v[1] / 3, s[2] + v[2] / 3], [0, 0, 0]);
    const num = new Array(20).fill(0); let n = 1;
    for (let i = 0; i < 20; i++) { if (num[i]) continue; const c0 = cen(F[i]); const j = F.findIndex((f, k) => !num[k] && k !== i && cen(f).every((v, q) => Math.abs(v + c0[q]) < 1e-6)); num[i] = n; num[j] = 21 - n; n++; }
    return { V, F, num, cen };
  })();
  const m3 = (a, b) => a.map((r, i) => [0, 1, 2].map(j => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
  const mv = (m, v) => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
  const nrm = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function axisRot(ax, th) { const [x, y, z] = nrm(ax), c = Math.cos(th), s = Math.sin(th), C = 1 - c; return [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]]; }
  const D20_TARGET = (() => { // the rotation that turns face "20" toward the viewer, upright
    const fi = D20.num.indexOf(20), n = nrm(D20.cen(D20.F[fi])), up = nrm(D20.V[D20.F[fi][0]].map((v, q) => v - D20.cen(D20.F[fi])[q])), r = cross(up, n);
    const S = [r, up, n], T = [[1, 0, 0], [0, -1, 0], [0, 0, -1]]; // target frame: right → +x, up → −y (screen up), normal → −z (toward us)
    return [0, 1, 2].map(i => [0, 1, 2].map(j => T[0][i] * S[0][j] + T[1][i] * S[1][j] + T[2][i] * S[2][j]));
  })();
  def('d20', (A, o) => {
    const s = sideOf(o); let t = 0, roll = null; const CYC = 7.5;
    const newRoll = () => ({ age: 0, axis: [R(-1, 1), R(-1, 1), R(-1, 1)], spins: R(5, 7) * Math.PI, crit: false });
    return {
      update(dt) {
        t += dt; const g = G(A);
        if (!roll && !this.ending) roll = newRoll();
        if (roll) {
          roll.age += dt; const T = 2.2;
          if (!roll.crit && roll.age > T + 0.15) { // natural 20!
            roll.crit = true; const [x, y] = this.pos || [0, 0];
            A.burst(x, y, { c: ['#ffd36b', '#fff6c8', '#ffb03a'], n: [18, 26], g: 120, speed: [150, 380], size: [4, 8] });
            A.gpu?.emit('glow', { x, y, life: 0.7, size: g.ch * 0.3, color: '#ffd36b', intensity: 0.7 });
          }
          if (roll.age > CYC) roll = null;
        }
      },
      draw() {
        if (!roll) return;
        const g = G(A), c = pen(A), f = this.fa, K = g.K, Rd = g.ch * 0.11, T = 2.2, u = clamp(roll.age / T, 0, 1);
        const xr = sideX(g, s, 0.27), xs = s < 0 ? -Rd * 2 : g.W + Rd * 2, floor = g.bot - g.ch * 0.08 - Rd * 0.9;
        const x = lerp(xs, xr, 1 - Math.pow(1 - u, 2.2)), bounce = Math.abs(Math.sin(u * Math.PI * 3.5)) * g.ch * 0.16 * Math.pow(1 - u, 1.6), y = floor - bounce;
        this.pos = [x, y];
        const th = roll.spins * Math.pow(Math.max(0, 1 - u), 2), M = m3(D20_TARGET, axisRot(roll.axis, th)), sc = Rd / 1.902, out = 1 - sm(CYC - 0.8, CYC, roll.age);
        const P = D20.V.map(v => mv(M, v)), pr = v => [x + v[0] * sc, y + v[1] * sc];
        const L = nrm([-0.5, -0.8, -0.6]);
        // shadow on the table
        c.globalAlpha = f * out; contact(c, x, floor + Rd * 0.95, Rd * (1.1 - bounce / g.ch), Rd * 0.22, 0.6); c.globalAlpha = 1;
        const faces = D20.F.map((fc, i) => ({ fc, i, n: nrm(cross(P[fc[1]].map((v, q) => v - P[fc[0]][q]), P[fc[2]].map((v, q) => v - P[fc[0]][q]))) })).filter(o => o.n[2] < 0).sort((a, b) => b.n[2] - a.n[2]);
        for (const { fc, i, n } of faces) {
          const pts = fc.map(k => pr(P[k])), br = 0.25 + 0.75 * Math.max(0, -(n[0] * L[0] + n[1] * L[1] + n[2] * L[2])), facing = -n[2];
          const rr = Math.round(60 + 150 * br), gg = Math.round(8 + 30 * br), bb = Math.round(20 + 40 * br);
          c.globalAlpha = f * out; c.beginPath(); c.moveTo(...pts[0]); c.lineTo(...pts[1]); c.lineTo(...pts[2]); c.closePath();
          c.fillStyle = lin(c, pts[0][0], pts[0][1], (pts[1][0] + pts[2][0]) / 2, (pts[1][1] + pts[2][1]) / 2, [`rgb(${rr + 30},${gg + 10},${bb + 10})`, `rgb(${rr},${gg},${bb})`, `rgb(${rr * 0.7 | 0},${gg},${bb})`]); c.fill();
          c.strokeStyle = `rgba(255,200,200,${0.15 + 0.3 * br})`; c.lineWidth = 1.2 * K; c.stroke();
          // the number, laid on the face
          const C3 = [0, 1, 2].map(q => (P[fc[0]][q] + P[fc[1]][q] + P[fc[2]][q]) / 3), up = nrm(P[fc[0]].map((v, q) => v - C3[q])), rt = cross(up, n);
          const [cx, cy] = pr(C3), k = (sc * 0.55) / 50;
          c.save(); c.setTransform(A.DPR * rt[0] * k, A.DPR * rt[1] * k, -A.DPR * up[0] * k, -A.DPR * up[1] * k, A.DPR * cx, A.DPR * cy);
          const num = D20.num[i], hero = num === 20 && roll.age > T;
          c.font = 'bold 45px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillStyle = hero ? '#fff6c8' : `rgba(240,200,110,${0.5 + 0.5 * facing})`; c.fillText(String(num), 0, 3);
          if (num === 6 || num === 9) c.fillRect(-10, 21, 20, 3); // so a 6 isn't read as a 9
          c.restore();
        }
        c.globalAlpha = f * out; spec(c, x - Rd * 0.35, y - Rd * 0.45, Rd * 0.25, Rd * 0.12, -0.6, 0.35); c.globalAlpha = 1;
        if (roll.age > T) { const k = sm(T, T + 0.3, roll.age) * out; c.globalCompositeOperation = 'lighter'; glow(c, x, y, Rd * 2.4, '#ffd36b', 0.16 * k * f * (0.8 + 0.2 * Math.sin(t * 6))); c.globalCompositeOperation = 'source-over'; }
      },
    };
  });

  /* ---------- Thor: Love and Thunder — Mjölnir hovering, calling down the lightning ---------- */
  function paintMjolnir(c, x, y, S) { // origin at the centre of the head, handle hanging down
    const hw = S * 0.6, hh = S * 0.36, dz = S * 0.11, rnd = rng(227);
    // top and side faces (a little perspective), then the front face with knotwork
    fillP(c, c => { c.moveTo(x - hw / 2, y - hh / 2); c.lineTo(x - hw / 2 + dz, y - hh / 2 - dz * 0.6); c.lineTo(x + hw / 2 + dz, y - hh / 2 - dz * 0.6); c.lineTo(x + hw / 2, y - hh / 2); c.closePath(); }, lin(c, 0, y - hh / 2 - dz, 0, y - hh / 2, ['#c8ced8', '#8a929e']));
    fillP(c, c => { c.moveTo(x + hw / 2, y - hh / 2); c.lineTo(x + hw / 2 + dz, y - hh / 2 - dz * 0.6); c.lineTo(x + hw / 2 + dz, y + hh / 2 - dz * 0.6); c.lineTo(x + hw / 2, y + hh / 2); c.closePath(); }, lin(c, x + hw / 2, 0, x + hw / 2 + dz, 0, ['#4a525e', '#2a2f36']));
    const F = c => c.rect(x - hw / 2, y - hh / 2, hw, hh);
    fillP(c, F, lin(c, x - hw / 2, y - hh / 2, x + hw / 2, y + hh / 2, ['#9aa4b2', '#5d6674', '#c6ced9', '#6d7684', '#3a404c']));
    within(c, F, c => { speckle(c, rnd, x - hw / 2, y - hh / 2, hw, hh, 400, ['rgba(0,0,0,0.15)', 'rgba(255,255,255,0.1)'], 0.3, 1.1); });
    inner(c, F, 'rgba(230,240,255,0.6)', S * 0.015, S * 0.008, S * 0.008); inner(c, F, 'rgba(0,0,0,0.6)', S * 0.03, -S * 0.01, -S * 0.01);
    c.strokeStyle = 'rgba(30,34,40,0.75)'; c.lineWidth = S * 0.012; c.strokeRect(x - hw * 0.42, y - hh * 0.36, hw * 0.84, hh * 0.72);
    // a triquetra knot in the middle of the face
    c.lineWidth = S * 0.016; c.strokeStyle = 'rgba(20,24,30,0.8)'; const r = hh * 0.22;
    for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * TAU / 3; c.beginPath(); c.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r, a + Math.PI - 1.1, a + Math.PI + 1.1, false); c.stroke(); }
    c.beginPath(); c.arc(x, y, r * 0.75, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(220,230,245,0.35)'; c.lineWidth = S * 0.006; for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * TAU / 3; c.beginPath(); c.arc(x + Math.cos(a) * r * 0.55 - S * 0.004, y + Math.sin(a) * r * 0.55 - S * 0.004, r, a + Math.PI - 1.1, a + Math.PI + 1.1, false); c.stroke(); }
    // handle: leather-wrapped, a pommel and the wrist strap
    const hy0 = y + hh / 2, hl = S * 0.62, w = S * 0.055;
    const H = c => c.rect(x - w, hy0, w * 2, hl);
    fillP(c, H, lin(c, x - w, 0, x + w, 0, ['#2a1608', '#7a4a24', '#4a2a12', '#1a0c04']));
    within(c, H, c => { for (let yy = hy0; yy < hy0 + hl; yy += w * 0.8) { c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.moveTo(x - w, yy); c.lineTo(x + w, yy + w * 0.5); c.lineTo(x + w, yy + w * 0.62); c.lineTo(x - w, yy + w * 0.12); c.fill(); } });
    c.fillStyle = lin(c, x - w * 1.4, 0, x + w * 1.4, 0, STEEL); c.fillRect(x - w * 1.3, hy0 + hl, w * 2.6, w * 1.2); c.fillRect(x - w * 1.2, hy0 - w * 0.1, w * 2.4, w * 0.5);
    c.strokeStyle = '#3a2210'; c.lineWidth = S * 0.018; c.beginPath(); c.moveTo(x, hy0 + hl + w * 1.2); c.quadraticCurveTo(x - S * 0.1, hy0 + hl + S * 0.2, x + S * 0.02, hy0 + hl + S * 0.26); c.quadraticCurveTo(x + S * 0.1, hy0 + hl + S * 0.18, x, hy0 + hl + w * 1.2); c.stroke();
  }
  def('mjolnir', (A, o) => {
    const s = sideOf(o); let t = 0, next = 1.2, charge = 0; const art = Art(A);
    const pos = (g, t) => [sideX(g, s, 0.3) + Math.sin(t * 0.6) * g.W * 0.015, g.cy - g.ch * 0.08 + Math.sin(t * 1.1) * g.ch * 0.02];
    return {
      update(dt) {
        t += dt; charge = Math.max(0, charge - dt * 0.7); const g = G(A), K = g.K, S = g.ch * 0.42, [x, y] = pos(g, t);
        if (!this.ending && (next -= dt) <= 0) {
          next = R(2.6, 3.8); charge = 1;
          if (A.gpu) { A.gpu.bolt(x + R(-0.1, 0.1) * g.W, g.top - 20, x, y - S * 0.2, { color: '#cfe6ff', width: 40 * K, life: 0.4, forks: 3, rough: 0.22, intensity: 1.7 }); A.gpu.emit('glow', { x, y, life: 0.5, size: g.ch * 0.5, color: '#dff0ff', intensity: 2.2 }); }
        }
        if (A.gpu && charge > 0.1) for (let i = every(this, 'cr', 18 * charge, dt); i-- > 0;) { const a = R(0, TAU), l = S * R(0.3, 0.7); A.gpu.bolt(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, { color: '#9fd4ff', width: 12 * K, life: 0.1, forks: 1, rough: 0.4 }); }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, S = g.ch * 0.42, [x, y] = pos(g, t), B = S * 1.0, hammer = art('m', B, S * 1.5, c => paintMjolnir(c, B * 0.45, S * 0.3, S));
        c.globalCompositeOperation = 'lighter'; glow(c, x, y, S * 1.2, '#7fb0ff', (0.12 + 0.35 * charge) * f); c.globalCompositeOperation = 'source-over';
        c.save(); c.translate(x, y); c.rotate(-0.25 * s + Math.sin(t * 0.9) * 0.06); c.globalAlpha = f; c.drawImage(hammer, -B * 0.45, -S * 0.3, B, S * 1.5); c.restore();
        if (charge > 0.05) { c.globalCompositeOperation = 'lighter'; glow(c, x, y, S * 0.5, '#ffffff', 0.5 * charge * f); c.globalCompositeOperation = 'source-over'; }
        c.globalAlpha = 1;
      },
    };
  });

  /* =================================================================
     Puss in Boots: The Last Wish — the final duel's ring of magenta fire under a starry night; a rapier and a sickle lie on the ground
     ================================================================= */
  /* Painted once: a smoke-choked night sky lit red from below, a black fir line backlit by the blaze, cracked scorched earth
     with ember-lit fissures, and the two blades where they fell, catching the firelight. Per frame: a ring of volumetric fire
     (tall at the sides of the frame, low and far behind the caption), embers, smoke, flickering firelight on the ground and
     the steel; every so often the ring roars up and throws a shower of sparks. */
  const FD = { far: 0.695, near: 1.08 };
  const PINK = ['#ffe6f6', '#ff40bc', '#d00c88', '#5a0030'], CRIMSON = ['#ffe0f0', '#ff3a7a', '#c0102e', '#300008']; // the film's magenta fire // ring base: far (centre) and near (frame edges), as fractions of the picture height
  const ringAt = (g, s) => { // s in [-1, 1] across the ring → base point, flame size and distance (0 far … 1 near)
    const d = s * s, Y = v => g.top + v * g.ch;
    return { x: g.cx + s * g.W * 0.56, y: Y(FD.far + (FD.near - FD.far) * d), w: g.W * (0.11 + 0.12 * d), h: g.ch * (0.32 + 0.7 * d), d };
  };
  function paintFirSil(c, x, y, h, col) { // a ragged fir silhouette
    const w = h * 0.32; c.fillStyle = col; c.beginPath(); c.moveTo(x, y - h);
    for (let k = 1; k <= 6; k++) { const ty = y - h + h * k / 6.4, tw = w * k / 6; c.lineTo(x + tw, ty); c.lineTo(x + tw * 0.45, ty - h * 0.02); }
    c.lineTo(x + w * 0.1, y); c.lineTo(x - w * 0.1, y);
    for (let k = 6; k >= 1; k--) { const ty = y - h + h * k / 6.4, tw = w * k / 6; c.lineTo(x - tw * 0.45, ty - h * 0.02); c.lineTo(x - tw, ty); }
    c.closePath(); c.fill();
  }
  function paintRapier(c, L) { // drawn along +x from the pommel at 0: a swept-hilt rapier, the blade catching the fire
    const bw = L * 0.014, b0 = L * 0.22;
    // blade: a slim tapered diamond section, dark steel with a hot reflection down the ridge
    c.beginPath(); c.moveTo(b0, -bw); c.lineTo(L, 0); c.lineTo(b0, bw); c.closePath();
    c.fillStyle = lin(c, 0, -bw, 0, bw, ['#4a4650', [0.4, '#b8b4bc'], [0.5, '#fff4e0'], [0.6, '#8a8088'], '#2a2630']); c.fill();
    c.globalCompositeOperation = 'lighter'; c.fillStyle = lin(c, b0, 0, L, 0, ['rgba(255,60,180,0.35)', 'rgba(255,110,200,0.15)', [0.8, 'rgba(255,160,230,0.45)'], 'rgba(255,200,240,0.1)']); c.fill(); c.globalCompositeOperation = 'source-over';
    c.strokeStyle = 'rgba(20,10,10,0.6)'; c.lineWidth = Math.max(0.6, bw * 0.15); c.beginPath(); c.moveTo(b0 + L * 0.02, 0); c.lineTo(b0 + L * 0.3, 0); c.stroke(); // the fuller
    // ricasso and the cup guard (a shallow dome seen from the side)
    const brass = (x0, y0, x1, y1) => lin(c, x0, y0, x1, y1, ['#4a3010', [0.35, '#c89a48'], [0.5, '#ffe2a0'], [0.7, '#8a6020'], '#2a1806']);
    c.fillStyle = brass(0, -L * 0.06, 0, L * 0.06); c.beginPath(); c.ellipse(b0, 0, L * 0.018, L * 0.06, 0, -Math.PI / 2, Math.PI / 2); c.fill();
    c.strokeStyle = '#2a1806'; c.lineWidth = Math.max(0.6, L * 0.003); c.stroke();
    // quillons, with ball finials
    c.fillStyle = brass(0, -L * 0.1, 0, L * 0.1); c.fillRect(b0 - L * 0.006, -L * 0.1, L * 0.012, L * 0.2);
    for (const sg of [-1, 1]) { c.fillStyle = rad(c, b0 - L * 0.003, sg * L * 0.1 - L * 0.004, 0, L * 0.014, ['#ffe8b0', '#a07028', '#3a2408']); c.beginPath(); c.arc(b0, sg * L * 0.1, L * 0.012, 0, TAU); c.fill(); }
    // the swept knuckle bow and side rings
    c.strokeStyle = brass(0, -L * 0.07, 0, L * 0.07); c.lineWidth = L * 0.008; c.lineCap = 'round';
    c.beginPath(); c.moveTo(b0, L * 0.02); c.bezierCurveTo(b0 - L * 0.04, L * 0.08, L * 0.04, L * 0.08, L * 0.02, L * 0.015); c.stroke();
    c.beginPath(); c.moveTo(b0, -L * 0.03); c.bezierCurveTo(b0 - L * 0.03, -L * 0.07, b0 - L * 0.09, -L * 0.06, b0 - L * 0.1, -L * 0.012); c.stroke();
    // grip: wire-wrapped, then the pommel
    c.fillStyle = lin(c, 0, -L * 0.014, 0, L * 0.014, ['#1a0e08', '#6a4428', '#2a160c']); c.fillRect(L * 0.04, -L * 0.013, b0 - L * 0.05, L * 0.026);
    c.strokeStyle = 'rgba(255,200,120,0.45)'; c.lineWidth = Math.max(0.5, L * 0.0025);
    for (let x = L * 0.045; x < b0 - L * 0.012; x += L * 0.008) { c.beginPath(); c.moveTo(x, -L * 0.013); c.lineTo(x + L * 0.006, L * 0.013); c.stroke(); }
    c.fillStyle = rad(c, L * 0.025, -L * 0.008, 0, L * 0.028, ['#ffe8b0', '#b07a30', '#3a2408']); c.beginPath(); c.ellipse(L * 0.028, 0, L * 0.024, L * 0.02, 0, 0, TAU); c.fill();
  }
  function paintSickle(c, L) { // drawn along +x from the handle's end at 0: a black rubber grip, a steel ferrule, a squared socket
    // with a red stone, and a great C-shaped blade of dark speckled steel with a pale bevelled edge and engraved tally marks
    const hw = L * 0.03;
    c.fillStyle = lin(c, 0, -hw, 0, hw, ['#0a0a0c', [0.3, '#3a3a40'], [0.45, '#55555c'], '#08080a']); c.beginPath(); c.roundRect(0, -hw, L * 0.24, hw * 2, hw * 0.9); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = Math.max(0.5, L * 0.002); for (let x = L * 0.03; x < L * 0.22; x += L * 0.012) { c.beginPath(); c.moveTo(x, -hw * 0.9); c.lineTo(x, hw * 0.9); c.stroke(); } // grip ridges
    c.fillStyle = lin(c, 0, -hw * 0.7, 0, hw * 0.7, ['#3a3a40', '#d8d8e0', '#6a6a74', '#1a1a20']); c.fillRect(L * 0.24, -hw * 0.7, L * 0.04, hw * 1.4); // ferrule
    c.fillStyle = lin(c, 0, -hw * 1.6, 0, hw * 1.6, ['#2a2a30', '#141418', '#050506']); c.fillRect(L * 0.28, -hw * 1.6, L * 0.07, hw * 3.2); // the socket block
    c.strokeStyle = 'rgba(255,170,220,0.4)'; c.lineWidth = Math.max(0.6, L * 0.003); c.strokeRect(L * 0.28, -hw * 1.6, L * 0.07, hw * 3.2);
    c.fillStyle = rad(c, L * 0.31, hw * 0.4, 0, hw * 0.55, ['#ffd0d0', '#ff2030', '#600008']); c.beginPath(); c.arc(L * 0.315, hw * 0.5, hw * 0.45, 0, TAU); c.fill(); // the red stone
    c.globalCompositeOperation = 'lighter'; glow(c, L * 0.315, hw * 0.5, hw * 1.6, '#ff2040', 0.5); c.globalCompositeOperation = 'source-over';
    // the blade: a crescent leaving the socket, arching over and round, tapering to a point
    const cx = L * 0.64, cy = L * 0.02, ro = L * 0.3, A0 = Math.PI, A1 = Math.PI * 2 + 1.0, M = 60;
    const th = u => L * (0.075 * Math.pow(1 - u, 0.8) + 0.004);
    const P = u => A0 + u * (A1 - A0);
    const blade = cc => { for (let k = 0; k <= M; k++) { const a = P(k / M); k ? cc.lineTo(cx + Math.cos(a) * ro, cy + Math.sin(a) * ro) : cc.moveTo(cx + Math.cos(a) * ro, cy + Math.sin(a) * ro); }
      for (let k = M; k >= 0; k--) { const u = k / M, a = P(u), r = ro - th(u); cc.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } cc.closePath(); };
    fillP(c, blade, rad(c, cx, cy, ro * 0.7, ro, ['#16161c', '#3a3a44', '#202028']));
    within(c, blade, cc => {
      const rnd = rng(31); for (let i = 0; i < 260; i++) { const a = P(rnd()), r = ro - rnd() * L * 0.075; cc.fillStyle = `rgba(230,230,240,${0.08 + rnd() * 0.25})`; cc.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.8, 0.8); } // speckle
      cc.lineCap = 'round'; for (let k = 0; k < M; k++) { const u = k / M, a = P(u), a2 = P((k + 1) / M), r = ro - th(u) + L * 0.008; // the bevelled inner edge, pink with the fire
        cc.strokeStyle = `rgba(255,${190 - u * 60 | 0},${215 - u * 40 | 0},${0.85 - u * 0.25})`; cc.lineWidth = L * 0.016 * (1 - u * 0.6); cc.beginPath(); cc.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); cc.lineTo(cx + Math.cos(a2) * r, cy + Math.sin(a2) * r); cc.stroke(); }
      cc.strokeStyle = 'rgba(245,245,255,0.75)'; cc.lineWidth = Math.max(0.7, L * 0.0035); // engraved tally marks along the back
      for (let k = 0; k < 8; k++) { const u = 0.12 + k * 0.08, a = P(u), r = ro - th(u) * 0.38, s = L * 0.014, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        cc.save(); cc.translate(x, y); cc.rotate(a); cc.beginPath(); cc.moveTo(-s, -s); cc.lineTo(s, s); cc.moveTo(s, -s); cc.lineTo(-s, s); cc.stroke(); cc.restore(); }
    });
    c.strokeStyle = 'rgba(255,150,210,0.35)'; c.lineWidth = Math.max(0.6, L * 0.003); c.beginPath(); for (let k = 0; k <= M; k++) { const a = P(k / M); k ? c.lineTo(cx + Math.cos(a) * ro, cy + Math.sin(a) * ro) : c.moveTo(cx + Math.cos(a) * ro, cy + Math.sin(a) * ro); } c.stroke(); // the spine's rim light
  }
  function paintCavalierBoot(c, x, y, u) { // one tall cavalier boot standing where it was left: a wide folded bucket cuff, a stacked heel,
    // creased leather catching the magenta fire on both edges; drawn with the sole on y, the toe pointing right, u = its height
    c.save(); c.translate(x, y); c.rotate(-0.06);
    c.fillStyle = rad(c, u * 0.04, 0, 0, u * 0.42, ['rgba(0,0,0,0.6)', 'rgba(0,0,0,0)']); c.beginPath(); c.ellipse(u * 0.04, u * 0.005, u * 0.42, u * 0.05, 0, 0, TAU); c.fill(); // contact shadow
    const leather = (x0, x1) => lin(c, x0, 0, x1, 0, ['#1e0e08', [0.2, '#5a321c'], [0.55, '#8a5432'], [0.8, '#4a2614'], '#1a0c06']);
    // shaft and foot
    const foot = cc => { cc.moveTo(-u * 0.2, -u * 0.68); cc.lineTo(u * 0.03, -u * 0.68); cc.bezierCurveTo(u * 0.03, -u * 0.4, u * 0.0, -u * 0.26, u * 0.06, -u * 0.2);
      cc.bezierCurveTo(u * 0.16, -u * 0.14, u * 0.3, -u * 0.12, u * 0.34, -u * 0.06); cc.quadraticCurveTo(u * 0.37, -u * 0.02, u * 0.33, -u * 0.01);
      cc.lineTo(-u * 0.06, -u * 0.01); cc.quadraticCurveTo(-u * 0.08, -u * 0.06, -u * 0.12, -u * 0.07); cc.lineTo(-u * 0.22, -u * 0.08); cc.bezierCurveTo(-u * 0.24, -u * 0.25, -u * 0.2, -u * 0.4, -u * 0.2, -u * 0.68); cc.closePath(); };
    fillP(c, foot, leather(-u * 0.24, u * 0.36));
    within(c, foot, cc => { cc.fillStyle = rad(cc, u * 0.22, -u * 0.1, 0, u * 0.14, ['rgba(255,220,240,0.25)', 'rgba(255,220,240,0)']); cc.fillRect(-u, -u, u * 2, u * 2); // toe shine
      cc.strokeStyle = 'rgba(10,4,2,0.55)'; cc.lineWidth = u * 0.008; for (const [a, b] of [[-0.3, -0.27], [-0.25, -0.22], [-0.2, -0.18]]) { cc.beginPath(); cc.moveTo(-u * 0.2, u * a); cc.quadraticCurveTo(-u * 0.08, u * (a + 0.02), u * 0.03, u * b); cc.stroke(); } }); // ankle creases
    // heel and sole
    c.fillStyle = lin(c, 0, -u * 0.08, 0, 0, ['#2a1408', '#0a0402']); c.beginPath(); c.moveTo(-u * 0.22, -u * 0.08); c.lineTo(-u * 0.11, -u * 0.08); c.lineTo(-u * 0.12, 0); c.lineTo(-u * 0.21, 0); c.closePath(); c.fill();
    c.fillStyle = '#120804'; c.beginPath(); c.moveTo(-u * 0.06, -u * 0.012); c.lineTo(u * 0.34, -u * 0.012); c.quadraticCurveTo(u * 0.36, 0, u * 0.32, u * 0.004); c.lineTo(-u * 0.05, u * 0.004); c.closePath(); c.fill();
    // a spur strap across the instep, with its buckle and rowel
    c.strokeStyle = '#1a0c06'; c.lineWidth = u * 0.03; c.beginPath(); c.moveTo(-u * 0.2, -u * 0.13); c.quadraticCurveTo(-u * 0.05, -u * 0.2, u * 0.06, -u * 0.19); c.stroke();
    c.strokeStyle = '#d8c8a0'; c.lineWidth = u * 0.008; c.strokeRect(-u * 0.04, -u * 0.205, u * 0.04, u * 0.035);
    c.strokeStyle = '#c8b890'; c.lineWidth = u * 0.006; c.beginPath(); c.moveTo(-u * 0.22, -u * 0.11); c.lineTo(-u * 0.3, -u * 0.1); c.stroke();
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; c.beginPath(); c.moveTo(-u * 0.31, -u * 0.1); c.lineTo(-u * 0.31 + Math.cos(a) * u * 0.03, -u * 0.1 + Math.sin(a) * u * 0.03); c.stroke(); }
    // the bucket cuff, folded down: the back stands higher, the front flops forward and out
    const cuff = cc => { cc.moveTo(-u * 0.23, -u * 0.64); cc.quadraticCurveTo(-u * 0.08, -u * 0.6, u * 0.06, -u * 0.64); cc.bezierCurveTo(u * 0.14, -u * 0.72, u * 0.24, -u * 0.8, u * 0.26, -u * 0.86);
      cc.quadraticCurveTo(u * 0.0, -u * 0.86, -u * 0.32, -u * 1.0); cc.bezierCurveTo(-u * 0.3, -u * 0.86, -u * 0.26, -u * 0.74, -u * 0.23, -u * 0.64); cc.closePath(); };
    fillP(c, cuff, leather(-u * 0.32, u * 0.26));
    c.fillStyle = lin(c, 0, -u * 1.0, 0, -u * 0.86, ['#0a0402', '#2a1408']); c.beginPath(); c.moveTo(-u * 0.32, -u * 1.0); c.quadraticCurveTo(u * 0.0, -u * 0.98, u * 0.26, -u * 0.86); c.quadraticCurveTo(u * 0.0, -u * 0.86, -u * 0.32, -u * 1.0); c.fill(); // the dark mouth, seen at a slant
    c.strokeStyle = '#a06a40'; c.lineWidth = u * 0.012; c.beginPath(); c.moveTo(-u * 0.32, -u * 1.0); c.quadraticCurveTo(u * 0.0, -u * 0.98, u * 0.26, -u * 0.86); c.quadraticCurveTo(u * 0.0, -u * 0.86, -u * 0.32, -u * 1.0); c.stroke(); // the rolled top edge
    c.fillStyle = lin(c, 0, -u * 0.69, 0, -u * 0.61, ['#6a3a20', '#2a140a']); c.beginPath(); c.moveTo(-u * 0.24, -u * 0.69); c.quadraticCurveTo(-u * 0.08, -u * 0.63, u * 0.08, -u * 0.69); c.lineTo(u * 0.07, -u * 0.62); c.quadraticCurveTo(-u * 0.08, -u * 0.57, -u * 0.23, -u * 0.62); c.closePath(); c.fill(); // the fold
    c.setLineDash([u * 0.012, u * 0.01]); c.strokeStyle = 'rgba(230,190,140,0.55)'; c.lineWidth = u * 0.004; c.beginPath(); c.moveTo(-u * 0.22, -u * 0.71); c.quadraticCurveTo(-u * 0.08, -u * 0.66, u * 0.08, -u * 0.71); c.stroke(); c.setLineDash([]); // stitching
    within(c, cuff, cc => { cc.strokeStyle = 'rgba(10,4,2,0.4)'; cc.lineWidth = u * 0.008; for (const k of [-0.18, -0.04, 0.1]) { cc.beginPath(); cc.moveTo(u * k, -u * 0.66); cc.quadraticCurveTo(u * (k + 0.03), -u * 0.8, u * (k * 1.4 + 0.02), -u * 0.93); cc.stroke(); } }); // cuff folds
    // magenta firelight on both edges
    c.globalCompositeOperation = 'lighter'; c.lineWidth = u * 0.01; c.lineJoin = 'round';
    c.strokeStyle = 'rgba(255,60,190,0.55)'; c.beginPath(); c.moveTo(-u * 0.32, -u * 1.0); c.bezierCurveTo(-u * 0.3, -u * 0.86, -u * 0.26, -u * 0.74, -u * 0.23, -u * 0.64); c.moveTo(-u * 0.2, -u * 0.6); c.bezierCurveTo(-u * 0.2, -u * 0.4, -u * 0.24, -u * 0.25, -u * 0.22, -u * 0.09); c.stroke();
    c.strokeStyle = 'rgba(255,110,210,0.45)'; c.beginPath(); c.moveTo(u * 0.26, -u * 0.86); c.bezierCurveTo(u * 0.24, -u * 0.8, u * 0.14, -u * 0.72, u * 0.06, -u * 0.64); c.moveTo(u * 0.03, -u * 0.6); c.bezierCurveTo(u * 0.03, -u * 0.4, u * 0.0, -u * 0.26, u * 0.06, -u * 0.2); c.bezierCurveTo(u * 0.16, -u * 0.14, u * 0.3, -u * 0.12, u * 0.34, -u * 0.06); c.stroke();
    c.globalCompositeOperation = 'source-over'; c.restore();
  }
  function paintDuelGround(c, g) {
    const rnd = rng(2022), Y = v => g.top + v * g.ch, hz = Y(FD.far - 0.01);
    // sky: a bright, clear night. A smooth deep-blue gradient, airglow at the horizon, a soft Milky Way with dust lanes
    // (painted on its own layer and blurred once), crisp stars of varied size and colour, then a fine dither so nothing bands
    const sh = hz - g.top + 2;
    c.fillStyle = lin(c, 0, g.top, 0, hz, ['#081538', [0.3, '#10265e'], [0.6, '#1d3c8c'], [0.82, '#3454a8'], [0.94, '#6458b4'], '#a04eac']); c.fillRect(0, 0, g.W, hz + 2);
    const neb = offscreen(g.W, sh, (n, w, h) => {
      const r2 = rng(77), bx = (u) => w * u, by = (u) => h * (0.18 + 0.5 * u); // the band runs from upper left to lower right
      for (let i = 0; i < 1400; i++) { const u = r2(), x = bx(u) + (r2() - 0.5) * w * 0.05, y = by(u) + (r2() + r2() + r2() - 1.5) * h * 0.09, r = h * (0.01 + r2() * 0.035), k = 1 - Math.abs(u - 0.55) * 1.2;
        n.fillStyle = rad(n, x, y, 0, r, [`rgba(${200 + r2() * 40 | 0},${200 + r2() * 30 | 0},255,${0.05 * Math.max(0.2, k)})`, 'rgba(200,210,255,0)']); n.fillRect(x - r, y - r, r * 2, r * 2); }
      n.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 260; i++) { const u = r2(), x = bx(u) + (r2() - 0.5) * w * 0.03, y = by(u) + (r2() - 0.4) * h * 0.04, r = h * (0.008 + r2() * 0.02); n.fillStyle = rad(n, x, y, 0, r, ['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)']); n.fillRect(x - r, y - r, r * 2, r * 2); } // dust lanes
      n.globalCompositeOperation = 'source-over';
    });
    c.save(); c.filter = `blur(${Math.max(2, g.ch * 0.008)}px)`; c.globalCompositeOperation = 'screen'; c.drawImage(neb, 0, g.top); c.restore();
    c.globalCompositeOperation = 'lighter'; c.fillStyle = lin(c, 0, hz - g.ch * 0.3, 0, hz, ['rgba(120,90,200,0)', 'rgba(140,80,190,0.12)', 'rgba(255,60,170,0.3)']); c.fillRect(0, hz - g.ch * 0.3, g.W, g.ch * 0.3); c.globalCompositeOperation = 'source-over'; // airglow and the fire's glow
    for (let i = 0; i < 2600; i++) { const x = rnd() * g.W, yy = rnd() ** 1.15, y = g.top + yy * (hz - g.top), m = rnd() ** 4, col = ['255,255,255', '255,240,225', '210,225,255', '190,210,255'][(rnd() * 4) | 0], a = (0.25 + m * 0.75) * (1 - yy * 0.55);
      if (m < 0.35) { c.fillStyle = `rgba(${col},${a * 0.7})`; c.fillRect(x, y, 1, 1); continue; }
      c.fillStyle = rad(c, x, y, 0, 0.6 + m * 1.6, [`rgba(${col},${a})`, `rgba(${col},${a * 0.5})`, `rgba(${col},0)`]); c.beginPath(); c.arc(x, y, 0.6 + m * 1.6, 0, TAU); c.fill();
      if (m > 0.75) { c.globalCompositeOperation = 'lighter'; glow(c, x, y, 3 + m * 7, '#dfe8ff', 0.22 * m); c.globalCompositeOperation = 'source-over'; } }
    { const im = c.getImageData(0, Math.max(0, g.top | 0), g.W, Math.min(g.H, sh) | 0), d = im.data, r3 = rng(5); for (let i = 0; i < d.length; i += 4) { const e = (r3() - 0.5) * 3; d[i] += e; d[i + 1] += e; d[i + 2] += e; } c.putImageData(im, 0, Math.max(0, g.top | 0)); } // dither
    // the burning forest's black fir line, backlit
    for (let i = 0; i < 70; i++) { const x = rnd() * g.W * 1.04 - g.W * 0.02, h = g.ch * (0.07 + rnd() * 0.16) * (0.6 + Math.abs(x / g.W - 0.5)); paintFirSil(c, x, hz + g.ch * 0.01, h, rnd() < 0.5 ? '#08061a' : '#120a24'); }
    c.globalCompositeOperation = 'lighter'; c.fillStyle = lin(c, 0, hz - g.ch * 0.08, 0, hz, ['rgba(255,40,170,0)', 'rgba(255,60,180,0.25)']); c.fillRect(0, hz - g.ch * 0.08, g.W, g.ch * 0.08); c.globalCompositeOperation = 'source-over';
    // the ground is the fallen Wishing Star itself: a vast faceted crystal lying in its crater, seen in perspective.
    // Each point of the star splits into a lit and a shaded facet (blue, cyan, violet, pink), the ridges between them
    // run white-hot, light streaks fan out from the heart, and glints sparkle in the facets.
    c.fillStyle = lin(c, 0, hz, 0, g.H, ['#3a2a8a', '#1c1650', '#0c0a24']); c.fillRect(0, hz, g.W, g.H - hz);
    c.save(); c.beginPath(); c.rect(0, hz, g.W, g.H - hz); c.clip();
    const sx = g.cx, sy = Y(0.79), SR = g.W * 0.95, SQ = 0.3, NP = 10; // the star's heart, its reach and its foreshortening
    const P = (a, r) => [sx + Math.cos(a) * r, sy + Math.sin(a) * r * SQ];
    const FAC = [['#6ac8ff', '#2440b8'], ['#a07af8', '#40209a'], ['#5ae0ff', '#1e5ab8'], ['#e078d8', '#6a2a98'], ['#7a9cff', '#2c2aa8']];
    for (let k = 0; k < NP; k++) {
      const a0 = -Math.PI / 2 + (k / NP) * TAU, ah = Math.PI / NP, tip = P(a0, SR * (k % 2 ? 0.72 : 1)), vL = P(a0 - ah, SR * 0.36), vR = P(a0 + ah, SR * 0.36), [lit, dark] = FAC[k % FAC.length];
      for (const [v, col, sh] of [[vL, lit, 1], [vR, dark, 0.7]]) { // each point: two facets meeting along its ridge
        c.beginPath(); c.moveTo(sx, sy); c.lineTo(tip[0], tip[1]); c.lineTo(v[0], v[1]); c.closePath();
        c.fillStyle = sh < 1 ? lin(c, sx, sy, (tip[0] + v[0]) / 2, (tip[1] + v[1]) / 2, [dark, '#1a1050']) : lin(c, sx, sy, (tip[0] + v[0]) / 2, (tip[1] + v[1]) / 2, [lit, dark, '#1c1458']); c.fill();
      }
      // the notch between this point and the next: a deep, darker facet
      const nx = P(a0 + ah, SR * 0.36), tip2 = P(a0 + 2 * ah, SR * ((k + 1) % 2 ? 0.72 : 1));
      c.beginPath(); c.moveTo(nx[0], nx[1]); c.lineTo(tip[0], tip[1]); c.lineTo(P(a0 + ah, SR * 1.4)[0], P(a0 + ah, SR * 1.4)[1]); c.lineTo(tip2[0], tip2[1]); c.closePath();
      c.fillStyle = lin(c, nx[0], nx[1], P(a0 + ah, SR)[0], P(a0 + ah, SR)[1], ['rgba(90,70,220,0.55)', 'rgba(20,14,60,0.9)']); c.fill();
    }
    // inner refractions: thin prismatic chords across the facets
    const rr = rng(13);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 90; i++) {
      const a = rr() * TAU, r1 = SR * (0.08 + rr() * 0.5), a2 = a + (rr() - 0.5) * 0.9, r2 = r1 + SR * (0.05 + rr() * 0.25), [x1, y1] = P(a, r1), [x2, y2] = P(a2, r2);
      c.strokeStyle = `rgba(${pick(['180,230,255', '220,190,255', '255,190,240', '160,255,250'])},${0.06 + rr() * 0.12})`; c.lineWidth = (0.6 + rr() * 1.4) * g.K; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    }
    // the ridges and facet edges, white-hot near the heart and cooling to blue toward the tips
    for (let k = 0; k < NP; k++) {
      const a0 = -Math.PI / 2 + (k / NP) * TAU, ah = Math.PI / NP, tip = P(a0, SR * (k % 2 ? 0.72 : 1));
      for (const [b, w] of [[tip, 1], [P(a0 - ah, SR * 0.36), 0.6], [P(a0 + ah, SR * 0.36), 0.6]]) {
        for (const [lw, al, col] of [[6, 0.1, '140,180,255'], [2, 0.4, '220,235,255'], [0.9, 0.85, '255,255,255']]) {
          c.strokeStyle = lin(c, sx, sy, b[0], b[1], [`rgba(${col},${al * w})`, `rgba(${col},${al * w * 0.15})`]); c.lineWidth = lw * g.K * (0.5 + 0.5 * w); c.beginPath(); c.moveTo(sx, sy); c.lineTo(b[0], b[1]); c.stroke();
        }
      }
      const vL = P(a0 - ah, SR * 0.36), vR = P(a0 + ah, SR * 0.36);
      for (const v of [vL, vR]) { c.strokeStyle = 'rgba(200,220,255,0.35)'; c.lineWidth = 1.2 * g.K; c.beginPath(); c.moveTo(tip[0], tip[1]); c.lineTo(v[0], v[1]); c.stroke(); }
    }
    // light streaks fanning out from the heart across the crystal, blue, cyan and violet
    for (let i = 0; i < 26; i++) {
      const a = rr() * TAU, w = 0.01 + rr() * 0.03, L = SR * (0.5 + rr() * 0.9), col = pick(['90,170,255', '90,240,255', '170,120,255', '255,140,230']);
      c.fillStyle = rad(c, sx, sy, 0, L, [`rgba(${col},${0.1 + rr() * 0.12})`, `rgba(${col},0)`]);
      c.save(); c.translate(sx, sy); c.scale(1, SQ); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, L, a - w, a + w); c.closePath(); c.fill(); c.restore();
    }
    // the heart: a white-hot core under a soft blue bloom
    c.save(); c.translate(sx, sy); c.scale(1, SQ * 1.4);
    c.fillStyle = rad(c, 0, 0, 0, g.W * 0.12, ['rgba(255,255,255,0.7)', 'rgba(180,220,255,0.3)', 'rgba(120,120,255,0.08)', 'rgba(120,120,255,0)']); c.fillRect(-g.W, -g.W, g.W * 2, g.W * 2);
    c.restore();
    for (let i = 0; i < 160; i++) { // glints in the facets
      const a = rr() * TAU, r = SR * Math.sqrt(rr()) * 0.95, [x, y] = P(a, r), m = rr() ** 3;
      glow(c, x, y, (2 + m * 9) * g.K, pick(['#ffffff', '#cfe8ff', '#f0d8ff']), 0.25 + m * 0.6);
    }
    c.globalCompositeOperation = 'source-over';
    // fade the far edge into the haze so the star meets the fir line softly, and darken the nearest crystal a little
    c.fillStyle = lin(c, 0, hz, 0, hz + g.ch * 0.06, ['rgba(70,40,120,0.85)', 'rgba(70,40,120,0)']); c.fillRect(0, hz, g.W, g.ch * 0.06);
    c.fillStyle = lin(c, 0, Y(0.9), 0, g.H, ['rgba(8,6,30,0)', 'rgba(8,6,30,0.45)']); c.fillRect(0, Y(0.9), g.W, g.H - Y(0.9));
    c.restore();
    // the ring's light pooled on the ground near each blaze
    c.globalCompositeOperation = 'lighter';
    for (let s = -1; s <= 1.001; s += 0.25) { const p = ringAt(g, s); glow(c, p.x, p.y, p.w * 1.4 + g.ch * 0.06, '#ff2aa8', 0.07 + 0.09 * p.d); } // softer now the ground is crystal, so its blues show
    c.globalCompositeOperation = 'source-over';
    // the two blades where they fell, either side of the caption; soft contact shadows first
    const blades = [[paintRapier, g.W * 0.12, Y(0.9), g.ch * 0.6, -0.22, 1], [paintSickle, g.W * 0.88, Y(0.9), g.ch * 0.55, -0.15, -1]];
    for (const [fn, x, y, L, a, m] of blades) { const sh = offscreen(L * 1.2, L * 0.5, sc => { sc.translate(L * 0.05, L * 0.12); fn(sc, L); }); c.save(); c.filter = `blur(${L * 0.01}px) brightness(0)`; c.globalAlpha = 0.8; c.translate(x + m * L * 0.01, y + L * 0.03); c.scale(m, 0.62); c.rotate(a); c.drawImage(sh, -L * 0.05, -L * 0.12); c.restore(); }
    for (const [fn, x, y, L, a, m] of blades) { c.save(); c.translate(x, y); c.scale(m, 0.62); c.rotate(a); fn(c, L); c.restore(); }
    paintCavalierBoot(c, g.W * 0.3, Y(0.935), g.ch * 0.165); // one boot, left behind in the fight (low and near, clear of the fire)
    // shade so the caption and the monogram read
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.16, 0, g.bot, ['rgba(6,2,8,0)', 'rgba(6,2,8,0.6)']); c.fillRect(g.cx - g.W * 0.18, g.bot - g.ch * 0.16, g.W * 0.36, g.ch * 0.16 + 2);
    c.fillStyle = rad(c, g.cx, g.cy - g.ch * 0.05, 0, g.ch * 0.5, ['rgba(6,6,24,0.5)', 'rgba(6,6,24,0)']); c.fillRect(0, 0, g.W, g.H);
  }
  def('flameDuel', (A, o) => {
    const art = Art(A); let t = 0, roar = -1, next = o.first ?? 3, flames = null;
    const N = 33, S = Array.from({ length: N }, (_, i) => -1 + 2 * i / (N - 1)), lick = S.map(() => ({ ph: R(0, TAU), sp: R(0.7, 1.4) }));
    if (import.meta.env?.DEV) window.__roar = () => { next = 0; };
    const roarK = () => roar < 0 ? 0 : sm(0, 0.25, roar) * (1 - sm(1.0, 2.6, roar)); // the ring flares up, holds, settles
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K, f = this.fa;
        if (roar >= 0) { roar += dt; if (roar > 2.6) { roar = -1; next = R(7, 11); } } else if (!this.ending && f > 0.9 && (next -= dt) <= 0) roar = 0;
        const rk = roarK();
        if (!A.gpu) return;
        if (!flames) flames = S.flatMap((s, i) => [A.gpu.flame({ colors: PINK, speed: 0.9 + (i % 3) * 0.15, turbulence: 1.4, shape: 0.7, foot: 0.32 }), A.gpu.flame({ colors: CRIMSON, speed: 1.2, turbulence: 2.2, shape: 0.5, intensity: 1.3, foot: 0.32 })]);
        S.forEach((s, i) => { const p = ringAt(g, s), lk = lick[i], h = p.h * (1 + 0.12 * Math.sin(t * lk.sp + lk.ph)) * (1 + 0.45 * rk * (0.4 + p.d)), a = f * (0.22 + 0.16 * p.d);
          flames[i * 2].set({ x: p.x, y: p.y + h * 0.1, w: p.w, h, alpha: a });
          flames[i * 2 + 1].set({ x: p.x + p.w * 0.25 * Math.sin(lk.ph), y: p.y + h * 0.07, w: p.w * 0.8, h: h * 0.8, alpha: a * 0.75 }); });
        if (this.ending) return;
        for (let i = every(this, 'em', 60 + 220 * rk, dt); i-- > 0;) { const s = R(-1, 1), p = ringAt(g, s); A.gpu.emit('spark', { x: p.x + R(-0.4, 0.4) * p.w, y: p.y - p.h * R(0.1, 0.6), vx: R(-40, 40) * K + s * 30 * K, vy: -R(140, 320) * K * (0.5 + p.d) * (1 + rk), gy: -30 * K, drag: 0.4, turb: 40 * K, life: R(1.2, 2.8), size: R(1.5, 3.5) * K * (0.5 + p.d), color: pick(['#ff5ac8', '#ffb0e8', '#ff2a8a', '#fff0fa']), intensity: 3 * f }); }
        for (let i = every(this, 'sm', 9, dt); i-- > 0;) { const s = R(-1, 1), p = ringAt(g, s); A.gpu.emit('smoke', { x: p.x, y: p.y - p.h * 0.9, vx: R(-15, 15) * K, vy: -R(30, 60) * K, gy: -10 * K, drag: 0.3, life: R(3, 5), size0: p.w * 0.4, size1: p.w * 1.2, color: '#2a1030', intensity: 0.4 * f }); }
        if (roar >= 0 && roar - dt < 0.2 && roar >= 0.2) for (let i = 0; i < 2; i++) { const s = i ? 0.9 : -0.9, p = ringAt(g, s); A.gpu.emit('glow', { x: p.x, y: p.y - p.h * 0.4, life: 1.2, size: g.ch * 0.8, color: '#ff4ac0', intensity: 1.4 * f }); }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, rk = roarK();
        c.globalAlpha = f; c.drawImage(art('world', g.W, g.H, cc => paintDuelGround(cc, g), `${g.top | 0}`), 0, 0, g.W, g.H); c.globalAlpha = 1;
        // flickering firelight over the ground and the steel (and the fire itself when there's no GPU)
        c.globalCompositeOperation = 'lighter';
        S.forEach((s, i) => { if (i % 2) return; const p = ringAt(g, s), lk = lick[i], fl = 0.75 + 0.25 * Math.sin(t * 9 * lk.sp + lk.ph) * Math.sin(t * 5.3 + i);
          glow(c, p.x, p.y, p.w * 1.6 + g.ch * 0.1, '#ff2aa8', (0.06 + 0.1 * p.d) * fl * (1 + rk) * f);
          if (!A.gpu) { glow(c, p.x, p.y - p.h * 0.3, p.h * 0.6, '#ff3ab0', 0.5 * f); glow(c, p.x, p.y - p.h * 0.15, p.h * 0.3, '#ffe0f4', 0.5 * f); } });
        c.lineCap = 'round'; for (let k = 0; k < 40; k++) { const p = ringAt(g, -1 + k / 20), q = ringAt(g, -1 + (k + 1) / 20); c.strokeStyle = `rgba(255,90,200,${(0.22 + 0.06 * Math.sin(t * 11 + k)) * f})`; c.lineWidth = (3 + 10 * p.d) * g.K; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); } // the burning line the wall stands on
        glow(c, g.cx, g.top + g.ch * 0.84, g.W * 0.32, '#ff3ab0', (0.05 + 0.03 * Math.sin(t * 7) * Math.sin(t * 3.1) + 0.1 * rk) * f);
        c.globalCompositeOperation = 'source-over';
      },
      dispose() { flames?.forEach(fl => fl.remove()); flames = null; },
    };
  });

  function paintRidge(c, w, h, seed) { // a rocky ridge / tiled rooftop silhouette for a character to stand on
    const rnd = rng(seed); c.beginPath(); c.moveTo(0, h);
    for (let i = 0; i <= 40; i++) { const u = i / 40; c.lineTo(u * w, h * (0.28 + 0.75 * (2 * u - 1) ** 2 + (rnd() - 0.5) * 0.05)); }
    c.lineTo(w, h); c.closePath(); c.fillStyle = lin(c, 0, 0, 0, h, ['#221a28', '#07050a']); c.fill();
    c.globalCompositeOperation = 'source-atop'; c.strokeStyle = 'rgba(255,200,120,0.4)'; c.lineWidth = 2; c.stroke(); c.globalCompositeOperation = 'source-over';
    c.globalCompositeOperation = 'destination-in'; c.fillStyle = lin(c, 0, 0, w, 0, ['rgba(0,0,0,0)', 'rgba(0,0,0,1)', [0.85, 'rgba(0,0,0,1)'], 'rgba(0,0,0,0)']); c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
  }
  /* =================================================================
     Masters of the Universe — the Power Sword raised under a clear night over Eternia
     ================================================================= */
  /* Painted once: a bright blue-violet starfield, dark crags along the horizon with violet rim light, and the peak the
     sword rises from. Per frame: an aura hugs the blade, motes rise round it, and after each strike rings of energy
     ripple out across the sky. (holeAt is now just the sword's x; its y/r are unused leftovers of the cloud draft.) */
  const PS_STRIKE = { n: 0 }; // bumped by powerSword on each strike, so the sky can answer it
  const PSW = { k: 0.3, tip: 0.08, size: 0.85, blade: 0.78, hole: [0.13, 0.11] }; // sword: side offset, tip, size; hole: centre y, radius (× picture height)
  const holeAt = g => ({ x: sideX(g, 1, PSW.k), y: g.top + g.ch * PSW.hole[0], r: g.ch * PSW.hole[1] });
  function paintPowerSky(c, g) {
    const Y = v => g.top + v * g.ch, h0 = holeAt(g), hz = Y(0.8);
    c.fillStyle = lin(c, 0, 0, 0, hz, ['#141a4e', [0.4, '#2a2c78'], [0.75, '#4a46a0'], '#7a64c0']); c.fillRect(0, 0, g.W, g.H);
    { const r3 = rng(41); for (let i = 0; i < 1600; i++) { const x = r3() * g.W, yy = r3() ** 1.2, y = g.top + yy * (hz - g.top), m = r3() ** 4, a = (0.3 + 0.7 * m) * (1 - yy * 0.5); c.fillStyle = `rgba(${['255,255,255', '220,230,255', '255,240,230'][(r3() * 3) | 0]},${a})`; if (m < 0.4) c.fillRect(x, y, 1, 1); else { c.beginPath(); c.arc(x, y, 0.6 + m * 1.4, 0, TAU); c.fill(); if (m > 0.8) { c.globalCompositeOperation = 'lighter'; glow(c, x, y, 3 + m * 6, '#e0e8ff', 0.25); c.globalCompositeOperation = 'source-over'; } } } } // stars
  }
  function paintPowerLand(c, g) {
    const rnd = rng(1982), Y = v => g.top + v * g.ch, h0 = holeAt(g);
    for (const [base, amp, col, rim, seed] of [[Y(0.78), g.ch * 0.12, '#2a2456', 'rgba(190,170,255,0.3)', 3], [Y(0.86), g.ch * 0.1, '#110e26', 'rgba(210,190,255,0.4)', 4]]) {
      const pts = []; for (let i = 0; i <= 80; i++) { const u = i / 80, x = u * g.W, peak = Math.exp(-(((x - h0.x) / (g.W * 0.09)) ** 2)) * (seed === 4 ? 1.3 : 0.3); pts.push([x, base - amp * (0.25 + 0.5 * Math.abs(Math.sin(u * 9 + seed)) ** 1.5 + peak) * (0.75 + rnd() * 0.25)]); }
      c.fillStyle = col; path(c, pts); c.lineTo(g.W, g.H); c.lineTo(0, g.H); c.closePath(); c.fill();
      c.save(); c.filter = `blur(${Math.max(1, g.K * 1.5)}px)`; c.strokeStyle = rim; c.lineWidth = Math.max(1, g.K * 2.5); path(c, pts); c.stroke(); c.restore(); }
    c.fillStyle = lin(c, 0, Y(0.72), 0, Y(0.84), ['rgba(110,90,170,0)', 'rgba(110,90,170,0.18)', 'rgba(110,90,170,0)']); c.fillRect(0, Y(0.72), g.W, g.ch * 0.12); // valley mist
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.2, 0, g.bot, ['rgba(4,3,10,0)', 'rgba(4,3,10,0.75)']); c.fillRect(0, g.bot - g.ch * 0.2, g.W, g.ch * 0.2 + 2);
  }
  def('powerSky', (A, o) => {
    const art = Art(A); let t = 0, seen = PS_STRIKE.n, nextStar = 0.8; const rings = [], fall = [];
    if (import.meta.env?.DEV) window.__starfall = () => { nextStar = 0; };
    return {
      update(dt) {
        t += dt; if (PS_STRIKE.n !== seen) { seen = PS_STRIKE.n; rings.push({ age: 0 }, { age: -0.25 }); } for (const r of rings) r.age += dt; while (rings.length && rings[0].age > 1.8) rings.shift();
        // falling stars: a streak every second or so, now and then a bright one
        if (!this.ending && (nextStar -= dt) <= 0) { nextStar = R(0.5, 1.6); const big = Math.random() < 0.2, a = Math.PI * 0.5 + (Math.random() < 0.7 ? 1 : -1) * R(0.45, 0.8);
          fall.push({ x: R(0.05, 0.95), y: R(0.02, 0.4), a, v: R(0.5, 0.9) * (big ? 1.3 : 1), life: R(0.7, 1.2) * (big ? 1.4 : 1), big, age: 0 }); }
        for (const s of fall) s.age += dt; for (let i = fall.length; i-- > 0;) if (fall[i].age > fall[i].life) fall.splice(i, 1);
        if (A.gpu && !this.ending) { const g = G(A), K = g.K, h0 = holeAt(g), tipY = g.top + g.ch * PSW.tip, guardY = tipY + g.ch * PSW.size * PSW.blade; for (let i = every(this, 'mote', 26, dt); i-- > 0;) A.gpu.emit('spark', { x: h0.x + R(-1, 1) * g.ch * 0.04, y: R(tipY, guardY + g.ch * 0.05), vx: R(-10, 10) * K, vy: -R(30, 90) * K, gy: -10 * K, drag: 0.5, turb: 25 * K, life: R(1, 2.2), size: R(1.2, 2.6) * K, color: pick(['#e8dcff', '#b890ff', '#ffffff']), intensity: 2.2 * this.fa }); }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, h0 = holeAt(g), K = g.K;
        c.globalAlpha = f; c.drawImage(art('world', g.W, g.H, cc => paintPowerSky(cc, g), `${g.top | 0}`), 0, 0, g.W, g.H);
        c.drawImage(art('land', g.W, g.H, cc => paintPowerLand(cc, g), `${g.top | 0}`), 0, 0, g.W, g.H);
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 1;
        // falling stars: a bright head and a tail that thins and fades
        for (const s of fall) { const k = s.age / s.life, d = s.v * g.ch * s.age, hx = s.x * g.W + Math.cos(s.a) * d, hy = g.top + s.y * g.ch + Math.sin(s.a) * d, tl = g.ch * (s.big ? 0.22 : 0.12) * Math.min(1, s.age * 4), tx = hx - Math.cos(s.a) * tl, ty = hy - Math.sin(s.a) * tl, al = Math.sin(Math.PI * k) * f;
          for (const [lw, a2] of [[(s.big ? 4 : 2.5) * K, 0.25], [(s.big ? 1.8 : 1.1) * K, 0.9]]) { c.strokeStyle = lin(c, tx, ty, hx, hy, ['rgba(200,190,255,0)', `rgba(235,230,255,${a2 * al})`]); c.lineWidth = lw; c.beginPath(); c.moveTo(tx, ty); c.lineTo(hx, hy); c.stroke(); }
          glow(c, hx, hy, (s.big ? 10 : 5) * K, '#ffffff', 0.9 * al); if (s.big) glow(c, hx, hy, 22 * K, '#b8a0ff', 0.35 * al); }
        // the sword's aura
        const tipY = g.top + g.ch * PSW.tip, guardY = tipY + g.ch * PSW.size * PSW.blade;
        const mid = (tipY + guardY) / 2, len = (guardY - tipY) * 0.62, pulse = 0.8 + 0.2 * Math.sin(t * 2.2);
        for (const [wd, col, al] of [[g.ch * 0.11, '#8a5cff', 0.32], [g.ch * 0.06, '#c8b0ff', 0.35], [g.ch * 0.025, '#ffffff', 0.4]]) { c.save(); c.translate(h0.x, mid); c.scale(1, len / wd); glow(c, 0, 0, wd, col, al * pulse * f); c.restore(); } // an aura hugging the blade
        glow(c, h0.x, guardY, g.ch * 0.09, '#b07bff', 0.3 * pulse * f); // round the gem
        // rings of energy rippling out from the sword after a strike
        for (const r of rings) { if (r.age <= 0) continue; const u = r.age / 1.8, rr = g.W * (0.04 + u * 0.8), a = (1 - u) ** 2 * f * 0.8;
          c.strokeStyle = `rgba(200,170,255,${0.45 * a})`; c.lineWidth = (2 + 10 * (1 - u)) * K; c.beginPath(); c.ellipse(h0.x, tipY + g.ch * 0.2, rr, rr * 0.55, 0, 0, TAU); c.stroke();
          c.strokeStyle = `rgba(255,255,255,${0.35 * a})`; c.lineWidth = (1 + 2 * (1 - u)) * K; c.stroke(); }
        c.globalCompositeOperation = 'source-over';
      },
    };
  });
  /* ---------- Masters of the Universe — mirrored five-frame meme ---------- */
  const motuMeme = new Image();
  motuMeme.src = motuMemeUrl;
  def('memeSlot', (A, o) => {
    const art = Art(A), frameCount = 5, fps = 10;
    let elapsed = 0;
    return {
      update(dt) { elapsed = (elapsed + dt) % (frameCount / fps); },
      draw() {
        if (!motuMeme.naturalWidth) return;
        const g = G(A), c = pen(A);
        const frameWidth = motuMeme.naturalWidth / frameCount, frameHeight = motuMeme.naturalHeight;
        const aspect = frameWidth / frameHeight;
        const w = Math.min(g.W * (o.w ?? 0.26), g.ch * (o.h ?? 0.56) * aspect), h = w / aspect;
        const frame = Math.floor(elapsed * fps);
        const image = art(`meme-${frame}`, w, h, (mc, mw, mh) => {
          mc.drawImage(motuMeme, frame * frameWidth, 0, frameWidth, frameHeight, 0, 0, mw, mh);
          mc.globalCompositeOperation = 'destination-in';
          mc.translate(mw / 2, mh / 2);
          mc.scale(1, mh / mw);
          mc.fillStyle = rad(mc, 0, 0, 0, mw / 2, ['rgba(0,0,0,1)', [0.72, 'rgba(0,0,0,1)'], 'rgba(0,0,0,0)']);
          mc.fillRect(-mw / 2, -mw / 2, mw, mw);
        });
        c.globalAlpha = this.fa;
        c.drawImage(image, g.W * (o.x ?? 0.17) - w / 2, g.top + g.ch * 0.06, w, h);
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Masters of the Universe — Castle Grayskull, its skull face lit by the storm ---------- */
  function paintGrayskull(c, x, y, W, H) { // y = base
    const rnd = rng(239), X = u => x + u * W, Y = v => y - v * H, stone = (x0, x1) => lin(c, x0, 0, x1, 0, ['#2a2a34', '#5a5a6a', '#8a8a9a', '#4a4a5a', '#1e1e28']);
    // cliff
    const cliff = c => { c.moveTo(X(-0.6), Y(0)); for (let i = 0; i <= 20; i++) { const u = i / 20; c.lineTo(X(-0.6 + 1.2 * u), Y(0.22 + 0.06 * Math.sin(u * 13) + rnd() * 0.04)); } c.lineTo(X(0.6), Y(0)); c.closePath(); };
    fillP(c, cliff, lin(c, 0, Y(0.3), 0, Y(0), ['#24202c', '#0c0a10']));
    // left tower with a domed cap, right tower with battlements
    const lt = c => { c.rect(X(-0.48), Y(0.95), W * 0.13, H * 0.72); };
    fillP(c, lt, stone(X(-0.48), X(-0.35))); fillP(c, c => c.ellipse(X(-0.415), Y(0.95), W * 0.1, H * 0.07, 0, Math.PI, TAU), lin(c, 0, Y(1.02), 0, Y(0.95), ['#6a6a7a', '#2a2a34']));
    c.fillStyle = '#3a3a48'; c.fillRect(X(-0.5), Y(0.955), W * 0.17, H * 0.02);
    const rt = c => c.rect(X(0.33), Y(0.82), W * 0.15, H * 0.6);
    fillP(c, rt, stone(X(0.33), X(0.48))); c.fillStyle = '#3a3a48'; for (let i = 0; i < 4; i++) c.fillRect(X(0.33 + i * 0.04), Y(0.86), W * 0.025, H * 0.04);
    for (const [wx, wy] of [[-0.415, 0.7], [-0.415, 0.5], [0.405, 0.6]]) { c.fillStyle = rad(c, X(wx), Y(wy), 0, W * 0.02, ['#9aff9a', '#2a6a2a', '#0a140a']); c.fillRect(X(wx) - W * 0.012, Y(wy) - H * 0.04, W * 0.024, H * 0.05); }
    // the keep: a skull carved into the rock
    const skull = c => { c.moveTo(X(-0.34), Y(0.22)); c.lineTo(X(-0.34), Y(0.55)); c.bezierCurveTo(X(-0.34), Y(0.92), X(0.34), Y(0.92), X(0.34), Y(0.55)); c.lineTo(X(0.34), Y(0.22)); c.closePath(); };
    fillP(c, skull, rad(c, X(-0.08), Y(0.7), 0, W * 0.45, ['#9a9aa8', '#6a6a7a', '#3a3a48', '#1e1e28']));
    within(c, skull, c => { speckle(c, rnd, X(-0.35), Y(0.95), W * 0.7, H * 0.75, 500, ['rgba(0,0,0,0.25)', 'rgba(255,255,255,0.08)'], 0.5, 2); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = W * 0.004; for (let r = 0; r < 12; r++) { c.beginPath(); c.moveTo(X(-0.34), Y(0.25 + r * 0.05)); c.lineTo(X(0.34), Y(0.25 + r * 0.05)); c.stroke(); } });
    inner(c, skull, 'rgba(0,0,0,0.7)', W * 0.06, 0, -W * 0.02);
    for (const sd of [-1, 1]) { // eye sockets
      const E = c => c.ellipse(X(sd * 0.13), Y(0.62), W * 0.09, H * 0.1, sd * 0.25, 0, TAU);
      fillP(c, E, rad(c, X(sd * 0.13), Y(0.6), 0, W * 0.09, ['#1e3a1e', '#060a06'])); inner(c, E, 'rgba(0,0,0,0.9)', W * 0.03, 0, W * 0.015);
    }
    fillP(c, c => { c.moveTo(X(0), Y(0.52)); c.lineTo(X(-0.04), Y(0.44)); c.lineTo(X(0.04), Y(0.44)); c.closePath(); }, '#080a0c');
    // the jaw-bridge: a row of great teeth over the gate
    c.fillStyle = '#05060a'; c.fillRect(X(-0.22), Y(0.38), W * 0.44, H * 0.16);
    for (let i = 0; i < 7; i++) { const tx = X(-0.2 + i * 0.0633); c.fillStyle = lin(c, tx, 0, tx + W * 0.05, 0, ['#2a2a34', '#6a6a7a', '#34343e']); c.beginPath(); c.moveTo(tx, Y(0.38)); c.lineTo(tx + W * 0.055, Y(0.38)); c.lineTo(tx + W * 0.045, Y(0.3)); c.lineTo(tx + W * 0.01, Y(0.3)); c.closePath(); c.fill(); }
    inner(c, c => { skull(c); lt(c); rt(c); }, 'rgba(200,150,255,0.5)', W * 0.012, W * 0.008, W * 0.006); // storm light from the sword's side
  }
  def('grayskull', (A, o) => {
    const s = -sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, Wc = g.W * 0.27, Hc = g.ch * 0.62, x = sideX(g, s, 0.33), y = g.bot + g.ch * 0.02;
        const castle = art('gs', Wc * 1.25, Hc * 1.08, c => paintGrayskull(c, Wc * 0.62, Hc * 1.06, Wc, Hc));
        c.globalAlpha = f; c.drawImage(castle, x - Wc * 0.62, y - Hc * 1.06, Wc * 1.25, Hc * 1.08);
        c.globalCompositeOperation = 'lighter'; // the eyes smoulder green
        for (const sd of [-1, 1]) glow(c, x + sd * 0.13 * Wc, y - 0.62 * Hc, Wc * 0.1, '#6aff6a', (0.25 + 0.1 * Math.sin(t * 2 + sd)) * f);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Edge of Tomorrow — a soldier in an exosuit on the beach, gun arm raised ---------- */
  function paintExo(c, x, y, H) { // faces +x: a soldier strapped into a heavy combat exoskeleton
    const X = u => x + u * H, Y = v => y - v * H, ink = ['#1a1a1e', '#3a3c40', '#5a5c60', '#2a2c30', '#0e0e12'], drab = ['#141810', '#2e3424', '#4a5238', '#20261a', '#0a0c08'], P = [];
    const L = (a, b, wa, wb, cols) => { const p = limb(c, [X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])], wa * H, wb * H, cols); P.push(p); return p; };
    const strut = (a, b, w = 0.012) => { c.strokeStyle = lin(c, X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), ['#9a9ca0', '#5a5c60']); c.lineWidth = w * H; c.beginPath(); c.moveTo(X(a[0]), Y(a[1])); c.lineTo(X(b[0]), Y(b[1])); c.stroke(); };
    const joint = (u, v, r) => { c.beginPath(); c.arc(X(u), Y(v), r * H, 0, TAU); c.fillStyle = rad(c, X(u) - r * H * 0.3, Y(v) + r * H * 0.3, 0, r * H, ['#b8bcc4', '#5a5e66', '#1a1c20']); c.fill(); };
    // legs: armoured thighs and shins inside a steel frame
    L([-0.04, 0.48], [-0.09, 0.26], 0.06, 0.05, drab); L([-0.09, 0.26], [-0.11, 0.03], 0.05, 0.045, drab);
    L([0.05, 0.48], [0.12, 0.26], 0.06, 0.05, drab); L([0.12, 0.26], [0.15, 0.03], 0.05, 0.045, drab);
    for (const [a, b, k] of [[[-0.1, 0.46], [-0.15, 0.26], [-0.16, 0.04]], [[0.1, 0.46], [0.18, 0.26], [0.2, 0.04]]]) { strut(a, b); strut(b, k); joint(b[0], b[1], 0.022); }
    fillP(c, c => c.rect(X(-0.2), Y(0.04), H * 0.14, H * 0.04), lin(c, 0, Y(0.04), 0, Y(0), ink)); fillP(c, c => c.rect(X(0.08), Y(0.04), H * 0.15, H * 0.04), lin(c, 0, Y(0.04), 0, Y(0), ink));
    // torso: armour plate, the frame's spine and power pack
    fillP(c, c => c.rect(X(-0.2), Y(0.86), H * 0.1, H * 0.36), lin(c, X(-0.2), 0, X(-0.1), 0, ink));
    for (let i = 0; i < 3; i++) { c.fillStyle = 'rgba(255,170,80,0.6)'; c.fillRect(X(-0.185), Y(0.8 - i * 0.08), H * 0.02, H * 0.03); }
    const T = c => { c.moveTo(X(-0.1), Y(0.84)); c.lineTo(X(0.13), Y(0.84)); c.lineTo(X(0.1), Y(0.48)); c.lineTo(X(-0.08), Y(0.48)); c.closePath(); };
    fillP(c, T, lin(c, X(-0.1), 0, X(0.13), 0, drab)); P.push(T);
    fillP(c, c => { c.moveTo(X(-0.04), Y(0.8)); c.lineTo(X(0.12), Y(0.8)); c.lineTo(X(0.1), Y(0.6)); c.lineTo(X(-0.03), Y(0.6)); c.closePath(); }, lin(c, X(-0.04), 0, X(0.12), 0, ink));
    // the gun arm levelled, the other arm braced; heavy pauldrons
    L([0.06, 0.78], [0.2, 0.7], 0.045, 0.04, drab); L([0.2, 0.7], [0.32, 0.73], 0.04, 0.035, drab); strut([0.05, 0.8], [0.2, 0.74]);
    const gun = c => { c.rect(X(0.22), Y(0.78), H * 0.3, H * 0.075); c.rect(X(0.27), Y(0.71), H * 0.07, H * 0.06); c.rect(X(0.48), Y(0.765), H * 0.06, H * 0.045); };
    fillP(c, gun, lin(c, 0, Y(0.78), 0, Y(0.7), ink)); P.push(gun);
    L([-0.06, 0.78], [-0.12, 0.62], 0.042, 0.036, drab); L([-0.12, 0.62], [-0.02, 0.55], 0.036, 0.032, drab);
    for (const [u, rot] of [[0.06, -0.3], [-0.07, 0.3]]) fillP(c, c => c.ellipse(X(u), Y(0.82), H * 0.085, H * 0.05, rot, 0, TAU), lin(c, X(u - 0.08), 0, X(u + 0.08), 0, ink));
    joint(0.2, 0.7, 0.022); joint(-0.12, 0.62, 0.02);
    // head, no helmet
    const head = c => c.ellipse(X(0.025), Y(0.92), H * 0.045, H * 0.055, 0, 0, TAU);
    fillP(c, head, rad(c, X(0.035), Y(0.94), 0, H * 0.06, ['#6a5040', '#3a2a20', '#1a120c'])); P.push(head);
    fillP(c, c => c.ellipse(X(0.02), Y(0.965), H * 0.045, H * 0.025, 0, Math.PI, TAU), '#1a120c');
    inner(c, c => P.forEach(p => p(c)), 'rgba(255,150,70,0.7)', H * 0.012, -H * 0.009, H * 0.004); // the beach is burning behind
  }
  def('exosuit', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; const g = G(A), K = g.K, H = g.ch * 0.52, x = sideX(g, s, 0.32), y = g.bot - g.ch * 0.03; if (A.gpu && !this.ending && (t % 2.2) < dt) A.gpu.emit('glow', { x: x - s * 0.46 * H, y: y - 0.72 * H, life: 0.12, size: H * 0.25, color: '#ffd59a', intensity: 1.5 }); },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 0.52, x = sideX(g, s, 0.32), y = g.bot - g.ch * 0.03;
        const sand = art('sand', g.W * 0.42, g.ch * 0.08, (c, w, h) => { c.fillStyle = lin(c, 0, 0, 0, h, ['rgba(70,60,46,0)', '#3a3226', '#1e1a14']); c.beginPath(); c.moveTo(0, h); c.quadraticCurveTo(w * 0.5, -h * 0.4, w, h * 0.6); c.lineTo(w, h); c.fill(); });
        const soldier = art('exo', H * 0.75, H * 1.0, c => paintExo(c, H * 0.25, H * 0.98, H));
        c.globalAlpha = f; c.drawImage(sand, x - g.W * 0.21, g.bot - g.ch * 0.08, g.W * 0.42, g.ch * 0.08);
        c.save(); c.translate(x, y); c.scale(-s, 1); c.drawImage(soldier, -H * 0.25, -H * 0.98, H * 0.75, H * 1.0); c.restore();
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Kung Fu Panda 4 — the Dragon Warrior in his stance on a cliff-top ---------- */
  function paintPanda(c, x, y, H) { // faces +x, horse stance, palm thrust forward
    const X = u => x + u * H, Y = v => y - v * H, BLK = ['#2a2a2e', '#141416', '#050506'], WHT = ['#ffffff', '#ece8e0', '#b8b0a4'];
    const blob = (cx, cy, rx, ry, cols, rot = 0) => { const P = c => c.ellipse(X(cx), Y(cy), rx * H, ry * H, rot, 0, TAU); fillP(c, P, rad(c, X(cx - rx * 0.3), Y(cy + ry * 0.35), 0, Math.max(rx, ry) * H * 1.3, cols)); inner(c, P, 'rgba(0,0,0,0.35)', H * 0.04, -H * 0.012, -H * 0.02); inner(c, P, 'rgba(255,200,110,0.6)', H * 0.012, -H * 0.006, H * 0.004); return P; };
    // legs in a wide stance, shorts
    const lg = (a, b, w) => { const P = limb(c, [X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])], w * H, w * 0.85 * H, BLK); inner(c, P, 'rgba(255,200,110,0.5)', H * 0.01, -H * 0.006, 0); };
    lg([-0.12, 0.3], [-0.24, 0.04], 0.09); lg([0.12, 0.3], [0.24, 0.04], 0.09);
    blob(-0.26, 0.03, 0.09, 0.04, BLK); blob(0.26, 0.03, 0.09, 0.04, BLK);
    blob(0, 0.36, 0.25, 0.2, WHT); // round belly
    const shorts = c => { c.moveTo(X(-0.25), Y(0.3)); c.quadraticCurveTo(X(0), Y(0.36), X(0.25), Y(0.3)); c.lineTo(X(0.27), Y(0.18)); c.lineTo(X(0.06), Y(0.2)); c.lineTo(X(0), Y(0.26)); c.lineTo(X(-0.06), Y(0.2)); c.lineTo(X(-0.27), Y(0.18)); c.closePath(); };
    fillP(c, shorts, lin(c, X(-0.27), 0, X(0.27), 0, ['#6a3a12', '#c87a30', '#8a4a18'])); inner(c, shorts, 'rgba(40,20,0,0.5)', H * 0.02, 0, -H * 0.01);
    c.fillStyle = '#e8a040'; c.fillRect(X(-0.24), Y(0.32), H * 0.48, H * 0.03);
    // arms: one thrust forward with the palm out, one drawn back; black shoulder band
    blob(0, 0.55, 0.22, 0.08, BLK);
    const arm = (a, b, w) => { const P = limb(c, [X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])], w * H, w * 0.8 * H, BLK); inner(c, P, 'rgba(255,200,110,0.5)', H * 0.01, -H * 0.006, H * 0.004); };
    arm([0.15, 0.55], [0.42, 0.56], 0.065); blob(0.46, 0.58, 0.045, 0.06, BLK);
    arm([-0.15, 0.55], [-0.28, 0.42], 0.065); blob(-0.3, 0.4, 0.05, 0.05, BLK);
    // head: ears, eye patches, the eyes, nose
    blob(-0.12, 0.85, 0.06, 0.06, BLK); blob(0.13, 0.85, 0.06, 0.06, BLK);
    blob(0.02, 0.72, 0.17, 0.15, WHT);
    for (const sd of [-1, 1]) {
      fillP(c, c => c.ellipse(X(0.02 + sd * 0.07), Y(0.74), H * 0.045, H * 0.06, sd * -0.5, 0, TAU), '#141416');
      c.fillStyle = '#2a6a2a'; c.beginPath(); c.arc(X(0.03 + sd * 0.065), Y(0.745), H * 0.018, 0, TAU); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(X(0.025 + sd * 0.065), Y(0.75), H * 0.007, 0, TAU); c.fill();
    }
    c.fillStyle = '#141416'; c.beginPath(); c.ellipse(X(0.03), Y(0.68), H * 0.03, H * 0.018, 0, 0, TAU); c.fill();
    c.strokeStyle = '#141416'; c.lineWidth = H * 0.008; c.beginPath(); c.moveTo(X(0.0), Y(0.645)); c.quadraticCurveTo(X(0.03), Y(0.625), X(0.07), Y(0.645)); c.stroke();
  }
  def('panda', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 0.42, x = sideX(g, s, 0.31), rw = g.W * 0.34, rh = g.ch * 0.14, y = g.bot - rh * 0.55;
        const ridge = art('cliff', rw, rh, (c, w, h) => paintRidge(c, w, h, 251)), po = art('po', H * 1.1, H * 1.0, c => paintPanda(c, H * 0.5, H * 0.96, H));
        const breathe = 1 + Math.sin(t * 2) * 0.008;
        c.globalAlpha = f; c.drawImage(ridge, x - rw / 2, g.bot - rh, rw, rh);
        c.save(); c.translate(x, y); c.scale(-s * breathe, breathe); c.drawImage(po, -H * 0.5, -H * 0.96, H * 1.1, H * 1.0); c.restore();
        c.globalCompositeOperation = 'lighter'; glow(c, x - s * 0.46 * H, y - 0.58 * H, H * 0.25, '#ffcf5a', (0.25 + 0.15 * Math.sin(t * 3)) * f); c.globalCompositeOperation = 'source-over'; // chi in the palm
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Lilo & Stitch — Stitch on the sand at sunset, strumming a ukulele ---------- */
  function paintStitch(c, x, y, H) { // sitting, faces us; y = sand
    const X = u => x + u * H, Y = v => y - v * H, FUR = ['#7ab0f0', '#3a78d0', '#1a3a8a'], rim = 'rgba(255,160,90,0.75)';
    const blob = (cx, cy, rx, ry, cols, rot = 0) => { const P = c => c.ellipse(X(cx), Y(cy), rx * H, ry * H, rot, 0, TAU); fillP(c, P, rad(c, X(cx - rx * 0.3), Y(cy + ry * 0.35), 0, Math.max(rx, ry) * H * 1.3, cols)); inner(c, P, 'rgba(0,10,40,0.45)', H * 0.04, H * 0.012, -H * 0.02); inner(c, P, rim, H * 0.015, -H * 0.008, H * 0.004); return P; };
    blob(-0.16, 0.06, 0.11, 0.06, FUR); blob(0.16, 0.06, 0.11, 0.06, FUR); // feet
    blob(0, 0.24, 0.22, 0.22, FUR); blob(0, 0.22, 0.13, 0.15, ['#d8ecff', '#9ac4f0', '#5a8ac8']); // body, pale belly
    // ears: wide, notched, pink inside
    for (const sd of [-1, 1]) {
      const E = c => { c.moveTo(X(sd * 0.18), Y(0.66)); c.quadraticCurveTo(X(sd * 0.42), Y(0.82), X(sd * 0.6), Y(0.62)); c.lineTo(X(sd * 0.52), Y(0.6)); if (sd < 0) { c.lineTo(X(-0.5), Y(0.66)); c.lineTo(X(-0.46), Y(0.6)); } c.quadraticCurveTo(X(sd * 0.36), Y(0.54), X(sd * 0.18), Y(0.56)); c.closePath(); };
      fillP(c, E, lin(c, X(sd * 0.18), 0, X(sd * 0.6), 0, FUR)); inner(c, E, rim, H * 0.015, -H * 0.008, H * 0.006);
      fillP(c, c => { c.moveTo(X(sd * 0.22), Y(0.63)); c.quadraticCurveTo(X(sd * 0.4), Y(0.74), X(sd * 0.52), Y(0.63)); c.quadraticCurveTo(X(sd * 0.36), Y(0.6), X(sd * 0.22), Y(0.6)); c.closePath(); }, lin(c, X(sd * 0.2), 0, X(sd * 0.5), 0, ['#c85a8a', '#f09ac0']));
    }
    blob(0, 0.58, 0.24, 0.17, FUR); // head
    for (const sd of [-1, 1]) { // big dark eyes
      c.beginPath(); c.ellipse(X(sd * 0.1), Y(0.62), H * 0.07, H * 0.06, sd * 0.3, 0, TAU); c.fillStyle = rad(c, X(sd * 0.1), Y(0.62), 0, H * 0.07, ['#3a2a3a', '#0a0610']); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(X(sd * 0.1 - 0.025), Y(0.645), H * 0.016, 0, TAU); c.fill();
    }
    c.fillStyle = rad(c, X(-0.01), Y(0.545), 0, H * 0.05, ['#5a4a7a', '#1a1430']); c.beginPath(); c.ellipse(X(0), Y(0.54), H * 0.06, H * 0.035, 0, 0, TAU); c.fill(); // nose
    c.strokeStyle = '#0a0a20'; c.lineWidth = H * 0.01; c.beginPath(); c.moveTo(X(-0.12), Y(0.49)); c.quadraticCurveTo(X(0), Y(0.44), X(0.12), Y(0.49)); c.stroke(); // grin
    // the ukulele, strummed
    const uke = c => { c.ellipse(X(0.03), Y(0.24), H * 0.1, H * 0.075, -0.4, 0, TAU); c.moveTo(X(-0.06), Y(0.3)); c.ellipse(X(-0.05), Y(0.3), H * 0.07, H * 0.055, -0.4, 0, TAU); };
    fillP(c, uke, lin(c, X(-0.1), Y(0.35), X(0.12), Y(0.15), ['#e8b070', '#b8742a', '#7a4410'])); inner(c, uke, 'rgba(60,20,0,0.5)', H * 0.015, 0, -H * 0.01);
    c.fillStyle = '#2a1404'; c.beginPath(); c.arc(X(0.01), Y(0.26), H * 0.022, 0, TAU); c.fill();
    c.strokeStyle = '#4a2808'; c.lineWidth = H * 0.03; c.beginPath(); c.moveTo(X(-0.08), Y(0.32)); c.lineTo(X(-0.3), Y(0.44)); c.stroke();
    blob(-0.2, 0.36, 0.06, 0.05, FUR); blob(0.1, 0.22, 0.06, 0.05, FUR); // paws on the neck and strings
  }
  def('stitch', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 0.3, x = g.W * (s < 0 ? 0.22 : 0.78), y = g.bot - g.ch * 0.035;
        const sand = art('sand', g.W * 0.4, g.ch * 0.1, (c, w, h) => { c.fillStyle = lin(c, 0, 0, 0, h, ['#c88a5a', '#7a4a2a', '#3a2214']); c.beginPath(); c.moveTo(0, h * 0.2); c.quadraticCurveTo(w * 0.6, h * 0.1, w, h * 0.7); c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill(); speckle(c, rng(257), 0, h * 0.2, w, h * 0.8, 400, ['rgba(255,220,170,0.3)', 'rgba(40,20,10,0.3)'], 0.4, 1.2); });
        const st = art('st', H * 1.3, H * 0.9, c => paintStitch(c, H * 0.65, H * 0.86, H));
        c.globalAlpha = f; c.save(); c.translate(s < 0 ? 0 : g.W, g.bot - g.ch * 0.1); c.scale(s < 0 ? 1 : -1, 1); c.drawImage(sand, 0, 0, g.W * 0.4, g.ch * 0.1); c.restore();
        const bob = Math.abs(Math.sin(t * 3)) * H * 0.015;
        c.drawImage(st, x - H * 0.65, y - H * 0.86 - bob, H * 1.3, H * 0.9);
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Coco — Ernesto's white skull guitar, and strings of papel picado ---------- */
  function paintSkullGuitar(c, x, y, L) { // laid along +y from the headstock (y) down to the body
    const W = L * 0.3, by = y + L * 0.72, ivory = ['#9a948a', '#e8e4dc', '#ffffff', '#d8d2c6', '#8a847a'];
    // body: two lobes and a waist
    const body = c => { c.moveTo(x, by - L * 0.14); c.bezierCurveTo(x + W * 0.55, by - L * 0.16, x + W * 0.55, by + L * 0.02, x + W * 0.38, by + L * 0.05); c.bezierCurveTo(x + W * 0.62, by + L * 0.1, x + W * 0.6, by + L * 0.28, x, by + L * 0.28); c.bezierCurveTo(x - W * 0.6, by + L * 0.28, x - W * 0.62, by + L * 0.1, x - W * 0.38, by + L * 0.05); c.bezierCurveTo(x - W * 0.55, by + L * 0.02, x - W * 0.55, by - L * 0.16, x, by - L * 0.14); c.closePath(); };
    drop(c, body, 'rgba(0,0,0,0.45)', L * 0.03, L * 0.01, L * 0.02);
    fillP(c, body, lin(c, x - W * 0.6, 0, x + W * 0.6, 0, ivory));
    inner(c, body, 'rgba(140,110,60,0.5)', L * 0.03, -L * 0.008, -L * 0.012);
    c.lineWidth = L * 0.008; c.strokeStyle = '#c8962e'; c.beginPath(); body(c); c.stroke();
    // rosette and soundhole, gold flourishes, bridge
    c.beginPath(); c.arc(x, by + L * 0.03, W * 0.15, 0, TAU); c.fillStyle = '#120c08'; c.fill();
    c.lineWidth = L * 0.01; c.strokeStyle = metal(c, x - W * 0.2, 0, x + W * 0.2, 0, GOLD); c.beginPath(); c.arc(x, by + L * 0.03, W * 0.19, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(200,150,46,0.8)'; c.lineWidth = L * 0.004; for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(x + sd * W * 0.25, by + L * 0.1); c.bezierCurveTo(x + sd * W * 0.45, by + L * 0.12, x + sd * W * 0.4, by + L * 0.2, x + sd * W * 0.2, by + L * 0.2); c.stroke(); }
    c.fillStyle = '#1a1008'; c.fillRect(x - W * 0.18, by + L * 0.17, W * 0.36, L * 0.022);
    // neck, frets, strings
    c.fillStyle = lin(c, x - W * 0.08, 0, x + W * 0.08, 0, ['#0a0806', '#2a1a10', '#0a0806']); c.fillRect(x - W * 0.075, y + L * 0.1, W * 0.15, L * 0.5);
    c.fillStyle = '#c8c0b0'; for (let i = 0; i < 12; i++) c.fillRect(x - W * 0.075, y + L * (0.13 + i * 0.038), W * 0.15, L * 0.003);
    c.strokeStyle = 'rgba(240,235,220,0.8)'; c.lineWidth = Math.max(0.5, L * 0.0016); for (let i = -2; i <= 3; i++) { c.beginPath(); c.moveTo(x + i * W * 0.022 - W * 0.01, y + L * 0.1); c.lineTo(x + i * W * 0.03 - W * 0.015, by + L * 0.18); c.stroke(); }
    // the headstock: a skull
    const sk = c => { c.ellipse(x, y + L * 0.03, W * 0.2, L * 0.075, 0, 0, TAU); };
    fillP(c, sk, rad(c, x - W * 0.05, y, 0, W * 0.25, ['#ffffff', '#e8e4dc', '#a8a296'])); inner(c, sk, 'rgba(120,100,60,0.5)', L * 0.012, 0, -L * 0.006);
    for (const sd of [-1, 1]) { c.fillStyle = '#120c08'; c.beginPath(); c.ellipse(x + sd * W * 0.075, y + L * 0.02, W * 0.055, L * 0.025, sd * 0.3, 0, TAU); c.fill(); }
    c.fillStyle = '#120c08'; c.beginPath(); c.moveTo(x, y + L * 0.045); c.lineTo(x - W * 0.025, y + L * 0.065); c.lineTo(x + W * 0.025, y + L * 0.065); c.fill();
    c.strokeStyle = '#120c08'; c.lineWidth = L * 0.004; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x + i * W * 0.03, y + L * 0.08); c.lineTo(x + i * W * 0.03, y + L * 0.098); c.stroke(); }
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { c.fillStyle = metal(c, 0, 0, W, 0, GOLD); c.beginPath(); c.arc(x + sd * W * 0.22, y + L * (-0.015 + k * 0.035), W * 0.035, 0, TAU); c.fill(); } // tuning pegs
  }
  const PAPEL = ['#ff3a8a', '#ff8a1a', '#a03aff', '#2ac8a0', '#ffd21a', '#3a8aff'];
  function paintPapel(c, w, h, col, seed) { // a cut tissue-paper flag: zigzag hem, a skull and flowers punched out
    const rnd = rng(seed);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h * 0.86); for (let i = 8; i >= 0; i--) c.lineTo(w * i / 8, h * (i % 2 ? 1 : 0.86)); c.closePath();
    c.fillStyle = lin(c, 0, 0, w, h, [col, col + 'cc']); c.fill();
    c.globalCompositeOperation = 'destination-out';
    c.beginPath(); c.ellipse(w / 2, h * 0.4, w * 0.18, h * 0.16, 0, 0, TAU); c.fill(); // a skull
    c.globalCompositeOperation = 'source-over'; c.fillStyle = col; for (const sd of [-1, 1]) { c.beginPath(); c.arc(w / 2 + sd * w * 0.07, h * 0.38, w * 0.045, 0, TAU); c.fill(); } c.fillRect(w * 0.47, h * 0.47, w * 0.06, h * 0.05);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 4; i++) { const cx = (i % 2 ? 0.85 : 0.15) * w, cy = (i < 2 ? 0.17 : 0.7) * h; for (let k = 0; k < 5; k++) { const a = k * TAU / 5; c.beginPath(); c.arc(cx + Math.cos(a) * w * 0.05, cy + Math.sin(a) * w * 0.05, w * 0.03, 0, TAU); c.fill(); } }
    for (let i = 0; i < 10; i++) { c.beginPath(); c.arc(w * (0.08 + 0.84 * i / 9), h * 0.06, w * 0.015, 0, TAU); c.fill(); }
    c.globalCompositeOperation = 'source-over'; void rnd;
  }
  def('coco', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        // papel picado strung across the top, fluttering
        const fw = g.ch * 0.075, fh = fw * 1.25, flags = PAPEL.map((col, i) => art('pp' + i, fw, fh, (c, w, h) => paintPapel(c, w, h, col, 270 + i)));
        for (const [row, y0, sag] of [[0, 0.0, 0.035], [1, 0.035, 0.05]]) {
          const n = Math.ceil(g.W / (fw * 1.25)), P = u => [u * g.W, g.top + g.ch * ((A.BAR ? 0 : 0.07) + y0 + sag * 4 * u * (1 - u))]; // full screen: hang below the studio line
          c.strokeStyle = `rgba(240,230,210,${0.6 * f})`; c.lineWidth = 1.2 * K; c.beginPath(); for (let i = 0; i <= 40; i++) { const [px, py] = P(i / 40); i ? c.lineTo(px, py) : c.moveTo(px, py); } c.stroke();
          for (let i = 0; i < n; i++) {
            const u = (i + 0.5 + row * 0.5) / n, [px, py] = P(u); if (inLogo(A, px, py + fh * 0.5, 0.92)) continue;
            c.save(); c.translate(px, py); c.rotate(Math.sin(t * 2.2 + i * 1.3 + row) * 0.12); c.globalAlpha = 0.95 * f; c.drawImage(flags[(i + row * 2) % flags.length], -fw / 2, 0, fw, fh); c.restore();
          }
        }
        // the guitar, leaning in the marigold light
        const L = g.ch * 0.78, gx = sideX(g, s, 0.3), gy = g.top + g.ch * 0.14, gt = art('guitar', L * 0.34, L * 1.04, c => paintSkullGuitar(c, L * 0.17, L * 0.04, L));
        c.globalCompositeOperation = 'lighter'; glow(c, gx, gy + L * 0.75, L * 0.5, '#ff9d1c', 0.18 * f); c.globalCompositeOperation = 'source-over';
        c.save(); c.translate(gx, gy + L * 0.5); c.rotate(s * -0.32 + Math.sin(t * 0.7) * 0.02); c.globalAlpha = f; c.drawImage(gt, -L * 0.17, -L * 0.54, L * 0.34, L * 1.04); c.restore();
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Coco — the marigold bridge from a candlelit hillside to the Land of the Dead, under wedding papel picado ---------- */
  /* Painted once: the night sky (violet to a magenta-turquoise glow at the horizon, stars, mist banks); the Land of the Dead on the
     horizon, towers of stacked, tilted blocks studded with thousands of warm windows, blurred by distance and sunk in mist, tallest on
     the right where the bridge lands; the bridge itself, a perspective arch of thousands of marigold petals rising from the near left,
     over the top of the frame and down into the city, lit on top and shaded beneath, with a soft halo; a festive hillside in front:
     drifts of marigolds, painted clay pots, clusters of candles; wedding papel picado strung across the top.
     Per frame: candles flicker, petals stream along the bridge and fall from it, gondola lights crawl along their cables, the city
     twinkles. The logo gimmick: a ribbon of petals peels off the bridge, spirals down round the monogram, the letters glow marigold,
     and the petals burst outward and flutter down. */
  const CC = { hz: 0.66, bridge: [[-0.1, 1.06], [0.16, -0.16], [0.6, -0.12], [0.81, 0.67]], gond: [[0.66, 0.44, 0.99, 0.33], [0.02, 0.47, 0.27, 0.53]] }; // horizon; bridge cubic (× W, × ch); gondola cables
  const ccBridge = (g, u) => { const [p0, p1, p2, p3] = CC.bridge, v = 1 - u, b = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
    return [g.W * (b[0] * p0[0] + b[1] * p1[0] + b[2] * p2[0] + b[3] * p3[0]), g.top + g.ch * (b[0] * p0[1] + b[1] * p1[1] + b[2] * p2[1] + b[3] * p3[1])]; };
  const ccWide = (g, u) => g.ch * (0.15 * Math.pow(1 - u, 1.6) + 0.012); // the deck narrows with distance
  const ccNorm = (g, u) => { const [x0, y0] = ccBridge(g, Math.max(0, u - 0.002)), [x1, y1] = ccBridge(g, Math.min(1, u + 0.002)), L = Math.hypot(x1 - x0, y1 - y0) || 1; return [(y1 - y0) / L, -(x1 - x0) / L]; }; // points to the sky side
  const CC_PET = [['#ff9d1c', '#b84a06'], ['#ffb733', '#c85a08'], ['#ef7d0e', '#a03a04'], ['#ffc54a', '#d06a10'], ['#e86a0a', '#8a2a02']];
  function paintCocoSky(c, g) {
    const W = g.W, Y = v => g.top + v * g.ch, rnd = rng(2017), hz = Y(CC.hz);
    c.fillStyle = lin(c, 0, 0, 0, hz, ['#120c3e', '#26186a', '#4a2490', '#8a3a9a', '#d0588a', '#ff9a6a']); c.fillRect(0, 0, W, hz);
    c.fillStyle = lin(c, 0, hz, 0, g.H, ['#a04a80', '#5a2a68', '#2e1640', '#160a20']); c.fillRect(0, hz, W, g.H - hz); // the mist sea the city stands in
    for (let i = 0; i < 420; i++) { const y = rnd() * hz * 0.8, a = (0.25 + rnd() * 0.75) * (1 - y / hz); c.fillStyle = `rgba(255,${(225 + rnd() * 30) | 0},${(220 + rnd() * 35) | 0},${a})`; c.beginPath(); c.arc(rnd() * W, y, (rnd() < 0.07 ? 1.3 : 0.6) * g.K, 0, TAU); c.fill(); }
    c.save(); c.globalCompositeOperation = 'lighter'; c.filter = `blur(${Math.max(14, g.ch * 0.05)}px)`;
    for (let i = 0; i < 14; i++) { c.fillStyle = `rgba(${pick(['120,80,200', '60,160,200', '200,90,170'])},${0.06 + rnd() * 0.06})`; c.beginPath(); c.ellipse(rnd() * W, Y(0.18 + rnd() * 0.42), g.ch * (0.3 + rnd() * 0.4), g.ch * (0.03 + rnd() * 0.04), 0, 0, TAU); c.fill(); }
    c.restore();
  }
  function paintCocoCity(c, g) { // the towers of the Land of the Dead; drawn sharp, blurred by the caller
    const W = g.W, Y = v => g.top + v * g.ch, rnd = rng(1110), hz = Y(CC.hz);
    const lights = ['#ffd27a', '#ffb04a', '#ff8ac0', '#7ae0ff', '#ffe8b0', '#ff7a4a'];
    const prof = u => { const r = sm(0.55, 0.85, u) * (1 - sm(0.97, 1.1, u)), l = sm(0.42, 0.12, u); return 0.06 + 0.3 * r + 0.18 * l + 0.03 * Math.sin(u * 40); }; // tallest round where the bridge lands
    for (const [layer, haze] of [[0, 0.55], [1, 0.25], [2, 0]]) { // three ranks, the farthest palest
      for (let x = -W * 0.02; x < W * 1.02;) { const u = x / W, w = g.ch * (0.03 + rnd() * 0.05) * (1 - layer * 0.2), top = hz - g.ch * prof(u) * (0.7 + rnd() * 0.5) * (1 - layer * 0.25);
        if (layer === 2 && u > 0.36 && u < 0.62) { x += w; continue; } // keep the near rank off the hashtag
        let y = hz + g.ch * 0.07, bx = x; const tilt = (rnd() - 0.5) * 0.06;
        while (y > top) { const bh = g.ch * (0.02 + rnd() * 0.035), bw = w * (0.7 + rnd() * 0.5); bx += (rnd() - 0.5) * w * 0.25; // a stack of blocks, each a little askew
          c.save(); c.translate(bx + bw / 2, y - bh / 2); c.rotate(tilt + (rnd() - 0.5) * 0.04);
          c.fillStyle = `rgb(${(40 + layer * 6 + haze * 70) | 0},${(20 + layer * 4 + haze * 30) | 0},${(66 + haze * 60) | 0})`; c.fillRect(-bw / 2, -bh / 2, bw, bh);
          c.fillStyle = `rgba(255,190,140,${0.12 + haze * 0.1})`; c.fillRect(-bw / 2, -bh / 2, bw, Math.max(1, g.K)); // a rim of light along each ledge
          const nw = Math.max(1, (bw / (4.5 * g.K)) | 0), nh = Math.max(1, (bh / (5.5 * g.K)) | 0);
          for (let i = 0; i < nw; i++) for (let j = 0; j < nh; j++) if (rnd() < 0.3) { c.fillStyle = pick(lights); c.globalAlpha = (0.8 + rnd() * 0.2) * (1 - haze * 0.4); c.fillRect(-bw / 2 + (i + 0.3) * bw / nw, -bh / 2 + (j + 0.35) * bh / nh, Math.max(1.2, 1.9 * g.K), Math.max(1.2, 2.3 * g.K)); }
          c.globalAlpha = 1; c.restore(); y -= bh; }
        if (rnd() < 0.3) { c.fillStyle = `rgb(${(42 + haze * 70) | 0},${(22 + haze * 30) | 0},${(70 + haze * 60) | 0})`; c.beginPath(); c.moveTo(bx + w * 0.3, y); c.lineTo(bx + w * 0.5, y - g.ch * 0.04); c.lineTo(bx + w * 0.7, y); c.fill(); } // a spire
        x += w * (0.6 + rnd() * 0.5); }
    }
  }
  function paintCocoBridge(c, g, art) { // thousands of petals laid along the perspective arch
    const rnd = rng(1953), pets = CC_PET.map(([a, b], k) => art('ccpet' + k, 64, 64, cc => paintMarigoldPetal(cc, 32, 32, 30, a, b)));
    for (let i = 0; i < 5200; i++) { const u = Math.pow(rnd(), 1.25), [x, y] = ccBridge(g, u), [nx, ny] = ccNorm(g, u), w = ccWide(g, u), d = (rnd() - 0.5) * w;
      const top = d > 0, sz = g.ch * (0.034 * Math.pow(1 - u, 1.2) + 0.005) * (0.7 + rnd() * 0.6), px = x + nx * d, py = y + ny * d;
      const far = 1 - sm(0.8, 1, u) * 0.85; c.globalAlpha = (top ? 0.97 : 0.85) * far; put(c, pets[(rnd() * pets.length) | 0], px, py, sz, sz, rnd() * TAU);
      if (!top) { c.globalAlpha = (0.25 + 0.35 * (-d / w * 2)) * far; c.fillStyle = '#4a0c10'; c.beginPath(); c.arc(px, py, sz * 0.42, 0, TAU); c.fill(); } } // the underside in shade
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'lighter'; for (let i = 0; i <= 120; i++) { const u = i / 120, [x, y] = ccBridge(g, u), [nx, ny] = ccNorm(g, u), w = ccWide(g, u); glow(c, x + nx * w * 0.3, y + ny * w * 0.3, w * 0.5, '#ffd070', 0.08); } // the lit deck
    c.globalCompositeOperation = 'source-over';
  }
  function paintCocoFore(c, g) { // a festive hillside in front: drifts of marigolds, clay pots, candles in clusters; returns the candle spots
    const W = g.W, Y = v => g.top + v * g.ch, rnd = rng(1102), K = g.K, cand = [];
    const ground = x => Y(0.86) + Math.sin(x / W * 5 + 1) * g.ch * 0.015 + Math.sin(x / W * 13) * g.ch * 0.006 - g.ch * 0.03 * Math.pow(Math.abs(x / W - 0.5) * 2, 2);
    c.fillStyle = lin(c, 0, Y(0.8), 0, g.H, ['#3a1c44', '#24102e', '#140a1c']); c.beginPath(); c.moveTo(0, g.H); for (let x = 0; x <= W; x += 6 * K) c.lineTo(x, ground(x)); c.lineTo(W, g.H); c.fill();
    c.strokeStyle = 'rgba(255,170,120,0.35)'; c.lineWidth = 1.5 * K; c.beginPath(); for (let x = 0; x <= W; x += 6 * K) x ? c.lineTo(x, ground(x)) : c.moveTo(x, ground(x)); c.stroke(); // rim light off the bridge and the city
    const pets = ['#ff9d1c', '#ffb733', '#ef7d0e', '#ffc54a', '#ff6a1a'], flower = (x, y, r) => { for (let k = 0; k < 7; k++) { const a = k * TAU / 7; c.fillStyle = pick(pets); c.beginPath(); c.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.45, r * 0.5, 0, TAU); c.fill(); } c.fillStyle = '#c04a06'; c.beginPath(); c.arc(x, y, r * 0.3, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,240,180,0.6)'; c.beginPath(); c.arc(x - r * 0.25, y - r * 0.25, r * 0.22, 0, TAU); c.fill(); };
    // clay pots of marigolds along the slope
    for (const u of [0.05, 0.17, 0.28, 0.72, 0.84, 0.95]) { const x = W * (u + (rnd() - 0.5) * 0.02), gy = ground(x) + g.ch * 0.02, s = g.ch * (0.035 + rnd() * 0.015);
      fillP(c, cc => { cc.moveTo(x - s * 0.55, gy - s); cc.lineTo(x + s * 0.55, gy - s); cc.lineTo(x + s * 0.4, gy); cc.lineTo(x - s * 0.4, gy); cc.closePath(); }, lin(c, x - s * 0.55, 0, x + s * 0.55, 0, ['#5a2410', '#c0602a', '#7a3014']));
      c.fillStyle = '#e0884a'; c.fillRect(x - s * 0.62, gy - s * 1.08, s * 1.24, s * 0.16); c.fillStyle = 'rgba(255,230,180,0.5)'; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x - s * 0.25 + k * s * 0.25, gy - s * 0.55, s * 0.05, 0, TAU); c.fill(); } // painted dots
      for (let k = 0; k < 9; k++) flower(x + (rnd() - 0.5) * s * 1.1, gy - s * (1.15 + rnd() * 0.5), s * (0.18 + rnd() * 0.1)); }
    // drifts of marigolds over the hillside, thinner under the hashtag
    for (let i = 0; i < 1300; i++) { const x = rnd() * W, u = x / W; if (u > 0.33 && u < 0.67 && rnd() < 0.6) continue; const gy = ground(x) + rnd() * g.ch * 0.09, r = (2 + rnd() * 3) * K * (0.6 + (gy - Y(0.8)) / g.ch * 3); flower(x, gy, r); }
    // candles in clusters
    for (let cl = 0; cl < 14; cl++) { const cx = W * (cl < 7 ? 0.02 + cl * 0.05 : 0.65 + (cl - 7) * 0.05) + (rnd() - 0.5) * W * 0.02;
      for (let i = 0; i < 4 + (rnd() * 3 | 0); i++) { const x = cx + (rnd() - 0.5) * g.ch * 0.06, gy = ground(x) + g.ch * (0.015 + rnd() * 0.05), h = g.ch * (0.012 + rnd() * 0.02), w = h * 0.38;
        c.fillStyle = lin(c, x - w / 2, 0, x + w / 2, 0, ['#b89870', '#e0ccaa', '#8a6a48']); c.fillRect(x - w / 2, gy - h, w, h); cand.push([x / W, (gy - h - g.top) / g.ch, h / g.ch, rnd() * 9]); } }
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.18, 0, g.bot, ['rgba(12,5,16,0)', 'rgba(12,5,16,0.5)']); c.fillRect(0, g.bot - g.ch * 0.18, W, g.ch * 0.18 + 2); // shade for the title card
    return cand;
  }
  /* wedding papel picado: tissue flags punched with a lace heart, doves' wings, rosettes and a scalloped border */
  function paintPapelBoda(c, w, h, col, seed) {
    const rnd = rng(seed), cut = fn => { c.globalCompositeOperation = 'destination-out'; c.beginPath(); fn(); c.fill(); c.globalCompositeOperation = 'source-over'; };
    c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h * 0.88); for (let i = 12; i >= 0; i--) c.lineTo(w * i / 12, h * (i % 2 ? 1 : 0.9)); c.closePath();
    c.fillStyle = lin(c, 0, 0, w * 0.6, h, [col, col, col + 'd8']); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, 0, w, h * 0.06); // the fold over the string
    const heart = (x, y, s) => { c.moveTo(x, y + s * 0.9); c.bezierCurveTo(x - s * 1.3, y + s * 0.1, x - s * 0.7, y - s * 0.9, x, y - s * 0.25); c.bezierCurveTo(x + s * 0.7, y - s * 0.9, x + s * 1.3, y + s * 0.1, x, y + s * 0.9); c.closePath(); };
    cut(() => heart(w / 2, h * 0.42, w * 0.27)); // the big heart, cut out...
    c.fillStyle = col; c.beginPath(); heart(w / 2, h * 0.42, w * 0.17); c.fill(); // ...leaving a heart inside it, joined by lace ties
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8; c.save(); c.translate(w / 2, h * 0.42); c.rotate(a); c.fillRect(w * 0.12, -w * 0.012, w * 0.16, w * 0.024); c.restore(); }
    cut(() => heart(w / 2, h * 0.42, w * 0.085));
    for (const [u, v] of [[0.16, 0.18], [0.84, 0.18], [0.16, 0.72], [0.84, 0.72]]) cut(() => { for (let k = 0; k < 6; k++) { const a = k * TAU / 6; c.moveTo(w * u + Math.cos(a) * w * 0.055 + w * 0.028, h * v + Math.sin(a) * w * 0.055); c.arc(w * u + Math.cos(a) * w * 0.055, h * v + Math.sin(a) * w * 0.055, w * 0.028, 0, TAU); } }); // rosettes
    for (const sd of [-1, 1]) cut(() => { const x = w / 2 + sd * w * 0.32, y = h * 0.44; c.moveTo(x, y); c.quadraticCurveTo(x + sd * w * 0.1, y - h * 0.12, x + sd * w * 0.02, y - h * 0.2); c.quadraticCurveTo(x - sd * w * 0.02, y - h * 0.08, x, y); }); // wing-like leaves
    for (let i = 0; i < 12; i++) cut(() => c.arc(w * (0.06 + 0.88 * i / 11), h * 0.1, w * 0.016, 0, TAU)); // the punched border
    for (let i = 0; i < 11; i++) cut(() => c.arc(w * (0.08 + 0.84 * i / 10), h * 0.84, w * 0.014, 0, TAU));
    void rnd;
  }
  def('cocoBridge', (A, o) => {
    const art = Art(A); let t = 0, next = o.first ?? 5, swirl = null, amber = 0, cand = [];
    const flow = Array.from({ length: 70 }, () => ({ u: Math.random(), sp: R(0.02, 0.05), d: R(-0.45, 0.45), ph: R(0, TAU) })), falling = [];
    const gond = CC.gond.map((c, i) => ({ u: Math.random(), sp: R(0.012, 0.02) * (i ? -1 : 1) }));
    const glowL = letterGlow('fx-cempasuchil', { halo: '#ff9d1c', fill: '#ffe2a0', blur: 16, width: 44 });
    if (import.meta.env?.DEV) { window.__coco = () => { next = 0; }; window.__cocoHold = v => { if (swirl) swirl.frozen = v; }; window.__cocoS = () => ({ next, age: swirl?.age }); }
    const pets = () => CC_PET.map(([a, b], k) => art('ccpet' + k, 64, 64, cc => paintMarigoldPetal(cc, 32, 32, 30, a, b)));
    return {
      update(dt) {
        t += dt; amber = Math.max(0, amber - dt * 0.4); const g = G(A), K = g.K;
        glowL?.set(amber * this.fa * 0.9, Math.max(0, amber * 1.2 - 0.3) * this.fa);
        for (const p of flow) { p.u += p.sp * dt; if (p.u > 1) p.u -= 1; }
        for (const q of gond) { q.u += q.sp * dt; if (q.u > 1) q.u -= 1; if (q.u < 0) q.u += 1; }
        if (!this.ending && Math.random() < dt * 2.2) { const u = R(0.04, 0.7), [x, y] = ccBridge(g, u); falling.push({ x, y, vx: R(-15, 15) * K, vy: R(15, 35) * K, rot: R(0, TAU), vr: R(-2, 2), age: 0, k: (Math.random() * 5) | 0, s: g.ch * (0.02 * (1 - u) + 0.006) }); }
        for (let i = falling.length - 1; i >= 0; i--) { const p = falling[i]; p.age += dt; p.x += (p.vx + Math.sin(p.age * 2 + p.rot) * 25 * K) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; if (p.age > 7 || p.y > g.bot) falling.splice(i, 1); }
        // the gimmick: petals peel off the bridge, spiral round the monogram, then burst
        if (!swirl && !this.ending && (next = Math.max(0, next - dt)) <= 0 && this.fa > 0.95) { next = R(12, 15); swirl = { age: 0, ps: [], spawn: 0, burst: false }; }
        if (swirl) { const s = swirl; if (!s.frozen) s.age += dt; const a = s.age, m = logoMap();
          if (!s.frozen && a < 2.2) for (s.spawn += dt * 55; s.spawn >= 1; s.spawn--) { const u = R(0.1, 0.32); s.ps.push({ u0: u, born: a, k: (Math.random() * 5) | 0, r0: R(0.85, 1.15), ph: R(0, TAU), sz: g.ch * R(0.026, 0.04), rot: R(0, TAU), vr: R(-3, 3) }); }
          if (m && !s.frozen) for (const p of s.ps) { const age = a - p.born; p.rot += p.vr * dt;
            if (!s.burst || !p.vx) { const k = sm(0, 1.6, age), [bx, by] = ccBridge(g, p.u0), ang = p.ph + age * 3.2, rr = g.ch * 0.2 * p.r0 * (1 - 0.15 * Math.sin(age * 2));
              p.x = lerp(bx, m.cx + Math.cos(ang) * rr, k); p.y = lerp(by, m.cy + Math.sin(ang) * rr * 0.85, k); } }
          if (!s.burst && a > 3.0 && m) { s.burst = true; amber = 1; for (const p of s.ps) { const ang = Math.atan2(p.y - m.cy, p.x - m.cx); p.vx = Math.cos(ang) * R(120, 260) * K; p.vy = Math.sin(ang) * R(100, 220) * K - 40 * K; }
            if (A.gpu) { A.gpu.emit('glow', { x: m.cx, y: m.cy, life: 0.9, size: g.ch * 0.7, color: '#ff9d1c', intensity: 1.0 }); for (let i = 0; i < 40; i++) A.gpu.emit('spark', { x: m.cx + R(-0.15, 0.15) * g.ch, y: m.cy + R(-0.12, 0.12) * g.ch, vx: R(-120, 120) * K, vy: R(-140, 60) * K, drag: 0.8, life: R(0.8, 1.6), size: R(1.5, 3) * K, color: pick(['#ffb733', '#ffe2a0', '#ff9d1c']), intensity: 2 * this.fa }); } }
          else if (!s.burst && a > 1.2) amber = Math.max(amber, sm(1.2, 3.0, a) * 0.55);
          if (s.burst && !s.frozen) for (const p of s.ps) { p.vy += 60 * K * dt; p.vx *= 1 - 1.4 * dt; p.vy *= 1 - 1.0 * dt; p.x += (p.vx + Math.sin(a * 2.5 + p.ph) * 20 * K) * dt; p.y += p.vy * dt; }
          if (a > 7 && !s.frozen) swirl = null; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, tag = `${g.top | 0}`, Y = v => g.top + v * g.ch;
        c.globalAlpha = f;
        c.drawImage(art('sky', g.W, g.H, cc => paintCocoSky(cc, g), tag), 0, 0, g.W, g.H);
        const city = art('city', g.W, g.H, cc => paintCocoCity(cc, g), tag);
        c.drawImage(art('city-dof', g.W, g.H, cc => { cc.filter = `blur(${Math.max(0.5, g.ch * 0.0008)}px)`; cc.drawImage(city, 0, 0, g.W, g.H); cc.filter = 'none'; cc.globalCompositeOperation = 'lighter'; cc.filter = `blur(${Math.max(4, g.ch * 0.01)}px)`; cc.globalAlpha = 0.6; cc.drawImage(city, 0, 0, g.W, g.H); cc.globalAlpha = 1; cc.filter = 'none'; cc.globalCompositeOperation = 'source-over'; const hz = g.top + g.ch * CC.hz; cc.fillStyle = lin(cc, 0, hz - g.ch * 0.07, 0, hz + g.ch * 0.1, [[0, 'rgba(200,90,150,0)'], [0.55, 'rgba(190,86,140,0.75)'], [0.8, 'rgba(160,74,128,0.8)'], [1, 'rgba(160,74,128,0)']]); cc.fillRect(0, hz - g.ch * 0.07, g.W, g.ch * 0.17); }, tag), 0, 0, g.W, g.H); // the city's own light bleeding into the mist
        // gondola lights crawling along their cables
        for (const [i, [x0, y0, x1, y1]] of CC.gond.entries()) { c.strokeStyle = `rgba(40,20,60,${0.7 * f})`; c.lineWidth = K; c.beginPath(); c.moveTo(g.W * x0, Y(y0)); c.quadraticCurveTo(g.W * (x0 + x1) / 2, Y((y0 + y1) / 2 + 0.02), g.W * x1, Y(y1)); c.stroke();
          const u = gond[i].u, v = 1 - u, gx = g.W * (v * v * x0 + 2 * v * u * (x0 + x1) / 2 + u * u * x1), gy = Y(v * v * y0 + 2 * v * u * ((y0 + y1) / 2 + 0.02) + u * u * y1);
          c.fillStyle = `rgba(30,16,40,${f})`; c.fillRect(gx - 4 * K, gy + 1 * K, 8 * K, 5 * K); c.globalCompositeOperation = 'lighter'; glow(c, gx, gy + 3 * K, 10 * K, '#ffd27a', 0.6 * f); c.globalCompositeOperation = 'source-over'; }
        // the bridge, with its halo
        const br = art('bridge', g.W, g.H, cc => paintCocoBridge(cc, g, art), tag);
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = (0.42 + 0.05 * Math.sin(t * 1.3)) * f; c.drawImage(art('bridge-halo', g.W / 4, g.H / 4, cc => { cc.filter = 'blur(5px)'; cc.drawImage(br, 0, 0, g.W / 4, g.H / 4); }, tag), 0, 0, g.W, g.H);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f; c.drawImage(br, 0, 0, g.W, g.H);
        const P = pets();
        c.globalCompositeOperation = 'lighter';
        for (const p of flow) { const [x, y] = ccBridge(g, p.u), [nx, ny] = ccNorm(g, p.u), w = ccWide(g, p.u), tw = 0.5 + 0.5 * Math.sin(t * 3 + p.ph); glow(c, x + nx * w * p.d, y + ny * w * p.d, w * 0.25 + 3 * K, '#ffe2a0', 0.35 * tw * f); } // glints running along the deck
        c.globalCompositeOperation = 'source-over';
        for (const p of falling) { c.globalAlpha = f * (1 - sm(5, 7, p.age)); put(c, P[p.k], p.x, p.y, p.s, p.s, p.rot); }
        c.globalAlpha = f;
        // the cemetery and its candles
        const fore = art('fore', g.W, g.H, cc => { cand = paintCocoFore(cc, g); }, tag); if (!cand.length) cand = paintCocoFore(document.createElement('canvas').getContext('2d'), g); c.drawImage(fore, 0, 0, g.W, g.H);
        c.globalCompositeOperation = 'lighter';
        for (const [u, v, h, ph] of cand) { const x = g.W * u, y = Y(v), fk = 0.8 + 0.2 * Math.sin(t * 11 + ph) * Math.sin(t * 3.7 + ph * 2), fh = g.ch * h * 0.9;
          const fl = Math.min(fh, g.ch * 0.016); glow(c, x, y - fl * 0.4, g.ch * 0.04, '#ff9a30', 0.16 * fk * f); c.fillStyle = `rgba(255,200,110,${0.75 * f})`; c.beginPath(); c.ellipse(x + Math.sin(t * 5 + ph) * K * 0.6, y - fl * 0.45, fl * 0.15, fl * 0.42 * fk, 0, 0, TAU); c.fill(); }
        c.globalCompositeOperation = 'source-over';
        // wedding papel picado on two strands: the back one smaller and softer; each flag sways and twists, lit through the tissue
        const PB = ['#ff3a8a', '#ff8a1a', '#a03aff', '#2ac8a0', '#ffd21a', '#3a8aff', '#ff5a5a'], halo = art('ppglow', 64, 64, cc => { cc.fillStyle = rad(cc, 32, 32, 0, 32, ['rgba(255,240,220,0.5)', 'rgba(255,240,220,0)']); cc.fillRect(0, 0, 64, 64); });
        for (const [row, y0, sag, sc, dim] of [[1, 0.03, 0.06, 0.78, 0.72], [0, 0.0, 0.045, 1, 1]]) {
          const fw = g.ch * 0.085 * sc, fh = fw * 1.3, flags = PB.map((col, i) => art(`pb${row}-${i}`, fw, fh, (cc, w, h) => { paintPapelBoda(cc, w, h, col, 300 + i); if (row) { cc.globalCompositeOperation = 'source-atop'; cc.fillStyle = 'rgba(40,20,70,0.25)'; cc.fillRect(0, 0, w, h); } }));
          const n = Math.ceil(g.W / (fw * 1.2)), P = u => [u * g.W, g.top + g.ch * ((A.BAR ? 0 : 0.07) + y0 + sag * 4 * u * (1 - u))];
          c.strokeStyle = `rgba(250,240,225,${0.7 * dim * f})`; c.lineWidth = 1.2 * K * sc; c.beginPath(); for (let i = 0; i <= 40; i++) { const [px, py] = P(i / 40); i ? c.lineTo(px, py) : c.moveTo(px, py); } c.stroke();
          for (let i = 0; i < n; i++) {
            const u = (i + 0.5 + row * 0.5) / n, [px, py] = P(u); if (inLogo(A, px, py + fh * 0.5, 0.95)) continue;
            const sw = Math.sin(t * 1.9 + i * 1.3 + row * 2) * 0.12 + Math.sin(t * 3.3 + i) * 0.04, tw = Math.cos(t * 1.4 + i * 2.1 + row) * 0.25 + 0.75; // swing; the 3D twist foreshortens it
            c.save(); c.translate(px, py); c.rotate(sw); c.scale(tw, 1);
            c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35 * dim * f; c.drawImage(halo, -fw * 0.8, -fh * 0.1, fw * 1.6, fh * 1.2); // light glowing through the tissue
            c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.95 * f; c.drawImage(flags[(i + row * 3) % flags.length], -fw / 2, 0, fw, fh);
            c.globalCompositeOperation = 'lighter'; c.globalAlpha = (0.12 + 0.12 * (1 - tw)) * f; c.drawImage(flags[(i + row * 3) % flags.length], -fw / 2, 0, fw, fh); // the sheen as it turns
            c.restore();
          }
        }
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        // the swirl of petals round the monogram
        if (swirl) { const a = swirl.age; c.globalCompositeOperation = 'source-over';
          const halo = art('ccglow', 64, 64, cc => { cc.fillStyle = rad(cc, 32, 32, 0, 32, ['rgba(255,170,60,0.9)', 'rgba(255,140,40,0.3)', 'rgba(255,120,30,0)']); cc.fillRect(0, 0, 64, 64); }), al0 = (swirl.burst ? 1 - sm(1.2, 3.8, a - 3.0) : 1) * f;
          if (al0 > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.45 * al0; for (const p of swirl.ps) if (p.x != null) c.drawImage(halo, p.x - p.sz * 1.3, p.y - p.sz * 1.3, p.sz * 2.6, p.sz * 2.6);
            c.globalCompositeOperation = 'source-over'; c.globalAlpha = al0; for (const p of swirl.ps) if (p.x != null) put(c, P[p.k], p.x, p.y, p.sz, p.sz, p.rot); } }
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      },
      dispose() { glowL?.remove(); },
    };
  });

  /* ---------- Toy Story 5 — Andy's name on the boot, the cowboy hat, the sheriff's star ---------- */
  function paintBoot(c, x, y, S) { // seen from below: the sole facing us, "ANDY" in marker
    const sole = c => { c.moveTo(x, y - S * 0.5); c.bezierCurveTo(x + S * 0.24, y - S * 0.5, x + S * 0.26, y - S * 0.1, x + S * 0.17, y + S * 0.08); c.lineTo(x + S * 0.15, y + S * 0.2); c.quadraticCurveTo(x, y + S * 0.48, x - S * 0.15, y + S * 0.2); c.lineTo(x - S * 0.17, y + S * 0.08); c.bezierCurveTo(x - S * 0.26, y - S * 0.1, x - S * 0.24, y - S * 0.5, x, y - S * 0.5); c.closePath(); };
    const shaft = c => { c.moveTo(x - S * 0.16, y + S * 0.18); c.lineTo(x + S * 0.12, y + S * 0.26); c.lineTo(x + S * 0.62, y - S * 0.12); c.quadraticCurveTo(x + S * 0.66, y - S * 0.3, x + S * 0.58, y - S * 0.42); c.quadraticCurveTo(x + S * 0.5, y - S * 0.36, x + S * 0.44, y - S * 0.44); c.quadraticCurveTo(x + S * 0.36, y - S * 0.36, x + S * 0.3, y - S * 0.38); c.closePath(); };
    fillP(c, shaft, lin(c, x, y + S * 0.2, x + S * 0.6, y - S * 0.4, ['#2a1206', '#7a3e14', '#a85a24', '#5a2a0c']));
    within(c, shaft, c => { c.strokeStyle = 'rgba(255,220,160,0.45)'; c.lineWidth = S * 0.01; c.setLineDash([S * 0.02, S * 0.015]); for (const k of [0.3, 0.55]) { c.beginPath(); c.moveTo(x + S * (0.0 + k * 0.4), y + S * (0.1 - k * 0.3)); c.quadraticCurveTo(x + S * (0.25 + k * 0.3), y - S * 0.05, x + S * (0.3 + k * 0.3), y - S * (0.1 + k * 0.4)); c.stroke(); } c.setLineDash([]); });
    inner(c, shaft, 'rgba(0,0,0,0.5)', S * 0.04, 0, -S * 0.02);
    const upper = c => { c.ellipse(x, y - S * 0.02, S * 0.29, S * 0.56, 0, 0, TAU); };
    fillP(c, upper, lin(c, x - S * 0.3, 0, x + S * 0.3, 0, ['#3a1a08', '#8a4a1a', '#5a2a0c'])); inner(c, upper, 'rgba(0,0,0,0.5)', S * 0.05, 0, -S * 0.02);
    c.save(); c.translate(x - S * 0.02, y + S * 0.42); for (let i = 0; i < 8; i++) { c.rotate(TAU / 8); c.fillStyle = metal(c, -S * 0.02, 0, S * 0.02, 0, STEEL); c.beginPath(); c.moveTo(0, -S * 0.012); c.lineTo(S * 0.07, 0); c.lineTo(0, S * 0.012); c.fill(); } c.restore(); // the spur
    fillP(c, sole, lin(c, x - S * 0.2, y - S * 0.5, x + S * 0.2, y + S * 0.4, ['#e8c898', '#c8a070', '#a07a48']));
    inner(c, sole, 'rgba(90,50,10,0.5)', S * 0.03, 0, S * 0.015);
    fillP(c, c => { c.moveTo(x - S * 0.16, y + S * 0.12); c.quadraticCurveTo(x, y + S * 0.08, x + S * 0.16, y + S * 0.12); c.lineTo(x + S * 0.14, y + S * 0.22); c.quadraticCurveTo(x, y + S * 0.44, x - S * 0.14, y + S * 0.22); c.closePath(); }, lin(c, 0, y + S * 0.1, 0, y + S * 0.4, ['#6a3a14', '#3a1a08'])); // the heel
    c.save(); c.translate(x, y - S * 0.18); c.rotate(-0.08); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `700 ${S * 0.16}px "Marker Felt", "Comic Sans MS", Inter, sans-serif`; c.fillStyle = '#141008'; c.fillText('ANDY', 0, 0); c.restore();
  }
  function paintHat(c, x, y, S) { // brown cowboy hat: pinched crown, curled brim, stitched band
    const brim = c => { c.moveTo(x - S * 0.5, y - S * 0.02); c.quadraticCurveTo(x - S * 0.55, y - S * 0.14, x - S * 0.46, y - S * 0.12); c.quadraticCurveTo(x, y + S * 0.08, x + S * 0.46, y - S * 0.12); c.quadraticCurveTo(x + S * 0.55, y - S * 0.14, x + S * 0.5, y - S * 0.02); c.quadraticCurveTo(x, y + S * 0.18, x - S * 0.5, y - S * 0.02); c.closePath(); };
    const crown = c => { c.moveTo(x - S * 0.27, y - S * 0.02); c.quadraticCurveTo(x - S * 0.3, y - S * 0.4, x - S * 0.12, y - S * 0.42); c.quadraticCurveTo(x, y - S * 0.32, x + S * 0.12, y - S * 0.42); c.quadraticCurveTo(x + S * 0.3, y - S * 0.4, x + S * 0.27, y - S * 0.02); c.closePath(); };
    const felt = (x0, x1) => lin(c, x0, 0, x1, 0, ['#3a2210', '#8a5a30', '#b07a44', '#6a4220', '#2a1808']);
    fillP(c, crown, felt(x - S * 0.3, x + S * 0.3)); inner(c, crown, 'rgba(30,15,0,0.6)', S * 0.04, 0, -S * 0.02);
    fillP(c, c => c.rect(x - S * 0.28, y - S * 0.1, S * 0.56, S * 0.07), lin(c, 0, y - S * 0.1, 0, y - S * 0.03, ['#3a2a1a', '#1a120a']));
    c.strokeStyle = 'rgba(230,210,170,0.6)'; c.setLineDash([S * 0.015, S * 0.012]); c.lineWidth = S * 0.006; c.beginPath(); c.moveTo(x - S * 0.27, y - S * 0.065); c.lineTo(x + S * 0.27, y - S * 0.065); c.stroke(); c.setLineDash([]);
    fillP(c, brim, felt(x - S * 0.55, x + S * 0.55)); inner(c, brim, 'rgba(255,220,170,0.4)', S * 0.02, 0, S * 0.012);
  }
  function paintSheriff(c, x, y, R0) { // six-point star with ball tips, SHERIFF across a ring
    const P = c => { for (let i = 0; i < 12; i++) { const r = i % 2 ? R0 * 0.55 : R0, a = -Math.PI / 2 + (i * Math.PI) / 6; i ? c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); };
    drop(c, P, 'rgba(0,0,0,0.4)', R0 * 0.08, R0 * 0.03, R0 * 0.05);
    fillP(c, P, lin(c, x - R0, y - R0, x + R0, y + R0, GOLD)); inner(c, P, 'rgba(255,245,200,0.8)', R0 * 0.05, R0 * 0.02, R0 * 0.03); inner(c, P, 'rgba(60,35,0,0.7)', R0 * 0.06, -R0 * 0.02, -R0 * 0.03);
    for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 3, bx = x + Math.cos(a) * R0, by = y + Math.sin(a) * R0; c.beginPath(); c.arc(bx, by, R0 * 0.1, 0, TAU); c.fillStyle = rad(c, bx - R0 * 0.03, by - R0 * 0.03, 0, R0 * 0.1, ['#fff1bd', '#c8962e', '#5a3c0c']); c.fill(); }
    c.beginPath(); c.arc(x, y, R0 * 0.42, 0, TAU); c.lineWidth = R0 * 0.03; c.strokeStyle = '#6a4a10'; c.stroke();
    c.font = `800 ${R0 * 0.17}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#4a3008'; c.fillText('SHERIFF', x, y + R0 * 0.02);
    spec(c, x - R0 * 0.3, y - R0 * 0.35, R0 * 0.2, R0 * 0.08, -0.6, 0.7);
  }
  def('toyBits', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, S = g.ch * 0.36, ft = fontsTag();
        const boot = art('boot', S * 1.1, S * 1.2, c => paintBoot(c, S * 0.35, S * 0.6, S), ft), hat = art('hat', S * 1.2, S * 0.7, c => paintHat(c, S * 0.6, S * 0.5, S)), badge = art('badge', S * 0.9, S * 0.9, c => paintSheriff(c, S * 0.45, S * 0.45, S * 0.38), ft);
        const bx = sideX(g, s, 0.28), by = g.bot - S * 0.55;
        c.globalAlpha = f; contact(c, bx, g.bot - S * 0.02, S * 0.4, S * 0.05, 0.4);
        c.save(); c.translate(bx - S * 0.12, by); c.rotate(0.2 + Math.sin(t * 0.8) * 0.03); c.globalAlpha = f; c.drawImage(boot, -S * 0.35, -S * 0.6, S * 1.1, S * 1.2); c.restore(); // never mirrored: the name must read
        put(c, hat, bx - s * S * 0.25, g.top + g.ch * 0.24 + Math.sin(t * 1.1) * g.ch * 0.01, S * 1.2, S * 0.7, -s * 0.15 + Math.sin(t * 0.9) * 0.05, 1, 1, f);
        const sx = sideX(g, -s, 0.3), sy = g.cy + Math.sin(t * 1.2) * g.ch * 0.02, tilt = Math.cos(t * 0.9) * 0.3;
        put(c, badge, sx, sy, S * 0.9, S * 0.9, tilt * 0.3, Math.cos(Math.sin(t * 0.6) * 0.5), 1, f);
        if ((t % 4) < 0.5) { c.globalCompositeOperation = 'lighter'; star4(c, sx + S * 0.2, sy - S * 0.25, S * 0.18, f * Math.sin((t % 4) / 0.5 * Math.PI)); c.globalCompositeOperation = 'source-over'; }
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Beauty and the Beast — the castle ballroom at night ----------
     Only a backdrop, so the logo stays the star: gilded walls, arched moonlit windows and drapes over a marble
     floor that mirrors them, painted once, then blurred and dimmed (darkest behind the monogram). */
  function paintBallroom(c, w, h) {
    const rnd = rng(1991), hz = h * 0.62, N = 5, bay = w / N;
    const GILT = ['#3a2208', '#8a5c1c', '#d8a848', '#fff0b0', '#c89038', '#6a4410'];
    // the wall: warm gilded plaster in candlelight, darker up into the vault
    c.fillStyle = lin(c, 0, 0, 0, hz, ['#0e0703', '#24140a', '#40260e', '#583614']); c.fillRect(0, 0, w, hz);
    c.fillStyle = rad(c, w / 2, hz * 0.5, 0, w * 0.6, ['rgba(255,190,110,0.32)', 'rgba(255,170,90,0.1)', 'rgba(0,0,0,0)']); c.fillRect(0, 0, w, hz);
    // carved wall panels with gilt mouldings under the windows' sills
    for (let i = 0; i < N; i++) {
      const cx = (i + 0.5) * bay, ww = bay * 0.46, top = hz * 0.2, bot = hz * 0.9, ar = ww / 2, fr = bay * 0.035;
      const arch = (c, e) => { c.moveTo(cx - ww / 2 - e, bot + e * 0.5); c.lineTo(cx - ww / 2 - e, top + ar); c.arc(cx, top + ar, ar + e, Math.PI, TAU); c.lineTo(cx + ww / 2 + e, bot + e * 0.5); c.closePath(); };
      fillP(c, c => arch(c, fr), lin(c, cx - ww, 0, cx + ww, 0, GILT));
      inner(c, c => arch(c, fr), 'rgba(40,20,0,0.7)', fr * 0.8, 0, 0);
      const win = c => arch(c, 0);
      fillP(c, win, lin(c, 0, top, 0, bot, ['#8fb4e0', '#c8c8dc', '#f4d0a8', '#ffc488', '#ffb070'])); // a golden-hour sky beyond
      within(c, win, c => {
        c.fillStyle = rad(c, cx + ww * 0.2, bot - (bot - top) * 0.2, 0, ww * 0.9, ['rgba(255,240,200,0.9)', 'rgba(255,210,150,0.35)', 'rgba(255,200,140,0)']); c.fillRect(cx - ww / 2, top, ww, bot - top); // the low sun
        c.fillStyle = '#7a6a80'; c.beginPath(); c.moveTo(cx - ww / 2, bot); // the far forest, hazy in the sun
        for (let k = 0; k <= 10; k++) { const x = cx - ww / 2 + ww * k / 10; c.lineTo(x, bot - (bot - top) * (0.14 + 0.1 * rnd())); c.lineTo(x + ww / 20, bot - (bot - top) * (0.08 + 0.04 * rnd())); }
        c.lineTo(cx + ww / 2, bot); c.fill();
        c.fillStyle = 'rgba(255,236,200,0.5)'; c.fillRect(cx - ww / 2, bot - (bot - top) * 0.06, ww, (bot - top) * 0.06); // sunlit snow
        c.fillStyle = lin(c, cx - ww / 2, top, cx + ww / 2, bot, ['rgba(190,210,255,0.22)', 'rgba(190,210,255,0)', 'rgba(255,190,120,0.08)']); c.fillRect(cx - ww / 2, top, ww, bot - top);
        c.strokeStyle = 'rgba(120,80,30,0.85)'; c.lineWidth = Math.max(1, ww * 0.03); c.beginPath(); c.moveTo(cx, top); c.lineTo(cx, bot);
        for (let k = 1; k < 6; k++) { const y = top + ar + (bot - top - ar) * k / 6; c.moveTo(cx - ww / 2, y); c.lineTo(cx + ww / 2, y); }
        c.moveTo(cx - ar * 0.6, top + ar); c.arc(cx, top + ar, ar * 0.6, Math.PI, TAU);
        for (let k = 1; k < 4; k++) { const a = Math.PI + (k / 4) * Math.PI; c.moveTo(cx, top + ar); c.lineTo(cx + Math.cos(a) * ar, top + ar + Math.sin(a) * ar); }
        c.stroke();
      });
      // heavy velvet drapes, swagged and tied back
      for (const sd of [-1, 1]) {
        const dx = cx + sd * (ww / 2 + fr * 0.4), dw = bay * 0.11, t0 = top - h * 0.05, tie = lerp(top, bot, 0.62);
        const D = c => { c.moveTo(dx - dw / 2, t0); c.lineTo(dx + dw / 2, t0); c.bezierCurveTo(dx + dw * 0.4, tie - h * 0.1, dx + sd * dw * 0.1, tie - h * 0.02, dx + sd * dw * 0.15, tie); c.bezierCurveTo(dx + sd * dw * 0.3, tie + h * 0.05, dx + sd * dw * 0.6, bot - h * 0.02, dx + sd * dw * 0.55, bot + h * 0.03); c.lineTo(dx - sd * dw * 0.1, bot + h * 0.03); c.bezierCurveTo(dx - sd * dw * 0.05, bot - h * 0.06, dx - sd * dw * 0.12, tie + h * 0.04, dx - sd * dw * 0.1, tie); c.bezierCurveTo(dx - dw * 0.4, tie - h * 0.08, dx - dw * 0.5, t0 + h * 0.1, dx - dw / 2, t0); c.closePath(); };
        fillP(c, D, lin(c, dx - dw / 2, 0, dx + dw / 2, 0, ['#2a0604', '#6a1608', '#a8381a', '#7a200c', '#2a0604']));
        within(c, D, c => { c.lineWidth = dw * 0.07; for (let k = 1; k < 5; k++) { c.strokeStyle = k % 2 ? 'rgba(0,0,0,0.4)' : 'rgba(255,150,90,0.2)'; c.beginPath(); c.moveTo(dx - dw / 2 + dw * k / 5, t0); c.quadraticCurveTo(dx + sd * dw * 0.05, tie, dx - dw / 2 + dw * k / 5 + sd * dw * 0.3, bot + h * 0.03); c.stroke(); } });
        inner(c, D, 'rgba(0,0,0,0.65)', dw * 0.25, 0, 0);
        c.fillStyle = metal(c, dx - dw * 0.2, 0, dx + dw * 0.2, 0, GILT); c.fillRect(dx + sd * dw * 0.15 - dw * 0.22, tie - h * 0.006, dw * 0.44, h * 0.012); // gold tie-back
      }
    }
    // gilded pilasters between the bays, capitals and bases
    for (let i = 0; i <= N; i++) {
      const x = i * bay, pw = bay * 0.07, y0 = hz * 0.12;
      c.fillStyle = metal(c, x - pw / 2, 0, x + pw / 2, 0, ['#2a1806', '#6a4818', '#b8883a', '#f0d890', '#a87830', '#3a2408']); c.fillRect(x - pw / 2, y0, pw, hz - y0);
      c.strokeStyle = 'rgba(40,20,0,0.6)'; c.lineWidth = pw * 0.06; for (const u of [-0.25, 0, 0.25]) { c.beginPath(); c.moveTo(x + u * pw, y0 + h * 0.03); c.lineTo(x + u * pw, hz - h * 0.03); c.stroke(); } // fluting
      for (const [yy, hh] of [[y0, h * 0.03], [hz - h * 0.025, h * 0.025]]) { c.fillStyle = metal(c, x - pw, 0, x + pw, 0, GILT); c.fillRect(x - pw * 0.75, yy, pw * 1.5, hh); }
    }
    // the cornice and vault above
    c.fillStyle = lin(c, 0, 0, 0, hz * 0.12, ['#5a3a1a', '#8a6030', '#b8884a']); c.fillRect(0, 0, w, hz * 0.12);
    for (const [y, lw] of [[hz * 0.1, 3], [hz * 0.115, 1.5], [hz * 0.06, 1]]) { c.strokeStyle = metal(c, 0, 0, w, 0, ['#5a3a10', '#e0b050', '#7a5018', '#f0d080', '#5a3a10']); c.lineWidth = lw * (h / 600); c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.fillStyle = 'rgba(240,200,110,0.5)'; for (let x = 0; x < w; x += h * 0.012) c.fillRect(x, hz * 0.085, h * 0.006, hz * 0.012); // dentils
    // the marble floor: polished, a perspective inlay, everything mirrored in it
    c.fillStyle = lin(c, 0, hz, 0, h, ['#c8a070', '#a07848', '#6a4a28']); c.fillRect(0, hz, w, h - hz);
    c.save(); c.beginPath(); c.rect(0, hz, w, h - hz); c.clip();
    c.globalAlpha = 0.5; c.setTransform(c.getTransform().scale(1, -1).translate(0, -2 * hz)); // mirror the wall into the floor
    c.drawImage(c.canvas, 0, 0, c.canvas.width, hz * dpr(c), 0, 0, w, hz);
    c.restore();
    c.fillStyle = lin(c, 0, hz, 0, h, ['rgba(220,180,120,0.25)', 'rgba(150,104,56,0.45)', 'rgba(80,50,24,0.6)']); c.fillRect(0, hz, w, h - hz); // fade the reflection with depth
    const vx = w / 2, vy = hz - h * 1.2;
    c.strokeStyle = 'rgba(230,190,110,0.16)'; c.lineWidth = Math.max(1, h * 0.002);
    for (let i = -16; i <= 16; i++) { const bx = w / 2 + i * w * 0.09; c.beginPath(); c.moveTo(vx + (bx - vx) * ((hz - vy) / (h - vy)), hz); c.lineTo(bx, h); c.stroke(); }
    for (let k = 1; k < 9; k++) { const y = hz + (h - hz) * Math.pow(k / 9, 1.7); c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    speckle(c, rnd, 0, hz, w, h - hz, (w * (h - hz)) / 260, ['rgba(255,230,190,0.05)', 'rgba(0,0,0,0.12)'], 0.5, 2.5); // marble veining specks
    c.fillStyle = lin(c, 0, hz, 0, hz + h * 0.05, ['rgba(255,210,150,0.25)', 'rgba(255,210,150,0)']); c.fillRect(0, hz, w, h * 0.05); // sheen at the skirting
    c.fillStyle = metal(c, 0, 0, w, 0, ['#3a2408', '#b88838', '#5a3a10', '#d8a848', '#3a2408']); c.fillRect(0, hz - h * 0.008, w, h * 0.01); // skirting
    // moonbeams through the windows, slanting across the floor
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < N; i++) {
      const cx = (i + 0.5) * bay, ww = bay * 0.42, sl = w * 0.08;
      c.fillStyle = lin(c, cx, hz * 0.3, cx + sl, h, ['rgba(255,200,130,0.16)', 'rgba(255,190,120,0.1)', 'rgba(255,190,120,0)']);
      c.beginPath(); c.moveTo(cx - ww / 2, hz * 0.35); c.lineTo(cx + ww / 2, hz * 0.35); c.lineTo(cx + ww * 0.8 + sl, h); c.lineTo(cx - ww * 0.8 + sl, h); c.closePath(); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  }
  def('ballroom', A => {
    const art = Art(A);
    return {
      update() {},
      draw() {
        const g = G(A), c = pen(A);
        // the hall is only a backdrop: painted once, thrown out of focus and dimmed, darkest behind the logo
        const soft = art('hallSoft', g.W, g.ch, (c, w, h) => {
          const sharp = art('hall', w, h, paintBallroom);
          c.filter = `blur(${Math.max(2, h * 0.006)}px)`; c.drawImage(sharp, 0, 0, w, h); c.filter = 'none';
          c.fillStyle = 'rgba(40,20,8,0.12)'; c.fillRect(0, 0, w, h);
          c.save(); c.translate(w / 2, h * 0.47); c.scale(1, 0.62);
          c.fillStyle = rad(c, 0, 0, 0, w * 0.36, ['rgba(30,14,6,0.6)', 'rgba(30,14,6,0.36)', 'rgba(30,14,6,0)']); c.fillRect(-w, -h * 2, w * 2, h * 4);
          c.restore();
          c.fillStyle = lin(c, 0, 0, 0, h, ['rgba(30,14,6,0.3)', 'rgba(30,14,6,0)', 'rgba(30,14,6,0)', 'rgba(30,14,6,0.25)']); c.fillRect(0, 0, w, h);
        });
        c.globalAlpha = this.fa; c.drawImage(soft, 0, g.top, g.W, g.ch); c.globalAlpha = 1;
      },
    };
  });

  /* ---------- The Odyssey — a gold Greek-key frieze framing the storm ---------- */
  function paintMeander(c, w, h) { // one band of the key pattern, gold on a dark ground
    c.fillStyle = lin(c, 0, 0, 0, h, ['#1a140a', '#2a2010', '#1a140a']); c.fillRect(0, 0, w, h);
    const u = h * 0.16, col = lin(c, 0, 0, 0, h, ['#fff1bd', '#c8962e', '#7a5414']);
    c.strokeStyle = col; c.lineWidth = u * 0.9; c.lineCap = 'butt'; c.lineJoin = 'miter';
    c.beginPath(); c.moveTo(0, u * 0.6); c.lineTo(w, u * 0.6); c.moveTo(0, h - u * 0.6); c.lineTo(w, h - u * 0.6); c.stroke();
    c.beginPath();
    for (let x0 = 0; x0 < w; x0 += u * 5) { const b = h - u * 1.6, tp = u * 1.6; c.moveTo(x0, b); c.lineTo(x0 + u * 4, b); c.lineTo(x0 + u * 4, tp); c.lineTo(x0 + u, tp); c.lineTo(x0 + u, b - u * 2); c.lineTo(x0 + u * 2.6, b - u * 2); c.lineTo(x0 + u * 2.6, tp + u * 1.6); }
    c.stroke();
  }
  def('greekKey', A => {
    const art = Art(A);
    return {
      update() {},
      draw() {
        const g = G(A), c = pen(A), f = this.fa, h = g.ch * 0.045, band = art('band', g.W, h, (c, w, hh) => paintMeander(c, w, hh));
        c.globalAlpha = 0.9 * f; c.drawImage(band, 0, g.top, g.W, h); c.save(); c.translate(0, g.bot); c.scale(1, -1); c.drawImage(band, 0, 0, g.W, h); c.restore(); c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Project Hail Mary — the ship: a long hull, the spinning crew module on its tether ---------- */
  function paintHailMary(c, x, y, L) { // pointing +x
    const hull = c => { c.moveTo(x + L * 0.5, y); c.lineTo(x + L * 0.38, y - L * 0.05); c.lineTo(x - L * 0.3, y - L * 0.06); c.lineTo(x - L * 0.42, y - L * 0.09); c.lineTo(x - L * 0.5, y - L * 0.09); c.lineTo(x - L * 0.5, y + L * 0.09); c.lineTo(x - L * 0.42, y + L * 0.09); c.lineTo(x - L * 0.3, y + L * 0.06); c.lineTo(x + L * 0.38, y + L * 0.05); c.closePath(); };
    fillP(c, hull, lin(c, 0, y - L * 0.09, 0, y + L * 0.09, ['#f2f6fb', '#aab4c2', '#5d6674', '#2a2f36']));
    within(c, hull, c => { c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = L * 0.003; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(x - L * 0.3 + i * L * 0.055, y - L * 0.07); c.lineTo(x - L * 0.3 + i * L * 0.055, y + L * 0.07); c.stroke(); } c.fillStyle = '#c8962e'; c.fillRect(x - L * 0.5, y - L * 0.09, L * 0.1, L * 0.18); }); // gold foil on the engine section
    c.fillStyle = rad(c, x - L * 0.52, y, 0, L * 0.08, ['#ffffff', '#ff6a8a', 'rgba(255,60,100,0)']); c.beginPath(); c.arc(x - L * 0.52, y, L * 0.08, 0, TAU); c.fill(); // Astrophage drive glowing infrared
    c.fillStyle = '#0a1420'; for (let i = 0; i < 3; i++) c.fillRect(x + L * (0.1 + i * 0.07), y - L * 0.015, L * 0.03, L * 0.03);
  }
  def('hailMary', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, L = g.ch * 0.34, x = sideX(g, -s, 0.3), y = g.bot - g.ch * 0.22 + Math.sin(t * 0.5) * g.ch * 0.01;
        const ship = art('ship', L * 1.2, L * 0.3, c => paintHailMary(c, L * 0.62, L * 0.15, L));
        c.save(); c.translate(x, y); c.rotate(-0.18 * s); c.scale(s, 1); c.globalAlpha = f; c.drawImage(ship, -L * 0.62, -L * 0.15, L * 1.2, L * 0.3);
        // the crew module spinning on its tether
        const a = t * 1.2, r = L * 0.28, mx = Math.cos(a) * r, my = Math.sin(a) * r * 0.3;
        c.strokeStyle = 'rgba(200,210,225,0.6)'; c.lineWidth = 1.2 * K; c.beginPath(); c.moveTo(mx, my); c.lineTo(-mx, -my); c.stroke();
        for (const k of [1, -1]) { c.fillStyle = lin(c, k * mx - L * 0.04, 0, k * mx + L * 0.04, 0, STEEL); c.beginPath(); c.ellipse(k * mx, k * my, L * 0.045, L * 0.035, 0, 0, TAU); c.fill(); }
        c.restore();
        c.globalCompositeOperation = 'lighter'; glow(c, x - s * L * 0.6, y + L * 0.1 * s * 0.18, L * 0.3, '#ff4a6a', 0.3 * f); c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Sinners — red eyes watching from the dark past the fires; the blues runs into the monogram ---------- */
  function paintResonator(c, x, y, L) { // laid along +y from the headstock
    const W = L * 0.32, by = y + L * 0.72;
    const body = c => { c.moveTo(x, by - L * 0.14); c.bezierCurveTo(x + W * 0.55, by - L * 0.16, x + W * 0.55, by + L * 0.02, x + W * 0.38, by + L * 0.05); c.bezierCurveTo(x + W * 0.62, by + L * 0.1, x + W * 0.6, by + L * 0.28, x, by + L * 0.28); c.bezierCurveTo(x - W * 0.6, by + L * 0.28, x - W * 0.62, by + L * 0.1, x - W * 0.38, by + L * 0.05); c.bezierCurveTo(x - W * 0.55, by + L * 0.02, x - W * 0.55, by - L * 0.16, x, by - L * 0.14); c.closePath(); };
    fillP(c, body, lin(c, x - W * 0.6, 0, x + W * 0.6, 0, STEEL)); inner(c, body, 'rgba(255,140,60,0.6)', L * 0.02, -L * 0.01, 0);
    within(c, body, c => { c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = L * 0.002; for (let i = 0; i < 30; i++) { c.beginPath(); c.moveTo(x - W, by - L * 0.15 + i * L * 0.015); c.lineTo(x + W, by - L * 0.15 + i * L * 0.015); c.stroke(); } });
    c.beginPath(); c.arc(x, by + L * 0.1, W * 0.28, 0, TAU); c.fillStyle = rad(c, x - W * 0.08, by + L * 0.06, 0, W * 0.28, ['#ffffff', '#b8c0cc', '#4a525e']); c.fill(); // the cone cover
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = L * 0.003; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; c.beginPath(); c.moveTo(x + Math.cos(a) * W * 0.08, by + L * 0.1 + Math.sin(a) * W * 0.08); c.lineTo(x + Math.cos(a) * W * 0.26, by + L * 0.1 + Math.sin(a) * W * 0.26); c.stroke(); }
    for (const dy of [-0.06, -0.1]) { c.fillStyle = '#1a1c20'; for (let k = -2; k <= 2; k++) { c.beginPath(); c.arc(x + k * W * 0.08 + (dy < -0.08 ? W * 0.04 : 0), by + L * dy, W * 0.025, 0, TAU); c.fill(); } } // f-hole screens
    c.fillStyle = lin(c, x - W * 0.08, 0, x + W * 0.08, 0, ['#0a0806', '#3a2412', '#0a0806']); c.fillRect(x - W * 0.075, y + L * 0.1, W * 0.15, L * 0.5);
    c.fillStyle = '#d8d0c0'; for (let i = 0; i < 12; i++) c.fillRect(x - W * 0.075, y + L * (0.13 + i * 0.038), W * 0.15, L * 0.003);
    c.fillStyle = lin(c, x - W * 0.12, 0, x + W * 0.12, 0, ['#1a0c04', '#4a2a10', '#1a0c04']); c.beginPath(); c.moveTo(x - W * 0.12, y + L * 0.1); c.lineTo(x - W * 0.1, y); c.lineTo(x + W * 0.1, y); c.lineTo(x + W * 0.12, y + L * 0.1); c.fill();
    c.strokeStyle = 'rgba(240,235,220,0.7)'; c.lineWidth = Math.max(0.5, L * 0.0016); for (let i = -2; i <= 3; i++) { c.beginPath(); c.moveTo(x + i * W * 0.022 - W * 0.01, y + L * 0.02); c.lineTo(x + i * W * 0.03 - W * 0.015, by + L * 0.2); c.stroke(); }
  }
  /* a music note in warm light: 0 quarter, 1 eighth, 2 beamed pair, 3 sixteenth — drawn into a 100×100 box */
  function paintNote(c, k) {
    const head = (x, y) => { c.save(); c.translate(x, y); c.rotate(-0.4); c.beginPath(); c.ellipse(0, 0, 13, 9, 0, 0, TAU); c.fill(); c.restore(); };
    const stem = (x, y0, y1) => c.fillRect(x - 2.2, y1, 4.4, y0 - y1);
    const flag = (x, y) => { c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + 4, y + 14, x + 22, y + 18, x + 16, y + 38); c.bezierCurveTo(x + 18, y + 24, x + 8, y + 20, x, y + 16); c.closePath(); c.fill(); };
    c.fillStyle = '#fff4dc';
    if (k === 2) { head(30, 76); head(70, 66); stem(41, 74, 22); stem(81, 64, 12); c.beginPath(); c.moveTo(39, 18); c.lineTo(83, 8); c.lineTo(83, 18); c.lineTo(39, 28); c.closePath(); c.fill(); return; }
    head(42, 76); stem(53, 74, 14);
    if (k >= 1) flag(53, 14); if (k === 3) flag(53, 30);
  }
  def('sinnersBits', (A, o) => {
    let t = 0, next = o.first ?? 5, song = null, amber = 0; const art = Art(A), FX = [-1, 1];
    const eyes = Array.from({ length: 4 }, (_, i) => ({ u: [0.08, 0.2, 0.8, 0.92][i], v: R(0.12, 0.34), ph: R(0, 9) }));
    const glowL = letterGlow('fx-blues', { halo: '#ff8a30', fill: '#fff0d0', blur: 16, width: 44 });
    if (import.meta.env?.DEV) { window.__blues = () => { next = 0; }; window.__bluesAt = a => { song = mkSong(); song.age = a; song.frozen = true; }; window.__bluesHold = v => { if (song) song.frozen = v; }; window.__bluesS = () => ({ next, age: song?.age, n: song?.notes.length, burst: !!song?.burst }); }
    const mkSong = () => ({ age: 0, notes: [], spawn: 0, burst: null, hit: false });
    // a five-line staff ribbon from the fire's crown up to the monogram, waving as the tune runs along it
    const staff = (g, m, sd) => { const p0 = [g.cx + sd * g.W * 0.36, g.bot - g.ch * 0.42], p2 = [m.cx + sd * g.ch * 0.16, m.cy + g.ch * 0.02], p1 = [lerp(p0[0], p2[0], 0.35), g.top + g.ch * 0.05];
      return (u, line) => { const v = 1 - u, x = v * v * p0[0] + 2 * v * u * p1[0] + u * u * p2[0], y = v * v * p0[1] + 2 * v * u * p1[1] + u * u * p2[1];
        const dx = 2 * (v * (p1[0] - p0[0]) + u * (p2[0] - p1[0])), dy = 2 * (v * (p1[1] - p0[1]) + u * (p2[1] - p1[1])), L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
        const off = (line * g.ch * 0.011 + Math.sin(u * 9 - t * 3.2 + sd) * g.ch * 0.018) * Math.sin(Math.PI * Math.min(1, u * 1.15)); return [x + nx * off, y + ny * off, Math.atan2(dy, dx)]; }; };
    return {
      update(dt) {
        t += dt; amber = Math.max(0, amber - dt * 0.45); const g = G(A), K = g.K;
        glowL?.set(amber * this.fa * 0.9, Math.max(0, amber * 1.3 - 0.35) * this.fa);
        if (!song && !this.ending && (next = Math.max(0, next - dt)) <= 0 && this.fa > 0.95) { next = R(11, 14); song = mkSong(); }
        if (!song) return;
        if (!song.frozen) song.age += dt; const a = song.age, m = logoMap();
        if (!song.frozen && a > 0.5 && a < 2.6) for (song.spawn += dt * 9; song.spawn >= 1; song.spawn--) song.notes.push({ sd: pick(FX), u: 0, sp: R(0.42, 0.6), line: R(-2, 2), k: (Math.random() * 4) | 0, sz: R(0.04, 0.055), wob: R(0, TAU) });
        for (let i = song.notes.length - 1; i >= 0; i--) { const n = song.notes[i]; if (!song.frozen) n.u += n.sp * dt; if (n.u >= 1) { song.notes.splice(i, 1); amber = Math.min(1, amber + 0.12); if (m && A.gpu) A.gpu.emit('spark', { x: m.cx + R(-0.12, 0.12) * g.ch, y: m.cy + R(-0.1, 0.1) * g.ch, vx: R(-40, 40) * K, vy: -R(20, 80) * K, drag: 0.6, life: R(0.6, 1.2), size: R(1.5, 3) * K, color: pick(['#ffb040', '#ffe0a0']), intensity: 2 * this.fa }); } }
        if (!song.hit && a > 3.0 && m) { song.hit = true; amber = 1; song.burst = Array.from({ length: 14 }, (_, i) => { const ang = -Math.PI / 2 + (i / 13 - 0.5) * Math.PI * 1.5; return { x: m.cx + Math.cos(ang) * g.ch * 0.2, y: m.cy + Math.sin(ang) * g.ch * 0.17, vx: Math.cos(ang) * R(120, 220) * K, vy: Math.sin(ang) * R(100, 190) * K, k: (Math.random() * 4) | 0, sz: R(0.03, 0.05), rot: R(-0.4, 0.4), vr: R(-0.8, 0.8) }; });
          if (A.gpu) A.gpu.emit('glow', { x: m.cx, y: m.cy, life: 0.8, size: g.ch * 0.6, color: '#ff9a40', intensity: 1.0 }); }
        if (song.burst && !song.frozen) for (const b of song.burst) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= 25 * K * dt; b.vx *= 1 - 0.6 * dt; b.vy *= 1 - 0.6 * dt; b.rot += b.vr * dt; }
        if (a > 6.2 && !song.frozen) song = null;
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa;
        c.globalCompositeOperation = 'lighter';
        for (const e of eyes) { // vampire eyes open, blink, close again
          const ph = (t + e.ph) % 9, open = sm(0, 0.4, ph) * (1 - sm(3.6, 4, ph)) * ((ph % 2.3) > 2.15 ? 0.1 : 1);
          if (open <= 0) continue;
          const ex = e.u * g.W, ey = g.top + e.v * g.ch, sp = g.ch * 0.022;
          for (const sd of [-1, 1]) { glow(c, ex + sd * sp, ey, g.ch * 0.03, '#ff1a1a', 0.7 * open * f); c.fillStyle = `rgba(255,${80 + 100 * open | 0},${60},${open * f})`; c.beginPath(); c.ellipse(ex + sd * sp, ey, g.ch * 0.008, g.ch * 0.004 * open + 0.5, sd * 0.15, 0, TAU); c.fill(); }
        }
        const m = song && logoMap();
        if (m) { const a = song.age, grow = sm(0, 1.4, a), fade = 1 - sm(3.0, 4.2, a), notes = [0, 1, 2, 3].map(k => art('note' + k, 100, 100, cc => paintNote(cc, k)));
          // the staff ribbons, drawn in from the fires and fading once the chord lands
          for (const sd of FX) { const S = staff(g, m, sd); for (let ln = -2; ln <= 2; ln++) { c.strokeStyle = `rgba(255,170,80,${0.32 * fade * f})`; c.lineWidth = 1.3 * g.K; c.beginPath(); for (let i = 0; i <= 40; i++) { const u = (i / 40) * grow, [x, y] = S(u, ln); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
            const [hx, hy] = S(grow, 0); if (grow < 1) glow(c, hx, hy, g.ch * 0.05, '#ffb050', 0.6 * f); }
          // notes riding the staff toward the monogram
          for (const n of song.notes) { if (n.u > grow) continue; const S = staff(g, m, n.sd), [x, y] = S(n.u, n.line), s = g.ch * n.sz, al = sm(0, 0.08, n.u) * (1 - sm(0.88, 1, n.u)) * f;
            glow(c, x, y, s * 1.2, '#ff8a30', 0.35 * al); c.globalAlpha = al; c.save(); c.translate(x, y); c.rotate(Math.sin(t * 3 + n.wob) * 0.25); c.drawImage(notes[n.k], -s / 2, -s / 2, s, s); c.restore(); c.globalAlpha = 1; }
          // the chord lands: notes burst out of the letters and float up into the dark
          if (song.burst) { const ba = song.age - 3.0, al = (1 - sm(1.2, 3.0, ba)) * f; for (const b of song.burst) { const s = g.ch * b.sz; glow(c, b.x, b.y, s * 1.3, '#ff8a30', 0.35 * al); c.globalAlpha = al; c.save(); c.translate(b.x, b.y); c.rotate(b.rot); c.drawImage(notes[b.k], -s / 2, -s / 2, s, s); c.restore(); c.globalAlpha = 1; } } }
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      },
      dispose() { glowL?.remove(); },
    };
  });

  /* ---------- Hoppers — the robot beaver on its log by the pond ---------- */
  function paintBeaver(c, x, y, H) { // sits on a log, faces +x
    const X = u => x + u * H, Y = v => y - v * H, fur = ['#c8945a', '#7a4a20', '#3a200c'];
    const blob = (cx, cy, rx, ry, cols, rot = 0) => { const P = c => c.ellipse(X(cx), Y(cy), rx * H, ry * H, rot, 0, TAU); fillP(c, P, rad(c, X(cx - rx * 0.3), Y(cy + ry * 0.35), 0, Math.max(rx, ry) * H * 1.3, cols)); inner(c, P, 'rgba(255,230,160,0.55)', H * 0.015, -H * 0.008, H * 0.006); inner(c, P, 'rgba(20,10,0,0.45)', H * 0.04, H * 0.01, -H * 0.02); return P; };
    // log
    const log = c => c.rect(X(-0.6), Y(0.12), H * 1.2, H * 0.14);
    fillP(c, log, lin(c, 0, Y(0.12), 0, Y(-0.02), ['#6a4a2a', '#3a2412', '#1a0c04'])); within(c, log, c => grain(c, rng(283), X(-0.6), Y(0.12), H * 1.2, H * 0.14, 14, 'rgba(0,0,0,0.4)', 1, 0.01));
    c.beginPath(); c.ellipse(X(0.6), Y(0.05), H * 0.04, H * 0.07, 0, 0, TAU); c.fillStyle = rad(c, X(0.6), Y(0.05), 0, H * 0.07, ['#d8b080', '#8a6034']); c.fill();
    // the flat tail, scaled
    const tail = c => c.ellipse(X(-0.32), Y(0.16), H * 0.16, H * 0.06, -0.25, 0, TAU);
    fillP(c, tail, lin(c, X(-0.48), 0, X(-0.16), 0, ['#1a1a1e', '#3a3a42', '#1a1a1e'])); within(c, tail, c => { c.strokeStyle = 'rgba(120,200,255,0.35)'; c.lineWidth = H * 0.004; for (let i = -6; i <= 6; i++) { c.beginPath(); c.moveTo(X(-0.5 + i * 0.03), Y(0.08)); c.lineTo(X(-0.44 + i * 0.03), Y(0.24)); c.stroke(); } });
    blob(-0.05, 0.34, 0.22, 0.2, fur); // body
    blob(0.18, 0.52, 0.13, 0.11, fur); // head
    blob(0.1, 0.62, 0.035, 0.03, fur); blob(0.22, 0.64, 0.03, 0.028, fur); // ears
    blob(0.3, 0.48, 0.06, 0.045, ['#b88050', '#6a4018', '#3a200c']); // muzzle
    c.fillStyle = '#f4ecd8'; c.fillRect(X(0.305), Y(0.45), H * 0.025, H * 0.04); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(X(0.317), Y(0.45), H * 0.002, H * 0.04); // buck teeth
    c.fillStyle = '#1a0c06'; c.beginPath(); c.ellipse(X(0.345), Y(0.5), H * 0.016, H * 0.012, 0, 0, TAU); c.fill();
    blob(0.06, 0.24, 0.05, 0.035, fur); blob(0.18, 0.3, 0.04, 0.05, fur, 0.4); // paws
    // the tell: a seam of panels on the head and a glowing camera eye
    c.strokeStyle = 'rgba(30,20,10,0.5)'; c.lineWidth = H * 0.004; c.beginPath(); c.arc(X(0.18), Y(0.52), H * 0.09, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    c.beginPath(); c.arc(X(0.22), Y(0.56), H * 0.03, 0, TAU); c.fillStyle = '#0a0a10'; c.fill(); c.beginPath(); c.arc(X(0.22), Y(0.56), H * 0.017, 0, TAU); c.fillStyle = rad(c, X(0.22), Y(0.56), 0, H * 0.017, ['#ffffff', '#5ad8ff', '#0a4a8a']); c.fill();
  }
  def('beaver', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 0.4, x = sideX(g, s, 0.3), y = g.bot - g.ch * 0.06;
        const pond = art('pond', g.W * 0.45, g.ch * 0.1, (c, w, h) => { c.fillStyle = lin(c, 0, 0, 0, h, ['rgba(40,70,50,0)', 'rgba(30,60,50,0.8)', '#0e2018']); c.beginPath(); c.ellipse(w / 2, h, w / 2, h, 0, Math.PI, TAU); c.fill(); c.strokeStyle = 'rgba(255,240,190,0.25)'; c.lineWidth = 1.5; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(w * (0.2 + i * 0.1), h * (0.4 + i % 2 * 0.2)); c.lineTo(w * (0.28 + i * 0.1), h * (0.4 + i % 2 * 0.2)); c.stroke(); } });
        const bv = art('beaver', H * 1.3, H * 0.75, c => paintBeaver(c, H * 0.62, H * 0.7, H));
        c.globalAlpha = f; c.drawImage(pond, x - g.W * 0.225, g.bot - g.ch * 0.1, g.W * 0.45, g.ch * 0.1);
        c.save(); c.translate(x, y); c.scale(-s, 1); c.drawImage(bv, -H * 0.62, -H * 0.7 - Math.abs(Math.sin(t * 1.5)) * H * 0.006, H * 1.3, H * 0.75); c.restore();
        const blink = (t % 4) > 3.8 ? 0.2 : 1; c.globalCompositeOperation = 'lighter'; glow(c, x - s * 0.22 * H, y - 0.56 * H, H * 0.07, '#5ad8ff', 0.8 * blink * f); c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Everything Everywhere — two rocks with googly eyes, sitting on the cliff edge ---------- */
  def('googlyRocks', A => {
    let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, r = g.ch * 0.1, rock = art('rock', r * 2.6, r * 2.6, c => paintRock(c, r * 1.3, r * 1.3, r)), er = r * 0.24, eye = art('eye', er * 2.6, er * 2.6, c => paintGoogly(c, er * 1.3, er * 1.3, er)), dome = art('dome', er * 2.6, er * 2.6, c => paintGooglyDome(c, er * 1.3, er * 1.3, er));
        const cliff = art('cliff', g.W, g.ch * 0.12, (c, w, h) => { c.fillStyle = lin(c, 0, 0, 0, h, ['#4a3a30', '#2a201a', '#120c08']); c.beginPath(); c.moveTo(0, h * 0.4); c.quadraticCurveTo(w * 0.15, h * 0.2, w * 0.3, h * 0.45); c.lineTo(w * 0.7, h * 0.8); c.quadraticCurveTo(w * 0.85, h * 0.2, w, h * 0.35); c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill(); });
        c.globalAlpha = f; c.drawImage(cliff, 0, g.bot - g.ch * 0.12, g.W, g.ch * 0.12);
        for (const [u, sc, ph] of [[0.12, 1, 0], [0.87, 0.85, 2]]) {
          const x = u * g.W, y = g.bot - g.ch * 0.09 - r * sc * 0.7, rr = r * sc;
          c.drawImage(rock, x - rr * 1.3, y - rr * 1.3, rr * 2.6, rr * 2.6);
          for (const sd of [-1, 1]) {
            const ex = x + sd * rr * 0.3, ey = y - rr * 0.25, k = sc;
            c.drawImage(eye, ex - er * 1.3 * k, ey - er * 1.3 * k, er * 2.6 * k, er * 2.6 * k);
            const jig = t * 6 + ph + sd; c.fillStyle = `rgba(10,10,12,${f})`; c.beginPath(); c.arc(ex + Math.sin(jig) * er * 0.15 * k, ey + er * 0.35 * k + Math.abs(Math.cos(jig)) * er * 0.06 * k, er * 0.5 * k, 0, TAU); c.fill();
            c.drawImage(dome, ex - er * 1.3 * k, ey - er * 1.3 * k, er * 2.6 * k, er * 2.6 * k);
          }
        }
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Mr. & Mrs. Smith — the couple back to back, pistols raised, in the dark beyond the scope ---------- */
  function paintAgent(c, x, y, H, dress) { // faces +x, pistol held up in both hands beside the face
    const X = u => x + u * H, Y = v => y - v * H, fill = lin(c, X(-0.15), Y(1), X(0.15), Y(0), ['#5a1a1e', '#2e0c10', '#120608']);
    const body = c => {
      if (dress) { // long hair, a fitted dress flaring to the floor
        c.moveTo(X(-0.06), Y(0.82)); c.quadraticCurveTo(X(-0.1), Y(0.7), X(-0.08), Y(0.56)); c.quadraticCurveTo(X(-0.12), Y(0.4), X(-0.16), Y(0.0)); c.lineTo(X(0.14), Y(0.0)); c.quadraticCurveTo(X(0.08), Y(0.36), X(0.07), Y(0.56)); c.quadraticCurveTo(X(0.1), Y(0.7), X(0.07), Y(0.82)); c.closePath();
        c.moveTo(X(0.04), Y(0.94)); c.quadraticCurveTo(X(-0.1), Y(1.0), X(-0.1), Y(0.86)); c.quadraticCurveTo(X(-0.14), Y(0.72), X(-0.1), Y(0.62)); c.lineTo(X(-0.02), Y(0.8)); c.closePath();
      } else { // suit: square shoulders, the jacket's flare, trouser legs
        c.moveTo(X(-0.13), Y(0.82)); c.lineTo(X(0.12), Y(0.82)); c.lineTo(X(0.1), Y(0.46)); c.lineTo(X(0.07), Y(0.44)); c.lineTo(X(0.08), Y(0.0)); c.lineTo(X(0.02), Y(0.0)); c.lineTo(X(0.0), Y(0.4)); c.lineTo(X(-0.02), Y(0.0)); c.lineTo(X(-0.09), Y(0.0)); c.lineTo(X(-0.08), Y(0.44)); c.lineTo(X(-0.11), Y(0.46)); c.closePath();
      }
      c.moveTo(X(0.05), Y(0.9)); c.ellipse(X(0), Y(0.9), H * 0.05, H * 0.065, 0, 0, TAU); // head
      // both arms up, hands together by the cheek, the pistol pointing skyward
      c.moveTo(X(-0.08), Y(0.8)); c.lineTo(X(0.02), Y(0.7)); c.lineTo(X(0.09), Y(0.86)); c.lineTo(X(0.06), Y(0.9)); c.lineTo(X(0.0), Y(0.78)); c.lineTo(X(-0.06), Y(0.84)); c.closePath();
      c.moveTo(X(0.1), Y(0.8)); c.lineTo(X(0.12), Y(0.86)); c.lineTo(X(0.08), Y(0.9)); c.lineTo(X(0.06), Y(0.86)); c.closePath();
      c.rect(X(0.06), Y(1.08), H * 0.028, H * 0.2); c.rect(X(0.055), Y(0.9), H * 0.05, H * 0.03);
    };
    c.save(); c.filter = `blur(${H * 0.05 * dpr(c)}px)`; c.globalAlpha = 0.6; fillP(c, body, 'rgba(255,40,40,0.6)'); c.restore(); // red light bleeding round the edges
    fillP(c, body, fill);
    inner(c, body, 'rgba(255,80,70,0.95)', H * 0.008, -H * 0.006, H * 0.002);
    inner(c, body, 'rgba(255,60,60,0.35)', H * 0.03, -H * 0.012, 0);
  }
  def('smiths', A => {
    const art = Art(A);
    return {
      update() {},
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 0.62;
        const her = art('her', H * 0.5, H * 1.25, c => paintAgent(c, H * 0.25, H * 1.2, H, true)), him = art('him', H * 0.5, H * 1.25, c => paintAgent(c, H * 0.25, H * 1.2, H, false));
        c.globalCompositeOperation = 'lighter';
        for (const [u, sd] of [[0.1, -1], [0.9, 1]]) { // backlight, and the laser sights sweeping the dark
          const gx = u * g.W, mx = gx - sd * H * 0.075, my = g.bot - H * 1.08, a = -Math.PI / 2 + sd * (0.25 + 0.2 * Math.sin(this.t = (this.t || 0) + 0.004)) ;
          glow(c, gx, g.bot - H * 0.55, H * 0.6, '#ff2a2a', 0.18 * f);
          c.strokeStyle = lin(c, mx, my, mx + Math.cos(a) * g.ch, my + Math.sin(a) * g.ch, [`rgba(255,40,40,${0.7 * f})`, 'rgba(255,40,40,0)']); c.lineWidth = 2 * g.K; c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + Math.cos(a) * g.ch, my + Math.sin(a) * g.ch); c.stroke();
        }
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        c.save(); c.translate(g.W * 0.1, g.bot); c.scale(-1, 1); c.drawImage(her, -H * 0.25, -H * 1.2, H * 0.5, H * 1.25); c.restore(); // each faces outward, guarding the other's back
        c.drawImage(him, g.W * 0.9 - H * 0.25, g.bot - H * 1.2, H * 0.5, H * 1.25);
        c.globalAlpha = 1;
      },
    };
  });

  /* =================================================================
     ATMOSPHERE — small GPU layers a film adds next to its big effect
     (fx: [['door'], ['motes', {…}]]). They fade with the reel and do
     nothing in the 2D fallback unless noted.
     ================================================================= */
  const AREA = (g, a) => [g.W * a[0], g.top + g.ch * a[1], g.W * a[2], g.top + g.ch * a[3]];
  const noop = { update() {}, draw() {} };

  /* drifting dust / pollen / fireflies (twinkle) */
  def('motes', (A, o) => {
    if (!A.gpu) return noop;
    const cols = o.colors || ['#ffe2b0'], area = o.area || [0, 0, 1, 1], sz = o.size || [5, 10];
    return {
      update(dt) {
        if (this.ending) return;
        const g = G(A), K = g.K, [x0, y0, x1, y1] = AREA(g, area);
        for (let i = every(this, 'm', o.rate ?? 4, dt); i-- > 0;) {
          const x = R(x0, x1), y = R(y0, y1);
          if (inLogo(A, x, y, 0.85)) continue;
          const life = o.twinkle ? R(0.8, 2) : R(3, 6);
          A.gpu.emit('glow', { x, y, vx: R(-8, 8) * K, vy: -(o.rise ?? 8) * K * R(0.3, 1.2), turb: 14 * K, life, size: R(sz[0], sz[1]) * K * 3, color: pick(cols), intensity: (o.intensity ?? 1.1) * this.fa });
        }
      },
      draw() {},
    };
  });

  /* rain streaks lit by the scene (neon city, storm at sea) with splashes */
  def('neonRain', (A, o) => {
    if (!A.gpu) return noop;
    const cols = o.colors || ['#bcd0dc'], slant = o.slant ?? -0.12;
    return {
      update(dt) {
        if (this.ending) return;
        const g = G(A), K = g.K;
        for (let i = every(this, 'r', o.rate ?? 160, dt); i-- > 0;) {
          const v = R(1500, 2100) * K, x = R(-0.05, 1.15) * g.W, life = (g.ch * R(0.7, 1.05)) / v;
          A.gpu.emit('spark', { x, y: g.top - 20, vx: v * slant, vy: v, life, size: R(0.8, 1.4) * K, color: pick(cols), intensity: (o.intensity ?? 0.9) * this.fa });
        }
        for (let i = every(this, 's', (o.rate ?? 160) * 0.15, dt); i-- > 0;) A.gpu.emit('glow', { x: R(0, 1) * g.W, y: g.bot - R(0, 0.04) * g.ch, life: R(0.12, 0.25), size: R(8, 16) * K, color: pick(cols), intensity: 0.8 * this.fa });
      },
      draw() {},
    };
  });

  /* out-of-focus city / festival lights */
  def('bokehCity', (A, o) => {
    if (!A.gpu) return noop;
    const cols = o.colors || ['#ffd59a', '#ff9ac8', '#9fd4ff'];
    return {
      update(dt) {
        if (this.ending) return;
        const g = G(A), K = g.K;
        for (let i = every(this, 'b', o.rate ?? 2.2, dt); i-- > 0;) {
          const x = R(0, 1) * g.W, y = g.top + R(0.05, 0.95) * g.ch;
          if (inLogo(A, x, y, 1.05)) continue;
          A.gpu.emit('glow', { x, y, vx: R(-6, 6) * K, vy: R(-4, 4) * K, life: R(5, 9), size: g.ch * R(0.06, 0.16), color: pick(cols), intensity: (o.intensity ?? 0.55) * this.fa });
        }
      },
      draw() {},
    };
  });

  /* falling ash with a few glowing embers (battlefields, the snap's dust) */
  def('ash', (A, o) => {
    if (!A.gpu) return noop;
    return {
      update(dt) {
        if (this.ending) return;
        const g = G(A), K = g.K;
        for (let i = every(this, 'a', o.rate ?? 8, dt); i-- > 0;) {
          const ember = Math.random() < (o.embers ?? 0.3), x = R(-0.05, 1.05) * g.W, y = g.top + R(-0.05, 0.4) * g.ch;
          if (ember) A.gpu.emit('spark', { x, y, vx: R(-30, 30) * K, vy: R(20, 60) * K, turb: 30 * K, drag: 0.2, life: R(4, 7), size: R(1.5, 3) * K, color: pick(['#ff8a3a', '#ffb04a']), intensity: 2.2 * this.fa });
          else A.gpu.emit('smoke', { x, y, vx: R(-25, 25) * K, vy: R(25, 70) * K, turb: 35 * K, drag: 0.1, life: R(5, 8), size0: R(4, 9) * K, size1: R(4, 9) * K, color: o.color || '#8a8478', intensity: 0.9 * this.fa });
        }
      },
      draw() {},
    };
  });

  /* twinkling stars across the sky */
  def('stars', (A, o) => {
    if (!A.gpu) return noop;
    return {
      update(dt) {
        if (this.ending) return;
        const g = G(A), K = g.K;
        for (let i = every(this, 's', o.rate ?? 14, dt); i-- > 0;) {
          const x = R(0, 1) * g.W, y = g.top + R(0, o.depth ?? 0.75) * g.ch;
          if (inLogo(A, x, y, 1)) continue;
          A.gpu.emit('glow', { x, y, life: R(1.5, 4), size: R(6, 14) * K, color: pick(o.colors || ['#ffffff', '#cfe6ff', '#ffe6c0']), intensity: R(0.8, 1.6) * this.fa });
        }
      },
      draw() {},
    };
  });

  /* quick star-shaped glints (sequins, sparkle, light on water) */
  /* brightLogo: the logo treatment for a scene on a bright set (pair with `bright: true`): a soft daylight glow behind the monogram
     instead of a dark veil, and a light drop-shadow on the letters so they still read. o.glow tints the glow, o.ink the shadow. */
  def('brightLogo', (A, o) => {
    const logoEl = typeof document !== 'undefined' && document.querySelector('.logo'), gc = o.glow || '#fff8e2', ink = o.ink || '24,40,70', a0 = o.a ?? 0.24;
    let lastF = '', lastN = '', mapTag = '', lm = null;
    return {
      update() { if (logoEl) { const fs = `drop-shadow(0 1px 2px rgba(${ink},${(0.5 * this.fa).toFixed(2)})) drop-shadow(0 0 9px rgba(255,246,222,0.35))`; if (fs !== lastF || logoEl.style.filter !== lastN) { logoEl.style.filter = (lastF = fs); lastN = logoEl.style.filter; } } }, // re-set it if another effect borrowed the filter
      draw() {
        const g = G(A), c = pen(A, 'screen'), f = this.fa, tag = `${g.top | 0}x${g.W}`;
        if (mapTag !== tag) { lm = logoMap(); mapTag = tag; } if (!lm) return;
        c.translate(lm.cx, lm.cy); c.scale(1.35, 1); const gr = lm.h * 0.9;
        c.fillStyle = rad(c, 0, 0, 0, gr, [rgba(gc, a0 * f), [0.45, rgba(gc, a0 * 0.5 * f)], rgba(gc, 0)]); c.fillRect(-gr, -gr, gr * 2, gr * 2);
      },
      dispose() { if (logoEl) logoEl.style.filter = ''; },
    };
  });
  def('glints', (A, o) => {
    if (!A.gpu) return noop;
    const area = o.area || [0, 0, 1, 1];
    return {
      update(dt) {
        if (this.ending) return;
        const g = G(A), K = g.K, [x0, y0, x1, y1] = AREA(g, area);
        for (let i = every(this, 'g', o.rate ?? 5, dt); i-- > 0;) {
          const x = R(x0, x1), y = R(y0, y1), c = pick(o.colors || ['#ffffff']);
          if (inLogo(A, x, y, 0.95)) continue;
          A.gpu.emit('glow', { x, y, life: R(0.35, 0.7), size: R(10, 22) * K, color: c, intensity: 2.2 * this.fa });
          for (const a of [0, Math.PI / 2]) A.gpu.emit('spark', { x, y, vx: Math.cos(a) * 0.01, vy: Math.sin(a) * 0.01, life: R(0.35, 0.6), size: R(14, 26) * K, color: c, intensity: 2.4 * this.fa });
        }
      },
      draw() {},
    };
  });

  /* Harry Potter: the Great Hall's floating candles */
  def('candles', A => {
    let t = 0, flames = null;
    const cs = Array.from({ length: 11 }, (_, i) => ({ u: (i + 0.5) / 11 + R(-0.025, 0.025), v: R(0.05, 0.26), ph: R(0, TAU), h: R(0.8, 1.2) }));
    const pos = (g, c) => [c.u * g.W, g.top + c.v * g.ch + Math.sin(t * 0.7 + c.ph) * g.ch * 0.012];
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K;
        if (!A.gpu) return;
        if (!flames) flames = cs.map(() => A.gpu.flame({ palette: 'fire', speed: 1.6, shape: 1.3, intensity: 1.3 }));
        cs.forEach((c, i) => { const [x, y] = pos(g, c), hh = g.ch * 0.07 * c.h; flames[i].set({ x, y: y - hh / 2, w: 14 * K, h: 34 * K, alpha: this.fa * (inLogo(A, x, y, 1.05) ? 0 : 1) }); });
        for (let i = every(this, 'g', 20, dt); i-- > 0;) { const c = pick(cs), [x, y] = pos(g, c); if (!inLogo(A, x, y, 1.05)) A.gpu.emit('glow', { x, y: y - g.ch * 0.07 * c.h / 2 - 10 * K, life: 0.4, size: 60 * K, color: '#ffc46a', intensity: 0.45 * this.fa }); }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        for (const cd of cs) {
          const [x, y] = pos(g, cd), hh = g.ch * 0.07 * cd.h, w = 8 * K;
          if (inLogo(A, x, y, 1.05)) continue;
          c.globalAlpha = f;
          c.fillStyle = lin(c, x - w, 0, x + w, 0, ['#b8a88a', '#f4ead2', '#d8c8a8']); c.fillRect(x - w / 2, y - hh / 2, w, hh);
          c.fillStyle = '#f8f0dc'; c.beginPath(); c.ellipse(x, y - hh / 2, w / 2, 2 * K, 0, 0, TAU); c.fill();
          c.fillStyle = 'rgba(248,240,220,0.9)'; c.fillRect(x - w / 2, y - hh / 2, 2.5 * K, hh * 0.35);
          if (!A.gpu) { c.globalCompositeOperation = 'lighter'; glow(c, x, y - hh / 2 - 8 * K, 22 * K, '#ffc46a', 0.8 * f); c.globalCompositeOperation = 'source-over'; }
        }
        c.globalAlpha = 1;
      },
      dispose() { flames?.forEach(fl => fl.remove()); flames = null; },
    };
  });

  /* drifting blossom petals (Kung Fu Panda's peach tree) — 2D sprites, works without WebGL too */
  def('petalsFall', (A, o) => {
    const ps = []; let acc = 0;
    return {
      update(dt) {
        const g = G(A), K = g.K;
        acc += dt * (o.rate ?? 2);
        while (acc >= 1 && !this.ending) { acc--; ps.push({ x: R(-0.05, 1.05) * g.W, y: g.top - 20, vx: R(10, 40) * K, vy: R(30, 60) * K, rot: R(0, TAU), vr: R(-2, 2), ph: R(0, TAU), s: R(14, 24) * K, c: pick(o.colors || ['#f9b7c9', '#ffd1dc']) }); }
        for (let i = ps.length - 1; i >= 0; i--) { const p = ps[i]; p.x += (p.vx + Math.sin(p.y * 0.01 + p.ph) * 30 * K) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; if (p.y > g.bot + 30) ps.splice(i, 1); }
      },
      draw() {
        const c = pen(A), f = this.fa;
        for (const p of ps) blit(c, A.sprite({ s: 'blossom', c: p.c }, 64), p.x, p.y, p.s, p.rot, Math.cos(p.y * 0.02 + p.ph), f);
      },
    };
  });

  /* =================================================================
     shared: light on the monogram
     ================================================================= */
  /* logoMap(): the logo's viewBox → screen (CSS px, same space as the canvas); the monogram's centre and size. */
  function logoMap() {
    const r = typeof document !== 'undefined' && document.querySelector('.logo')?.getBoundingClientRect(); if (!r || !r.width) return null;
    const s = Math.min(r.width / 1290, r.height / 1150), ox = r.left + (r.width - 1290 * s) / 2, oy = r.top + (r.height - 1150 * s) / 2;
    const X = vx => ox + (vx + 30) * s, Y = vy => oy + (vy + 30) * s;
    return { s, X, Y, cx: X(615), cy: Y(545), w: 1230 * s, h: 1090 * s };
  }
  /* letterGlow(): an SVG overlay on the three letter paths: a blurred halo stroke and a solid fill, each with its own opacity. */
  function letterGlow(cls, { halo = '#ffffff', fill = '#ffffff', blur = 16, width = 46 } = {}) {
    const NS = 'http://www.w3.org/2000/svg', host = typeof document !== 'undefined' && document.querySelector('.props'); if (!host) return null;
    const el = (tag, at, p) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); p?.appendChild(e); return e; };
    const id = `${cls}-blur`, root = el('g', { class: cls }, host);
    root.innerHTML = `<defs><filter id="${id}" filterUnits="userSpaceOnUse" x="-200" y="-200" width="1700" height="1500"><feGaussianBlur stdDeviation="${blur}"/></filter></defs>`;
    const ds = ['mN', 'mTs', 'mTb'].map(i => document.getElementById(i)?.getAttribute('d')).filter(Boolean);
    const haloG = el('g', { filter: `url(#${id})`, opacity: 0 }, root); ds.forEach(d => el('path', { d, fill: 'none', stroke: halo, 'stroke-width': width }, haloG));
    const fillG = el('g', { opacity: 0 }, root); ds.forEach(d => el('path', { d, fill }, fillG));
    let lh = -1, lf = -1;
    return {
      root, haloG, fillG,
      set(h, f = h) { h = +clamp(h, 0, 1).toFixed(3); f = +clamp(f, 0, 1).toFixed(3); if (h !== lh) haloG.setAttribute('opacity', (lh = h)); if (f !== lf) fillG.setAttribute('opacity', (lf = f)); },
      remove() { root.remove(); },
    };
  }

  /* =================================================================
     15  Dungeons & Dragons: Honor Among Thieves — the High Sun Games maze in Neverwinter at golden hour
     ================================================================= */
  /* Seen from high in the stands: a stone labyrinth fills the arena floor, the low sun behind the far stands throws
     long shadows toward us and gilds the wall tops; Neverwinter's castle stands hazy against the sky on the right.
     Painted once: sky, sun, castle, stands, sand with every static shadow; the maze walls in two depth layers.
     Per frame: god rays, banners on the stand rim, one row of walls whose sections sink into the floor and rise
     again (the maze shifts, as in the film), dust in the light.
     The logo gimmick: a twenty-sided die of light tumbles around the monogram, lands on 20, and gilds the letters. */
  const MZ = { F: 0.9, hy: 0.3, cam: 40, Z0: 130, s: 30, nx: 24, nz: 14, h: 10, t: 2.6, kd: 1 };
  function mazeGeo(g) {
    const F = g.W * MZ.F, HY = g.top + g.ch * MZ.hy, P = (X, Y, Z) => [g.cx + X * F / Z, HY + (MZ.cam - Y) * F / Z];
    const X0 = -MZ.nx * MZ.s / 2, Z1 = MZ.Z0 + MZ.nz * MZ.s;
    return { F, HY, P, X0, Z1 };
  }
  let MAZE = null; // the wall sections, built once
  function mazeSegs() {
    if (MAZE) return MAZE;
    const { nx, nz, s, t, Z0 } = MZ, X0 = -nx * s / 2, rnd = rng(2023);
    const E = [], S = []; // E[i][k]: wall east of cell (i,k); S[i][k]: wall on the far (+z) side of (i,k)
    for (let i = 0; i < nx; i++) { E.push(new Array(nz).fill(true)); S.push(new Array(nz).fill(true)); }
    const seen = new Set(), stack = [[(nx / 2) | 0, 0]]; seen.add(`${(nx / 2) | 0},0`);
    while (stack.length) { // recursive backtracker
      const [i, k] = stack[stack.length - 1], nb = [];
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = k + dk; if (a >= 0 && a < nx && b >= 0 && b < nz && !seen.has(`${a},${b}`)) nb.push([a, b, di, dk]); }
      if (!nb.length) { stack.pop(); continue; }
      const [a, b, di, dk] = nb[(rnd() * nb.length) | 0];
      if (di === 1) E[i][k] = false; if (di === -1) E[a][b] = false; if (dk === 1) S[i][k] = false; if (dk === -1) S[a][b] = false;
      seen.add(`${a},${b}`); stack.push([a, b]);
    }
    const segs = [];
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const x = X0 + i * s, z = Z0 + k * s;
      if (E[i][k] && (i === nx - 1 || rnd() > 0.12)) segs.push({ x0: x + s - t / 2, x1: x + s + t / 2, z0: z - t / 2, z1: z + s + t / 2 });
      if (S[i][k] && (k === nz - 1 || rnd() > 0.12)) segs.push({ x0: x - t / 2, x1: x + s + t / 2, z0: z + s - t / 2, z1: z + s + t / 2 });
      if (k === 0 && rnd() > 0.5) segs.push({ x0: x - t / 2, x1: x + s + t / 2, z0: z - t / 2, z1: z + t / 2 }); // a ragged near edge
      if (i === 0) segs.push({ x0: x - t / 2, x1: x + t / 2, z0: z - t / 2, z1: z + s + t / 2 });
    }
    for (const q of segs) { q.zc = (q.z0 + q.z1) / 2; q.xc = (q.x0 + q.x1) / 2; q.h = MZ.h * (0.92 + rnd() * 0.16); }
    segs.sort((a, b) => b.zc - a.zc || Math.abs(b.xc) - Math.abs(a.xc)); // far to near, outside in
    const lo = MZ.Z0 + MZ.kd * s - 1, hi = lo + s;
    const band = segs.filter(q => q.zc >= lo && q.zc < hi);
    const movers = band.filter(q => Math.abs(q.xc) > 25 && Math.abs(q.xc) < 95).slice(0, 4);
    movers.forEach((q, i) => { q.mv = { ph: i * 2.3 + rnd() * 1.5, per: 10 + rnd() * 3 }; });
    MAZE = { segs, far: segs.filter(q => q.zc >= hi), band, near: segs.filter(q => q.zc < lo) };
    return MAZE;
  }
  const SUN = [-0.6, 0.35, 0.72]; // toward the sun: far left, low
  function hull(pts) { // monotone chain
    pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function wallShadow(c, P, q, h) {
    if (h <= 0.05) return;
    const sx = -SUN[0] / SUN[1] * h, sz = -SUN[2] / SUN[1] * h, pts = [];
    for (const [x, z] of [[q.x0, q.z0], [q.x1, q.z0], [q.x1, q.z1], [q.x0, q.z1]]) { pts.push(P(x, 0, z)); const zz = Math.max(z + sz, 20); pts.push(P(x + sx, 0, zz)); }
    path(c, hull(pts)); c.closePath(); c.fill();
  }
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const css = (v, a = 1) => `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${a})`;
  function drawWall(c, g, P, q, h, rnd) {
    if (h <= 0.05) return;
    const { x0, x1, z0, z1 } = q, near = z0 < 260;
    const [ax] = P(x1, 0, z0), [bx] = P(x0, 0, z0); if (ax < -60 || bx > g.W + 60) return; // off screen
    const d = clamp((q.zc - MZ.Z0) / (MZ.nz * MZ.s), 0, 1) ** 1.2 * 0.6, HAZE = [236, 168, 112];
    const STONE = [200, 160, 112], SUNC = [255, 196, 128], AMB = [92, 78, 118];
    const shade = ndl => { const l = Math.max(0, ndl); return mix(STONE.map((s, i) => s / 255 * (SUNC[i] * (0.25 + l * 1.25) + AMB[i] * 0.55)), HAZE, d); };
    const top = P(0, h, 0)[1];
    // side face toward the middle
    if (x1 < 0 || x0 > 0) {
      const sx = x1 < 0 ? x1 : x0, n = x1 < 0 ? 1 : -1, col = shade(n * SUN[0]);
      const pts = [P(sx, 0, z0), P(sx, 0, z1), P(sx, h, z1), P(sx, h, z0)];
      c.fillStyle = css(col); path(c, pts); c.closePath(); c.fill();
    }
    // front face (toward us: away from the sun, lit by sky and bounce)
    const f0 = P(x0, 0, z0), f1 = P(x1, 0, z0), f2 = P(x1, h, z0), f3 = P(x0, h, z0);
    const fc = shade(-SUN[2] * 0.2), bounce = mix(fc, [150, 96, 70], 0.25);
    c.fillStyle = lin(c, 0, f3[1], 0, f0[1], [css(mix(fc, [255, 214, 160], 0.08 * (1 - d))), css(bounce.map(v => v * 0.78))]);
    path(c, [f0, f1, f2, f3]); c.closePath(); c.fill();
    if (near) { // coursed stone
      c.strokeStyle = 'rgba(40,24,30,0.28)'; c.lineWidth = Math.max(0.6, (f0[1] - f3[1]) * 0.015);
      for (const v of [0.34, 0.67]) { const y = lerp(f0[1], f3[1], v); c.beginPath(); c.moveTo(f0[0], y); c.lineTo(f1[0], y); c.stroke(); }
      const n = Math.max(1, Math.round((x1 - x0) / 6));
      for (let r = 0; r < 3; r++) for (let j = 1; j < n; j++) { const u = (j + (r % 2) * 0.5) / n; if (u >= 1) continue; const x = lerp(f0[0], f1[0], u), ya = lerp(f0[1], f3[1], r / 3), yb = lerp(f0[1], f3[1], (r + 1) / 3); c.beginPath(); c.moveTo(x, ya); c.lineTo(x, yb); c.stroke(); }
      c.fillStyle = 'rgba(30,16,20,0.18)'; for (let j = 0; j < (x1 - x0) * 0.8; j++) { const u = rnd(), v = rnd(); c.fillRect(lerp(f0[0], f1[0], u), lerp(f0[1], f3[1], v), 1.4, 1.4); }
    }
    // top: gilded by the low sun
    const tp = [P(x0, h, z0), P(x1, h, z0), P(x1, h, z1), P(x0, h, z1)];
    c.fillStyle = css(mix(shade(SUN[1] * 1.9), [255, 226, 160], 0.25 * (1 - d))); path(c, tp); c.closePath(); c.fill();
    c.strokeStyle = css(mix([255, 232, 170], HAZE, d), 0.75); c.lineWidth = Math.max(0.6, (f0[1] - f3[1]) * 0.03); c.beginPath(); c.moveTo(f3[0], f3[1]); c.lineTo(f2[0], f2[1]); c.stroke();
    void top;
  }
  function paintArenaBack(c, g) {
    const { P, HY, Z1, F } = mazeGeo(g), rnd = rng(15), W = g.W;
    const baseY = P(0, 0, Z1 + 26)[1], topY = x => g.top + g.ch * 0.19 - ((x - g.cx) / g.cx) ** 2 * g.ch * 0.05;
    const sunX = W * 0.17, sunY = topY(sunX) + g.ch * 0.012;
    // sky
    c.fillStyle = lin(c, 0, 0, 0, baseY, ['#2a2350', [0.25, '#5a3a62'], [0.5, '#b05e52'], [0.72, '#f0a060'], '#ffd890']); c.fillRect(0, 0, W, g.H);
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = rad(c, sunX, sunY, 0, W * 0.6, ['rgba(255,190,110,0.55)', [0.25, 'rgba(255,140,70,0.22)'], 'rgba(255,120,60,0)']); c.fillRect(0, 0, W, g.H);
    c.globalCompositeOperation = 'source-over';
    // cirrus, lit from beneath
    for (let i = 0; i < 26; i++) { const x = rnd() * W, y = g.top + g.ch * (0.02 + rnd() * 0.1), w = W * (0.08 + rnd() * 0.18), h = g.ch * (0.006 + rnd() * 0.012), near = 1 - Math.min(1, Math.abs(x - sunX) / (W * 0.6));
      c.save(); c.translate(x, y); c.rotate(-0.03 + rnd() * 0.02); c.scale(1, h / w); c.fillStyle = rad(c, 0, 0, 0, w, [`rgba(255,${(170 + 60 * near) | 0},${(120 + 40 * near) | 0},${0.18 + 0.3 * near})`, 'rgba(255,160,110,0)']); c.beginPath(); c.arc(0, 0, w, 0, TAU); c.fill(); c.restore(); }
    // Neverwinter's castle and town on the right: slender towers and spires, hazy, rim-lit by the sun on the left
    const by = topY(W * 0.8) + g.ch * 0.03;
    for (const [col, rimA, T] of [
      ['#9a6a80', 0.25, [[0.6, 0.012, 0.06, 0.05], [0.635, 0.016, 0.09, 0.06], [0.67, 0.012, 0.07, 0.05], [0.975, 0.016, 0.1, 0.06], [0.95, 0.012, 0.08, 0.05]]],
      ['#5e3a58', 0.55, [[0.72, 0.018, 0.13, 0.07], [0.75, 0.012, 0.17, 0.08], [0.79, 0.03, 0.2, 0.1], [0.83, 0.014, 0.24, 0.09], [0.86, 0.02, 0.16, 0.08], [0.895, 0.012, 0.13, 0.07], [0.92, 0.016, 0.11, 0.06]]]]) {
      c.fillStyle = col;
      if (rimA > 0.4) { c.fillRect(W * 0.7, by - g.ch * 0.08, W * 0.24, g.H); for (let x = W * 0.7; x < W * 0.94; x += W * 0.008) c.fillRect(x, by - g.ch * 0.088, W * 0.004, g.ch * 0.01); }
      for (let [x, bw, h, roof] of T) {
        const X = W * x, w2 = W * bw / 2, ty = by - g.ch * h * 0.5; roof *= 0.7;
        c.fillStyle = col; c.fillRect(X - w2, ty, w2 * 2, g.H);
        for (let k = -1; k <= 1; k += 2) c.fillRect(X + k * w2 * 1.15 - w2 * 0.2, ty - g.ch * 0.006, w2 * 0.4, g.ch * 0.01); // corbels
        c.beginPath(); c.moveTo(X - w2 * 1.3, ty); c.lineTo(X, ty - g.ch * roof); c.lineTo(X + w2 * 1.3, ty); c.closePath(); c.fillStyle = lin(c, X - w2, 0, X + w2, 0, [col, '#3a2440']); c.fill();
        c.strokeStyle = `rgba(255,190,130,${rimA})`; c.lineWidth = 1.2 * g.K; c.beginPath(); c.moveTo(X, ty - g.ch * roof); c.lineTo(X - w2 * 1.3, ty); c.moveTo(X - w2, ty); c.lineTo(X - w2, by); c.stroke();
        c.strokeStyle = col; c.lineWidth = 1 * g.K; c.beginPath(); c.moveTo(X, ty - g.ch * roof); c.lineTo(X, ty - g.ch * roof - g.ch * 0.012); c.stroke();
        if (rimA > 0.4) for (let i = 0; i < 3; i++) { if (rnd() < 0.4) continue; c.fillStyle = 'rgba(255,196,120,0.85)'; c.fillRect(X - w2 * 0.2, ty + g.ch * (0.02 + i * 0.03), 1.6 * g.K, 2.6 * g.K); }
      }
    }
    c.fillStyle = lin(c, W * 0.6, 0, W, 0, ['rgba(255,170,110,0)', 'rgba(255,170,110,0.12)']); c.fillRect(W * 0.6, 0, W * 0.4, baseY);
    // the sun, just touching the stands' rim
    c.globalCompositeOperation = 'lighter';
    glow(c, sunX, sunY, g.ch * 0.22, '#ffb060', 0.8); glow(c, sunX, sunY, g.ch * 0.07, '#fff0c8', 1); glow(c, sunX, sunY, g.ch * 0.03, '#ffffff', 1);
    c.globalCompositeOperation = 'source-over';
    // the stands: a dark, backlit bowl of tiers packed with the crowd
    const rim = []; for (let i = 0; i <= 60; i++) { const x = (i / 60) * W; rim.push([x, topY(x)]); }
    const standsP = c => { c.moveTo(0, baseY); rim.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(W, baseY); c.closePath(); };
    fillP(c, standsP, lin(c, 0, g.top + g.ch * 0.1, 0, baseY, ['#3a2430', '#4a2e34', '#5a3a36']));
    within(c, standsP, c => {
      const cols = ['#a83a32', '#c89a52', '#3a5a8a', '#d8c8a8', '#6a3a6a', '#8a6a3a', '#3a3030', '#b8683a', '#e0d0b0', '#5a7a4a'];
      const aisle = x => { const u = ((x / W) * 9) % 1; return u < 0.03 || u > 0.97; };
      for (let r = 0; ; r++) { // tier rows, top to bottom
        const v = r * 0.034, y0 = x => lerp(topY(x) + g.ch * 0.034, baseY - g.ch * 0.012, v); if (v > 1) break;
        const rowH = g.ch * (0.012 + 0.004 * v);
        c.fillStyle = `rgba(255,190,140,${0.16 - 0.08 * v})`; for (let x = 0; x < W; x += 6) c.fillRect(x, y0(x) + rowH * 0.95, 6.5, Math.max(1, g.K * 0.8)); // the step's lit edge
        c.fillStyle = 'rgba(14,6,12,0.35)'; for (let x = 0; x < W; x += 6) c.fillRect(x, y0(x) + rowH * 1.05, 6.5, rowH * 0.25);
        for (let x = rnd() * 3; x < W; x += (3.2 + rnd() * 2.4) * g.K * (0.9 + v * 0.3)) {
          if (aisle(x) || rnd() < 0.06) continue;
          const y = y0(x) + rowH * 0.95, s = (0.9 + v * 0.45) * g.K, back = clamp(1 - Math.abs(x - sunX) / (W * 0.45), 0, 1), dim = 0.55 + 0.25 * (1 - v);
          const cc = rgbOf(cols[(rnd() * cols.length) | 0]).map(q => q * dim);
          c.fillStyle = css(cc); c.fillRect(x - 1.5 * s, y - 4.2 * s, 3 * s, 4.2 * s); // shoulders
          c.fillStyle = `rgb(${(70 + rnd() * 50) | 0},${(44 + rnd() * 30) | 0},${(36 + rnd() * 20) | 0})`; c.beginPath(); c.arc(x, y - 5.2 * s, 1.25 * s, 0, TAU); c.fill(); // head
          c.fillStyle = `rgba(255,${(190 + 40 * back) | 0},130,${0.25 + 0.55 * back})`; c.fillRect(x - 1.1 * s, y - 6.4 * s, 2.2 * s, 0.7 * s); // sunlit hair rim
          if (rnd() < 0.05) { c.fillStyle = css(cc); c.fillRect(x + 1.3 * s, y - 8.5 * s, 0.9 * s, 4.4 * s); } // an arm raised
        }
      }
      for (let i = 0; i < 9; i++) { const x = (i / 9) * W, x2 = x + (x - g.cx) * 0.06; c.fillStyle = 'rgba(90,60,58,0.5)'; c.beginPath(); c.moveTo(x - W * 0.004, topY(x) + g.ch * 0.03); c.lineTo(x + W * 0.004, topY(x) + g.ch * 0.03); c.lineTo(x2 + W * 0.007, baseY); c.lineTo(x2 - W * 0.007, baseY); c.closePath(); c.fill(); }
      c.globalAlpha = 1;
      // the colonnade along the rim, sky showing through its arches
      const ay = y => y + g.ch * 0.004;
      for (let x = W * 0.004; x < W; x += W * 0.026) { const y = ay(topY(x)), aw = W * 0.016, ah = g.ch * 0.026; c.fillStyle = lin(c, 0, y, 0, y + ah, ['rgba(255,190,120,0.85)', 'rgba(240,150,90,0.4)']); c.beginPath(); c.moveTo(x, y + ah); c.lineTo(x, y + aw * 0.5); c.arc(x + aw / 2, y + aw * 0.5, aw / 2, Math.PI, 0); c.lineTo(x + aw, y + ah); c.closePath(); c.fill(); }
      c.fillStyle = 'rgba(30,14,20,0.7)'; c.fillRect(0, 0, W, g.top + g.ch * 0.005);
      // the sun bleeding over the rim
      c.globalCompositeOperation = 'lighter'; c.fillStyle = rad(c, sunX, sunY, 0, W * 0.25, ['rgba(255,170,90,0.45)', 'rgba(255,120,60,0)']); c.fillRect(0, 0, W, g.H); c.globalCompositeOperation = 'source-over';
    });
    c.strokeStyle = 'rgba(255,214,150,0.8)'; c.lineWidth = 1.5 * g.K; path(c, rim); c.stroke(); // rim light along the top
    // the arena wall below the stands
    const wy = P(0, 6, Z1 + 26)[1];
    c.fillStyle = lin(c, 0, wy, 0, baseY, ['#6a4436', '#3a2226']); c.fillRect(0, wy, W, baseY - wy + 1);
    c.fillStyle = 'rgba(255,200,130,0.7)'; c.fillRect(0, wy, W, 1.4 * g.K);
    for (let x = W * 0.03; x < W; x += W * 0.09) { c.fillStyle = '#7a1a1c'; c.fillRect(x, wy + 2 * g.K, W * 0.02, (baseY - wy) * 0.8); c.fillStyle = 'rgba(230,180,80,0.7)'; c.fillRect(x, wy + 2 * g.K, W * 0.02, 1.2 * g.K); }
    // the sand
    c.fillStyle = lin(c, 0, baseY, 0, g.bot, ['#e0a26a', [0.15, '#c48654'], [0.5, '#9a6440'], '#6a4430']); c.fillRect(0, baseY, W, g.bot - baseY + 2);
    for (let i = 0; i < 7000; i++) { const y = baseY + (rnd() ** 1.6) * (g.bot - baseY), x = rnd() * W, k = (y - baseY) / (g.bot - baseY); c.fillStyle = rnd() < 0.5 ? `rgba(60,30,20,${0.1 + 0.15 * k})` : `rgba(255,220,170,${0.08 + 0.12 * k})`; c.fillRect(x, y, (0.6 + k * 2.4) * g.K, (0.5 + k * 1.2) * g.K); }
    // every static wall's shadow, cast long toward us; one mask so overlaps don't double up
    const { far, near } = mazeSegs(), sh = offscreen(c.canvas.width, c.canvas.height, s => { s.setTransform(c.getTransform()); s.fillStyle = '#000'; for (const q of far.concat(near)) wallShadow(s, P, q, q.h); });
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.55; c.globalCompositeOperation = 'multiply';
    const tint = offscreen(sh.width, sh.height, t => { t.drawImage(sh, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = '#4a2a50'; t.fillRect(0, 0, sh.width, sh.height); });
    c.drawImage(tint, 0, 0); c.restore();
    // warm haze rolling off the far wall
    c.fillStyle = lin(c, 0, baseY - g.ch * 0.02, 0, baseY + g.ch * 0.12, ['rgba(255,190,120,0.35)', 'rgba(255,170,110,0)']); c.fillRect(0, baseY - g.ch * 0.02, W, g.ch * 0.14);
    void F; void HY;
  }
  function paintMazeLayer(c, g, segs, seed) {
    const { P } = mazeGeo(g), rnd = rng(seed);
    for (const q of segs) drawWall(c, g, P, q, q.h, rnd);
  }
  function paintRays(c, g) { // god rays fanning from the sun over the stands' rim
    const sunX = g.W * 0.17, sunY = g.top + g.ch * 0.165, rnd = rng(9);
    c.filter = `blur(${Math.max(2, g.ch * 0.008)}px)`;
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) { const a = 0.15 + rnd() * 0.95, L = g.W * (0.6 + rnd() * 0.6), w = 0.012 + rnd() * 0.03, ex = sunX + Math.cos(a) * L, ey = sunY + Math.sin(a) * L;
      c.fillStyle = lin(c, sunX, sunY, ex, ey, [`rgba(255,200,130,${0.1 + rnd() * 0.12})`, 'rgba(255,170,100,0)']);
      c.beginPath(); c.moveTo(sunX, sunY); c.lineTo(sunX + Math.cos(a - w) * L, sunY + Math.sin(a - w) * L); c.lineTo(sunX + Math.cos(a + w) * L, sunY + Math.sin(a + w) * L); c.closePath(); c.fill(); }
  }
  function paintArenaVeil(c, g) { // keep the monogram, hashtag and caption clear
    const m = logoMap(), cy = m ? m.cy : g.top + g.ch * 0.45;
    c.fillStyle = rad(c, g.cx, cy + g.ch * 0.05, 0, g.ch * 0.5, ['rgba(26,12,20,0.55)', [0.55, 'rgba(26,12,20,0.3)'], 'rgba(26,12,20,0)']); c.fillRect(0, 0, g.W, g.H);
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.26, 0, g.bot, ['rgba(14,6,10,0)', 'rgba(14,6,10,0.78)']); c.fillRect(0, g.bot - g.ch * 0.26, g.W, g.ch * 0.26 + 2);
  }
  /* the logo gimmick: a d20 of light */
  const PHI = (1 + Math.sqrt(5)) / 2;
  const ICO = (() => {
    const v = []; for (const a of [-1, 1]) for (const b of [-1, 1]) v.push([0, a, b * PHI], [a, b * PHI, 0], [b * PHI, 0, a]);
    const n = v.map(p => { const l = Math.hypot(...p); return p.map(x => x / l); }), d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2, e2 = d2(v[0], v[1]) < 4.5 ? 4 : 4;
    const E = [], F = [];
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (Math.abs(d2(v[i], v[j]) - e2) < 0.01) E.push([i, j]);
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) if ([d2(v[i], v[j]), d2(v[j], v[k]), d2(v[i], v[k])].every(x => Math.abs(x - e2) < 0.01)) F.push([i, j, k]);
    const nums = [20, 8, 14, 2, 17, 11, 5, 19, 13, 7, 3, 16, 10, 1, 18, 12, 6, 15, 9, 4];
    return { V: n, E, F, nums };
  })();
  const mat = (ax, a) => { const [x, y, z] = ax, c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]]; };
  const mul = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
  const mm = (A2, B) => A2.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  function faceN(f) { const [a, b, c] = f.map(i => ICO.V[i]); const n = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], l = Math.hypot(...n); return n.map(x => x / l); }
  const D20_REST = (() => { // turn face 0 (the 20) toward the viewer, then roll it so the number stands upright
    const n = faceN(ICO.F[0]), ax = [n[1], -n[0], 0], l = Math.hypot(...ax), a = Math.acos(clamp(n[2], -1, 1));
    let M = l > 1e-6 ? mat(ax.map(x => x / l), a) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const v0 = mul(M, ICO.V[ICO.F[0][0]]), ang = Math.atan2(v0[1], v0[0]); M = mm(mat([0, 0, 1], Math.PI / 2 - ang), M); return M;
  })();
  def('neverwinterMaze', (A, o) => {
    const art = Art(A); let t = 0, next = o.first ?? 4.5, die = null, gild = 0, dustAcc = 0; const glowL = letterGlow('fx-nat20', { halo: '#ff5a2a', fill: '#fff2e0', blur: 18, width: 50 });
    if (import.meta.env?.DEV) { window.__nat20 = () => { next = 0; }; window.__maze = mazeSegs; window.__d20 = () => ({ die, next }); }
    const moverH = q => { if (!q.mv) return q.h; const u = ((t + q.mv.ph) % q.mv.per) / q.mv.per; return q.h * (u < 0.45 ? 1 : u < 0.57 ? 1 - sm(0.45, 0.57, u) : u < 0.85 ? 0 : sm(0.85, 0.97, u)); };
    return {
      update(dt) {
        t += dt; gild = Math.max(0, gild - dt * 0.5); const g = G(A), K = g.K, { P } = mazeGeo(g), M = mazeSegs();
        glowL?.set(gild * gild * this.fa * 0.9, Math.max(0, gild * 1.4 - 0.4) * this.fa);
        if (A.gpu && !this.ending) {
          // stone grinding: dust where a moving section meets the floor
          for (const q of M.band) if (q.mv) { const u = ((t + q.mv.ph) % q.mv.per) / q.mv.per, moving = (u > 0.45 && u < 0.57) || (u > 0.85 && u < 0.97);
            if (moving && Math.random() < dt * 14) { const [x, y] = P(lerp(q.x0, q.x1, Math.random()), 0, q.z0); A.gpu.emit('smoke', { x, y, vx: R(-30, 30) * K, vy: -R(10, 40) * K, gy: -6 * K, drag: 0.6, life: R(1.2, 2.2), size0: g.ch * 0.02, size1: g.ch * 0.08, color: '#b88a60', intensity: 0.5 * this.fa }); } }
          for (let i = every(this, 'dust', 7, dt); i-- > 0;) A.gpu.emit('glow', { x: R(0.02, 0.98) * g.W, y: g.top + g.ch * R(0.2, 0.75), vx: R(4, 14) * K, vy: R(-4, 4) * K, drag: 0, life: R(3, 6), size: R(2, 4) * K, color: pick(['#ffd8a0', '#ffe8c0']), intensity: 0.6 * this.fa });
        }
        // the die
        if (!die && !this.ending && (next = Math.max(0, next - dt)) <= 0 && this.fa > 0.95) {
          const m = logoMap(); next = R(9, 12);
          const ax = [R(-1, 1), R(-1, 1), R(-0.4, 0.4)], l = Math.hypot(...ax);
          die = { age: 0, ax: ax.map(v => v / l), turns: R(2.2, 3), x: m ? m.cx : g.cx, y: m ? m.cy : g.top + g.ch * 0.45, r: (m ? m.h : g.ch * 0.32) * 0.62, landed: false };
        }
        if (die) { die.age += dt; if (import.meta.env?.DEV && window.__d20hold != null) { die.age = Math.min(die.age, window.__d20hold); if (die.landed) gild = 0.85; }
          if (!die.landed && die.age > 2.1) { die.landed = true; gild = 1; A.gpu?.emit('glow', { x: die.x, y: die.y, life: 0.9, size: die.r * 3.2, color: '#ff6a3a', intensity: 1.2 });
            A.burst(die.x, die.y, { c: ['#ffd0b0', '#ff6a3a', '#ffffff'], n: [30, 40], g: 120, speed: [160, 460], life: [0.6, 1.2], size: [2, 4] }); }
          if (die.age > 3.4) die = null; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, { P } = mazeGeo(g), M = mazeSegs(), tag = `${g.top | 0}`;
        c.globalAlpha = f;
        c.drawImage(art('back', g.W, g.H, cc => paintArenaBack(cc, g), tag), 0, 0, g.W, g.H);
        // banners along the rim, backlit, rippling
        const topY = x => g.top + g.ch * 0.19 - ((x - g.cx) / g.cx) ** 2 * g.ch * 0.05;
        for (let i = 0; i < 12; i++) { const x = g.W * (0.04 + i * 0.083), y = topY(x), ph = i * 1.3, bw = g.W * 0.022, bh = g.ch * 0.05, pole = g.ch * 0.045;
          c.strokeStyle = '#2a1414'; c.lineWidth = 1.4 * K; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - pole - bh * 0.15); c.stroke();
          const pts = []; for (let j = 0; j <= 6; j++) { const u = j / 6, w = Math.sin(t * 3.2 + ph - u * 3) * u * bh * 0.12; pts.push([x + u * bw, y - pole + w]); }
          for (let j = 6; j >= 0; j--) { const u = j / 6, w = Math.sin(t * 3.2 + ph - u * 3) * u * bh * 0.12; pts.push([x + u * bw * 0.92, y - pole + bh * (1 - u * 0.35) + w]); }
          const back = clamp(1 - Math.abs(x - g.W * 0.17) / (g.W * 0.5), 0, 1);
          c.fillStyle = lin(c, x, 0, x + bw, 0, [`rgb(${(120 + 100 * back) | 0},${(24 + 40 * back) | 0},28)`, `rgb(${(90 + 80 * back) | 0},20,24)`]); path(c, pts); c.closePath(); c.fill();
          c.fillStyle = 'rgba(240,190,90,0.8)'; c.fillRect(x, y - pole, bw * 0.95, 1.2 * K); }
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = f * (0.75 + 0.25 * Math.sin(t * 0.4));
        c.drawImage(art('rays', g.W, g.H, cc => paintRays(cc, g), tag), 0, 0, g.W, g.H);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        c.drawImage(art('far', g.W, g.H, cc => paintMazeLayer(cc, g, M.far, 1), tag), 0, 0, g.W, g.H);
        // the shifting row, per frame: shadows first, then the walls in depth order
        c.save(); c.globalAlpha = 0.42 * f; c.fillStyle = '#3a2040'; for (const q of M.band) wallShadow(c, P, q, moverH(q)); c.restore(); c.globalAlpha = f;
        const rnd = rng(5); for (const q of M.band) { const h = moverH(q); drawWall(c, g, P, q, h, rnd); }
        c.drawImage(art('near', g.W, g.H, cc => paintMazeLayer(cc, g, M.near, 2), tag), 0, 0, g.W, g.H);
        c.drawImage(art('veil', g.W, g.H, cc => paintArenaVeil(cc, g), tag), 0, 0, g.W, g.H);
        // the d20 of light
        if (die) {
          const a = die.age, inA = sm(0, 0.35, a) * (1 - sm(2.7, 3.4, a)), spin = (1 - sm(0, 2.1, a)) ** 2.2 * die.turns * TAU, Rm = mm(D20_REST, mat(die.ax, spin));
          const pv = ICO.V.map(v => mul(Rm, v)), S = die.r * (0.9 + 0.1 * sm(0, 0.5, a)) * (1 + 0.06 * Math.sin(Math.min(a, 2.1) * 9) * (1 - sm(1.6, 2.1, a)));
          const X = v => die.x + v[0] * S, Y = v => die.y - v[1] * S;
          c.globalCompositeOperation = 'lighter';
          glow(c, die.x, die.y, S * 1.7, '#ff4a2a', 0.35 * inA * f);
          for (const [i, j] of ICO.E) { const z = (pv[i][2] + pv[j][2]) / 2; if (z <= 0) continue; c.strokeStyle = `rgba(255,60,30,${0.3 * inA * f})`; c.lineWidth = 10 * K; c.beginPath(); c.moveTo(X(pv[i]), Y(pv[i])); c.lineTo(X(pv[j]), Y(pv[j])); c.stroke(); }
          c.globalCompositeOperation = 'source-over';
          ICO.F.forEach((fc, i) => { const n = mul(Rm, faceN(fc)); if (n[2] <= 0) return; const p = fc.map(j => pv[j]);
            c.fillStyle = `rgba(200,${(30 + 40 * n[2]) | 0},30,${(0.06 + 0.14 * n[2] ** 3) * inA})`; path(c, p.map(v => [X(v), Y(v)])); c.closePath(); c.fill();
            const cx = (X(p[0]) + X(p[1]) + X(p[2])) / 3, cy = (Y(p[0]) + Y(p[1]) + Y(p[2])) / 3, hero = i === 0, k = n[2] ** 2 * inA * (hero ? 1 + 1.5 * sm(2.0, 2.3, a) : 0.6);
            c.save(); c.translate(cx, cy); c.scale(n[2] ** 0.5, n[2] ** 0.5); c.font = `700 ${(S * (hero ? 0.36 : 0.24)) | 0}px 'Cinzel', 'Playfair Display', Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
            c.fillStyle = `rgba(${hero ? '255,236,220' : '255,120,80'},${Math.min(1, 0.65 * k)})`; c.fillText(String(ICO.nums[i]), 0, S * 0.02); c.restore(); });
          for (const [i, j] of ICO.E) { const z = (pv[i][2] + pv[j][2]) / 2, k = z > 0 ? 1 : 0.25;
            c.strokeStyle = `rgba(255,${z > 0 ? 70 : 50},40,${0.95 * k * inA * f})`; c.lineWidth = (z > 0 ? 3 : 1.3) * K; c.beginPath(); c.moveTo(X(pv[i]), Y(pv[i])); c.lineTo(X(pv[j]), Y(pv[j])); c.stroke();
            if (z > 0) { c.strokeStyle = `rgba(255,190,140,${0.8 * inA * f})`; c.lineWidth = 1 * K; c.stroke(); } }
          c.globalCompositeOperation = 'lighter'; if (a > 2.0) glow(c, die.x, die.y, S * 2.2, '#ff5a2a', 0.4 * (1 - sm(2.0, 3.2, a)) * f);
          c.globalCompositeOperation = 'source-over';
        }
        c.globalAlpha = 1;
      },
      dispose() { glowL?.remove(); },
    };
  });

  /* =================================================================
     16  Edge of Tomorrow — the Louvre courtyard flooded, a day that keeps repeating
     ================================================================= */
  /* Each layer is painted twice, once in morning light and once at sunset, and the two crossfade as the day runs
     (sky, city, pyramid and reflection, each cached). The sun is drawn per frame between the sky and the city, so it
     sinks behind the rooftops.
     The city: a hazy Paris roofline beyond the palace (zinc mansards, chimney pots, the gilded Invalides dome), the Eiffel
     Tower on its true profile (the base arch, two platforms, the long taper, iron lattice, aerial haze); the palace across the
     back in classical bays (rusticated arcade, pedimented windows on the main floor, attic, cornice, balustrade, mansard roof
     with dormers and chimneys) with pavilions breaking forward, lit and shadowed by the hour; all standing in floodwater.
     The day runs from bright morning to sunset; at sunset the Omega under the pyramid sparks, a ring races over the water,
     the monogram crackles blue, the frame whites out, and it is morning again ("Live. Die. Repeat."). */
  const LV = { x: 0.76, yb: 0.672, yw: 0.615, day: 10 }; // pyramid centre x, base; waterline; length of the day in seconds
  const LV_L = {
    morning: { sky: ['#3a6aac', '#6a9ad0', '#a8c6e6', '#dfe7ec'], cl: [255, 255, 255], cs: [160, 175, 200], dir: 1, sunH: 0.9,
      lit: [218, 208, 188], shade: [128, 136, 156], roof: [88, 102, 122], roofLit: [160, 176, 192], haze: [196, 210, 228], win: [44, 56, 74], glass: [170, 200, 230],
      far: [150, 162, 182], eif: [118, 110, 106], water: ['#5a7a9c', '#22324a'], smoke: [120, 120, 124] },
    sunset: { sky: ['#1e2446', '#5a4a80', '#d2705a', '#ffb468'], cl: [255, 176, 120], cs: [96, 74, 116], dir: -1, sunH: 0.15,
      lit: [244, 168, 112], shade: [86, 72, 104], roof: [56, 52, 76], roofLit: [232, 146, 104], haze: [236, 150, 118], win: [32, 24, 40], glass: [255, 178, 118],
      far: [120, 86, 108], eif: [44, 34, 48], water: ['#5a4258', '#1c1424'], smoke: [70, 56, 70] },
  };
  const LV_SUN = [[0.83, 0.07], [0.22, 0.375]]; // the sun's path: morning → sunset (× W, × ch)
  const rgbS = (v, a = 1) => `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${a})`;
  const mixV = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  function louvrePyr(g) { // the pyramid's corners on screen
    const W = g.W, Y = v => g.top + v * g.ch, x0 = W * LV.x;
    return { FL: [x0 - W * 0.19, Y(0.662)], FR: [x0 + W * 0.07, Y(LV.yb + 0.008)], BR: [x0 + W * 0.2, Y(0.652)], A: [x0 - W * 0.012, Y(0.33)] };
  }
  function paintLouvreSkyL(c, g, L) { // the sky alone: gradient, clouds lit by the hour, distant smoke
    const W = g.W, Y = v => g.top + v * g.ch, rnd = rng(2014), yw = Y(LV.yw);
    c.fillStyle = lin(c, 0, 0, 0, Y(0.45), [L.sky[0], [0.35, L.sky[1]], [0.75, L.sky[2]], L.sky[3]]); c.fillRect(0, 0, W, yw + 2);
    const sun = L === LV_L.morning ? LV_SUN[0] : LV_SUN[1];
    for (let i = 0; i < 42; i++) { const x = rnd() * W * 1.2 - W * 0.1, y = Y(0.03 + rnd() ** 1.6 * 0.28), w = W * (0.04 + rnd() * 0.1), toward = clamp(1 - Math.hypot(x / W - sun[0], (y - g.top) / g.ch - sun[1]) * 1.5, 0, 1);
      for (let k = 0; k < 7; k++) { const px = x + (rnd() - 0.5) * w * 1.4, py = y + (rnd() - 0.5) * w * 0.15, r = w * (0.25 + rnd() * 0.3);
        c.save(); c.translate(px, py); c.scale(1, 0.4);
        c.fillStyle = rad(c, 0, r * 0.2, 0, r, [rgbS(L.cs, 0.4), [0.72, rgbS(L.cs, 0.32)], rgbS(L.cs, 0)]); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
        c.fillStyle = rad(c, -r * 0.1, -r * 0.35, 0, r * 0.8, [rgbS(L.cl, 0.55 + 0.4 * toward), [0.68, rgbS(L.cl, 0.35 + 0.3 * toward)], rgbS(L.cl, 0)]); c.beginPath(); c.arc(-r * 0.1, -r * 0.35, r * 0.8, 0, TAU); c.fill(); c.restore(); } }
    // smoke rising far off beyond the city (the invasion)
    for (const [x0, h0] of [[0.05, 0.3], [0.62, 0.22]]) for (let k = 0; k < 22; k++) { const u = k / 22, x = W * x0 + Math.sin(u * 5 + x0 * 9) * W * 0.015 * u + u * W * 0.04, y = Y(0.4) - u * g.ch * h0, r = g.ch * (0.015 + u * 0.05);
      c.fillStyle = rad(c, x, y, 0, r, [rgbS(L.smoke, 0.22 * (1 - u * 0.6)), rgbS(L.smoke, 0)]); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  }
  function eiffel(c, g, L) { // the Eiffel Tower on its true profile, far off, softened by haze
    const W = g.W, Y = v => g.top + v * g.ch, ex = W * 0.17, eb = Y(0.43), eh = g.ch * 0.3, hb = eh * 0.215, K = g.K, yAt = v => eb - eh * v;
    const half = v => Math.max(K * 0.7, hb * Math.exp(-3.2 * v)), dir = L.dir;
    const body = cc => { cc.moveTo(ex - half(0), eb); for (let i = 1; i <= 50; i++) { const v = i / 50 * 0.93; cc.lineTo(ex - half(v), yAt(v)); } cc.lineTo(ex, yAt(0.985)); for (let i = 50; i >= 0; i--) { const v = i / 50 * 0.93; cc.lineTo(ex + half(v), yAt(v)); } cc.closePath();
      // the great arch between the legs
      cc.moveTo(ex - half(0) * 0.6, eb); cc.bezierCurveTo(ex - half(0) * 0.55, yAt(0.09), ex - half(0.12) * 0.3, yAt(0.125), ex, yAt(0.125)); cc.bezierCurveTo(ex + half(0.12) * 0.3, yAt(0.125), ex + half(0) * 0.55, yAt(0.09), ex + half(0) * 0.6, eb); cc.closePath(); };
    c.save(); c.beginPath(); body(c); c.clip('evenodd');
    // the ironwork: a dark lattice with sky through it, lit on the sun's side
    c.fillStyle = rgbS(L.eif, 0.55); c.fillRect(ex - hb * 1.2, yAt(1), hb * 2.4, eh + 2);
    c.strokeStyle = rgbS(L.eif, 0.95); c.lineWidth = Math.max(0.5, 0.6 * K);
    for (let v = 0; v < 0.93; v += 0.022) { const a = half(v), b = half(v + 0.022); c.beginPath(); c.moveTo(ex - a, yAt(v)); c.lineTo(ex + b, yAt(v + 0.022)); c.moveTo(ex + a, yAt(v)); c.lineTo(ex - b, yAt(v + 0.022)); c.stroke(); }
    c.fillStyle = lin(c, ex - hb, 0, ex + hb, 0, dir > 0 ? ['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', 'rgba(255,240,220,0.25)'] : ['rgba(255,190,140,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.35)']); c.fillRect(ex - hb * 1.2, yAt(1), hb * 2.4, eh + 2);
    c.restore();
    // the corner edges of the legs, solid iron
    c.strokeStyle = rgbS(L.eif, 1); c.lineWidth = Math.max(0.8, 1.3 * K);
    for (const sg of [-1, 1]) { c.beginPath(); c.moveTo(ex + sg * half(0), eb); for (let i = 1; i <= 40; i++) { const v = i / 40 * 0.93; c.lineTo(ex + sg * half(v), yAt(v)); } c.lineTo(ex, yAt(0.985)); c.stroke();
      c.beginPath(); c.moveTo(ex + sg * half(0) * 0.6, eb); for (let i = 1; i <= 12; i++) { const v = i / 12 * 0.18; c.lineTo(ex + sg * lerp(half(0) * 0.6, half(0.18) * 0.55, v / 0.18), yAt(v)); } c.stroke(); }
    // the platforms
    for (const [v, h, k] of [[0.18, 0.018, 1.12], [0.36, 0.011, 1.15], [0.86, 0.008, 1.4]]) { const w = half(v) * k; c.fillStyle = rgbS(L.eif, 1); c.fillRect(ex - w, yAt(v) - eh * h, w * 2, eh * h);
      c.fillStyle = rgbS(mixV(L.eif, L.haze, 0.5), 0.6); for (let x = ex - w + K; x < ex + w - K * 2; x += K * 2.5) c.fillRect(x, yAt(v) - eh * h * 0.75, K, eh * h * 0.5); }
    c.strokeStyle = rgbS(L.eif, 1); c.lineWidth = Math.max(0.6, 0.8 * K); c.beginPath(); c.moveTo(ex, yAt(0.86)); c.lineTo(ex, yAt(1.02)); c.stroke(); // the mast
    // aerial haze over it all
    c.save(); c.beginPath(); body(c); c.clip('evenodd'); c.fillStyle = rgbS(L.haze, 0.28); c.fillRect(ex - hb * 1.3, yAt(1.05), hb * 2.6, eh * 1.1); c.restore();
  }
  function paintLouvreCity(c, g, L) { // everything solid: far roofs, Eiffel, the palace, flood line (transparent sky above)
    const W = g.W, Y = v => g.top + v * g.ch, rnd = rng(1793), yw = Y(LV.yw), K = g.K, dir = L.dir;
    // far Paris: rows of Haussmann roofs, chimney pots, the Invalides dome, all in haze
    for (const [base, amp, hz] of [[0.405, 0.03, 0.62], [0.42, 0.04, 0.45]]) { let x = -5; while (x < W) { const w = W * (0.02 + rnd() * 0.04), h = g.ch * (amp * (0.5 + rnd())), top = Y(base) - h;
        c.fillStyle = rgbS(mixV(L.roof, L.haze, hz), 1); c.beginPath(); c.moveTo(x, Y(0.46)); c.lineTo(x, top + h * 0.35); c.lineTo(x + w * 0.12, top); c.lineTo(x + w * 0.88, top); c.lineTo(x + w, top + h * 0.35); c.lineTo(x + w, Y(0.46)); c.fill();
        c.fillStyle = rgbS(mixV(L.lit, L.haze, hz), 1); c.fillRect(x, top + h * 0.35, w, Y(0.46) - top);
        for (let k = 0; k < 3; k++) { c.fillStyle = rgbS(mixV(L.win, L.haze, hz), 1); c.fillRect(x + w * (0.15 + k * 0.28), top + h * 0.1, w * 0.08, h * 0.2); }
        if (rnd() < 0.6) { c.fillStyle = rgbS(mixV(L.shade, L.haze, hz), 1); for (let k = 0; k < 3; k++) c.fillRect(x + w * (0.2 + rnd() * 0.6), top - g.ch * 0.008, W * 0.002, g.ch * 0.009); }
        x += w; } }
    { const dx = W * 0.27, db = Y(0.395), dr = g.ch * 0.035, dz = mixV([214, 168, 80], L.haze, 0.45); // the Invalides: drum, gilded dome, lantern
      c.fillStyle = rgbS(mixV(L.lit, L.haze, 0.5), 1); c.fillRect(dx - dr * 0.8, db - dr * 0.7, dr * 1.6, dr * 0.9);
      c.fillStyle = lin(c, dx - dr, 0, dx + dr, 0, dir > 0 ? [rgbS(mixV(dz, [40, 30, 20], 0.4)), rgbS(dz), rgbS(mixV(dz, [255, 240, 200], 0.4))] : [rgbS(mixV(dz, [255, 200, 140], 0.4)), rgbS(dz), rgbS(mixV(dz, [40, 30, 40], 0.5))]);
      c.beginPath(); c.moveTo(dx - dr * 0.75, db - dr * 0.7); c.bezierCurveTo(dx - dr * 0.75, db - dr * 1.6, dx + dr * 0.75, db - dr * 1.6, dx + dr * 0.75, db - dr * 0.7); c.fill();
      c.fillRect(dx - dr * 0.12, db - dr * 1.6, dr * 0.24, dr * 0.3); c.fillRect(dx - dr * 0.03, db - dr * 1.95, dr * 0.06, dr * 0.4); }
    eiffel(c, g, L);
    // the palace
    const cor = Y(0.44), ent = Y(0.449), att = Y(0.488), noble = Y(0.548), bal = Y(0.426), ridge = Y(0.398);
    const stone = (x0, x1, y0, y1, k = 0) => { c.fillStyle = lin(c, 0, y0, 0, y1, [rgbS(mixV(L.lit, L.shade, 0.1 + k)), rgbS(mixV(L.lit, L.shade, 0.3 + k))]); c.fillRect(x0, y0, x1 - x0, y1 - y0); };
    const shadowBelow = (x0, x1, y, len) => { c.fillStyle = lin(c, 0, y, 0, y + len, [rgbS(L.shade, 0.55), rgbS(L.shade, 0)]); c.fillRect(x0, y, x1 - x0, len); };
    const ledge = (x0, x1, y, h) => { c.fillStyle = rgbS(mixV(L.lit, [255, 255, 255], 0.15)); c.fillRect(x0, y, x1 - x0, h * 0.45); c.fillStyle = rgbS(mixV(L.lit, L.shade, 0.45)); c.fillRect(x0, y + h * 0.45, x1 - x0, h * 0.55); shadowBelow(x0, x1, y + h, g.ch * 0.012 * (0.4 + L.sunH)); };
    // mansard roof: zinc, dormers, chimney stacks
    c.fillStyle = lin(c, 0, ridge, 0, bal, [rgbS(L.roofLit), rgbS(L.roof)]); c.fillRect(0, ridge, W, bal - ridge + 2);
    c.strokeStyle = rgbS(L.shade, 0.35); c.lineWidth = Math.max(0.5, 0.6 * K); for (let x = 0; x < W; x += W * 0.006) { c.beginPath(); c.moveTo(x, ridge); c.lineTo(x, bal); c.stroke(); } // zinc seams
    const bay = W * 0.0315;
    for (let x = bay * 0.5; x < W; x += bay) { const dw = bay * 0.42, dt = ridge + (bal - ridge) * 0.2;
      c.fillStyle = rgbS(mixV(L.lit, L.shade, 0.2)); c.fillRect(x - dw / 2, dt, dw, bal - dt); c.beginPath(); c.moveTo(x - dw * 0.62, dt); c.lineTo(x, dt - (bal - ridge) * 0.25); c.lineTo(x + dw * 0.62, dt); c.fill(); // dormer and its pediment
      c.fillStyle = rgbS(L.win); c.beginPath(); c.moveTo(x - dw * 0.28, bal); c.lineTo(x - dw * 0.28, dt + dw * 0.32); c.arc(x, dt + dw * 0.32, dw * 0.28, Math.PI, 0); c.lineTo(x + dw * 0.28, bal); c.fill();
      c.fillStyle = rgbS(L.glass, 0.35); c.fillRect(x - dw * 0.28 + (dir > 0 ? dw * 0.3 : 0), dt + dw * 0.3, dw * 0.26, (bal - dt) * 0.5);
      c.fillStyle = rgbS(L.shade, 0.6); c.fillRect(x + dir * -dw * 0.5 - (dir < 0 ? 0 : dw * 0.14), dt, dw * 0.14, bal - dt); }
    for (let x = W * 0.05; x < W; x += W * 0.09) { c.fillStyle = rgbS(mixV(L.lit, L.shade, 0.3)); c.fillRect(x, ridge - g.ch * 0.022, W * 0.012, g.ch * 0.024); c.fillStyle = rgbS(L.shade); c.fillRect(x + (dir > 0 ? 0 : W * 0.007), ridge - g.ch * 0.022, W * 0.005, g.ch * 0.024); c.fillStyle = rgbS(mixV(L.shade, [0, 0, 0], 0.3)); c.fillRect(x - W * 0.001, ridge - g.ch * 0.024, W * 0.014, g.ch * 0.004); }
    // balustrade
    c.fillStyle = rgbS(mixV(L.lit, L.shade, 0.15)); c.fillRect(0, bal, W, g.ch * 0.004); c.fillRect(0, cor - g.ch * 0.004, W, g.ch * 0.004);
    for (let x = 0; x < W; x += W * 0.0045) { c.fillStyle = rgbS(mixV(L.lit, L.shade, 0.2)); c.fillRect(x, bal + g.ch * 0.004, W * 0.0022, cor - bal - g.ch * 0.008); }
    // the façade: attic, main floor, rusticated arcade
    stone(0, W, cor, att, 0.05); stone(0, W, att, noble, 0); stone(0, W, noble, yw, 0.08);
    c.strokeStyle = rgbS(L.shade, 0.35); c.lineWidth = Math.max(0.5, 0.6 * K); for (let y = noble + g.ch * 0.009; y < yw; y += g.ch * 0.009) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); } // rustication joints
    ledge(0, W, cor, ent - cor); ledge(0, W, att - g.ch * 0.003, g.ch * 0.006); ledge(0, W, noble - g.ch * 0.004, g.ch * 0.007);
    for (let x = 0; x < W; x += bay) { // a bay: paired pilasters, pedimented window, attic window, an arch below
      const cx = x + bay / 2, pw = bay * 0.09;
      for (const px of [x + bay * 0.04, x + bay * 0.96 - pw]) { c.fillStyle = rgbS(mixV(L.lit, [255, 255, 255], 0.1)); c.fillRect(px, ent, pw, noble - ent); c.fillStyle = rgbS(L.shade, 0.6); c.fillRect(dir > 0 ? px : px + pw * 0.6, ent, pw * 0.4, noble - ent); }
      // main-floor window, alternating triangular and segmental pediments
      const ww = bay * 0.36, wt = att + g.ch * 0.014, wb = noble - g.ch * 0.006;
      c.fillStyle = rgbS(L.shade, 0.7); c.fillRect(cx - ww / 2 - bay * 0.04, wt - g.ch * 0.004, ww + bay * 0.08, wb - wt + g.ch * 0.006); // frame recess
      c.fillStyle = rgbS(L.win); c.fillRect(cx - ww / 2, wt, ww, wb - wt);
      c.fillStyle = lin(c, 0, wt, 0, wb, [rgbS(L.glass, 0.55), rgbS(L.glass, 0.12)]); c.fillRect(cx - ww / 2, wt, ww, (wb - wt) * 0.6);
      c.strokeStyle = rgbS(mixV(L.lit, [255, 255, 255], 0.2), 0.8); c.lineWidth = Math.max(0.5, 0.6 * K); c.beginPath(); c.moveTo(cx, wt); c.lineTo(cx, wb); c.moveTo(cx - ww / 2, wt + (wb - wt) * 0.35); c.lineTo(cx + ww / 2, wt + (wb - wt) * 0.35); c.stroke();
      c.fillStyle = rgbS(mixV(L.lit, [255, 255, 255], 0.2)); c.beginPath();
      if (Math.round(x / bay) % 2) { c.moveTo(cx - ww * 0.8, wt - g.ch * 0.004); c.lineTo(cx, wt - g.ch * 0.016); c.lineTo(cx + ww * 0.8, wt - g.ch * 0.004); } else { c.moveTo(cx - ww * 0.8, wt - g.ch * 0.004); c.quadraticCurveTo(cx, wt - g.ch * 0.02, cx + ww * 0.8, wt - g.ch * 0.004); }
      c.closePath(); c.fill(); shadowBelow(cx - ww * 0.8, cx + ww * 0.8, wt - g.ch * 0.004, g.ch * 0.008 * (0.4 + L.sunH));
      // attic window
      const aw = bay * 0.28, ay0 = ent + g.ch * 0.012, ay1 = att - g.ch * 0.008; c.fillStyle = rgbS(L.win); c.fillRect(cx - aw / 2, ay0, aw, ay1 - ay0); c.fillStyle = rgbS(L.glass, 0.35); c.fillRect(cx - aw / 2, ay0, aw, (ay1 - ay0) * 0.5);
      // the arcade: a deep arch, the water lapping in it
      const arw = bay * 0.62, at = noble + g.ch * 0.012; c.fillStyle = rgbS(mixV(L.win, [0, 0, 0], 0.3)); c.beginPath(); c.moveTo(cx - arw / 2, yw); c.lineTo(cx - arw / 2, at + arw / 2); c.arc(cx, at + arw / 2, arw / 2, Math.PI, 0); c.lineTo(cx + arw / 2, yw); c.fill();
      c.fillStyle = lin(c, cx - arw / 2, 0, cx + arw / 2, 0, dir > 0 ? [rgbS(L.shade, 0.8), rgbS(L.shade, 0)] : [rgbS(L.shade, 0), rgbS(L.shade, 0.8)]); c.fill();
      c.fillStyle = rgbS(mixV(L.lit, [255, 255, 255], 0.2)); c.beginPath(); c.moveTo(cx - g.ch * 0.004, at - g.ch * 0.001); c.lineTo(cx + g.ch * 0.004, at - g.ch * 0.001); c.lineTo(cx + g.ch * 0.003, at + g.ch * 0.008); c.lineTo(cx - g.ch * 0.003, at + g.ch * 0.008); c.fill(); } // keystone
    // pavilions: projecting blocks with paired columns and a tall square dome; the clock pavilion at centre left
    const pav = (px, pw, top, clock) => { const y0 = Y(top);
      c.fillStyle = lin(c, 0, y0, 0, ridge, [rgbS(L.roofLit), rgbS(L.roof)]); const dome = cc => { cc.moveTo(px - pw * 0.47, bal); cc.lineTo(px - pw * 0.47, bal - (bal - y0) * 0.08); cc.quadraticCurveTo(px - pw * 0.4, y0 + (bal - y0) * 0.45, px - pw * 0.24, y0); cc.lineTo(px + pw * 0.24, y0); cc.quadraticCurveTo(px + pw * 0.4, y0 + (bal - y0) * 0.45, px + pw * 0.47, bal - (bal - y0) * 0.08); cc.lineTo(px + pw * 0.47, bal); cc.closePath(); };
      c.beginPath(); dome(c); c.fill();
      within(c, dome, cc => { cc.strokeStyle = rgbS(L.shade, 0.45); cc.lineWidth = Math.max(0.5, 0.7 * K); for (let i = -6; i <= 6; i++) { const u = i / 6; cc.beginPath(); cc.moveTo(px + u * pw * 0.24, y0); cc.quadraticCurveTo(px + u * pw * 0.4, y0 + (bal - y0) * 0.45, px + u * pw * 0.47, bal); cc.stroke(); }
        cc.fillStyle = rgbS(mixV(L.roofLit, [255, 255, 255], 0.2), 0.5); cc.fillRect(px - pw * 0.5, y0 + (bal - y0) * 0.62, pw, (bal - y0) * 0.03); }); // zinc ribs and a moulded band
      c.beginPath(); dome(c);
      c.fillStyle = lin(c, px - pw * 0.46, 0, px + pw * 0.46, 0, dir > 0 ? ['rgba(0,0,0,0.3)', 'rgba(0,0,0,0)', 'rgba(255,240,220,0.18)'] : ['rgba(255,200,150,0.25)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.35)']); c.fill();
      c.fillStyle = rgbS(L.roofLit); c.fillRect(px - pw * 0.2, y0 - g.ch * 0.006, pw * 0.4, g.ch * 0.006); c.fillRect(px - pw * 0.03, y0 - g.ch * 0.03, pw * 0.06, g.ch * 0.025); // cresting and lantern
      for (const sg of [-1, 1]) { c.fillStyle = rgbS(L.roof); c.beginPath(); c.arc(px + sg * pw * 0.28, y0 + (bal - y0) * 0.45, g.ch * 0.01, 0, TAU); c.fill(); c.fillStyle = rgbS(L.glass, 0.5); c.beginPath(); c.arc(px + sg * pw * 0.28, y0 + (bal - y0) * 0.45, g.ch * 0.006, 0, TAU); c.fill(); } // oeil-de-boeuf
      // the frontispiece: projecting stone with paired columns and a pediment of sculpture
      stone(px - pw / 2, px + pw / 2, bal, yw, -0.05);
      c.fillStyle = rgbS(L.shade, 0.5); c.fillRect(dir > 0 ? px - pw / 2 - W * 0.004 : px + pw / 2, bal, W * 0.004, yw - bal); // its side in shadow
      for (let i = -2; i <= 2; i++) { const colx = px + i * pw * 0.2, cw = pw * 0.05; c.fillStyle = lin(c, colx - cw / 2, 0, colx + cw / 2, 0, dir > 0 ? [rgbS(L.shade), rgbS(L.lit), rgbS(mixV(L.lit, [255, 255, 255], 0.3))] : [rgbS(mixV(L.lit, [255, 255, 255], 0.3)), rgbS(L.lit), rgbS(L.shade)]); c.fillRect(colx - cw / 2, ent, cw, noble - ent); c.fillRect(colx - cw / 2 + pw * 0.06, ent, cw, noble - ent); }
      for (let i = -1; i <= 1; i += 2) { const wx = px + i * pw * 0.1 + pw * 0.03; c.fillStyle = rgbS(L.win); c.fillRect(wx - pw * 0.04, att + g.ch * 0.01, pw * 0.08, noble - att - g.ch * 0.02); c.fillStyle = rgbS(L.glass, 0.45); c.fillRect(wx - pw * 0.04, att + g.ch * 0.01, pw * 0.08, (noble - att) * 0.4); }
      c.fillStyle = rgbS(mixV(L.lit, [255, 255, 255], 0.2)); c.beginPath(); c.moveTo(px - pw * 0.4, ent); c.lineTo(px, ent - g.ch * 0.03); c.lineTo(px + pw * 0.4, ent); c.fill(); // pediment
      c.fillStyle = rgbS(L.shade, 0.5); c.beginPath(); c.moveTo(px - pw * 0.32, ent - g.ch * 0.003); c.lineTo(px, ent - g.ch * 0.024); c.lineTo(px + pw * 0.32, ent - g.ch * 0.003); c.fill();
      for (let i = 0; i < 40; i++) { const u = rnd(), sx = px + (u - 0.5) * pw * 0.55, sy = ent - g.ch * 0.004 - rnd() * g.ch * 0.018 * (1 - Math.abs(u - 0.5) * 2); c.fillStyle = rnd() < 0.5 ? rgbS(L.lit, 0.8) : rgbS(L.shade, 0.6); c.fillRect(sx, sy, K * 1.5, K * 1.5); } // carved figures
      ledge(px - pw / 2 - W * 0.003, px + pw / 2 + W * 0.003, cor, ent - cor);
      if (clock) { const cy2 = bal - (bal - y0) * 0.25; c.fillStyle = rgbS(mixV(L.lit, [255, 255, 255], 0.3)); c.beginPath(); c.arc(px, cy2, g.ch * 0.013, 0, TAU); c.fill(); c.strokeStyle = rgbS([40, 30, 20], 0.9); c.lineWidth = Math.max(0.6, 0.9 * K); c.beginPath(); c.arc(px, cy2, g.ch * 0.013, 0, TAU); c.moveTo(px, cy2); c.lineTo(px, cy2 - g.ch * 0.009); c.moveTo(px, cy2); c.lineTo(px + g.ch * 0.006, cy2 + g.ch * 0.002); c.stroke(); } };
    pav(W * 0.04, W * 0.09, 0.34, false); pav(W * 0.34, W * 0.15, 0.27, true); pav(W * 0.96, W * 0.09, 0.34, false);
    // weathering: grime streaks under ledges, stone speckle
    for (let i = 0; i < 300; i++) { const x = rnd() * W, y = cor + rnd() * (yw - cor); c.fillStyle = rgbS(L.shade, 0.08 + rnd() * 0.08); c.fillRect(x, y, K, g.ch * (0.005 + rnd() * 0.02)); }
    for (let i = 0; i < 2200; i++) { const x = rnd() * W, y = cor + rnd() * (yw - cor); c.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.06)'; c.fillRect(x, y, 1.3 * K, K); }
    // aerial haze on the palace, the flood line, mist on the water
    c.fillStyle = lin(c, 0, Y(0.3), 0, yw, [rgbS(L.haze, 0), rgbS(L.haze, 0.22)]); c.fillRect(0, ridge - g.ch * 0.08, W, yw - ridge + g.ch * 0.08);
    c.fillStyle = lin(c, 0, yw - g.ch * 0.03, 0, yw, ['rgba(0,0,0,0)', 'rgba(20,20,30,0.55)']); c.fillRect(0, yw - g.ch * 0.03, W, g.ch * 0.03);
    c.fillStyle = lin(c, 0, yw - g.ch * 0.04, 0, yw + 2, [rgbS(L.haze, 0), rgbS(L.haze, 0.3)]); c.fillRect(0, yw - g.ch * 0.04, W, g.ch * 0.04 + 2);
  }
  function pyrFaces(py) { return [[py.FL, py.FR, py.A, 1], [py.FR, py.BR, py.A, 0.72]]; }
  function paintPyramidL(c, g, L) { // glass reflecting the hour's sky; the steel lattice; a cool glow from the hall below
    const py = louvrePyr(g), K = g.K, rnd = rng(1989), day = L === LV_L.morning;
    for (const [P0, P1, A2, lit] of pyrFaces(py)) {
      const face = cc => { cc.moveTo(...P0); cc.lineTo(...P1); cc.lineTo(...A2); cc.closePath(); };
      const by = (P0[1] + P1[1]) / 2, k = day ? (lit > 0.9 ? 1 : 0.8) : (lit > 0.9 ? 0.75 : 1);
      fillP(c, face, lin(c, 0, A2[1], 0, by, [rgbS(mixV(L.sky[1] === '#6a9ad0' ? [110, 150, 205] : [96, 80, 128], [255, 255, 255], 0.2 * k)), rgbS(mixV(L.glass, [255, 255, 255], 0.25 * k)), rgbS(mixV(L.glass, L.shade, 0.35))]));
      within(c, face, cc => {
        cc.fillStyle = lin(cc, 0, A2[1], 0, by, [rgbS(L.cs, 0.1), rgbS(L.lit, 0.25 * k), rgbS([20, 30, 50], 0.35)]); cc.fillRect(0, 0, g.W, g.H); // the palace reflected low in the glass
        cc.globalCompositeOperation = 'lighter'; cc.fillStyle = rad(cc, (P0[0] + P1[0]) / 2, by + g.ch * 0.02, 0, g.ch * 0.25, ['rgba(120,200,255,0.35)', 'rgba(60,140,255,0)']); cc.fillRect(0, 0, g.W, g.H); cc.globalCompositeOperation = 'source-over';
        const N = 16, lerp2 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
        for (let i = 0; i < N; i++) for (let j = 0; j < N - i; j++) { if (rnd() > 0.14) continue; const u = i / N, v = j / N, d = 1 / N;
          const p = (a, b) => [P0[0] + (P1[0] - P0[0]) * a + (A2[0] - P0[0]) * b, P0[1] + (P1[1] - P0[1]) * a + (A2[1] - P0[1]) * b];
          cc.fillStyle = rnd() < 0.6 ? rgbS(mixV(L.glass, [255, 255, 255], 0.5), 0.25) : 'rgba(10,20,40,0.25)'; path(cc, [p(u, v), p(u + d, v), p(u + d, v + d), p(u, v + d)]); cc.closePath(); cc.fill(); }
        cc.strokeStyle = day ? 'rgba(40,50,64,0.7)' : 'rgba(30,20,34,0.75)'; cc.lineWidth = Math.max(0.6, 1 * K);
        for (let i = 1; i < N; i++) { const u = i / N, a = lerp2(P0, P1, u); cc.beginPath(); cc.moveTo(...a); cc.lineTo(...lerp2(P0, A2, u)); cc.stroke(); cc.beginPath(); cc.moveTo(...a); cc.lineTo(...lerp2(P1, A2, 1 - u)); cc.stroke(); }
      });
      c.strokeStyle = rgbS(mixV(L.glass, [255, 255, 255], 0.5), 0.8); c.lineWidth = 1.5 * K; c.beginPath(); c.moveTo(...P0); c.lineTo(...A2); c.lineTo(...P1); c.stroke();
    }
    c.strokeStyle = rgbS(L.lit, 0.9); c.lineWidth = 2 * K; c.beginPath(); c.moveTo(...py.FL); c.lineTo(...py.FR); c.lineTo(...py.BR); c.stroke();
  }
  function paintLouvreReflL(c, g, sky, city, pyr, L) { // the world mirrored in the floodwater, tinted by the water
    const Y = v => g.top + v * g.ch, yw = Y(LV.yw), yb = Y(LV.yb), d = dpr(c);
    c.fillStyle = lin(c, 0, yw, 0, g.bot, L.water); c.fillRect(0, yw, g.W, g.H - yw);
    c.save(); c.filter = `blur(${Math.max(1.5, g.ch * 0.004)}px)`;
    c.save(); c.translate(0, 2 * yw); c.scale(1, -1); c.globalAlpha = 0.55; c.drawImage(sky, 0, 0, sky.width / d, sky.height / d); c.drawImage(city, 0, 0, city.width / d, city.height / d); c.restore();
    c.save(); c.translate(0, 2 * yb); c.scale(1, -1); c.globalAlpha = 0.6; c.drawImage(pyr, 0, 0, pyr.width / d, pyr.height / d); c.restore();
    c.restore();
    c.fillStyle = lin(c, 0, yw, 0, g.bot, [rgbS([0, 0, 0], 0.18), rgbS([0, 0, 0], 0.55)]); c.fillRect(0, yw, g.W, g.bot - yw);
    c.clearRect(0, 0, g.W, yw);
  }
  function paintLouvreVeil(c, g) {
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.22, 0, g.bot, ['rgba(4,6,10,0)', 'rgba(4,6,10,0.65)']); c.fillRect(0, g.bot - g.ch * 0.22, g.W, g.ch * 0.22 + 2);
  }
  def('floodedLouvre', (A, o) => {
    const art = Art(A); let t = 0, day = 0, wave = null, charge = 0, white = 0;
    const glowL = letterGlow('fx-omega', { halo: '#3aa8ff', fill: '#e6f6ff', blur: 16, width: 44 });
    // a bright scene: no dark pool behind the logo; a tight shadow hugging the letters keeps the gold crisp instead
    const logoEl = typeof document !== 'undefined' && document.querySelector('.logo'); let lastF = '', mapTag = '', lm = null;
    if (import.meta.env?.DEV) { window.__omega = () => { day = 1; }; window.__day = v => { day = v; }; window.__dayS = () => ({ day, wave }); }
    return {
      update(dt) {
        t += dt; charge = Math.max(0, charge - dt * 0.7); white = Math.max(0, white - dt * 1.6); const g = G(A), K = g.K, py = louvrePyr(g);
        glowL?.set(charge * this.fa, Math.max(0, charge * 1.5 - 0.5) * this.fa);
        if (logoEl) { const a = (0.5 * this.fa * (1 - 0.6 * charge)).toFixed(2), fs = `drop-shadow(0 1px 2px rgba(28,24,40,${a})) drop-shadow(0 0 9px rgba(240,205,140,0.35))`; if (fs !== lastF) logoEl.style.filter = (lastF = fs); }
        if (!wave) { day = Math.min(1, day + dt / LV.day); if (day >= 1 && !this.ending && this.fa > 0.95) { wave = { age: 0, hit: false, reset: false }; A.gpu?.emit('glow', { x: py.A[0], y: lerp(py.A[1], py.FR[1], 0.75), life: 1.0, size: g.ch * 0.55, color: '#4aa8ff', intensity: 1.2 }); } }
        if (wave) { wave.age += dt; const m = logoMap();
          if (A.gpu && wave.age < 0.5) for (let i = every(wave, 'sp', 40, dt); i-- > 0;) { const x = lerp(py.FL[0], py.BR[0], R(0.25, 0.75)), y = lerp(py.A[1], py.FR[1], R(0.4, 0.95)); A.gpu.bolt(x, y, x + R(-0.04, 0.04) * g.W, y + R(-0.05, 0.02) * g.ch, { color: '#8fd2ff', width: 6 * K, life: 0.12, forks: 1, rough: 0.4, intensity: 1.2 * this.fa }); }
          if (!wave.hit && wave.age > 0.45) { wave.hit = true; charge = 1;
            if (A.gpu && m) for (let k = 0; k < 7; k++) { const a = R(0, TAU), r0 = m.h * R(0.1, 0.35), r1 = m.h * R(0.45, 0.7); A.gpu.bolt(m.cx + Math.cos(a) * r0, m.cy + Math.sin(a) * r0 * 0.9, m.cx + Math.cos(a + R(-0.4, 0.4)) * r1, m.cy + Math.sin(a + R(-0.4, 0.4)) * r1 * 0.9, { color: '#8fd2ff', width: 10 * K, life: 0.35, forks: 2, rough: 0.35, intensity: 1.3 }); } }
          if (!wave.reset && wave.age > 1.35) { wave.reset = true; white = 1; day = 0; } // reset: morning again
          if (wave.age > 2.4) wave = null; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, tag = `${g.top | 0}`, py = louvrePyr(g), Y = v => g.top + v * g.ch, yw = Y(LV.yw);
        const layers = ['morning', 'sunset'].map(n => { const L = LV_L[n], sky = art('sky-' + n, g.W, g.H, cc => paintLouvreSkyL(cc, g, L), tag), city = art('city-' + n, g.W, g.H, cc => paintLouvreCity(cc, g, L), tag), pyr = art('pyr-' + n, g.W, g.H, cc => paintPyramidL(cc, g, L), tag);
          return { sky, city, pyr, refl: art('refl-' + n, g.W / 2, g.H / 2, cc => { cc.scale(0.5, 0.5); paintLouvreReflL(cc, g, sky, city, pyr, L); }, tag) }; });
        const k = sm(0.05, 0.95, day), both = (key, fn) => { c.globalAlpha = f; fn(layers[0][key]); if (k > 0.001) { c.globalAlpha = f * k; fn(layers[1][key]); } c.globalAlpha = f; };
        const full = im => c.drawImage(im, 0, 0, g.W, g.H);
        both('sky', full);
        // the sun along its path, sinking behind the rooftops; warmer and larger as it goes down
        const sx = g.W * lerp(LV_SUN[0][0], LV_SUN[1][0], day), sy = g.top + g.ch * (lerp(LV_SUN[0][1], LV_SUN[1][1], day) - Math.sin(day * Math.PI) * 0.06), sc = mixV([255, 250, 236], [255, 180, 96], k);
        c.globalCompositeOperation = 'lighter';
        glow(c, sx, sy, g.ch * (0.5 + 0.3 * k), rgbS(sc), (0.35 + 0.15 * k) * f); glow(c, sx, sy, g.ch * 0.12, rgbS(mixV(sc, [255, 255, 255], 0.5)), 0.7 * f);
        c.fillStyle = rgbS(mixV(sc, [255, 255, 255], 0.6), f); c.beginPath(); c.arc(sx, sy, g.ch * (0.028 + 0.008 * k), 0, TAU); c.fill();
        c.globalCompositeOperation = 'source-over';
        both('city', full);
        // the water: the reflection shivering in strips
        const d = layers[0].refl.width / g.W, hs = 2 * K;
        for (let y = yw; y < g.bot; y += hs) { const u = (y - yw) / (g.bot - yw), dx = (Math.sin(y * 0.07 / K + t * 1.4) * 1.4 + Math.sin(y * 0.023 / K - t * 0.9) * 2.4) * K * (0.3 + u * 1.4);
          both('refl', im => c.drawImage(im, 0, y * d, im.width, hs * d + 1, dx, y, g.W, hs + 0.5)); }
        // the sun's glitter path on the water
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 40; i++) { const q = (i * 0.618 + 0.1) % 1, y = lerp(yw + 2 * K, g.bot, q ** 1.4), sp = g.ch * (0.01 + 0.08 * q), x = sx + Math.sin(i * 7.3 + t * 0.5) * sp, a = (0.1 + 0.4 * Math.max(0, Math.sin(t * 2.5 + i * 2.1))) * (1 - q * 0.6);
          c.fillStyle = rgbS(mixV(sc, [255, 255, 255], 0.3), a * f); c.fillRect(x - g.ch * 0.01 * (1 + q), y, g.ch * 0.02 * (1 + q), 1.2 * K); }
        c.globalCompositeOperation = 'source-over';
        both('pyr', full);
        // the Omega's cool light breathing inside the glass, stronger toward evening
        const pulse = 0.82 + 0.12 * Math.sin(t * 1.7) + 0.06 * Math.sin(t * 5.3) + 0.6 * charge, bx = lerp(py.FL[0], py.BR[0], 0.48), by = Y(LV.yb);
        c.save(); c.beginPath(); for (const [P0, P1, A2] of pyrFaces(py)) { c.moveTo(...P0); c.lineTo(...P1); c.lineTo(...A2); c.closePath(); } c.clip();
        c.globalCompositeOperation = 'lighter'; glow(c, bx, by, g.ch * 0.3, '#3a9cff', (0.12 + 0.2 * day) * pulse * f); glow(c, bx, by, g.ch * 0.12, '#d8f2ff', (0.1 + 0.25 * day) * pulse * f);
        c.restore();
        // the reset: a ring of blue light racing out over the water
        if (wave) { const a = wave.age, u = a / 1.6; if (u < 1) { const r = g.W * (0.03 + u * 1.1), al = (1 - u) ** 1.5 * f;
          c.globalCompositeOperation = 'lighter'; c.strokeStyle = `rgba(110,190,255,${0.55 * al})`; c.lineWidth = (3 + 14 * (1 - u)) * K; c.beginPath(); c.ellipse(bx, by - g.ch * 0.1, r, r * 0.45, 0, 0, TAU); c.stroke();
          c.strokeStyle = `rgba(230,248,255,${0.45 * al})`; c.lineWidth = 1.5 * K; c.stroke(); c.globalCompositeOperation = 'source-over'; } }
        c.drawImage(art('veil', g.W, g.H, cc => paintLouvreVeil(cc, g), tag), 0, 0, g.W, g.H);
        // the hour's light gathered softly behind the monogram: cream in the morning, peach at sunset, blue when the Omega fires
        if (mapTag !== tag + g.W) { lm = logoMap(); mapTag = tag + g.W; }
        if (lm) { const gc = mixV(mixV([255, 244, 222], [255, 196, 150], k), [150, 210, 255], Math.min(1, charge * 1.2));
          c.save(); c.globalCompositeOperation = 'screen'; c.translate(lm.cx, lm.cy); c.scale(1.35, 1); const gr = lm.h * 0.9;
          c.fillStyle = rad(c, 0, 0, 0, gr, [rgbS(gc, (0.24 + 0.12 * charge) * f), [0.45, rgbS(gc, (0.12 + 0.06 * charge) * f)], rgbS(gc, 0)]); c.fillRect(-gr, -gr, gr * 2, gr * 2); c.restore(); }
        if (white > 0) { c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(220,238,255,${0.85 * white * white * f})`; c.fillRect(0, 0, g.W, g.H); c.globalCompositeOperation = 'source-over'; }
        c.globalAlpha = 1;
      },
      dispose() { glowL?.remove(); if (logoEl) logoEl.style.filter = ''; },
    };
  });

  /* =================================================================
     17  The Odyssey — the Trojan Horse before the walls of Troy, by night
     ================================================================= */
  /* Painted once: a moonlit night; Troy's great walls and the Scaean Gate across the back, torches along the battlements,
     the citadel and its temples climbing the hill behind; the empty beach in front, the wheel tracks running to the gate; and
     the colossal horse itself, raw timbers lashed with rope, moonlight on its back, torchlight warming its flank.
     Per frame: wall torches flicker, two standing torches burn by the horse (GPU flame) with embers drifting, haze drifts.
     The logo gimmick: a Greek-key meander of molten bronze light runs round the monogram, the letters warm to bronze, embers. */
  const TH = { x: 0.775, y: 0.885, u: 0.62 }; // the horse: platform centre (× W, × picture height), size (× picture height)
  function horseParts() { // local coords: x right, y up, in units of the horse's height
    return {
      platform: [[-0.31, 0.05], [0.31, 0.05], [0.31, 0.1], [-0.31, 0.1]],
      legsFar: [[[-0.15, 0.1], [-0.105, 0.1], [-0.11, 0.44], [-0.155, 0.44]], [[0.2, 0.1], [0.245, 0.1], [0.24, 0.44], [0.195, 0.44]]],
      legsNear: [[[-0.22, 0.1], [-0.17, 0.1], [-0.175, 0.45], [-0.225, 0.45]], [[0.13, 0.1], [0.18, 0.1], [0.175, 0.45], [0.125, 0.45]]],
      torso: [[-0.27, 0.46], [-0.24, 0.42], [0.24, 0.42], [0.28, 0.47], [0.29, 0.6], [0.24, 0.65], [-0.17, 0.65], [-0.27, 0.6]],
      neck: [[-0.3, 0.5], [-0.12, 0.64], [-0.25, 0.92], [-0.39, 0.87]],
      head: [[-0.25, 0.94], [-0.33, 0.99], [-0.53, 0.83], [-0.53, 0.76], [-0.45, 0.745], [-0.35, 0.83]],
      ears: [[[-0.27, 0.95], [-0.26, 1.03], [-0.235, 0.94]], [[-0.31, 0.97], [-0.305, 1.04], [-0.28, 0.96]]],
      tail: [[0.27, 0.6], [0.31, 0.61], [0.36, 0.42], [0.33, 0.38], [0.3, 0.5]],
    };
  }
  function paintTrojanHorse(c, g) {
    const u = g.ch * TH.u, hx = g.W * TH.x, hy = g.top + g.ch * TH.y, K = g.K, rnd = rng(1184);
    const X = x => hx + x * u, Y = y => hy - y * u, poly = pts => cc => { pts.forEach(([x, y], i) => (i ? cc.lineTo(X(x), Y(y)) : cc.moveTo(X(x), Y(y)))); cc.closePath(); };
    const H = horseParts();
    const wood = (P, tone, planks, vertical) => {
      const [r, gg, b] = [92 * tone, 64 * tone, 40 * tone];
      fillP(c, P, lin(c, 0, Y(1), 0, Y(0), [`rgb(${r * 1.1 | 0},${gg * 1.05 | 0},${b | 0})`, `rgb(${r * 0.7 | 0},${gg * 0.66 | 0},${b * 0.6 | 0})`]));
      within(c, P, cc => {
        // the planks: seams, butt joints, grain
        cc.strokeStyle = 'rgba(20,10,6,0.6)'; cc.lineWidth = Math.max(0.8, u * 0.003);
        if (!vertical) for (let y = 0; y < 1.1; y += planks) { const j = (rnd() - 0.5) * planks * 0.15; cc.beginPath(); cc.moveTo(X(-0.6), Y(y + j)); cc.lineTo(X(0.6), Y(y + j * 1.5)); cc.stroke();
          for (let x = -0.6 + rnd() * 0.15; x < 0.6; x += 0.1 + rnd() * 0.16) { cc.beginPath(); cc.moveTo(X(x), Y(y + j)); cc.lineTo(X(x), Y(y + planks + j)); cc.stroke(); } }
        else for (let x = -0.6; x < 0.6; x += planks) { cc.beginPath(); cc.moveTo(X(x), Y(0)); cc.lineTo(X(x + 0.01), Y(1.1)); cc.stroke(); }
        cc.globalAlpha = 0.5; grain(cc, rnd, X(-0.6), Y(1.05), u * 1.2, u * 1.05, 120, 'rgba(30,16,8,0.6)', Math.max(0.5, u * 0.0012), 0.004, vertical ? Math.PI / 2 : 0); cc.globalAlpha = 1;
        speckle(cc, rnd, X(-0.6), Y(1.05), u * 1.2, u * 1.05, 260, ['rgba(0,0,0,0.25)', 'rgba(200,160,110,0.12)'], 0.5 * K, 1.6 * K);
      });
      inner(c, P, 'rgba(150,175,230,0.55)', u * 0.02, u * 0.012, u * 0.014); // moonlight on the upper-left edges
      inner(c, P, 'rgba(255,140,60,0.5)', u * 0.05, -u * 0.02, -u * 0.012); // torchlight from the lower right
      inner(c, P, 'rgba(0,0,0,0.5)', u * 0.06, 0, -u * 0.03); // occlusion underneath
    };
    // ground shadow
    contact(c, hx, Y(0.04), u * 0.42, u * 0.05, 0.75);
    // far legs, then the platform and wheels
    for (const L of H.legsFar) wood(poly(L), 0.55, 0.5, true);
    wood(poly(H.platform), 0.8, 0.025, false);
    for (const wx of [-0.25, -0.09, 0.09, 0.25]) { const cx = X(wx), cy = Y(0.045), r = u * 0.048;
      c.fillStyle = rad(c, cx - r * 0.3, cy - r * 0.3, 0, r, ['#7a5636', '#4a3220', '#22160c']); c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(20,10,6,0.8)'; c.lineWidth = u * 0.004; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9); c.stroke(); }
      c.beginPath(); c.arc(cx, cy, r * 0.92, 0, TAU); c.stroke(); c.fillStyle = '#2a1a0e'; c.beginPath(); c.arc(cx, cy, r * 0.22, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(170,190,230,0.35)'; c.lineWidth = u * 0.003; c.beginPath(); c.arc(cx, cy, r, Math.PI * 1.05, Math.PI * 1.6); c.stroke(); }
    // tail of rope, the torso, near legs, neck, head
    wood(poly(H.tail), 0.6, 0.012, true);
    wood(poly(H.torso), 1, 0.028, false);
    // the hatch in the belly, its edges, a coil of rope hanging from it
    { const hp = poly([[-0.05, 0.42], [0.09, 0.42], [0.09, 0.47], [-0.05, 0.47]]); c.strokeStyle = 'rgba(10,6,4,0.85)'; c.lineWidth = u * 0.004; c.beginPath(); hp(c); c.stroke();
      c.strokeStyle = 'rgba(170,140,90,0.8)'; c.lineWidth = u * 0.004; c.beginPath(); c.moveTo(X(0.06), Y(0.42)); c.bezierCurveTo(X(0.065), Y(0.35), X(0.04), Y(0.3), X(0.05), Y(0.24)); c.stroke(); }
    for (const L of H.legsNear) wood(poly(L), 0.85, 0.5, true);
    wood(poly(H.neck), 0.95, 0.03, false);
    // the mane: split planks standing up along the neck
    for (let i = 0; i < 11; i++) { const v = i / 10, bx = lerp(-0.13, -0.25, v), by = lerp(0.64, 0.93, v), l = 0.05 + (i % 3) * 0.012;
      wood(poly([[bx - 0.012, by], [bx + 0.012, by - 0.01], [bx + 0.03 + l * 0.6, by + l * 0.5], [bx + 0.012 + l * 0.6, by + l * 0.6]]), 0.75, 0.5, true); }
    wood(poly(H.head), 1, 0.024, false);
    for (const E of H.ears) wood(poly(E), 0.8, 0.5, true);
    // eye and nostril: carved, dark; a glint of moonlight
    c.fillStyle = '#140a06'; c.beginPath(); c.ellipse(X(-0.36), Y(0.89), u * 0.014, u * 0.008, -0.6, 0, TAU); c.fill(); c.beginPath(); c.ellipse(X(-0.51), Y(0.79), u * 0.008, u * 0.005, -0.6, 0, TAU); c.fill();
    c.fillStyle = 'rgba(190,210,255,0.6)'; c.beginPath(); c.arc(X(-0.363), Y(0.893), u * 0.003, 0, TAU); c.fill();
    // rope lashings at the joints
    c.strokeStyle = 'rgba(120,96,64,0.8)'; c.lineWidth = u * 0.0035;
    for (const [x, y, w] of [[-0.2, 0.43, 0.06], [-0.13, 0.43, 0.06], [0.15, 0.43, 0.06], [0.22, 0.43, 0.06], [-0.27, 0.62, 0.06], [-0.3, 0.88, 0.05]]) for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(X(x - w / 2), Y(y + k * 0.008)); c.lineTo(X(x + w / 2), Y(y + k * 0.008 - 0.012)); c.stroke(); }
  }
  function paintTroy(c, g) {
    const W = g.W, Y = v => g.top + v * g.ch, rnd = rng(1260), hz = Y(0.63), moon = [W * 0.2, Y(0.13)];
    // sky: deep blue night, the moon in a ring of haze, clouds silvered on their tops
    c.fillStyle = lin(c, 0, 0, 0, hz, ['#060a18', [0.5, '#101c36'], [0.85, '#24304a'], '#3a3a48']); c.fillRect(0, 0, W, hz + 2);
    c.globalCompositeOperation = 'lighter'; glow(c, moon[0], moon[1], g.ch * 0.45, '#6a86c0', 0.35); glow(c, moon[0], moon[1], g.ch * 0.1, '#c8d8ff', 0.6); c.globalCompositeOperation = 'source-over';
    c.fillStyle = rad(c, moon[0] - g.ch * 0.012, moon[1] - g.ch * 0.012, 0, g.ch * 0.045, ['#ffffff', '#e8eef8', '#b8c4d8']); c.beginPath(); c.arc(moon[0], moon[1], g.ch * 0.04, 0, TAU); c.fill();
    c.fillStyle = 'rgba(120,130,150,0.25)'; for (const [dx, dy, r] of [[-0.01, 0.006, 0.01], [0.012, -0.008, 0.007], [0.004, 0.015, 0.006]]) { c.beginPath(); c.arc(moon[0] + dx * g.ch, moon[1] + dy * g.ch, r * g.ch, 0, TAU); c.fill(); }
    for (let i = 0; i < 2200; i++) { const x = rnd() * W, y = g.top + rnd() ** 1.4 * (hz - g.top) * 0.8, a = rnd() ** 3 * 0.8 * (1 - Math.min(1, Math.hypot(x - moon[0], y - moon[1]) < g.ch * 0.2 ? 1 : 0)); c.fillStyle = `rgba(220,230,255,${a})`; c.fillRect(x, y, 1, 1); }
    for (let i = 0; i < 70; i++) { const x = rnd() * W * 1.2 - W * 0.1, y = Y(0.05 + rnd() * 0.3), w = W * (0.05 + rnd() * 0.12), h = w * (0.12 + rnd() * 0.12), m = clamp(1 - Math.hypot(x - moon[0], y - moon[1]) / (W * 0.45), 0, 1);
      c.save(); c.translate(x, y); c.scale(1, h / w); c.fillStyle = rad(c, 0, -w * 0.3, 0, w, [`rgba(${(80 + 120 * m) | 0},${(90 + 120 * m) | 0},${(120 + 120 * m) | 0},${0.25 + 0.2 * m})`, 'rgba(20,26,44,0.2)', 'rgba(14,20,36,0)']); c.beginPath(); c.arc(0, 0, w, 0, TAU); c.fill(); c.restore(); }
    // the hill of Troy: the citadel and temples climbing behind the walls
    c.fillStyle = '#1a2032'; c.beginPath(); c.moveTo(0, Y(0.42)); c.quadraticCurveTo(W * 0.25, Y(0.24), W * 0.45, Y(0.27)); c.quadraticCurveTo(W * 0.62, Y(0.3), W * 0.75, Y(0.42)); c.lineTo(W * 0.75, hz); c.lineTo(0, hz); c.closePath(); c.fill();
    for (let i = 0; i < 70; i++) { const x = W * (0.02 + rnd() * 0.7), top = Y(0.27 + Math.abs(x / W - 0.35) * 0.45 + rnd() * 0.05), w = W * (0.012 + rnd() * 0.03), h = g.ch * (0.02 + rnd() * 0.04);
      c.fillStyle = `rgb(${24 + rnd() * 14 | 0},${30 + rnd() * 14 | 0},${46 + rnd() * 14 | 0})`; c.fillRect(x, top, w, h + g.ch * 0.2); c.fillStyle = 'rgba(150,170,215,0.25)'; c.fillRect(x, top, w, 1.2 * g.K);
      if (rnd() < 0.35) { c.fillStyle = `rgba(255,${150 + rnd() * 60 | 0},80,0.8)`; c.fillRect(x + w * rnd(), top + h * 0.5, 1.6 * g.K, 2.2 * g.K); } }
    { const tx = W * 0.42, ty = Y(0.25), tw = W * 0.1; // the temple of Athena on the summit
      c.fillStyle = '#2a3248'; c.beginPath(); c.moveTo(tx - tw * 0.55, ty); c.lineTo(tx, ty - g.ch * 0.035); c.lineTo(tx + tw * 0.55, ty); c.closePath(); c.fill();
      c.fillRect(tx - tw / 2, ty, tw, g.ch * 0.05); c.fillStyle = '#121828'; for (let k = 0; k < 7; k++) c.fillRect(tx - tw / 2 + tw * (0.06 + k * 0.142), ty + g.ch * 0.008, tw * 0.05, g.ch * 0.036);
      c.strokeStyle = 'rgba(170,190,240,0.4)'; c.lineWidth = 1.2 * g.K; c.beginPath(); c.moveTo(tx - tw * 0.55, ty); c.lineTo(tx, ty - g.ch * 0.035); c.stroke(); }
    // the walls: sloping courses of great stone, towers, the Scaean Gate
    const wt = Y(0.4), wb = hz, gx = W * 0.34;
    const wallP = cc => { cc.moveTo(-10, wb); cc.lineTo(-10, wt); for (let x = 0; x <= W * 0.86; x += W * 0.012) { const m = ((x / (W * 0.012)) | 0) % 2; cc.lineTo(x, wt - (m ? g.ch * 0.012 : 0)); cc.lineTo(x + W * 0.012, wt - (m ? g.ch * 0.012 : 0)); } cc.lineTo(W * 0.88, wt + g.ch * 0.06); cc.lineTo(W * 0.92, wb); cc.closePath(); };
    fillP(c, wallP, lin(c, 0, wt, 0, wb, ['#3a3e50', '#2a2c38', '#1c1c24']));
    within(c, wallP, cc => {
      cc.strokeStyle = 'rgba(10,10,16,0.45)'; cc.lineWidth = Math.max(0.7, g.K * 0.8);
      for (let y = wt + g.ch * 0.012; y < wb; y += g.ch * 0.018) { cc.beginPath(); cc.moveTo(0, y); cc.lineTo(W, y); cc.stroke(); const off = rnd() * W * 0.03; for (let x = off; x < W; x += W * (0.02 + rnd() * 0.02)) { cc.beginPath(); cc.moveTo(x, y); cc.lineTo(x, y + g.ch * 0.018); cc.stroke(); } }
      speckle(cc, rnd, 0, wt, W, wb - wt, 4000, ['rgba(0,0,0,0.2)', 'rgba(170,180,210,0.07)'], 0.5 * g.K, 1.6 * g.K);
      cc.fillStyle = lin(cc, 0, 0, W, 0, ['rgba(120,140,200,0.2)', 'rgba(120,140,200,0)']); cc.fillRect(0, wt, W, wb - wt); // moonlit on the left
      cc.fillStyle = lin(cc, 0, wb - g.ch * 0.08, 0, wb, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.5)']); cc.fillRect(0, wb - g.ch * 0.08, W, g.ch * 0.08);
    });
    for (const tx of [W * 0.06, gx - W * 0.07, gx + W * 0.07, W * 0.62, W * 0.82]) { const tw = W * 0.05, tt = Y(0.33); // towers
      c.fillStyle = lin(c, tx - tw / 2, 0, tx + tw / 2, 0, ['#4a4e62', '#32343f', '#24252e']); c.fillRect(tx - tw / 2, tt, tw, wb - tt);
      for (let k = 0; k < 4; k++) c.fillRect(tx - tw / 2 + k * tw * 0.28, tt - g.ch * 0.014, tw * 0.16, g.ch * 0.015);
      c.fillStyle = 'rgba(160,180,230,0.3)'; c.fillRect(tx - tw / 2, tt, 1.3 * g.K, wb - tt);
      c.fillStyle = 'rgba(255,170,80,0.85)'; c.fillRect(tx - g.K, tt + g.ch * 0.05, 2 * g.K, g.ch * 0.014); }
    // the gate: a great dark opening under a lintel, its doors shut
    { const gw = W * 0.07, gt = Y(0.47); c.fillStyle = '#0a0a0e'; c.fillRect(gx - gw / 2, gt, gw, wb - gt);
      c.fillStyle = lin(c, gx - gw / 2, 0, gx + gw / 2, 0, ['#3a2618', '#4a3220', '#2a1a10']); c.fillRect(gx - gw * 0.46, gt + g.ch * 0.012, gw * 0.92, wb - gt - g.ch * 0.012);
      c.strokeStyle = 'rgba(10,6,4,0.8)'; c.lineWidth = g.K; for (let k = 1; k < 8; k++) { c.beginPath(); c.moveTo(gx - gw * 0.46 + k * gw * 0.115, gt + g.ch * 0.012); c.lineTo(gx - gw * 0.46 + k * gw * 0.115, wb); c.stroke(); }
      c.fillStyle = '#5a5e70'; c.fillRect(gx - gw * 0.62, gt - g.ch * 0.016, gw * 1.24, g.ch * 0.02); }
    // the beach
    c.fillStyle = lin(c, 0, hz, 0, g.bot, ['#3a3a44', [0.3, '#2e2c34'], '#17161c']); c.fillRect(0, hz, W, g.bot - hz + 2);
    for (let i = 0; i < 9000; i++) { const y = hz + rnd() ** 1.5 * (g.bot - hz), x = rnd() * W, k = (y - hz) / (g.bot - hz); c.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${0.1 + 0.15 * k})` : `rgba(180,190,220,${0.04 + 0.06 * k})`; c.fillRect(x, y, (0.6 + k * 2) * g.K, (0.5 + k) * g.K); }
    c.fillStyle = rad(c, moon[0], hz + g.ch * 0.05, 0, W * 0.5, ['rgba(140,160,210,0.18)', 'rgba(140,160,210,0)']); c.fillRect(0, hz, W, g.bot - hz); // moonlight on the sand
    // the wheel tracks running from the horse to the gate
    c.strokeStyle = 'rgba(8,8,12,0.45)'; for (const off of [-1, 1]) { c.lineWidth = 3 * g.K; c.beginPath(); c.moveTo(gx + off * W * 0.012, wb); c.quadraticCurveTo(W * 0.55, Y(0.74), W * TH.x + off * g.ch * TH.u * 0.2, g.top + g.ch * TH.y); c.stroke(); }
    // the abandoned Greek camp: spears driven into the sand, a bronze shield, a burnt-out fire ring
    for (const [x, a, l] of [[0.06, -0.25, 0.2], [0.09, 0.12, 0.17], [0.115, -0.05, 0.22], [0.2, 0.3, 0.14]]) { const bx = W * x, by = Y(0.88 + (x * 7 % 1) * 0.03), tx = bx + Math.sin(a) * g.ch * l, ty = by - Math.cos(a) * g.ch * l;
      c.strokeStyle = '#2a1c12'; c.lineWidth = 3 * g.K; c.beginPath(); c.moveTo(bx, by); c.lineTo(tx, ty); c.stroke(); c.strokeStyle = 'rgba(160,180,230,0.35)'; c.lineWidth = 1 * g.K; c.beginPath(); c.moveTo(bx - g.K, by); c.lineTo(tx - g.K, ty); c.stroke();
      c.fillStyle = lin(c, tx - 4 * g.K, 0, tx + 4 * g.K, 0, ['#5a4a30', '#c8a868', '#4a3a24']); c.beginPath(); c.moveTo(tx + Math.sin(a) * g.ch * 0.03, ty - Math.cos(a) * g.ch * 0.03); c.lineTo(tx + Math.cos(a) * 4 * g.K, ty + Math.sin(a) * 4 * g.K); c.lineTo(tx - Math.cos(a) * 4 * g.K, ty - Math.sin(a) * 4 * g.K); c.closePath(); c.fill();
      contact(c, bx, by, g.ch * 0.02, g.ch * 0.005, 0.5); }
    { const sx = W * 0.155, sy = Y(0.86), sr = g.ch * 0.06; c.save(); c.translate(sx, sy); c.rotate(-0.25); c.scale(0.55, 1);
      c.fillStyle = rad(c, -sr * 0.3, -sr * 0.4, 0, sr * 1.1, ['#d8b070', '#9a7038', '#4a3418', '#22180a']); c.beginPath(); c.arc(0, 0, sr, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(30,20,8,0.8)'; c.lineWidth = sr * 0.06; c.beginPath(); c.arc(0, 0, sr * 0.82, 0, TAU); c.stroke(); c.fillStyle = 'rgba(200,170,110,0.6)'; c.beginPath(); c.arc(0, 0, sr * 0.16, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(180,200,240,0.45)'; c.lineWidth = sr * 0.04; c.beginPath(); c.arc(0, 0, sr * 0.97, Math.PI * 1.05, Math.PI * 1.55); c.stroke(); c.restore(); contact(c, sx + g.ch * 0.01, sy + sr * 0.9, sr * 0.5, sr * 0.1, 0.6); }
    { const fx = W * 0.31, fy = Y(0.82), fr = g.ch * 0.035; for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; c.fillStyle = '#2a2a30'; c.beginPath(); c.ellipse(fx + Math.cos(a) * fr, fy + Math.sin(a) * fr * 0.3, fr * 0.22, fr * 0.13, 0, 0, TAU); c.fill(); }
      c.fillStyle = '#0c0a0a'; c.beginPath(); c.ellipse(fx, fy, fr * 0.75, fr * 0.2, 0, 0, TAU); c.fill(); c.globalCompositeOperation = 'lighter'; glow(c, fx, fy, fr * 0.6, '#ff5a1a', 0.5); c.globalCompositeOperation = 'source-over'; }
    // torchlight pooling on the sand by the horse
    c.globalCompositeOperation = 'lighter'; c.save(); c.translate(W * 0.93, Y(0.86)); c.scale(1, 0.3); glow(c, 0, 0, W * 0.22, '#ff8a3a', 0.35); c.restore(); c.save(); c.translate(W * 0.56, Y(0.86)); c.scale(1, 0.3); glow(c, 0, 0, W * 0.15, '#ff8a3a', 0.25); c.restore(); c.globalCompositeOperation = 'source-over';
  }
  function paintTroyVeil(c, g) {
    const m = logoMap(), cy = m ? m.cy : g.top + g.ch * 0.45;
    c.fillStyle = rad(c, g.cx, cy, 0, g.ch * 0.42, ['rgba(6,8,16,0.5)', [0.6, 'rgba(6,8,16,0.25)'], 'rgba(6,8,16,0)']); c.fillRect(0, 0, g.W, g.H);
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.22, 0, g.bot, ['rgba(4,4,8,0)', 'rgba(4,4,8,0.75)']); c.fillRect(0, g.bot - g.ch * 0.22, g.W, g.ch * 0.22 + 2);
  }
  /* a Greek-key ring of light: the meander path around a circle, as polar (angle, radius) points */
  function meanderRing(n, r0, r1) {
    const pts = [], st = TAU / n, rr = k => lerp(r0, r1, k);
    for (let i = 0; i < n; i++) { const a = i * st, A = q => a + st * q;
      // one key: out, across, down, back, up a little, across and out to the next
      pts.push([A(0), rr(0)], [A(0), rr(1)], [A(0.8), rr(1)], [A(0.8), rr(0.25)], [A(0.35), rr(0.25)], [A(0.35), rr(0.65)], [A(0.55), rr(0.65)], [A(0.55), rr(0.45)], [A(0.55), rr(0.45)], [A(1), rr(0)]); }
    return pts;
  }
  def('trojanHorse', (A, o) => {
    const art = Art(A); let t = 0, next = o.first ?? 4.5, key = null, warm = 0, flames = null;
    const glowL = letterGlow('fx-bronze', { halo: '#ff9a3a', fill: '#ffd9a0', blur: 14, width: 40 });
    const KEY = meanderRing(28, 0, 1);
    if (import.meta.env?.DEV) window.__meander = () => { next = 0; };
    return {
      update(dt) {
        t += dt; warm = Math.max(0, warm - dt * 0.45); const g = G(A), K = g.K, u = g.ch * TH.u, hx = g.W * TH.x, hy = g.top + g.ch * TH.y;
        glowL?.set(warm * this.fa * 0.85, Math.max(0, warm * 1.3 - 0.45) * this.fa);
        if (A.gpu) {
          if (!flames) flames = [A.gpu.flame({ palette: 'fire', speed: 1.2, turbulence: 1.4 }), A.gpu.flame({ palette: 'fire', speed: 1.1, turbulence: 1.5 })];
          const tp = [[hx + u * 0.42, hy - u * 0.2], [hx - u * 0.48, hy - u * 0.16]];
          flames.forEach((fl, i) => fl.set({ x: tp[i][0], y: tp[i][1], w: u * 0.07, h: u * 0.16, alpha: this.fa * (this.ending ? 0.5 : 1) }));
          if (!this.ending) for (let i = every(this, 'smk', 2.5, dt); i-- > 0;) A.gpu.emit('smoke', { x: g.W * 0.31 + R(-6, 6) * K, y: g.top + g.ch * 0.81, vx: R(4, 14) * K, vy: -R(14, 26) * K, gy: -4 * K, drag: 0.2, life: R(4, 6), size0: g.ch * 0.01, size1: g.ch * 0.07, color: '#3a3a44', intensity: 0.35 * this.fa });
          if (!this.ending) for (let i = every(this, 'emb', 10, dt); i-- > 0;) { const p = tp[(Math.random() * 2) | 0]; A.gpu.emit('spark', { x: p[0], y: p[1] - u * 0.08, vx: R(-20, 30) * K, vy: -R(60, 140) * K, gy: -20 * K, drag: 0.5, turb: 40 * K, life: R(1, 2.5), size: R(1.5, 3) * K, color: pick(['#ffb050', '#ff7a2a']), intensity: 2.2 * this.fa }); }
        }
        if (!key && !this.ending && (next = Math.max(0, next - dt)) <= 0 && this.fa > 0.95) { next = R(9, 12); key = { age: 0, lit: false }; }
        if (key) { key.age += dt; if (!key.lit && key.age > 1.3) { key.lit = true; warm = 1; const m = logoMap(); if (m) A.burst(m.cx, m.cy, { c: ['#ffd9a0', '#ff9a3a', '#fff2d0'], n: [26, 36], g: -40, speed: [80, 260], life: [0.8, 1.6], size: [2, 3.5] }); }
          if (key.age > 3.6) key = null; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, tag = `${g.top | 0}`;
        c.globalAlpha = f;
        c.drawImage(art('troy', g.W, g.H, cc => paintTroy(cc, g), tag), 0, 0, g.W, g.H);
        // torches along the battlements, flickering
        c.globalCompositeOperation = 'lighter';
        const tt = g.top + g.ch * 0.33 + g.ch * 0.056;
        for (const [i, tx] of [g.W * 0.06, g.W * 0.27, g.W * 0.41, g.W * 0.62, g.W * 0.82].entries()) { const fl = 0.75 + 0.15 * Math.sin(t * 9 + i * 2) + 0.1 * Math.sin(t * 23 + i); glow(c, tx, tt, g.ch * 0.05, '#ff8a3a', 0.4 * fl * f); glow(c, tx, tt, g.ch * 0.012, '#fff0c0', 0.8 * fl * f); }
        c.globalCompositeOperation = 'source-over';
        c.drawImage(art('horse', g.W, g.H, cc => paintTrojanHorse(cc, g), tag), 0, 0, g.W, g.H);
        // the torch poles by the horse (the GPU flames burn on top of them)
        const u = g.ch * TH.u, hx = g.W * TH.x, hy = g.top + g.ch * TH.y;
        for (const [x, y] of [[hx + u * 0.42, hy - u * 0.2], [hx - u * 0.48, hy - u * 0.16]]) { c.fillStyle = '#2a1a10'; c.fillRect(x - 2.5 * K, y, 5 * K, hy - y + u * 0.02); c.fillStyle = '#3a2416'; c.fillRect(x - 5 * K, y - 3 * K, 10 * K, 7 * K);
          if (!A.gpu) { c.globalCompositeOperation = 'lighter'; glow(c, x, y - u * 0.05, u * 0.12, '#ff9a3a', 0.7 * f); c.globalCompositeOperation = 'source-over'; } }
        c.drawImage(art('veil', g.W, g.H, cc => paintTroyVeil(cc, g), tag), 0, 0, g.W, g.H);
        // the meander of light
        if (key) { const m = logoMap(); if (m) {
          const a = key.age, draw = sm(0, 1.3, a), out = 1 - sm(2.6, 3.6, a), r0 = m.h * 0.6, r1 = m.h * 0.68, n = KEY.length, upto = Math.floor(n * draw);
          c.save(); c.translate(m.cx, m.cy); c.scale(1.12, 1);
          c.globalCompositeOperation = 'lighter';
          for (const [lw, col, al] of [[10 * K, '255,120,40', 0.25], [3.5 * K, '255,170,80', 0.8], [1.3 * K, '255,236,200', 0.9]]) {
            c.strokeStyle = `rgba(${col},${al * out * f})`; c.lineWidth = lw; c.beginPath();
            for (let i = 0; i <= upto && i < n; i++) { const [ang, k] = KEY[i], r = lerp(r0, r1, k); const x = Math.cos(ang - Math.PI / 2) * r, y = Math.sin(ang - Math.PI / 2) * r; i ? c.lineTo(x, y) : c.moveTo(x, y); }
            c.stroke(); }
          if (draw < 1) { const [ang, k] = KEY[Math.min(n - 1, upto)], r = lerp(r0, r1, k); glow(c, Math.cos(ang - Math.PI / 2) * r, Math.sin(ang - Math.PI / 2) * r, 18 * K, '#ffd08a', 0.9 * f); }
          c.restore(); c.globalCompositeOperation = 'source-over'; } }
        c.globalAlpha = 1;
      },
      dispose() { flames?.forEach(fl => fl.remove()); flames = null; glowL?.remove(); },
    };
  });

  /* =================================================================
     18  Project Hail Mary — the Hail Mary in orbit over Adrian, Tau Ceti blazing, the Petrova line
     ================================================================= */
  /* Painted once: deep space with the Milky Way; Tau Ceti high on the right (bloom, diffraction spikes, a lens streak); the planet
     Adrian's limb sweeping across the bottom, cloud bands lit from the star, a terminator into night on the left, a thin bright
     atmosphere; the Hail Mary (crew module, spine of Astrophage fuel tanks, the spin drive) rim-lit by the star.
     Per frame: the ship drifts and its spin drive glows infrared, the Petrova line shimmers from the star into Adrian's air with
     Astrophage flowing along it, the star breathes.
     The logo gimmick: a stream of Astrophage peels off the Petrova line and swarms onto the monogram, the letters flare infrared
     red as it soaks up the light, then the swarm drifts away. */
  const PHM = { star: [0.86, 0.13], planet: [0.42, 2.25, 1.5], ship: [0.21, 0.36] }; // star (× W, × ch); planet centre and radius (× ch for y and r); ship
  function phmGeo(g) {
    const Y = v => g.top + v * g.ch;
    return { sx: g.W * PHM.star[0], sy: Y(PHM.star[1]), px: g.W * PHM.planet[0], py: Y(PHM.planet[1]), pr: g.ch * PHM.planet[2], shx: g.W * PHM.ship[0], shy: Y(PHM.ship[1]) };
  }
  function petrovaPt(g, u) { // the Petrova line: a gentle arc from the star down to Adrian's limb
    const q = phmGeo(g), ex = g.W * 0.64, ey = q.py - Math.sqrt(Math.max(0, q.pr * q.pr - (ex - q.px) ** 2)) + g.ch * 0.004;
    const cx = (q.sx + ex) / 2 + g.W * 0.06, cy = (q.sy + ey) / 2 - g.ch * 0.02, v = 1 - u;
    return [v * v * q.sx + 2 * v * u * cx + u * u * ex, v * v * q.sy + 2 * v * u * cy + u * u * ey];
  }
  function paintTauCeti(c, g) {
    const W = g.W, q = phmGeo(g), rnd = rng(1185);
    c.fillStyle = '#020308'; c.fillRect(0, 0, W, g.H);
    // the Milky Way: a soft diagonal band of dust and crowded stars
    c.save(); c.translate(W * 0.45, g.top + g.ch * 0.4); c.rotate(-0.45);
    for (let i = 0; i < 90; i++) { const x = (rnd() - 0.5) * W * 1.6, y = (rnd() - 0.5) * g.ch * 0.22 * (1 + rnd()), r = g.ch * (0.05 + rnd() * 0.12); c.fillStyle = rad(c, x, y, 0, r, [`rgba(${(120 + rnd() * 60) | 0},${(110 + rnd() * 40) | 0},${(140 + rnd() * 60) | 0},${0.05 + rnd() * 0.05})`, 'rgba(60,60,90,0)']); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
    for (let i = 0; i < 40; i++) { const x = (rnd() - 0.5) * W * 1.6, y = (rnd() - 0.5) * g.ch * 0.08, w = g.ch * (0.04 + rnd() * 0.1); c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(x, y, w * 2, w * 0.3, rnd() * 0.3, 0, TAU); c.fill(); } // dust lanes
    for (let i = 0; i < 5000; i++) { const x = (rnd() - 0.5) * W * 1.6, y = (rnd() + rnd() + rnd() - 1.5) * g.ch * 0.14; c.fillStyle = `rgba(230,230,255,${rnd() * 0.5})`; c.fillRect(x, y, 1, 1); }
    c.restore();
    for (let i = 0; i < 1800; i++) { const x = rnd() * W, y = g.top + rnd() * g.ch, m = rnd() ** 5; c.fillStyle = `rgba(${['255,255,255', '200,215,255', '255,225,200'][(rnd() * 3) | 0]},${0.25 + 0.75 * m})`; if (m < 0.3) c.fillRect(x, y, 1, 1); else { c.beginPath(); c.arc(x, y, 0.5 + m * 1.5, 0, TAU); c.fill(); if (m > 0.75) { c.globalCompositeOperation = 'lighter'; glow(c, x, y, 3 + m * 7, '#c8d8ff', 0.3); c.globalCompositeOperation = 'source-over'; } } }
    // Tau Ceti: a warm-white star, bloom, diffraction spikes, a horizontal lens streak
    c.globalCompositeOperation = 'lighter';
    glow(c, q.sx, q.sy, g.ch * 0.75, '#ffb070', 0.22); glow(c, q.sx, q.sy, g.ch * 0.25, '#ffd8a0', 0.5); glow(c, q.sx, q.sy, g.ch * 0.07, '#fff4e0', 0.95); glow(c, q.sx, q.sy, g.ch * 0.025, '#ffffff', 1);
    for (const [a, L, w] of [[0, 0.32, 0.003], [Math.PI / 2, 0.26, 0.003], [Math.PI / 4, 0.12, 0.002], [-Math.PI / 4, 0.12, 0.002]]) for (const sg of [1, -1]) {
      const ex = q.sx + Math.cos(a) * g.ch * L * sg, ey = q.sy + Math.sin(a) * g.ch * L * sg; c.strokeStyle = lin(c, q.sx, q.sy, ex, ey, ['rgba(255,240,220,0.45)', 'rgba(255,200,150,0)']); c.lineWidth = g.ch * w; c.beginPath(); c.moveTo(q.sx, q.sy); c.lineTo(ex, ey); c.stroke(); }
    c.save(); c.translate(q.sx, q.sy); c.scale(1, 0.02); glow(c, 0, 0, W * 0.6, '#ffc890', 0.35); c.restore();
    for (const [k, r, col, a] of [[0.35, 0.03, '#ffb060', 0.15], [0.55, 0.06, '#80b0ff', 0.08], [0.78, 0.02, '#ff9060', 0.18]]) glow(c, lerp(q.sx, g.cx, k * 2), lerp(q.sy, g.top + g.ch * 0.6, k * 2), g.ch * r, col, a); // lens ghosts toward the centre
    c.globalCompositeOperation = 'source-over';
    // Adrian
    const planet = cc => cc.arc(q.px, q.py, q.pr, 0, TAU);
    const lx = (q.sx - q.px), ly = (q.sy - q.py), ll = Math.hypot(lx, ly), L = [lx / ll, ly / ll];
    fillP(c, planet, rad(c, q.px + L[0] * q.pr * 0.85, q.py + L[1] * q.pr * 0.85, 0, q.pr * 1.6, ['#7a9096', [0.25, '#45626c'], [0.5, '#1c2a36'], [0.7, '#080c14'], '#03050a']));
    within(c, planet, cc => {
      // cloud bands: long soft streaks following the latitude lines, brightest where the star is high
      for (let i = 0; i < 1800; i++) { const a = -Math.PI / 2 + (rnd() - 0.5) * 1.3, rr = q.pr * (0.86 + rnd() * 0.14), x = q.px + Math.cos(a) * rr, y = q.py + Math.sin(a) * rr, d = clamp(((x - q.px) * L[0] + (y - q.py) * L[1]) / q.pr, -1, 1), lit = clamp(d * 1.2 + 0.1, 0, 1);
        if (lit <= 0.02) continue; const w = q.pr * (0.01 + rnd() * 0.05), h = w * (0.06 + rnd() * 0.1);
        cc.save(); cc.translate(x, y); cc.rotate(a + Math.PI / 2 + (rnd() - 0.5) * 0.1); cc.fillStyle = rad(cc, 0, 0, 0, w, [`rgba(${(215 * lit + 20) | 0},${(222 * lit + 20) | 0},${(218 * lit + 25) | 0},${0.06 + 0.2 * lit})`, 'rgba(200,210,200,0)']); cc.scale(1, h / w); cc.beginPath(); cc.arc(0, 0, w, 0, TAU); cc.fill(); cc.restore(); }
      // a storm: a pale swirl near the lit limb
      { const a = -Math.PI / 2 + 0.22, rr = q.pr * 0.955, x = q.px + Math.cos(a) * rr, y = q.py + Math.sin(a) * rr; for (let k = 0; k < 40; k++) { const t2 = k / 40 * TAU * 2, r2 = q.pr * 0.03 * (k / 40); cc.fillStyle = 'rgba(230,240,235,0.08)'; cc.beginPath(); cc.ellipse(x + Math.cos(t2) * r2, y + Math.sin(t2) * r2 * 0.25, q.pr * 0.012, q.pr * 0.004, 0, 0, TAU); cc.fill(); } }
      // night side: city-less dark, a faint blue airglow at the terminator
      cc.fillStyle = lin(cc, q.px + L[0] * q.pr * 0.2, q.py + L[1] * q.pr * 0.2, q.px - L[0] * q.pr, q.py - L[1] * q.pr, ['rgba(0,0,0,0)', 'rgba(2,4,10,0.85)']); cc.fillRect(0, 0, W, g.H);
    });
    // the atmosphere: a thin bright rim on the lit side, fading round into the dark
    c.globalCompositeOperation = 'lighter';
    { const a0 = Math.atan2(L[1], L[0]), ex = q.px + Math.cos(a0) * q.pr, ey = q.py + Math.sin(a0) * q.pr, fx = q.px - Math.cos(a0) * q.pr * 0.6, fy = q.py - Math.sin(a0) * q.pr * 0.6;
      for (const [w, a] of [[g.ch * 0.03, 0.25], [g.ch * 0.012, 0.5], [g.ch * 0.004, 0.85]]) { c.lineWidth = w; c.strokeStyle = lin(c, ex, ey, fx, fy, [`rgba(150,210,255,${a})`, [0.6, `rgba(120,180,255,${a * 0.35})`], 'rgba(100,150,255,0)']); c.beginPath(); c.arc(q.px, q.py, q.pr + w * 0.3, a0 - 1.4, a0 + 1.4); c.stroke(); } }
    c.globalCompositeOperation = 'source-over';
  }
  function paintBlipA(c, w, h) { // the Eridian ship: two long parallel hulls, each a bundle of rods with staggered spiky ends, joined amidships by stacked frames
    const rnd = rng(4040), K = Math.max(1, h / 300);
    const gold = a => `rgba(232,186,104,${a})`;
    const tone = (lit, a = 1) => `rgba(${(40 + 150 * lit) | 0},${(28 + 112 * lit) | 0},${(14 + 60 * lit) | 0},${a})`;
    c.save(); c.translate(w * 0.5, h * 0.5); c.scale(0.84, 0.84); // a margin so the spikes never touch the edge
    const hull = (cy, L, T, dark) => { // a hull along x: centre y, length, thickness; dark: how far into the distance
      const N = 22, rods = [];
      for (let i = 0; i < N; i++) { const v = (i + 0.5) / N * 2 - 1, reach = Math.sqrt(1 - v * v * 0.85); // the outer rods are shorter: the bundle tapers both ways
        rods.push({ y: cy + v * T / 2, th: T / N * (1.3 + rnd() * 0.5), x0: -L / 2 * reach * (0.55 + rnd() * 0.45), x1: L / 2 * reach * (0.55 + rnd() * 0.45), v }); }
      // a few long spines run past the ends, like the model's spikes
      for (let i = 0; i < 6; i++) { const v = (rnd() - 0.5) * 0.6; rods.push({ y: cy + v * T / 2, th: T / N * 1.1, x0: -L / 2 * (0.9 + rnd() * 0.12), x1: L / 2 * (0.9 + rnd() * 0.12), v }); }
      const body = cc => { cc.moveTo(-L * 0.47, cy); cc.lineTo(-L * 0.22, cy - T * 0.48); cc.lineTo(L * 0.22, cy - T * 0.48); cc.lineTo(L * 0.47, cy); cc.lineTo(L * 0.22, cy + T * 0.48); cc.lineTo(-L * 0.22, cy + T * 0.48); cc.closePath(); };
      drop(c, body, 'rgba(0,0,0,0.6)', 8 * K, 3 * K, 6 * K);
      fillP(c, body, lin(c, 0, cy - T / 2, 0, cy + T / 2, [tone(0.75 - dark), tone(0.45 - dark * 0.5), tone(0.12)])); // the solid core the rods are laid over
      rods.sort((a, b) => b.v - a.v); // from the bottom up, so each rod's lit top edge overlaps the one below
      for (const r of rods) { const lit = clamp(0.85 - r.v * 0.4 - dark + (rnd() - 0.5) * 0.25, 0.12, 1);
        c.fillStyle = lin(c, 0, r.y - r.th / 2, 0, r.y + r.th / 2, [tone(lit), tone(lit * 0.55), tone(lit * 0.2)]); c.fillRect(r.x0, r.y - r.th / 2, r.x1 - r.x0, r.th);
        c.fillStyle = gold(0.35 * lit); c.fillRect(r.x0, r.y - r.th / 2, r.x1 - r.x0, Math.max(0.6, 0.6 * K)); // the lit top edge
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(r.x0, r.y + r.th / 2 - Math.max(0.8, K), r.x1 - r.x0, Math.max(0.8, K)); // the seam below
        c.fillStyle = tone(lit * 1.2); c.fillRect(r.x0, r.y - r.th / 2, Math.max(1, 1.2 * K), r.th); c.fillRect(r.x1 - 1.2 * K, r.y - r.th / 2, 1.2 * K, r.th); } // cut ends
      // collars and panel joints across the bundle
      for (let k = 0; k < 9; k++) { const x = (k / 8 - 0.5) * L * 0.8 + (rnd() - 0.5) * L * 0.04, tt = T * (0.6 + 0.3 * Math.cos((k / 8 - 0.5) * Math.PI));
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x, cy - tt / 2, Math.max(1, 1.4 * K), tt); c.fillStyle = gold(0.18 * (1 - dark)); c.fillRect(x + 1.4 * K, cy - tt / 2, Math.max(1, K), tt * 0.5); }
      // underside in shadow
      c.fillStyle = lin(c, 0, cy, 0, cy + T * 0.6, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.3)']); c.fillRect(-L * 0.5, cy, L, T * 0.55);
    };
    hull(-h * 0.2, w * 0.86, h * 0.24, 0.25); // the far hull, a little smaller and dimmer
    hull(h * 0.17, w * 0.96, h * 0.29, 0);
    // amidships: a compact connector: collar bands clamped round each hull, a braced truss across the gap, a small hub
    const cx0 = -w * 0.06, hulls = [[-h * 0.2, h * 0.24], [h * 0.17, h * 0.29]];
    const bevel = (x, y, bw, bh, lit) => { // a machined block: lit top and left bevel, shadowed right and bottom, a cast shadow
      drop(c, cc => cc.rect(x, y, bw, bh), 'rgba(0,0,0,0.65)', 3 * K, 1.5 * K, 2.5 * K);
      c.fillStyle = lin(c, 0, y, 0, y + bh, [tone(lit), tone(lit * 0.6), tone(lit * 0.25)]); c.fillRect(x, y, bw, bh);
      c.fillStyle = gold(0.5 * lit); c.fillRect(x, y, bw, Math.max(0.8, 0.9 * K)); c.fillRect(x, y, Math.max(0.8, 0.9 * K), bh);
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x + bw - Math.max(1, K), y, Math.max(1, K), bh); c.fillRect(x, y + bh - Math.max(1, K), bw, Math.max(1, K)); };
    // the truss: two posts and X bracing between the hulls, half in shadow
    const ty0 = hulls[0][0] + hulls[0][1] * 0.35, ty1 = hulls[1][0] - hulls[1][1] * 0.35;
    for (const px of [cx0 - w * 0.012, cx0 + w * 0.03]) bevel(px, ty0, w * 0.008, ty1 - ty0, 0.45);
    c.strokeStyle = tone(0.35); c.lineWidth = Math.max(1, 1.4 * K); c.beginPath();
    for (let k = 0; k < 3; k++) { const y0 = lerp(ty0, ty1, k / 3), y1 = lerp(ty0, ty1, (k + 1) / 3); c.moveTo(cx0 - w * 0.008, y0); c.lineTo(cx0 + w * 0.032, y1); c.moveTo(cx0 + w * 0.032, y0); c.lineTo(cx0 - w * 0.008, y1); } c.stroke();
    c.strokeStyle = gold(0.25); c.lineWidth = Math.max(0.5, 0.6 * K); c.stroke();
    // the hub: a small pressure module in the middle of the truss, panel lines and a few glints
    { const hx = cx0 - w * 0.004, hy = lerp(ty0, ty1, 0.32), hw2 = w * 0.034, hh2 = (ty1 - ty0) * 0.36; bevel(hx, hy, hw2, hh2, 0.7);
      c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = Math.max(0.5, 0.6 * K); for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(hx + hw2 * k / 4, hy + 1); c.lineTo(hx + hw2 * k / 4, hy + hh2 - 1); c.stroke(); }
      c.fillStyle = gold(0.6); for (let k = 0; k < 3; k++) c.fillRect(hx + hw2 * (0.2 + k * 0.28), hy + hh2 * 0.25, Math.max(1, K), Math.max(1, K)); }
    // collar bands: three slim clamps round each hull, standing just proud of the rods
    for (const [cy, T] of hulls) for (let k = 0; k < 3; k++) { const x = cx0 - w * 0.016 + k * w * 0.02, bw2 = w * 0.009, t2 = T * 1.06, lit = 0.8 - k * 0.1;
      bevel(x, cy - t2 / 2, bw2, t2, lit);
      c.fillStyle = 'rgba(0,0,0,0.45)'; for (let j = 0; j < 5; j++) c.fillRect(x + bw2 * 0.35, cy - t2 / 2 + t2 * (0.12 + j * 0.19), bw2 * 0.3, Math.max(1, K)); } // bolt heads
    c.globalCompositeOperation = 'lighter'; glow(c, cx0 + w * 0.01, hulls[0][0] - hulls[0][1] * 0.5, h * 0.02, '#ffd890', 0.5); glow(c, cx0 + w * 0.03, hulls[1][0] - hulls[1][1] * 0.52, h * 0.018, '#ffd890', 0.45); c.globalCompositeOperation = 'source-over';
    // texture: tiny plates and glints along the rods
    for (let i = 0; i < 1400; i++) { const x = (rnd() - 0.5) * w * 0.95, y = (rnd() - 0.5) * h * 0.7; c.fillStyle = rnd() < 0.5 ? gold(0.08 + rnd() * 0.12) : 'rgba(0,0,0,0.25)'; c.fillRect(x, y, (1 + rnd() * 4) * K, K); }
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) glow(c, (rnd() - 0.5) * w * 0.8, (rnd() - 0.6) * h * 0.5, h * (0.008 + rnd() * 0.016), '#ffd890', 0.45 + rnd() * 0.4);
    c.globalCompositeOperation = 'source-over';
    c.restore();
  }
  function paintHailMary2(c, w, h) { // the Hail Mary, nose left: white modules banded in gold foil, a tall lattice radiator, the docking tunnel
    const K = Math.max(1, h / 200), white = (y, r) => lin(c, 0, y - r, 0, y + r, ['#ffffff', '#e8eaee', [0.55, '#9aa0aa'], '#3a3e46']);
    // the lattice radiator, standing tall behind
    { const x = w * 0.66, bw = w * 0.05, y0 = h * 0.02, y1 = h * 0.98;
      c.fillStyle = 'rgba(40,40,44,0.65)'; c.fillRect(x, y0, bw, y1 - y0);
      c.strokeStyle = 'rgba(230,232,236,0.85)'; c.lineWidth = 1 * K; c.strokeRect(x, y0, bw, y1 - y0);
      c.strokeStyle = 'rgba(210,214,220,0.6)'; c.lineWidth = 0.7 * K; for (let y = y0; y < y1; y += h * 0.028) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + bw, y); c.stroke(); } for (const k of [0.33, 0.66]) { c.beginPath(); c.moveTo(x + bw * k, y0); c.lineTo(x + bw * k, y1); c.stroke(); }
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x, h * 0.55, bw, y1 - h * 0.55); } // its lower half in the big ship's shadow
    // the docking tunnel into the Eridian hull
    c.fillStyle = lin(c, 0, h * 0.42, 0, h * 0.62, ['#4a4a4e', '#1a1a1e', '#060607']); c.fillRect(w * 0.6, h * 0.43, w * 0.4, h * 0.18);
    // three modules: a long main hull on top, two shorter beneath
    for (const [y, r, x0, x1] of [[0.62, 0.075, 0.1, 0.63], [0.5, 0.05, 0.06, 0.6], [0.36, 0.08, 0.03, 0.64]]) {
      const cy = h * y, rr = h * r, a = w * x0, b = w * x1;
      const mod = cc => { cc.moveTo(a + rr * 0.6, cy - rr * 0.55); cc.lineTo(a + rr * 2.2, cy - rr); cc.lineTo(b, cy - rr); cc.lineTo(b, cy + rr); cc.lineTo(a + rr * 2.2, cy + rr); cc.lineTo(a + rr * 0.6, cy + rr * 0.55); cc.quadraticCurveTo(a, cy, a + rr * 0.6, cy - rr * 0.55); cc.closePath(); };
      drop(c, mod, 'rgba(0,0,0,0.6)', 4 * K, 0, 3 * K);
      fillP(c, mod, white(cy, rr));
      within(c, mod, cc => { for (const k of [0.3, 0.52, 0.74]) { const x = lerp(a, b, k); cc.fillStyle = lin(cc, 0, cy - rr, 0, cy + rr, ['#ffe6a0', '#d0a040', '#7a5418', '#3a2408']); cc.fillRect(x, cy - rr, w * 0.018, rr * 2); } // gold-foil bands
        cc.strokeStyle = 'rgba(60,64,72,0.45)'; cc.lineWidth = 0.7 * K; for (let x = a + rr * 2.2; x < b; x += w * 0.035) { cc.beginPath(); cc.moveTo(x, cy - rr); cc.lineTo(x, cy + rr); cc.stroke(); }
        cc.fillStyle = 'rgba(255,255,255,0.6)'; cc.fillRect(a + rr * 2, cy - rr * 0.72, b - a - rr * 2, rr * 0.16); }); // the specular line along the top
      c.fillStyle = '#2a2c30'; c.fillRect(b - w * 0.01, cy - rr * 1.08, w * 0.012, rr * 2.16); } // end collars
    // small details: a dish, thruster quads, a nav light
    c.strokeStyle = 'rgba(230,232,236,0.9)'; c.lineWidth = 1 * K; c.beginPath(); c.ellipse(w * 0.28, h * 0.25, w * 0.02, h * 0.035, -0.3, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(w * 0.28, h * 0.25); c.lineTo(w * 0.3, h * 0.28); c.stroke();
    for (const x of [0.2, 0.45]) { c.fillStyle = '#c8ccd2'; c.fillRect(w * x, h * 0.27, w * 0.012, h * 0.02); }
    c.globalCompositeOperation = 'lighter'; glow(c, w * 0.04, h * 0.36, h * 0.03, '#ffffff', 0.7); glow(c, w * 0.5, h * 0.3, h * 0.05, '#fff2d8', 0.35); c.globalCompositeOperation = 'source-over';
  }
  function paintBlipSmear(c, g, front) { // long horizontal smears of gold light trailing off the Eridian hull either side
    const q = phmGeo(g), rnd = rng(front ? 77 : 7), K = g.K, cx = q.shx, cy = q.shy, n = front ? 26 : 150;
    c.filter = `blur(${(front ? 1.2 : 2.2) * K}px)`;
    if (!front) for (let i = 0; i < 28; i++) { const y = cy + (rnd() + rnd() - 1) * g.ch * 0.16, x0 = cx - g.W * (0.14 + rnd() * 0.12), x1 = cx + g.W * (0.12 + rnd() * 0.26), th = g.ch * (0.008 + rnd() * 0.035), a = 0.1 + rnd() * 0.16;
      c.fillStyle = lin(c, x0, 0, x1, 0, ['rgba(170,128,70,0)', [0.3, `rgba(170,128,70,${a})`], [0.6, `rgba(190,146,80,${a})`], 'rgba(170,128,70,0)']); c.fillRect(x0, y, x1 - x0, th); } // broad bands
    for (let i = 0; i < n; i++) { const y = cy + (rnd() + rnd() + rnd() - 1.5) * g.ch * 0.2, lL = g.W * (0.06 + rnd() ** 1.2 * (front ? 0.15 : 0.22)), lR = g.W * (0.06 + rnd() ** 1.2 * (front ? 0.18 : 0.36)), x0 = cx - lL + (rnd() - 0.5) * g.W * 0.05, x1 = cx + lR, th = (0.6 + rnd() * (front ? 1.5 : 4)) * K, a = (front ? 0.14 : 0.08) + rnd() * (front ? 0.24 : 0.28);
      const col = rnd() < 0.7 ? '200,156,90' : rnd() < 0.5 ? '120,90,52' : '240,210,150';
      c.fillStyle = lin(c, x0, 0, x1, 0, [`rgba(${col},0)`, [0.25, `rgba(${col},${a})`], [0.55, `rgba(${col},${a * 1.2})`], [0.8, `rgba(${col},${a * 0.6})`], `rgba(${col},0)`]); c.fillRect(x0, y, x1 - x0, th);
      if (!front && rnd() < 0.18) { c.fillStyle = `rgba(${col},${a * 1.5})`; const xs = rnd() < 0.5 ? x0 - g.W * 0.03 : x1 + g.W * 0.005; for (let k = 0; k < 14; k++) c.fillRect(xs + k * 3 * K, y, 1.5 * K, Math.max(1, th * 0.5)); } } // dotted tails
    c.filter = 'none';
    if (!front) { c.fillStyle = rad(c, cx, cy, 0, g.ch * 0.25, ['rgba(160,120,60,0.16)', 'rgba(160,120,60,0)']); c.save(); c.translate(cx, cy); c.scale(2.6, 1); c.translate(-cx, -cy); c.fillRect(cx - g.ch * 0.25, cy - g.ch * 0.25, g.ch * 0.5, g.ch * 0.5); c.restore(); }
  }
  function paintPhmVeil(c, g) {
    const m = logoMap(), cy = m ? m.cy : g.top + g.ch * 0.45;
    c.fillStyle = rad(c, g.cx, cy, 0, g.ch * 0.42, ['rgba(1,2,6,0.45)', [0.6, 'rgba(1,2,6,0.2)'], 'rgba(1,2,6,0)']); c.fillRect(0, 0, g.W, g.H);
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.22, 0, g.bot, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)']); c.fillRect(0, g.bot - g.ch * 0.22, g.W, g.ch * 0.22 + 2);
  }
  def('tauCeti', (A, o) => {
    const art = Art(A); let t = 0, next = o.first ?? 4.5, swarm = null, ir = 0;
    const glowL = letterGlow('fx-astrophage', { halo: '#ff2a3a', fill: '#ffd6d6', blur: 18, width: 48 });
    if (import.meta.env?.DEV) { window.__astro = () => { next = 0; }; window.__astroS = () => swarm; }
    return {
      update(dt) {
        t += dt; ir = Math.max(0, ir - dt * 0.5); const g = G(A), K = g.K;
        glowL?.set(ir * this.fa * 0.9, Math.max(0, ir * 1.4 - 0.5) * this.fa * 0.7);
        if (!swarm && !this.ending && (next = Math.max(0, next - dt)) <= 0 && this.fa > 0.95) { next = R(9, 12); swarm = { age: 0, lit: false, acc: 0 }; }
        if (swarm) { swarm.age += dt; const m = logoMap();
          if (A.gpu && m && swarm.age < 1.4) { swarm.acc += dt * 90; while (swarm.acc >= 1) { swarm.acc--; const [x, y] = petrovaPt(g, R(0.05, 0.4)), tx = m.cx + R(-0.4, 0.4) * m.w, ty = m.cy + R(-0.4, 0.4) * m.h, T = R(0.7, 1.1);
            A.gpu.emit('spark', { x, y, vx: (tx - x) / T, vy: (ty - y) / T, drag: 0, life: T, size: R(1.5, 3) * K, color: pick(['#ff3a3a', '#ff6a4a', '#c01830']), intensity: 2.5 * this.fa }); } }
          if (!swarm.lit && swarm.age > 1.2) { swarm.lit = true; ir = 1; A.gpu?.emit('glow', { x: m ? m.cx : g.cx, y: m ? m.cy : g.cy, life: 1.2, size: (m ? m.h : g.ch * 0.3) * 2, color: '#ff2a3a', intensity: 1.2 }); }
          if (A.gpu && m && swarm.age > 2.6 && swarm.age < 3.2) for (let i = every(swarm, 'out', 70, dt); i-- > 0;) { const x = m.cx + R(-0.4, 0.4) * m.w, y = m.cy + R(-0.4, 0.4) * m.h, a = R(0, TAU), v = R(30, 120) * K; A.gpu.emit('spark', { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.4, turb: 30 * K, life: R(1.2, 2.2), size: R(1.2, 2.4) * K, color: '#ff4a3a', intensity: 1.6 * this.fa }); }
          if (swarm.age > 3.6) swarm = null; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, tag = `${g.top | 0}`, q = phmGeo(g);
        c.globalAlpha = f;
        c.drawImage(art('space', g.W, g.H, cc => paintTauCeti(cc, g), tag), 0, 0, g.W, g.H);
        c.globalCompositeOperation = 'lighter';
        // the star breathes
        glow(c, q.sx, q.sy, g.ch * 0.12, '#fff0d0', (0.25 + 0.08 * Math.sin(t * 1.3)) * f);
        // the Petrova line: a faint infrared ribbon, Astrophage streaming down it
        const N = 64; c.lineCap = 'round';
        for (const [lw, col, a] of [[g.ch * 0.03, '255,40,60', 0.06], [g.ch * 0.01, '255,60,70', 0.14], [g.ch * 0.003, '255,140,130', 0.35]]) { c.strokeStyle = `rgba(${col},${a * f * (0.85 + 0.15 * Math.sin(t * 2))})`; c.lineWidth = lw; c.beginPath(); for (let i = 0; i <= N; i++) { const [x, y] = petrovaPt(g, i / N); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
        for (let i = 0; i < 90; i++) { const u = ((i * 0.618034) + t * 0.035) % 1, [x, y] = petrovaPt(g, u), j = Math.sin(i * 12.9) * g.ch * 0.006, a = Math.sin(u * Math.PI) * (0.4 + 0.4 * Math.sin(t * 3 + i));
          c.fillStyle = `rgba(255,${(80 + 80 * Math.sin(i)) | 0},90,${a * f})`; c.fillRect(x + j, y - j * 0.5, 1.6 * K, 1.6 * K); }
        // where the line meets Adrian: a red bloom in the upper air
        { const [x, y] = petrovaPt(g, 1); glow(c, x, y, g.ch * 0.06, '#ff3a4a', 0.35 * f); }
        c.globalCompositeOperation = 'source-over';
        // the Hail Mary docked to the Eridian ship: the big dark hull behind, the small white ship in front, gold smears trailing either side
        const dx = Math.sin(t * 0.12) * g.W * 0.004, dy = Math.sin(t * 0.17) * g.ch * 0.005, sh = 0.85 + 0.15 * Math.sin(t * 0.7);
        c.save(); c.translate(dx, dy);
        c.globalAlpha = f * sh; c.drawImage(art('smear', g.W, g.H, cc => paintBlipSmear(cc, g, false), tag), Math.sin(t * 0.3) * 3 * K, 0, g.W, g.H); c.globalAlpha = f;
        const bw = g.W * 0.4, bh = g.ch * 0.4, bx = q.shx - bw / 2, by = q.shy - bh * 0.5;
        c.drawImage(art('blipA', bw, bh, (cc, w, h) => paintBlipA(cc, w, h)), bx, by, bw, bh);
        const hw = g.W * 0.15, hh = g.ch * 0.14, hx = q.shx - bw * 0.05 - hw * 0.9, hy = q.shy + bh * 0.14 - hh * 0.5;
        c.drawImage(art('hailMary', hw, hh, (cc, w, h) => paintHailMary2(cc, w, h)), hx, hy, hw, hh);
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = f * (0.7 + 0.3 * Math.sin(t * 0.9 + 1));
        c.drawImage(art('smear-front', g.W, g.H, cc => paintBlipSmear(cc, g, true), tag), -Math.sin(t * 0.25) * 4 * K, 0, g.W, g.H);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f; c.restore();
        c.drawImage(art('veil', g.W, g.H, cc => paintPhmVeil(cc, g), tag), 0, 0, g.W, g.H);
        c.globalAlpha = 1;
      },
      dispose() { glowL?.remove(); },
    };
  });

  /* =================================================================
     22  Thor: Love and Thunder — Omnipotence City, the golden palace of the gods above a sea of clouds
     ================================================================= */
  /* Painted once: a high violet-to-gold sky with the sun low behind the city; a sea of cumulus lit gold on top, violet underneath;
     on the right the golden city (a great domed hall on an arcade, slender towers with pointed caps, arched windows lit warm),
     on the left a small floating island with a golden rotunda and a thread of waterfall.
     Per frame: the front cloud bank drifts, the island bobs, glints run over the gilded caps, sun shafts breathe.
     The logo gimmick: the Bifrost slams down onto the monogram (a rainbow column), the landing mark burns into the cloud floor
     below it (rings and runes, spinning), the letters ring prismatic white, then it all fades. */
  const OC = { x: 0.8, base: 0.7, u: 0.62, sun: [0.64, 0.5], isl: [0.15, 0.3] }; // city centre x and cloud line (× ch), city scale; sun; island
  const BF_RUNES = (() => { const r = rng(2022), out = []; for (let i = 0; i < 24; i++) { const s = [[0, -1, 0, 1]]; const n = 1 + ((r() * 3) | 0);
    for (let k = 0; k < n; k++) { const y = -1 + r() * 1.4, sg = r() < 0.5 ? -1 : 1; s.push([0, y, sg * 0.6, y + (r() < 0.5 ? 0.5 : -0.5)]); } out.push(s); } return out; })();
  function ocPuff(c, x, y, r, lit, shade, a) { // one cumulus lobe: a violet shadow underneath, a lit cap offset up toward the sun; edges soft but defined
    c.fillStyle = rad(c, x, y + r * 0.12, 0, r, [rgba(shade, a), [0.82, rgba(shade, a * 0.9)], rgba(shade, 0)]); c.beginPath(); c.arc(x, y + r * 0.12, r, 0, TAU); c.fill();
    c.fillStyle = rad(c, x - r * 0.18, y - r * 0.3, 0, r * 0.8, [rgba(lit, a), [0.5, rgba(lit, a * 0.85)], [0.85, rgba(lit, a * 0.35)], rgba(lit, 0)]); c.beginPath(); c.arc(x - r * 0.18, y - r * 0.3, r * 0.8, 0, TAU); c.fill();
  }
  function ocPuffs(c, rnd, x0, x1, y, h, n, lit, shade, a) { // a bank of cumulus, back lobes first
    const P = []; for (let i = 0; i < n; i++) P.push([x0 + rnd() * (x1 - x0), y + rnd() * h * 0.7, h * (0.25 + rnd() * 0.45)]);
    P.sort((p, q) => p[1] - q[1]).forEach(([x, py, r]) => ocPuff(c, x, py, r, lit, shade, a));
  }
  function paintOmniSky(c, g) {
    const W = g.W, Y = v => g.top + v * g.ch, rnd = rng(77), sx = W * OC.sun[0], sy = Y(OC.sun[1]);
    c.fillStyle = lin(c, 0, g.top, 0, Y(0.72), ['#1c1048', [0.3, '#4a2e86'], [0.55, '#a8609a'], [0.78, '#f0a07a'], '#ffd896']); c.fillRect(0, 0, W, g.H);
    // the sun, low and huge behind the city
    c.globalCompositeOperation = 'lighter';
    glow(c, sx, sy, g.ch * 0.9, '#ff9a5a', 0.35); glow(c, sx, sy, g.ch * 0.35, '#ffd890', 0.6); glow(c, sx, sy, g.ch * 0.08, '#fff6e0', 1);
    // high cirrus catching the light
    for (let i = 0; i < 70; i++) { const x = rnd() * W, y = Y(0.05 + rnd() * 0.4), w = W * (0.05 + rnd() * 0.15), lit = 1 - Math.min(1, Math.hypot(x - sx, y - sy) / (g.ch * 1.2));
      c.save(); c.translate(x, y); c.rotate(-0.05 + (rnd() - 0.5) * 0.08); c.scale(1, 0.05 + rnd() * 0.04); glow(c, 0, 0, w, lit > 0.3 ? '#ffc8a0' : '#b090d0', 0.06 + 0.12 * lit); c.restore(); }
    c.globalCompositeOperation = 'source-over';
    // the far cloud sea, hazy, toward the horizon
    ocPuffs(c, rnd, -W * 0.1, W * 1.1, Y(0.6), g.ch * 0.06, 260, '#ffe2c0', '#c890a8', 0.85);
    c.fillStyle = lin(c, 0, Y(0.55), 0, Y(0.68), ['rgba(255,210,170,0)', 'rgba(255,210,170,0.5)', 'rgba(255,210,170,0)']); c.fillRect(0, Y(0.55), W, g.ch * 0.13);
    // distant spires of the outer city on the far clouds
    for (let i = 0; i < 14; i++) { const x = W * (0.64 + rnd() * 0.36), h = g.ch * (0.05 + rnd() * 0.1), w = h * 0.12, b = Y(0.63 + rnd() * 0.02);
      c.fillStyle = 'rgba(200,140,110,0.55)'; c.beginPath(); c.moveTo(x - w, b); c.lineTo(x - w, b - h); c.lineTo(x, b - h - w * 3); c.lineTo(x + w, b - h); c.lineTo(x + w, b); c.fill(); }
    ocPuffs(c, rnd, -W * 0.1, W * 1.1, Y(0.66), g.ch * 0.09, 220, '#ffdcb8', '#a07098', 0.95);
    // sun shafts fanning down from behind the city
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) { const a = Math.PI / 2 + (rnd() - 0.5) * 2.6, L = g.ch * (0.8 + rnd()), w = 0.02 + rnd() * 0.05;
      c.fillStyle = rad(c, sx, sy, 0, L, ['rgba(255,220,160,0.12)', 'rgba(255,200,140,0)']); c.beginPath(); c.moveTo(sx, sy); c.arc(sx, sy, L, a - w, a + w); c.closePath(); c.fill(); }
    c.globalCompositeOperation = 'source-over';
  }
  function ocGold(c, x0, x1, y0, y1, dark) { // gilded surface lit from the left and from behind (rim on the right edge)
    return lin(c, x0, 0, x1, 0, dark ? ['#a8702a', '#6a3e18', '#3a2010', '#5a3416'] : ['#fff2b0', '#f0c45a', [0.55, '#b07a28'], [0.9, '#6a4018'], '#ffcc70']);
  }
  function ocTower(c, x, b, w, h, cap, K) { // a slender gilded tower with a pointed cap and arched windows
    const P = cc => cc.rect(x - w / 2, b - h, w, h); fillP(c, P, ocGold(c, x - w / 2, x + w / 2)); inner(c, P, 'rgba(60,20,40,0.5)', w * 0.3, 0, -w * 0.2);
    c.fillStyle = 'rgba(70,30,20,0.35)'; for (let y = b - h * 0.92; y < b; y += h * 0.12) c.fillRect(x - w / 2, y, w, Math.max(1, K)); // banding
    for (let y = b - h * 0.85; y < b - w; y += h * 0.12) { const ww = w * 0.22, wh = Math.min(h * 0.06, ww * 2.4); c.fillStyle = '#ffe4a0'; c.beginPath(); c.moveTo(x - ww / 2, y + wh); c.lineTo(x - ww / 2, y + ww / 2); c.arc(x, y + ww / 2, ww / 2, Math.PI, 0); c.lineTo(x + ww / 2, y + wh); c.fill(); }
    // balcony ring and cap
    c.fillStyle = ocGold(c, x - w * 0.7, x + w * 0.7); c.fillRect(x - w * 0.65, b - h - w * 0.15, w * 1.3, w * 0.2);
    const top = b - h - w * 0.15, Pc = cc => { cc.moveTo(x - w * 0.6, top); cc.quadraticCurveTo(x - w * 0.6, top - cap * 0.5, x, top - cap); cc.quadraticCurveTo(x + w * 0.6, top - cap * 0.5, x + w * 0.6, top); cc.closePath(); };
    fillP(c, Pc, ocGold(c, x - w * 0.6, x + w * 0.6)); inner(c, Pc, 'rgba(255,250,220,0.8)', w * 0.15, w * 0.08, w * 0.08);
    c.strokeStyle = '#ffe9a8'; c.lineWidth = Math.max(1, w * 0.06); c.beginPath(); c.moveTo(x, top - cap); c.lineTo(x, top - cap * 1.35); c.stroke();
    return [x, top - cap * 1.35];
  }
  function paintOmniCity(c, g) { // returns the glint points (spire tips) via the canvas
    const W = g.W, K = g.K, u = g.ch * OC.u, cx = W * OC.x, b = g.top + g.ch * OC.base, tips = [];
    // the rock the city stands on, just showing above the clouds
    fillP(c, cc => { cc.moveTo(cx - u * 0.62, b + u * 0.02); cc.quadraticCurveTo(cx - u * 0.5, b - u * 0.07, cx - u * 0.2, b - u * 0.08); cc.lineTo(cx + u * 0.3, b - u * 0.08); cc.quadraticCurveTo(cx + u * 0.55, b - u * 0.06, cx + u * 0.66, b + u * 0.02); cc.closePath(); }, lin(c, cx - u * 0.6, 0, cx + u * 0.6, 0, ['#c88a6a', '#7a4a4a', '#3a2438']));
    // back towers
    for (const [dx, w, h, cap] of [[-0.5, 0.035, 0.38, 0.06], [-0.36, 0.04, 0.5, 0.08], [0.32, 0.04, 0.46, 0.07], [0.48, 0.034, 0.34, 0.06], [-0.22, 0.03, 0.56, 0.08], [0.2, 0.03, 0.6, 0.09]])
      tips.push(ocTower(c, cx + dx * u, b - u * 0.07, w * u, h * u, cap * u, K));
    // the great hall: an arcade, a drum, the dome
    const hw = u * 0.32, hb = b - u * 0.07, ht = hb - u * 0.16;
    { const P = cc => cc.rect(cx - hw, ht, hw * 2, hb - ht); fillP(c, P, ocGold(c, cx - hw, cx + hw)); inner(c, P, 'rgba(60,20,40,0.5)', u * 0.02, 0, -u * 0.01);
      for (let i = 0; i < 11; i++) { const ax = cx - hw + hw * 2 * (i + 0.5) / 11, aw = hw * 2 / 11 * 0.62, ah = (hb - ht) * 0.66; c.fillStyle = i % 2 ? '#3a1a2a' : '#4a2030'; c.beginPath(); c.moveTo(ax - aw / 2, hb); c.lineTo(ax - aw / 2, hb - ah + aw / 2); c.arc(ax, hb - ah + aw / 2, aw / 2, Math.PI, 0); c.lineTo(ax + aw / 2, hb); c.fill();
        c.fillStyle = 'rgba(255,200,120,0.55)'; c.fillRect(ax - aw * 0.3, hb - ah * 0.45, aw * 0.6, ah * 0.45); }
      c.fillStyle = ocGold(c, cx - hw * 1.06, cx + hw * 1.06); c.fillRect(cx - hw * 1.06, ht - u * 0.015, hw * 2.12, u * 0.02); }
    const dw = u * 0.2, db = ht - u * 0.015, dt = db - u * 0.07;
    { const P = cc => cc.rect(cx - dw, dt, dw * 2, db - dt); fillP(c, P, ocGold(c, cx - dw, cx + dw)); for (let i = 0; i < 14; i++) { const x = cx - dw + dw * 2 * (i + 0.5) / 14; c.fillStyle = 'rgba(70,30,20,0.55)'; c.fillRect(x - u * 0.004, dt + u * 0.01, u * 0.008, db - dt - u * 0.015); } }
    { const r = dw * 1.05, Pd = cc => { cc.moveTo(cx - r, dt); cc.bezierCurveTo(cx - r, dt - r * 0.9, cx - r * 0.3, dt - r * 1.25, cx, dt - r * 1.3); cc.bezierCurveTo(cx + r * 0.3, dt - r * 1.25, cx + r, dt - r * 0.9, cx + r, dt); cc.closePath(); };
      fillP(c, Pd, rad(c, cx - r * 0.45, dt - r * 0.85, r * 0.05, r * 1.5, ['#fffbe0', '#f7d070', [0.5, '#c08830'], [0.85, '#6a3e18'], '#ffc060']));
      within(c, Pd, cc => { cc.strokeStyle = 'rgba(90,50,20,0.35)'; cc.lineWidth = Math.max(1, u * 0.003); for (let k = -4; k <= 4; k++) { cc.beginPath(); cc.moveTo(cx + k * r * 0.24, dt); cc.quadraticCurveTo(cx + k * r * 0.14, dt - r * 0.9, cx, dt - r * 1.3); cc.stroke(); } });
      inner(c, Pd, 'rgba(255,240,200,0.7)', r * 0.08, r * 0.04, r * 0.04);
      const lt = dt - r * 1.3; c.fillStyle = ocGold(c, cx - r * 0.12, cx + r * 0.12); c.fillRect(cx - r * 0.1, lt - r * 0.2, r * 0.2, r * 0.2);
      tips.push(ocTower(c, cx, lt - r * 0.2, r * 0.12, r * 0.05, r * 0.3, K)); }
    // front towers flanking the hall
    for (const [dx, w, h, cap] of [[-0.42, 0.05, 0.3, 0.08], [0.42, 0.05, 0.28, 0.08], [-0.6, 0.03, 0.18, 0.05], [0.6, 0.03, 0.16, 0.05]])
      tips.push(ocTower(c, cx + dx * u, b - u * 0.04, w * u, h * u, cap * u, K));
    return tips;
  }
  function paintOmniIsland(c, w, h) { // a floating rock with a golden rotunda; local box w × h
    const cx = w / 2, top = h * 0.52, rw = w * 0.42, K = w / 300;
    const rock = cc => { cc.moveTo(cx - rw, top); cc.quadraticCurveTo(cx - rw * 0.8, top + h * 0.15, cx - rw * 0.3, top + h * 0.3); cc.quadraticCurveTo(cx - rw * 0.05, top + h * 0.46, cx + rw * 0.05, top + h * 0.47); cc.quadraticCurveTo(cx + rw * 0.4, top + h * 0.25, cx + rw, top); cc.closePath(); };
    fillP(c, rock, lin(c, cx - rw, 0, cx + rw, 0, ['#d09070', '#8a5050', '#40283c'])); inner(c, rock, 'rgba(255,200,150,0.6)', w * 0.02, w * 0.01, w * 0.01);
    within(c, rock, cc => { const r = rng(9); for (let i = 0; i < 60; i++) { cc.strokeStyle = `rgba(40,20,40,${0.1 + r() * 0.2})`; cc.lineWidth = K; const x = cx + (r() - 0.5) * rw * 2, y = top + r() * h * 0.4; cc.beginPath(); cc.moveTo(x, y); cc.lineTo(x + (r() - 0.5) * w * 0.05, y + h * 0.06); cc.stroke(); } });
    c.fillStyle = lin(c, 0, top - h * 0.02, 0, top + h * 0.02, ['#a0d070', '#4a7040']); c.beginPath(); c.ellipse(cx, top, rw, h * 0.025, 0, 0, TAU); c.fill(); // grass cap
    // the rotunda: a ring of columns under a gilded dome
    const tw = w * 0.17, tb = top - h * 0.005, tt = tb - h * 0.14;
    c.fillStyle = '#f0d8b0'; c.fillRect(cx - tw * 1.1, tb - h * 0.012, tw * 2.2, h * 0.014);
    for (let i = 0; i < 7; i++) { const x = cx - tw + tw * 2 * i / 6; c.fillStyle = lin(c, x - w * 0.006, 0, x + w * 0.006, 0, ['#fff4dc', '#c8a880']); c.fillRect(x - w * 0.006, tt, w * 0.012, tb - tt); }
    c.fillStyle = ocGold(c, cx - tw * 1.1, cx + tw * 1.1); c.fillRect(cx - tw * 1.1, tt - h * 0.02, tw * 2.2, h * 0.022);
    const Pd = cc => { cc.moveTo(cx - tw, tt - h * 0.02); cc.quadraticCurveTo(cx - tw, tt - h * 0.17, cx, tt - h * 0.19); cc.quadraticCurveTo(cx + tw, tt - h * 0.17, cx + tw, tt - h * 0.02); cc.closePath(); };
    fillP(c, Pd, rad(c, cx - tw * 0.4, tt - h * 0.12, 1, tw * 1.4, ['#fffbe0', '#f0c060', [0.7, '#9a6420'], '#ffc060'])); inner(c, Pd, 'rgba(255,240,200,0.7)', w * 0.01, w * 0.005, w * 0.005);
    c.strokeStyle = '#ffe9a8'; c.lineWidth = 1.5 * K; c.beginPath(); c.moveTo(cx, tt - h * 0.19); c.lineTo(cx, tt - h * 0.25); c.stroke();
    // little trees
    for (const dx of [-0.75, -0.55, 0.6, 0.8]) { const x = cx + dx * rw; c.fillStyle = '#3a6a40'; c.beginPath(); c.arc(x, top - h * 0.03, w * 0.025, 0, TAU); c.fill(); c.fillStyle = 'rgba(200,240,140,0.5)'; c.beginPath(); c.arc(x - w * 0.008, top - h * 0.04, w * 0.012, 0, TAU); c.fill(); }
  }
  function paintOmniFront(c, w, h) { // a seamless strip of near cloud bank (tiles horizontally), lobes lit gold on top, violet below
    const rnd = rng(3131), P = [];
    for (let pass = 0; pass < 4; pass++) for (let i = 0; i < 90; i++) P.push([rnd() * w, h * (0.3 + pass * 0.15) + rnd() * h * 0.12, h * (0.1 + rnd() * 0.16) * (1 + pass * 0.15), pass]);
    P.sort((p, q) => p[1] - q[1]).forEach(([x, y, r, pass]) => { const lit = ['#f8d8c0', '#f0c8b0', '#e0aca0', '#c08c98'][pass], shade = ['#9a6a94', '#865c90', '#6a4a88', '#4e3478'][pass];
      for (const ox of [x - w, x, x + w]) ocPuff(c, ox, y, r, lit, shade, 1); });
    c.fillStyle = lin(c, 0, h * 0.55, 0, h, ['rgba(70,45,110,0)', 'rgba(50,30,90,0.8)']); c.fillRect(0, h * 0.55, w, h * 0.45);
  }
  function paintOmniVeil(c, g) {
    const m = logoMap(), cy = m ? m.cy : g.top + g.ch * 0.45;
    c.fillStyle = rad(c, g.cx, cy, 0, g.ch * 0.42, ['rgba(20,8,40,0.4)', [0.6, 'rgba(20,8,40,0.18)'], 'rgba(20,8,40,0)']); c.fillRect(0, 0, g.W, g.H);
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.2, 0, g.bot, ['rgba(20,10,40,0)', 'rgba(20,10,40,0.6)']); c.fillRect(0, g.bot - g.ch * 0.2, g.W, g.ch * 0.2 + 2);
  }
  def('omnipotenceCity', (A, o) => {
    const art = Art(A); let t = 0, next = o.first ?? 4.5, bf = null, prism = 0, tips = [];
    const glowL = letterGlow('fx-bifrost', { halo: '#9a7bff', fill: '#ffffff', blur: 16, width: 44 });
    const BC = ['#ff4f6a', '#ffa03a', '#ffe36b', '#5aff9a', '#4fd0ff', '#8a6bff', '#d06bff'];
    if (import.meta.env?.DEV) { window.__bifrost = () => { next = 0; }; window.__bifrostS = () => bf; }
    return {
      update(dt) {
        t += dt; prism = Math.max(0, prism - dt * 0.45); const g = G(A), K = g.K;
        glowL?.set(prism * this.fa * 0.9, Math.max(0, prism * 1.3 - 0.4) * this.fa);
        if (!bf && !this.ending && (next = Math.max(0, next - dt)) <= 0 && this.fa > 0.95) { next = R(9, 12); bf = { age: 0, hit: false }; }
        if (bf) { bf.age += dt; const m = logoMap();
          if (!bf.hit && bf.age > 0.3) { bf.hit = true; prism = 1; if (m) { A.burst(m.cx, m.cy + m.h * 0.5, { c: BC, n: [40, 56], g: 60, speed: [120, 380], life: [0.6, 1.4], size: [2, 3.5] }); } }
          if (A.gpu && m && bf.age < 1.3) for (let i = every(bf, 'sw', 60, dt); i-- > 0;) { const x = m.cx + R(-0.25, 0.25) * m.w * 0.55, y = R(g.top, m.cy); A.gpu.emit('spark', { x, y, vx: R(-10, 10) * K, vy: -R(80, 200) * K, drag: 0.3, turb: 20 * K, life: R(0.4, 0.9), size: R(1.5, 3) * K, color: pick(BC), intensity: 2 * this.fa }); }
          if (bf.age > 4) bf = null; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, tag = `${g.top | 0}`, u = g.ch * OC.u;
        c.globalAlpha = f;
        c.drawImage(art('sky', g.W, g.H, cc => paintOmniSky(cc, g), tag), 0, 0, g.W, g.H);
        // the floating island, bobbing
        const iw = g.ch * 0.42, ih = iw * 0.8, isl = art('island', iw, ih, (cc, w, h) => paintOmniIsland(cc, w, h));
        const ix = g.W * OC.isl[0], iy = g.top + g.ch * OC.isl[1] + Math.sin(t * 0.5) * g.ch * 0.008;
        c.drawImage(isl, ix - iw / 2, iy - ih / 2, iw, ih);
        // its waterfall: a thread of falling water off the rim, misting out
        c.globalCompositeOperation = 'lighter';
        { const wx = ix + iw * 0.28, wy = iy - ih * 0.5 + ih * 0.53; c.fillStyle = lin(c, 0, wy, 0, wy + g.ch * 0.22, ['rgba(220,240,255,0.5)', 'rgba(220,240,255,0)']); c.fillRect(wx - 1.2 * K, wy, 2.4 * K, g.ch * 0.22);
          for (let i = 0; i < 8; i++) { const k = ((t * 0.8 + i / 8) % 1); c.fillStyle = `rgba(240,250,255,${0.5 * (1 - k) * f})`; c.fillRect(wx - 1.5 * K + Math.sin(i * 3) * K, wy + k * g.ch * 0.2, 3 * K, 6 * K); } }
        c.globalCompositeOperation = 'source-over';
        // the city (cached; glints run over the caps)
        const city = art('city', g.W, g.H, cc => { tips = paintOmniCity(cc, g); }, tag);
        c.drawImage(city, 0, 0, g.W, g.H);
        c.globalCompositeOperation = 'lighter';
        tips.forEach(([x, y], i) => { const s = Math.max(0, Math.sin(t * 0.9 + i * 1.7)) ** 12; if (s > 0.02) { glow(c, x, y, u * 0.05, '#fff0c0', s * 0.9 * f); c.strokeStyle = `rgba(255,250,230,${s * 0.8 * f})`; c.lineWidth = K; c.beginPath(); c.moveTo(x - u * 0.04 * s, y); c.lineTo(x + u * 0.04 * s, y); c.moveTo(x, y - u * 0.04 * s); c.lineTo(x, y + u * 0.04 * s); c.stroke(); } });
        { const sx = g.W * OC.sun[0], sy = g.top + g.ch * OC.sun[1]; glow(c, sx, sy, g.ch * 0.3, '#ffd090', (0.18 + 0.06 * Math.sin(t * 0.7)) * f); }
        c.globalCompositeOperation = 'source-over';
        // the near cloud bank drifting across the bottom
        const fw = g.W * 1.4, fh = g.ch * 0.32, front = art('front', fw, fh, (cc, w, h) => paintOmniFront(cc, w, h)), off = (t * g.W * 0.006) % fw, fy = g.top + g.ch * 0.66;
        c.drawImage(front, -off, fy, fw, fh); c.drawImage(front, fw - off, fy, fw, fh);
        // the Bifrost
        if (bf) { const m = logoMap(); if (m) {
          const a = bf.age, fall = sm(0, 0.3, a), beam = (1 - sm(0.5, 1.6, a)) * f, mark = sm(0.3, 0.7, a) * (1 - sm(2.8, 4, a)) * f;
          const bx = m.cx, bw = m.w * 0.42, yb = lerp(g.top - 10, m.cy + m.h * 0.5, fall), fy2 = m.cy + m.h * 0.55;
          c.globalCompositeOperation = 'lighter';
          if (beam > 0) { for (let i = 0; i < BC.length; i++) { const x0 = bx - bw / 2 + bw * i / BC.length, wob = Math.sin(t * 30 + i) * K * 1.5; c.fillStyle = lin(c, 0, g.top, 0, yb, [rgba(BC[i], 0.15 * beam), rgba(BC[i], 0.75 * beam)]); c.fillRect(x0 + wob, g.top, bw / BC.length + 1, yb - g.top); }
            c.fillStyle = lin(c, bx - bw * 0.1, 0, bx + bw * 0.1, 0, ['rgba(255,255,255,0)', `rgba(255,255,255,${0.7 * beam})`, 'rgba(255,255,255,0)']); c.fillRect(bx - bw * 0.1, g.top, bw * 0.2, yb - g.top);
            glow(c, bx, yb, bw * 0.7, '#c8a8ff', 0.6 * beam); }
          if (mark > 0) { // the landing mark burned into the cloud floor: rings and runes, in perspective, spinning
            c.save(); c.translate(bx, fy2); c.scale(1, 0.22); const rot = a * 0.6;
            for (const [r, lw] of [[0.5, 3], [0.62, 1.5], [0.85, 3], [0.95, 1.2]]) { c.strokeStyle = `rgba(230,220,255,${0.75 * mark})`; c.lineWidth = lw * K / 0.22 * 0.3; c.beginPath(); c.arc(0, 0, m.w * r, 0, TAU); c.stroke(); }
            BF_RUNES.forEach((s, i) => { const ang = rot + i / BF_RUNES.length * TAU, rr = m.w * 0.735, sz = m.w * 0.05; c.save(); c.translate(Math.cos(ang) * rr, Math.sin(ang) * rr); c.rotate(ang + Math.PI / 2);
              c.strokeStyle = rgba(BC[i % BC.length], 0.9 * mark); c.lineWidth = 2 * K; c.beginPath(); for (const [x0, y0, x1, y1] of s) { c.moveTo(x0 * sz, y0 * sz); c.lineTo(x1 * sz, y1 * sz); } c.stroke(); c.restore(); });
            glow(c, 0, 0, m.w * 0.5, '#c8b0ff', 0.35 * mark); c.restore(); }
          c.globalCompositeOperation = 'source-over'; } }
        c.drawImage(art('veil', g.W, g.H, cc => paintOmniVeil(cc, g), tag), 0, 0, g.W, g.H);
        c.globalAlpha = 1;
      },
      dispose() { glowL?.remove(); },
    };
  });

  /* =================================================================
     22  Hoppers — the beaver pond on a bright summer day
     ================================================================= */
  /* Painted once: a bright summer sky, the sun high on the left, fair-weather cumulus, layered forest (hazy blue far ridges,
     nearer pines and broadleaf, sunlit tops), a grassy far bank; a beaver dam of sticks across the left and a big stick-and-mud
     lodge on the right; the forest mirrored in the pond.
     Per frame: the reflection shivers in strips, sun glitter on the water, ripple rings spread, reeds and cattails sway in the
     corners, a small log drifts across the pond (bobbing, with its reflection and a wake), a soft screen glow sits behind the
     monogram (bright scene: no dark veil).
     The logo gimmick: the "hop" — a teal scan line sweeps down the monogram with a fine grid in its wake, the letters light
     teal-white as the mind jumps across, and rings spread on the pond under it. */
  const HP = { yw: 0.6, sun: [0.17, 0.12], lodge: [0.8, 0.62, 0.42], log: 0.79 }; // waterline (× ch); sun; lodge centre x, base y, width (× ch)
  function paintPondBack(c, g) {
    const W = g.W, Y = v => g.top + v * g.ch, yw = Y(HP.yw), rnd = rng(2326), sx = W * HP.sun[0], sy = Y(HP.sun[1]);
    c.fillStyle = lin(c, 0, g.top, 0, yw, ['#2f7fd8', [0.4, '#68aee8'], [0.75, '#b4d8f0'], '#e2eff0']); c.fillRect(0, 0, W, yw + 2);
    c.globalCompositeOperation = 'lighter'; glow(c, sx, sy, g.ch * 0.6, '#fff0c8', 0.2); glow(c, sx, sy, g.ch * 0.14, '#fffbe8', 0.5); glow(c, sx, sy, g.ch * 0.035, '#ffffff', 1); c.globalCompositeOperation = 'source-over';
    // fair-weather cumulus: flat grey-blue bases, sunlit white tops, softened edges; smaller and flatter toward the horizon
    c.save(); c.filter = `blur(${Math.max(2, g.ch * 0.006)}px)`;
    for (const [u, v, s] of [[0.36, 0.22, 0.075], [0.64, 0.19, 0.09], [0.9, 0.25, 0.1], [0.06, 0.3, 0.07], [0.78, 0.34, 0.05], [0.22, 0.37, 0.04], [0.97, 0.4, 0.035], [0.5, 0.41, 0.03]]) {
      const cx = W * u, base = Y(v), cw = g.ch * s * 2.4, ch = g.ch * s * 0.8, puffs = [];
      for (let i = 0; i < 34; i++) { const k = rnd(), x = cx + (k - 0.5) * cw, r = ch * (0.2 + 0.5 * Math.sin(k * Math.PI)) * (0.5 + rnd() * 0.5); puffs.push([x, base - r * 0.6 - rnd() * ch * 0.5 * Math.sin(k * Math.PI), r]); }
      const P = cc => { for (const [x, y, r] of puffs) { cc.moveTo(x + r, y); cc.arc(x, y, r, 0, TAU); } cc.rect(cx - cw * 0.48, base - ch * 0.25, cw * 0.96, ch * 0.25); };
      fillP(c, P, lin(c, 0, base - ch * 1.3, 0, base, ['#ffffff', [0.55, '#f2f6fa'], '#b6c6d8']));
      within(c, P, cc => { for (const [x, y, r] of puffs) { cc.fillStyle = rad(cc, x + (sx < x ? -r * 0.35 : r * 0.35), y - r * 0.4, 0, r, ['rgba(255,255,255,0.9)', 'rgba(255,255,255,0)']); cc.fillRect(x - r, y - r, r * 2, r * 2); }
        cc.fillStyle = lin(cc, 0, base - ch * 0.45, 0, base, ['rgba(130,150,180,0)', 'rgba(130,150,180,0.55)']); cc.fillRect(cx - cw, base - ch * 0.45, cw * 2, ch * 0.45); });
      inner(c, P, 'rgba(120,140,170,0.35)', ch * 0.12, sx < cx ? -ch * 0.05 : ch * 0.05, -ch * 0.04); } // shade in the folds, away from the sun
    c.restore();
    // forest layers: far ridges hazy, nearer trees darker; a ragged canopy of leaf clumps with pines poking through; tops backlit
    const layers = [[0.44, 0.05, '#93b4b0', 0.006], [0.49, 0.07, '#6a9466', 0.009], [0.535, 0.09, '#46783c', 0.012], [0.57, 0.11, '#2c5626', 0.016]];
    layers.forEach(([base, amp, col, cr], li) => { const yb = Y(base), ph = rnd() * 9, prof = x => { const dip = 1; return yb - g.ch * amp * dip * (0.55 + 0.25 * Math.sin(x / W * 7 + ph) + 0.15 * Math.sin(x / W * 23 + ph * 2) + 0.05 * Math.sin(x / W * 61)); };
      const clumps = []; for (let x = -20; x < W + 20; x += g.ch * cr * 0.5) { const y = prof(x); clumps.push([x + (rnd() - 0.5) * g.ch * cr, y + rnd() * g.ch * cr, g.ch * cr * (0.6 + rnd() * 0.8)]); }
      const pines = []; for (let i = 0; i < 18 + li * 6; i++) { const x = rnd() * W, y = prof(x), h = g.ch * amp * (0.4 + rnd() * 0.7), w = h * (0.16 + rnd() * 0.08); pines.push([x, y + h * 0.3, w, h]); }
      const P = cc => { cc.rect(-20, prof(0) + g.ch * amp * 0.6, W + 40, yw - prof(0)); cc.moveTo(-20, yw + 4); for (let x = -20; x <= W + 20; x += 8) cc.lineTo(x, prof(x) + g.ch * cr * 0.6); cc.lineTo(W + 20, yw + 4); cc.closePath();
        for (const [x, y, r] of clumps) { cc.moveTo(x + r, y); cc.arc(x, y, r, 0, TAU); }
        for (const [x, y, w, h] of pines) { cc.moveTo(x - w, y); for (let k = 0; k <= 6; k++) { const yy = y - h * k / 6, ww = w * (1 - k / 6); cc.lineTo(x - ww, yy); cc.lineTo(x - ww * 0.55, yy - h * 0.05); } cc.lineTo(x, y - h * 1.04); for (let k = 6; k >= 0; k--) { const yy = y - h * k / 6, ww = w * (1 - k / 6); cc.lineTo(x + ww * 0.55, yy - h * 0.05); cc.lineTo(x + ww, yy); } cc.closePath(); } };
      fillP(c, P, col); inner(c, P, li < 2 ? 'rgba(235,248,230,0.4)' : 'rgba(200,236,150,0.5)', g.ch * 0.004, g.ch * 0.002, g.ch * 0.003);
      inner(c, P, 'rgba(10,30,10,0.35)', g.ch * 0.02, -g.ch * 0.004, -g.ch * 0.012); // shade under the sunlit crowns
      c.fillStyle = lin(c, 0, Y(base - amp), 0, yw, [`rgba(190,220,240,${0.22 - li * 0.05})`, 'rgba(190,220,240,0)']); within(c, P, cc => cc.fillRect(0, Y(base - amp * 1.5), W, yw - Y(base - amp * 1.5))); });
    // the far bank: grass and a band of reeds
    c.fillStyle = lin(c, 0, yw - g.ch * 0.02, 0, yw, ['#4a7a2a', '#7a9a3a']); c.fillRect(0, yw - g.ch * 0.012, W, g.ch * 0.014);
    for (let i = 0; i < 900; i++) { const x = rnd() * W, h = g.ch * (0.008 + rnd() * 0.02); c.strokeStyle = `rgba(${(70 + rnd() * 70) | 0},${(110 + rnd() * 60) | 0},${(30 + rnd() * 25) | 0},0.85)`; c.lineWidth = 1; c.beginPath(); c.moveTo(x, yw); c.lineTo(x + (rnd() - 0.5) * 4, yw - h); c.stroke(); }
    // the dam: a long low heap of sticks across the left, water spilling white over its lip
    { const x0 = W * 0.02, x1 = W * 0.36, top = yw - g.ch * 0.012; for (let i = 0; i < 500; i++) { const x = x0 + rnd() * (x1 - x0), y = top + rnd() * g.ch * 0.03 - Math.sin((x - x0) / (x1 - x0) * Math.PI) * g.ch * 0.012, L = g.ch * (0.01 + rnd() * 0.03), a = (rnd() - 0.5) * 1.2;
        c.strokeStyle = rnd() < 0.3 ? '#b08a5a' : rnd() < 0.5 ? '#5a3e24' : '#3a2616'; c.lineWidth = 1 + rnd() * 2 * g.K; c.beginPath(); c.moveTo(x - Math.cos(a) * L / 2, y - Math.sin(a) * L / 2); c.lineTo(x + Math.cos(a) * L / 2, y + Math.sin(a) * L / 2); c.stroke(); }
      c.fillStyle = 'rgba(40,28,18,0.6)'; c.fillRect(x0, yw + g.ch * 0.008, x1 - x0, g.ch * 0.012); }
    // the lodge: a low heap of sticks and mud, ragged outline, lit from the sun side
    { const lx = W * HP.lodge[0], lb = Y(HP.lodge[1]), lw = g.ch * HP.lodge[2], lh = lw * 0.3;
      const P = cc => { cc.moveTo(lx - lw / 2, lb); for (let k = 0; k <= 24; k++) { const u = k / 24, a = Math.PI * (1 - u), r = 1 + 0.07 * Math.sin(u * 41) + 0.05 * Math.sin(u * 17 + 1); cc.lineTo(lx + Math.cos(a) * lw / 2 * r, lb - Math.sin(a) ** 0.8 * lh * r * (1 - 0.15 * u)); } cc.closePath(); };
      fillP(c, P, lin(c, lx - lw / 2, 0, lx + lw / 2, 0, ['#5a4430', '#3a2a1c', '#1a120c']));
      within(c, P, cc => { for (let i = 0; i < 900; i++) { const x = lx + (rnd() - 0.5) * lw, y = lb - rnd() * lh * 1.1, L = lw * (0.04 + rnd() * 0.12), a = (rnd() - 0.5) * 1.6 + (x - lx) / lw * 1.2, lit = clamp(1 - (x - lx + lw / 2) / lw, 0, 1) * (0.5 + 0.5 * (1 - (y - lb + lh) / lh)) * (0.4 + 0.6 * rnd());
          cc.strokeStyle = rnd() < 0.15 ? `rgba(${(180 * lit + 60) | 0},${(150 * lit + 50) | 0},${(100 * lit + 30) | 0},0.9)` : `rgba(${(110 * lit + 30) | 0},${(80 * lit + 22) | 0},${(45 * lit + 14) | 0},0.9)`; cc.lineWidth = (1 + rnd() * 2.2) * g.K;
          cc.beginPath(); cc.moveTo(x - Math.cos(a) * L / 2, y - Math.sin(a) * L / 2); cc.lineTo(x + Math.cos(a) * L / 2, y + Math.sin(a) * L / 2); cc.stroke(); } });
      inner(c, P, 'rgba(255,236,200,0.55)', lw * 0.015, lw * 0.008, lw * 0.01); inner(c, P, 'rgba(0,0,0,0.55)', lw * 0.05, -lw * 0.03, -lw * 0.01);
      // sticks poking out of the heap, bark lit on the sun side
      for (let i = 0; i < 26; i++) { const u = rnd(), a = Math.PI * (1 - u), x = lx + Math.cos(a) * lw / 2 * 0.95, y = lb - Math.sin(a) ** 0.8 * lh * 0.95, ang = a + (rnd() - 0.5) * 0.9 - Math.PI * 0, L = lw * (0.05 + rnd() * 0.12);
        const ex = x + Math.cos(-ang) * L * (u < 0.5 ? -1 : 1) * 0.6, ey = y - Math.abs(Math.sin(ang)) * L * 0.6; c.strokeStyle = u < 0.5 ? '#8a6a44' : '#3a2818'; c.lineWidth = (1.2 + rnd() * 2) * g.K; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke(); }
      c.fillStyle = 'rgba(20,14,8,0.6)'; c.beginPath(); c.ellipse(lx, lb + g.ch * 0.004, lw * 0.52, g.ch * 0.008, 0, 0, TAU); c.fill(); }
  }
  function paintPondRefl(c, g, back) {
    const Y = v => g.top + v * g.ch, yw = Y(HP.yw), d = dpr(c);
    c.save(); c.filter = `blur(${Math.max(1.5, g.ch * 0.004)}px)`; c.translate(0, 2 * yw); c.scale(1, -1); c.globalAlpha = 0.85; c.drawImage(back, 0, 0, back.width / d, back.height / d); c.restore();
    c.globalCompositeOperation = 'destination-in'; c.fillStyle = lin(c, 0, yw, 0, g.bot, ['rgba(0,0,0,1)', 'rgba(0,0,0,0.6)', 'rgba(0,0,0,0.25)']); c.fillRect(0, yw, g.W, g.bot - yw); c.clearRect(0, 0, g.W, yw);
    c.globalCompositeOperation = 'source-over';
  }
  function paintPondFore(c, g) { // lily pads, and a soft shade along the bottom for the title card (no veil behind the logo: bright scene)
    const W = g.W, Y = v => g.top + v * g.ch, rnd = rng(77);
    for (const [cx0, cy0, n] of [[0.12, 0.84, 9], [0.88, 0.9, 8], [0.4, 0.74, 4], [0.66, 0.78, 5]]) for (let i = 0; i < n; i++) {
      const x = W * cx0 + (rnd() - 0.5) * g.ch * 0.25, y = Y(cy0) + (rnd() - 0.5) * g.ch * 0.06, r = g.ch * (0.015 + rnd() * 0.025) * (0.6 + (y - Y(HP.yw)) / g.ch * 2), a0 = rnd() * TAU;
      c.save(); c.translate(x, y); c.scale(1, 0.32); c.fillStyle = rad(c, -r * 0.3, -r * 0.3, 0, r * 1.2, ['#8ab050', '#4a7a30', '#22401a']); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, a0 + 0.25, a0 + TAU - 0.25); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(255,240,180,0.35)'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, r, a0 + 0.25, a0 + TAU - 0.25); c.stroke(); c.restore();
      if (rnd() < 0.18) { c.fillStyle = '#fff0f4'; for (let k = 0; k < 6; k++) { const aa = k / 6 * TAU; c.beginPath(); c.ellipse(x + Math.cos(aa) * r * 0.25, y - r * 0.15 + Math.sin(aa) * r * 0.08, r * 0.22, r * 0.08, aa, 0, TAU); c.fill(); } c.fillStyle = '#ffd040'; c.beginPath(); c.arc(x, y - r * 0.17, r * 0.08, 0, TAU); c.fill(); } }
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.2, 0, g.bot, ['rgba(10,24,20,0)', 'rgba(10,24,20,0.45)']); c.fillRect(0, g.bot - g.ch * 0.2, W, g.ch * 0.2 + 2);
  }
  function paintPondLog(c, w, h) { // a small drifting log, lying along x: bark lit from the high sun, a branch stub, moss, a sawn end with rings
    const rnd = rng(1909), K = Math.max(1, h / 40), r = h * 0.3, x0 = w * 0.06, x1 = w * 0.9, cy = h * 0.55;
    const body = cc => { cc.moveTo(x0, cy - r * 0.92); for (let k = 0; k <= 20; k++) { const u = k / 20; cc.lineTo(lerp(x0, x1, u), cy - r * (0.92 + 0.08 * Math.sin(u * 9.4) - 0.1 * u)); } cc.lineTo(x1, cy + r * 0.82); for (let k = 20; k >= 0; k--) { const u = k / 20; cc.lineTo(lerp(x0, x1, u), cy + r * (0.95 - 0.1 * u + 0.04 * Math.sin(u * 13))); } cc.closePath(); };
    // a branch stub angling up and back
    const stub = cc => { cc.moveTo(w * 0.36, cy - r * 0.7); cc.lineTo(w * 0.3, cy - r * 2.1); cc.lineTo(w * 0.33, cy - r * 2.2); cc.lineTo(w * 0.42, cy - r * 0.75); cc.closePath(); };
    fillP(c, stub, lin(c, w * 0.3, 0, w * 0.42, 0, ['#9a7a54', '#5a3e24', '#2a1a0c']));
    fillP(c, body, lin(c, 0, cy - r, 0, cy + r, ['#a8855a', [0.25, '#7a5a38'], [0.6, '#4a3220'], '#1e140a']));
    within(c, body, cc => {
      for (let i = 0; i < 70; i++) { const y = cy + (rnd() * 2 - 1) * r, x = lerp(x0, x1, rnd()), L = w * (0.05 + rnd() * 0.2), lit = 1 - (y - cy + r) / (2 * r); // furrows running along the grain
        cc.strokeStyle = rnd() < 0.55 ? `rgba(20,12,4,${0.35 + rnd() * 0.3})` : `rgba(220,190,140,${0.12 + 0.3 * lit})`; cc.lineWidth = (0.6 + rnd() * 1.1) * K; cc.beginPath(); cc.moveTo(x, y); cc.lineTo(x + L, y + (rnd() - 0.5) * r * 0.15); cc.stroke(); }
      for (let i = 0; i < 4; i++) { const x = lerp(x0, x1, 0.1 + rnd() * 0.8), y = cy + (rnd() - 0.6) * r; cc.fillStyle = rad(cc, x, y, 0, r * 0.35, ['#2a1a0c', '#5a3e24', 'rgba(90,62,36,0)']); cc.beginPath(); cc.ellipse(x, y, r * 0.35, r * 0.2, 0, 0, TAU); cc.fill(); } // knots
      for (let i = 0; i < 26; i++) { const x = lerp(x0, x1, rnd() ** 1.3), y = cy - r * (0.4 + rnd() * 0.55); cc.fillStyle = `rgba(${(90 + rnd() * 40) | 0},${(120 + rnd() * 40) | 0},${(40 + rnd() * 20) | 0},${0.35 + rnd() * 0.35})`; cc.beginPath(); cc.ellipse(x, y, r * (0.15 + rnd() * 0.3), r * 0.1, 0, 0, TAU); cc.fill(); } // moss on the dry top
      cc.fillStyle = lin(cc, 0, cy + r * 0.2, 0, cy + r, ['rgba(20,40,40,0)', 'rgba(20,40,40,0.55)']); cc.fillRect(x0, cy + r * 0.2, x1 - x0, r); // waterlogged underside
      cc.fillStyle = 'rgba(255,248,225,0.45)'; cc.fillRect(x0, cy - r * 0.98, x1 - x0, r * 0.1); }); // specular along the top
    // the sawn end, facing the viewer slightly: pale wood and growth rings
    const ex = x1, er = r * 0.92; fillP(c, cc => cc.ellipse(ex, cy - r * 0.05, er * 0.38, er, 0, 0, TAU), rad(c, ex - er * 0.1, cy - r * 0.3, 0, er, ['#e8c890', '#c89a60', '#8a6034']));
    c.strokeStyle = 'rgba(110,70,30,0.5)'; c.lineWidth = 0.7 * K; for (let k = 1; k < 6; k++) { c.beginPath(); c.ellipse(ex, cy - r * 0.05, er * 0.38 * k / 6, er * k / 6, 0, 0, TAU); c.stroke(); }
    c.strokeStyle = '#3a2614'; c.lineWidth = 1.2 * K; c.beginPath(); c.ellipse(ex, cy - r * 0.05, er * 0.38, er, 0, 0, TAU); c.stroke();
    // the broken end on the left: splinters
    c.fillStyle = '#5a3e24'; c.beginPath(); c.moveTo(x0 + 1, cy - r * 0.9); for (let k = 0; k <= 8; k++) c.lineTo(x0 - (k % 2 ? w * 0.04 : w * 0.01) * (0.5 + rnd()), cy - r * 0.9 + r * 1.8 * k / 8); c.lineTo(x0 + 1, cy + r * 0.9); c.fill();
  }
  const HP_REEDS = (() => { const r = rng(515), out = []; for (const [x0, x1, n] of [[-0.02, 0.16, 26], [0.86, 1.02, 24]]) for (let i = 0; i < n; i++) out.push({ x: x0 + r() * (x1 - x0), h: 0.18 + r() * 0.24, lean: (r() - 0.5) * 0.08, cat: r() < 0.35, ph: r() * TAU, w: 1.5 + r() * 2.5, col: ['#3a5a24', '#4a6a2a', '#2a4418', '#6a7a3a'][(r() * 4) | 0] }); return out; })();
  def('beaverPond', (A, o) => {
    const art = Art(A); let t = 0, next = o.first ?? 4.5, hop = null, teal = 0, logX = R(0.15, 0.55), mapTag = '', lm = null, lastF = ''; const rip = [];
    const logoEl = typeof document !== 'undefined' && document.querySelector('.logo');
    const glowL = letterGlow('fx-hop', { halo: '#2ae0d0', fill: '#e8fffa', blur: 14, width: 40 });
    if (import.meta.env?.DEV) { window.__hop = () => { next = 0; }; window.__hopS = () => hop; }
    return {
      update(dt) {
        t += dt; teal = Math.max(0, teal - dt * 0.5); const g = G(A), K = g.K, yw = g.top + g.ch * HP.yw;
        glowL?.set(teal * this.fa * 0.85, Math.max(0, teal * 1.3 - 0.4) * this.fa);
        if (logoEl) { const fs = `drop-shadow(0 1px 2px rgba(20,36,40,${(0.5 * this.fa * (1 - 0.6 * teal)).toFixed(2)})) drop-shadow(0 0 9px rgba(255,246,220,0.35))`; if (fs !== lastF) logoEl.style.filter = (lastF = fs); }
        // the log drifts left to right across the pond (about 70 s a crossing), dropping a ring now and then
        logX += dt / 70; if (logX > 1.25) logX = -0.25;
        if (!this.ending && every(this, 'lr', 1.6, dt)) { const lw = g.ch * 0.2; rip.push({ x: logX * g.W - lw * 0.3, y: g.top + g.ch * HP.log + g.ch * 0.006, age: 0, s: 0.5 }); }
        if (!this.ending && every(this, 'rp', 0.5, dt)) rip.push({ x: R(0.05, 0.95) * g.W, y: R(yw + g.ch * 0.04, g.bot - g.ch * 0.05), age: 0, s: R(0.6, 1.2) });
        for (let i = rip.length; i-- > 0;) if ((rip[i].age += dt) > 3) rip.splice(i, 1);
        if (!hop && !this.ending && (next = Math.max(0, next - dt)) <= 0 && this.fa > 0.95) { next = R(9, 12); hop = { age: 0, lit: false }; }
        if (hop) { hop.age += dt; const m = logoMap();
          if (A.gpu && m && hop.age < 1.1) { const sy = m.cy - m.h * 0.5 + m.h * sm(0, 1.1, hop.age); for (let i = every(hop, 'sp', 50, dt); i-- > 0;) A.gpu.emit('spark', { x: m.cx + R(-0.5, 0.5) * m.w, y: sy, vx: R(-20, 20) * K, vy: R(-30, 10) * K, drag: 0.8, life: R(0.4, 0.8), size: R(1.2, 2.4) * K, color: pick(['#2ae0d0', '#8afff0']), intensity: 2 * this.fa }); }
          if (!hop.lit && hop.age > 1.1) { hop.lit = true; teal = 1; if (m) { for (let k = 0; k < 3; k++) rip.push({ x: m.cx, y: Math.max(yw + g.ch * 0.06, m.cy + m.h * 0.75), age: -k * 0.3, s: 2.2, teal: true }); A.burst(m.cx, m.cy, { c: ['#2ae0d0', '#e8fffa', '#8afff0'], n: [20, 30], g: 0, speed: [60, 200], life: [0.6, 1.2], size: [1.5, 3] }); } }
          if (hop.age > 3.4) hop = null; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, tag = `${g.top | 0}`, Y = v => g.top + v * g.ch, yw = Y(HP.yw), sx = g.W * HP.sun[0];
        const back = art('back', g.W, g.H, cc => paintPondBack(cc, g), tag), refl = art('refl', g.W, g.H, cc => paintPondRefl(cc, g, back), tag);
        c.globalAlpha = f;
        c.drawImage(back, 0, 0, g.W, g.H);
        c.fillStyle = lin(c, 0, yw, 0, g.bot, ['#6a9aa8', '#2a5058', '#16302c']); c.fillRect(0, yw, g.W, g.bot - yw + 2);
        const d = refl.width / g.W, hs = 2 * K;
        for (let y = yw; y < g.bot; y += hs) { const u = (y - yw) / (g.bot - yw), dx = (Math.sin(y * 0.07 / K + t * 1.2) * 1.2 + Math.sin(y * 0.021 / K - t * 0.8) * 2) * K * (0.3 + u * 1.4);
          c.drawImage(refl, 0, y * d, refl.width, hs * d + 1, dx, y, g.W, hs + 0.5); }
        c.globalCompositeOperation = 'lighter';
        // the glitter path under the sun
        for (let i = 0; i < 60; i++) { const k = (i * 0.618 + 0.1) % 1, y = lerp(yw + 2 * K, g.bot, k ** 1.5), sp = g.ch * (0.02 + 0.2 * k), x = sx + Math.sin(i * 7.3) * sp, a = (0.15 + 0.5 * Math.max(0, Math.sin(t * 2.5 + i * 2.1))) * (1 - k * 0.7);
          c.fillStyle = `rgba(255,250,230,${a * f})`; c.fillRect(x - g.ch * 0.012 * (1 + k), y, g.ch * 0.024 * (1 + k), 1.2 * K); }
        // ripple rings
        for (const r of rip) { if (r.age < 0) continue; const k = r.age / 3, rr = g.ch * 0.06 * r.s * (0.2 + k), a = (1 - k) * (r.teal ? 0.8 : 0.25);
          c.strokeStyle = r.teal ? `rgba(80,240,220,${a * f})` : `rgba(235,248,255,${a * f})`; c.lineWidth = (r.teal ? 2 : 1.2) * K; c.beginPath(); c.ellipse(r.x, r.y, rr, rr * 0.18, 0, 0, TAU); c.stroke(); }
        c.globalCompositeOperation = 'source-over';
        c.drawImage(art('fore', g.W, g.H, cc => paintPondFore(cc, g), tag), 0, 0, g.W, g.H);
        // the drifting log: bobbing and rocking, its reflection beneath, a bright waterline and a faint wake
        { const lw = g.ch * 0.2, lh = lw * 0.25, lx = logX * g.W - lw / 2, wl = Y(HP.log), bob = Math.sin(t * 1.3) * 0.6 * K, rock = Math.sin(t * 0.9 + 1) * 0.02, logA = art('log', lw, lh, cc => paintPondLog(cc, lw, lh), tag);
          c.save(); c.globalAlpha = 0.4 * f; c.translate(lx + lw / 2, wl + bob * 0.5); c.rotate(-rock); c.scale(1, -0.8); c.filter = `blur(${Math.max(1, K)}px)`; c.drawImage(logA, -lw / 2, -lh * 0.72, lw, lh); c.restore();
          c.save(); c.globalAlpha = f; c.translate(lx + lw / 2, wl + bob); c.rotate(rock); c.drawImage(logA, -lw / 2, -lh * 0.72, lw, lh); c.restore();
          c.fillStyle = `rgba(20,44,48,${0.35 * f})`; c.beginPath(); c.ellipse(lx + lw * 0.48, wl + lh * 0.05, lw * 0.46, lh * 0.08, 0, 0, TAU); c.fill(); // the log sits in the water: its own contact shadow
          c.globalCompositeOperation = 'lighter';
          c.strokeStyle = `rgba(235,248,255,${0.4 * f})`; c.lineWidth = 1 * K; c.beginPath(); c.ellipse(lx + lw * 0.48, wl + lh * 0.1, lw * 0.47, lh * 0.1, 0, 0.1, Math.PI - 0.1); c.stroke();
          for (let k = 1; k <= 3; k++) { const a = (0.22 - k * 0.05) * f, d = k * lw * 0.12; c.strokeStyle = `rgba(235,248,255,${a})`; c.beginPath(); c.moveTo(lx - d, wl + lh * 0.1 - k * lh * 0.12); c.quadraticCurveTo(lx + lw * 0.1, wl + lh * 0.1, lx - d, wl + lh * 0.1 + k * lh * 0.16); c.stroke(); } // the wake trailing behind
          c.globalCompositeOperation = 'source-over'; }
        // reeds and cattails swaying in the corners
        for (const rd of HP_REEDS) { const x = rd.x * g.W, b = g.bot + 4, h = rd.h * g.ch, sw = Math.sin(t * 0.9 + rd.ph) * g.ch * 0.008 + rd.lean * g.ch, tx = x + sw, ty = b - h;
          c.strokeStyle = rd.col; c.lineWidth = rd.w * K; c.beginPath(); c.moveTo(x, b); c.quadraticCurveTo(x + sw * 0.2, b - h * 0.5, tx, ty); c.stroke();
          c.strokeStyle = 'rgba(255,220,140,0.35)'; c.lineWidth = 0.8 * K; c.beginPath(); c.moveTo(x - rd.w * 0.3 * K, b); c.quadraticCurveTo(x + sw * 0.2 - rd.w * 0.3 * K, b - h * 0.5, tx - rd.w * 0.3 * K, ty); c.stroke();
          if (rd.cat) { const ch = g.ch * 0.04, a = Math.atan2(ty - (b - h * 0.5), tx - (x + sw * 0.2)); c.save(); c.translate(tx, ty + ch * 0.3); c.rotate(a + Math.PI / 2); c.fillStyle = lin(c, -rd.w * 1.6 * K, 0, rd.w * 1.6 * K, 0, ['#a0703a', '#5a3818', '#2a1808']); c.beginPath(); c.ellipse(0, 0, rd.w * 1.6 * K, ch * 0.5, 0, 0, TAU); c.fill(); c.restore(); } }
        // the hop: a teal scan line sweeping down the monogram, a fine grid in its wake
        if (hop) { const m = logoMap(); if (m) { const a = hop.age, k = sm(0, 1.1, a), out = 1 - sm(1.2, 2, a), x0 = m.cx - m.w * 0.55, w = m.w * 1.1, y0 = m.cy - m.h * 0.55, sy = y0 + m.h * 1.1 * k;
          c.globalCompositeOperation = 'lighter';
          if (out > 0) { const band = m.h * 0.35, top = Math.max(y0, sy - band), edge = a2 => lin(c, x0, 0, x0 + w, 0, ['rgba(120,255,235,0)', [0.25, `rgba(120,255,235,${a2})`], [0.75, `rgba(120,255,235,${a2})`], 'rgba(120,255,235,0)']);
            c.fillStyle = edge(0.1 * out * f); c.save(); c.beginPath(); c.rect(x0, top, w, sy - top); c.clip();
              const st = m.w * 0.05; c.lineWidth = K; for (let gy = y0; gy <= sy; gy += st) { const k2 = 1 - (sy - gy) / band; if (k2 <= 0) continue; c.strokeStyle = edge(0.35 * k2 * out * f); c.beginPath(); c.moveTo(x0, gy); c.lineTo(x0 + w, gy); c.stroke(); }
              for (let gx = x0 + st / 2; gx <= x0 + w; gx += st) { const e = Math.sin((gx - x0) / w * Math.PI); c.strokeStyle = lin(c, 0, top, 0, sy, ['rgba(120,255,235,0)', `rgba(120,255,235,${0.35 * e * out * f})`]); c.beginPath(); c.moveTo(gx, top); c.lineTo(gx, sy); c.stroke(); }
              c.restore();
            if (k < 1) { c.fillStyle = lin(c, x0, 0, x0 + w, 0, ['rgba(140,255,240,0)', `rgba(200,255,250,${0.95 * f})`, 'rgba(140,255,240,0)']); c.fillRect(x0, sy - 1.5 * K, w, 3 * K); c.save(); c.translate(m.cx, sy); c.scale(1, 0.06); glow(c, 0, 0, w * 0.6, '#2ae0d0', 0.6 * f); c.restore(); } }
          c.globalCompositeOperation = 'source-over'; } }
        // bright scene: a soft daylight glow behind the monogram instead of a dark veil
        if (mapTag !== tag + g.W) { lm = logoMap(); mapTag = tag + g.W; }
        if (lm) { const gc = mixV([255, 246, 222], [150, 255, 235], Math.min(1, teal)); c.save(); c.globalCompositeOperation = 'screen'; c.translate(lm.cx, lm.cy); c.scale(1.35, 1); const gr = lm.h * 0.9;
          c.fillStyle = rad(c, 0, 0, 0, gr, [rgbS(gc, (0.24 + 0.12 * teal) * f), [0.45, rgbS(gc, (0.12 + 0.06 * teal) * f)], rgbS(gc, 0)]); c.fillRect(-gr, -gr, gr * 2, gr * 2); c.restore(); }
        c.globalAlpha = 1;
      },
      dispose() { glowL?.remove(); if (logoEl) logoEl.style.filter = ''; },
    };
  });

  /* =================================================================
     23  Toy Story 5 — the kid's bedroom on a sunny morning: cloud wallpaper, sunlight through the window, the toys left out
     ================================================================= */
  /* Painted once: the cloud-wallpaper wall washed in daylight, a window on the left (blue sky, clouds, treetops, gingham curtains)
     throwing a warm four-pane patch of sun across honey floorboards, a soft beam through the room, the nightstand and lamp (off),
     the corner of a bed under a plaid quilt; the toys: a toy chest with a cowboy hat on the lid and a tin sheriff star against it,
     a stack of alphabet blocks, green army men with their bucket, the yellow ball with the red star and blue stripe, a red drawing
     toy with a heart sketched on its screen, a metal spring toy mid-step, a red-and-white toy rocket, and a tablet face-up on the floor.
     Contact shadows and a soft occlusion line where the wall meets the floor.
     Per frame: dust drifts in the sunbeam, the tablet screen breathes cold blue (toys vs tech), a soft daylight glow behind the logo.
     The logo gimmick: the room dims a touch, a flashlight beam clicks on from the floor, hunts across the wall and settles on the
     monogram, the letters light warm white, then it clicks off. */
  const TS = { yf: 0.76, win: [0.05, 0.1, 0.2, 0.54], lamp: [0.79, 0.5], tab: [0.69, 0.92] }; // floor line (× ch); window x0,y0,x1,y1; lamp; tablet
  function tsQuad(P, u, v) { // bilinear point inside a quad [tl, tr, br, bl]
    const top = [lerp(P[0][0], P[1][0], u), lerp(P[0][1], P[1][1], u)], bot = [lerp(P[3][0], P[2][0], u), lerp(P[3][1], P[2][1], u)];
    return [lerp(top[0], bot[0], v), lerp(top[1], bot[1], v)];
  }
  function tsSun(g) { // the sun patch on the floor: the window's four panes thrown down and to the right
    const W = g.W, Y = v => g.top + v * g.ch, [wx0, , wx1] = TS.win.map((v, i) => i % 2 ? Y(v) : v * W), ww = wx1 - wx0, yf = Y(TS.yf);
    return [[wx0 + ww * 0.9, yf + g.ch * 0.035], [wx1 + ww * 1.2, yf + g.ch * 0.035], [wx1 + ww * 2.2, g.bot - g.ch * 0.06], [wx0 + ww * 1.2, g.bot - g.ch * 0.06]];
  }
  function paintKidRoom(c, g) {
    const W = g.W, Y = v => g.top + v * g.ch, yf = Y(TS.yf), rnd = rng(524), K = g.K;
    // the wall: cloud wallpaper in daylight
    paintWallpaper(c, W, yf);
    for (const [u, v, s] of [[0.08, 0.66, 0.13], [0.31, 0.13, 0.18], [0.33, 0.5, 0.12], [0.52, 0.05, 0.11], [0.71, 0.19, 0.17], [0.67, 0.56, 0.13], [0.94, 0.12, 0.15], [0.9, 0.42, 0.11], [0.5, 0.64, 0.09]]) paintToyCloud(c, u * W, Y(v), s * g.ch);
    c.fillStyle = lin(c, 0, 0, W, 0, ['rgba(255,248,230,0.2)', [0.35, 'rgba(255,246,226,0.1)'], 'rgba(255,240,220,0.04)']); c.fillRect(0, 0, W, yf); // daylight from the window side
    // the window: a summer morning outside
    const [wx0, wy0, wx1, wy1] = TS.win.map((v, i) => i % 2 ? Y(v) : v * W), ww = wx1 - wx0, wh = wy1 - wy0;
    c.save(); c.beginPath(); c.rect(wx0, wy0, ww, wh); c.clip();
    c.fillStyle = lin(c, 0, wy0, 0, wy1, ['#3f8fe6', '#82bff4', '#cfe6fa']); c.fillRect(wx0, wy0, ww, wh);
    c.save(); c.filter = `blur(${Math.max(2, ww * 0.03)}px)`; for (let i = 0; i < 14; i++) { c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.ellipse(wx0 + ww * (0.1 + rnd() * 0.5), wy0 + wh * (0.2 + rnd() * 0.12), ww * (0.06 + rnd() * 0.08), wh * 0.03, 0, 0, TAU); c.fill(); } c.restore();
    c.globalCompositeOperation = 'lighter'; glow(c, wx0 + ww * 0.95, wy0 + wh * 0.05, ww * 0.6, '#fff4d0', 0.35); c.globalCompositeOperation = 'source-over';
    for (const [col, base, amp] of [['#6a9a5a', 0.66, 0.1], ['#3e7a3a', 0.78, 0.12], ['#2a5a28', 0.9, 0.1]]) { c.fillStyle = col; c.beginPath(); c.moveTo(wx0, wy1); for (let x = 0; x <= 1.0001; x += 0.025) c.lineTo(wx0 + x * ww, wy0 + wh * (base - amp * (0.5 + 0.3 * Math.sin(x * 17 + base * 9) + 0.2 * Math.sin(x * 41 + base * 3)))); c.lineTo(wx1, wy1); c.fill();
      c.fillStyle = 'rgba(220,255,180,0.1)'; for (let i = 0; i < 40; i++) { const x = rnd(); c.beginPath(); c.arc(wx0 + x * ww, wy0 + wh * (base - amp * 0.6) + rnd() * wh * 0.05, ww * 0.012, 0, TAU); c.fill(); } }
    c.restore();
    const fr = ww * 0.06; c.fillStyle = '#f6f3ea'; for (const [x, y, w, h] of [[wx0 - fr, wy0 - fr, ww + fr * 2, fr], [wx0 - fr, wy1, ww + fr * 2, fr * 1.4], [wx0 - fr, wy0, fr, wh], [wx1, wy0, fr, wh], [wx0 + ww / 2 - fr * 0.3, wy0, fr * 0.6, wh], [wx0, wy0 + wh / 2 - fr * 0.3, ww, fr * 0.6]]) c.fillRect(x, y, w, h);
    c.fillStyle = 'rgba(120,110,90,0.35)'; c.fillRect(wx0, wy0, ww, fr * 0.35); c.fillRect(wx0, wy0, fr * 0.3, wh); // the frame's inner shadow
    c.fillStyle = 'rgba(40,60,100,0.25)'; c.fillRect(wx0 - fr, wy1 + fr * 1.4, ww + fr * 2, fr * 0.5);
    for (const sg of [-1, 1]) { const cx0 = sg < 0 ? wx0 - fr * 2.5 : wx1 + fr * 2.5, cw = ww * 0.24, P = cc => { cc.moveTo(cx0 - cw / 2, wy0 - fr * 1.5); cc.lineTo(cx0 + cw / 2, wy0 - fr * 1.5); for (let k = 0; k <= 8; k++) cc.lineTo(cx0 + cw / 2 + Math.sin(k * 1.7) * cw * 0.06 - sg * cw * 0.2 * (k / 8) ** 2, wy0 + (wh + fr * 4) * k / 8); for (let k = 8; k >= 0; k--) cc.lineTo(cx0 - cw / 2 + Math.sin(k * 1.3) * cw * 0.06 - sg * cw * 0.2 * (k / 8) ** 2, wy0 + (wh + fr * 4) * k / 8); cc.closePath(); };
      drop(c, P, 'rgba(30,50,90,0.3)', cw * 0.12, cw * 0.06, cw * 0.04);
      fillP(c, P, '#f8fbff'); within(c, P, cc => { cc.fillStyle = 'rgba(70,130,220,0.3)'; const s = cw * 0.12; for (let x = cx0 - cw; x < cx0 + cw; x += s * 2) cc.fillRect(x, wy0 - fr * 2, s, wh + fr * 6); for (let y = wy0 - fr * 2; y < wy1 + fr * 4; y += s * 2) cc.fillRect(cx0 - cw, y, cw * 2, s);
        for (let k = 0; k < 6; k++) { const x = cx0 - cw / 2 + cw * (k + 0.5) / 6; cc.fillStyle = lin(cc, x - cw * 0.05, 0, x + cw * 0.05, 0, ['rgba(30,50,90,0)', 'rgba(30,50,90,0.2)', 'rgba(255,255,255,0.15)', 'rgba(255,255,255,0)']); cc.fillRect(x - cw * 0.05, wy0 - fr * 2, cw * 0.1, wh + fr * 6); } // folds
        cc.fillStyle = 'rgba(255,240,200,0.25)'; cc.fillRect(cx0 - cw, wy0 - fr * 2, cw * 2, wh + fr * 6); }); // sun through the cotton
      inner(c, P, 'rgba(40,60,110,0.25)', cw * 0.1, 0, 0); }
    c.fillStyle = '#c8a878'; c.fillRect(wx0 - fr * 5, wy0 - fr * 2.2, ww + fr * 10, fr * 0.6); c.fillStyle = 'rgba(255,240,210,0.6)'; c.fillRect(wx0 - fr * 5, wy0 - fr * 2.2, ww + fr * 10, fr * 0.15); // the rod
    // the floor: honey planks in perspective, each a slightly different board, grain along its length
    c.fillStyle = lin(c, 0, yf, 0, g.bot, ['#a06e40', '#c08a52', '#cc9860']); c.fillRect(0, yf, W, g.H - yf);
    const fx = (i, y) => { const u = (y - yf) / (g.bot + g.ch * 0.1 - yf); return lerp(g.cx + i * W * 0.045, g.cx + i * W * 0.11, u); };
    for (let i = -14; i < 14; i++) { const yb = g.bot + g.ch * 0.1, P = cc => { cc.moveTo(fx(i, yf), yf); cc.lineTo(fx(i + 1, yf), yf); cc.lineTo(fx(i + 1, yb), yb); cc.lineTo(fx(i, yb), yb); cc.closePath(); }, tone = rnd();
      fillP(c, P, tone < 0.33 ? 'rgba(120,70,30,0.18)' : tone < 0.66 ? 'rgba(255,220,160,0.1)' : 'rgba(90,50,20,0.1)');
      within(c, P, cc => { for (let k = 0; k < 26; k++) { const v = rnd(), y = lerp(yf, g.bot, v ** 1.3), x0 = fx(i, y), x1 = fx(i + 1, y), x = lerp(x0, x1, 0.1 + rnd() * 0.8), L = g.ch * (0.03 + rnd() * 0.08) * (0.4 + v), dx = (fx(i + 0.5, y + 10) - fx(i + 0.5, y)) / 10;
          cc.strokeStyle = rnd() < 0.6 ? `rgba(90,50,20,${0.15 + rnd() * 0.2})` : `rgba(255,220,170,${0.1 + rnd() * 0.15})`; cc.lineWidth = (0.5 + rnd()) * K; cc.beginPath(); cc.moveTo(x, y); cc.lineTo(x + dx * L, y + L); cc.stroke(); }
        for (let k = 0; k < 3; k++) { const y = lerp(yf, g.bot, rnd() ** 1.2); cc.strokeStyle = 'rgba(60,32,12,0.45)'; cc.lineWidth = K; cc.beginPath(); cc.moveTo(fx(i, y), y); cc.lineTo(fx(i + 1, y), y); cc.stroke(); } }); // butt joints
      c.strokeStyle = 'rgba(60,32,12,0.5)'; c.lineWidth = K; c.beginPath(); c.moveTo(fx(i, yf), yf); c.lineTo(fx(i, yb), yb); c.stroke(); }
    c.fillStyle = lin(c, 0, yf, 0, yf + g.ch * 0.05, ['rgba(60,40,30,0.4)', 'rgba(60,40,30,0)']); c.fillRect(0, yf, W, g.ch * 0.05); // occlusion where the wall meets the floor
    c.fillStyle = '#f6f2e8'; c.fillRect(0, yf - g.ch * 0.03, W, g.ch * 0.03); c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(0, yf - g.ch * 0.03, W, g.ch * 0.004); c.fillStyle = 'rgba(80,70,60,0.3)'; c.fillRect(0, yf - g.ch * 0.004, W, g.ch * 0.004); // baseboard
    c.fillStyle = lin(c, 0, yf - g.ch * 0.08, 0, yf - g.ch * 0.03, ['rgba(30,50,90,0)', 'rgba(30,50,90,0.18)']); c.fillRect(0, yf - g.ch * 0.08, W, g.ch * 0.05); // the wall darkens toward the floor
    // sunlight: a soft beam through the room and the window's four panes lying warm on the floorboards
    const S = tsSun(g);
    c.save(); c.globalCompositeOperation = 'lighter'; c.filter = `blur(${Math.max(8, g.ch * 0.03)}px)`;
    c.fillStyle = 'rgba(255,236,190,0.07)'; c.beginPath(); c.moveTo(wx0, wy0); c.lineTo(wx1, wy0); c.lineTo(S[2][0], S[2][1]); c.lineTo(S[3][0], S[3][1]); c.closePath(); c.fill(); c.restore();
    c.save(); c.globalCompositeOperation = 'lighter'; c.filter = `blur(${Math.max(2, g.ch * 0.006)}px)`;
    for (const [u0, u1] of [[0, 0.47], [0.53, 1]]) for (const [v0, v1] of [[0, 0.47], [0.53, 1]]) { const q = [tsQuad(S, u0, v0), tsQuad(S, u1, v0), tsQuad(S, u1, v1), tsQuad(S, u0, v1)];
      c.fillStyle = 'rgba(255,226,170,0.32)'; c.beginPath(); c.moveTo(...q[0]); for (const p of q.slice(1)) c.lineTo(...p); c.closePath(); c.fill(); }
    c.restore();
    c.save(); c.globalCompositeOperation = 'lighter'; c.filter = `blur(${Math.max(6, g.ch * 0.02)}px)`; c.fillStyle = 'rgba(255,250,235,0.12)'; c.fillRect(wx0, yf + g.ch * 0.01, ww, g.bot - yf); c.restore(); // the window's sheen on the varnish
    const shadow = (x, y, rx, ry, a = 0.35) => { c.save(); c.filter = `blur(${Math.max(2, ry * 0.6)}px)`; c.fillStyle = `rgba(50,28,12,${a})`; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); c.restore(); };
    // nightstand and lamp (off by day)
    const lx = W * TS.lamp[0], ly = Y(TS.lamp[1]);
    { const nx = lx, nw = g.ch * 0.2, nt = Y(0.6), nb = yf + g.ch * 0.04; shadow(nx + nw * 0.08, nb, nw * 0.6, g.ch * 0.012, 0.4);
      fillP(c, cc => cc.rect(nx - nw / 2, nt, nw, nb - nt), lin(c, nx - nw / 2, 0, nx + nw / 2, 0, ['#d89a5e', '#b07440', '#6a4022']));
      c.fillStyle = '#e8aa6a'; c.fillRect(nx - nw * 0.55, nt - g.ch * 0.012, nw * 1.1, g.ch * 0.014); c.fillStyle = 'rgba(255,240,210,0.7)'; c.fillRect(nx - nw * 0.55, nt - g.ch * 0.012, nw * 1.1, g.ch * 0.003);
      c.strokeStyle = 'rgba(70,36,14,0.5)'; c.lineWidth = K; c.strokeRect(nx - nw * 0.4, nt + g.ch * 0.03, nw * 0.8, g.ch * 0.05); c.fillStyle = '#e8d8a0'; c.beginPath(); c.arc(nx, nt + g.ch * 0.055, 2.5 * K, 0, TAU); c.fill();
      c.fillStyle = lin(c, nx - g.ch * 0.006, 0, nx + g.ch * 0.006, 0, ['#f0e0b0', '#a08048']); c.fillRect(nx - g.ch * 0.006, ly, g.ch * 0.012, nt - ly); c.fillStyle = '#b07a40'; c.beginPath(); c.ellipse(nx, nt - g.ch * 0.004, g.ch * 0.03, g.ch * 0.008, 0, 0, TAU); c.fill();
      const sh = cc => { cc.moveTo(nx - g.ch * 0.035, ly - g.ch * 0.08); cc.lineTo(nx + g.ch * 0.035, ly - g.ch * 0.08); cc.lineTo(nx + g.ch * 0.06, ly); cc.lineTo(nx - g.ch * 0.06, ly); cc.closePath(); };
      drop(c, sh, 'rgba(40,60,100,0.25)', g.ch * 0.02, g.ch * 0.03, g.ch * 0.01); fillP(c, sh, lin(c, nx - g.ch * 0.06, 0, nx + g.ch * 0.06, 0, ['#fffaf0', '#f0e6cc', '#c8b890'])); }
    // the bed corner under a plaid quilt
    { const bx = W * 0.86, bt = Y(0.58), P = cc => { cc.moveTo(bx, bt); cc.lineTo(W + 10, bt - g.ch * 0.02); cc.lineTo(W + 10, g.bot + 4); cc.lineTo(bx + g.ch * 0.02, g.bot + 4); cc.quadraticCurveTo(bx - g.ch * 0.03, Y(0.8), bx, bt); cc.closePath(); };
      drop(c, P, 'rgba(50,30,20,0.4)', g.ch * 0.03, -g.ch * 0.015, g.ch * 0.01);
      fillP(c, P, '#4a7ad0'); within(c, P, cc => { const s = g.ch * 0.05; for (let x = bx - s * 2; x < W + s; x += s * 2) { cc.fillStyle = 'rgba(220,60,50,0.5)'; cc.fillRect(x, bt - s, s, g.ch); } for (let y = bt; y < g.bot; y += s * 2) { cc.fillStyle = 'rgba(255,220,120,0.4)'; cc.fillRect(bx - s, y, W, s); }
        for (let k = 0; k < 5; k++) { const x = bx + (W - bx) * (k + 0.3) / 5; cc.fillStyle = lin(cc, x - s, 0, x + s, 0, ['rgba(20,20,60,0)', 'rgba(20,20,60,0.25)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0)']); cc.fillRect(x - s, bt - s, s * 2, g.ch); } // the quilt's soft folds
        cc.fillStyle = lin(cc, bx, 0, W, 0, ['rgba(255,240,210,0.2)', 'rgba(10,20,60,0.25)']); cc.fillRect(bx - s, bt - s, W, g.ch); });
      inner(c, P, 'rgba(255,240,210,0.6)', g.ch * 0.01, g.ch * 0.005, g.ch * 0.005);
      fillP(c, cc => cc.ellipse(W * 0.95, bt - g.ch * 0.02, g.ch * 0.1, g.ch * 0.035, -0.05, 0, TAU), lin(c, 0, bt - g.ch * 0.05, 0, bt, ['#ffffff', '#d8d4cc'])); }
    // the toy chest, a cowboy hat on its lid and a tin sheriff star leaning against it
    const tx = W * 0.27, tw = g.ch * 0.34, tt = Y(0.74), tb = Y(0.92);
    { const P = cc => cc.rect(tx - tw / 2, tt, tw, tb - tt); shadow(tx + tw * 0.05, tb, tw * 0.58, g.ch * 0.014, 0.45);
      fillP(c, P, lin(c, tx - tw / 2, 0, tx + tw / 2, 0, ['#e8b878', '#c08848', '#7a4e24'])); within(c, P, cc => { cc.strokeStyle = 'rgba(90,50,20,0.45)'; cc.lineWidth = K; for (let y = tt; y < tb; y += (tb - tt) / 5) { cc.beginPath(); cc.moveTo(tx - tw, y); cc.lineTo(tx + tw, y); cc.stroke(); }
          for (let i = 0; i < 60; i++) { const y = tt + rnd() * (tb - tt), x = tx - tw / 2 + rnd() * tw; cc.strokeStyle = `rgba(110,60,25,${0.1 + rnd() * 0.15})`; cc.beginPath(); cc.moveTo(x, y); cc.lineTo(x + tw * (0.05 + rnd() * 0.15), y + (rnd() - 0.5) * 2); cc.stroke(); } });
      c.fillStyle = '#c8925a'; c.fillRect(tx - tw * 0.53, tt - g.ch * 0.03, tw * 1.06, g.ch * 0.035); c.fillStyle = 'rgba(255,236,200,0.6)'; c.fillRect(tx - tw * 0.53, tt - g.ch * 0.03, tw * 1.06, g.ch * 0.006);
      for (const [dx, col] of [[-0.25, '#f0c840'], [0, '#e85050'], [0.25, '#4a90e8']]) { const sx = tx + dx * tw, sy = (tt + tb) / 2, r = g.ch * 0.025; c.fillStyle = col; c.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; c.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); } c.fill(); }
      // the hat: wide brim, a pinched crown, a dark band, sun on its left
      const hx = tx - tw * 0.05, hy = tt - g.ch * 0.03, br = tw * 0.36;
      shadow(hx + br * 0.08, hy + g.ch * 0.006, br * 0.95, g.ch * 0.012, 0.5);
      fillP(c, cc => { cc.ellipse(hx, hy - g.ch * 0.006, br, g.ch * 0.022, 0, 0, TAU); }, lin(c, hx - br, 0, hx + br, 0, ['#b88250', '#8a5a2c', '#4a2c12']));
      const crown = cc => { cc.moveTo(hx - br * 0.48, hy - g.ch * 0.01); cc.bezierCurveTo(hx - br * 0.55, hy - g.ch * 0.08, hx - br * 0.3, hy - g.ch * 0.1, hx - br * 0.12, hy - g.ch * 0.085); cc.quadraticCurveTo(hx, hy - g.ch * 0.07, hx + br * 0.12, hy - g.ch * 0.085); cc.bezierCurveTo(hx + br * 0.3, hy - g.ch * 0.1, hx + br * 0.55, hy - g.ch * 0.08, hx + br * 0.48, hy - g.ch * 0.01); cc.closePath(); };
      fillP(c, crown, lin(c, hx - br * 0.5, 0, hx + br * 0.5, 0, ['#c48c58', '#9a6434', '#5a3416'])); inner(c, crown, 'rgba(40,20,8,0.4)', br * 0.1, -br * 0.04, br * 0.02);
      c.fillStyle = '#3a2210'; c.beginPath(); c.moveTo(hx - br * 0.49, hy - g.ch * 0.022); c.quadraticCurveTo(hx, hy - g.ch * 0.012, hx + br * 0.49, hy - g.ch * 0.022); c.lineTo(hx + br * 0.48, hy - g.ch * 0.01); c.quadraticCurveTo(hx, hy, hx - br * 0.48, hy - g.ch * 0.01); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(255,230,190,0.5)'; c.lineWidth = 1.2 * K; c.beginPath(); c.ellipse(hx, hy - g.ch * 0.006, br, g.ch * 0.022, 0, Math.PI * 0.95, Math.PI * 1.6); c.stroke();
      // the sheriff star: six points with ball tips, pressed tin catching the light
      const bx = tx - tw * 0.32, by = tb - g.ch * 0.03, r = g.ch * 0.032, star = cc => { for (let k = 0; k < 12; k++) { const a = -Math.PI / 2 + k * Math.PI / 6, rr = k % 2 ? r * 0.55 : r; cc.lineTo(bx + Math.cos(a) * rr, by + Math.sin(a) * rr); } cc.closePath(); };
      drop(c, star, 'rgba(40,20,8,0.5)', r * 0.2, r * 0.1, r * 0.12); fillP(c, star, lin(c, bx - r, by - r, bx + r, by + r, ['#fff2b0', '#d8b040', '#8a6418']));
      for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + k * Math.PI / 3; fillP(c, cc => cc.arc(bx + Math.cos(a) * r * 1.05, by + Math.sin(a) * r * 1.05, r * 0.14, 0, TAU), rad(c, bx + Math.cos(a) * r - r * 0.04, by + Math.sin(a) * r - r * 0.04, 0, r * 0.16, ['#fff6c8', '#b08828'])); }
      c.strokeStyle = 'rgba(120,80,20,0.6)'; c.lineWidth = K; c.beginPath(); c.arc(bx, by, r * 0.38, 0, TAU); c.stroke(); }
    // alphabet blocks
    { const s = g.ch * 0.07, bx = W * 0.05, by = Y(0.95); const block = (x, y, col, L, rot) => { c.save(); c.translate(x, y); c.rotate(rot); fillP(c, cc => cc.rect(-s / 2, -s, s, s), lin(c, -s / 2, -s, s / 2, 0, ['#fffaee', '#e0d0b0'])); c.fillStyle = col; c.fillRect(-s * 0.38, -s * 0.88, s * 0.76, s * 0.76);
        c.fillStyle = '#fffaf0'; c.font = `700 ${s * 0.6}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(L, 0, -s * 0.48); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(-s / 2, -s, s, s * 0.05); c.fillStyle = 'rgba(60,40,20,0.25)'; c.fillRect(s * 0.42, -s, s * 0.08, s); c.restore(); };
      shadow(bx + s * 0.5, by, s * 1.3, s * 0.12, 0.4);
      block(bx, by, '#e04a4a', 'A', 0); block(bx + s * 1.05, by, '#3a7ae0', 'B', 0.02); block(bx + s * 0.5, by - s, '#3ab060', 'C', -0.06); }
    // green army men and their bucket, deployed in front of the chest
    { const s = g.ch * 0.075, by = Y(0.975);
      const bkx = W * 0.16, bkw = s * 0.9; shadow(bkx, by, bkw * 0.7, s * 0.1, 0.4);
      fillP(c, cc => { cc.moveTo(bkx - bkw * 0.5, by - s * 1.3); cc.lineTo(bkx + bkw * 0.5, by - s * 1.3); cc.lineTo(bkx + bkw * 0.4, by); cc.lineTo(bkx - bkw * 0.4, by); cc.closePath(); }, lin(c, bkx - bkw / 2, 0, bkx + bkw / 2, 0, ['#8ac85a', '#4a9a2a', '#2a5a18']));
      fillP(c, cc => cc.ellipse(bkx, by - s * 1.3, bkw * 0.5, s * 0.12, 0, 0, TAU), '#1e4a10'); c.strokeStyle = '#3a7a22'; c.lineWidth = 1.2 * K; c.beginPath(); c.ellipse(bkx, by - s * 1.3, bkw * 0.5, s * 0.12, 0, 0, TAU); c.stroke(); c.beginPath(); c.arc(bkx, by - s * 1.3, bkw * 0.5, Math.PI, 0); c.stroke();
      const man = (x, sc, aim) => { const h = s * sc, cl = lin(c, x - h * 0.25, 0, x + h * 0.25, 0, ['#a6dc74', '#56a632', '#2a6018']); shadow(x, by, h * 0.36, h * 0.06, 0.45);
        c.fillStyle = cl; c.beginPath(); c.ellipse(x, by - h * 0.03, h * 0.26, h * 0.06, 0, 0, TAU); c.fill(); // the moulded base
        c.beginPath(); c.moveTo(x - h * 0.2, by - h * 0.05); c.lineTo(x - h * 0.1, by - h * 0.5); c.lineTo(x + h * 0.1, by - h * 0.5); c.lineTo(x + h * 0.22, by - h * 0.05); c.lineTo(x + h * 0.08, by - h * 0.05); c.lineTo(x, by - h * 0.3); c.lineTo(x - h * 0.06, by - h * 0.05); c.closePath(); c.fill(); // legs astride
        c.beginPath(); c.moveTo(x - h * 0.13, by - h * 0.47); c.quadraticCurveTo(x - h * 0.17, by - h * 0.66, x - h * 0.14, by - h * 0.8); c.lineTo(x + h * 0.14, by - h * 0.8); c.quadraticCurveTo(x + h * 0.17, by - h * 0.66, x + h * 0.13, by - h * 0.47); c.closePath(); c.fill(); // torso with webbing
        c.beginPath(); c.arc(x, by - h * 0.88, h * 0.1, 0, TAU); c.fill(); c.beginPath(); c.ellipse(x, by - h * 0.93, h * 0.15, h * 0.075, 0, Math.PI, 0); c.fill(); c.fillRect(x - h * 0.16, by - h * 0.935, h * 0.32, h * 0.025); // head and helmet with its rim
        c.strokeStyle = cl; c.lineCap = 'round'; c.lineWidth = h * 0.08; c.beginPath(); if (aim) { c.moveTo(x - h * 0.12, by - h * 0.74); c.lineTo(x + h * 0.2, by - h * 0.78); } else { c.moveTo(x + h * 0.12, by - h * 0.75); c.lineTo(x + h * 0.16, by - h * 0.5); } c.stroke(); // arms
        c.lineWidth = h * 0.045; c.beginPath(); if (aim) { c.moveTo(x - h * 0.05, by - h * 0.76); c.lineTo(x + h * 0.48, by - h * 0.82); } else { c.moveTo(x + h * 0.12, by - h * 0.42); c.lineTo(x + h * 0.2, by - h * 1.08); } c.stroke(); c.lineCap = 'butt'; // the rifle
        c.strokeStyle = 'rgba(230,255,190,0.65)'; c.lineWidth = 1.2 * K; c.beginPath(); c.moveTo(x - h * 0.14, by - h * 0.79); c.quadraticCurveTo(x - h * 0.17, by - h * 0.66, x - h * 0.13, by - h * 0.48); c.stroke(); c.beginPath(); c.arc(x, by - h * 0.93, h * 0.14, Math.PI * 1.05, Math.PI * 1.5); c.stroke(); }; // the sunlit edge
      man(W * 0.2, 1, true); man(W * 0.235, 0.95, false); man(W * 0.27, 1.02, true); man(W * 0.305, 0.9, false); }
    // the ball: yellow, a red star, a blue stripe round its middle
    { const x = W * 0.4, y = Y(0.9), r = g.ch * 0.048; shadow(x + r * 0.3, y + r * 0.92, r * 1.1, r * 0.18, 0.45);
      c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip(); c.fillStyle = '#ffd21e'; c.fillRect(x - r, y - r, r * 2, r * 2);
      c.fillStyle = '#2a6ad8'; c.beginPath(); c.ellipse(x, y + r * 0.1, r * 1.1, r * 0.3, -0.12, 0, TAU); c.fill(); c.fillStyle = '#ffd21e'; c.beginPath(); c.ellipse(x, y + r * 0.02, r * 1.1, r * 0.17, -0.12, 0, TAU); c.fill(); // the stripe as a band
      { const sx = x - r * 0.2, sy = y - r * 0.42, sr = r * 0.32; c.fillStyle = '#e02a2a'; c.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? sr * 0.42 : sr; c.lineTo(sx + Math.cos(a) * rr * 1.1, sy + Math.sin(a) * rr * 0.85); } c.fill(); }
      c.fillStyle = rad(c, x - r * 0.4, y - r * 0.45, r * 0.1, r * 1.2, ['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)', [0.75, 'rgba(60,30,0,0.15)'], 'rgba(60,30,0,0.5)']); c.fillRect(x - r, y - r, r * 2, r * 2);
      c.restore(); glow(c, x - r * 0.42, y - r * 0.48, r * 0.22, '#ffffff', 0.85); }
    // a red drawing toy leaning on the wall, a heart sketched on its grey screen, two white knobs
    { const ex = W * 0.665, eb = yf + g.ch * 0.02, ew = g.ch * 0.18, eh = ew * 0.78; c.save(); c.translate(ex, eb); c.transform(1, 0, -0.08, 1, 0, 0);
      shadow(ew * 0.05, 0, ew * 0.55, g.ch * 0.01, 0.45);
      const fr2 = cc => { cc.roundRect(-ew / 2, -eh, ew, eh, ew * 0.07); }; drop(c, fr2, 'rgba(40,20,20,0.4)', ew * 0.06, ew * 0.04, 0);
      fillP(c, fr2, lin(c, -ew / 2, -eh, ew / 2, 0, ['#ff5a4a', '#d81e1e', '#8a0e0e'])); inner(c, fr2, 'rgba(255,200,190,0.6)', ew * 0.02, ew * 0.01, ew * 0.01);
      const sx0 = -ew * 0.4, sy0 = -eh * 0.88, sw = ew * 0.8, shh = eh * 0.62; c.fillStyle = lin(c, 0, sy0, 0, sy0 + shh, ['#d4d4cc', '#b8b8b0']); c.fillRect(sx0, sy0, sw, shh); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(sx0, sy0, sw, shh * 0.06);
      c.strokeStyle = '#55554e'; c.lineWidth = 1.1 * K; c.beginPath(); const hx = 0, hy = sy0 + shh * 0.52, hs = shh * 0.32; c.moveTo(sx0 + sw * 0.08, sy0 + shh * 0.85); c.lineTo(hx - hs * 1.4, sy0 + shh * 0.85); c.lineTo(hx - hs * 1.4, hy); // a single unbroken line, as the toy draws
      for (let k = 0; k <= 40; k++) { const a = k / 40 * TAU, X = 16 * Math.sin(a) ** 3, Yh = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); c.lineTo(hx + X / 16 * hs, hy - Yh / 16 * hs); } c.lineTo(hx + hs * 1.4, hy); c.lineTo(hx + hs * 1.4, sy0 + shh * 0.85); c.lineTo(sx0 + sw * 0.92, sy0 + shh * 0.85); c.stroke();
      for (const kx of [-0.36, 0.36]) { fillP(c, cc => cc.arc(kx * ew, -eh * 0.13, ew * 0.06, 0, TAU), rad(c, kx * ew - ew * 0.02, -eh * 0.15, 0, ew * 0.07, ['#ffffff', '#e8e4dc', '#9a968c'])); }
      c.restore(); }
    // a metal spring toy mid-step: coils arching from one stair to the next
    { const x0 = W * 0.575, x1 = W * 0.655, by = Y(0.965), hA = g.ch * 0.07, n = 46, rr = g.ch * 0.026; shadow((x0 + x1) / 2, by + g.ch * 0.004, (x1 - x0) * 0.62, g.ch * 0.012, 0.35);
      for (let i = 0; i < n; i++) { const u = i / (n - 1), x = lerp(x0, x1, u), y = by - rr * 0.35 - Math.sin(u * Math.PI) * hA * (u < 0.12 || u > 0.88 ? 0.2 : 1), a = Math.atan2(Math.cos(u * Math.PI) * hA * Math.PI, x1 - x0);
        const stack = u < 0.12 || u > 0.88; c.save(); c.translate(x, stack ? by - (u < 0.5 ? u : 1 - u) / 0.12 * rr * 0.6 - rr * 0.3 : y); c.rotate(stack ? 0 : -a); c.lineWidth = 1.4 * K;
        c.strokeStyle = lin(c, -rr, 0, rr, 0, ['#f4f6fa', '#a8aeb8', '#5a6070']); c.beginPath(); c.ellipse(0, 0, stack ? rr : rr * 0.32, stack ? rr * 0.3 : rr, 0, 0, TAU); c.stroke(); c.restore(); } }
    // a red-and-white toy rocket standing on its fins
    { const rx = W * 0.775, rb = Y(0.88), H = g.ch * 0.23, w = H * 0.2; shadow(rx + w * 0.4, rb + g.ch * 0.004, w * 1.3, g.ch * 0.012, 0.45);
      const body = cc => { cc.moveTo(rx - w / 2, rb - H * 0.12); cc.lineTo(rx - w / 2, rb - H * 0.62); cc.quadraticCurveTo(rx - w * 0.5, rb - H * 0.9, rx, rb - H); cc.quadraticCurveTo(rx + w * 0.5, rb - H * 0.9, rx + w / 2, rb - H * 0.62); cc.lineTo(rx + w / 2, rb - H * 0.12); cc.closePath(); };
      const fin = sg => cc => { cc.moveTo(rx + sg * w * 0.45, rb - H * 0.38); cc.quadraticCurveTo(rx + sg * w * 1.25, rb - H * 0.2, rx + sg * w * 1.15, rb); cc.lineTo(rx + sg * w * 0.45, rb - H * 0.1); cc.closePath(); };
      for (const sg of [-1, 1]) fillP(c, fin(sg), lin(c, rx - w * 1.2, 0, rx + w * 1.2, 0, ['#ff6a5a', '#d82020', '#7a0a0a']));
      fillP(c, body, lin(c, rx - w / 2, 0, rx + w / 2, 0, ['#ffffff', '#f0f0f4', [0.7, '#c4c8d2'], '#7a808e']));
      within(c, body, cc => { cc.fillStyle = lin(cc, rx - w / 2, 0, rx + w / 2, 0, ['#ff5a4a', '#e02020', '#8a0a0a']); cc.fillRect(rx - w, rb - H, w * 2, H * 0.22); for (const v of [0.3, 0.46]) cc.fillRect(rx - w, rb - H * v, w * 2, H * 0.035); });
      fillP(c, cc => cc.rect(rx - w * 0.3, rb - H * 0.12, w * 0.6, H * 0.08), lin(c, rx - w * 0.3, 0, rx + w * 0.3, 0, ['#c8ccd4', '#6a707e'])); // the nozzle
      const py = rb - H * 0.6, pr = w * 0.26; fillP(c, cc => cc.arc(rx, py, pr * 1.25, 0, TAU), lin(c, rx - pr, py - pr, rx + pr, py + pr, ['#f0f2f6', '#8a909c'])); fillP(c, cc => cc.arc(rx, py, pr, 0, TAU), rad(c, rx - pr * 0.3, py - pr * 0.3, 0, pr, ['#bfe6ff', '#3a8ad8', '#0e3a78'])); glow(c, rx - pr * 0.35, py - pr * 0.35, pr * 0.35, '#ffffff', 0.9);
      fillP(c, cc => cc.rect(rx - w * 0.06, rb - H * 0.36, w * 0.12, H * 0.28), lin(c, 0, rb - H * 0.36, 0, rb, ['#e02020', '#8a0a0a'])); // the front fin, edge-on
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.2 * K; c.beginPath(); c.moveTo(rx - w * 0.34, rb - H * 0.14); c.lineTo(rx - w * 0.34, rb - H * 0.66); c.stroke(); } // the specular down the left
    // the tablet, face up on the floor
    { const x = W * TS.tab[0], y = Y(TS.tab[1]), w = g.ch * 0.2, h = w * 0.3; shadow(x + w * 0.04, y + h * 0.3, w * 0.58, h * 0.25, 0.45); c.save(); c.translate(x, y); c.rotate(-0.08);
      c.fillStyle = '#1a1c22'; c.beginPath(); c.moveTo(-w * 0.45, -h * 0.4); c.lineTo(w * 0.42, -h * 0.4); c.lineTo(w * 0.52, h * 0.4); c.lineTo(-w * 0.55, h * 0.4); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(200,210,230,0.6)'; c.lineWidth = K; c.beginPath(); c.moveTo(-w * 0.45, -h * 0.4); c.lineTo(w * 0.42, -h * 0.4); c.stroke(); c.restore(); }
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.2, 0, g.bot, ['rgba(40,22,10,0)', 'rgba(40,22,10,0.55)']); c.fillRect(0, g.bot - g.ch * 0.2, W, g.ch * 0.2 + 2); // a soft shade along the bottom so the title card reads
  }
  def('kidRoom', (A, o) => {
    const art = Art(A); let t = 0, next = o.first ?? 4.5, fl = null, warm = 0, mapTag = '', lm = null, lastF = '';
    const logoEl = typeof document !== 'undefined' && document.querySelector('.logo');
    const dust = Array.from({ length: 40 }, () => ({ u: Math.random(), v: Math.random(), ph: Math.random() * TAU, s: 0.6 + Math.random() * 1.2 }));
    const glowL = letterGlow('fx-flashlight', { halo: '#ffc870', fill: '#fff8e8', blur: 14, width: 40 });
    if (import.meta.env?.DEV) { window.__flash = () => { next = 0; }; window.__flashS = () => fl; }
    return {
      update(dt) {
        t += dt; warm = Math.max(0, warm - dt * 0.6); const g = G(A);
        glowL?.set(warm * this.fa * 0.8, Math.max(0, warm * 1.3 - 0.4) * this.fa);
        if (logoEl) { const fs = `drop-shadow(0 1px 2px rgba(24,30,60,${(0.5 * this.fa * (1 - 0.6 * warm)).toFixed(2)})) drop-shadow(0 0 9px rgba(255,246,220,0.35))`; if (fs !== lastF) logoEl.style.filter = (lastF = fs); }
        for (const d of dust) { d.v += dt * 0.012 * d.s; d.u += Math.sin(t * 0.4 + d.ph) * dt * 0.006; if (d.v > 1) { d.v = 0; d.u = Math.random(); } }
        if (!fl && !this.ending && (next = Math.max(0, next - dt)) <= 0 && this.fa > 0.95) { next = R(9, 12); fl = { age: 0, lit: false }; }
        if (fl) { fl.age += dt; if (fl.age > 1.3 && fl.age < 2.9) warm = Math.max(warm, 1); if (!fl.lit && fl.age > 1.3) { fl.lit = true; const m = logoMap(); if (m) A.gpu?.emit('glow', { x: m.cx, y: m.cy, life: 0.5, size: m.h * 1.2, color: '#ffd890', intensity: 0.8 }); }
          if (fl.age > 3.6) fl = null; }
        void g;
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, tag = `${g.top | 0}`, Y = v => g.top + v * g.ch;
        c.globalAlpha = f;
        c.drawImage(art('room', g.W, g.H, cc => paintKidRoom(cc, g), tag), 0, 0, g.W, g.H);
        c.globalCompositeOperation = 'lighter';
        // dust drifting down the sunbeam, glinting as it turns
        { const [wx0, wy0, wx1] = TS.win.map((v, i) => i % 2 ? Y(v) : v * g.W), Sq = tsSun(g), B = [[wx0, wy0], [wx1, wy0], Sq[2], Sq[3]];
          for (const d of dust) { const [x, y] = tsQuad(B, d.u, d.v), tw = 0.5 + 0.5 * Math.sin(t * 2 * d.s + d.ph), a = tw * Math.sin(d.v * Math.PI) * 0.7 * f; if (a < 0.03) continue; c.fillStyle = `rgba(255,240,205,${a})`; c.beginPath(); c.arc(x, y, d.s * K, 0, TAU); c.fill(); } }
        // the tablet: its screen breathes cold blue
        { const x = g.W * TS.tab[0], y = Y(TS.tab[1]), w = g.ch * 0.2, h = w * 0.3, p = 0.75 + 0.25 * Math.sin(t * 1.6);
          c.save(); c.translate(x, y); c.rotate(-0.08); c.fillStyle = `rgba(90,200,255,${0.85 * p * f})`; c.beginPath(); c.moveTo(-w * 0.41, -h * 0.32); c.lineTo(w * 0.38, -h * 0.32); c.lineTo(w * 0.46, h * 0.32); c.lineTo(-w * 0.48, h * 0.32); c.closePath(); c.fill();
          for (let i = 0; i < 4; i++) { c.fillStyle = `rgba(220,250,255,${0.5 * p * f})`; c.fillRect(-w * 0.3 + i * w * 0.16, -h * 0.15 + ((t * 0.3 + i * 0.3) % 1) * h * 0.2, w * 0.1, h * 0.12); } c.restore();
          glow(c, x, y, w * 0.7, '#5ac8ff', 0.18 * p * f); }
        c.globalCompositeOperation = 'source-over';
        // bright scene: a soft daylight glow behind the monogram instead of a dark veil
        if (mapTag !== tag + g.W) { lm = logoMap(); mapTag = tag + g.W; }
        if (lm) { const gc = mixV([255, 246, 222], [255, 220, 160], Math.min(1, warm)); c.save(); c.globalCompositeOperation = 'screen'; c.translate(lm.cx, lm.cy); c.scale(1.35, 1); const gr = lm.h * 0.9;
          c.fillStyle = rad(c, 0, 0, 0, gr, [rgbS(gc, 0.24 * f), [0.45, rgbS(gc, 0.12 * f)], rgbS(gc, 0)]); c.fillRect(-gr, -gr, gr * 2, gr * 2); c.restore(); }
        // the flashlight
        if (fl) { const m = logoMap(); if (m) { const a = fl.age, dark = sm(0, 0.3, a) * (1 - sm(3.1, 3.5, a)), on = a > 0.45 && a < 3.0 && !(a > 0.55 && a < 0.62);
          c.fillStyle = `rgba(20,26,50,${0.22 * dark * f})`; c.fillRect(0, 0, g.W, g.H);
          if (on) { const k = sm(0.5, 1.3, a), path = [[0.18, 0.25], [0.32, 0.12], [0.46, 0.34]], i = Math.min(1, Math.floor(k * 2)), u = k * 2 - i, p0 = path[i], p1 = i < 1 ? path[i + 1] : path[2];
            let sx = lerp(p0[0] * g.W, p1[0] * g.W, sm(0, 1, u)), sy = lerp(Y(p0[1]), Y(p1[1]), sm(0, 1, u)); const hold = sm(1.0, 1.35, a); sx = lerp(sx, m.cx, hold); sy = lerp(sy, m.cy, hold);
            const R0 = m.h * 0.62, ox = g.W * 0.06, oy = g.bot + g.ch * 0.05;
            c.globalCompositeOperation = 'lighter';
            c.fillStyle = lin(c, ox, oy, sx, sy, [`rgba(255,220,150,${0.22 * f})`, `rgba(255,220,150,${0.06 * f})`]); const ang = Math.atan2(sy - oy, sx - ox), nx = -Math.sin(ang), ny = Math.cos(ang);
            c.beginPath(); c.moveTo(ox + nx * 6 * K, oy + ny * 6 * K); c.lineTo(sx + nx * R0 * 0.8, sy + ny * R0 * 0.8); c.lineTo(sx - nx * R0 * 0.8, sy - ny * R0 * 0.8); c.lineTo(ox - nx * 6 * K, oy - ny * 6 * K); c.closePath(); c.fill();
            c.save(); c.translate(sx, sy); c.scale(1.15, 1); c.fillStyle = rad(c, 0, 0, 0, R0, [`rgba(255,236,190,${0.5 * f})`, [0.75, `rgba(255,226,170,${0.4 * f})`], [0.9, `rgba(255,210,150,${0.15 * f})`], 'rgba(255,200,140,0)']); c.beginPath(); c.arc(0, 0, R0, 0, TAU); c.fill();
            c.strokeStyle = `rgba(255,240,210,${0.25 * f})`; c.lineWidth = 2 * K; c.beginPath(); c.arc(0, 0, R0 * 0.88, 0, TAU); c.stroke(); c.restore();
            c.globalCompositeOperation = 'source-over'; } } }
        c.globalAlpha = 1;
      },
      dispose() { glowL?.remove(); if (logoEl) logoEl.style.filter = ''; },
    };
  });

  /* =================================================================
     25  Kung Fu Panda 4 — the Valley of Peace at nine in the morning, the Peach Tree of Heavenly Wisdom, the Jade Palace on its peak
     ================================================================= */
  /* Painted once: a clear morning sky (the sun up on the left, a few high cirrus), limestone karst peaks receding in blue aerial
     haze with green on their crowns and striated flanks, white mist lying in the valleys, the Jade Palace on the tallest peak at the
     right (jade roofs with gold ridges, red walls, white stone terrace, the long stair zigzagging down); on the left a grassy cliff
     edge with the gnarled peach tree, its blossom in shaded clusters lit from the sun side, a few peaches.
     Per frame: mist drifts, a few birds glide far off, the sun breathes, a soft daylight glow behind the logo (no dark veil).
     The logo gimmick: "Skadoosh" — golden chi gathers to a point in the monogram, a beat, then a golden flash and a double
     shockwave ring rolls out across the valley; the letters burn gold and the peach tree sheds a handful of petals as it passes. */
  const KF = { sun: [0.3, 0.15], pal: [0.8, 0.355] }; // sun; the palace terrace centre (× W, × ch)
  const KF_L = [-0.62, -0.78]; // the light comes from the upper left
  function kfTower(cc, x, base, w, h, rnd) { // one Guilin-style karst tower: steep bulging flanks, a rounded crown, a slight lean
    const lean = (rnd() - 0.5) * w * 0.25, b1 = 1 + (rnd() - 0.5) * 0.3, b2 = 1 + (rnd() - 0.5) * 0.3;
    cc.moveTo(x - w * 0.62, base);
    cc.bezierCurveTo(x - w * 0.45 * b1, base - h * 0.35, x - w * 0.62 * b1 + lean, base - h * 0.7, x - w * 0.32 + lean, base - h * 0.95);
    cc.quadraticCurveTo(x + lean, base - h * 1.06, x + w * 0.3 + lean, base - h * 0.93);
    cc.bezierCurveTo(x + w * 0.58 * b2 + lean, base - h * 0.7, x + w * 0.45 * b2, base - h * 0.35, x + w * 0.62, base);
    cc.closePath();
  }
  function paintKfpPlate(c, g) { // sky and every distant tower in one plate; it is drawn blurred, out of focus behind the sharp palace, cliff and tree
    const W = g.W, Y = v => g.top + v * g.ch, rnd = rng(2024), sx = W * KF.sun[0], sy = Y(KF.sun[1]), K = g.K;
    c.fillStyle = lin(c, 0, g.top, 0, Y(0.8), ['#3a7cce', [0.4, '#7eb2e2'], [0.75, '#c4dcec'], '#e8efec']); c.fillRect(0, 0, W, g.H);
    c.globalCompositeOperation = 'lighter'; glow(c, sx, sy, g.ch * 0.75, '#fff0d0', 0.22); glow(c, sx, sy, g.ch * 0.14, '#fffbe8', 0.55); glow(c, sx, sy, g.ch * 0.035, '#ffffff', 1); c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 9; i++) { const x = W * (0.45 + rnd() * 0.55), y = Y(0.06 + rnd() * 0.2), w = W * (0.08 + rnd() * 0.16); for (let k = 0; k < 6; k++) { c.strokeStyle = `rgba(255,255,255,${0.12 + rnd() * 0.18})`; c.lineWidth = (1 + rnd() * 2.5) * K; c.beginPath(); c.moveTo(x - w / 2, y + k * 3 * K); c.quadraticCurveTo(x, y + k * 3 * K - g.ch * 0.012, x + w / 2 * (0.6 + rnd() * 0.4), y + k * 4 * K); c.stroke(); } }
    // four rows of towers, each further row paler and bluer (aerial perspective), mist pooled at every row's foot
    const rows = [[0.6, 0.2, 0.09, [150, 182, 198], 0.28], [0.67, 0.27, 0.11, [112, 150, 160], 0.45], [0.75, 0.34, 0.13, [78, 118, 112], 0.7], [0.86, 0.4, 0.17, [52, 90, 74], 1]];
    for (const [by, hh, ww, col, near] of rows) { const base = Y(by), towers = [];
      for (let x = -W * 0.05; x < W * 1.05; x += g.ch * ww * (0.55 + rnd() * 0.6)) towers.push([x + (rnd() - 0.5) * g.ch * ww * 0.3, g.ch * ww * (0.7 + rnd() * 0.7), g.ch * hh * (0.35 + rnd() * 0.75)]);
      towers.sort((a, b) => a[2] - b[2]); // short ones first, so tall ones overlap them
      for (const [x, w, h] of towers) { const r2 = rng((x * 7) | 0), P = cc => kfTower(cc, x, base + g.ch * 0.05, w, h, r2), [r, gg, b] = col;
        fillP(c, P, lin(c, 0, base - h, 0, base, [`rgb(${r + 14},${gg + 22},${b + 6})`, `rgb(${r},${gg},${b})`, `rgb(${r - 10},${gg - 6},${b - 4})`]));
        within(c, P, cc => { cc.fillStyle = lin(cc, x - w * 0.6, 0, x + w * 0.6, 0, [`rgba(255,250,232,${0.28 * near})`, 'rgba(255,250,232,0)', [0.6, 'rgba(20,40,50,0)'], `rgba(20,40,50,${0.3 * near})`]); cc.fillRect(x - w, base - h * 1.1, w * 2, h * 1.2); // sun on the left flank
          for (let k = 0; k < 10; k++) { const sx2 = x + (rnd() - 0.5) * w * 0.9; cc.strokeStyle = `rgba(20,40,40,${0.12 * near})`; cc.lineWidth = (1 + rnd() * 2) * K; cc.beginPath(); cc.moveTo(sx2, base - h * (0.4 + rnd() * 0.5)); cc.lineTo(sx2 + (rnd() - 0.5) * 4 * K, base); cc.stroke(); } // striations
          cc.fillStyle = `rgba(${60 + (1 - near) * 70},${110 + (1 - near) * 50},${70 + (1 - near) * 70},${0.55 * near + 0.2})`; for (let k = 0; k < 40; k++) { const u = rnd(), yy = base - h * (1.02 - Math.abs(u - 0.5) * 0.5 - rnd() * 0.12); cc.beginPath(); cc.arc(x + (u - 0.5) * w * 0.9, yy, (2 + rnd() * 3) * K * near + K, 0, TAU); cc.fill(); } }); } // trees on the crown
      c.fillStyle = lin(c, 0, base - g.ch * 0.06, 0, base + g.ch * 0.04, ['rgba(248,251,255,0)', `rgba(248,251,255,${0.75 - near * 0.2})`, 'rgba(248,251,255,0.2)']); c.fillRect(0, base - g.ch * 0.06, W, g.ch * 0.1); }
    c.fillStyle = lin(c, 0, Y(0.86), 0, g.H, ['rgba(52,90,70,0)', 'rgba(40,74,56,1)']); c.fillRect(0, Y(0.86), W, g.H - Y(0.86)); // the valley floor
  }
  function paintKfpPalace(c, g) { // the Jade Palace on its peak, sharp: rock pillar with strata and pines, white terrace and balustrade, three tiers of red halls under jade roofs
    const W = g.W, Y = v => g.top + v * g.ch, rnd = rng(1888), K = g.K, px = W * KF.pal[0], ty = Y(KF.pal[1]), pw = g.ch * 0.3;
    // the peak: a karst pillar with a ragged profile, vertical flutes, short ledges, lit on the left, its foot lost in mist
    const prof = (() => { const L = [], R2 = []; for (let i = 0; i <= 30; i++) { const v = i / 30, hw = pw * (0.56 + 0.45 * v ** 1.6 + 0.07 * Math.sin(v * 9 + 1.3) + 0.04 * Math.sin(v * 23)); L.push([px - hw - (rnd() - 0.4) * pw * 0.06 * (0.3 + v), ty + g.ch * 0.015 + v * (g.bot - ty)]); R2.push([px + hw + (rnd() - 0.4) * pw * 0.06 * (0.3 + v), ty + g.ch * 0.015 + v * (g.bot - ty)]); } return [L, R2]; })();
    const pk = cc => { const [L, R2] = prof; cc.moveTo(L[L.length - 1][0], g.bot + 10); for (let i = L.length - 1; i >= 0; i--) cc.lineTo(L[i][0], L[i][1]); cc.quadraticCurveTo(px, ty - g.ch * 0.004, R2[0][0], R2[0][1]); for (const p of R2) cc.lineTo(p[0], p[1]); cc.lineTo(R2[R2.length - 1][0], g.bot + 10); cc.closePath(); };
    drop(c, pk, 'rgba(30,50,60,0.3)', g.ch * 0.03, g.ch * 0.02, 0);
    fillP(c, pk, lin(c, px - pw, 0, px + pw, 0, ['#a8b6ac', '#7a8c82', '#55665e', '#323f3c']));
    within(c, pk, cc => {
      for (let i = 0; i < 90; i++) { const x = px + (rnd() - 0.5) * pw * 2.1, y0 = ty + g.ch * (0.02 + rnd() * 0.45), L = g.ch * (0.03 + rnd() * 0.09), wv = (rnd() - 0.5) * pw * 0.05; // flutes: a dark groove beside a lit rib
        cc.strokeStyle = `rgba(24,34,34,${0.08 + rnd() * 0.12})`; cc.lineWidth = (1.5 + rnd() * 3) * K; cc.beginPath(); cc.moveTo(x, y0); cc.quadraticCurveTo(x + wv, y0 + L * 0.5, x + wv * 0.3, y0 + L); cc.stroke();
        cc.strokeStyle = `rgba(255,250,236,${0.06 + rnd() * 0.1})`; cc.lineWidth = (0.8 + rnd()) * K; cc.beginPath(); cc.moveTo(x - 2 * K, y0); cc.quadraticCurveTo(x - 2 * K + wv, y0 + L * 0.5, x - 2 * K + wv * 0.3, y0 + L); cc.stroke(); }
      for (let i = 0; i < 28; i++) { const x = px + (rnd() - 0.5) * pw * 1.9, y = ty + g.ch * (0.04 + rnd() * 0.5), w = pw * (0.05 + rnd() * 0.15); // ledges: a lit lip, a shadow tucked under
        cc.fillStyle = 'rgba(255,250,232,0.2)'; cc.fillRect(x - w / 2, y, w * 0.7, Math.max(1, 1.1 * K)); cc.fillStyle = lin(cc, 0, y, 0, y + g.ch * 0.012, ['rgba(20,30,30,0.45)', 'rgba(20,30,30,0)']); cc.fillRect(x - w / 2, y + 1.3 * K, w, g.ch * 0.012);
        if (rnd() < 0.5) { cc.fillStyle = 'rgba(80,120,70,0.6)'; cc.beginPath(); cc.ellipse(x, y - K, w * 0.3, g.ch * 0.004, 0, 0, TAU); cc.fill(); } } // a tuft of green on it
      cc.fillStyle = lin(cc, px + pw * 0.1, 0, px + pw * 1.1, 0, ['rgba(20,30,40,0)', 'rgba(20,30,40,0.4)']); cc.fillRect(px, ty, pw * 1.5, g.ch); // the face turned from the sun
      cc.fillStyle = lin(cc, 0, Y(0.64), 0, Y(0.95), ['rgba(244,248,252,0)', 'rgba(244,248,252,0.6)']); cc.fillRect(px - pw * 2, Y(0.62), pw * 4, g.ch * 0.5); }); // its foot lost in mist
    // pines on the ledges: slim dark tiers, a faint sunlit edge on the left
    for (let i = 0; i < 22; i++) { const u = rnd(), y = ty + g.ch * (0.05 + u * 0.28), half = pw * (0.56 + 0.45 * ((y - ty) / (g.bot - ty)) ** 1.6), x = px + (rnd() < 0.5 ? -1 : 1) * half * (0.6 + rnd() * 0.35), h = g.ch * (0.014 + rnd() * 0.016), w = h * 0.32;
      c.strokeStyle = '#2a2018'; c.lineWidth = Math.max(0.8, K * 0.8); c.beginPath(); c.moveTo(x, y + h * 0.15); c.lineTo(x, y - h * 0.9); c.stroke();
      for (let k = 0; k < 4; k++) { const yy = y - h * k * 0.24, ww = w * (1 - k * 0.2); c.fillStyle = k % 2 ? '#1e3a28' : '#24442e'; c.beginPath(); c.moveTo(x - ww, yy); c.quadraticCurveTo(x - ww * 0.3, yy - h * 0.2, x, yy - h * 0.42); c.quadraticCurveTo(x + ww * 0.3, yy - h * 0.2, x + ww, yy); c.closePath(); c.fill();
        c.fillStyle = 'rgba(170,210,140,0.22)'; c.beginPath(); c.moveTo(x - ww, yy); c.quadraticCurveTo(x - ww * 0.3, yy - h * 0.2, x, yy - h * 0.42); c.lineTo(x - ww * 0.3, yy); c.closePath(); c.fill(); } }
    // the stair: pale steps zigzagging down the face, each flight a run of tiny treads
    { let x = px - pw * 0.1, y = ty + g.ch * 0.02; for (let k = 0; k < 8; k++) { const dx = (k % 2 ? 1 : -1) * pw * 0.26, dy = g.ch * 0.042; for (let s = 0; s < 8; s++) { const u = s / 8, sx = x + dx * u, sy = y + dy * u; c.fillStyle = 'rgba(245,238,222,0.75)'; c.fillRect(sx - 2.2 * K, sy, 4.4 * K, 0.9 * K); c.fillStyle = 'rgba(40,40,36,0.4)'; c.fillRect(sx - 2.2 * K, sy + 0.9 * K, 4.4 * K, 0.7 * K); } x += dx; y += dy; } }
    // the terrace: white stone, a balustrade of posts and rails
    const tw = pw * 1.3, th = g.ch * 0.022;
    fillP(c, cc => cc.rect(px - tw / 2, ty - th, tw, th), lin(c, 0, ty - th, 0, ty, ['#fbf8f0', '#d8d0c0', '#a89e8c'])); c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(px - tw / 2, ty - th, tw, Math.max(1, K));
    c.fillStyle = '#f4efe4'; for (let k = 0; k <= 26; k++) { const x = px - tw / 2 + tw * k / 26; c.fillRect(x - 0.8 * K, ty - th - g.ch * 0.012, 1.6 * K, g.ch * 0.012); } c.fillRect(px - tw / 2, ty - th - g.ch * 0.013, tw, 1.2 * K); c.fillRect(px - tw / 2, ty - th - g.ch * 0.005, tw, 0.8 * K);
    // a hall: red columns, lattice doors glowing faintly, a painted beam band, brackets under the eaves
    const hall = (y0, w, h) => { c.fillStyle = 'rgba(30,20,20,0.35)'; c.fillRect(px - w / 2, y0 - h, w, h); const n = 7;
      for (let k = 0; k < n - 1; k++) { const x0 = px - w / 2 + w * (k + 0.5) / n, x1 = px - w / 2 + w * (k + 1.5) / n, gx = x0 + w * 0.012, gw = x1 - x0 - w * 0.024; c.fillStyle = lin(c, 0, y0 - h, 0, y0, ['#4a1c14', '#7a3420']); c.fillRect(gx, y0 - h * 0.82, gw, h * 0.82);
        c.strokeStyle = 'rgba(240,190,110,0.45)'; c.lineWidth = Math.max(0.6, 0.6 * K); for (let q = 1; q < 4; q++) { c.beginPath(); c.moveTo(gx + gw * q / 4, y0 - h * 0.8); c.lineTo(gx + gw * q / 4, y0 - h * 0.1); c.stroke(); } c.beginPath(); c.moveTo(gx, y0 - h * 0.45); c.lineTo(gx + gw, y0 - h * 0.45); c.stroke(); }
      for (let k = 0; k < n; k++) { const x = px - w / 2 + w * (k + 0.5) / n; fillP(c, cc => cc.rect(x - w * 0.014, y0 - h, w * 0.028, h), lin(c, x - w * 0.014, 0, x + w * 0.014, 0, ['#ff7a5a', '#c8321e', '#6a140a'])); }
      fillP(c, cc => cc.rect(px - w / 2 - w * 0.02, y0 - h - h * 0.2, w * 1.04, h * 0.2), lin(c, 0, y0 - h * 1.2, 0, y0 - h, ['#3aa890', '#1e6a5a'])); c.fillStyle = '#f0c858'; for (let k = 0; k < 18; k++) c.fillRect(px - w / 2 + w * (k + 0.3) / 18, y0 - h * 1.13, w * 0.02, h * 0.06); // the painted beam
      c.fillStyle = '#c89a40'; for (let k = 0; k < 22; k++) { const x = px - w * 0.56 + w * 1.12 * k / 21; c.fillRect(x - w * 0.008, y0 - h * 1.32, w * 0.016, h * 0.12); } // brackets
      c.fillStyle = 'rgba(10,20,20,0.45)'; c.fillRect(px - w / 2, y0 - h, w, h * 0.08); }; // the eave's shadow on the wall
    // a roof: sweeping hip with upturned corners, tile rows, a gold ridge with end ornaments, its thickness at the eave
    const roof = (y, w, h) => { const L = [px - w * 0.6, y - h * 0.32], Rt = [px + w * 0.6, y - h * 0.32];
      const P = cc => { cc.moveTo(L[0], L[1]); cc.quadraticCurveTo(px - w * 0.44, y + h * 0.16, px - w * 0.26, y + h * 0.12); cc.lineTo(px + w * 0.26, y + h * 0.12); cc.quadraticCurveTo(px + w * 0.44, y + h * 0.16, Rt[0], Rt[1]); cc.quadraticCurveTo(px + w * 0.34, y - h * 0.3, px + w * 0.2, y - h); cc.lineTo(px - w * 0.2, y - h); cc.quadraticCurveTo(px - w * 0.34, y - h * 0.3, L[0], L[1]); cc.closePath(); };
      drop(c, P, 'rgba(10,30,30,0.45)', h * 0.25, w * 0.01, h * 0.35);
      fillP(c, P, lin(c, px - w * 0.6, 0, px + w * 0.6, 0, ['#6ccaa0', '#3a9a74', '#24704f', '#123c2c']));
      within(c, P, cc => { const n = 40; for (let k = 0; k <= n; k++) { const u = k / n, x = lerp(px - w * 0.58, px + w * 0.58, u), top = y - h * (1 - Math.abs(u - 0.5) * 1.4); cc.strokeStyle = 'rgba(8,36,26,0.45)'; cc.lineWidth = Math.max(0.6, 0.8 * K); cc.beginPath(); cc.moveTo(x, top); cc.quadraticCurveTo(x + (u - 0.5) * w * 0.08, y - h * 0.2, x + (u - 0.5) * w * 0.14, y + h * 0.2); cc.stroke();
          cc.strokeStyle = 'rgba(200,255,220,0.18)'; cc.beginPath(); cc.moveTo(x + 0.9 * K, top); cc.quadraticCurveTo(x + 0.9 * K + (u - 0.5) * w * 0.08, y - h * 0.2, x + 0.9 * K + (u - 0.5) * w * 0.14, y + h * 0.2); cc.stroke(); } // tile rolls
        cc.fillStyle = lin(cc, 0, y - h, 0, y + h * 0.2, ['rgba(255,255,240,0.18)', 'rgba(255,255,240,0)', 'rgba(0,20,10,0.25)']); cc.fillRect(px - w, y - h, w * 2, h * 1.4); });
      c.strokeStyle = '#2a1a10'; c.lineWidth = Math.max(1.2, h * 0.09); c.beginPath(); c.moveTo(L[0], L[1]); c.quadraticCurveTo(px - w * 0.44, y + h * 0.16, px - w * 0.26, y + h * 0.12); c.lineTo(px + w * 0.26, y + h * 0.12); c.quadraticCurveTo(px + w * 0.44, y + h * 0.16, Rt[0], Rt[1]); c.stroke(); // the eave board
      c.strokeStyle = '#e8c058'; c.lineWidth = Math.max(0.8, h * 0.035); c.stroke();
      fillP(c, cc => cc.rect(px - w * 0.21, y - h - h * 0.08, w * 0.42, h * 0.12), lin(c, 0, y - h * 1.08, 0, y - h * 0.96, ['#fff0a8', '#e0b040', '#8a6018'])); // the gold ridge
      for (const s of [-1, 1]) { const ex = px + s * w * 0.21, ey = y - h * 1.02; c.fillStyle = '#e0b040'; c.beginPath(); c.moveTo(ex, ey); c.quadraticCurveTo(ex + s * h * 0.2, ey - h * 0.35, ex + s * h * 0.05, ey - h * 0.42); c.quadraticCurveTo(ex - s * h * 0.05, ey - h * 0.2, ex - s * h * 0.06, ey); c.fill(); // ridge-end ornaments
        c.fillStyle = '#e0b040'; c.beginPath(); c.arc(s < 0 ? L[0] : Rt[0], (s < 0 ? L[1] : Rt[1]) - h * 0.04, Math.max(1.2, h * 0.07), 0, TAU); c.fill(); } // the corner tips
      for (let k = 0; k < 5; k++) { const sx = px + (rnd() - 0.5) * w * 0.8, sy = y - h * (0.2 + rnd() * 0.5); glow(c, sx, sy, h * 0.08, '#ffffff', 0.25); } }; // sparkle on the glazed tiles
    const hb = ty - th - g.ch * 0.004;
    hall(hb, pw * 0.92, g.ch * 0.05); roof(hb - g.ch * 0.06, pw * 1.18, g.ch * 0.045);
    hall(hb - g.ch * 0.1, pw * 0.62, g.ch * 0.038); roof(hb - g.ch * 0.148, pw * 0.86, g.ch * 0.038);
    hall(hb - g.ch * 0.18, pw * 0.36, g.ch * 0.028); roof(hb - g.ch * 0.218, pw * 0.54, g.ch * 0.034);
    { const fx = px, fy = hb - g.ch * 0.218 - g.ch * 0.034 * 1.06; fillP(c, cc => { cc.moveTo(fx - 2 * K, fy); cc.lineTo(fx + 2 * K, fy); cc.lineTo(fx + 1 * K, fy - g.ch * 0.03); cc.lineTo(fx - 1 * K, fy - g.ch * 0.03); cc.closePath(); }, lin(c, fx - 2 * K, 0, fx + 2 * K, 0, ['#fff0a8', '#c89030'])); c.fillStyle = '#ffe080'; c.beginPath(); c.arc(fx, fy - g.ch * 0.033, 2.4 * K, 0, TAU); c.fill(); } // the gold finial
  }
  function paintKfpFore(c, g) { // the cliff edge and the Peach Tree of Heavenly Wisdom, sharp in the foreground
    const W = g.W, Y = v => g.top + v * g.ch, K = g.K; let rnd = rng(1003);
    // the cliff: blocks of sedimentary rock, each with a lit top lip and a shaded face, turf over the lip
    const cl = cc => { cc.moveTo(-10, g.bot + 10); cc.lineTo(-10, Y(0.66)); cc.quadraticCurveTo(W * 0.12, Y(0.64), W * 0.25, Y(0.68)); cc.quadraticCurveTo(W * 0.3, Y(0.7), W * 0.31, Y(0.76)); cc.quadraticCurveTo(W * 0.3, Y(0.9), W * 0.27, g.bot + 10); cc.closePath(); };
    drop(c, cl, 'rgba(20,30,30,0.45)', g.ch * 0.03, g.ch * 0.015, 0);
    fillP(c, cl, lin(c, 0, Y(0.64), 0, g.bot, ['#8a8272', '#625a4c', '#3a342c']));
    within(c, cl, cc => {
      const facets = []; for (let i = 0; i < 70; i++) facets.push([rnd() * W * 0.33, Y(0.68) + rnd() ** 0.9 * (g.bot - Y(0.68)), g.ch * (0.025 + rnd() * 0.05), 0.75 + rnd() * 0.45]);
      facets.sort((a, b) => a[1] - b[1]);
      for (const [x, y, r, tone] of facets) { const n = 6, pts = []; for (let k = 0; k < n; k++) { const a = k / n * TAU + rnd() * 0.5, rr = r * (0.7 + rnd() * 0.45); pts.push([x + Math.cos(a) * rr * 1.35, y + Math.sin(a) * rr * 0.8]); }
        const P2 = c2 => { c2.moveTo(...pts[0]); for (const p of pts.slice(1)) c2.lineTo(...p); c2.closePath(); };
        fillP(cc, P2, lin(cc, x - r, y - r * 0.8, x + r, y + r * 0.8, [`rgb(${(170 * tone) | 0},${(160 * tone) | 0},${(140 * tone) | 0})`, `rgb(${(110 * tone) | 0},${(102 * tone) | 0},${(86 * tone) | 0})`, `rgb(${(52 * tone) | 0},${(46 * tone) | 0},${(38 * tone) | 0})`]));
        inner(cc, P2, 'rgba(255,248,226,0.35)', r * 0.08, r * 0.05, r * 0.06); inner(cc, P2, 'rgba(14,12,8,0.45)', r * 0.15, -r * 0.08, -r * 0.08);
        for (let k = 0; k < 8; k++) { cc.fillStyle = rnd() < 0.5 ? 'rgba(255,250,235,0.12)' : 'rgba(20,16,10,0.2)'; cc.fillRect(x + (rnd() - 0.5) * r * 1.6, y + (rnd() - 0.5) * r, (1 + rnd() * 2) * K, K); }
        if (rnd() < 0.2) { cc.fillStyle = 'rgba(96,128,64,0.55)'; cc.beginPath(); cc.ellipse(x - r * 0.3, y - r * 0.55, r * 0.4, r * 0.12, 0, 0, TAU); cc.fill(); } } // moss on the top
      cc.fillStyle = lin(cc, W * 0.17, 0, W * 0.31, 0, ['rgba(16,20,24,0)', 'rgba(16,20,24,0.5)']); cc.fillRect(W * 0.17, Y(0.64), W * 0.15, g.ch * 0.4); // the face turning away from the sun
      cc.fillStyle = lin(cc, 0, Y(0.65), 0, Y(0.72), ['rgba(78,118,52,1)', 'rgba(78,118,52,0.6)', 'rgba(78,118,52,0)']); cc.fillRect(0, Y(0.63), W * 0.32, g.ch * 0.09); }); // turf over the lip
    inner(c, cl, 'rgba(255,250,228,0.55)', g.ch * 0.005, g.ch * 0.003, g.ch * 0.003);
    rnd = rng(1002); // the tree keeps its own seed, so its shape never shifts when the cliff changes
    // the tree: tapered limbs filled as shapes, bark lit on the sun side, grooves along the grain
    const tips = [], limb = (x, y, a, len, w, d) => { const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len, sw = (rnd() - 0.5) * 0.5, mx = (x + ex) / 2 - Math.sin(a) * len * sw, my = (y + ey) / 2 + Math.cos(a) * len * sw, w1 = w * 0.64;
      const nx = -Math.sin(a), ny = Math.cos(a), litSide = (nx * KF_L[0] + ny * KF_L[1]) > 0 ? 1 : -1;
      const P = cc => { cc.moveTo(x + nx * w / 2, y + ny * w / 2); cc.quadraticCurveTo(mx + nx * (w + w1) / 4, my + ny * (w + w1) / 4, ex + nx * w1 / 2, ey + ny * w1 / 2); cc.lineTo(ex - nx * w1 / 2, ey - ny * w1 / 2); cc.quadraticCurveTo(mx - nx * (w + w1) / 4, my - ny * (w + w1) / 4, x - nx * w / 2, y - ny * w / 2); cc.closePath(); };
      c.strokeStyle = '#3e2a1c'; c.lineWidth = (w + w1) / 2 * 0.9; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(mx, my, ex, ey); c.stroke(); c.lineCap = 'butt';
      fillP(c, P, lin(c, mx + nx * litSide * w / 2, my + ny * litSide * w / 2, mx - nx * litSide * w / 2, my - ny * litSide * w / 2, ['#8a6c52', '#5a3e2c', '#2e1e14', '#1c120c']));
      if (w > 3 * K) for (let k = 0; k < Math.min(5, w / (2.5 * K)); k++) { const o = (rnd() - 0.5) * 0.8; c.strokeStyle = `rgba(20,12,8,${0.3 + rnd() * 0.25})`; c.lineWidth = Math.max(0.6, w * 0.04); c.beginPath(); c.moveTo(x + nx * w * o / 2, y + ny * w * o / 2); c.quadraticCurveTo(mx + nx * w * o / 2.4, my + ny * w * o / 2.4, ex + nx * w1 * o / 2, ey + ny * w1 * o / 2); c.stroke(); } // grooves
      if (d <= 0 || w < 1.5 * K) { tips.push([ex, ey]); return; }
      const nb = 2 + (rnd() < 0.45 ? 1 : 0); for (let i = 0; i < nb; i++) limb(ex, ey, a + 0.12 + (rnd() - 0.5) * 0.9 + (i - (nb - 1) / 2) * 0.55, len * (0.66 + rnd() * 0.2), w1, d - 1); };
    c.save(); c.beginPath(); c.rect(0, 0, W * 0.26, Y(0.664)); c.rect(W * 0.26, 0, W, g.H); c.clip();
    limb(W * 0.085, Y(0.7), -1.05, g.ch * 0.17, g.ch * 0.06, 7); c.restore();
    // the blossom: shade under every cluster, then five-petal flowers lit by their place on the cluster, sun side bright, underside rose
    c.save(); c.filter = `blur(${Math.max(1.5, g.ch * 0.005)}px)`;
    for (const [x, y] of tips) { c.fillStyle = 'rgba(150,56,90,0.5)'; c.beginPath(); c.ellipse(x + g.ch * 0.006, y + g.ch * 0.008, g.ch * 0.032, g.ch * 0.022, 0, 0, TAU); c.fill(); }
    c.restore();
    const flower = (x, y, r, col, a0) => { c.fillStyle = col; for (let k = 0; k < 5; k++) { const a = a0 + k * TAU / 5; c.beginPath(); c.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, r * 0.38, a, 0, TAU); c.fill(); } if (r > 0.0045 * g.ch) { c.fillStyle = 'rgba(214,90,140,0.7)'; c.beginPath(); c.arc(x, y, r * 0.16, 0, TAU); c.fill(); } };
    for (const [x, y] of tips) for (let i = 0; i < 26; i++) { const ox = (rnd() - 0.5) * g.ch * 0.07, oy = (rnd() - 0.5) * g.ch * 0.05, r = g.ch * (0.003 + rnd() * 0.003), d = Math.hypot(ox, oy) / (g.ch * 0.04), lit = clamp(0.55 + (ox * KF_L[0] + oy * KF_L[1]) / (g.ch * 0.035) * 0.6 - d * 0.15, 0, 1) * (0.75 + 0.25 * rnd());
      const col = `rgb(${(196 + 59 * lit) | 0},${(96 + 128 * lit) | 0},${(132 + 104 * lit) | 0})`; flower(x + ox, y + oy, r, col, rnd() * TAU); }
    for (let i = 0; i < 6; i++) { const [x, y] = tips[(rnd() * tips.length) | 0], r = g.ch * 0.009; c.fillStyle = rad(c, x - r * 0.35, y + r * 1.2, 0, r * 1.2, ['#fff0c8', '#ffb080', '#e86a5a', '#a03a3a']); c.beginPath(); c.arc(x, y + r * 1.5, r, 0, TAU); c.fill(); c.fillStyle = '#5a8a3a'; c.beginPath(); c.ellipse(x + r * 0.5, y + r * 0.6, r * 0.5, r * 0.2, -0.6, 0, TAU); c.fill(); } // peaches
    for (let i = 0; i < 700; i++) { const x = rnd() * W * 0.28, y = Y(0.658) + (x / (W * 0.25)) ** 2 * g.ch * 0.02 + rnd() * g.ch * 0.01, h = g.ch * (0.006 + rnd() * 0.016), lean = (rnd() - 0.3) * h * 0.5, lit = rnd();
      c.strokeStyle = `rgba(${(70 + lit * 110) | 0},${(120 + lit * 90) | 0},${(40 + lit * 40) | 0},0.9)`; c.lineWidth = (0.8 + rnd() * 0.6) * K; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + lean * 0.3, y - h * 0.6, x + lean, y - h); c.stroke(); } // grass blades, sunlit tips
    for (let i = 0; i < 14; i++) { const x = rnd() * W * 0.26, y = Y(0.655) + (x / (W * 0.25)) ** 2 * g.ch * 0.02 - g.ch * 0.008; c.fillStyle = rnd() < 0.5 ? '#fff6e0' : '#ffd060'; c.beginPath(); c.arc(x, y, 1.6 * K, 0, TAU); c.fill(); } // wildflowers
    c.fillStyle = lin(c, 0, g.bot - g.ch * 0.2, 0, g.bot, ['rgba(20,30,24,0)', 'rgba(20,30,24,0.5)']); c.fillRect(0, g.bot - g.ch * 0.2, W, g.ch * 0.2 + 2); // shade for the title card
  }
  function paintKfpMist(c, w, h) { // a seamless strip of drifting morning mist
    const rnd = rng(88); for (let i = 0; i < 40; i++) { const x = rnd() * w, y = h * (0.3 + rnd() * 0.4), r = h * (0.3 + rnd() * 0.5); for (const ox of [x - w, x, x + w]) { c.save(); c.translate(ox, y); c.scale(3, 0.5); glow(c, 0, 0, r, '#ffffff', 0.13); c.restore(); } }
  }
  def('peachTree', (A, o) => {
    const art = Art(A); let t = 0, next = o.first ?? 4.5, sk = null, gold = 0, mapTag = '', lm = null, lastF = '';
    const logoEl = typeof document !== 'undefined' && document.querySelector('.logo');
    const birds = Array.from({ length: 4 }, (_, i) => ({ u: Math.random(), v: 0.18 + Math.random() * 0.2, s: 0.6 + Math.random() * 0.5, ph: i * 1.9, sp: 0.006 + Math.random() * 0.006 }));
    const glowL = letterGlow('fx-chi', { halo: '#ffc030', fill: '#fff6d0', blur: 18, width: 48 });
    if (import.meta.env?.DEV) { window.__chi = () => { next = 0; }; window.__chiS = () => sk; window.__chiAt = a => { sk = { age: a, hit: a > 1.1, petals: a > 1.6, frozen: true }; }; }
    return {
      update(dt) {
        t += dt; gold = Math.max(0, gold - dt * 0.45); const g = G(A), K = g.K;
        if (sk && !sk.frozen) sk.age += dt;
        const charge = sk ? sm(0, 1.0, sk.age) * (sk.age < 1.1 ? 1 : 0) : 0;
        glowL?.set(Math.max(gold, charge * 0.6) * this.fa * 0.9, Math.max(0, gold * 1.3 - 0.4) * this.fa);
        if (logoEl) { const fs = `drop-shadow(0 1px 2px rgba(20,36,44,${(0.5 * this.fa * (1 - 0.6 * gold)).toFixed(2)})) drop-shadow(0 0 9px rgba(255,244,215,0.35))`; if (fs !== lastF) logoEl.style.filter = (lastF = fs); }
        for (const b of birds) { b.u += b.sp * dt; if (b.u > 1.1) { b.u = -0.1; b.v = 0.18 + Math.random() * 0.2; } }
        if (!sk && !this.ending && (next = Math.max(0, next - dt)) <= 0 && this.fa > 0.95) { next = R(10, 13); sk = { age: 0, hit: false, petals: false }; }
        if (sk) { const m = logoMap();
          if (!sk.hit && sk.age > 1.1) { sk.hit = true; gold = 1; if (m) { A.gpu?.emit('glow', { x: m.cx, y: m.cy, life: 0.7, size: m.h * 1.8, color: '#ffc040', intensity: 1.3 }); A.burst(m.cx, m.cy, { c: ['#ffd040', '#fff0a0', '#ffb020'], n: [14, 20], g: 0, drag: 2.5, speed: [200, 480], life: [0.4, 0.9], size: [2, 3.5] }); } }
          if (!sk.petals && sk.age > 1.6) { sk.petals = true; A.burst(g.W * 0.16, g.top + g.ch * 0.25, { c: ['#f9b7c9', '#ffd1dc', '#e88aa8'], n: [8, 12], g: 40, drag: 1.2, speed: [60, 180], life: [1.4, 2.4], size: [3, 5] }); } // the wave shakes the peach tree
          if (sk.age > 3.4 && !sk.frozen) sk = null; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, tag = `${g.top | 0}`, Y = v => g.top + v * g.ch;
        c.globalAlpha = f;
        const plate = art('plate', g.W, g.H, cc => paintKfpPlate(cc, g), tag);
        c.drawImage(art('plate-dof', g.W, g.H, cc => { cc.filter = `blur(${(3.5 * K).toFixed(1)}px)`; cc.drawImage(plate, -g.W * 0.01, -g.H * 0.01, g.W * 1.02, g.H * 1.02); cc.filter = 'none'; }, tag), 0, 0, g.W, g.H); // the distant towers, one soft plate
        c.globalCompositeOperation = 'lighter';
        glow(c, g.W * KF.sun[0], Y(KF.sun[1]), g.ch * 0.2, '#fff4d8', (0.12 + 0.04 * Math.sin(t * 0.6)) * f);
        c.globalCompositeOperation = 'source-over';
        // birds gliding far off: a slow wingbeat, then a glide
        c.strokeStyle = `rgba(40,50,60,${0.55 * f})`; c.lineWidth = 1.2 * K; c.lineCap = 'round';
        for (const b of birds) { const x = b.u * g.W, y = Y(b.v) + Math.sin(t * 0.5 + b.ph) * g.ch * 0.01, s = g.ch * 0.009 * b.s, flap = Math.max(0, Math.sin(t * 6 + b.ph)) * (Math.sin(t * 0.7 + b.ph) > 0 ? 1 : 0.15);
          c.beginPath(); c.moveTo(x - s, y - s * 0.2 - flap * s * 0.6); c.quadraticCurveTo(x - s * 0.4, y - s * 0.5, x, y); c.quadraticCurveTo(x + s * 0.4, y - s * 0.5, x + s, y - s * 0.2 - flap * s * 0.6); c.stroke(); }
        c.lineCap = 'butt';
        // mist drifting between the peaks
        const mw = g.W * 1.5, mh = g.ch * 0.2, mist = art('mist', mw, mh, (cc, w, h) => paintKfpMist(cc, w, h));
        const drift = (y, sp, a) => { const off = (t * g.W * sp) % mw; c.globalAlpha = a * f; c.drawImage(mist, -off, Y(y) - mh / 2, mw, mh); c.drawImage(mist, mw - off, Y(y) - mh / 2, mw, mh); c.globalAlpha = f; };
        drift(0.6, 0.004, 0.55);
        c.drawImage(art('palace', g.W, g.H, cc => paintKfpPalace(cc, g), tag), 0, 0, g.W, g.H); // the Jade Palace on its peak, sharp
        drift(0.8, 0.007, 0.75); // mist wrapping the peak's foot
        c.drawImage(art('fore', g.W, g.H, cc => paintKfpFore(cc, g), tag), 0, 0, g.W, g.H); // the cliff and the peach tree, sharp
        // bright scene: a soft daylight glow behind the monogram instead of a dark veil
        if (mapTag !== tag + g.W) { lm = logoMap(); mapTag = tag + g.W; }
        if (lm) { const gc = mixV([255, 246, 222], [255, 210, 120], Math.min(1, gold)); c.save(); c.globalCompositeOperation = 'screen'; c.translate(lm.cx, lm.cy); c.scale(1.35, 1); const gr = lm.h * 0.9;
          c.fillStyle = rad(c, 0, 0, 0, gr, [rgbS(gc, (0.24 + 0.14 * gold) * f), [0.45, rgbS(gc, (0.12 + 0.07 * gold) * f)], rgbS(gc, 0)]); c.fillRect(-gr, -gr, gr * 2, gr * 2); c.restore(); }
        // Skadoosh: chi gathers to a point, a beat, then a golden flash and two shockwave rings roll out across the valley
        if (sk) { const m = logoMap(); if (m) { const a = sk.age;
          c.globalCompositeOperation = 'lighter';
          if (a < 1.1) { const k = sm(0, 1.0, a), pulse = 1 + 0.15 * Math.sin(a * 30) * k;
            for (let i = 0; i < 10; i++) { const ang = i / 10 * TAU + 0.3, r0 = m.h * (1.3 - 1.0 * ((a * 1.6 + i * 0.13) % 1)), r1 = r0 - m.h * 0.18; if (r1 < 0) continue; // chi streaks drawn inward
              c.strokeStyle = `rgba(255,214,110,${0.55 * k * f})`; c.lineWidth = 1.6 * K; c.beginPath(); c.moveTo(m.cx + Math.cos(ang) * r0 * 1.25, m.cy + Math.sin(ang) * r0); c.lineTo(m.cx + Math.cos(ang) * r1 * 1.25, m.cy + Math.sin(ang) * r1); c.stroke(); }
            glow(c, m.cx, m.cy, m.h * 0.25 * k * pulse, '#ffd060', 0.7 * k * f); glow(c, m.cx, m.cy, m.h * 0.07 * k * pulse, '#ffffff', 0.9 * k * f); }
          if (a >= 1.1) { const b = a - 1.1, fl = Math.max(0, 1 - b / 0.35);
            if (fl > 0) { c.fillStyle = `rgba(255,236,190,${0.35 * fl * fl * f})`; c.fillRect(0, 0, g.W, g.H); glow(c, m.cx, m.cy, m.h * (0.5 + b * 2), '#ffe090', 0.8 * fl * f); }
            for (const [d, w0] of [[0, 1], [0.18, 0.6]]) { const u = (b - d) / 1.5; if (u <= 0 || u >= 1) continue; const e = 1 - (1 - u) ** 3, R0 = lerp(m.h * 0.3, g.W * 0.75, e), al = (1 - u) ** 1.5 * w0 * f, th = m.h * (0.05 + 0.25 * u) * w0;
              c.save(); c.translate(m.cx, m.cy); c.scale(1, 0.72);
              c.strokeStyle = `rgba(255,200,90,${0.35 * al})`; c.lineWidth = th * 2.2; c.beginPath(); c.arc(0, 0, R0, 0, TAU); c.stroke(); // the soft body of the wave
              c.strokeStyle = `rgba(255,240,190,${0.8 * al})`; c.lineWidth = Math.max(1.5 * K, th * 0.35); c.beginPath(); c.arc(0, 0, R0 + th * 0.6, 0, TAU); c.stroke(); // its bright leading edge
              c.restore(); } }
          c.globalCompositeOperation = 'source-over'; } }
        c.globalAlpha = 1;
      },
      dispose() { glowL?.remove(); if (logoEl) logoEl.style.filter = ''; },
    };
  });

  /* =================================================================
     17b  The Odyssey — the bow of Odysseus strung in the feast hall of Ithaca, where the trial begins
     ================================================================= */
  /* The suitors' hall by firelight, far out of focus behind (frescoes, red columns, shields, the feast table, braziers):
     painted once, then blurred once into a depth-of-field plate; the fires glow as bokeh, embers drift as soft discs.
     In front, big and sharp: the great horn bow, one hand at its grip. The logo gimmick: the other hand bends the upper limb
     and walks the string's loop up to the nock, the bow snaps to its brace, the hand draws the string and lets it go; the
     string sings (a blurred lens of vibration), rings of sound roll out from the monogram as it thrums bronze. */
  const IH_FIRE = [[0.16, 0.6], [0.84, 0.6]], IH_TORCH = [[0.25, 0.27], [0.75, 0.27]];
  function ihVase(c, x, y, h, kind, rnd) { // a krater, an amphora or a kylix, black-figure, firelit from the side
    const w = kind === 'kylix' ? h * 1.6 : kind === 'krater' ? h * 0.9 : h * 0.55;
    const body = cc => {
      if (kind === 'kylix') { cc.moveTo(x - w / 2, y - h * 0.75); cc.quadraticCurveTo(x, y - h * 0.05, x + w / 2, y - h * 0.75); cc.lineTo(x + w * 0.42, y - h * 0.82); cc.quadraticCurveTo(x, y - h * 0.62, x - w * 0.42, y - h * 0.82); cc.closePath();
        cc.moveTo(x - w * 0.05, y - h * 0.3); cc.lineTo(x + w * 0.05, y - h * 0.3); cc.lineTo(x + w * 0.16, y); cc.lineTo(x - w * 0.16, y); cc.closePath(); return; }
      if (kind === 'krater') { cc.moveTo(x - w * 0.2, y); cc.lineTo(x + w * 0.2, y); cc.lineTo(x + w * 0.12, y - h * 0.12); cc.bezierCurveTo(x + w * 0.62, y - h * 0.3, x + w * 0.55, y - h * 0.8, x + w * 0.5, y - h); cc.lineTo(x - w * 0.5, y - h); cc.bezierCurveTo(x - w * 0.55, y - h * 0.8, x - w * 0.62, y - h * 0.3, x - w * 0.12, y - h * 0.12); cc.closePath(); return; }
      cc.moveTo(x - w * 0.1, y); cc.lineTo(x + w * 0.1, y); cc.bezierCurveTo(x + w * 0.7, y - h * 0.35, x + w * 0.6, y - h * 0.72, x + w * 0.14, y - h * 0.82); cc.lineTo(x + w * 0.14, y - h); cc.lineTo(x - w * 0.14, y - h); cc.lineTo(x - w * 0.14, y - h * 0.82); cc.bezierCurveTo(x - w * 0.6, y - h * 0.72, x - w * 0.7, y - h * 0.35, x - w * 0.1, y); cc.closePath(); };
    fillP(c, body, lin(c, x - w / 2, 0, x + w / 2, 0, ['#2a1408', '#c8682a', '#e08a44', '#7a3a16', '#1a0c06']));
    within(c, body, cc => { // the black-figure band and a meander
      cc.fillStyle = 'rgba(16,10,8,0.92)'; cc.fillRect(x - w, y - h * (kind === 'kylix' ? 0.8 : 0.72), w * 2, h * (kind === 'kylix' ? 0.1 : 0.34));
      cc.fillStyle = 'rgba(16,10,8,0.9)'; cc.fillRect(x - w, y - h * 0.24, w * 2, h * 0.05);
      if (kind !== 'kylix') for (let k = 0; k < 5; k++) { const fx = x - w * 0.3 + k * w * 0.15, fy = y - h * 0.56; cc.fillStyle = 'rgba(206,110,50,0.8)'; cc.beginPath(); cc.ellipse(fx, fy, w * 0.03, h * 0.09, 0, 0, TAU); cc.fill(); }
      cc.fillStyle = lin(cc, x - w / 2, 0, x + w / 2, 0, ['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)', 'rgba(255,220,160,0.25)', 'rgba(0,0,0,0.5)']); cc.fillRect(x - w, y - h * 1.1, w * 2, h * 1.2); });
    if (kind !== 'kylix') { c.strokeStyle = '#1a0c06'; c.lineWidth = Math.max(1, h * 0.05); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x + s * w * 0.4, y - h * 0.9); c.quadraticCurveTo(x + s * w * 0.7, y - h * (kind === 'krater' ? 1.05 : 0.95), x + s * w * (kind === 'krater' ? 0.45 : 0.2), y - h * 0.7); c.stroke(); } }
    glow(c, x + w * 0.18, y - h * 0.6, h * 0.12, '#ffd8a0', 0.45);
  }
  function paintIthacaHall(c, g) {
    const W = g.W, Y = v => g.top + v * g.ch, K = g.K, rnd = rng(1104), fl = Y(0.6), vx = W * 0.5, vy = Y(0.36);
    // the wall: frescoed plaster, soot rising to the beams
    c.fillStyle = lin(c, 0, Y(0.08), 0, fl, ['#24140c', [0.3, '#5a3620'], [0.7, '#7a4c2c'], '#5a3420']); c.fillRect(0, 0, W, fl + 2);
    for (let i = 0; i < 90; i++) { const x = rnd() * W, y = Y(0.15 + rnd() * 0.32), r = g.ch * (0.02 + rnd() * 0.08); c.fillStyle = rad(c, x, y, 0, r, [rnd() < 0.5 ? 'rgba(30,14,6,0.22)' : 'rgba(200,150,100,0.1)', 'rgba(0,0,0,0)']); c.fillRect(x - r, y - r, r * 2, r * 2); }
    c.strokeStyle = 'rgba(20,8,2,0.35)'; c.lineWidth = 0.8 * K; for (let i = 0; i < 14; i++) { let x = rnd() * W, y = Y(0.2 + rnd() * 0.25); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (rnd() - 0.5) * g.ch * 0.03; y += g.ch * (0.004 + rnd() * 0.012); c.lineTo(x, y); } c.stroke(); }
    for (const [tx] of IH_TORCH) { const x = W * tx; c.fillStyle = lin(c, 0, Y(0.12), 0, Y(0.3), ['rgba(10,4,0,0.55)', 'rgba(10,4,0,0)']); c.beginPath(); c.moveTo(x - W * 0.04, Y(0.12)); c.lineTo(x + W * 0.04, Y(0.12)); c.lineTo(x + W * 0.008, Y(0.3)); c.lineTo(x - W * 0.008, Y(0.3)); c.fill(); }
    for (let i = 0; i < 1400; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(40,20,10,0.08)' : 'rgba(255,220,170,0.05)'; c.fillRect(rnd() * W, Y(0.1) + rnd() * (fl - Y(0.1)), (2 + rnd() * 6) * K, (1 + rnd() * 3) * K); }
    // painted dado: red panels framed in black and ochre
    const d0 = Y(0.47); c.fillStyle = '#5a1a12'; c.fillRect(0, d0, W, fl - d0);
    for (let x = 0; x < W; x += W * 0.06) { c.strokeStyle = 'rgba(220,160,80,0.5)'; c.lineWidth = 1.2 * K; c.strokeRect(x + W * 0.006, d0 + g.ch * 0.012, W * 0.048, fl - d0 - g.ch * 0.02); c.fillStyle = 'rgba(160,50,30,0.35)'; c.fillRect(x + W * 0.012, d0 + g.ch * 0.02, W * 0.036, fl - d0 - g.ch * 0.036); }
    // meander band above the dado
    const mb = d0 - g.ch * 0.022; c.fillStyle = '#1e120c'; c.fillRect(0, mb, W, g.ch * 0.022); c.strokeStyle = '#c89048'; c.lineWidth = 1.3 * K;
    const ms = g.ch * 0.014; c.beginPath(); for (let x = 0; x < W; x += ms * 1.4) { const y0 = mb + g.ch * 0.004, y1 = mb + g.ch * 0.018; c.moveTo(x, y1); c.lineTo(x, y0); c.lineTo(x + ms, y0); c.lineTo(x + ms, y1 - ms * 0.5); c.lineTo(x + ms * 0.45, y1 - ms * 0.5); } c.stroke();
    // running-spiral frieze under the beams
    const fy = Y(0.165); c.fillStyle = '#2a4a5a'; c.fillRect(0, fy - g.ch * 0.022, W, g.ch * 0.044);
    c.strokeStyle = '#e0c088'; c.lineWidth = 1.4 * K; const sr = g.ch * 0.013;
    for (let x = sr; x < W + sr; x += sr * 2.6) { c.beginPath(); for (let a = 0; a < TAU * 1.6; a += 0.2) { const r = sr * (1 - a / (TAU * 1.7)); c.lineTo(x + Math.cos(a) * r, fy + Math.sin(a) * r); } c.stroke(); c.beginPath(); c.moveTo(x + sr, fy); c.quadraticCurveTo(x + sr * 1.3, fy - sr, x + sr * 1.6, fy); c.stroke(); }
    c.fillStyle = 'rgba(10,6,4,0.35)'; c.fillRect(0, fy - g.ch * 0.022, W, g.ch * 0.004); c.fillRect(0, fy + g.ch * 0.018, W, g.ch * 0.004);
    // the ceiling: great beams, smoke-black
    c.fillStyle = lin(c, 0, 0, 0, Y(0.13), ['#0c0604', '#24140c']); c.fillRect(0, 0, W, Y(0.13));
    for (let x = -W * 0.02; x < W; x += W * 0.11) { c.fillStyle = lin(c, 0, 0, 0, Y(0.13), ['#160c06', '#3a2416']); c.fillRect(x, 0, W * 0.045, Y(0.13)); c.fillStyle = 'rgba(255,170,90,0.12)'; c.fillRect(x, Y(0.118), W * 0.045, g.ch * 0.006); }
    c.fillStyle = lin(c, 0, Y(0.12), 0, Y(0.145), ['#4a2c18', '#20120a']); c.fillRect(0, Y(0.12), W, Y(0.145) - Y(0.12));
    // shields and spears between the columns
    for (const sx of [0.15, 0.35, 0.65, 0.85]) { const x = W * sx, y = Y(0.31), r = g.ch * 0.055;
      c.strokeStyle = '#2a1a10'; c.lineWidth = 2.2 * K; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x - s * r * 1.9, y + r * 1.9); c.lineTo(x + s * r * 1.9, y - r * 1.9); c.stroke(); c.fillStyle = '#c89048'; c.beginPath(); const tx = x + s * r * 1.9, ty = y - r * 1.9; c.moveTo(tx, ty); c.lineTo(tx + s * r * 0.35, ty - r * 0.35); c.lineTo(tx + s * r * 0.05, ty + r * 0.1); c.fill(); }
      drop(c, cc => { cc.arc(x, y, r, 0, TAU); }, 'rgba(10,4,0,0.7)', 10 * K, 4 * K, 6 * K);
      fillP(c, cc => cc.arc(x, y, r, 0, TAU), rad(c, x - r * 0.35, y - r * 0.35, 0, r * 1.2, ['#f0c070', '#b07a30', '#5a3410', '#2a160a']));
      c.strokeStyle = '#3a2008'; c.lineWidth = r * 0.12; c.beginPath(); c.arc(x, y, r * 0.88, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(255,220,150,0.6)'; c.lineWidth = r * 0.04; c.beginPath(); c.arc(x, y, r * 0.94, Math.PI * 1.05, Math.PI * 1.7); c.stroke();
      fillP(c, cc => cc.arc(x, y, r * 0.22, 0, TAU), rad(c, x - r * 0.07, y - r * 0.07, 0, r * 0.25, ['#ffe0a0', '#8a5a20']));
      for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; c.fillStyle = 'rgba(40,20,6,0.5)'; c.beginPath(); c.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.05, 0, TAU); c.fill(); } }
    // columns: red shafts widening upward, black cushion capitals
    for (const cx0 of [0.05, 0.25, 0.75, 0.95]) { const x = W * cx0, top = Y(0.145), bot = fl, wt = W * 0.026, wb = W * 0.02;
      const shaft = cc => { cc.moveTo(x - wt / 2, top + g.ch * 0.05); cc.lineTo(x + wt / 2, top + g.ch * 0.05); cc.lineTo(x + wb / 2, bot); cc.lineTo(x - wb / 2, bot); cc.closePath(); };
      drop(c, shaft, 'rgba(10,4,0,0.6)', 14 * K, 8 * K, 0);
      fillP(c, shaft, lin(c, x - wt / 2, 0, x + wt / 2, 0, ['#2a0806', '#8a1a12', '#c8402a', '#7a160e', '#1e0604']));
      for (let k = 0; k < 5; k++) { c.strokeStyle = 'rgba(30,6,4,0.35)'; c.lineWidth = K; const ux = (k + 1) / 6 - 0.5; c.beginPath(); c.moveTo(x + ux * wt, top + g.ch * 0.05); c.lineTo(x + ux * wb, bot); c.stroke(); }
      fillP(c, cc => cc.ellipse(x, top + g.ch * 0.035, wt * 0.95, g.ch * 0.022, 0, 0, TAU), lin(c, x - wt, 0, x + wt, 0, ['#050302', '#2a2420', '#0a0806']));
      c.fillStyle = '#120c08'; c.fillRect(x - wt * 0.85, top, wt * 1.7, g.ch * 0.016);
      c.fillStyle = 'rgba(255,180,110,0.18)'; c.fillRect(x - wt * 0.85, top + g.ch * 0.014, wt * 1.7, g.ch * 0.003);
      c.fillStyle = '#1a0e08'; c.fillRect(x - wb * 0.75, bot - g.ch * 0.012, wb * 1.5, g.ch * 0.012); }
    // torch brackets on the two inner columns
    for (const [tx, ty] of IH_TORCH) { const x = W * tx, y = Y(ty); c.fillStyle = '#1a0e06'; c.fillRect(x - 2 * K, y, 4 * K, g.ch * 0.05); c.fillStyle = '#3a2412'; c.beginPath(); c.moveTo(x - 6 * K, y); c.lineTo(x + 6 * K, y); c.lineTo(x + 3 * K, y + 10 * K); c.lineTo(x - 3 * K, y + 10 * K); c.fill(); }
    // the floor: painted plaster squares in perspective
    c.fillStyle = lin(c, 0, fl, 0, g.bot, ['#4a2a18', '#7a4a2a', '#5a3420']); c.fillRect(0, fl, W, g.bot - fl + 2);
    const rows = []; for (let k = 0; k < 40; k++) { const y = vy + (g.bot - vy) / (1 + k * 0.32); if (y < fl) break; rows.push(y); } rows.push(fl);
    const colX = (xb, y) => vx + (xb - vx) * (y - vy) / (g.bot - vy);
    for (let r = 0; r < rows.length - 1; r++) for (let i = -14; i < 14; i++) { if ((i + r) % 2) continue; const y0 = rows[r], y1 = rows[r + 1], xa = vx + i * W * 0.09, xb = vx + (i + 1) * W * 0.09;
      c.fillStyle = 'rgba(150,60,30,0.18)'; c.beginPath(); c.moveTo(colX(xa, y0), y0); c.lineTo(colX(xb, y0), y0); c.lineTo(colX(xb, y1), y1); c.lineTo(colX(xa, y1), y1); c.fill(); }
    c.strokeStyle = 'rgba(30,14,6,0.4)'; c.lineWidth = K; for (const y of rows) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (let i = -14; i <= 14; i++) { const xb = vx + i * W * 0.09; c.beginPath(); c.moveTo(colX(xb, fl), fl); c.lineTo(xb, g.bot); c.stroke(); }
    for (let i = 0; i < 2600; i++) { const y = fl + rnd() ** 0.7 * (g.bot - fl); c.fillStyle = rnd() < 0.5 ? 'rgba(20,8,2,0.12)' : 'rgba(255,210,150,0.06)'; c.fillRect(rnd() * W, y, (1 + rnd() * 3) * K, K); }
    // the feast table under a purple cloth, gold meander hem
    const tt = Y(0.535), tb = Y(0.61), ty = Y(0.548);
    c.fillStyle = lin(c, 0, tt, 0, tb, ['#2a0e26', '#4a1a3a', '#2a0a20']); c.fillRect(W * 0.01, tt, W * 0.98, tb - tt);
    c.fillStyle = '#5a2448'; c.fillRect(W * 0.01, tt, W * 0.98, ty - tt);
    for (let x = W * 0.01; x < W * 0.99; x += W * 0.03) { c.fillStyle = 'rgba(10,0,10,0.3)'; c.fillRect(x, ty, W * 0.008, tb - ty); }
    c.fillStyle = '#b08040'; c.fillRect(W * 0.01, tb - g.ch * 0.016, W * 0.98, g.ch * 0.004); c.fillRect(W * 0.01, tb - g.ch * 0.006, W * 0.98, g.ch * 0.003);
    c.fillStyle = lin(c, 0, tb, 0, tb + g.ch * 0.03, ['rgba(10,4,2,0.65)', 'rgba(10,4,2,0)']); c.fillRect(0, tb, W, g.ch * 0.03);
    // spilled wine from an overturned cup
    c.fillStyle = 'rgba(60,4,14,0.85)'; c.beginPath(); c.ellipse(W * 0.79, ty - g.ch * 0.004, W * 0.025, g.ch * 0.005, 0, 0, TAU); c.fill(); c.fillRect(W * 0.795, ty, W * 0.004, g.ch * 0.03);
    // on the table
    const platter = (x, w, fill) => { c.fillStyle = rad(c, x, tt, 0, w, ['#e0b070', '#8a5a24']); c.beginPath(); c.ellipse(x, tt + g.ch * 0.004, w, g.ch * 0.007, 0, 0, TAU); c.fill(); fill(x, w); };
    const bread = (x, w) => { for (let k = 0; k < 3; k++) { const bx = x + (k - 1) * w * 0.5; fillP(c, cc => cc.ellipse(bx, tt - g.ch * 0.005, w * 0.32, g.ch * 0.011, 0, Math.PI, TAU), rad(c, bx - w * 0.1, tt - g.ch * 0.012, 0, w * 0.4, ['#f0b060', '#9a5420', '#5a2e10'])); } };
    const roast = (x, w) => { fillP(c, cc => { cc.ellipse(x, tt - g.ch * 0.008, w * 0.7, g.ch * 0.015, 0, Math.PI, TAU); }, rad(c, x - w * 0.2, tt - g.ch * 0.02, 0, w, ['#d08040', '#7a3010', '#3a1406'])); c.strokeStyle = '#e8d8c0'; c.lineWidth = 2 * K; c.beginPath(); c.moveTo(x + w * 0.5, tt - g.ch * 0.01); c.lineTo(x + w * 0.85, tt - g.ch * 0.022); c.stroke(); };
    const grapes = (x) => { for (let k = 0; k < 14; k++) { const gx = x + (rnd() - 0.5) * g.ch * 0.022, gy = tt - g.ch * 0.004 - rnd() * g.ch * 0.02; fillP(c, cc => cc.arc(gx, gy, g.ch * 0.0045, 0, TAU), rad(c, gx - 1, gy - 1, 0, g.ch * 0.005, ['#a080c0', '#3a1a4a'])); } };
    const lamp = x => { fillP(c, cc => cc.ellipse(x, tt - g.ch * 0.004, g.ch * 0.013, g.ch * 0.005, 0, 0, TAU), '#8a5a2a'); };
    const vase = (x, h, k) => ihVase(c, W * x, tt + g.ch * 0.002, g.ch * h, k, rnd);
    vase(0.06, 0.075, 'krater'); platter(W * 0.115, W * 0.02, bread); vase(0.16, 0.02, 'kylix'); vase(0.205, 0.06, 'amphora'); platter(W * 0.28, W * 0.024, roast); grapes(W * 0.32); vase(0.355, 0.02, 'kylix'); lamp(W * 0.385);
    vase(0.44, 0.07, 'krater'); platter(W * 0.5, W * 0.022, bread); grapes(W * 0.54); vase(0.57, 0.02, 'kylix'); lamp(W * 0.6);
    vase(0.64, 0.075, 'krater'); platter(W * 0.7, W * 0.024, roast); grapes(W * 0.735); vase(0.86, 0.06, 'amphora'); platter(W * 0.91, W * 0.02, bread); vase(0.95, 0.02, 'kylix');
    { const x = W * 0.775, y = tt - g.ch * 0.008, h = g.ch * 0.02; c.save(); c.translate(x, y); c.rotate(-1.35); ihVase(c, 0, h * 0.4, h, 'kylix', rnd); c.restore(); } // the overturned cup
    // amphorae standing on the floor at the ends of the table
    ihVase(c, W * 0.025, Y(0.65), g.ch * 0.11, 'amphora', rnd); ihVase(c, W * 0.975, Y(0.65), g.ch * 0.11, 'amphora', rnd);
    // tripod braziers
    for (const [bx, by] of IH_FIRE) { const x = W * bx, y = Y(by), r = g.ch * 0.035;
      c.strokeStyle = '#2a1608'; c.lineWidth = 3 * K; for (const s of [-1, 0, 1]) { c.beginPath(); c.moveTo(x + s * r * 0.6, y + r * 0.2); c.lineTo(x + s * r * 1.1, Y(0.665)); c.stroke(); }
      fillP(c, cc => { cc.moveTo(x - r * 1.1, y - r * 0.3); cc.quadraticCurveTo(x, y + r * 0.9, x + r * 1.1, y - r * 0.3); cc.closePath(); }, lin(c, x - r, 0, x + r, 0, ['#3a2008', '#d8a050', '#7a4a18', '#2a1606']));
      fillP(c, cc => cc.ellipse(x, y - r * 0.3, r * 1.1, r * 0.22, 0, 0, TAU), rad(c, x, y - r * 0.3, 0, r, ['#fff0b0', '#ff8a2a', '#6a1a04']));
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(x, Y(0.667), r * 1.4, g.ch * 0.006, 0, 0, TAU); c.fill(); }
    // firelight baked on the walls and floor, darkness in the corners
    c.globalCompositeOperation = 'lighter';
    for (const [bx, by] of [...IH_FIRE, ...IH_TORCH]) { glow(c, W * bx, Y(by - 0.04), g.ch * 0.42, '#ff7a2a', 0.16); glow(c, W * bx, Y(by - 0.03), g.ch * 0.14, '#ffc070', 0.14); }
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = rad(c, vx, Y(0.55), g.ch * 0.4, W * 0.75, ['rgba(8,3,1,0)', 'rgba(8,3,1,0.6)']); c.fillRect(0, 0, W, g.H);
    c.fillStyle = lin(c, 0, g.top, 0, Y(0.2), ['rgba(6,2,0,0.6)', 'rgba(6,2,0,0)']); c.fillRect(0, g.top, W, Y(0.2) - g.top);
    // smoke haze under the beams
    for (let i = 0; i < 40; i++) { const x = rnd() * W, y = Y(0.05 + rnd() * 0.15), r = g.ch * (0.05 + rnd() * 0.1); c.fillStyle = rad(c, x, y, 0, r, ['rgba(90,60,40,0.12)', 'rgba(90,60,40,0)']); c.fillRect(x - r, y - r, r * 2, r * 2); }
  }
  /* The bow of Odysseus: a big double-curved horn bow, held at its grip by one hand; the other bends the upper limb and walks
     the string's loop up to the nock until it slips on and the bow snaps to its brace; then plucks the string, which sings. */
  const OB = { gx: 0.2, gy: 0.816, L: 0.815, pk: 0.3, k: 1.5 }; // grip (× W, × picture height); limb length (× picture height); pluck point along the string; thickness scale
  function obLimb(g, s, b, up) { // a point on the limb's centreline: s 0 at the grip → 1 at the tip; b 0 unstrung (reflexed) → 1 braced
    // the limb runs straight and centred through the grip, and only starts to curve where it leaves the collar
    const L = g.ch * OB.L, s0 = (0.05 * OB.k * 1.25) / OB.L, q = s <= s0 ? 0 : (s - s0) / (1 - s0), xu = -L * 0.3 * q * q, xb = L * (-0.11 * Math.sin(Math.PI * 0.9 * q) * Math.min(1, q / 0.08) + 0.2 * q ** 3);
    return [g.W * OB.gx + lerp(xu, xb, b), g.top + g.ch * OB.gy + (up ? -1 : 1) * L * s * (1 - 0.06 * b)];
  }
  function obDrawBow(c, g, b) { // the limbs, horn nocks and the wrapped grip, for brace b
    const K = g.K, ch = g.ch, N = 36;
    for (const up of [true, false]) {
      const pts = [], wid = s => ch * OB.k * (s < 0.1 ? 0.04 : lerp(0.038, 0.013, ((s - 0.1) / 0.9) ** 0.8));
      for (let i = 0; i <= N; i++) { const s = i / N, p = obLimb(g, s, b, up), q = obLimb(g, Math.min(1, s + 0.01), b, up), p0 = obLimb(g, Math.max(0, s - 0.01), b, up), a = Math.atan2(q[1] - p0[1], q[0] - p0[0]); pts.push([p[0], p[1], -Math.sin(a), Math.cos(a), wid(s) / 2]); }
      const limb = cc => { pts.forEach(([x, y, nx, ny, w], i) => i ? cc.lineTo(x + nx * w, y + ny * w) : cc.moveTo(x + nx * w, y + ny * w)); for (let i = N; i >= 0; i--) { const [x, y, nx, ny, w] = pts[i]; cc.lineTo(x - nx * w, y - ny * w); } cc.closePath(); };
      drop(c, limb, 'rgba(0,0,0,0.55)', 12 * K, 6 * K, 8 * K);
      const gx = g.W * OB.gx, L = ch * OB.L;
      fillP(c, limb, lin(c, gx - L * 0.32, 0, gx + L * 0.2, 0, ['#120804', '#3a1e0c', '#6a3e1a', '#2a1408']));
      // sinew backing, a horn belly, a lacquer sheen catching the fire
      c.lineCap = 'round';
      for (const [off, col, lw] of [[-0.35, 'rgba(200,160,110,0.55)', 1.6], [0.3, 'rgba(20,8,2,0.7)', 1.4], [-0.1, 'rgba(255,200,140,0.35)', 1]]) { c.strokeStyle = col; c.lineWidth = lw * K; c.beginPath(); pts.forEach(([x, y, nx, ny, w], i) => { const px = x + nx * w * off * 2, py = y + ny * w * off * 2; i ? c.lineTo(px, py) : c.moveTo(px, py); }); c.stroke(); }
      for (let k = 1; k < 6; k++) { const [x, y, nx, ny, w] = pts[(k * 6) | 0]; c.strokeStyle = 'rgba(210,160,80,0.8)'; c.lineWidth = 1.6 * K; c.beginPath(); c.moveTo(x + nx * w, y + ny * w); c.lineTo(x - nx * w, y - ny * w); c.stroke(); } // bronze binding
      // the horn nock, curling toward the string
      const [tx, ty, tnx, tny] = pts[N], d = up ? -1 : 1, hk = ch * 0.03 * OB.k;
      c.strokeStyle = '#1a0e06'; c.lineWidth = ch * 0.008 * OB.k; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + hk * 0.1, ty + d * hk, tx + hk * 0.7, ty + d * hk * 0.9); c.stroke();
      c.strokeStyle = 'rgba(230,200,150,0.6)'; c.lineWidth = 1.2 * K; c.beginPath(); c.moveTo(tx - 1, ty); c.quadraticCurveTo(tx + hk * 0.05, ty + d * hk * 0.95, tx + hk * 0.7, ty + d * hk * 0.85); c.stroke();
    }
    // the grip: a slim, waisted riser that flows into both limbs, wrapped in leather thong between thin bronze collars,
    // shaded round like a cylinder, with a small horn arrow-rest on the string side
    const gx = g.W * OB.gx, gy = g.top + ch * OB.gy, gh = ch * 0.05 * OB.k, gw = ch * 0.046 * OB.k, wst = gw * 0.88; // a touch wider than the limbs' base, so it caps them cleanly
    const grip = cc => { cc.moveTo(gx - gw / 2, gy - gh * 1.25); cc.bezierCurveTo(gx - gw * 0.55, gy - gh * 0.5, gx - wst / 2, gy - gh * 0.2, gx - wst / 2, gy); cc.bezierCurveTo(gx - wst / 2, gy + gh * 0.2, gx - gw * 0.55, gy + gh * 0.5, gx - gw / 2, gy + gh * 1.25);
      cc.lineTo(gx + gw / 2, gy + gh * 1.25); cc.bezierCurveTo(gx + gw * 0.55, gy + gh * 0.5, gx + wst / 2, gy + gh * 0.2, gx + wst / 2, gy); cc.bezierCurveTo(gx + wst / 2, gy - gh * 0.2, gx + gw * 0.55, gy - gh * 0.5, gx + gw / 2, gy - gh * 1.25); cc.closePath(); };
    drop(c, grip, 'rgba(0,0,0,0.5)', 10 * K, 5 * K, 6 * K);
    fillP(c, grip, lin(c, gx - gw / 2, 0, gx + gw / 2, 0, ['#1c0c05', '#5a3018', [0.38, '#8a5228'], [0.55, '#5e3418'], '#1a0a04']));
    within(c, grip, cc => { // the thong wrapping: diagonal turns, each with a lit upper edge and a shadowed lower one
      const step = gh * 0.19, tilt = gw * 0.5;
      for (let y = gy - gh * 1.05; y < gy + gh * 1.1; y += step) {
        cc.strokeStyle = 'rgba(10,4,1,0.5)'; cc.lineWidth = Math.max(1, step * 0.18); cc.beginPath(); cc.moveTo(gx - gw, y + tilt * 0.5); cc.lineTo(gx + gw, y - tilt * 0.5); cc.stroke();
        cc.strokeStyle = 'rgba(255,190,120,0.16)'; cc.lineWidth = Math.max(0.6, step * 0.14); cc.beginPath(); cc.moveTo(gx - gw, y + tilt * 0.5 - step * 0.3); cc.lineTo(gx + gw, y - tilt * 0.5 - step * 0.3); cc.stroke();
      }
      cc.fillStyle = lin(cc, gx - gw / 2, 0, gx + gw / 2, 0, ['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', [0.4, 'rgba(255,200,140,0.14)'], 'rgba(0,0,0,0)', 'rgba(0,0,0,0.45)']); cc.fillRect(gx - gw, gy - gh * 1.4, gw * 2, gh * 2.8); // roundness
    });
    for (const y of [gy - gh * 1.2, gy + gh * 1.2]) { // bronze collars, rounded, a hot line of firelight on each
      const cw = gw * 1.12, chh = ch * 0.0075;
      fillP(c, cc => { cc.moveTo(gx - cw / 2, y - chh / 2); cc.quadraticCurveTo(gx, y - chh * 1.1, gx + cw / 2, y - chh / 2); cc.lineTo(gx + cw / 2, y + chh / 2); cc.quadraticCurveTo(gx, y + chh * 0.1, gx - cw / 2, y + chh / 2); cc.closePath(); },
        lin(c, gx - cw / 2, 0, gx + cw / 2, 0, ['#3a2008', '#a87028', [0.42, '#ffe0a0'], '#9a6420', '#2a1606']));
    }
    // the arrow-rest: a small horn shelf on the string side
    const ry = gy - gh * 0.62; fillP(c, cc => { cc.moveTo(gx + wst / 2 - 1, ry - ch * 0.006); cc.quadraticCurveTo(gx + gw * 0.95, ry - ch * 0.004, gx + gw * 0.9, ry + ch * 0.004); cc.lineTo(gx + wst / 2 - 1, ry + ch * 0.006); cc.closePath(); }, lin(c, 0, ry - ch * 0.006, 0, ry + ch * 0.006, ['#e8d0a0', '#8a6a40', '#3a2410']));
  }
  function obString(c, g, T, B, P, vib) { // the string from T to B through the plucked point P; vib: its vibration envelope (px)
    const K = g.K, ctl = (px, py) => [2 * px - (T[0] + B[0]) / 2, 2 * py - (T[1] + B[1]) / 2];
    const line = (dx, col, lw) => { const [cx, cy] = ctl(P[0] + dx, P[1]); c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(...T); c.quadraticCurveTo(cx, cy, ...B); c.stroke(); };
    if (vib > 0.5) { // a singing string blurs into a lens
      c.save(); const [c1x, c1y] = ctl(P[0] + vib, P[1]), [c2x, c2y] = ctl(P[0] - vib, P[1]);
      c.beginPath(); c.moveTo(...T); c.quadraticCurveTo(c1x, c1y, ...B); c.quadraticCurveTo(c2x, c2y, ...T); c.fillStyle = 'rgba(240,220,180,0.08)'; c.fill(); c.restore();
      line(vib, 'rgba(240,220,180,0.3)', 0.8 * K); line(-vib, 'rgba(240,220,180,0.3)', 0.8 * K); }
    line(0, 'rgba(10,6,2,0.6)', 3.4 * K); line(0, '#d8c8a0', 1.8 * K);
  }
  const obEase = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
  def('bowOfOdysseus', (A, o) => {
    const art = Art(A); let t = 0, next = o.first ?? 2.5, cyc = null, warm = 0;
    const glowL = letterGlow('fx-bronze', { halo: '#ffb050', fill: '#ffe2b0', blur: 14, width: 40 });
    if (import.meta.env?.DEV) { window.__bow = () => { next = 0; cyc = null; }; window.__bowAt = a => { cyc = { a, frozen: true }; }; window.__bowS = () => cyc; }
    // the bow is already strung and plays itself: a gleam runs down the string to the nocking point, the string
    // draws back on its own as if by an unseen hand, lets go, and sings
    const T_G = 0.9, T_P = 1.6, T_END = 5.6;
    const S = (g, a) => {
      let pull = 0, vib = 0, sing = -1, gleam = -1;
      if (a < T_G) gleam = obEase(a / T_G);
      else if (a < T_P) pull = g.ch * 0.07 * obEase((a - T_G) / (T_P - T_G));
      else { sing = a - T_P; vib = g.ch * 0.026 * Math.exp(-sing * 2.4); }
      return { b: 1, loop: 1, strung: true, hand: null, pull, vib, sing, gleam };
    };
    const lerpP = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
    return {
      update(dt) {
        t += dt; warm = Math.max(0, warm - dt * 0.5); const g = G(A);
        if (!cyc && !this.ending && (next = Math.max(0, next - dt)) <= 0 && this.fa > 0.95) { next = R(7, 9); cyc = { a: 0 }; }
        if (cyc) { if (!cyc.frozen) cyc.a += dt; const st = S(g, cyc.a);
          if (!cyc.sang && cyc.a >= T_P) { cyc.sang = true; warm = 1; const pp = lerpP(obLimb(g, 1, 1, true), obLimb(g, 1, 1, false), OB.pk); A.burst?.(pp[0] + g.ch * 0.02, pp[1], { c: ['#ffe0a0', '#fff2d0', '#ffb050'], n: [10, 16], g: 60, speed: [40, 180], life: [0.4, 0.9], size: [1.2, 2.4] }); }
          const hum = st.sing >= 0 ? Math.exp(-st.sing * 1.6) : 0;
          glowL?.set(Math.max(warm * 0.5, hum * (0.55 + 0.45 * Math.cos(cyc.a * TAU * 7))) * this.fa, Math.max(0, hum * 1.3 - 0.35) * this.fa);
          if (cyc.a > T_END && !cyc.frozen) cyc = null; }
        else glowL?.set(warm * 0.5 * this.fa, 0);
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, tag = `${g.top | 0}`, Y = v => g.top + v * g.ch;
        c.globalAlpha = f;
        // the hall, far out of focus
        const hall = art('hall', g.W, g.H, cc => paintIthacaHall(cc, g), tag);
        c.drawImage(art('hall-dof', g.W, g.H, cc => { cc.filter = `blur(${(9 * K).toFixed(1)}px)`; cc.drawImage(hall, -g.W * 0.02, -g.H * 0.02, g.W * 1.04, g.H * 1.04); cc.filter = 'none';
          cc.fillStyle = 'rgba(14,6,2,0.28)'; cc.fillRect(0, 0, g.W, g.H); }, tag), 0, 0, g.W, g.H);
        // the fires as bokeh
        c.globalCompositeOperation = 'lighter';
        for (const [i, [bx, by]] of [...IH_FIRE, ...IH_TORCH].entries()) { const fl = 0.75 + 0.15 * Math.sin(t * 8.3 + i * 2) + 0.1 * Math.sin(t * 21 + i * 5), x = g.W * bx, y = Y(by - (i < 2 ? 0.05 : 0.02)), r = g.ch * (i < 2 ? 0.05 : 0.028);
          glow(c, x, y, g.ch * (i < 2 ? 0.3 : 0.16), '#ff8a3a', (i < 2 ? 0.26 : 0.2) * fl * f);
          c.fillStyle = rad(c, x, y, 0, r, [`rgba(255,220,150,${0.55 * fl * f})`, [0.85, `rgba(255,170,80,${0.4 * fl * f})`], 'rgba(255,140,60,0)']); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
        for (let i = 0; i < 14; i++) { const ph = (t * 0.05 + i * 0.137) % 1, x = g.W * ((i * 0.381 + Math.sin(t * 0.2 + i) * 0.02) % 1), y = Y(0.7 - ph * 0.6), r = g.ch * (0.008 + (i % 4) * 0.004), a = Math.sin(ph * Math.PI) * (0.25 + 0.2 * Math.sin(t * 3 + i));
          c.fillStyle = rad(c, x, y, 0, r, [`rgba(255,190,110,${a * f})`, [0.8, `rgba(255,160,80,${a * 0.6 * f})`], 'rgba(255,140,60,0)']); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
        c.globalCompositeOperation = 'source-over';
        // the bow and its string (no hands: it plays itself)
        const st = cyc ? S(g, cyc.a) : { b: 1, loop: 1, strung: true, hand: null, pull: 0, vib: 0, sing: -1, gleam: -1 };
        const Bt = obLimb(g, 1, st.b, false), T = st.strung ? obLimb(g, 1, st.b, true) : obLimb(g, st.loop, st.b, true);
        if (!st.strung) { const d = Math.hypot(T[0] - Bt[0], T[1] - Bt[1]), slack = Math.sqrt(Math.max(0, (g.ch * OB.L * 1.92) ** 2 - d * d)) * 0.35; // the loose string hangs off the limb
          const m = lerpP(T, Bt, 0.5); obString(c, g, T, Bt, [m[0] + slack * 0.6 + Math.sin(t * 1.3) * K, m[1]], 0); }
        obDrawBow(c, g, st.b);
        if (st.strung) { const pp = lerpP(T, Bt, OB.pk), P = [pp[0] + st.pull + (st.sing >= 0 ? st.vib * Math.cos(st.sing * TAU * 9) * 0.6 : 0), pp[1]]; obString(c, g, T, Bt, P, st.vib); }
        else if (st.loop > 0.66 || cyc) { c.strokeStyle = '#d8c8a0'; c.lineWidth = 1.6 * K; c.beginPath(); c.ellipse(T[0] + g.ch * 0.004, T[1], g.ch * 0.012, g.ch * 0.008, 0, 0, TAU); c.stroke(); } // the loop
        { // the unseen hand: a gleam running down the string, then a warm knot of light drawing it back
          const pp = lerpP(T, Bt, OB.pk); c.globalCompositeOperation = 'lighter';
          if (st.gleam >= 0) { const q = lerpP(T, pp, st.gleam), a = Math.sin(st.gleam * Math.PI) * 0.6 + 0.4 * st.gleam; glow(c, q[0], q[1], g.ch * 0.05, '#ffc070', 0.5 * a * f); glow(c, q[0], q[1], g.ch * 0.012, '#fff6e0', 0.9 * a * f); }
          if (st.pull > 0 || (st.sing >= 0 && st.sing < 0.25)) { const k = st.pull > 0 ? st.pull / (g.ch * 0.07) : 1 - st.sing / 0.25, x = pp[0] + st.pull, y = pp[1];
            glow(c, x, y, g.ch * (0.05 + 0.05 * k), '#ffb050', 0.55 * k * f); glow(c, x, y, g.ch * 0.014, '#fff6e0', k * f); }
          c.globalCompositeOperation = 'source-over'; }
        // the string's song: rings of sound rolling out from the monogram, and ripples off the string toward it
        if (st.sing >= 0) { const m = logoMap(), pa = st.sing; c.globalCompositeOperation = 'lighter';
          if (m) for (let k = 0; k < 6; k++) { const ak = pa - k * 0.16; if (ak <= 0 || ak > 1.5) continue; const q = ak / 1.5, r = m.h * (0.42 + ak * 0.85), al = (1 - q) ** 2 * f * (1 - k * 0.1);
            c.strokeStyle = `rgba(255,170,80,${0.4 * al})`; c.lineWidth = (6 - 4 * q) * K; c.beginPath(); c.ellipse(m.cx, m.cy, r * 1.12, r, 0, 0, TAU); c.stroke();
            c.strokeStyle = `rgba(255,236,200,${0.55 * al})`; c.lineWidth = 1.2 * K; c.stroke(); }
          const pp = lerpP(T, Bt, OB.pk); for (let k = 0; k < 4; k++) { const ak = pa - k * 0.12; if (ak <= 0 || ak > 0.9) continue; const r = g.ch * (0.04 + ak * 0.5), al = (1 - ak / 0.9) ** 2 * 0.5 * f;
            c.strokeStyle = `rgba(255,210,150,${al})`; c.lineWidth = 1.5 * K; c.beginPath(); c.arc(pp[0], pp[1], r, -0.55, 0.55); c.stroke(); }
          c.globalCompositeOperation = 'source-over'; }
        c.globalAlpha = 1;
      },
      dispose() { glowL?.remove(); },
    };
  });

  export { HEROES };
