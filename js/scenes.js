/* ------------------------------------------------------------------
   scenes.js — one "reel" per film from the shortlist.

   Each layer is a particle emitter:
     b      behaviour: fall | rise | drift | float | orbit | bounce |
                       shoot | warp | hop | dust
     shapes list of props from shapes.js (picked at random)
     rate   particles per second (at 1080p)
     size   [min,max] px at 1080p      speed [min,max] px/s at 1080p
     spin   [min,max] rad/s            flutter  3-D flip (petals, coins)
     glow   colour of a soft glow      life     [min,max] s (float/orbit…)
   fx: extra screen effects from engine.js (rain, lightning, webZip…)
------------------------------------------------------------------- */
(function (global) {
  'use strict';
  const sh = (s, o = {}) => Object.assign({ s }, o);
  const many = (s, key, vals, extra = {}) => vals.map(v => sh(s, Object.assign({ [key]: v }, extra)));

  const SCENES = [
    {
      id: 'notting-hill', title: 'Notting Hill', year: 1999, tint: '#3d6fb5',
      layers: [
        { b: 'fall', shapes: [...many('petal', 'c', ['#d94a6a', '#f08aa0', '#c8324a', '#f6b3c2'])], rate: 5, size: [20, 36], speed: [45, 85], spin: [0.3, 1.2], flutter: true, sway: 50 },
        { b: 'fall', shapes: [sh('rose')], rate: 0.5, size: [36, 50], speed: [40, 60], spin: [0.2, 0.6] },
        { b: 'drift', shapes: [sh('blueDoor'), ...many('book', 'c', ['#b5432f', '#2e6f9e', '#e0a43a', '#3c7a4a'])], rate: 0.45, size: [52, 74], speed: [28, 48], spin: [0.05, 0.25], sway: 30 },
      ],
    },
    {
      id: 'goblet-of-fire', title: 'Harry Potter and the Goblet of Fire', year: 2005, tint: '#2a5bd7',
      layers: [
        { b: 'rise', shapes: [sh('flame', { c: '#3d7bff', c2: '#bfe3ff' })], rate: 6, size: [14, 30], speed: [50, 110], glow: '#4f8cff', sway: 25, alpha: [0.6, 0.95] },
        { b: 'drift', shapes: [sh('snitch')], rate: 0.35, size: [40, 54], speed: [180, 280], glow: 'rgba(255,215,110,0.8)', sway: 90 },
        { b: 'float', shapes: [sh('goblet')], rate: 0.12, size: [70, 90], speed: [4, 10], spin: [0, 0.05], rot: [-0.15, 0.15], life: [8, 11] },
        { b: 'float', shapes: many('sparkle', 'c', ['#9fd0ff', '#ffe7a8']), rate: 3, size: [10, 22], speed: [5, 15], spin: [0.5, 1.5], life: [2, 4] },
      ],
    },
    {
      id: 'about-time', title: 'About Time', year: 2013, tint: '#b0473a', fx: ['rain'],
      layers: [
        { b: 'float', shapes: [sh('clock', { crown: true }), sh('clock', { crown: true, rim: '#c9c9cf', h: 2, m: 40 }), sh('clock', { h: 7, m: 25 })], rate: 0.6, size: [44, 74], speed: [6, 16], spin: [0.05, 0.25], life: [7, 10] },
        { b: 'fall', shapes: many('heart', 'c', ['#c0392b', '#e0534a']), rate: 0.8, size: [16, 26], speed: [30, 55], spin: [0.2, 0.8], flutter: true },
        { b: 'float', shapes: [sh('orb', { c: '#ffcf8a' })], rate: 3, size: [10, 26], speed: [3, 8], alpha: [0.2, 0.5], life: [4, 7] },
      ],
    },
    {
      id: 'beauty-and-the-beast', title: 'Beauty and the Beast', year: 2017, tint: '#d9a42a',
      layers: [
        { b: 'fall', shapes: many('petal', 'c', ['#b3122e', '#d0243f', '#8e0e24']), rate: 4, size: [18, 32], speed: [35, 70], spin: [0.3, 1.2], flutter: true, sway: 45 },
        { b: 'fall', shapes: [sh('rose')], rate: 0.35, size: [36, 48], speed: [35, 55], spin: [0.1, 0.5] },
        { b: 'float', shapes: many('sparkle', 'c', ['#ffd36b', '#fff1c2']), rate: 5, size: [8, 20], speed: [5, 14], spin: [0.5, 1.5], life: [2, 4], glow: '#ffcf6b' },
        { b: 'drift', shapes: [sh('teacup')], rate: 0.3, size: [44, 58], speed: [40, 60], spin: [0.05, 0.2], sway: 40, faceRight: true },
      ],
    },
    {
      id: 'back-to-the-future', title: 'Back to the Future', year: 1985, tint: '#ff7a1a', fx: ['fireTrails', ['lightning', { c: '#9fd4ff', every: [5, 8] }]],
      layers: [
        { b: 'float', shapes: [sh('clock', { rim: '#c9c9cf', h: 10, m: 4 }), sh('clock', { rim: '#d8b45a', h: 10, m: 4, crown: true })], rate: 0.45, size: [46, 72], speed: [6, 14], spin: [0.1, 0.4], life: [7, 10] },
        { b: 'float', shapes: [sh('flux')], rate: 0.15, size: [64, 80], speed: [4, 8], rot: [-0.1, 0.1], spin: [0, 0.04], life: [8, 10] },
        { b: 'float', shapes: [sh('bolt', { c: '#ffe14d' })], rate: 0.5, size: [26, 40], speed: [5, 12], rot: [-0.3, 0.3], life: [3, 5], glow: '#ffcc33' },
      ],
    },
    {
      id: 'spider-man-2', title: 'Spider-Man 2', year: 2004, tint: '#c8202e', fx: ['webZip'],
      layers: [
        { b: 'fall', shapes: [sh('web')], rate: 0.5, size: [70, 120], speed: [18, 34], spin: [0.03, 0.12], alpha: [0.35, 0.6], sway: 15 },
        { b: 'float', shapes: [sh('spider', { c: '#c8202e' }), sh('spider', { c: '#1f3f9a' })], rate: 0.6, size: [36, 56], speed: [6, 14], spin: [0.05, 0.3], life: [6, 9], glow: 'rgba(255,255,255,0.25)' },
        { b: 'float', shapes: [sh('orb', { c: '#ff5a5a' }), sh('orb', { c: '#5a8cff' })], rate: 2.5, size: [8, 22], speed: [3, 9], alpha: [0.2, 0.45], life: [4, 6] },
      ],
    },
    {
      id: 'spider-man-brand-new-day', title: 'Spider-Man: Brand New Day', year: 2026, tint: '#2a4fd8', fx: ['webZip'],
      layers: [
        { b: 'float', shapes: [sh('thwip'), sh('thwip', { t: 'POW!', c: '#5ad1ff', tc: '#ffffff' }), sh('thwip', { t: 'ZIP!', c: '#ff5a7a', tc: '#ffffff' })], rate: 0.35, size: [70, 90], speed: [4, 10], rot: [-0.25, 0.25], life: [3, 4.5] },
        { b: 'rise', shapes: [sh('orb', { c: '#ffd27a' }), sh('orb', { c: '#7aa8ff' }), sh('orb', { c: '#ff7a9a' })], rate: 4, size: [12, 40], speed: [12, 30], alpha: [0.18, 0.45], sway: 15 },
        { b: 'drift', shapes: [sh('spider', { c: '#e01e37', eyes: true }), sh('spider', { c: '#1e3a8a', eyes: true })], rate: 0.4, size: [40, 56], speed: [140, 220], spin: [0, 0], rot: [-0.3, 0.3], sway: 80 },
      ],
    },
    {
      id: 'mr-and-mrs-smith', title: 'Mr. & Mrs. Smith', year: 2005, tint: '#8b1a1a',
      layers: [
        { b: 'float', shapes: [sh('crosshair', { c: '#ff3b3b' }), sh('crosshair', { c: '#ffffff' })], rate: 0.55, size: [46, 76], speed: [8, 22], spin: [0.1, 0.4], life: [4, 6], glow: 'rgba(255,60,60,0.6)' },
        { b: 'fall', shapes: [sh('ring')], rate: 0.5, size: [36, 50], speed: [40, 70], spin: [0.3, 0.9], glow: 'rgba(255,240,200,0.5)' },
        { b: 'fall', shapes: many('heart', 'c', ['#c21f3a', '#e8435f']), rate: 1.4, size: [16, 30], speed: [40, 70], spin: [0.2, 0.8], flutter: true },
        { b: 'bounce', shapes: [sh('casing')], rate: 0.8, size: [18, 26], speed: [40, 120], life: [4, 6] },
      ],
    },
    {
      id: 'avengers-endgame', title: 'Avengers: Endgame', year: 2019, tint: '#6a2bbf',
      layers: [
        { b: 'orbit', shapes: [sh('gem', { c: '#8f3df0', glow: '#b07bff' }), sh('gem', { c: '#2f7bff', glow: '#7fb0ff' }), sh('gem', { c: '#e0263a', glow: '#ff6a7a' }), sh('gem', { c: '#ff8a1a', glow: '#ffb46a' }), sh('gem', { c: '#ffd21a', glow: '#ffe87a' }), sh('gem', { c: '#22c56a', glow: '#7affb0' })], rate: 1.1, size: [24, 36], speed: [70, 130], spin: [0.2, 0.8], life: [9, 14] },
        { b: 'dust', shapes: [sh('orb', { c: '#a88b6a' }), sh('orb', { c: '#8a7560' }), sh('orb', { c: '#d4b48a' })], rate: 30, size: [3, 8], speed: [30, 70], alpha: [0.3, 0.7], life: [3, 5] },
        { b: 'float', shapes: [sh('shield')], rate: 0.1, size: [64, 78], speed: [4, 8], spin: [0.05, 0.15], life: [8, 10] },
      ],
    },
    {
      id: 'everything-everywhere', title: 'Everything Everywhere All at Once', year: 2022, tint: '#7b5cff',
      layers: [
        { b: 'float', shapes: [sh('googly', { px: 10, py: 12 }), sh('googly', { px: -12, py: 10 }), sh('googly', { px: 0, py: -14 }), sh('googly', { px: 14, py: -6 })], rate: 1.6, size: [28, 70], speed: [10, 30], spin: [0.3, 2], life: [4, 7] },
        { b: 'float', shapes: [sh('bagel')], rate: 0.18, size: [80, 110], speed: [3, 8], spin: [0.05, 0.2], life: [8, 11], glow: 'rgba(255,255,255,0.35)' },
        { b: 'drift', shapes: [sh('rock')], rate: 0.3, size: [44, 60], speed: [30, 50], spin: [0, 0.1], rot: [-0.1, 0.1], sway: 20 },
        { b: 'float', shapes: many('sparkle', 'c', ['#ff6ad5', '#7bdcff', '#ffe36b', '#8affb0']), rate: 4, size: [8, 18], speed: [5, 15], spin: [1, 3], life: [1.5, 3] },
      ],
    },
    {
      id: 'barbie', title: 'Barbie', year: 2023, tint: '#ff4fa3',
      layers: [
        { b: 'rise', shapes: many('heart', 'c', ['#ff4fa3', '#ff8cc6', '#ffffff', '#e0007a']), rate: 2.2, size: [16, 34], speed: [35, 70], spin: [0.2, 0.6], sway: 35 },
        { b: 'float', shapes: many('sparkle', 'c', ['#ffb3dc', '#ffffff']), rate: 5, size: [8, 20], speed: [5, 14], spin: [0.5, 1.5], life: [1.5, 3], glow: '#ff8cc6' },
        { b: 'drift', shapes: [sh('heel', { c: '#ff4fa3' }), sh('heel', { c: '#ff8cc6' })], rate: 0.4, size: [48, 64], speed: [40, 70], spin: [0, 0.2], rot: [-0.2, 0.2], sway: 30, faceRight: true },
        { b: 'fall', shapes: many('flower', 'c', ['#ff8ccf', '#ffffff', '#ff4fa3']), rate: 1, size: [18, 30], speed: [35, 60], spin: [0.2, 1] },
      ],
    },
    {
      id: 'super-mario', title: 'The Super Mario Bros. Movie', year: 2023, tint: '#e3262b',
      layers: [
        { b: 'bounce', shapes: [sh('coin')], rate: 1.4, size: [26, 38], speed: [40, 130], flutter: true, life: [6, 8], glow: 'rgba(255,215,90,0.6)' },
        { b: 'bounce', shapes: [sh('mushroom')], rate: 0.45, size: [40, 56], speed: [60, 140], life: [6, 9] },
        { b: 'drift', shapes: [sh('cap')], rate: 0.25, size: [56, 72], speed: [40, 70], spin: [0, 0.15], rot: [-0.2, 0.2], sway: 30, faceRight: true },
        { b: 'bounce', shapes: [sh('powerStar')], rate: 0.25, size: [44, 56], speed: [100, 200], life: [6, 8], glow: '#ffe14d' },
      ],
    },
    {
      id: 'zootopia-2', title: 'Zootopia 2', year: 2025, tint: '#3fa86b', fx: [['pawTrail', { c: '#d9f2e0' }]],
      layers: [
        { b: 'fall', shapes: [sh('carrot')], rate: 0.9, size: [36, 54], speed: [45, 80], spin: [0.3, 1] },
        { b: 'float', shapes: [sh('donut')], rate: 0.3, size: [44, 60], speed: [6, 14], spin: [0.1, 0.4], life: [6, 9] },
        { b: 'fall', shapes: many('leaf', 'c', ['#4f9a3a', '#7cc443', '#2f7a3a']), rate: 1.5, size: [18, 30], speed: [40, 70], spin: [0.5, 1.5], flutter: true, sway: 50 },
      ],
    },
    {
      id: 'detective-pikachu', title: 'Pokémon Detective Pikachu', year: 2019, tint: '#f5c400', fx: [['sparks', { c: '#ffe14d' }]],
      layers: [
        { b: 'bounce', shapes: [sh('pokeball')], rate: 0.6, size: [36, 52], speed: [60, 160], life: [6, 9] },
        { b: 'float', shapes: [sh('bolt', { c: '#ffe14d' })], rate: 1.2, size: [24, 44], speed: [6, 14], rot: [-0.4, 0.4], life: [2.5, 4], glow: '#ffcc00' },
        { b: 'float', shapes: [sh('question', { c: '#ffe9a8' }), sh('magnifier')], rate: 0.5, size: [40, 62], speed: [6, 12], rot: [-0.25, 0.25], life: [5, 8] },
      ],
    },
    {
      id: 'jumanji', title: 'Jumanji: Welcome to the Jungle', year: 2017, tint: '#2f7d32', fx: [['pulse', { c: '#2f7d32' }]],
      layers: [
        { b: 'fall', shapes: many('leaf', 'c', ['#2f7a3a', '#4f9a3a', '#1f5a26', '#7cb342']), rate: 5, size: [24, 46], speed: [45, 85], spin: [0.4, 1.4], flutter: true, sway: 60 },
        { b: 'bounce', shapes: [sh('die', { n: 5 }), sh('die', { n: 3 }), sh('die', { n: 6 })], rate: 0.45, size: [34, 46], speed: [80, 180], life: [5, 7] },
        { b: 'float', shapes: [sh('gem', { c: '#2ecc71' })], rate: 0.15, size: [40, 50], speed: [4, 8], spin: [0.1, 0.3], life: [7, 9], glow: '#6aff9e' },
      ],
    },
    {
      id: 'puss-in-boots', title: 'Puss in Boots: The Last Wish', year: 2022, tint: '#e0a03a',
      layers: [
        { b: 'shoot', shapes: [sh('star', { c: '#ffe9a8' })], rate: 0.9, size: [18, 28], speed: [700, 1100], glow: '#ffd36b', trail: 0.22, trailColor: '255,226,160' },
        { b: 'drift', shapes: [sh('boot'), sh('hat')], rate: 0.35, size: [52, 70], speed: [35, 60], spin: [0, 0.2], rot: [-0.2, 0.2], sway: 30, faceRight: true },
        { b: 'float', shapes: many('sparkle', 'c', ['#ffd36b', '#fff1c2']), rate: 4, size: [8, 20], speed: [5, 12], spin: [0.5, 1.5], life: [2, 3.5], glow: '#ffcf6b' },
      ],
    },
    {
      id: 'masters-of-the-universe', title: 'Masters of the Universe', year: 2026, tint: '#9b59ff', fx: [['lightning', { c: '#d6b6ff', every: [3, 6] }]],
      layers: [
        { b: 'float', shapes: [sh('sword')], rate: 0.28, size: [70, 100], speed: [4, 9], rot: [-0.25, 0.25], spin: [0, 0.05], life: [6, 9], glow: '#cfa8ff' },
        { b: 'rise', shapes: many('sparkle', 'c', ['#d6b6ff', '#ffffff', '#ffe08a']), rate: 6, size: [8, 22], speed: [30, 80], spin: [0.5, 1.5], glow: '#b07bff', sway: 20 },
        { b: 'float', shapes: [sh('bolt', { c: '#e8d6ff' })], rate: 0.5, size: [24, 40], speed: [5, 10], rot: [-0.3, 0.3], life: [2.5, 4], glow: '#b07bff' },
      ],
    },
    {
      id: 'dungeons-and-dragons', title: 'Dungeons & Dragons: Honor Among Thieves', year: 2023, tint: '#a8323a',
      layers: [
        { b: 'bounce', shapes: [sh('d20', { c: '#b8262e' }), sh('d20', { c: '#6c3bd1' }), sh('d20', { c: '#2a6fd8' }), sh('d20', { c: '#1f9a5a' })], rate: 0.8, size: [34, 50], speed: [80, 180], life: [5, 7] },
        { b: 'rise', shapes: [sh('flame', { c: '#ff6a1a', c2: '#ffd36b' })], rate: 6, size: [10, 22], speed: [40, 100], glow: '#ff6a1a', sway: 25, alpha: [0.5, 0.9] },
        { b: 'bounce', shapes: [sh('coin', { c: '#e8b23a', mark: '☼' })], rate: 0.6, size: [24, 32], speed: [40, 120], flutter: true, life: [5, 7] },
      ],
    },
    {
      id: 'transformers', title: 'Transformers', year: 2007, tint: '#3a7bd5', fx: [['sparks', { c: '#9fd4ff' }]],
      layers: [
        { b: 'float', shapes: [sh('gear', { n: 10, c: '#9aa3ad' }), sh('gear', { n: 14, c: '#c9a24a' }), sh('gear', { n: 8, c: '#7d8899' })], rate: 0.9, size: [40, 96], speed: [6, 14], spin: [0.3, 1], life: [6, 9] },
        { b: 'fall', shapes: [sh('nut')], rate: 1, size: [14, 24], speed: [60, 110], spin: [1, 3] },
        { b: 'rise', shapes: [sh('orb', { c: '#ffb04a' })], rate: 5, size: [4, 10], speed: [40, 100], glow: '#ff9a3a', sway: 20 },
      ],
    },
    {
      id: 'edge-of-tomorrow', title: 'Edge of Tomorrow', year: 2014, tint: '#4ab3ff', fx: ['glitch'],
      layers: [
        { b: 'float', shapes: [sh('loopArrow', { c: '#5fd4ff' }), sh('loopArrow', { c: '#ffffff' })], rate: 0.8, size: [40, 70], speed: [6, 14], spin: [0.8, 2], life: [4, 6], glow: '#5fd4ff' },
        { b: 'float', shapes: [sh('hourglass')], rate: 0.25, size: [50, 70], speed: [4, 9], spin: [0.1, 0.4], life: [6, 9] },
        { b: 'rise', shapes: [sh('orb', { c: '#5fd4ff' })], rate: 6, size: [4, 10], speed: [30, 70], glow: '#5fd4ff', sway: 15 },
      ],
    },
    {
      id: 'the-odyssey', title: 'The Odyssey', year: 2026, tint: '#1d5f8a', fx: [['sea', { c: '#2a6f9e' }], ['nebula', { cols: ['#1d5f8a', '#2a3f8a', '#4a2a6a'] }]],
      layers: [
        { b: 'drift', shapes: [sh('ship')], rate: 0.22, size: [70, 96], speed: [30, 50], spin: [0, 0], rot: [-0.05, 0.05], sway: 12, yRange: [0.68, 0.86], faceRight: true, prefill: 1 },
        { b: 'float', shapes: [sh('laurel')], rate: 0.25, size: [56, 76], speed: [4, 9], spin: [0, 0.1], rot: [-0.1, 0.1], life: [6, 9], glow: 'rgba(255,215,130,0.5)' },
        { b: 'float', shapes: [sh('sparkle', { c: '#ffffff' })], rate: 5, size: [6, 14], speed: [1, 4], spin: [0.2, 0.6], life: [2, 5] },
      ],
    },
    {
      id: 'project-hail-mary', title: 'Project Hail Mary', year: 2026, tint: '#e8b23a', fx: [['nebula', { cols: ['#e8b23a', '#3a2a7a', '#1a4a6a'] }]],
      layers: [
        { b: 'float', shapes: [...many('note', 'c', ['#ffd98a', '#9fd4ff', '#ffb3dc']), ...many('note2', 'c', ['#ffd98a', '#9fd4ff'])], rate: 1.4, size: [30, 50], speed: [12, 26], rot: [-0.3, 0.3], spin: [0, 0.2], life: [4, 6], glow: 'rgba(255,230,170,0.5)' },
        { b: 'drift', shapes: [sh('rocky')], rate: 0.18, size: [64, 84], speed: [30, 45], spin: [0, 0], rot: [-0.05, 0.05], sway: 20 },
        { b: 'float', shapes: [sh('orb', { c: '#ffcf6b' })], rate: 9, size: [4, 9], speed: [3, 10], alpha: [0.4, 0.9], life: [3, 6], glow: '#ffb03a' },
      ],
    },
    {
      id: 'sinners', title: 'Sinners', year: 2025, tint: '#b3261e',
      layers: [
        { b: 'rise', shapes: [sh('flame', { c: '#ff5a1a', c2: '#ffd08a' })], rate: 5, size: [10, 22], speed: [40, 100], glow: '#ff5a1a', sway: 30, alpha: [0.5, 0.9] },
        { b: 'float', shapes: [...many('note', 'c', ['#e8c37a', '#ffffff']), sh('note2', { c: '#e8c37a' })], rate: 1, size: [28, 46], speed: [10, 22], rot: [-0.3, 0.3], life: [4, 6] },
        { b: 'drift', shapes: [sh('bat')], rate: 0.8, size: [40, 64], speed: [170, 280], spin: [0, 0], rot: [-0.2, 0.2], sway: 90, glow: 'rgba(255,80,40,0.7)' },
        { b: 'drift', shapes: [sh('guitar', { c: '#a8622a' })], rate: 0.15, size: [70, 90], speed: [25, 40], spin: [0.05, 0.15], sway: 20 },
      ],
    },
    {
      id: 'coco', title: 'Coco', year: 2017, tint: '#ff8c1a', fx: ['papelBanner'],
      layers: [
        { b: 'fall', shapes: many('petal', 'c', ['#ff9d1c', '#ffb733', '#ef7d0e']), rate: 7, size: [14, 26], speed: [40, 80], spin: [0.4, 1.4], flutter: true, sway: 50 },
        { b: 'fall', shapes: [sh('marigold')], rate: 0.8, size: [30, 44], speed: [35, 60], spin: [0.2, 0.8] },
        { b: 'float', shapes: [sh('sugarSkull')], rate: 0.25, size: [52, 70], speed: [4, 9], rot: [-0.15, 0.15], spin: [0, 0.05], life: [6, 9] },
        { b: 'float', shapes: [sh('guitar', { c: '#f2f2f2' })], rate: 0.1, size: [80, 96], speed: [3, 6], rot: [-0.5, 0.5], spin: [0, 0.05], life: [7, 9], glow: 'rgba(255,200,120,0.5)' },
      ],
    },
    {
      id: 'lilo-and-stitch', title: 'Lilo & Stitch', year: 2025, tint: '#2bb3c0', fx: [['sea', { c: '#2bb3c0' }]],
      layers: [
        { b: 'fall', shapes: many('hibiscus', 'c', ['#ef3b6b', '#ff7a4a', '#ffd23c', '#c03bd8']), rate: 1.6, size: [28, 46], speed: [35, 60], spin: [0.2, 0.8], flutter: true, sway: 40 },
        { b: 'drift', shapes: [sh('surfboard', { c: '#2bb3c0' }), sh('surfboard', { c: '#ff7a4a' })], rate: 0.25, size: [56, 76], speed: [40, 60], rot: [1.2, 1.9], spin: [0, 0.05], sway: 15, yRange: [0.55, 0.8] },
        { b: 'drift', shapes: [sh('ufo')], rate: 0.15, size: [56, 70], speed: [160, 240], spin: [0, 0], rot: [-0.15, 0.15], sway: 40, yRange: [0.08, 0.35], glow: 'rgba(160,220,255,0.6)' },
        { b: 'float', shapes: [sh('sparkle', { c: '#9ff0ff' })], rate: 3, size: [8, 18], speed: [4, 10], spin: [0.5, 1.2], life: [2, 3.5] },
      ],
    },
    {
      id: 'deadpool-and-wolverine', title: 'Deadpool & Wolverine', year: 2024, tint: '#c8102e', fx: ['slash'],
      layers: [
        { b: 'float', shapes: [sh('katana')], rate: 0.4, size: [70, 100], speed: [6, 14], spin: [0.1, 0.6], life: [5, 7] },
        { b: 'float', shapes: [sh('claws')], rate: 0.3, size: [56, 76], speed: [6, 12], rot: [-0.3, 0.3], spin: [0, 0.1], life: [4, 6], glow: 'rgba(255,230,120,0.5)' },
        { b: 'fall', shapes: many('heart', 'c', ['#c8102e', '#ffd21a']), rate: 1.2, size: [18, 32], speed: [40, 70], spin: [0.2, 0.8], flutter: true },
        { b: 'fall', shapes: [sh('taco')], rate: 0.4, size: [40, 54], speed: [40, 70], spin: [0.2, 0.8] },
      ],
    },
    {
      id: 'john-wick', title: 'John Wick', year: 2014, tint: '#c9a24a', fx: [['rain', { c: '200,170,255' }]],
      layers: [
        { b: 'fall', shapes: [sh('pencil')], rate: 1.2, size: [44, 64], speed: [60, 110], spin: [0.5, 2] },
        { b: 'bounce', shapes: [sh('coin', { c: '#d8b45a', mark: 'C', dots: true })], rate: 0.6, size: [30, 40], speed: [40, 120], flutter: true, life: [5, 7], glow: 'rgba(255,215,120,0.5)' },
        { b: 'float', shapes: [sh('paw', { c: '#e8dccb' })], rate: 0.3, size: [24, 34], speed: [3, 6], life: [4, 6], alpha: [0.4, 0.6] },
      ],
    },
    {
      id: 'thor-love-and-thunder', title: 'Thor: Love and Thunder', year: 2022, tint: '#7b4dff', fx: [['lightning', { c: '#bfe6ff', every: [2.5, 5] }]],
      layers: [
        { b: 'float', shapes: [sh('hammer')], rate: 0.25, size: [64, 84], speed: [4, 10], spin: [0.1, 0.5], life: [6, 9], glow: '#9fd4ff' },
        { b: 'float', shapes: many('sparkle', 'c', ['#ff5f7a', '#ffb03a', '#ffe36b', '#6aff9e', '#5fd4ff', '#b07bff']), rate: 5, size: [8, 22], speed: [8, 20], spin: [0.5, 2], life: [1.5, 3], glow: '#ffffff' },
        { b: 'float', shapes: [sh('bolt', { c: '#d8f0ff' })], rate: 0.8, size: [24, 40], speed: [5, 10], rot: [-0.4, 0.4], life: [2, 3.5], glow: '#7fc8ff' },
        { b: 'fall', shapes: many('heart', 'c', ['#ff5fa2', '#b07bff']), rate: 0.6, size: [16, 26], speed: [30, 55], flutter: true },
      ],
    },
    {
      id: 'hoppers', title: 'Hoppers', year: 2026, tint: '#6aa84f',
      layers: [
        { b: 'hop', shapes: [sh('beaver')], rate: 0.3, size: [52, 70], speed: [90, 140] },
        { b: 'fall', shapes: many('leaf', 'c', ['#6aa84f', '#e0a43a', '#c8642a', '#8fbf5a']), rate: 3, size: [20, 34], speed: [40, 75], spin: [0.5, 1.5], flutter: true, sway: 55 },
        { b: 'bounce', shapes: [sh('pinecone')], rate: 0.5, size: [30, 42], speed: [60, 140], life: [5, 7] },
        { b: 'drift', shapes: [sh('log')], rate: 0.15, size: [70, 90], speed: [30, 45], spin: [0, 0], rot: [-0.08, 0.08], sway: 10, yRange: [0.78, 0.9] },
      ],
    },
    {
      id: 'toy-story-5', title: 'Toy Story 5', year: 2026, tint: '#3b8de0',
      layers: [
        { b: 'drift', shapes: [sh('cloud')], rate: 0.3, size: [100, 170], speed: [20, 40], spin: [0, 0], rot: [0, 0], sway: 8, alpha: [0.75, 0.95], dir: 1, prefill: 5 },
        { b: 'float', shapes: [sh('sheriff')], rate: 0.35, size: [44, 62], speed: [5, 12], spin: [0.1, 0.4], life: [5, 8], glow: 'rgba(255,220,120,0.6)' },
        { b: 'bounce', shapes: [sh('block', { c: '#e0392b', l: 'A' }), sh('block', { c: '#2a6fd8', l: 'B' }), sh('block', { c: '#2fa84f', l: 'C' }), sh('block', { c: '#f2a33a', l: 'M' })], rate: 0.6, size: [34, 46], speed: [60, 160], life: [5, 7] },
        { b: 'rise', shapes: [sh('rocket')], rate: 0.15, size: [56, 70], speed: [90, 140], spin: [0, 0], rot: [-0.15, 0.15], sway: 20 },
        { b: 'float', shapes: [sh('alien')], rate: 0.22, size: [46, 60], speed: [5, 10], rot: [-0.2, 0.2], spin: [0, 0.1], life: [5, 7] },
      ],
    },
    {
      id: 'guardians-vol-3', title: 'Guardians of the Galaxy Vol. 3', year: 2023, tint: '#ff5fa2', fx: [['nebula', { cols: ['#ff5fa2', '#5a2bd6', '#1fb5c9'] }]],
      layers: [
        { b: 'warp', shapes: [sh('orb', { c: '#ffffff' }), sh('orb', { c: '#ffb3dc' }), sh('orb', { c: '#9fd4ff' })], rate: 22, size: [3, 7], speed: [60, 140], trail: 0.12, trailColor: '255,255,255' },
        { b: 'float', shapes: [sh('cassette', { c: '#f2a33a' }), sh('cassette', { c: '#ff5fa2', t: 'MIX VOL. 3' })], rate: 0.35, size: [56, 76], speed: [6, 14], spin: [0.1, 0.4], life: [5, 8] },
        { b: 'float', shapes: [sh('planet', { c: '#ff7ac0', c2: '#5a2bd6' }), sh('planet', { c: '#7bdcff', c2: '#1a3f8a' }), sh('planet', { c: '#ffd36b', c2: '#c8642a' })], rate: 0.22, size: [50, 90], speed: [4, 9], spin: [0, 0.08], life: [7, 10] },
      ],
    },
    {
      id: 'kung-fu-panda-4', title: 'Kung Fu Panda 4', year: 2024, tint: '#e86a8a',
      layers: [
        { b: 'fall', shapes: many('blossom', 'c', ['#f9b7c9', '#ffd1dc', '#f48fb1']), rate: 4, size: [18, 32], speed: [35, 65], spin: [0.3, 1.2], flutter: true, sway: 55 },
        { b: 'float', shapes: [sh('dumpling')], rate: 0.4, size: [40, 56], speed: [6, 12], spin: [0.05, 0.3], life: [5, 8] },
        { b: 'fall', shapes: many('bambooLeaf', 'c', ['#7fb04a', '#5a9a3a']), rate: 1.5, size: [28, 44], speed: [45, 80], spin: [0.5, 1.5], flutter: true, sway: 60 },
      ],
    },
    {
      id: 'mitchells-vs-machines', title: 'The Mitchells vs. the Machines', year: 2021, tint: '#ff6ad5',
      layers: [
        { b: 'float', shapes: [...many('doodle', 'c', ['#ff5fa2', '#ffd23c', '#5ad1ff', '#7de07d'], { k: 'star' }), ...many('doodle', 'c', ['#ff5fa2', '#ff8a3a'], { k: 'heart' }), sh('doodle', { k: 'spiral', c: '#b07bff' }), sh('doodle', { k: 'zig', c: '#5ad1ff' }), sh('doodle', { k: 'smile', c: '#ffd23c' })], rate: 2.4, size: [34, 60], speed: [8, 20], spin: [0.2, 1], life: [3, 5] },
        { b: 'drift', shapes: [sh('robot')], rate: 0.3, size: [50, 68], speed: [50, 90], spin: [0, 0.1], rot: [-0.15, 0.15], sway: 40 },
        { b: 'float', shapes: many('pixel', 'c', ['#ff5fa2', '#ffd23c', '#5ad1ff', '#7de07d', '#b07bff']), rate: 3, size: [8, 16], speed: [10, 30], spin: [0, 0], rot: [0, 0], life: [1.5, 3] },
      ],
    },
    {
      id: 'sheep-detectives', title: 'The Sheep Detectives', year: 2026, tint: '#cfa86a',
      layers: [
        { b: 'hop', shapes: [sh('sheep')], rate: 0.55, size: [52, 72], speed: [80, 130], faceRight: true },
        { b: 'float', shapes: [sh('magnifier'), sh('question', { c: '#f3e3c3' })], rate: 0.5, size: [40, 60], speed: [5, 10], rot: [-0.25, 0.25], spin: [0, 0.1], life: [5, 7] },
        { b: 'fall', shapes: [sh('woolTuft')], rate: 1.2, size: [16, 28], speed: [25, 45], spin: [0.1, 0.4], sway: 40, alpha: [0.6, 0.9] },
      ],
    },
  ];

  global.SCENES = SCENES;
})(window);
