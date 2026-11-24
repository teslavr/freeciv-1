// Trial looks for the figures and towns, drawn by the game's own code on the game's own map.
// Run in the page after a game has started:
//   eval(await fetch('/sketches/figure-styles.js').then(r => r.text()))
//   FIG.use('contour')      // or 'now', 'paint', 'mini', 'token'
// Nothing here is part of the game: it swaps a few drawing functions of the open page.
(() => {
  const O = window.FIG_ORIG || (window.FIG_ORIG = { sprite, man, rider, paintBase });
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const put = (img, src) => { const x = img.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'copy'; x.drawImage(src, 0, 0); x.restore(); };
  function tint(img, col) {
    const c = mk(img.width, img.height), x = c.getContext('2d');
    x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
    return c;
  }
  // One line of one colour around the whole shape
  function contour(img, r, col) {
    const sil = tint(img, col), out = mk(img.width, img.height), x = out.getContext('2d');
    for (const k of r > 3 ? [1, 0.5] : [1]) for (let i = 0; i < 24; i++) x.drawImage(sil, Math.cos(i * Math.PI / 12) * r * k, Math.sin(i * Math.PI / 12) * r * k);
    x.drawImage(img, 0, 0);
    put(img, out);
  }
  // Light or shade along the inner edge of the shape: d points from the lit edge into the shape
  function rim(img, d, blur, col, alpha) {
    const m = mk(img.width, img.height), mx = m.getContext('2d');
    mx.drawImage(img, 0, 0); mx.globalCompositeOperation = 'destination-out'; mx.drawImage(img, d[0], d[1]);
    const t = tint(m, col), x = img.getContext('2d');
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = alpha;
    if (blur) x.filter = `blur(${blur}px)`;
    x.drawImage(t, 0, 0); x.restore();
  }
  // Short strokes of a brush, the same for the same picture every time
  function brush(img, b, seedText) {
    let s = 7; for (const ch of seedText) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    const x = img.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.lineCap = 'round';
    for (let i = 0; i < 150; i++) {
      const px = rnd() * img.width, py = rnd() * img.height, len = (2 + rnd() * 5) * b, a = -0.6 + rnd() * 0.5;
      x.strokeStyle = rnd() < 0.5 ? `rgba(255,246,220,${0.05 + rnd() * 0.07})` : `rgba(30,20,12,${0.04 + rnd() * 0.06})`;
      x.lineWidth = (1.2 + rnd() * 2.6) * b; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke();
    }
    x.restore();
  }
  // A soft dark breath around the shape, where a brush would have left the ground darker
  function halo(img, b) {
    const out = mk(img.width, img.height), x = out.getContext('2d');
    x.filter = `blur(${1.5 * b}px)`; x.globalAlpha = 0.62; x.drawImage(tint(img, '#16110b'), 0.5 * b, 0.9 * b);
    x.filter = 'none'; x.globalAlpha = 1; x.drawImage(img, 0, 0);
    put(img, out);
  }
  const LOOKS = {
    now: { name: 'Сейчас' },
    contour: { name: 'Контур', treat(img, b) { contour(img, 1.5 * b, '#24180F'); } },
    paint: {
      name: 'Гуашь',
      treat(img, b, key) {
        brush(img, b, key);
        rim(img, [-2.4 * b, -2.4 * b], 1.3 * b, '#1c120a', 0.5);
        rim(img, [1.9 * b, 1.9 * b], 0.9 * b, '#fff4d6', 0.55);
        halo(img, b);
      },
      base(c, r, team) {
        const ry = r * 0.42, g = c.createRadialGradient(-r * 0.25, -ry * 0.2, r * 0.1, 0, 1, r);
        g.addColorStop(0, shade(team, 0.28)); g.addColorStop(0.7, team); g.addColorStop(1, shade(team, -0.34));
        c.fillStyle = g; c.beginPath(); c.ellipse(0, 1.4, r, ry, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(255,248,225,.55)'; c.lineWidth = 0.9; c.beginPath(); c.ellipse(0, 1.2, r - 1.6, ry - 1, 0, Math.PI * 0.95, Math.PI * 1.75); c.stroke();
      }
    },
    mini: {
      name: 'Миниатюра',
      // Stockier men with bigger heads, as on a game board
      man: src => src.replace('lw = 3, hipY = -10, shY = -19.5, legL = 10, r = 3.5', 'lw = 3.9, hipY = -8.4, shY = -17, legL = 8.4, r = 5.2'),
      rider: src => src.replace('lw = 3, r = 3.2', 'lw = 3.6, r = 4.6'),
      treat(img, b) {
        rim(img, [-2.8 * b, -2.8 * b], 0, '#000000', 0.2);
        rim(img, [1.5 * b, 1.5 * b], 0, '#ffffff', 0.3);
        contour(img, 2.1 * b, '#1E140C');
      },
      base(c, r, team) {
        const ry = r * 0.42, T = Math.PI * 2;
        c.fillStyle = shade(team, -0.45); c.beginPath(); c.ellipse(0, 6, r, ry, 0, 0, T); c.fill(); c.fillRect(-r, 1, r * 2, 5);
        c.fillStyle = team; c.beginPath(); c.ellipse(0, 1, r, ry, 0, 0, T); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.3; c.beginPath(); c.ellipse(0, 1, r - 2.2, ry - 1.3, 0, 0, T); c.stroke();
      }
    },
    token: {
      name: 'Жетон',
      treat(img, b) { contour(img, 1.5 * b, '#24180F'); },
      // The figure stands before a round plate of the owner's colour, so the ground behind it never matters
      base(c, r, team) {
        const pr = Math.max(20, Math.min(29, r * 0.92)), py = -pr - 2, T = Math.PI * 2;
        c.fillStyle = shade(team, -0.4); c.beginPath(); c.ellipse(0, 1.5, r * 0.62, r * 0.24, 0, 0, T); c.fill();
        const g = c.createLinearGradient(-pr, py - pr, pr, py + pr); g.addColorStop(0, shade(team, 0.22)); g.addColorStop(1, shade(team, -0.22));
        c.fillStyle = g; c.beginPath(); c.arc(0, py, pr, 0, T); c.fill();
        c.strokeStyle = 'rgba(255,250,232,.8)'; c.lineWidth = 1.4; c.beginPath(); c.arc(0, py, pr - 2.2, 0, T); c.stroke();
      }
    }
  };
  let look = 'now';
  function use(name) {
    const L = LOOKS[name]; if (!L) throw new Error('no such look: ' + name);
    look = name;
    // The men are redrawn from their own source with other proportions
    (0, eval)('man = ' + (L.man ? L.man(O.man.toString()) : O.man.toString()));
    (0, eval)('rider = ' + (L.rider ? L.rider(O.rider.toString()) : O.rider.toString()));
    paintBase = L.base || O.paintBase;
    sprite = function (key, s, paint) {
      const img = O.sprite(key, s, paint);
      if (!img._treated) { img._treated = true; if (L.treat) L.treat(img, img.width / SPRITE_W, key); }
      return img;
    };
    sprites.clear(); invalidate();
    return L.name;
  }
  // A piece of the map as a picture, sent to a helper on this computer that writes it to a file
  async function shot(name, box, to) {
    for (let i = 0; i < 40 && AT.stats().waiting; i++) await new Promise(r => setTimeout(r, 150));
    // Two real frames, however slowly a hidden page gets them: the first draws, the second proves it is on the canvas
    for (let i = 0; i < 2; i++) { invalidate(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }
    const k = canvas.width / W, c = mk(box[2] * k, box[3] * k);
    c.getContext('2d').drawImage(canvas, box[0] * k, box[1] * k, box[2] * k, box[3] * k, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
    const res = await fetch(to + name, { method: 'POST', body: blob });
    return name + ' ' + blob.size + ' ' + res.status;
  }
  window.FIG = { use, shot, looks: Object.keys(LOOKS), names: Object.fromEntries(Object.entries(LOOKS).map(([k, v]) => [k, v.name])) };
  return window.FIG.looks.join(', ');
})()
