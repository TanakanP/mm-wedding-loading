/* ------------------------------------------------------------------
   engine.js — particle engine, scene scheduler, screen effects.
   Keys:  F / click  full screen      → / N  next film     ← / P  previous
          Space  hold current film     C  caption on/off    L  letterbox on/off
   URL:   ?movie=<id or number>  ?dur=25  ?min=20&max=30  ?caption=0
          ?letterbox=0  ?debug
------------------------------------------------------------------- */
(function () {
  'use strict';
  const SHAPES = window.SHAPES, SCENES = window.SCENES, U = window.ShapeUtil;
  const qs = new URLSearchParams(location.search);
  const cfg = {
    durMin: +(qs.get('min') || 20), durMax: +(qs.get('max') || 30),
    caption: qs.get('caption') !== '0', letterbox: qs.get('letterbox') !== '0',
    start: qs.get('movie'), debug: qs.has('debug'),
    scale: +(qs.get('scale') || 1.35), // overall prop size
    density: +(qs.get('density') || 1.6), // overall particle count
  };
  if (qs.get('dur')) cfg.durMin = cfg.durMax = +qs.get('dur');

  const TAU = Math.PI * 2;
  const R = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  const sign = () => (Math.random() < 0.5 ? -1 : 1);

  /* ---------- DOM ---------- */
  const $ = s => document.querySelector(s);
  const cv = $('#stage'), ctx = cv.getContext('2d');
  const body = document.body, centerEl = $('.center'), leakEl = $('.leak');
  const capEl = $('.caption'), capTitle = $('.caption .title'), capMeta = $('.caption .meta');
  const topBar = $('.bar.top'), dbg = $('.debug');

  let W = 0, H = 0, DPR = 1, K = 1, BAR = 0, RS = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    K = Math.min(W / 1920, H / 1080);
    BAR = cfg.letterbox ? topBar.offsetHeight : 0; // offsetHeight ignores the slide-in transform
    RS = clamp((W * H) / (K * K * 1920 * 1080), 0.6, 2);
  }
  window.addEventListener('resize', resize);

  /* ---------- sprite cache ---------- */
  const cache = new Map();
  function sprite(spec, px) {
    px = clamp(Math.ceil(px / 16) * 16, 32, 320);
    const key = JSON.stringify(spec) + '@' + px;
    let c = cache.get(key);
    if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d'), k = px / 128;
    g.translate(px / 2, px / 2); g.scale(k, k);
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (spec.glow) { g.shadowColor = spec.glow; g.shadowBlur = 16 * k; }
    const fn = SHAPES[spec.s];
    if (fn) fn(g, spec); else console.warn('missing shape', spec.s);
    cache.set(key, c);
    return c;
  }

  /* ---------- particles ---------- */
  const parts = [];
  const MAX = 450;

  function logoZone() { // ellipse the floaters avoid so the logo stays clean
    const m = Math.min(W, H - 2 * BAR);
    return { x: W / 2, y: H / 2, rx: m * 0.36, ry: m * 0.42 };
  }
  function place(p, L) {
    const top = BAR, ch = H - 2 * BAR, z = logoZone();
    for (let i = 0; i < 12; i++) {
      p.x = R(0.04, 0.96) * W; p.y = top + R(0.06, 0.94) * ch;
      if (L.avoid === false) return;
      const dx = (p.x - z.x) / z.rx, dy = (p.y - z.y) / z.ry;
      if (dx * dx + dy * dy > 1) return;
    }
  }

  function spawn(L, tag, over) {
    if (parts.length >= MAX) return null;
    const spec = Object.assign({}, pick(L.shapes));
    if (L.glow && !spec.glow) spec.glow = L.glow;
    const size = R(L.size[0], L.size[1]) * K * (L === DUST ? 1 : cfg.scale);
    const p = {
      spec, size, sp: sprite(spec, size * 1.28 * DPR), tag, b: L.b, age: 0,
      life: L.life ? R(L.life[0], L.life[1]) : 0,
      a: L.alpha ? R(L.alpha[0], L.alpha[1]) : 0.92,
      x: 0, y: 0, vx: 0, vy: 0,
      rot: L.rot ? R(L.rot[0], L.rot[1]) : R(0, TAU),
      vr: L.spin ? R(L.spin[0], L.spin[1]) * sign() : 0,
      ph: R(0, TAU), f: R(0.5, 1.3), amp: R(0.5, 1) * (L.sway ?? 30) * K,
      flut: L.flutter ? R(1.6, 3.6) : 0, flip: 1, sx: 1, sy: 1, dying: 0,
      fadeIn: L.fadeIn ?? 0.9, fadeOut: L.fadeOut ?? 1.3,
      trail: 0, tc: L.trailColor || '255,240,210',
    };
    const sp = R(L.speed[0], L.speed[1]) * K;
    const top = BAR, bot = H - BAR, ch = bot - top;
    switch (p.b) {
      case 'fall': p.x = R(-0.05, 1.05) * W; p.y = top - size; p.vy = sp; break;
      case 'rise': p.x = R(-0.05, 1.05) * W; p.y = bot + size; p.vy = -sp; break;
      case 'drift': {
        const d = L.dir || sign(), yr = L.yRange || [0.08, 0.92];
        p.x = d > 0 ? -size : W + size; p.y = top + R(yr[0], yr[1]) * ch; p.vx = d * sp;
        if (L.faceRight && d < 0) p.flip = -1;
        break;
      }
      case 'float': case 'stamp': {
        place(p, L); const a = R(0, TAU); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
        if (!p.life) p.life = R(6, 10);
        break;
      }
      case 'dust': p.x = R(-0.1, 0.9) * W; p.y = top + R(0.05, 1) * ch; p.vx = sp; p.vy = -sp * R(0.15, 0.5); if (!p.life) p.life = R(3, 5); p.fadeIn = 0.6; break;
      case 'orbit':
        p.ang = R(0, TAU); p.rx = R(0.2, 0.46) * W; p.ry = R(0.22, 0.42) * ch;
        p.w = (sp / p.rx) * sign(); if (!p.life) p.life = R(8, 14);
        break;
      case 'bounce':
        p.x = R(0.06, 0.94) * W; p.y = top - size; p.vx = R(0.3, 1) * sp * sign(); p.vy = R(0, 60) * K;
        p.g = 900 * K; if (!p.life) p.life = R(6, 9); p.vr = p.vx / (size * 0.5); p.fadeOut = 1;
        break;
      case 'shoot': {
        p.x = R(0.15, 1.15) * W; p.y = top + R(-0.15, 0.35) * ch;
        const a = Math.PI * 0.78 + R(-0.12, 0.12);
        p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.trail = L.trail || 0.18; p.vr = R(2, 4);
        break;
      }
      case 'warp': {
        const a = R(0, TAU), r0 = R(0.02, 0.2) * Math.min(W, H);
        p.x = W / 2 + Math.cos(a) * r0; p.y = H / 2 + Math.sin(a) * r0;
        p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.trail = L.trail || 0;
        break;
      }
      case 'hop': {
        const d = L.dir || sign();
        p.x = d > 0 ? -size : W + size; p.base = bot - size * 0.55 - R(0.02, 0.16) * ch; p.vx = d * sp;
        p.hp = R(0.55, 0.85); p.hh = R(0.07, 0.14) * ch; p.rot = 0; p.vr = 0;
        if (L.faceRight && d < 0) p.flip = -1;
        break;
      }
      case 'ember': break;
    }
    if (over) Object.assign(p, over);
    parts.push(p);
    return p;
  }

  function step(p, dt) {
    p.age += dt;
    if (p.dying) { p.dying += dt; if (p.dying > 1.6) return false; }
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
        p.x += p.vx * dt + Math.cos(p.age * p.f + p.ph) * p.amp * 0.25 * dt; p.y += p.vy * dt;
        if (p.age > p.life) return false;
        break;
      case 'stamp': if (p.age > p.life) return false; break;
      case 'dust':
        p.x += p.vx * dt + Math.sin(p.age * 3 + p.ph) * 18 * K * dt; p.y += p.vy * dt;
        if (p.age > p.life) return false;
        break;
      case 'orbit': {
        p.ang += p.w * dt; p.x = W / 2 + Math.cos(p.ang) * p.rx; p.y = H / 2 + Math.sin(p.ang) * p.ry;
        const z = (Math.sin(p.ang) + 1) / 2; p.sx = p.sy = 0.65 + 0.55 * z;
        if (p.age > p.life) return false;
        break;
      }
      case 'bounce': {
        p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const floor = H - BAR - p.size * 0.5;
        if (p.y > floor) {
          p.y = floor; p.vy = -Math.abs(p.vy) * 0.62;
          if (Math.abs(p.vy) < 70 * K) p.vy = 0;
          p.vx *= 0.88; p.vr = p.vx / (p.size * 0.5);
        }
        if (p.age > p.life || p.x < -p.size * 2 || p.x > W + p.size * 2) return false;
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
        if (p.age > p.life) return false;
        break;
    }
    p.rot += p.vr * dt;
    return true;
  }

  function drawPart(p) {
    let a = p.a;
    if (p.life) a *= smooth(0, p.fadeIn, p.age) * smooth(0, p.fadeOut, p.life - p.age);
    else a *= smooth(0, p.pre ? 2.5 : 0.4, p.age);
    if (p.dying) a *= Math.max(0, 1 - p.dying / 1.6);
    if (a <= 0.005) return;
    if (p.trail) {
      const tx = p.x - p.vx * p.trail, ty = p.y - p.vy * p.trail;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      const g = ctx.createLinearGradient(p.x, p.y, tx, ty);
      g.addColorStop(0, `rgba(${p.tc},${0.7 * a})`); g.addColorStop(1, `rgba(${p.tc},0)`);
      ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = Math.max(1, p.size * 0.22 * p.sx);
      ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(tx, ty); ctx.stroke();
    }
    let sx = p.sx * p.flip;
    if (p.flut) { const f = Math.cos(p.age * p.flut + p.ph); sx *= Math.abs(f) < 0.08 ? 0.08 * Math.sign(f || 1) : f; }
    const cs = Math.cos(p.rot), sn = Math.sin(p.rot), sy = p.sy;
    ctx.globalAlpha = a;
    ctx.setTransform(DPR * cs * sx, DPR * sn * sx, -DPR * sn * sy, DPR * cs * sy, DPR * p.x, DPR * p.y);
    const d = p.size * 1.28;
    ctx.drawImage(p.sp, -d / 2, -d / 2, d, d);
  }

  /* ---------- screen effects ---------- */
  const FX = {
    rain(sc, o) {
      const drops = [], col = o.c || '200,220,255';
      const n = () => Math.round(260 * RS);
      const mk = (y) => ({ x: R(-0.1, 1.1) * W, y: y ?? R(-H, 0), l: R(14, 34) * K, v: R(900, 1400) * K, a: R(0.15, 0.45) });
      return {
        update(dt) {
          while (!this.ending && drops.length < n()) drops.push(mk(R(-H * 0.3, H)));
          for (let i = drops.length - 1; i >= 0; i--) {
            const d = drops[i]; d.y += d.v * dt; d.x -= d.v * 0.12 * dt;
            if (d.y > H) { if (this.ending) drops.splice(i, 1); else Object.assign(d, mk(R(-80, 0))); }
          }
        },
        draw() {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.lineWidth = Math.max(1, 1.3 * K); ctx.lineCap = 'round';
          for (const d of drops) {
            ctx.globalAlpha = d.a * this.fa; ctx.strokeStyle = `rgb(${col})`;
            ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.12, d.y - d.l); ctx.stroke();
          }
        },
      };
    },

    lightning(sc, o) {
      const col = o.c || '#bfe6ff', every = o.every || [3, 6];
      let t = R(1, 2.5), bolt = null, flash = 0;
      function gen() {
        const x0 = R(0.1, 0.9) * W, y0 = BAR, x1 = x0 + R(-0.25, 0.25) * W, y1 = BAR + R(0.45, 0.85) * (H - 2 * BAR);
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
          const s = pts[(R(0.2, 0.6) * pts.length) | 0]; let [x, y] = s; const br = [[x, y]];
          const dir = sign();
          for (let i = 0; i < 10; i++) { x += dir * R(4, 18) * K; y += R(8, 22) * K; br.push([x, y]); }
          branches.push(br);
        }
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

    fireTrails(sc) {
      let t = 1.2, heads = [];
      const L = { b: 'ember', shapes: [{ s: 'flame', c: '#ff6a1a', c2: '#ffd36b', glow: '#ff5a00' }], size: [16, 30], speed: [0, 0] };
      return {
        update(dt) {
          if (!this.ending) { t -= dt; if (t <= 0) {
            const y = BAR + R(0.82, 0.9) * (H - 2 * BAR), d = sign();
            heads = [0, 1].map(i => ({ x: d > 0 ? -60 : W + 60, y: y + i * 34 * K, v: d * W / 1.1 }));
            t = R(4.5, 7);
          } }
          for (const h of heads) {
            h.x += h.v * dt;
            if (h.x > -80 && h.x < W + 80) for (let i = 0; i < 3; i++) spawn(L, cur && cur.tag, { b: 'ember', x: h.x - h.v * dt * Math.random(), y: h.y + R(-4, 4) * K, vx: 0, vy: -R(10, 40) * K, life: R(0.9, 1.8), rot: R(-0.2, 0.2), vr: 0, fadeIn: 0.05, fadeOut: 0.8, a: 0.95 });
          }
          heads = heads.filter(h => h.x > -100 && h.x < W + 100);
        },
        draw() {},
      };
    },

    glitch() {
      let t = R(3, 5), g = 0;
      return {
        update(dt) {
          if (g > 0) { g -= dt; if (g <= 0) centerEl.classList.remove('glitch'); }
          if (this.ending) return;
          t -= dt; if (t <= 0) { g = 0.55; t = R(5, 8); centerEl.classList.add('glitch'); }
        },
        draw() {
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
            cuts.push({ x: R(0.2, 0.8) * W, y: BAR + R(0.2, 0.8) * (H - 2 * BAR), a, len, age: 0 });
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
      const webL = { b: 'stamp', shapes: [{ s: 'web' }], size: [60, 110], speed: [0, 0], life: [3.5, 5], alpha: [0.55, 0.8], avoid: true, spin: [0, 0] };
      return {
        update(dt) {
          for (const z of zips) {
            z.age += dt;
            if (!z.done && z.age > 0.28) { z.done = true; spawn(webL, cur && cur.tag, { x: z.tx, y: z.ty, fadeIn: 0.15 }); }
          }
          while (zips.length && zips[0].age > 1.8) zips.shift();
          if (this.ending) return;
          t -= dt; if (t <= 0) {
            const z = logoZone(); let tx, ty;
            for (let i = 0; i < 10; i++) { tx = R(0.08, 0.92) * W; ty = BAR + R(0.1, 0.9) * (H - 2 * BAR); const dx = (tx - z.x) / z.rx, dy = (ty - z.y) / z.ry; if (dx * dx + dy * dy > 1) break; }
            const side = (Math.random() * 3) | 0;
            const ox = side === 0 ? -20 : side === 1 ? W + 20 : R(0, W), oy = side === 2 ? BAR - 10 : BAR + R(0, 0.5) * (H - 2 * BAR);
            zips.push({ ox, oy, tx, ty, age: 0 }); t = R(1.2, 2.4);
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
      const L = { b: 'stamp', shapes: [{ s: 'paw', c: o.c || '#ffffff' }], size: [22, 26], speed: [0, 0], life: [4, 4], alpha: [0.5, 0.5], spin: [0, 0] };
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
            spawn(L, cur && cur.tag, { x: w.x + nx * side * 13 * K, y: w.y + ny * side * 13 * K, rot: w.h + Math.PI / 2, fadeIn: 0.1, fadeOut: 2 });
          }
          if (w.x < -60 || w.x > W + 60 || w.y < BAR - 60 || w.y > H - BAR + 60) { w = null; t = R(0.5, 1.5); }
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
            t = R(0.25, 0.8);
            const zz = logoZone(); let x, y;
            for (let i = 0; i < 10; i++) { x = R(0.05, 0.95) * W; y = BAR + R(0.08, 0.92) * (H - 2 * BAR); const dx = (x - zz.x) / zz.rx, dy = (y - zz.y) / zz.ry; if (dx * dx + dy * dy > 1) break; }
            const pts = [[x, y]], a = R(0, TAU);
            for (let i = 0; i < 6; i++) { x += Math.cos(a) * R(8, 16) * K + R(-10, 10) * K; y += Math.sin(a) * R(8, 16) * K + R(-10, 10) * K; pts.push([x, y]); }
            zs.push({ pts, age: 0 });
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

    papelBanner() {
      const cols = ['#ff3d7f', '#ffb000', '#2ec4b6', '#8f5cff', '#ff6b1a', '#46c34a'];
      let time = 0;
      return {
        update(dt) { time += dt; },
        draw() {
          const n = Math.max(8, Math.round(W / (95 * K))), sag = 46 * K, y0 = BAR + 8 * K, size = 66 * K;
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

  function makeFx(entry, sc) {
    const [name, opts] = Array.isArray(entry) ? entry : [entry, {}];
    const f = FX[name](sc, opts || {});
    f.fa = 0; f.ending = false; f.name = name;
    return f;
  }

  /* ---------- ambient gold dust (always on) ---------- */
  const DUST = { b: 'float', shapes: [{ s: 'orb', c: '#e8c98a' }, { s: 'orb', c: '#f6e2b8' }], rate: 3, size: [3, 8], speed: [4, 14], alpha: [0.15, 0.45], life: [6, 12], avoid: false };
  let dustAcc = 0;

  /* ---------- scheduler ---------- */
  let cur = null, gap = 2.6, bag = [], history = [], hpos = -1, paused = false, captionOn = false;
  let fxs = [];
  const tint = [104, 65, 75], tintT = [104, 65, 75];

  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function nextIndex() {
    if (hpos < history.length - 1) return history[++hpos];
    if (!bag.length) { bag = shuffle(SCENES.map((_, i) => i)); if (history.length && bag[bag.length - 1] === history[history.length - 1]) bag.unshift(bag.pop()); }
    const i = bag.pop(); history.push(i); hpos = history.length - 1; return i;
  }

  function begin(i) {
    const sc = SCENES[i];
    cur = { i, sc, t: 0, dur: R(cfg.durMin, cfg.durMax), acc: sc.layers.map(() => 0), tag: {}, capShown: false };
    cur.fx = (sc.fx || []).map(e => makeFx(e, sc));
    fxs.push(...cur.fx);
    // some drifting layers (clouds, ships) start already spread across the screen
    sc.layers.forEach(L => { for (let k = 0; k < (L.prefill || 0); k++) { const p = spawn(L, cur.tag); if (p) { p.x = R(0.05, 0.95) * W; p.pre = true; p.age = -R(0, 1.5); } } });
    tintT.splice(0, 3, ...U.hexToRgb(sc.tint));
    capTitle.textContent = sc.title;
    capMeta.textContent = `Reel ${String(i + 1).padStart(2, '0')} / ${SCENES.length}  ·  ${sc.year}`;
    leak();
  }
  function end(nextGap = 1.4) {
    if (!cur) return;
    for (const p of parts) if (p.tag === cur.tag && !p.dying) p.dying = 1e-4;
    for (const f of cur.fx) f.ending = true;
    centerEl.classList.remove('glitch');
    capEl.classList.remove('show');
    cur = null; gap = nextGap;
  }
  function jump(dir) {
    end(0.5); gap = Math.min(gap, 0.5);
    if (dir < 0 && history.length) { hpos = Math.max(0, hpos - 1); pendingIndex = history[hpos]; }
  }
  let pendingIndex = null;

  function leak() {
    leakEl.classList.remove('go'); void leakEl.offsetWidth;
    leakEl.style.setProperty('--dir', sign()); leakEl.classList.add('go');
  }

  /* ---------- main loop ---------- */
  let last = performance.now(), fpsT = 0, fpsN = 0, fps = 0;
  function frame(now) {
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.1) dt = 0.1; // tab was hidden / hiccup

    // scheduling
    if (cur) {
      if (!paused) cur.t += dt;
      const emit = smooth(0, 2.5, cur.t) * (cur.t < cur.dur - 3.5 ? 1 : 0);
      cur.sc.layers.forEach((L, li) => {
        cur.acc[li] += L.rate * RS * cfg.density * emit * dt;
        while (cur.acc[li] >= 1) { cur.acc[li]--; spawn(L, cur.tag); }
      });
      if (cfg.caption && !cur.capShown && cur.t > 1.2) { cur.capShown = true; capEl.classList.add('show'); }
      if (cur.capShown && cur.t > cur.dur - 3) capEl.classList.remove('show');
      if (cur.t >= cur.dur) end();
    } else {
      gap -= dt;
      if (gap <= 0) {
        let i;
        if (pendingIndex != null) { i = pendingIndex; pendingIndex = null; }
        else if (cfg.start != null && !history.length) {
          const s = cfg.start; i = /^\d+$/.test(s) ? clamp(+s - 1, 0, SCENES.length - 1) : Math.max(0, SCENES.findIndex(x => x.id === s));
          history.push(i); hpos = 0;
        } else i = nextIndex();
        begin(i);
      }
    }
    dustAcc += DUST.rate * RS * dt;
    while (dustAcc >= 1) { dustAcc--; spawn(DUST, null); }

    for (const f of fxs) { f.fa = clamp(f.fa + (f.ending ? -dt / 1.5 : dt / 1.5), 0, 1); f.update(dt); }
    fxs = fxs.filter(f => !(f.ending && f.fa <= 0));
    for (let i = parts.length - 1; i >= 0; i--) if (!step(parts[i], dt)) parts.splice(i, 1);
    for (let k = 0; k < 3; k++) tint[k] += (tintT[k] - tint[k]) * Math.min(1, dt * 0.7);

    // draw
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

    for (const f of fxs) if (f.name === 'nebula' || f.name === 'sea' || f.name === 'pulse') f.draw();
    for (const p of parts) drawPart(p);
    ctx.globalAlpha = 1;
    for (const f of fxs) if (!(f.name === 'nebula' || f.name === 'sea' || f.name === 'pulse')) f.draw();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    if (cfg.debug) {
      fpsN++; fpsT += dt; if (fpsT > 0.5) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
      dbg.textContent = `${fps} fps · ${parts.length} particles · ${cur ? cur.sc.id + ' ' + cur.t.toFixed(1) + '/' + cur.dur.toFixed(1) + 's' : 'gap'}${paused ? ' · HOLD' : ''}`;
    }
    requestAnimationFrame(frame);
  }

  /* ---------- film grain texture ---------- */
  (function grain() {
    const c = document.createElement('canvas'); c.width = c.height = 220;
    const g = c.getContext('2d'), img = g.createImageData(220, 220);
    for (let i = 0; i < img.data.length; i += 4) { const v = (Math.random() * 255) | 0; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
    document.documentElement.style.setProperty('--noise', `url(${c.toDataURL()})`);
  })();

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
  window.addEventListener('click', toggleFull);
  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (k === 'f') toggleFull();
    else if (k === 'arrowright' || k === 'n') jump(1);
    else if (k === 'arrowleft' || k === 'p') jump(-1);
    else if (k === ' ') { paused = !paused; e.preventDefault(); }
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

  /* ---------- go ---------- */
  if (!cfg.letterbox) body.classList.add('nobars');
  if (cfg.debug) dbg.hidden = false;
  resize(); showUI(); keepAwake();
  requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
})();
