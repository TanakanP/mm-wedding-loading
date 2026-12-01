# #MeenToBeWithMi — cinematic idle screen

A full-screen wedding screensaver. The NT monogram and the hashtag sit in the centre, inside letterbox
bars. Every 20–30 seconds a random film from the shortlist plays its own big signature effect, and its
title shows in the bottom bar as "Now Showing". All 34 films play once, in random order, before any
repeats.

Built with **Vite + Three.js + postprocessing**, hosted on **Vercel**.

## Develop

```bash
npm install
npm run dev        # http://localhost:5180
npm run build      # production build into dist/
npm run preview    # serve the production build on http://localhost:5181
```

## Deploy (Vercel)

Import the GitHub repository in Vercel. It detects Vite from `vercel.json`, so there is nothing to
configure. Or, from this folder, run `npx vercel` for a preview and `npx vercel --prod` for production.
Built assets get long-lived cache headers, so after the first visit the screen loads from cache.

## Running it at the venue

Open the site in Chrome, then click anywhere or press **F** for full screen (this also keeps the screen
awake).

| Key | Action |
| --- | --- |
| **F** / click | Full screen on/off (also keeps the screen awake) |
| **→** / **N** | Next film |
| **←** / **P** | Previous film |
| **Space** | Hold the current film (stop rotating) |
| **C** | Show or hide the "Now Showing" caption |
| **L** | Show or hide the letterbox bars |

The mouse cursor hides itself after 2.5 s.

## URL options

Add these to the address, e.g. `/?movie=coco&dur=25`:

- `movie=<id or number>`: start with a given film (`coco`, `super-mario`, or `24`)
- `dur=25`: fixed seconds per film. `min=20&max=30` (the default) picks a random length between the two.
- `caption=0`: no captions. `letterbox=0`: no bars.
- `debug`: shows fps, particles, current film, GPU buffer size and the adaptive quality level.
- `lab`: a test bench for the GPU building blocks (fire, flames, sparks, smoke, glows, lightning), with
  no films or logo. Use it when tuning an effect.

## How it renders

- `src/main.js`: the single animation loop and **adaptive quality**. If frames start missing, the render
  resolution steps down; it creeps back up when there is headroom.
- `src/stage/`: the scheduler, captions, controls and the 34 film effects (`heroes.js`). They currently
  draw into an offscreen 2D canvas.
- `src/gpu/compositor.js`: uploads that canvas to WebGL every frame and finishes it with one merged
  post-processing chain (chromatic aberration, bloom, light leaks between films, projector flicker,
  vignette and film grain). Shaders and effect caches are warmed up during loading, so a film's first
  appearance doesn't stutter. Without WebGL it falls back to the plain 2D canvas.
- `src/gpu/fx/`: the GPU effects toolkit that film effects receive as `A.gpu`:
  - **particles**: fire, glow, spark and smoke, simulated in the vertex shader, thousands per draw call
  - **flame**: a volumetric shader fire with licking tongues
  - **lightning**: HDR ribbons with branches and flicker

  All of them use the same CSS-pixel coordinates as the 2D layer, and output HDR light so the bloom
  makes it glow. Sinners' bonfires are the first effect built on it; every film keeps its 2D version
  as the no-WebGL fallback.
- `src/styles.css` + `index.html`: logo, hashtag, letterbox and captions as HTML on top. Their
  animations only change opacity or transform, so they never trigger a repaint.

Roadmap: phase 3 ports the remaining film effects onto the GPU toolkit, starting with the fire,
lightning and spark-heavy ones (Goblet of Fire, Back to the Future, D&D, Edge of Tomorrow, Masters of
the Universe, Endgame's portal, Thor).
