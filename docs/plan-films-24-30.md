# Plan: seven new films (reel 24–30)

The owner picked seven titles from the reference pack
(`~/Documents/ChatGPT/wedding-anime-opening/output/wedding-reference-pack/`). They are added after Toy Story 5,
so the reel grows from 23 to 30 films. **Both numbers are given below. The handoff and tracker use reel numbers.**

| Reel | Pack | Title | Kind | id (scenes.js) | Prefix |
| --- | --- | --- | --- | --- | --- |
| 24 | 37 | Kung Fu Hustle (2004) | film | `kung-fu-hustle` | `KH` |
| 25 | 38 | Chainsaw Man – The Movie: Reze Arc (2025) | anime film | `chainsaw-man-reze` | `CM` |
| 26 | 39 | Demon Slayer: Kimetsu no Yaiba Infinity Castle (2025) | anime film | `demon-slayer-infinity-castle` | `DS` |
| 27 | 42 | Stranger Things (2016) | series | `stranger-things` | `ST` |
| 28 | 43 | WandaVision (2021) | series | `wandavision` | `WV` |
| 29 | 44 | Loki (2021) | series | `loki` | `LK` |
| 30 | 50 | Alice in Borderland (2020) | series | `alice-in-borderland` | `AB` |

Prefixes must be unique in heroes.js. `KF` (Kung Fu Panda), `RUNES`, `gold`, `BF_`, `TS`, `CC` and `LS` are taken, so grep each
new name before using it.

## Rules every scene must pass (from the handoff and memory)

- **No characters.** Every still in the pack is a character close-up. The scene is a place or a prop plus light, the way the
  surfboard replaced Stitch. Real or copyrighted figures are not drawn.
