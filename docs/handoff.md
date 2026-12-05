# Hand-off: scene-by-scene revision of the 23-film reel

Supersedes `docs/handoff-about-time.md` (kept for its About Time notes). The summary below is current. The sections after
"Detailed log" are the step-by-step history, oldest first.

## Summary (as merged into `threejs` and `main`)

**What this work is.** Each film's scene, hashtag font, glitch and logo gimmick were revised one by one on the Vite +
Three.js build (2D canvas heroes in `src/stage/heroes.js`, scene config in `src/stage/scenes.js`, GPU effects in `src/gpu/`).
The process and tracker are in `docs/scene-revision-checklist.md`.

**Status per film** (tracker wording):
- **Approved:** Notting Hill, Everything Everywhere All at Once, Masters of the Universe (latest artwork fix from another
  agent included), Dungeons & Dragons, Edge of Tomorrow, Sinners, Coco, Toy Story 5.
- **In review after the owner's batch notes:** Goblet of Fire (brighter), About Time (golden evening, no rain or umbrella,
  bronze clock gimmick), Beauty and the Beast (golden-hour ballroom), Back to the Future (dawn, "#" restored), Spider-Man 2
  and Spider-Man: Brand New Day (daytime), Endgame (bright evening), Barbie, Super Mario and Zootopia 2 (bright logo glow;
  Zootopia JPosters font on Zootopia 2), Puss in Boots (crystal Wishing Star ground), The Odyssey (strung bow plays itself,
  no hands, new grip, limbs attached centrally).
- **Drafts:** Project Hail Mary (draft 4), Lilo & Stitch (draft 4: morning beach, surfboard with lei, Buka Bird font),
  Hoppers (draft 2).

**Shared pieces worth knowing:**
- `bright: true` on a scene hides the dark `.halo`. Every bright scene adds `['brightLogo', {glow, ink}]` (a screen-blended
  daylight glow behind the monogram, plus a soft ink drop-shadow). It re-sets its filter if another effect borrowed it.
  Bright now: About Time, Barbie, Super Mario, Zootopia 2, Lilo & Stitch, Spider-Man 2, Spider-Man: Brand New Day, Edge of Tomorrow.
- Hashtag fonts: `font.hash` sets the "#" alone in another font. It now also works with `font.text` when the text starts
  with "#" (Back to the Future). Self-hosted fonts are declared in `src/styles.css` and live in `public/fonts/`.
- `paintDaySky` and `paintCityRowDay` (daytime New York) are behind the `{ day: true }` option of `trainFight` / `spiderSense`.
- Dev hooks follow `window.__x()` / `__xHold(bool)` / `__xS()` (for example `__rewind`, `__bow`, `__bowAt`, `__roar`, `__coco`, `__blues`).
- Every changed scene was checked at 60 fps, with a clean console and logo top 237.4 (the logo never shifts). `vite build` passes.

**Next: seven new films (reel 24–30, pack 37/38/39/42/43/44/50).** Plan, scene options, font candidates and the
definition of done are in `docs/plan-films-24-30.md`; tracker rows added as "not started".

**Open points for the owner:**
- The MOTU fix adds `memeSlot` with `src/assets/motu-meme.webp`, a cartoon He-Man image: a copyrighted character, unlike
  the rest of the reel. Keep or swap is the owner's call.
- Hashtag ink outside the ~265–280 px target, left as they were: Spider-Man 2 327, Barbie 291, Beauty and the Beast 300, Endgame 206.
- Licences: Buka Bird and Zootopia JPosters are fan-made freeware (non-commercial). Fine for a private wedding screen; not for resale.

## Detailed log

## Progress

Approved: Notting Hill, Goblet of Fire, About Time, Beauty and the Beast, Back to the Future, Spider-Man 2,
Spider-Man: Brand New Day, Avengers: Endgame, Everything Everywhere All at Once, Barbie.

