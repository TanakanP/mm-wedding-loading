/* ------------------------------------------------------------------
   scenes.js — one "reel" per film from the shortlist.

   Each film plays ONE big signature effect (drawn in heroes.js) instead
   of lots of small particles. Fields:
     hero    name of the effect in heroes.js        opts  options for it
             (side-placed effects take opts.side: -1 left, 1 right)
     tint    colour of the background glow           year  shown in caption
     layers  optional extra particle layers (engine.js), normally empty
------------------------------------------------------------------- */
(function (global) {
  'use strict';
  const SCENES = [
    // the blue door swings open; warm light pours out
    { id: 'notting-hill', title: 'Notting Hill', year: 1999, tint: '#3d6fb5', fx: [['door']], layers: [] },
    // the Goblet's blue fire flares red and spits out a name
    { id: 'goblet-of-fire', title: 'Harry Potter and the Goblet of Fire', year: 2005, tint: '#2a5bd7', fx: [['goblet']], layers: [] },
    // rain running down the window, the wedding lights beyond
    { id: 'about-time', title: 'About Time', year: 2013, tint: '#b0473a', fx: [['rainGlass']], layers: [] },
    // the enchanted rose under glass, losing a petal
    { id: 'beauty-and-the-beast', title: 'Beauty and the Beast', year: 2017, tint: '#d9a42a', fx: [['rose']], layers: [] },
    // 88 mph: an electric flash, then twin trails of fire
    { id: 'back-to-the-future', title: 'Back to the Future', year: 1985, tint: '#ff7a1a', fx: [['delorean']], layers: [] },
    // Doc Ock's fusion reactor, a small sun pulling metal in
    { id: 'spider-man-2', title: 'Spider-Man 2', year: 2004, tint: '#c8202e', fx: [['fusion']], layers: [] },
    // dew-covered webs spun across the corners
    { id: 'spider-man-brand-new-day', title: 'Spider-Man: Brand New Day', year: 2026, tint: '#2a4fd8', fx: [['web']], layers: [] },
    // the logo in a sniper scope: lock, shot, cracked glass
    { id: 'mr-and-mrs-smith', title: 'Mr. & Mrs. Smith', year: 2005, tint: '#8b1a1a', fx: [['scope']], layers: [] },
    // a sling-ring portal opening around the logo
    { id: 'avengers-endgame', title: 'Avengers: Endgame', year: 2019, tint: '#6a2bbf', fx: [['portal']], layers: [] },
    // the Everything Bagel, a void ringed with everything
    { id: 'everything-everywhere', title: 'Everything Everywhere All at Once', year: 2022, tint: '#7b5cff', fx: [['bagel']], layers: [] },
    // the logo boxed like a doll in a pink display box
    { id: 'barbie', title: 'Barbie', year: 2023, tint: '#ff4fa3', fx: [['barbieBox']], layers: [] },
    // a giant Super Star, spinning and flashing rainbow
    { id: 'super-mario', title: 'The Super Mario Bros. Movie', year: 2023, tint: '#e3262b', fx: [['powerStar']], layers: [] },
    // a big polished ZPD badge catching the light
    { id: 'zootopia-2', title: 'Zootopia 2', year: 2025, tint: '#3fa86b', fx: [['badge']], layers: [] },
    // a Poké Ball wobbles, then bursts open in light and lightning
    { id: 'detective-pikachu', title: 'Pokémon Detective Pikachu', year: 2019, tint: '#f5c400', fx: [['pokeball']], layers: [] },
    // jungle vines creep in from the edges to the drumbeat
    { id: 'jumanji', title: 'Jumanji: Welcome to the Jungle', year: 2017, tint: '#2f7d32', fx: [['vines']], layers: [] },
    // the Wishing Star streaking across the sky
    { id: 'puss-in-boots', title: 'Puss in Boots: The Last Wish', year: 2022, tint: '#e0a03a', fx: [['wishingStar']], layers: [] },
    // "By the power of Grayskull!" lightning strikes the sword
    { id: 'masters-of-the-universe', title: 'Masters of the Universe', year: 2026, tint: '#9b59ff', fx: [['powerSword']], layers: [] },
    // a torrent of dragon fire across the sky
    { id: 'dungeons-and-dragons', title: 'Dungeons & Dragons: Honor Among Thieves', year: 2023, tint: '#a8323a', fx: [['dragonFire']], layers: [] },
    // the AllSpark cube turning in 3D, crackling blue
    { id: 'transformers', title: 'Transformers', year: 2007, tint: '#3a7bd5', fx: [['allspark']], layers: [] },
    // a dropship falls in flames… and the day resets
    { id: 'edge-of-tomorrow', title: 'Edge of Tomorrow', year: 2014, tint: '#4ab3ff', fx: [['dropship']], layers: [] },
    // a storm-tossed sea under the moon, a ship riding it
    { id: 'the-odyssey', title: 'The Odyssey', year: 2026, tint: '#1d5f8a', fx: [['stormSea']], layers: [] },
    // a dimming sun and the infrared Petrova line
    { id: 'project-hail-mary', title: 'Project Hail Mary', year: 2026, tint: '#e8b23a', fx: [['petrova']], layers: [] },
    // the juke joint burns: twin bonfires, embers to the sky
    { id: 'sinners', title: 'Sinners', year: 2025, tint: '#b3261e', fx: [['bonfire']], layers: [] },
    // the glowing marigold bridge arching over everything
    { id: 'coco', title: 'Coco', year: 2017, tint: '#ff8c1a', fx: [['marigoldBridge']], layers: [] },
    // a Hawaiian sunset over the sea, palms swaying
    { id: 'lilo-and-stitch', title: 'Lilo & Stitch', year: 2025, tint: '#2bb3c0', fx: [['tropicalSunset']], layers: [] },
    // adamantium claws (and a katana) rip the screen
    { id: 'deadpool-and-wolverine', title: 'Deadpool & Wolverine', year: 2024, tint: '#c8102e', fx: [['clawSlash']], layers: [] },
    // a Continental gold coin spinning in neon light
    { id: 'john-wick', title: 'John Wick', year: 2014, tint: '#c9a24a', fx: [['coin']], layers: [] },
    // the Bifrost slams down behind the logo
    { id: 'thor-love-and-thunder', title: 'Thor: Love and Thunder', year: 2022, tint: '#7b4dff', fx: [['bifrost']], layers: [] },
    // sunlight shafts through the forest canopy
    { id: 'hoppers', title: 'Hoppers', year: 2026, tint: '#6aa84f', fx: [['godRays']], layers: [] },
    // Andy's cloud-wallpaper sky
    { id: 'toy-story-5', title: 'Toy Story 5', year: 2026, tint: '#3b8de0', fx: [['wallpaper']], layers: [] },
    // a jump point tearing open around the logo
    { id: 'guardians-vol-3', title: 'Guardians of the Galaxy Vol. 3', year: 2023, tint: '#ff5fa2', fx: [['hyperspace']], layers: [] },
    // a golden chi dragon circling the logo
    { id: 'kung-fu-panda-4', title: 'Kung Fu Panda 4', year: 2024, tint: '#e86a8a', fx: [['chiDragon']], layers: [] },
    // Katie's marker doodles drawing themselves
    { id: 'mitchells-vs-machines', title: 'The Mitchells vs. the Machines', year: 2021, tint: '#ff6ad5', fx: [['doodle']], layers: [] },
    // a magnifying glass following a trail of hoofprints
    { id: 'sheep-detectives', title: 'The Sheep Detectives', year: 2026, tint: '#cfa86a', fx: [['magnifier']], layers: [] },
  ];

  global.SCENES = SCENES;
})(window);
