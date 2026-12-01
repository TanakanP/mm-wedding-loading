/* ------------------------------------------------------------------
   shapes.js — hand-drawn vector "props" for every film.
   Each shape draws into a box centred on (0,0); art lives roughly in
   −50…50 units (the sprite canvas is −64…64 so glows have room).
------------------------------------------------------------------- */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2;
  const R = (a, b) => a + Math.random() * (b - a);

  /* ---------- path helpers ---------- */
  const B = c => c.beginPath();
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function circ(c, x, y, r) { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }
  function ell(c, x, y, rx, ry, rot = 0) {
    c.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot));
    c.ellipse(x, y, rx, ry, rot, 0, TAU);
  }
  function starP(c, n, r1, r2, rot = -Math.PI / 2, x = 0, y = 0) {
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 ? r2 : r1, a = rot + (i * Math.PI) / n;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      i ? c.lineTo(px, py) : c.moveTo(px, py);
    }
    c.closePath();
  }
  function heartP(c, s = 1, x = 0, y = 0) {
    c.moveTo(x, y + 38 * s);
    c.bezierCurveTo(x - 30 * s, y + 15 * s, x - 48 * s, y - 5 * s, x - 46 * s, y - 22 * s);
    c.bezierCurveTo(x - 44 * s, y - 42 * s, x - 14 * s, y - 46 * s, x, y - 26 * s);
    c.bezierCurveTo(x + 14 * s, y - 46 * s, x + 44 * s, y - 42 * s, x + 46 * s, y - 22 * s);
    c.bezierCurveTo(x + 48 * s, y - 5 * s, x + 30 * s, y + 15 * s, x, y + 38 * s);
    c.closePath();
  }
  function leafP(c) {
    c.moveTo(0, -44);
    c.bezierCurveTo(26, -24, 26, 20, 0, 44);
    c.bezierCurveTo(-26, 20, -26, -24, 0, -44); c.closePath();
  }
  function flameP(c) {
    c.moveTo(0, -46);
    c.bezierCurveTo(14, -24, 30, -4, 26, 18);
    c.bezierCurveTo(22, 38, 8, 46, 0, 46);
    c.bezierCurveTo(-8, 46, -22, 38, -26, 18);
    c.bezierCurveTo(-30, -4, -14, -24, 0, -46); c.closePath();
  }
  function poly(c, pts) {
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
  }
  function line(c, x0, y0, x1, y1) { c.moveTo(x0, y0); c.lineTo(x1, y1); }
  function F(c, s) { c.fillStyle = s; c.fill(); }
  function Fe(c, s) { c.fillStyle = s; c.fill('evenodd'); }
  function S(c, s, w = 3) { c.strokeStyle = s; c.lineWidth = w; c.stroke(); }
  function LG(c, x0, y0, x1, y1, ...cols) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    cols.forEach((s, i) => g.addColorStop(i / (cols.length - 1), s)); return g;
  }
  function RG(c, x, y, r, ...cols) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    cols.forEach((s, i) => g.addColorStop(i / (cols.length - 1), s)); return g;
  }
  /* soft highlight over whatever path is current */
  function gloss(c, x = -12, y = -16, r = 48, a = 0.38) {
    const sc = c.shadowColor; c.shadowColor = 'transparent';
    c.fillStyle = RG(c, x, y, r, `rgba(255,255,255,${a})`, 'rgba(255,255,255,0)'); c.fill();
    c.shadowColor = sc;
  }
  function text(c, t, x, y, font, fill, stroke, sw) {
    c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (stroke) { c.lineJoin = 'round'; c.strokeStyle = stroke; c.lineWidth = sw || 4; c.strokeText(t, x, y); }
    c.fillStyle = fill; c.fillText(t, x, y);
  }
  function noShadow(c, fn) { const s = c.shadowColor; c.shadowColor = 'transparent'; fn(); c.shadowColor = s; }

  /* ---------- the props ---------- */
  const D = {
    /* generic */
    orb(c, o) {
      const col = o.c || '#ffd98a';
      B(c); circ(c, 0, 0, 46); F(c, RG(c, 0, 0, 46, '#ffffff', col, hexA(col, 0.35), hexA(col, 0)));
    },
    /* light particle: hot core + wide coloured halo (for additive VFX) */
    glow(c, o) {
      const col = o.c || '#ffb04a';
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 60);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.06, shade(col, 0.5)); g.addColorStop(0.18, col);
      g.addColorStop(0.45, hexA(col, 0.38)); g.addColorStop(0.72, hexA(col, 0.1)); g.addColorStop(1, hexA(col, 0));
      B(c); circ(c, 0, 0, 60); F(c, g);
    },
    bokeh(c, o) {
      const col = o.c || '#ffd59a';
      B(c); circ(c, 0, 0, 46); F(c, hexA(col, 0.32));
      B(c); circ(c, 0, 0, 44); S(c, hexA(col, 0.6), 3);
      B(c); circ(c, 0, 0, 46); F(c, RG(c, -12, -12, 52, 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0)'));
    },
    confetti(c, o) {
      B(c); rr(c, -14, -26, 28, 52, 3); F(c, o.c || '#ff5fa2'); gloss(c, -6, -14, 40, 0.3);
    },
    sparkle(c, o) {
      const col = o.c || '#ffe7a8';
      B(c); starP(c, 4, 50, 7); F(c, RG(c, 0, 0, 50, '#ffffff', col, hexA(col, 0.6)));
      B(c); starP(c, 4, 22, 4, -Math.PI / 4); F(c, hexA('#ffffff', 0.7));
    },
    heart(c, o) {
      B(c); heartP(c, 1); F(c, o.c || '#e0305a'); gloss(c, -16, -20, 40, 0.45);
    },
    petal(c, o) {
      B(c); c.moveTo(0, -42);
      c.bezierCurveTo(34, -30, 30, 22, 0, 44); c.bezierCurveTo(-30, 22, -34, -30, 0, -42);
      F(c, o.c || '#c8324a'); gloss(c, -6, -14, 46, 0.32);
      B(c); c.moveTo(0, -30); c.quadraticCurveTo(5, 4, 0, 36); S(c, 'rgba(0,0,0,0.14)', 2);
    },
    leaf(c, o) {
      B(c); leafP(c); F(c, o.c || '#4f9a3a'); gloss(c, -8, -16, 44, 0.25);
      B(c); line(c, 0, -40, 0, 42);
      for (let i = -2; i <= 2; i++) { c.moveTo(0, i * 12); c.lineTo(14, i * 12 - 10); c.moveTo(0, i * 12); c.lineTo(-14, i * 12 - 10); }
      S(c, o.v || 'rgba(0,0,0,0.22)', 2);
    },
    flame(c, o) {
      const c1 = o.c || '#ff7a1a', c2 = o.c2 || '#ffe08a';
      B(c); flameP(c); F(c, LG(c, 0, -46, 0, 46, hexA(c1, 0.15), c1, c1));
      c.save(); c.translate(0, 14); c.scale(0.55, 0.65); B(c); flameP(c); F(c, c2); c.restore();
      c.save(); c.translate(0, 24); c.scale(0.22, 0.3); B(c); flameP(c); F(c, '#ffffff'); c.restore();
    },
    star(c, o) {
      B(c); starP(c, 5, 46, 20); c.lineJoin = 'round';
      F(c, o.c || '#ffd42a'); gloss(c, -10, -14, 40, 0.4);
    },
    question(c, o) { text(c, '?', 0, 4, 'bold 92px Georgia, serif', o.c || '#ffe08a'); },
    textBadge(c, o) { text(c, o.t || '!', 0, 0, o.font || 'bold 34px Georgia, serif', o.c || '#fff', o.stroke, o.sw); },
    note(c, o) {
      const col = o.c || '#ffd98a';
      B(c); ell(c, -10, 28, 14, 10, -0.35); F(c, col);
      B(c); rr(c, 1, -42, 5, 70, 2); F(c, col);
      B(c); c.moveTo(4, -42); c.bezierCurveTo(26, -32, 30, -12, 16, 2); c.bezierCurveTo(22, -16, 14, -24, 4, -26); F(c, col);
    },
    note2(c, o) {
      const col = o.c || '#ffd98a';
      B(c); ell(c, -24, 32, 13, 9, -0.35); ell(c, 18, 24, 13, 9, -0.35); F(c, col);
      B(c); rr(c, -14, -34, 5, 66, 2); rr(c, 28, -42, 5, 66, 2); F(c, col);
      B(c); poly(c, [-14, -34, 33, -42, 33, -30, -14, -22]); F(c, col);
    },
    gem(c, o) {
      const col = o.c || '#8f3df0';
      B(c); poly(c, [0, -44, 30, -20, 30, 20, 0, 44, -30, 20, -30, -20]);
      F(c, RG(c, -6, -10, 60, '#ffffff', col, shade(col, -0.35)));
      B(c); poly(c, [0, -22, 15, -10, 15, 10, 0, 22, -15, 10, -15, -10]); S(c, 'rgba(255,255,255,0.55)', 2);
      B(c); line(c, 0, -44, 0, -22); line(c, 30, -20, 15, -10); line(c, 30, 20, 15, 10); line(c, 0, 44, 0, 22); line(c, -30, 20, -15, 10); line(c, -30, -20, -15, -10);
      S(c, 'rgba(255,255,255,0.35)', 1.5);
    },
    coin(c, o) {
      const col = o.c || '#f5c542';
      B(c); ell(c, 0, 0, 34, 42); F(c, LG(c, -34, -40, 34, 40, shade(col, 0.35), col, shade(col, -0.3)));
      B(c); ell(c, 0, 0, 25, 32); S(c, shade(col, -0.35), 3);
      if (o.mark) text(c, o.mark, 0, 3, 'bold 30px Georgia, serif', shade(col, -0.4));
      else { B(c); rr(c, -5, -18, 10, 36, 5); F(c, shade(col, -0.25)); }
      if (o.dots) { for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; B(c); circ(c, Math.cos(a) * 29.5, Math.sin(a) * 37, 1.6); F(c, shade(col, -0.4)); } }
    },
    cloud(c, o) {
      const col = o.c || '#ffffff';
      B(c); circ(c, -24, 8, 18); circ(c, 0, -6, 25); circ(c, 24, 6, 19); circ(c, -6, 12, 18); circ(c, 14, 14, 16);
      rr(c, -40, 8, 80, 18, 9); F(c, col);
      noShadow(c, () => { B(c); ell(c, 0, 22, 38, 6); F(c, 'rgba(120,150,200,0.18)'); });
    },
    bolt(c, o) {
      B(c); poly(c, [10, -50, -22, 6, -2, 6, -12, 50, 24, -10, 4, -10, 16, -50]);
      F(c, o.c || '#ffe14d'); gloss(c, -4, -10, 50, 0.45);
    },

    /* Notting Hill */
    blueDoor(c) {
      B(c); rr(c, -32, -50, 64, 100, 3); F(c, '#efe7da');
      B(c); rr(c, -25, -36, 50, 82, 2); F(c, '#1d4f91');
      B(c); c.moveTo(-25, -36); c.arc(0, -36, 25, Math.PI, 0); c.closePath(); F(c, '#f6d58a');
      B(c); for (let i = 1; i < 6; i++) { const a = Math.PI + (i * Math.PI) / 6; line(c, 0, -36, Math.cos(a) * 25, -36 + Math.sin(a) * 25); } S(c, '#efe7da', 2);
      B(c); rr(c, -18, -28, 15, 30, 2); rr(c, 3, -28, 15, 30, 2); rr(c, -18, 8, 15, 30, 2); rr(c, 3, 8, 15, 30, 2); S(c, '#3f74b8', 2.5);
      B(c); circ(c, 16, 4, 3); F(c, '#e8c35a');
      B(c); rr(c, -36, 46, 72, 6, 2); F(c, '#cfc6b6');
    },
    book(c, o) {
      const col = o.c || '#b5432f';
      B(c); rr(c, -28, -40, 56, 80, 4); F(c, col);
      B(c); rr(c, 22, -37, 8, 74, 2); F(c, '#f3ead6');
      B(c); for (let y = -32; y <= 32; y += 6) line(c, 23, y, 29, y); S(c, 'rgba(0,0,0,0.12)', 1);
      B(c); rr(c, -28, -40, 10, 80, 3); F(c, shade(col, -0.3));
      B(c); rr(c, -10, -22, 26, 4, 2); rr(c, -6, -14, 18, 3, 1.5); F(c, '#e8c35a');
      B(c); rr(c, -28, -40, 56, 80, 4); gloss(c, -10, -20, 50, 0.2);
    },
    rose(c) {
      noShadow(c, () => {
        c.save(); c.translate(-20, 30); c.rotate(-0.9); c.scale(0.35, 0.45); B(c); leafP(c); F(c, '#2f7a3a'); c.restore();
        c.save(); c.translate(20, 30); c.rotate(0.9); c.scale(0.35, 0.45); B(c); leafP(c); F(c, '#2f7a3a'); c.restore();
      });
      B(c); circ(c, 0, -2, 30); F(c, RG(c, -8, -12, 40, '#e0344f', '#a3122c', '#6d0a1c'));
      B(c); c.arc(0, -2, 22, 0.2, 3.4); S(c, '#6d0a1c', 3);
      B(c); c.arc(2, -4, 14, 2.4, 5.8); S(c, '#6d0a1c', 3);
      B(c); c.arc(0, -3, 7, 0, 4.6); S(c, '#6d0a1c', 3);
    },

    /* Harry Potter */
    snitch(c) {
      for (const s of [-1, 1]) {
        c.save(); c.scale(s, 1);
        B(c); c.moveTo(10, -4); c.bezierCurveTo(30, -34, 54, -30, 52, -14);
        c.bezierCurveTo(48, -6, 40, -4, 34, -2); c.bezierCurveTo(40, 2, 34, 7, 26, 4);
        c.bezierCurveTo(20, 4, 14, 2, 10, 2); c.closePath();
        F(c, 'rgba(255,250,235,0.9)'); S(c, 'rgba(210,180,110,0.9)', 1.5);
        B(c); line(c, 14, -2, 44, -22); line(c, 14, 0, 38, -8); S(c, 'rgba(200,170,100,0.6)', 1);
        c.restore();
      }
      B(c); circ(c, 0, 0, 14); F(c, RG(c, -5, -5, 18, '#fff3c4', '#e7b93c', '#9a6b12'));
      B(c); c.arc(0, 0, 9, -0.6, 0.6); c.moveTo(-9 * Math.cos(0.6), -9 * Math.sin(0.6)); c.arc(0, 0, 9, Math.PI - 0.6, Math.PI + 0.6); S(c, '#9a6b12', 1.5);
    },
    goblet(c) {
      c.save(); c.translate(0, -26); c.scale(0.5, 0.55); B(c); flameP(c); F(c, LG(c, 0, -46, 0, 46, 'rgba(90,150,255,0.2)', '#3d7bff', '#9fd0ff')); c.restore();
      B(c); c.moveTo(-26, -12); c.lineTo(26, -12); c.bezierCurveTo(26, 14, 8, 20, 4, 24);
      c.lineTo(4, 36); c.lineTo(18, 46); c.lineTo(-18, 46); c.lineTo(-4, 36); c.lineTo(-4, 24);
      c.bezierCurveTo(-8, 20, -26, 14, -26, -12); c.closePath();
      F(c, LG(c, -26, 0, 26, 0, '#5a3d22', '#9b7444', '#4a3019')); S(c, '#d8b45a', 2);
      B(c); ell(c, 0, -12, 26, 5); F(c, '#2a3f8a'); S(c, '#d8b45a', 2);
    },

    /* About Time / Back to the Future */
    clock(c, o) {
      const rim = o.rim || '#d8b45a';
      if (o.crown) { B(c); rr(c, -5, -52, 10, 9, 2); F(c, rim); B(c); circ(c, 0, -57, 6); S(c, rim, 3); }
      B(c); circ(c, 0, 0, 42); F(c, LG(c, -40, -40, 40, 40, shade(rim, 0.35), rim, shade(rim, -0.35)));
      B(c); circ(c, 0, 0, 35); F(c, o.face || '#fbf3e2');
      B(c);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r0 = i % 3 ? 29 : 25; line(c, Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * 32, Math.sin(a) * 32); }
      S(c, '#5b4636', 2);
      const h = o.h ?? 10, m = o.m ?? 10;
      const ha = ((h % 12) / 12 + m / 720) * TAU - Math.PI / 2, ma = (m / 60) * TAU - Math.PI / 2;
      B(c); line(c, 0, 0, Math.cos(ha) * 17, Math.sin(ha) * 17); S(c, '#3a2a20', 4);
      B(c); line(c, 0, 0, Math.cos(ma) * 26, Math.sin(ma) * 26); S(c, '#3a2a20', 2.5);
      B(c); circ(c, 0, 0, 3); F(c, '#3a2a20');
      B(c); circ(c, 0, 0, 35); gloss(c, -14, -18, 40, 0.3);
    },
    raindropClock(c) { D.clock(c, { crown: true, rim: '#c9c9cf', h: 11, m: 58 }); },
    flux(c) {
      B(c); rr(c, -42, -42, 84, 84, 8); F(c, '#3a3f46'); S(c, '#9aa3ad', 3);
      B(c); rr(c, -32, -32, 64, 64, 4); F(c, '#15181c');
      B(c); line(c, 0, 6, -21, -21); line(c, 0, 6, 21, -21); line(c, 0, 6, 0, 30);
      c.save(); c.shadowColor = '#fff3a0'; c.shadowBlur = 14; S(c, '#fff6c8', 6); c.restore();
      B(c); circ(c, -21, -21, 5); circ(c, 21, -21, 5); circ(c, 0, 30, 5); circ(c, 0, 6, 4); F(c, '#ffffff');
    },

    /* Beauty and the Beast */
    teacup(c) {
      B(c); ell(c, 0, 32, 42, 9); F(c, '#f4efe6'); S(c, '#d8b45a', 2);
      B(c); c.arc(32, 4, 11, -1.4, 1.4); S(c, '#fbf7ef', 5);
      B(c); c.moveTo(-32, -10); c.lineTo(32, -10); c.bezierCurveTo(32, 20, 18, 30, 0, 30); c.bezierCurveTo(-18, 30, -32, 20, -32, -10); c.closePath();
      F(c, '#fbf7ef'); gloss(c, -14, 0, 40, 0.5);
      B(c); c.moveTo(-30, 4); c.quadraticCurveTo(0, 16, 30, 4); S(c, '#4a7fc0', 3);
      B(c); ell(c, 0, -10, 32, 6); F(c, '#e8dcc6'); S(c, '#d8b45a', 2);
    },

    /* Spider-Man */
    web(c, o) {
      const col = o.c || 'rgba(255,255,255,0.9)', n = 9;
      const sp = []; for (let i = 0; i < n; i++) sp.push((i / n) * TAU + R(-0.12, 0.12));
      B(c); for (const a of sp) line(c, 0, 0, Math.cos(a) * 52, Math.sin(a) * 52);
      for (const r of [10, 20, 31, 43]) {
        for (let i = 0; i < n; i++) {
          const a0 = sp[i], a1 = sp[(i + 1) % n] + (i === n - 1 ? TAU : 0);
          const x0 = Math.cos(a0) * r, y0 = Math.sin(a0) * r, x1 = Math.cos(a1) * r, y1 = Math.sin(a1) * r;
          const am = (a0 + a1) / 2, rm = r * 0.8;
          if (i === 0) c.moveTo(x0, y0); else c.moveTo(x0, y0);
          c.quadraticCurveTo(Math.cos(am) * rm, Math.sin(am) * rm, x1, y1);
        }
      }
      S(c, col, 1.6);
    },
    spider(c, o) {
      const col = o.c || '#c8202e';
      B(c);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        const y0 = -4 + i * 6;
        c.moveTo(s * 6, y0); c.lineTo(s * (24 + i * 2), y0 - 16 + i * 4); c.lineTo(s * (40 - i * 2), y0 + 8 + i * 6);
      }
      S(c, col, 3.5);
      B(c); ell(c, 0, 10, 11, 17); circ(c, 0, -12, 8); F(c, col);
      if (o.eyes) { B(c); ell(c, -3, -13, 2.5, 3.5); ell(c, 3, -13, 2.5, 3.5); F(c, '#fff'); }
    },
    thwip(c, o) {
      B(c); starP(c, 14, 52, 38); F(c, o.c || '#ffd23c'); S(c, '#1a1a1a', 3);
      text(c, o.t || 'THWIP!', 0, 2, 'bold 22px Impact, "Arial Black", sans-serif', o.tc || '#e2262b', '#1a1a1a', 4);
    },

    /* Mr. & Mrs. Smith */
    crosshair(c, o) {
      const col = o.c || '#ff3b3b';
      B(c); circ(c, 0, 0, 34); S(c, col, 4);
      B(c); circ(c, 0, 0, 18); S(c, hexA(col, 0.6), 2);
      B(c); line(c, 0, -50, 0, -24); line(c, 0, 24, 0, 50); line(c, -50, 0, -24, 0); line(c, 24, 0, 50, 0); S(c, col, 4);
      B(c); circ(c, 0, 0, 3.5); F(c, col);
    },
    ring(c) {
      B(c); circ(c, 0, 10, 30); S(c, LG(c, -30, -20, 30, 40, '#fff3c4', '#d8b45a', '#8c6a22', '#f3dfae'), 8);
      B(c); poly(c, [0, -50, 14, -36, 0, -20, -14, -36]); F(c, LG(c, -14, -50, 14, -20, '#ffffff', '#cfe9ff', '#9cc7f0'));
      B(c); line(c, -14, -36, 14, -36); line(c, 0, -50, -6, -36); line(c, 0, -50, 6, -36); line(c, -6, -36, 0, -20); line(c, 6, -36, 0, -20); S(c, 'rgba(255,255,255,0.8)', 1.2);
      B(c); rr(c, -5, -22, 10, 4, 1); F(c, '#d8b45a');
    },
    casing(c) {
      B(c); rr(c, -9, -34, 18, 62, 4); F(c, LG(c, -9, 0, 9, 0, '#8c6a22', '#f3d98a', '#b8902e'));
      B(c); rr(c, -11, 26, 22, 8, 2); F(c, '#a07a28');
      B(c); c.moveTo(-9, -34); c.quadraticCurveTo(0, -52, 9, -34); c.closePath(); F(c, LG(c, -9, 0, 9, 0, '#7a4a26', '#c48850', '#8c5a2e'));
    },

    /* Avengers: Endgame */
    shield(c) {
      B(c); circ(c, 0, 0, 46); F(c, '#c8202e');
      B(c); circ(c, 0, 0, 36); F(c, '#f2f2f2');
      B(c); circ(c, 0, 0, 26); F(c, '#c8202e');
      B(c); circ(c, 0, 0, 17); F(c, '#2152a8');
      B(c); starP(c, 5, 15, 6); F(c, '#f2f2f2');
      B(c); circ(c, 0, 0, 46); gloss(c, -16, -18, 50, 0.3);
    },

    /* Everything Everywhere All at Once */
    googly(c, o) {
      B(c); circ(c, 0, 0, 42); F(c, '#ffffff'); S(c, '#1b1b1b', 3);
      B(c); circ(c, o.px ?? 10, o.py ?? 12, 19); F(c, '#111111');
      B(c); circ(c, (o.px ?? 10) - 6, (o.py ?? 12) - 6, 4); F(c, '#ffffff');
      B(c); circ(c, 0, 0, 42); gloss(c, -16, -20, 34, 0.5);
    },
    bagel(c) {
      B(c); circ(c, 0, 0, 44); circ(c, 0, 0, 13); Fe(c, RG(c, -10, -12, 60, '#3a3636', '#191717', '#0b0a0a'));
      const cols = ['#f2e6c9', '#e8d29a', '#d9a66a', '#ffffff'];
      for (let i = 0; i < 70; i++) {
        const a = R(0, TAU), r = R(17, 41);
        B(c); ell(c, Math.cos(a) * r, Math.sin(a) * r, 2.2, 1.2, R(0, TAU)); F(c, cols[i % 4]);
      }
      B(c); circ(c, 0, 0, 44); S(c, 'rgba(255,255,255,0.18)', 1.5);
    },
    rock(c) {
      B(c); c.moveTo(-42, 14); c.bezierCurveTo(-46, -20, -20, -38, 4, -34); c.bezierCurveTo(30, -32, 46, -14, 42, 10);
      c.bezierCurveTo(40, 30, 14, 36, -6, 34); c.bezierCurveTo(-26, 34, -40, 30, -42, 14); c.closePath();
      F(c, RG(c, -10, -16, 60, '#b9b3aa', '#8a837a', '#5b554e'));
      for (const [x, y] of [[-12, -6], [12, -8]]) {
        B(c); circ(c, x, y, 10); F(c, '#fff'); S(c, '#1b1b1b', 2);
        B(c); circ(c, x + 3, y + 3, 5); F(c, '#111');
      }
    },

    /* Barbie */
    heel(c, o) {
      const col = o.c || '#ff4fa3';
      B(c); c.moveTo(-46, 24); c.quadraticCurveTo(-46, 8, -22, 6); c.lineTo(4, -8);
      c.quadraticCurveTo(20, -24, 36, -28); c.lineTo(42, -22); c.lineTo(40, 42); c.lineTo(34, 42);
      c.lineTo(30, -4); c.quadraticCurveTo(8, 16, -10, 26); c.lineTo(-46, 30); c.closePath();
      F(c, col); gloss(c, 0, -10, 50, 0.35);
      B(c); rr(c, -46, 26, 38, 5, 2); F(c, shade(col, -0.35));
    },
    flower(c, o) {
      const col = o.c || '#ff8ccf';
      for (let i = 0; i < 5; i++) { c.save(); c.rotate((i * TAU) / 5); B(c); ell(c, 0, -22, 14, 22); F(c, col); c.restore(); }
      B(c); circ(c, 0, 0, 11); F(c, o.center || '#ffd23c');
    },

    /* Super Mario Bros. */
    cap(c) {
      B(c); ell(c, 16, 12, 40, 10); F(c, '#b8161a');
      B(c); c.moveTo(-38, 10); c.bezierCurveTo(-38, -40, 38, -40, 38, 10); c.closePath(); F(c, '#e0201f'); gloss(c, -14, -20, 44, 0.35);
      B(c); circ(c, -2, -12, 13); F(c, '#ffffff');
      text(c, 'M', -2, -11, 'bold 17px "Arial Black", Arial, sans-serif', '#e0201f');
    },
    mushroom(c) {
      B(c); rr(c, -17, -2, 34, 40, 11); F(c, '#f6e7c8');
      B(c); ell(c, -7, 16, 3.5, 7); ell(c, 7, 16, 3.5, 7); F(c, '#222');
      B(c); c.moveTo(-46, 6); c.bezierCurveTo(-46, -48, 46, -48, 46, 6); c.quadraticCurveTo(0, 16, -46, 6); c.closePath();
      F(c, '#e3262b'); gloss(c, -14, -22, 44, 0.3);
      B(c); circ(c, 0, -26, 11); circ(c, -28, -8, 8); circ(c, 28, -8, 8); F(c, '#ffffff');
    },
    powerStar(c) {
      B(c); starP(c, 5, 46, 22); c.lineJoin = 'round'; F(c, '#ffd42a'); S(c, '#f0a800', 6);
      B(c); ell(c, -8, -2, 3.5, 8); ell(c, 8, -2, 3.5, 8); F(c, '#222');
    },

    /* Zootopia */
    carrot(c) {
      for (const [r, x] of [[-0.4, -6], [0, 0], [0.4, 6]]) { c.save(); c.translate(x, -30); c.rotate(r); c.scale(0.22, 0.4); B(c); leafP(c); F(c, '#3e9b3a'); c.restore(); }
      B(c); c.moveTo(-15, -22); c.quadraticCurveTo(0, -28, 15, -22); c.lineTo(2, 46); c.quadraticCurveTo(0, 50, -2, 46); c.closePath();
      F(c, LG(c, -15, 0, 15, 0, '#f79a35', '#f2811d', '#d9690c'));
      B(c); line(c, -10, -8, -2, -6); line(c, 4, 6, 10, 4); line(c, -6, 20, 0, 22); S(c, '#c45a08', 2);
    },
    paw(c, o) {
      const col = o.c || '#ffffff';
      B(c); ell(c, 0, 14, 20, 16); ell(c, -23, -8, 8, 10, -0.3); ell(c, -8, -22, 8, 11); ell(c, 8, -22, 8, 11); ell(c, 23, -8, 8, 10, 0.3); F(c, col);
    },
    donut(c) {
      B(c); circ(c, 0, 0, 42); circ(c, 0, 0, 13); Fe(c, '#d9a066');
      B(c); for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU, r = 35 + Math.sin(i * 1.7) * 3; i ? c.lineTo(Math.cos(a) * r, Math.sin(a) * r) : c.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      circ(c, 0, 0, 17); Fe(c, '#f58fb9');
      const cols = ['#ffffff', '#ffd23c', '#5ad1ff', '#7de07d', '#ff6b6b'];
      for (let i = 0; i < 26; i++) { const a = R(0, TAU), r = R(20, 33); c.save(); c.translate(Math.cos(a) * r, Math.sin(a) * r); c.rotate(R(0, TAU)); B(c); rr(c, -4, -1.3, 8, 2.6, 1.3); F(c, cols[i % 5]); c.restore(); }
    },

    /* Pokémon Detective Pikachu */
    pokeball(c) {
      B(c); c.arc(0, 0, 42, Math.PI, 0); c.closePath(); F(c, '#e3262b');
      B(c); c.arc(0, 0, 42, 0, Math.PI); c.closePath(); F(c, '#f6f6f6');
      B(c); rr(c, -42, -4, 84, 8, 1); F(c, '#1b1b1b');
      B(c); circ(c, 0, 0, 42); S(c, '#1b1b1b', 4); gloss(c, -16, -20, 40, 0.35);
      B(c); circ(c, 0, 0, 12); F(c, '#fff'); S(c, '#1b1b1b', 4);
      B(c); circ(c, 0, 0, 6); S(c, '#bbb', 2);
    },
    magnifier(c) {
      B(c); line(c, 16, 16, 44, 44); S(c, '#5a3a22', 10);
      B(c); circ(c, -6, -6, 28); F(c, 'rgba(190,225,255,0.22)'); S(c, '#c9a44a', 6);
      B(c); c.arc(-6, -6, 20, 3.6, 4.6); S(c, 'rgba(255,255,255,0.75)', 3);
    },

    /* Jumanji */
    die(c, o) {
      const col = o.c || '#f7f3ea', pip = o.pip || '#222', n = o.n || 5;
      B(c); rr(c, -36, -36, 72, 72, 13); F(c, col); S(c, shade(col, -0.25), 2); gloss(c, -14, -16, 50, 0.4);
      const P = { 1: [[0, 0]], 2: [[-16, -16], [16, 16]], 3: [[-16, -16], [0, 0], [16, 16]], 4: [[-16, -16], [16, -16], [-16, 16], [16, 16]], 5: [[-16, -16], [16, -16], [0, 0], [-16, 16], [16, 16]], 6: [[-16, -18], [16, -18], [-16, 0], [16, 0], [-16, 18], [16, 18]] }[n];
      B(c); for (const [x, y] of P) circ(c, x, y, 6.5); F(c, pip);
    },

    /* Puss in Boots */
    boot(c) {
      B(c); c.moveTo(-16, -34); c.lineTo(14, -34); c.lineTo(14, 16); c.quadraticCurveTo(38, 16, 46, 30); c.lineTo(46, 40); c.lineTo(-18, 40); c.closePath();
      F(c, LG(c, -18, 0, 46, 0, '#4a2a14', '#7a4a26', '#5a3418')); gloss(c, -6, -10, 46, 0.2);
      B(c); c.moveTo(-26, -48); c.lineTo(24, -48); c.lineTo(18, -28); c.lineTo(-20, -28); c.closePath(); F(c, '#8a5229');
      B(c); rr(c, -20, 38, 68, 6, 2); F(c, '#24160c');
      B(c); rr(c, -4, 2, 12, 9, 2); S(c, '#e2b84a', 2.5);
    },
    hat(c) {
      B(c); ell(c, 0, 16, 50, 12); F(c, '#5a3420');
      B(c); c.moveTo(-24, 14); c.bezierCurveTo(-26, -30, 26, -30, 24, 14); c.closePath(); F(c, '#6b3f24'); gloss(c, -8, -12, 30, 0.25);
      B(c); rr(c, -24, 3, 48, 8, 2); F(c, '#c0392b');
      // curling plume
      B(c); c.moveTo(14, 6); c.bezierCurveTo(30, -14, 22, -40, -4, -46); c.bezierCurveTo(14, -34, 16, -14, 6, 4); c.closePath();
      F(c, LG(c, 0, -46, 20, 6, '#ffffff', '#f4ead6'));
      B(c); c.moveTo(10, 4); c.bezierCurveTo(22, -14, 16, -34, -2, -44);
      for (let i = 1; i < 7; i++) { const t = i / 7; const x = 10 + (22 - 10) * t - 10 * t * t, y = 4 - 48 * t; c.moveTo(x, y); c.lineTo(x - 7, y + 4); }
      S(c, 'rgba(180,160,130,0.7)', 1.2);
    },

    /* Masters of the Universe */
    sword(c) {
      B(c); poly(c, [0, -58, 7, -46, 7, 16, -7, 16, -7, -46]); F(c, LG(c, -7, 0, 7, 0, '#9aa6b4', '#ffffff', '#b9c4d0'));
      B(c); line(c, 0, -46, 0, 12); S(c, 'rgba(120,130,150,0.6)', 1.5);
      B(c); c.moveTo(-28, 14); c.quadraticCurveTo(0, 24, 28, 14); c.lineTo(24, 22); c.quadraticCurveTo(0, 28, -24, 22); c.closePath(); F(c, '#d9b13b');
      B(c); rr(c, -4.5, 24, 9, 24, 2); F(c, '#7a5a3a');
      B(c); circ(c, 0, 51, 6.5); F(c, '#d9b13b');
      B(c); circ(c, 0, 18, 4); F(c, '#b62a2a');
    },

    /* Dungeons & Dragons */
    d20(c, o) {
      const col = o.c || '#b8262e';
      const hx = []; for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i * TAU) / 6; hx.push(Math.cos(a) * 46, Math.sin(a) * 46); }
      B(c); poly(c, hx); F(c, RG(c, -10, -12, 64, shade(col, 0.4), col, shade(col, -0.4)));
      const t = [0, -26, 23, 14, -23, 14];
      B(c); poly(c, t); F(c, shade(col, 0.15));
      B(c); poly(c, hx); poly(c, t);
      line(c, 0, -26, hx[0], hx[1]); line(c, 0, -26, hx[2], hx[3]); line(c, 0, -26, hx[10], hx[11]);
      line(c, 23, 14, hx[2], hx[3]); line(c, 23, 14, hx[4], hx[5]); line(c, 23, 14, hx[6], hx[7]);
      line(c, -23, 14, hx[6], hx[7]); line(c, -23, 14, hx[8], hx[9]); line(c, -23, 14, hx[10], hx[11]);
      S(c, 'rgba(255,255,255,0.45)', 1.6);
      text(c, '20', 0, 4, 'bold 15px Georgia, serif', '#ffffff');
    },

    /* Transformers */
    gear(c, o) {
      const n = o.n || 10, ri = 34, ro = 46, st = TAU / n, col = o.c || '#9aa3ad';
      B(c);
      for (let k = 0; k < n; k++) {
        const a = k * st;
        const pts = [[ri, a], [ro, a + st * 0.18], [ro, a + st * 0.5], [ri, a + st * 0.68]];
        pts.forEach(([r, aa], j) => { const x = Math.cos(aa) * r, y = Math.sin(aa) * r; (k === 0 && j === 0) ? c.moveTo(x, y) : c.lineTo(x, y); });
      }
      c.closePath(); circ(c, 0, 0, 11);
      Fe(c, LG(c, -46, -46, 46, 46, shade(col, 0.4), col, shade(col, -0.4)));
      B(c); circ(c, 0, 0, 24); S(c, shade(col, -0.3), 3);
      for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4 + 0.4; B(c); circ(c, Math.cos(a) * 17, Math.sin(a) * 17, 3.5); F(c, shade(col, -0.35)); }
    },
    nut(c) {
      const p = []; for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; p.push(Math.cos(a) * 36, Math.sin(a) * 36); }
      B(c); poly(c, p); circ(c, 0, 0, 14); Fe(c, LG(c, -36, -36, 36, 36, '#e3e8ee', '#9aa3ad', '#5e6670'));
      B(c); circ(c, 0, 0, 14); S(c, '#5e6670', 2);
    },

    /* Edge of Tomorrow */
    loopArrow(c, o) {
      const col = o.c || '#5fd4ff', r = 32, a0 = -Math.PI * 0.3, a1 = Math.PI * 1.35;
      B(c); c.arc(0, 0, r, a0, a1); S(c, col, 7);
      const px = Math.cos(a1) * r, py = Math.sin(a1) * r, tx = -Math.sin(a1), ty = Math.cos(a1), nx = Math.cos(a1), ny = Math.sin(a1);
      B(c); poly(c, [px + tx * 16, py + ty * 16, px + nx * 13, py + ny * 13, px - nx * 13, py - ny * 13]); F(c, col);
    },
    hourglass(c) {
      B(c); line(c, -22, -40, -22, 40); line(c, 22, -40, 22, 40); S(c, '#6b4424', 4);
      B(c); c.moveTo(-18, -38); c.lineTo(18, -38); c.quadraticCurveTo(18, -10, 3, 0); c.quadraticCurveTo(18, 10, 18, 38);
      c.lineTo(-18, 38); c.quadraticCurveTo(-18, 10, -3, 0); c.quadraticCurveTo(-18, -10, -18, -38); c.closePath();
      F(c, 'rgba(190,230,255,0.22)'); S(c, 'rgba(255,255,255,0.7)', 2);
      B(c); c.moveTo(-12, -22); c.lineTo(12, -22); c.quadraticCurveTo(8, -8, 0, -2); c.quadraticCurveTo(-8, -8, -12, -22); c.closePath(); F(c, '#e9c77b');
      B(c); c.moveTo(-16, 36); c.quadraticCurveTo(0, 14, 16, 36); c.closePath(); F(c, '#e9c77b');
      B(c); line(c, 0, -2, 0, 30); S(c, '#e9c77b', 1.5);
      B(c); rr(c, -30, -48, 60, 9, 3); rr(c, -30, 39, 60, 9, 3); F(c, '#8a5a2b');
    },

    /* The Odyssey */
    ship(c) {
      B(c); line(c, 0, 4, 0, -48); S(c, '#3b2414', 3);
      B(c); c.moveTo(-24, -44); c.lineTo(24, -44); c.quadraticCurveTo(28, -20, 24, -6); c.lineTo(-24, -6); c.quadraticCurveTo(-20, -20, -24, -44); c.closePath();
      F(c, '#efe3c8'); B(c); rr(c, -24, -30, 48, 8, 0); F(c, '#a8322d');
      B(c); for (let i = 0; i < 7; i++) line(c, -30 + i * 9, 18, -38 + i * 9, 36); S(c, '#8a6a46', 2);
      B(c); c.moveTo(-50, 2); c.lineTo(46, 2); c.quadraticCurveTo(40, 20, 20, 24); c.lineTo(-32, 24); c.quadraticCurveTo(-46, 20, -50, 2); c.closePath();
      F(c, LG(c, 0, 2, 0, 24, '#7a5032', '#4a2e1a'));
      B(c); c.moveTo(46, 2); c.quadraticCurveTo(56, -4, 52, -14); S(c, '#4a2e1a', 4);
      B(c); circ(c, 34, 10, 3); F(c, '#efe3c8');
    },
    laurel(c, o) {
      const col = o.c || '#d8b45a';
      B(c); c.arc(0, 0, 34, -0.8, Math.PI / 2 - 0.1); S(c, col, 2.5);
      B(c); c.arc(0, 0, 34, Math.PI / 2 + 0.1, Math.PI + 0.8); S(c, col, 2.5);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const th = Math.PI / 2 - 0.2 - i * 0.3, x = s * Math.cos(th) * 34, y = Math.sin(th) * 34;
          const rot = Math.atan2(-Math.cos(th), s * Math.sin(th)) + Math.PI / 2 + s * 0.45;
          c.save(); c.translate(x, y); c.rotate(rot); c.translate(0, -6); c.scale(0.18, 0.26); B(c); leafP(c); F(c, col); c.restore();
        }
      }
    },

    /* Project Hail Mary */
    rocky(c) {
      B(c);
      for (const deg of [165, 128, 90, 52, 15]) {
        const a = (deg * Math.PI) / 180;
        c.moveTo(Math.cos(a) * 12, Math.sin(a) * 6 - 6);
        c.lineTo(Math.cos(a) * 34, Math.sin(a) * 10 - 26);
        c.lineTo(Math.cos(a) * 46, Math.sin(a) * 30 + 14);
      }
      S(c, '#7d6c58', 6);
      const p = []; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * TAU) / 5; p.push(Math.cos(a) * 24, Math.sin(a) * 20 - 10); }
      B(c); poly(c, p); F(c, RG(c, -6, -18, 36, '#c4b29a', '#8f7c64', '#5a4b3a'));
      B(c); for (let i = 0; i < 7; i++) circ(c, R(-14, 14), R(-22, 2), R(1.5, 3)); F(c, 'rgba(60,45,30,0.5)');
    },

    /* Sinners */
    guitar(c, o) {
      const col = o.c || '#c27a3a';
      B(c); rr(c, -4, -54, 8, 46, 2); F(c, '#3b2a1a');
      B(c); rr(c, -7, -62, 14, 12, 3); F(c, '#2a1d12');
      B(c); circ(c, 0, 4, 17); circ(c, 0, 28, 23); F(c, LG(c, -23, 0, 23, 0, shade(col, -0.25), col, shade(col, -0.3)));
      B(c); circ(c, 0, 8, 6.5); F(c, '#1a120a');
      B(c); rr(c, -9, 34, 18, 3.5, 1); F(c, '#2a1d12');
      B(c); for (const x of [-2.4, -0.8, 0.8, 2.4]) line(c, x, -52, x, 35); S(c, 'rgba(255,240,210,0.7)', 0.6);
    },
    bat(c, o) {
      const col = o.c || '#4a1e26';
      B(c);
      for (const s of [-1, 1]) {
        c.moveTo(0, -8);
        c.quadraticCurveTo(s * 22, -30, s * 50, -18); c.quadraticCurveTo(s * 42, -8, s * 44, 4);
        c.quadraticCurveTo(s * 34, -2, s * 28, 8); c.quadraticCurveTo(s * 20, 0, s * 12, 10);
        c.quadraticCurveTo(s * 6, 8, 0, 16);
      }
      F(c, col); S(c, o.rim || 'rgba(255,150,110,0.9)', 2.2);
      B(c); ell(c, 0, 0, 7, 11); F(c, col);
      B(c); poly(c, [-6, -8, -4, -18, -1, -9]); poly(c, [6, -8, 4, -18, 1, -9]); F(c, col);
    },

    /* Coco */
    marigold(c) {
      const cols = ['#f59a1b', '#ef7d0e', '#ffb733'];
      for (const [r, n, s] of [[34, 16, 10], [26, 13, 9], [17, 9, 8], [8, 5, 6]]) {
        for (let i = 0; i < n; i++) { const a = (i / n) * TAU + r; B(c); circ(c, Math.cos(a) * r, Math.sin(a) * r, s); F(c, cols[(i + n) % 3]); }
      }
      B(c); circ(c, 0, 0, 6); F(c, '#c9520a');
    },
    papel(c, o) {
      const col = o.c || '#ff3d7f';
      B(c); c.moveTo(-34, -40); c.lineTo(34, -40); c.lineTo(34, 30);
      for (let i = 0; i < 6; i++) { c.lineTo(34 - (i + 0.5) * 11.33, 38); c.lineTo(34 - (i + 1) * 11.33, 30); }
      c.closePath(); F(c, col);
      c.save(); c.globalCompositeOperation = 'destination-out';
      B(c); circ(c, 0, -6, 9); F(c, '#000');
      B(c); for (const [x, y] of [[-20, -24], [20, -24], [-20, 12], [20, 12]]) poly(c, [x, y - 7, x + 5, y, x, y + 7, x - 5, y]); F(c, '#000');
      B(c); for (let i = -2; i <= 2; i++) circ(c, i * 12, -33, 2.4); for (let i = -2; i <= 2; i++) circ(c, i * 12, 22, 2.4); F(c, '#000');
      B(c); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; poly(c, [Math.cos(a) * 12, -6 + Math.sin(a) * 12, Math.cos(a + 0.2) * 19, -6 + Math.sin(a + 0.2) * 19, Math.cos(a - 0.2) * 19, -6 + Math.sin(a - 0.2) * 19]); } F(c, '#000');
      c.restore();
    },
    sugarSkull(c) {
      B(c); circ(c, 0, -8, 34); rr(c, -21, 12, 42, 28, 10); F(c, '#f8f3ea');
      for (const [x, col] of [[-13, '#1d9bd1'], [13, '#e83f6f']]) {
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; B(c); circ(c, x + Math.cos(a) * 11, -6 + Math.sin(a) * 11, 3.6); F(c, col); }
        B(c); circ(c, x, -6, 8.5); F(c, '#241a24');
        B(c); circ(c, x + 2, -8, 2.2); F(c, '#fff');
      }
      B(c); c.save(); c.translate(0, 11); c.rotate(Math.PI); heartP(c, 0.12); c.restore(); F(c, '#241a24');
      B(c); line(c, -15, 28, 15, 28); for (let x = -12; x <= 12; x += 6) line(c, x, 22, x, 34); S(c, '#9a8f86', 1.6);
      for (let i = 0; i < 5; i++) { c.save(); c.translate(0, -30); c.rotate((i * TAU) / 5); B(c); ell(c, 0, -5, 3.2, 5); F(c, '#9b4dd8'); c.restore(); }
      B(c); circ(c, 0, -30, 2.6); F(c, '#ffd23c');
    },

    /* Lilo & Stitch */
    hibiscus(c, o) {
      const col = o.c || '#ef3b6b';
      for (let i = 0; i < 5; i++) {
        c.save(); c.rotate((i * TAU) / 5);
        B(c); c.moveTo(0, 0); c.bezierCurveTo(-28, -10, -26, -46, 0, -46); c.bezierCurveTo(26, -46, 28, -10, 0, 0);
        F(c, RG(c, 0, -4, 46, shade(col, -0.45), col, shade(col, 0.25))); c.restore();
      }
      B(c); line(c, 0, 0, 12, -30); S(c, '#ffd23c', 3);
      for (let i = 0; i < 5; i++) { B(c); circ(c, 12 + R(-5, 5), -30 + R(-5, 5), 2.2); F(c, '#ffd23c'); }
    },
    surfboard(c, o) {
      const col = o.c || '#2bb3c0';
      B(c); c.moveTo(0, -52); c.bezierCurveTo(20, -30, 20, 30, 0, 52); c.bezierCurveTo(-20, 30, -20, -30, 0, -52); c.closePath();
      F(c, col); gloss(c, -6, -20, 50, 0.4);
      B(c); line(c, 0, -46, 0, 46); S(c, '#ffffff', 2.5);
      c.save(); c.translate(0, -12); c.scale(0.28, 0.28); D.hibiscus(c, { c: '#ffffff' }); c.restore();
    },
    ufo(c) {
      B(c); c.arc(0, -4, 18, Math.PI, 0); c.closePath(); F(c, 'rgba(160,220,255,0.8)');
      B(c); ell(c, 0, 4, 46, 13); F(c, LG(c, 0, -8, 0, 16, '#d7dee8', '#7d8899'));
      B(c); for (let i = -3; i <= 3; i++) circ(c, i * 12, 6, 3); F(c, '#ffe46b');
    },

    /* Deadpool & Wolverine */
    katana(c) {
      B(c); c.moveTo(2, -58); c.quadraticCurveTo(8, -12, 4, 22); c.lineTo(-3, 22); c.quadraticCurveTo(1, -12, -3, -52); c.closePath();
      F(c, LG(c, -3, 0, 8, 0, '#9aa6b4', '#ffffff', '#c4ccd6'));
      B(c); ell(c, 0.5, 25, 11, 4); F(c, '#2b2b2b');
      B(c); rr(c, -4, 28, 9, 28, 2); F(c, '#1b1b1b');
      B(c); for (let y = 30; y < 56; y += 6) { line(c, -4, y, 5, y + 4); line(c, 5, y, -4, y + 4); } S(c, '#c8102e', 1.8);
    },
    claws(c) {
      for (const x of [-15, 0, 15]) {
        B(c); c.moveTo(x - 3.5, 40); c.lineTo(x - 3.5, -28); c.lineTo(x, -50); c.lineTo(x + 3.5, -28); c.lineTo(x + 3.5, 40); c.closePath();
        F(c, LG(c, x - 4, 0, x + 4, 0, '#8d98a6', '#ffffff', '#aab4c0'));
      }
    },
    taco(c) {
      B(c); for (let i = 0; i <= 16; i++) { const x = -40 + i * 5, y = -12 - Math.abs(Math.sin(i * 1.3)) * 10; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.lineTo(40, 0); c.lineTo(-40, 0); c.closePath(); F(c, '#6fc24a');
      B(c); for (const x of [-24, -6, 14, 28]) circ(c, x, -10, 5); F(c, '#e0392b');
      B(c); for (const x of [-30, -14, 4, 22]) rr(c, x, -16, 3, 10, 1.5); F(c, '#ffd23c');
      B(c); c.arc(0, -8, 42, 0, Math.PI); c.closePath(); F(c, LG(c, 0, -8, 0, 34, '#f7cf63', '#e0a93a')); gloss(c, -10, 0, 40, 0.3);
      B(c); for (const [x, y] of [[-20, 10], [6, 18], [22, 6], [-6, 26]]) circ(c, x, y, 2); F(c, '#c48a2a');
    },

    /* John Wick */
    pencil(c) {
      B(c); rr(c, -8, -40, 16, 62, 1); F(c, '#f4c20d');
      B(c); line(c, -2.7, -40, -2.7, 22); line(c, 2.7, -40, 2.7, 22); S(c, '#d9a400', 1.5);
      B(c); rr(c, -8.5, -52, 17, 12, 1); F(c, '#bfc3c8');
      B(c); line(c, -8, -48, 8, -48); line(c, -8, -44, 8, -44); S(c, '#8d9298', 1.2);
      B(c); rr(c, -8, -60, 16, 10, 4); F(c, '#f08ca0');
      B(c); poly(c, [-8, 22, 8, 22, 0, 46]); F(c, '#f1d3a0');
      B(c); poly(c, [-3, 36, 3, 36, 0, 46]); F(c, '#2b2b2b');
    },

    /* Thor */
    hammer(c) {
      B(c); rr(c, -5.5, 2, 11, 46, 3); F(c, '#6b4a2b');
      B(c); for (let y = 8; y < 46; y += 5) line(c, -5.5, y, 5.5, y + 3); S(c, '#3e2a16', 1.5);
      B(c); circ(c, 0, 54, 6); S(c, '#3e2a16', 2.5);
      B(c); rr(c, -32, -32, 64, 34, 4); F(c, LG(c, 0, -32, 0, 2, '#e3e8ee', '#9aa3ad', '#6b737d'));
      B(c); rr(c, -26, -26, 52, 22, 3); S(c, 'rgba(255,255,255,0.4)', 2);
      B(c); circ(c, 0, -15, 6); S(c, 'rgba(60,70,80,0.6)', 1.6);
    },

    /* Hoppers */
    beaver(c) {
      B(c); circ(c, -25, -26, 9); circ(c, 25, -26, 9); F(c, '#6b4226');
      B(c); circ(c, 0, 0, 35); F(c, RG(c, -10, -14, 50, '#a8724a', '#8a5a33', '#6b4226'));
      B(c); ell(c, 0, 15, 19, 13); F(c, '#d6a77a');
      B(c); ell(c, 0, 7, 7.5, 5); F(c, '#2a1a12');
      B(c); rr(c, -6.5, 18, 6.5, 13, 1.5); rr(c, 0, 18, 6.5, 13, 1.5); F(c, '#fffaf0'); S(c, '#d8cbb4', 1);
      B(c); circ(c, -13, -9, 4.5); circ(c, 13, -9, 4.5); F(c, '#1a1a1a');
      B(c); circ(c, -11.5, -10.5, 1.4); circ(c, 14.5, -10.5, 1.4); F(c, '#fff');
    },
    log(c) {
      B(c); rr(c, -46, -14, 84, 28, 6); F(c, LG(c, 0, -14, 0, 14, '#8a5a33', '#6b4428', '#4a2e1a'));
      B(c); line(c, -36, -6, 20, -6); line(c, -30, 6, 30, 6); S(c, 'rgba(40,24,12,0.5)', 1.5);
      B(c); ell(c, 38, 0, 9, 14); F(c, '#d9b07a');
      B(c); ell(c, 38, 0, 5.5, 9); ell(c, 38, 0, 2.5, 4); S(c, '#a8783f', 1.3);
    },
    pinecone(c) {
      B(c); ell(c, 0, 4, 23, 38); F(c, '#6b4022');
      for (let row = -30; row <= 36; row += 9) {
        const w = 23 * Math.sqrt(Math.max(0, 1 - ((row - 4) / 38) ** 2));
        for (let x = -w + 6; x <= w - 4; x += 10) { B(c); c.moveTo(x - 5, row); c.quadraticCurveTo(x, row + 7, x + 5, row); S(c, '#3e2410', 2); }
      }
      B(c); rr(c, -2, -40, 4, 8, 2); F(c, '#4a2e1a');
    },

    /* Toy Story */
    sheriff(c) {
      const pts = []; for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i * TAU) / 6; pts.push([Math.cos(a) * 42, Math.sin(a) * 42]); }
      B(c); starP(c, 6, 40, 22); F(c, LG(c, -40, -40, 40, 40, '#fff0b8', '#e2b843', '#a8801e'));
      B(c); for (const [x, y] of pts) circ(c, x, y, 5.5); F(c, '#e9c35a');
      B(c); circ(c, 0, 0, 15); S(c, '#a8801e', 2.5);
      B(c); starP(c, 5, 10, 4.2); F(c, '#a8801e');
    },
    block(c, o) {
      const col = o.c || '#e0392b';
      B(c); rr(c, -36, -36, 72, 72, 7); F(c, col); gloss(c, -14, -16, 54, 0.3);
      B(c); rr(c, -29, -29, 58, 58, 4); S(c, 'rgba(255,255,255,0.65)', 3);
      text(c, o.l || 'A', 0, 3, 'bold 42px Georgia, serif', '#ffffff');
    },
    rocket(c) {
      B(c); c.moveTo(0, 30); c.quadraticCurveTo(-8, 44, 0, 56); c.quadraticCurveTo(8, 44, 0, 30); F(c, '#ffb23c');
      B(c); poly(c, [-14, 6, -30, 34, -14, 28]); poly(c, [14, 6, 30, 34, 14, 28]); F(c, '#e0392b');
      B(c); c.moveTo(0, -50); c.bezierCurveTo(19, -32, 19, 10, 14, 30); c.lineTo(-14, 30); c.bezierCurveTo(-19, 10, -19, -32, 0, -50); c.closePath();
      F(c, '#f4f4f4'); gloss(c, -6, -20, 40, 0.5);
      B(c); c.moveTo(0, -50); c.bezierCurveTo(9, -42, 13, -34, 15, -26); c.lineTo(-15, -26); c.bezierCurveTo(-13, -34, -9, -42, 0, -50); F(c, '#e0392b');
      B(c); circ(c, 0, -8, 8); F(c, '#5ab0e8'); S(c, '#9aa3ad', 3);
    },
    alien(c) {
      B(c); line(c, 0, -30, 0, -44); S(c, '#7cc443', 3); B(c); circ(c, 0, -47, 5); F(c, '#7cc443');
      B(c); ell(c, 0, 0, 33, 31); F(c, RG(c, -10, -12, 44, '#b4ec7c', '#8fd14f', '#5f9e2c'));
      for (const [x, y] of [[-15, -2], [0, -12], [15, -2]]) { B(c); circ(c, x, y, 8.5); F(c, '#fff'); B(c); circ(c, x, y + 1, 4); F(c, '#111'); }
      B(c); c.arc(0, 12, 9, 0.25 * Math.PI, 0.75 * Math.PI); S(c, '#2d5a14', 2.5);
    },

    /* Guardians of the Galaxy */
    cassette(c, o) {
      B(c); rr(c, -48, -32, 96, 64, 6); F(c, '#2b2b30'); S(c, '#55555c', 2);
      B(c); rr(c, -40, -26, 80, 34, 3); F(c, o.c || '#f2a33a');
      text(c, o.t || 'AWESOME MIX', 0, -18, 'bold 8px "Arial Black", Arial, sans-serif', '#2b2b30');
      B(c); rr(c, -24, -10, 48, 14, 5); F(c, '#141416');
      B(c); circ(c, -13, -3, 5.5); circ(c, 13, -3, 5.5); F(c, '#e4e4e4');
      B(c); poly(c, [-30, 32, -24, 18, 24, 18, 30, 32]); F(c, '#3a3a40');
      B(c); circ(c, -12, 25, 2.5); circ(c, 12, 25, 2.5); F(c, '#141416');
    },
    planet(c, o) {
      const c1 = o.c || '#ff7ac0', c2 = o.c2 || '#5a2bd6', rc = o.ring || 'rgba(255,230,200,0.75)';
      c.save(); c.rotate(-0.35);
      B(c); c.ellipse(0, 0, 50, 13, 0, Math.PI, TAU); S(c, rc, 4.5);
      B(c); circ(c, 0, 0, 27); F(c, RG(c, -9, -10, 38, shade(c1, 0.35), c1, c2));
      B(c); c.ellipse(0, 0, 50, 13, 0, 0, Math.PI); S(c, rc, 4.5);
      c.restore();
    },

    /* Kung Fu Panda */
    blossom(c, o) {
      const col = o.c || '#f9b7c9';
      for (let i = 0; i < 5; i++) {
        c.save(); c.rotate((i * TAU) / 5);
        B(c); c.moveTo(0, 0); c.bezierCurveTo(-18, -8, -20, -36, -7, -42); c.lineTo(0, -35); c.lineTo(7, -42); c.bezierCurveTo(20, -36, 18, -8, 0, 0);
        F(c, RG(c, 0, 0, 44, shade(col, -0.2), col, '#fff4f7')); c.restore();
      }
      B(c); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; line(c, 0, 0, Math.cos(a) * 12, Math.sin(a) * 12); } S(c, '#c94a6c', 1.5);
      B(c); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; circ(c, Math.cos(a) * 13, Math.sin(a) * 13, 1.8); } F(c, '#ffd23c');
    },
    dumpling(c) {
      B(c); c.moveTo(-42, 20); c.bezierCurveTo(-42, -18, -12, -34, 0, -34); c.bezierCurveTo(12, -34, 42, -18, 42, 20); c.quadraticCurveTo(0, 32, -42, 20); c.closePath();
      F(c, RG(c, -10, -14, 60, '#fffdf7', '#f4ecdc', '#d9cdb6'));
      B(c); for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) { c.moveTo(0, -32); c.quadraticCurveTo(Math.sin(a) * 18, -14, Math.sin(a) * 30, -4); } S(c, '#cdbf9f', 2);
      B(c); circ(c, 0, -32, 4); F(c, '#e9dcc0');
    },
    bambooLeaf(c, o) { c.save(); c.scale(0.38, 1.15); B(c); leafP(c); F(c, o.c || '#7fb04a'); c.restore(); B(c); line(c, 0, -46, 0, 46); S(c, 'rgba(0,0,0,0.2)', 1.4); },

    /* The Mitchells vs. the Machines */
    doodle(c, o) {
      const col = o.c || '#ff5fa2', k = o.k || 'star', pts = [];
      if (k === 'star') for (let i = 0; i <= 10; i++) { const r = i % 2 ? 18 : 44, a = -Math.PI / 2 + (i * Math.PI) / 5; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
      if (k === 'heart') for (let i = 0; i <= 40; i++) { const t = (i / 40) * TAU; pts.push([16 * Math.sin(t) ** 3 * 2.6, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 2.6]); }
      if (k === 'spiral') for (let i = 0; i <= 60; i++) { const t = i * 0.28, r = 3 + i * 0.7; pts.push([Math.cos(t) * r, Math.sin(t) * r]); }
      if (k === 'zig') for (let i = 0; i <= 8; i++) pts.push([-44 + i * 11, i % 2 ? -14 : 14]);
      if (k === 'smile') { for (let i = 0; i <= 30; i++) { const t = (i / 30) * TAU; pts.push([Math.cos(t) * 40, Math.sin(t) * 40]); } }
      B(c); pts.forEach(([x, y], i) => { x += R(-2, 2); y += R(-2, 2); i ? c.lineTo(x, y) : c.moveTo(x, y); });
      c.lineCap = 'round'; c.lineJoin = 'round'; S(c, col, 6);
      if (k === 'smile') { B(c); circ(c, -14, -10, 4); circ(c, 14, -10, 4); F(c, col); B(c); c.arc(0, 4, 20, 0.2, Math.PI - 0.2); S(c, col, 6); }
    },
    robot(c) {
      B(c); line(c, 0, -30, 0, -42); S(c, '#9aa3ad', 3); B(c); circ(c, 0, -45, 5); F(c, '#ff4466');
      B(c); rr(c, -42, -12, 8, 20, 3); rr(c, 34, -12, 8, 20, 3); F(c, '#9aa3ad');
      B(c); rr(c, -34, -30, 68, 56, 12); F(c, LG(c, 0, -30, 0, 26, '#ffffff', '#dde3ea', '#aab4c0'));
      B(c); rr(c, -26, -20, 52, 30, 9); F(c, '#141b26');
      c.save(); c.shadowColor = '#58e1ff'; c.shadowBlur = 10; B(c); ell(c, -11, -6, 6, 7); ell(c, 11, -6, 6, 7); F(c, '#58e1ff'); c.restore();
      B(c); rr(c, -12, 16, 24, 4, 2); F(c, '#7d8899');
    },
    pixel(c, o) { B(c); rr(c, -30, -30, 60, 60, 4); F(c, o.c || '#ff5fa2'); B(c); rr(c, -24, -24, 18, 18, 3); F(c, 'rgba(255,255,255,0.45)'); },

    /* The Sheep Detectives */
    sheep(c) {
      B(c); rr(c, -24, 14, 7, 26, 3); rr(c, -10, 16, 7, 24, 3); rr(c, 8, 16, 7, 24, 3); rr(c, 20, 14, 7, 26, 3); F(c, '#2b2b2b');
      B(c); for (const [x, y, r] of [[-24, 0, 17], [-8, -12, 20], [12, -10, 19], [24, 2, 16], [8, 10, 18], [-12, 10, 18]]) circ(c, x, y, r);
      F(c, RG(c, -6, -14, 56, '#ffffff', '#f5f0e4', '#dcd4c2'));
      B(c); ell(c, 36, -4, 12, 16, 0.35); F(c, '#2b2b2b');
      B(c); ell(c, 28, -16, 9, 4, -0.4); F(c, '#2b2b2b');
      B(c); circ(c, 31, -20, 8); circ(c, 38, -22, 6); F(c, '#f8f4ea');
      B(c); circ(c, 40, -7, 2.5); F(c, '#fff');
    },
    woolTuft(c) { B(c); circ(c, -14, 4, 16); circ(c, 4, -8, 19); circ(c, 16, 6, 15); circ(c, 0, 10, 15); F(c, RG(c, -4, -8, 40, '#ffffff', '#efe8d8')); },

    /* soft smoke puff (no hot core) */
    puff(c, o) { const col = o.c || '#6a6a70'; B(c); circ(c, 0, 0, 60); F(c, RG(c, 0, 0, 60, hexA(col, 0.9), hexA(col, 0.55), hexA(col, 0))); },

    /* Beauty and the Beast: the enchanted rose under its bell jar */
    roseJar(c) {
      noShadow(c, () => {
        B(c); rr(c, -34, 40, 68, 10, 3); F(c, LG(c, 0, 40, 0, 50, '#8a5a2b', '#5a3417'));
        B(c); rr(c, -28, 36, 56, 6, 2); F(c, '#c9a24a');
        B(c); c.moveTo(0, 36); c.bezierCurveTo(-3, 22, 4, 6, 0, -6); S(c, '#2f7a3a', 2.6);
        c.save(); c.translate(-7, 18); c.rotate(-0.9); c.scale(0.16, 0.2); B(c); leafP(c); F(c, '#2f7a3a'); c.restore();
        c.save(); c.translate(6, 10); c.rotate(0.9); c.scale(0.16, 0.2); B(c); leafP(c); F(c, '#2f7a3a'); c.restore();
      });
      c.save(); c.translate(0, -14); c.scale(0.42, 0.42);
      B(c); circ(c, 0, -2, 30); F(c, RG(c, -8, -12, 40, '#ff4a66', '#c4163a', '#7a0a20'));
      B(c); c.arc(0, -2, 22, 0.2, 3.4); S(c, '#6d0a1c', 4); B(c); c.arc(2, -4, 14, 2.4, 5.8); S(c, '#6d0a1c', 4);
      c.restore();
      noShadow(c, () => { // glass dome
        B(c); c.moveTo(-26, 37); c.lineTo(-26, -22); c.bezierCurveTo(-26, -58, 26, -58, 26, -22); c.lineTo(26, 37);
        F(c, LG(c, -26, 0, 26, 0, 'rgba(200,230,255,0.16)', 'rgba(200,230,255,0.04)', 'rgba(200,230,255,0.12)'));
        S(c, 'rgba(225,240,255,0.55)', 1.6);
        B(c); c.moveTo(-18, 26); c.lineTo(-18, -22); c.bezierCurveTo(-18, -38, -10, -46, -4, -47); S(c, 'rgba(255,255,255,0.5)', 2.4);
        B(c); circ(c, 0, -50, 3.5); F(c, 'rgba(225,240,255,0.7)');
      });
    },

    /* Goblet of Fire: a charred slip of parchment with a name on it */
    parchment(c) {
      B(c); poly(c, [-34, -20, -10, -24, 14, -19, 34, -22, 31, -4, 35, 16, 12, 21, -14, 18, -35, 22, -31, 2]);
      F(c, LG(c, 0, -24, 0, 22, '#f6e7c4', '#e7d2a0', '#d9bd82'));
      S(c, '#6b3a16', 3);
      B(c); c.moveTo(-22, -6); c.bezierCurveTo(-14, -12, -8, 0, 0, -6); c.bezierCurveTo(6, -10, 12, 0, 22, -7);
      c.moveTo(-16, 7); c.bezierCurveTo(-8, 2, 2, 12, 16, 5); S(c, 'rgba(60,35,20,0.75)', 2.2);
    },

    /* Mr. & Mrs. Smith: shattered glass */
    shard(c, o) {
      const pts = o.k === 1 ? [-10, -44, 22, 8, -6, 40] : o.k === 2 ? [-26, -26, 30, -10, 8, 34, -14, 18] : [0, -46, 18, 30, -20, 24];
      B(c); poly(c, pts); F(c, LG(c, -20, -40, 20, 40, 'rgba(235,250,255,0.75)', 'rgba(160,210,240,0.25)', 'rgba(235,250,255,0.6)'));
      S(c, 'rgba(255,255,255,0.9)', 1.6);
    },

    /* Detective Pikachu: the deerstalker cap */
    deerstalker(c) {
      const base = '#8a6238', dark = '#5c3f22';
      B(c); c.moveTo(-40, 14); c.quadraticCurveTo(-56, 20, -50, 30); c.quadraticCurveTo(-34, 26, -24, 18); c.closePath();
      c.moveTo(40, 14); c.quadraticCurveTo(56, 20, 50, 30); c.quadraticCurveTo(34, 26, 24, 18); c.closePath(); F(c, dark);
      B(c); c.moveTo(-42, 16); c.bezierCurveTo(-42, -40, 42, -40, 42, 16); c.quadraticCurveTo(0, 26, -42, 16); c.closePath();
      F(c, RG(c, -10, -20, 60, '#b08655', base, dark));
      c.save(); B(c); c.moveTo(-42, 16); c.bezierCurveTo(-42, -40, 42, -40, 42, 16); c.quadraticCurveTo(0, 26, -42, 16); c.clip();
      B(c); for (let x = -40; x <= 40; x += 12) line(c, x, -30, x, 24); for (let y = -24; y <= 20; y += 12) line(c, -44, y, 44, y);
      S(c, 'rgba(60,35,15,0.35)', 2); B(c); for (let x = -34; x <= 40; x += 12) line(c, x, -30, x, 24); S(c, 'rgba(230,190,120,0.25)', 1); c.restore();
      B(c); ell(c, -14, 4, 12, 16, -0.4); ell(c, 14, 4, 12, 16, 0.4); F(c, 'rgba(70,45,20,0.45)');
      B(c); circ(c, 0, -26, 5); F(c, dark);
      B(c); c.moveTo(-6, -27); c.quadraticCurveTo(-18, -38, -14, -26); c.moveTo(6, -27); c.quadraticCurveTo(18, -38, 14, -26); S(c, dark, 3);
    },

    /* Transformers: glowing Cybertronian-style glyph */
    glyph(c, o) {
      const col = o.c || '#7fd8ff', k = o.k || 0;
      const G = [
        [[-24, -34, 24, -34], [0, -34, 0, 34], [-24, 0, 24, 18], [-24, 34, 12, 34]],
        [[-26, -30, 0, -40, 26, -30], [-18, -12, 18, -12], [-26, 6, 0, 36, 26, 6], [0, -40, 0, 36]],
        [[-28, -36, -28, 36, 28, 36], [-12, -20, 28, -20], [-12, -20, -12, 14], [10, 4, 28, 20]],
        [[-24, -24, 24, -24, 24, 24, -24, 24, -24, -24], [-36, 0, 36, 0], [0, -38, 0, -24], [0, 24, 0, 38]],
        [[-30, 30, 0, -36, 30, 30], [-16, 4, 16, 4], [-6, 30, 6, 30]],
        [[-30, -20, -10, -36, 10, -20, 30, -36], [-30, 10, 30, 10], [-20, 10, -20, 34], [20, 10, 20, 34], [0, -20, 0, 22]],
      ][k % 6];
      B(c); for (const l of G) { c.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) c.lineTo(l[i], l[i + 1]); }
      c.lineCap = 'square'; S(c, hexA(col, 0.45), 11); S(c, col, 5); S(c, '#ffffff', 1.6);
    },

    /* Transformers: the AllSpark cube */
    allspark(c) {
      const top = [0, -44, 38, -24, 0, -4, -38, -24], left = [-38, -24, 0, -4, 0, 44, -38, 24], right = [38, -24, 0, -4, 0, 44, 38, 24];
      B(c); poly(c, left); F(c, '#5a6470'); B(c); poly(c, right); F(c, '#3d454f'); B(c); poly(c, top); F(c, '#8a96a3');
      B(c); line(c, -30, -12, -8, 0); line(c, -19, -6, -19, 18); line(c, -30, 14, -8, 26); line(c, 8, 4, 30, -8); line(c, 19, -2, 19, 26); line(c, 10, 22, 30, 12);
      line(c, -16, -24, 0, -32); line(c, 0, -16, 16, -24);
      S(c, 'rgba(120,220,255,0.5)', 5); S(c, '#bff0ff', 1.8);
      B(c); poly(c, top); poly(c, left); poly(c, right); S(c, 'rgba(20,24,30,0.7)', 2);
    },
  };

  /* ---------- colour helpers ---------- */
  function hexToRgb(h) {
    h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join('');
    const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function hexA(h, a) {
    if (!h.startsWith('#')) return h;
    const [r, g, b] = hexToRgb(h); return `rgba(${r},${g},${b},${a})`;
  }
  function shade(h, amt) {
    if (!h.startsWith('#')) return h;
    const [r, g, b] = hexToRgb(h);
    const f = v => Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt));
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  }

  global.SHAPES = D;
  global.ShapeUtil = { hexToRgb, hexA, shade };
})(window);
