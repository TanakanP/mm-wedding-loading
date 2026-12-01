/* ------------------------------------------------------------------
   compositor.js — the WebGL side.

   Phase 1 bridge: the 2D layer (stage/engine2d.js) draws into an
   offscreen canvas; every frame we upload it as a texture and finish
   the picture on the GPU with one merged post-processing chain:
     chromatic aberration → bloom → light leak + projector flicker
     → vignette → film grain.
   Later phases render the film effects natively in WebGL and feed the
   same chain, so the "camera look" lives in one place.

   No WebGL? We fall back to showing the 2D canvas directly.
------------------------------------------------------------------- */
import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, Effect, BlendFunction,
  BloomEffect, ChromaticAberrationEffect, VignetteEffect, NoiseEffect,
} from 'postprocessing';
import { createFx } from './fx/index.js';

/* Per-film colour grade (the film's mood) + light leak between reels + projector flicker, in one shader.
   Grading happens in display space: exposure → saturation → contrast → lifted blacks → split toning
   (shadows pushed toward one colour, highlights toward another — the classic teal/orange, sepia, neon…). */
const gradeFrag = /* glsl */ `
uniform float leak;      // 0 → 1 progress of the current leak (0 = none)
uniform float dir;       // −1 / 1: direction it sweeps
uniform float flicker;   // 0 … 0.05 brightness dip
uniform float uExposure, uSat, uContrast, uLift, uSplit;
uniform vec3 uShadow, uHigh; // split-tone colours, 0.5 grey = neutral

float blob(vec2 d, vec2 r) { return exp(-dot(d / r, d / r)); }

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 p = pow(max(inputColor.rgb * uExposure, 0.0), vec3(1.0 / 2.2));
  float l = dot(p, vec3(0.2126, 0.7152, 0.0722));
  p = mix(vec3(l), p, uSat);
  p = (p - 0.5) * uContrast + 0.5;
  p = p + uLift * (1.0 - p);
  float w = smoothstep(0.05, 0.85, l);
  p += (mix(uShadow, uHigh, w) - 0.5) * uSplit;
  vec3 c = pow(max(p, 0.0), vec3(2.2));
  if (leak > 0.0 && leak < 1.0) {
    float a = smoothstep(0.0, 0.35, leak) * (1.0 - smoothstep(0.35, 1.0, leak));
    float cx = 0.5 + dir * (leak - 0.5) * 1.1;
    vec3 lk = vec3(1.0, 0.36, 0.10) * blob(uv - vec2(cx - dir * 0.10, 0.50), vec2(0.30, 0.55))
            + vec3(1.0, 0.80, 0.52) * 0.85 * blob(uv - vec2(cx + dir * 0.05, 0.62), vec2(0.17, 0.32))
            + vec3(0.85, 0.12, 0.30) * 0.60 * blob(uv - vec2(cx - dir * 0.22, 0.28), vec2(0.22, 0.42));
    c = 1.0 - (1.0 - c) * (1.0 - clamp(lk * a * 0.55, 0.0, 1.0)); // screen blend
  }
  c *= 1.0 - flicker;
  outputColor = vec4(c, inputColor.a);
}`;

const MOOD_DEFAULT = { exposure: 1, sat: 1, contrast: 1, lift: 0, split: 0, shadow: '#808080', high: '#808080', bloom: 1.1, threshold: 0.5, grain: 0.14, vignette: 0.62 };

class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', gradeFrag, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ['leak', new THREE.Uniform(0)], ['dir', new THREE.Uniform(1)], ['flicker', new THREE.Uniform(0)],
        ['uExposure', new THREE.Uniform(1)], ['uSat', new THREE.Uniform(1)], ['uContrast', new THREE.Uniform(1)], ['uLift', new THREE.Uniform(0)], ['uSplit', new THREE.Uniform(0)],
        ['uShadow', new THREE.Uniform(new THREE.Vector3(0.5, 0.5, 0.5))], ['uHigh', new THREE.Uniform(new THREE.Vector3(0.5, 0.5, 0.5))],
      ]),
    });
  }
}

/* a mood as plain numbers, with colours in display space (no colour management: they are grade offsets) */
function moodVector(m = {}) {
  const o = Object.assign({}, MOOD_DEFAULT, m);
  const col = h => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  return [o.exposure, o.sat, o.contrast, o.lift, o.split, ...col(o.shadow), ...col(o.high), o.bloom, o.threshold, o.grain, o.vignette];
}

/* the old CSS projector flicker, as a 5-second step pattern */
const FLICKER = [[0.07, 0.035], [0.08, 0], [0.31, 0.02], [0.32, 0], [0.57, 0.045], [0.58, 0.01], [0.59, 0], [0.83, 0.025], [0.84, 0]];
function flickerAt(t) {
  const u = (t % 5) / 5; let v = 0;
  for (const [k, val] of FLICKER) if (u >= k) v = val;
  return v;
}