Mario: **approved**. Barbie: the Dreamhouse rooftop "B" now reads "MiMeen" (owner's request).
Zootopia 2: **approved** (couple at 0.8 × train height on the front car, no veil; Nick and Judy themselves declined).
Detective Pikachu and Jumanji were **removed** from the reel at the owner's request (scene entries, tracker rows and their
props `pokeball`, `vines`, `pikachu`, `jumanjiBoard`); the reel is now 31 films.
**Puss in Boots: The Last Wish: approved.** The starry-valley draft (`wishValley`) was dropped because it didn't read as the film. The owner chose instead
the final duel's ring of fire, with a rapier and a reaper's scythe lying on the ground. Draft 1 is `flameDuel` (heroes.js, `paintDuelGround`,
`paintRapier`, `paintScythe`, `ringAt`). It has 19 pairs of GPU flames along a perspective ring: low and far behind the caption, tall at the frame edges.
It also has embers, smoke, a burning base line and firelight flicker. About every 7–11 s the ring roars up (dev hook `window.__roar()`).
The flame shader gained an opt-in `foot` option (ragged soft base); the default 0.08 leaves the other fire films unchanged. 60 fps, logo top 237.4.
Draft 2 (owner's stills): the fire is now the film's magenta (`PINK`/`CRIMSON` flame colours, pink embers and ground light), the sky is a bright starry
night, and the scythe became a sickle (`paintSickle`: black ridged grip, steel ferrule, socket block with a red stone, C-shaped speckled blade with a
pink bevel and eight engraved X tally marks). Mood: blue shadows, pink highlights.
Draft 3: the wall is taller (0.24–0.8 × picture height) with its base on the hashtag's baseline, so the hashtag stands in front of it.
Font: Berkshire Swash (Astigmatic, Google Fonts, SIL OFL; `public/fonts/berkshire-swash.ttf` with its licence beside it), size 1.0, ink 265 px.
Draft 4: a denser, taller wall (33 flame pairs, 0.32–1.02 × picture height, lower alpha each) and one cavalier boot
(`paintCavalierBoot`: folded bucket cuff, spur strap and rowel, magenta rim light) standing forward-left, clear of the fire.
Draft 5: the sky repainted smooth: a multi-stop blue gradient, a soft Milky Way with dust lanes (own layer, blurred once, screened in),
airglow, 2,600 varied stars, and a fine dither over the sky so the gradient never bands. All cached; 60 fps, logo top 237.4. `paintRidge` was restored after the Jumanji removal (another film uses it). Awaiting the owner's visual notes.

## How the owner likes each film done

1. Propose 3–4 iconic scenes from the film as a question card, one marked recommended. Build nothing first.
2. Build a draft, check it in the browser pane at 1440×810, and report briefly.
3. Iterate on their short visual notes, one round at a time, re-checking in the browser each round.
   They sometimes send a still from the film to match. Match its look closely.
4. Font: search for the film's title font or a fan font, then ask. The owner downloads it and sends the path
   (a `.otf`/`.ttf`, or a zip: unzip it in the scratchpad, `chmod -R u+r` it, read any licence file, then copy the
   font into `public/fonts/`). Add an `@font-face` at the top of `src/styles.css`, then set `font: {…}` on the film.
5. When they say "passed", mark the tracker row "(approved)" and go straight to the next film's scene question.

## What changed this session

- **Endgame**: hashtag size 1.0. `.tag-text` now has a fixed `height` (styles.css), so no film's font
  (e.g. Endgame's Arial Black "#") can stretch the line and nudge the logo up. Logo top is 237.4 px at 1440×810
  in every film. Use it as the check.
- **Everything Everywhere** (`everythingBagel` + `verseJump` in heroes.js): a slate bagel after the owner's still,
  a small hole glinting behind the monogram (centre shaded so the logo reads), black flakes in orbit, a dim
  storm, and up to five multiverse shards (never the same universe twice). Font: The Slug and Lion, size 1.12.
- **Barbie** (`barbieland` + `hiBarbie`): Barbieland at 9 am, sunlit Dreamhouses, pool, swaying palms. The slide
  was removed at the owner's request. Its static shadows are painted once into a cached layer (blurring them per
  frame cost too much). Font: "Barbie Font" (FontSpace, freeware non-commercial), size 0.85.
- **New per-film option**: `font.color` and `font.shadow` (engine2d.js `applyFont`) colour a film's hashtag.
  Barbie uses hot pink with a white glow, so the script reads on a bright set.
- **Brand New Day fix**: the web's own clock `ts` was never advanced, so the web never spun up and the sense
  never fired. `update()` now advances it (heroes.js `spiderSense`).

## Checking a film

- Dev server: `npm run dev` (port 5180). It is often already running from this worktree.
  `.claude/launch.json`'s `screensaver-props` (port 5183) refuses to start while 5180 is up.
- `?movie=<id>&dur=60` holds one film. The SCENES tab, top left, is the picker; clicking a list item switches films.
- Dev hooks fire a gimmick now: `window.__verse()` (EEAAO), `window.__barbie()` (Barbie), `window.__rewind()` (About Time).
- **The browser pane must be visible.** When it's hidden, requestAnimationFrame drops to about 5 fps: animations
  stall, a glitch shows few frames, and the scene can look as if it never started. Bring the pane forward first.
- Glitch check: from the previous film, poll `.hashtag.reel` and the `.tag-text` font family with a rAF loop
  while clicking the picker item. A healthy cut shows about 44 reel frames, with the font swapping mid-glitch.
  Do it both ways, plus a direct load (Playfair first, the cut at about 4.6 s).
- Hashtag size: measure the `.tag-text` ink width with a Range. The other films sit at about 260–300 px wide.

## Mario status (draft 1 shown, awaiting the owner's visual notes)

- Scene chosen: **Mushroom Kingdom day**. Rainbow Road was built first and rejected as too heavy (per-frame 3D road ran about 21 fps). Don't redo per-frame 3D.
- `scenes.js` entry: `fx: [['mushroomKingdom'], ['marioWorld', { side: 1 }], ['starPower']]`, font Gamtex, default hashtag colour.
- `mushroomKingdom` (heroes.js, with `paintCastle`, `tree`, `paintMushroomKingdom`): all heavy art painted once into the cached `world` layer
  (sky, haze, lit hills, Peach's castle, tree lines, grass blades, flowers, bokeh). Per frame: clouds, sun shafts, motes, lens ghosts.
- `starPower` (logo gimmick): a Super Star arcs in from a bottom corner, flashes, the letters go rainbow with sparkles, then settle to gold.
  Dev hook `window.__star()`. Cast every 8–13 s.
- Font: Gamtex (FG Studios, free for personal use), supplied by the owner, `public/fonts/gamtex.ttf`, `@font-face` in styles.css, size 0.9.
- Old `powerStar` hero is now unused (still in the file). `marioWorld` (pipe, mushroom, `?` blocks, coins) is reused as is.
- **Owner's standing bar: VFX-realistic quality** on backgrounds and components (memory: feedback-vfx-quality).
- Props upgraded (draft 2): `marioWorld` now paints a glossy lit pipe (rim, dark mouth, wear, grass over the base), bevelled gold `?` blocks
  with rivets, a minted coin with a visible edge as it flips, and a realistic red toadstool (`paintToadstool`: warts, gills, ringed stem;
  no cartoon face) that rises from inside the pipe mouth. All cached; 60 fps in the DevTools browser. Logo top 237.4 px.
- Draft 3 (owner's notes): sun rays removed; clouds now `softCloud` (Mario only; Barbie keeps `cumulus`), smooth rounded and blurred once;
  mushroom restyled as a chunky glossy game-style one (big round white spots, no face); castle now stands on a broad hilltop
  terrace with a stone retaining wall, centre steps, a path down the slope, shrubs and trees on the shoulders. 60 fps, logo top 237.4.
- Draft 4: coins rise from behind the block and vanish in a sparkle just past the top of their arc (above the blocks).
  Trees/shrubs now use `foliage()` (sun-shaded leaf clusters, broken edge, contact shadow; trees painted alone then hazed).
  `paintCastle` rewritten: per-block stone tones, scalloped shingles, eave shadows, gilded finials, framed glazed windows,
  pennants, voussoir arch and a planked iron-banded door. Still 60 fps, logo top 237.4.
- Draft 5: trees removed (`tree()` unused now); `tuft()` grass clumps across the far field (700) and the meadow (1400), cached.
  Owner asked for Mario's cap on the mushroom: not drawn (character costume); an original hat was offered instead.
- Not done: hashtag ink 251 px (slightly under the 260–300 range);
  the reel-change glitch check (picker cuts both ways + direct load); logo-top check after the rewrite (237.4 px expected);
  frame-rate check; tracker row; owner's visual notes.

## Testing gotcha added this session

- The in-app Browser pane throttles the page to 1–6 fps whenever the Claude window is covered, even after `show_pane`/`tabs_select`.
  When that happens, check looks in headless Playwright (`browser_navigate`, wait 25–30 s for the software-GL fade-in, `browser_take_screenshot`)
  and say that frame rate could not be measured.

## Reel trimmed again (after Puss)

At the owner's request, reels 16, 23, 24, 28, 30 and 31 were **removed**: Transformers, Deadpool & Wolverine, John Wick,
Guardians of the Galaxy Vol. 3, The Mitchells vs. the Machines and The Sheep Detectives. Their scene entries, tracker rows, `SD` sides
(`tf`, `jw`, `sh`) and their own effects and helpers in heroes.js are gone (`allspark`, `robot`, `clawSlash`, `dpw`, `coin`, `continental`,
`hyperspace`, `walkman`, `doodle`, `palBots`, `magnifier`, `sheepDetective`). Shared effects (`neonRain`, `bokehCity`, `ash`, `stars`, `motes`) stay.
The reel is now **25 films**; all 25 load with no console errors (checked one by one) and number 01–25.
**Next: Masters of the Universe** (reel 14): propose its scenes.

## Masters of the Universe (reel 14), draft 1

Grayskull-in-the-storm was started, then the owner switched to **the Power Sword raised**. Scene: `powerSky` (heroes.js; `PSW`, `holeAt`,
`fbmField`, `paintStormDeck`, `paintPowerSky`, `paintPowerLand`) plus the existing `powerSword`, which gained options (`size`, `top`, `k`, `every`,
`first`, `flood`). The storm deck is a lit fBm cloud texture computed once at a third of full size: torn open above the sword, lit on the side facing the tear.
A column of light falls on the blade. Lightning strikes it every 6–9 s; with `flood`, arcs run into the monogram and the letters flood violet-white
(SVG overlay `fx-grayskull`), and rings of energy ripple out (`PS_STRIKE` counter links sword → sky). Rain via `neonRain`. Dev hook `window.__power()`.
60 fps, logo top 237.4. The old `grayskull` def is unused now. Awaiting the owner's notes.
Draft 2 (owner's notes): a much brighter night (blue-violet gradient, 1,600 stars through the gaps, clouds lit brighter); the blade
repainted as polished steel (bevels, raised ridge, sky reflection, fuller, specular line, edge glints, violet-lit runes; `wide` option);
god rays fan from the tear, an aura hugs the blade, motes rise round it. New `memeSlot` effect on the left: a soft oval window on a
drifting rainbow backdrop with twinkling sparkles and a sway/bob loop (`period`). It draws `/art/heman.png` (transparent PNG,
bottom-anchored) once the owner supplies it in `public/art/`; until then a neutral grey stand-in labelled ARTWORK. The character itself
was not drawn (copyrighted character); the owner will supply their own artwork.
Font: hashtag set in **Metal Lord** (Typodermic, DaFont lists it as public domain; `public/fonts/metal-lord.otf`, `@font-face` in
styles.css), `size: 1.15` → ink ≈ 278 px. Awaiting the owner's notes or pass.
Draft 3 (owner's note "remove cloud and light at sword tip"): the storm deck is gone (`fbmField`/`paintStormDeck` deleted), along with the
bright tear above the tip, the god rays, the light column and the sheet lightning (which only lit clouds). What's left is the clear bright starfield,
the blade aura, the gem glow, rising motes and the strike rings and bolts. 60 fps, logo top 237.4.

## Unattended batch (owner asleep): reels 15–18, then 22–25

The owner asked for drafts without approval rounds: pick the scene I recommend, do every checklist step except the font, log choices
here so they can redirect in the morning. MOTU was passed first (tracker row approved).

### 15 Dungeons & Dragons: Honor Among Thieves, draft 1
Chosen: **the High Sun Games maze in Neverwinter at golden hour** (the film's arena set piece; a fresh look after Puss's fire).
Alternatives I passed over: Themberchaud's lair (fire again), the Underdark, the Helm of Disjunction / tablet prop shot.
`neverwinterMaze` (heroes.js, near the end): pinhole projection `mazeGeo`, a seeded backtracker maze `mazeSegs` (cached once), each wall a
box drawn far→near with sun/ambient/haze shading, long shadows (one mask, multiply). Layers: `back` (sky, sun, castle, crowd stands,
sand + static shadows) → banners (per frame) → `rays` → `far` walls → one row of walls drawn per frame (`MZ.kd`; 3 sections sink and
rise, dust) → `near` walls → `veil` (darkens under logo and caption). Gimmick: a d20 of red light (icosahedron, `D20_REST` lands face
"20" upright), then `letterGlow('fx-nat20')` flares the letters red-hot. New shared helpers: `logoMap()` (viewBox → screen) and
`letterGlow()` (SVG halo + fill on the letters). Dev hooks: `__nat20()`, `__d20()`, `__d20hold = age`, `__maze()`. 59–60 fps.
Gotcha: pale yellow light on this orange scene reads green (simultaneous contrast); the die uses saturated red-orange instead.

### 16 Edge of Tomorrow, draft 1
Chosen: **the flooded Louvre at night**, the Omega glowing under the glass pyramid (the finale). Passed over: the beach landing
with burning dropships (busy, and the old reel already tried it), the exosuit hangar. `floodedLouvre` (heroes.js): cached `sky`
(smoky sky lit by fires, skyline, Eiffel Tower, palace wings + clock pavilion, cold-blue falloff from the pyramid), `pyr` (glass pyramid,
`louvrePyr` corners, two diagonal lattice families), `refl` (palace mirrored about the waterline, pyramid about its base, blurred). Per frame:
the reflection drawn in 2-px strips with a sine offset (ripples), glints, the Omega glow clipped inside the glass, small arcs inside it,
`neonRain` drizzle. Gimmick every 9–12 s (first ~4.5 s): pulse → ring over the water → `letterGlow('fx-omega')` + GPU arcs on the
monogram → white-blue reset flash. Dev hook `__omega()`. `SD.eot` removed from scenes.js (unused now).
Gotcha: the reel's light leak washes the first ~5 s brown; screenshot after it.

### 17 The Odyssey, draft 1
Chosen: **the Trojan Horse before the walls of Troy by night** (the film's poster image). Passed over: Odysseus's ship in the storm
(the old reel; a moving sea is costly), the Cyclops's cave. `trojanHorse` (heroes.js): cached `troy` (sky, moon, clouds, hill city,
temple, walls/towers/gate, beach, camp props) and `horse` (`horseParts` polygons in horse units, each part painted as planked wood with
moon/torch rims); per frame: battlement torches flicker, two GPU-flame torches by the horse, embers, smoke from the fire ring. Gimmick
every 9–12 s: `meanderRing` traces a Greek-key ring round the monogram, then `letterGlow('fx-bronze')` + an ember burst. Dev hook `__meander()`.

### 18 Project Hail Mary, draft 1
Chosen: **the Hail Mary in orbit over Adrian at Tau Ceti, the Petrova line** (space VFX; no characters, so Rocky stays out).
Passed over: the Blip-A docked by the xenonite tunnel (its look in the film isn't settled enough to paint from memory), the lab
with Astrophage tanks. `tauCeti` (heroes.js): cached `space` (Milky Way, stars, Tau Ceti flare, planet Adrian with cloud bands and
an atmosphere rim) and `ship` (`paintHailMaryShip`; the old `paintHailMary` still belongs to the unused `hailMary` def). Per frame:
the Petrova ribbon and Astrophage dots flowing along `petrovaPt`, the ship drifting with an infrared drive glow. Gimmick every 9–12 s:
GPU sparks stream from the line onto the monogram, `letterGlow('fx-astrophage')` flares red, the swarm disperses. Dev hooks
`__astro()`, `__astroS()`. `SD.phm` removed from scenes.js.

### 22 Thor: Love and Thunder, draft 1
Chosen: **Omnipotence City**, the golden palace of the gods above the clouds. It's bright and golden, which suits a wedding, and nothing
else in the reel looks like it. Passed over: the Shadow Realm (black and white with colour only on the weapons; striking but grim),
New Asgard (a fishing village; reads as any harbour town). `omnipotenceCity` (heroes.js): cached `sky` (gradient, sun, cirrus, far cloud
sea built from `ocPuff` lobes, sun shafts), `city` (`paintOmniCity`, `ocTower`, `ocGold`), `island`, `front` (a seamless cloud strip
scrolled per frame), `veil`. Per frame: island bob and waterfall, spire glints, the cloud bank drifting. Gimmick every 9–12 s: a rainbow
column falls onto the monogram, `letterGlow('fx-bifrost')` flares, a spinning landing mark of rings and `BF_RUNES` sits under the
monogram. Dev hooks `__bifrost()`, `__bifrostS()`. Gotcha: `RUNES` and `gold` were already taken in heroes.js, so the names here have
an `oc`/`BF_` prefix. Cloud lesson: a highlight inside each puff makes balls. Use a violet shadow lobe plus a lit cap offset toward
the sun, with soft but defined edges.

### 23 Hoppers, draft 1
Chosen: **the beaver pond at golden hour**, with the dam and the lodge. The film is about a mind "hopped" into a robot beaver, so the
gimmick carries the tech: a teal scan sweeps the monogram. No animals are drawn. Passed over: the lab with the hopping machine (too
little is public to paint it reliably), a plain forest (that was the old version). `beaverPond` (heroes.js): cached `back` (sky, sun,
forest layers built from canopy clumps and pines, blurred shafts, far bank, dam, lodge), `refl` (mirrored about the waterline), `fore`
(lily pads, logo veil). Per frame: reflection strips, glitter path, ripple rings, reeds from `HP_REEDS`. Gimmick: `letterGlow('fx-hop')`,
GPU sparks on the scan line, teal rings. Dev hooks `__hop()`, `__hopS()`. Lessons: unblurred sun shafts over a tree line read as a
tent, so they are blurred now; the grid has to fade at its edges or it reads as a UI box.

### 24 Toy Story 5, draft 1
Chosen: **the kid's bedroom at night**, keeping the series' cloud wallpaper and adding a tablet glowing on the floor (this film is toys
against tech). Passed over: the toys' own props (boot, hat, badge belong to characters, which is why they are gone), a daytime room
(the old version, and flatter). `kidRoom` (heroes.js): one cached `room` (it reuses `paintWallpaper` and `paintToyCloud`; window,
curtains, blurred moonlight, lamp, bed, chest, blocks, ball, tablet body) and a `veil`. Per frame: lamp flicker, the tablet screen and its
soft glow. Gimmick: a flashlight spot plus beam drawn additively over a dim overlay, `letterGlow('fx-flashlight')`. Dev hooks
`__flash()`, `__flashS()`. Keep the bottom centre clear of props, because the title sits there.

### 25 Kung Fu Panda 4, draft 1
Chosen: **the Peach Tree of Heavenly Wisdom at sunset, the Jade Palace on its peak**. These are the series' calmest places, and the
blossom suits a wedding. Passed over: Juniper City (KFP4's new city; busy, and the look is hard to pin down), the Spirit Realm (jade-green
floating rocks; KFP3's look more than KFP4's). `peachTree` (heroes.js): cached `back` (sky, `karst` layers, palace peak, cliff), `tree`
(`paintPeachTree`, recursive branches clipped at the cliff top, blossom clusters at the tips), `mist` (a seamless strip, two layers
scrolled), `veil`. Per frame: sun breath, palace glow, 9 sky lanterns. Gimmick: GPU sparks and two tapered gold streams spiral in, then
`letterGlow('fx-chi')`, a burst and a glow. Dev hooks `__chi()`, `__chiS()`. Known nit: the trunk shows faint segment joints (the
rim-light stroke restarts on each segment). If the owner wants it smoother, draw the trunk as one tapered polygon.

### Unattended batch: wrap-up
- Drafted 15–18 and 22–25; every new row in the tracker says "(draft, unattended)". Fonts are untouched on all of them (owner's call).
- Full-reel check (`?dur=4`, ~125 s): 23 films played in the shuffle with no console errors or warnings. Hoppers, The Odyssey and Kung Fu
  Panda 4 didn't come up in that run, but each loads cleanly on its own. Steady state is 60 fps on every new film. The worst
  one-second window was 36 fps, while a film's art was being built at a reel change.
- Nothing committed.
- Old defs left in heroes.js and now unused by any film: `bifrost`, `mjolnir`, `godRays`, `beaver`, `wallpaper`, `toyBits`, `panda`,
  `chiDragon`, `hailMary`. Delete them once the drafts are approved.

### 14 Masters of the Universe, draft 4 (after approval: owner revision)
- Sword repainted after the owner's reference prop (`paintSword`, `swordBladeP`, `CHROME`). Blade: broad mirror chrome with a diamond
  section (left face bright, right face shadowed, a hard ridge), straight edges for two-thirds of the length, then a long taper. Guard:
  a silver central block with a point up the blade, and on each side a compact open square frame with an engraved band and ball spurs at
  the outer corners. Grip: tan leather in a spiral wrap with silver ferrules. Pommel: a flared silver cap with a ball. No gold, no gem.
  The blade is wider (`wide: 1.4`).
- The rain (`neonRain`) is gone. In its place, `powerSky` draws falling stars: a streak every 0.5–1.6 s, one in five a bright one with a
  violet halo. Dev hook `__starfall()`.
- Removed the dark "storm shadow" radial behind the monogram (`paintPowerLand`).
- Sword lengthened and lowered to match the reference's proportions: `size: 0.85, top: 0.2, wide: 1.19`, so the blade is the same
  width but longer, about 10:1 length to width. `PSW` in heroes.js moved with it, so the aura and motes still hug the blade.
- Blade lengthened again and reshaped. A new `blade` option (blade length as a fraction of `size`, default 0.64) lets the blade grow
  without stretching the grip: MOTU now uses `top: 0.08, blade: 0.78`, with `PSW.blade` to match. The outline tapers gently from the
  guard (half-width 0.5·bw) to 0.34·bw, then ends in a short faceted point (1.15·bw long, one bevel lit, one shaded), as on the
  reference. Blade length is now about 2.8× the guard's width.

### 15 Dungeons & Dragons: font
The owner supplied **Dragon Hunter** (Maknastudio, FontSpace; `info.txt` says freeware, non-commercial: personal use only, and
commercial use needs a licence from maknastudio.com). It's in `public/fonts/dragon-hunter.otf`, with an `@font-face` in styles.css.
D&D uses `font: { family: "'Dragon Hunter', 'Cinzel', Georgia, serif", size: 0.92, spacing: '0.02em' }`, giving ink ≈ 280 px.
Logo top is still 237.4 and the console is clean.

### 16 Edge of Tomorrow: day-loop rework
The owner asked for a bright morning that runs to sunset, then the spark at the Louvre resets the day; more realistic buildings and Eiffel Tower; no rain; and a font.
`floodedLouvre` was rewritten. Two cached lighting presets (`LV_L.morning` and `LV_L.sunset`) are crossfaded by `day`, and the sun is drawn per frame.
At day = 1 the Omega spark fires (pyramid bolts, a blue charge on the monogram, the ring), then there's a white flash and the day goes back to 0. A full loop takes about 11.4 s.
The pavilions are now steep square domes with zinc ribs. The Eiffel Tower is 0.30·ch tall with a base of 0.43·h. The clouds have firmer edges and there are fewer of them, and the reflection is darker. neonRain is out of fx.
Dev hooks: `__day(v)`, `__omega()`, `__dayS()`. Runs at 60 fps; logo top 237.4; console clean.

**Font and veil:** the hashtag is **Saira Stencil One** (Omnibus-Type, SIL OFL 1.1, supplied by the owner) in `public/fonts/saira-stencil-one.ttf`, set at size 0.97.
The dark radial behind the logo was removed from `paintLouvreVeil`. The owner's rule: bright scenes get no black glow behind the logo.
**Bright-scene logo treatment (trial on EoT):** this replaces the dark pool. There are two parts:
(1) A soft light-tinted glow behind the monogram, drawn per frame with `screen` compositing. It's an elliptical radial about 0.9·logo-h, at about 24% opacity, cream in the morning → peach at sunset → blue while the Omega charge is on.
(2) A tight letter-hugging shadow on `.logo`: `drop-shadow(0 1px 2px rgba(28,24,40,.5))` stacked on the default warm drop-shadow. It eases off while charged and is cleared in dispose.
If the owner likes it, it becomes the default for bright scenes.

### 16 Edge of Tomorrow: approved
### 17 The Odyssey: the trial of the bow (draft 2)
The owner asked for the final scene in the feast hall where the marriage trial begins, with a target, axes and arrows. The new hero `ithacaHall` (prefix `IH`/`ih`) replaces `trojanHorse` in fx; the old def is left unused.
Cached layers: 'hall' (wall, columns, shields, table, braziers, floor, baked firelight), 'axes' (trench, twelve labrys axes with rings, quiver), and 'target', which is drawn rotated when it shudders.
Per frame: 4 GPU flames (2 braziers, 2 column torches), embers, flicker glows, oil lamps, glints running along the axe heads.
Layout: the axe rings run on a line from (0.07W, 0.775ch) to (0.79W, 0.738ch), staying under the hashtag (which ends at 0.71ch). The bases sit above the title text.
Gimmick, every 9–12 s from 4.5 s: an arrow flies 0.85 s along the ring line, and each ring flares and sparks as it passes. On hit: the target shakes, a thunder flash, the bronze letterGlow on the monogram, and bursts at the target and the logo. The stuck arrow quivers and fades over 4.5 s.
Dev hooks: `__shoot()`, `__shootAt(s)` (freezes the arrow at fraction s of its flight), `__shootS()`. 60 fps, logo top 237.4, console clean.

**Odyssey draft 3** (owner: too many components; wanted a blurred feast hall, a big bow, a hand stringing it, and the pluck pulsing at the logo "just like in the movie").
`bowOfOdysseus` replaces `ithacaHall`. The axes, target and arrow code is deleted. `paintIthacaHall` and `ihVase` are kept and blurred once into `hall-dof` (blur 9·K).
Bow: `obLimb(g, s, b, up)` gives the limb centreline, with b 0 = reflexed/unstrung and b 1 = braced. Limbs, the grip and the string are drawn per frame. The hands are cached sprites: `paintFist` (bow hand) and `paintPinch` (string hand, rotated to its arm). `obArm` draws the forearms with leather bracers.
The project has no audio, so the "sound" is visual: string vibration lens, ripple arcs off the string, six rings from the monogram, and the bronze letterGlow thrumming at 7 Hz.
Cycle is 9.4 s, every 11–13 s, first at 2.5 s: hand in (0.6 s), strain and slide the loop up (2.1 s), snap, move to the string, draw (0.6 s), release at 3.9 s, hold, unstring (7.6–9.4 s).
Dev hooks: `__bow()`, `__bowAt(a)` (freeze), `__bowS()`. Runs at 60 fps; worst frame 43 fps (art build); logo top 237.4; console clean.

**Odyssey draft 4** (owner: no need to see the full bow; show 60–65% from the bottom, overflow is fine).
The bow is now `OB = { gx 0.2, gy 0.184, L 0.815 }` with thickness ×1.5, so about 62% is in frame. The grip and fist are high on the left, and the upper limb runs off the top.
The string is now strung at the bottom nock, which is in view. The string hand comes from below (anchor at gx+0.26ch, below the frame) to keep clear of the title. The pluck point is at 0.8 along the string (≈0.64ch). Hand size is u = 0.04ch.
Runs at 60 fps; logo top 237.4; console clean.

**Odyssey draft 4b:** the owner meant the TOP 62% of the bow. Now `OB.gy = 0.816`: the grip and fist are low on the left, and the lower limb runs off the bottom.
The string is strung at the top nock. The string hand reaches down from above, left of the logo: anchor at gx+0.15ch, 0.6ch above the frame. The pluck point is at 0.3 along the string (≈0.51ch).

**Odyssey font:** the owner chose Montserrat, a free (OFL) look-alike for the poster's Gotham-style title. It's already in index.html's Google Fonts link (weights 300/600, subset to the hashtag), so no file was added.
Set to `font: { family: "'Montserrat', …", weight: 600, size: 0.78, spacing: '0.12em' }`: ink 274 px, logo top 237.4, console clean.
The owner will refine the Odyssey art style elsewhere (with another tool), so the scene code stays at draft 4b.

### 17 The Odyssey: approved (the owner will refine its art style elsewhere)
### 18 Project Hail Mary: two ships (draft 2)
Following the owner's film still, `paintHailMaryShip` was replaced by three painters: `paintBlipA` (the big Eridian hull), `paintHailMary2` (the small white ship in front, docked by a tunnel) and `paintBlipSmear` (back and front layers of blurred gold smears).
In `tauCeti` draw, all four are cached. They drift together, and the smear layers shimmer through slow offset and alpha changes. The old spin-drive glow is gone. 60 fps, logo top 237.4, console clean.
Font: the title is likely Cindie Mono (paid, unconfirmed), and the owner chose **Space Mono** (OFL). Waiting for the zip.

**PHM draft 3:** the owner sent a LEGO model of the Eridian ship as the shape reference (keep the colours).
`paintBlipA` is rewritten as two parallel hulls (far one smaller and dimmer). Each hull is a lozenge bronze core under 22 rods plus 6 long spines; the outer rods are shorter, so the bundle tapers with staggered spiky ends. Collars cross the bundle, and four stacked frames sit amidships over a cross-beam. Rotation is −0.12 and scale 0.84 inside the art box (W·0.4 × ch·0.4), so nothing clips at the edges. The Hail Mary is docked to the frames.
Font: **Space Mono Regular** in `public/fonts/space-mono.ttf`, with an `@font-face` in styles.css. The owner's zip also held IBM Plex Sans, which was not used. Set at size 0.96: ink 273 px, logo top 237.4, 60 fps, console clean.

**PHM draft 4:** the owner asked "why rotate" and wanted a smaller, more VFX-realistic connector between the two hulls.
The rotation is removed, so the Eridian ship sits level (scale 0.84 is kept). The four big stacked frames are replaced by a compact connector:
- a `bevel()` block helper (drop shadow, gold top and left bevel, dark right and bottom edge);
- a two-post truss between the hulls with X-bracing over 3 bays;
- a small hub module with panel lines and gold dots;
- 3 slim bolted collar bands on each hull, plus two glints.

The Hail Mary is re-docked at `hx = shx − bw·0.05 − hw·0.9`, `hy = shy + bh·0.14 − hh·0.5`. Checks: 60 fps, console clean, logo top 237.4.

**Film 22 (Thor: Love and Thunder) is skipped and removed:** the owner asked for it to come off the list. Its entry is gone from `scenes.js` (the reel is now 24 films) and its row from the tracker. The `omnipotenceCity` hero code is still in heroes.js, unused.

**Hoppers draft 2** (the owner asked for a brighter day sky, the bright-scene logo treatment, a font, and a small log floating across the pond):
- **Sky:** `paintPondBack` now paints a blue summer sky. The sun moved to `HP.sun = [0.17, 0.12]` and there are 8 soft cumulus clouds (34 puffs each, sunlit tops, grey-blue bases, shading in the folds), kept clear of the studio line.
- **Scenery:** the forest layers use daylight greens with sunlit crowns and blue haze. The sun dip in the treeline and the golden sun shafts are gone. The bank is greener, the water blue-green, and the glitter and ripples are white.
- **Grading:** the mood is now brighter and cooler (high `#fff2d8`, bloom 1.1, vignette 0.4).
- **Logo:** the dark radial veil in `paintPondFore` is removed. In its place the logo gets the same drop-shadow filter as Edge of Tomorrow, plus a cream screen glow behind it (24%) that shifts teal during the hop.
- **The log:** `paintPondLog` is cached art. It drifts across at `HP.log = 0.79 × ch`, about 70 s a crossing. It has a blurred reflection, a contact shadow, a lit waterline, a 3-line wake and a ring every 1.6 s.
- **Checks:** 60 fps, console clean, logo top 237.4.
- **Font:** still pending; the owner picks one.
Font: the owner picked **Fredoka** (600). It's added to the Google Fonts link in index.html (the subset to the hashtag text) and set on the film at size 1.05. Measured: ink 271 px, logo top 237.4, 60 fps, console clean.

**The page halo and the new `bright` flag:** `index.html` has a `.halo` div, a dark radial behind the logo on every film. This was the grey cast left over the logo even after the heroes' own veils were removed. Films with `bright: true` in scenes.js now get `body.bright`, which fades the halo out (`styles.css`; set in `engine2d.js` when a film starts). It's on for Edge of Tomorrow, Hoppers and Toy Story 5. Other daylit films (Barbie, Mario, …) still show the halo; that's the owner's call.

**Toy Story 5 draft 2** (the owner asked for a more VFX-realistic, brighter room, more iconic toys, the font, and no dark glow behind the logo):
- **Room:** `paintKidRoom` is rewritten as a sunny morning. The cloud wallpaper has a daylight wash. The window shows sky, clouds and treetops, and the curtains are lit through. Honey planks are drawn one board at a time with grain and butt joints, plus occlusion under the skirting. Sunlight lands as a soft beam and four window panes on the floor (`tsSun`/`tsQuad`), with a varnish sheen under the window. Every object has a contact shadow.
- **Toys (props only, no characters):** a cowboy hat on the chest, a tin sheriff star, the blocks, army men with their bucket, the yellow ball with the red star and blue stripe, a red drawing toy with a heart drawn in one line, a metal spring toy mid-step, and a red-and-white rocket. The lamp is off and the tablet stays on the floor.
- **Per frame:** 40 dust specks drift down the beam and the tablet glows softly. The lamp flicker and `paintKidVeil` are removed. The logo gets the drop-shadow filter and a cream screen glow. The flashlight gimmick's dim is lighter (0.22).
- **Grading:** the mood is brighter and cooler, and the night-blue motes are removed.
- **Font:** Gill Sans Ultra Bold, the owner's pick. It's commercial, so it's not copied into `public/fonts`: `@font-face 'TS Gill Ultra'` uses `local()` (macOS ships GillSans-UltraBold, as does Office). Titan One is loaded from Google Fonts as the fallback. The hashtag is yellow `#ffd21e` with a blue edge and a red drop shadow, at size 0.8.
- **Checks:** ink 277 px, logo top 237.4, 60 fps, console clean.

**Toy Story 5 approved** (the owner said "passed").

**Kung Fu Panda 4 draft 2** (the owner asked for: more VFX-realistic but not too many particles; a Skadoosh pulse gimmick; a font; a brighter 9 am sky; no dark glow behind the logo):
- **Scene:** `paintKfpBack` and `paintPeachTree` are rewritten for nine in the morning. The sun is at `KF.sun = [0.3, 0.15]` with combed cirrus. `karst()` takes `g, detail` and adds lit left faces, striations, and tree crowns with shaded undersides. The palace has jade roofs with gold ridges, red walls and a white terrace. The cliff is grassy with rock strata. The blossom is shaded clusters with finer petals. The mist is white.
- **Fewer particles:** the sky lanterns are removed and `petalsFall` drops from 2.5 to 0.8. Four distant birds are drawn as strokes, not particles.
- **Logo:** `paintKfpVeil` is removed, and the film has `bright: true`. The logo gets the drop-shadow filter and a cream screen glow, which turns gold on the hit.
- **The Skadoosh gimmick** (replaces the chi spiral; every 10–13 s): 0–1.1 s, 10 chi streaks draw inward to a pulsing gold point. At 1.1 s: a warm flash, a GPU glow, 14–20 sparks, and two shockwave rings (a soft body plus a bright edge) easing out to 0.75·W. At 1.6 s the tree sheds 8–12 petals. Dev hooks: `__chi()`, and `__chiAt(a)` freezes the effect at time a.
- **Grading:** the mood is brighter and cooler.
- **Checks:** 60 fps during the Skadoosh, logo top 237.4, console clean.
- **Font:** the owner chose **Kung Fu Panda (HackFonts, FontSpace, freeware for non-commercial use)**. Waiting for the zip.

**Kung Fu Panda 4 draft 3** (the owner said the mountains felt sloppy and asked for precise VFX quality, especially on the palace, cliff and tree, with the mountains as one plate):
- **Mountains:** `paintKfpPlate` holds the sky and all distant towers in one plate. The towers use `kfTower`: Guilin-style, steep bulging flanks with a rounded crown, in 4 rows with aerial-perspective colour, a lit left flank, striations, tree crowns, and mist at each row's foot. The plate is drawn blurred once (`plate-dof`, 3.5·K), so it sits out of focus.
- **Palace:** `paintKfpPalace` draws the Jade Palace on its own peak at `KF.pal = [0.8, 0.355]`, width 0.3·ch, sharp.
  - The peak has a ragged profile, short flutes, ledges with lit lips and green tufts, slim 4-tier pines, a tread-by-tread zigzag stair, and its foot fades into mist.
  - The terrace is white with a balustrade. There are three halls (columns, lattice doors, painted beams, brackets) and three glazed roofs (tile rolls, eave board, gold ridge with end ornaments, corner tips), topped by a finial.
- **Cliff and tree:** `paintKfpFore` builds the cliff from 70 rock facets, each with a lit rim, shading and moss, plus 700 grass blades and wildflowers. The tree's limbs are tapered filled shapes, bark-shaded on the sun side, with grooves and round-capped joins. The blossom is five-petal flowers shaded by their position on each cluster. The tree keeps its own seed (`rng(1002)`) so its shape never shifts.
- **Draw order:** plate → sun → birds → far mist → palace → near mist round the peak's foot → cliff and tree → logo glow → Skadoosh.
- **Checks:** 60 fps, console clean, logo top 237.4.
- **Font:** still waiting for the HackFonts zip.

**Kung Fu Panda 4 is skipped and removed:** the owner dropped it after draft 3. Its entry is gone from `scenes.js` (the reel is now 23 films) and its row from the tracker. The `peachTree` hero code stays in heroes.js, unused.

**Sinners draft 2 (juke joint mid-song):** the new `jukeJoint` hero in heroes.js (just before the Hoppers section) replaces `bonfire` + `sinnersBits` in scenes.js. Those two heroes stay in heroes.js; `paintResonator` is reused.
- **Cached:** `paintJuke` (the hall) and `paintJukeSky` (the night sky shown when the roof burns). Layout lives in `JK`: guitar base `[0.75, 0.86]`, bulb tips, ceiling at 0.11.
- **Per frame:** four bulbs on swaying cords (a bulb is hidden once the burn edge passes it), dust in the spotlight.
- **Gimmick:** every 13–16 s (first at 5 s), 7.6 s long. The chord flares the letters amber at 0.7 s via `letterGlow('fx-juke')`. The burn runs 1.0–2.4 s, holds, then closes 5.4–7.0 s. The edge goes down to 0.3·ch (`DEP`) and is a sum of sines, with 14 GPU flames on it and sparks.
- **Dev hooks:** `__juke()` triggers it; `__jukeAt(a)` freezes it at age `a`.
- **Checks:** 60 fps, console clean, logo top 237.4, hashtag 263 px (Playfair).
- **Bright flag:** none; this is a night scene, so the page halo stays.
- **Font:** Rye (Google Fonts, OFL), added to the Google Fonts link in `index.html`; size 0.86, spacing 0.02em, ink ≈ 271 px.

**Sinners draft 3:** the owner preferred the original twin fires with red eyes, so `scenes.js` is back to `[['bonfire'], ['sinnersBits']]` and the `jukeJoint` hero is deleted.
- **`sinnersBits`:** the guitar is gone; eyes as before. New gimmick every 11–14 s (first at 5 s), 6.2 s long:
  - From 0 s, a five-line staff ribbon (a quadratic curve from each fire's crown to the side of the monogram) grows in over 1.4 s.
  - From 0.5 s to 2.6 s, notes spawn at 9 per second and ride it. Each one that lands adds amber and a spark.
  - At 3.0 s the amber peaks: `letterGlow('fx-blues')` plus a GPU glow, and 14 notes burst out from round the letters and drift up. The staff fades out between 3.0 and 4.2 s.
- **Note sprites:** `paintNote(c, k)`, cached at 100×100.
- **Dev hooks:** `__blues()` triggers it, `__bluesAt(a)` freezes it at age `a`, `__bluesHold(bool)` pauses the running one, `__bluesS()` returns its state.
- **Leftovers:** `paintResonator` is now unused.
- **Checks:** 60 fps, console clean, logo top 237.4. The font stays Rye.

**Sinners approved** (draft 3: twin fires, red eyes, the blues gimmick, Rye).

**Coco draft 2 (marigold bridge):** the new `cocoBridge` hero (just before the Toy Story 5 section) replaces `marigoldBridge` + `coco` + `bokehCity` in scenes.js. The old heroes stay in heroes.js, unused. The mood is calmer: sat 1.12, bloom 1.25, threshold 0.5.
- **Layout (`CC`):** horizon 0.66; the bridge is a cubic from (-0.1, 1.06) to (0.81, 0.67); gondola cables. Helpers: `ccBridge` / `ccWide` / `ccNorm`.
- **Cached:** `paintCocoSky` (sky and mist sea), `paintCocoCity`, then a `city-dof` art (light blur, a light-bleed pass and a mist band at the horizon), `paintCocoBridge` (5,200 petals from `paintMarigoldPetal`) with a quarter-res halo, and `paintCocoFore` (the cemetery, which returns the candle spots).
- **Per frame:** glints along the deck, falling petals, gondola lights, candle flames.
- **Gimmick:** every 12–15 s (first at 5 s), 7 s long. Petals spawn 0–2.2 s from the near span and lerp into an orbit round the logo, adding amber. At 3.0 s they burst outward, with `letterGlow('fx-cempasuchil')`, a GPU glow and sparks.
- **Dev hooks:** `__coco()`, `__cocoHold(bool)`, `__cocoS()`.
- **Checks:** 60 fps during the swirl, console clean, logo top 237.4.

**Coco draft 3 (owner's notes: font, no graves, more joyful, papel picado back):**
- **Font:** `public/fonts/coco.otf` (Franco Fernández, befonts, personal use) is loaded as `'Coco Pixar'` in `styles.css`. Size 0.73, ink ≈ 271 px. The font has capitals only, so the hashtag reads #MEENTOBEWITHMI.
- **Foreground:** `paintCocoFore` is rewritten as a festive hillside: plum ground with a warm rim light, six painted clay pots of marigolds, drifts of marigolds, and 14 clusters of candles. Every tombstone, cross and the arch is gone.
- **Colour:** brighter sky (indigo → violet → magenta → peach), pink mist sea, plum city blocks. Mood is now exposure 1.08, sat 1.18, vignette 0.45.
- **Candles:** smaller and softer, so they no longer bloom white.
- **Papel picado:** new `paintPapelBoda` (wedding flags with a lace heart, rosettes, leaf cuts, punched borders and a fold strip), drawn per frame in `cocoBridge` on two strands. The back strand is 0.78× and dimmed. Each flag swings, its x-scale twists with cos for a 3D turn, and it gets a backlight glow plus a sheen pass. Flags inside the logo ellipse are skipped.
- **Checks:** 60 fps, including during the swirl; console clean; logo top 237.4.

**Coco approved** (draft 3).

**Lilo & Stitch draft 2 (morning):** the new `tropicalMorning` hero (just before the Thor section) replaces `tropicalSunset` + `stitch`. `glints` now covers only the sea (`area [0, 0.75, 1, 0.86]`, rate 7). The scene has `bright: true` and a daylight mood (exposure 1.05, sat 1.12, bloom 1.0, threshold 0.62, vignette 0.35).
- **Layout (`LS`):** horizon 0.74, shore 0.87, palms as before.
- **Sun:** `sideX(g, s, 0.26)` at 0.1·ch, on the random side.
- **Island:** opposite the sun.
- **Surfboard:** always at 0.8·W.
- **Painters:** `paintMorningSky` (sky, island, sea), `paintBeach`, `paintTrunkDay` / `paintCrownDay` (lit palms), `paintSurfboard` (with the lei).
- **Per frame:** 8 drifting cloud sprites (skipped near the monogram), sun glitter, swells, swash, foam, swaying crowns, a light shade under the title card, and the bright logo treatment (screen glow plus drop-shadow; `dispose` resets the filter).
- **Checks:** 60 fps, console clean, logo top 237.4.
- **Still to do:** the Buka Bird font (the owner is fetching the zip). The white Playfair hashtag is unreadable on the bright sky until then. There is no logo gimmick yet.

**Lilo & Stitch draft 3:**
- **Font:** the owner sent the Zootopia JPosters font (`public/fonts/zootopia.ttf`, FontSpace freeware, donation for commercial use) instead of Buka Bird. It's loaded in `styles.css`. Hashtag: white with an 8-way 2px `#0e5a8a` outline plus a soft drop. The font's "#" is a Zootopia logo, so `hash` falls back to Arial Black. Size 0.88, ink ≈ 269 px.
- **Dimmer:** sky, sea and sand are a step deeper, the sun glows are lower, and the mood is exposure 0.97, bloom 0.9, threshold 0.66, vignette 0.42.
- **Lei:** it ends exactly at the rails (`hw(0.66)`), sags 0.11·L, has rail-bend shadows and a contact shadow, and uses bold colours only (the white flowers vanished on the cream board).
- **Checks:** 60 fps, console clean, logo top 237.4.

**Batch revision (owner's numbered notes for scenes 2–17):**
- **Shared:** a new `brightLogo` effect (screen-blended daylight glow behind the monogram, plus a soft ink drop-shadow) for every bright scene. It re-sets its filter if another effect borrowed it (Spider-Man's red/blue split). The hashtag engine now honours `hash` together with `text` when `text` starts with "#".
- **2 Goblet:** mood brightened.
- **3 About Time:** golden evening sky, soft pink-gold clouds, calm wind; no rain, lightning or umbrella. Now `bright` with `brightLogo`.
- **4 Beauty and the Beast:** golden-hour windows (low sun, hazy forest, sunlit snow), warm cornice, polished honey floor, sunbeams instead of moonbeams. The dark veil is much lighter. Mood: exposure 1.12, vignette 0.45.
- **5 Back to the Future:** dawn just before sunrise (indigo → lilac → rose → gold, sun glow behind the rooftops, last stars, pink-gold clouds), lilac rooftops, a warm street; rain removed. Hashtag text is `#MEEN>tobewithmi`, with the "#" in Russo One; size 0.7 (ink 277 px).
- **6 Spider-Man 2:** `trainFight {day}` adds `paintDaySky` (blue sky, cumulus, sun) and `paintCityRowDay` (sunlit faces, glass windows, haze), a shaded street under the el, and daylight on the stainless. Now `bright`; white hashtag with a red outline.
- **7 Spider-Man: Brand New Day:** `spiderSense {day}` uses the day sky and city. The web gets a faint dark edge plus brighter silk so it reads on the sky. Now `bright`; white hashtag with a blue outline.
- **8 Endgame:** `paintBattlefield` becomes a violet-to-gold evening with the sun behind the ruins, rose-lit cloud banks and warm ground. The logo shade is softer; bloom is 1.15 at threshold 0.6.
- **10–12 Barbie, Mario, Zootopia 2:** `brightLogo` added. Zootopia 2 uses the Zootopia JPosters font, with the "#" in Arial Black.
- **13 Puss in Boots:** the scorched ground is replaced by the fallen Wishing Star: a 10-point faceted crystal in perspective (lit and shaded facets in blue, cyan, violet and pink), white-hot ridges, prismatic chords, light streaks, a white heart and glints. The pink ring light on the ground is softened; threshold 0.6.
- **17 The Odyssey:** the bow is always strung, with no hands (`paintFist`, `paintPinch`, `obArm` and `obCap` are removed). Every 7–9 s a gleam runs down the string, an unseen pull draws it back with a warm knot of light, then it lets go and sings (rings, letter glow, sparks). The `__bow` / `__bowAt` hooks are unchanged.
- **Checks:** all 12 changed scenes run at 60 fps with logo top 237.4 and a clean console. Hashtag widths: Goblet 274, About Time 263, BTTF 277, Spider-Man BND 280, Zootopia 2 269, Puss 266, Odyssey 274. Unchanged and outside the target: Spider-Man 2 327, Barbie 291, B&B 300, Endgame 206.

**Follow-up:**
- **Lilo & Stitch draft 4:** the owner sent Buka Bird (`public/fonts/buka-bird.ttf`, fan-made freeware, non-commercial). It's loaded as `'Buka Bird'` and replaces Zootopia JPosters for Lilo only; Zootopia 2 keeps JPosters. Size 1.1, ink ≈ 269 px. The "#" stays in Arial Black, with the same white text and blue outline. Logo top 237.4.
- **Odyssey grip:** the flat box (sized to hide under the old fist) is now a waisted, round-shaded riser a touch wider than the limbs' base. It has leather thong wraps, thin rounded bronze collars and a small horn arrow-rest on the string side.
- **Odyssey limbs:** `obLimb` keeps each limb straight and centred through the grip (s ≤ s0, the grip's half-length) and starts the curve at the collar, easing in over the first 8 %. Before, the limbs left from the grip's left edge. The tips and string are unchanged.
- **About Time clock:** `timeRewind` repainted for the bright evening. It has a faint smoky face, dark bronze ticks, ring and hands with thin gold highlights, and deep amber, rose and plum afterimages. `.fx-rewind` in `styles.css` switches from `screen` to `normal` blending, because screen made the clock vanish on the bright sky.

## Unattended batch 2: reel 24–30 (pack 37/38/39/42/43/44/50)

Plan and options: `docs/plan-films-24-30.md`. The owner picked the scenes (Alice: "cards in the wind" instead of the ★ option)
and asked for an unattended batch: no approval rounds, fonts skipped (every new film keeps Playfair for now).
Dev server for this checkout: `.claude/launch.json` → `screensaver-threejs` (port 5184). Port 5180 is the old worktree's server.

### 24 Kung Fu Hustle, draft 1 (`pigstyAlley`, prefix `KH`/`kh`)
- Chosen: **Pigsty Alley at golden hour** (bright). Passed over: the lollipop poster wall, the palm crater from above, the guzheng.
- Cached `back`: sky with the sun behind the far roofs (0.8, 0.09), soft high cloud; the ring of tenements as 30 facade panels round
  an ellipse (`khRing`, drawn far → near; `khPanel` paints plaster with grime, four storeys, doors and shutters, balconies with
  balustrades and towels, tiled eave and roof slope, water tanks, red signboards); the yard with long shadows toward us, stones, a
  glazed water jar and two barrels on the left (bottom centre kept clear for the title). Cached `shafts` (half-res, blurred).
- Per frame: laundry on four lines strung high (skipped over the monogram), 70 dust motes, three swallows, shafts breathing, the
  bright-logo glow and drop-shadow.
- Gimmick (every 10–13 s, first 4.5 s): gold gathers at the top, the Buddhist Palm (`paintPalm`, cached 512 px sprite) descends with
  rays, lands at 1.45 s: white-gold flash, `letterGlow('fx-palm')`, GPU glow + 34 sparks, two dust rings roll out over the yard,
  dust puffs; fades by 3.4 s. Hooks: `__palm()`, `__palmAt(a)` (freezes), `__palmS()`.
- Checks: 115–120 fps with the pane visible (the display runs at 120 Hz), console clean, logo top 237.4.

### 25 Chainsaw Man – Reze Arc, draft 1 (`festivalFireworks`, prefix `CM`/`cm`)
- Chosen: **the summer festival fireworks** from a wooden railing over the river (night; no characters). Passed over: the café in
  the rain, the school pool at night, the phone booth.
- Cached `back`: night sky with stars and old firework smoke lit from below, two hill ridges with lights, the town along the bank
  (roofs, lit windows, striped yatai awnings), five strings of paper lanterns, the river with stretched light reflections, the
  railing (`paintCmRail`, with a warm top rim from the town). `rail-lit` is a mask of the rail's top edges, flashed by the bursts.
- Per frame: shells rise with a trail and burst as GPU sparks (chrysanthemum, peony, willow, ring; 100–170 sparks each, never over
  the monogram), each burst lighting the sky, the water below it and the railing; lantern glints on the water.
- Gimmick (every 10–13 s, first 4.8 s): a big shell climbs from the river to the monogram and bursts as a pink heart inside a gold
  ring, `letterGlow('fx-hanabi')` pink-gold, glitter crackles round the letters. Hooks: `__hanabi()`, `__hanabiS()`.
- Checks: 120 fps (worst frame 11 ms), console clean, logo top 237.4.

### 26 Demon Slayer: Infinity Castle, draft 1 (`infinityCastle`, prefix `IC`/`ic`)
- Chosen: **falling through the Infinity Castle** (night/amber, like the poster). Passed over: the wisteria forest, the crossed blades.
- One cached `tunnel`: wooden halls in one-point perspective on the monogram (`paintIcTunnel` → `icSide` per side: shoji walls
  lit from behind with one bay open, coffered ceilings with paper lanterns, polished plank floors with a lit step). Every third
  hall is turned on its side. It is self-similar (three halls per halving of size; the design depends only on k mod 3), so
  drawing it at 2^p, p looping, is a seamless endless fall. A second, edge-feathered copy (`tunnel-in`) at half scale keeps the
  depths sharp. No per-frame geometry: two scaled `drawImage`s.
- Per frame: the fall (one octave per 7 s), lantern flicker, screen-space darkness gathering behind the logo, 60 embers streaming past.
- Gimmick (every 10–13 s, first 4.5 s): the biwa strum. A flash in the depths, two rings of light run out along the halls, the
  castle lurches about a storey forward, then a wheel of GPU flame turns round the monogram for 2.5 s with
  `letterGlow('fx-kagura')` orange. Hooks: `__biwa()`, `__biwaS()`.
- Checks: 120 fps (worst 10 ms), console clean, logo top 237.4. The loop seam was not checked frame by frame; it follows from the design.

### 27 Stranger Things, draft 1 (`lightsWall`, prefix `ST`/`st`)
- Chosen: **the Christmas-lights alphabet wall** at night. Passed over: the Snow Ball, the bikes at night.
- Cached `room`: faded olive 70s wallpaper (stripes, flower print, stains), A–H / I–L · M–Q / R–Z brushed in black paint with
  drips (`stLetters` lays them out; the middle row splits round the monogram), the green wire looping bulb to bulb, each C9 bulb's
  dark glass and socket, a lamp at the left, the sofa back across the bottom, a night dim. (An old TV on the right was tried and
  removed: it covered "Z" and read as a flat blue box.)
- Per frame: every bulb's light (wall pool, glow, glass, hot core), a slow twinkle.
- Gimmick (every 11–14 s, first 4.5 s): the room dims and the bulbs spell **M-E-E-N … M-I** one at a time (0.52 s each), every
  bulb surges, a red crackle runs along each row of the string, then `letterGlow('fx-upside')` lights the monogram neon red like
  the title. Hooks: `__spell()`, `__spellAt(a)`, `__spellS()`.
- Checks: 120 fps (worst 10.5 ms), console clean, logo top 237.4.

### 28 WandaVision, draft 1 (`sitcomRoom`, prefix `WV`/`wv`)
- Chosen: **the 1950s sitcom living room in black and white** (after the first still). Passed over: the stack of TVs, the Hex wall.
- Cached `room` in full colour (`paintWvRoom`: sage trellis wallpaper, a picture rail, the window behind the monogram with an
  out-of-focus garden and picket fence, sheers, rose drapes and valance, the white panelled door with its round window, a shelf of
  vases, a lit floor lamp, the wooden console TV with rabbit ears, a plant, honey floorboards, an oval rug), then `room-bw` made
  from it with `grayscale(1) sepia(0.16) contrast(1.12)`. Cached `screen`: scan lines plus a curved-screen vignette.
- Per frame: the black-and-white set with a slight gate weave. (A per-frame `overlay` grain halved the frame rate and was removed;
  the mood's grain does the job.)
- Gimmick (every 11–14 s, first 4.5 s): seven red wisps of chaos magic curl in from the edges to the monogram, the letters glow
  red (`letterGlow('fx-hex')`), colour bleeds out from the monogram in a soft-edged circle (1.5–3.0 s) and holds, then a burst of
  TV static at 5.4 s and it's black and white again. Hooks: `__hex()`, `__hexAt(a)`, `__hexS()`.
- Checks: 120 fps steady (the first bleed hitched once at 185 ms; the colour copy is now kept uploaded), console clean, logo top 237.4.

### 29 Loki, draft 1 (`timelineTree`, prefix `LK`/`lk`)
- Chosen: **the timelines grown into a tree at the end of time** before the poster's clock face (night). Passed over: the TVA
  office, Lamentis-1.
- Cached: `void` (deep green-black, soft nebulae, stars), `clock` (1200 px bronze face with Roman numerals and ticks, turned
  slowly per frame round the monogram), `tree` and a third-size blurred `tree-glow` from `lkTree` (a seeded recursive tree, about
  1,000 curved segments, each keeping its parent). The tree is cleared under the studio line and under the title.
- Per frame: up to 22 pulses of light running root → tip along random branches, the bloom breathing, motes rising.
- Gimmick (every 10–13 s, first 4.5 s): a new timeline sprouts from the trunk and races to the monogram, winds round it in three
  green and gold rings, `letterGlow('fx-timeline')` green, then an orange TemPad door opens behind the letters (2.0–3.8 s), fizzing
  at its edges, and snaps shut. Hooks: `__branch()`, `__branchAt(a)`, `__branchS()`.
- Checks: 118 fps (worst 12 ms), console clean, logo top 237.4.

### 30 Alice in Borderland, draft 1 (`cardWind`, prefix `AB`/`ab`, bright)
- Chosen (owner's pick): **cards in the wind** over an empty Tokyo at dawn. Passed over: the Shibuya crossing, the game arena.
- Cached: `sky` (`paintAbSky`: dawn gradient, warm clouds, the skyline in lilac haze, the ivy-covered cylinder tower, a parapet
  in the foreground), one sprite per card face (`paintAbCard`: number cards with pips, court cards with only a crown and the
  letter, no figures) and a card back.
- Per frame: 30 cards tumbling in 3D (scale by depth, flipping, lit and shaded as they turn), a blimp drifting. Cards fade to 25%
  over the monogram and over the hashtag line.
- Gimmick (every 10–13 s, first about 4.5 s): the **K♥ and Q♥** whirl in and land either side of the monogram, flip face up, flash,
  `letterGlow('fx-hearts')` lights the letters rose, sparks fly, then the two cards blow away. Hooks: `__kq()`, `__kqAt(a)`, `__kqS()`.
- Bright scene: `bright: true` + `brightLogo` (glow `#fff0e4`, ink `60,30,50`), no dark veil.
- Checks: about 118 fps (worst 17 ms), console clean, logo top 237.4.
- To look at: the hashtag sits on the bright horizon band and reads a bit faint.

### Batch 2 wrap-up (reel 24–30)
- All seven are **draft 1, unattended**. The tracker rows say "draft, unattended" and nothing is ticked. Fonts are still
  Playfair on all seven. Font candidates are in `docs/plan-films-24-30.md`. Nothing is committed.
- Cut check (picker jumps after boot, worst frame in the first 2.5 s). Chainsaw Man 17, Kung Fu Hustle 10, Infinity Castle 43,
  Stranger Things 33, WandaVision 33, Loki 9, Alice 9 ms. Old films are 9–33 ms. Before the fix, Loki was 383 and Chainsaw Man 92–183.
- The fix: a canvas `filter` left on while drawing blurs **each draw call**, and the cost lands on the first frame the layer is
  shown. Canvas draws are deferred, so `Art` build timings look cheap and the frame that first shows the layer pays instead. Two changes:
  - New `blurred(c, px, fn)` in the toolkit paints a group sharp, then blurs it once. Chainsaw Man's clouds and river streaks use it.
  - Loki's `tree-glow` and Chainsaw Man's `rail-lit` now blur a sharp `-raw` layer.
  Older films still use per-call blur in places, but they measure fine.
- The full reel at `?dur=4` ran with no console errors. `vite build` passes.

### 24 Kung Fu Hustle, draft 2 (owner's notes)
- **Floor props redone** (`paintKhProps`, baked into the cached `back` layer, so no per-frame cost).
  - The glazed water vat is a turned 3D form. It has a dark tenmoku glaze lit from the sun's side (right), a sharp gloss
    streak and hot glint, a cool sky reflection on the left, and a thrown ridge at the shoulder. It also has faint crazing
    in the glaze and an unglazed clay foot with rounded runs of glaze over it.
  - Its mouth holds dark water that mirrors the sky and the sun, with a rolled lip, chips in the glaze, and a wooden ladle
    resting in it.
  - The two buckets are tapered staves with grain and iron hoops, an open top showing the dark inside, and warm bounce from
    the yard on their left sides.
  - Shadows: each prop casts a soft shadow sheared down-left, toward us (the sun is behind the ring, top right; before, the
    shadows fell the wrong way). Under each base there's contact occlusion, and a damp ring of earth round the vat.
- **Palm gimmick rewritten** (`KH_HIT = 4.6`).
  - 0–1 s: the palm fades in behind the monogram.
  - 0.3–4.6 s: it charges the whole way. Sparks stream in from all round, thicker and hotter as it charges. A flickering
    orange aura (`palm-aura`, blurred once from the sprite) builds, three rings of force contract toward the palm faster and
    faster, the rays lengthen, the palm turns white-hot and the letters warm to gold.
  - 4.6 s: release. Flash, a bigger burst (80 sparks), and the dust rings rolling out over the yard; it fades out by about 5.9 s.
  - Hooks unchanged: `__palm()`, `__palmAt(a)`, `__palmS()`.
- **Font:** Bowlby One (Google Fonts, added to the `index.html` link), size 0.84, ink 276 px. Coloured like the poster title: a
  red → orange → yellow gradient top to bottom with a black outline. New optional `font` keys, handled in `engine2d.js` `applyFont`:
  - `fill`: a CSS image painted inside the letters (background-clip: text);
  - `filter`: the outline as stacked `drop-shadow`s, since a text-shadow would show through gradient-filled letters. Set
    `shadow: 'none'` with it.
  Other films clear both.
- Checks: steady 120 fps (worst 9 ms); 87–95 fps while the palm charges. Cut in 9 ms, logo top 237.4, console clean,
  `vite build` passes.

### 24 Kung Fu Hustle: approved by the owner.

### 25 Chainsaw Man, font
- No fan font downloaded, so a Google fallback: **Dela Gothic One** (added to the `index.html` link). It's heavy, square-cut
  and mixed-case, like the poster's white title. Black Ops One (stencil) was the runner-up; Bungee, Rubik Mono One, Russo One
  and Rampart One were also compared.
- Off-white letters flecked with black ink splatter (the poster's title) via the new `fill` key: 16 seeded radial-gradient
  dots over a flat off-white. A dark drop-shadow plus a faint magenta glow, via `filter`, keeps them readable over the night sky.
- Size 0.82, ink 281 px, logo top 237.4, console clean, `vite build` passes.

### 25 Chainsaw Man: font approved by the owner.

### 26 Demon Slayer, font
- No fan font downloaded, so a Google fallback: **Cinzel 900** (the `index.html` link now asks for Cinzel 600 and 900). Its
  lowercase are small caps, so "#MeenToBeWithMi" gets the poster's bigger initials, like the D and S in "DEMON SLAYER".
  Compared against Cinzel Decorative, Zen Antique, Yuji Syuku, Kaisei Tokumin, Shippori Mincho B1 and Yuji Boku.
- Black letters with worn edges, a white outline and a soft red glow, like the poster's red brush ring.
  - The worn edges come from a new SVG filter, `#tag-rough`, in `index.html` (fractal noise → displacement 2.2). Any film
    can borrow it from `font.filter` with `url(#tag-rough)`.
  - The outline and glow are `drop-shadow`s after it.
- Size 0.9, ink 285 px, logo top 237.4, console clean, `vite build` passes.

### 26 Demon Slayer: font approved by the owner.

### 27 Stranger Things, draft 2 (owner's notes: too dark, the lit letter can't be seen at lights-out, the lamp is out of place) + font
- **Too dark / hazy.** Two causes:
  - The room's night overlay was 55%; it's now 28%, and the mood exposure goes 1.02 → 1.1.
  - The real culprit for the wash was the GPU bloom (1.3 at threshold 0.5): the wallpaper was bright enough to bloom into a big
    pink-orange haze over the middle and right. It's now bloom 0.6 at threshold 0.85, so only the bulbs bloom.
  - The film's first ~5 s still look hazy: that's the opening transition, not the room.
- **Letters.** The painted alphabet is its own cached layer (`paintStLetters`), drawn *after* the bulbs' light, so every letter
  stays a crisp black silhouette in its pool instead of being greyed by additive light.
- **Lights out.** The speaking bulb now stays on for most of its 0.52 s beat (a crisp on/off envelope, not a brief sine peak) and
  throws a big pool of its own colour plus a warm white core round its letter. The letter stands out black in the lit patch:
  you can read M-E-E-N … M-I.
- **Lamp.** It moved onto a dark wooden end table at the end of the sofa, fully in frame, left of the R. The pleated shade glows
  from inside and its light is local: cones up and down the wall and a soft pool. It used to fill the whole frame with a
  radial that tinted the left half.
- **Font:** Young Serif (Google Fonts, added to the `index.html` link), the nearest free face to the title's ITC Benguiat; Yeseva
  One was the runner-up. Also compared: Fraunces, Gloock, Rozha One, Abril Fatface and Libre Caslon Display.
  - Styled like the title: dark-filled letters with a red outline (8 text-shadows) and a red neon glow.
  - Size 0.9, ink 271 px.
- Checks: logo top 237.4, console clean, 111–120 fps (the first lights-out has one 58 ms warm-up frame; later runs 25 ms),
  `vite build` passes.

### 27 Stranger Things: approved by the owner.

### 28 WandaVision, draft 2 (owner's notes: make every component more VFX-realistic; do the font)
- **Room repainted** (`paintWvRoom`, still one cached layer, same layout; the black-and-white / colour-bleed gimmick is unchanged):
  - Wall: sage floral wallpaper from a seeded pattern tile (leaf sprigs, small roses), paper tooth, soft daylight round the
    window, darker ceiling line and corners, the lamp's warm pool and blurred light cones; cornice and picture rail with cast shadows.
  - Floor: honey boards converging in perspective, per-board tone, grain and joints, the window and lamp mirrored in the varnish,
    a lit skirting board with contact occlusion.
  - Window: casing, a defocused garden (trees, hedge, picket fence, each blurred by depth), sheers in folds, glass reflections,
    lit/shaded sash bars and a sill with its shadow; dimmed a little because the monogram sits on it.
  - Drapes: rose damask in uneven lit folds with a woven pattern and wall shadows; swagged valance with fringe trim.
  - Door: casing shadow, bevelled recessed panels, brass porthole with glass sheen, brass knob, rosette, keyhole and hinges.
  - Lamp: brass pole and base with a specular, drum shade lit from inside with pleats and a bright bottom rim, floor pool.
  - Shelves: bigger glossy vases (shaded body, highlight, rim, shadow on the wall), wooden boards with brackets.
  - Rug: braided rings with stitching, a sheen and a soft shadow. TV: walnut cabinet with grain, brass bezel, curved CRT
    reflecting the window, speaker cloth, chrome knobs and rabbit ears. Plant: terracotta pot with a fuller, larger spray of leaves.
- **Font:** Yellowtail (Google Fonts), the nearest free face to the show's slanted 1950s script title; also compared Grand Hotel,
  Damion and Pacifico. White with a soft shadow and a faint glow, size 1.3, ink 277 px.
- Checks: logo top 237.4, console clean, 120 fps, `__hexAt` gimmick works, worst cut frame 50 ms, `vite build` passes.

### 28 WandaVision: approved by the owner.

### 29 Loki: font only
- **Metamorphous** (Google Fonts, added to the `index.html` link): flared, mythic serifs, the nearest free face to the show's
  title. Also compared Cinzel Decorative, Federo and Marcellus SC.
- Gold gradient fill inside the letters (`fill`), a thin dark edge and a green glow to match the tree (`filter`, `shadow: 'none'`).
- Size 0.9, ink 287 px, logo top 237.4, console clean, `vite build` passes.

### 29 Loki: tree revision (owner's note: make the branching timeline more VFX-realistic, like Yggdrasil)
- Same tree layout (seed 2901, same branching), so the gimmick's branch source and the pulses are unchanged. What changed is how each limb is drawn:
  - **Limbs:** each one is a tapering ribbon of light, with a green outer layer, a gold-white middle and a white-hot core.
    - The trunk is much thicker (18 px at its base, was 7), and each limb narrows smoothly into its children.
    - Limbs have a gnarled wobble.
  - **Braided strands:** the trunk, the big limbs and the roots carry 3–7 fine gold and green strands that twist round one another
    along their length, like timelines wound together.
  - **Tips:** each tip has a bud of light and a dusting of tiny gold and green sparks like leaves.
  - **Glow:** the glow layer (1/3 resolution, blurred once) gives every limb a wide outer glow and adds a faint gold-green haze
    over the crown. It is kept low on the twigs so the canopy doesn't blow out to white.
  - **Roots:** six roots fork out from behind the title along the bottom edge to both sides. They are clamped so they never
    climb, and they're excluded from the pulses' tip list.
  - **Mask:** the clear area is now an ellipse round the title, so the roots show either side of it (was a full-width band).
- Checks: console clean, 120 fps (worst frame 9 ms, during the gimmick), `__branchAt` works, no long frames across the
  WV→Loki cut, `vite build` passes.

### 29 Loki: approved by the owner.

### 30 Alice in Borderland, draft 2 (owner's notes: make every building more VFX-realistic, the blimp too; add random red beams from the sky; do the font)
- **City.** Three rows of buildings at three depths, each on its own cached layer:
  - `city-far` (deepest in the haze), `city-mid`, and `near`. `near` also holds the cylinder tower and our roof's parapet.
  - The beams are drawn between the middle row and `near`, so they strike the city *behind* the nearest blocks.
  - Each building (`abBuilding`) has:
    - a front face lit from the low sun on the left, and a foreshortened side face toward the screen centre (lit if it faces
      the sun, in lavender shade if not);
    - glass in one of three styles (pane grid, ribbon windows, or a curtain wall) that mirrors the dawn sky, with sun-glint
      panes and broken dark ones;
    - a sun-lit corner edge, a lit parapet line, rooftop plant rooms, water tanks and masts;
    - curtains of vines from the roof and moss from the street.
  - Haze is per row, plus ground haze at each row's base.
  - Rows are capped low in the middle so the hashtag reads on open sky.
- **Cylinder tower:** glass bands mirroring the sky, with slats foreshortened toward the edges, a concrete crown, a sheen down
  the lit side, and ivy shaded with the drum.
- **Parapet:** concrete with grain and rain stains, a lit cap, tufts of grass in the cracks.
- **Blimp:** a cached sprite (`paintAbBlimp`): an envelope shaded in 3D and lit from the low sun, gore seams, a faded red band,
  a rim light, tail fins, and a gondola with lit windows. It bobs a little as it drifts.
- **Red beams:** every 2.5–6.5 s a laser comes down from the top of the sky onto the city at the left or right third, never
  behind the monogram.
  - The beam is layered: a white-hot core in a red sheath, flickering, wider for a moment at the start. It lasts 1–1.6 s.
  - It throws a red and white flare where it strikes, and a puff of smoke rises after.
  - Dev hook: `__beam()`.
- **Cut timing:** the city layers are painted one per frame over the first frames after the cut, while the scene is still faded
  out. The cut has one 66–75 ms frame, but it stays even with all of the scene's painting delayed, so it comes from the cut
  itself, not this scene. Worth a look across the reel later.
- **Font:** Archivo Black (Google Fonts), the nearest free face to the show's bold geometric title. Also compared Michroma,
  Oswald and Bebas Neue. White letters with a card-red outline and a soft dark shadow (`filter`), so it reads on the bright dawn.
  Size 0.9, ink 277 px.
- Checks: logo top 237.4, console clean, 114 fps while a beam fires and 120 after, `__kq` gimmick still works,
  `vite build` passes.

### 30 Alice in Borderland: approved by the owner. Reel 24–30 complete.

## Idle home scene: Golden Garden, draft 1
The owner wants a simple, happy, joyful home scene. It opens the wedding, the reel cuts to a film for a short spell, then returns
to it. They chose "Golden garden" from four options (golden garden, balloons & confetti, fairy-light canopy, petal sky).
- **Scene:** `scenes.js` id `idle`, appended last so every film keeps its reel number. Flags: `idle: true` and `bright: true`.
  - Mood: low bloom (0.7 at threshold 0.78).
  - Hashtag: the default Playfair italic in warm brown `#8a5434`, with a cream glow so it reads on the cream light. Ink 263 px.
- **Hero `goldenGarden`:**
  - Cached layers:
    - the garden (`paintIdleGarden`): golden-hour gradient; foliage and roses melted by one 34 px blur round the edges,
      leaving the middle open; baked lens bokeh; the sun's haze from the upper left;
    - the sun's rays (`paintIdleRays`, half resolution);
    - sprites: 4 bokeh discs and 4 petal tones, each petal also in an out-of-focus version.
  - Per frame: the rays breathe; 26 bokeh discs drift up; 22 rose petals tumble on a breeze (the nearest big and blurred); a few
    sparkles twinkle. Bokeh and petals thin out where they cross the monogram.
  - Gimmick (first at 4.5 s, then every 8–13 s): petals and gold motes gather and circle the monogram, the letters glow deep
    gold, then everything bursts up and away as golden confetti (GPU sparks).
    - The glow is deep gold (`#f2a83a` / `#ffd98a`) and gentle: a white glow washed the gold monogram out on cream.
  - Dev hooks: `__joy()`, `__joyAt(a)`, `__joyS()`.
- **Engine:**
  - `idle` scenes are kept out of the shuffle bag (only reachable by `?movie=idle` or the picker for now).
  - They get no "Now Showing" caption.
  - The reel count in captions ignores them.
  - `body.idle` is toggled per scene; in CSS it drops the dark top and bottom scrims, which showed as a grey veil on the cream,
    and turns the studio line warm brown.
- **Not done yet:** the idle ↔ film scheduling (open on idle, cut to a film for a short spell, come back).
- Checks: logo top 237.4, console clean, 120 fps steady and during the gimmick (worst frame 9 ms), `vite build` passes.
  Keep the Browser pane visible when measuring: hidden, it reads ~33 fps.

### Idle draft 2 (owner's notes: drop the petal swirl, just the glow; smooth the N/T overlaps in the logo)
- **Gimmick:** glow only. The letters rise to a warm deep gold over 1.2 s, hold, and settle by 4.2 s. The petal swirl and the
  confetti burst are gone.
- **Logo crossings (`index.html`, every film):** the hard 10 px dark strokes at the N/T crossings, which read as black bars,
  are replaced with a soft cast shadow.
  - It's a 16 px warm-brown stroke at 55%, blurred (`#weave-soft`: 6 px Gaussian, 2 px down), then clipped to the strand beneath.
  - The strand on top now shades the one under it with a gradient instead of a slit.
- Checks: logo top 237.4, console clean, 120 fps during the glow, `vite build` passes.

### Idle draft 2: approved by the owner.

## Landing menu and play modes
The owner asked for a landing screen that is just a menu panel of three round buttons. Each mode goes full screen; the only
way back is a round exit button that appears when the pointer moves into the bottom-right corner.
- **Menu** (`index.html` `.menu`, styles at the end of `styles.css`): three glass circles with gold rings on the dark stage, with
  its dust drifting behind. A label appears under a button on hover.
  1. **Play reel** (`schedule`): a play triangle inside a loop arrow.
  2. **Garden only** (`idle`): the same icon with a "1" in the loop's gap.
  3. **Settings** (`settings`): a clock.
- **Modes** (`engine2d.js` `startMode`; `main.js` asks for full screen inside the click, then starts it):
  - `schedule`:
    - The home scene for 45 s, then one film for 20 s, then back, and so on.
    - Films come from a shuffled bag with no repeats until all 30 have played; after that, any film purely at random.
    - Nothing on screen but the scene (`body.clean` hides the studio line, captions, picker and hint).
    - Keys are off.
    - Test timings: `?idle=` and `?film=` (seconds).
  - `idle`: the home scene only (duration 1e9). Clean, keys off.
  - `settings`: the old behaviour: film rotation (the home scene isn't in it), studio line, captions, the scene picker, and
    keys (F full screen, ← →, Space, C, L).
  - Before a mode is picked nothing is scheduled, and the logo, hashtag, bars and helpers are hidden.
  - `body.ready`, which un-pauses the CSS intro animations, is only added on start, so the logo's intro plays when the show
    begins.
  - Click-anywhere-for-full-screen is gone.
- **Exit:** `main.js` toggles `body.near` within 170 px of the bottom-right corner, showing `.exit-btn` (the cursor shows there
  even if it had idled out). Clicking it leaves full screen and reloads to the menu, which resets the schedule cleanly; any test
  params except `mode` and `movie` are kept.
- **Testing:** `?mode=schedule|idle|settings` or `?movie=…` skip the menu (no full screen).
- **Fixed on the way:** the home scene's body class was `idle`, which already meant "mouse idle, hide the UI", so the dark scrims
  were dropping on every film whenever the mouse rested. It's now `home`.
- **Checks:**
  - Schedule ran garden → film → garden with no repeats (stranger-things, edge-of-tomorrow, project-hail-mary, sinners).
  - A 200-step simulation of the order: starts on the garden, alternates, the first 30 films are all different, random after.
  - Garden-only stays on the garden.
  - Exit returns to the menu; Settings from the menu shows its controls.
  - Console clean, `vite build` passes.
  - Full screen can't be confirmed in the preview pane (it doesn't enter there).

### Exit is now instant (owner: "after click back, it takes very long to render the menu")
- **Cause:** exit reloaded the page, and every load re-runs the full warm-up (all 31 scenes' art painted, shaders compiled):
  ~1.6 s of frozen screen in dev, more on a slower machine and while leaving full screen.
- **Fix:** exit returns to the menu in place, with no reload.
  - `engine2d.js` `stopMode()`:
    - ends the scene and disposes its effects;
    - drops its particles but keeps the stage dust;
    - resets the schedule (history, film bag, allShown), captions and props;
    - resets the hashtag to its default lettering, the body classes and the tint.
  - `main.js` also eases the GPU grade back to default, removes `playing`/`ready`, and rewinds the logo and hashtag intro
    animations (`animation: none` → reflow → `''`), so they replay on the next start.
- **Checks:**
  - The menu is back on the next frame (worst frame 9 ms; the rest is its 0.6 s fade-in).
  - Garden-only after an exit replays the intro (`markIn` and `rise` from 0).
  - Settings after a second exit plays films with captions.
  - Console clean, `vite build` passes.

### Schedule: films now play 15 s (was 20); the garden stays 45 s. `cfg.filmDur` default in `engine2d.js`.

### Play reel (case 1) is now films only, 20 s each, with the studio line and "Now Showing"
- Owner's request: drop the garden from case 1, give every film 20 s, and bring back two overlays only: the top line
  ("Mimeen Pictures · Presents") and the bottom caption ("Now Showing" plus the film's name).
- `engine2d.js`:
  - `nextIndex` for the schedule no longer alternates with the garden. Order: shuffled with no repeats until every film
    has played, then random.
  - `cfg.filmDur` defaults to 20; `?film=` still overrides it. `cfg.idleDur` is gone.
  - `startMode`: only garden-only gets `clean` and loses its caption.
- `styles.css`: `body.mode-schedule` hides the caption's reel/year line, the key hint and the picker.
- **Checks** (at 1440×810):
  - The films ran back to back with no garden (Stranger Things → Avengers: Endgame → The Odyssey).
  - The studio line and "Now Showing · <title>" both show, and the reel/year line, hint and picker stay hidden.
  - Garden-only still has no bars, and its logo top is still 237.4 px.
  - Console clean.
- The record-mode stash (`stash@{0}`) still uses `cfg.idleDur` and garden alternation. Adjust it when it is popped.

### About Time: the couple is hidden (owner's request)
- `stormWedding` (heroes.js) draws Tim and Mary, along with their ground shadow, only when the scene passes
  `couple: true`. About Time doesn't, so the lawn is empty.
- The cutout art and the umbrella code stay in place; add `{ couple: true }` to its `stormWedding` entry to bring them
  back.
- Checked at 1440×810: marquee, lights, lawn, sun and petals are all intact, with no figure. Console clean.

### After Party: a second home scene on its own menu button (draft 4: a real Shibuya street, power on the beat)
- Owner's request: an energetic idle scene for the after party, playing only from a new menu button labelled "After Party"
  (icon: a music note in the loop arc). The music will be pop (English and Thai) and anime songs.
- **History:**
  - Draft 1 (a concert stage) was rejected.
  - Draft 2 was a rainy Shibuya crossing in red and black, after King Gnu's "SPECIALZ" opening (Jujutsu Kaisen season 2;
    the reference video is in `ref/`). Its events were everyday incidents.
  - Draft 3/3b had six jujutsu-style events (black lightning, slashes, orbs, dome, talismans, eyes) and a colour-shifting logo.
  - Draft 4 (2026-12-04) follows the owner's note: "a rich, VFX-realistic Shibuya city view; focus on the logo VFX: power
    particles only (no objects), aura, not too many lines or beams; power aura or blasts on the beat rhythm; keep the slash,
    which they liked, but make it richer".
    - All draft-3 events are gone except the slash, along with the sky lightning, comets, pulse ring, the logo's dashed
      currents, the dry run, and the art for the dome, seal, talisman and rays.
  - Everything is original and takes only the mood: no characters, techniques or names from the show.
- **Scene:** `shibuyaNight` (heroes.js), scene id `party` (scenes.js), marked `idle: true`.
- **The city is a 3D street view**, projected by `sbyCam`:
  - Camera: eye height 1.7 m, F = 0.82·W, horizon at 54 % of the picture.
  - Built once by `sbyWorld()` from `rng(7301)`, in metres:
    - towers down both sides, with facades at X ±15 from z 9 to 118;
    - the block across the far end at z 128, with a screen tower in the middle; its screen (X ±9, Y 22–40) hangs just
      above the monogram;
    - a hazy skyline at z 380–580;
    - lamps every 18 m.
  - `paintSbyCity(c, g, mode)` paints three cached layers, each turned into an ImageBitmap. Each comes from its own
    seeded rng, so all three line up exactly.
    - **base:** the city unlit. Red sky and low cloud, wet road, pavements, lane marks, two zebra crossings (z 16–22
      and 109–115), facades with fog by distance, floor lines, dark panes, shopfronts, sign boxes, lamp poles.
    - **lit:** the lights on black, with solid things painted black so they hide the lights behind them. Windows (most
      dim, a few bright, lit from the ceiling), shopfronts and their spill on the pavement, the shops' light washing up
      the facades, vertical signs (カラオケ, 居酒屋, 焼肉…) with halos, billboards, lamps with light cones in the rain,
      rooftop red lights, and the glow at the end of the street. `paintSbyLit` bakes in bloom by adding the layer,
      blurred twice, onto itself.
    - **refl:** the same lights mirrored under the road (Y → −Y), stretched ×1.5, blurred, and broken by ripples.
  - **Per frame:**
    - the big screen, changing every bar between waves of power, 祝, a beat pulse and MEEN × MI, with a halo and a
      rippling reflection down the road;
    - billboards pulsing on the beat;
    - rain, splashes, foreground bokeh.
  - **Background only, soft and dim (owner's note, 2026-12-04):** the owner asked for no people or cars, and for the
    background to be dimmer and blurrier so the logo and hashtag stand out.
    - Each layer is blurred once as it is painted (4.5 px; the reflections 3 px), and the base is darkened by 50 %.
    - The lights are drawn at `SBY_DIM` 0.55.
    - The screen is drawn into a canvas at 1/5 size and scaled up, so it is out of focus too.
    - A soft dark shade sits behind the monogram and the hashtag.
- **Beat clock:** 124 bpm (`SBY_BEAT`), first beat at 2 s. The app has no audio, so the clock is free-running.
  - Every beat: the aura pulses and power bursts off the letters (GPU glow, fire and sparks from points sampled along
    them), bigger on each bar's first beat. The city's lights breathe with it.
  - Beats 12–15 of each 16 are the **charge**: power spirals into the letters from all round, the city dims, the aura
    swells, and the picture rumbles.
  - **Drop** on beat 16 (the first at about 9.7 s), cycling through three kinds:
    - **blast:** power bursts out of the letters. A ring of glow particles races out as the shockwave, with sparks, an
      upward fire column, a smoke ring, a white-hot core and a flash.
    - **slash:** eight blades on the eighth notes. Each cut sweeps white-hot in a red bloom; the city on either side
      slides apart over a black gap with molten edges (white → orange → red as it cools). Each cut throws a glow bloom,
      70 sparks, 36 dark chips falling under gravity, dust and embers. The last two cross in an X through the monogram,
      with a burst on beat 4.
    - **dark spark** (`'flash'`; owner asked for a "black flash" effect, 2026-12-05): two hits, half a beat apart.
      - On each hit the canvas goes black (0.9) for 75 ms, then a red flare fades over the next 0.2 s. The monogram,
        hashtag and title stay lit through the blink.
      - Jagged arcs crackle off the letters: black cores in red halos, from `boltPts`, re-struck every 45 ms. They
        shrink as each hit decays and fade out by 1.9 s.
      - Each hit also throws sparks, black chips and red glows off the letters, a dark smoke ring, a kick and a glitch.
      - The colour cuts straight to crimson on the hit, with no blend, so the logo never shows another colour under
        the red arcs.
  - Colour: the blast and slash move the power on through blue → violet → ember (blended over 0.5 s); the dark spark
    is always crimson. So every colour still shows: blast blue, slash violet, spark crimson, blast ember, and so on.
  - Dev hook: `__sby.drop('blast' | 'slash' | 'flash')`.
- **Logo:**
  - `cursedLogo()` (SVG) is one shape:
    - the three letter paths are filled in one group, with one opacity for the whole, so nothing doubles where the
      strokes cross;
    - the hot rim is masked off inside the letters, so it traces only the outer silhouette, with no lines where one
      stroke crosses another;
    - the gold monogram underneath (with its interlace shadows) is hidden while the scene plays and restored on remove.
      This is the owner's fix, for this scene only.
  - The fill is dark, with a climbing band of energy; it and the rim are driven by the power level.
- **Hashtag and title** (owner: revise the hashtag's font and colour; add "After Party" text, then make it bigger; the
  brush-script hashtag felt out of place):
  - Both use Chakra Petch italic 700, a sleek, fast italic that fits the neon street beside the script monogram. It
    replaced Kaushan Script (out of place) and Dela Gothic One (the original), after trying fonts in place in the scene.
  - Both have a white-hot gradient fill and glow in the power's colour. The hashtag reads `--sby-pw` and `--sby-tint`,
    which `shibuyaNight` sets on `.hashtag` as the colour moves and removes on dispose.
  - The side lines (owner: revise them; then no slanted ticks, just a line, with flame flowing out from the hashtag)
    are for this scene only. The scene adds `.sby-tag` to `.hashtag`, and `styles.css` draws each side as a 16vmin
    line in the power's colour, white-hot by the text and fading out at its far end (a mask).
    - No gap (owner: the space between line and hashtag looked odd; blend it into the glow). The flex gap is 0, and
      each line runs 0.45em in under the lettering, behind it (`z-index: -1` in the now-isolated `.hashtag`). A soft
      bloom of the power's colour at its inner end merges it into the hashtag's own glow. The line's own glow is centred
      at that inner end too (owner: the glow sat mid-line and looked odd), so it is brightest by the text and fades out.
    - Along it, streaks of flame race outward, away from the text, on a 1.2 s loop: three background layers of
      different lengths and speeds (a hot-headed tongue and two thin streaks), so the flicker never falls in step.
    - The glow is painted into the backgrounds, not a `filter`: with a drop-shadow, the animation repainted it every
      frame and cost about 4 fps. `will-change: transform` keeps the lines on their own layer. The scene measures 120 fps
      with them, the same as without.
    - The class comes off on dispose, so the gold lines return for the films. The scene pads `.tag-text` sideways by 0.15em
    so the gradient covers the italic's slant.
  - The title "AFTER PARTY" is large: 0.058 of the picture height, the owner's 10 % trim. It sits 0.05 of the picture
    height below the hashtag, so it reads as one lockup with it, and breathes on the beat.
    - It is drawn on the canvas from a cached image, one per colour. The hashtag's position is read every 0.5 s.
  - The Google Fonts link loads Chakra Petch, and its `text=` subset now also covers `AFTERPARTY`.
  - Aura on the canvas: a wide and a tight pre-blurred image per colour (8 in all). The old and new colours are
    crossfaded; the aura swells on the beat and in the charge.
  - Flames off the letters: their rate and size follow the beat, charge and flare.
  - Also: mist, orbiting motes, embers.
- **Warm-up:** city layers one a frame from the first frame, aura images one a frame, letter points 40 a frame (cached
  across runs). A resize keeps the old layers up, stretched, until the new ones are ready, and repaints the auras at the
  new size.
- **Mode `party`** (engine2d.js) is unchanged: it runs forever and is overlay-free; `?mode=party` skips the menu.
  - In dev, `window.__sby.drop('blast' | 'slash')` fires a drop now, and `window.__sby.state` reports the beat, charge,
    event, colour and walk signal.
- **Checks** (at 1440×810, pane visible):
  - The logo top is at 237.4 px, and the console is clean.
  - Rest, blast and slash all run at 120 fps; the worst frame is 9.4 ms.
  - `blurred()` now frees its scratch canvas right away, so big blurs leave nothing for the garbage collector.
  - From a fresh load: two long frames (50 ms and 33 ms) at about 0.5 s, under the opening fade.
  - Resizing to 1280×800 and back brings the city and aura back.
  - Garden-only and Play reel are unchanged.
