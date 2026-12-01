# #MeenToBeWithMi — cinematic idle screen

A full-screen wedding screensaver. The NT monogram and the hashtag sit in the centre, inside letterbox
bars. Every 20–30 seconds a random film from the shortlist plays its own particle animation, and its
title shows in the bottom bar as "Now Showing". All 34 films play once, in random order, before any
repeats.

## Running it at the venue

Double-click `index.html` (Chrome is best). Then click anywhere, or press **F**, for full screen.
You don't need a server or internet. Without internet the titles fall back from Playfair Display to Georgia.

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

Add these to the address, e.g. `index.html?movie=coco&dur=25`:

- `movie=<id or number>`: start with a given film (`coco`, `super-mario`, or `24`)
- `dur=25`: fixed seconds per film. `min=20&max=30` (the default) picks a random length between the two.
- `scale=1.35`: size of the props. `density=1.6`: how many particles.
- `caption=0`: no captions. `letterbox=0`: no bars.
- `debug`: shows fps, particle count and the current scene.

## Files

- `js/scenes.js`: one entry per film (props, motion, colour tint, effects). Edit this to tune a film.
- `js/shapes.js`: the hand-drawn vector props (mushroom, snitch, d20, sheep…).
- `js/engine.js`: particle engine, effects (rain, lightning, web-zips, claw slashes, glitch…) and scheduler.
- `css/style.css`: logo, hashtag, letterbox, film grain, light leaks.
