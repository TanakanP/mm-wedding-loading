/* ------------------------------------------------------------------
   main.js — boots the screensaver and owns the ONE animation loop.

   Smoothness rules:
   • a single requestAnimationFrame loop drives both the 2D layer and
     the GPU compositor (no competing timers)
   • dt is clamped, so a hiccup never makes effects jump
   • everything is warmed up during loading (caches + shaders)
   • adaptive quality: if frames start missing, render resolution steps
     down (and creeps back up when there is headroom) instead of lagging
------------------------------------------------------------------- */
import '@fontsource/inter/300.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/playfair-display/400.css';
import '@fontsource/playfair-display/400-italic.css';
import '@fontsource/playfair-display/500-italic.css';
import './styles.css';
import * as stage from './stage/engine2d.js';
import { createCompositor } from './gpu/compositor.js';
import { startLab } from './lab.js';

const gpu = createCompositor(stage.cv);
if (gpu.gpu) { stage.useGpuGlow(); stage.setGpu(gpu.fx); }
if (stage.cfg.debug) { window.__gpu = gpu; window.__stage = stage; } // inspect from the console
const lab = gpu.gpu && new URLSearchParams(location.search).has('lab') ? startLab(gpu.fx) : null;

/* ---------- adaptive quality ---------- */
const Q = { scale: 1, min: 0.55, max: 1, refDt: 1 / 60, slow: 0, frames: 0, winT: 0, calm: 0, cool: 3 };
function applyQuality() {
  stage.setRenderScale(Q.scale);
  gpu.setSize(window.innerWidth, window.innerHeight, Q.scale);
}
function trackQuality(dt) {
  if (document.hidden) return;
  // learn the display's own frame interval (60 Hz, 120 Hz…) from good frames
  if (dt < Q.refDt * 1.3) Q.refDt += (dt - Q.refDt) * 0.05;
  if (Q.cool > 0) { Q.cool -= dt; return; }
  Q.frames++; Q.winT += dt;
  if (dt > Q.refDt * 1.6) Q.slow++;
  if (Q.winT < 2) return;
  const missed = Q.slow / Q.frames;
  if (missed > 0.08 && Q.scale > Q.min) { Q.scale = Math.max(Q.min, Q.scale - 0.12); Q.calm = 0; Q.cool = 2; applyQuality(); }
  else if (missed < 0.01) { if (++Q.calm >= 4 && Q.scale < Q.max) { Q.scale = Math.min(Q.max, Q.scale + 0.06); Q.calm = 0; Q.cool = 2; applyQuality(); } }
  else Q.calm = 0;
  Q.slow = Q.frames = Q.winT = 0;
}
window.addEventListener('resize', applyQuality);
// a film change can cost a frame or two (new art); don't let that lower the quality
stage.hooks.onCut = dir => { gpu.cut(dir); Q.cool = Math.max(Q.cool, 1.5); };
stage.hooks.onScene = sc => gpu.setMood(sc.mood); // each film's colour grade

/* ---------- boot: warm everything up, then fade the show in ---------- */
applyQuality();
stage.warmup();
gpu.warm();
document.body.classList.add('ready');

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let dt = (now - last) / 1000; last = now;
  if (!(dt > 0)) return;      // duplicate timestamp
  if (dt > 0.1) dt = 0.1;     // tab was hidden / long hiccup: never jump
  // quality first: a resolution change resizes (and so wipes) both canvases, which must happen
  // BEFORE this frame is drawn — resizing after the render put one black frame on screen each time
  trackQuality(dt);
  if (lab) lab.update(dt); else stage.frame(dt);
  gpu.render(dt);
  if (stage.cfg.debug) stage.stats.extra = ` · ${gpu.info()} · q ${Q.scale.toFixed(2)}`;
}
requestAnimationFrame(t => { last = t; requestAnimationFrame(loop); });
