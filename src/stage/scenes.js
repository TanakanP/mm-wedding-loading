/* ------------------------------------------------------------------
   scenes.js — one "reel" per film from the shortlist.

   Each film plays ONE big signature effect (drawn in heroes.js) instead
   of lots of small particles. Fields:
     fx      [['hero'], ['atmosphere', {opts}]…]: the big effect, then optional atmosphere layers
             (motes, neonRain, bokehCity, ash, stars, glints, candles, petalsFall) from heroes.js
             (side-placed effects take opts.side: -1 left, 1 right)
     tint    colour of the background glow           year  shown in caption
     mood    the film's colour grade on the GPU: exposure, sat(uration), contrast, lift (faded blacks),
             split-toning (shadow / high colours, 0.5 grey = neutral), bloom, threshold, grain, vignette
     layers  optional extra particle layers (engine.js), normally empty
     bright  true for daylit films: hides the page's dark halo behind the logo (the hero paints a soft light glow instead)
     font    the #MeenToBeWithMi lettering, matched to the poster title: { family, style, weight, size (× default),
             spacing, case }; omit for the default Playfair italic. Web fonts load in index.html
------------------------------------------------------------------- */
  // films whose pieces must sit on opposite sides share one random side, picked per page load
  const side = () => (Math.random() < 0.5 ? -1 : 1);
  const SD = { gs: side(), lilo: side(), bb: side() };
  const SCENES = [
    // the blue door swings open; warm light pours out
    { id: 'notting-hill', title: 'Notting Hill', year: 1999, tint: '#3d6fb5', fx: [['door'], ['heartbeat'], ['motes', { colors: ['#ffe2b0'], rate: 5, size: [3, 7], rise: 5 }]],
      mood: { exposure: 1.05, sat: 0.95, contrast: 0.92, lift: 0.04, split: 0.3, shadow: '#6f7f95', high: '#c8a888', bloom: 1.2, grain: 0.12, vignette: 0.55 }, layers: [],
      // the poster title is Goudy Old Style (Sorts Mill Goudy is a free revival)
      font: { family: "'Sorts Mill Goudy', 'Goudy Old Style', Baskerville, Georgia, serif", style: 'normal', size: 1.15, spacing: '0.01em' } },
    // the Goblet's blue fire flares red and spits out a name
    { id: 'goblet-of-fire', title: 'Harry Potter and the Goblet of Fire', year: 2005, tint: '#2a5bd7', font: { family: "'Harry P', 'Cinzel', 'Times New Roman', serif", style: 'normal', weight: 400, size: 1.45, spacing: '0.02em' }, fx: [['goblet'], ['candles'], ['priori']],
      mood: { exposure: 1.06, sat: 0.8, contrast: 1.1, lift: 0.04, split: 0.4, shadow: '#5a7494', high: '#b8c8e0', bloom: 1.3, threshold: 0.45, grain: 0.14, vignette: 0.6 }, layers: [] },
    // the red-dress wedding under the marquee on a golden evening; time stops and runs backwards
    // poster title "aboutTime": a Gotham-style sans in two weights (Montserrat), the names in the heavier one
    { id: 'about-time', bright: true, title: 'About Time', year: 2013, tint: '#b0473a', font: { family: "'Montserrat', 'Gotham', 'Avenir Next', 'Century Gothic', sans-serif", style: 'normal', weight: 300, size: 0.92, spacing: '-0.01em', mix: { weight: 600, words: ['Meen', 'Mi'] }, shadow: '0 1px 3px rgba(40,26,20,0.6), 0 0 12px rgba(40,26,20,0.25)' }, fx: [['stormWedding'], ['timeRewind'], ['brightLogo', { glow: '#fff0dc', ink: '70,40,30' }]],
      mood: { exposure: 1.05, sat: 0.92, contrast: 0.9, lift: 0.05, split: 0.35, shadow: '#7a6a6a', high: '#d0a070', bloom: 1.25, threshold: 0.45, grain: 0.12, vignette: 0.55 }, layers: [] },
    // the enchanted rose under glass, losing a petal
    { id: 'beauty-and-the-beast', title: 'Beauty and the Beast', year: 2017, tint: '#d9a42a',
      font: { family: "'Cormorant Garamond', Garamond, Georgia, serif", style: 'normal', weight: 600, size: 1.22, spacing: '0.026em' },
      fx: [['ballroom'], ['rose', { side: SD.bb }],
        ['motes', { colors: ['#ffd59a'], rate: 3 }], ['roseEnchantment']],
      mood: { exposure: 1.12, sat: 1.12, contrast: 1.02, lift: 0.05, split: 0.35, shadow: '#9a7058', high: '#ffd890', bloom: 1.3, threshold: 0.5, grain: 0.08, vignette: 0.45 }, layers: [] },
    // the clock-tower finale: lightning strikes the monogram, runs down the cable to the hook, 88 mph and gone
    { id: 'back-to-the-future', title: 'Back to the Future', year: 1985, tint: '#ff7a1a', font: { family: "'BTTF 2002', 'Russo One', Impact, 'Arial Black', sans-serif", style: 'normal', weight: 400, size: 0.7, spacing: '0.02em', text: '#MEEN>tobewithmi', hash: { family: "'Russo One', Impact, 'Arial Black', sans-serif", weight: 400 } }, fx: [['clockTower']],
      mood: { exposure: 1.04, sat: 1.12, contrast: 1.06, lift: 0.04, split: 0.35, shadow: '#5a5a8a', high: '#ffc890', bloom: 1.2, grain: 0.12, vignette: 0.55 }, layers: [] },
    // the train fight: webs shot onto the monogram drag the elevated train to a stop
    { id: 'spider-man-2', bright: true, title: 'Spider-Man 2', year: 2004, tint: '#c8202e', font: { family: "'Mightyspidey', 'Russo One', Impact, 'Arial Black', sans-serif", style: 'normal', weight: 400, size: 0.57, spacing: '0.01em', color: '#ffffff', shadow: '2px 0px 0 #8a1420, -2px 0px 0 #8a1420, 0px 2px 0 #8a1420, 0px -2px 0 #8a1420, 1.5px 1.5px 0 #8a1420, -1.5px 1.5px 0 #8a1420, 1.5px -1.5px 0 #8a1420, -1.5px -1.5px 0 #8a1420, 0 4px 8px rgba(40,10,20,0.45)' }, fx: [['trainFight', { day: true }], ['brightLogo', { glow: '#fff4e6', ink: '40,30,60' }]],
      mood: { exposure: 1.02, sat: 1.1, contrast: 1.06, lift: 0.02, split: 0.2, shadow: '#4a6a9a', high: '#fff0d8', bloom: 1.0, threshold: 0.72, grain: 0.08, vignette: 0.45 }, layers: [] },
    // spider-sense: a great web spun behind the monogram; the sense fires, time slows and red/blue pulses race out along the web
    { id: 'spider-man-brand-new-day', bright: true, title: 'Spider-Man: Brand New Day', year: 2026, tint: '#2a4fd8', font: { family: "'Speedy', 'Russo One', Impact, 'Arial Black', sans-serif", style: 'normal', weight: 400, size: 0.82, spacing: '0.02em', color: '#ffffff', shadow: '2px 0px 0 #1a3a9a, -2px 0px 0 #1a3a9a, 0px 2px 0 #1a3a9a, 0px -2px 0 #1a3a9a, 1.5px 1.5px 0 #1a3a9a, -1.5px 1.5px 0 #1a3a9a, 1.5px -1.5px 0 #1a3a9a, -1.5px -1.5px 0 #1a3a9a, 0 4px 8px rgba(10,20,60,0.45)' }, fx: [['spiderSense', { day: true }], ['brightLogo', { glow: '#f4f8ff', ink: '30,40,80' }]],
      mood: { exposure: 1.0, sat: 1.08, contrast: 1.08, lift: 0.02, split: 0.2, shadow: '#3a6a98', high: '#fff2e0', bloom: 1.0, threshold: 0.72, grain: 0.08, vignette: 0.45 }, layers: [] },
    // "On your left": sling-ring portals spark open across the ruined battlefield, the last one round the monogram
    { id: 'avengers-endgame', title: 'Avengers: Endgame', year: 2019, tint: '#6a2bbf', font: { family: "'Avengeance', 'Russo One', Impact, 'Arial Black', sans-serif", style: 'normal', weight: 400, size: 1.0, spacing: '0.02em', hash: { family: "'Arial Black', Impact, sans-serif", weight: 900 } }, fx: [['endgamePortals'], ['ash', { color: '#8a7070', rate: 5, embers: 0.25 }]],
      mood: { exposure: 1.06, sat: 1.1, contrast: 1.06, lift: 0.03, split: 0.35, shadow: '#6a4a8a', high: '#ffc880', bloom: 1.15, threshold: 0.6, grain: 0.1, vignette: 0.52 }, layers: [] },
    // the Everything Bagel, a void ringed with everything
    { id: 'everything-everywhere', title: 'Everything Everywhere All at Once', year: 2022, tint: '#7b5cff', font: { family: "'Slug and Lion', 'Archivo Black', 'Arial Black', sans-serif", style: 'normal', weight: 400, size: 1.12, spacing: '0.02em' }, fx: [['everythingBagel'], ['verseJump']],
      mood: { sat: 0.9, contrast: 1.08, split: 0.25, shadow: '#2a3a4a', high: '#e8f0ff', bloom: 1.2, grain: 0.12, vignette: 0.6 }, layers: [] },
    // the logo boxed like a doll in a pink display box
    { id: 'barbie', bright: true, title: 'Barbie', year: 2023, tint: '#ff4fa3', font: { family: "'Barbie', 'Pacifico', 'Brush Script MT', cursive", style: 'normal', weight: 400, size: 0.85, spacing: '0', color: '#e5157f', shadow: '0 0 2px #fff, 0 0 10px rgba(255,255,255,0.95), 0 0 22px rgba(255,240,250,0.8)' }, fx: [['barbieland'], ['hiBarbie'], ['brightLogo', { glow: '#fff2f8', ink: '120,30,80' }]],
      mood: { exposure: 1.05, sat: 1.12, contrast: 1.04, lift: 0.02, split: 0.2, shadow: '#5a6aa0', high: '#fff0e0', bloom: 1.1, threshold: 0.72, grain: 0.06, vignette: 0.42 }, layers: [] },
    // a sunny day in the Mushroom Kingdom: Peach's castle on its hill, a Super Star flies into the monogram
    { id: 'super-mario', bright: true, title: 'The Super Mario Bros. Movie', year: 2023, tint: '#3a8ee8', font: { family: "'Gamtex', 'Russo One', Impact, 'Arial Black', sans-serif", style: 'normal', weight: 400, size: 0.9, spacing: '0.02em' }, fx: [['mushroomKingdom'], ['marioWorld', { side: 1 }], ['starPower'], ['brightLogo', { ink: '30,50,110' }]],
      mood: { exposure: 1.05, sat: 1.12, contrast: 1.04, lift: 0.02, split: 0.2, shadow: '#5a6aa0', high: '#fff0e0', bloom: 1.1, threshold: 0.72, grain: 0.06, vignette: 0.42 }, layers: [] },
    // the city of districts at golden hour; the couple ride the train roof into the sunset
    { id: 'zootopia-2', bright: true, title: 'Zootopia 2', year: 2025, tint: '#3fa86b', font: { family: "'Zootopia JPosters', 'Playfair Display', serif", style: 'normal', weight: 400, size: 0.88, spacing: '0.02em', hash: { family: "'Arial Black', Impact, sans-serif", weight: 900 }, color: '#ffffff', shadow: '2px 0px 0 #17405e, -2px 0px 0 #17405e, 0px 2px 0 #17405e, 0px -2px 0 #17405e, 1.5px 1.5px 0 #17405e, -1.5px 1.5px 0 #17405e, 1.5px -1.5px 0 #17405e, -1.5px -1.5px 0 #17405e, 0 4px 8px rgba(20,40,60,0.45)' }, fx: [['zooCity'], ['brightLogo', { glow: '#fff4dc', ink: '60,40,20' }]],
      mood: { exposure: 1.08, sat: 1.2, contrast: 1.0, split: 0.3, shadow: '#4a8a7a', high: '#d0c080', bloom: 1.2, grain: 0.08, vignette: 0.5 }, layers: [] },
    // the final duel's ring of magenta fire under a starry night; a rapier and a sickle lie on the ground
    { id: 'puss-in-boots', title: 'Puss in Boots: The Last Wish', year: 2022, tint: '#e0a03a', font: { family: "'Berkshire Swash', Georgia, serif", style: 'normal', weight: 400, size: 1.0, spacing: '0.01em' }, fx: [['flameDuel']],
      mood: { exposure: 1.04, sat: 1.15, contrast: 1.06, lift: 0.03, split: 0.35, shadow: '#1a2a6a', high: '#ff9ad8', bloom: 1.2, threshold: 0.6, grain: 0.1, vignette: 0.6 }, layers: [] },
    // "By the power of Grayskull!" the Power Sword raised on its peak under a clear night of falling stars; lightning floods the monogram
    { id: 'masters-of-the-universe', title: 'Masters of the Universe', year: 2026, tint: '#9b59ff', fx: [['powerSky'], ['powerSword', { side: 1, size: 0.85, top: 0.08, blade: 0.78, k: 0.3, wide: 1.19, every: [6, 9], first: 4, flood: true }], ['memeSlot', { x: 0.17, w: 0.24, h: 0.56 }]],
      font: { family: "'Metal Lord', 'Cinzel', Georgia, serif", style: 'normal', weight: 400, size: 1.15, spacing: '0.01em' },
      mood: { sat: 1.1, contrast: 1.15, split: 0.45, shadow: '#5a3a8a', high: '#c8a0e0', bloom: 1.4, threshold: 0.45, grain: 0.12, vignette: 0.7 }, layers: [] },
    // the High Sun Games maze in Neverwinter at golden hour; its walls shift; a d20 of light lands on 20 and gilds the monogram
    { id: 'dungeons-and-dragons', title: 'Dungeons & Dragons: Honor Among Thieves', year: 2023, tint: '#a8323a', fx: [['neverwinterMaze']],
      font: { family: "'Dragon Hunter', 'Cinzel', Georgia, serif", style: 'normal', weight: 400, size: 0.92, spacing: '0.02em' },
      mood: { exposure: 1.04, sat: 1.1, contrast: 1.06, lift: 0.02, split: 0.4, shadow: '#3a2a50', high: '#ffc070', bloom: 1.3, threshold: 0.5, grain: 0.1, vignette: 0.62 }, layers: [] },
    // the flooded Louvre through one repeating day: bright morning to sunset, then the Omega sparks and the day resets
    { id: 'edge-of-tomorrow', bright: true, title: 'Edge of Tomorrow', year: 2014, tint: '#4ab3ff', fx: [['floodedLouvre']],
      font: { family: "'Saira Stencil One', 'Oswald', sans-serif", style: 'normal', weight: 400, size: 0.97, spacing: '0.02em' },
      mood: { exposure: 1.02, sat: 1.0, contrast: 1.06, lift: 0.02, split: 0.3, shadow: '#2a3a58', high: '#ffd8a8', bloom: 1.25, threshold: 0.55, grain: 0.1, vignette: 0.55 }, layers: [] },
    // the bow of Odysseus strung before the blurred feast hall of Ithaca; plucked, its string sings through the monogram
    { id: 'the-odyssey', title: 'The Odyssey', year: 2026, tint: '#1d5f8a', fx: [['bowOfOdysseus']],
      font: { family: "'Montserrat', 'Helvetica Neue', Arial, sans-serif", style: 'normal', weight: 600, size: 0.78, spacing: '0.12em' },
      mood: { exposure: 1.06, sat: 0.95, contrast: 1.12, lift: 0.02, split: 0.4, shadow: '#2a2030', high: '#ffb060', bloom: 1.3, threshold: 0.5, grain: 0.14, vignette: 0.6 }, layers: [] },
    // the Hail Mary in orbit over Adrian, Tau Ceti blazing, the Petrova line; Astrophage swarms the monogram and it flares infrared
    { id: 'project-hail-mary', title: 'Project Hail Mary', year: 2026, tint: '#e8b23a', fx: [['tauCeti']],
      font: { family: "'Space Mono', 'Courier New', monospace", style: 'normal', weight: 400, size: 0.96, spacing: '0.02em' },
      mood: { sat: 1.05, contrast: 1.15, split: 0.45, shadow: '#2f4a6a', high: '#e0a050', bloom: 1.4, threshold: 0.45, grain: 0.12, vignette: 0.72 }, layers: [] },
    // the juke joint burns: twin bonfires, embers to the sky
    { id: 'sinners', title: 'Sinners', year: 2025, tint: '#b3261e', font: { family: "'Rye', 'Playfair Display', serif", style: 'normal', weight: 400, size: 0.86, spacing: '0.02em' }, fx: [['bonfire'], ['sinnersBits']],
      mood: { exposure: 0.98, sat: 0.7, contrast: 1.2, lift: 0.02, split: 0.55, shadow: '#4a3030', high: '#d8a868', bloom: 1.2, grain: 0.26, vignette: 0.76 }, layers: [] },
    // the glowing marigold bridge arching over everything
    { id: 'coco', title: 'Coco', year: 2017, tint: '#ff8c1a', font: { family: "'Coco Pixar', 'Playfair Display', serif", style: 'normal', weight: 400, size: 0.73, spacing: '0.02em' }, fx: [['cocoBridge']],
      mood: { exposure: 1.08, sat: 1.18, contrast: 1.04, lift: 0.02, split: 0.35, shadow: '#4a2a80', high: '#ffb060', bloom: 1.25, threshold: 0.52, grain: 0.08, vignette: 0.45 }, layers: [] },
    // a Hawaiian morning on the beach: palms in the sun, surf on the sand, a surfboard standing by
    { id: 'lilo-and-stitch', bright: true, title: 'Lilo & Stitch', year: 2025, tint: '#2bb3c0', font: { family: "'Buka Bird', 'Playfair Display', serif", style: 'normal', weight: 400, size: 1.1, spacing: '0.02em', hash: { family: "'Arial Black', Impact, sans-serif", weight: 900 }, color: '#ffffff', shadow: '2px 0px 0 #0e5a8a, -2px 0px 0 #0e5a8a, 0px 2px 0 #0e5a8a, 0px -2px 0 #0e5a8a, 1.5px 1.5px 0 #0e5a8a, -1.5px 1.5px 0 #0e5a8a, 1.5px -1.5px 0 #0e5a8a, -1.5px -1.5px 0 #0e5a8a, 0 4px 8px rgba(10,40,70,0.45)' }, fx: [['tropicalMorning', { side: SD.lilo }], ['glints', { colors: ['#fffbe8', '#ffffff'], area: [0, 0.75, 1, 0.86], rate: 7 }]],
      mood: { exposure: 0.97, sat: 1.1, contrast: 1.06, lift: 0.01, split: 0.25, shadow: '#2a6a8a', high: '#fff2d8', bloom: 0.9, threshold: 0.66, grain: 0.06, vignette: 0.42 }, layers: [] },
    // the beaver pond on a bright summer day: forest mirrored in the water, the dam and the lodge, a log drifting across; the "hop" scans the monogram teal
    { id: 'hoppers', bright: true, title: 'Hoppers', year: 2026, tint: '#6aa84f', font: { family: "'Fredoka', 'Nunito', 'Arial Rounded MT Bold', sans-serif", style: 'normal', weight: 600, size: 1.05, spacing: '0.01em' }, fx: [['beaverPond'], ['motes', { colors: ['#fff2c8', '#ffe08a'], rate: 4, size: [2, 4], rise: 4 }]],
      mood: { exposure: 1.08, sat: 1.12, contrast: 1.04, lift: 0.02, split: 0.25, shadow: '#244a4a', high: '#fff2d8', bloom: 1.1, threshold: 0.6, grain: 0.08, vignette: 0.4 }, layers: [] },
    // the kid's bedroom on a sunny morning: cloud wallpaper, sun through the window, the toys left out; a flashlight finds the monogram
    { id: 'toy-story-5', bright: true, title: 'Toy Story 5', year: 2026, tint: '#3b8de0', font: { family: "'TS Gill Ultra', 'Titan One', 'Arial Black', sans-serif", style: 'normal', weight: 400, size: 0.8, spacing: '0.01em', color: '#ffd21e', shadow: '-2px -2px 0 #1f56c8, 2px -2px 0 #1f56c8, -2px 2px 0 #1f56c8, 2px 2px 0 #1f56c8, 0px -2px 0 #1f56c8, 0px 2px 0 #1f56c8, -2px 0px 0 #1f56c8, 2px 0px 0 #1f56c8, 0 4px 0 #c81e1e, 0 6px 8px rgba(20,30,70,0.35)' }, fx: [['kidRoom']],
      mood: { exposure: 1.08, sat: 1.1, contrast: 1.05, lift: 0.02, split: 0.25, shadow: '#2a3a68', high: '#fff0d0', bloom: 1.1, threshold: 0.62, grain: 0.07, vignette: 0.38 }, layers: [] },
  ];

  export { SCENES };
