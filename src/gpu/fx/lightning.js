/* ------------------------------------------------------------------
   Lightning: jagged bolts (midpoint displacement + branches) drawn as
   ribbons with a white-hot core and a coloured halo, in HDR so the
   bloom pass turns them into real light. Each strike flickers
   (on, dip, on) and then fades.
------------------------------------------------------------------- */
import * as THREE from 'three';

const VERT = /* glsl */ `
attribute float aSide;
attribute float aWeight;
varying float vSide;
varying float vWeight;
void main() { vSide = aSide; vWeight = aWeight; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha, uIntensity;
varying float vSide;
varying float vWeight;
void main() {
  float d = abs(vSide);
  float core = exp(-d * d * 60.0), halo = exp(-d * d * 5.0);
  vec3 col = mix(uColor, vec3(1.0), core) * (core * 3.0 + halo * 0.9) * uIntensity * vWeight;
  gl_FragColor = vec4(col, halo * uAlpha);
}`;

/* points along a jagged bolt from (x0,y0) to (x1,y1) */
export function boltPath(x0, y0, x1, y1, rough = 0.2, iter = 6) {
  let pts = [[x0, y0], [x1, y1]], off = Math.hypot(x1 - x0, y1 - y0) * rough;
  for (let k = 0; k < iter; k++) {
    const np = [pts[0]];
    for (let j = 1; j < pts.length; j++) {
      const [ax, ay] = pts[j - 1], [bx, by] = pts[j], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, o = (Math.random() * 2 - 1) * off;
      np.push([(ax + bx) / 2 - (dy / l) * o, (ay + by) / 2 + (dx / l) * o], pts[j]);
    }
    pts = np; off *= 0.55;
  }
  return pts;
}
/* main bolt plus a few forks */
export function boltTree(x0, y0, x1, y1, forks = 2, rough = 0.2) {
  const main = boltPath(x0, y0, x1, y1, rough), out = [{ pts: main, w: 1 }];
  const base = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0);
  for (let b = 0; b < forks; b++) {
    const [bx, by] = main[Math.floor((0.15 + Math.random() * 0.55) * main.length)];
    const a = base + (Math.random() * 2 - 1) * 0.9, l = L * (0.12 + Math.random() * 0.2);
    out.push({ pts: boltPath(bx, by, bx + Math.cos(a) * l, by + Math.sin(a) * l, 0.25, 4), w: 0.55 });
  }
  return out;
}

export class Lightning {
  constructor(parent) { this.parent = parent; this.live = []; }
  /* paths: [{pts:[[x,y]…], w}] ; o: color, width (px of the halo), life (s), intensity */
  strike(paths, o = {}) {
    const pos = [], side = [], weight = [], idx = [];
    const width = o.width ?? 26;
    for (const { pts, w = 1 } of paths) {
      const base = pos.length / 3;
      for (let i = 0; i < pts.length; i++) {
        const [x, y] = pts[i], [px, py] = pts[Math.max(0, i - 1)], [nx, ny] = pts[Math.min(pts.length - 1, i + 1)];
        let tx = nx - px, ty = ny - py; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        const taper = 1 - (i / (pts.length - 1)) * 0.6, hw = (width * w * taper) / 2;
        pos.push(x - ty * hw, y + tx * hw, 0, x + ty * hw, y - tx * hw, 0);
        side.push(-1, 1); weight.push(w, w);
        if (i > 0) { const a = base + (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    g.setAttribute('aWeight', new THREE.Float32BufferAttribute(weight, 1));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uColor: { value: new THREE.Color(o.color || '#bfe6ff') }, uAlpha: { value: 1 }, uIntensity: { value: o.intensity ?? 1.4 } },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5;
    this.parent.add(mesh);
    this.live.push({ mesh, age: 0, life: o.life ?? 0.4, alpha: o.alpha ?? 1 });
  }
  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const b = this.live[i]; b.age += dt;
      const t = b.age, flick = t < 0.07 ? 1 : t < 0.12 ? 0.35 : t < 0.19 ? 1 : 1 - (t - 0.19) / Math.max(0.01, b.life - 0.19);
      b.mesh.material.uniforms.uAlpha.value = Math.max(0, flick) * b.alpha;
      if (t >= b.life) { this.parent.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose(); this.live.splice(i, 1); }
    }
  }
  clear() { // keeps the hidden shader-warm-up bolt
    this.live = this.live.filter(b => { if (b.life >= 1e8) return true; this.parent.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose(); return false; });
  }
}
