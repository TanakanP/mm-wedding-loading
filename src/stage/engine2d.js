/* ------------------------------------------------------------------
   engine2d.js — the 2D layer: scene scheduler, captions, controls, and
   the Canvas-2D VFX (particles + the per-film heroes). It draws into an
   OFFSCREEN canvas that the GPU compositor (gpu/compositor.js) uploads
   every frame and finishes with bloom, grain, vignette and light leaks.
   Keys:  F / click  full screen      → / N  next film     ← / P  previous
          Space  hold current film     C  caption on/off    L  letterbox on/off
   URL:   ?movie=<id or number>  ?dur=25  ?min=20&max=30  ?caption=0
          ?letterbox=1  ?scale=1.35  ?density=1  ?debug
          ?mode=schedule|idle|party|settings (skip the menu)  ?film=20 (schedule: seconds per film)
   Modes (picked on the landing menu, main.js → startMode):
     schedule  films only, `film` s each (20 by default): a shuffled order with no repeats until every film has played,
               then purely at random. Shows the studio line and "Now Showing" with the film's name, nothing else.
     idle      the home scene only, for as long as it runs. Nothing on screen but the scene.
     party     the after-party scene (a concert stage) only, for as long as it runs. Nothing on screen but the scene.
     settings  the film rotation with the studio line, captions, scene picker and keys (as before the menu existed)
------------------------------------------------------------------- */
import { SHAPES, ShapeUtil as U } from './shapes.js';
import { SCENES } from './scenes.js';
import { HEROES } from './heroes.js';

  const qs = new URLSearchParams(location.search);
  export const cfg = {
    durMin: +(qs.get('min') || 20), durMax: +(qs.get('max') || 30),
    caption: qs.get('caption') !== '0', letterbox: qs.get('letterbox') === '1',
    start: qs.get('movie'), debug: qs.has('debug'),
    scale: +(qs.get('scale') || 1.35), // overall size of the film props
    density: +(qs.get('density') || 1), // overall particle count
    filmDur: +(qs.get('film') || 20), // the schedule mode: seconds per film
  };
  if (qs.get('dur')) cfg.durMin = cfg.durMax = +qs.get('dur');

  const TAU = Math.PI * 2;
  const R = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  const sign = () => (Math.random() < 0.5 ? -1 : 1);
  const rgbOf = c => (c && c[0] === '#' ? U.hexToRgb(c).join(',') : null);

  /* ---------- DOM ---------- */
  const $ = s => document.querySelector(s);
  export const cv = document.createElement('canvas'); // offscreen: the GPU compositor shows it
  const ctx = cv.getContext('2d', { alpha: false });
  const body = document.body, centerEl = $('.center');
  const capEl = $('.caption'), capTitle = $('.caption .title'), capMeta = $('.caption .meta');
  const topBar = $('.bar.top'), dbg = $('.debug');

  let W = 0, H = 0, DPR = 1, K = 1, BAR = 0, RS = 1, T = 0, renderScale = 1;
  /* resolution of the 2D layer: device pixels, capped (bloom hides the rest), times the adaptive scale */
  export function setRenderScale(s) { if (Math.abs(s - renderScale) > 1e-3) { renderScale = s; resize(); } }
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 1.5, 2560 / Math.max(1, W)) * renderScale;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    K = Math.min(W / 1920, H / 1080);
    BAR = cfg.letterbox ? topBar.offsetHeight : 0; // offsetHeight ignores the slide-in transform
    RS = clamp((W * H) / (K * K * 1920 * 1080), 0.6, 2);
  }
  window.addEventListener('resize', resize);

  /* ---------- sprite cache ---------- */
  const cache = new Map();
  function drawShape(g, spec, px) {
    const k = px / 128;
    g.save(); g.translate(px / 2, px / 2); g.scale(k, k);
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (spec.glow) { g.shadowColor = spec.glow; g.shadowBlur = 16 * k; }
    const fn = SHAPES[spec.s];
    if (fn) fn(g, spec); else console.warn('missing shape', spec.s);
    g.restore();
  }
  function sprite(spec, px) {
    px = clamp(Math.ceil(px / 16) * 16, 32, 1024);
    const key = JSON.stringify(spec) + '@' + px;
    let c = cache.get(key);
    if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d');
    if (spec.blur) { // depth-of-field: render sharp, then copy through a blur filter
      const t = document.createElement('canvas'); t.width = t.height = px;
      drawShape(t.getContext('2d'), spec, px);
      g.filter = `blur(${(spec.blur * px) / 128}px)`; g.drawImage(t, 0, 0); g.filter = 'none';
    } else drawShape(g, spec, px);
    cache.set(key, c);
    return c;
  }

  /* ---------- flow field (cheap layered-sine "curl") ---------- */
  function flowAngle(x, y, base, amt) {
    const s = 0.0021 / K;
    return base + amt * (Math.sin(x * s + T * 0.22) + Math.cos(y * s * 1.3 - T * 0.17) + 0.6 * Math.sin((x - y) * s * 0.7 + T * 0.11));
  }

  /* ---------- particles ---------- */
  const parts = [];
  const MAX = 420;

  function logoZone() { // ellipse the floaters avoid so the logo stays clean
    const m = Math.min(W, H - 2 * BAR);
    return { x: W / 2, y: H / 2, rx: m * 0.36, ry: m * 0.42 };
  }
  function inLogo(x, y) { const z = logoZone(), dx = (x - z.x) / z.rx, dy = (y - z.y) / z.ry; return dx * dx + dy * dy < 1; }
  function place(p, L) {
    const top = BAR, ch = H - 2 * BAR;
    for (let i = 0; i < 12; i++) {
      p.x = R(0.03, 0.97) * W; p.y = top + R(0.05, 0.95) * ch;
      if (L.avoid === false || !inLogo(p.x, p.y)) return;
    }
  }

  function spawn(L, tag, over, force) {
    if (!force && parts.length >= MAX) return null;
    if (L.max && (L._n || 0) >= L.max) return null;
    const spec = Object.assign({}, pick(L.shapes));
    if (L.glow && !spec.glow) spec.glow = L.glow;
    let size = R(L.size[0], L.size[1]) * K * (L.hero ? cfg.scale : 1);
    let a = L.alpha ? R(L.alpha[0], L.alpha[1]) : 0.92, spd = 1;
    if (L.dof) { // three depth planes: far / mid / near (big, blurred, fast)
      const r = Math.random();
      if (r < 0.4) { size *= 0.6; a *= 0.55; spd = 0.6; }
      else if (r > 0.85) { size *= 2.3; a *= 0.6; spd = 1.8; spec.blur = 7; }
    }
    const p = {
      L, spec, size, sp: sprite(spec, size * 1.28 * DPR), tag, b: L.b, age: 0,
      life: L.life ? R(L.life[0], L.life[1]) : 0, a,
      x: 0, y: 0, vx: 0, vy: 0,
      rot: L.rot ? R(L.rot[0], L.rot[1]) : R(0, TAU),
      vr: L.spin ? R(L.spin[0], L.spin[1]) * sign() : 0,
      ph: R(0, TAU), f: R(0.5, 1.3), amp: R(0.5, 1) * (L.sway ?? 30) * K,
      flut: L.flutter ? R(1.6, 3.6) : 0, flip: 1, sx: 1, sy: 1, dying: 0,
      fadeIn: L.fadeIn ?? 0.9, fadeOut: L.fadeOut ?? 1.3,
      add: L.blend === 'add', tw: L.twinkle || 0, flick: !!L.flicker, shrink: !!L.shrink,
      trail: L.trail || 0, tc: L.trailColor || rgbOf(spec.c) || '255,240,210',
    };
    if (L.ribbon) { p.rib = { c: L.ribbon.c || rgbOf(spec.c) || '255,240,210', n: L.ribbon.n || 24, w: L.ribbon.w || 4 }; p.hist = []; }
    const sp = R(L.speed[0], L.speed[1]) * K * spd;
    const top = BAR, bot = H - BAR, ch = bot - top;
    switch (p.b) {
      case 'fall': p.x = R(-0.05, 1.05) * W; p.y = L.scatter ? top + R(0, 0.85) * ch : top - size; p.vy = sp; if (L.scatter) p.fadeIn = L.fadeIn ?? 1.2; break;
      case 'rise': p.x = R(-0.05, 1.05) * W; p.y = bot + size * 0.5 - (L.life ? R(0, 0.25) * ch : 0); p.vy = -sp; break;
      case 'drift': {
        const d = L.dir || sign(), yr = L.yRange || [0.08, 0.92];
        p.x = d > 0 ? -size : W + size; p.y = top + R(yr[0], yr[1]) * ch; p.vx = d * sp;
        if (L.faceRight && d < 0) p.flip = -1;
        break;
      }
      case 'float': case 'stamp': {
        place(p, L); const ang = R(0, TAU); p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp;
        if (L.pos) { const P = Array.isArray(L.pos[0]) ? pick(L.pos) : L.pos; p.x = P[0] * W; p.y = top + P[1] * ch; }
        if (!p.life) p.life = R(6, 10);
        break;
      }
      case 'flow': {
        place(p, L); p.base = L.dir ?? 0; p.turb = L.turb ?? 0.8; p.spd = sp;
        const ang = flowAngle(p.x, p.y, p.base, p.turb); p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp;
        if (!p.life) p.life = R(3, 6);
        break;
      }
      case 'vortex': {
        const m = Math.min(W, ch), rr = L.radius || [0.3, 0.5];
        p.cx = L.center ? L.center[0] * W : W / 2; p.cy = L.center ? top + L.center[1] * ch : H / 2;
        p.r = R(rr[0], rr[1]) * m; p.ang = R(0, TAU);
        p.w = (sp / p.r) * (L.cw === false ? -1 : 1); p.ey = L.ey ?? 0.62;
        p.dr = L.pull ? -R(L.pull[0], L.pull[1]) * K : R(-12, 12) * K;
        p.x = p.cx + Math.cos(p.ang) * p.r; p.y = p.cy + Math.sin(p.ang) * p.r * p.ey;
        if (!p.life) p.life = R(3, 6);
        break;
      }
      case 'dust': p.x = R(-0.1, 0.9) * W; p.y = top + R(0.05, 1) * ch; p.vx = sp; p.vy = -sp * R(0.15, 0.5); if (!p.life) p.life = R(3, 5); p.fadeIn = 0.6; break;
      case 'orbit':
        p.ang = R(0, TAU); p.rx = R(0.24, 0.46) * W; p.ry = R(0.26, 0.42) * ch;
        p.w = (sp / p.rx) * sign(); if (!p.life) p.life = R(8, 14);
        p.x = W / 2 + Math.cos(p.ang) * p.rx; p.y = H / 2 + Math.sin(p.ang) * p.ry;
        break;
      case 'bounce':
        p.x = R(0.06, 0.94) * W; p.y = top - size; p.vx = R(0.3, 1) * sp * sign(); p.vy = R(0, 60) * K;
        p.g = 900 * K; if (!p.life) p.life = R(6, 9); p.vr = p.vx / (size * 0.5); p.fadeOut = 1;
        break;
      case 'shoot': {
        p.x = R(0.15, 1.15) * W; p.y = top + R(-0.15, 0.35) * ch;
        const ang = Math.PI * 0.78 + R(-0.12, 0.12);
        p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp; p.trail = L.trail || 0.18; p.vr = R(2, 4);
        break;
      }
      case 'warp': {
        const ang = R(0, TAU), r0 = R(0.02, 0.2) * Math.min(W, H);
        p.x = W / 2 + Math.cos(ang) * r0; p.y = H / 2 + Math.sin(ang) * r0;
        p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp;
        break;
      }
      case 'hop': {
        const d = L.dir || sign();
        p.x = d > 0 ? -size : W + size; p.base = bot - size * 0.55 - R(0.02, 0.16) * ch; p.vx = d * sp;
        p.hp = R(0.55, 0.85); p.hh = R(0.07, 0.14) * ch; p.rot = 0; p.vr = 0;
        if (L.faceRight && d < 0) p.flip = -1;
        break;
      }
      case 'spark': // launched from an emitter: direction / spread / gravity from the layer
        if (L.dir != null) { const a = L.dir + R(-(L.spread ?? 0.5), L.spread ?? 0.5); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; }
        p.g = (L.g || 0) * K; p.drag = L.drag || 0; if (!p.life) p.life = R(1, 2);
        break;
      case 'ember': break; // position/velocity come from `over`
    }
    if (L.snap) p.snapAt = R(0.45, 0.7) * (p.life || 8);
    if (over) Object.assign(p, over);
    L._n = (L._n || 0) + 1;
    parts.push(p);
    return p;
  }

  /* Endgame-style "snap": turn a prop into drifting pixel dust */
  const DUSTL = { b: 'dust', shapes: [{ s: 'orb' }], size: [1, 1], speed: [0, 0] };
  function disintegrate(p) {
    const c = p.sp, n = c.width, data = c.getContext('2d').getImageData(0, 0, n, n).data;
    const step = Math.max(2, Math.round(n / 34)), sc = (p.size * 1.28) / n;
    const cs = Math.cos(p.rot), sn = Math.sin(p.rot), dir = p.x > W / 2 ? -1 : 1; // blow toward the middle
    for (let y = 0; y < n; y += step) for (let x = 0; x < n; x += step) {
      const i = (y * n + x) * 4;
      if (data[i + 3] < 120 || Math.random() < 0.3) continue;
      const lx = (x - n / 2) * sc * p.flip, ly = (y - n / 2) * sc;
      spawn(DUSTL, p.tag, {
        pix: `rgb(${data[i]},${data[i + 1]},${data[i + 2]})`, size: step * sc * 1.1,
        x: p.x + lx * cs - ly * sn, y: p.y + lx * sn + ly * cs,
        vx: dir * R(25, 70) * K, vy: -R(5, 35) * K, life: R(1.6, 3.2), a: 1, fadeIn: 0.01, fadeOut: 1.4,
        hold: (dir > 0 ? x / n : 1 - x / n) * 0.9 + R(0, 0.25), L: DUSTL,
      }, true);
    }
  }

  /* spark burst used by several effects */
  const burstL = {};
  function burst(x, y, o, tag) {
    const cols = o.c || ['#ffd36b'];
    const n = Math.round(R(o.n?.[0] ?? 18, o.n?.[1] ?? 30));
    for (let i = 0; i < n; i++) {
      const c = pick(cols), key = c + (o.size || '');
      const L = burstL[key] || (burstL[key] = { b: 'spark', shapes: [{ s: 'glow', c }], size: (o.size || [6, 13]).map(v => v * 2.2), speed: [0, 0], blend: 'add', trail: o.trail ?? 0.06, trailColor: rgbOf(c) });
      const a = o.dir != null ? o.dir + R(-(o.spread ?? 0.6), o.spread ?? 0.6) : R(0, TAU);
      const s = R(o.speed?.[0] ?? 150, o.speed?.[1] ?? 420) * K;
      spawn(L, tag, { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: (o.g ?? 300) * K, drag: o.drag ?? 1.6, life: R(o.life?.[0] ?? 0.6, o.life?.[1] ?? 1.3), fadeIn: 0.01, fadeOut: 0.5, a: 1, shrink: true }, true);
    }
  }

  function step(p, dt) {
    if (p.hold > 0) { p.hold -= dt; return true; }
    p.age += dt;
    if (p.dying) { p.dying += dt; if (p.dying > 1.6) return false; }
    const px = p.x, py = p.y;
    switch (p.b) {
      case 'fall': case 'rise':
        p.y += p.vy * dt; p.x += Math.cos(p.age * p.f + p.ph) * p.amp * p.f * dt;
        if (p.b === 'fall' ? p.y > H + p.size : p.y < -p.size) return false;
        break;
      case 'drift':
        p.x += p.vx * dt; p.y += Math.cos(p.age * p.f + p.ph) * p.amp * p.f * dt;
        if ((p.vx > 0 && p.x > W + p.size * 1.5) || (p.vx < 0 && p.x < -p.size * 1.5)) return false;
        break;
      case 'float':
        p.x += p.vx * dt + Math.cos(p.age * p.f + p.ph) * p.amp * 0.25 * dt; p.y += p.vy * dt + Math.sin(p.age * p.f * 0.8 + p.ph) * p.amp * 0.15 * dt;
        break;
      case 'stamp': break;
      case 'flow': {
        const a = flowAngle(p.x, p.y, p.base, p.turb), k = Math.min(1, dt * 1.6);
        p.vx += (Math.cos(a) * p.spd - p.vx) * k; p.vy += (Math.sin(a) * p.spd - p.vy) * k;
        p.x += p.vx * dt; p.y += p.vy * dt;
        break;
      }
      case 'vortex':
        p.ang += p.w * dt; p.r += p.dr * dt;
        p.x = p.cx + Math.cos(p.ang) * p.r; p.y = p.cy + Math.sin(p.ang) * p.r * p.ey;
        if (p.r < 6 * K) return false;
        if (p.dr < 0) p.w *= 1 + 0.9 * dt; // spins faster as it falls in
        break;
      case 'dust':
        p.x += p.vx * dt + Math.sin(p.age * 3 + p.ph) * 18 * K * dt; p.y += p.vy * dt;
        break;
      case 'orbit': {
        p.ang += p.w * dt; p.x = W / 2 + Math.cos(p.ang) * p.rx; p.y = H / 2 + Math.sin(p.ang) * p.ry;
        const z = (Math.sin(p.ang) + 1) / 2; p.sx = p.sy = 0.65 + 0.55 * z;
        break;
      }
      case 'bounce': {
        p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const floor = H - BAR - p.size * 0.5;
        if (p.y > floor) {
          if (p.vy > 220 * K && p.L.impact) burst(p.x, floor + p.size * 0.4, p.L.impact, p.tag);
          p.y = floor; p.vy = -Math.abs(p.vy) * 0.62;
          if (Math.abs(p.vy) < 70 * K) p.vy = 0;
          p.vx *= 0.88; p.vr = p.vx / (p.size * 0.5);
        }
        if (p.x < -p.size * 2 || p.x > W + p.size * 2) return false;
        break;
      }
      case 'warp': {
        const k = 1 + 1.7 * dt; p.vx *= k; p.vy *= k;
        const d = Math.hypot(p.x - W / 2, p.y - H / 2); p.sx = p.sy = 0.3 + d / (0.4 * Math.max(W, H));
      } // falls through
      case 'shoot':
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.x < -300 || p.x > W + 300 || p.y < -300 || p.y > H + 300) return false;
        break;
      case 'spark': {
        p.vy += (p.g || 0) * dt; const d = Math.max(0, 1 - (p.drag || 0) * dt); p.vx *= d; p.vy *= d;
        p.x += p.vx * dt; p.y += p.vy * dt;
        break;
      }
      case 'hop': {
        p.x += p.vx * dt;
        const s = Math.abs(Math.sin((p.age * Math.PI) / p.hp));
        p.y = p.base - s * p.hh;
        p.sy = s < 0.1 ? 0.9 : 1; p.sx = s < 0.1 ? 1.07 : 1;
        p.rot = (p.vx > 0 ? -1 : 1) * 0.14 * Math.cos((p.age * Math.PI) / p.hp) * Math.sign(Math.sin((p.age * Math.PI) / p.hp));
        if ((p.vx > 0 && p.x > W + p.size * 1.5) || (p.vx < 0 && p.x < -p.size * 1.5)) return false;
        break;
      }
      case 'ember':
        p.x += p.vx * dt; p.y += p.vy * dt; p.sx = p.sy = 1 - (p.age / p.life) * 0.7;
        break;
    }
    if (p.b === 'vortex' || p.b === 'orbit') { p.vx = (p.x - px) / Math.max(dt, 1e-4); p.vy = (p.y - py) / Math.max(dt, 1e-4); }
    if (p.L && p.L.emit && !p.dying && p.age > 0) for (const e of [].concat(p.L.emit)) {
      p.eacc = p.eacc || {}; const k = e.key || (e.key = Math.random().toString(36).slice(2));
      p.eacc[k] = (p.eacc[k] || 0) + e.rate * dt * smooth(0, 1, p.age);
      while (p.eacc[k] >= 1) {
        p.eacc[k]--; const x = p.x + (e.at[0] + R(-(e.jx || 0), e.jx || 0)) * p.size, y = p.y + e.at[1] * p.size;
        spawn(e.L, p.tag, { x, y }, !!e.burst); if (e.burst) burst(x, y, e.burst, p.tag);
      }
    }
    if (p.hist) { p.hist.push(p.x, p.y); if (p.hist.length > p.rib.n * 2) p.hist.splice(0, 2); }
    if (p.snapAt && p.age > p.snapAt && !p.dying) { disintegrate(p); return false; }
    if (p.life && p.age > p.life) return false;
    p.rot += p.vr * dt;
    return true;
  }

  function alphaOf(p) {
    if (p.hold > 0) return p.a;
    let a = p.a;
    if (p.life) a *= smooth(0, p.fadeIn, p.age) * smooth(0, p.fadeOut, p.life - p.age);
    else a *= smooth(0, p.pre ? 2.5 : 0.4, p.age);
    if (p.dying) a *= Math.max(0, 1 - p.dying / 1.6);
    if (p.tw) a *= 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(p.age * p.tw + p.ph));
    if (p.flick) a *= 0.7 + 0.3 * Math.random();
    return a;
  }

  function drawPart(p) {
    const a = alphaOf(p);
    if (a <= 0.005) return;
    const shrink = p.shrink && p.life ? Math.max(0.15, 1 - (p.age / p.life) * 0.85) : 1;
    if (p.pix) {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalAlpha = a; ctx.fillStyle = p.pix;
      const s = p.size * shrink; ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      return;
    }
    if (p.hist && p.hist.length > 4) { // glowing ribbon trail
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.lineCap = 'round';
      const op = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
      const h = p.hist, n = h.length / 2;
      for (let i = 1; i < n; i++) {
        const t = i / n; ctx.globalAlpha = a * t * 0.8;
        ctx.strokeStyle = `rgb(${p.rib.c})`; ctx.lineWidth = p.rib.w * K * t;
        ctx.beginPath(); ctx.moveTo(h[i * 2 - 2], h[i * 2 - 1]); ctx.lineTo(h[i * 2], h[i * 2 + 1]); ctx.stroke();
      }
      ctx.globalCompositeOperation = op;
    }
    if (p.trail) {
      const tx = p.x - p.vx * p.trail, ty = p.y - p.vy * p.trail;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      const g = ctx.createLinearGradient(p.x, p.y, tx, ty);
      g.addColorStop(0, `rgba(${p.tc},${0.75 * a})`); g.addColorStop(1, `rgba(${p.tc},0)`);
      ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = Math.max(1, p.size * (p.spec.s === 'glow' ? 0.13 : 0.3) * p.sx * shrink);
      ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(tx, ty); ctx.stroke();
    }
    let sx = p.sx * p.flip * shrink;
    if (p.flut) { const f = Math.cos(p.age * p.flut + p.ph); sx *= Math.abs(f) < 0.08 ? 0.08 * Math.sign(f || 1) : f; }
    const cs = Math.cos(p.rot), sn = Math.sin(p.rot), sy = p.sy * shrink;
    ctx.globalAlpha = a;
    ctx.setTransform(DPR * cs * sx, DPR * sn * sx, -DPR * sn * sy, DPR * cs * sy, DPR * p.x, DPR * p.y);
    const d = p.size * 1.28;
    ctx.drawImage(p.sp, -d / 2, -d / 2, d, d);
  }

  /* ---------- screen effects ---------- */
  function spotOutsideLogo() {
    let x, y;
    for (let i = 0; i < 14; i++) { x = R(0.06, 0.94) * W; y = BAR + R(0.1, 0.9) * (H - 2 * BAR); if (!inLogo(x, y)) break; }
    return [x, y];
  }

  const FX = {
    rain(sc, o) {
      const drops = [], col = o.c || '200,220,255';
      const n = () => Math.round((o.n || 170) * RS);
      const mk = y => ({ x: R(-0.1, 1.1) * W, y: y ?? R(-H, 0), l: R(14, 34) * K, v: R(900, 1400) * K, a: R(0.12, 0.4) });
      return {
        update(dt) {
          while (!this.ending && drops.length < n()) drops.push(mk(R(-H * 0.3, H)));
          for (let i = drops.length - 1; i >= 0; i--) {
            const d = drops[i]; d.y += d.v * dt; d.x -= d.v * 0.12 * dt;
            if (d.y > H) { if (this.ending) drops.splice(i, 1); else Object.assign(d, mk(R(-80, 0))); }
          }
        },
        draw() {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.lineWidth = Math.max(1, 1.3 * K); ctx.lineCap = 'round'; ctx.strokeStyle = `rgb(${col})`;
          for (const d of drops) {
            ctx.globalAlpha = d.a * this.fa;
            ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.12, d.y - d.l); ctx.stroke();
          }
        },
      };
    },

    lightning(sc, o) {
      const col = o.c || '#bfe6ff', every = o.every || [3, 6];
      let t = R(1, 2.5), bolt = null, flash = 0;
      function target() { // a prop flagged `strike: [dx, dy]` (fraction of its size) draws the bolt
        const p = parts.find(q => cur && q.tag === cur.tag && q.L && q.L.strike && !q.dying && q.age > 1);
        return p && [p.x + p.L.strike[0] * p.size, p.y + p.L.strike[1] * p.size];
      }
      function gen() {
        let x0 = (Math.random() < 0.5 ? R(0.05, 0.28) : R(0.72, 0.95)) * W, y0 = BAR, x1 = x0 + R(-0.1, 0.1) * W, y1 = BAR + R(0.45, 0.85) * (H - 2 * BAR); // side thirds: never across the logo
        const tg = o.strike && target();
        if (tg) { [x1, y1] = tg; x0 = x1 + R(-0.12, 0.12) * W; y0 = BAR - 20 * K; }
        let pts = [[x0, y0], [x1, y1]], off = 0.12 * W;
        for (let i = 0; i < 7; i++) {
          const np = [pts[0]];
          for (let j = 1; j < pts.length; j++) {
            const [ax, ay] = pts[j - 1], [bx, by] = pts[j];
            np.push([(ax + bx) / 2 + R(-off, off), (ay + by) / 2]); np.push(pts[j]);
          }
          pts = np; off *= 0.55;
        }
        const branches = [];
        for (let b = 0; b < 2; b++) {
          let [x, y] = pts[(R(0.2, 0.6) * pts.length) | 0]; const br = [[x, y]], dir = sign();
          for (let i = 0; i < 10; i++) { x += dir * R(4, 18) * K; y += R(8, 22) * K; br.push([x, y]); }
          branches.push(br);
        }
        if (o.impact) burst(x1, y1, { c: [col, '#ffffff'], n: [16, 26], g: 260, speed: [120, 360] }, cur && cur.tag);
        return [pts, ...branches];
      }
      return {
        update(dt) {
          flash = Math.max(0, flash - dt * 2.4);
          if (this.ending) return;
          t -= dt; if (t <= 0) { bolt = gen(); flash = 1; t = R(every[0], every[1]); }
        },
        draw() {
          if (flash <= 0 || !bolt) return;
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
          ctx.globalAlpha = flash * 0.10 * this.fa; ctx.fillStyle = col; ctx.fillRect(0, 0, W, H);
          const flick = flash > 0.6 || (flash > 0.3 && flash < 0.45) ? 1 : 0.35;
          ctx.globalAlpha = flash * flick * this.fa;
          ctx.shadowColor = col; ctx.shadowBlur = 24 * K; ctx.lineJoin = 'round';
          bolt.forEach((pts, i) => {
            ctx.beginPath(); pts.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            ctx.strokeStyle = col; ctx.lineWidth = (i ? 2 : 4) * K; ctx.stroke();
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = (i ? 0.8 : 1.6) * K; ctx.stroke();
          });
          ctx.shadowBlur = 0;
        },
      };
    },

    fireTrails() {
      let t = 1.2, heads = [];
      const L = { b: 'ember', shapes: [{ s: 'flame', c: '#ff6a1a', c2: '#ffd36b', glow: '#ff5a00' }], size: [16, 30], speed: [0, 0], blend: 'add' };
      return {
        update(dt) {
          if (!this.ending) { t -= dt; if (t <= 0) {
            const y = BAR + R(0.82, 0.9) * (H - 2 * BAR), d = sign();
            heads = [0, 1].map(i => ({ x: d > 0 ? -60 : W + 60, y: y + i * 34 * K, v: d * W / 1.1 }));
            burst(d > 0 ? 40 * K : W - 40 * K, y, { c: ['#bfe6ff', '#ffffff', '#ffd36b'], n: [30, 40], g: 0, drag: 2.5, speed: [200, 600] }, cur && cur.tag);
            t = R(4.5, 7);
          } }
          for (const h of heads) {
            h.x += h.v * dt;
            h.acc = (h.acc || 0) + 110 * dt; // fixed rate, independent of frame rate
            if (h.x > -80 && h.x < W + 80) for (; h.acc >= 1; h.acc--) spawn(L, cur && cur.tag, { x: h.x - h.v * dt * Math.random(), y: h.y + R(-4, 4) * K, vx: 0, vy: -R(10, 40) * K, life: R(0.9, 1.8), rot: R(-0.2, 0.2), vr: 0, fadeIn: 0.05, fadeOut: 0.8, a: 0.95 }, true);
          }
          heads = heads.filter(h => h.x > -100 && h.x < W + 100);
        },
        draw() {},
      };
    },

    glitch(sc, o) {
      let t = o.first ?? R(3, 5), g = 0, flash = 0;
      return {
        update(dt) {
          flash = Math.max(0, flash - dt * 1.4);
          if (g > 0) { g -= dt; if (g <= 0) centerEl.classList.remove('glitch'); }
          if (this.ending) return;
          t -= dt; if (t <= 0) {
            g = 0.55; t = R(o.every?.[0] ?? 5, o.every?.[1] ?? 8); centerEl.classList.add('glitch');
            if (o.reset && cur) { // "Live. Die. Repeat." — wipe the reel and start the day over
              flash = 1;
              for (const p of parts) if (p.tag === cur.tag && !p.dying && !(p.L && p.L.hero)) p.dying = 1.1;
            }
          }
        },
        draw() {
          if (flash > 0) {
            ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = flash * flash * 0.45 * this.fa; ctx.fillStyle = '#9fe4ff'; ctx.fillRect(0, 0, W, H);
            ctx.globalCompositeOperation = 'source-over';
          }
          if (g <= 0) return;
          ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
          for (let i = 0; i < 7; i++) {
            const h = Math.round(R(4, 46) * K * DPR), y = Math.round(R(0, cv.height - h)), dx = Math.round(R(-50, 50) * K * DPR);
            ctx.drawImage(cv, 0, y, cv.width, h, dx, y, cv.width, h);
          }
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
          ctx.globalAlpha = 0.12; ctx.fillStyle = '#5fd4ff'; ctx.fillRect(0, 0, W, H);
          ctx.globalAlpha = 0.18; ctx.fillStyle = '#000';
          for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
        },
      };
    },

    slash() {
      let t = R(1.5, 3); const cuts = [];
      return {
        update(dt) {
          for (const c of cuts) c.age += dt;
          while (cuts.length && cuts[0].age > 1.4) cuts.shift();
          if (this.ending) return;
          t -= dt; if (t <= 0) {
            const a = R(-0.9, -0.3) + (Math.random() < 0.5 ? 0 : Math.PI), len = R(0.25, 0.42) * W;
            const c = { x: R(0.2, 0.8) * W, y: BAR + R(0.2, 0.8) * (H - 2 * BAR), a, len, age: 0 };
            cuts.push(c);
            burst(c.x + Math.cos(a) * len / 2, c.y + Math.sin(a) * len / 2, { c: ['#ff2a3d', '#ffd21a', '#ffffff'], n: [14, 22], dir: a, spread: 0.5, g: 200, speed: [150, 400] }, cur && cur.tag);
            t = R(2.5, 4.5);
          }
        },
        draw() {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.lineCap = 'round';
          for (const c of cuts) {
            const prog = smooth(0, 0.16, c.age), fade = 1 - smooth(0.5, 1.4, c.age);
            ctx.globalAlpha = fade * this.fa; ctx.shadowColor = '#ff2a3d'; ctx.shadowBlur = 18 * K;
            const ux = Math.cos(c.a), uy = Math.sin(c.a), nx = -uy, ny = ux;
            for (let i = -1; i <= 1; i++) {
              const ox = c.x + nx * i * 26 * K - (ux * c.len) / 2, oy = c.y + ny * i * 26 * K - (uy * c.len) / 2;
              const ex = ox + ux * c.len * prog, ey = oy + uy * c.len * prog;
              const mx = (ox + ex) / 2 + nx * 18 * K, my = (oy + ey) / 2 + ny * 18 * K;
              ctx.beginPath(); ctx.moveTo(ox, oy); ctx.quadraticCurveTo(mx, my, ex, ey);
              ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5 * K; ctx.stroke();
            }
          }
          ctx.shadowBlur = 0;
        },
      };
    },

    webZip() {
      let t = R(0.5, 1.2); const zips = [];
      const webL = { b: 'stamp', shapes: [{ s: 'web' }], size: [70, 120], speed: [0, 0], life: [3.5, 5], alpha: [0.5, 0.75], spin: [0, 0] };
      return {
        update(dt) {
          for (const z of zips) {
            z.age += dt;
            if (!z.done && z.age > 0.28) { z.done = true; spawn(webL, cur && cur.tag, { x: z.tx, y: z.ty, fadeIn: 0.15 }, true); }
          }
          while (zips.length && zips[0].age > 1.8) zips.shift();
          if (this.ending) return;
          t -= dt; if (t <= 0) {
            const [tx, ty] = spotOutsideLogo(), left = tx < W / 2, top = Math.random() < 0.5; // shoot from the near edge so the line never crosses the logo
            const ox = top ? tx + R(-0.12, 0.12) * W : left ? -20 : W + 20, oy = top ? BAR - 10 : BAR + R(0, 0.5) * (H - 2 * BAR);
            zips.push({ ox, oy, tx, ty, age: 0 }); t = R(1.6, 3);
          }
        },
        draw() {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.lineCap = 'round';
          for (const z of zips) {
            const p = smooth(0, 0.28, z.age), f = 1 - smooth(0.6, 1.8, z.age);
            ctx.globalAlpha = 0.85 * f * this.fa; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6 * K;
            ctx.beginPath(); ctx.moveTo(z.ox, z.oy); ctx.lineTo(z.ox + (z.tx - z.ox) * p, z.oy + (z.ty - z.oy) * p); ctx.stroke();
          }
        },
      };
    },

    pawTrail(sc, o) {
      let w = null, t = 0.5, side = 1;
      const L = { b: 'stamp', shapes: [{ s: 'paw', c: o.c || '#ffffff' }], size: [22, 26], speed: [0, 0], life: [4, 4], alpha: [0.45, 0.45], spin: [0, 0] };
      return {
        update(dt) {
          if (!w) {
            if (this.ending) return;
            t -= dt; if (t > 0) return;
            const d = sign();
            w = { x: d > 0 ? -30 : W + 30, y: BAR + R(0.25, 0.8) * (H - 2 * BAR), h: d > 0 ? R(-0.25, 0.25) : Math.PI + R(-0.25, 0.25), st: 0 };
          }
          w.h += R(-0.9, 0.9) * dt; const sp = 170 * K;
          w.x += Math.cos(w.h) * sp * dt; w.y += Math.sin(w.h) * sp * dt;
          w.st -= dt;
          if (w.st <= 0) {
            w.st = 0.3; side *= -1;
            const nx = -Math.sin(w.h), ny = Math.cos(w.h);
            spawn(L, cur && cur.tag, { x: w.x + nx * side * 13 * K, y: w.y + ny * side * 13 * K, rot: w.h + Math.PI / 2, fadeIn: 0.1, fadeOut: 2 }, true);
          }
          if (w.x < -60 || w.x > W + 60 || w.y < BAR - 60 || w.y > H - BAR + 60) { w = null; t = R(0.8, 2); }
        },
        draw() {},
      };
    },

    sparks(sc, o) {
      const col = o.c || '#ffe14d'; let t = 0.3; const zs = [];
      return {
        update(dt) {
          for (const z of zs) z.age += dt;
          while (zs.length && zs[0].age > 0.22) zs.shift();
          if (this.ending) return;
          t -= dt; if (t <= 0) {
            t = R(o.every?.[0] ?? 0.3, o.every?.[1] ?? 0.9);
            let [x, y] = spotOutsideLogo(); const pts = [[x, y]], a = R(0, TAU);
            for (let i = 0; i < 6; i++) { x += Math.cos(a) * R(8, 16) * K + R(-10, 10) * K; y += Math.sin(a) * R(8, 16) * K + R(-10, 10) * K; pts.push([x, y]); }
            zs.push({ pts, age: 0 });
            if (Math.random() < 0.5) burst(x, y, { c: [col, '#ffffff'], n: [5, 9], g: 0, drag: 4, speed: [80, 220], life: [0.2, 0.5], size: [2, 4] }, cur && cur.tag);
          }
        },
        draw() {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.shadowColor = col; ctx.shadowBlur = 12 * K; ctx.lineJoin = 'round';
          for (const z of zs) {
            ctx.globalAlpha = (1 - z.age / 0.22) * this.fa;
            ctx.beginPath(); z.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            ctx.strokeStyle = col; ctx.lineWidth = 2.5 * K; ctx.stroke();
          }
          ctx.shadowBlur = 0;
        },
      };
    },

    /* periodic spark bursts (welding, fireworks, magic pops) */
    burst(sc, o) {
      let t = R(0.5, 1.5);
      return {
        update(dt) {
          if (this.ending) return;
          t -= dt; if (t <= 0) {
            t = R(o.every?.[0] ?? 1.5, o.every?.[1] ?? 3);
            const ch = H - 2 * BAR;
            const [x, y] = Array.isArray(o.at) ? [o.at[0] * W, BAR + o.at[1] * ch]
              : o.at === 'top' ? [R(0.1, 0.9) * W, BAR + R(0.05, 0.3) * ch]
              : o.at === 'bottom' ? [R(0.05, 0.95) * W, BAR + R(0.86, 0.98) * ch] : spotOutsideLogo();
            burst(x, y, o, cur && cur.tag);
          }
        },
        draw() {},
      };
    },

    /* expanding time-ripple rings */
    ripple(sc, o) {
      const col = o.c || '255,214,170'; let t = R(0.5, 2); const rings = [];
      return {
        update(dt) {
          for (const r of rings) r.age += dt;
          while (rings.length && rings[0].age > 3) rings.shift();
          if (this.ending) return;
          t -= dt; if (t <= 0) {
            t = R(o.every?.[0] ?? 4, o.every?.[1] ?? 7);
            const [x, y] = o.center ? [W / 2, H / 2] : spotOutsideLogo();
            for (let i = 0; i < 3; i++) rings.push({ x, y, age: -i * 0.25 });
          }
        },
        draw() {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalCompositeOperation = 'lighter';
          const m = Math.min(W, H);
          for (const r of rings) {
            if (r.age <= 0) continue;
            const k = r.age / 3, rad = (0.04 + 0.42 * Math.sqrt(k)) * m;
            ctx.globalAlpha = (1 - k) * 0.55 * this.fa; ctx.strokeStyle = `rgb(${col})`; ctx.lineWidth = (1 + 3 * (1 - k)) * K;
            ctx.beginPath(); ctx.ellipse(r.x, r.y, rad, rad * 0.9, 0, 0, TAU); ctx.stroke();
          }
          ctx.globalCompositeOperation = 'source-over';
        },
      };
    },

    /* sniper reticle that locks on, then sparks (Mr. & Mrs. Smith) */
    reticle(sc, o) {
      let t = 1; const rs = [];
      return {
        update(dt) {
          for (const r of rs) {
            r.age += dt;
            if (!r.fired && r.age > 1.1) { r.fired = true; burst(r.x, r.y, { c: ['#ffd36b', '#ffffff', '#ff5a3a'], n: [18, 28], g: 250, speed: [120, 380] }, cur && cur.tag); }
          }
          while (rs.length && rs[0].age > 1.9) rs.shift();
          if (this.ending) return;
          t -= dt; if (t <= 0) { t = R(2.5, 4.5); const [x, y] = spotOutsideLogo(); rs.push({ x, y, age: 0, rot: R(0, 1) }); }
        },
        draw() {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.lineCap = 'round';
          for (const r of rs) {
            const lock = smooth(0, 0.8, r.age), fade = 1 - smooth(1.2, 1.9, r.age);
            const rad = (90 - 55 * lock) * K, red = lock > 0.98;
            ctx.globalAlpha = fade * this.fa * (0.5 + 0.5 * lock);
            ctx.strokeStyle = red ? '#ff3b3b' : '#ffffff'; ctx.lineWidth = 2 * K;
            ctx.shadowColor = red ? '#ff3b3b' : 'transparent'; ctx.shadowBlur = 12 * K;
            ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.rot + (1 - lock) * 1.2);
            for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.arc(0, 0, rad, -0.45, 0.45); ctx.stroke(); ctx.beginPath(); ctx.moveTo(rad + 6 * K, 0); ctx.lineTo(rad + 18 * K, 0); ctx.stroke(); }
            ctx.restore(); ctx.shadowBlur = 0;
          }
        },
      };
    },

    pulse(sc, o) {
      const [r, g, b] = U.hexToRgb(o.c || '#2f7d32'); let t = 0, beat = 0;
      const pattern = [0.42, 1.5]; let pi = 0;
      return {
        update(dt) {
          beat = Math.max(0, beat - dt * 2.2);
          if (this.ending) return;
          t -= dt; if (t <= 0) { beat = 1; t = pattern[pi++ % 2]; }
        },
        draw() {
          if (beat <= 0) return;
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalAlpha = beat * 0.5 * this.fa;
          const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.7);
          gr.addColorStop(0, `rgba(${r},${g},${b},0)`); gr.addColorStop(1, `rgba(${r},${g},${b},0.55)`);
          ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
        },
      };
    },

    sea(sc, o) {
      const [r, g, b] = U.hexToRgb(o.c || '#2a6f9e'); let time = 0;
      return {
        update(dt) { time += dt; },
        draw() {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
          const bot = H - BAR, ch = H - 2 * BAR;
          for (let i = 0; i < 4; i++) {
            const y0 = bot - ch * (0.2 - i * 0.045), amp = (10 - i * 1.5) * K, fr = (0.006 + i * 0.002) / K, sp = 0.5 + i * 0.25;
            ctx.globalAlpha = (0.10 + i * 0.05) * this.fa;
            ctx.beginPath(); ctx.moveTo(0, bot);
            for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, y0 + Math.sin(x * fr + time * sp + i * 1.7) * amp + Math.sin(x * fr * 2.3 - time * sp * 0.7) * amp * 0.4);
            ctx.lineTo(W, bot); ctx.closePath();
            ctx.fillStyle = `rgb(${Math.min(255, r + i * 12)},${Math.min(255, g + i * 12)},${Math.min(255, b + i * 12)})`; ctx.fill();
          }
        },
      };
    },

    nebula(sc, o) {
      const cols = (o.cols || ['#5a2bd6', '#ff5fa2', '#1fb5c9']).map(U.hexToRgb);
      const blobs = cols.map((c, i) => ({ c, x: R(0.15, 0.85), y: R(0.2, 0.8), r: R(0.35, 0.55), vx: R(-0.01, 0.01), vy: R(-0.008, 0.008), ph: i * 2 }));
      let time = 0;
      return {
        update(dt) { time += dt; for (const b of blobs) { b.x += b.vx * dt; b.y += b.vy * dt; } },
        draw() {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalCompositeOperation = 'lighter';
          for (const b of blobs) {
            const x = b.x * W, y = b.y * H, rad = b.r * Math.max(W, H) * (1 + 0.08 * Math.sin(time * 0.3 + b.ph));
            const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
            g.addColorStop(0, `rgba(${b.c[0]},${b.c[1]},${b.c[2]},0.16)`); g.addColorStop(1, `rgba(${b.c[0]},${b.c[1]},${b.c[2]},0)`);
            ctx.globalAlpha = this.fa; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
          }
          ctx.globalCompositeOperation = 'source-over';
        },
      };
    },

    /* Doctor Strange sling-ring portals: a spinning ring of sparks (Endgame) */
    portal(sc, o) {
      const ps = []; let t = o.first ?? 1.2;
      const Ls = ['#ffb03a', '#ffd36b', '#ff7a1a'].map(c => ({ b: 'spark', shapes: [{ s: 'glow', c }], size: [8, 15], speed: [0, 0], blend: 'add', trail: 0.05, trailColor: rgbOf(c) }));
      return {
        update(dt) {
          for (const p of ps) {
            p.age += dt; p.rot += dt * 4.2 * p.d;
            p.open = smooth(0, 0.9, p.age) * (1 - smooth(p.life - 0.7, p.life, p.age));
            p.acc += 90 * dt * p.open;
            while (p.acc >= 1) { // sparks flung off the rim, tangentially
              p.acc--; const a = R(0, TAU), rx = p.r * p.open, s = R(140, 320) * K;
              spawn(pick(Ls), cur && cur.tag, { x: p.x + Math.cos(a) * rx, y: p.y + Math.sin(a) * rx * p.e, vx: -Math.sin(a) * s * p.d, vy: Math.cos(a) * s * p.e * p.d,
                g: 380 * K, drag: 1.4, life: R(0.3, 0.8), fadeIn: 0.01, fadeOut: 0.35, a: 1, shrink: true }, true);
            }
          }
          for (let i = ps.length - 1; i >= 0; i--) if (ps[i].age > ps[i].life) ps.splice(i, 1);
          if (this.ending) return;
          t -= dt; if (t <= 0) {
            t = R(o.every?.[0] ?? 3, o.every?.[1] ?? 5);
            const [x, y] = spotOutsideLogo();
            ps.push({ x, y, r: R(70, 115) * K, e: R(0.85, 1), age: 0, life: R(3.5, 5), rot: 0, d: sign(), acc: 0, open: 0 });
          }
        },
        draw() {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
          for (const p of ps) {
            if (p.open <= 0.01) continue;
            const r = p.r * p.open;
            const g = ctx.createRadialGradient(p.x, p.y, r * 0.5, p.x, p.y, r * 1.25);
            g.addColorStop(0, 'rgba(255,140,40,0)'); g.addColorStop(0.7, `rgba(255,150,50,${0.22 * p.open})`); g.addColorStop(1, 'rgba(255,120,30,0)');
            ctx.globalAlpha = this.fa; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 1.3, r * 1.3 * p.e, 0, 0, TAU); ctx.fill();
            for (let i = 0; i < 70; i++) { // crackling arc segments, re-rolled every frame
              const a = p.rot + (i / 70) * TAU + R(-0.05, 0.05), len = R(0.08, 0.3), rr = r * R(0.94, 1.06);
              ctx.globalAlpha = R(0.35, 1) * this.fa; ctx.strokeStyle = Math.random() < 0.25 ? '#fff2c8' : Math.random() < 0.5 ? '#ffb03a' : '#ff8a1a';
              ctx.lineWidth = R(1.2, 3.2) * K;
              ctx.beginPath(); ctx.ellipse(p.x, p.y, rr, rr * p.e, 0, a, a + len * p.d); ctx.stroke();
            }
          }
          ctx.globalCompositeOperation = 'source-over';
        },
      };
    },

    /* Bifrost: rainbow beam slams down, leaves a glowing rune circle (Thor) */
    bifrost(sc, o) {
      const bs = []; let t = o.first ?? 1.5;
      const cols = ['#ff5f7a', '#ffb03a', '#ffe36b', '#6aff9e', '#5fd4ff', '#b07bff'];
      return {
        update(dt) {
          for (const b of bs) {
            b.age += dt;
            if (!b.hit && b.age > 0.18) { b.hit = true; burst(b.x, b.y, { c: cols, n: [30, 44], g: 220, drag: 1.8, speed: [160, 460], dir: -Math.PI / 2, spread: 1.4, size: [5, 10] }, cur && cur.tag); }
          }
          while (bs.length && bs[0].age > 3.4) bs.shift();
          if (this.ending) return;
          t -= dt; if (t <= 0) {
            t = R(o.every?.[0] ?? 4.5, o.every?.[1] ?? 7);
            let x = R(0.1, 0.9) * W; if (Math.abs(x - W / 2) < 0.2 * W) x += Math.sign(x - W / 2 || 1) * 0.2 * W;
            bs.push({ x, y: H - BAR - R(0.04, 0.12) * (H - 2 * BAR), age: 0, hit: false });
          }
        },
        draw() {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalCompositeOperation = 'lighter';
          for (const b of bs) {
            const beam = smooth(0, 0.15, b.age) * (1 - smooth(0.5, 1.3, b.age)), w = 46 * K * (0.6 + 0.4 * beam);
            if (beam > 0) {
              const g = ctx.createLinearGradient(b.x - w, 0, b.x + w, 0);
              cols.forEach((c, i) => g.addColorStop(0.08 + (i / (cols.length - 1)) * 0.84, c));
              g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0)');
              const reach = BAR + (b.y - BAR) * smooth(0, 0.18, b.age);
              ctx.globalAlpha = 0.55 * beam * this.fa; ctx.fillStyle = g; ctx.fillRect(b.x - w, BAR, w * 2, reach - BAR);
              ctx.globalAlpha = 0.9 * beam * this.fa; ctx.fillStyle = '#ffffff'; ctx.fillRect(b.x - w * 0.12, BAR, w * 0.24, reach - BAR);
            }
            const rune = smooth(0.15, 0.4, b.age) * (1 - smooth(1.8, 3.4, b.age));
            if (rune > 0) { // Bifrost mark burned into the ground
              const rx = 120 * K, ry = 26 * K;
              ctx.globalAlpha = rune * this.fa; ctx.strokeStyle = '#ffcf6b'; ctx.shadowColor = '#ffb03a'; ctx.shadowBlur = 14 * K;
              ctx.lineWidth = 2.2 * K; ctx.beginPath(); ctx.ellipse(b.x, b.y, rx, ry, 0, 0, TAU); ctx.stroke();
              ctx.lineWidth = 1.4 * K; ctx.beginPath(); ctx.ellipse(b.x, b.y, rx * 0.72, ry * 0.72, 0, 0, TAU); ctx.stroke();
              ctx.lineWidth = 3 * K;
              for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; ctx.beginPath(); ctx.ellipse(b.x, b.y, rx * 0.86, ry * 0.86, 0, a, a + 0.12); ctx.stroke(); }
              ctx.shadowBlur = 0;
            }
          }
          ctx.globalCompositeOperation = 'source-over';
        },
      };
    },

    /* Doc Ock's fusion reactor: a tiny sun crackling with arcs (Spider-Man 2) */
    fusion(sc, o) {
      const at = o.at || [0.82, 0.28]; let time = 0, arcs = [];
      return {
        update(dt) {
          time += dt;
          for (const a of arcs) a.age += dt;
          arcs = arcs.filter(a => a.age < 0.14);
          if (!this.ending && Math.random() < dt * 9) {
            const x0 = at[0] * W, y0 = BAR + at[1] * (H - 2 * BAR), ang = R(0, TAU), r0 = 34 * K;
            let x = x0 + Math.cos(ang) * r0, y = y0 + Math.sin(ang) * r0; const pts = [[x, y]], len = R(60, 170) * K;
            for (let i = 1; i <= 8; i++) { const d = (i / 8) * len; pts.push([x0 + Math.cos(ang) * (r0 + d) + R(-14, 14) * K, y0 + Math.sin(ang) * (r0 + d) + R(-14, 14) * K]); }
            arcs.push({ pts, age: 0 });
          }
        },
        draw() {
          const x = at[0] * W, y = BAR + at[1] * (H - 2 * BAR), pulse = 1 + 0.08 * Math.sin(time * 9) + 0.05 * Math.sin(time * 23);
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalCompositeOperation = 'lighter';
          const r = 150 * K * pulse, g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, '#ffffff'); g.addColorStop(0.12, '#fff2c8'); g.addColorStop(0.22, 'rgba(255,170,60,0.85)');
          g.addColorStop(0.45, 'rgba(255,110,40,0.28)'); g.addColorStop(0.7, 'rgba(90,140,255,0.12)'); g.addColorStop(1, 'rgba(60,100,255,0)');
          ctx.globalAlpha = this.fa; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
          ctx.lineJoin = 'round'; ctx.shadowColor = '#9fd4ff'; ctx.shadowBlur = 12 * K;
          for (const a of arcs) {
            ctx.globalAlpha = (1 - a.age / 0.14) * this.fa;
            ctx.beginPath(); a.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
            ctx.strokeStyle = '#9fd4ff'; ctx.lineWidth = 2.4 * K; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1 * K; ctx.stroke();
          }
          ctx.shadowBlur = 0; ctx.globalCompositeOperation = 'source-over';
        },
      };
    },

    /* cross-fire tracers with muzzle flashes; rounds shatter glass (Mr. & Mrs. Smith) */
    tracers(sc, o) {
      const shots = []; let t = 1, burstLeft = 0, side = 1, y0 = 0;
      return {
        update(dt) {
          for (const s of shots) {
            s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt;
            if (!s.hit && (s.vx > 0 ? s.x > s.tx : s.x < s.tx)) {
              s.hit = true; s.done = s.age;
              burst(s.tx, s.y, { c: ['#dff6ff', '#ffffff', '#9fd4ff'], n: [10, 16], g: 700, drag: 0.8, speed: [80, 300], size: [3, 7], life: [0.5, 1.1] }, cur && cur.tag);
            }
          }
          for (let i = shots.length - 1; i >= 0; i--) if (shots[i].hit && shots[i].age - shots[i].done > 0.12) shots.splice(i, 1);
          if (this.ending) return;
          t -= dt; if (t > 0) return;
          if (burstLeft <= 0) { burstLeft = (R(2, 4)) | 0; side = sign(); y0 = BAR + R(0.12, 0.88) * (H - 2 * BAR); }
          burstLeft--; t = burstLeft > 0 ? R(0.09, 0.14) : R(1.2, 2.6);
          const x = side > 0 ? -10 : W + 10, y = y0 + R(-6, 6) * K, v = 3600 * K;
          let tx = side > 0 ? R(0.18, 0.32) * W : R(0.68, 0.82) * W;
          shots.push({ x, y, ox: x, oy: y, vx: side * v, vy: R(-60, 60) * K, tx, age: 0, hit: false });
        },
        draw() {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
          for (const s of shots) {
            if (s.age < 0.07) { // muzzle flash at the screen edge
              const g = ctx.createRadialGradient(s.ox, s.oy, 0, s.ox, s.oy, 90 * K);
              g.addColorStop(0, 'rgba(255,250,220,0.95)'); g.addColorStop(0.3, 'rgba(255,190,90,0.5)'); g.addColorStop(1, 'rgba(255,120,40,0)');
              ctx.globalAlpha = this.fa; ctx.fillStyle = g; ctx.fillRect(s.ox - 90 * K, s.oy - 90 * K, 180 * K, 180 * K);
            }
            if (s.hit) continue;
            const len = 220 * K, tx = s.x - Math.sign(s.vx) * len, g = ctx.createLinearGradient(s.x, s.y, tx, s.y);
            g.addColorStop(0, 'rgba(255,240,200,0.95)'); g.addColorStop(1, 'rgba(255,170,60,0)');
            ctx.globalAlpha = this.fa; ctx.strokeStyle = g; ctx.lineWidth = 2.4 * K;
            ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx, s.y - s.vy * (len / Math.abs(s.vx))); ctx.stroke();
          }
          ctx.globalCompositeOperation = 'source-over';
        },
      };
    },

    papelBanner() {
      const cols = ['#ff3d7f', '#ffb000', '#2ec4b6', '#8f5cff', '#ff6b1a', '#46c34a'];
      let time = 0;
      return {
        update(dt) { time += dt; },
        draw() {
          const n = Math.max(8, Math.round(W / (95 * K))), sag = 46 * K, y0 = (BAR || H * 0.07) + 8 * K, size = 66 * K;
          const drop = (1 - smooth(0, 1, this.fa)) * -size * 1.6; // slides down on enter, up on exit
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalAlpha = 0.9 * this.fa;
          ctx.beginPath();
          for (let i = 0; i <= 40; i++) { const u = i / 40, x = u * W, y = y0 + drop + 4 * u * (1 - u) * sag; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
          ctx.strokeStyle = 'rgba(255,240,220,0.7)'; ctx.lineWidth = 1.2 * K; ctx.stroke();
          for (let i = 0; i < n; i++) {
            const u = (i + 0.5) / n, x = u * W, y = y0 + drop + 4 * u * (1 - u) * sag;
            const sp = sprite({ s: 'papel', c: cols[i % cols.length] }, size * 1.28 * DPR);
            const rot = Math.sin(time * 1.4 + i * 0.9) * 0.09;
            const cs = Math.cos(rot), sn = Math.sin(rot);
            ctx.setTransform(DPR * cs, DPR * sn, -DPR * sn, DPR * cs, DPR * x, DPR * y);
            const d = size * 1.28; ctx.drawImage(sp, -d / 2, -d * 0.18, d, d);
          }
        },
      };
    },
  };
  const BG_FX = new Set(['nebula', 'sea', 'pulse']);

  /* toolkit handed to the big per-film effects in heroes.js */
  let glitchT = null, gpuFx = null;
  /* spark burst on the GPU: streaks with gravity and drag, in HDR so they bloom */
  function gpuBurst(x, y, o) {
    const cols = o.c || ['#ffd36b'], n = Math.round(R(o.n?.[0] ?? 18, o.n?.[1] ?? 30)), sz = o.size || [6, 13];
    for (let i = 0; i < n; i++) {
      const a = o.dir != null ? o.dir + R(-(o.spread ?? 0.6), o.spread ?? 0.6) : R(0, TAU), v = R(o.speed?.[0] ?? 150, o.speed?.[1] ?? 420) * K;
      gpuFx.emit('spark', { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gy: (o.g ?? 300) * K, drag: o.drag ?? 1.6, life: R(o.life?.[0] ?? 0.6, o.life?.[1] ?? 1.3), size: R(sz[0], sz[1]) * 0.45 * K, color: pick(cols), intensity: 3.2 });
      if (i % 4 === 0) gpuFx.emit('glow', { x, y, vx: Math.cos(a) * v * 0.3, vy: Math.sin(a) * v * 0.3, drag: 2, life: R(0.3, 0.6), size: R(30, 60) * K, color: pick(cols), intensity: 0.8 });
    }
  }
  export function setGpu(fx) { gpuFx = fx; }
  const API = {
    ctx, R, pick, clamp, smooth, sign, TAU, U, sprite,
    get W() { return W; }, get H() { return H; }, get BAR() { return BAR; }, get K() { return K; }, get DPR() { return DPR; }, get T() { return T; },
    logo: logoZone,
    get gpu() { return gpuFx; }, // GPU effects toolkit (null in the 2D fallback)
    burst: (x, y, o) => (gpuFx ? gpuBurst(x, y, o) : burst(x, y, o, cur && cur.tag)),
    glitch(sec) { centerEl.classList.add('glitch'); clearTimeout(glitchT); glitchT = setTimeout(() => centerEl.classList.remove('glitch'), sec * 1000); },
  };

  function makeFx(entry, sc) {
    const [name, opts] = Array.isArray(entry) ? entry : [entry, {}];
    const hero = HEROES[name]; // the big per-film effects win over same-named small fx
    if (!FX[name] && !hero) { console.warn('missing fx', name); return { update() {}, draw() {}, fa: 0, ending: true, done: true, name }; }
    const f = hero ? hero(API, opts || {}) : FX[name](sc, opts || {});
    f.hero = !!hero;
    f.fa = 0; f.ending = !!(opts && opts.phase && opts.phase[0] > 0); f.name = name; f.phase = opts && opts.phase;
    return f;
  }

  /* ---------- ambient gold dust (always on) ---------- */
  const DUST = { b: 'float', shapes: [{ s: 'glow', c: '#e8c98a' }, { s: 'glow', c: '#f6e2b8' }], rate: 2, size: [8, 16], speed: [4, 14], alpha: [0.15, 0.4], life: [6, 12], avoid: false, blend: 'add' };
  let dustAcc = 0;

  /* ---------- scheduler ---------- */
  let cur = null, gap = 2.6, bag = [], history = [], hpos = -1, paused = false, pendingIndex = null;
  let mode = null, filmBag = [], allShown = false; // mode: null while the landing menu is up (nothing plays)
  const FILMS = SCENES.map((_, i) => i).filter(i => !SCENES[i].idle), HOME = SCENES.findIndex(s => s.id === 'idle'), PARTY = SCENES.findIndex(s => s.id === 'party');
  let fxs = [];
  const tint = [104, 65, 75], tintT = [104, 65, 75];

  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function nextIndex() {
    if (mode === 'idle') return HOME;
    if (mode === 'party') return PARTY;
    if (mode === 'schedule') { // films only: every film once in a shuffled order, then any film at random
      let i;
      if (allShown) i = FILMS[(Math.random() * FILMS.length) | 0];
      else { if (!filmBag.length) filmBag = shuffle(FILMS.slice()); i = filmBag.pop(); if (!filmBag.length) allShown = true; }
      history.push(i); hpos = history.length - 1; return i;
    }
    if (hpos < history.length - 1) return history[++hpos];
    if (!bag.length) { bag = shuffle(SCENES.map((_, i) => i).filter(i => !SCENES[i].idle)); if (history.length && bag[bag.length - 1] === history[history.length - 1]) bag.unshift(bag.pop()); }
    const i = bag.pop(); history.push(i); hpos = history.length - 1; return i;
  }

  /* ---------- the hashtag ----------
     It takes on each film's poster lettering: font = { family, style, weight, size, spacing, case, text?, hash? }.
     Between films it changes like a projector changing reels: a few frames of jitter, slip and colour
     fringing (styles.css .reel), with the new lettering cut in mid-glitch. */
  const tagEl = $('.hashtag'), tagText = $('.tag-text');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const REEL_SWAP = 0.1, REEL_DUR = 0.36; // seconds: when the font is cut in, and the whole glitch (match .reel in styles.css)
  let reel = null, tagShown = false;
  // every film's lettering is fetched up front, so a reel change never cuts to a font that is still downloading
  if (document.fonts) for (const sc of SCENES) if (sc.font?.family) for (const w of [sc.font.weight || 400, sc.font.mix?.weight].filter(Boolean)) document.fonts.load(`${sc.font.style || 'normal'} ${w} 40px ${sc.font.family}`, sc.font.text || '#MeenToBeWithMi').catch(() => {});
  const TAG = tagText.textContent;
  function applyFont(f = {}) {
    const vars = { family: f.family, style: f.style, weight: f.weight, size: f.size, spacing: f.spacing, case: f.case, 'mix-weight': f.mix?.weight, 'hash-family': f.hash?.family, 'hash-weight': f.hash?.weight };
    for (const [k, v] of Object.entries(vars)) v == null ? tagText.style.removeProperty(`--tag-${k}`) : tagText.style.setProperty(`--tag-${k}`, String(v));
    // a film on a bright set can colour its hashtag (Barbie's hot pink): `color`, and `shadow` for the glow round it
    tagText.style.color = f.color || ''; tagText.style.textShadow = f.shadow || '';
    // poster lettering filled with a gradient (Kung Fu Hustle's red-to-gold): `fill` is a CSS image painted inside the letters.
    // text-shadow would show through see-through letters, so such a film draws its outline with `filter` drop-shadows instead
    const st = tagText.style; st.backgroundImage = f.fill || ''; st.webkitBackgroundClip = st.backgroundClip = f.fill ? 'text' : ''; st.webkitTextFillColor = f.fill ? 'transparent' : ''; st.filter = f.filter || '';
    // a title set in two weights (About Time's "aboutTime"): the words in `mix.words` take `mix.weight`
    if (f.mix) tagText.innerHTML = TAG.replace(new RegExp(`(${f.mix.words.join('|')})`, 'g'), '<b class="tag-mix">$1</b>');
    // a film whose lettering spells it its own way (Back to the Future's "<" is the font's arrow)
    else if (f.text) { if (f.hash && f.text[0] === '#') { tagText.textContent = f.text.slice(1); const h = document.createElement('span'); h.className = 'tag-hash'; h.textContent = '#'; tagText.prepend(h); } else tagText.textContent = f.text; }
    // a font whose own "#" is a pictogram (Avengeance draws a roundel): set the "#" alone in `hash.family`
    else if (f.hash) tagText.innerHTML = TAG.replace('#', '<span class="tag-hash">#</span>');
    else if (tagText.childElementCount || tagText.textContent !== TAG) tagText.textContent = TAG;
  }
  const REEL_FIRST = 1.6; // the first film starts 2.6 s after load; its lettering cuts in once the hashtag has risen in (styles.css .hashtag `rise`, done at 3.9 s)
  function startReel() { tagEl.classList.remove('reel'); void tagText.offsetWidth; tagEl.classList.add('reel'); } // (re)start the CSS animation
  function tagTransition(f) {
    if (calm.matches) { tagShown = true; reel = null; tagEl.classList.remove('reel'); applyFont(f); return; } // reduced motion: a straight cut
    if (!tagShown) { tagShown = true; reel = { t: -REEL_FIRST, f, swapped: false, waiting: true }; return; } // rises in the default lettering, then reel-changes
    if (reel && !reel.waiting) applyFont(reel.f); // a glitch still running: land it first
    // start it on the NEXT frame: a new film's first frame paints all its art (and compiles its shaders), and a
    // glitch started inside that stall would play out unseen
    reel = { t: -1e-6, f, swapped: false, waiting: true };
  }
  function stepReel(dt) { // timed on the show's clock, so it never drifts from the frames around it
    if (!reel) return;
    reel.t += dt;
    if (reel.waiting) { if (reel.t < 0) return; reel.waiting = false; reel.t = 0; startReel(); }
    if (!reel.swapped && reel.t >= REEL_SWAP) { reel.swapped = true; applyFont(reel.f); }
    if (reel.t >= REEL_DUR) { reel = null; tagEl.classList.remove('reel'); }
  }


  // each film's props on the monogram (index.html .props > .prop[data-film]); null takes them all off
  const props = [...document.querySelectorAll('.props .prop')];
  const setProps = id => { for (const g of props) g.classList.toggle('on', g.dataset.film === id); };

  function begin(i) {
    const sc = SCENES[i];
    const dur = mode === 'idle' || mode === 'party' ? 1e9 : mode === 'schedule' ? cfg.filmDur : R(cfg.durMin, cfg.durMax);
    cur = { i, sc, t: 0, dur, acc: sc.layers.map(() => 0), tag: {}, capShown: false };
    cur.fx = (sc.fx || []).map(e => makeFx(e, sc));
    picker.mark(i);
    fxs.push(...cur.fx);
    // some drifting layers (clouds, ships) start already spread across the screen
    sc.layers.forEach(L => { for (let k = 0; k < (L.prefill || 0); k++) { const p = spawn(L, cur.tag); if (p) { p.x = R(0.05, 0.95) * W; p.pre = true; p.age = -R(0, 1.5); } } });
    tintT.splice(0, 3, ...U.hexToRgb(sc.tint));
    hooks.onScene(sc);
    capTitle.textContent = sc.title;
    capMeta.textContent = `Reel ${String(i + 1).padStart(2, '0')} / ${SCENES.filter(s => !s.idle).length}  ·  ${sc.year}`;
    const dir = sign();
    hooks.onCut(dir);           // the light leak sweeps across…
    tagTransition(sc.font);      // …and the hashtag jumps to this film's lettering like a reel change
    setProps(sc.id);
    body.classList.toggle('bright', !!sc.bright); // bright scenes drop the dark halo behind the logo
    body.classList.toggle('home', i === HOME); // the garden: no dark scrims over its cream light
  }
  function end(nextGap = 1.4) {
    if (!cur) return;
    for (const p of parts) if (p.tag === cur.tag && !p.dying) p.dying = 1e-4;
    for (const f of cur.fx) { f.ending = true; f.done = true; }
    centerEl.classList.remove('glitch');
    capEl.classList.remove('show');
    setProps(null);
    cur = null; gap = nextGap;   // the hashtag keeps this film's lettering until the next film's reel change
  }
  function jump(dir) {
    end(0.5); gap = Math.min(gap, 0.5);
    if (dir < 0 && history.length) { hpos = Math.max(0, hpos - 1); pendingIndex = history[hpos]; }
  }

  /* With the GPU compositor on, bloom provides the glow. Canvas shadowBlur on large strokes is the single most
     expensive 2D operation (it made the Bifrost drop frames), so on the main layer it becomes a no-op.
     Cached sprites keep their baked-in glow because they're drawn on their own canvases. */
  export function useGpuGlow() { Object.defineProperty(ctx, 'shadowBlur', { configurable: true, get: () => 0, set: () => {} }); }

  /* hooks the GPU side listens to */
  export const hooks = { onCut: () => {}, onScene: () => {} };

  /* ---------- main loop ---------- */
  let fpsT = 0, fpsN = 0, fps = 0;
  export const stats = { extra: '' };
  /* advance and draw one frame; dt is already clamped by the main loop */
  export function frame(dt) {
    T += dt;
    stepReel(dt);

    // scheduling
    if (cur) {
      cur.t = paused ? Math.min(cur.t + dt, Math.max(cur.t, cur.dur - 3.6)) : cur.t + dt; // held: runs on, but never reaches its end
      const emit = smooth(0, 2.5, cur.t) * (cur.t < cur.dur - 3.5 ? 1 : 0);
      const u = cur.t / cur.dur, inPh = ph => !ph || (u >= ph[0] && u <= ph[1]);
      for (const f of cur.fx) if (f.phase) f.ending = !inPh(f.phase);
      cur.sc.layers.forEach((L, li) => {
        if (!inPh(L.phase)) return;
        cur.acc[li] += L.rate * RS * (L.hero ? 1 : cfg.density) * emit * dt;
        while (cur.acc[li] >= 1) { cur.acc[li]--; spawn(L, cur.tag); }
      });
      if (cfg.caption && !cur.sc.idle && !cur.capShown && cur.t > 1.2) { cur.capShown = true; capEl.classList.add('show'); }
      if (cur.capShown && cur.t > cur.dur - 3) capEl.classList.remove('show');
      if (cur.t >= cur.dur) end();
    } else if (mode) {
      gap -= dt;
      if (gap <= 0) {
        let i;
        if (pendingIndex != null) { i = pendingIndex; pendingIndex = null; }
        else if (mode === 'settings' && cfg.start != null && !history.length) {
          const s = cfg.start; i = /^\d+$/.test(s) ? clamp(+s - 1, 0, SCENES.length - 1) : Math.max(0, SCENES.findIndex(x => x.id === s));
          history.push(i); hpos = 0;
        } else i = nextIndex();
        begin(i);
      }
    }
    dustAcc += DUST.rate * RS * dt;
    while (dustAcc >= 1) { dustAcc--; spawn(DUST, null); }

    for (const f of fxs) { f.fa = clamp(f.fa + (f.ending ? -dt / 1.5 : dt / 1.5), 0, 1); f.update(dt); }
    fxs = fxs.filter(f => { const gone = f.done && f.fa <= 0; if (gone) f.dispose?.(); return !gone; });
    for (let i = parts.length - 1; i >= 0; i--) if (!step(parts[i], dt)) { const p = parts[i]; if (p.L) p.L._n--; parts.splice(i, 1); }
    for (let k = 0; k < 3; k++) tint[k] += (tintT[k] - tint[k]) * Math.min(1, dt * 0.7);

    // draw: background
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalAlpha = 1;
    ctx.fillStyle = '#0a0609'; ctx.fillRect(0, 0, W, H);
    const m = Math.max(W, H);
    let g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, m * 0.6);
    g.addColorStop(0, 'rgba(82,42,56,0.55)'); g.addColorStop(1, 'rgba(82,42,56,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const [tr, tg, tb] = tint.map(Math.round);
    g = ctx.createRadialGradient(W / 2, H * 1.05, 0, W / 2, H * 1.05, m * 0.7);
    g.addColorStop(0, `rgba(${tr},${tg},${tb},0.30)`); g.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(W / 2, -H * 0.1, 0, W / 2, -H * 0.1, m * 0.55);
    g.addColorStop(0, `rgba(${tr},${tg},${tb},0.14)`); g.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // draw: background fx, solid props, glowing VFX, foreground fx
    for (const f of fxs) if (BG_FX.has(f.name) || f.hero) { f.draw(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; }
    ctx.globalCompositeOperation = 'source-over';
    for (const p of parts) if (!p.add) drawPart(p);
    ctx.globalCompositeOperation = 'lighter';
    for (const p of parts) if (p.add) drawPart(p);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    for (const f of fxs) if (!BG_FX.has(f.name) && !f.hero) f.draw();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    if (cfg.debug) {
      fpsN++; fpsT += dt; if (fpsT > 0.5) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
      dbg.textContent = `${fps} fps · ${parts.length} particles · ${cur ? cur.sc.id + ' ' + cur.t.toFixed(1) + '/' + cur.dur.toFixed(1) + 's' : 'gap'}${paused ? ' · HOLD' : ''}${stats.extra}`;
    }
  }

  /* Run every film's effect once, off-screen, so caches (sprites, pre-rendered art)
     are built during loading instead of stuttering the first time a film plays. */
  export function warmup() {
    const saved = parts.length;
    for (const sc of SCENES) {
      const fx = (sc.fx || []).map(e => makeFx(e, sc));
      for (const f of fx) { f.fa = 0.002; for (let i = 0; i < 3; i++) { f.update(1 / 60); f.draw(); } f.dispose?.(); }
      for (const L of sc.layers || []) for (let i = 0; i < 2; i++) spawn(L, null, null, true);
    }
    for (let i = parts.length - 1; i >= saved; i--) { const p = parts[i]; if (p.L) p.L._n--; parts.splice(i, 1); }
    centerEl.classList.remove('glitch'); clearTimeout(glitchT); gpuFx?.clear();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#0a0609'; ctx.fillRect(0, 0, cv.width, cv.height);
  }

  /* ---------- controls ---------- */
  let wake = null;
  async function keepAwake() {
    try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => (wake = null)); } } catch (e) { /* not allowed yet */ }
  }
  function toggleFull() {
    if (!document.fullscreenElement) (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen).call(document.documentElement).catch?.(() => {});
    else document.exitFullscreen();
    keepAwake();
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });

  /* ---------- scene picker: a tab top-left that opens a list of every film on hover ----------
     Picking a film jumps straight to it and holds it (Space resumes the rotation). */
  const picker = (() => {
    const el = document.createElement('nav'); el.className = 'picker';
    el.innerHTML = '<div class="picker-tab">Scenes</div><div class="picker-head"><span class="picker-state"></span></div><ol class="picker-list"></ol>';
    const list = el.querySelector('.picker-list'), state = el.querySelector('.picker-state');
    SCENES.forEach((sc, i) => {
      const li = document.createElement('li'); li.dataset.i = i;
      li.innerHTML = `<span class="n">${String(i + 1).padStart(2, '0')}</span>${sc.title}<span class="y">${sc.year}</span>`;
      li.addEventListener('click', () => { if (cur && cur.i === i) return; end(0.3); gap = Math.min(gap, 0.3); pendingIndex = i; paused = true; refresh(); });
      list.appendChild(li);
    });
    el.addEventListener('click', e => e.stopPropagation()); // don't toggle full screen
    el.addEventListener('mousedown', e => e.stopPropagation());
    state.addEventListener('click', () => { paused = !paused; refresh(); });
    function refresh() { state.textContent = paused ? 'Holding this film · click to resume rotation' : 'Rotating · click to hold this film'; el.classList.toggle('holding', paused); }
    document.body.appendChild(el); refresh();
    return { mark(i) { for (const li of list.children) li.classList.toggle('on', +li.dataset.i === i); refresh(); }, refresh };
  })();
  window.addEventListener('keydown', e => {
    // letter keys go by their position, not the character typed, so they work on any layout and with Caps Lock or Shift
    // (on a Thai keyboard the F key types ด, or โ with Shift)
    const k = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
    if (!mode) return; // the menu takes no keys
    if (k === 'f') { toggleFull(); return; } // full screen in every mode (e.g. back in after Esc)
    if (mode !== 'settings') return; // the two play modes take no other keys
    if (k === 'arrowright' || k === 'n') jump(1);
    else if (k === 'arrowleft' || k === 'p') jump(-1);
    else if (k === ' ') { paused = !paused; picker.refresh(); e.preventDefault(); }
    else if (k === 'c') { cfg.caption = !cfg.caption; if (!cfg.caption) capEl.classList.remove('show'); else if (cur && cur.t > 1.2 && cur.t < cur.dur - 3) { cur.capShown = true; capEl.classList.add('show'); } }
    else if (k === 'l') { cfg.letterbox = !cfg.letterbox; body.classList.toggle('nobars', !cfg.letterbox); resize(); }
    showUI();
  });
  let idleT = null;
  function showUI() {
    body.classList.remove('idle');
    clearTimeout(idleT); idleT = setTimeout(() => body.classList.add('idle'), 2500);
  }
  window.addEventListener('mousemove', showUI);

  /* ---------- modes ----------
     The landing menu (main.js) calls this once: nothing is scheduled before it. Garden-only is clean: no captions, studio
     line, picker or hint (body.clean, styles.css). The schedule keeps the studio line and the "Now Showing" caption (its
     reel/year line, picker and hint are hidden: body.mode-schedule). Settings is the full rotation with all of those. */
  export function startMode(m) {
    if (mode) return; mode = m;
    const clean = m === 'idle' || m === 'party'; // the two home scenes show nothing but the scene
    if (clean) cfg.caption = false;
    body.classList.add(`mode-${m}`); body.classList.toggle('clean', clean);
    gap = 2.6; keepAwake();
  }
  /* back to the menu without reloading (a reload re-runs the whole warm-up, ~1.5 s or more of a frozen screen): the scene and
     its effects go at once, the schedule starts over, and the hashtag returns to its default lettering for the next start */
  const caption0 = cfg.caption;
  export function stopMode() {
    if (!mode) return;
    end(0);
    for (const f of fxs) f.dispose?.(); fxs = [];
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; if (p.tag != null && p.L) { p.L._n--; parts.splice(i, 1); } } // the film's particles (the stage dust stays)
    gpuFx?.clear(); centerEl.classList.remove('glitch');
    mode = null; cur = null; gap = 2.6; history = []; hpos = -1; bag = []; filmBag = []; allShown = false; paused = false; pendingIndex = null;
    cfg.caption = caption0; capEl.classList.remove('show'); setProps(null);
    reel = null; tagShown = false; tagEl.classList.remove('reel'); applyFont({});
    body.classList.remove('mode-schedule', 'mode-idle', 'mode-party', 'mode-settings', 'clean', 'home', 'bright');
    tintT.splice(0, 3, 104, 65, 75); picker.mark(-1);
  }
  export { toggleFull };

  /* ---------- go ---------- */
  if (!cfg.letterbox) body.classList.add('nobars');
  if (cfg.debug) { dbg.hidden = false; window.__engine = { parts, disintegrate, burst, get fx() { return fxs; }, play(id) { const i = SCENES.findIndex(x => x.id === id); if (i < 0) return false; end(0); pendingIndex = i; return true; } }; } // play(id): jump straight to a film (testing)
  resize(); showUI(); keepAwake();

