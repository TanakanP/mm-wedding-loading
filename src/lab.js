/* ------------------------------------------------------------------
   ?lab — a test bench for the GPU building blocks (no films, no logo).
   Columns, left → right:
     particle fire + embers + smoke · orange flame shader · blue flame
     · green flame · welding sparks · glows; lightning across the top.
   Add &debug to see fps and the quality level.
------------------------------------------------------------------- */
const R = (a, b) => a + Math.random() * (b - a);

export function startLab(fx) {
  document.body.classList.add('lab');
  let flames = null;
  const acc = { puff: 0, ember: 0, smoke: 0, weld: 0, glow: 0, ember2: 0 };
  let bolt = 0.6;
  const tick = (k, rate, dt) => { acc[k] += rate * dt; const n = acc[k] | 0; acc[k] -= n; return n; };

  return {
    update(dt) {
      const W = window.innerWidth, H = window.innerHeight, K = Math.min(W / 1920, H / 1080), base = H * 0.88;
      if (!flames) flames = [fx.flame({ palette: 'fire' }), fx.flame({ palette: 'blue', speed: 1.1 }), fx.flame({ palette: 'green', speed: 1.3, shape: 1.2 })];
      flames[0].set({ x: W * 0.3, y: base, w: 260 * K, h: 460 * K, alpha: 1 });
      flames[1].set({ x: W * 0.47, y: base, w: 170 * K, h: 380 * K, alpha: 1 });
      flames[2].set({ x: W * 0.6, y: base, w: 110 * K, h: 230 * K, alpha: 1 });

      // 1. particle fire: billowing puffs, embers and a smoke plume
      const x1 = W * 0.12;
      for (let i = tick('puff', 140, dt); i-- > 0;) fx.emit('fire', { x: x1 + R(-70, 70) * K, y: base, vx: R(-20, 20) * K, vy: -R(40, 140) * K, gy: -300 * K, drag: 0.7, life: R(0.6, 1.3), size0: R(40, 70) * K, size1: R(90, 150) * K, color: '#ff6a1a', intensity: 1.5 });
      for (let i = tick('smoke', 16, dt); i-- > 0;) fx.emit('smoke', { x: x1 + R(-40, 40) * K, y: base - 330 * K, vx: R(-15, 15) * K, vy: -R(30, 60) * K, gy: -15 * K, drag: 0.3, life: R(3, 5), size0: 90 * K, size1: 260 * K, color: '#2a2426', intensity: 0.55 });
      for (const [x, rate] of [[x1, 26], [W * 0.3, 20]]) for (let i = tick(x === x1 ? 'ember' : 'ember2', rate, dt); i-- > 0;) fx.emit('spark', { x: x + R(-80, 80) * K, y: base - R(40, 160) * K, vx: R(-40, 40) * K, vy: -R(120, 260) * K, gy: -40 * K, drag: 0.4, life: R(1.5, 3), size: R(2.5, 4.5) * K, color: '#ffb04a', intensity: 3 });

      // 5. welding sparks
      for (let i = tick('weld', 260, dt); i-- > 0;) { const a = -Math.PI / 2 + R(-0.9, 0.9), v = R(300, 800) * K; fx.emit('spark', { x: W * 0.75, y: H * 0.45, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gy: 1100 * K, drag: 0.5, life: R(0.5, 1.3), size: R(2, 3.5) * K, color: '#ffb04a', intensity: 3.5 }); }
      fx.emit('glow', { x: W * 0.75, y: H * 0.45, life: 0.08, size: R(110, 160) * K, color: '#bfe6ff', intensity: 2 });

      // 6. glows / bokeh lights
      for (let i = tick('glow', 3, dt); i-- > 0;) fx.emit('glow', { x: W * R(0.84, 0.97), y: H * R(0.15, 0.85), vx: R(-6, 6) * K, vy: -R(4, 14) * K, life: R(2.5, 4.5), size: R(60, 150) * K, color: ['#ffd59a', '#ff9ac8', '#9fd4ff'][(Math.random() * 3) | 0], intensity: 1.4 });

      // lightning across the top
      if ((bolt -= dt) <= 0) { bolt = R(1, 2); const x = W * R(0.2, 0.8); fx.bolt(x, H * 0.02, x + R(-0.12, 0.12) * W, H * 0.38, { color: '#bfe6ff', width: 30 * K, life: 0.45, forks: 3 }); }
    },
  };
}
