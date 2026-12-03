/* ------------------------------------------------------------------
   Volumetric flame: a continuous sheet of fire drawn by a shader
   (domain-warped fractal noise rising through a tapering mask), so it
   flickers and licks like real fire instead of looking like dots.
   HDR output in the core lets the bloom pass make it glow.

   Handle: flame.set({ x, y (base), w, h, alpha, intensity }) each frame.
------------------------------------------------------------------- */
import * as THREE from 'three';
import { NOISE, RAMP } from './glsl.js';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAG = /* glsl */ `
uniform float uTime, uSeed, uIntensity, uAlpha, uTurb, uSpeed, uShape, uFoot;
uniform vec3 uC0, uC1, uC2, uC3;
varying vec2 vUv;
${NOISE}
${RAMP}
void main() {
  float x = (vUv.x - 0.5) * 2.0, y = vUv.y;              // y = 0 at the base
  float t = uTime * uSpeed;
  vec2 q = vec2(x * 1.4, y * 1.6 - t * 1.4) + uSeed;
  float w = fbm(q * 1.1 + vec2(0.0, -t * 0.3));                                   // slow billow / sway
  float n = fbm(vec2(q.x * 2.4, q.y * 1.3) + vec2(w, w * 0.6) * uTurb * 2.0);       // vertical licks
  float n2 = fbm(q * 4.0 + n * 1.5 - vec2(0.0, t * 0.8));                          // fine flicker
  float width = mix(0.95, 0.18, pow(y, uShape));
  float edge = abs(x + (w - 0.5) * 0.5 * y) / max(width, 0.04);
  float shape = 1.0 - smoothstep(0.25, 1.0, edge + (n - 0.5) * (0.6 + 1.2 * y));
  float heat = shape * (1.0 - y * 0.85);
  heat *= smoothstep(0.25, 0.75, n + 0.45 - y * 0.55);                             // tongues break up toward the top
  heat += (n2 - 0.5) * 0.25 * shape;
  heat *= smoothstep(-0.02, uFoot, y + (n - 0.5) * (uFoot - 0.08) * 1.2); // the foot: hard by default, a ragged fade when uFoot is raised
  heat = clamp(heat * 1.3, 0.0, 1.0);
  vec3 col = ramp4(heat, uC0, uC1, uC2, uC3);
  float a = smoothstep(0.1, 0.45, heat);
  gl_FragColor = vec4(col * uIntensity * (0.3 + heat * heat * 1.2), a * uAlpha);
}`;

export const FLAME_PALETTES = {
  fire: ['#fff6d8', '#ffc24a', '#ff5a14', '#5a0c02'],
  blue: ['#f2fbff', '#8fc8ff', '#2f62ff', '#0c1660'],
  red: ['#fff2c8', '#ff8a3a', '#e3260f', '#3a0202'],
  green: ['#f4fff0', '#9dff6a', '#2fae2a', '#06300a'],
};

export class Flame {
  constructor(parent, o = {}) {
    const pal = (o.palette && FLAME_PALETTES[o.palette]) || o.colors || FLAME_PALETTES.fire;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: {
        uTime: { value: 0 }, uSeed: { value: o.seed ?? Math.random() * 50 }, uIntensity: { value: o.intensity ?? 1.6 },
        uAlpha: { value: 0 }, uTurb: { value: o.turbulence ?? 1 }, uSpeed: { value: o.speed ?? 1 }, uShape: { value: o.shape ?? 0.8 }, uFoot: { value: o.foot ?? 0.08 },
        uC0: { value: new THREE.Color(pal[0]) }, uC1: { value: new THREE.Color(pal[1]) }, uC2: { value: new THREE.Color(pal[2]) }, uC3: { value: new THREE.Color(pal[3]) },
      },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2.5;
    this.parent = parent; parent.add(this.mesh);
  }
  /* base centre (x, y), width, height in CSS px (y down) */
  set(o) {
    const u = this.material.uniforms, m = this.mesh;
    if (o.w != null) m.scale.x = o.w;
    if (o.h != null) m.scale.y = -o.h; // flip: uv.y = 0 at the base (bottom of the flame)
    if (o.x != null) m.position.x = o.x;
    if (o.y != null) m.position.y = o.y - Math.abs(m.scale.y) / 2;
    if (o.alpha != null) u.uAlpha.value = o.alpha;
    if (o.intensity != null) u.uIntensity.value = o.intensity;
    if (o.speed != null) u.uSpeed.value = o.speed;
    return this;
  }
  tick(time) { this.material.uniforms.uTime.value = time; }
  remove() { this.parent.remove(this.mesh); this.mesh.geometry.dispose(); this.material.dispose(); this.removed = true; }
}
