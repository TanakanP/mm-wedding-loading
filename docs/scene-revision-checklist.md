# Scene revision checklist

The baseline every film gets in the scene-by-scene revision. Work one film at a time, check every item in the
running page (`?movie=<id>&dur=60`), and tick it off in the tracker at the bottom.

## 1. Revise the scene's components

- [ ] Compare the scene against reference stills from the film. Fix the hero prop's shape, materials and colours
      (`src/stage/heroes.js`, the film's `def(...)`), and the scene's layers and `fx` list (`src/stage/scenes.js`).
- [ ] Keep props at a believable size for the full-screen frame. They may run off the edge (like the goblet's
      pedestal) instead of shrinking to fit.
- [ ] Anything that moves should move naturally: no plain fades where something would really fall, drift, tumble
      or blow away.
- [ ] Nothing important sits under the overlaid text (the studio line at the top, "Now Showing" at the bottom).

## 2. Hashtag font matches the film

- [ ] Find the film's poster/title lettering. Use the real typeface or a known fan font of it (Goblet of Fire uses
      "Harry P"); fall back to the closest Google Font only if neither exists.
- [ ] Self-host fonts that aren't on Google Fonts in `public/fonts/` with an `@font-face` at the top of
      `src/styles.css`. Google Fonts go in the `<link>` in `index.html` (keep the `text=%23MeenToBeWithMi` subset).
- [ ] Set the scene's `font: { family, style, weight, size, spacing, case }` in `scenes.js`, always with a fallback
      stack. Tune `size` so the hashtag's visual weight matches the other films.
- [ ] Check the hashtag and logo don't shift position compared with other films.

## 3. The reel-change glitch still plays

- [ ] Open a different film first, then switch to this one with the scene picker. The hashtag must jitter,
      fringe red/cyan and flicker, and cut to the new font mid-glitch.
- [ ] Switch away from this film too, and check the glitch plays on the way out.
- [ ] Load the page straight on this film (`?movie=<id>`): the hashtag rises in the default lettering, then
      glitch-cuts to this film's font about 4.4 s after load.
- [ ] Check in a real browser (the app's browser pane), not only headless: a heavy first frame or a late font
      can hide the glitch there.

## 4. Logo gimmick

- [ ] One signature effect from the film, done as light and VFX on the monogram, not a prop worn by the letters.
- [ ] Effects that sit ON the letters go in the `.props` SVG in `index.html` (or are built into it by the
      film's `def`), which shares the logo's viewBox `-30 -30 1290 1150`. Useful anchor points:
      - N's left tail (inner curl tip): (235, 605)
      - T's right tail (crossbar flick): (1222, 460)
      - where the T threads through the N: (705, 497)
- [ ] Effects that roam the scene (particles, souls) go on the scene canvas; use `A.burst` / `A.gpu.emit` for
      sparks.
- [ ] It fires on a timer (first about 4–5 s into the scene, then every 8–13 s), only once the scene has faded
      in, and cleans up after itself when the scene ends.

## Tracker

| Film | 1. Components | 2. Font | 3. Glitch | 4. Logo gimmick |
| --- | --- | --- | --- | --- |
| Notting Hill | ✅ door | ✅ Sorts Mill Goudy | ✅ | ✅ heartbeat + spark + love wave |
| Harry Potter and the Goblet of Fire | ✅ goblet, slips | ✅ Harry P | ✅ | ✅ Priori Incantatem beams + blue souls |
| About Time | | | | |
| Beauty and the Beast | | | | |
| Back to the Future | | | | |
| Spider-Man 2 | | | | |
| Spider-Man: Brand New Day | | | | |
| Mr. & Mrs. Smith | | | | |
| Avengers: Endgame | | | | |
| Everything Everywhere All at Once | | | | |
| Barbie | | | | |
| The Super Mario Bros. Movie | | | | |
| Zootopia 2 | | | | |
| Pokémon Detective Pikachu | | | | |
| Jumanji: Welcome to the Jungle | | | | |
| Puss in Boots: The Last Wish | | | | |
| Masters of the Universe | | | | |
| Dungeons & Dragons: Honor Among Thieves | | | | |
| Transformers | | | | |
| Edge of Tomorrow | | | | |
| The Odyssey | | | | |
| Project Hail Mary | | | | |
| Sinners | | | | |
| Coco | | | | |
| Lilo & Stitch | | | | |
| Deadpool & Wolverine | | | | |
| John Wick | | | | |
| Thor: Love and Thunder | | | | |
| Hoppers | | | | |
| Toy Story 5 | | | | |
| Guardians of the Galaxy Vol. 3 | | | | |
| Kung Fu Panda 4 | | | | |
| The Mitchells vs. the Machines | | | | |
| The Sheep Detectives | | | | |
