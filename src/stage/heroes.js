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
  const sideOf = o => o.side || (Math.random() < 0.5 ? -1 : 1);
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

  /* =================================================================
     1  Notting Hill — the blue door swings open, warm light spills out
     ================================================================= */
  def('door', (A, o) => {
    const s = sideOf(o); let t = 0;
    const motes = Array.from({ length: 24 }, () => ({ u: Math.random(), v: Math.random(), sp: R(0.012, 0.04), ph: R(0, TAU), r: R(1.2, 2.8) }));
    return {
      update(dt) { t += dt; for (const m of motes) { m.u = (m.u + m.sp * dt) % 1; m.ph += dt * 0.7; } },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        const h = g.ch * 0.6, w = h * 0.44, x = sideX(g, s, 0.3), yb = g.bot - g.ch * 0.07, x0 = x - w / 2, y0 = yb - h, fr = w / 2;
        const open = sm(1.2, 6.5, t), dir = -s, L = g.W * 0.62;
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
          gr = lin(c, 0, yb, 0, g.bot, [`rgba(255,200,130,${0.25 * open * f})`, 'rgba(255,200,130,0)']);
          c.fillStyle = gr; c.beginPath(); c.moveTo(x0, yb); c.lineTo(x0 + w, yb); c.lineTo(x + w * 1.4 * (dir > 0 ? 1.6 : 0.6), g.bot); c.lineTo(x - w * 1.4 * (dir > 0 ? 0.6 : 1.6), g.bot); c.closePath(); c.fill();
          for (const m of motes) {
            const px = x + dir * m.u * L * 0.75, py = y0 + h * (0.1 + 0.85 * m.v) + Math.sin(m.ph) * 10 * K;
            glow(c, px, py, m.r * 3 * K, '#ffe2b0', 0.55 * open * f * Math.sin(Math.PI * m.u));
          }
          c.globalCompositeOperation = 'source-over';
        }
        c.globalAlpha = f;
        // stucco surround, pilasters, cornice
        c.fillStyle = lin(c, x0 - w * 0.22, 0, x0 + w * 1.22, 0, ['#a59b8a', '#efe8db', '#d6cdbc', '#f3eee3', '#a39886']);
        c.fillRect(x0 - w * 0.22, y0 - fr - w * 0.2, w * 1.44, h + fr + w * 0.2);
        c.fillStyle = '#e9e2d4'; c.fillRect(x0 - w * 0.3, y0 - fr - w * 0.3, w * 1.6, w * 0.11);
        c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(x0 - w * 0.3, y0 - fr - w * 0.19, w * 1.6, w * 0.03);
        c.fillStyle = '#d8d0c0'; c.fillRect(x0 - w * 0.12, yb, w * 1.24, h * 0.035);
        // the opening: dark hall, lit when the door opens
        c.beginPath(); c.moveTo(x0, yb); c.lineTo(x0, y0); c.arc(x, y0, fr, Math.PI, 0); c.lineTo(x0 + w, yb); c.closePath();
        c.fillStyle = '#140b06'; c.fill();
        c.save(); c.clip();
        c.fillStyle = rad(c, x, y0 + h * 0.45, 0, h * 0.75, [`rgba(255,241,207,${open})`, `rgba(255,183,102,${0.75 * open})`, 'rgba(120,60,20,0)']);
        c.fillRect(x0, y0 - fr, w, h + fr);
        c.restore();
        // fanlight
        c.fillStyle = `rgba(255,214,140,${0.2 + 0.65 * open})`; c.beginPath(); c.moveTo(x0 + w * 0.04, y0); c.arc(x, y0, fr * 0.92, Math.PI, 0); c.closePath(); c.fill();
        c.strokeStyle = '#efe7da'; c.lineWidth = 2.4 * K; c.beginPath();
        for (let i = 1; i < 6; i++) { const a = Math.PI + (i * Math.PI) / 6; c.moveTo(x, y0); c.lineTo(x + Math.cos(a) * fr * 0.92, y0 + Math.sin(a) * fr * 0.92); }
        c.moveTo(x + fr * 0.35, y0); c.arc(x, y0, fr * 0.35, 0, Math.PI, true); c.stroke();
        c.fillStyle = '#efe7da'; c.fillRect(x0, y0 - 2 * K, w, 5 * K);
        // the door leaf, hinged on the outer side, swinging inward
        const ang = open * 1.2, cs = Math.cos(ang), sn = Math.sin(ang), hingeLeft = s < 0, hx = hingeLeft ? x0 : x0 + w, hd = hingeLeft ? 1 : -1;
        const P = (u, v) => [hx + hd * u * w * cs, y0 + h * (0.5 + (v - 0.5) * (1 - 0.12 * sn * u))];
        const quad = (u0, v0, u1, v1) => { const a = P(u0, v0), b = P(u1, v0), d = P(u1, v1), e = P(u0, v1); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.lineTo(e[0], e[1]); c.closePath(); };
        quad(0, 0, 1, 1);
        c.fillStyle = lin(c, hx, 0, hx + hd * w * cs + 0.001, 0, ['#2a64b0', '#1d4f91', '#173f75']); c.fill();
        c.fillStyle = `rgba(0,0,0,${0.4 * sn})`; c.fill();
        c.lineWidth = 2.4 * K;
        for (const [u0, v0, u1, v1] of [[0.13, 0.07, 0.45, 0.45], [0.55, 0.07, 0.87, 0.45], [0.13, 0.53, 0.45, 0.93], [0.55, 0.53, 0.87, 0.93]]) {
          quad(u0, v0, u1, v1); c.fillStyle = 'rgba(10,30,70,0.35)'; c.fill(); c.strokeStyle = 'rgba(120,170,235,0.55)'; c.stroke();
          quad(u0 + 0.03, v0 + 0.02, u1 - 0.03, v1 - 0.02); c.strokeStyle = 'rgba(5,20,50,0.5)'; c.stroke();
        }
        quad(0, 0, 1, 1); c.strokeStyle = 'rgba(8,24,55,0.8)'; c.stroke();
        const [kx, ky] = P(0.86, 0.52), [lx, ly] = P(0.5, 0.49);
        c.fillStyle = lin(c, lx - w * 0.12, 0, lx + w * 0.12, 0, ['#8a6a26', '#f4d77a', '#9a7428']); c.fillRect(lx - w * 0.12 * cs, ly - h * 0.012, w * 0.24 * cs, h * 0.024);
        c.fillStyle = rad(c, kx, ky, 0, w * 0.04, ['#fff2b8', '#d8b14a', '#7a5a16'], kx - w * 0.01, ky - w * 0.01); c.beginPath(); c.arc(kx, ky, w * 0.04 * Math.max(0.4, cs), 0, TAU); c.fill();
        c.globalAlpha = 1;
      },
    };
  });

  /* =================================================================
     2  Goblet of Fire — the Goblet's blue fire flares red and spits a name
     ================================================================= */
  function gobletPath(c, x, yb, u) {
    c.beginPath();
    c.moveTo(x - 0.24 * u, yb); c.lineTo(x + 0.24 * u, yb);
    c.bezierCurveTo(x + 0.22 * u, yb - 0.05 * u, x + 0.08 * u, yb - 0.06 * u, x + 0.06 * u, yb - 0.11 * u);
    c.lineTo(x + 0.05 * u, yb - 0.22 * u); c.quadraticCurveTo(x + 0.11 * u, yb - 0.26 * u, x + 0.05 * u, yb - 0.3 * u);
    c.lineTo(x + 0.06 * u, yb - 0.4 * u);
    c.bezierCurveTo(x + 0.3 * u, yb - 0.45 * u, x + 0.35 * u, yb - 0.75 * u, x + 0.32 * u, yb - u);
    c.lineTo(x - 0.32 * u, yb - u);
    c.bezierCurveTo(x - 0.35 * u, yb - 0.75 * u, x - 0.3 * u, yb - 0.45 * u, x - 0.06 * u, yb - 0.4 * u);
    c.lineTo(x - 0.05 * u, yb - 0.3 * u); c.quadraticCurveTo(x - 0.11 * u, yb - 0.26 * u, x - 0.05 * u, yb - 0.22 * u);
    c.lineTo(x - 0.06 * u, yb - 0.11 * u);
    c.bezierCurveTo(x - 0.08 * u, yb - 0.06 * u, x - 0.22 * u, yb - 0.05 * u, x - 0.24 * u, yb);
    c.closePath();
  }
  def('goblet', (A, o) => {
    const s = sideOf(o); let t = 0, acc = 0, flare = 0, nextFlare = R(3.5, 5);
    const blue = Fire(A, ['#ffffff', '#d4ecff', '#79b0ff', '#2f62ff', '#16248a'], { buoy: 620, turb: 110, grow: 0.7, alpha: 0.75, max: 700 });
    const red = Fire(A, ['#ffffff', '#ffe7a0', '#ff8a3a', '#ff3018', '#5a0808'], { buoy: 700, turb: 120, grow: 0.9, alpha: 0.85, max: 400 });
    const names = [];
    let img = null, flames = null, eAcc = 0;
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K, S = g.ch * 0.36, x = sideX(g, s, 0.3), rimY = g.bot - g.ch * 0.05 - S;
        if (A.gpu) { // volumetric blue fire, a red flame that takes over on each flare, and rising blue embers
          if (!flames) flames = [A.gpu.flame({ palette: 'blue', speed: 1.15, shape: 0.7 }), A.gpu.flame({ palette: 'red', speed: 1.35 })];
          const fr = clamp(flare / 0.6, 0, 1);
          flames[0].set({ x, y: rimY + 0.02 * S, w: 0.82 * S, h: 1.4 * S, alpha: this.fa * (1 - 0.5 * fr) });
          flames[1].set({ x, y: rimY + 0.02 * S, w: 0.95 * S, h: 1.85 * S, alpha: this.fa * fr });
          eAcc += dt * 18;
          while (eAcc >= 1 && !this.ending) { eAcc--; A.gpu.emit('spark', { x: x + R(-0.2, 0.2) * S, y: rimY - R(0.2, 0.9) * S, vx: R(-30, 30) * K, vy: -R(120, 240) * K, gy: -40 * K, drag: 0.4, turb: 30 * K, life: R(1.2, 2.4), size: R(2, 3.5) * K, color: '#7fb0ff', intensity: 3 }); }
        }
        acc += dt * (A.gpu ? (flare > 0 ? 20 : 45) : flare > 0 ? 120 : 230);
        while (acc >= 1) { acc--; const sp = (R(-1, 1) + R(-1, 1)) / 2; blue.add(x + sp * 0.27 * S, rimY, R(-25, 25) * K, -R(40, 150) * K, R(0.08, 0.14) * S, R(0.45, 1.1)); }
        if (flare > 0) {
          flare -= dt;
          for (let i = 0; i < 6; i++) red.add(x + R(-0.22, 0.22) * S, rimY, R(-60, 60) * K, -R(120, 320) * K, R(0.1, 0.18) * S, R(0.5, 1.1));
        } else if (!this.ending && (nextFlare -= dt) <= 0) {
          flare = 0.6; nextFlare = R(5.5, 8);
          names.push({ x, y: rimY, vx: -s * R(60, 160) * K, vy: -R(780, 900) * K, rot: R(-0.4, 0.4), vr: R(2, 5) * (Math.random() < 0.5 ? -1 : 1), age: 0 });
          A.burst(x, rimY, { c: ['#ff5a2a', '#ffb04a', '#ffffff'], n: [26, 36], g: 300, drag: 1.2, speed: [200, 520], dir: -Math.PI / 2, spread: 0.7, life: [0.6, 1.3] });
        }
        blue.update(dt); red.update(dt);
        for (const n of names) { n.age += dt; n.vy += 640 * K * dt; n.vx *= 1 - 0.3 * dt; n.x += n.vx * dt; n.y += n.vy * dt; n.rot += n.vr * dt; }
        while (names.length && names[0].age > 4) names.shift();
      },
      dispose() { flames?.forEach(fl => fl.remove()); flames = null; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, S = g.ch * 0.36, x = sideX(g, s, 0.3), yb = g.bot - g.ch * 0.05, rimY = yb - S;
        const fl = 0.85 + 0.15 * Math.sin(t * 17) * Math.sin(t * 7.3);
        c.globalCompositeOperation = 'lighter';
        glow(c, x, rimY - S * 0.3, g.ch * 0.75, '#2f62ff', 0.16 * fl * f);
        if (flare > 0) glow(c, x, rimY - S * 0.3, g.ch * 0.7, '#ff4a1a', 0.3 * (flare / 0.6) * f);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        // carved wooden goblet
        gobletPath(c, x, yb, S);
        c.fillStyle = lin(c, x - 0.35 * S, 0, x + 0.35 * S, 0, ['#2a1a0c', '#6b4220', '#c58a4c', '#8a5a2e', '#3a2412', '#1a1008']); c.fill();
        c.save(); c.clip();
        c.strokeStyle = 'rgba(25,12,4,0.55)'; c.lineWidth = 2 * K; c.beginPath();
        for (let i = -6; i <= 6; i++) { c.moveTo(x + i * 0.06 * S, rimY + 0.06 * S); c.lineTo(x + (i + 4) * 0.06 * S, rimY + 0.5 * S); c.moveTo(x + i * 0.06 * S, rimY + 0.06 * S); c.lineTo(x + (i - 4) * 0.06 * S, rimY + 0.5 * S); }
        c.stroke();
        c.fillStyle = lin(c, 0, rimY, 0, rimY + 0.55 * S, [`rgba(110,170,255,${0.5 * fl})`, 'rgba(110,170,255,0)']); c.fillRect(x - S, rimY, 2 * S, 0.6 * S);
        if (flare > 0) { c.fillStyle = lin(c, 0, rimY, 0, rimY + 0.6 * S, [`rgba(255,110,60,${0.6 * flare / 0.6})`, 'rgba(255,110,60,0)']); c.fillRect(x - S, rimY, 2 * S, 0.6 * S); }
        c.restore();
        for (let i = -2; i <= 2; i++) { const gx = x + i * 0.1 * S, gy = rimY + 0.2 * S + Math.abs(i) * 0.012 * S; c.fillStyle = rad(c, gx, gy, 0, 0.025 * S, ['#d8f0ff', '#3d7bff', '#10206a'], gx - 0.008 * S, gy - 0.008 * S); c.beginPath(); c.arc(gx, gy, 0.022 * S, 0, TAU); c.fill(); }
        c.beginPath(); c.ellipse(x, rimY, 0.32 * S, 0.05 * S, 0, 0, TAU); c.fillStyle = '#0c1440'; c.fill(); c.strokeStyle = '#8a5a2e'; c.lineWidth = 3 * K; c.stroke();
        c.globalAlpha = 1;
        blue.draw(c, f); red.draw(c, f);
        img = img || A.sprite({ s: 'parchment', glow: 'rgba(255,120,50,0.9)' }, 192);
        for (const n of names) {
          const a = f * (1 - sm(3, 4, n.age)), size = g.ch * 0.12;
          c.globalCompositeOperation = 'lighter'; glow(c, n.x, n.y, size * 0.8, '#ff7a2a', 0.35 * a); c.globalCompositeOperation = 'source-over';
          blit(c, img, n.x, n.y, size, n.rot, Math.cos(n.age * 6), a);
        }
      },
    };
  });

  /* =================================================================
     3  About Time — rain on the window, the wedding's lights beyond it
     ================================================================= */
  def('rainGlass', A => {
    let t = 0, dropImg = null; const drops = [], runs = [], lights = [];
    for (let i = 0; i < 14; i++) lights.push({ u: (i + 0.5) / 14, c: pick(['#ffcf8a', '#ffb070', '#ffe2b0', '#ff9a7a']), ph: R(0, TAU) });
    const blobs = Array.from({ length: 9 }, () => ({ u: R(0.02, 0.98), v: R(0.35, 1), r: R(0.05, 0.11), c: pick(['#ffb070', '#ffcf8a', '#ff8a6a']), ph: R(0, TAU), sp: R(-0.004, 0.004) }));
    const addDrop = (u, v, r) => drops.push({ u, v, r });
    for (let i = 0; i < 170; i++) addDrop(Math.random(), Math.random(), R(1.6, 6.5));
    const newRun = top => ({ u: Math.random(), v: top ? R(-0.1, 0) : R(0, 0.6), r: R(5, 9), vy: 0, pause: R(0, 1.5), trail: [] });
    for (let i = 0; i < 7; i++) runs.push(newRun(false));
    function makeDrop() {
      return offscreen(64, 64, (c) => {
        let gr = c.createRadialGradient(32, 40, 2, 32, 32, 31);
        gr.addColorStop(0, 'rgba(255,222,170,0.85)'); gr.addColorStop(0.5, 'rgba(255,175,120,0.32)'); gr.addColorStop(0.85, 'rgba(15,8,10,0.45)'); gr.addColorStop(1, 'rgba(15,8,10,0)');
        c.fillStyle = gr; c.beginPath(); c.ellipse(32, 32, 29, 31, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.ellipse(23, 20, 6, 5, -0.5, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(40, 48, 8, 3, 0.3, 0, TAU); c.fill();
      });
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
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
        // wet streaks left by running drops
        c.lineCap = 'round';
        for (const r of runs) {
          if (r.trail.length < 2) continue;
          c.strokeStyle = `rgba(200,210,230,${0.07 * f})`; c.lineWidth = r.r * 1.1 * K;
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
        c.globalAlpha = 1;
      },
    };
  });

  /* =================================================================
     4  Beauty and the Beast — the enchanted rose under its glass, losing a petal
     ================================================================= */
  function rosePetal(c, x, y, rx, ry, rot, c1, c2) {
    c.save(); c.translate(x, y); c.rotate(rot);
    c.fillStyle = rad(c, 0, 0, 0, Math.max(rx, ry) * 1.1, [c1, c2], 0, -ry * 0.4);
    c.beginPath(); c.moveTo(0, ry); c.bezierCurveTo(rx * 1.15, ry * 0.6, rx * 1.1, -ry * 0.95, 0, -ry); c.bezierCurveTo(-rx * 1.1, -ry * 0.95, -rx * 1.15, ry * 0.6, 0, ry); c.fill();
    c.restore();
  }
  function drawBloom(c, x, y, r) {
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.4; rosePetal(c, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.3, r * 0.52, r * 0.48, a + Math.PI / 2, '#e2304b', '#5a0816'); }
    rosePetal(c, x, y + r * 0.06, r * 0.62, r * 0.56, 0, '#ff5a72', '#7a0c22');
    for (let i = 0; i < 4; i++) { const a = i * 1.7; rosePetal(c, x + Math.cos(a) * r * 0.14, y - r * 0.14 + Math.sin(a) * r * 0.07, r * 0.3, r * 0.26, a, '#ff7088', '#8a1026'); }
    c.strokeStyle = 'rgba(60,0,12,0.65)'; c.lineWidth = r * 0.045;
    c.beginPath(); c.arc(x, y - r * 0.12, r * 0.2, 0.3, 4.2); c.stroke(); c.beginPath(); c.arc(x + r * 0.03, y - r * 0.14, r * 0.09, 2, 6); c.stroke();
  }
  function petalShape(c, x, y, r, rot, a) {
    c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha = a;
    c.fillStyle = rad(c, 0, 0, 0, r, ['#ff5a72', '#8a0c24'], -r * 0.2, -r * 0.3);
    c.beginPath(); c.moveTo(0, r); c.bezierCurveTo(r * 0.9, r * 0.4, r * 0.7, -r, 0, -r * 0.8); c.bezierCurveTo(-r * 0.7, -r, -r * 0.9, r * 0.4, 0, r); c.fill();
    c.restore();
  }
  def('rose', (A, o) => {
    const s = sideOf(o); let t = 0, next = R(2.5, 4); const fallen = [], falling = [];
    const motes = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * TAU, r: R(0.25, 0.42), sp: R(0.3, 0.6), y: R(-0.2, 0.25), ph: R(0, TAU) }));
    return {
      update(dt) {
        t += dt;
        if (!this.ending && (next -= dt) <= 0 && fallen.length < 7) { next = R(3.5, 5.5); falling.push({ u: R(-0.08, 0.08), v: 0, rot: R(0, TAU), vr: R(-2, 2), age: 0, rest: R(-0.28, 0.28) }); }
        for (let i = falling.length - 1; i >= 0; i--) {
          const p = falling[i]; p.age += dt; p.v += dt * 0.11; p.u += Math.sin(p.age * 2.4) * dt * 0.06; p.rot += p.vr * dt;
          if (p.v >= 0.5) { fallen.push({ u: p.rest, rot: p.rot }); falling.splice(i, 1); }
        }
        for (const m of motes) m.a += m.sp * dt;
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        const hj = g.ch * 0.66, wj = hj * 0.5, x = sideX(g, s, 0.3), yb = g.bot - g.ch * 0.05, bloomY = yb - hj * 0.56, br = wj * 0.27;
        const pulse = 0.8 + 0.2 * Math.sin(t * 1.6);
        c.globalCompositeOperation = 'lighter';
        glow(c, x, bloomY, hj * 0.75, '#ff3a6a', 0.22 * pulse * f);
        glow(c, x, bloomY, br * 2.2, '#ffb0c0', 0.25 * pulse * f);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        // plinth
        c.fillStyle = lin(c, 0, yb - hj * 0.06, 0, yb, ['#7a4a22', '#4a2a10', '#2a1606']); c.fillRect(x - wj * 0.62, yb - hj * 0.06, wj * 1.24, hj * 0.06);
        c.beginPath(); c.ellipse(x, yb - hj * 0.06, wj * 0.62, hj * 0.025, 0, 0, TAU); c.fillStyle = lin(c, x - wj * 0.6, 0, x + wj * 0.6, 0, ['#5a3416', '#b07a42', '#6a3e18']); c.fill();
        c.fillStyle = '#c9a24a'; c.fillRect(x - wj * 0.56, yb - hj * 0.035, wj * 1.12, hj * 0.008);
        // stem and leaves
        const sy = yb - hj * 0.07;
        c.strokeStyle = lin(c, x - 5, 0, x + 5, 0, ['#1f5a28', '#3f8a3a', '#1a4a20']); c.lineWidth = wj * 0.035;
        c.beginPath(); c.moveTo(x, sy); c.bezierCurveTo(x - wj * 0.06, sy - hj * 0.15, x + wj * 0.07, sy - hj * 0.3, x, bloomY + br * 0.6); c.stroke();
        for (const [lx, ly, a] of [[-1, 0.18, -0.8], [1, 0.3, 0.9]]) {
          c.save(); c.translate(x + lx * wj * 0.02, sy - hj * ly); c.rotate(a); c.fillStyle = lin(c, 0, -wj * 0.15, 0, wj * 0.15, ['#4f9a3a', '#2a6a28']);
          c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(lx * wj * 0.16, -wj * 0.08, lx * wj * 0.28, 0); c.quadraticCurveTo(lx * wj * 0.16, wj * 0.07, 0, 0); c.fill(); c.restore();
        }
        drawBloom(c, x, bloomY, br);
        for (const p of fallen) petalShape(c, x + p.u * wj, yb - hj * 0.07, br * 0.22, p.rot, f);
        for (const p of falling) petalShape(c, x + p.u * wj, bloomY + br * 0.3 + p.v * (yb - hj * 0.07 - bloomY - br * 0.3) / 0.5, br * 0.22, p.rot, f);
        // the bell jar
        const jt = yb - hj * 0.98, jb = yb - hj * 0.065, jw = wj * 0.5;
        c.beginPath(); c.moveTo(x - jw, jb); c.lineTo(x - jw, jt + jw); c.bezierCurveTo(x - jw, jt - jw * 0.15, x + jw, jt - jw * 0.15, x + jw, jt + jw); c.lineTo(x + jw, jb);
        c.fillStyle = lin(c, x - jw, 0, x + jw, 0, ['rgba(210,235,255,0.22)', 'rgba(210,235,255,0.05)', 'rgba(210,235,255,0.02)', 'rgba(210,235,255,0.06)', 'rgba(210,235,255,0.2)']); c.fill();
        c.strokeStyle = 'rgba(225,240,255,0.45)'; c.lineWidth = 1.6 * K; c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = jw * 0.05;
        c.beginPath(); c.moveTo(x - jw * 0.72, jb - hj * 0.1); c.lineTo(x - jw * 0.72, jt + jw * 0.9); c.quadraticCurveTo(x - jw * 0.7, jt + jw * 0.3, x - jw * 0.35, jt + jw * 0.12); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = jw * 0.03; c.beginPath(); c.moveTo(x + jw * 0.78, jb - hj * 0.2); c.lineTo(x + jw * 0.78, jt + jw); c.stroke();
        c.beginPath(); c.ellipse(x, jt + jw * 0.02, jw * 0.12, jw * 0.06, 0, 0, TAU); c.fillStyle = 'rgba(225,240,255,0.55)'; c.fill();
        c.globalCompositeOperation = 'lighter';
        for (const m of motes) {
          const mx = x + Math.cos(m.a) * jw * m.r * 1.6, my = bloomY + m.y * hj * 0.4 + Math.sin(m.a * 2 + m.ph) * 6 * K;
          glow(c, mx, my, 9 * K, '#ffd0dc', f * (0.45 + 0.35 * Math.sin(t * 3 + m.ph)));
        }
        c.globalAlpha = 1;
      },
    };
  });

  /* =================================================================
     5  Back to the Future — 88 mph: electric flash, twin trails of fire
     ================================================================= */
  def('delorean', A => {
    let t = 0, next = 1.2, ev = null;
    const fire = Fire(A, ['#ffffff', '#ffe08a', '#ff9a2a', '#ff4a12', '#4a1004'], { buoy: 340, turb: 80, grow: 1.1, alpha: 0.9, max: 1000 });
    const smoke = Smoke(A, '#2a2226', { alpha: 0.25, buoy: 30 });
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K;
        if (!ev && !this.ending && (next -= dt) <= 0) {
          const dir = Math.random() < 0.5 ? 1 : -1;
          ev = { age: 0, dir, x0: dir > 0 ? g.W * 0.06 : g.W * 0.94, ys: [g.bot - g.ch * 0.13, g.bot - g.ch * 0.045], pts: [], last: 0, arcs: [] };
          A.gpu?.emit('glow', { x: ev.x0, y: (ev.ys[0] + ev.ys[1]) / 2, life: 0.7, size: g.ch * 0.9, color: '#bfe6ff', intensity: 2.5 });
        }
        if (ev) {
          ev.age += dt;
          const p = sm(0.4, 1.1, ev.age), head = ev.x0 + ev.dir * g.W * 1.05 * p, step = 9 * K;
          while (Math.abs(ev.last) < Math.abs(head - ev.x0) && ev.age > 0.4) {
            for (const y of ev.ys) ev.pts.push({ x: ev.x0 + ev.last, y, born: ev.age });
            ev.last += ev.dir * step;
          }
          for (const q of ev.pts) {
            const k = Math.exp(-(ev.age - q.born) / 1.4);
            if (Math.random() < dt * 12 * k) fire.add(q.x + R(-5, 5) * K, q.y, R(-14, 14) * K, -R(30, 110) * K, R(30, 56) * K * (0.6 + 0.4 * k), R(0.4, 0.95));
            if (Math.random() < dt * 0.6 * k) smoke.add(q.x, q.y - 20 * K, 0, -R(10, 30) * K, R(30, 50) * K, R(1.5, 2.5));
          }
          if (ev.age < 0.5 && Math.random() < 0.6) {
            const cx = ev.x0, cy = (ev.ys[0] + ev.ys[1]) / 2, a = R(0, TAU), l = R(60, 170) * K;
            if (A.gpu) A.gpu.bolt(cx, cy, cx + Math.cos(a) * l, cy + Math.sin(a) * l, { color: '#9fd4ff', width: 18 * K, life: 0.14, forks: 1, rough: 0.3 });
            else ev.arcs.push({ pts: boltPts(cx, cy, cx + Math.cos(a) * l, cy + Math.sin(a) * l, 0.3, 5), age: 0 });
          }
          for (const a of ev.arcs) a.age += dt; ev.arcs = ev.arcs.filter(a => a.age < 0.12);
          if (ev.age > 5) { ev = null; next = R(1.5, 3); }
        }
        fire.update(dt); smoke.update(dt);
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        smoke.draw(c, f);
        if (ev && ev.age < 0.7) {
          const k = 1 - ev.age / 0.7, cx = ev.x0, cy = (ev.ys[0] + ev.ys[1]) / 2;
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = k * k * 0.25 * f; c.fillStyle = '#bfe6ff'; c.fillRect(0, 0, g.W, g.H); c.globalAlpha = 1;
          glow(c, cx, cy, g.ch * 0.45 * (1.2 - k * 0.4), '#9fd4ff', 0.7 * k * f);
          glow(c, cx, cy, g.ch * 0.12, '#ffffff', k * f);
          c.strokeStyle = `rgba(200,235,255,${0.6 * k * f})`; c.lineWidth = 3 * K; c.beginPath(); c.ellipse(cx, cy, g.ch * 0.5 * (1 - k), g.ch * 0.2 * (1 - k), 0, 0, TAU); c.stroke();
          for (const a of ev.arcs) drawBolt(c, a.pts, '#9fd4ff', 2.4, K, f);
        }
        if (ev) { // glowing scorch under the trails
          c.globalCompositeOperation = 'lighter';
          for (let i = 0; i < ev.pts.length; i += 6) { const q = ev.pts[i], k = Math.exp(-(ev.age - q.born) / 2); glow(c, q.x, q.y, 34 * K, '#ff6a1a', 0.18 * k * f); }
        }
        fire.draw(c, f);
      },
    };
  });

  /* =================================================================
     6  Spider-Man 2 — Doc Ock's fusion reactor: a small sun pulling metal in
     ================================================================= */
  def('fusion', (A, o) => {
    const s = sideOf(o); let t = 0, arcs = [];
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
          for (let i = every(this, 'core', 30, dt); i-- > 0;) A.gpu.emit('glow', { x, y, life: 0.3, size: r0 * R(5, 7), color: pick(['#fff2c8', '#ffd59a']), intensity: 0.7 * this.fa });
          for (let i = every(this, 'pl', 26, dt); i-- > 0;) { const a = R(0, TAU), v = R(80, 260) * K; A.gpu.emit('spark', { x: x + Math.cos(a) * r0, y: y + Math.sin(a) * r0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.5, life: R(0.3, 0.8), size: R(2, 3.5) * K, color: pick(['#ffb04a', '#ffe08a', '#9fd4ff']), intensity: 3 * this.fa }); }
        }
      },
      draw() {
        const g = G(A), c = pen(A, 'lighter'), f = this.fa, K = g.K, x = sideX(g, s, 0.3), y = g.top + g.ch * 0.38;
        const p = 1 + 0.07 * Math.sin(t * 9) + 0.04 * Math.sin(t * 23), r0 = g.ch * 0.07 * p;
        glow(c, x, y, g.ch * 0.75, '#5a7aff', 0.12 * f);
        glow(c, x, y, g.ch * 0.42, '#ff8a3a', 0.3 * f);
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
        for (const d of debris) { // nuts and bolts torn loose, spiralling in
          const dx = x + Math.cos(d.a) * d.r * g.ch, dy = y + Math.sin(d.a) * d.r * g.ch * 0.8, sz = g.ch * 0.05 * Math.min(1, d.r * 3);
          blit(c, A.sprite({ s: d.k, c: '#8a929c' }, 96), dx, dy, sz, d.rot, 1, f * Math.min(1, d.r * 4));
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
  def('web', A => {
    let t = 0; const webs = [buildWeb(0), buildWeb(1)];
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
            glow(c, x, y, 6 * K, '#e8f4ff', 0.5 * f * tw);
            c.fillStyle = `rgba(255,255,255,${0.9 * f})`; c.beginPath(); c.arc(x, y, 1.6 * K, 0, TAU); c.fill();
          }
          c.globalCompositeOperation = 'source-over';
        }
      },
    };
  });

  /* =================================================================
     8  Mr. & Mrs. Smith — the logo in a sniper scope; lock, shot, cracked glass
     ================================================================= */
  def('scope', A => {
    let t = 0, next = 4, lock = -1, flash = 0, kick = 0; const cracks = [];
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
        c.fillStyle = rad(c, x, y, r * 0.7, r, ['rgba(0,0,0,0)', `rgba(0,0,0,${0.55 * f})`]); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
        // housing
        c.lineWidth = r * 0.07; c.strokeStyle = lin(c, x - r, y - r, x + r, y + r, [`rgba(70,74,80,${f})`, `rgba(18,19,22,${f})`, `rgba(48,50,55,${f})`]);
        c.beginPath(); c.arc(x, y, r + r * 0.035, 0, TAU); c.stroke();
        c.lineWidth = 1.5 * K; c.strokeStyle = `rgba(255,255,255,${0.18 * f})`; c.beginPath(); c.arc(x, y, r, Math.PI * 1.05, Math.PI * 1.65); c.stroke();
        // lens coating glare
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = `rgba(120,255,215,${0.07 * f})`; c.lineWidth = r * 0.12; c.beginPath(); c.arc(x - r * 0.08, y - r * 0.08, r * 0.8, Math.PI * 1.1, Math.PI * 1.45); c.stroke();
        c.globalCompositeOperation = 'source-over';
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
  def('bagel', A => {
    let t = 0, verse = 0, next = R(4, 6);
    const seeds = Array.from({ length: 170 }, () => ({ a: R(0, TAU), d: R(0.1, 0.9), r: R(0, TAU), l: R(0.6, 1.2), c: pick(['#f4ead0', '#e8dcc0', '#2a2622', '#f8f2e0']) }));
    const things = Array.from({ length: 5 }, (_, i) => ({ a: (i / 5) * TAU, d: R(1.05, 1.25), sp: R(0.15, 0.3), k: i % 2 ? sh('googly') : sh('rock'), rot: R(0, TAU), vr: R(-1, 1) }));
    function sh(s) { return { s }; }
    return {
      update(dt) {
        t += dt; verse = Math.max(0, verse - dt * 3);
        if (!this.ending && (next -= dt) <= 0) { verse = 1; next = R(4.5, 7); }
        for (const th of things) { th.a += th.sp * dt; th.rot += th.vr * dt; }
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, x = g.cx, y = g.cy, R1 = g.ch * 0.5, R0 = g.ch * 0.31, rot = t * 0.12;
        const ring = (ox, oy) => { c.beginPath(); c.arc(x + ox, y + oy, R1, 0, TAU); c.arc(x + ox, y + oy, R0, 0, TAU, true); };
        if (verse > 0) { // chromatic split as it jumps verses
          c.globalCompositeOperation = 'lighter';
          ring(-10 * K * verse, 0); c.fillStyle = `rgba(255,40,90,${0.35 * verse * f})`; c.fill();
          ring(10 * K * verse, 0); c.fillStyle = `rgba(40,210,255,${0.35 * verse * f})`; c.fill();
          c.globalCompositeOperation = 'source-over';
        }
        ring(0, 0);
        c.fillStyle = rad(c, x, y, R0, R1, [`rgba(6,5,8,${f})`, `rgba(40,36,44,${f})`, [0.55, `rgba(30,27,33,${f})`], `rgba(5,4,8,${f})`]); c.fill();
        ring(0, 0); c.fillStyle = lin(c, x - R1, y - R1, x + R1, y + R1, [`rgba(255,240,220,${0.12 * f})`, 'rgba(255,240,220,0)', 'rgba(0,0,0,0)']); c.fill();
        for (const s of seeds) { // sesame & poppy seeds turning with the bagel
          const a = s.a + rot, d = R0 + s.d * (R1 - R0), sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d, l = s.l * K;
          c.fillStyle = s.c; c.globalAlpha = 0.8 * f; c.beginPath(); c.ellipse(sx, sy, 3.2 * l, 1.5 * l, s.r + rot, 0, TAU); c.fill();
        }
        c.globalAlpha = 1;
        // the void in the middle and its glowing event horizon
        c.fillStyle = `rgba(0,0,0,${0.92 * f})`; c.beginPath(); c.arc(x, y, R0, 0, TAU); c.fill();
        c.globalCompositeOperation = 'lighter';
        c.shadowColor = '#b07bff'; c.shadowBlur = 22 * K; c.strokeStyle = `rgba(220,190,255,${0.75 * f})`; c.lineWidth = 2.2 * K;
        c.beginPath(); c.arc(x, y, R0, 0, TAU); c.stroke(); c.shadowBlur = 0;
        for (let i = 0; i < 3; i++) { // accretion swirl
          const a = -t * (1.5 + i * 0.4) + i * 2.1;
          c.strokeStyle = `rgba(${['255,110,213', '123,220,255', '255,227,107'][i]},${0.35 * f})`; c.lineWidth = 2 * K;
          c.beginPath(); c.arc(x, y, R0 * (0.96 - i * 0.025), a, a + 1.4); c.stroke();
        }
        c.globalCompositeOperation = 'source-over';
        for (const th of things) {
          const d = R1 * th.d, tx = x + Math.cos(th.a) * d, ty = y + Math.sin(th.a) * d * 0.92;
          blit(c, A.sprite(th.k, 128), tx, ty, g.ch * 0.07, th.rot, 1, f);
        }
      },
    };
  });

  /* =================================================================
     11  Barbie — the logo boxed up like a doll in her pink display box
     ================================================================= */
  def('barbieBox', A => {
    let t = 0;
    const glints = Array.from({ length: 7 }, () => ({ u: Math.random(), side: (Math.random() * 4) | 0, ph: R(0, TAU), sp: R(0.8, 1.6) }));
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K;
        const w = g.ch * 0.82, h = g.ch * 0.8, x0 = g.cx - w / 2, y0 = g.cy - h / 2 + g.ch * 0.04, T = g.ch * 0.045, rr = T * 0.8;
        const ox = x0 - T, oy = y0 - T * 2.1, ow = w + 2 * T, oh = h + T * 3.1;
        c.globalCompositeOperation = 'lighter'; glow(c, g.cx, g.cy, g.ch * 0.85, '#ff4fa3', 0.18 * f); c.globalCompositeOperation = 'source-over';
        c.globalAlpha = f;
        // box with arched header and a window cut out
        c.beginPath();
        c.moveTo(ox + rr, oy + T * 0.6); c.quadraticCurveTo(g.cx, oy - T * 1.3, ox + ow - rr, oy + T * 0.6);
        c.quadraticCurveTo(ox + ow, oy + T * 0.6, ox + ow, oy + T * 0.6 + rr); c.lineTo(ox + ow, oy + oh - rr); c.quadraticCurveTo(ox + ow, oy + oh, ox + ow - rr, oy + oh);
        c.lineTo(ox + rr, oy + oh); c.quadraticCurveTo(ox, oy + oh, ox, oy + oh - rr); c.lineTo(ox, oy + T * 0.6 + rr); c.quadraticCurveTo(ox, oy + T * 0.6, ox + rr, oy + T * 0.6); c.closePath();
        c.moveTo(x0 + rr, y0); c.lineTo(x0, y0 + rr); c.lineTo(x0, y0 + h - rr); c.lineTo(x0 + rr, y0 + h); c.lineTo(x0 + w - rr, y0 + h); c.lineTo(x0 + w, y0 + h - rr); c.lineTo(x0 + w, y0 + rr); c.lineTo(x0 + w - rr, y0); c.closePath();
        c.fillStyle = lin(c, 0, oy, 0, oy + oh, ['#ff7cc4', '#ff3d9e', '#e0177f', '#ff4fa8']); c.fill('evenodd');
        c.fillStyle = lin(c, ox, 0, ox + ow, 0, ['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.1)']); c.fill('evenodd');
        // trim
        c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2.2 * K;
        c.beginPath(); c.moveTo(x0 + rr, y0 - 4 * K); c.lineTo(x0 + w - rr, y0 - 4 * K); c.lineTo(x0 + w + 4 * K, y0 + rr); c.lineTo(x0 + w + 4 * K, y0 + h - rr); c.lineTo(x0 + w - rr, y0 + h + 4 * K); c.lineTo(x0 + rr, y0 + h + 4 * K); c.lineTo(x0 - 4 * K, y0 + h - rr); c.lineTo(x0 - 4 * K, y0 + rr); c.closePath(); c.stroke();
        c.strokeStyle = 'rgba(255,215,120,0.8)'; c.lineWidth = 1.2 * K; c.stroke();
        // hearts along the header
        c.fillStyle = 'rgba(255,255,255,0.85)';
        for (let i = -3; i <= 3; i++) {
          const hx = g.cx + i * T * 1.4, hy = oy + T * 0.95 + Math.abs(i) * T * 0.12, s = T * (i === 0 ? 0.42 : 0.26);
          c.beginPath(); c.moveTo(hx, hy + s * 0.9); c.bezierCurveTo(hx - s * 1.2, hy, hx - s * 0.7, hy - s * 1.1, hx, hy - s * 0.4); c.bezierCurveTo(hx + s * 0.7, hy - s * 1.1, hx + s * 1.2, hy, hx, hy + s * 0.9); c.fill();
        }
        // cellophane window and its travelling glare
        c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip();
        c.fillStyle = lin(c, x0, y0, x0 + w, y0 + h, ['rgba(255,255,255,0.08)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.03)']); c.fillRect(x0, y0, w, h);
        const u = ((t * 0.22) % 1.6) - 0.3, bx = x0 + u * (w + h);
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = lin(c, bx - h, y0, bx, y0 + h, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']);
        c.beginPath(); c.moveTo(bx - h * 0.2, y0); c.lineTo(bx + h * 0.05, y0); c.lineTo(bx - h + h * 0.05, y0 + h); c.lineTo(bx - h - h * 0.2, y0 + h); c.closePath(); c.fill();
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
  def('powerStar', (A, o) => {
    const s = sideOf(o); let t = 0;
    const glints = Array.from({ length: 7 }, () => ({ a: R(0, TAU), d: R(1.2, 1.9), ph: R(0, TAU), sp: R(1, 2) }));
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, S = g.ch * 0.24, x = sideX(g, s, 0.3), y = g.cy - g.ch * 0.03 + Math.sin(t * 2) * g.ch * 0.03;
        const hue = (t * 120) % 360, sx = Math.cos(t * 1.5);
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = rad(c, x, y, S * 0.3, S * 2.3, [`hsla(${hue},100%,70%,${0.45 * f})`, `hsla(${(hue + 90) % 360},100%,60%,${0.18 * f})`, 'hsla(0,0%,0%,0)']);
        c.beginPath(); c.arc(x, y, S * 2.3, 0, TAU); c.fill();
        c.globalCompositeOperation = 'source-over';
        c.save(); c.translate(x, y); c.scale(Math.abs(sx) < 0.06 ? 0.06 : Math.abs(sx), 1); c.globalAlpha = f;
        c.beginPath();
        for (let i = 0; i < 10; i++) { const r = i % 2 ? S * 0.5 : S, a = -Math.PI / 2 + (i * Math.PI) / 5; i ? c.lineTo(Math.cos(a) * r, Math.sin(a) * r) : c.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
        c.closePath(); c.lineJoin = 'round'; c.lineWidth = S * 0.16;
        c.strokeStyle = sx > 0 ? '#e08a00' : '#c87a00'; c.stroke();
        c.fillStyle = rad(c, 0, 0, 0, S, sx > 0 ? ['#fffbd0', '#ffe14d', '#ffb000'] : ['#ffe680', '#f0b800', '#d08a00'], -S * 0.2, -S * 0.3); c.fill();
        c.fillStyle = rad(c, -S * 0.25, -S * 0.35, 0, S * 0.5, ['rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']); c.fill();
        if (sx > 0.25) { c.fillStyle = '#1a1a1a'; for (const ex of [-0.15, 0.15]) { c.beginPath(); c.ellipse(ex * S, -S * 0.04, S * 0.06, S * 0.16, 0, 0, TAU); c.fill(); } }
        c.restore();
        c.globalCompositeOperation = 'lighter';
        for (const gl of glints) star4(c, x + Math.cos(gl.a + t * 0.3) * S * gl.d, y + Math.sin(gl.a + t * 0.3) * S * gl.d, 18 * K, f * Math.max(0, Math.sin(t * gl.sp + gl.ph)) ** 4, '#fff6c8');
        c.globalCompositeOperation = 'source-over';
      },
    };
  });

  /* =================================================================
     13  Zootopia 2 — a big polished ZPD badge catching the light
     ================================================================= */
  function shieldPath(c, x, y, S) {
    c.beginPath();
    c.moveTo(x, y - S); c.quadraticCurveTo(x + S * 0.35, y - S * 0.78, x + S * 0.72, y - S * 0.86);
    c.quadraticCurveTo(x + S * 0.8, y - S * 0.2, x + S * 0.62, y + S * 0.3); c.quadraticCurveTo(x + S * 0.4, y + S * 0.75, x, y + S);
    c.quadraticCurveTo(x - S * 0.4, y + S * 0.75, x - S * 0.62, y + S * 0.3); c.quadraticCurveTo(x - S * 0.8, y - S * 0.2, x - S * 0.72, y - S * 0.86);
    c.quadraticCurveTo(x - S * 0.35, y - S * 0.78, x, y - S); c.closePath();
  }
  def('badge', (A, o) => {
    const s = sideOf(o); let t = 0;
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, S = g.ch * 0.27, x = sideX(g, s, 0.3), y = g.cy + Math.sin(t * 1.2) * g.ch * 0.015;
        const tilt = Math.cos(Math.sin(t * 0.6) * 0.45);
        c.globalCompositeOperation = 'lighter'; glow(c, x, y, S * 1.9, '#ffd36b', 0.16 * f); c.globalCompositeOperation = 'source-over';
        c.save(); c.translate(x, y); c.scale(tilt, 1); c.translate(-x, -y); c.globalAlpha = f;
        shieldPath(c, x, y, S);
        c.fillStyle = lin(c, x - S, y - S, x + S, y + S, ['#6a4a10', '#f6dd8a', '#b8892a', '#fff3c4', '#8a6418', '#e8c25a']); c.fill();
        c.lineWidth = S * 0.03; c.strokeStyle = '#4a3208'; c.stroke();
        shieldPath(c, x, y + S * 0.02, S * 0.86); c.strokeStyle = 'rgba(255,240,190,0.7)'; c.lineWidth = S * 0.02; c.stroke();
        c.beginPath(); c.arc(x, y - S * 0.1, S * 0.42, 0, TAU); c.fillStyle = lin(c, x, y - S * 0.5, x, y + S * 0.3, ['#2f6bc0', '#123a7a']); c.fill();
        c.lineWidth = S * 0.05; c.strokeStyle = lin(c, x - S * 0.4, 0, x + S * 0.4, 0, ['#8a6418', '#fff0b0', '#a07a20']); c.stroke();
        c.beginPath();
        for (let i = 0; i < 10; i++) { const r = i % 2 ? S * 0.12 : S * 0.28, a = -Math.PI / 2 + (i * Math.PI) / 5; const px = x + Math.cos(a) * r, py = y - S * 0.1 + Math.sin(a) * r; i ? c.lineTo(px, py) : c.moveTo(px, py); }
        c.closePath(); c.fillStyle = lin(c, x, y - S * 0.4, x, y + S * 0.2, ['#fff3c4', '#d9a83a']); c.fill();
        c.fillStyle = lin(c, 0, y + S * 0.38, 0, y + S * 0.6, ['#f6dd8a', '#b8892a']); c.fillRect(x - S * 0.42, y + S * 0.38, S * 0.84, S * 0.2);
        c.font = `bold ${S * 0.17}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#3a2606'; c.fillText('Z P D', x, y + S * 0.485);
        // sweeping glint
        c.save(); shieldPath(c, x, y, S); c.clip(); c.globalCompositeOperation = 'lighter';
        const u = ((t % 4.5) / 1.3) * 2.4 - 1.2, bx = x + u * S * 1.4;
        c.fillStyle = lin(c, bx - S * 0.25, 0, bx + S * 0.25, 0, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.75)', 'rgba(255,255,255,0)']);
        c.beginPath(); c.moveTo(bx - S * 0.15, y - S * 1.1); c.lineTo(bx + S * 0.15, y - S * 1.1); c.lineTo(bx - S * 0.45, y + S * 1.1); c.lineTo(bx - S * 0.75, y + S * 1.1); c.closePath(); c.fill();
        c.restore(); c.restore();
        const gt = (t % 4.5) - 1.35; if (gt > 0 && gt < 0.5) { c.globalCompositeOperation = 'lighter'; star4(c, x + S * 0.55 * tilt, y - S * 0.75, S * 0.28, f * Math.sin((gt / 0.5) * Math.PI)); }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      },
    };
  });

  /* =================================================================
     14  Detective Pikachu — a Poké Ball wobbles, bursts open in light and lightning
     ================================================================= */
  def('pokeball', (A, o) => {
    const s = sideOf(o); let t = 0, arcs = [], burstDone = false;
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
        c.fillStyle = `rgba(0,0,0,${0.45 * f})`; c.beginPath(); c.ellipse(x, ground, S * 0.95, S * 0.16, 0, 0, TAU); c.fill();
        if (beam > 0.01) { // light pouring out
          c.globalCompositeOperation = 'lighter';
          c.fillStyle = lin(c, 0, y, 0, g.top, [`rgba(255,255,255,${0.75 * beam * f})`, `rgba(255,120,120,${0.3 * beam * f})`, 'rgba(255,80,80,0)']);
          c.beginPath(); c.moveTo(x - S * 0.7, y - S * 0.1); c.lineTo(x + S * 0.7, y - S * 0.1); c.lineTo(x + S * 1.6, g.top); c.lineTo(x - S * 1.6, g.top); c.closePath(); c.fill();
          glow(c, x, y - S * 0.2, S * 3, '#ffe14d', 0.35 * beam * f);
          for (const a of arcs) a.b.forEach((pts, i) => drawBolt(c, pts, '#ffe14d', i ? 1.6 : 3, K, (1 - a.age / 0.12) * f));
          c.globalCompositeOperation = 'source-over';
        }
        c.save(); c.translate(x, y + S); c.rotate(wob); c.translate(0, -S); c.globalAlpha = f;
        // bottom shell
        c.beginPath(); c.arc(0, 0, S, 0, Math.PI); c.closePath();
        c.fillStyle = rad(c, 0, 0, 0, S * 1.2, ['#ffffff', '#e8e8ee', '#9a9aa6'], -S * 0.3, -S * 0.3); c.fill();
        if (open > 0.01) { c.beginPath(); c.ellipse(0, 0, S * 0.96, S * 0.22 * open, 0, 0, TAU); c.fillStyle = `rgba(255,255,240,${f})`; c.fill(); }
        // lid on its hinge
        c.save(); c.translate(S * s, 0); c.rotate(s * open * 1.9); c.translate(-S * s, 0); // hinge on the outer side: opens away from the logo
        c.beginPath(); c.arc(0, 0, S, Math.PI, TAU); c.closePath();
        c.fillStyle = rad(c, 0, 0, 0, S * 1.2, ['#ff6a6a', '#e3262b', '#8a0e12'], -S * 0.3, -S * 0.4); c.fill();
        c.fillStyle = rad(c, -S * 0.35, -S * 0.5, 0, S * 0.55, ['rgba(255,255,255,0.6)', 'rgba(255,255,255,0)']); c.fill();
        c.fillStyle = '#151515'; c.fillRect(-S, -S * 0.06, S * 2, S * 0.12);
        c.restore();
        c.fillStyle = '#151515'; c.fillRect(-S, -S * 0.06, S * 2, S * 0.12);
        c.beginPath(); c.arc(0, 0, S * 0.22, 0, TAU); c.fillStyle = '#151515'; c.fill();
        c.beginPath(); c.arc(0, 0, S * 0.14, 0, TAU); c.fillStyle = ph < 2.6 && (ph * 3) % 1 < 0.5 ? '#ff6a6a' : '#f4f4f4'; c.fill();
        c.restore(); c.globalAlpha = 1;
      },
    };
  });

  /* =================================================================
     15  Jumanji — jungle vines creep in from the edges to the drumbeat
     ================================================================= */
  def('vines', A => {
    let t = 0, vines = null, key = '', beat = 0, bt = 0, bi = 0;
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
          if (k % 5 === 4) leaves.push({ i: pts.length - 1, side: k % 10 === 4 ? 1 : -1, s: R(0.7, 1.15), c: pick(['#2f7a3a', '#3f8f3a', '#4f9a3a', '#2a6a2e']) });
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
          for (let i = 1; i <= n; i++) {
            const a = v.pts[i - 1], b = v.pts[i], w = v.w * (1 - (i / v.pts.length) * 0.8);
            c.strokeStyle = `rgba(36,70,26,${f})`; c.lineWidth = w; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
            c.strokeStyle = `rgba(110,150,70,${0.5 * f})`; c.lineWidth = w * 0.3; c.beginPath(); c.moveTo(a[0] - 1, a[1] - 1); c.lineTo(b[0] - 1, b[1] - 1); c.stroke();
          }
          for (const l of v.leaves) {
            if (l.i > n) continue;
            const p = v.pts[l.i], pop = Math.min(1, (n - l.i) / 6), shake = Math.sin(t * 38 + l.i) * 0.18 * beat;
            blit(c, A.sprite({ s: 'leaf', c: l.c }, 128), p[0] + Math.cos(p[2] + l.side * 1.3) * g.ch * 0.03 * pop, p[1] + Math.sin(p[2] + l.side * 1.3) * g.ch * 0.03 * pop, g.ch * 0.065 * l.s * pop, p[2] + l.side * 1.1 + Math.PI / 2 + shake, 1, f);
          }
        }
      },
    };
  });

  /* =================================================================
     16  Puss in Boots: The Last Wish — the Wishing Star streaks past
     ================================================================= */
  def('wishingStar', A => {
    let t = 0, cm = null, next = 0.8; const dust = [];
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
  def('powerSword', (A, o) => {
    const s = sideOf(o); let t = 0, next = 1.2, strike = null, charge = 0, crawl = [];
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
        if (A.gpu && charge > 0.05) for (let i = 0; i < 2; i++) A.gpu.emit('glow', { x: q.x + R(-0.3, 0.3) * q.bw, y: lerp(q.tip, q.guard, Math.random()), life: 0.15, size: q.bw * R(2.5, 4), color: '#cfa8ff', intensity: 1.2 * charge * this.fa });
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, q = geom(g), { x, tip, guard, bw } = q, ch = charge;
        c.globalCompositeOperation = 'lighter';
        glow(c, x, (tip + guard) / 2, g.ch * 0.6, '#9b59ff', (0.12 + 0.35 * ch) * f);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        // blade
        c.beginPath(); c.moveTo(x, tip); c.lineTo(x + bw * 0.5, tip + bw * 1.6); c.lineTo(x + bw * 0.5, guard); c.lineTo(x - bw * 0.5, guard); c.lineTo(x - bw * 0.5, tip + bw * 1.6); c.closePath();
        c.fillStyle = lin(c, x - bw * 0.5, 0, x + bw * 0.5, 0, ['#5d6674', '#c9d2de', '#ffffff', '#aab4c2', '#4d5562']); c.fill();
        c.strokeStyle = 'rgba(70,80,95,0.8)'; c.lineWidth = 1.5 * K; c.beginPath(); c.moveTo(x, tip + bw * 1.8); c.lineTo(x, guard - bw * 0.3); c.stroke();
        // crossguard, grip, pommel
        const gy = guard, gw = g.ch * 0.15;
        c.beginPath(); c.moveTo(x - gw, gy - bw * 0.9); c.quadraticCurveTo(x, gy + bw * 0.5, x + gw, gy - bw * 0.9); c.lineTo(x + gw * 0.85, gy + bw * 0.4); c.quadraticCurveTo(x, gy + bw * 1.3, x - gw * 0.85, gy + bw * 0.4); c.closePath();
        c.fillStyle = lin(c, 0, gy - bw, 0, gy + bw, ['#fff0b0', '#d9a83a', '#8a6418']); c.fill();
        c.beginPath(); c.arc(x, gy + bw * 0.1, bw * 0.38, 0, TAU); c.fillStyle = rad(c, x, gy + bw * 0.1, 0, bw * 0.4, ['#ffb0c0', '#c81e3a', '#5a0010'], x - bw * 0.1, gy); c.fill();
        c.fillStyle = lin(c, x - bw * 0.3, 0, x + bw * 0.3, 0, ['#3a2410', '#7a4a22', '#3a2410']); c.fillRect(x - bw * 0.3, gy + bw * 0.9, bw * 0.6, g.ch * 0.13);
        c.strokeStyle = 'rgba(20,10,4,0.6)'; c.lineWidth = 1.5 * K; c.beginPath();
        for (let yy = gy + bw; yy < gy + bw * 0.9 + g.ch * 0.13; yy += bw * 0.35) { c.moveTo(x - bw * 0.3, yy); c.lineTo(x + bw * 0.3, yy + bw * 0.2); } c.stroke();
        const py = gy + bw * 0.9 + g.ch * 0.13 + bw * 0.4;
        c.beginPath(); c.arc(x, py, bw * 0.55, 0, TAU); c.fillStyle = rad(c, x, py, 0, bw * 0.6, ['#fff0b0', '#d9a83a', '#7a5410'], x - bw * 0.2, py - bw * 0.2); c.fill();
        c.globalAlpha = 1;
        // the charge
        c.globalCompositeOperation = 'lighter';
        if (ch > 0.02) {
          c.shadowColor = '#cfa8ff'; c.shadowBlur = 40 * K * ch; c.strokeStyle = `rgba(220,200,255,${0.7 * ch * f})`; c.lineWidth = bw * (0.6 + 1.4 * ch);
          c.beginPath(); c.moveTo(x, tip); c.lineTo(x, guard); c.stroke(); c.shadowBlur = 0;
          glow(c, x, tip, g.ch * 0.18 * ch, '#ffffff', ch * f);
        }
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
  def('dragonFire', A => {
    let t = 0, jet = null, next = 1;
    const fire = Fire(A, ['#ffffff', '#fff1a8', '#ffb04a', '#ff5a1a', '#7a1a08', '#2a0a04'], { buoy: 110, turb: 140, drag: 0.85, grow: 3.4, alpha: A.gpu ? 1.15 : 0.8, max: 900 });
    const big = A.gpu ? 1.8 : 1; // GPU puffs are softer-edged, so the jet needs bigger ones to read as a torrent
    return {
      update(dt) {
        t += dt; const g = G(A), K = g.K;
        if (!jet && !this.ending && (next -= dt) <= 0) { const sd = Math.random() < 0.5 ? -1 : 1; jet = { age: 0, dur: 3.2, sd, acc: 0 }; }
        if (jet) {
          jet.age += dt;
          if (jet.age < jet.dur) {
            const sx = jet.sd < 0 ? -0.04 * g.W : 1.04 * g.W, sy = g.top + g.ch * 0.1, sweep = lerp(0.2, -0.1, sm(0, jet.dur, jet.age));
            const base = (jet.sd < 0 ? 0 : Math.PI) + (jet.sd < 0 ? sweep : -sweep);
            jet.acc += dt * 280;
            while (jet.acc >= 1) { jet.acc--; const a = base + R(-0.07, 0.07), v = R(780, 1050) * K; fire.add(sx, sy + R(-8, 8) * K, Math.cos(a) * v, Math.sin(a) * v, g.ch * R(0.025, 0.045) * big, R(0.9, 1.5));
              if (A.gpu && Math.random() < 0.25) A.gpu.emit('spark', { x: sx, y: sy, vx: Math.cos(a + R(-0.15, 0.15)) * v * 1.1, vy: Math.sin(a + R(-0.15, 0.15)) * v * 1.1, gy: 260 * K, drag: 0.9, life: R(0.8, 1.6), size: R(2.5, 4) * K, color: pick(['#ffb04a', '#ffd36b']), intensity: 3 }); }
          }
          if (jet.age > jet.dur + 1.5) { jet = null; next = R(2, 3.5); }
        }
        fire.update(dt);
      },
      draw() {
        const g = G(A), c = pen(A), f = this.fa;
        if (jet && jet.age < jet.dur + 0.8) {
          const k = sm(0, 0.3, jet.age) * (1 - sm(jet.dur, jet.dur + 0.8, jet.age)) * (0.85 + 0.15 * Math.sin(t * 23));
          c.globalCompositeOperation = 'lighter';
          c.fillStyle = lin(c, 0, g.top, 0, g.top + g.ch * 0.7, [`rgba(255,120,40,${0.3 * k * f})`, 'rgba(255,120,40,0)']); c.fillRect(0, g.top, g.W, g.ch * 0.7);
        }
        fire.draw(c, f);
      },
    };
  });

  /* =================================================================
     19  Transformers — the AllSpark, turning in 3D, crackling blue
     ================================================================= */
  const GLYPHS = [
    [[-24, -34, 24, -34], [0, -34, 0, 34], [-24, 0, 24, 18], [-24, 34, 12, 34]],
    [[-26, -30, 0, -40, 26, -30], [-18, -12, 18, -12], [-26, 6, 0, 36, 26, 6], [0, -40, 0, 36]],
    [[-28, -36, -28, 36, 28, 36], [-12, -20, 28, -20], [-12, -20, -12, 14], [10, 4, 28, 20]],
    [[-24, -24, 24, -24, 24, 24, -24, 24, -24, -24], [-36, 0, 36, 0], [0, -38, 0, -24], [0, 24, 0, 38]],
    [[-30, 30, 0, -36, 30, 30], [-16, 4, 16, 4], [-6, 30, 6, 30]],
    [[-30, -20, -10, -36, 10, -20, 30, -36], [-30, 10, 30, 10], [-20, 10, -20, 34], [20, 10, 20, 34], [0, -20, 0, 22]],
  ];
  def('allspark', (A, o) => {
    const s = sideOf(o); let t = 0, arcs = [];
    const V = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
    const F = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [4, 5, 1, 0], [3, 2, 6, 7]];
    const L = (() => { const v = [-0.4, -0.7, -0.6], l = Math.hypot(...v); return v.map(a => a / l); })();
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
        const faces = F.map(idx => { const pts = idx.map(i => P[i]); return { idx, pts, z: pts.reduce((a, p) => a + p[2], 0) / 4 }; }).sort((a, b) => b.z - a.z);
        for (const fc of faces) {
          const [a, b, , d] = fc.pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
          let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
          const ctr = fc.pts.reduce((m, p) => [m[0] + p[0] / 4, m[1] + p[1] / 4, m[2] + p[2] / 4], [0, 0, 0]);
          if (n[0] * ctr[0] + n[1] * ctr[1] + n[2] * ctr[2] < 0) n = n.map(q => -q);
          const nl = Math.hypot(...n), br = 0.28 + 0.72 * Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / nl);
          const sc = fc.pts.map(proj);
          c.globalAlpha = f; path(c, sc); c.closePath();
          c.fillStyle = `rgb(${Math.round(60 + 110 * br)},${Math.round(68 + 115 * br)},${Math.round(80 + 120 * br)})`; c.fill();
          c.strokeStyle = 'rgba(15,18,24,0.8)'; c.lineWidth = 2 * K; c.stroke();
          // engraved glyphs glowing on the face
          const U = [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2, (b[2] - a[2]) / 2], W2 = [(d[0] - a[0]) / 2, (d[1] - a[1]) / 2, (d[2] - a[2]) / 2];
          const mp = (gu, gv) => proj([ctr[0] + gu * U[0] + gv * W2[0], ctr[1] + gu * U[1] + gv * W2[1], ctr[2] + gu * U[2] + gv * W2[2]]);
          const gl = GLYPHS[F.indexOf(fc.idx) % GLYPHS.length];
          c.beginPath();
          for (const l of gl) for (let i = 0; i < l.length; i += 2) { const [px, py] = mp(l[i] / 52, l[i + 1] / 52); i ? c.lineTo(px, py) : c.moveTo(px, py); }
          c.globalCompositeOperation = 'lighter';
          c.strokeStyle = `rgba(80,190,255,${0.45 * pulse * f})`; c.lineWidth = 7 * K; c.stroke();
          c.strokeStyle = `rgba(200,245,255,${0.9 * pulse * f})`; c.lineWidth = 2 * K; c.stroke();
          c.globalCompositeOperation = 'source-over';
        }
        c.globalAlpha = 1;
        const fdt = Math.min(0.1, A.T - (this.lastT ?? A.T)); this.lastT = A.T; // this effect spawns from draw(): use real frame time
        for (let n = this.ending ? 0 : every(this, 'arc', 21, fdt); n-- > 0;) {
          const [vx, vy] = proj(P[(Math.random() * 8) | 0]), a = Math.atan2(vy - cy, vx - cx) + R(-0.7, 0.7), l = S * R(0.8, 2.2);
          if (A.gpu) A.gpu.bolt(vx, vy, vx + Math.cos(a) * l, vy + Math.sin(a) * l, { color: '#7fd8ff', width: 18 * K, life: 0.14, forks: 1, rough: 0.3 });
          else arcs.push({ b: bolt(vx, vy, vx + Math.cos(a) * l, vy + Math.sin(a) * l, 1, 0.3), age: 0 });
        }
        if (A.gpu) for (let i = every(this, 'core', 14, fdt); i-- > 0;) A.gpu.emit('glow', { x: cx, y: cy, life: 0.4, size: S * R(3, 4.5), color: '#5fbfff', intensity: 0.22 * f });
        c.globalCompositeOperation = 'lighter';
        for (const a of arcs) a.b.forEach((pts, i) => drawBolt(c, pts, '#7fd8ff', i ? 1.2 : 2.2, K, (1 - a.age / 0.14) * f));
        c.globalCompositeOperation = 'source-over';
      },
    };
  });

  /* =================================================================
     20  Edge of Tomorrow — a dropship falls in flames… and the day resets
     ================================================================= */
  def('dropship', A => {
    let t = 0, ship = null, next = 0.8, boom = null, resetIn = -1, flash = 0;
    const fire = Fire(A, ['#ffffff', '#ffe08a', '#ff9a2a', '#ff4a12', '#3a0e04'], { buoy: 200, turb: 90, grow: 1.6, alpha: 0.85, max: 900 });
    const smoke = Smoke(A, '#2e2a2c', { alpha: 0.4, buoy: 25, grow: 2.6, max: 260 });
    return {
      update(dt) {
        t += dt; flash = Math.max(0, flash - dt * 1.3); const g = G(A), K = g.K;
        if (!ship && !boom && resetIn < 0 && !this.ending && (next -= dt) <= 0) {
          const d = Math.random() < 0.5 ? 1 : -1;
          ship = { age: 0, dur: 2.6, d, x0: g.cx + d * g.W * 0.62, y0: g.top + g.ch * 0.02, x1: g.cx + d * g.W * R(0.24, 0.34), y1: g.bot - g.ch * 0.06, x: 0, y: 0, ang: 0 }; // dives on one side, clear of the logo
        }
        if (ship) {
          ship.age += dt; const u = Math.pow(ship.age / ship.dur, 1.35), px = ship.x, py = ship.y;
          ship.x = lerp(ship.x0, ship.x1, u); ship.y = lerp(ship.y0, ship.y1, u * u * 0.6 + u * 0.4);
          ship.ang = Math.atan2(ship.y - py, ship.x - px) || 0;
          for (let i = 0; i < 5; i++) fire.add(ship.x + R(-6, 6) * K, ship.y + R(-6, 6) * K, -Math.cos(ship.ang) * R(40, 140) * K, -Math.sin(ship.ang) * R(40, 140) * K, g.ch * R(0.02, 0.035), R(0.4, 0.9));
          if (Math.random() < dt * 30) smoke.add(ship.x, ship.y, -Math.cos(ship.ang) * 40 * K, -Math.sin(ship.ang) * 40 * K, g.ch * R(0.03, 0.05), R(2, 3.5));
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
          c.save(); c.translate(ship.x, ship.y); c.rotate(ship.ang); const S = g.ch * 0.06; c.globalAlpha = f;
          c.fillStyle = '#1e2226'; c.beginPath(); c.moveTo(S * 1.2, 0); c.lineTo(S * 0.3, -S * 0.35); c.lineTo(-S * 0.9, -S * 0.3); c.lineTo(-S * 1.1, 0); c.lineTo(-S * 0.9, S * 0.3); c.lineTo(S * 0.3, S * 0.35); c.closePath(); c.fill();
          c.fillRect(-S * 0.3, -S * 0.95, S * 0.25, S * 1.9);
          c.globalCompositeOperation = 'lighter'; glow(c, -S * 0.2, -S * 0.9, S * 0.4, '#ff9a4a', 0.8 * f); glow(c, -S * 0.2, S * 0.9, S * 0.4, '#ff9a4a', 0.8 * f);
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
  def('stormSea', A => {
    let t = 0, bolt1 = null, next = R(3, 5), flash = 0;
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
        const g = G(A), c = pen(A), f = this.fa, K = g.K, mx = g.W * 0.8, my = g.top + g.ch * 0.2;
        c.globalCompositeOperation = 'lighter';
        glow(c, mx, my, g.ch * 0.5, '#9fc4ff', 0.18 * f);
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = rad(c, mx, my, 0, g.ch * 0.07, [`rgba(250,252,255,${f})`, `rgba(215,228,245,${f})`, `rgba(180,195,220,${f})`], mx - g.ch * 0.02, my - g.ch * 0.02);
        c.beginPath(); c.arc(mx, my, g.ch * 0.07, 0, TAU); c.fill();
        c.fillStyle = `rgba(150,165,190,${0.35 * f})`; for (const [dx, dy, r] of [[-0.02, 0.01, 0.012], [0.02, -0.015, 0.008], [0.01, 0.025, 0.01]]) { c.beginPath(); c.arc(mx + dx * g.ch, my + dy * g.ch, r * g.ch, 0, TAU); c.fill(); }
        const cloud = A.sprite({ s: 'puff', c: '#1a1e2a' }, 160);
        for (let i = 0; i < 6; i++) { const cx = ((i / 6 + t * 0.006) % 1.2 - 0.1) * g.W, cy = g.top + g.ch * (0.12 + (i % 3) * 0.07); blit(c, cloud, cx, cy, g.ch * 0.4, 0, 1.8, 0.8 * f); }
        if (bolt1) { c.globalCompositeOperation = 'lighter'; bolt1.b.forEach((pts, i) => drawBolt(c, pts, '#cfe6ff', i ? 1.6 : 3.4, K, f * (bolt1.age < 0.1 || bolt1.age > 0.18 ? 1 : 0.4))); c.globalCompositeOperation = 'source-over'; }
        for (let i = 0; i < 5; i++) {
          c.beginPath(); c.moveTo(0, g.bot);
          for (let x = 0; x <= g.W + 16; x += 16) c.lineTo(x, wave(g, i, x));
          c.lineTo(g.W, g.bot); c.closePath();
          const lift = flash * 0.35;
          c.fillStyle = lin(c, 0, g.top + g.ch * 0.7, 0, g.bot, [`rgba(${30 + i * 6 + 60 * lift},${60 + i * 8 + 70 * lift},${80 + i * 8 + 80 * lift},${f})`, `rgba(6,14,24,${f})`]); c.fill();
          c.strokeStyle = `rgba(220,235,255,${(0.18 + i * 0.05) * f})`; c.lineWidth = 1.6 * K; c.beginPath();
          for (let x = 0; x <= g.W; x += 16) { const y = wave(g, i, x), yy = wave(g, i, x + 16); if (y < wave(g, i, x - 16) && y < yy) { c.moveTo(x - 14, y + 3); c.quadraticCurveTo(x, y - 2, x + 14, y + 3); } }
          c.stroke();
          if (i === 2) { // moonlight path and the ship
            c.globalCompositeOperation = 'lighter';
            for (let k = 0; k < 26; k++) { const yy = g.top + g.ch * (0.74 + k * 0.01), w = g.ch * (0.02 + k * 0.004) * (0.5 + 0.5 * Math.sin(t * 3 + k * 1.7)); c.fillStyle = `rgba(200,220,255,${0.18 * f})`; c.fillRect(mx - w, yy, w * 2, 1.5 * K); }
            c.globalCompositeOperation = 'source-over';
            const sx = mx - g.W * 0.08 + Math.sin(t * 0.2) * g.W * 0.04, sy = wave(g, 2, sx) - g.ch * 0.005, sl = Math.atan2(wave(g, 2, sx + 30) - wave(g, 2, sx - 30), 60), S = g.ch * 0.13;
            c.save(); c.translate(sx, sy); c.rotate(sl); c.globalAlpha = f; c.fillStyle = '#0a0c12';
            c.beginPath(); c.moveTo(-S * 1.2, -S * 0.25); c.quadraticCurveTo(-S * 0.2, S * 0.2, S * 1.1, -S * 0.12); c.lineTo(S * 1.35, -S * 0.45); c.lineTo(S * 0.9, -S * 0.12); c.lineTo(-S * 1.0, -S * 0.12); c.lineTo(-S * 1.35, -S * 0.5); c.closePath(); c.fill();
            c.fillRect(-S * 0.03, -S * 1.3, S * 0.06, S * 1.2);
            c.fillStyle = '#d8c8a8'; c.beginPath(); c.moveTo(-S * 0.55, -S * 1.2); c.quadraticCurveTo(0, -S * 1.05, S * 0.55, -S * 1.2); c.lineTo(S * 0.5, -S * 0.35); c.quadraticCurveTo(0, -S * 0.45, -S * 0.5, -S * 0.35); c.closePath(); c.fill();
            c.fillStyle = '#8a2a1a'; c.fillRect(-S * 0.52, -S * 0.85, S * 1.04, S * 0.12);
            c.strokeStyle = '#0a0c12'; c.lineWidth = 1.2 * K; c.beginPath(); for (let k = -4; k <= 4; k++) { c.moveTo(k * S * 0.18, -S * 0.12); c.lineTo(k * S * 0.18 - S * 0.12, S * 0.18); } c.stroke();
            c.restore();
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
  def('petrova', (A, o) => {
    const s = sideOf(o); let t = 0;
    const cells = Array.from({ length: 46 }, () => { const a = R(0, TAU), d = Math.sqrt(Math.random()) * 0.9; return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: R(0.08, 0.18), lt: Math.random() < 0.5, ph: R(0, TAU) }; });
    const motes = Array.from({ length: 46 }, () => ({ u: Math.random(), sp: R(0.03, 0.08), off: R(-1, 1), ph: R(0, TAU) }));
    return {
      update(dt) {
        t += dt; for (const m of motes) m.u = (m.u + m.sp * dt) % 1;
        if (!A.gpu) return;
        const g = G(A), K = g.K, Rs = g.ch * 0.16, x = sideX(g, s, 0.3), y = g.top + g.ch * 0.42;
        const px = g.cx - s * g.W * 0.42, py = g.top + g.ch * 0.14, x0 = x - s * Rs * 0.9, y0 = y - Rs * 0.3, qx = g.cx - s * g.W * 0.05, qy = g.top - g.ch * 0.05;
        for (let i = every(this, 'sun', 24, dt); i-- > 0;) A.gpu.emit('glow', { x, y, life: 0.35, size: Rs * R(3.2, 4.2), color: pick(['#ffd59a', '#ffb04a']), intensity: 0.55 * this.fa });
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
        c.fillStyle = rad(c, px, py, 0, g.ch * 0.035, [`rgba(255,245,215,${f})`, `rgba(220,190,140,${f})`, `rgba(60,40,30,${f})`], px + s * g.ch * 0.012, py - g.ch * 0.01);
        c.beginPath(); c.arc(px, py, g.ch * 0.03, 0, TAU); c.fill();
        c.globalCompositeOperation = 'lighter';
        glow(c, x, y, Rs * 4, '#ffb03a', 0.28 * f); glow(c, x, y, Rs * 2, '#fff2c8', 0.35 * f);
        // prominences
        for (let i = 0; i < 3; i++) {
          const a = t * 0.05 + i * 2.2, h = Rs * (0.25 + 0.12 * Math.sin(t * 0.8 + i)), ax = x + Math.cos(a) * Rs, ay = y + Math.sin(a) * Rs;
          c.strokeStyle = `rgba(255,110,60,${0.6 * f})`; c.lineWidth = 5 * K; c.shadowColor = '#ff6a2a'; c.shadowBlur = 14 * K;
          c.beginPath(); c.moveTo(ax + Math.cos(a + 1.4) * Rs * 0.15, ay + Math.sin(a + 1.4) * Rs * 0.15);
          c.quadraticCurveTo(x + Math.cos(a) * (Rs + h * 2), y + Math.sin(a) * (Rs + h * 2), ax + Math.cos(a - 1.4) * Rs * 0.15, ay + Math.sin(a - 1.4) * Rs * 0.15); c.stroke();
        }
        c.shadowBlur = 0; c.globalCompositeOperation = 'source-over';
        c.fillStyle = rad(c, x, y, 0, Rs, [`rgba(255,251,230,${f})`, [0.55, `rgba(255,214,110,${f})`], [0.88, `rgba(255,150,50,${f})`], `rgba(220,95,25,${f})`]);
        c.beginPath(); c.arc(x, y, Rs, 0, TAU); c.fill();
        c.save(); c.beginPath(); c.arc(x, y, Rs, 0, TAU); c.clip(); // granulation
        for (const cl of cells) {
          const cx = x + (cl.x + Math.sin(t * 0.05 + cl.ph) * 0.03) * Rs, cy = y + cl.y * Rs, a = 0.12 + 0.06 * Math.sin(t * 0.7 + cl.ph);
          c.fillStyle = rad(c, cx, cy, 0, cl.r * Rs, [cl.lt ? `rgba(255,255,230,${a * f})` : `rgba(150,60,10,${a * f})`, 'rgba(0,0,0,0)']);
          c.beginPath(); c.arc(cx, cy, cl.r * Rs, 0, TAU); c.fill();
        }
        c.restore();
      },
    };
  });

  /* =================================================================
     23  Sinners — the juke joint burns: twin bonfires, embers to the sky
     ================================================================= */
  def('bonfire2d', A => { // Canvas-2D version, used when WebGL is unavailable
    let t = 0, acc = 0, eacc = 0;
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
        fire.draw(c, f); sp.draw(c, f);
      },
    };
  });

  /* GPU version: layered volumetric flames + ember streaks + smoke, glowing through the bloom pass */
  def('bonfire', (A, o) => {
    if (!A.gpu) return HEROES.bonfire2d(A, o);
    const gpu = A.gpu; let t = 0, flames = null;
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
      },
      dispose() { flames?.forEach(fl => fl.remove()); flames = null; },
    };
  });

  /* =================================================================
     24  Coco — the glowing marigold bridge arching over everything
     ================================================================= */
  def('marigoldBridge', A => {
    let t = 0, key = '', art = null, halo = null, acc = 0; const flow = [], falling = [];
    const P = (g, u) => { // cubic arch from bottom-left over the top to bottom-right
      const p0 = [-0.02 * g.W, g.bot + g.ch * 0.02], p1 = [0.16 * g.W, g.top - g.ch * 0.1], p2 = [0.84 * g.W, g.top - g.ch * 0.1], p3 = [1.02 * g.W, g.bot + g.ch * 0.02], v = 1 - u;
      return [v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0], v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1]];
    };
    const thick = (g, u) => g.ch * (0.08 - 0.035 * Math.sin(Math.PI * u));
    function render(g, dpr) {
      const W = g.W * dpr, H = g.H * dpr, cols = ['#ff9d1c', '#ffb733', '#ef7d0e', '#ffc54a', '#e86a0a'];
      art = offscreen(W, H, c => {
        c.scale(dpr, dpr);
        for (let i = 0; i < 1500; i++) {
          const u = Math.random(), [x, y] = P(g, u), [x2, y2] = P(g, Math.min(1, u + 0.001)), a = Math.atan2(y2 - y, x2 - x) + Math.PI / 2, d = R(-0.5, 0.5) * thick(g, u);
          const img = A.sprite({ s: 'petal', c: pick(cols) }, 64);
          blit(c, img, x + Math.cos(a) * d, y + Math.sin(a) * d, g.ch * R(0.016, 0.028), R(0, TAU), 1, 0.95);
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
  function palm(c, bx, by, h, lean, sway, K) {
    const tx = bx + lean * h * 0.35 + sway * h * 0.04, ty = by - h;
    c.strokeStyle = '#07050a'; c.lineCap = 'round';
    for (let i = 0; i < 12; i++) { // tapered trunk
      const u0 = i / 12, u1 = (i + 1) / 12, p = u => [bx + (tx - bx) * u + Math.sin(u * Math.PI) * lean * h * 0.08, by + (ty - by) * u];
      const [x0, y0] = p(u0), [x1, y1] = p(u1); c.lineWidth = h * (0.05 - u0 * 0.028); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    }
    c.fillStyle = '#07050a';
    for (let i = 0; i < 8; i++) { // fronds
      const a = -Math.PI / 2 + (i - 3.5) * 0.42 + sway * 0.06 + (i < 4 ? -0.2 : 0.2), L = h * R(0.36, 0.42) * (i === 0 || i === 7 ? 0.85 : 1);
      const ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L + L * 0.45 * Math.abs(Math.cos(a));
      const mx = tx + Math.cos(a) * L * 0.55, my = ty + Math.sin(a) * L * 0.55 - L * 0.12;
      c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(mx, my - L * 0.08, ex, ey); c.quadraticCurveTo(mx, my + L * 0.08, tx, ty); c.fill();
      c.lineWidth = 1.2 * K; c.strokeStyle = '#07050a'; c.beginPath();
      for (let k = 1; k < 9; k++) { const u = k / 9, qx = (1 - u) * (1 - u) * tx + 2 * (1 - u) * u * mx + u * u * ex, qy = (1 - u) * (1 - u) * ty + 2 * (1 - u) * u * my + u * u * ey; c.moveTo(qx, qy); c.lineTo(qx + Math.cos(a + 1.2) * L * 0.12 * (1 - u), qy + Math.sin(a + 1.2) * L * 0.12 * (1 - u) + L * 0.06); c.moveTo(qx, qy); c.lineTo(qx + Math.cos(a - 1.2) * L * 0.12 * (1 - u), qy + Math.sin(a - 1.2) * L * 0.12 * (1 - u) + L * 0.06); }
      c.stroke();
    }
  }
  def('tropicalSunset', (A, o) => {
    const s = sideOf(o); let t = 0;
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, hz = g.top + g.ch * 0.8, sx = sideX(g, s, 0.25), sr = g.ch * 0.1;
        c.fillStyle = lin(c, 0, g.top, 0, hz, [`rgba(40,18,70,${0.45 * f})`, `rgba(150,50,90,${0.35 * f})`, `rgba(255,120,70,${0.5 * f})`, `rgba(255,180,90,${0.65 * f})`]); c.fillRect(0, g.top, g.W, hz - g.top);
        c.globalCompositeOperation = 'lighter';
        glow(c, sx, hz - sr * 0.3, g.ch * 0.7, '#ff9a4a', 0.35 * f);
        c.save(); c.beginPath(); c.rect(0, g.top, g.W, hz - g.top); c.clip();
        c.fillStyle = rad(c, sx, hz - sr * 0.3, 0, sr, [`rgba(255,250,220,${f})`, `rgba(255,210,120,${f})`, `rgba(255,140,60,${0.9 * f})`]); c.beginPath(); c.arc(sx, hz - sr * 0.3, sr, 0, TAU); c.fill();
        c.restore();
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = lin(c, 0, hz, 0, g.bot, [`rgba(40,30,50,${f})`, `rgba(8,10,22,${f})`]); c.fillRect(0, hz, g.W, g.bot - hz);
        c.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 30; k++) { // sun glitter on the water
          const yy = hz + 3 * K + k * (g.bot - hz) / 30, w = sr * (0.4 + k * 0.05) * (0.4 + 0.6 * Math.abs(Math.sin(t * 2.4 + k * 1.9)));
          c.fillStyle = `rgba(255,190,110,${0.5 * f * (1 - k / 34)})`; c.fillRect(sx - w + Math.sin(t + k) * 6 * K, yy, w * 2, 1.6 * K);
        }
        c.strokeStyle = `rgba(255,170,120,${0.12 * f})`; c.lineWidth = 1 * K; c.beginPath();
        for (let k = 0; k < 14; k++) { const yy = hz + (k + 1) * (g.bot - hz) / 15, ox = ((t * 20 + k * 97) % g.W); c.moveTo(ox, yy); c.lineTo(ox + g.W * 0.08, yy); }
        c.stroke();
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        palm(c, g.W * 0.03, g.bot, g.ch * 0.85, 0.55, Math.sin(t * 0.7), K);
        palm(c, g.W * 0.11, g.bot, g.ch * 0.6, 0.3, Math.sin(t * 0.8 + 1), K);
        palm(c, g.W * 0.97, g.bot, g.ch * 0.78, -0.5, Math.sin(t * 0.65 + 2), K);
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
          const wmax = (cut.katana ? 5 : 9) * K, N = 24, top = [], bot = [];
          for (let i = 0; i <= N; i++) { const u = (i / N) * p, w = wmax * Math.pow(Math.sin(Math.PI * (i / N)), 0.7); top.push([x0 + ux * cut.len * u + nx * w, y0 + uy * cut.len * u + ny * w]); bot.push([x0 + ux * cut.len * u - nx * w, y0 + uy * cut.len * u - ny * w]); }
          path(c, top.concat(bot.reverse())); c.closePath();
          const col = cut.katana ? '159,212,255' : '255,42,61';
          c.globalCompositeOperation = 'lighter';
          c.shadowColor = `rgb(${col})`; c.shadowBlur = 30 * K * (0.4 + hot); c.fillStyle = `rgba(${col},${0.8 * fade * f})`; c.fill(); c.shadowBlur = 0;
          c.fillStyle = `rgba(255,${cut.katana ? 255 : 230},${cut.katana ? 255 : 180},${hot * f})`; c.fill();
          c.globalCompositeOperation = 'source-over';
          c.strokeStyle = `rgba(30,6,8,${0.5 * fade * (1 - hot) * f})`; c.lineWidth = 1.2 * K; c.stroke();
        }
      },
    };
  });

  /* =================================================================
     27  John Wick — a Continental gold coin spinning in neon light
     ================================================================= */
  def('coin', (A, o) => {
    const s = sideOf(o); let t = 0;
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, Rc = g.ch * 0.19, x = sideX(g, s, 0.3), y = g.cy + Math.sin(t * 1.1) * g.ch * 0.02;
        const th = t * 1.9, sx = Math.cos(th), sn = Math.sin(th), ex = Rc * 0.12 * sn;
        c.globalCompositeOperation = 'lighter';
        glow(c, x - Rc * 1.2, y - Rc * 0.6, g.ch * 0.55, '#9a6bff', 0.2 * f); glow(c, x + Rc * 1.2, y + Rc * 0.6, g.ch * 0.5, '#ff4fd2', 0.14 * f); glow(c, x, y, Rc * 2, '#ffd36b', 0.15 * f);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = f;
        // milled edge
        c.fillStyle = lin(c, x - Rc, 0, x + Rc, 0, ['#5a3e10', '#c89a3a', '#5a3e10']);
        c.beginPath(); c.ellipse(x + ex, y, Rc * Math.max(0.03, Math.abs(sx)), Rc, 0, 0, TAU); c.fill();
        c.fillRect(Math.min(x, x + ex), y - Rc, Math.abs(ex), Rc * 2);
        if (Math.abs(sn) > 0.2) { c.strokeStyle = 'rgba(60,40,10,0.6)'; c.lineWidth = 1 * K; c.beginPath(); for (let k = -10; k <= 10; k++) { const yy = y + (k / 10.5) * Rc; c.moveTo(Math.min(x, x + ex), yy); c.lineTo(Math.max(x, x + ex), yy); } c.stroke(); }
        // face
        c.save(); c.translate(x, y); c.scale(Math.max(0.03, Math.abs(sx)), 1);
        c.beginPath(); c.arc(0, 0, Rc, 0, TAU);
        c.fillStyle = rad(c, 0, 0, 0, Rc, sx > 0 ? ['#fff3c4', '#e8c25a', '#b8892a', '#7a5a14'] : ['#f6e3a8', '#d8b04a', '#a07a20', '#6a4a10'], -Rc * 0.3, -Rc * 0.3); c.fill();
        c.lineWidth = Rc * 0.05; c.strokeStyle = '#8a6418'; c.beginPath(); c.arc(0, 0, Rc * 0.9, 0, TAU); c.stroke();
        c.fillStyle = '#7a5a14'; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; c.beginPath(); c.arc(Math.cos(a) * Rc * 0.8, Math.sin(a) * Rc * 0.8, Rc * 0.018, 0, TAU); c.fill(); }
        c.lineWidth = Rc * 0.03; c.beginPath(); c.arc(0, 0, Rc * 0.68, 0, TAU); c.stroke();
        c.font = `bold ${Rc * 0.62}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = 'rgba(90,60,10,0.75)'; c.fillText(sx > 0 ? 'C' : '★', Rc * 0.02, Rc * 0.05);
        c.fillStyle = 'rgba(255,245,200,0.55)'; c.fillText(sx > 0 ? 'C' : '★', -Rc * 0.01, Rc * 0.02);
        c.globalCompositeOperation = 'lighter'; // moving specular band
        const b = Math.sin(th * 2) * Rc;
        c.fillStyle = lin(c, b - Rc * 0.4, -Rc, b + Rc * 0.4, Rc, ['rgba(255,255,255,0)', 'rgba(255,250,220,0.45)', 'rgba(255,255,255,0)']);
        c.beginPath(); c.arc(0, 0, Rc, 0, TAU); c.fill();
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
  def('bifrost', A => {
    let t = 0, b = null, next = 0.6; const cols = ['#ff5f7a', '#ffb03a', '#ffe36b', '#6aff9e', '#5fd4ff', '#b07bff'];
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
        if (rune > 0) { // Bifrost mark burned into the ground
          const rx = g.W * 0.2, ry = g.ch * 0.035;
          c.shadowColor = '#ffb03a'; c.shadowBlur = 14 * K; c.strokeStyle = `rgba(255,207,107,${rune * f})`;
          for (const [k, lw] of [[1, 2.4], [0.8, 1.4], [0.6, 1]]) { c.lineWidth = lw * K; c.beginPath(); c.ellipse(x, b.y, rx * k, ry * k, 0, 0, TAU); c.stroke(); }
          c.lineWidth = 2.6 * K;
          for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, k = i % 2 ? 0.9 : 0.7; c.beginPath(); c.ellipse(x, b.y, rx * k, ry * k, 0, a, a + 0.09); c.stroke(); }
          for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; c.beginPath(); c.moveTo(x + Math.cos(a) * rx * 0.6, b.y + Math.sin(a) * ry * 0.6); c.quadraticCurveTo(x + Math.cos(a + 0.4) * rx * 0.95, b.y + Math.sin(a + 0.4) * ry * 0.95, x + Math.cos(a + 0.8) * rx * 0.6, b.y + Math.sin(a + 0.8) * ry * 0.6); c.stroke(); }
          c.shadowBlur = 0;
        }
      },
    };
  });

  /* =================================================================
     29  Hoppers — sunlight shafts through the forest canopy
     ================================================================= */
  def('godRays', (A, o) => {
    const s = sideOf(o); let t = 0;
    const leaves = Array.from({ length: 56 }, () => ({ u: Math.random(), v: Math.pow(Math.random(), 2.2), s: R(0.08, 0.17), r: R(0, TAU), ph: R(0, TAU), c: pick(['#0b170b', '#0f1f0e', '#13260f']) }));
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
        for (const l of leaves) { // canopy silhouette along the top
          const x = l.u * g.W, y = g.top + l.v * g.ch * 0.22 - g.ch * 0.03, sw = Math.sin(t * 0.9 + l.ph) * 0.08;
          blit(c, A.sprite({ s: 'leaf', c: l.c, v: 'rgba(0,0,0,0)' }, 128), x, y, g.ch * l.s, l.r + sw, 1, f);
        }
      },
    };
  });

  /* =================================================================
     30  Toy Story 5 — Andy's cloud wallpaper sky
     ================================================================= */
  function toyCloud(c, x, y, S) {
    c.beginPath();
    for (const [dx, dy, r] of [[-0.55, 0.12, 0.3], [-0.25, -0.12, 0.38], [0.15, -0.2, 0.42], [0.5, 0, 0.32], [0.05, 0.15, 0.32], [-0.35, 0.2, 0.25], [0.35, 0.2, 0.25]]) { c.moveTo(x + (dx + r) * S, y + dy * S); c.arc(x + dx * S, y + dy * S, r * S, 0, TAU); }
  }
  def('wallpaper', A => {
    let t = 0;
    const clouds = Array.from({ length: 9 }, (_, i) => ({ u: i / 9 + R(-0.03, 0.03), v: R(0.08, 0.9), s: R(0.14, 0.24), sp: R(0.006, 0.012) }));
    return {
      update(dt) { t += dt; for (const cl of clouds) { cl.u += cl.sp * dt; if (cl.u > 1.15) { cl.u = -0.15; cl.v = R(0.08, 0.9); } } },
      draw() {
        const g = G(A), c = pen(A), f = this.fa;
        c.fillStyle = lin(c, 0, g.top, 0, g.bot, [`rgba(52,120,205,${0.62 * f})`, `rgba(100,170,235,${0.55 * f})`]); c.fillRect(0, g.top, g.W, g.ch);
        for (const cl of clouds) {
          const x = cl.u * g.W, y = g.top + cl.v * g.ch, S = cl.s * g.ch, near = inLogo(A, x, y, 1.1) ? 0.35 : 1;
          toyCloud(c, x, y, S); c.fillStyle = `rgba(255,255,255,${0.95 * f * near})`; c.fill();
          c.save(); toyCloud(c, x, y, S); c.clip();
          c.fillStyle = lin(c, 0, y - S * 0.1, 0, y + S * 0.5, ['rgba(170,205,240,0)', `rgba(150,190,235,${0.55 * f * near})`]); c.fillRect(x - S, y - S * 0.1, S * 2, S * 0.7);
          c.restore();
        }
        c.fillStyle = rad(c, g.cx, g.cy, g.ch * 0.1, g.ch * 0.55, [`rgba(10,20,40,${0.45 * f})`, 'rgba(10,20,40,0)']); c.fillRect(0, g.top, g.W, g.ch);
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
  def('chiDragon', A => {
    let t = 0; const motes = [];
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
        const [hx, hy] = body[0], [nx, ny] = body[2], a = Math.atan2(hy - ny, hx - nx), H = W0 * 1.9;
        c.save(); c.translate(hx, hy); c.rotate(a);
        c.fillStyle = `rgba(255,210,110,${0.85 * f})`; c.beginPath(); c.moveTo(H * 1.1, 0); c.quadraticCurveTo(H * 0.6, -H * 0.55, -H * 0.4, -H * 0.45); c.quadraticCurveTo(-H * 0.7, 0, -H * 0.4, H * 0.45); c.quadraticCurveTo(H * 0.6, H * 0.55, H * 1.1, 0); c.fill();
        c.strokeStyle = `rgba(255,230,160,${0.9 * f})`; c.lineWidth = 3 * K;
        for (const sd of [-1, 1]) {
          c.beginPath(); c.moveTo(-H * 0.2, sd * H * 0.35); c.quadraticCurveTo(-H * 0.9, sd * H * 0.9, -H * 1.5, sd * H * 0.7); c.stroke();
          c.lineWidth = 1.6 * K; c.beginPath(); c.moveTo(H * 0.9, sd * H * 0.2);
          for (let i = 1; i <= 10; i++) { const u = i / 10; c.lineTo(H * 0.9 - u * H * 3.2, sd * (H * 0.3 + u * H * 0.6) + Math.sin(t * 4 + u * 6) * H * 0.25 * u); }
          c.stroke(); c.lineWidth = 3 * K;
        }
        glow(c, H * 0.35, -H * 0.18, H * 0.3, '#ffffff', f);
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
          c.strokeStyle = e.col; c.globalAlpha = 0.95 * f; c.lineWidth = e.w * K; c.stroke();
          c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = e.w * 0.3 * K; c.stroke();
        }
        c.globalAlpha = 1;
      },
    };
  });

  /* =================================================================
     34  The Sheep Detectives — a magnifying glass following hoofprints
     ================================================================= */
  def('magnifier', A => {
    let t = 0;
    const orbit = (g, ph) => [g.cx + g.W * 0.36 * Math.cos(ph), g.cy + g.ch * 0.33 * Math.sin(ph)];
    function hoof(c, x, y, s, a) {
      c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = 'rgba(70,45,25,0.85)';
      for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(sd * s * 0.32, 0, s * 0.26, s * 0.5, sd * 0.15, 0, TAU); c.fill(); }
      c.restore();
    }
    return {
      update(dt) { t += dt; },
      draw() {
        const g = G(A), c = pen(A), f = this.fa, K = g.K, ph = t * 0.22 + 2, [lx, ly] = orbit(g, ph), Rl = g.ch * 0.15;
        c.save(); c.beginPath(); c.arc(lx, ly, Rl, 0, TAU); c.clip();
        c.fillStyle = rad(c, lx, ly, 0, Rl, [`rgba(255,240,210,${0.16 * f})`, `rgba(255,230,190,${0.08 * f})`]); c.fillRect(lx - Rl, ly - Rl, Rl * 2, Rl * 2);
        c.translate(lx, ly); c.scale(1.8, 1.8); c.translate(-lx, -ly); c.globalAlpha = f;
        for (let k = -40; k <= 40; k++) { // the trail of hoofprints the lens is following
          const pp = ph - 0.6 + k * 0.035, [x, y] = orbit(g, pp), [x2, y2] = orbit(g, pp + 0.01), a = Math.atan2(y2 - y, x2 - x) + Math.PI / 2, sd = k % 2 ? 1 : -1;
          hoof(c, x + Math.cos(a) * sd * 9 * K, y + Math.sin(a) * sd * 9 * K, 8 * K, a);
        }
        blit(c, A.sprite({ s: 'woolTuft', c: '#ffffff' }, 96), orbit(g, ph - 0.1)[0] + 20 * K, orbit(g, ph - 0.1)[1] - 14 * K, 22 * K, 0.4, 1, f);
        c.restore();
        c.globalAlpha = f;
        c.fillStyle = rad(c, lx, ly, Rl * 0.7, Rl, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.35)']); c.beginPath(); c.arc(lx, ly, Rl, 0, TAU); c.fill();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = Rl * 0.06; c.beginPath(); c.arc(lx, ly, Rl * 0.78, Math.PI * 1.1, Math.PI * 1.4); c.stroke();
        c.strokeStyle = 'rgba(120,200,255,0.25)'; c.lineWidth = 2 * K; c.beginPath(); c.arc(lx, ly, Rl * 0.97, 0, TAU); c.stroke();
        c.globalCompositeOperation = 'source-over';
        const ha = Math.atan2(ly - g.cy, lx - g.cx) * 0.3 + 0.8; // handle points away
        c.save(); c.translate(lx + Math.cos(ha) * Rl, ly + Math.sin(ha) * Rl); c.rotate(ha);
        c.fillStyle = lin(c, 0, -Rl * 0.1, 0, Rl * 0.1, ['#c9a24a', '#fff0b0', '#8a6418']); c.fillRect(0, -Rl * 0.09, Rl * 0.25, Rl * 0.18);
        c.fillStyle = lin(c, 0, -Rl * 0.1, 0, Rl * 0.1, ['#3a2210', '#8a5a2e', '#3a2210']); c.beginPath(); c.moveTo(Rl * 0.25, -Rl * 0.08); c.lineTo(Rl * 1.3, -Rl * 0.11); c.quadraticCurveTo(Rl * 1.42, 0, Rl * 1.3, Rl * 0.11); c.lineTo(Rl * 0.25, Rl * 0.08); c.closePath(); c.fill();
        c.restore();
        c.lineWidth = Rl * 0.09; c.strokeStyle = lin(c, lx - Rl, ly - Rl, lx + Rl, ly + Rl, ['#fff0b0', '#c9a24a', '#7a5410', '#e8c25a']); c.beginPath(); c.arc(lx, ly, Rl, 0, TAU); c.stroke();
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
