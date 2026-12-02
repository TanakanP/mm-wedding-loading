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
     font    the #MeenToBeWithMi lettering, matched to the poster title: { family, style, weight, size (× default),
             spacing, case }; omit for the default Playfair italic. Web fonts load in index.html
------------------------------------------------------------------- */
  // films whose pieces must sit on opposite sides share one random side, picked per page load
  const side = () => (Math.random() < 0.5 ? -1 : 1);
  const SD = { pika: side(), gs: side(), tf: side(), lilo: side(), eot: side(), jw: side(), bb: side(), phm: side(), sh: side() };
  const SCENES = [
    // the blue door swings open; warm light pours out
    { id: 'notting-hill', title: 'Notting Hill', year: 1999, tint: '#3d6fb5', fx: [['door'], ['heartbeat'], ['motes', { colors: ['#ffe2b0'], rate: 5, size: [3, 7], rise: 5 }]],
      mood: { exposure: 1.05, sat: 0.95, contrast: 0.92, lift: 0.04, split: 0.3, shadow: '#6f7f95', high: '#c8a888', bloom: 1.2, grain: 0.12, vignette: 0.55 }, layers: [],
      // the poster title is Goudy Old Style (Sorts Mill Goudy is a free revival)
      font: { family: "'Sorts Mill Goudy', 'Goudy Old Style', Baskerville, Georgia, serif", style: 'normal', size: 1.15, spacing: '0.01em' } },
    // the Goblet's blue fire flares red and spits out a name
    { id: 'goblet-of-fire', title: 'Harry Potter and the Goblet of Fire', year: 2005, tint: '#2a5bd7', font: { family: "'Harry P', 'Cinzel', 'Times New Roman', serif", style: 'normal', weight: 400, size: 1.45, spacing: '0.02em' }, fx: [['goblet'], ['candles'], ['priori']],
      mood: { exposure: 0.95, sat: 0.75, contrast: 1.15, lift: 0.02, split: 0.4, shadow: '#506a8a', high: '#a8b8d0', bloom: 1.3, threshold: 0.45, grain: 0.16, vignette: 0.72 }, layers: [] },
    // rain running down the window, the wedding lights beyond
    { id: 'about-time', title: 'About Time', year: 2013, tint: '#b0473a', fx: [['weddingCouple'], ['rainGlass']],
      mood: { exposure: 1.05, sat: 0.92, contrast: 0.9, lift: 0.05, split: 0.35, shadow: '#7a6a6a', high: '#d0a070', bloom: 1.25, threshold: 0.45, grain: 0.12, vignette: 0.55 }, layers: [] },
    // the enchanted rose under glass, losing a petal
    { id: 'beauty-and-the-beast', title: 'Beauty and the Beast', year: 2017, tint: '#d9a42a', fx: [['rose', { side: SD.bb }], ['waltz', { side: SD.bb }], ['glints', { colors: ['#ffe6a8', '#ffffff'], rate: 5 }], ['motes', { colors: ['#ffd59a'], rate: 3 }]],
      mood: { exposure: 1.05, sat: 1.1, contrast: 1.05, lift: 0.02, split: 0.4, shadow: '#7a5a48', high: '#e0b060', bloom: 1.4, threshold: 0.42, grain: 0.1, vignette: 0.6 }, layers: [] },
    // 88 mph: an electric flash, then twin trails of fire
    { id: 'back-to-the-future', title: 'Back to the Future', year: 1985, tint: '#ff7a1a', fx: [['delorean']],
      mood: { sat: 1.1, contrast: 1.1, lift: 0.03, split: 0.45, shadow: '#4a7a80', high: '#d09050', bloom: 1.2, grain: 0.16, vignette: 0.62 }, layers: [] },
    // Doc Ock's fusion reactor, a small sun pulling metal in
    { id: 'spider-man-2', title: 'Spider-Man 2', year: 2004, tint: '#c8202e', fx: [['fusion']],
      mood: { sat: 1.2, contrast: 1.1, split: 0.3, shadow: '#4a6a9a', high: '#d08060', bloom: 1.2, grain: 0.12, vignette: 0.62 }, layers: [] },
    // dew-covered webs spun across the corners
    { id: 'spider-man-brand-new-day', title: 'Spider-Man: Brand New Day', year: 2026, tint: '#2a4fd8', fx: [['web'], ['spiderSwing'], ['bokehCity', { colors: ['#ff5a6a', '#5aa8ff', '#ffd59a'] }]],
      mood: { exposure: 0.95, sat: 1.05, contrast: 1.15, split: 0.4, shadow: '#3a6a88', high: '#c87070', bloom: 1.3, threshold: 0.45, grain: 0.12, vignette: 0.68 }, layers: [] },
    // the logo in a sniper scope: lock, shot, cracked glass
    { id: 'mr-and-mrs-smith', title: 'Mr. & Mrs. Smith', year: 2005, tint: '#8b1a1a', fx: [['scope'], ['smiths']],
      mood: { exposure: 0.95, sat: 0.7, contrast: 1.2, split: 0.35, shadow: '#5a6a7a', high: '#c0a090', bloom: 1.0, grain: 0.14, vignette: 0.7 }, layers: [] },
    // a sling-ring portal opening around the logo
    { id: 'avengers-endgame', title: 'Avengers: Endgame', year: 2019, tint: '#6a2bbf', fx: [['portal'], ['gauntlet'], ['ash', { color: '#6a6060', rate: 10, embers: 0.12 }]],
      mood: { sat: 1.05, contrast: 1.12, split: 0.4, shadow: '#6a4a8a', high: '#d09050', bloom: 1.3, grain: 0.12, vignette: 0.66 }, layers: [] },
    // the Everything Bagel, a void ringed with everything
    { id: 'everything-everywhere', title: 'Everything Everywhere All at Once', year: 2022, tint: '#7b5cff', fx: [['bagel'], ['googlyRocks'], ['glints', { colors: ['#ff6ad5', '#7bdcff', '#ffe36b'], rate: 4 }]],
      mood: { sat: 1.25, contrast: 1.05, split: 0.2, shadow: '#7a5a9a', high: '#c0c070', bloom: 1.2, grain: 0.12, vignette: 0.62 }, layers: [] },
    // the logo boxed like a doll in a pink display box
    { id: 'barbie', title: 'Barbie', year: 2023, tint: '#ff4fa3', fx: [['barbieBox'], ['glints', { colors: ['#ffffff', '#ffc0e0'], rate: 7 }]],
      mood: { exposure: 1.15, sat: 1.15, contrast: 0.9, lift: 0.08, split: 0.45, shadow: '#b07090', high: '#ffc0d8', bloom: 1.4, threshold: 0.45, grain: 0.08, vignette: 0.45 }, layers: [] },
    // a giant Super Star, spinning and flashing rainbow
    { id: 'super-mario', title: 'The Super Mario Bros. Movie', year: 2023, tint: '#e3262b', fx: [['powerStar', { side: 1 }], ['marioWorld', { side: 1 }], ['glints', { colors: ['#fff6c8', '#ffffff'], rate: 5 }]],
      mood: { exposure: 1.1, sat: 1.3, contrast: 1.05, lift: 0.02, split: 0.2, shadow: '#5a6aa0', high: '#e0c070', bloom: 1.3, grain: 0.08, vignette: 0.5 }, layers: [] },
    // a big polished ZPD badge catching the light
    { id: 'zootopia-2', title: 'Zootopia 2', year: 2025, tint: '#3fa86b', fx: [['badge'], ['motes', { colors: ['#e8ff9a', '#fff2c8'], rate: 4, size: [3, 6] }]],
      mood: { exposure: 1.08, sat: 1.2, contrast: 1.0, split: 0.3, shadow: '#4a8a7a', high: '#d0c080', bloom: 1.2, grain: 0.08, vignette: 0.5 }, layers: [] },
    // a Poké Ball wobbles, then bursts open in light and lightning
    { id: 'detective-pikachu', title: 'Pokémon Detective Pikachu', year: 2019, tint: '#f5c400', fx: [['pokeball', { side: SD.pika }], ['pikachu', { side: SD.pika }], ['neonRain', { colors: ['#9fe4ff', '#ff9ad6'], rate: 120 }], ['bokehCity', { colors: ['#ff5fd2', '#4fe3ff', '#ffe14d'] }]],
      mood: { exposure: 0.95, sat: 1.1, contrast: 1.2, split: 0.5, shadow: '#3a6a80', high: '#e0c050', bloom: 1.4, threshold: 0.42, grain: 0.14, vignette: 0.72 }, layers: [] },
    // jungle vines creep in from the edges to the drumbeat
    { id: 'jumanji', title: 'Jumanji: Welcome to the Jungle', year: 2017, tint: '#2f7d32', fx: [['vines'], ['jumanjiBoard'], ['motes', { colors: ['#d8ff7a', '#f0ff9a'], rate: 6, twinkle: true, size: [3, 6], intensity: 1.6 }]],
      mood: { exposure: 0.98, sat: 1.1, contrast: 1.05, lift: 0.04, split: 0.45, shadow: '#3a6a4a', high: '#d0b070', bloom: 1.2, grain: 0.14, vignette: 0.7 }, layers: [] },
    // the Wishing Star streaking across the sky
    { id: 'puss-in-boots', title: 'Puss in Boots: The Last Wish', year: 2022, tint: '#e0a03a', fx: [['wishingStar'], ['puss'], ['stars', { depth: 0.6 }]],
      mood: { exposure: 1.02, sat: 1.15, contrast: 1.05, lift: 0.03, split: 0.45, shadow: '#4a5a90', high: '#e0b060', bloom: 1.4, threshold: 0.45, grain: 0.1, vignette: 0.62 }, layers: [] },
    // "By the power of Grayskull!" lightning strikes the sword
    { id: 'masters-of-the-universe', title: 'Masters of the Universe', year: 2026, tint: '#9b59ff', fx: [['grayskull', { side: SD.gs }], ['powerSword', { side: SD.gs }], ['motes', { colors: ['#cfa8ff', '#e8d6ff'], rate: 5, size: [3, 6] }]],
      mood: { sat: 1.1, contrast: 1.15, split: 0.45, shadow: '#5a3a8a', high: '#c8a0e0', bloom: 1.4, threshold: 0.45, grain: 0.12, vignette: 0.7 }, layers: [] },
    // a torrent of dragon fire across the sky
    { id: 'dungeons-and-dragons', title: 'Dungeons & Dragons: Honor Among Thieves', year: 2023, tint: '#a8323a', fx: [['dragonFire'], ['d20'], ['ash', { color: '#5a4a40', rate: 6, embers: 0.6 }]],
      mood: { sat: 1.0, contrast: 1.1, lift: 0.02, split: 0.4, shadow: '#5a4a5a', high: '#d09858', bloom: 1.25, grain: 0.14, vignette: 0.66 }, layers: [] },
    // the AllSpark cube turning in 3D, crackling blue
    { id: 'transformers', title: 'Transformers', year: 2007, tint: '#3a7bd5', fx: [['robot', { side: SD.tf }], ['allspark', { side: SD.tf }], ['ash', { color: '#707070', rate: 5, embers: 0.5 }]],
      mood: { sat: 1.1, contrast: 1.25, split: 0.55, shadow: '#2f6a80', high: '#e09048', bloom: 1.3, threshold: 0.48, grain: 0.12, vignette: 0.7 }, layers: [] },
    // a dropship falls in flames… and the day resets
    { id: 'edge-of-tomorrow', title: 'Edge of Tomorrow', year: 2014, tint: '#4ab3ff', fx: [['exosuit', { side: SD.eot }], ['dropship', { side: SD.eot }], ['ash', { color: '#8a8478', rate: 12, embers: 0.3 }]],
      mood: { exposure: 0.95, sat: 0.6, contrast: 1.2, lift: 0.03, split: 0.4, shadow: '#4a6a6a', high: '#b8b098', bloom: 1.0, grain: 0.22, vignette: 0.74 }, layers: [] },
    // a storm-tossed sea under the moon, a ship riding it
    { id: 'the-odyssey', title: 'The Odyssey', year: 2026, tint: '#1d5f8a', fx: [['stormSea'], ['greekKey'], ['neonRain', { colors: ['#bcd0dc', '#9fb8c8'], rate: 220, slant: -0.35, intensity: 0.7 }]],
      mood: { exposure: 1.1, sat: 0.8, contrast: 1.08, lift: 0.04, split: 0.45, shadow: '#2f5a6a', high: '#a8c0c8', bloom: 1.1, grain: 0.18, vignette: 0.7 }, layers: [] },
    // a dimming sun and the infrared Petrova line
    { id: 'project-hail-mary', title: 'Project Hail Mary', year: 2026, tint: '#e8b23a', fx: [['petrova', { side: SD.phm }], ['hailMary', { side: SD.phm }], ['stars', { depth: 0.95 }]],
      mood: { sat: 1.05, contrast: 1.15, split: 0.45, shadow: '#2f4a6a', high: '#e0a050', bloom: 1.4, threshold: 0.45, grain: 0.12, vignette: 0.72 }, layers: [] },
    // the juke joint burns: twin bonfires, embers to the sky
    { id: 'sinners', title: 'Sinners', year: 2025, tint: '#b3261e', fx: [['bonfire'], ['sinnersBits']],
      mood: { exposure: 0.98, sat: 0.7, contrast: 1.2, lift: 0.02, split: 0.55, shadow: '#4a3030', high: '#d8a868', bloom: 1.2, grain: 0.26, vignette: 0.76 }, layers: [] },
    // the glowing marigold bridge arching over everything
    { id: 'coco', title: 'Coco', year: 2017, tint: '#ff8c1a', fx: [['marigoldBridge'], ['coco'], ['bokehCity', { colors: ['#ff9d1c', '#c060ff', '#ff5fa2'], rate: 2.6 }]],
      mood: { exposure: 1.02, sat: 1.25, contrast: 1.05, split: 0.45, shadow: '#6a4a90', high: '#f0a040', bloom: 1.4, threshold: 0.42, grain: 0.1, vignette: 0.62 }, layers: [] },
    // a Hawaiian sunset over the sea, palms swaying
    { id: 'lilo-and-stitch', title: 'Lilo & Stitch', year: 2025, tint: '#2bb3c0', fx: [['tropicalSunset', { side: SD.lilo }], ['stitch', { side: -SD.lilo }], ['glints', { colors: ['#ffd59a', '#ffffff'], area: [0, 0.82, 1, 1], rate: 10 }]],
      mood: { exposure: 1.05, sat: 1.2, contrast: 1.05, split: 0.45, shadow: '#3a7a8a', high: '#f0a860', bloom: 1.3, grain: 0.1, vignette: 0.6 }, layers: [] },
    // adamantium claws (and a katana) rip the screen
    { id: 'deadpool-and-wolverine', title: 'Deadpool & Wolverine', year: 2024, tint: '#c8102e', fx: [['dpw'], ['clawSlash']],
      mood: { sat: 1.15, contrast: 1.2, split: 0.4, shadow: '#6a3a3a', high: '#e0c060', bloom: 1.2, grain: 0.14, vignette: 0.7 }, layers: [] },
    // a Continental gold coin spinning in neon light
    { id: 'john-wick', title: 'John Wick', year: 2014, tint: '#c9a24a', fx: [['coin', { side: SD.jw }], ['continental', { side: SD.jw }], ['neonRain', { colors: ['#d080ff', '#80c8ff'], rate: 150 }], ['bokehCity', { colors: ['#c040ff', '#40a0ff', '#ff4080'] }]],
      mood: { exposure: 0.95, sat: 1.15, contrast: 1.25, split: 0.55, shadow: '#3a5a8a', high: '#d070c0', bloom: 1.5, threshold: 0.42, grain: 0.14, vignette: 0.74 }, layers: [] },
    // the Bifrost slams down behind the logo
    { id: 'thor-love-and-thunder', title: 'Thor: Love and Thunder', year: 2022, tint: '#7b4dff', fx: [['bifrost'], ['mjolnir'], ['stars', { depth: 0.7 }]],
      mood: { exposure: 1.02, sat: 1.25, contrast: 1.05, split: 0.25, shadow: '#6a5aa0', high: '#e0b080', bloom: 1.3, grain: 0.1, vignette: 0.6 }, layers: [] },
    // sunlight shafts through the forest canopy
    { id: 'hoppers', title: 'Hoppers', year: 2026, tint: '#6aa84f', fx: [['godRays'], ['beaver'], ['motes', { colors: ['#fff2c8'], rate: 6, size: [3, 6], rise: 4 }]],
      mood: { exposure: 1.05, sat: 1.05, contrast: 0.95, lift: 0.04, split: 0.35, shadow: '#5a7a6a', high: '#e0c890', bloom: 1.25, threshold: 0.45, grain: 0.1, vignette: 0.58 }, layers: [] },
    // Andy's cloud-wallpaper sky
    { id: 'toy-story-5', title: 'Toy Story 5', year: 2026, tint: '#3b8de0', fx: [['wallpaper'], ['toyBits']],
      mood: { exposure: 1.1, sat: 1.2, contrast: 1.0, lift: 0.02, split: 0.15, shadow: '#5a7ab0', high: '#e8d8a0', bloom: 1.1, grain: 0.06, vignette: 0.45 }, layers: [] },
    // a jump point tearing open around the logo
    { id: 'guardians-vol-3', title: 'Guardians of the Galaxy Vol. 3', year: 2023, tint: '#ff5fa2', fx: [['hyperspace'], ['walkman'], ['stars', { depth: 1, rate: 20 }]],
      mood: { sat: 1.25, contrast: 1.1, split: 0.45, shadow: '#4a3a9a', high: '#f080c0', bloom: 1.5, threshold: 0.42, grain: 0.12, vignette: 0.68 }, layers: [] },
    // a golden chi dragon circling the logo
    { id: 'kung-fu-panda-4', title: 'Kung Fu Panda 4', year: 2024, tint: '#e86a8a', fx: [['panda'], ['chiDragon'], ['petalsFall', { rate: 2.5 }]],
      mood: { exposure: 1.03, sat: 1.15, contrast: 1.05, split: 0.45, shadow: '#7a3a3a', high: '#f0c060', bloom: 1.35, grain: 0.1, vignette: 0.62 }, layers: [] },
    // Katie's marker doodles drawing themselves
    { id: 'mitchells-vs-machines', title: 'The Mitchells vs. the Machines', year: 2021, tint: '#ff6ad5', fx: [['doodle'], ['palBots']],
      mood: { exposure: 1.08, sat: 1.2, contrast: 0.98, lift: 0.03, split: 0.2, shadow: '#7a5aa0', high: '#f0d080', bloom: 1.1, grain: 0.08, vignette: 0.5 }, layers: [] },
    // a magnifying glass following a trail of hoofprints
    { id: 'sheep-detectives', title: 'The Sheep Detectives', year: 2026, tint: '#cfa86a', fx: [['magnifier', { side: SD.sh }], ['sheepDetective', { side: -SD.sh }], ['motes', { colors: ['#fff2c8'], rate: 3, size: [3, 6] }]],
      mood: { sat: 0.85, contrast: 0.95, lift: 0.05, split: 0.35, shadow: '#5a6a5a', high: '#d8c098', bloom: 1.1, grain: 0.14, vignette: 0.62 }, layers: [] },
  ];

  export { SCENES };
