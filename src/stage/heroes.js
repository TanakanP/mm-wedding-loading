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
     3  About Time — rain on the window, the wedding's lights beyond it
     ================================================================= */
  def('rainGlass', A => {
    let t = 0, dropImg = null; const art = Art(A); const drops = [], runs = [], lights = [];
    for (let i = 0; i < 14; i++) lights.push({ u: (i + 0.5) / 14, c: pick(['#ffcf8a', '#ffb070', '#ffe2b0', '#ff9a7a']), ph: R(0, TAU) });
    const blobs = Array.from({ length: 9 }, () => ({ u: R(0.02, 0.98), v: R(0.35, 1), r: R(0.05, 0.11), c: pick(['#ffb070', '#ffcf8a', '#ff8a6a']), ph: R(0, TAU), sp: R(-0.004, 0.004) }));
    const addDrop = (u, v, r) => drops.push({ u, v, r });
    for (let i = 0; i < 170; i++) addDrop(Math.random(), Math.random(), R(1.6, 6.5));
    const newRun = top => ({ u: Math.random(), v: top ? R(-0.1, 0) : R(0, 0.6), r: R(5, 9), vy: 0, pause: R(0, 1.5), trail: [] });
    for (let i = 0; i < 7; i++) runs.push(newRun(false));
    function makeDrop() { // a water drop on glass is a tiny lens: dark rim, the lights beyond flipped into a bright lower crescent
      return offscreen(128, 128, (c) => {
        let gr = c.createRadialGradient(64, 70, 4, 64, 64, 62);
        gr.addColorStop(0, 'rgba(255,214,160,0.55)'); gr.addColorStop(0.55, 'rgba(120,80,70,0.35)'); gr.addColorStop(0.86, 'rgba(10,6,10,0.55)'); gr.addColorStop(1, 'rgba(10,6,10,0)');
        c.fillStyle = gr; c.beginPath(); c.ellipse(64, 64, 58, 62, 0, 0, TAU); c.fill();
        gr = c.createRadialGradient(64, 92, 2, 64, 88, 34); gr.addColorStop(0, 'rgba(255,236,190,0.95)'); gr.addColorStop(0.6, 'rgba(255,170,110,0.4)'); gr.addColorStop(1, 'rgba(255,170,110,0)');
        c.fillStyle = gr; c.beginPath(); c.ellipse(64, 90, 40, 22, 0, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(255,220,180,0.35)'; c.lineWidth = 3; c.beginPath(); c.ellipse(64, 66, 52, 56, 0, Math.PI * 0.2, Math.PI * 0.8); c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.95)'; c.beginPath(); c.ellipse(46, 38, 11, 8, -0.6, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(80, 34, 5, 3, 0.4, 0, TAU); c.fill();
      });
    }
    /* condensation on the pane (a soft, uneven haze) and the window frame round the edges */
    function paintHaze(c, w, h) {
      const rnd = rng(179);
      c.fillStyle = 'rgba(200,190,200,0.06)'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { const x = rnd() * w, y = rnd() * h, r = h * (0.03 + rnd() * 0.08); c.fillStyle = rad(c, x, y, 0, r, ['rgba(210,200,210,0.05)', 'rgba(210,200,210,0)']); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
      speckle(c, rnd, 0, 0, w, h, (w * h) / 90, ['rgba(255,240,230,0.07)', 'rgba(255,240,230,0.04)'], 0.4, 1.2);
    }
    function paintFrame(c, g) {
      const fw = g.W * 0.045, sill = g.ch * 0.07;
      for (const sd of [-1, 1]) {
        const x0 = sd < 0 ? 0 : g.W - fw, P = c => c.rect(x0, g.top, fw, g.ch);
        fillP(c, P, lin(c, x0, 0, x0 + fw, 0, sd < 0 ? ['#0c0806', '#1e140e', '#3a2618'] : ['#3a2618', '#1e140e', '#0c0806']));
        c.fillStyle = lin(c, x0, 0, x0 + fw, 0, sd < 0 ? ['rgba(255,170,100,0)', 'rgba(255,170,100,0.25)'] : ['rgba(255,170,100,0.25)', 'rgba(255,170,100,0)']); c.fillRect(sd < 0 ? x0 + fw * 0.8 : x0, g.top, fw * 0.2, g.ch);
      }
      const P = c => c.rect(0, g.bot - sill, g.W, sill);
      fillP(c, P, lin(c, 0, g.bot - sill, 0, g.bot, ['#4a3020', '#2a1a10', '#0c0806']));
      c.fillStyle = 'rgba(255,190,130,0.3)'; c.fillRect(0, g.bot - sill, g.W, Math.max(1, sill * 0.06));
      contact(c, g.cx, g.bot - sill, g.W * 0.6, sill * 0.3, 0.3);
    }
    return {
      update(dt) {
        t += dt; const g = G(A);
        for (const b of blobs) { b.u += b.sp * dt; b.ph += dt * 0.5; }
        for (const r of runs) {
          if (r.pause > 0) { r.pause -= dt; continue; }
          r.vy = Math.min(r.vy + dt * 0.6, R(0.12, 0.28)); r.v += r.vy * dt; r.u += Math.sin(t * 3 + r.r) * 0.0006;
          if (Math.random() < dt * 0.8) r.pause = R(0.1, 0.6), r.vy *= 0.3;
          r.trail.push([r.u, r.v]); if (r.trail.length > 90) r.trail.shift();
          if (Math.random() < dt * 4) addDrop(r.u + R(-0.002, 0.002), r.v - 0.01, r.r * R(0.25, 0.45));
          for (let i = drops.length - 1; i >= 0; i--) { // absorb drops in its path
            const d = drops[i], dx = (d.u - r.u) * g.W, dy = (d.v - r.v) * g.ch;
            if (dx * dx + dy * dy < (r.r + d.r) * (r.r + d.r) * g.K * g.K) { drops.splice(i, 1); r.r = Math.min(11, r.r + 0.15); }
          }
          if (r.v > 1.05) Object.assign(r, newRun(true));
        }
        if (drops.length < 190 && Math.random() < dt * 14) addDrop(Math.random(), Math.random(), R(1.6, 6));
        while (drops.length > 240) drops.shift();
      },
      draw() {
        const g = G(A), c = pen(A, 'lighter'), f = this.fa, K = g.K;
        dropImg = dropImg || makeDrop();
        const haze = art('haze', g.W, g.ch, paintHaze), frame = art('frame', g.W, g.ch, c => { c.translate(0, -g.top); paintFrame(c, g); }, `${g.top | 0}`);
        // the marquee's string lights and warm bokeh, out of focus beyond the glass
        for (const b of blobs) glow(c, b.u * g.W, g.top + b.v * g.ch, b.r * g.ch * 2, b.c, 0.12 * f * (0.7 + 0.3 * Math.sin(b.ph)));
        const bulb = A.sprite({ s: 'bokeh', c: '#ffd59a' }, 128);
        for (const [row, y0, sag] of [[0, 0.06, 0.1], [1, 0.16, 0.12]]) {
          for (const l of lights) {
            const u = (l.u + row * 0.035) % 1, x = u * g.W, y = g.top + g.ch * (y0 + sag * 4 * u * (1 - u));
            c.globalAlpha = f * (0.55 + 0.25 * Math.sin(t * 1.3 + l.ph + row)); blit(c, bulb, x, y, g.ch * (0.05 + row * 0.012));
            glow(c, x, y, g.ch * 0.06, l.c, 0.12 * f);
          }
        }
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f; c.drawImage(haze, 0, g.top, g.W, g.ch); c.globalAlpha = 1;
        // wet streaks left by running drops: clear paths through the haze
        c.lineCap = 'round';
        for (const r of runs) {
          if (r.trail.length < 2) continue;
          c.strokeStyle = `rgba(20,12,16,${0.18 * f})`; c.lineWidth = r.r * 1.1 * K;
          c.beginPath(); r.trail.forEach(([u, v], i) => (i ? c.lineTo(u * g.W, g.top + v * g.ch) : c.moveTo(u * g.W, g.top + v * g.ch))); c.stroke();
        }
        for (const d of drops) {
          const x = d.u * g.W, y = g.top + d.v * g.ch, r = d.r * K;
          if (y < g.top || y > g.bot || inLogo(A, x, y, 0.9)) continue;
          c.globalAlpha = f; c.drawImage(dropImg, x - r, y - r, r * 2, r * 2);
        }
        for (const r of runs) {
          const x = r.u * g.W, y = g.top + r.v * g.ch, rr = r.r * K;
          if (y < g.top - 20) continue;
          c.globalAlpha = f; c.drawImage(dropImg, x - rr, y - rr * 1.25, rr * 2, rr * 2.5);
        }
        c.globalAlpha = f; c.drawImage(frame, 0, g.top, g.W, g.ch);
        c.globalAlpha = 1;
      },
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
  function paintRose(c, x, y, r) {
    // sepals curling down under the bloom
    for (const [a, l] of [[-2.3, 0.55], [-0.8, 0.55], [-1.55, 0.4], [-2.9, 0.42], [-0.25, 0.42]]) {
      c.save(); c.translate(x, y + r * 0.42); c.rotate(-a - Math.PI / 2);
      c.beginPath(); c.moveTo(-r * 0.07, 0); c.quadraticCurveTo(-r * 0.06, r * l * 0.6, r * 0.04, r * l); c.quadraticCurveTo(r * 0.02, r * l * 0.5, r * 0.07, 0); c.closePath();
      c.fillStyle = lin(c, -r * 0.07, 0, r * 0.07, 0, ['#0e2a10', '#3a7a30', '#163a16']); c.fill(); c.restore();
    }
    for (let i = 0; i < 5; i++) { const a = -0.72 + i * 0.36; rosePetal(c, x + Math.sin(a) * r * 0.26, y + r * 0.3, r * 0.38, r * 1.1, a * 0.85, RED.back, 0.7); }
    for (const sd of [-1, 1]) rosePetal(c, x + sd * r * 0.26, y + r * 0.46, r * 0.36, r * 0.74, sd * 1.12, RED.mid, 1.1); // outer petals curling away
    for (const [dx, a, w, h] of [[-0.2, -0.32, 0.4, 0.98], [0.22, 0.36, 0.4, 0.95], [0, 0.04, 0.38, 0.92]]) rosePetal(c, x + dx * r, y + r * 0.36, r * w, r * h, a, RED.mid);
    // the heart: a tight spiral of petals
    c.save(); c.translate(x, y - r * 0.5);
    c.fillStyle = rad(c, 0, 0, 0, r * 0.3, ['#1a0004', '#4a0010', '#8a0c22']); c.beginPath(); c.ellipse(0, 0, r * 0.3, r * 0.12, 0, 0, TAU); c.fill();
    for (let i = 0; i < 3; i++) {
      const k = 1 - i * 0.28;
      c.strokeStyle = i ? '#e0485e' : '#ff8a9a'; c.lineWidth = r * 0.035 * k;
      c.beginPath(); c.ellipse(r * 0.03 * i, r * 0.01 * i, r * 0.27 * k, r * 0.1 * k, 0, -0.2 + i, Math.PI * 1.25 + i); c.stroke();
      c.strokeStyle = 'rgba(30,0,8,0.8)'; c.lineWidth = r * 0.02 * k; c.beginPath(); c.ellipse(r * 0.03 * i, r * 0.02 * i + r * 0.02, r * 0.25 * k, r * 0.09 * k, 0, 0.1 + i, Math.PI * 0.9 + i); c.stroke();
    }
    c.restore();
    // the cup: big front petals with reflexed lips
    rosePetal(c, x - r * 0.08, y + r * 0.5, r * 0.5, r * 0.86, -0.22, RED.front, 0.7);
    rosePetal(c, x + r * 0.1, y + r * 0.52, r * 0.46, r * 0.8, 0.26, RED.front, 0.7);
    rosePetal(c, x, y + r * 0.58, r * 0.42, r * 0.56, 0.02, RED.front, 0.8);
    spec(c, x - r * 0.22, y - r * 0.02, r * 0.16, r * 0.07, -0.4, 0.35, '255,200,210');
  }
  function paintLeaf(c, x, y, L, rot, flip) {
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(1, flip);
    const P = c => { c.moveTo(0, 0); for (let i = 0; i <= 10; i++) { const u = i / 10, wv = Math.sin(Math.PI * u) * L * 0.26 * (1 + (i % 2) * 0.12); c.lineTo(u * L, -wv); } c.quadraticCurveTo(L * 0.5, L * 0.2, 0, 0); };
    fillP(c, P, lin(c, 0, -L * 0.25, 0, L * 0.12, ['#4a8a34', '#24561f', '#0e2c10']));
    within(c, P, c => { c.strokeStyle = 'rgba(200,255,170,0.35)'; c.lineWidth = L * 0.025; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * 0.5, -L * 0.05, L, 0); c.stroke(); c.lineWidth = L * 0.012; for (let i = 1; i < 6; i++) { const u = i / 6.5; c.moveTo(u * L, -L * 0.03 * (1 - u)); c.lineTo(u * L + L * 0.12, -L * 0.18 * Math.sin(Math.PI * u)); } c.stroke(); });
    inner(c, P, 'rgba(0,20,0,0.6)', L * 0.08, 0, L * 0.03);
    c.restore();
  }
  /* the bell jar: a glass dome on a gilded mahogany base, drawn as back (behind the rose) and front (over it) */
  function jarP(x, jb, jt, jw) { return c => { c.moveTo(x - jw, jb); c.lineTo(x - jw, jt + jw * 0.9); c.ellipse(x, jt + jw * 0.9, jw, jw * 0.9, 0, Math.PI, TAU); c.lineTo(x + jw, jb); c.ellipse(x, jb, jw, jw * 0.12, 0, 0, Math.PI); c.closePath(); }; }
  function paintJarBack(c, x, jb, jt, jw, yb, wj, hj) {
    const rnd = rng(5);
    // base: a gilded mahogany drum
    const bt = yb - hj * 0.068, bw = wj * 0.6, bh = hj * 0.068, E = 0.12;
    const drum = c => { c.ellipse(x, bt, bw, bw * E, 0, Math.PI, TAU); c.lineTo(x + bw * 1.04, yb - bh * 0.25); c.ellipse(x, yb - bh * 0.25, bw * 1.04, bw * E, 0, 0, Math.PI); c.closePath(); };
    contact(c, x, yb - bh * 0.1, bw * 1.3, bw * E * 2.2, 0.8);
    fillP(c, drum, metal(c, x - bw, 0, x + bw, 0, ['#120604', '#3a160a', '#7a3a1c', '#a85a30', '#5a2810', '#1a0804']));
    within(c, drum, c => { grain(c, rnd, x - bw, bt - bh, bw * 2, bh * 2, 26, 'rgba(20,4,0,0.5)', 1, 0.05); });
    for (const [yy, lw] of [[bt + bh * 0.28, 0.16], [yb - bh * 0.32, 0.12]]) { c.lineWidth = bh * lw; c.strokeStyle = metal(c, x - bw, 0, x + bw, 0, GOLD); c.beginPath(); c.ellipse(x, yy, bw * 1.01, bw * E, 0, 0.05, Math.PI - 0.05); c.stroke(); }
    c.fillStyle = '#e8c25a'; for (let i = -14; i <= 14; i++) { const th = (i / 15) * Math.PI / 2, px = x + Math.sin(th) * bw * 1.01, py = bt + bh * 0.55 + Math.cos(th) * bw * E; c.beginPath(); c.arc(px, py, bh * 0.05 * Math.cos(th) + 0.4, 0, TAU); c.fill(); }
    c.beginPath(); c.ellipse(x, bt, bw, bw * E, 0, 0, TAU); c.fillStyle = rad(c, x, bt, 0, bw, ['#6a3218', '#4a200e', '#2a1006']); c.fill();
    c.lineWidth = bh * 0.1; c.strokeStyle = metal(c, x - bw, 0, x + bw, 0, GOLD); c.stroke();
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
        const hj = g.ch * 0.66, wj = hj * 0.5, x = sideX(g, s, 0.3), yb = g.bot - g.ch * 0.05, bloomY = yb - hj * 0.56, br = wj * 0.31;
        const jt = yb - hj * 0.98, jb = yb - hj * 0.068, jw = wj * 0.5, sy = yb - hj * 0.07;
        const aw = wj * 1.4, ah = hj * 1.04, ax = aw / 2, ay = hj * 1.02, ox = x - ax, oy = yb - ay; // art box
        const back = art('back', aw, ah, c => paintJarBack(c, ax, jb - oy, jt - oy, jw, ay, wj, hj));
        const plant = art('plant', aw, ah, c => {
          const X = ax, SY = sy - oy, BY = bloomY - oy;
          c.strokeStyle = lin(c, X - wj * 0.03, 0, X + wj * 0.03, 0, ['#0a240c', '#2f6a2a', '#0e2c10']); c.lineWidth = wj * 0.032;
          c.beginPath(); c.moveTo(X, SY); c.bezierCurveTo(X - wj * 0.06, SY - hj * 0.15, X + wj * 0.07, SY - hj * 0.3, X, BY + br * 0.5); c.stroke();
          c.fillStyle = '#4a2a12'; for (const [u, sd] of [[0.2, 1], [0.38, -1], [0.55, 1], [0.7, -1]]) { const yy = SY - (SY - BY) * u, xx = X + Math.sin(u * 5) * wj * 0.03; c.beginPath(); c.moveTo(xx, yy - wj * 0.012); c.lineTo(xx + sd * wj * 0.05, yy - wj * 0.03); c.lineTo(xx, yy + wj * 0.012); c.fill(); }
          paintLeaf(c, X - wj * 0.005, SY - hj * 0.17, wj * 0.3, Math.PI + 0.55, -1);
          paintLeaf(c, X + wj * 0.02, SY - hj * 0.3, wj * 0.27, -0.5, 1);
          paintRose(c, X, BY, br);
        });
        const front = art('front', aw, ah, c => paintJarFront(c, ax, jb - oy, jt - oy, jw));
        const pet = petalArt(art, br * 0.5);
        const pulse = 0.8 + 0.2 * Math.sin(t * 1.6);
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

  /* =================================================================
     5  Back to the Future — 88 mph: electric flash, twin trails of fire
     ================================================================= */
  /* the mall parking lot at night: asphalt with grain, painted bay lines in perspective */
  function paintLot(c, g, y0) {
    const rnd = rng(163), h = g.bot - y0;
    c.fillStyle = lin(c, 0, y0, 0, g.bot, ['rgba(22,20,24,0)', 'rgba(22,20,24,0.85)', '#141216']); c.fillRect(0, y0, g.W, h);
    c.save(); c.beginPath(); c.rect(0, y0, g.W, h); c.clip();
    speckle(c, rnd, 0, y0, g.W, h, (g.W * h) / 40, ['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.25)'], 0.4, 1.2);
    const vx = g.cx, vy = y0 - h * 1.6;
    c.strokeStyle = 'rgba(235,220,160,0.22)'; c.lineWidth = Math.max(1, g.ch * 0.004);
    for (let i = -9; i <= 9; i++) { const bx = g.cx + i * g.W * 0.16; c.beginPath(); c.moveTo(vx + (bx - vx) * ((y0 + h * 0.15 - vy) / (g.bot - vy)), y0 + h * 0.15); c.lineTo(bx, g.bot); c.stroke(); }
    c.restore();
    c.globalCompositeOperation = 'destination-in'; c.fillStyle = lin(c, 0, y0, 0, y0 + h * 0.35, ['rgba(0,0,0,0)', 'rgba(0,0,0,1)']); c.fillRect(0, y0, g.W, h); c.globalCompositeOperation = 'source-over';
  }
  /* the licence plate left spinning on the tarmac */
  function paintPlate(c, x, y, w, h) {
    const P = c => { const r = h * 0.12; c.moveTo(x - w / 2 + r, y - h / 2); c.arcTo(x + w / 2, y - h / 2, x + w / 2, y + h / 2, r); c.arcTo(x + w / 2, y + h / 2, x - w / 2, y + h / 2, r); c.arcTo(x - w / 2, y + h / 2, x - w / 2, y - h / 2, r); c.arcTo(x - w / 2, y - h / 2, x + w / 2, y - h / 2, r); c.closePath(); };
    fillP(c, P, lin(c, x - w / 2, y - h / 2, x + w / 2, y + h / 2, ['#f4f4ee', '#d8dad6', '#f8f8f2', '#b8bab6']));
    inner(c, P, 'rgba(0,0,0,0.45)', h * 0.06, 0, -h * 0.03);
    c.strokeStyle = 'rgba(30,40,90,0.7)'; c.lineWidth = h * 0.04; c.beginPath(); c.rect(x - w * 0.46, y - h * 0.4, w * 0.92, h * 0.8); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `bold ${h * 0.5}px "Arial Narrow", Inter, sans-serif`; c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillText('OUTATIME', x + h * 0.02, y + h * 0.1 + h * 0.02); c.fillStyle = '#1c2c78'; c.fillText('OUTATIME', x, y + h * 0.1);
    c.font = `italic ${h * 0.2}px Georgia, serif`; c.fillStyle = '#b02020'; c.fillText('1985', x, y - h * 0.27);
    for (const sx of [-0.36, 0.36]) { c.beginPath(); c.arc(x + sx * w, y - h * 0.3, h * 0.045, 0, TAU); c.fillStyle = '#6a6a6a'; c.fill(); }
    spec(c, x - w * 0.2, y - h * 0.2, w * 0.25, h * 0.12, -0.2, 0.5);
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
  def('delorean', A => {
    let t = 0, next = 1.0, ev = null; const art = Art(A), tint = Tint();
    const fire = Fire(A, ['#ffffff', '#ffe08a', '#ff9a2a', '#ff4a12', '#4a1004'], { buoy: 340, turb: 80, grow: 1.1, alpha: 0.9, max: 1000 });
    const smoke = Smoke(A, '#2a2226', { alpha: 0.25, buoy: 30 });
    const VANISH = 3.2;
    const geo = (g, ev) => { // car length, ground line, and where its front is at this moment
      const L = g.W * 0.22, gy = g.bot - g.ch * 0.07, xs = ev.dir > 0 ? -L * 0.2 : g.W + L * 0.2, xv = ev.dir > 0 ? g.W * 0.35 : g.W * 0.65;
      const u = clamp(ev.age / VANISH, 0, 1), front = lerp(xs, xv, u * (0.7 + 0.3 * u));
      return { L, gy, xs, xv, front, x0: ev.dir > 0 ? front - L : front + L };
    };
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K;
        if (!ev && !this.ending && (next -= dt) <= 0) ev = { age: 0, dir: Math.random() < 0.5 ? 1 : -1, pts: [], last: null, arcs: [], gone: false };
        if (ev) {
          ev.age += dt;
          const q = geo(g, ev), rearX = ev.dir > 0 ? q.x0 + DMC.rearW * q.L : q.x0 - DMC.rearW * q.L;
          if (!ev.gone && ev.age > 0.25) { // 88 mph: the tyres lay twin trails of fire behind them
            const step = 9 * K; if (ev.last === null) ev.last = rearX;
            while ((rearX - ev.last) * ev.dir > step) { ev.last += ev.dir * step; for (const y of [q.gy, q.gy - g.ch * 0.022]) ev.pts.push({ x: ev.last, y, born: ev.age }); }
          }
          if (!ev.gone && ev.age > 0.2) { // electricity crawling over the body, more and more
            const rate = 8 + 40 * sm(0.2, VANISH, ev.age);
            for (let i = every(ev, 'arc', rate, dt); i-- > 0;) {
              const u = R(0.05, 0.95), cx = ev.dir > 0 ? q.x0 + u * q.L : q.x0 - u * q.L, cy = q.gy - q.L * R(0.08, 0.24), a = R(0, TAU), l = R(30, 110) * K;
              if (A.gpu) A.gpu.bolt(cx, cy, cx + Math.cos(a) * l, cy + Math.sin(a) * l, { color: '#9fd4ff', width: 14 * K, life: 0.12, forks: 1, rough: 0.35 });
              else ev.arcs.push({ pts: boltPts(cx, cy, cx + Math.cos(a) * l, cy + Math.sin(a) * l, 0.3, 5), age: 0 });
            }
          }
          if (!ev.gone && ev.age >= VANISH) { // gone — a flash and a shockwave where it was
            ev.gone = true; ev.vx = q.front - ev.dir * q.L * 0.5; ev.vy = q.gy - q.L * 0.14;
            A.gpu?.emit('glow', { x: ev.vx, y: ev.vy, life: 0.8, size: g.ch * 1.1, color: '#bfe6ff', intensity: 3 });
            A.burst(ev.vx, ev.vy, { c: ['#bfe6ff', '#ffffff', '#9fd4ff'], n: [30, 44], g: 200, speed: [200, 600] });
          }
          for (const p of ev.pts) {
            const k = Math.exp(-(ev.age - p.born) / 2.2);
            if (Math.random() < dt * 12 * k) fire.add(p.x + R(-5, 5) * K, p.y, R(-14, 14) * K, -R(30, 110) * K, R(30, 56) * K * (0.6 + 0.4 * k), R(0.4, 0.95));
            if (Math.random() < dt * 0.6 * k) smoke.add(p.x, p.y - 20 * K, 0, -R(10, 30) * K, R(30, 50) * K, R(1.5, 2.5));
          }
          for (const a of ev.arcs) a.age += dt; ev.arcs = ev.arcs.filter(a => a.age < 0.12);
          if (ev.age > VANISH + 5.5) { ev = null; next = R(1, 2); }
        }
        fire.update(dt); smoke.update(dt);
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, ly = g.bot - g.ch * 0.26;
        const lot = art('lot', g.W, g.bot - ly, c => { c.translate(0, -ly); paintLot(c, g, ly); }, `${ly | 0}`);
        c.globalAlpha = f; c.drawImage(lot, 0, ly, g.W, g.bot - ly); c.globalAlpha = 1;
        smoke.draw(c, f);
        if (!ev) { fire.draw(c, f); return; }
        const q = geo(g, ev), L = q.L;
        if (!ev.gone) { // the car, wheels turning, streaks of speed behind it, charging blue
          const body = art('car', L * 1.02, L * 0.32, c => paintDMC(c, L * 0.01, L * 0.3, L)), wh = art('wheel', L * 0.17, L * 0.17, c => paintWheel(c, L * 0.085, L * 0.085, DMC.wr * L));
          const charge = sm(0.2, VANISH, ev.age), spd = 1;
          c.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 7; i++) { const yy = q.gy - L * (0.04 + i * 0.035), len = L * (0.6 + 0.5 * Math.sin(i * 2.3 + t * 9)) * spd, xe = ev.dir > 0 ? q.x0 : q.x0; c.fillStyle = lin(c, xe, 0, xe - ev.dir * len, 0, [`rgba(160,200,255,${0.25 * spd * f})`, 'rgba(160,200,255,0)']); c.fillRect(Math.min(xe, xe - ev.dir * len), yy, len, 2 * K); }
          glow(c, q.front - ev.dir * L * 0.5, q.gy - L * 0.12, L * 0.8, '#7fbfff', 0.35 * charge * f);
          c.globalCompositeOperation = 'source-over';
          c.save(); c.translate(q.x0, q.gy); if (ev.dir < 0) c.scale(-1, 1); c.globalAlpha = f;
          c.drawImage(body, -L * 0.01, -L * 0.3, L * 1.02, L * 0.32);
          const spin = (q.front / (DMC.wr * L)) * ev.dir;
          for (const u of [DMC.rearW, DMC.frontW]) put(c, wh, u * L, -DMC.wr * L, L * 0.17, L * 0.17, spin, 1, 1, f);
          c.globalCompositeOperation = 'lighter'; // flux light along the sill, and the whole body flaring white just before it goes
          c.fillStyle = `rgba(120,200,255,${(0.35 + 0.65 * charge) * f})`; c.fillRect(L * 0.02, -L * 0.092, L * 0.95, L * 0.008);
          const flare = sm(VANISH - 0.35, VANISH, ev.age);
          if (flare > 0) { c.globalAlpha = flare * f; c.drawImage(tint(body, '#dff2ff'), -L * 0.01, -L * 0.3, L * 1.02, L * 0.32); c.globalAlpha = 1; }
          c.restore(); c.globalCompositeOperation = 'source-over';
        } else {
          const k = clamp(1 - (ev.age - VANISH) / 0.7, 0, 1);
          if (k > 0) {
            c.globalCompositeOperation = 'lighter';
            c.globalAlpha = k * k * 0.3 * f; c.fillStyle = '#bfe6ff'; c.fillRect(0, 0, g.W, g.H); c.globalAlpha = 1;
            glow(c, ev.vx, ev.vy, g.ch * 0.5 * (1.2 - k * 0.4), '#9fd4ff', 0.7 * k * f); glow(c, ev.vx, ev.vy, g.ch * 0.14, '#ffffff', k * f);
            c.strokeStyle = `rgba(200,235,255,${0.6 * k * f})`; c.lineWidth = 3 * K; c.beginPath(); c.ellipse(ev.vx, ev.vy, g.ch * 0.6 * (1 - k), g.ch * 0.16 * (1 - k), 0, 0, TAU); c.stroke();
            c.globalCompositeOperation = 'source-over';
          }
          // the licence plate left behind: spins upright, slides, topples flat
          const pw = g.ch * 0.14, ph = pw * 0.5, plate = art('plate', pw * 1.1, ph * 1.2, c => paintPlate(c, pw * 0.55, ph * 0.6, pw, ph), `${(typeof document !== 'undefined' && document.fonts?.status) || ''}`);
          const plateBack = art('plateB', pw * 1.1, ph * 1.2, c => { const P = c => c.rect(pw * 0.05, ph * 0.1, pw, ph); fillP(c, P, lin(c, 0, 0, pw, ph, ['#9a9c9a', '#d0d2ce', '#8a8c8a'])); inner(c, P, 'rgba(0,0,0,0.5)', ph * 0.06, 0, -ph * 0.03); });
          const u = ev.age - VANISH, spin = 16 * (1 - Math.exp(-u / 0.7)), fall = sm(2.3, 2.7, u), slide = 1 - Math.exp(-u / 0.6), gyp = q.gy - g.ch * 0.011;
          const px = q.xv - ev.dir * L * 0.4 + ev.dir * g.W * 0.05 * slide, py = gyp - ph * 0.45 * (1 - fall);
          const sxk = lerp(Math.cos(spin), 1, fall), syk = lerp(1, 0.32, fall), fade = 1 - sm(4.6, 5.4, u);
          contact(c, px, gyp + ph * 0.1, pw * 0.6 * Math.max(0.3, Math.abs(sxk)), ph * 0.18, 0.6 * f * fade);
          put(c, sxk >= 0 ? plate : plateBack, px, py, pw * 1.1, ph * 1.2, 0, Math.max(0.04, Math.abs(sxk)), syk, f * fade);
        }
        c.globalCompositeOperation = 'lighter';
        for (const a of ev.arcs) drawBolt(c, a.pts, '#9fd4ff', 2.4, K, f);
        for (let i = 0; i < ev.pts.length; i += 6) { const p = ev.pts[i], k = Math.exp(-(ev.age - p.born) / 2.5); glow(c, p.x, p.y, 34 * K, '#ff6a1a', 0.18 * k * f); } // scorch glow under the trails
        c.globalCompositeOperation = 'source-over';
        fire.draw(c, f);
      },
    };
  });

  /* =================================================================
     6  Spider-Man 2 — Doc Ock's fusion reactor: a small sun pulling metal in
     ================================================================= */
  /* the containment rig: a tilted ring of machined steel with six magnet arms reaching for the core.
     Back half is painted behind the sun, front half over it; surfaces facing the core glow orange. */
  function paintReactor(c, x, y, Rg, r0, half) {
    const E = 0.46, inArc = a => half === 'back' ? Math.sin(a) < 0 : Math.sin(a) >= 0;
    const arms = [0.35, 1.4, 2.45, 3.5, 4.55, 5.6].filter(inArc);
    for (const a of arms) { // magnet arms: tapered, segmented, an emitter tip
      const px = (k, d = 0) => [x + Math.cos(a) * Rg * k - Math.sin(a) * d, y + Math.sin(a) * Rg * E * k + Math.cos(a) * d * E];
      const w0 = Rg * 0.075, w1 = Rg * 0.028, k1 = (r0 * 1.75) / Rg;
      const [ax, ay] = px(1, -w0), [bx, by] = px(1, w0), [cx2, cy2] = px(k1, w1), [dx2, dy2] = px(k1, -w1);
      const P = c => { c.moveTo(ax, ay); c.lineTo(bx, by); c.lineTo(cx2, cy2); c.lineTo(dx2, dy2); c.closePath(); };
      fillP(c, P, lin(c, ax, ay, bx, by, ['#1a1e26', '#5a6270', '#2a2f38', '#0c0e12']));
      within(c, P, c => { c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = Rg * 0.008; for (const k of [0.8, 0.62, 0.46]) { const [p1x, p1y] = px(k, -w0 * 2), [p2x, p2y] = px(k, w0 * 2); c.beginPath(); c.moveTo(p1x, p1y); c.lineTo(p2x, p2y); c.stroke(); } });
      c.fillStyle = lin(c, x + Math.cos(a) * Rg, y + Math.sin(a) * Rg * E, x, y, ['rgba(255,140,60,0)', 'rgba(255,150,70,0.55)']); c.beginPath(); P(c); c.fill();
      const [tx, ty] = px(k1 * 0.92); c.beginPath(); c.arc(tx, ty, Rg * 0.035, 0, TAU); c.fillStyle = rad(c, tx, ty, 0, Rg * 0.035, ['#ffffff', '#ffd9a0', '#c0703a']); c.fill();
    }
    // the ring
    const a0 = half === 'back' ? Math.PI : 0, a1 = half === 'back' ? TAU : Math.PI;
    c.lineCap = 'butt';
    c.lineWidth = Rg * 0.11; c.strokeStyle = lin(c, x, y - Rg * E, x, y + Rg * E, ['#2a303a', '#6d7684', '#1a1e26', '#0a0c10']); c.beginPath(); c.ellipse(x, y, Rg, Rg * E, 0, a0, a1); c.stroke();
    c.lineWidth = Rg * 0.025; c.strokeStyle = half === 'back' ? 'rgba(255,160,80,0.75)' : 'rgba(160,190,240,0.45)'; c.beginPath(); c.ellipse(x, y, Rg * (half === 'back' ? 1 : 1.04), Rg * E * (half === 'back' ? 1.12 : 1.02), 0, a0, a1); c.stroke();
    c.lineWidth = Rg * 0.02; c.strokeStyle = 'rgba(255,170,90,0.6)'; c.beginPath(); c.ellipse(x, y, Rg * 0.95, Rg * E * 0.9, 0, a0, a1); c.stroke();
    for (let i = 0; i < 24; i++) { const a = a0 + ((i + 0.5) / 24) * (a1 - a0), bx = x + Math.cos(a) * Rg, by = y + Math.sin(a) * Rg * E; c.beginPath(); c.arc(bx, by, Rg * 0.014, 0, TAU); c.fillStyle = '#9aa4b2'; c.fill(); }
  }
  function paintNut(c, x, y, r, kind) { // machined debris: a hex nut, a gear, a shell casing
    const steel = lin(c, x - r, y - r, x + r, y + r, ['#e8edf4', '#8a94a4', '#3a404c', '#b4bdca', '#2a2f38']);
    if (kind === 'nut') {
      const P = c => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; i ? c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.moveTo(x + r * 0.45, y); c.arc(x, y, r * 0.45, 0, TAU, true); };
      fillP(c, P, steel); c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = r * 0.06; c.beginPath(); c.arc(x, y, r * 0.8, Math.PI * 1.1, Math.PI * 1.6); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = r * 0.05; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(x, y, r * (0.5 + i * 0.03), i, i + 4); c.stroke(); }
    } else if (kind === 'gear') {
      const P = c => { for (let i = 0; i <= 48; i++) { const a = (i / 48) * TAU, rr = (Math.floor(i / 2) % 2) ? r : r * 0.8; i ? c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.moveTo(x + r * 0.25, y); c.arc(x, y, r * 0.25, 0, TAU, true); };
      fillP(c, P, steel); c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = r * 0.05; c.beginPath(); c.arc(x, y, r * 0.55, 0, TAU); c.stroke();
    } else {
      c.save(); c.translate(x, y); c.rotate(0.6);
      c.fillStyle = lin(c, 0, -r * 0.3, 0, r * 0.3, ['#fff1bd', '#c8962e', '#5a3c0c']); c.fillRect(-r, -r * 0.28, r * 1.5, r * 0.56);
      c.fillStyle = lin(c, 0, -r * 0.3, 0, r * 0.3, ['#e0e6ee', '#8a94a4', '#3a404c']); c.beginPath(); c.moveTo(r * 0.5, -r * 0.24); c.quadraticCurveTo(r * 1.1, 0, r * 0.5, r * 0.24); c.fill();
      c.restore();
    }
    spec(c, x - r * 0.3, y - r * 0.35, r * 0.3, r * 0.12, -0.6, 0.6);
  }
  /* Doc Ock's arms: telescoping steel vertebrae ending in three-fingered claws with a red eye-light */
  function paintArmLink(c, x, y, r) { // one vertebra, seen side-on (long axis vertical): a fat disc with a collar
    const P = c => c.ellipse(x, y, r * 0.62, r, 0, 0, TAU);
    fillP(c, P, lin(c, x - r * 0.62, 0, x + r * 0.62, 0, ['#0e1014', '#3a4048', '#8a94a4', '#d0d8e2', '#4d5562', '#14171c']));
    c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = r * 0.08; c.beginPath(); c.moveTo(x - r * 0.55, y - r * 0.45); c.lineTo(x + r * 0.55, y - r * 0.45); c.moveTo(x - r * 0.55, y + r * 0.45); c.lineTo(x + r * 0.55, y + r * 0.45); c.stroke();
    inner(c, P, 'rgba(0,0,0,0.7)', r * 0.25, 0, r * 0.12);
    spec(c, x + r * 0.08, y - r * 0.1, r * 0.12, r * 0.6, 0, 0.6);
  }
  function paintClaw(c, x, y, r) { // pointing +x: a housing, three hooked fingers, the red light in the middle
    c.fillStyle = lin(c, x - r, y - r * 0.5, x - r, y + r * 0.5, ['#5a626e', '#c6ced9', '#2a2f36']);
    c.beginPath(); c.moveTo(x - r * 0.9, y - r * 0.42); c.lineTo(x - r * 0.1, y - r * 0.55); c.lineTo(x + r * 0.1, y + r * 0.55); c.lineTo(x - r * 0.9, y + r * 0.42); c.closePath(); c.fill();
    for (const [a, k] of [[-0.75, 1], [0, 1.1], [0.75, 1]]) {
      c.save(); c.translate(x, y); c.rotate(a);
      const F = c => { c.moveTo(-r * 0.1, -r * 0.1); c.quadraticCurveTo(r * 0.7 * k, -r * 0.25, r * 1.05 * k, r * 0.1); c.lineTo(r * 0.85 * k, r * 0.14); c.quadraticCurveTo(r * 0.55 * k, -r * 0.02, -r * 0.1, r * 0.12); c.closePath(); };
      fillP(c, F, lin(c, 0, -r * 0.2, 0, r * 0.15, ['#e8eef6', '#8a94a4', '#2a2f36']));
      c.restore();
    }
    c.beginPath(); c.arc(x - r * 0.05, y, r * 0.22, 0, TAU); c.fillStyle = rad(c, x - r * 0.05, y, 0, r * 0.22, ['#ffffff', '#ff4a3a', '#7a0808']); c.fill();
  }
  def('fusion', (A, o) => {
    const s = sideOf(o); let t = 0, arcs = []; const art = Art(A);
    const debris = Array.from({ length: 9 }, () => ({ a: R(0, TAU), r: R(0.3, 0.6), w: R(0.6, 1.2), rot: R(0, TAU), vr: R(-3, 3), k: pick(['nut', 'gear', 'casing']) }));
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K, x = sideX(g, s, 0.3), y = g.top + g.ch * 0.38, r0 = g.ch * 0.07;
        for (const d of debris) {
          d.w += dt * 0.25 / Math.max(0.15, d.r); d.a += d.w * dt * 0.6; d.r -= dt * 0.05 * (1 + 0.5 / Math.max(0.12, d.r)); d.rot += d.vr * dt;
          if (d.r < 0.1) Object.assign(d, { r: R(0.45, 0.6), w: R(0.6, 1.2), a: R(0, TAU) });
        }
        for (const a of arcs) a.age += dt; arcs = arcs.filter(a => a.age < 0.13);
        if (!this.ending && Math.random() < dt * 14) {
          const ang = R(0, TAU), l = R(0.12, 0.34) * g.ch, sx0 = x + Math.cos(ang) * r0, sy0 = y + Math.sin(ang) * r0;
          if (A.gpu) A.gpu.bolt(sx0, sy0, x + Math.cos(ang) * (r0 + l), y + Math.sin(ang) * (r0 + l), { color: '#9fd4ff', width: 22 * K, life: 0.13, forks: 1, rough: 0.25 });
          else arcs.push({ b: bolt(sx0, sy0, x + Math.cos(ang) * (r0 + l), y + Math.sin(ang) * (r0 + l), 1, 0.25), age: 0 });
        }
        if (A.gpu) { // a white-hot core that really glows, and plasma spitting off it
          for (let i = every(this, 'core', 30, dt); i-- > 0;) A.gpu.emit('glow', { x, y, life: 0.3, size: r0 * R(4, 5.5), color: pick(['#fff2c8', '#ffd59a']), intensity: 0.5 * this.fa });
          for (let i = every(this, 'pl', 26, dt); i-- > 0;) { const a = R(0, TAU), v = R(80, 260) * K; A.gpu.emit('spark', { x: x + Math.cos(a) * r0, y: y + Math.sin(a) * r0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.5, life: R(0.3, 0.8), size: R(2, 3.5) * K, color: pick(['#ffb04a', '#ffe08a', '#9fd4ff']), intensity: 3 * this.fa }); }
        }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, x = sideX(g, s, 0.3), y = g.top + g.ch * 0.38;
        const p = 1 + 0.07 * Math.sin(t * 9) + 0.04 * Math.sin(t * 23), r0 = g.ch * 0.07 * p, Rg = g.ch * 0.29, B = Rg * 2.4;
        const back = art('back', B, B, c => paintReactor(c, B / 2, B / 2, Rg, g.ch * 0.07, 'back')), front = art('front', B, B, c => paintReactor(c, B / 2, B / 2, Rg, g.ch * 0.07, 'front'));
        c.globalAlpha = f;
        for (const sd of [-1, 1]) { // support pylons down to the lab floor
          const ax = x + sd * Rg * 0.55, ay = y + Rg * 0.4, bx = x + sd * Rg * 0.85;
          c.fillStyle = lin(c, ax - Rg * 0.05, 0, ax + Rg * 0.05, 0, ['#0c0e12', '#4a525e', '#16181e']);
          c.beginPath(); c.moveTo(ax - Rg * 0.04, ay); c.lineTo(ax + Rg * 0.04, ay); c.lineTo(bx + Rg * 0.07, g.bot); c.lineTo(bx - Rg * 0.07, g.bot); c.closePath(); c.fill();
          c.fillStyle = lin(c, 0, ay, 0, g.bot, ['rgba(255,150,70,0.35)', 'rgba(255,150,70,0)']); c.fill();
        }
        c.drawImage(back, x - B / 2, y - B / 2, B, B); c.globalAlpha = 1;
        c.globalCompositeOperation = 'lighter';
        glow(c, x, y, g.ch * 0.75, '#5a7aff', 0.12 * f);
        glow(c, x, y, g.ch * 0.42, '#ff8a3a', 0.22 * f);
        // corona spikes
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU + t * 0.15, l = r0 * (2.2 + 1.2 * Math.sin(t * 2 + i * 1.7));
          c.strokeStyle = lin(c, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, ['rgba(255,220,160,0.6)', 'rgba(255,140,60,0)']);
          c.lineWidth = r0 * 0.12; c.globalAlpha = f; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
        }
        c.globalAlpha = 1;
        c.fillStyle = rad(c, x, y, 0, r0 * 1.5, [`rgba(255,255,255,${f})`, `rgba(255,242,200,${f})`, [0.55, `rgba(255,170,70,${0.9 * f})`], 'rgba(255,90,30,0)']);
        c.beginPath(); c.arc(x, y, r0 * 1.5, 0, TAU); c.fill();
        for (let i = 0; i < 3; i++) { // churning plasma
          const a = t * (1.3 + i * 0.4) + i * 2;
          glow(c, x + Math.cos(a) * r0 * 0.4, y + Math.sin(a * 1.3) * r0 * 0.4, r0 * 0.7, '#ffffff', 0.35 * f);
        }
        // anamorphic streak
        c.fillStyle = lin(c, x - g.W * 0.45, 0, x + g.W * 0.45, 0, ['rgba(120,170,255,0)', `rgba(170,205,255,${0.45 * f})`, 'rgba(120,170,255,0)']);
        c.fillRect(x - g.W * 0.45, y - 1.5 * K, g.W * 0.9, 3 * K);
        for (const a of arcs) a.b.forEach((pts, i) => drawBolt(c, pts, '#9fd4ff', i ? 1.4 : 2.6, K, (1 - a.age / 0.13) * f));
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = f; c.drawImage(front, x - B / 2, y - B / 2, B, B); c.globalAlpha = 1;
        // the four arms rise from below, sway, and reach for the reactor
        const lr = g.ch * 0.03, link = art('link', lr * 1.4, lr * 2.2, c => paintArmLink(c, lr * 0.7, lr * 1.1, lr)), cr = g.ch * 0.06, claw = art('claw', cr * 2.4, cr * 1.8, c => paintClaw(c, cr * 1.0, cr * 0.9, cr));
        const sgn = s, edgeX = g.cx + sgn * g.W * 0.19;
        for (let k = 0; k < 4; k++) {
          const ph = t * (0.5 + k * 0.07) + k * 1.7, ta = [-2.5, -0.65, 2.3, 0.5][k] + 0.18 * Math.sin(ph * 1.3), tr = Rg * (1.05 + 0.08 * Math.sin(ph));
          let tx = x + Math.cos(ta) * tr * (sgn < 0 ? 1 : -1), ty = y + Math.sin(ta) * tr * 0.8;
          if ((tx - edgeX) * sgn < 0) tx = edgeX; // never into the logo
          const bx = x + (k - 1.5) * g.W * 0.06 * -sgn, by = g.bot + g.ch * 0.08;
          const c1x = bx + Math.sin(ph) * g.W * 0.08, c1y = by - g.ch * 0.35, c2x = tx + Math.cos(ta) * Rg * 0.9 * (sgn < 0 ? 1 : -1) + Math.sin(ph * 1.4) * g.W * 0.04, c2y = ty + Math.sin(ta) * Rg * 0.6 + g.ch * 0.08;
          const Bz = u => { const v = 1 - u; return [v * v * v * bx + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u * u * u * tx, v * v * v * by + 3 * v * v * u * c1y + 3 * v * u * u * c2y + u * u * u * ty]; };
          const N = 46;
          for (let i = 0; i < N; i++) {
            const u = i / N, [px, py] = Bz(u), [qx, qy] = Bz(u + 0.01), a = Math.atan2(qy - py, qx - px), sz = 1.15 - 0.45 * u;
            put(c, link, px, py, lr * 1.4 * sz, lr * 2.2 * sz, a, 1, 1, f);
          }
          const [px, py] = Bz(0.985), a = Math.atan2(ty - py, tx - px), open = 0.9 + 0.1 * Math.sin(t * 3 + k);
          put(c, claw, tx, ty, cr * 2.4, cr * 1.8 * open, a, 1, 1, f);
          c.globalCompositeOperation = 'lighter'; glow(c, tx - Math.cos(a) * cr * 0.15, ty - Math.sin(a) * cr * 0.15, cr * 0.7, '#ff3a2a', (0.55 + 0.25 * Math.sin(t * 6 + k)) * f); c.globalCompositeOperation = 'source-over';
        }
        const dr = g.ch * 0.03, deb = { nut: art('nut', dr * 2.4, dr * 2.4, c => paintNut(c, dr * 1.2, dr * 1.2, dr, 'nut')), gear: art('gear', dr * 2.4, dr * 2.4, c => paintNut(c, dr * 1.2, dr * 1.2, dr, 'gear')), casing: art('casing', dr * 2.4, dr * 2.4, c => paintNut(c, dr * 1.2, dr * 1.2, dr, 'casing')) };
        for (const d of debris) { // nuts and bolts torn loose, spiralling in
          const dx = x + Math.cos(d.a) * d.r * g.ch, dy = y + Math.sin(d.a) * d.r * g.ch * 0.8, sz = g.ch * 0.05 * Math.min(1, d.r * 3);
          put(c, deb[d.k], dx, dy, sz * 1.15, sz * 1.15, d.rot, 1, 1, f * Math.min(1, d.r * 4));
          c.globalCompositeOperation = 'lighter'; glow(c, dx, dy, sz * 0.8, '#ff9a4a', 0.25 * f); c.globalCompositeOperation = 'source-over';
        }
      },
    };
  });

  /* =================================================================
     7  Spider-Man: Brand New Day — dew-covered webs spun across the corners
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
     9  Avengers: Endgame — a sling-ring portal opening around the logo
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
     14  Detective Pikachu — a Poké Ball wobbles, bursts open in light and lightning
     ================================================================= */
  /* glossy two-tone ball: lid and base painted as separate halves (the lid swings on its hinge),
     sphere shading from a key light top-left, neon rim light from the city either side */
  function paintBallHalf(c, x, y, S, top) {
    const P = c => { c.arc(x, y, S, top ? Math.PI : 0, top ? TAU : Math.PI); c.closePath(); };
    const ball = c => c.arc(x, y, S, 0, TAU);
    within(c, P, c => {
      c.fillStyle = top ? rad(c, x, y, 0, S * 1.15, ['#ff7a72', '#e3262b', '#a3121a', '#4a0408'], x - S * 0.35, y - S * 0.45)
        : rad(c, x, y, 0, S * 1.15, ['#ffffff', '#eceef4', '#b9bcc8', '#5a5c68'], x - S * 0.35, y - S * 0.45);
      c.beginPath(); ball(c); c.fill();
    });
    inner(c, P, top ? 'rgba(255,120,200,0.55)' : 'rgba(255,140,210,0.5)', S * 0.08, -S * 0.05, 0); // neon pink from the right
    inner(c, P, 'rgba(90,220,255,0.45)', S * 0.08, S * 0.05, 0); // cyan from the left
    // the black band (half of it on each shell), with a groove
    within(c, P, c => {
      c.fillStyle = lin(c, 0, y - S * 0.075, 0, y + S * 0.075, ['#2a2a30', '#0c0c0e', '#1c1c22', '#050506']); c.fillRect(x - S, y - S * 0.075, S * 2, S * 0.15);
      c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x - S, top ? y - S * 0.075 : y + S * 0.06, S * 2, S * 0.012);
    });
    if (top) { spec(c, x - S * 0.38, y - S * 0.55, S * 0.32, S * 0.15, -0.55, 0.85); spec(c, x - S * 0.48, y - S * 0.6, S * 0.1, S * 0.05, -0.55, 0.9); spec(c, x + S * 0.55, y - S * 0.45, S * 0.12, S * 0.05, 0.8, 0.25); }
    else spec(c, x - S * 0.5, y + S * 0.3, S * 0.18, S * 0.06, 0.4, 0.35);
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = S * 0.015; c.beginPath(); P(c); c.stroke();
  }
  function paintBallButton(c, x, y, S) {
    c.beginPath(); c.arc(x, y, S * 0.27, 0, TAU); c.fillStyle = rad(c, x, y, 0, S * 0.27, ['#2a2a30', '#0a0a0c']); c.fill();
    c.beginPath(); c.arc(x, y, S * 0.2, 0, TAU); c.fillStyle = rad(c, x, y, 0, S * 0.2, ['#ffffff', '#e4e6ee', '#9a9caa'], x - S * 0.06, y - S * 0.07); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = S * 0.012; c.beginPath(); c.arc(x, y, S * 0.135, 0, TAU); c.stroke();
    c.beginPath(); c.arc(x, y, S * 0.12, 0, TAU); c.fillStyle = rad(c, x, y, 0, S * 0.12, ['#ffffff', '#f0f2f8', '#c4c6d2'], x - S * 0.04, y - S * 0.05); c.fill();
    spec(c, x - S * 0.06, y - S * 0.08, S * 0.06, S * 0.03, -0.5, 0.9);
  }
  def('pokeball', (A, o) => {
    const s = sideOf(o); let t = 0, arcs = [], burstDone = false; const art = Art(A);
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K, S = g.ch * 0.16, x = sideX(g, s, 0.3), y = g.bot - g.ch * 0.12 - S, ph = t % 7.5;
        if (ph < dt) burstDone = false;
        if (!burstDone && ph > 3.1) { burstDone = true; A.burst(x, y - S * 0.2, { c: ['#ffffff', '#ffe14d', '#ff5a5a'], n: [30, 44], g: 200, speed: [200, 520], dir: -Math.PI / 2, spread: 1.3 }); }
        for (const a of arcs) a.age += dt; arcs = arcs.filter(a => a.age < 0.12);
        if (ph > 3.1 && ph < 5.6 && Math.random() < dt * 16) {
          const a = R(-Math.PI, 0), l = R(0.25, 0.55) * g.ch;
          if (A.gpu) A.gpu.bolt(x, y - S * 0.2, x + Math.cos(a) * l, y - S * 0.2 + Math.sin(a) * l, { color: '#ffe14d', width: 26 * K, life: 0.14, forks: 2, rough: 0.3, intensity: 1.6 });
          else arcs.push({ b: bolt(x, y - S * 0.2, x + Math.cos(a) * l, y - S * 0.2 + Math.sin(a) * l, 1, 0.3), age: 0 });
        }
        if (A.gpu && ph > 3.1 && ph < 5.6) for (let i = every(this, 'beam', 40, dt); i-- > 0;) A.gpu.emit('glow', { x: x + R(-0.6, 0.6) * S, y: y - S * 0.3, vy: -R(250, 500) * K, life: R(0.6, 1.1), size: S * R(0.4, 0.8), color: pick(['#ffffff', '#ffe14d', '#ff9a9a']), intensity: 0.9 * this.fa });
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, S = g.ch * 0.16, x = sideX(g, s, 0.3), ground = g.bot - g.ch * 0.12, y = ground - S, ph = t % 7.5;
        const wob = ph < 2.6 ? Math.sin(ph * 14) * 0.22 * Math.max(0, Math.sin((ph / 2.6) * Math.PI * 3)) : 0;
        const open = sm(3.0, 3.25, ph) * (1 - sm(5.6, 6.0, ph)), beam = open * (0.85 + 0.15 * Math.sin(t * 40));
        const B = S * 2.2, lid = art('lid', B, B, c => paintBallHalf(c, B / 2, B / 2, S, true)), base = art('base', B, B, c => paintBallHalf(c, B / 2, B / 2, S, false)), btn = art('btn', B, B, c => paintBallButton(c, B / 2, B / 2, S));
        // wet street: a contact shadow and the ball's reflection in a puddle
        c.globalAlpha = f; contact(c, x, ground, S * 1.1, S * 0.16, 0.7);
        c.save(); c.translate(x, ground); c.scale(1, -0.35); c.globalAlpha = 0.18 * f; c.drawImage(base, -B / 2, -B / 2 + S * 0.0 - S, B, B); c.restore();
        if (beam > 0.01) { // light pouring out
          c.globalCompositeOperation = 'lighter';
          c.fillStyle = lin(c, 0, y, 0, g.top, [`rgba(255,255,255,${0.75 * beam * f})`, `rgba(255,120,120,${0.3 * beam * f})`, 'rgba(255,80,80,0)']);
          c.beginPath(); c.moveTo(x - S * 0.7, y - S * 0.1); c.lineTo(x + S * 0.7, y - S * 0.1); c.lineTo(x + S * 1.6, g.top); c.lineTo(x - S * 1.6, g.top); c.closePath(); c.fill();
          glow(c, x, y - S * 0.2, S * 3, '#ffe14d', 0.35 * beam * f);
          for (const a of arcs) a.b.forEach((pts, i) => drawBolt(c, pts, '#ffe14d', i ? 1.6 : 3, K, (1 - a.age / 0.12) * f));
          c.globalCompositeOperation = 'source-over';
        }
        c.save(); c.translate(x, y + S); c.rotate(wob); c.translate(0, -S); c.globalAlpha = f;
        c.drawImage(base, -B / 2, -B / 2, B, B);
        if (open > 0.01) { // the open shell, blazing inside
          c.beginPath(); c.ellipse(0, 0, S * 0.97, S * 0.24 * open, 0, 0, TAU); c.fillStyle = rad(c, 0, 0, 0, S, [`rgba(255,255,245,${f})`, `rgba(255,240,170,${f})`, `rgba(255,170,90,${f})`]); c.fill();
          c.strokeStyle = `rgba(20,20,24,${f})`; c.lineWidth = S * 0.05; c.stroke();
        }
        c.save(); c.translate(S * s, 0); c.rotate(s * open * 1.9); c.translate(-S * s, 0); // hinge on the outer side: opens away from the logo
        c.drawImage(lid, -B / 2, -B / 2, B, B);
        c.restore();
        c.drawImage(btn, -B / 2, -B / 2, B, B);
        if (ph < 2.6 && (ph * 3) % 1 < 0.5) { c.globalCompositeOperation = 'lighter'; glow(c, 0, 0, S * 0.3, '#ff3a3a', 0.9 * f); c.globalCompositeOperation = 'source-over'; }
        c.restore(); c.globalAlpha = 1;
      },
    };
  });

  /* =================================================================
     15  Jumanji — jungle vines creep in from the edges to the drumbeat
     ================================================================= */
  /* a glossy jungle leaf, base at the bottom, a drip tip at the top: midrib, curving veins, a sheen */
  function paintJungleLeaf(c, x, y, L, base, dark) {
    const P = c => { c.moveTo(x, y + L * 0.46); c.bezierCurveTo(x + L * 0.42, y + L * 0.36, x + L * 0.38, y - L * 0.2, x + L * 0.04, y - L * 0.42); c.quadraticCurveTo(x + L * 0.01, y - L * 0.5, x - L * 0.02, y - L * 0.52); c.quadraticCurveTo(x - L * 0.02, y - L * 0.44, x - L * 0.06, y - L * 0.4); c.bezierCurveTo(x - L * 0.4, y - L * 0.18, x - L * 0.42, y + L * 0.36, x, y + L * 0.46); c.closePath(); };
    fillP(c, P, lin(c, x - L * 0.4, 0, x + L * 0.4, 0, [dark, base, dark]));
    within(c, P, c => {
      c.strokeStyle = 'rgba(220,255,170,0.45)'; c.lineWidth = L * 0.022; c.beginPath(); c.moveTo(x, y + L * 0.46); c.quadraticCurveTo(x + L * 0.02, y, x - L * 0.02, y - L * 0.48); c.stroke();
      c.strokeStyle = 'rgba(0,30,0,0.35)'; c.lineWidth = L * 0.012;
      for (let i = 0; i < 6; i++) { const yy = y + L * (0.32 - i * 0.13); for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(x, yy); c.quadraticCurveTo(x + sd * L * 0.2, yy - L * 0.02, x + sd * L * 0.36, yy - L * 0.14); c.stroke(); } }
      c.fillStyle = lin(c, x - L * 0.3, y - L * 0.3, x + L * 0.1, y, ['rgba(255,255,230,0.22)', 'rgba(255,255,230,0)']); c.fillRect(x - L * 0.5, y - L * 0.5, L, L);
    });
    inner(c, P, 'rgba(0,25,0,0.6)', L * 0.08, -L * 0.03, -L * 0.02);
  }
  def('vines', A => {
    let t = 0, vines = null, key = '', beat = 0, bt = 0, bi = 0; const art = Art(A);
    const LEAFC = [['#3f8f3a', '#174a1a'], ['#4f9a3a', '#1e5220'], ['#2f7a3a', '#103a14'], ['#5aa448', '#22581e']];
    function build(g) {
      const z = A.logo(), out = [], starts = [];
      for (let i = 0; i < 12; i++) {
        const e = i % 4, u = R(0.05, 0.95);
        starts.push(e === 0 ? [u * g.W, g.top] : e === 1 ? [g.W, g.top + u * g.ch] : e === 2 ? [u * g.W, g.bot] : [0, g.top + u * g.ch]);
      }
      for (const [sx, sy] of starts) {
        let x = sx, y = sy, h = Math.atan2(g.cy - y, g.cx - x) + R(-0.6, 0.6), curl = R(-1, 1);
        const pts = [[x, y, h]], leaves = [], steps = (R(55, 95)) | 0, st = g.ch * 0.011;
        for (let k = 0; k < steps; k++) {
          h += Math.sin(k * 0.25 + curl * 3) * 0.12 + curl * 0.02;
          x += Math.cos(h) * st; y += Math.sin(h) * st;
          const dx = (x - z.x) / (z.rx * 1.05), dy = (y - z.y) / (z.ry * 1.02);
          if (dx * dx + dy * dy < 1 || y < g.top - 5 || y > g.bot + 5 || x < -5 || x > g.W + 5) break;
          pts.push([x, y, h]);
          if (k % 5 === 4) leaves.push({ i: pts.length - 1, side: k % 10 === 4 ? 1 : -1, s: R(0.7, 1.15), k: (Math.random() * 4) | 0 });
        }
        const tip = pts[pts.length - 1]; let th = tip[2], tx = tip[0], ty = tip[1], l = st * 0.8;
        for (let k = 0; k < 14; k++) { th += 0.45 * (curl > 0 ? 1 : -1); l *= 0.88; tx += Math.cos(th) * l; ty += Math.sin(th) * l; pts.push([tx, ty, th]); }
        out.push({ pts, leaves, delay: R(0, 2.5), w: g.ch * R(0.009, 0.014) });
      }
      return out;
    }
    return {
      update(dt) {
        t += dt; beat = Math.max(0, beat - dt * 2.4);
        if (!this.ending && (bt -= dt) <= 0) { beat = 1; bt = [0.42, 1.5][bi++ % 2]; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, k2 = g.W + 'x' + g.H;
        if (key !== k2) { key = k2; vines = build(g); }
        c.fillStyle = rad(c, g.cx, g.cy, g.ch * 0.4, g.W * 0.7, ['rgba(10,40,12,0)', `rgba(10,40,12,${(0.35 + 0.25 * beat) * f})`]); c.fillRect(0, 0, g.W, g.H);
        for (const v of vines) {
          const prog = sm(v.delay, v.delay + 7, t), n = Math.floor(prog * (v.pts.length - 1));
          if (n < 1) continue;
          // the stem, tapering: drawn in short runs of one width (dark bark, then a lit ridge)
          for (const [col, wk, off] of [[`rgba(28,52,20,${f})`, 1, 0], [`rgba(70,110,48,${f})`, 0.55, -0.15], [`rgba(160,200,110,${0.45 * f})`, 0.18, -0.3]]) {
            c.strokeStyle = col;
            for (let i0 = 1; i0 <= n; i0 += 6) {
              const i1 = Math.min(n, i0 + 6), w = v.w * (1 - ((i0 + i1) / 2 / v.pts.length) * 0.8);
              c.lineWidth = w * wk; c.beginPath(); c.moveTo(v.pts[i0 - 1][0] + off * w, v.pts[i0 - 1][1] + off * w);
              for (let i = i0; i <= i1; i++) c.lineTo(v.pts[i][0] + off * w, v.pts[i][1] + off * w);
              c.stroke();
            }
          }
          const LS = g.ch * 0.085;
          for (const l of v.leaves) {
            if (l.i > n) continue;
            const p = v.pts[l.i], pop = Math.min(1, (n - l.i) / 6), shake = Math.sin(t * 38 + l.i) * 0.18 * beat, img = art('leaf' + l.k, LS * 1.1, LS * 1.1, c => paintJungleLeaf(c, LS * 0.55, LS * 0.55, LS, ...LEAFC[l.k])), sz = LS * 1.1 * l.s * pop;
            const ox = Math.cos(p[2] + l.side * 1.3) * g.ch * 0.03 * pop, oy = Math.sin(p[2] + l.side * 1.3) * g.ch * 0.03 * pop;
            put(c, img, p[0] + ox, p[1] + oy, sz, sz, p[2] + l.side * 1.1 + Math.PI / 2 + shake, 1, 1, f);
          }
        }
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
  /* the Power Sword: a mirror-polished, fullered broadsword; a gold guard whose quillons sweep up
     round a violet gem; leather grip bound with gold wire; a faceted pommel */
  function swordBladeP(x, tip, guard, bw) { return c => { c.moveTo(x, tip); c.quadraticCurveTo(x + bw * 0.5, tip + bw * 0.9, x + bw * 0.46, tip + bw * 2.2); c.lineTo(x + bw * 0.5, guard); c.lineTo(x - bw * 0.5, guard); c.lineTo(x - bw * 0.46, tip + bw * 2.2); c.quadraticCurveTo(x - bw * 0.5, tip + bw * 0.9, x, tip); c.closePath(); }; }
  function paintSword(c, x, tip, guard, bw, gw, gripL) {
    const rnd = rng(3), blade = swordBladeP(x, tip, guard, bw), L = guard - tip;
    // blade: bevels, flats and a central fuller as hard-edged bands, then mirror reflections along its length
    fillP(c, blade, lin(c, x - bw * 0.5, 0, x + bw * 0.5, 0, ['#f4f8ff', [0.06, '#9aa6b8'], [0.16, '#dfe6f0'], [0.36, '#b4bfcd'], [0.4, '#4a5262'], [0.5, '#e8eef8'], [0.6, '#5d6676'], [0.64, '#8e99a9'], [0.84, '#6d7788'], [0.94, '#3a4250'], [1, '#c8d0dc']]));
    within(c, blade, c => {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = lin(c, 0, tip, 0, guard, ['#ffffff', [0.18, '#c8c0e0'], [0.3, '#ffffff'], [0.52, '#8a84a8'], [0.6, '#ffffff'], [0.82, '#a49cc4'], '#ffffff']); c.fillRect(x - bw, tip, bw * 2, L);
      c.globalCompositeOperation = 'source-over';
      grain(c, rnd, x - bw * 0.5, tip, bw, L, 30, 'rgba(255,255,255,0.12)', 0.6, 0.002, Math.PI / 2);
      // the fuller stops short of the point
      c.fillStyle = lin(c, 0, tip + L * 0.22, 0, tip + L * 0.3, ['rgba(200,210,225,1)', 'rgba(200,210,225,0)']); c.fillRect(x - bw * 0.13, tip + L * 0.1, bw * 0.26, L * 0.2);
      // engraved, gold-inlaid runes near the guard
      const r2 = rng(19); c.lineWidth = bw * 0.05;
      for (let i = 0; i < 5; i++) {
        const yy = guard - bw * (1.1 + i * 0.95), s = bw * 0.28; c.beginPath(); c.moveTo(x, yy - s); c.lineTo(x, yy + s);
        for (let k = 0; k < 2; k++) { const y0 = yy + (r2() - 0.5) * s * 1.4, d = r2() < 0.5 ? -1 : 1; c.moveTo(x, y0); c.lineTo(x + d * s * 0.6, y0 + (r2() - 0.5) * s); }
        c.strokeStyle = 'rgba(40,20,0,0.8)'; c.stroke(); c.strokeStyle = '#e8c25a'; c.lineWidth = bw * 0.03; c.stroke(); c.lineWidth = bw * 0.05;
      }
    });
    c.lineWidth = Math.max(0.7, bw * 0.03); c.strokeStyle = 'rgba(20,24,34,0.7)'; c.beginPath(); blade(c); c.stroke();
    // langets: gold tongues running up onto the blade
    const lg = c => { c.moveTo(x - bw * 0.56, guard); c.quadraticCurveTo(x - bw * 0.3, guard - bw * 0.9, x, guard - bw * 2); c.quadraticCurveTo(x + bw * 0.3, guard - bw * 0.9, x + bw * 0.56, guard); c.closePath(); };
    fillP(c, lg, metal(c, x - bw * 0.6, 0, x + bw * 0.6, 0, GOLD)); inner(c, lg, 'rgba(60,30,0,0.8)', bw * 0.15, 0, bw * 0.05);
    c.strokeStyle = 'rgba(60,30,0,0.7)'; c.lineWidth = bw * 0.04; c.beginPath(); c.moveTo(x - bw * 0.3, guard - bw * 0.1); c.quadraticCurveTo(x, guard - bw * 1.2, x, guard - bw * 1.6); c.quadraticCurveTo(x, guard - bw * 1.2, x + bw * 0.3, guard - bw * 0.1); c.stroke();
    // grip: leather, diagonal wraps, gold wire
    const gy = guard + bw * 0.55, gr = c => { c.moveTo(x - bw * 0.3, gy); c.lineTo(x + bw * 0.3, gy); c.lineTo(x + bw * 0.34, gy + gripL); c.lineTo(x - bw * 0.34, gy + gripL); c.closePath(); };
    fillP(c, gr, lin(c, x - bw * 0.34, 0, x + bw * 0.34, 0, ['#12060e', '#4a2030', '#6a3444', '#2a1018', '#0a0408']));
    within(c, gr, c => {
      for (let yy = gy - bw; yy < gy + gripL + bw; yy += bw * 0.32) {
        c.fillStyle = lin(c, 0, yy, 0, yy + bw * 0.32, ['rgba(0,0,0,0.55)', 'rgba(255,200,220,0.12)', 'rgba(0,0,0,0.3)']);
        c.beginPath(); c.moveTo(x - bw * 0.5, yy); c.lineTo(x + bw * 0.5, yy + bw * 0.22); c.lineTo(x + bw * 0.5, yy + bw * 0.5); c.lineTo(x - bw * 0.5, yy + bw * 0.3); c.closePath(); c.fill();
        c.strokeStyle = '#e8c25a'; c.lineWidth = bw * 0.035; c.beginPath(); c.moveTo(x - bw * 0.5, yy + bw * 0.3); c.lineTo(x + bw * 0.5, yy + bw * 0.52); c.stroke();
      }
    });
    // crossguard: quillons sweep up and out into scrolls round a central boss
    const gq = c => {
      c.moveTo(x - bw * 0.9, guard + bw * 0.6);
      c.bezierCurveTo(x - gw * 0.5, guard + bw * 0.7, x - gw * 0.92, guard + bw * 0.1, x - gw, guard - bw * 1.1);
      c.bezierCurveTo(x - gw * 1.06, guard - bw * 1.6, x - gw * 0.78, guard - bw * 1.7, x - gw * 0.74, guard - bw * 1.25);
      c.bezierCurveTo(x - gw * 0.72, guard - bw * 0.7, x - gw * 0.4, guard - bw * 0.25, x - bw * 0.7, guard - bw * 0.35);
      c.quadraticCurveTo(x, guard - bw * 0.9, x + bw * 0.7, guard - bw * 0.35);
      c.bezierCurveTo(x + gw * 0.4, guard - bw * 0.25, x + gw * 0.72, guard - bw * 0.7, x + gw * 0.74, guard - bw * 1.25);
      c.bezierCurveTo(x + gw * 0.78, guard - bw * 1.7, x + gw * 1.06, guard - bw * 1.6, x + gw, guard - bw * 1.1);
      c.bezierCurveTo(x + gw * 0.92, guard + bw * 0.1, x + gw * 0.5, guard + bw * 0.7, x + bw * 0.9, guard + bw * 0.6);
      c.quadraticCurveTo(x, guard + bw * 1.1, x - bw * 0.9, guard + bw * 0.6); c.closePath();
    };
    drop(c, gq, 'rgba(0,0,0,0.6)', bw * 0.4, 0, bw * 0.25);
    fillP(c, gq, lin(c, 0, guard - bw * 1.7, 0, guard + bw, ['#fff1bd', '#e8c25a', '#a8761e', '#5a3a0a', '#c8962e', '#3a2606']));
    within(c, gq, c => { c.fillStyle = lin(c, x - gw, 0, x + gw, 0, ['rgba(0,0,0,0.45)', 'rgba(255,255,255,0.12)', 'rgba(0,0,0,0)', 'rgba(255,255,255,0.1)', 'rgba(0,0,0,0.5)']); c.fillRect(x - gw * 1.2, guard - bw * 2, gw * 2.4, bw * 3.5); });
    inner(c, gq, 'rgba(255,240,190,0.8)', bw * 0.12, 0, bw * 0.08);
    inner(c, gq, 'rgba(40,20,0,0.75)', bw * 0.2, 0, -bw * 0.1);
    c.strokeStyle = 'rgba(70,40,0,0.6)'; c.lineWidth = bw * 0.05;
    for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(x + sd * bw * 0.9, guard + bw * 0.25); c.bezierCurveTo(x + sd * gw * 0.5, guard + bw * 0.3, x + sd * gw * 0.85, guard - bw * 0.2, x + sd * gw * 0.88, guard - bw * 1.15); c.stroke(); }
    // scroll volutes at the quillon ends, and filigree
    for (const sd of [-1, 1]) {
      const vx = x + sd * gw * 0.88, vy = guard - bw * 1.32, vr = bw * 0.36;
      c.beginPath(); c.arc(vx, vy, vr, 0, TAU); c.fillStyle = rad(c, vx, vy, 0, vr, ['#fff1bd', '#d9a83a', '#6a4a10'], vx - vr * 0.4, vy - vr * 0.5); c.fill();
      c.strokeStyle = 'rgba(60,30,0,0.85)'; c.lineWidth = bw * 0.045; c.beginPath();
      for (let k = 0; k <= 40; k++) { const a = sd * k * 0.32, rr = vr * (0.9 - k * 0.019); c.lineTo(vx + Math.cos(a) * rr, vy + Math.sin(a) * rr); } c.stroke();
      c.strokeStyle = 'rgba(255,240,190,0.5)'; c.lineWidth = bw * 0.02; c.beginPath(); c.arc(vx, vy, vr * 0.92, Math.PI * 1.1, Math.PI * 1.6); c.stroke();
      c.strokeStyle = 'rgba(70,40,0,0.55)'; c.lineWidth = bw * 0.03;
      for (let k = 0; k < 3; k++) { const u = 0.3 + k * 0.2, px = x + sd * gw * u, py = guard - bw * (0.05 + u * u * 1.0); c.beginPath(); c.arc(px, py, bw * 0.13, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(px - sd * bw * 0.25, py + bw * 0.1); c.quadraticCurveTo(px, py + bw * 0.35, px + sd * bw * 0.25, py + bw * 0.1); c.stroke(); }
    }
    // boss + gem
    c.beginPath(); c.arc(x, guard + bw * 0.12, bw * 0.62, 0, TAU); c.fillStyle = rad(c, x, guard + bw * 0.12, 0, bw * 0.62, ['#fff1bd', '#d9a83a', '#5a3a0a'], x - bw * 0.25, guard - bw * 0.2); c.fill();
    c.strokeStyle = 'rgba(50,25,0,0.8)'; c.lineWidth = bw * 0.05; c.stroke();
    gem(c, x, guard + bw * 0.12, bw * 0.4, '#b06bff', '#2a0a5a', '#f0dcff');
    // pommel: faceted gold with a small gem
    const py = gy + gripL + bw * 0.5, pr = bw * 0.62;
    const pm = c => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8; c.lineTo(x + Math.cos(a) * pr, py + Math.sin(a) * pr * 0.9); } c.closePath(); };
    fillP(c, pm, rad(c, x, py, 0, pr, ['#fff1bd', '#e8c25a', '#8a6418', '#3a2606'], x - pr * 0.3, py - pr * 0.4));
    c.strokeStyle = 'rgba(60,30,0,0.7)'; c.lineWidth = bw * 0.04; c.beginPath(); pm(c); c.stroke();
    c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8; c.moveTo(x + Math.cos(a) * pr * 0.55, py + Math.sin(a) * pr * 0.5); c.lineTo(x + Math.cos(a) * pr, py + Math.sin(a) * pr * 0.9); } c.strokeStyle = 'rgba(255,240,190,0.35)'; c.stroke();
    gem(c, x, py, pr * 0.42, '#b06bff', '#2a0a5a', '#f0dcff');
    c.fillStyle = metal(c, x - bw * 0.36, 0, x + bw * 0.36, 0, GOLD); c.fillRect(x - bw * 0.38, gy - bw * 0.06, bw * 0.76, bw * 0.16); c.fillRect(x - bw * 0.4, gy + gripL - bw * 0.08, bw * 0.8, bw * 0.16);
  }
  def('powerSword', (A, o) => {
    const s = sideOf(o); let t = 0, next = 1.2, strike = null, charge = 0, crawl = []; const art = Art(A);
    const geom = g => { const Hs = g.ch * 0.86, x = sideX(g, s, 0.3), tip = g.top + g.ch * 0.06; return { Hs, x, tip, guard: tip + Hs * 0.64, bw: g.ch * 0.045 }; };
    return {
      update(dt) {
        t += dt; charge = Math.max(0, charge - dt * 0.45); const g = G(A), K = g.K, q = geom(g);
        if (strike) { strike.age += dt; if (strike.age > 0.45) strike = null; }
        if (!strike && !this.ending && (next -= dt) <= 0) {
          next = R(2.4, 3.8);
          const sx0 = q.x + R(-0.15, 0.15) * g.W;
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
        const gw = g.ch * 0.15, gripL = g.ch * 0.13, aw = gw * 2.3, ah = guard - tip + bw * 2.2 + gripL + bw * 0.4, ax = aw / 2, ay = bw * 0.1; // art box, tip at (ax, ay)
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
        glow(c, x, guard + bw * 0.12, bw * 1.4, '#c08aff', (0.25 + 0.5 * ch) * f); // the gem answers the lightning
        for (const a of crawl) drawBolt(c, a.pts, '#d6b6ff', 1.6, K, f);
        if (strike) {
          const k = strike.age < 0.08 || (strike.age > 0.14 && strike.age < 0.22) ? 1 : 0.45, fade = 1 - strike.age / 0.45;
          strike.b.forEach((pts, i) => drawBolt(c, pts, '#d6b6ff', i ? 2.2 : 5, K, k * fade * f));
          c.globalAlpha = 0.18 * fade * f; c.fillStyle = '#e8d6ff'; c.fillRect(0, 0, g.W, g.H); c.globalAlpha = 1;
        }
        c.globalCompositeOperation = 'source-over';
      },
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
     19  Transformers — the AllSpark, turning in 3D, crackling blue
     ================================================================= */
  /* each face is covered in machined glyph grooves (procedural, angular, like an alien script) */
  const FACE_GLYPHS = Array.from({ length: 6 }, (_, f) => {
    const r = rng(100 + f), out = [[-0.88, -0.88, 0.88, -0.88, 0.88, 0.88, -0.88, 0.88, -0.88, -0.88]];
    const q = [-0.2, -0.07, 0.07, 0.2];
    for (const cx of [-0.52, 0, 0.52]) for (const cy of [-0.52, 0, 0.52]) {
      if (cx === 0 && cy === 0) { out.push([-0.16, 0, 0, -0.2, 0.16, 0, 0, 0.2, -0.16, 0], [0, -0.32, 0, 0.32], [-0.32, 0, 0.32, 0]); continue; }
      out.push([cx + q[0], cy - 0.22, cx + q[3], cy - 0.22]);
      for (let k = 0; k < 3; k++) {
        const x0 = cx + q[(r() * 4) | 0], y0 = cy + q[(r() * 4) | 0], d = r();
        const x1 = d < 0.4 ? x0 : clamp(x0 + (r() < 0.5 ? -0.14 : 0.14), cx - 0.2, cx + 0.2), y1 = d < 0.7 ? clamp(y0 + (r() < 0.5 ? -0.2 : 0.2), cy - 0.2, cy + 0.2) : y0;
        out.push([x0, y0, x1, y1]);
      }
    }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a)); out.push([ca * 0.26 - sa * 0.08, sa * 0.26 + ca * 0.08, ca * 0.78 - sa * 0.08, sa * 0.78 + ca * 0.08]); }
    return out;
  });
  def('allspark', (A, o) => {
    const s = sideOf(o); let t = 0, arcs = [];
    const V = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
    const F = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [4, 5, 1, 0], [3, 2, 6, 7]];
    const L = (() => { const v = [-0.4, -0.7, -0.6], l = Math.hypot(...v); return v.map(a => a / l); })();
    const grey = k => { const v = clamp(k, 0, 1.3); return `rgb(${Math.round(40 + 150 * v)},${Math.round(46 + 156 * v)},${Math.round(58 + 165 * v)})`; };
    return {
      update(dt) { t += dt; for (const a of arcs) a.age += dt; arcs = arcs.filter(a => a.age < 0.14); },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, S = g.ch * 0.15, cx = sideX(g, s, 0.3), cy = g.cy - g.ch * 0.02 + Math.sin(t * 1.1) * g.ch * 0.02;
        const yaw = t * 0.45, pitch = 0.5 + 0.18 * Math.sin(t * 0.6), cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
        const P = V.map(([x, y, z]) => { const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw, y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp; return [x1, y1, z2]; });
        const proj = ([x, y, z]) => { const k = S / (1 + z * 0.1); return [cx + x * k, cy + y * k]; };
        const pulse = 0.7 + 0.3 * Math.sin(t * 3);
        c.globalCompositeOperation = 'lighter';
        glow(c, cx, cy, S * 4, '#3a9cff', 0.28 * pulse * f); glow(c, cx, cy, S * 2, '#bff0ff', 0.2 * pulse * f);
        c.globalCompositeOperation = 'source-over';
        const faces = F.map((idx, fi) => { const pts = idx.map(i => P[i]); return { idx, fi, pts, z: pts.reduce((a, p) => a + p[2], 0) / 4 }; }).sort((a, b) => b.z - a.z);
        for (const fc of faces) {
          const [a, b, , d] = fc.pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
          let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
          const ctr = fc.pts.reduce((m, p) => [m[0] + p[0] / 4, m[1] + p[1] / 4, m[2] + p[2] / 4], [0, 0, 0]);
          if (n[0] * ctr[0] + n[1] * ctr[1] + n[2] * ctr[2] < 0) n = n.map(q => -q);
          const nl = Math.hypot(...n);
          if (n[2] / nl > 0.05) continue; // facing away: hidden by the faces in front
          const br = 0.22 + 0.78 * Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / nl), facing = -n[2] / nl;
          const sc = fc.pts.map(proj);
          c.globalAlpha = f; path(c, sc); c.closePath();
          // brushed metal: a broad reflection across the face, darker toward the far corner
          c.fillStyle = lin(c, sc[0][0], sc[0][1], sc[2][0], sc[2][1], [grey(br * 0.7), grey(br * 1.12), grey(br * 0.86), grey(br * 0.6)]); c.fill();
          c.fillStyle = lin(c, sc[1][0], sc[1][1], sc[3][0], sc[3][1], ['rgba(255,255,255,0.08)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.18)']); c.fill();
          // machined grooves: a dark cut, blue light inside it, a white-hot core
          const U = [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2, (b[2] - a[2]) / 2], W2 = [(d[0] - a[0]) / 2, (d[1] - a[1]) / 2, (d[2] - a[2]) / 2];
          const mp = (gu, gv) => proj([ctr[0] + gu * U[0] + gv * W2[0], ctr[1] + gu * U[1] + gv * W2[1], ctr[2] + gu * U[2] + gv * W2[2]]);
          c.beginPath();
          for (const l of FACE_GLYPHS[fc.fi]) for (let i = 0; i < l.length; i += 2) { const [px, py] = mp(l[i], l[i + 1]); i ? c.lineTo(px, py) : c.moveTo(px, py); }
          const lw = (0.6 + 0.4 * facing) * K;
          c.strokeStyle = 'rgba(6,10,20,0.85)'; c.lineWidth = 4.5 * lw; c.stroke();
          c.globalCompositeOperation = 'lighter';
          c.strokeStyle = `rgba(60,170,255,${0.55 * pulse * f})`; c.lineWidth = 3 * lw; c.stroke();
          c.strokeStyle = `rgba(210,245,255,${0.85 * pulse * f})`; c.lineWidth = 1.1 * lw; c.stroke();
          c.globalCompositeOperation = 'source-over';
          // chamfered edges catch the light
          path(c, sc); c.closePath(); c.strokeStyle = 'rgba(8,10,16,0.9)'; c.lineWidth = 2.4 * K; c.stroke();
          c.strokeStyle = `rgba(225,238,255,${0.25 + 0.4 * br})`; c.lineWidth = 1 * K; c.stroke();
        }
        c.globalAlpha = 1;
        const fdt = Math.min(0.1, A.T - (this.lastT ?? A.T)); this.lastT = A.T; // this effect spawns from draw(): use real frame time
        for (let n = this.ending ? 0 : every(this, 'arc', 21, fdt); n-- > 0;) {
          const [vx, vy] = proj(P[(Math.random() * 8) | 0]), a = Math.atan2(vy - cy, vx - cx) + R(-0.7, 0.7), l = S * R(0.8, 2.2);
          if (A.gpu) A.gpu.bolt(vx, vy, vx + Math.cos(a) * l, vy + Math.sin(a) * l, { color: '#7fd8ff', width: 18 * K, life: 0.14, forks: 1, rough: 0.3 });
          else arcs.push({ b: bolt(vx, vy, vx + Math.cos(a) * l, vy + Math.sin(a) * l, 1, 0.3), age: 0 });
        }
        if (A.gpu) for (let i = every(this, 'core', 14, fdt); i-- > 0;) A.gpu.emit('glow', { x: cx, y: cy, life: 0.4, size: S * R(3, 4.5), color: '#5fbfff', intensity: 0.12 * f });
        c.globalCompositeOperation = 'lighter';
        for (const a of arcs) a.b.forEach((pts, i) => drawBolt(c, pts, '#7fd8ff', i ? 1.2 : 2.2, K, (1 - a.age / 0.14) * f));
        c.globalCompositeOperation = 'source-over';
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

  /* =================================================================
     26  Deadpool & Wolverine — adamantium claws rip the screen open
     ================================================================= */
  def('clawSlash', A => {
    let t = 0, next = 0.8, n = 0; const cuts = [];
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K;
        for (const c of cuts) c.age += dt;
        while (cuts.length && cuts[0].age > 2.4) cuts.shift();
        if (!this.ending && (next -= dt) <= 0) {
          next = R(2, 3); const katana = n++ % 3 === 2, d = Math.random() < 0.5 ? 1 : -1;
          const a = d * R(0.9, 1.25) + (Math.random() < 0.5 ? 0 : Math.PI), len = g.ch * (katana ? R(0.85, 0.95) : R(0.6, 0.75)); // steep cuts in the side thirds, clear of the logo
          const cx = g.cx + (Math.random() < 0.5 ? -1 : 1) * g.W * R(0.27, 0.36), cy = g.cy + R(-0.06, 0.06) * g.ch;
          const lines = katana ? [0] : [-1, 0, 1];
          lines.forEach((k, i) => cuts.push({ x: cx - Math.sin(a) * k * 46 * K, y: cy + Math.cos(a) * k * 46 * K, a, len: len * (k ? 0.88 : 1), age: -i * 0.05, katana }));
          const ex = cx + (Math.cos(a) * len) / 2, ey = cy + (Math.sin(a) * len) / 2;
          A.burst(ex, ey, { c: katana ? ['#bfe6ff', '#ffffff'] : ['#ff2a3d', '#ffd21a', '#ffffff'], n: [16, 24], dir: a, spread: 0.6, g: 300, speed: [200, 500] });
        }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        for (const cut of cuts) {
          if (cut.age <= 0) continue;
          const p = sm(0, 0.12, cut.age), hot = 1 - sm(0.12, 0.9, cut.age), fade = 1 - sm(1.2, 2.4, cut.age);
          const ux = Math.cos(cut.a), uy = Math.sin(cut.a), nx = -uy, ny = ux, x0 = cut.x - (ux * cut.len) / 2, y0 = cut.y - (uy * cut.len) / 2;
          const wmax = (cut.katana ? 6 : 11) * K, N = 30, top = [], bot = [], itop = [], ibot = [];
          cut.jag = cut.jag || Array.from({ length: N + 1 }, () => [R(0.6, 1.25), R(0.6, 1.25)]); // ragged, torn edges
          for (let i = 0; i <= N; i++) {
            const u = (i / N) * p, w = wmax * Math.pow(Math.sin(Math.PI * (i / N)), 0.7), [ja, jb] = cut.katana ? [1, 1] : cut.jag[i], px = x0 + ux * cut.len * u, py = y0 + uy * cut.len * u;
            top.push([px + nx * w * ja, py + ny * w * ja]); bot.push([px - nx * w * jb, py - ny * w * jb]);
            itop.push([px + nx * w * 0.45, py + ny * w * 0.45]); ibot.push([px - nx * w * 0.45, py - ny * w * 0.45]);
          }
          const col = cut.katana ? '159,212,255' : '255,42,61';
          path(c, top.concat(bot.slice().reverse())); c.closePath();
          c.globalCompositeOperation = 'lighter';
          c.fillStyle = `rgba(${col},${0.85 * fade * f})`; c.fill();
          c.fillStyle = `rgba(255,${cut.katana ? 255 : 230},${cut.katana ? 255 : 180},${hot * f})`; c.fill();
          c.globalCompositeOperation = 'source-over';
          path(c, itop.concat(ibot.slice().reverse())); c.closePath(); // the rift itself: darkness behind the screen
          c.fillStyle = `rgba(8,2,4,${0.85 * fade * (1 - hot * 0.7) * f})`; c.fill();
          path(c, top.concat(bot.slice().reverse())); c.closePath();
          c.strokeStyle = `rgba(30,6,8,${0.5 * fade * (1 - hot) * f})`; c.lineWidth = 1.2 * K; c.stroke();
        }
      },
    };
  });

  /* =================================================================
     27  John Wick — a Continental gold coin spinning in neon light
     ================================================================= */
  /* struck gold: a raised, beaded rim, lettering round the field, an embossed device in the middle
     (laurel wreath, a star, a monogram on the front; a shield on the back), all in relief */
  function relief(c, draw, d) { // embossed: dark below-right, light above-left, then the face
    c.save(); c.translate(d, d); c.globalAlpha = 0.7; draw('#4a3006'); c.restore();
    c.save(); c.translate(-d * 0.6, -d * 0.6); c.globalAlpha = 0.85; draw('#fff4c8'); c.restore();
    draw(null);
  }
  function paintCoin(c, x, y, Rc, front) {
    const rnd = rng(front ? 31 : 37), face = c => c.arc(x, y, Rc, 0, TAU);
    fillP(c, face, rad(c, x, y, 0, Rc, front ? ['#e0b454', '#b88a2c', '#8a6418', '#4a3008'] : ['#d8a84a', '#ae8026', '#7e5a14', '#42290a'], x - Rc * 0.3, y - Rc * 0.35));
    within(c, face, c => { // satin field: concentric lathe marks
      c.strokeStyle = 'rgba(255,240,190,0.08)'; c.lineWidth = 0.6;
      for (let r = Rc * 0.1; r < Rc; r += Rc * 0.018) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
      speckle(c, rnd, x - Rc, y - Rc, Rc * 2, Rc * 2, 300, ['rgba(90,60,10,0.18)', 'rgba(255,245,200,0.15)'], 0.3, 0.9);
    });
    // raised rim and the beaded border inside it
    c.lineWidth = Rc * 0.1; c.strokeStyle = metal(c, x - Rc, y - Rc, x + Rc, y + Rc, GOLD); c.beginPath(); c.arc(x, y, Rc * 0.95, 0, TAU); c.stroke();
    inner(c, face, 'rgba(255,245,200,0.9)', Rc * 0.03, Rc * 0.015, Rc * 0.02);
    inner(c, face, 'rgba(60,35,0,0.8)', Rc * 0.04, -Rc * 0.015, -Rc * 0.02);
    c.lineWidth = Rc * 0.012; c.strokeStyle = 'rgba(70,45,5,0.7)'; c.beginPath(); c.arc(x, y, Rc * 0.89, 0, TAU); c.stroke();
    for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU, bx = x + Math.cos(a) * Rc * 0.845, by = y + Math.sin(a) * Rc * 0.845; c.beginPath(); c.arc(bx, by, Rc * 0.017, 0, TAU); c.fillStyle = rad(c, bx, by, 0, Rc * 0.017, ['#fff4c8', '#c8962e', '#6a4a10'], bx - Rc * 0.006, by - Rc * 0.006); c.fill(); }
    c.lineWidth = Rc * 0.01; c.beginPath(); c.arc(x, y, Rc * 0.6, 0, TAU); c.stroke();
    const tx = (s, a0, a1, sz) => relief(c, col => arcText(c, s, x, y, Rc * 0.72, a0, a1, sz, col || '#c8962e'), Rc * 0.008);
    if (front) { tx('CONTINENTAL', -Math.PI * 0.9, -Math.PI * 0.1, Rc * 0.13); tx('FEALTY · HONOR', Math.PI * 0.86, Math.PI * 0.14, Rc * 0.1); }
    else { tx('THE HIGH TABLE', -Math.PI * 0.92, -Math.PI * 0.08, Rc * 0.115); tx('· MARKER ·', Math.PI * 0.8, Math.PI * 0.2, Rc * 0.1); }
    // the device
    const wreath = col => { // two laurel branches
      for (const sd of [-1, 1]) for (let i = 0; i < 9; i++) {
        const a = Math.PI / 2 + sd * (0.25 + i * 0.27), lx = x + Math.cos(a) * Rc * 0.45, ly = y + Math.sin(a) * Rc * 0.45;
        c.save(); c.translate(lx, ly); c.rotate(a + sd * 0.9); c.fillStyle = col || '#d9a83a';
        c.beginPath(); c.ellipse(0, 0, Rc * 0.07, Rc * 0.028, 0, 0, TAU); c.fill(); c.restore();
      }
    };
    relief(c, wreath, Rc * 0.01);
    if (front) {
      relief(c, col => { c.save(); c.translate(x, y - Rc * 0.31); c.beginPath(); starPts(Rc * 0.085, 0.45).forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); c.fillStyle = col || '#e8c25a'; c.fill(); c.restore(); }, Rc * 0.008);
      relief(c, col => { c.font = `italic ${Rc * 0.5}px "Playfair Display", Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col || '#d0a040'; c.fillText('C', x, y + Rc * 0.04); }, Rc * 0.014);
    } else {
      relief(c, col => { c.save(); c.translate(x, y); c.beginPath(); shieldPath(c, 0, 0, Rc * 0.3); c.fillStyle = col || '#c8962e'; c.fill(); c.restore(); }, Rc * 0.012);
      c.strokeStyle = 'rgba(80,50,5,0.6)'; c.lineWidth = Rc * 0.012; c.beginPath(); c.moveTo(x, y - Rc * 0.26); c.lineTo(x, y + Rc * 0.28); c.moveTo(x - Rc * 0.2, y - Rc * 0.04); c.lineTo(x + Rc * 0.2, y - Rc * 0.04); c.stroke();
    }
    // neon picked up on the rim: violet from the left, magenta from the right
    inner(c, face, 'rgba(150,110,255,0.55)', Rc * 0.06, Rc * 0.04, 0);
    inner(c, face, 'rgba(255,90,210,0.4)', Rc * 0.06, -Rc * 0.04, 0);
  }
  def('coin', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, Rc = g.ch * 0.19, x = sideX(g, s, 0.3), y = g.cy + Math.sin(t * 1.1) * g.ch * 0.02;
        const th = t * 1.9, sx = Math.cos(th), sn = Math.sin(th), ex = Rc * 0.12 * sn, B = Rc * 2.1;
        const ft = fontsTag(), front = art('front', B, B, c => paintCoin(c, B / 2, B / 2, Rc, true), ft), back = art('back', B, B, c => paintCoin(c, B / 2, B / 2, Rc, false), ft);
        c.globalCompositeOperation = 'lighter';
        glow(c, x - Rc * 1.2, y - Rc * 0.6, g.ch * 0.55, '#9a6bff', 0.2 * f); glow(c, x + Rc * 1.2, y + Rc * 0.6, g.ch * 0.5, '#ff4fd2', 0.14 * f); glow(c, x, y, Rc * 1.8, '#ffd36b', 0.06 * f);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        // reeded edge, seen as the coin turns
        const ax = Math.max(0.03, Math.abs(sx));
        c.fillStyle = lin(c, 0, y - Rc, 0, y + Rc, ['#3a2606', '#c8962e', '#fff1bd', '#a87c22', '#5a3c0c', '#c8962e', '#2a1a04']);
        c.beginPath(); c.ellipse(x + ex, y, Rc * ax, Rc, 0, 0, TAU); c.fill();
        c.fillRect(Math.min(x, x + ex), y - Rc, Math.abs(ex), Rc * 2);
        if (Math.abs(sn) > 0.15) {
          c.strokeStyle = 'rgba(50,30,5,0.55)'; c.lineWidth = Math.max(0.6, 1 * K); c.beginPath();
          const sg = Math.sign(ex); for (let k = -28; k <= 28; k++) { const v = Math.sin((k / 28) * Math.PI / 2), yy = y + v * Rc * 0.985, w = Math.sqrt(Math.max(0, 1 - v * v)) * Rc * ax; c.moveTo(x + sg * w, yy); c.lineTo(x + ex + sg * w, yy); }
          c.stroke();
        }
        put(c, sx > 0 ? front : back, x, y, B, B, 0, ax, 1, f);
        // a specular band sweeps across as it turns
        c.save(); c.translate(x, y); c.scale(ax, 1); c.beginPath(); c.arc(0, 0, Rc, 0, TAU); c.clip(); c.globalCompositeOperation = 'lighter';
        const b = Math.sin(th * 2) * Rc;
        c.fillStyle = lin(c, b - Rc * 0.4, -Rc, b + Rc * 0.4, Rc, ['rgba(255,255,255,0)', `rgba(255,250,220,${0.22 * f})`, 'rgba(255,255,255,0)']); c.fillRect(-Rc, -Rc, Rc * 2, Rc * 2);
        c.restore();
        c.globalCompositeOperation = 'lighter';
        if (sx > 0.92) star4(c, x - Rc * 0.5, y - Rc * 0.65, Rc * 0.45, f * (sx - 0.92) / 0.08);
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      },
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
     31  Guardians of the Galaxy Vol. 3 — a jump point tearing open
     ================================================================= */
  def('hyperspace', A => {
    let t = 0; const streaks = Array.from({ length: 90 }, () => ({ a: R(0, TAU), r: R(0.1, 1), v: R(0.15, 0.4), c: pick(['#ffffff', '#ffb3dc', '#9fe4ff', '#d6b6ff']) }));
    return {
      update(dt) {
        t += dt; for (const s of streaks) { s.r += s.v * dt * (0.3 + s.r * 2.2); if (s.r > 1.3) { s.r = R(0.25, 0.35); s.a = R(0, TAU); } }
        if (A.gpu) { const g = G(A), K = g.K; for (let i = every(this, 'warp', 140, dt); i-- > 0;) { const a = R(0, TAU), r0 = g.ch * R(0.32, 0.45), v = R(500, 1300) * K; A.gpu.emit('spark', { x: g.cx + Math.cos(a) * r0, y: g.cy + Math.sin(a) * r0 * 0.85, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.85, life: R(0.6, 1.2), size: R(1.5, 3) * K, color: pick(['#ffffff', '#ffb3dc', '#9fe4ff', '#d6b6ff']), intensity: 2.4 * this.fa }); } }
      },
      draw() {
        const g = G(A), c = pen(A, 'lighter'), f = this.fa, K = g.K, x = g.cx, y = g.cy, M = Math.max(g.W, g.ch) * 0.62, rot = t * 0.5;
        const arms = ['#ff5fa2', '#1fd5f9', '#8a5bff', '#ffb03a'];
        arms.forEach((col, ai) => {
          for (let k = 0; k < 46; k++) {
            const u = k / 46, r = g.ch * 0.28 + u * M, a = rot + ai * (TAU / 4) + Math.log(1 + u * 6) * 1.5;
            glow(c, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.85, g.ch * (0.05 + u * 0.16), col, 0.12 * f * (1 - u * 0.7));
          }
        });
        for (const s of streaks) {
          const r0 = g.ch * 0.28 + s.r * M * 0.8, r1 = r0 + M * 0.08 * s.r;
          c.strokeStyle = rgba(s.c, Math.min(1, s.r) * 0.7 * f); c.lineWidth = (0.8 + s.r * 2) * K;
          c.beginPath(); c.moveTo(x + Math.cos(s.a) * r0, y + Math.sin(s.a) * r0 * 0.85); c.lineTo(x + Math.cos(s.a) * r1, y + Math.sin(s.a) * r1 * 0.85); c.stroke();
        }
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = rad(c, x, y, g.ch * 0.15, g.ch * 0.42, [`rgba(0,0,0,${0.85 * f})`, 'rgba(0,0,0,0)']); c.beginPath(); c.arc(x, y, g.ch * 0.42, 0, TAU); c.fill();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = `rgba(255,220,255,${0.35 * f})`; c.lineWidth = 2 * K; c.shadowColor = '#ff8ad0'; c.shadowBlur = 18 * K;
        c.beginPath(); c.ellipse(x, y, g.ch * 0.37 * (1 + 0.02 * Math.sin(t * 3)), g.ch * 0.37 * 0.85, 0, 0, TAU); c.stroke(); c.shadowBlur = 0;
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
     33  The Mitchells vs. the Machines — Katie's marker doodles come alive
     ================================================================= */
  def('doodle', A => {
    let t = 0, set = null, born = 0;
    const starPts = (x, y, r) => { const p = []; for (let i = 0; i <= 10; i++) { const rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + (i * Math.PI) / 5; p.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); } return p; };
    const heartPts = (x, y, r) => { const p = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; p.push([x + r * 0.06 * 16 * Math.pow(Math.sin(a), 3), y - r * 0.06 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]); } return p; };
    const spiral = (x, y, r) => { const p = []; for (let i = 0; i <= 50; i++) { const a = i * 0.35, rr = (r * i) / 50; p.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); } return p; };
    function build() { // positions in units of the picture height, relative to the centre
      const els = [];
      [['#ff5fa2', 0.62], ['#ffd23c', 0.56], ['#5ad1ff', 0.5]].forEach(([col, r], i) => {
        const p = []; for (let k = 0; k <= 40; k++) { const a = Math.PI * (1.08 + (0.84 * k) / 40); p.push([Math.cos(a) * r * 1.15, 0.12 + Math.sin(a) * r]); }
        els.push({ pts: p, col, w: 7, d: i * 0.25 });
      });
      for (const sd of [-1, 1]) {
        els.push({ pts: starPts(sd * R(0.62, 0.78), R(-0.28, -0.12), 0.07), col: pick(['#ffd23c', '#7de07d', '#ff5fa2']), w: 5, d: 1 });
        els.push({ pts: heartPts(sd * R(0.6, 0.75), R(0.1, 0.28), 0.06), col: '#ff5fa2', w: 5, d: 1.4 });
        els.push({ pts: spiral(sd * R(0.85, 0.95), R(-0.05, 0.1), 0.06), col: '#b07bff', w: 4, d: 1.8 });
      }
      const sun = [], sx = -0.92, sy = -0.33; for (let k = 0; k <= 30; k++) { const a = (k / 30) * TAU; sun.push([sx + Math.cos(a) * 0.07, sy + Math.sin(a) * 0.07]); }
      els.push({ pts: sun, col: '#ffd23c', w: 5, d: 2.2 });
      for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; els.push({ pts: [[sx + Math.cos(a) * 0.1, sy + Math.sin(a) * 0.1], [sx + Math.cos(a) * 0.15, sy + Math.sin(a) * 0.15]], col: '#ffd23c', w: 4, d: 2.5 + k * 0.05 }); }
      els.push({ pts: [[sx - 0.03, sy - 0.015], [sx - 0.028, sy - 0.01]], col: '#2a2a2a', w: 4, d: 2.9 }, { pts: [[sx + 0.028, sy - 0.015], [sx + 0.03, sy - 0.01]], col: '#2a2a2a', w: 4, d: 2.9 });
      const sm1 = []; for (let k = 0; k <= 12; k++) { const a = 0.3 + (k / 12) * (Math.PI - 0.6); sm1.push([sx + Math.cos(a) * 0.035, sy + 0.005 + Math.sin(a) * 0.03]); } els.push({ pts: sm1, col: '#2a2a2a', w: 3, d: 3 });
      for (let k = 0; k < 6; k++) { const x = R(-0.95, 0.95), y = pick([R(-0.42, -0.3), R(0.33, 0.43)]), r = 0.025; els.push({ pts: [[x - r, y], [x + r, y]], col: '#ffffff', w: 3, d: 3.2 + k * 0.1 }, { pts: [[x, y - r], [x, y + r]], col: '#ffffff', w: 3, d: 3.25 + k * 0.1 }); }
      return els;
    }
    return {
      update(dt) { t += dt; if (!set || t - born > 11) { set = build(); born = t; } },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, U = g.ch, lt = t - born, frame = Math.floor(t * 8);
        const erase = sm(9.6, 10.8, lt);
        for (const [ei, e] of set.entries()) {
          const p = sm(e.d, e.d + 0.55, lt), n = Math.max(0, Math.floor(p * (e.pts.length - 1) * (1 - erase)));
          if (n < 1) continue;
          const jit = (i, k) => (Math.sin((i * 12.9898 + k * 78.233 + frame * 3.7 + ei * 9.1) * 43758.5453) % 1) * 1.8 * K;
          c.beginPath();
          for (let i = 0; i <= n; i++) { const [px, py] = e.pts[i], x = g.cx + px * U + jit(i, 1), y = g.cy + py * U + jit(i, 2); i ? c.lineTo(x, y) : c.moveTo(x, y); }
          c.strokeStyle = e.col; c.globalAlpha = 0.28 * f; c.lineWidth = e.w * 1.7 * K; c.stroke(); // ink bleeding into the paper
          c.globalAlpha = 0.95 * f; c.lineWidth = e.w * K; c.stroke();
          c.globalAlpha = f; c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = e.w * 0.3 * K; c.stroke();
        }
        c.globalAlpha = 1;
      },
    };
  });

  /* =================================================================
     34  The Sheep Detectives — a magnifying glass following hoofprints
     ================================================================= */
  /* A brass-rimmed reading glass with a turned walnut handle wanders down one side, following a trail
     of cloven hoofprints; under the lens the meadow floor shows magnified, prints pressed into it. */
  function paintMeadow(c, w, h) { // the ground seen through the lens: soil, clover, grass blades
    const rnd = rng(71);
    c.fillStyle = lin(c, 0, 0, w, h, ['#4a4228', '#5a5030', '#3e3a22']); c.fillRect(0, 0, w, h);
    speckle(c, rnd, 0, 0, w, h, (w * h) / 60, ['rgba(30,24,12,0.5)', 'rgba(120,100,60,0.35)', 'rgba(80,90,40,0.4)'], 0.4, 1.6);
    for (let i = 0; i < (w * h) / 900; i++) { // grass blades
      const x = rnd() * w, y = rnd() * h, l = 6 + rnd() * 14, a = -Math.PI / 2 + (rnd() - 0.5) * 1.2;
      c.strokeStyle = `rgba(${90 + rnd() * 60 | 0},${120 + rnd() * 50 | 0},${50 + rnd() * 30 | 0},${0.5 + rnd() * 0.4})`; c.lineWidth = 0.8 + rnd();
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 3, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
    }
    for (let i = 0; i < (w * h) / 9000; i++) { const x = rnd() * w, y = rnd() * h; for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + rnd(); c.fillStyle = 'rgba(70,110,50,0.75)'; c.beginPath(); c.ellipse(x + Math.cos(a) * 3, y + Math.sin(a) * 3, 3.2, 2.4, a, 0, TAU); c.fill(); } } // clover
  }
  function paintHoof(c, x, y, s, a) { // a cloven print pressed into soil
    c.save(); c.translate(x, y); c.rotate(a);
    for (const sd of [-1, 1]) {
      const P = c => c.ellipse(sd * s * 0.3, 0, s * 0.24, s * 0.5, sd * 0.18, 0, TAU);
      fillP(c, P, 'rgba(28,18,8,0.8)');
      inner(c, P, 'rgba(0,0,0,0.8)', s * 0.2, 0, s * 0.12);
      c.strokeStyle = 'rgba(170,140,90,0.45)'; c.lineWidth = s * 0.07; c.beginPath(); c.ellipse(sd * s * 0.3, s * 0.03, s * 0.27, s * 0.53, sd * 0.18, 0.2, Math.PI - 0.2); c.stroke();
    }
    c.restore();
  }
  function paintMagnifier(c, x, y, Rl, part) { // 'handle' (pointing along +x) or 'rim'
    const rnd = rng(73), hl = Rl * 1.45, hw = Rl * 0.13;
    if (part === 'handle') {
    // handle: brass ferrule, then turned walnut with rings, brass end cap
    const fer = c => c.rect(x + Rl * 1.02, y - hw * 0.8, Rl * 0.3, hw * 1.6);
    drop(c, c => { c.rect(x + Rl, y - hw, hl + Rl * 0.2, hw * 2); }, 'rgba(0,0,0,0.55)', Rl * 0.08, Rl * 0.04, Rl * 0.06);
    const wood = c => { c.moveTo(x + Rl * 1.3, y - hw * 0.85); c.bezierCurveTo(x + Rl * 1.7, y - hw * 1.25, x + Rl * 2.3, y - hw * 1.1, x + Rl + hl, y - hw * 0.9); c.lineTo(x + Rl + hl, y + hw * 0.9); c.bezierCurveTo(x + Rl * 2.3, y + hw * 1.1, x + Rl * 1.7, y + hw * 1.25, x + Rl * 1.3, y + hw * 0.85); c.closePath(); };
    fillP(c, wood, lin(c, 0, y - hw * 1.2, 0, y + hw * 1.2, ['#2a1408', '#7a4422', '#a8683a', '#5a2e14', '#1a0a04']));
    within(c, wood, c => { grain(c, rnd, x + Rl, y - hw * 1.3, hl, hw * 2.6, 18, 'rgba(20,8,0,0.45)', 0.8, 0.04); for (const u of [0.42, 0.48, 0.9]) { c.fillStyle = 'rgba(20,8,0,0.45)'; c.fillRect(x + Rl + hl * u, y - hw * 1.3, hl * 0.012, hw * 2.6); } });
    spec(c, x + Rl * 1.9, y - hw * 0.55, Rl * 0.4, hw * 0.16, 0, 0.45);
    fillP(c, fer, lin(c, 0, y - hw, 0, y + hw, BRASS));
    c.fillStyle = 'rgba(40,25,5,0.5)'; for (const u of [0.25, 0.75]) c.fillRect(x + Rl * 1.02 + Rl * 0.3 * u, y - hw * 0.8, Rl * 0.015, hw * 1.6);
    c.beginPath(); c.ellipse(x + Rl + hl, y, hw * 0.35, hw * 0.92, 0, 0, TAU); c.fillStyle = lin(c, 0, y - hw, 0, y + hw, BRASS); c.fill();
    return; }
    // the rim: a brass torus with a bevel and knurled outer band
    c.lineWidth = Rl * 0.13; c.strokeStyle = metal(c, x - Rl, y - Rl, x + Rl, y + Rl, BRASS); c.beginPath(); c.arc(x, y, Rl, 0, TAU); c.stroke();
    c.lineWidth = Rl * 0.03; c.strokeStyle = 'rgba(255,240,200,0.55)'; c.beginPath(); c.arc(x, y, Rl * 0.97, Math.PI * 1.05, Math.PI * 1.75); c.stroke();
    c.strokeStyle = 'rgba(40,25,5,0.6)'; c.beginPath(); c.arc(x, y, Rl * 1.03, Math.PI * 0.1, Math.PI * 0.85); c.stroke();
    c.lineWidth = Rl * 0.012; c.strokeStyle = 'rgba(40,25,5,0.45)'; c.beginPath();
    for (let i = 0; i < 120; i++) { const a = (i / 120) * TAU; c.moveTo(x + Math.cos(a) * Rl * 1.025, y + Math.sin(a) * Rl * 1.025); c.lineTo(x + Math.cos(a + 0.02) * Rl * 1.06, y + Math.sin(a + 0.02) * Rl * 1.06); }
    c.stroke();
    c.lineWidth = Rl * 0.018; c.strokeStyle = 'rgba(30,20,5,0.75)'; c.beginPath(); c.arc(x, y, Rl * 0.935, 0, TAU); c.stroke();
  }
  function paintLensGlass(c, x, y, Rl) { // reflections that stay put while the lens moves
    const P = c => c.arc(x, y, Rl * 0.93, 0, TAU);
    within(c, P, c => {
      c.fillStyle = rad(c, x, y, Rl * 0.55, Rl * 0.95, ['rgba(0,0,0,0)', 'rgba(10,8,4,0.45)']); c.fillRect(x - Rl, y - Rl, Rl * 2, Rl * 2); // edge falloff
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = Rl * 0.06; c.beginPath(); c.arc(x, y, Rl * 0.78, Math.PI * 1.1, Math.PI * 1.42); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.2)'; c.lineWidth = Rl * 0.03; c.beginPath(); c.arc(x, y, Rl * 0.7, Math.PI * 1.5, Math.PI * 1.6); c.stroke();
      spec(c, x + Rl * 0.45, y + Rl * 0.5, Rl * 0.22, Rl * 0.06, -0.8, 0.25);
      c.strokeStyle = 'rgba(120,200,255,0.3)'; c.lineWidth = Rl * 0.025; c.beginPath(); c.arc(x, y, Rl * 0.91, 0, TAU); c.stroke(); // chromatic edge
      c.strokeStyle = 'rgba(255,150,90,0.22)'; c.beginPath(); c.arc(x, y, Rl * 0.885, 0, TAU); c.stroke();
    });
  }
  def('magnifier', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    const route = (g, ph) => [sideX(g, s, 0.31) + g.W * 0.07 * Math.sin(ph * 1.7 + 0.5), g.cy + g.ch * 0.3 * Math.sin(ph)]; // wanders down one side, clear of the logo
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, ph = t * 0.32 + 2, [lx, ly] = route(g, ph), Rl = g.ch * 0.15, Z = 1.8;
        const mw = g.W * 0.36, mx0 = sideX(g, s, 0.31) - mw / 2, meadow = art('meadow', mw, g.ch, paintMeadow, `${Math.round(mx0)}`);
        const hs = 9 * K, hoof = art('hoof', hs * 3, hs * 3, c => paintHoof(c, hs * 1.5, hs * 1.5, hs, 0));
        const B = Rl * 5.4, frame = art('frame', B, Rl * 2.6, c => paintMagnifier(c, Rl * 1.3, Rl * 1.3, Rl, 'handle')), glass = art('glass', Rl * 2.4, Rl * 2.4, c => { paintLensGlass(c, Rl * 1.2, Rl * 1.2, Rl); paintMagnifier(c, Rl * 1.2, Rl * 1.2, Rl, 'rim'); });
        const prints = (scale) => { // the trail up to the lens, faint outside it
          for (let k = -46; k <= 2; k++) {
            const pp = ph - 0.05 + k * 0.03, [x, y] = route(g, pp), [x2, y2] = route(g, pp + 0.01), a = Math.atan2(y2 - y, x2 - x) + Math.PI / 2, sd = k % 2 ? 1 : -1;
            put(c, hoof, x + Math.cos(a) * sd * 9 * K, y + Math.sin(a) * sd * 9 * K, hs * 3, hs * 3, a, 1, 1, scale * (1 - Math.max(0, -k - 30) / 16));
          }
        };
        c.globalAlpha = f; prints(0.22);
        // under the lens: the ground, magnified
        c.save(); c.beginPath(); c.arc(lx, ly, Rl * 0.93, 0, TAU); c.clip();
        c.translate(lx, ly); c.scale(Z, Z); c.translate(-lx, -ly); c.globalAlpha = f;
        c.drawImage(meadow, mx0, g.top, mw, g.ch);
        prints(1);
        blit(c, A.sprite({ s: 'woolTuft', c: '#ffffff' }, 96), route(g, ph - 0.2)[0] + 22 * K, route(g, ph - 0.2)[1] - 12 * K, 22 * K, 0.4, 1, f);
        c.restore();
        c.globalCompositeOperation = 'lighter'; glow(c, lx - Rl * 0.2, ly - Rl * 0.2, Rl * 0.9, '#fff2c8', 0.12 * f); c.globalCompositeOperation = 'source-over';
        const ha = (s > 0 ? 0.65 : Math.PI - 0.65) + Math.sin(t * 0.5) * 0.08; // the handle trails down and outward
        c.globalAlpha = f; c.save(); c.translate(lx, ly); c.rotate(ha); c.drawImage(frame, -Rl * 1.3, -Rl * 1.3, B, Rl * 2.6); c.restore();
        c.drawImage(glass, lx - Rl * 1.2, ly - Rl * 1.2, Rl * 2.4, Rl * 2.4);
        c.globalAlpha = 1;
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

  /* ---------- The Super Mario Bros. Movie — a warp pipe, ? blocks popping coins, a Super Mushroom ---------- */
  const PIPE = ['#062a06', '#147014', '#3cb43c', '#b8ffa0', '#5ad04a', '#1e8a1e', '#0a3a0a'];
  function paintPipe(c, x, y, w, h) { // y = top of the lip
    const body = c => c.rect(x - w * 0.42, y + w * 0.22, w * 0.84, h);
    fillP(c, body, lin(c, x - w * 0.42, 0, x + w * 0.42, 0, PIPE));
    const lip = c => c.rect(x - w / 2, y, w, w * 0.24);
    fillP(c, lip, lin(c, x - w / 2, 0, x + w / 2, 0, PIPE)); inner(c, lip, 'rgba(0,30,0,0.7)', w * 0.03, 0, -w * 0.02);
    c.fillStyle = 'rgba(0,30,0,0.5)'; c.fillRect(x - w * 0.42, y + w * 0.24, w * 0.84, w * 0.04);
    c.beginPath(); c.ellipse(x, y + w * 0.01, w * 0.44, w * 0.05, 0, 0, TAU); c.fillStyle = '#021202'; c.fill();
  }
  function paintQBlock(c, x, y, s, used) {
    const P = c => c.rect(x - s / 2, y - s / 2, s, s);
    fillP(c, P, used ? lin(c, x, y - s / 2, x, y + s / 2, ['#b0784a', '#7a4a24']) : lin(c, x - s / 2, y - s / 2, x + s / 2, y + s / 2, ['#ffe27a', '#ffb81c', '#e08a00']));
    inner(c, P, used ? 'rgba(255,220,180,0.4)' : 'rgba(255,255,220,0.85)', s * 0.06, s * 0.04, s * 0.04);
    inner(c, P, 'rgba(90,40,0,0.8)', s * 0.07, -s * 0.04, -s * 0.04);
    c.fillStyle = 'rgba(60,30,0,0.8)'; for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { c.beginPath(); c.arc(x + dx * s * 0.36, y + dy * s * 0.36, s * 0.04, 0, TAU); c.fill(); }
    if (!used) {
      c.font = `900 ${s * 0.72}px Inter, Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = 'rgba(100,40,0,0.75)'; c.fillText('?', x + s * 0.05, y + s * 0.07); c.fillStyle = '#fff8e8'; c.fillText('?', x, y + s * 0.02);
    }
  }
  function paintMushroom(c, x, y, r) { // y = ground
    const stem = c => { c.moveTo(x - r * 0.5, y); c.quadraticCurveTo(x - r * 0.62, y - r * 0.55, x - r * 0.45, y - r * 0.8); c.lineTo(x + r * 0.45, y - r * 0.8); c.quadraticCurveTo(x + r * 0.62, y - r * 0.55, x + r * 0.5, y); c.closePath(); };
    fillP(c, stem, lin(c, x - r * 0.6, 0, x + r * 0.6, 0, ['#c8a878', '#fff0d0', '#d8b888']));
    c.fillStyle = '#141010'; for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(x + sd * r * 0.18, y - r * 0.45, r * 0.07, r * 0.15, 0, 0, TAU); c.fill(); }
    const cap = c => { c.moveTo(x - r * 1.05, y - r * 0.72); c.bezierCurveTo(x - r * 1.1, y - r * 1.9, x + r * 1.1, y - r * 1.9, x + r * 1.05, y - r * 0.72); c.quadraticCurveTo(x, y - r * 0.55, x - r * 1.05, y - r * 0.72); c.closePath(); };
    fillP(c, cap, rad(c, x - r * 0.3, y - r * 1.45, 0, r * 1.4, ['#ff6a5a', '#e01818', '#7a0808']));
    within(c, cap, c => { for (const [dx, dy, rr] of [[0, -1.42, 0.32], [-0.75, -1.05, 0.28], [0.75, -1.05, 0.28]]) { c.beginPath(); c.arc(x + dx * r, y + dy * r, rr * r, 0, TAU); c.fillStyle = rad(c, x + dx * r - rr * r * 0.3, y + dy * r - rr * r * 0.3, 0, rr * r, ['#ffffff', '#eeeeee', '#c8c8c8']); c.fill(); } });
    inner(c, cap, 'rgba(255,220,220,0.6)', r * 0.08, r * 0.03, r * 0.05);
    spec(c, x - r * 0.35, y - r * 1.5, r * 0.25, r * 0.12, -0.5, 0.7);
  }
  function paintMarioCoin(c, x, y, r) {
    c.beginPath(); c.ellipse(x, y, r * 0.75, r, 0, 0, TAU); c.fillStyle = lin(c, x - r, y - r, x + r, y + r, GOLD); c.fill();
    c.lineWidth = r * 0.1; c.strokeStyle = '#a06a10'; c.stroke();
    c.fillStyle = '#c88a18'; c.fillRect(x - r * 0.1, y - r * 0.55, r * 0.2, r * 1.1); c.fillStyle = 'rgba(255,250,210,0.8)'; c.fillRect(x - r * 0.1, y - r * 0.55, r * 0.06, r * 1.1);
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
        }
        bumped = bumped.map(b => Math.max(0, b - dt));
        for (const cn of coins) { cn.age += dt; cn.vy += 2600 * K * dt; cn.y += cn.vy * dt; }
        while (coins.length && coins[0].age > 0.7) { const cn = coins.shift(); A.burst(cn.x, cn.y, { c: ['#fff6c8', '#ffe27a'], n: [8, 12], g: 0, speed: [60, 160], size: [4, 8] }); }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, bs = g.ch * 0.1, bx = sideX(g, s, 0.3), by = g.top + g.ch * 0.26;
        const pw = g.ch * 0.2, ph = g.ch * 0.3, px = sideX(g, s, 0.33), py = g.bot - ph;
        const pipe = art('pipe', pw * 1.1, ph + 2, c => paintPipe(c, pw * 0.55, 0, pw, ph)), mr = g.ch * 0.07, mush = art('mush', mr * 2.4, mr * 2.1, c => paintMushroom(c, mr * 1.2, mr * 2.0, mr));
        const blk = art('blk', bs * 1.1, bs * 1.1, c => paintQBlock(c, bs * 0.55, bs * 0.55, bs, false), `${(typeof document !== 'undefined' && document.fonts?.status) || ''}`), cn = art('coin', bs * 0.7, bs * 0.9, c => paintMarioCoin(c, bs * 0.35, bs * 0.45, bs * 0.38));
        // a Super Mushroom rises out of the pipe, waits, and sinks again
        const mph = t % 7, rise = sm(0.5, 1.4, mph) * (1 - sm(4.6, 5.5, mph));
        c.save(); c.beginPath(); c.rect(px - pw, g.top, pw * 2, py - g.top + pw * 0.02); c.clip();
        c.globalAlpha = f; c.drawImage(mush, px - mr * 1.2, py + mr * 2.2 * (1 - rise) - mr * 2.0, mr * 2.4, mr * 2.1); c.restore();
        c.globalAlpha = f; c.drawImage(pipe, px - pw * 0.55, py, pw * 1.1, ph + 2);
        for (let i = 0; i < 2; i++) { const b = bumped[i], lift = b > 0 ? Math.sin((1 - b / 0.25) * Math.PI) * bs * 0.25 : 0; c.drawImage(blk, bx + (i ? 0.55 : -0.55) * bs * 1.05 - bs * 0.55, by - lift - bs * 0.55, bs * 1.1, bs * 1.1); }
        for (const k of coins) put(c, cn, k.x, k.y, bs * 0.7, bs * 0.9, 0, Math.cos(k.age * 18), 1, f);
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

  /* ---------- Detective Pikachu — the electric mouse in his deerstalker, cheeks crackling ---------- */
  function paintPikachu(c, x, y, H) { // y = feet
    const X = u => x + u * H, Y = v => y - v * H, YEL = ['#fff6a0', '#ffd21a', '#c89000'];
    const blob = (cx, cy, rx, ry, cols, rot = 0) => { const P = c => c.ellipse(X(cx), Y(cy), rx * H, ry * H, rot, 0, TAU); fillP(c, P, rad(c, X(cx - rx * 0.3), Y(cy + ry * 0.35), 0, Math.max(rx, ry) * H * 1.3, cols)); inner(c, P, 'rgba(120,60,0,0.45)', H * 0.04, -H * 0.012, -H * 0.02); return P; };
    // lightning-bolt tail behind
    const tail = c => { const pts = [[0.1, 0.22], [0.3, 0.3], [0.22, 0.42], [0.44, 0.52], [0.34, 0.62], [0.6, 0.86], [0.66, 0.76], [0.5, 0.6], [0.6, 0.55], [0.38, 0.45], [0.46, 0.38], [0.18, 0.26]]; pts.forEach(([u, v], i) => (i ? c.lineTo(X(u), Y(v)) : c.moveTo(X(u), Y(v)))); c.closePath(); };
    fillP(c, tail, lin(c, X(0.1), Y(0.2), X(0.6), Y(0.8), ['#8a5a20', '#d8a000', '#ffd21a', '#fff27a'])); inner(c, tail, 'rgba(120,60,0,0.5)', H * 0.03, -H * 0.01, -H * 0.01);
    blob(-0.1, 0.03, 0.08, 0.035, YEL); blob(0.1, 0.03, 0.08, 0.035, YEL); // feet
    blob(0, 0.24, 0.19, 0.23, YEL); // body
    blob(-0.15, 0.32, 0.05, 0.08, YEL, 0.5); blob(0.15, 0.32, 0.05, 0.08, YEL, -0.5); // arms
    // ears: long, black-tipped
    for (const sd of [-1, 1]) {
      const E = c => { c.moveTo(X(sd * 0.08), Y(0.72)); c.quadraticCurveTo(X(sd * 0.26), Y(0.88), X(sd * 0.34), Y(1.02)); c.quadraticCurveTo(X(sd * 0.2), Y(0.92), X(sd * 0.18), Y(0.7)); c.closePath(); };
      fillP(c, E, lin(c, X(sd * 0.1), Y(0.72), X(sd * 0.34), Y(1.02), ['#ffd21a', '#ffe14d', [0.62, '#ffd21a'], [0.66, '#1a1410'], '#0a0806']));
      inner(c, E, 'rgba(120,60,0,0.45)', H * 0.02, 0, -H * 0.01);
    }
    blob(0, 0.58, 0.25, 0.2, YEL); // head
    // deerstalker: tweed crown, peaks fore and aft, ear flaps tied up
    const hat = c => { c.ellipse(X(0), Y(0.75), 0.16 * H, 0.09 * H, 0, Math.PI, TAU); c.lineTo(X(0.2), Y(0.73)); c.quadraticCurveTo(X(0), Y(0.7), X(-0.2), Y(0.73)); c.closePath(); };
    fillP(c, hat, lin(c, X(-0.16), Y(0.85), X(0.16), Y(0.7), ['#8a6a44', '#c8a070', '#6a4a2a']));
    within(c, hat, c => { c.strokeStyle = 'rgba(60,40,20,0.5)'; c.lineWidth = H * 0.006; for (let i = -8; i <= 8; i++) { c.beginPath(); c.moveTo(X(i * 0.02), Y(0.86)); c.lineTo(X(i * 0.02 + 0.05), Y(0.7)); c.stroke(); c.beginPath(); c.moveTo(X(i * 0.02), Y(0.86)); c.lineTo(X(i * 0.02 - 0.05), Y(0.7)); c.stroke(); } });
    inner(c, hat, 'rgba(40,24,10,0.6)', H * 0.02, 0, -H * 0.01);
    // face: eyes, red cheeks, nose, smile
    for (const sd of [-1, 1]) {
      c.beginPath(); c.arc(X(sd * 0.1), Y(0.6), 0.045 * H, 0, TAU); c.fillStyle = '#120c08'; c.fill();
      c.beginPath(); c.arc(X(sd * 0.1 - 0.012), Y(0.615), 0.016 * H, 0, TAU); c.fillStyle = '#ffffff'; c.fill();
      c.beginPath(); c.arc(X(sd * 0.17), Y(0.51), 0.048 * H, 0, TAU); c.fillStyle = rad(c, X(sd * 0.17 - 0.015), Y(0.525), 0, 0.05 * H, ['#ff7a6a', '#e8302a', '#b81a1a']); c.fill();
    }
    c.fillStyle = '#2a1a10'; c.beginPath(); c.ellipse(X(0), Y(0.555), 0.012 * H, 0.008 * H, 0, 0, TAU); c.fill();
    c.strokeStyle = '#3a1a10'; c.lineWidth = H * 0.008; c.beginPath(); c.moveTo(X(-0.04), Y(0.52)); c.quadraticCurveTo(X(-0.02), Y(0.5), X(0), Y(0.52)); c.quadraticCurveTo(X(0.02), Y(0.5), X(0.04), Y(0.52)); c.stroke();
    contact(c, x, y, H * 0.24, H * 0.04, 0.6);
  }
  def('pikachu', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K, H = g.ch * 0.34, x = sideX(g, s, 0.3) - s * g.W * 0.12, y = g.bot - g.ch * 0.1, ph = t % 7.5, zap = ph > 3.1 && ph < 5.6;
        if (A.gpu && !this.ending) for (let i = every(this, 'z', zap ? 14 : 2.5, dt); i-- > 0;) { const sd = Math.random() < 0.5 ? -1 : 1, cx = x + sd * 0.17 * H, cy = y - 0.51 * H, a = R(0, TAU), l = H * R(0.08, zap ? 0.4 : 0.15); A.gpu.bolt(cx, cy, cx + Math.cos(a) * l, cy + Math.sin(a) * l, { color: '#ffe14d', width: 10 * K, life: 0.1, forks: 1, rough: 0.4 }); }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 0.34, x = sideX(g, s, 0.3) - s * g.W * 0.12, y = g.bot - g.ch * 0.1, ph = t % 7.5, zap = ph > 3.1 && ph < 5.6;
        const pk = art('pk', H * 1.4, H * 1.1, c => paintPikachu(c, H * 0.7, H * 1.06, H)), hop = zap ? Math.abs(Math.sin(t * 9)) * H * 0.04 : 0;
        c.save(); c.translate(x, y - hop); c.scale(s, 1); c.globalAlpha = f; c.drawImage(pk, -H * 0.7, -H * 1.06, H * 1.4, H * 1.1); c.restore();
        c.globalCompositeOperation = 'lighter'; for (const sd of [-1, 1]) glow(c, x + sd * 0.17 * H, y - hop - 0.51 * H, H * (zap ? 0.25 : 0.1), '#ffe14d', (zap ? 0.7 : 0.3) * f); c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Puss in Boots: The Last Wish — the swordcat, plumed hat raised to the Wishing Star ---------- */
  function paintPuss(c, x, y, H) { // y = boots on the ridge; faces +x
    const X = u => x + u * H, Y = v => y - v * H, ink = '#0b0710';
    const body = c => {
      // boots with wide cuffs
      for (const [bx, lean] of [[-0.07, -0.02], [0.07, 0.03]]) { c.moveTo(X(bx - 0.05), Y(0)); c.lineTo(X(bx + 0.07), Y(0)); c.lineTo(X(bx + 0.05 + lean), Y(0.16)); c.lineTo(X(bx + 0.09 + lean), Y(0.24)); c.lineTo(X(bx - 0.07 + lean), Y(0.24)); c.lineTo(X(bx - 0.04 + lean), Y(0.16)); c.closePath(); }
      // legs, torso, belt, cape
      c.moveTo(X(-0.1), Y(0.22)); c.lineTo(X(0.12), Y(0.22)); c.lineTo(X(0.1), Y(0.5)); c.quadraticCurveTo(X(0.02), Y(0.6), X(-0.08), Y(0.52)); c.closePath();
      c.moveTo(X(-0.07), Y(0.58)); c.quadraticCurveTo(X(-0.28), Y(0.45), X(-0.36), Y(0.12)); c.quadraticCurveTo(X(-0.26), Y(0.16), X(-0.2), Y(0.1)); c.quadraticCurveTo(X(-0.14), Y(0.2), X(-0.06), Y(0.36)); c.closePath();
      // raised sword arm and the arm on the hip
      c.moveTo(X(0.06), Y(0.56)); c.quadraticCurveTo(X(0.16), Y(0.66), X(0.22), Y(0.8)); c.lineTo(X(0.25), Y(0.78)); c.quadraticCurveTo(X(0.2), Y(0.62), X(0.09), Y(0.52)); c.closePath();
      c.moveTo(X(-0.06), Y(0.54)); c.quadraticCurveTo(X(-0.16), Y(0.46), X(-0.08), Y(0.4)); c.lineTo(X(-0.05), Y(0.43)); c.quadraticCurveTo(X(-0.1), Y(0.47), X(-0.03), Y(0.5)); c.closePath();
      // head with ears, muzzle
      c.moveTo(X(0.12), Y(0.66)); c.arc(X(0.02), Y(0.66), 0.1 * H, 0, TAU);
      c.moveTo(X(-0.07), Y(0.72)); c.lineTo(X(-0.06), Y(0.84)); c.lineTo(X(0.01), Y(0.75)); c.closePath();
      c.moveTo(X(0.05), Y(0.75)); c.lineTo(X(0.12), Y(0.84)); c.lineTo(X(0.12), Y(0.7)); c.closePath();
      c.moveTo(X(0.09), Y(0.64)); c.ellipse(X(0.1), Y(0.63), 0.05 * H, 0.035 * H, 0, 0, TAU);
      // the hat: broad brim, crown, and a great plume sweeping back
      c.moveTo(X(-0.2), Y(0.76)); c.quadraticCurveTo(X(0.02), Y(0.84), X(0.24), Y(0.79)); c.quadraticCurveTo(X(0.03), Y(0.74), X(-0.2), Y(0.76)); c.closePath();
      c.moveTo(X(-0.08), Y(0.79)); c.quadraticCurveTo(X(0.0), Y(0.92), X(0.11), Y(0.8)); c.closePath();
      // tail
      c.moveTo(X(-0.08), Y(0.3)); c.bezierCurveTo(X(-0.3), Y(0.24), X(-0.36), Y(0.42), X(-0.28), Y(0.5)); c.bezierCurveTo(X(-0.33), Y(0.4), X(-0.26), Y(0.3), X(-0.08), Y(0.34)); c.closePath();
    };
    fillP(c, body, ink);
    inner(c, body, 'rgba(255,205,120,0.85)', H * 0.012, -H * 0.008, H * 0.006); // the star's light catching the edges
    const plume = c => { c.moveTo(X(-0.02), Y(0.88)); c.bezierCurveTo(X(-0.14), Y(1.02), X(-0.36), Y(0.98), X(-0.46), Y(0.8)); c.bezierCurveTo(X(-0.34), Y(0.92), X(-0.16), Y(0.92), X(-0.04), Y(0.84)); c.closePath(); };
    fillP(c, plume, lin(c, X(-0.46), Y(0.8), X(0), Y(0.9), ['#3a0a14', '#7a1a28', '#b03040']));
    inner(c, plume, 'rgba(255,205,120,0.7)', H * 0.01, -H * 0.006, H * 0.006);
    // the rapier, a glint on its blade
    c.strokeStyle = lin(c, X(0.24), Y(0.8), X(0.56), Y(1.12), ['#8a94a4', '#f2f6fb', '#c6ced9']); c.lineWidth = H * 0.012; c.beginPath(); c.moveTo(X(0.235), Y(0.79)); c.lineTo(X(0.56), Y(1.12)); c.stroke();
    c.strokeStyle = '#c8962e'; c.lineWidth = H * 0.014; c.beginPath(); c.arc(X(0.235), Y(0.79), H * 0.035, -0.9, 1.4); c.stroke();
    // eyes
    for (const ex of [0.0, 0.07]) { c.fillStyle = rad(c, X(ex), Y(0.675), 0, H * 0.02, ['#fff6b0', '#c8e030', '#2a3a00']); c.beginPath(); c.ellipse(X(ex), Y(0.675), H * 0.018, H * 0.014, 0, 0, TAU); c.fill(); c.fillStyle = '#000'; c.fillRect(X(ex) - H * 0.003, Y(0.675) - H * 0.012, H * 0.006, H * 0.024); }
  }
  function paintRidge(c, w, h, seed) { // a rocky ridge / tiled rooftop silhouette for a character to stand on
    const rnd = rng(seed); c.beginPath(); c.moveTo(0, h);
    for (let i = 0; i <= 40; i++) { const u = i / 40; c.lineTo(u * w, h * (0.28 + 0.75 * (2 * u - 1) ** 2 + (rnd() - 0.5) * 0.05)); }
    c.lineTo(w, h); c.closePath(); c.fillStyle = lin(c, 0, 0, 0, h, ['#221a28', '#07050a']); c.fill();
    c.globalCompositeOperation = 'source-atop'; c.strokeStyle = 'rgba(255,200,120,0.4)'; c.lineWidth = 2; c.stroke(); c.globalCompositeOperation = 'source-over';
    c.globalCompositeOperation = 'destination-in'; c.fillStyle = lin(c, 0, 0, w, 0, ['rgba(0,0,0,0)', 'rgba(0,0,0,1)', [0.85, 'rgba(0,0,0,1)'], 'rgba(0,0,0,0)']); c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
  }
  def('puss', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 0.5, x = sideX(g, s, 0.3), rw = g.W * 0.36, rh = g.ch * 0.16, y = g.bot - rh * 0.58;
        const ridge = art('ridge', rw, rh, (c, w, h) => paintRidge(c, w, h, 233)), cat = art('puss', H * 1.1, H * 1.2, c => paintPuss(c, H * 0.5, H * 1.15, H));
        c.globalAlpha = f; c.drawImage(ridge, x - rw / 2, g.bot - rh, rw, rh);
        c.save(); c.translate(x, y); c.scale(-s, 1); c.drawImage(cat, -H * 0.5, -H * 1.15, H * 1.1, H * 1.2); c.restore(); // faces the centre
        c.globalCompositeOperation = 'lighter'; glow(c, x - s * H * 0.56, y - H * 1.12, H * 0.08, '#ffffff', (0.4 + 0.6 * Math.max(0, Math.sin(t * 1.7)) ** 8) * f); c.globalCompositeOperation = 'source-over';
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

  /* ---------- Transformers — a towering robot, windshield chest and smokestacks, eyes lit blue ---------- */
  function paintRobot(c, x, y, H) { // y = ground (feet out of frame), faces us
    const X = u => x + u * H, Y = v => y - v * H, red = (x0, x1) => lin(c, x0, 0, x1, 0, ['#3a0606', '#9a1414', '#d83030', '#7a0c0c', '#2a0404']), blue = (x0, x1) => lin(c, x0, 0, x1, 0, ['#08102a', '#1a3a8a', '#3a6ad0', '#14286a', '#050a1a']);
    const box = (u0, v0, u1, v1, style) => { const P = c => c.rect(X(u0), Y(v1), (u1 - u0) * H, (v1 - v0) * H); fillP(c, P, style(X(u0), X(u1))); inner(c, P, 'rgba(0,0,0,0.6)', H * 0.01, -H * 0.004, -H * 0.006); inner(c, P, 'rgba(150,210,255,0.45)', H * 0.006, H * 0.004, H * 0.004); return P; };
    // legs and hips
    box(-0.15, 0, -0.03, 0.34, blue); box(0.03, 0, 0.15, 0.34, blue);
    box(-0.13, 0.34, 0.13, 0.42, s => lin(c, s, 0, X(0.13), 0, STEEL));
    // grille, then the red chest with its two windshield panes
    box(-0.09, 0.42, 0.09, 0.5, s => lin(c, s, 0, X(0.09), 0, STEEL));
    c.fillStyle = 'rgba(0,0,0,0.6)'; for (let i = 0; i < 9; i++) c.fillRect(X(-0.08 + i * 0.019), Y(0.495), H * 0.007, H * 0.07);
    box(-0.21, 0.5, 0.21, 0.7, red);
    for (const sd of [-1, 1]) { const P = c => { c.moveTo(X(sd * 0.015), Y(0.68)); c.lineTo(X(sd * 0.19), Y(0.68)); c.lineTo(X(sd * 0.17), Y(0.58)); c.lineTo(X(sd * 0.015), Y(0.58)); c.closePath(); }; fillP(c, P, lin(c, X(0), Y(0.68), X(sd * 0.19), Y(0.58), ['#6ab0ff', '#1a3a6a', '#0a1a3a'])); spec(c, X(sd * 0.08), Y(0.655), H * 0.05, H * 0.01, -0.2, 0.5); }
    // shoulders, smokestacks, arms
    for (const sd of [-1, 1]) {
      box(sd < 0 ? -0.32 : 0.21, 0.6, sd < 0 ? -0.21 : 0.32, 0.72, red);
      const sx = X(sd * 0.265); c.fillStyle = lin(c, sx - H * 0.018, 0, sx + H * 0.018, 0, STEEL); c.fillRect(sx - H * 0.016, Y(0.9), H * 0.032, H * 0.18);
      c.fillStyle = '#1a1c20'; c.beginPath(); c.ellipse(sx, Y(0.9), H * 0.016, H * 0.006, 0, 0, TAU); c.fill();
      box(sd < 0 ? -0.33 : 0.22, 0.38, sd < 0 ? -0.23 : 0.32, 0.6, red); box(sd < 0 ? -0.34 : 0.23, 0.24, sd < 0 ? -0.24 : 0.33, 0.38, blue);
    }
    // head: blue helmet with antenna fins, silver faceplate
    box(-0.06, 0.7, 0.06, 0.82, blue);
    for (const sd of [-1, 1]) { c.fillStyle = blue(X(sd * 0.07), X(sd * 0.09)); c.beginPath(); c.moveTo(X(sd * 0.06), Y(0.78)); c.lineTo(X(sd * 0.085), Y(0.86)); c.lineTo(X(sd * 0.075), Y(0.76)); c.closePath(); c.fill(); }
    c.fillStyle = lin(c, X(-0.04), 0, X(0.04), 0, STEEL); c.beginPath(); c.moveTo(X(-0.04), Y(0.75)); c.lineTo(X(0.04), Y(0.75)); c.lineTo(X(0.03), Y(0.705)); c.lineTo(X(-0.03), Y(0.705)); c.closePath(); c.fill();
    c.fillStyle = '#0a0e1a'; c.fillRect(X(-0.045), Y(0.78), H * 0.09, H * 0.02);
    // panel seams, then night falling over everything below the chest
    c.globalCompositeOperation = 'source-atop';
    c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = H * 0.002; for (let i = 0; i < 40; i++) { const v = 0.05 + i * 0.022; c.beginPath(); c.moveTo(X(-0.36), Y(v)); c.lineTo(X(0.36), Y(v)); c.stroke(); }
    c.fillStyle = lin(c, 0, Y(0.9), 0, Y(0), ['rgba(4,6,16,0.1)', 'rgba(4,6,16,0.35)', 'rgba(4,6,16,0.85)']); c.fillRect(X(-0.4), Y(1), H * 0.8, H);
    c.globalCompositeOperation = 'source-over';
  }
  def('robot', (A, o) => {
    const s = -sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 1.05, x = sideX(g, s, 0.34), y = g.bot + g.ch * 0.06;
        const bot = art('bot', H * 0.72, H * 0.95, c => paintRobot(c, H * 0.36, H * 0.95, H));
        c.globalAlpha = f; c.drawImage(bot, x - H * 0.36, y - H * 0.95, H * 0.72, H * 0.95);
        c.globalCompositeOperation = 'lighter';
        const ey = y - 0.77 * H, blink = (t % 6) > 5.85 ? 0.2 : 1;
        for (const sd of [-1, 1]) { glow(c, x + sd * 0.025 * H, ey, H * 0.05, '#6ad8ff', 0.9 * blink * f); c.fillStyle = `rgba(200,240,255,${blink * f})`; c.fillRect(x + sd * 0.025 * H - H * 0.014, ey - H * 0.004, H * 0.028, H * 0.008); }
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

  /* ---------- Guardians of the Galaxy Vol. 3 — the Walkman playing the Awesome Mix ---------- */
  function paintWalkman(c, x, y, S) { // centre, width S
    const w = S, h = S * 0.66, r = S * 0.06, X0 = x - w / 2, Y0 = y - h / 2;
    const P = c => { c.moveTo(X0 + r, Y0); c.arcTo(X0 + w, Y0, X0 + w, Y0 + h, r); c.arcTo(X0 + w, Y0 + h, X0, Y0 + h, r); c.arcTo(X0, Y0 + h, X0, Y0, r); c.arcTo(X0, Y0, X0 + w, Y0, r); c.closePath(); };
    drop(c, P, 'rgba(0,0,0,0.5)', S * 0.06, S * 0.02, S * 0.04);
    fillP(c, P, lin(c, X0, Y0, X0 + w, Y0 + h, ['#c8d4e4', '#7a8aa8', '#3a5a9a', '#2a4a8a', '#8aa0c0']));
    within(c, P, c => { grain(c, rng(241), X0, Y0, w, h, 60, 'rgba(255,255,255,0.08)', 0.6, 0.001); c.fillStyle = lin(c, 0, Y0, 0, Y0 + h * 0.3, ['#e8eef6', '#aab4c4']); c.fillRect(X0, Y0, w, h * 0.22); });
    inner(c, P, 'rgba(255,255,255,0.6)', S * 0.02, S * 0.01, S * 0.01); inner(c, P, 'rgba(0,0,0,0.5)', S * 0.03, -S * 0.01, -S * 0.01);
    // buttons along the top edge: chrome, and the orange "hotline" button
    for (let i = 0; i < 5; i++) { const bx = X0 + w * (0.12 + i * 0.1); c.fillStyle = lin(c, bx, 0, bx + w * 0.08, 0, STEEL); c.fillRect(bx, Y0 - S * 0.035, w * 0.08, S * 0.04); }
    c.fillStyle = rad(c, X0 + w * 0.82, Y0 + h * 0.11, 0, S * 0.05, ['#ffd08a', '#ff7a1a', '#a03a00']); c.beginPath(); c.arc(X0 + w * 0.82, Y0 + h * 0.11, S * 0.045, 0, TAU); c.fill();
    // the cassette window
    const wx = X0 + w * 0.1, wy = Y0 + h * 0.3, ww = w * 0.8, wh = h * 0.6;
    c.fillStyle = '#0a0c12'; c.fillRect(wx, wy, ww, wh);
    c.fillStyle = lin(c, wx, wy, wx, wy + wh, ['#f4eed8', '#d8ccb0']); c.fillRect(wx + ww * 0.06, wy + wh * 0.08, ww * 0.88, wh * 0.84);
    c.fillStyle = '#e8702a'; c.fillRect(wx + ww * 0.06, wy + wh * 0.08, ww * 0.88, wh * 0.14);
    c.font = `italic ${wh * 0.15}px "Playfair Display", Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#1a1a3a';
    c.fillText('Awesome Mix Vol. 3', x, wy + wh * 0.32);
    c.fillStyle = '#2a2a30'; c.fillRect(wx + ww * 0.22, wy + wh * 0.5, ww * 0.56, wh * 0.3);
    c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(wx, wy, ww, wh * 0.3);
  }
  function paintPhones(c, x, y, S) { // orange foam earpads on a steel band, arcing over
    c.strokeStyle = lin(c, x - S * 0.6, 0, x + S * 0.6, 0, STEEL); c.lineWidth = S * 0.035; c.beginPath(); c.ellipse(x, y, S * 0.56, S * 0.5, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    for (const sd of [-1, 1]) { const px = x + sd * S * 0.56, py = y - S * 0.1; c.fillStyle = rad(c, px - S * 0.03, py - S * 0.03, 0, S * 0.14, ['#ffb060', '#e86a10', '#8a3a00']); c.beginPath(); c.ellipse(px, py, S * 0.1, S * 0.13, 0, 0, TAU); c.fill(); }
  }
  def('walkman', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A), notes = [];
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K, S = g.ch * 0.3, x = sideX(g, s, 0.3), y = g.cy + g.ch * 0.12;
        if (!this.ending && Math.random() < dt * 1.6) notes.push({ x: x + R(-0.3, 0.3) * S, y: y - S * 0.4, vx: R(-20, 20) * K - s * 20 * K, age: 0, k: pick(['♪', '♫', '♬']), r: R(-0.4, 0.4) });
        for (const n of notes) { n.age += dt; n.y -= 45 * K * dt; n.x += n.vx * dt; }
        while (notes.length && notes[0].age > 3.5) notes.shift();
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, S = g.ch * 0.3, x = sideX(g, s, 0.3), y = g.cy + g.ch * 0.12 + Math.sin(t * 1.3) * g.ch * 0.015, tilt = Math.sin(t * 0.7) * 0.08;
        const wm = art('wm', S * 1.3, S * 1.3, c => { paintPhones(c, S * 0.65, S * 0.75, S); paintWalkman(c, S * 0.65, S * 0.75, S); }, `${(typeof document !== 'undefined' && document.fonts?.status) || ''}`);
        c.save(); c.translate(x, y); c.rotate(tilt); c.globalAlpha = f; c.drawImage(wm, -S * 0.65, -S * 0.75, S * 1.3, S * 1.3);
        for (const dx of [-0.17, 0.17]) { // the reels turn
          const rx = dx * S, ry = S * 0.125, rr = S * 0.06;
          c.save(); c.translate(rx, ry); c.rotate(t * 4); c.fillStyle = '#f4f0e4'; c.beginPath(); c.arc(0, 0, rr, 0, TAU); c.fill();
          c.fillStyle = '#2a2a30'; for (let i = 0; i < 6; i++) { c.rotate(TAU / 6); c.fillRect(rr * 0.35, -rr * 0.12, rr * 0.5, rr * 0.24); } c.beginPath(); c.arc(0, 0, rr * 0.25, 0, TAU); c.fill(); c.restore();
        }
        c.restore();
        c.font = `${S * 0.16}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (const n of notes) { const a = f * Math.min(1, n.age * 2) * (1 - sm(2.5, 3.5, n.age)); if (inLogo(A, n.x, n.y, 1)) continue; c.save(); c.translate(n.x, n.y); c.rotate(n.r); c.fillStyle = `rgba(255,210,240,${a})`; c.fillText(n.k, 0, 0); c.restore(); c.globalCompositeOperation = 'lighter'; glow(c, n.x, n.y, S * 0.12, '#ff8ad0', 0.3 * a); c.globalCompositeOperation = 'source-over'; }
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

  /* ---------- About Time — the red-dress wedding: the couple under one umbrella, out in the storm ---------- */
  function paintCouple(c, x, y, H) { // y = ground; groom left, bride right; seen through rain and glass
    const X = u => x + u * H, Y = v => y - v * H, suit = ['#0a0a10', '#22222c', '#3a3a46', '#16161e', '#050508'], red = ['#4a0408', '#a8101a', '#e8303a', '#8a0a14', '#3a0206'];
    const rimL = 'rgba(255,200,140,0.6)';
    // groom
    const legs = c => { c.moveTo(X(-0.2), Y(0)); c.lineTo(X(-0.15), Y(0.45)); c.lineTo(X(-0.07), Y(0.45)); c.lineTo(X(-0.06), Y(0)); c.lineTo(X(-0.1), Y(0)); c.lineTo(X(-0.11), Y(0.3)); c.lineTo(X(-0.15), Y(0)); c.closePath(); };
    fillP(c, legs, lin(c, X(-0.2), 0, X(-0.06), 0, suit));
    const jacket = c => { c.moveTo(X(-0.21), Y(0.82)); c.lineTo(X(-0.03), Y(0.82)); c.lineTo(X(-0.04), Y(0.42)); c.lineTo(X(-0.19), Y(0.42)); c.closePath(); };
    fillP(c, jacket, lin(c, X(-0.21), 0, X(-0.03), 0, suit));
    fillP(c, c => { c.moveTo(X(-0.135), Y(0.82)); c.lineTo(X(-0.1), Y(0.82)); c.lineTo(X(-0.115), Y(0.66)); c.closePath(); }, '#e8e4dc');
    fillP(c, c => c.ellipse(X(-0.12), Y(0.9), H * 0.045, H * 0.055, 0, 0, TAU), rad(c, X(-0.11), Y(0.92), 0, H * 0.06, ['#d8a888', '#8a5a40']));
    fillP(c, c => c.ellipse(X(-0.12), Y(0.935), H * 0.047, H * 0.03, 0, Math.PI, TAU), '#2a1a10');
    limb(c, [X(-0.04), Y(0.78)], [X(0.02), Y(1.02)], H * 0.025, H * 0.02, suit); // the arm holding the umbrella up
    // bride: a red dress swept sideways by the wind
    const dress = c => { c.moveTo(X(0.02), Y(0.78)); c.lineTo(X(0.14), Y(0.78)); c.quadraticCurveTo(X(0.18), Y(0.5), X(0.34), Y(0.02)); c.quadraticCurveTo(X(0.2), Y(-0.01), X(0.0), Y(0.01)); c.quadraticCurveTo(X(0.04), Y(0.4), X(0.02), Y(0.78)); c.closePath(); };
    fillP(c, dress, lin(c, X(0), Y(0.8), X(0.34), Y(0), red));
    within(c, dress, c => { c.strokeStyle = 'rgba(40,0,4,0.35)'; c.lineWidth = H * 0.006; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(X(0.06 + i * 0.012), Y(0.6)); c.quadraticCurveTo(X(0.1 + i * 0.03), Y(0.3), X(0.06 + i * 0.05), Y(0)); c.stroke(); } });
    inner(c, dress, rimL, H * 0.01, -H * 0.006, H * 0.004);
    fillP(c, c => c.ellipse(X(0.08), Y(0.86), H * 0.042, H * 0.052, 0, 0, TAU), rad(c, X(0.09), Y(0.88), 0, H * 0.06, ['#e8b898', '#9a6a4a']));
    fillP(c, c => { c.ellipse(X(0.08), Y(0.89), H * 0.05, H * 0.04, 0, Math.PI * 0.9, Math.PI * 2.1); c.quadraticCurveTo(X(0.18), Y(0.84), X(0.2), Y(0.7)); c.quadraticCurveTo(X(0.12), Y(0.8), X(0.12), Y(0.86)); }, '#3a1a10'); // hair blowing out
    limb(c, [X(0.03), Y(0.74)], [X(-0.05), Y(0.62)], H * 0.018, H * 0.014, ['#c89070', '#e8b898', '#9a6a4a']); // her arm round him
    // the umbrella, tipped by the wind
    c.save(); c.translate(X(0.02), Y(1.02)); c.rotate(0.22);
    const U = c => { c.moveTo(-H * 0.34, H * 0.04); c.quadraticCurveTo(-H * 0.3, -H * 0.2, 0, -H * 0.22); c.quadraticCurveTo(H * 0.3, -H * 0.2, H * 0.34, H * 0.04); for (let i = 4; i >= -4; i--) c.quadraticCurveTo(H * (i + 0.5) * 0.085, -H * 0.01, H * i * 0.085, H * 0.04); c.closePath(); };
    fillP(c, U, lin(c, 0, -H * 0.22, 0, H * 0.04, ['#2a2a32', '#0a0a10']));
    c.strokeStyle = 'rgba(120,130,150,0.4)'; c.lineWidth = H * 0.005; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(0, -H * 0.22); c.quadraticCurveTo(H * i * 0.06, -H * 0.12, H * i * 0.085, H * 0.04); c.stroke(); }
    inner(c, U, 'rgba(255,210,160,0.45)', H * 0.01, 0, H * 0.006);
    c.strokeStyle = '#141418'; c.lineWidth = H * 0.008; c.beginPath(); c.moveTo(0, -H * 0.22); c.lineTo(0, H * 0.02); c.stroke();
    c.restore();
    inner(c, c => { jacket(c); legs(c); }, rimL, H * 0.01, -H * 0.006, H * 0.004);
  }
  def('weddingCouple', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 0.46, x = sideX(g, s, 0.32), y = g.bot - g.ch * 0.08;
        const cp = art('couple', H * 0.8, H * 1.32, c => { c.filter = `blur(${0.8 * dpr(c)}px)`; paintCouple(c, H * 0.4, H * 1.28, H); c.filter = 'none'; }); // softened: they're out beyond the wet glass
        c.globalAlpha = 0.92 * f; c.save(); c.translate(x, y); c.rotate(Math.sin(t * 1.3) * 0.01); c.drawImage(cp, -H * 0.4, -H * 1.28, H * 0.8, H * 1.32); c.restore();
        c.globalCompositeOperation = 'lighter'; glow(c, x + H * 0.15, y - H * 0.5, H * 0.5, '#ff4a4a', 0.08 * f); c.globalCompositeOperation = 'source-over';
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

  /* ---------- John Wick — the Continental's neon blade sign on a wet brick wall ---------- */
  function paintNeonSign(c, w, h, lit) { // a tall sign box; lit = only the glowing tubes (drawn additively)
    const word = 'CONTINENTAL', lh = (h * 0.8) / word.length;
    if (!lit) {
      fillP(c, c => c.rect(w * 0.1, 0, w * 0.8, h), lin(c, w * 0.1, 0, w * 0.9, 0, ['#0a0a0e', '#24242c', '#141418']));
      c.strokeStyle = 'rgba(200,170,110,0.35)'; c.lineWidth = w * 0.02; c.strokeRect(w * 0.14, h * 0.01, w * 0.72, h * 0.98);
      for (let i = 0; i < 6; i++) { c.fillStyle = '#3a3a40'; c.fillRect(0, h * (0.08 + i * 0.17), w * 0.1, h * 0.012); }
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const tube = (fn) => { if (lit) { for (const [lw, col] of [[w * 0.07, 'rgba(255,190,80,0.25)'], [w * 0.035, 'rgba(255,200,100,0.6)'], [w * 0.012, 'rgba(255,250,225,1)']]) { c.lineWidth = lw; c.strokeStyle = col; fn(); } } else { c.lineWidth = w * 0.018; c.strokeStyle = 'rgba(120,100,70,0.6)'; fn(); } };
    c.font = `600 ${lh * 0.78}px "Playfair Display", Georgia, serif`;
    for (let i = 0; i < word.length; i++) { const yy = h * 0.14 + (i + 0.5) * lh; tube(() => c.strokeText(word[i], w / 2, yy)); }
    c.font = `italic 500 ${lh * 0.55}px "Playfair Display", Georgia, serif`; tube(() => c.strokeText('The', w / 2, h * 0.075));
    tube(() => { c.beginPath(); c.moveTo(w * 0.24, h * 0.12); c.lineTo(w * 0.76, h * 0.12); c.moveTo(w * 0.24, h * 0.955); c.lineTo(w * 0.76, h * 0.955); c.stroke(); });
  }
  def('continental', (A, o) => {
    const s = -sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, w = g.ch * 0.15, h = g.ch * 0.84, x = s < 0 ? g.W * 0.06 : g.W * 0.94, y = g.top + g.ch * 0.06, ft = fontsTag();
        const box = art('box', w, h, (c) => paintNeonSign(c, w, h, false), ft), tubes = art('tubes', w, h, (c) => paintNeonSign(c, w, h, true), ft);
        const flick = (t % 7) > 6.6 ? (Math.sin(t * 60) > 0 ? 0.25 : 1) : 0.92 + 0.08 * Math.sin(t * 13);
        c.globalAlpha = f; c.drawImage(box, x - w / 2, y, w, h);
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = f * flick; c.drawImage(tubes, x - w / 2, y, w, h);
        glow(c, x, y + h * 0.5, h * 0.45, '#ffb04a', 0.12 * flick * f);
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      },
    };
  });

  /* ---------- Deadpool & Wolverine — the mask with crossed katanas, and the claws ---------- */
  function paintDeadpoolMask(c, x, y, S) {
    for (const sd of [-1, 1]) { // two katanas on his back: hilts up over the shoulders, blades crossing down behind
      c.save(); c.translate(x, y + S * 0.05); c.rotate(sd * 0.62);
      c.fillStyle = lin(c, -S * 0.04, 0, S * 0.04, 0, ['#6d7684', '#f2f6fb', '#c6ced9', '#5d6674']); c.beginPath(); c.moveTo(-S * 0.035, -S * 0.42); c.lineTo(S * 0.035, -S * 0.42); c.lineTo(S * 0.035, S * 0.62); c.lineTo(-S * 0.01, S * 0.72); c.lineTo(-S * 0.035, S * 0.6); c.closePath(); c.fill();
      c.fillStyle = metal(c, -S * 0.09, 0, S * 0.09, 0, BRASS); c.beginPath(); c.ellipse(0, -S * 0.44, S * 0.09, S * 0.025, 0, 0, TAU); c.fill(); // tsuba
      c.fillStyle = '#0c0c0e'; c.fillRect(-S * 0.036, -S * 0.78, S * 0.072, S * 0.34);
      c.strokeStyle = 'rgba(160,20,30,0.9)'; c.lineWidth = S * 0.012; for (let k = 0; k < 7; k++) { c.beginPath(); c.moveTo(-S * 0.036, -S * 0.76 + k * S * 0.045); c.lineTo(S * 0.036, -S * 0.74 + k * S * 0.045 + S * 0.02); c.stroke(); } // red wrap
      c.fillStyle = metal(c, -S * 0.04, 0, S * 0.04, 0, STEEL); c.fillRect(-S * 0.04, -S * 0.8, S * 0.08, S * 0.03);
      c.restore();
    }
    const head = c => { c.moveTo(x, y - S * 0.5); c.bezierCurveTo(x + S * 0.36, y - S * 0.5, x + S * 0.38, y + S * 0.05, x + S * 0.24, y + S * 0.32); c.quadraticCurveTo(x, y + S * 0.52, x - S * 0.24, y + S * 0.32); c.bezierCurveTo(x - S * 0.38, y + S * 0.05, x - S * 0.36, y - S * 0.5, x, y - S * 0.5); c.closePath(); };
    drop(c, head, 'rgba(0,0,0,0.6)', S * 0.06, S * 0.02, S * 0.04);
    fillP(c, head, rad(c, x - S * 0.1, y - S * 0.2, 0, S * 0.6, ['#ff4a4a', '#c8101e', '#6a0408', '#2a0204']));
    within(c, head, c => { c.fillStyle = rad(c, x, y + S * 0.3, 0, S * 0.25, ['rgba(60,0,6,0.35)', 'rgba(60,0,6,0)']); c.fillRect(x - S * 0.4, y - S * 0.5, S * 0.8, S); c.strokeStyle = 'rgba(40,0,4,0.3)'; c.lineWidth = S * 0.006; c.beginPath(); c.moveTo(x - S * 0.1, y + S * 0.3); c.quadraticCurveTo(x, y + S * 0.33, x + S * 0.1, y + S * 0.3); c.stroke(); });
    inner(c, head, 'rgba(255,170,170,0.5)', S * 0.03, S * 0.012, S * 0.016);
    for (const sd of [-1, 1]) { // black eye patches and white lenses
      const E = c => { c.moveTo(x + sd * S * 0.03, y - S * 0.04); c.quadraticCurveTo(x + sd * S * 0.14, y - S * 0.34, x + sd * S * 0.36, y - S * 0.2); c.quadraticCurveTo(x + sd * S * 0.38, y + S * 0.12, x + sd * S * 0.14, y + S * 0.12); c.quadraticCurveTo(x + sd * S * 0.03, y + S * 0.08, x + sd * S * 0.03, y - S * 0.04); c.closePath(); };
      fillP(c, E, lin(c, 0, y - S * 0.25, 0, y + S * 0.1, ['#2a2a30', '#0a0a0c'])); inner(c, E, 'rgba(255,255,255,0.18)', S * 0.015, sd * S * 0.006, S * 0.006);
      const L = c => c.ellipse(x + sd * S * 0.19, y - S * 0.06, S * 0.07, S * 0.04, sd * -0.45, 0, TAU);
      fillP(c, L, lin(c, 0, y - S * 0.1, 0, y - S * 0.02, ['#ffffff', '#d8dce4']));
    }
    spec(c, x - S * 0.15, y - S * 0.35, S * 0.12, S * 0.05, -0.4, 0.5);
  }
  function paintClaws(c, x, y, S) { // a gloved fist from below, three adamantium claws
    for (const [dx, a] of [[-0.09, -0.12], [0, 0], [0.09, 0.12]]) {
      c.save(); c.translate(x + dx * S, y - S * 0.32); c.rotate(a);
      const B = c => { c.moveTo(-S * 0.03, 0); c.lineTo(S * 0.03, 0); c.lineTo(S * 0.024, -S * 0.66); c.quadraticCurveTo(S * 0.018, -S * 0.78, -S * 0.008, -S * 0.88); c.lineTo(-S * 0.026, -S * 0.64); c.closePath(); };
      fillP(c, B, lin(c, -S * 0.03, 0, S * 0.03, 0, ['#3a4250', '#c6ced9', '#f8fbff', '#8a94a4', '#2a3038']));
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = S * 0.004; c.beginPath(); c.moveTo(-S * 0.004, -S * 0.02); c.lineTo(-S * 0.004, -S * 0.74); c.stroke();
      c.restore();
    }
    const fist = c => { const r = S * 0.05; c.moveTo(x - S * 0.17 + r, y - S * 0.36); c.arcTo(x + S * 0.17, y - S * 0.36, x + S * 0.17, y + S * 0.2, r); c.lineTo(x + S * 0.17, y + S * 0.3); c.lineTo(x - S * 0.17, y + S * 0.3); c.arcTo(x - S * 0.17, y - S * 0.36, x + S * 0.17, y - S * 0.36, r); c.closePath(); };
    fillP(c, fist, lin(c, x - S * 0.17, 0, x + S * 0.17, 0, ['#0a1430', '#24408a', '#3a5ab0', '#14286a', '#050a1a']));
    for (let k = 0; k < 4; k++) { const kx = x + (k - 1.5) * S * 0.085; c.fillStyle = rad(c, kx - S * 0.01, y - S * 0.34, 0, S * 0.05, ['#4a6ac0', '#14286a']); c.beginPath(); c.ellipse(kx, y - S * 0.33, S * 0.045, S * 0.035, 0, 0, TAU); c.fill(); } // knuckles
    fillP(c, c => c.rect(x - S * 0.18, y + S * 0.05, S * 0.36, S * 0.3), lin(c, x - S * 0.18, 0, x + S * 0.18, 0, ['#8a6a00', '#ffd21a', '#ffe66a', '#c89a00', '#5a4400'])); // the yellow sleeve
    c.fillStyle = '#0a0a0c'; for (const k of [0, 1]) c.fillRect(x - S * 0.18, y + S * (0.11 + k * 0.1), S * 0.36, S * 0.03);
    inner(c, fist, 'rgba(255,255,255,0.3)', S * 0.02, S * 0.01, S * 0.01);
  }
  def('dpw', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, S = g.ch * 0.5;
        const mask = art('mask', S * 1.4, S * 1.6, c => paintDeadpoolMask(c, S * 0.7, S * 1.0, S)), claws = art('claws', S * 0.6, S * 1.6, c => paintClaws(c, S * 0.3, S * 1.22, S));
        const mx = sideX(g, s, 0.3), my = g.cy - g.ch * 0.02 + Math.sin(t * 1.1) * g.ch * 0.012;
        put(c, mask, mx, my - S * 0.2, S * 1.4, S * 1.6, Math.sin(t * 0.8) * 0.05 * s, 1, 1, f);
        const pop = sm(0, 0.25, (t % 5)) * (1 - sm(4.3, 4.9, t % 5)), cx = sideX(g, -s, 0.3), cy = g.bot + S * 0.35 - S * 0.25 * pop; // SNIKT
        c.globalAlpha = f; c.save(); c.translate(cx, cy); c.rotate(-s * 0.15); c.drawImage(claws, -S * 0.3, -S * 1.22, S * 0.6, S * 1.6); c.restore();
        if ((t % 5) < 0.35) { c.globalCompositeOperation = 'lighter'; star4(c, cx - s * S * 0.1, cy - S * 1.16, S * 0.12, f * Math.sin((t % 5) / 0.35 * Math.PI)); c.globalCompositeOperation = 'source-over'; }
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Beauty and the Beast — Belle in the gold gown and the Beast, waltzing ---------- */
  function paintWaltz(c, x, y, H) { // y = floor; Beast on the left in a blue coat, Belle on the right in gold
    const X = u => x + u * H, Y = v => y - v * H, gold = ['#7a4a08', '#d89a20', '#ffd860', '#f0b830', '#8a5a0a'], blue = ['#06123a', '#1a3a8a', '#3a64c8', '#14307a', '#040a20'], fur = ['#2a1608', '#6a3e1a', '#9a6a3a'];
    // Beast: legs, tailcoat, the mane and horns
    limb(c, [X(-0.18), Y(0.4)], [X(-0.24), Y(0)], H * 0.05, H * 0.045, ['#0a0a10', '#2a2a36', '#0a0a10']);
    limb(c, [X(-0.08), Y(0.4)], [X(-0.06), Y(0)], H * 0.05, H * 0.045, ['#0a0a10', '#2a2a36', '#0a0a10']);
    const coat = c => { c.moveTo(X(-0.26), Y(0.82)); c.lineTo(X(-0.02), Y(0.82)); c.lineTo(X(0.0), Y(0.36)); c.lineTo(X(-0.12), Y(0.42)); c.lineTo(X(-0.3), Y(0.3)); c.closePath(); };
    fillP(c, coat, lin(c, X(-0.3), 0, X(0), 0, blue)); inner(c, coat, 'rgba(255,220,140,0.6)', H * 0.012, -H * 0.008, H * 0.004);
    c.strokeStyle = '#d8a830'; c.lineWidth = H * 0.008; c.beginPath(); c.moveTo(X(-0.2), Y(0.8)); c.lineTo(X(-0.18), Y(0.45)); c.moveTo(X(-0.08), Y(0.8)); c.lineTo(X(-0.07), Y(0.45)); c.stroke();
    fillP(c, c => { c.moveTo(X(-0.17), Y(0.82)); c.lineTo(X(-0.1), Y(0.82)); c.lineTo(X(-0.135), Y(0.7)); c.closePath(); }, '#f0e8d8');
    const mane = c => c.ellipse(X(-0.14), Y(0.9), H * 0.12, H * 0.1, 0, 0, TAU);
    fillP(c, mane, rad(c, X(-0.12), Y(0.93), 0, H * 0.13, fur)); inner(c, mane, 'rgba(255,220,140,0.6)', H * 0.012, -H * 0.006, H * 0.004);
    for (const sd of [-1, 1]) { c.strokeStyle = '#d8c8a8'; c.lineWidth = H * 0.016; c.beginPath(); c.moveTo(X(-0.14 + sd * 0.06), Y(0.97)); c.quadraticCurveTo(X(-0.14 + sd * 0.13), Y(1.02), X(-0.14 + sd * 0.1), Y(1.08)); c.stroke(); }
    // Belle: the ball gown (a wide bell of gold layers), bodice, hair up
    const gown = c => { c.moveTo(X(0.02), Y(0.6)); c.lineTo(X(0.12), Y(0.6)); c.bezierCurveTo(X(0.22), Y(0.45), X(0.36), Y(0.2), X(0.42), Y(0.0)); c.quadraticCurveTo(X(0.18), Y(-0.04), X(-0.1), Y(0.0)); c.bezierCurveTo(X(-0.06), Y(0.2), X(-0.02), Y(0.45), X(0.02), Y(0.6)); c.closePath(); };
    fillP(c, gown, lin(c, X(-0.1), Y(0.5), X(0.42), Y(0), gold));
    within(c, gown, c => { for (const v of [0.18, 0.32]) { c.strokeStyle = 'rgba(120,70,0,0.45)'; c.lineWidth = H * 0.01; c.beginPath(); c.moveTo(X(-0.08), Y(v)); c.quadraticCurveTo(X(0.16), Y(v - 0.06), X(0.4), Y(v - 0.04)); c.stroke(); } c.strokeStyle = 'rgba(255,250,200,0.5)'; c.lineWidth = H * 0.006; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(X(0.05 + i * 0.02), Y(0.58)); c.quadraticCurveTo(X(0.08 + i * 0.05), Y(0.3), X(0.0 + i * 0.09), Y(0)); c.stroke(); } });
    inner(c, gown, 'rgba(255,240,180,0.6)', H * 0.015, H * 0.006, H * 0.006);
    const bod = c => { c.moveTo(X(0.02), Y(0.6)); c.lineTo(X(0.12), Y(0.6)); c.lineTo(X(0.13), Y(0.78)); c.lineTo(X(0.01), Y(0.78)); c.closePath(); };
    fillP(c, bod, lin(c, X(0), 0, X(0.13), 0, gold));
    fillP(c, c => c.ellipse(X(0.07), Y(0.86), H * 0.04, H * 0.05, 0, 0, TAU), rad(c, X(0.08), Y(0.88), 0, H * 0.06, ['#f0c8a8', '#a87a5a']));
    fillP(c, c => { c.ellipse(X(0.065), Y(0.9), H * 0.048, H * 0.04, 0, Math.PI * 0.9, Math.PI * 2.1); c.ellipse(X(0.04), Y(0.92), H * 0.03, H * 0.03, 0, 0, TAU); }, '#4a2410');
    // arms in hold: his hand at her waist, hands joined out to the side
    limb(c, [X(-0.03), Y(0.76)], [X(0.04), Y(0.66)], H * 0.035, H * 0.03, blue);
    limb(c, [X(0.12), Y(0.76)], [X(0.24), Y(0.86)], H * 0.016, H * 0.014, ['#d8a888', '#f0c8a8', '#a87a5a']);
  }
  def('waltz', (A, o) => {
    const s = -sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 0.44, x = sideX(g, s, 0.3), y = g.bot - g.ch * 0.06;
        const cp = art('waltz', H * 0.9, H * 1.15, c => paintWaltz(c, H * 0.45, H * 1.1, H));
        c.globalCompositeOperation = 'lighter'; glow(c, x, y - H * 0.5, H * 0.8, '#ffd59a', 0.14 * f); c.globalCompositeOperation = 'source-over'; // a pool of ballroom light
        const sway = Math.sin(t * 1.6) * 0.05, step = Math.sin(t * 0.8) * H * 0.06;
        c.globalAlpha = f; contact(c, x + step, y + H * 0.02, H * 0.38, H * 0.04, 0.5);
        c.save(); c.translate(x + step, y); c.rotate(sway); c.drawImage(cp, -H * 0.45, -H * 1.1, H * 0.9, H * 1.15); c.restore();
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- Jumanji — the game board, its green crystal glowing, the drums beating ---------- */
  function paintJumanjiBoard(c, x, y, W) { // seen at an angle: a carved wooden board with the crystal well in the middle
    const H = W * 0.42, rnd = rng(281);
    const board = c => { c.moveTo(x - W * 0.42, y - H * 0.5); c.lineTo(x + W * 0.42, y - H * 0.5); c.lineTo(x + W * 0.5, y + H * 0.5); c.lineTo(x - W * 0.5, y + H * 0.5); c.closePath(); };
    drop(c, board, 'rgba(0,0,0,0.6)', W * 0.03, 0, W * 0.02);
    fillP(c, board, lin(c, x - W / 2, 0, x + W / 2, 0, ['#2a1608', '#6a3e1a', '#8a5a2a', '#5a3214', '#24120a']));
    within(c, board, c => { grain(c, rnd, x - W / 2, y - H / 2, W, H, 40, 'rgba(20,8,0,0.45)', 1, 0.01); });
    // carved border and the track of squares spiralling to the centre
    c.strokeStyle = 'rgba(20,8,0,0.7)'; c.lineWidth = W * 0.006; c.beginPath(); c.moveTo(x - W * 0.38, y - H * 0.4); c.lineTo(x + W * 0.38, y - H * 0.4); c.lineTo(x + W * 0.45, y + H * 0.4); c.lineTo(x - W * 0.45, y + H * 0.4); c.closePath(); c.stroke();
    for (const k of [0.62, 0.44]) { c.beginPath(); c.ellipse(x, y, W * 0.36 * k / 0.62, H * 0.36 * k / 0.62, 0, 0, TAU); c.stroke(); }
    for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, r1 = 0.36, r2 = 0.26; c.beginPath(); c.moveTo(x + Math.cos(a) * W * r1, y + Math.sin(a) * H * r1); c.lineTo(x + Math.cos(a) * W * r2, y + Math.sin(a) * H * r2); c.stroke(); }
    // carved animals in the corners: an elephant's trunk, a monkey's tail, a rhino horn (as relief scrolls)
    c.strokeStyle = 'rgba(200,150,90,0.35)'; c.lineWidth = W * 0.008;
    for (const [cx, cy] of [[-0.36, -0.3], [0.36, -0.3], [-0.42, 0.32], [0.42, 0.32]]) { c.beginPath(); c.arc(x + cx * W, y + cy * H, W * 0.035, 0.5, 5.5); c.stroke(); c.beginPath(); c.moveTo(x + cx * W, y + cy * H); c.quadraticCurveTo(x + cx * W * 0.9, y + cy * H * 0.5, x + cx * W * 0.8, y + cy * H * 0.7); c.stroke(); }
    // the crystal well
    c.beginPath(); c.ellipse(x, y, W * 0.1, H * 0.12, 0, 0, TAU); c.fillStyle = rad(c, x, y, 0, W * 0.1, ['#d0ffd0', '#3ad06a', '#0a4a1a', '#041a08']); c.fill();
    c.lineWidth = W * 0.012; c.strokeStyle = metal(c, x - W * 0.1, 0, x + W * 0.1, 0, BRASS); c.stroke();
    // lettering carved in the top rail
    c.font = `800 ${H * 0.13}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(20,8,0,0.8)'; c.fillText('J U M A N J I', x + W * 0.004, y - H * 0.43 + W * 0.004); c.fillStyle = '#e8b048'; c.fillText('J U M A N J I', x, y - H * 0.43);
  }
  def('jumanjiBoard', (A, o) => {
    const s = sideOf(o); let t = 0, bt = 0, beat = 0, bi = 0; const art = Art(A);
    return {
      update(dt) {
        t += dt; beat = Math.max(0, beat - dt * 2.4); const g = G(A), K = g.K, W = g.ch * 0.55, x = sideX(g, s, 0.3), y = g.bot - W * 0.22;
        if (!this.ending && (bt -= dt) <= 0) { beat = 1; bt = [0.42, 1.5][bi++ % 2]; }
        if (A.gpu && !this.ending) for (let i = every(this, 'mist', 10 + 30 * beat, dt); i-- > 0;) A.gpu.emit('smoke', { x: x + R(-0.06, 0.06) * W, y: y - W * 0.03, vx: R(-15, 15) * K, vy: -R(30, 80) * K, turb: 20 * K, drag: 0.3, life: R(1.5, 3), size0: W * 0.05, size1: W * 0.16, color: '#3aff7a', intensity: 0.5 * this.fa });
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, W = g.ch * 0.55, x = sideX(g, s, 0.3), y = g.bot - W * 0.22, ft = fontsTag();
        const board = art('board', W * 1.06, W * 0.5, c => paintJumanjiBoard(c, W * 0.53, W * 0.25, W), ft), thump = 1 + beat * 0.015;
        c.globalAlpha = f; c.save(); c.translate(x, y); c.scale(thump, thump); c.drawImage(board, -W * 0.53, -W * 0.25, W * 1.06, W * 0.5); c.restore();
        c.globalCompositeOperation = 'lighter'; glow(c, x, y, W * (0.25 + 0.15 * beat), '#3aff7a', (0.35 + 0.4 * beat) * f); c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 1;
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

  /* ---------- Sinners — a resonator guitar by the fire; red eyes watching from the dark ---------- */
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
  def('sinnersBits', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    const eyes = Array.from({ length: 4 }, (_, i) => ({ u: [0.08, 0.2, 0.8, 0.92][i], v: R(0.12, 0.34), ph: R(0, 9) }));
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, L = g.ch * 0.62, gx = sideX(g, s, 0.22), gy = g.bot - L * 0.95;
        const gt = art('reso', L * 0.4, L * 1.04, c => paintResonator(c, L * 0.2, L * 0.04, L));
        c.save(); c.translate(gx, gy + L * 0.5); c.rotate(s * 0.22); c.globalAlpha = f; c.drawImage(gt, -L * 0.2, -L * 0.54, L * 0.4, L * 1.04); c.restore();
        c.globalCompositeOperation = 'lighter';
        for (const e of eyes) { // vampire eyes open, blink, close again
          const ph = (t + e.ph) % 9, open = sm(0, 0.4, ph) * (1 - sm(3.6, 4, ph)) * ((ph % 2.3) > 2.15 ? 0.1 : 1);
          if (open <= 0) continue;
          const ex = e.u * g.W, ey = g.top + e.v * g.ch, sp = g.ch * 0.022;
          for (const sd of [-1, 1]) { glow(c, ex + sd * sp, ey, g.ch * 0.03, '#ff1a1a', 0.7 * open * f); c.fillStyle = `rgba(255,${80 + 100 * open | 0},${60},${open * f})`; c.beginPath(); c.ellipse(ex + sd * sp, ey, g.ch * 0.008, g.ch * 0.004 * open + 0.5, sd * 0.15, 0, TAU); c.fill(); }
        }
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      },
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

  /* ---------- The Mitchells vs. the Machines — glossy white robots, faces glowing blue ---------- */
  function paintPALBot(c, x, y, H) { // hovering: a capsule body, a round head with a screen face
    const shell = (P, cx, cy, r) => { fillP(c, P, rad(c, cx - r * 0.35, cy - r * 0.4, 0, r * 1.3, ['#ffffff', '#e8ecf2', '#a8b0bc', '#5a6270'])); inner(c, P, 'rgba(120,200,255,0.5)', H * 0.02, -H * 0.01, 0); };
    const body = c => c.ellipse(x, y - H * 0.28, H * 0.17, H * 0.25, 0, 0, TAU); shell(body, x, y - H * 0.28, H * 0.25);
    for (const sd of [-1, 1]) { const arm = c => c.ellipse(x + sd * H * 0.22, y - H * 0.3, H * 0.045, H * 0.12, sd * 0.3, 0, TAU); shell(arm, x + sd * H * 0.22, y - H * 0.3, H * 0.12); }
    const head = c => c.ellipse(x, y - H * 0.68, H * 0.2, H * 0.17, 0, 0, TAU); shell(head, x, y - H * 0.68, H * 0.2);
    c.beginPath(); c.ellipse(x, y - H * 0.68, H * 0.15, H * 0.11, 0, 0, TAU); c.fillStyle = '#05080e'; c.fill(); // the screen
    c.fillStyle = '#5ad8ff'; for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(x + sd * H * 0.055, y - H * 0.69, H * 0.03, H * 0.035, 0, 0, TAU); c.fill(); }
    c.strokeStyle = '#5ad8ff'; c.lineWidth = H * 0.012; c.beginPath(); c.moveTo(x - H * 0.04, y - H * 0.63); c.lineTo(x + H * 0.04, y - H * 0.63); c.stroke();
    spec(c, x - H * 0.08, y - H * 0.78, H * 0.06, H * 0.025, -0.4, 0.8);
  }
  def('palBots', (A, o) => {
    let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 0.3, bot = art('bot', H * 0.6, H * 0.95, c => paintPALBot(c, H * 0.3, H * 0.92, H));
        for (const [u, v, ph, k] of [[0.1, 0.72, 0, 1], [0.2, 0.86, 1.3, 0.75], [0.88, 0.7, 2.1, 1], [0.79, 0.88, 0.6, 0.75]]) {
          const x = u * g.W + Math.sin(t * 0.5 + ph) * g.W * 0.015, y = g.top + v * g.ch + Math.sin(t * 2 + ph) * g.ch * 0.012, hh = H * k;
          c.globalCompositeOperation = 'lighter'; glow(c, x, y + hh * 0.02, hh * 0.35, '#5ad8ff', 0.25 * f); c.globalCompositeOperation = 'source-over';
          c.globalAlpha = f; c.drawImage(bot, x - hh * 0.3, y - hh * 0.92, hh * 0.6, hh * 0.95);
          c.globalCompositeOperation = 'lighter'; glow(c, x, y - hh * 0.68, hh * 0.2, '#5ad8ff', 0.35 * f); c.globalCompositeOperation = 'source-over';
        }
        c.globalAlpha = 1;
      },
    };
  });

  /* ---------- The Sheep Detectives — a sheep in a deerstalker, pipe in mouth ---------- */
  function paintSheep(c, x, y, H) { // faces +x
    const X = u => x + u * H, Y = v => y - v * H, rnd = rng(293);
    for (const lx of [-0.2, -0.08, 0.1, 0.22]) { c.fillStyle = lin(c, X(lx), 0, X(lx + 0.05), 0, ['#141010', '#3a3030', '#141010']); c.fillRect(X(lx), Y(0.24), H * 0.05, H * 0.24); }
    // the fleece: many curls
    const fleece = c => { for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, r = 0.05 + rnd() * 0.02; c.moveTo(X(Math.cos(a) * 0.3) + r * H, Y(0.42 + Math.sin(a) * 0.17)); c.arc(X(Math.cos(a) * 0.3), Y(0.42 + Math.sin(a) * 0.17), r * H, 0, TAU); } c.moveTo(X(0.3), Y(0.42)); c.ellipse(X(0), Y(0.42), H * 0.3, H * 0.17, 0, 0, TAU); };
    fillP(c, fleece, rad(c, X(-0.08), Y(0.52), 0, H * 0.4, ['#ffffff', '#f0ece0', '#c8c0b0']));
    within(c, fleece, c => { c.strokeStyle = 'rgba(150,140,120,0.35)'; c.lineWidth = H * 0.006; for (let i = 0; i < 40; i++) { const px = X(-0.3 + rnd() * 0.6), py = Y(0.28 + rnd() * 0.3); c.beginPath(); c.arc(px, py, H * 0.025, rnd() * 3, rnd() * 3 + 3); c.stroke(); } });
    inner(c, fleece, 'rgba(255,230,180,0.6)', H * 0.015, -H * 0.008, H * 0.006);
    // the face, black, with a curl of fleece on top
    const face = c => c.ellipse(X(0.33), Y(0.52), H * 0.1, H * 0.13, -0.5, 0, TAU);
    fillP(c, face, rad(c, X(0.3), Y(0.56), 0, H * 0.14, ['#3a3030', '#141010'])); inner(c, face, 'rgba(255,230,180,0.5)', H * 0.012, -H * 0.006, H * 0.004);
    fillP(c, c => c.ellipse(X(0.27), Y(0.58), H * 0.07, H * 0.025, -0.6, 0, TAU), '#141010'); // ear
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(X(0.36), Y(0.57), H * 0.022, 0, TAU); c.fill(); c.fillStyle = '#141010'; c.beginPath(); c.arc(X(0.368), Y(0.567), H * 0.011, 0, TAU); c.fill();
    // the deerstalker and a curved pipe
    const hat = c => { c.ellipse(X(0.3), Y(0.66), H * 0.11, H * 0.06, -0.3, Math.PI, TAU); c.lineTo(X(0.43), Y(0.66)); c.quadraticCurveTo(X(0.3), Y(0.6), X(0.16), Y(0.66)); c.closePath(); };
    fillP(c, hat, lin(c, X(0.18), Y(0.72), X(0.42), Y(0.6), ['#8a6a44', '#c8a070', '#6a4a2a']));
    within(c, hat, c => { c.strokeStyle = 'rgba(60,40,20,0.5)'; c.lineWidth = H * 0.004; for (let i = -6; i <= 6; i++) { c.beginPath(); c.moveTo(X(0.3 + i * 0.02), Y(0.74)); c.lineTo(X(0.34 + i * 0.02), Y(0.6)); c.stroke(); } });
    c.strokeStyle = '#3a1e0c'; c.lineWidth = H * 0.016; c.beginPath(); c.moveTo(X(0.41), Y(0.46)); c.quadraticCurveTo(X(0.5), Y(0.42), X(0.53), Y(0.47)); c.stroke();
    c.fillStyle = lin(c, X(0.51), 0, X(0.57), 0, ['#2a1408', '#6a3a18', '#2a1408']); c.fillRect(X(0.51), Y(0.53), H * 0.05, H * 0.07);
  }
  def('sheepDetective', (A, o) => {
    const s = sideOf(o); let t = 0; const art = Art(A);
    return {
      update(dt) { t += dt; const g = G(A), K = g.K, H = g.ch * 0.4, x = sideX(g, s, 0.3), y = g.bot - g.ch * 0.06; if (A.gpu && !this.ending && Math.random() < dt * 2) A.gpu.emit('smoke', { x: x - s * 0.54 * H, y: y - 0.62 * H, vx: -s * R(5, 15) * K, vy: -R(20, 40) * K, turb: 15 * K, drag: 0.3, life: R(2, 3.5), size0: H * 0.03, size1: H * 0.12, color: '#d8d0c0', intensity: 0.5 * this.fa }); },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, H = g.ch * 0.4, x = sideX(g, s, 0.3), y = g.bot - g.ch * 0.06;
        const sh = art('sheep', H * 1.2, H * 0.82, c => paintSheep(c, H * 0.55, H * 0.8, H));
        c.globalAlpha = f; contact(c, x, y, H * 0.4, H * 0.05, 0.5);
        c.save(); c.translate(x, y); c.scale(-s, 1); c.rotate(Math.sin(t * 0.9) * 0.015); c.drawImage(sh, -H * 0.55, -H * 0.8, H * 1.2, H * 0.82); c.restore();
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

  export { HEROES };
