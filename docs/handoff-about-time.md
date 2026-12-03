# Hand-off: About Time revamp (scene 3 of the scene-by-scene revision)

## Where things are

- Repo worktree: `.claude/worktrees/props-revamp-c53f58` (branch `claude/props-revamp-c53f58`, based on commit `7fc1669`).
- **Nothing is committed yet.** Changed files: `src/stage/heroes.js`, `src/assets/about-time-couple.webp`,
  `src/assets/about-time-umbrella.webp`, `src/stage/scenes.js`, `src/stage/engine2d.js`,
  `src/styles.css`, `index.html`, `docs/scene-revision-checklist.md`. The owner wants to review before committing, so
  don't commit unless they ask.
- `npm run build` passes. The Codex browser reported no console errors in the WebGL and forced 2D checks.
- The process every film follows is in `docs/scene-revision-checklist.md` (4 steps + tracker). About Time's row is
  already ticked.

## Run it

```bash
npm run dev            # http://localhost:5180 (vite)
```

- `?movie=about-time&dur=60` opens the film and holds it for 60 s. `&side=1` or `&side=-1` pins the couple to the
  right or left side.
- **Dev only:** run `window.__rewind()` in the console to fire the time-travel effect now, instead of waiting 9–13 s.
- The scene picker is the "SCENES" tab, top left (hover it). Use it to test the reel-change glitch between films.
- If you drive the page from a browser automation tool, the tab must be visible. A hidden tab pauses
  `requestAnimationFrame` and nothing moves.

## What was built (all in `src/stage/heroes.js`, section "3 About Time")

1. **`stormWedding`** is the scene: the view from under a wedding marquee in a storm.
   - Static backdrop, painted once and cached: storm sky, headland and lawn (`paintStormSky`). Clouds (`paintClouds`)
     scroll with the wind.
   - Drawn each frame: the scalloped valance, two festoon light strings, tent poles with ribbons, CPU rain streaks
     (3 depth layers), puddle ripples, tumbling petals, and sheet lightning.
   - **Every motion runs on one scene clock, `ABOUT.st`, advanced at speed `ABOUT.ts`.** The wind is a pure function
     of that clock (`windAt`, `gustAt`), so the whole storm can run backwards.
   - **Couple and umbrella:** `src/assets/about-time-couple.webp` and `src/assets/about-time-umbrella.webp`
     are transparent photoreal layers loaded once and mirrored for the left side. The couple leans with the
     wind and breathes with their feet planted. The lowered canopy draws behind them, and the shortened shaft
     draws in front to meet Tim's moving fist. `ABOUT_COUPLE_GRIP` and `ABOUT_UMBRELLA_GRIP` register the
     layers in source-image pixels. The browser checks covered both placements, WebGL, the forced 2D fallback,
     and the rewind.
2. **`timeRewind`** is the logo gimmick. It's drawn in the `.props` SVG (`index.html`, same viewBox as the logo) and
   it drives `ABOUT.ts`. Each jump runs: slow to a stop (0–0.6 s), rain hangs frozen, then run backwards
   (0.9–3.2 s) with a clock face of light whose hands whirl anticlockwise, light retracing the letters, and
   afterimages; then it snaps forward (3.2 s) with a flash and a spark burst. `dispose()` resets `ABOUT.ts = 1`
   and removes the SVG.
3. **Font:** Montserrat 300 with the names in 600 (`font.mix` in `scenes.js`), matching the poster's two-weight
   "aboutTime". `engine2d.js` `applyFont()` wraps the `mix.words` in `<b class="tag-mix">` and puts the plain text
   back for other films. Montserrat is added to the Google Fonts `<link>` in `index.html`; keep its
   `text=%23MeenToBeWithMi` subset.

## Small things left (pick any)

- [x] **Remove the unused `rimP` helper** in `heroes.js`.
- [x] **Umbrella readability:** the new canopy uses opaque wet fabric, visible ribs, and warm highlights to
      read against the storm sky.
- [x] **Check the snap flash on screen:** the WebGL preview showed the flash and sparks at the monogram as time
      snapped forward.
- [x] **Check the reel-glitch fringe on screen:** the browser showed red/cyan fringing on the two-weight hashtag
      when entering and leaving About Time, and on a direct load in forced 2D mode. The hashtag settled at
      Montserrat 300 with Meen and Mi at 600.
- [x] **Character realism:** the new transparent image adds natural expressions, wet fabric, and lighting
      matched to the marquee.

## Rules the owner cares about

- Work one film at a time and follow `docs/scene-revision-checklist.md`.
- Verify **visually in a real browser**, not only headless or by reasoning, especially the reel-change glitch.
- Logo gimmicks are light and VFX on the monogram, not props stuck on the letters.
- Anything that moves should move naturally (fall, drift, tumble), not just fade.
- Keep important things out from under the top studio line and the bottom "Now Showing" caption.
- Don't commit or push without being asked.

## Next film after this

Beauty and the Beast (`id: 'beauty-and-the-beast'`, heroes `rose` + `waltz`) is the next empty row in the tracker.
