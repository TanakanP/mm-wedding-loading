/* Shared GLSL snippets for the GPU effects. */

/* value noise + fractal brownian motion (cheap, smooth, tileless) */
export const NOISE = /* glsl */ `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = r * p * 2.02 + 17.1; a *= 0.5; }
  return s;
}`;

/* 4-stop colour ramp: c0 (t=1, hottest) … c3 (t=0, coolest) */
export const RAMP = /* glsl */ `
vec3 ramp4(float t, vec3 c0, vec3 c1, vec3 c2, vec3 c3) {
  t = clamp(t, 0.0, 1.0);
  if (t > 0.66) return mix(c1, c0, (t - 0.66) / 0.34);
  if (t > 0.33) return mix(c2, c1, (t - 0.33) / 0.33);
  return mix(c3, c2, t / 0.33);
}`;
