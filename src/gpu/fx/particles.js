/* ------------------------------------------------------------------
   GPU particles: one instanced draw call per system.

   The CPU only writes a particle once, when it is born (position,
   velocity, gravity, drag, size, tint, life). Its whole motion is
   solved analytically in the vertex shader from the age, so thousands
   of particles cost about the same as a few hundred.

   Kinds
     fire   additive puff that cools  white → tint → dark as it ages
     glow   additive soft light (steady, fades in/out)
     spark  additive streak stretched along its velocity
     smoke  normal-blended soft puff
   Coordinates are CSS pixels, y down (same as the 2D layer).
------------------------------------------------------------------- */
import * as THREE from 'three';
import { NOISE, RAMP } from './glsl.js';

const VERT = /* glsl */ `
attribute vec4 aStart;  // x, y, birth time, life
attribute vec4 aVel;    // vx, vy, size at birth, size at death
attribute vec4 aPhys;   // gx, gy, drag, turbulence px/s (whole part) + seed (fraction)
attribute vec4 aTint;   // r, g, b (linear), intensity
uniform float uTime;
uniform float uStretch;
uniform float uTurb;
varying float vAge;
varying vec2 vUv;
varying float vSeed;
varying vec4 vTint;
void main() {
  float t = uTime - aStart.z;
  float age = t / aStart.w;
  if (age < 0.0 || age > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAge = 2.0; return; }
  float k = max(aPhys.z, 0.001), e = exp(-k * t);
  vec2 g = aPhys.xy;
  vec2 pos = aStart.xy + aVel.xy * (1.0 - e) / k + g * (t / k - (1.0 - e) / (k * k));
  vec2 vel = aVel.xy * e + g * (1.0 - e) / k;
  float seed = fract(aPhys.w), s = seed * 6.2831853;
  pos += (uTurb + floor(aPhys.w)) * t * vec2(sin(t * 1.7 + s) + 0.5 * sin(t * 3.3 + s * 2.0), 0.6 * cos(t * 1.3 + s * 1.5));
  float size = mix(aVel.z, aVel.w, age);
  vec2 q = position.xy;
#ifdef STRETCH
  float sp = length(vel);
  vec2 dir = sp > 0.001 ? vel / sp : vec2(1.0, 0.0);
  vec2 off = dir * q.x * (size + sp * uStretch) + vec2(-dir.y, dir.x) * q.y * size;
#else
  float a = s + t * (seed - 0.5) * 1.5;
  vec2 off = mat2(cos(a), sin(a), -sin(a), cos(a)) * q * size;
#endif
  vUv = q + 0.5; vAge = age; vSeed = seed; vTint = aTint;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos + off, 0.0, 1.0);
}`;

const FRAG = /* glsl */ `
uniform float uAlpha;
varying float vAge;
varying vec2 vUv;
varying float vSeed;
varying vec4 vTint;
${NOISE}
${RAMP}
void main() {
  if (vAge > 1.0) discard;
  vec2 d = vUv - 0.5;
  float r = length(d) * 2.0;
  vec3 tint = vTint.rgb;
  float I = vTint.a;
#if defined(KIND_FIRE)
  float m = smoothstep(1.0, 0.0, r); m *= m;
  m *= 0.55 + 0.45 * vnoise(vUv * 3.5 + vSeed * 31.0 + vAge * 2.0);       // ragged, not perfect discs
  vec3 col = ramp4(1.0 - vAge, mix(tint, vec3(1.0), 0.75), tint, tint * 0.45, tint * 0.08);
  float fade = smoothstep(0.0, 0.06, vAge) * pow(1.0 - vAge, 1.3);
  gl_FragColor = vec4(col * I, m * fade * uAlpha);
#elif defined(KIND_GLOW)
  float m = exp(-r * r * 4.5) * (1.0 - smoothstep(0.85, 1.0, r));
  float fade = smoothstep(0.0, 0.15, vAge) * (1.0 - smoothstep(0.7, 1.0, vAge));
  gl_FragColor = vec4(tint * I, m * fade * uAlpha);
#elif defined(KIND_SPARK)
  float m = exp(-pow(d.y * 2.0, 2.0) * 5.0) * smoothstep(0.5, 0.2, abs(d.x)) ;
  vec3 col = mix(vec3(1.0), tint, smoothstep(0.0, 0.45, vAge));
  gl_FragColor = vec4(col * I, m * pow(1.0 - vAge, 1.2) * uAlpha);
#else // KIND_SMOKE
  float m = smoothstep(1.0, 0.1, r) * (0.6 + 0.4 * vnoise(vUv * 3.0 + vSeed * 19.0));
  float fade = sin(3.14159 * min(1.0, vAge * 1.15));
  gl_FragColor = vec4(tint, m * fade * I * uAlpha);
#endif
}`;

const SETUP = {
  fire: { define: 'KIND_FIRE', blending: THREE.AdditiveBlending, cap: 6000, order: 3 },
  glow: { define: 'KIND_GLOW', blending: THREE.AdditiveBlending, cap: 1500, order: 2 },
  spark: { define: 'KIND_SPARK', blending: THREE.AdditiveBlending, cap: 4000, order: 4, stretch: 0.045 },
  smoke: { define: 'KIND_SMOKE', blending: THREE.NormalBlending, cap: 1200, order: 1 },
};

export class ParticleSystem {
  constructor(kind) {
    const s = SETUP[kind];
    this.kind = kind; this.cap = s.cap; this.next = 0; this.lo = Infinity; this.hi = -1;
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute('position', base.getAttribute('position'));
    const mk = name => { const a = new THREE.InstancedBufferAttribute(new Float32Array(s.cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.aStart = mk('aStart'); this.aVel = mk('aVel'); this.aPhys = mk('aPhys'); this.aTint = mk('aTint');
    this.aStart.array.fill(-1e6); // nothing alive yet
    g.instanceCount = s.cap;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      defines: { [s.define]: '' , ...(s.stretch ? { STRETCH: '' } : {}) },
      uniforms: { uTime: { value: 0 }, uStretch: { value: s.stretch || 0 }, uTurb: { value: 0 }, uAlpha: { value: 1 } },
      transparent: true, depthTest: false, depthWrite: false, blending: s.blending, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = s.order;
  }
  /* o: x, y, vx, vy, life, size | size0/size1, gx, gy, drag, turb (px/s wobble), color (THREE.Color), intensity */
  emit(o, time) {
    const i = this.next, j = i * 4; this.next = (i + 1) % this.cap;
    const s0 = o.size0 ?? o.size ?? 10, s1 = o.size1 ?? s0;
    this.aStart.array.set([o.x, o.y, time + (o.delay || 0), o.life ?? 1], j);
    this.aVel.array.set([o.vx || 0, o.vy || 0, s0, s1], j);
    this.aPhys.array.set([o.gx || 0, o.gy || 0, o.drag || 0, Math.floor(Math.max(0, o.turb || 0)) + (o.seed ?? Math.random()) * 0.999], j);
    const c = o.color;
    this.aTint.array.set([c.r, c.g, c.b, o.intensity ?? 1], j);
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
  }
  flush(time) { // upload only the slots written this frame
    this.material.uniforms.uTime.value = time;
    if (this.hi < 0) return;
    for (const a of [this.aStart, this.aVel, this.aPhys, this.aTint]) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; }
    this.lo = Infinity; this.hi = -1;
  }
  clear() { this.aStart.array.fill(-1e6); this.lo = 0; this.hi = this.cap - 1; }
}
