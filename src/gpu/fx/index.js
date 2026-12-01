/* ------------------------------------------------------------------
   The GPU effects toolkit handed to the film effects (as A.gpu).

     gpu.emit(kind, o)          kind: 'fire' | 'glow' | 'spark' | 'smoke'
                                o: x, y, vx, vy, gx, gy, drag, life, size | size0/size1,
                                   color ('#hex'), intensity (HDR: >1 blooms)
     gpu.flame(o)               → Flame handle; call .set({x, y, w, h, alpha}) and .remove()
     gpu.bolt(x0, y0, x1, y1, o)  lightning strike (o: color, width, life, forks, intensity)
     gpu.time                   seconds since start (shared clock)

   All coordinates are CSS pixels, y down, like the 2D layer.
------------------------------------------------------------------- */
import * as THREE from 'three';
import { ParticleSystem } from './particles.js';
import { Flame } from './flame.js';
import { Lightning, boltTree } from './lightning.js';

const DEFAULT_COLOR = { fire: '#ff7a1a', glow: '#ffd59a', spark: '#ffb04a', smoke: '#2a2426' };

export function createFx(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const sys = {};
  for (const k of ['smoke', 'glow', 'fire', 'spark']) { sys[k] = new ParticleSystem(k); root.add(sys[k].mesh); }
  const bolts = new Lightning(root);
  const flames = new Set();
  const colors = new Map();
  const color = c => { if (c && c.isColor) return c; let v = colors.get(c); if (!v) { v = new THREE.Color(c); colors.set(c, v); } return v; };
  let time = 0;

  // keep one hidden flame and one hidden bolt material alive so their shaders stay compiled
  const warmFlame = new Flame(root, {}); warmFlame.set({ w: 0, h: 0, alpha: 0 });
  bolts.strike([{ pts: [[0, 0], [0, 0.01]], w: 1 }], { life: 1e9, alpha: 0 });

  return {
    get time() { return time; },
    systems: sys,
    emit(kind, o) { o.color = color(o.color || DEFAULT_COLOR[kind]); sys[kind].emit(o, time); },
    flame(o) { const f = new Flame(root, o); flames.add(f); return f; },
    bolt(x0, y0, x1, y1, o = {}) { bolts.strike(boltTree(x0, y0, x1, y1, o.forks ?? 2, o.rough ?? 0.2), o); },
    update(dt) {
      time += dt;
      for (const k in sys) sys[k].flush(time);
      for (const f of flames) { if (f.removed) flames.delete(f); else f.tick(time); }
      warmFlame.tick(time);
      bolts.update(dt);
    },
    clear() { for (const k in sys) sys[k].clear(); bolts.clear(); },
    stats() { return Object.values(sys).map(s => s.kind[0] + s.cap).join(' ') + ` · ${flames.size} flames · ${bolts.live.length - 1} bolts`; },
  };
}