function webglOK() {
  if (new URLSearchParams(location.search).has('nogl')) return false; // ?nogl: test the 2D fallback
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

export function createCompositor(source) {
  if (!webglOK()) return fallback(source);

  const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance', antialias: false, stencil: false, depth: false, alpha: false });
  renderer.setClearColor(0x000000, 1);
  renderer.domElement.id = 'stage';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  document.body.prepend(renderer.domElement);

  // one scene in CSS pixels, y down (same space as the 2D layer): the 2D picture is a full-screen
  // quad at the back, GPU effects (fire, sparks, lightning…) are drawn over it in HDR
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, 1, -10, 10);
  // DoubleSide: the quad is flipped (scale.y < 0) for the y-down camera, which reverses its winding
  const material = new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  quad.frustumCulled = false; quad.renderOrder = -1;
  scene.add(quad);
  const fx = createFx(scene);

  let tex = null, texW = 0, texH = 0;
  function syncTexture() { // a canvas that changed size needs a fresh GPU texture
    if (tex && texW === source.width && texH === source.height) return;
    tex?.dispose();
    tex = new THREE.CanvasTexture(source);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    texW = source.width; texH = source.height;
    material.map = tex; material.needsUpdate = true;
  }

  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.5, luminanceSmoothing: 0.3, intensity: 1.1, radius: 0.72 });
  const aberration = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0.0009, 0.0006), radialModulation: true, modulationOffset: 0.3 });
  const grade = new GradeEffect();
  const vignette = new VignetteEffect({ offset: 0.3, darkness: 0.62 });
  const grain = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
  grain.blendMode.opacity.value = 0.14;
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new EffectPass(camera, aberration)); // convolution effects need their own pass
  composer.addPass(new EffectPass(camera, bloom, grade, vignette, grain));

  let lost = false, time = 0, leakT = -1;
  const mood = moodVector(), moodTarget = moodVector();
  function applyMood() {
    const u = grade.uniforms, [ex, sat, con, lift, split, sr, sg, sb, hr, hg, hb, bl, th, gr, vg] = mood;
    u.get('uExposure').value = ex; u.get('uSat').value = sat; u.get('uContrast').value = con; u.get('uLift').value = lift; u.get('uSplit').value = split;
    u.get('uShadow').value.set(sr, sg, sb); u.get('uHigh').value.set(hr, hg, hb);
    bloom.intensity = bl; bloom.luminanceMaterial.threshold = th; grain.blendMode.opacity.value = gr; vignette.darkness = vg;
  }
  applyMood();
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
  renderer.domElement.addEventListener('webglcontextrestored', () => { lost = false; tex?.dispose(); tex = null; syncTexture(); });

  return {
    gpu: true,
    renderer,
    fx,
    setSize(w, h, scale) {
      camera.left = 0; camera.right = w; camera.top = 0; camera.bottom = h; camera.updateProjectionMatrix();
      quad.scale.set(w, -h, 1); quad.position.set(w / 2, h / 2, 0); // −h: canvas rows run downwards
      // the source art is capped at 2560 px wide, so post effects above that only cost frames (matters on 4K TVs)
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, 2560 / Math.max(1, w)) * scale);
      renderer.setSize(w, h, true);
      composer.setSize(w, h);
    },
    /* compile every shader before the show starts (no first-frame hitch) */
    warm() { syncTexture(); renderer.compile(scene, camera); composer.render(0); },
    cut(d) { leakT = 0; grade.uniforms.get('dir').value = d; },
    /* ease toward a film's grade over ~2.5 s */
    setMood(m) { moodVector(m).forEach((v, i) => { moodTarget[i] = v; }); },
    render(dt) {
      if (lost) return;
      time += dt;
      syncTexture(); tex.needsUpdate = true;
      if (leakT >= 0) { leakT += dt / 3.4; if (leakT >= 1) leakT = -1; }
      grade.uniforms.get('leak').value = Math.max(0, leakT);
      grade.uniforms.get('flicker').value = flickerAt(time);
      const k = Math.min(1, dt * 1.2); for (let i = 0; i < mood.length; i++) mood[i] += (moodTarget[i] - mood[i]) * k;
      applyMood();
      fx.update(dt);
      composer.render(dt);
    },
    info() { const s = new THREE.Vector2(); renderer.getDrawingBufferSize(s); return `${s.x}×${s.y} · ${fx.stats()}`; },
  };
}

/* no WebGL: put the 2D canvas on screen as-is */
function fallback(source) {
  source.id = 'stage';
  document.body.prepend(source);
  document.body.classList.add('no-gpu');
  return { gpu: false, fx: null, setSize() {}, warm() {}, cut() {}, setMood() {}, render() {}, info: () => '2D fallback' };
}