- **Wedding-friendly.** These titles lean on gore, demons and death games. Use their gentle moments: festivals, fireworks, lights,
  homes. No blood, monsters or death games on screen (Coco's tombstones were removed for the same reason).
- **VFX-realistic, cheap per frame.** Paint heavy art once into cached `art()` layers. Per frame, draw only light, particles and a
  few moving sprites. No per-frame 3D (Rainbow Road ran at 21 fps and was rejected). This applies to the anime titles as well.
- **Bright vs night.** Bright scenes get `bright: true` plus `['brightLogo', {glow, ink}]` and no dark veil. Night scenes may keep a
  subtle veil.
- **Logo gimmick = light/VFX on the monogram**, not a prop. First at about 4–5 s, then every 8–13 s, only once faded in,
  cleaned up in `dispose`. Dev hooks: `__x()`, `__xAt(a)`, `__xS()`.
- **Nothing important under the studio line or the "Now Showing" caption.**

## Owner's picks (2026-12-03)

Mode: **unattended batch**. Draft all seven back to back, skip fonts, and log each choice in the handoff for review.

| Reel | Scene | Bright? |
| --- | --- | --- |
| 24 Kung Fu Hustle | Pigsty Alley at golden hour + Buddhist Palm gimmick | bright |
| 25 Chainsaw Man | Summer festival fireworks over the river + firework ring gimmick | night |
| 26 Demon Slayer | The Infinity Castle (cached sliding layers) + biwa strum / fire swirl | night (amber) |
| 27 Stranger Things | Christmas-lights alphabet wall + blink-and-neon gimmick | night |
| 28 WandaVision | B&W 1950s sitcom room + colour-bleed gimmick | neutral |
| 29 Loki | Timeline tree at the end of time + branch / TemPad gimmick | night |
| 30 Alice in Borderland | **Cards in the wind** over a dawn sky (not the ★ option) | bright |

## Proposed scenes (★ = recommended)

### 24 Kung Fu Hustle
- ★ **Pigsty Alley at golden hour.** A ring of three-storey 1940s tenements round a dusty courtyard: laundry lines, bamboo
  poles, the landlady's balcony with hair-curler pinks, sun haze, swallows. Bright. Gimmick: **the Buddhist Palm**. A giant
  golden palm print descends from the clouds, then presses a glowing palm seal into the monogram, and dust rings blow out.
- **The lollipop wall.** The old cinema poster wall from the first still, with the swirl lollipop on its stick as the hero prop and a
  soft late-afternoon street. Bright. Gimmick: the lollipop's rainbow swirl spins onto the letters.
- **Palm imprint from above.** The courtyard seen from the sky with a hand-shaped crater (the finale), clouds parting. Bright.
- **The guzheng.** A lone guzheng on a table in the empty courtyard at dusk. Gimmick: blades of sound (the Harpists) as rings
  of light that pluck the letters.

### 25 Chainsaw Man – Reze Arc
- ★ **Summer festival fireworks.** From the second still: a wooden railing in the foreground, a night river and town below,
  golden-white and violet chrysanthemum fireworks filling the sky, smoke lit from inside. Night. Gimmick: one big
  firework bursts into a ring centred on the monogram and the letters flare gold-pink.
- **The café in the rain.** A small 90s café at dusk seen through a rain-streaked window, with a red gerbera in a glass on the table
  (Reze's flower). Night. Gimmick: the flower glows and a petal-light sweep crosses the letters.
- **School pool at night.** The empty school pool under moonlight, caustics, a few floating petals. Night.
- **Telephone booth in the rain.** Night.

### 26 Demon Slayer: Infinity Castle
- ★ **The Infinity Castle.** Endless wooden balconies, shoji walls and paper lanterns stacked up, down and sideways in warm amber
  (the poster's look), with depth haze. Cached layers slide or swap, never per-frame 3D. Night/amber. Gimmick: **the biwa
  strum**. A ripple of sound runs out, the room layers shift one step, and Hinokami Kagura fire swirls round the letters.
- **The wisteria forest at night.** Hanging wisteria glowing violet, fireflies, moonlight (the series' gentlest image). Night.
  Gimmick: a Water Breathing wave of blue ink-brush water wraps the monogram.
- **Crossed nichirin blades.** From the first still: two swords crossed in front of a bright shoji, backlit. Gimmick: the blades
  flash and sparks run onto the letters.

### 27 Stranger Things
- ★ **The Christmas-lights alphabet wall.** The Byers' living room at night: floral wallpaper with A–Z painted under a string of
  coloured C7 bulbs, a lamp, a tube TV. Night, cosy. Gimmick: the bulbs blink out a word (the couple's initials, or "M I"),
  then a red-blue Upside-Down crackle runs through the letters and the monogram glows neon red like the title.
- **The Snow Ball.** The 1984 middle-school dance: a gym with balloons, a paper snowflake arch, a glitter ball, blue light.
  Night, very wedding. Gimmick: the glitter ball throws spots over the letters.
- **Bikes on the road at night.** Three bike headlamps, Hawkins woods, the moon (the poster). Night.
- **Starcourt Mall fireworks.** Night.

### 28 WandaVision
- ★ **The 1950s sitcom living room in black and white.** After the first still: drapes, a lamp, a door, a dance floor, all
  in film grain on a curved TV-screen vignette. Night/neutral. Gimmick: **colour bleeds in**. Chaos-magic red wisps curl into
  the monogram and the whole frame floods from B&W into Technicolor, then the static fades back.
- **The stack of TVs.** The poster's stack of decade TVs against floral wallpaper, each screen showing a different era (static,
  colour bars, scan lines). Gimmick: every screen syncs to the monogram.
- **The Hex wall over Westview.** Bright. A red shimmering dome boundary over the suburb at dusk.

### 29 Loki
- ★ **The Sacred Timeline loom / Yggdrasil.** The end of time: glowing green-gold timelines branching like a tree from a throne
  silhouette in a vast dark space, with the giant TVA clock face from the poster behind. Night. Gimmick: a branch splits off,
  races to the monogram and wraps it in green-gold light, then a TemPad door opens and closes on it.
- **The TVA office.** Mid-century corridors, amber lamps, the big clock, pneumatic tubes, Miss Minutes on monitors (not drawn).
  Gimmick: a TemPad time door opens behind the logo.
- **Lamentis-1.** The purple moon breaking up, the planet falling. Night, dramatic.

### 30 Alice in Borderland
- ★ **Deserted Shibuya overgrown at dusk.** The empty scramble crossing gone green with vines, the blimp overhead trailing
  a giant playing card, red laser beams in the sky (the poster). Peaceful, no game shown. Gimmick: the blimp's card
  flips to the **King and Queen of Hearts**, then hearts-red light runs through the letters, "GAME CLEAR" fireworks.
- **The Beach rooftop.** From the first still: a sunlit resort rooftop garden with white flowers and a pool. Bright.
  Gimmick: a giant heart card turns above the logo.
- **Cards in the wind.** Playing cards blown across a dawn sky. Bright.

## Fonts (owner downloads; the poster lettering is the target)

| Reel | Poster lettering | Candidate | Watch out for |
| --- | --- | --- | --- |
| 24 Kung Fu Hustle | heavy red rounded slab with a black outline | Google fallback: **Bowlby One** or **Titan One**; red with a black edge via `font.color`/`shadow` | |
| 25 Chainsaw Man | white blocky stencil with splatter | fan "Chainsaw Man" font; fallback **Bungee** / **Black Ops One** | fan fonts are often caps-only and lack "#": plan a `hash` fallback |
| 26 Demon Slayer | black brush-serif ("DEMON SLAYER") with a red brush ring | fan "Demon Slayer" font; fallback **Cinzel Decorative** / **Yuji Syuku** | CJK and fan fonts: check Latin lowercase and "#" |
| 27 Stranger Things | ITC Benguiat, red neon outline | fan "Benguiat" look-alike; Google fallback **Libre Baskerville** bold; red neon `shadow` | Benguiat is commercial; use a free look-alike |
| 28 WandaVision | white 50s monoline script with speed lines | fan "WandaVision" font; fallback **Monoton** / **Pacifico** | |
| 29 Loki | carved green/gold blackletter-meets-sans | fan "Loki" font; fallback **UnifrakturCook** / **Cinzel** | |
| 30 Alice in Borderland | white tall serif with card suits inside the letters | fan font if any; fallback **Abril Fatface** / **Playfair Display SC** | |

Hashtag ink target 260–300 px, logo top 237.4 px. Fonts follow the existing flow: owner sends a file or zip, I unzip in the
scratchpad, read the licence, copy into `public/fonts/`, add an `@font-face` in `src/styles.css`.

## Code plan

- **heroes.js.** Append one banner section per film, numbered "24" … "30", after the existing Toy Story/Odyssey sections. Same
  pattern as `kidRoom` / `cocoBridge`: `def('<hero>', (A, o) => { const art = Art(A); … return { update, draw, dispose } })`,
  cached painters `paint<Prefix>…`, a layout constant (`KH = {…}`), dev hooks under `import.meta.env?.DEV`, `letterGlow('fx-…')`
  for the monogram flare, `A.gpu.emit` for sparks. Stay in heroes.js: the toolkit helpers are module-local, so splitting
  needs an export refactor, which isn't worth doing now.
- **scenes.js.** One entry per film appended after `toy-story-5`: `id`, `title`, `year`, `tint`, `fx`, `mood`, `layers: []`,
  `bright` plus `brightLogo` when it is daylit, and `font` left default until the owner picks one.
- **styles.css.** Only `@font-face` additions and any `.fx-…` class a gimmick needs.
- **Tracker.** Seven new rows in `docs/scene-revision-checklist.md` (added now, "not started").

## Per-film definition of done

1. Scene drafted, checked in the browser pane at 1440×810 with the pane visible (a hidden pane throttles rAF).
2. 60 fps steady, console clean, logo top 237.4 px.
3. Gimmick fires on its timer and from its dev hook; cleans up on reel change.
4. Hashtag ink 260–300 px once the font lands.
5. Glitch: picker cut in and out against the neighbouring films, plus a direct load `?movie=<id>`.
6. Tracker row ticked; a handoff entry (choice, alternatives passed over, hooks, gotchas).

After all seven: a full-reel run (`?dur=4`, about 150 s for 30 films) with no console errors, and `vite build` passes.

## Order and rhythm

The owner's usual loop, one film at a time: scene card → draft → visual notes → "passed" → next. Or, if the owner says so, an
unattended batch: build the ★ scene for each, skip fonts, and log choices here and in the handoff for review.
Suggested order is reel order (24 → 30). The bright scenes (Kung Fu Hustle, Alice) alternate with the night ones, so the reel
doesn't run three dark films in a row.
