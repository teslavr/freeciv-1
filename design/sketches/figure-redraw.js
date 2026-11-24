// Three sets of figures and towns drawn from nothing, to choose a new look from.
// Run in the page after a game has started:
//   eval(await fetch('/sketches/figure-redraw.js').then(r => r.text()))
//   RD.use('gouache')     // or 'wood', 'ink', 'now'
//   RD.sheet('wood')      // every figure of one set, large, over the page
// Nothing here is part of the game: it swaps paintUnit and paintCity of the open page. The figures
// stand still; a chosen set would get its walk and its blow when it is built into the game.
(() => {
  const O = window.RD_ORIG || (window.RD_ORIG = { paintUnit, paintCity, sprite });
  const TAU = Math.PI * 2, PI = Math.PI;
  const seeded = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const SKIN = '#d9a77c', WOODC = '#7a5230', METAL = '#b9c2ca', CREAM = '#efe7d6', STRAW = '#e3c878', INKC = '#2b1d14', BOOT = '#3a2a20', HORSE = '#7b5234', OX = '#8a5c38';
  const KIT = {
    warriors: { tunic: '#b78a5c', bare: 1, hat: 'band', weapon: 'club', shield: 1 },
    phalanx: { tunic: CREAM, hat: 'crest', weapon: 'spear', shield: 2 },
    archers: { tunic: '#5d8a4a', legs: '#5b4630', hat: 'hood', weapon: 'bow', quiver: 1 },
    legion: { tunic: '#a8443a', hat: 'helm', weapon: 'sword', shield: 1, cape: 1, armor: 1 },
    explorer: { tunic: '#6f8150', legs: '#4c4231', hat: 'wide', weapon: 'staff', pack: 1 },
    workers: { tunic: '#a98e5e', legs: '#5a4a35', hat: 'straw', weapon: 'pick' }
  };
  const poly = (c, pts) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); };
  const dot = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };

  /* ================= 1. Gouache: natural proportions, no lines, light and shade laid with a brush ================= */
  let gSeed = 1;
  // A shape with light from the upper left, shade to the lower right and a few strokes of the brush
  function vol(c, build, col, box, marks = 3) {
    c.save(); c.beginPath(); build(c); c.fillStyle = col; c.fill(); c.clip();
    const g = c.createLinearGradient(box[0], box[1], box[2], box[3]);
    g.addColorStop(0, 'rgba(255,243,210,.4)'); g.addColorStop(0.42, 'rgba(255,243,210,0)'); g.addColorStop(0.56, 'rgba(26,15,8,0)'); g.addColorStop(1, 'rgba(26,15,8,.48)');
    c.fillStyle = g; c.fillRect(-70, -90, 140, 130);
    const r = seeded(gSeed++ * 7919), w = box[2] - box[0], h = box[3] - box[1]; c.lineCap = 'round';
    for (let i = 0; i < marks; i++) {
      const x = box[0] + r() * w, y = box[1] + r() * h, a = -0.9 + r() * 0.6, l = 1.5 + r() * 3.5;
      c.strokeStyle = r() < 0.5 ? 'rgba(255,246,222,.17)' : 'rgba(30,18,10,.14)'; c.lineWidth = 0.8 + r() * 1.4;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
    }
    c.restore();
  }
  function gStroke(c, pts, w, col) {
    const run = (dx, dy, lw, style) => { c.strokeStyle = style; c.lineWidth = lw; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0] + dx, p[1] + dy) : c.moveTo(p[0] + dx, p[1] + dy)); c.stroke(); };
    c.lineCap = 'round'; c.lineJoin = 'round'; run(0, 0, w, col);
    if (w > 1.3) { run(-w * 0.2, -w * 0.16, w * 0.36, 'rgba(255,243,210,.34)'); run(w * 0.22, w * 0.2, w * 0.34, 'rgba(26,15,8,.26)'); }
  }
  const gPoly = (c, pts, col, marks) => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); vol(c, p => { pts.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); p.closePath(); }, col, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], marks); };
  function gBase(c, r, team) {
    const ry = r * 0.42;
    c.fillStyle = shade(team, -0.42); c.beginPath(); c.ellipse(0.6, 2.6, r, ry, 0, 0, TAU); c.fill();
    vol(c, p => p.ellipse(0, 1, r, ry, 0, 0, TAU), team, [-r, -ry, r, ry + 2], 6);
    c.strokeStyle = 'rgba(255,246,222,.5)'; c.lineWidth = 0.9; c.beginPath(); c.ellipse(0, 1, r - 1.6, ry - 1, 0, PI * 0.9, PI * 1.8); c.stroke();
  }
  function gWeapon(c, k, hx, hy, team) {
    if (k === 'spear') { gStroke(c, [[hx, 1], [hx, -57]], 1.5, WOODC); gPoly(c, [[hx, -66], [hx - 2.3, -57], [hx + 2.3, -57]], METAL, 1); }
    else if (k === 'staff') gStroke(c, [[hx + 0.5, 1], [hx - 0.5, -50]], 1.7, WOODC);
    else if (k === 'club') { gStroke(c, [[hx - 1, hy + 3], [hx + 4, hy - 9]], 1.8, WOODC); gStroke(c, [[hx + 4, hy - 9], [hx + 7.5, hy - 18]], 4.4, '#8a5e36'); }
    else if (k === 'sword') { gStroke(c, [[hx, hy + 1], [hx + 5.5, hy - 18]], 1.8, '#e3e8ec'); gStroke(c, [[hx - 2.2, hy - 1.6], [hx + 2.8, hy - 0.2]], 1.3, '#d9a93c'); }
    else if (k === 'bow') {
      c.lineCap = 'round'; c.strokeStyle = WOODC; c.lineWidth = 1.7; c.beginPath(); c.moveTo(hx - 1.5, hy - 13); c.quadraticCurveTo(hx + 8.5, hy, hx - 1.5, hy + 13); c.stroke();
      c.strokeStyle = 'rgba(40,30,24,.7)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(hx - 1.5, hy - 13); c.lineTo(hx - 1.5, hy + 13); c.stroke();
    } else if (k === 'pick') {
      gStroke(c, [[hx - 1, hy + 5], [hx + 4.5, hy - 16]], 1.7, WOODC);
      c.lineCap = 'round'; c.strokeStyle = '#8f98a0'; c.lineWidth = 2; c.beginPath(); c.moveTo(hx - 3.5, hy - 16); c.quadraticCurveTo(hx + 5, hy - 22, hx + 12, hy - 12.5); c.stroke();
    }
  }
  function gHat(c, k, x, y, r, team) {
    const dome = (col, grow = 0.6) => vol(c, p => { p.arc(x, y - 0.2, r + grow, PI * 0.97, PI * 0.03); p.closePath(); }, col, [x - r, y - r - 1, x + r, y], 1);
    if (k === 'band') {
      c.strokeStyle = team; c.lineWidth = 1.7; c.lineCap = 'butt'; c.beginPath(); c.arc(x, y, r + 0.1, PI * 1.08, PI * 1.9); c.stroke();
      vol(c, p => { p.moveTo(x - r * 0.5, y - r * 0.8); p.quadraticCurveTo(x - r * 1.9, y - r * 1.8, x - r * 0.9, y - r * 2.7); p.quadraticCurveTo(x - r * 0.2, y - r * 1.7, x - r * 0.5, y - r * 0.8); }, CREAM, [x - r * 1.6, y - r * 2.7, x, y - r * 0.8], 1);
    } else if (k === 'crest' || k === 'helm') {
      dome(METAL);
      if (k === 'crest') vol(c, p => { p.moveTo(x - r - 1.6, y - 0.5); p.quadraticCurveTo(x - r - 0.5, y - r - 6.5, x + 1, y - r - 6); p.quadraticCurveTo(x + r + 2.4, y - r - 4.5, x + r + 1.2, y - r + 1.2); p.quadraticCurveTo(x, y - r - 2.4, x - r + 0.8, y + 0.4); p.closePath(); }, team, [x - r - 1, y - r - 6, x + r + 2, y], 2);
      else vol(c, p => { p.moveTo(x - 1, y - r - 0.4); p.quadraticCurveTo(x - 4, y - r - 6, x + 1.5, y - r - 6.5); p.quadraticCurveTo(x + 0.2, y - r - 3, x + 1.2, y - r - 0.4); p.closePath(); }, team, [x - 3, y - r - 6.5, x + 2, y - r], 1);
    } else if (k === 'hood') vol(c, p => { p.arc(x - 0.5, y - 0.1, r + 1.2, PI * 0.62, PI * 1.98); p.lineTo(x + r * 0.5, y - r * 0.7); p.quadraticCurveTo(x - r * 0.3, y - r * 0.2, x - r * 0.2, y + r * 1.1); p.closePath(); }, '#4f7a40', [x - r - 1, y - r - 1, x + r, y + r], 2);
    else if (k === 'wide' || k === 'straw') {
      const col = k === 'straw' ? STRAW : '#a67c45', w = k === 'straw' ? 2.15 : 1.85;
      vol(c, p => p.ellipse(x, y - r * 0.5, r * w, r * 0.5, 0, 0, TAU), col, [x - r * w, y - r, x + r * w, y], 2);
      if (k === 'straw') vol(c, p => { p.moveTo(x - r * 0.95, y - r * 0.55); p.quadraticCurveTo(x, y - r * 2.3, x + r * 0.95, y - r * 0.55); p.closePath(); }, col, [x - r, y - r * 2, x + r, y - r * 0.5], 1);
      else { vol(c, p => { p.arc(x, y - r * 0.6, r * 0.86, PI, 0); p.closePath(); }, col, [x - r, y - r * 1.5, x + r, y - r * 0.5], 1); c.strokeStyle = team; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - r * 0.82, y - r * 0.74); c.lineTo(x + r * 0.82, y - r * 0.74); c.stroke(); }
    }
  }
  function gMan(c, d, team) {
    const legs = d.legs || (d.bare ? SKIN : '#8a6a48'), tn = d.tunic, hy = -45.5, r = 4.4;
    const leg = (x, lean, col) => { gPoly(c, [[x - 2.7, -21], [x + 2.7, -21], [x + 2 + lean, -2], [x - 1.8 + lean, -2]], col, 1); c.fillStyle = BOOT; c.beginPath(); c.ellipse(x + lean + 1.2, -1.2, 3.4, 1.9, 0, 0, TAU); c.fill(); };
    const arm = (pts, col) => { gStroke(c, pts, 3.6, col); const e = pts[pts.length - 1]; dot(c, e[0], e[1], 2, SKIN); };
    if (d.cape) vol(c, p => { p.moveTo(-3.5, -39); p.quadraticCurveTo(-13, -31, -11.5, -12); p.quadraticCurveTo(-6, -15, -1.5, -19); p.closePath(); }, team, [-12, -39, -1, -12], 3);
    if (d.pack) { vol(c, p => p.roundRect(-11.5, -38, 7.5, 13, 2.6), '#c9a66b', [-11.5, -38, -4, -25], 2); vol(c, p => p.roundRect(-12.5, -42.5, 9.5, 4.6, 2.2), CREAM, [-12.5, -42.5, -3, -38], 1); }
    if (d.quiver) { gStroke(c, [[-4.5, -26], [-7.5, -42]], 3, '#7b5330'); c.strokeStyle = team; c.lineWidth = 1; c.beginPath(); c.moveTo(-7.6, -42.5); c.lineTo(-8.6, -46.5); c.moveTo(-6.6, -42.6); c.lineTo(-6.4, -47); c.stroke(); }
    // With a shield the weapon is in the far arm, behind the body
    if (d.shield) { gWeapon(c, d.weapon, 9, -27, team); arm([[3, -36.5], [6.5, -31], [9, -27]], shade(tn, -0.26)); }
    else arm([[3, -36.5], [5.2, -31], [5.6, -25.5]], shade(tn, -0.26));
    leg(-2.4, -1.4, shade(legs, -0.22));
    leg(1.8, 1.6, legs);
    vol(c, p => { p.moveTo(-5.2, -39.5); p.lineTo(5.2, -39.5); p.quadraticCurveTo(7, -27, 7.2, -15.5); p.quadraticCurveTo(0, -13.5, -7.2, -15.5); p.quadraticCurveTo(-7, -27, -5.2, -39.5); }, tn, [-7, -39.5, 7, -14], 4);
    if (d.armor) { c.strokeStyle = 'rgba(210,218,226,.9)'; c.lineWidth = 1.5; c.lineCap = 'round'; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-5.2, -36.5 + i * 3.4); c.quadraticCurveTo(0, -35 + i * 3.4, 5.4, -36.5 + i * 3.4); c.stroke(); } }
    vol(c, p => { p.moveTo(-6.3, -25.5); p.quadraticCurveTo(0, -23.8, 6.5, -25.5); p.lineTo(6.8, -22); p.quadraticCurveTo(0, -20.3, -6.7, -22); p.closePath(); }, team, [-6.7, -25.5, 6.8, -20.5], 1);
    dot(c, 0.4, -40.5, 1.9, shade(SKIN, -0.18));
    vol(c, p => p.arc(0.7, hy, r, 0, TAU), SKIN, [-3.7, hy - r, 5.1, hy + r], 1);
    vol(c, p => { p.arc(0.2, hy - 0.2, r + 0.3, PI * 0.8, PI * 1.72); p.quadraticCurveTo(-0.5, hy - 2, -2.2, hy + 2.6); p.closePath(); }, '#4a3324', [-4.5, hy - r, 3, hy + 2], 1);
    dot(c, 3.1, hy + 0.2, 0.62, '#2a1d14');
    gHat(c, d.hat, 0.7, hy, r, team);
    if (d.shield) {
      const big = d.shield === 2, rx = big ? 6.8 : 5.4, ry = big ? 8 : 6.2, sx = 3.6, sy = big ? -26.5 : -27.5;
      arm([[-2.6, -36.5], [0.4, -31.5], [3, -28.5]], tn);
      c.fillStyle = 'rgba(20,12,6,.3)'; c.beginPath(); c.ellipse(sx + 0.9, sy + 1.1, rx, ry, 0, 0, TAU); c.fill();
      vol(c, p => p.ellipse(sx, sy, rx, ry, 0, 0, TAU), team, [sx - rx, sy - ry, sx + rx, sy + ry], 3);
      c.strokeStyle = shade(team, -0.4); c.lineWidth = 1.1; c.beginPath(); c.ellipse(sx, sy, rx - 0.5, ry - 0.5, 0, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(255,246,222,.55)'; c.lineWidth = 0.9; c.beginPath(); c.ellipse(sx, sy, rx - 2.3, ry - 2.5, 0, 0, TAU); c.stroke();
      vol(c, p => p.arc(sx, sy, 1.7, 0, TAU), METAL, [sx - 1.7, sy - 1.7, sx + 1.7, sy + 1.7], 0);
    } else { gWeapon(c, d.weapon, 8.5, -27.5, team); arm([[-1.2, -36.5], [3.2, -31.5], [8.5, -27.5]], tn); }
  }
  function gHorse(c, team) {
    const hc = HORSE, hd = shade(hc, -0.28);
    const leg = (x, bend, col) => { gPoly(c, [[x - 2.1, -16], [x + 2.3, -16], [x + 1.5 + bend, -2], [x - 1.2 + bend, -2]], col, 1); c.fillStyle = '#2c2019'; c.beginPath(); c.ellipse(x + bend + 0.4, -1.2, 2.3, 1.5, 0, 0, TAU); c.fill(); };
    leg(-12, 1.2, hd); leg(9, -1, hd);
    c.lineCap = 'round'; c.strokeStyle = hd; c.lineWidth = 3.2; c.beginPath(); c.moveTo(-16.5, -23.5); c.quadraticCurveTo(-23.5, -21, -21.5, -8.5); c.stroke();
    vol(c, p => { p.moveTo(-17, -25); p.quadraticCurveTo(-8, -29.5, 4, -27.5); p.quadraticCurveTo(13.5, -27, 15.5, -22); p.quadraticCurveTo(16.5, -15, 10, -13.5); p.quadraticCurveTo(-2, -11, -12, -13.5); p.quadraticCurveTo(-19.5, -15.5, -17, -25); }, hc, [-18, -29.5, 16, -12], 5);
    vol(c, p => { p.moveTo(7.5, -27); p.quadraticCurveTo(12, -36, 15, -42.5); p.lineTo(17.6, -45); p.lineTo(19.6, -42.6); p.quadraticCurveTo(25.5, -39.5, 27.2, -34.6); p.lineTo(25.4, -32); p.quadraticCurveTo(21, -34.2, 18.6, -33); p.quadraticCurveTo(17.4, -27, 15.4, -20.5); p.closePath(); }, hc, [8, -45, 27, -21], 3);
    gPoly(c, [[16.6, -44.6], [18, -48.6], [19.6, -44]], hd, 0);
    c.strokeStyle = hd; c.lineWidth = 2.6; c.beginPath(); c.moveTo(8.5, -28.5); c.quadraticCurveTo(12, -37, 15.6, -43.5); c.stroke();
    dot(c, 22.2, -39.2, 0.7, '#1e140e');
    leg(-9, -1.2, hc); leg(12.5, 1.2, hc);
    vol(c, p => p.roundRect(-7.5, -29.5, 12, 8.6, 2.4), team, [-7.5, -29.5, 4.5, -21], 2);
    gStroke(c, [[0.5, -27.5], [3, -17]], 3.5, '#8a6a48'); c.fillStyle = BOOT; c.beginPath(); c.ellipse(4, -16.4, 2.6, 1.6, 0, 0, TAU); c.fill();
    gStroke(c, [[6.5, -15], [7.6, -62]], 1.4, WOODC); gPoly(c, [[7.6, -71], [5.6, -62], [9.6, -62]], METAL, 0);
    vol(c, p => { p.moveTo(7.8, -61); p.quadraticCurveTo(13, -62.5, 17.5, -58.5); p.quadraticCurveTo(12.5, -57, 7.8, -54.5); p.closePath(); }, team, [7.8, -62, 17.5, -54.5], 1);
    vol(c, p => { p.moveTo(-4.4, -44); p.lineTo(4.6, -44); p.quadraticCurveTo(5.8, -35, 4.2, -27.5); p.lineTo(-4.2, -27.5); p.quadraticCurveTo(-5.6, -35, -4.4, -44); }, CREAM, [-5.5, -44, 5.5, -27.5], 3);
    vol(c, p => p.ellipse(-3.4, -36.5, 4.3, 5, 0, 0, TAU), team, [-7.7, -41.5, 0.9, -31.5], 2);
    c.strokeStyle = shade(team, -0.4); c.lineWidth = 0.9; c.beginPath(); c.ellipse(-3.4, -36.5, 3.9, 4.6, 0, 0, TAU); c.stroke();
    vol(c, p => p.arc(0.8, -49, 4, 0, TAU), SKIN, [-3.2, -53, 4.8, -45], 1);
    dot(c, 3, -48.8, 0.6, '#2a1d14');
    gHat(c, 'helm', 0.8, -49, 4, team);
    gStroke(c, [[2, -42], [5, -37.5], [7, -34]], 3.2, CREAM); dot(c, 7, -34, 1.8, SKIN);
  }
  function gWagon(c, team) {
    c.save(); c.translate(-4, 0);
    const wheel = (x, y, r) => { c.strokeStyle = '#5a3d24'; c.lineWidth = 1.7; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.lineWidth = 0.8; for (let i = 0; i < 4; i++) { const a = i * PI / 4 + 0.3; c.beginPath(); c.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke(); } dot(c, x, y, 1.5, '#8a5e36'); };
    const oleg = (x, col) => { gPoly(c, [[x - 1.8, -9], [x + 1.8, -9], [x + 1.4, -1.5], [x - 1.4, -1.5]], col, 0); };
    oleg(13, shade(OX, -0.28)); oleg(25, shade(OX, -0.28));
    gStroke(c, [[4, -11.5], [13, -12.5]], 1.4, WOODC);
    vol(c, p => p.ellipse(19.5, -13, 10.5, 6, 0, 0, TAU), OX, [9, -19, 30, -7], 4);
    vol(c, p => p.roundRect(27, -19.5, 8.5, 7.5, 3), OX, [27, -19.5, 35.5, -12], 1);
    c.lineCap = 'round'; c.strokeStyle = CREAM; c.lineWidth = 1.3; c.beginPath(); c.moveTo(29, -19.5); c.quadraticCurveTo(28, -23.5, 31.5, -24.5); c.stroke();
    dot(c, 32.6, -16.6, 0.6, '#1e140e');
    oleg(16, OX); oleg(27.5, OX);
    gPoly(c, [[-22.5, -17.5], [4.5, -17.5], [3.5, -9], [-21.5, -9]], '#8a5e36', 3);
    vol(c, p => { p.moveTo(-22.5, -17.5); p.quadraticCurveTo(-24, -37.5, -9, -38); p.quadraticCurveTo(6, -37.5, 4.5, -17.5); p.closePath(); }, CREAM, [-23, -38, 5, -17.5], 5);
    c.save(); c.beginPath(); c.moveTo(-22.5, -17.5); c.quadraticCurveTo(-24, -37.5, -9, -38); c.quadraticCurveTo(6, -37.5, 4.5, -17.5); c.closePath(); c.clip();
    c.fillStyle = team; c.globalAlpha = 0.92; c.fillRect(-13.5, -40, 5.6, 24); c.globalAlpha = 1;
    c.strokeStyle = 'rgba(60,40,24,.3)'; c.lineWidth = 0.8; [-17.5, -2].forEach(x => { c.beginPath(); c.moveTo(x, -17.5); c.quadraticCurveTo(x - 0.8, -30, x + (x < -9 ? 2.5 : -2.5), -37.5); c.stroke(); });
    c.restore();
    wheel(-16, -6.5, 6.3); wheel(-2.5, -6.5, 6.3);
    c.restore();
  }
  function gHouse(c, x, y, w, h, roof) {
    const d = w * 0.5, rh = w * 0.62;
    gPoly(c, [[x + w, y], [x + w + d, y - d * 0.5], [x + w + d, y - h - d * 0.5], [x + w, y - h]], '#bfae8c', 1);
    gPoly(c, [[x, y], [x + w, y], [x + w, y - h], [x, y - h]], '#eadfc4', 2);
    gPoly(c, [[x + w / 2, y - h - rh], [x + w / 2 + d, y - h - rh - d * 0.5], [x + w + d + 1.2, y - h - d * 0.5 + 0.6], [x + w + 1.4, y - h + 0.8]], shade(roof, -0.24), 2);
    vol(c, p => { p.moveTo(x - 1.6, y - h + 0.8); p.quadraticCurveTo(x + w * 0.28, y - h - rh * 0.72, x + w / 2, y - h - rh); p.quadraticCurveTo(x + w * 0.72, y - h - rh * 0.72, x + w + 1.6, y - h + 0.8); p.closePath(); }, roof, [x - 1.6, y - h - rh, x + w + 1.6, y - h], 3);
    c.fillStyle = '#4a3423'; c.beginPath(); c.roundRect(x + w * 0.36, y - h * 0.6, w * 0.28, h * 0.6, 1); c.fill();
  }
  function gTown(c, band, team, capital) {
    c.fillStyle = 'rgba(196,174,128,.5)'; c.beginPath(); c.ellipse(0, 6, 40, 17, 0, 0, TAU); c.fill();
    if (band >= 2) { gHouse(c, -29, -8, 15, 12, '#a24a32'); gHouse(c, 8, -9, 15, 13, '#b9583a'); }
    if (band >= 3) {
      gPoly(c, [[-7, -17], [7, -17], [7, -38], [-7, -38]], '#d9cbab', 2); gPoly(c, [[7, -17], [12, -19.5], [12, -40.5], [7, -38]], '#b3a587', 1);
      vol(c, p => { p.moveTo(-9, -37.5); p.quadraticCurveTo(0, -54, 9, -37.5); p.lineTo(14, -40); p.quadraticCurveTo(6, -54, 2.5, -52); p.closePath(); }, '#3e8a83', [-9, -53, 14, -37.5], 2);
      gHouse(c, 16, -2, 14, 10, '#a24a32'); gHouse(c, -39, 1, 14, 10, '#b9583a');
    }
    if (capital) {
      gPoly(c, [[9, -6], [18, -10.5], [18, -30.5], [9, -26]], '#c3b89e', 1); gPoly(c, [[-11, -6], [9, -6], [9, -26], [-11, -26]], '#efe6cf', 3);
      gPoly(c, [[-1, -39], [8, -43.5], [21, -31.5], [12, -26]], shade(team, -0.26), 2);
      vol(c, p => { p.moveTo(-14, -25.5); p.quadraticCurveTo(-5, -34, -1, -39); p.quadraticCurveTo(5, -33, 12.5, -25.5); p.closePath(); }, team, [-14, -39, 12.5, -25.5], 3);
      c.fillStyle = '#4a3423'; c.beginPath(); c.roundRect(-4, -15.5, 6.4, 9.5, 2); c.fill();
      gStroke(c, [[-1, -38], [-1, -60]], 1.5, WOODC);
      vol(c, p => { p.moveTo(-0.5, -60); p.quadraticCurveTo(8, -63, 17, -58.5); p.lineTo(17, -48.5); p.quadraticCurveTo(8, -51, -0.5, -48); p.closePath(); }, team, [-0.5, -62, 17, -48], 2);
      c.strokeStyle = 'rgba(255,246,222,.7)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -54); c.quadraticCurveTo(8, -57, 17, -53.5); c.stroke();
    } else {
      gHouse(c, -9, -4, 17, 14, '#b9583a');
      gStroke(c, [[-0.5, -27], [-0.5, -43]], 1.3, WOODC);
      vol(c, p => { p.moveTo(0, -43); p.quadraticCurveTo(6, -43.5, 12, -39.5); p.quadraticCurveTo(6, -38.5, 0, -36); p.closePath(); }, team, [0, -43.5, 12, -36], 1);
    }
    gHouse(c, -19, 11, 15, 11, '#c76b46');
    gHouse(c, 3, 13, 15, 11, '#b9583a');
  }

  /* ================= 2. Wooden pieces: turned and painted like the men of a board game ================= */
  const K = 0.32;
  const sideFill = (c, x, r, col) => { const g = c.createLinearGradient(x - r, 0, x + r, 0); g.addColorStop(0, shade(col, -0.05)); g.addColorStop(0.22, shade(col, 0.3)); g.addColorStop(0.5, col); g.addColorStop(0.86, shade(col, -0.36)); g.addColorStop(1, shade(col, -0.2)); return g; };
  // A turned piece standing upright: y0 its top, y1 its foot
  function cyl(c, x, y0, y1, r0, r1, col) {
    c.beginPath(); c.moveTo(x - r0, y0); c.lineTo(x - r1, y1); c.ellipse(x, y1, r1, r1 * K, 0, PI, 0, true); c.lineTo(x + r0, y0); c.ellipse(x, y0, r0, r0 * K, 0, 0, PI, true); c.closePath();
    c.fillStyle = sideFill(c, x, Math.max(r0, r1), col); c.fill();
  }
  // A painted band around such a piece
  function ring(c, x, y0, y1, r0, r1, col) {
    c.beginPath(); c.moveTo(x - r0, y0); c.ellipse(x, y0, r0, r0 * K, 0, PI, 0, true); c.lineTo(x + r1, y1); c.ellipse(x, y1, r1, r1 * K, 0, 0, PI, false); c.closePath();
    c.fillStyle = sideFill(c, x, Math.max(r0, r1), col); c.fill();
  }
  function ball(c, x, y, r, col) {
    const g = c.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.1, x, y, r); g.addColorStop(0, shade(col, 0.38)); g.addColorStop(0.5, col); g.addColorStop(1, shade(col, -0.36));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(x - r * 0.4, y - r * 0.46, r * 0.2, r * 0.13, -0.6, 0, TAU); c.fill();
  }
  function stick(c, x0, y0, x1, y1, w, col) {
    c.lineCap = 'round'; c.strokeStyle = shade(col, -0.3); c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    c.strokeStyle = col; c.lineWidth = w * 0.72; c.beginPath(); c.moveTo(x0 - w * 0.12, y0 - w * 0.08); c.lineTo(x1 - w * 0.12, y1 - w * 0.08); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.34)'; c.lineWidth = w * 0.22; c.beginPath(); c.moveTo(x0 - w * 0.24, y0 - w * 0.14); c.lineTo(x1 - w * 0.24, y1 - w * 0.14); c.stroke();
  }
  function face(c, pts, col, lit) {
    const ys = pts.map(p => p[1]), g = c.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
    g.addColorStop(0, shade(col, lit ? 0.22 : 0.06)); g.addColorStop(1, shade(col, lit ? -0.1 : -0.22));
    poly(c, pts); c.fillStyle = g; c.fill();
  }
  function wBase(c, r, team) {
    const ry = r * 0.4;
    c.fillStyle = shade(team, -0.48); c.beginPath(); c.ellipse(0, 5.6, r, ry, 0, 0, TAU); c.fill(); c.fillStyle = sideFill(c, 0, r, shade(team, -0.24)); c.fillRect(-r, 1, r * 2, 4.6);
    c.beginPath(); c.ellipse(0, 5.6, r, ry, 0, 0, PI); c.lineTo(-r, 1); c.lineTo(r, 1); c.closePath(); c.fill();
    const g = c.createRadialGradient(-r * 0.35, -ry * 0.5, r * 0.1, 0, 1, r); g.addColorStop(0, shade(team, 0.3)); g.addColorStop(0.6, team); g.addColorStop(1, shade(team, -0.16));
    c.fillStyle = g; c.beginPath(); c.ellipse(0, 1, r, ry, 0, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 0.9; c.beginPath(); c.ellipse(0, 1, r - 0.7, ry - 0.5, 0, PI * 0.95, PI * 1.9); c.stroke();
  }
  function wWeapon(c, k, hx, hy, team) {
    if (k === 'spear') { stick(c, hx, 0, hx, -57, 1.9, '#9a6a3c'); face(c, [[hx, -66], [hx - 2.6, -57], [hx + 2.6, -57]], METAL, 1); }
    else if (k === 'staff') { stick(c, hx, 0, hx, -49, 2.1, '#9a6a3c'); ball(c, hx, -50, 2, '#9a6a3c'); }
    else if (k === 'club') { stick(c, hx - 1, hy + 3, hx + 3.5, hy - 8, 2.1, '#9a6a3c'); stick(c, hx + 3.5, hy - 8, hx + 7, hy - 17, 5, '#8a5e36'); }
    else if (k === 'sword') { stick(c, hx, hy + 1, hx + 5.5, hy - 18, 2.2, '#dfe5ea'); stick(c, hx - 2.4, hy - 1.8, hx + 3, hy - 0.2, 1.6, '#d9a93c'); }
    else if (k === 'bow') { c.lineCap = 'round'; c.strokeStyle = '#6b4526'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(hx - 1.5, hy - 13); c.quadraticCurveTo(hx + 9, hy, hx - 1.5, hy + 13); c.stroke(); c.strokeStyle = '#b07a44'; c.lineWidth = 1; c.stroke(); c.strokeStyle = 'rgba(40,30,24,.7)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(hx - 1.5, hy - 13); c.lineTo(hx - 1.5, hy + 13); c.stroke(); }
    else if (k === 'pick') { stick(c, hx - 1, hy + 5, hx + 4.5, hy - 16, 2.1, '#9a6a3c'); c.lineCap = 'round'; c.strokeStyle = '#6f7880'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(hx - 3.5, hy - 16); c.quadraticCurveTo(hx + 5, hy - 22, hx + 12, hy - 12.5); c.stroke(); c.strokeStyle = '#c3ccd4'; c.lineWidth = 1; c.stroke(); }
  }
  function wHat(c, k, x, y, r, team) {
    const cap = (col, grow = 0.5) => { c.save(); c.beginPath(); c.arc(x, y, r + grow, PI * 1.02, PI * 1.98); c.ellipse(x, y - r * 0.18, (r + grow) * 0.995, r * 0.3, 0, 0, PI, false); c.closePath(); c.clip(); ball(c, x, y, r + grow, col); c.restore(); };
    if (k === 'band') { c.strokeStyle = team; c.lineWidth = 2.2; c.beginPath(); c.ellipse(x, y - r * 0.42, r * 0.93, r * 0.3, 0, 0.06, PI - 0.06); c.stroke(); c.fillStyle = CREAM; c.beginPath(); c.moveTo(x - r * 0.6, y - r * 0.6); c.quadraticCurveTo(x - r * 1.5, y - r * 1.4, x - r * 0.8, y - r * 2.2); c.quadraticCurveTo(x - r * 0.1, y - r * 1.4, x - r * 0.6, y - r * 0.6); c.fill(); c.strokeStyle = '#c94b3f'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - r * 0.95, y - r * 1.9); c.lineTo(x - r * 0.8, y - r * 2.2); c.stroke(); }
    else if (k === 'crest' || k === 'helm') {
      if (k === 'crest') { const g = c.createLinearGradient(x - r, y - r * 2, x + r, y - r); g.addColorStop(0, shade(team, 0.25)); g.addColorStop(1, shade(team, -0.25)); c.fillStyle = g; c.beginPath(); c.moveTo(x - r - 1.6, y - 1); c.quadraticCurveTo(x - r - 0.4, y - r - 7, x + 1, y - r - 6.5); c.quadraticCurveTo(x + r + 2.6, y - r - 5, x + r + 1.2, y - r + 1); c.quadraticCurveTo(x, y - r - 2, x - r + 0.6, y); c.closePath(); c.fill(); }
      cap(METAL, 0.7);
      if (k === 'helm') ball(c, x, y - r - 1.6, 2.1, team);
    } else if (k === 'hood') cap('#4f7a40', 1.1);
    else if (k === 'wide' || k === 'straw') {
      const col = k === 'straw' ? STRAW : '#a67c45', w = k === 'straw' ? 1.75 : 1.55, by = y - r * 0.55;
      c.fillStyle = shade(col, -0.3); c.beginPath(); c.ellipse(x, by + 1, r * w, r * 0.42, 0, 0, TAU); c.fill();
      const g = c.createRadialGradient(x - r * 0.6, by - r * 0.2, 1, x, by, r * w); g.addColorStop(0, shade(col, 0.3)); g.addColorStop(1, shade(col, -0.12)); c.fillStyle = g; c.beginPath(); c.ellipse(x, by, r * w, r * 0.42, 0, 0, TAU); c.fill();
      if (k === 'straw') { c.beginPath(); c.moveTo(x - r * 0.85, by); c.quadraticCurveTo(x, by - r * 1.9, x + r * 0.85, by); c.closePath(); c.fillStyle = sideFill(c, x, r * 0.85, col); c.fill(); }
      else { cyl(c, x, by - r * 0.62, by, r * 0.72, r * 0.8, col); c.fillStyle = shade(col, 0.16); c.beginPath(); c.ellipse(x, by - r * 0.62, r * 0.72, r * 0.72 * K, 0, 0, TAU); c.fill(); ring(c, x, by - r * 0.26, by - 0.3, r * 0.77, r * 0.8, team); }
    }
  }
  function wMan(c, d, team) {
    const tn = d.tunic, lg = d.legs || (d.bare ? SKIN : '#8a6a48'), rad = y => 5.8 + (9 - 5.8) * ((y + 30) / 28), hy = -37.5, r = 7.4;
    const arm = (x0, y0, x1, y1, col) => { stick(c, x0, y0, x1, y1, 4.4, col); ball(c, x1, y1, 2.4, SKIN); };
    if (d.cape) { const g = c.createLinearGradient(-13, 0, -2, 0); g.addColorStop(0, shade(team, 0.1)); g.addColorStop(1, shade(team, -0.3)); c.fillStyle = g; c.beginPath(); c.moveTo(-3, -31); c.quadraticCurveTo(-14, -24, -12.5, -5); c.quadraticCurveTo(-7, -7, -3, -9); c.closePath(); c.fill(); }
    if (d.pack) { c.fillStyle = sideFill(c, -9.5, 4.6, '#c9a66b'); c.beginPath(); c.roundRect(-14, -29, 8.5, 13, 3); c.fill(); stick(c, -14, -31, -6, -31, 3.6, CREAM); }
    if (d.quiver) { stick(c, -5, -17, -9, -33, 3.6, '#7b5330'); c.strokeStyle = team; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-9.2, -33.5); c.lineTo(-10.6, -38); c.moveTo(-8, -33.6); c.lineTo(-8, -38.6); c.stroke(); }
    if (d.shield) { wWeapon(c, d.weapon, 11.5, -19, team); arm(4.5, -27, 11.5, -19, shade(tn, -0.2)); }
    cyl(c, 0, -30, -2, rad(-30), rad(-2), tn);
    ring(c, 0, -11, -2, rad(-11), rad(-2), lg);
    ring(c, 0, -16.5, -12.4, rad(-16.5), rad(-12.4), team);
    if (d.armor) for (let i = 0; i < 2; i++) ring(c, 0, -26.5 + i * 4.2, -24.3 + i * 4.2, rad(-26.5 + i * 4.2), rad(-24.3 + i * 4.2), METAL);
    ball(c, 0.4, hy, r, SKIN);
    dot(c, 2.4, hy + 0.4, 0.95, '#2a1d14'); dot(c, 5.6, hy + 0.4, 0.85, '#2a1d14');
    wHat(c, d.hat, 0.4, hy, r, team);
    if (d.shield) {
      const big = d.shield === 2, sr = big ? 9 : 7.2, sx = 5.2, sy = big ? -17 : -18;
      c.fillStyle = 'rgba(20,12,6,.28)'; c.beginPath(); c.arc(sx + 1, sy + 1.2, sr, 0, TAU); c.fill();
      c.fillStyle = shade(team, -0.42); c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill();
      ball(c, sx - 0.3, sy - 0.3, sr - 1, team);
      c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1; c.beginPath(); c.arc(sx - 0.3, sy - 0.3, sr - 3.2, 0, TAU); c.stroke();
      ball(c, sx - 0.3, sy - 0.3, 2, METAL);
    } else { wWeapon(c, d.weapon, 11, -19, team); arm(1.5, -27, 11, -19, tn); }
  }
  function wHorse(c, team) {
    const hc = '#8a5a34', hd = shade(hc, -0.26);
    cyl(c, -12, -15, -1, 2.3, 2.7, hd); cyl(c, 9.5, -15, -1, 2.3, 2.7, hd);
    stick(c, -17, -24, -22, -13, 3.6, hd);
    const g = c.createLinearGradient(0, -28, 0, -13); g.addColorStop(0, shade(hc, 0.3)); g.addColorStop(0.45, hc); g.addColorStop(1, shade(hc, -0.36));
    c.fillStyle = g; c.beginPath(); c.roundRect(-18, -28, 34, 14.5, 7); c.fill();
    c.fillStyle = sideFill(c, 13.5, 5, hc); poly(c, [[8, -25], [16.5, -22], [19.5, -41], [13, -42.5]]); c.fill();
    c.save(); c.translate(17.5, -42.5); c.rotate(0.45); const g2 = c.createLinearGradient(0, -3.5, 0, 3.5); g2.addColorStop(0, shade(hc, 0.3)); g2.addColorStop(1, shade(hc, -0.3)); c.fillStyle = g2; c.beginPath(); c.roundRect(-5, -3.6, 13, 7.2, 3.2); c.fill(); c.restore();
    poly(c, [[14.2, -45.5], [15.6, -50.5], [17.6, -45.4]]); c.fillStyle = hd; c.fill();
    stick(c, 9.5, -27, 13.5, -42, 2.6, hd);
    dot(c, 20, -42.2, 0.85, '#1e140e');
    cyl(c, -9, -15, -1, 2.4, 2.8, hc); cyl(c, 12.5, -15, -1, 2.4, 2.8, hc);
    c.fillStyle = sideFill(c, -1, 6.5, team); c.beginPath(); c.roundRect(-7.5, -29.5, 13, 9.5, 2.6); c.fill();
    stick(c, 7, -15, 8, -64, 1.9, '#9a6a3c'); face(c, [[8, -73], [5.6, -64], [10.4, -64]], METAL, 1);
    face(c, [[8.4, -63], [18.5, -59.5], [8.4, -55.5]], team, 1);
    cyl(c, 0, -44.5, -27.5, 4.4, 5.8, CREAM); ring(c, 0, -34, -30.6, 5.2, 5.5, team);
    ball(c, 0.5, -50.5, 5.6, SKIN); dot(c, 2.2, -50.2, 0.8, '#2a1d14'); dot(c, 4.6, -50.2, 0.7, '#2a1d14');
    wHat(c, 'helm', 0.5, -50.5, 5.6, team);
    stick(c, -3.5, -42, 7.5, -36, 3.6, CREAM); ball(c, 7.5, -36, 2.1, SKIN);
  }
  function wWheel(c, x, y, r) {
    c.fillStyle = '#4a321e'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); ball(c, x - 0.3, y - 0.3, r - 1.3, '#a0703e'); ball(c, x - 0.2, y - 0.2, 1.7, '#5a3d24');
  }
  function wWagon(c, team) {
    c.save(); c.translate(-4, 0);
    cyl(c, 13, -9, -1, 2, 2.3, shade(OX, -0.26)); cyl(c, 25, -9, -1, 2, 2.3, shade(OX, -0.26));
    stick(c, 4, -11.5, 13, -12.5, 1.9, '#9a6a3c');
    const g = c.createLinearGradient(0, -20, 0, -8); g.addColorStop(0, shade(OX, 0.3)); g.addColorStop(0.45, OX); g.addColorStop(1, shade(OX, -0.36));
    c.fillStyle = g; c.beginPath(); c.roundRect(9, -20, 21, 12.5, 5.5); c.fill();
    c.beginPath(); c.roundRect(27, -20.5, 9, 8, 3.2); c.fill();
    stick(c, 29, -20, 30, -24.5, 1.7, CREAM); dot(c, 33.2, -17.2, 0.8, '#1e140e');
    cyl(c, 16, -9, -1, 2.1, 2.4, OX); cyl(c, 27.5, -9, -1, 2.1, 2.4, OX);
    face(c, [[-22.5, -18], [4.5, -18], [4.5, -9], [-22.5, -9]], '#9a6a3c', 1);
    const g3 = c.createLinearGradient(0, -39, 0, -18); g3.addColorStop(0, '#fffaf0'); g3.addColorStop(0.5, CREAM); g3.addColorStop(1, shade(CREAM, -0.3));
    c.save(); c.beginPath(); c.moveTo(-22.5, -18); c.bezierCurveTo(-23.5, -46, 5.5, -46, 4.5, -18); c.closePath(); c.fillStyle = g3; c.fill(); c.clip();
    const g4 = c.createLinearGradient(0, -39, 0, -18); g4.addColorStop(0, shade(team, 0.3)); g4.addColorStop(1, shade(team, -0.25)); c.fillStyle = g4; c.fillRect(-12.5, -42, 7, 26);
    c.restore();
    wWheel(c, -16, -6.5, 6.6); wWheel(c, -2.5, -6.5, 6.6);
    c.restore();
  }
  // A house cut from one block with a roof of another colour
  function wHouse(c, x, y, w, h, roof) {
    const d = w * 0.5, rh = w * 0.58;
    face(c, [[x + w, y], [x + w + d, y - d * 0.5], [x + w + d, y - h - d * 0.5], [x + w, y - h]], '#c9b68f', 0);
    face(c, [[x, y], [x + w, y], [x + w, y - h], [x, y - h]], '#f1e6c8', 1);
    face(c, [[x + w / 2, y - h - rh], [x + w / 2 + d, y - h - rh - d * 0.5], [x + w + d, y - h - d * 0.5], [x + w, y - h]], shade(roof, -0.2), 0);
    face(c, [[x, y - h], [x + w / 2, y - h - rh], [x + w, y - h]], roof, 1);
    c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 0.8; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 0.6, y - h); c.lineTo(x + w / 2, y - h - rh + 0.6); c.stroke();
    c.fillStyle = '#6b4526'; c.beginPath(); c.arc(x + w / 2, y - h * 0.52, w * 0.13, PI, 0); c.lineTo(x + w * 0.63, y); c.lineTo(x + w * 0.37, y); c.closePath(); c.fill();
  }
  function wTown(c, band, team, capital) {
    if (band >= 2) { wHouse(c, -29, -8, 15, 12, '#c8523a'); wHouse(c, 8, -9, 15, 13, '#e08a3c'); }
    if (band >= 3) {
      cyl(c, 1, -40, -15, 6.6, 6.6, '#e6dabb'); c.fillStyle = sideFill(c, 1, 8.4, '#3e8a83'); c.beginPath(); c.moveTo(-7.4, -39.5); c.lineTo(1, -55); c.lineTo(9.4, -39.5); c.ellipse(1, -39.5, 8.4, 2.6, 0, 0, PI, false); c.closePath(); c.fill();
      wHouse(c, 16, -2, 14, 10, '#c8523a'); wHouse(c, -39, 1, 14, 10, '#e08a3c');
    }
    if (capital) {
      face(c, [[9, -6], [18, -10.5], [18, -30.5], [9, -26]], '#c9b68f', 0); face(c, [[-11, -6], [9, -6], [9, -26], [-11, -26]], '#f6ecd2', 1);
      face(c, [[-1, -39], [8, -43.5], [18, -30.5], [9, -26]], shade(team, -0.24), 0); face(c, [[-11, -26], [-1, -39], [9, -26]], team, 1);
      c.fillStyle = '#6b4526'; c.beginPath(); c.arc(-1, -13.5, 3.4, PI, 0); c.lineTo(2.4, -6); c.lineTo(-4.4, -6); c.closePath(); c.fill();
      stick(c, -1, -38, -1, -60, 1.8, '#9a6a3c'); ball(c, -1, -61, 1.7, '#d9a93c');
      face(c, [[0, -59.5], [17, -59.5], [17, -48.5], [0, -48.5]], team, 1); c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(0, -55.6, 17, 3.2);
    } else {
      wHouse(c, -9, -4, 17, 14, '#c8523a');
      stick(c, -0.5, -27, -0.5, -43, 1.6, '#9a6a3c'); face(c, [[0, -43.5], [12, -40], [0, -36.5]], team, 1);
    }
    wHouse(c, -19, 11, 15, 11, '#e08a3c');
    wHouse(c, 3, 13, 15, 11, '#c8523a');
  }

  /* ================= 3. Pen and watercolour: one brown line for everything, colour washed in under it ================= */
  let iSeed = 1;
  const jit = (pts, r, a) => pts.map(p => [p[0] + (r() - 0.5) * a, p[1] + (r() - 0.5) * a]);
  function trace(c, pts, closed, soft) {
    c.beginPath();
    if (!soft) { pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); if (closed) c.closePath(); return; }
    const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (closed) { const m = mid(pts[n - 1], pts[0]); c.moveTo(m[0], m[1]); for (let i = 0; i < n; i++) { const q = mid(pts[i], pts[(i + 1) % n]); c.quadraticCurveTo(pts[i][0], pts[i][1], q[0], q[1]); } c.closePath(); }
    else { c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < n - 1; i++) { const q = mid(pts[i], pts[i + 1]); c.quadraticCurveTo(pts[i][0], pts[i][1], q[0], q[1]); } c.lineTo(pts[n - 1][0], pts[n - 1][1]); }
  }
  // The wash sits a little off its line and is lighter where the brush first touched
  function shape(c, pts, fill, o = {}) {
    const r = seeded(iSeed++ * 104729), w = o.w || 1.15, a = o.j == null ? 0.6 : o.j;
    if (fill) {
      c.save(); c.translate(0.5, 0.45); trace(c, pts, true, o.soft); c.fillStyle = fill; c.fill(); c.clip();
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(255,252,240,.42)'); g.addColorStop(0.5, 'rgba(255,252,240,0)'); g.addColorStop(1, 'rgba(60,36,20,.22)'); c.fillStyle = g; c.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
      c.restore();
    }
    c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = INKC;
    c.lineWidth = w; trace(c, jit(pts, r, a), true, o.soft); c.stroke();
    c.globalAlpha = 0.45; c.lineWidth = w * 0.55; trace(c, jit(pts, r, a * 1.6), true, o.soft); c.stroke(); c.globalAlpha = 1;
  }
  function pen(c, pts, w = 1.15, soft) {
    const r = seeded(iSeed++ * 104729); c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = INKC; c.lineWidth = w; trace(c, jit(pts, r, 0.5), false, soft); c.stroke();
  }
  // A limb or a shaft: colour inside, the pen line on both sides
  function bar(c, pts, w, col) {
    const r = seeded(iSeed++ * 104729), p = jit(pts, r, 0.4); c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = INKC; c.lineWidth = w + 1.5; trace(c, p, false); c.stroke(); c.strokeStyle = col; c.lineWidth = w; trace(c, p, false); c.stroke();
  }
  const circle = (x, y, rx, ry = rx, n = 10) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * rx * 1.06, y + Math.sin(i / n * TAU) * ry * 1.06]);
  function hatch(c, x, y, n, len = 4, gap = 1.7) {
    c.strokeStyle = 'rgba(43,29,20,.55)'; c.lineWidth = 0.6; c.lineCap = 'round';
    for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(x + i * gap, y); c.lineTo(x + i * gap - len * 0.5, y + len); c.stroke(); }
  }
  function iBase(c, r, team) {
    shape(c, circle(0, 1.2, r, r * 0.42, 14), team, { soft: 1, w: 1.25 });
    hatch(c, r * 0.25, 2.2, 5, 3.4, 2);
  }
  function iWeapon(c, k, hx, hy, team) {
    if (k === 'spear') { bar(c, [[hx, 1], [hx, -57]], 1.2, '#a67844'); shape(c, [[hx, -66.5], [hx - 2.6, -57], [hx + 2.6, -57]], '#d5dbe0'); }
    else if (k === 'staff') bar(c, [[hx + 0.5, 1], [hx - 0.6, -50]], 1.4, '#a67844');
    else if (k === 'club') shape(c, [[hx - 1.6, hy + 3.5], [hx + 0.4, hy + 3.2], [hx + 9.4, hy - 15.5], [hx + 8, hy - 19.5], [hx + 4, hy - 18.5]], '#9a6a3c', { soft: 0 });
    else if (k === 'sword') { shape(c, [[hx - 0.9, hy + 0.5], [hx + 1.1, hy + 0.8], [hx + 6.8, hy - 17.5], [hx + 5.6, hy - 20.5]], '#e3e8ec'); bar(c, [[hx - 2.6, hy - 1.8], [hx + 3, hy - 0.2]], 0.9, '#d9a93c'); }
    else if (k === 'bow') { c.lineCap = 'round'; c.strokeStyle = INKC; c.lineWidth = 2.9; c.beginPath(); c.moveTo(hx - 1.5, hy - 13); c.quadraticCurveTo(hx + 9, hy, hx - 1.5, hy + 13); c.stroke(); c.strokeStyle = '#a67844'; c.lineWidth = 1.3; c.stroke(); pen(c, [[hx - 1.5, hy - 13], [hx - 1.7, hy + 13]], 0.55); }
    else if (k === 'pick') { bar(c, [[hx - 1, hy + 5], [hx + 4.5, hy - 16]], 1.3, '#a67844'); c.lineCap = 'round'; c.strokeStyle = INKC; c.lineWidth = 3.1; c.beginPath(); c.moveTo(hx - 3.5, hy - 16); c.quadraticCurveTo(hx + 5, hy - 22.5, hx + 12, hy - 12.5); c.stroke(); c.strokeStyle = '#b8c1c9'; c.lineWidth = 1.5; c.stroke(); }
  }
  function iHat(c, k, x, y, r, team) {
    const arcPts = (grow, a0, a1, n = 7) => Array.from({ length: n }, (_, i) => { const a = a0 + (a1 - a0) * i / (n - 1); return [x + Math.cos(a) * (r + grow), y + Math.sin(a) * (r + grow)]; });
    if (k === 'band') { shape(c, [[x - r * 0.5, y - r * 0.7], [x - r * 1.6, y - r * 1.6], [x - r * 0.9, y - r * 2.7], [x - r * 0.15, y - r * 1.6]], '#f3ecd8', { soft: 1 }); c.strokeStyle = INKC; c.lineWidth = 2.9; c.lineCap = 'butt'; c.beginPath(); c.arc(x, y, r + 0.2, PI * 1.1, PI * 1.92); c.stroke(); c.strokeStyle = team; c.lineWidth = 1.6; c.stroke(); }
    else if (k === 'crest') { shape(c, [[x - r - 1.8, y - 0.5], [x - r - 0.6, y - r - 5], [x + 1, y - r - 6.6], [x + r + 2.4, y - r - 4.4], [x + r + 1.2, y - r + 1.4], [x, y - r - 1.6], [x - r + 0.8, y + 0.6]], team, { soft: 1 }); shape(c, arcPts(0.7, PI * 0.98, PI * 2.02), '#d5dbe0'); }
    else if (k === 'helm') { shape(c, [[x - 1.2, y - r], [x - 3.6, y - r - 5.4], [x + 1.6, y - r - 6.8], [x + 1.4, y - r]], team, { soft: 1 }); shape(c, arcPts(0.7, PI * 0.98, PI * 2.02), '#d5dbe0'); }
    else if (k === 'hood') shape(c, [...arcPts(1.3, PI * 0.72, PI * 1.9), [x + r * 0.45, y - r * 0.75], [x - r * 0.25, y - r * 0.1], [x - r * 0.3, y + r * 1.1]], '#5d8f4c');
    else if (k === 'wide' || k === 'straw') {
      const col = k === 'straw' ? '#ecd183' : '#b3874c', w = k === 'straw' ? 2.1 : 1.8;
      shape(c, circle(x, y - r * 0.5, r * w, r * 0.46, 12), col, { soft: 1 });
      if (k === 'straw') shape(c, [[x - r * 0.95, y - r * 0.6], [x, y - r * 2.1], [x + r * 0.95, y - r * 0.6]], col);
      else { shape(c, arcPts(-0.9, PI * 1.0, PI * 2.0).map(p => [p[0], p[1] - r * 0.55]), col); c.strokeStyle = team; c.lineWidth = 1.3; c.beginPath(); c.moveTo(x - r * 0.8, y - r * 0.72); c.lineTo(x + r * 0.8, y - r * 0.72); c.stroke(); }
    }
  }
  function iMan(c, d, team) {
    const tn = d.tunic, legs = d.legs || (d.bare ? SKIN : '#8a6a48'), hy = -44, r = 5;
    const arm = (pts, col) => { bar(c, pts, 2.7, col); const e = pts[pts.length - 1]; shape(c, circle(e[0], e[1], 1.7, 1.7, 7), '#e6b78d', { soft: 1, w: 0.9, j: 0.3 }); };
    if (d.cape) shape(c, [[-3.5, -38], [-11.5, -29], [-12.5, -12], [-6, -15], [-2, -19]], team);
    if (d.pack) { shape(c, [[-12, -37.5], [-4.5, -37.5], [-4.5, -25], [-12, -25]], '#d1ae72'); shape(c, circle(-8.2, -40.2, 4.6, 2.2, 8), '#f3ecd8', { soft: 1 }); }
    if (d.quiver) { shape(c, [[-6.5, -26], [-3.5, -26.6], [-6.6, -42.5], [-9.4, -41.6]], '#8a5e36'); pen(c, [[-8.6, -42], [-9.8, -47]], 0.8); pen(c, [[-7.2, -42.2], [-7, -47.6]], 0.8); c.strokeStyle = team; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-9.8, -47); c.lineTo(-9.4, -45.4); c.moveTo(-7, -47.6); c.lineTo(-7, -46); c.stroke(); }
    if (d.shield) { iWeapon(c, d.weapon, 9.5, -27, team); arm([[3.4, -36], [7, -31], [9.5, -27]], shade(tn, -0.2)); } else arm([[2.6, -36], [-1.2, -30], [-4.8, -25]], shade(tn, -0.2));
    shape(c, [[-4.6, -20], [-0.4, -20], [-1.4, -3.4], [-4.8, -3.4]], shade(legs, -0.16)); shape(c, [[-5.4, -3.6], [-0.8, -3.6], [1.4, 0], [-5.4, 0]], '#5a3d28');
    shape(c, [[-0.2, -20], [4.2, -20], [5.2, -3.4], [1.6, -3.4]], legs); shape(c, [[1.2, -3.6], [5.8, -3.6], [8.2, 0], [1.2, 0]], '#5a3d28');
    shape(c, d.bare ? [[-5.4, -38], [5.4, -38], [6.8, -19], [4.4, -15.5], [2.2, -18.5], [0, -15], [-2.2, -18.5], [-4.4, -15.5], [-6.8, -19]] : [[-5.4, -38], [5.4, -38], [7.2, -15.8], [-7.2, -15.8]], tn);
    if (d.armor) for (let i = 0; i < 3; i++) pen(c, [[-5.2, -35 + i * 3.2], [0, -33.8 + i * 3.2], [5.4, -35 + i * 3.2]], 0.8, 1);
    shape(c, [[-6.2, -26], [6.3, -26], [6.6, -22.6], [-6.5, -22.6]], team, { w: 0.9 });
    hatch(c, 3.2, -21, 3, 3.6, 1.5);
    shape(c, circle(0.7, hy, r, r, 11), '#e6b78d', { soft: 1 });
    c.fillStyle = '#4a3324'; c.beginPath(); c.arc(0.3, hy - 0.3, r + 0.1, PI * 0.82, PI * 1.66); c.quadraticCurveTo(-0.6, hy - 2, -2.6, hy + 2.8); c.closePath(); c.fill();
    dot(c, 3.4, hy + 0.1, 0.66, INKC); pen(c, [[5.5, hy + 0.6], [6.5, hy + 1.8], [5.4, hy + 2.2]], 0.7);
    iHat(c, d.hat, 0.7, hy, r, team);
    if (d.shield) {
      const big = d.shield === 2, rx = big ? 6.9 : 5.5, ry = big ? 8.2 : 6.4, sx = 3.8, sy = big ? -26 : -27;
      arm([[-2.6, -36], [0.6, -31], [3, -28]], tn);
      shape(c, circle(sx, sy, rx, ry, 14), team, { soft: 1, w: 1.3 });
      c.strokeStyle = 'rgba(43,29,20,.6)'; c.lineWidth = 0.7; c.beginPath(); c.ellipse(sx, sy, rx - 2.2, ry - 2.5, 0, 0, TAU); c.stroke();
      shape(c, circle(sx, sy, 1.6, 1.6, 7), '#d5dbe0', { soft: 1, w: 0.8, j: 0.3 });
    } else { iWeapon(c, d.weapon, 8.8, -27.5, team); arm([[-2.4, -36], [3.6, -31], [8.8, -27.5]], tn); }
  }
  function iHorse(c, team) {
    const hc = '#9a6a42', hd = shade(hc, -0.26);
    const leg = (x, bend, col) => { shape(c, [[x - 2, -16], [x + 2.2, -16], [x + 1.5 + bend, -2.6], [x - 1.2 + bend, -2.6]], col); shape(c, [[x - 1.6 + bend, -2.8], [x + 1.9 + bend, -2.8], [x + 2.4 + bend, 0], [x - 1.8 + bend, 0]], '#3a2a20', { w: 0.9 }); };
    leg(-12, 1.2, hd); leg(9, -1, hd);
    shape(c, [[-16.5, -25], [-22, -22], [-23, -10], [-20, -9], [-18.5, -19]], hd, { soft: 1 });
    shape(c, [[-17.5, -25], [-8, -29.5], [5, -28], [14.5, -26], [16.5, -20], [13, -14], [0, -11.5], [-12, -13], [-18.5, -17]], hc, { soft: 1, w: 1.3 });
    shape(c, [[7.5, -26], [11.5, -35], [15, -43], [17.6, -46], [19.8, -43], [25.6, -39.6], [27.6, -34.6], [25.4, -31.6], [21, -33.8], [18.8, -32.6], [17.4, -26], [15.4, -20]], hc, { w: 1.3 });
    shape(c, [[16.6, -45], [18, -49.4], [19.8, -44.4]], hd, { w: 0.9 });
    for (let i = 0; i < 6; i++) pen(c, [[9.5 + i * 1.15, -29.5 - i * 2.6], [7.2 + i * 1.15, -29 - i * 2.6]], 0.9);
    dot(c, 22.4, -39.4, 0.75, INKC);
    leg(-9, -1.2, hc); leg(12.5, 1.2, hc);
    hatch(c, -2, -14.5, 5, 3, 1.8);
    shape(c, [[-7.5, -29.6], [4.6, -29.6], [4.6, -21], [-7.5, -21]], team);
    bar(c, [[0.5, -27.5], [3, -17.2]], 2.6, '#8a6a48'); shape(c, [[1.6, -17.4], [5.4, -17.4], [7, -14.8], [1.6, -14.8]], '#5a3d28', { w: 0.9 });
    bar(c, [[6.5, -15], [7.6, -62]], 1.1, '#a67844'); shape(c, [[7.6, -71.5], [5.4, -62], [9.8, -62]], '#d5dbe0');
    shape(c, [[7.8, -61.5], [13, -62.5], [18, -58.5], [12.5, -57], [7.8, -54.4]], team, { w: 1 });
    shape(c, [[-4.6, -44], [4.8, -44], [5.4, -27.6], [-5.2, -27.6]], '#f3ecd8');
    shape(c, circle(-3.4, -36.4, 4.3, 5, 10), team, { soft: 1 });
    shape(c, circle(0.8, -49.2, 4.3, 4.3, 10), '#e6b78d', { soft: 1 });
    dot(c, 3.1, -49, 0.62, INKC);
    iHat(c, 'helm', 0.8, -49.2, 4.3, team);
    bar(c, [[2, -42], [5, -37.5], [7, -34]], 2.4, '#f3ecd8'); shape(c, circle(7, -34, 1.6, 1.6, 7), '#e6b78d', { soft: 1, w: 0.9, j: 0.3 });
  }
  function iWagon(c, team) {
    c.save(); c.translate(-4, 0);
    const wheel = (x, y, r) => { shape(c, circle(x, y, r, r, 12), '#b98a52', { soft: 1, w: 1.3 }); for (let i = 0; i < 4; i++) { const a = i * PI / 4 + 0.3; pen(c, [[x - Math.cos(a) * r * 0.95, y - Math.sin(a) * r * 0.95], [x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95]], 0.7); } shape(c, circle(x, y, 1.5, 1.5, 6), '#7a5230', { soft: 1, w: 0.8, j: 0.2 }); };
    const oleg = (x, col) => shape(c, [[x - 1.8, -9], [x + 1.8, -9], [x + 1.6, 0], [x - 1.6, 0]], col, { w: 0.95 });
    oleg(13, shade(OX, -0.26)); oleg(25, shade(OX, -0.26));
    bar(c, [[4, -11.5], [13, -12.5]], 1, '#a67844');
    shape(c, circle(19.5, -13, 10.5, 6, 12), '#a06c42', { soft: 1, w: 1.3 });
    shape(c, [[27, -19.5], [34, -20], [36, -15.5], [34.5, -12], [27.5, -12]], '#a06c42', { soft: 1 });
    pen(c, [[29, -19.5], [28.2, -23], [31.4, -24.6]], 1.1, 1); dot(c, 32.8, -16.6, 0.65, INKC);
    oleg(16, '#a06c42'); oleg(27.5, '#a06c42');
    shape(c, [[-22.5, -17.5], [4.5, -17.5], [3.5, -9], [-21.5, -9]], '#a67844');
    pen(c, [[-21, -13.2], [3.6, -13.2]], 0.6);
    const cover = [[-22.5, -17.5], [-23, -30], [-18, -37.5], [-9, -39], [0, -37.5], [5, -30], [4.5, -17.5]];
    shape(c, cover, '#f6efdc', { w: 1.3 });
    c.save(); trace(c, cover, true); c.clip(); c.fillStyle = team; c.globalAlpha = 0.9; c.fillRect(-13.2, -41, 5.8, 25); c.globalAlpha = 1; c.restore();
    pen(c, [[-13.4, -17.5], [-13.6, -38.2]], 0.7); pen(c, [[-7.4, -17.5], [-7.2, -38.6]], 0.7);
    hatch(c, -1, -30, 3, 5, 1.7);
    wheel(-16, -6.5, 6.2); wheel(-2.5, -6.5, 6.2);
    c.restore();
  }
  // A cottage: plaster and timbers under thatch or tile
  function iHouse(c, x, y, w, h, roof) {
    const d = w * 0.5, rh = w * 0.62;
    shape(c, [[x + w, y], [x + w + d, y - d * 0.5], [x + w + d, y - h - d * 0.5], [x + w, y - h]], '#cdbd98');
    shape(c, [[x, y], [x + w, y], [x + w, y - h], [x, y - h]], '#f4ead0');
    pen(c, [[x + 0.6, y - h * 0.55], [x + w * 0.34, y - h * 0.55]], 0.7); pen(c, [[x + w * 0.66, y - h * 0.55], [x + w - 0.6, y - h * 0.55]], 0.7); pen(c, [[x + w * 0.1, y - 0.6], [x + w * 0.3, y - h * 0.55]], 0.6);
    shape(c, [[x + w / 2, y - h - rh], [x + w / 2 + d, y - h - rh - d * 0.5], [x + w + d + 1.4, y - h - d * 0.5 + 0.6], [x + w + 1.6, y - h + 0.8]], shade(roof, -0.2));
    shape(c, [[x - 1.8, y - h + 0.9], [x + w / 2, y - h - rh], [x + w + 1.8, y - h + 0.9]], roof);
    for (let i = 0; i < 3; i++) pen(c, [[x + w * (0.72 + i * 0.16) + i, y - h - rh * (0.62 - i * 0.2) - i * 1.2], [x + w * (0.86 + i * 0.16) + i, y - h - rh * (0.3 - i * 0.2) - i * 1.2]], 0.55);
    shape(c, [[x + w * 0.37, y], [x + w * 0.37, y - h * 0.58], [x + w * 0.63, y - h * 0.58], [x + w * 0.63, y]], '#6b4a30', { w: 0.9 });
  }
  function iTown(c, band, team, capital) {
    if (band >= 2) { iHouse(c, -29, -8, 15, 12, '#c9a25a'); iHouse(c, 8, -9, 15, 13, '#bd5e3e'); }
    if (band >= 3) {
      shape(c, [[7, -17], [12, -19.5], [12, -40.5], [7, -38]], '#b9ad92'); shape(c, [[-7, -17], [7, -17], [7, -38], [-7, -38]], '#ddd2b6');
      pen(c, [[-5, -30], [-1, -30]], 0.6); pen(c, [[1, -25], [5, -25]], 0.6); pen(c, [[-4, -21], [0, -21]], 0.6);
      shape(c, [[-9.4, -37.4], [0, -53.5], [3.4, -52.4], [14.2, -40.2], [9, -37.4]], '#4c958d');
      pen(c, [[0, -53.5], [9, -37.4]], 0.8);
      iHouse(c, 16, -2, 14, 10, '#c9a25a'); iHouse(c, -39, 1, 14, 10, '#bd5e3e');
    }
    if (capital) {
      shape(c, [[9, -6], [18, -10.5], [18, -30.5], [9, -26]], '#cdbd98'); shape(c, [[-11, -6], [9, -6], [9, -26], [-11, -26]], '#f6eed8');
      pen(c, [[-10.4, -17], [-5, -17]], 0.7); pen(c, [[3.4, -17], [8.4, -17]], 0.7);
      shape(c, [[-1, -39], [8, -43.5], [21, -31.5], [12, -26]], shade(team, -0.22)); shape(c, [[-14, -25.4], [-1, -39], [12.4, -25.4]], team, { w: 1.3 });
      shape(c, [[-4, -6], [-4, -13], [-0.8, -16], [2.4, -13], [2.4, -6]], '#6b4a30', { w: 0.9 });
      bar(c, [[-1, -38], [-1, -60.5]], 1, '#a67844');
      shape(c, [[-0.4, -60], [8, -62], [17, -58.6], [17, -48.6], [8, -51], [-0.4, -48.4]], team, { soft: 0 });
      pen(c, [[0, -54.2], [8, -56.4], [17, -53.4]], 0.8, 1);
    } else {
      iHouse(c, -9, -4, 17, 14, '#bd5e3e');
      bar(c, [[-0.5, -27], [-0.5, -43.5]], 0.9, '#a67844'); shape(c, [[0, -43.4], [6, -43.2], [12, -39.6], [6, -38.4], [0, -36]], team, { w: 1 });
    }
    iHouse(c, -19, 11, 15, 11, '#c9a25a');
    iHouse(c, 3, 13, 15, 11, '#bd5e3e');
    hatch(c, 22, 14, 6, 3.4, 2.2);
  }

  const SETS = {
    gouache: { name: 'Гуашь', base: gBase, man: gMan, horse: gHorse, wagon: gWagon, town: gTown, size: [1.18, 1.1, 1.12], start() { gSeed = 1; } },
    wood: { name: 'Деревянные фигурки', base: wBase, man: wMan, horse: wHorse, wagon: wWagon, town: wTown, size: [1.08, 1.08, 1.1], start() {} },
    ink: { name: 'Перо и акварель', base: iBase, man: iMan, horse: iHorse, wagon: iWagon, town: iTown, size: [1.18, 1.1, 1.12], start() { iSeed = 1; } }
  };
  const BASE = { horsemen: 25, settlers: 31 };
  function unit(c, S, art, team) {
    if (!KIT[art] && art !== 'horsemen' && art !== 'settlers') return false;
    // Slim figures are drawn a little larger than stocky ones, so that all three sets read at the same distance
    const k = S.size[KIT[art] ? 0 : art === 'horsemen' ? 1 : 2];
    S.start(); S.base(c, (BASE[art] || 14.5) * Math.min(k, 1.12), team);
    c.save(); c.scale(k, k);
    if (KIT[art]) S.man(c, KIT[art], team); else if (art === 'horsemen') S.horse(c, team); else S.wagon(c, team);
    c.restore();
    return true;
  }
  // A soft dark breath around a painted figure, in place of a line
  function halo(img, b) {
    const t = document.createElement('canvas'); t.width = img.width; t.height = img.height; const tx = t.getContext('2d'); tx.drawImage(img, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = '#16110b'; tx.fillRect(0, 0, t.width, t.height);
    const out = document.createElement('canvas'); out.width = img.width; out.height = img.height; const x = out.getContext('2d');
    x.filter = `blur(${1.3 * b}px)`; x.globalAlpha = 0.6; x.drawImage(t, 0.4 * b, 0.8 * b); x.filter = 'none'; x.globalAlpha = 1; x.drawImage(img, 0, 0);
    const ix = img.getContext('2d'); ix.save(); ix.setTransform(1, 0, 0, 1, 0, 0); ix.globalCompositeOperation = 'copy'; ix.drawImage(out, 0, 0); ix.restore();
  }
  function use(name) {
    if (name === 'now') { paintUnit = O.paintUnit; paintCity = O.paintCity; sprite = O.sprite; sprites.clear(); invalidate(); return 'Сейчас'; }
    const S = SETS[name]; if (!S) throw new Error('no such set: ' + name);
    paintUnit = function (c, rule, frame, pose, muted, fort, owner, bare) {
      const p = palette(muted, owner);
      if (!unit(c, S, artOf(rule), p.team)) return O.paintUnit(c, rule, frame, pose, muted, fort, owner, bare);
      if (muted) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(40,52,60,.42)'; c.fillRect(-62, -82, 124, 114); c.globalCompositeOperation = 'source-over'; }
    };
    paintCity = function (c, band, walls, capital, owner) { S.start(); S.town(c, band, playerColor(owner) || nation()[3], capital); };
    sprite = function (key, s, paint) { const img = O.sprite(key, s, paint); if (!img._treated) { img._treated = true; if (name === 'gouache') halo(img, img.width / SPRITE_W); } return img; };
    sprites.clear(); invalidate();
    return S.name;
  }
  // Every figure of one set, large, on the three grounds they have to stand on
  function sheet(name, team = '#2F9E44', k = 2.6) {
    let g = document.getElementById('rdsheet'); if (g) g.remove(); if (!name) return;
    const S = SETS[name], Wd = innerWidth, Hd = innerHeight, d = 2;
    g = document.createElement('canvas'); g.id = 'rdsheet'; g.width = Wd * d; g.height = Hd * d; g.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9999';
    document.body.appendChild(g);
    const x = g.getContext('2d'); x.scale(d, d);
    ['#6fa648', '#3f7a3a', '#d9c98a'].forEach((col, i) => { x.fillStyle = col; x.fillRect(Wd * i / 3, 0, Wd / 3 + 1, Hd); });
    const list = ['warriors', 'phalanx', 'archers', 'legion', 'explorer', 'workers', 'horsemen', 'settlers', 'town1', 'town3'], cols = 2, cw = Wd / cols, rh = Hd / 5;
    list.forEach((art, i) => {
      x.save(); x.translate((i % cols + 0.5) * cw, (Math.floor(i / cols) + 0.78) * rh); const kk = art.startsWith('town') ? k * 0.8 : k; x.scale(kk, kk);
      S.start();
      if (art === 'town1') S.town(x, 1, team, false); else if (art === 'town3') S.town(x, 3, team, true); else unit(x, S, art, team);
      x.restore();
    });
    return S.name;
  }
  // The trial game laid out for the pictures: two towns and one of every figure around them
  function scene() {
    ui.screen = 'game'; ui.from = []; ui.sel = null;
    for (let i = 0; i < G.seen.length; i++) G.seen[i] = 2;
    G.units.length = 0; G.cities.length = 0; G.nation = 0;
    const U = (type, x, y) => G.units.push({ id: G.nextId++, type, x, y, moves: 1, status: '', path: null });
    makeCity({ x: 10, y: 14 }, 'Ниани'); G.cities[0].size = 6; makeCity({ x: 5, y: 11 }, 'Гао'); G.cities[1].buildings = [];
    U('horsemen', 7, 11); U('phalanx', 9, 10); U('archers', 9, 12); U('settlers', 10, 12); U('warriors', 12, 10); U('legion', 12, 12);
    U('horsemen', 12, 13); U('explorer', 14, 14); U('workers', 14, 13); U('warriors', 13, 15);
    fx.length = 0; document.querySelector('#hud').style.visibility = 'hidden'; AT.reset(); cam.z = 1; centerOn(9.5, 12, false); render(); invalidate();
  }
  // A piece of the map as a picture, sent to a helper on this computer that writes it to a file
  async function shot(name, box, to) {
    for (let i = 0; i < 40 && AT.stats().waiting; i++) await new Promise(r => setTimeout(r, 150));
    for (let i = 0; i < 2; i++) { invalidate(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }
    const k = canvas.width / W, c = document.createElement('canvas'); c.width = box[2] * k; c.height = box[3] * k;
    c.getContext('2d').drawImage(canvas, box[0] * k, box[1] * k, box[2] * k, box[3] * k, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
    const res = await fetch(to + name, { method: 'POST', body: blob });
    return name + ' ' + blob.size + ' ' + res.status;
  }
  // One set as a wide picture, five figures to a row, for a close look at the drawing itself
  async function plate(name, to) {
    const S = SETS[name], cw = 150, ch = 205, cols = 5, d = 2, k = 2.1, team = '#2F9E44';
    const g = document.createElement('canvas'); g.width = cw * cols * d; g.height = ch * 2 * d; const x = g.getContext('2d'); x.scale(d, d);
    const bg = x.createLinearGradient(0, 0, cw * cols, ch * 2); bg.addColorStop(0, '#86b452'); bg.addColorStop(0.55, '#5f9a44'); bg.addColorStop(1, '#cfc283'); x.fillStyle = bg; x.fillRect(0, 0, cw * cols, ch * 2);
    ['warriors', 'phalanx', 'archers', 'legion', 'horsemen', 'explorer', 'workers', 'settlers', 'town1', 'town3'].forEach((art, i) => {
      const town = art.startsWith('town'), kk = town ? k * 0.82 : k;
      x.save(); x.translate((i % cols + 0.5) * cw, Math.floor(i / cols) * ch + ch * (town ? 0.7 : 0.84)); x.scale(kk, kk);
      if (S) { S.start(); if (town) S.town(x, art === 'town3' ? 3 : 1, team, art === 'town3'); else unit(x, S, art, team); }
      else if (town) O.paintCity(x, art === 'town3' ? 3 : 1, false, art === 'town3', undefined); else O.paintUnit(x, art, -1, '', false, false, undefined);
      x.restore();
    });
    const blob = await new Promise(r => g.toBlob(r, 'image/jpeg', 0.9));
    const res = await fetch(to + name + '-sheet.jpg', { method: 'POST', body: blob });
    return name + '-sheet.jpg ' + blob.size + ' ' + res.status;
  }
  window.RD = { use, sheet, scene, shot, plate, sets: Object.keys(SETS), names: Object.fromEntries(Object.entries(SETS).map(([k, v]) => [k, v.name])) };
  return window.RD.sets.join(', ');
})()
