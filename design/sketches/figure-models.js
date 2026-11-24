// Figures and towns as solid models, lit and seen from above at the angle of the map, the way the
// sprites of the old strategy games were made: a model is built from simple solids, a small renderer
// turns it into a picture once, and the picture is what stands on the map.
// Run in the page after a game has started:
//   eval(await fetch('/sketches/figure-models.js').then(r => r.text()))
//   await M3.ready()      // renders every model once, a second or two each; ready(teams, towns, true) also the strides
//   M3.use(true)          // false puts the game's own figures back
// Nothing here is part of the game: it swaps paintUnit and paintCity of the open page.
(() => {
  const O = window.M3_ORIG || (window.M3_ORIG = { paintUnit, paintCity, baseW: Object.assign({}, BASE_W) });
  const sqrt = Math.sqrt, abs = Math.abs, max = Math.max, min = Math.min;
  // The camera looks down at 30 degrees, which is what makes a tile of the map twice as wide as it is tall
  const E = Math.PI / 6, SE = Math.sin(E), CE = Math.cos(E);
  const LIGHT = (v => { const l = Math.hypot(...v); return v.map(a => a / l); })([-0.62, 0.7, 0.36]);
  const hexc = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

  /* ---------- Solids: each gives the distance from a point to its surface, and a ball that holds it ---------- */
  const sph = (cx, cy, cz, r) => Object.assign((x, y, z) => { const a = x - cx, b = y - cy, c = z - cz; return sqrt(a * a + b * b + c * c) - r; }, { b: [cx, cy, cz, r] });
  function cap(ax, ay, az, bx, by, bz, r) {
    const ex = bx - ax, ey = by - ay, ez = bz - az, il = 1 / (ex * ex + ey * ey + ez * ez);
    return Object.assign((x, y, z) => {
      const px = x - ax, py = y - ay, pz = z - az; let h = (px * ex + py * ey + pz * ez) * il; h = h < 0 ? 0 : h > 1 ? 1 : h;
      const qx = px - ex * h, qy = py - ey * h, qz = pz - ez * h; return sqrt(qx * qx + qy * qy + qz * qz) - r;
    }, { b: [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, sqrt(ex * ex + ey * ey + ez * ez) / 2 + r] });
  }
  // A limb that is thicker at one end
  function cone(ax, ay, az, bx, by, bz, r1, r2) {
    const ex = bx - ax, ey = by - ay, ez = bz - az, l2 = ex * ex + ey * ey + ez * ez, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
    return Object.assign((x, y, z) => {
      const px = x - ax, py = y - ay, pz = z - az, yy = px * ex + py * ey + pz * ez, zz = yy - l2;
      const qx = px * l2 - ex * yy, qy = py * l2 - ey * yy, qz = pz * l2 - ez * yy, x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
      const k = Math.sign(rr) * rr * rr * x2;
      if (Math.sign(zz) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
      if (Math.sign(yy) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
      return (sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
    }, { b: [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, sqrt(l2) / 2 + max(r1, r2)] });
  }
  const box = (cx, cy, cz, hx, hy, hz, rd = 0) => Object.assign((x, y, z) => {
    const qx = abs(x - cx) - hx + rd, qy = abs(y - cy) - hy + rd, qz = abs(z - cz) - hz + rd, mx = max(qx, 0), my = max(qy, 0), mz = max(qz, 0);
    return sqrt(mx * mx + my * my + mz * mz) + min(max(qx, qy, qz), 0) - rd;
  }, { b: [cx, cy, cz, sqrt(hx * hx + hy * hy + hz * hz)] });
  // A disc or a drum between two points
  function cyl(ax, ay, az, bx, by, bz, r) {
    const ex = bx - ax, ey = by - ay, ez = bz - az, baba = ex * ex + ey * ey + ez * ez;
    return Object.assign((x, y, z) => {
      const px = x - ax, py = y - ay, pz = z - az, paba = px * ex + py * ey + pz * ez;
      const qx = px * baba - ex * paba, qy = py * baba - ey * paba, qz = pz * baba - ez * paba;
      const X = sqrt(qx * qx + qy * qy + qz * qz) - r * baba, Y = abs(paba - baba * 0.5) - baba * 0.5, x2 = X * X, y2 = Y * Y * baba;
      const d = max(X, Y) < 0 ? -min(x2, y2) : (X > 0 ? x2 : 0) + (Y > 0 ? y2 : 0);
      return Math.sign(d) * sqrt(abs(d)) / baba;
    }, { b: [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, sqrt(baba / 4 + r * r)] });
  }
  // A roof: its ridge runs along z, its eaves stand at height y0
  function roof(cx, y0, cz, w, l, h) {
    const n = sqrt(h * h + w * w), nx = h / n, ny = w / n, c = w * h / n;
    return Object.assign((x, y, z) => max(abs(z - cz) - l, abs(x - cx) * nx + (y - y0) * ny - c, y0 - y), { b: [cx, y0 + h / 2, cz, sqrt(w * w + l * l + h * h / 4)] });
  }
  // Only the part of a solid on one side of a plane
  const cut = (f, nx, ny, nz, d) => Object.assign((x, y, z) => max(f(x, y, z), x * nx + y * ny + z * nz - d), { b: f.b });
  // A solid moved and turned about the upright
  function at(dx, dy, dz, a, f) {
    const c = Math.cos(a), s = Math.sin(a), b = f.b;
    return Object.assign((x, y, z) => { const X = x - dx, Z = z - dz; return f(X * c - Z * s, y - dy, X * s + Z * c); }, { b: [dx + b[0] * c + b[2] * s, dy + b[1], dz - b[0] * s + b[2] * c, b[3]] });
  }

  // Two shapes run into one another instead of meeting at a seam
  const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
  function blend(k, ...fs) {
    let cx = 0, cy = 0, cz = 0; fs.forEach(f => { cx += f.b[0]; cy += f.b[1]; cz += f.b[2]; }); cx /= fs.length; cy /= fs.length; cz /= fs.length;
    const r = max(...fs.map(f => Math.hypot(f.b[0] - cx, f.b[1] - cy, f.b[2] - cz) + f.b[3])), n = fs.length;
    return Object.assign((x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < n; i++) d = smin(d, fs[i](x, y, z), k); return d; }, { b: [cx, cy, cz, r] });
  }
  // Folds, ridges and courses: a shape pushed in and out a little by a rule
  const bump = (f, g) => Object.assign((x, y, z) => f(x, y, z) + g(x, y, z), { b: [f.b[0], f.b[1], f.b[2], f.b[3] + 0.5] });
  // One shape with another cut out of it
  const sub = (f, g) => Object.assign((x, y, z) => max(f(x, y, z), -g(x, y, z)), { b: f.b });
  // A ball squeezed along its axes
  const ell = (cx, cy, cz, rx, ry, rz) => { const m = min(rx, ry, rz); return Object.assign((x, y, z) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz; return (sqrt(a * a + b * b + c * c) - 1) * m; }, { b: [cx, cy, cz, max(rx, ry, rz)] }); };
  const hash3 = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
  // A soft unevenness, from 0 to 1, for fur, thatch, plaster and cloth
  function noise(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
    const m = (a, b, t) => a + (b - a) * t;
    return m(m(m(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), u), m(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), u), v), m(m(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), u), m(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), u), v), w);
  }

  /* ---------- The renderer ---------- */
  // R: pixels to one unit of the sprite. Returns a canvas 124 by 112 units with the origin where the game expects it.
  function render(model, team, R = 4) {
    const w = 124 * R, h = 112 * R, img = new ImageData(w, h), data = img.data, P = model.prims, n = P.length;
    const yc = Math.cos(model.yaw || 0), ys = Math.sin(model.yaw || 0), F = P.map(p => p.f), B = P.map(p => p.f.b);
    const T = hexc(team), cols = P.map(p => p.col === 'team' ? T : p.col === 'team-' ? dim(T, 0.62) : p.col === 'team+' ? T.map(v => v + (1 - v) * 0.45) : p.col);
    let hit = -1;
    const sc = model.scale || 1, inv = 1 / sc;
    const dist = (wx, wy, wz) => {
      const x = wx * inv, y = wy * inv, z = wz * inv, lx = x * yc - z * ys, lz = x * ys + z * yc; let d = 1e9;
      for (let i = 0; i < n; i++) { const b = B[i], ax = lx - b[0], ay = y - b[1], az = lz - b[2]; if (sqrt(ax * ax + ay * ay + az * az) - b[3] >= d) continue; const v = F[i](lx, y, lz); if (v < d) { d = v; hit = i; } }
      return d * sc;
    };
    const [lx, ly, lz] = LIGHT, br = model.r * sc, bcy = model.cy * sc, e = 0.06;
    const shadow = (x, y, z) => { let res = 1, t = 0.9; for (let i = 0; i < 26 && t < 70; i++) { const d = dist(x + lx * t, y + ly * t, z + lz * t); if (d < 0.03) return 0; const k = 7 * d / t; if (k < res) res = k; t += d < 0.7 ? 0.7 : d > 5 ? 5 : d; } return res; };
    const occl = (x, y, z, nx, ny, nz) => { let o = 0, s = 1; for (let i = 1; i <= 4; i++) { const hh = i * 1.3; o += (hh - dist(x + nx * hh, y + ny * hh, z + nz * hh)) * s; s *= 0.55; } return max(0, 1 - o * 0.22); };
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const s = (px + 0.5) / R - 62, up = 80 - (py + 0.5) / R, ox = s, oy = CE * up + SE * 150, oz = -SE * up + CE * 150, o4 = (py * w + px) * 4;
      // Where the ray passes the ball that holds the whole model
      const cyy = oy - bcy, bq = -(cyy * SE) - oz * CE, cq = ox * ox + cyy * cyy + oz * oz - br * br, disc = bq * bq - cq;
      let found = false, t = 0;
      if (disc > 0) {
        t = max(0, -bq - sqrt(disc)); const tEnd = -bq + sqrt(disc);
        for (let i = 0; i < 96 && t < tEnd; i++) { const d = dist(ox, oy - SE * t, oz - CE * t); if (d < 0.035) { found = true; break; } t += d * 0.85; }
      }
      if (found) {
        const x = ox, y = oy - SE * t, z = oz - CE * t, m = hit, prim = P[m];
        const d1 = dist(x + e, y - e, z - e), d2 = dist(x - e, y - e, z + e), d3 = dist(x - e, y + e, z - e), d4 = dist(x + e, y + e, z + e);
        let nx = d1 - d2 - d3 + d4, ny = -d1 - d2 + d3 + d4, nz = -d1 + d2 - d3 + d4; const nl = sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        const X = x * inv, Z = z * inv, mx = X * yc - Z * ys, my = y * inv, mz = X * ys + Z * yc; let c = cols[m]; if (prim.mat) { const mc = prim.mat(mx, my, mz, T); if (mc) c = mc; }
        if (!prim.spec) c = dim(c, 0.93 + noise(mx * 0.7, my * 0.7, mz * 0.7) * 0.14);
        const nd = nx * lx + ny * ly + nz * lz, lam = max(0, nd), sh = lam > 0 ? shadow(x + nx * 0.12, y + ny * 0.12, z + nz * 0.12) : 0, ao = occl(x, y, z, nx, ny, nz);
        const sky = 0.5 + 0.5 * ny, gnd = 0.5 - 0.5 * ny, dl = lam * sh * 0.86, wrap = max(0, nd * 0.5 + 0.5) * 0.12;
        // Warm sun, cool sky from above, a little green thrown back by the grass
        let r = c[0] * (dl * 1.08 + wrap + (sky * 0.34 + gnd * 0.18) * ao), g = c[1] * (dl * 1.0 + wrap + (sky * 0.37 + gnd * 0.22) * ao), b = c[2] * (dl * 0.84 + wrap + (sky * 0.44 + gnd * 0.14) * ao);
        if (prim.spec) { const hx = lx, hy = ly + SE, hz = lz + CE, hl = sqrt(hx * hx + hy * hy + hz * hz), sp = Math.pow(max(0, (nx * hx + ny * hy + nz * hz) / hl), 28) * sh * prim.spec; r += sp; g += sp; b += sp; }
        // The edge that faces away darkens a little, which draws the shape without drawing a line
        const edge = 1 - max(0, 1 - (ny * SE + nz * CE)) * 0.22;
        // Bright parts are pressed together and dark ones lifted, so that white cloth keeps its folds and shade keeps its colour
        const tone = v => 1.6 * v / (1 + 0.75 * v);
        data[o4] = min(255, tone(r * edge) * 255); data[o4 + 1] = min(255, tone(g * edge) * 255); data[o4 + 2] = min(255, tone(b * edge) * 255); data[o4 + 3] = 255;
      } else if (model.shade !== false) {
        // The ground under the ray: is the model between it and the sun
        const tg = oy / SE, gx = ox, gz = oz - CE * tg, rr = gx * gx + gz * gz, lim = (model.reach || model.r * 1.25) * sc;
        if (rr < lim * lim) {
          const sh = shadow(gx, 0.05, gz), near = max(0, 1 - dist(gx, 0.4, gz) / 4.5), fade = min(1, (lim - sqrt(rr)) / 6);
          const a = max((1 - sh) * 0.36, near * 0.3) * fade;
          if (a > 0.004) { data[o4] = 10; data[o4 + 1] = 22; data[o4 + 2] = 20; data[o4 + 3] = a * 255; }
        }
      }
    }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').putImageData(img, 0, 0);
    return cv;
  }

  /* ---------- Models ---------- */
  // Every model is built for one moment of its stride: ph is the phase of the step, or null when it stands
  const SKIN = hexc('#dba87e'), HAIR = hexc('#3d2a1e'), WOOD = hexc('#8a5c34'), DWOOD = hexc('#5f3f24'), STEEL = hexc('#c3ccd4'), BRONZE = hexc('#c9993f'), CREAM = hexc('#efe6d0'), BOOT = hexc('#3d2b20'), LEATHER = hexc('#6b4526'), TAN = hexc('#c9a66b'), STRAW = hexc('#e2c574'), DARK = hexc('#231913'), GOLD = hexc('#d9a93c'), STONE = hexc('#9a917f');
  const lite = (c, k) => c.map(v => v + (1 - v) * k);
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const frac = v => v - Math.floor(v);
  const hash2 = (a, b) => frac(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
  // Laid stone: courses of blocks with darker joints
  const stoneAt = (t, y, base = STONE) => { const row = Math.floor(y / 0.95), u = t / 1.7 + row * 0.5, col = Math.floor(u); return frac(y / 0.95) < 0.14 || frac(u) < 0.09 ? dim(base, 0.62) : dim(base, 0.84 + hash2(row, col) * 0.3); };
  const furAt = (x, y, z, base) => dim(base, 0.72 + noise(x * 1.5, y * 2.4, z * 1.5) * 0.6);
  const KIT = {
    warriors: { tunic: '#dba87e', skirt: '#6b4a32', fur: 1, legs: '#dba87e', feet: '#7a5a3c', hat: 'band', beard: 1, weapon: 'club', shield: 'hide', bareArms: 1, strap: 1 },
    phalanx: { tunic: '#efe6d0', legs: '#dba87e', feet: '#7a5a3c', greaves: 1, hat: 'corinth', weapon: 'spear', shield: 'hoplon', bareArms: 1, trim: 1 },
    archers: { tunic: '#7a5634', skirt: '#4d7a3e', legs: '#5b4630', feet: '#3d2b20', boots: 1, hat: 'hood', weapon: 'bow', quiver: 1, cloak: 1 },
    legion: { tunic: '#a8443a', legs: '#dba87e', feet: '#7a5a3c', hat: 'galea', weapon: 'sword', shield: 'scutum', armor: 1 },
    explorer: { tunic: '#7f8f5a', legs: '#5a4a35', feet: '#3d2b20', boots: 1, hat: 'wide', weapon: 'staff', pack: 1, scarf: 1 },
    workers: { tunic: '#b59a66', legs: '#6a5840', feet: '#3d2b20', hat: 'straw', weapon: 'pick', bareArms: 1 }
  };
  const RIDER = { tunic: '#efe6d0', legs: '#4f5a6e', feet: '#3d2b20', boots: 1, hat: 'helm', weapon: 'lance', shield: 'round' };
  function hat(add, k, y) {
    // y: the height of the middle of the head
    if (k === 'band') { add(cyl(0, y + 1.7, 0.2, 0, y + 3.2, 0.2, 5.15), 'team'); add(cone(0.8, y + 2.6, -4.4, 1.6, y + 11, -6.8, 1.35, 0.3), CREAM); add(cone(-1.4, y + 2.6, -4.4, -2.6, y + 9, -7.4, 1.1, 0.3), hexc('#c9443a')); }
    else if (k === 'helm') { add(cut(sph(0, y + 0.6, 0, 5.75), 0, -1, 0, -(y - 0.2)), STEEL, { spec: 0.5 }); add(cyl(0, y - 0.3, 0, 0, y + 0.7, 0, 5.95), dim(STEEL, 0.78), { spec: 0.3 }); add(cone(0, y + 6, 0, 0, y + 9.6, -1.4, 1.5, 0.6), 'team'); }
    else if (k === 'corinth') {
      // Bronze that covers the cheeks and the nose, under a crest of horsehair in the owner's colour
      add(cut(sph(0, y + 0.5, 0, 5.8), 0, -1, 0, -(y - 1.2)), BRONZE, { spec: 0.45 });
      add(box(-4.2, y - 2.3, 1.7, 0.7, 2.3, 2.2, 0.5), BRONZE, { spec: 0.4 }); add(box(4.2, y - 2.3, 1.7, 0.7, 2.3, 2.2, 0.5), BRONZE, { spec: 0.4 });
      add(box(0, y - 0.7, 5.2, 0.5, 2, 0.55, 0.3), BRONZE, { spec: 0.4 });
      add(bump(box(0, y + 7.6, -1.2, 0.85, 3, 6.6, 0.7), (x, yy, z) => 0.16 * Math.sin(z * 4.2)), 'team');
    } else if (k === 'galea') {
      add(cut(sph(0, y + 0.6, 0, 5.75), 0, -1, 0, -(y - 0.1)), STEEL, { spec: 0.55 });
      add(cyl(0, y - 0.2, 0.4, 0, y + 0.9, 0.4, 6.05), BRONZE, { spec: 0.4 });
      add(box(-4.3, y - 2, 1.4, 0.6, 2, 1.8, 0.4), STEEL, { spec: 0.4 }); add(box(4.3, y - 2, 1.4, 0.6, 2, 1.8, 0.4), STEEL, { spec: 0.4 });
      add(box(0, y - 1.6, -5, 4.2, 0.5, 1.7, 0.4), STEEL, { spec: 0.4 });
      add(bump(box(0, y + 7.4, -0.6, 0.8, 2.3, 5.2, 0.7), (x, yy, z) => 0.15 * Math.sin(z * 4.4)), 'team');
    } else if (k === 'hood') { const g = hexc('#4d7a3e'); add(cut(sph(0, y + 0.4, -0.5, 6), 0, 0, 1, 2.9), g); add(cone(0, y + 4.6, -3.4, 0, y + 6.4, -6.2, 2.2, 0.5), g); }
    else if (k === 'wide') { const c = hexc('#9a7140'); add(cyl(0, y + 3, 0.2, 0, y + 3.7, 0.2, 9.2), c); add(blend(0.8, cyl(0, y + 3.7, 0.2, 0, y + 6.4, 0.2, 4.6), sph(0, y + 6.2, 0.2, 4.2)), c); add(cyl(0, y + 3.7, 0.2, 0, y + 4.9, 0.2, 4.85), 'team'); }
    else if (k === 'straw') { add(cyl(0, y + 2.9, 0.2, 0, y + 3.5, 0.2, 10.4), STRAW, { mat: (x, yy, z) => frac(Math.atan2(x, z - 0.2) * 5.1) < 0.16 ? dim(STRAW, 0.82) : null }); add(cone(0, y + 3.5, 0.2, 0, y + 8.4, 0.2, 5, 1.3), STRAW, { mat: (x, yy) => frac(yy * 1.1) < 0.2 ? dim(STRAW, 0.82) : null }); }
  }
  // A man or a woman on foot, or the upper half of one in a saddle
  function figure(add0, d, o = {}) {
    const ph = o.ph, walk = ph != null && !o.seat, tn = hexc(d.tunic), lg = hexc(d.legs), feet = hexc(d.feet || '#3d2b20'), sleeve = d.bareArms ? SKIN : tn, hy = 44.4;
    const legs = [-1, 1].map(s => {
      if (o.seat) return { s, hx: s * 2.9, hyy: 23.6, kx: s * 6.3, ky: 19.4, kz: 5, ax: s * 6.9, ay: 11, az: 3.2, a2: -0.2 };
      const p = (ph || 0) + (s < 0 ? 0 : Math.PI), a = walk ? Math.sin(p) * 0.52 : s < 0 ? 0.1 : -0.1, bend = walk ? max(0, Math.cos(p)) * 0.8 : 0;
      const ky = 22.6 - Math.cos(a) * 10, kz = Math.sin(a) * 10, a2 = a - bend;
      return { s, hx: s * 2.7, hyy: 22.6, kx: s * 2.95, ky, kz, ax: s * 3.05, ay: ky - Math.cos(a2) * 9.4, az: kz + Math.sin(a2) * 9.4, a2 };
    });
    // The foot that bears the weight stays on the ground: the body rises and falls over it
    const dy = (o.oy || 0) + (walk ? 3.3 - min(legs[0].ay, legs[1].ay) : 0), dz = o.oz || 0;
    const add = (f, col, opt) => add0(dy || dz ? at(0, dy, dz, 0, f) : f, col, opt && opt.mat && (dy || dz) ? Object.assign({}, opt, { mat: (x, y, z, T) => opt.mat(x, y - dy, z - dz, T) }) : opt);
    legs.forEach(L => {
      add(blend(1, cone(L.hx, L.hyy, 0, L.kx, L.ky, L.kz, 2.95, 2.4), cone(L.kx, L.ky, L.kz, L.ax, L.ay, L.az, 2.3, 1.75)), lg);
      const mx = L.kx + (L.ax - L.kx) * 0.42, my = L.ky + (L.ay - L.ky) * 0.42, mz = L.kz + (L.az - L.kz) * 0.42;
      if (d.boots) add(cone(mx, my, mz, L.ax, L.ay, L.az, 2.65, 2.2), feet);
      if (d.greaves) add(cone(L.kx, L.ky - 0.6, L.kz + 0.5, L.ax, L.ay + 0.6, L.az + 0.5, 2.3, 1.75), BRONZE, { spec: 0.4 });
      add(cap(L.ax, L.ay - 1.3, L.az - 1.1, L.ax, L.ay - 1.5 + Math.sin(L.a2) * 2.2, L.az + 3.7, 2.05), feet);
    });
    // The trunk: a chest, a waist and two shoulders run together into one shape
    const body = blend(1.8, ell(0, 33.2, 0, 5.7, 5.3, 3.8), cone(0, 30, 0, 0, 24.6, 0, 4.7, 5), sph(-5.7, 36.7, 0, 2.55), sph(5.7, 36.7, 0, 2.55));
    add(body, tn, d.armor ? { mat: (x, y) => y > 27.2 && y < 37 ? (frac(y / 2.05) < 0.16 ? dim(STEEL, 0.6) : STEEL) : null, spec: 0.3 } : d.trim ? { mat: (x, y, z, T) => y < 27.6 ? T : abs(abs(x) - 2.9) < 0.75 && z > 0 && y > 30 ? lite(BRONZE, 0.1) : null } : null);
    if (d.armor) { add(cut(sph(-6.2, 36.9, 0, 3.3), 0, -1, 0, -35.6), STEEL, { spec: 0.4 }); add(cut(sph(6.2, 36.9, 0, 3.3), 0, -1, 0, -35.6), STEEL, { spec: 0.4 }); }
    const sk = hexc(d.skirt || d.tunic), folds = (x, y, z) => 0.2 * Math.sin(Math.atan2(x, z) * 9) * clamp01((26 - y) / 5);
    add(bump(cone(0, 25.6, 0, 0, 18.8, 0, 5.25, 6.7), folds), sk, d.fur ? { mat: (x, y, z) => furAt(x, y, z, sk) } : d.armor ? { mat: (x, y, z) => frac(Math.atan2(x, z) * 9 / (2 * Math.PI)) < 0.5 ? LEATHER : null } : null);
    add(cyl(0, 24.5, 0, 0, 26.3, 0, 5.85), LEATHER); add(sph(0, 25.4, 5.8, 0.9), GOLD, { spec: 0.4 });
    add(cyl(0, 26.3, 0, 0, 27.2, 0, 5.62), 'team'); add(box(-2.5, 21.9, 5.9, 1.3, 3.2, 0.4, 0.3), 'team');
    if (d.strap) add(cap(-4.6, 37.4, 1.4, 4.7, 26.6, 2.6, 1.35), hexc('#6b4a32'), { mat: (x, y, z) => furAt(x, y, z, hexc('#6b4a32')) });
    add(cap(0, 38.2, 0, 0, 40.4, 0.2, 1.9), SKIN);
    if (d.scarf) { add(cyl(0, 38.3, 0.2, 0, 40, 0.2, 3.3), 'team'); add(cone(0.6, 38.6, 3.2, 1.6, 34.6, 4, 1.5, 0.5), 'team'); }
    if (d.cloak) { const g = hexc('#4d7a3e'); add(cut(bump(cone(0, 39, -1.4, 0, 21, -2.6, 5.6, 7.6), (x, y, z) => 0.22 * Math.sin(x * 2.1)), 0, 0, 1, 1.2), g); add(blend(1.4, sph(-5.2, 37.2, 0, 3.4), sph(5.2, 37.2, 0, 3.4), sph(0, 38.4, -0.6, 4.2)), g); }
    add(blend(1.5, sph(0, hy + 0.3, 0.2, 4.75), sph(0, hy - 2, 1.3, 3.5), sph(0, hy - 0.7, 4.9, 0.95)), SKIN);
    add(sph(-4.65, hy - 0.2, 0.1, 1.05), SKIN); add(sph(4.65, hy - 0.2, 0.1, 1.05), SKIN);
    add(sph(-1.8, hy + 0.5, 4.35, 0.64), DARK); add(sph(1.8, hy + 0.5, 4.35, 0.64), DARK);
    add(cut(sph(0, hy + 1, -0.9, 5), 0, 0, 1, 2.3), HAIR);
    if (d.beard) add(cut(cut(sph(0, hy - 2.1, 1.7, 3.8), 0, 1, 0, hy - 1), 0, 0, -1, -1.2), HAIR);
    hat(add, d.hat, hy);
    if (d.pack) {
      add(box(0, 31.5, -5.9, 4, 5.6, 2.4, 1.5), TAN, { mat: (x, y) => abs(y - 33.5) < 0.4 ? LEATHER : null }); add(cap(-4.3, 38.8, -5.5, 4.3, 38.8, -5.5, 2.05), CREAM, { mat: x => abs(abs(x) - 2.6) < 0.35 ? LEATHER : null });
      add(cap(-3.6, 37.6, -3.4, -3.9, 30, 3.9, 0.75), LEATHER); add(cap(3.6, 37.6, -3.4, 3.9, 30, 3.9, 0.75), LEATHER);
      add(box(4.9, 24.4, 3.2, 1.4, 1.8, 1.5, 0.6), LEATHER);
    }
    if (d.quiver) { add(cone(2.8, 26.6, -4.6, -1.8, 41.4, -5, 1.4, 1.75), LEATHER); [[-2.1, 0], [-1.2, -0.7], [-2.9, -0.5]].forEach(([x, z]) => { add(cap(x, 41.6, -5 + z, x - 0.7, 46.4, -5.2 + z, 0.3), WOOD); add(sph(x - 0.75, 46, -5.2 + z, 0.75), 'team'); }); }
    const arm = (s, e, h, bare) => { add(cone(s * 5.9, 36.4, 0, e[0], e[1], e[2], 2.2, 1.85), bare ? SKIN : sleeve); add(cone(e[0], e[1], e[2], h[0], h[1], h[2], 1.75, 1.45), SKIN); add(sph(h[0], h[1], h[2], 1.8), SKIN); };
    // An arm that carries nothing swings against the leg on its side
    const swing = s => { const a = walk ? -Math.sin((ph || 0) + (s < 0 ? 0 : Math.PI)) * 0.5 : 0, e = [s * 7.1, 36.4 - Math.cos(a) * 6.3, Math.sin(a) * 6.3], f = a + 0.32; return [e, [s * 7, e[1] - Math.cos(f) * 5.6, e[2] + Math.sin(f) * 5.6]]; };
    const w = d.weapon;
    if (w === 'bow') {
      arm(-1, [-6.8, 33, 5], [-6.8, 32, 10.8]); add(cyl(-6.8, 31.2, 7.4, -6.8, 32.6, 9.4, 1.75), LEATHER);
      [[46, 8.4, 39.6, 12.3], [39.6, 12.3, 32, 13.4], [32, 13.4, 24.4, 12.3], [24.4, 12.3, 18, 8.4]].forEach(q => add(cap(-6.8, q[0], q[1], -6.8, q[2], q[3], 0.8), WOOD));
      add(cap(-6.8, 46, 8.4, -6.8, 18, 8.4, 0.22), DARK); add(cyl(-6.8, 30.6, 13.3, -6.8, 33.4, 13.3, 1.05), LEATHER);
      arm(1, [7, 31.5, 2.2], [3.2, 32, 6.4]);
    } else {
      arm(1, [7.6, 30.6, 1.3], [7.8, 27.6, 4.8], d.bareArms);
      if (w === 'spear') { add(cap(7.8, 1, 4.8, 7.8, 56, 4.8, 0.8), WOOD); add(cone(7.8, 56, 4.8, 7.8, 62.5, 4.8, 1.6, 0.15), STEEL, { spec: 0.6 }); add(cone(7.8, 1.4, 4.8, 7.8, -0.4, 4.8, 0.95, 0.3), BRONZE); }
      else if (w === 'lance') { add(cap(7.8, 8, 4.8, 7.8, 57, 4.8, 0.75), WOOD); add(cone(7.8, 57, 4.8, 7.8, 63.5, 4.8, 1.5, 0.15), STEEL, { spec: 0.6 }); add(at(7.8, 0, 4.8, -0.5, box(0, 53, -3.6, 0.28, 2.6, 3.4, 0.2)), 'team', { mat: (x, y, z, T) => abs(y - 53) < 0.8 ? lite(T, 0.6) : null }); }
      else if (w === 'staff') { add(cap(7.8, 1, 5.4, 7.8, 51, 4.8, 0.9), WOOD); add(sph(7.8, 51.6, 4.8, 1.4), WOOD); }
      else if (w === 'club') { add(cone(7.8, 25, 4.8, 9.6, 43.5, 9.2, 0.95, 2.5), DWOOD); [[9.2, 39.6, 10.6], [10.9, 42, 8.2], [8.2, 42.6, 8.4], [9.8, 45, 9.8]].forEach(q => add(sph(q[0], q[1], q[2], 0.85), dim(STONE, 0.9))); }
      else if (w === 'sword') { add(cone(7.8, 29.6, 5.2, 9.1, 44.6, 9.8, 1.05, 0.45), STEEL, { spec: 0.8 }); add(cap(5.9, 29.4, 5.7, 9.7, 29, 5.1, 0.8), GOLD, { spec: 0.4 }); add(sph(7.6, 26, 4.2, 1.1), GOLD, { spec: 0.4 }); }
      else if (w === 'pick') { add(cap(7.8, 22, 4.8, 8.6, 45.5, 7.2, 0.85), WOOD); add(cone(8.6, 46, 7.2, 8.6, 44, 14.2, 1.3, 0.3), hexc('#8f98a0'), { spec: 0.4 }); add(cone(8.6, 46, 7.2, 8.6, 44.6, 0.6, 1.3, 0.3), hexc('#8f98a0'), { spec: 0.4 }); }
      const sh = d.shield;
      if (sh) {
        const nx = -0.33, nz = 0.94, a = Math.atan2(nx, nz), ca = Math.cos(a), sa = Math.sin(a);
        arm(-1, [-7.5, 30.6, 1.6], [-6.8, 28.6, 4.8], d.bareArms);
        if (sh === 'scutum') {
          // The tall curved shield of a legion: it is the largest patch of the owner's colour on the man
          const cx = -7.2, cy = 27, cz = 6.8, Rc = 9.5, f = Object.assign((u, v, ww) => max(abs(sqrt(u * u + (ww + Rc) * (ww + Rc)) - Rc) - 0.5, abs(v) - 8, abs(u) - 5.6), { b: [0, 0, 0, 10] });
          add(at(cx, cy, cz, a, f), 'team', { mat: (x, y, z, T) => { const u = (x - cx) * ca - (z - cz) * sa, v = y - cy; return abs(u) > 4.8 || abs(v) > 7.2 ? GOLD : (abs(v) < 0.8 && abs(u) < 4) || (abs(u) < 0.8 && abs(v) < 5.6) ? lite(T, 0.55) : null; } });
          add(sph(cx + nx * 1.2, cy, cz + nz * 1.2, 1.9), STEEL, { spec: 0.6 });
        } else {
          const R = sh === 'hoplon' ? 8.3 : sh === 'round' ? 5.8 : 6.4, cx = -7.1, cy = sh === 'hoplon' ? 27.6 : 28.8, cz = 6.6, rim = sh === 'hide' ? hexc('#4a3423') : BRONZE;
          add(cyl(cx - nx * 0.9, cy, cz - nz * 0.9, cx - nx * 0.1, cy, cz - nz * 0.1, R + 0.8), rim, { spec: sh === 'hide' ? 0 : 0.35 });
          add(blend(0.6, cyl(cx - nx * 0.4, cy, cz - nz * 0.4, cx + nx * 0.5, cy, cz + nz * 0.5, R), ell(cx + nx * 0.4, cy, cz + nz * 0.4, R * 0.8, R * 0.8, R * 0.8)), 'team', { mat: (x, y, z, T) => {
            const p = x - cx, q = y - cy, r = z - cz, rr = sqrt(p * p + q * q + r * r), u = p * ca - r * sa;
            if (sh === 'hide') return rr > R * 0.55 && rr < R * 0.72 ? CREAM : abs(u) < 0.7 || abs(q) < 0.7 ? lite(T, 0.5) : null;
            return rr > R * 0.6 && rr < R * 0.74 ? lite(T, 0.6) : null;
          } });
          add(sph(cx + nx * 1.9, cy, cz + nz * 1.9, sh === 'hoplon' ? 2 : 1.6), sh === 'hide' ? dim(STONE, 0.8) : BRONZE, { spec: 0.5 });
        }
      } else { const q = swing(-1); arm(-1, q[0], q[1], d.bareArms); }
    }
  }
  function manModel(d, ph) {
    const P = [], add = (f, col, o) => P.push(Object.assign({ f, col }, o));
    figure(add, d, { ph });
    return { prims: P, yaw: Math.PI / 4, r: 42, cy: 32, reach: 30, ring: 13.5, scale: 1.4 };
  }
  // Four legs that trot: the pairs on a diagonal move together
  function quadLegs(add, ph, col, dark, q) {
    const walk = ph != null;
    [[-1, 0, 1], [1, Math.PI, 1], [-1, Math.PI, 0], [1, 0, 0]].forEach(([s, off, front]) => {
      const p = (ph || 0) + off, a = walk ? Math.sin(p) * q.swing : 0, lift = walk ? max(0, Math.cos(p)) : 0;
      const x = s * q.x, y0 = q.y - q.drop, z0 = front ? q.zf : q.zb, up = (front ? 0 : -0.28) + a + lift * (front ? 0.35 : 0.2), lo = (front ? 0 : 0.22) + a - lift * (front ? 1.1 : 0.85);
      const ky = y0 - Math.cos(up) * q.up, kz = z0 + Math.sin(up) * q.up, fy = ky - Math.cos(lo) * q.lo, fz = kz + Math.sin(lo) * q.lo;
      add(cone(x, y0, z0, x, ky, kz, front ? q.r : q.r * 1.3, q.r * 0.62), col);
      add(cone(x, ky, kz, x, fy, fz, q.r * 0.56, q.r * 0.45), dark); add(sph(x, fy, fz, q.r * 0.56), dark);
      add(cone(x, fy - 0.3, fz + 0.1, x, fy - 2.1 + Math.sin(lo) * 0.9, fz + 0.5, q.r * 0.6, q.r * 0.78), DARK);
    });
  }
  function horseModel(ph) {
    const P = [], add0 = (f, col, o) => P.push(Object.assign({ f, col }, o)), hc = hexc('#8a5a34'), hd = hexc('#3d2616'), walk = ph != null;
    const drop = walk ? 16.2 * (1 - Math.cos(Math.sin(ph) * 0.42)) : 0, sway = walk ? Math.sin(ph) * 1.6 : 0, nod = walk ? Math.sin(ph * 2) * 0.5 : 0;
    quadLegs(add0, ph, hc, hd, { x: 3.3, y: 20.6, zf: 7.6, zb: -8.2, up: 8.6, lo: 7.6, r: 2.5, swing: 0.42, drop });
    const add = (f, col, o) => add0(drop ? at(0, -drop, 0, 0, f) : f, col, o && o.mat && drop ? Object.assign({}, o, { mat: (x, y, z, T) => o.mat(x, y + drop, z, T) }) : o);
    // The body, the neck and the head run into one another like flesh, not like joined toys
    add(blend(2.6, ell(0, 23.5, -0.5, 5.7, 5.9, 9.8), sph(0, 23.8, 7.4, 6.1), sph(0, 24.3, -8.6, 6.4), cone(0, 26.5, 9, 0, 38.5 + nod, 14.8, 4.7, 2.9), blend(1.2, cone(0, 40 + nod, 14.6, 0, 35.2 + nod, 21.8, 3, 1.9), sph(0, 37.2 + nod, 16.2, 2.7))), hc, { mat: (x, y, z) => z > 19.6 && y < 38.5 ? hd : null });
    add(bump(cap(0, 30.5, 5.4, 0, 41.8 + nod, 11.6, 1.6), (x, y, z) => 0.2 * Math.sin(y * 2.6)), hd); add(sph(0, 41.6 + nod, 15, 1.4), hd);
    add(cone(-1.6, 41.6 + nod, 13.6, -2, 45 + nod, 13, 0.95, 0.3), hc); add(cone(1.6, 41.6 + nod, 13.6, 2, 45 + nod, 13, 0.95, 0.3), hc);
    add(sph(-2.35, 38.6 + nod, 18, 0.62), DARK); add(sph(2.35, 38.6 + nod, 18, 0.62), DARK);
    add(blend(1.4, cone(0, 25.8, -14.6, 0, 16.5, -19, 1.9, 1.6), cone(0, 16.5, -19, sway, 7.5, -18.2, 1.6, 0.6)), hd);
    add(cut(ell(0, 23.6, -1.5, 6.3, 6.5, 5.8), 0, -1, 0, -21.2), 'team', { mat: (x, y, z, T) => abs(z + 1.5) > 4.5 || y < 22.4 ? lite(T, 0.6) : null });
    add(cut(cyl(0, 23.5, -1.3, 0, 23.5, -0.3, 6.45), 0, 1, 0, 21.4), LEATHER);
    add(ell(0, 29.7, -1.6, 3.7, 1.5, 4.9), LEATHER); add(sph(0, 30.7, 2.8, 1.3), LEATHER); add(sph(0, 31, -5.8, 1.7), LEATHER);
    [-1, 1].forEach(s => add(cap(s * 1.7, 36.4 + nod, 19.4, s * 3.4, 37.6, 3, 0.3), LEATHER));
    add(cyl(0, 36.9 + nod, 18.2, 0, 36.2 + nod, 19.4, 2.55), LEATHER);
    figure(add, RIDER, { seat: 1, oy: 6.2, oz: -1.6 });
    return { prims: P, yaw: Math.PI / 4, r: 52, cy: 38, reach: 36, ring: 22, scale: 1.2 };
  }
  function wheel(add, x, z, turn) {
    const y = 5.9;
    add(sub(cyl(x - 0.6, y, z, x + 0.6, y, z, 5.9), cyl(x - 1.2, y, z, x + 1.2, y, z, 4.75)), WOOD, { mat: (px, py, pz) => frac(Math.atan2(py - y, pz - z) * 2.5 / Math.PI + turn) < 0.08 ? DWOOD : null });
    for (let i = 0; i < 5; i++) { const a = turn + i * Math.PI * 0.4; add(cap(x, y, z, x, y + Math.sin(a) * 4.9, z + Math.cos(a) * 4.9, 0.45), DWOOD); }
    add(cyl(x - 1.1, y, z, x + 1.1, y, z, 1.35), DWOOD);
  }
  function wagonModel(ph) {
    const P = [], add = (f, col, o) => P.push(Object.assign({ f, col }, o)), ox = hexc('#96683f'), od = hexc('#5a3a22'), walk = ph != null;
    // The wheels turn by one spoke over a stride, so that the last frame leads into the first
    const turn = walk ? -ph * 0.2 : 0, drop = walk ? 12.4 * (1 - Math.cos(Math.sin(ph) * 0.3)) : 0, nod = walk ? Math.sin(ph * 2) * 0.4 : 0;
    [[-7.6, -15.6], [7.6, -15.6], [-7.6, -3.4], [7.6, -3.4]].forEach(([x, z]) => wheel(add, x, z, turn));
    add(cap(-7.6, 5.9, -15.6, 7.6, 5.9, -15.6, 0.6), DWOOD); add(cap(-7.6, 5.9, -3.4, 7.6, 5.9, -3.4, 0.6), DWOOD);
    add(box(0, 10.6, -9.5, 6.7, 2.7, 10.5, 0.5), WOOD, { mat: (x, y) => frac(y / 1.75 + 0.2) < 0.13 ? DWOOD : null });
    add(box(0, 13.6, -9.5, 6.95, 0.45, 10.75, 0.3), DWOOD);
    // The canvas: hoops show through it, and the two ends are open and dark
    add(cut(cut(bump(cap(0, 14.6, -17.2, 0, 14.6, -1.8, 7.6), (x, y, z) => 0.26 * Math.pow(Math.cos((z + 9.5) * 1.02), 8)), 0, -1, 0, -13.9), 0, 0, 1, -1.4), CREAM, { mat: (x, y, z, T) => z > -1.6 ? hexc('#4a3a2c') : abs(z + 9.5) < 2.2 ? T : frac(y * 0.9 + noise(x, y, z) * 0.6) < 0.1 ? dim(CREAM, 0.9) : null });
    add(box(0, 14.4, 0.2, 6.2, 0.4, 1.4, 0.3), WOOD);
    add(cyl(7.3, 9.4, -9.5, 9.9, 9.4, -9.5, 2.3), WOOD, { mat: (x) => abs(x - 8.6) < 0.25 || x > 9.6 ? DWOOD : null });
    add(cap(0, 9.4, 1, 0, 13.4 - drop, 12.5, 0.9), WOOD); add(cap(-4.6, 19.8 - drop, 13, 4.6, 19.8 - drop, 13, 1), WOOD);
    quadLegs(add, ph, ox, od, { x: 3.2, y: 13.6, zf: 22.4, zb: 12.6, up: 6.4, lo: 5.4, r: 2.2, swing: 0.3, drop });
    const addO = (f, col, o) => add(drop ? at(0, -drop, 0, 0, f) : f, col, o);
    addO(blend(2.2, ell(0, 15, 17.6, 5.6, 5.4, 7), sph(0, 17.4, 21.4, 4.6), sph(0, 14.8, 12.4, 5.2), cone(0, 16.6, 24.5, 0, 14.2 + nod, 30.6, 4, 2.9)), ox);
    addO(sph(0, 13.6 + nod, 31.6, 2.3), hexc('#c7a57e'));
    [-1, 1].forEach(s => { addO(blend(0.8, cone(s * 2.6, 18.6 + nod, 27.6, s * 5.6, 20.4 + nod, 28.2, 1, 0.7), cone(s * 5.6, 20.4 + nod, 28.2, s * 6.4, 23.4 + nod, 29.6, 0.7, 0.2)), CREAM); addO(sph(s * 2.5, 16.6 + nod, 30.2, 0.62), DARK); addO(cone(s * 3.6, 17.4 + nod, 26.4, s * 5.6, 16.6 + nod, 25.8, 1, 0.5), ox); });
    addO(blend(0.8, cone(0, 17, 10.6, walk ? Math.sin(ph) * 1.4 : 0, 8.6, 9.4, 0.9, 0.5), sph(walk ? Math.sin(ph) * 1.6 : 0, 7.4, 9.4, 1.1)), od);
    return { prims: P, yaw: Math.PI / 4, r: 46, cy: 14, reach: 46, ring: 27, scale: 1.2 };
  }
  // A house: plaster between timbers on a foot of stone, under thatch or tile, standing along the lines of the map
  function house(add, x, z, w, l, h, rh, o = {}) {
    const a = o.a == null ? Math.PI / 4 : o.a, c = Math.cos(a), s = Math.sin(a), thatch = !!o.thatch, rc = hexc(o.roof || (thatch ? '#c8a65c' : '#b5553a')), wc = hexc(o.wall || '#eadfc6'), tc = hexc('#5a3f28'), foot = o.stone || 1.7;
    const loc = (px, pz) => { const X = px - x, Z = pz - z; return [X * c - Z * s, X * s + Z * c]; };
    const wallAt = (u, v, py) => {
      if (py < foot) return stoneAt(u + v, py);
      const onX = abs(abs(u) - w) < 0.3, along = onX ? v : u, lim = onX ? l : w;
      if (abs(along) > lim - 0.75 || abs(py - h * 0.56) < 0.36 || abs(frac(along / 3.1 + 0.5) - 0.5) < 0.085) return tc;
      return dim(wc, 0.93 + hash2(Math.floor(along * 2), Math.floor(py * 2)) * 0.1);
    };
    add(at(x, 0, z, a, box(0, h / 2, 0, w, h / 2, l)), wc, { mat: (px, py, pz) => { const [u, v] = loc(px, pz); return wallAt(u, v, py); } });
    add(at(x, 0, z, a, bump(roof(0, h - 0.2, 0, w + 1.3, l + 1.3, rh), (px, py) => (thatch ? 0.1 : 0.14) * Math.sin(py * (thatch ? 7 : 4.4)))), rc, { mat: (px, py, pz) => {
      const [u, v] = loc(px, pz);
      if (abs(v) > l + 1.15) return py > h + rh * 0.55 ? tc : wallAt(u, v, min(py, h - 0.5) + 1.4);   // the gable under the roof
      if (py > h + rh - 0.85) return dim(rc, 0.66);
      if (thatch) return dim(rc, 0.8 + noise(u * 0.9, py * 2.6, v * 0.5) * 0.4);
      const row = Math.floor(py * 0.7), t = frac(v * 0.8 + row * 0.5);
      return frac(py * 0.7) < 0.16 || t < 0.1 ? dim(rc, 0.72) : dim(rc, 0.9 + hash2(row, Math.floor(v * 0.8 + row * 0.5)) * 0.24);
    } });
    add(at(x, 0, z, a, box(0, 2.9, l + 0.12, 1.9, 2.9, 0.22)), tc); add(at(x, 0, z, a, box(0, 2.6, l + 0.3, 1.4, 2.6, 0.2)), hexc('#7a5234'), { mat: (px, py, pz) => frac(loc(px, pz)[0] / 0.95) < 0.14 ? tc : null });
    add(at(x, 0, z, a, box(0, 0.3, l + 1, 2.2, 0.3, 0.8)), STONE);
    [-0.45, 0.45].forEach(k => { add(at(x, 0, z, a, box(w + 0.12, h * 0.6, l * k, 0.2, 1.5, 1.3)), tc); add(at(x, 0, z, a, box(w + 0.26, h * 0.6, l * k, 0.16, 1.1, 0.9)), hexc('#2f3d48')); });
    if (!thatch) { add(at(x, 0, z, a, box(w * 0.45, h + rh * 0.72, -l * 0.42, 1.1, 2.6, 1.1)), STONE, { mat: (px, py, pz) => stoneAt(px + pz, py) }); add(at(x, 0, z, a, box(w * 0.45, h + rh * 0.72 + 2.7, -l * 0.42, 1.35, 0.3, 1.35)), dim(STONE, 0.7)); }
  }
  function townModel(band, capital) {
    const P = [], add = (f, col, o) => P.push(Object.assign({ f, col }, o)), Q = Math.PI / 4;
    if (capital) {
      // The hall: stone below, timber above, a roof in the owner's colour, a porch on two posts and the flag
      house(add, -2, -4, 9, 12.5, 13.5, 9, { roof: '#888888', stone: 5.4 });
      const hall = P[1]; hall.col = 'team'; const tiles = hall.mat; hall.mat = (px, py, pz, T) => { const c = tiles(px, py, pz); if (!c) return null; const g = (c[0] + c[1] + c[2]) / 3 / 0.533; return py > 13 && c[0] === c[1] && c[1] === c[2] ? dim(T, g) : c; };
      add(at(-2, 0, -4, Q, roof(0, 6.6, 15.6, 5.2, 2.8, 2.6)), hexc('#7a5234')); [-4.2, 4.2].forEach(u => add(at(-2, 0, -4, Q, cyl(u, 0, 17.4, u, 6.8, 17.4, 0.6)), hexc('#5a3f28')));
      add(cap(-2, 22, -4, -2, 40, -4, 0.55), DWOOD); add(sph(-2, 40.4, -4, 0.95), GOLD, { spec: 0.5 });
      add(at(-2, 0, -4, 0.5, bump(box(4, 36.6, 0, 3.9, 2.7, 0.24), (x, y, z) => 0)), 'team', { mat: (px, py, pz, T) => abs(py - 36.6) < 0.85 ? lite(T, 0.75) : null });
    } else { house(add, -4, -4, 6.8, 8.6, 8.6, 6.6); add(cap(5, 0, -13, 5, 26, -13, 0.5), DWOOD); add(at(5, 0, -13, 0.5, box(2.9, 23.8, 0, 2.8, 1.9, 0.2)), 'team'); }
    house(add, -19, 9, 5.7, 7.3, 7.2, 5.8, { thatch: 1 }); house(add, 9, 14, 5.9, 7.5, 7.4, 5.8, { a: -Q });
    // A well, a stack of hay, barrels and a length of fence: the things that make houses into a village
    add(sub(cyl(-7, 0, 13, -7, 2.9, 13, 2.5), cyl(-7, 1, 13, -7, 3.4, 13, 1.7)), STONE, { mat: (px, py, pz) => stoneAt(Math.atan2(px + 7, pz - 13) * 2.4, py) });
    [-2.1, 2.1].forEach(u => add(cap(-7 + u, 2.6, 13, -7 + u, 7.4, 13, 0.35), DWOOD)); add(at(-7, 0, 13, 0, roof(0, 7.2, 0, 3.2, 1.9, 1.8)), hexc('#7a5234'));
    add(blend(1.2, cone(-27, 0, 20, -27, 4.6, 20, 3.4, 2.2), sph(-27, 5.4, 20, 2.2)), STRAW, { mat: (px, py, pz) => dim(STRAW, 0.8 + noise(px * 1.2, py * 3, pz * 1.2) * 0.4) });
    [[20, 20, 2.6], [23.4, 21.6, 2.2]].forEach(([bx, bz, bh]) => add(cyl(bx, 0, bz, bx, bh * 1.7, bz, 1.5), WOOD, { mat: (px, py) => abs(frac(py / 1.5) - 0.5) < 0.1 ? DARK : null }));
    for (let i = 0; i < 4; i++) { const fx = -32 + i * 4.4, fz = 4 - i * 4.4; add(cap(fx, 0, fz, fx, 3.4, fz, 0.42), DWOOD); if (i < 3) { add(cap(fx, 2.7, fz, fx + 4.4, 2.7, fz - 4.4, 0.26), WOOD); add(cap(fx, 1.5, fz, fx + 4.4, 1.5, fz - 4.4, 0.26), WOOD); } }
    if (band >= 2) { house(add, 22, -2, 5.5, 7.1, 7.2, 5.6); house(add, -24, -12, 5.5, 7.1, 7.4, 5.8, { a: -Q, thatch: 1 }); }
    if (band >= 3) {
      // The tower: laid stone, a crown of battlements and a pointed roof of slate
      add(cyl(17, 0, -18, 17, 24, -18, 5), STONE, { mat: (px, py, pz) => abs(py - 15) < 1.5 && abs(frac(Math.atan2(px - 17, pz + 18) * 2 / Math.PI + 0.12) - 0.5) < 0.06 ? DARK : stoneAt(Math.atan2(px - 17, pz + 18) * 5, py, hexc('#b3a88f')) });
      add(cyl(17, 23, -18, 17, 24.6, -18, 5.7), dim(STONE, 0.9));
      for (let i = 0; i < 8; i++) { const a = i * Q + 0.2; add(at(17 + Math.sin(a) * 5, 0, -18 + Math.cos(a) * 5, a, box(0, 25.8, 0, 1.1, 1.2, 0.8)), hexc('#b3a88f')); }
      add(bump(cone(17, 25, -18, 17, 35.5, -18, 4.6, 0.3), (px, py) => 0.12 * Math.sin(py * 4.6)), hexc('#3e7f86'), { mat: (px, py) => frac(py * 0.73) < 0.2 ? dim(hexc('#3e7f86'), 0.75) : null });
      house(add, -6, 25, 5.3, 6.9, 7, 5.4, { thatch: 1 }); house(add, 30, 12, 5.1, 6.5, 6.8, 5.2, { a: -Q });
      // A market stall under an awning striped in the owner's colour
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([u, v]) => add(at(-14, 0, -24, Q, cap(u * 3.6, 0, v * 2.4, u * 3.6, 5.6, v * 2.4, 0.32)), DWOOD));
      add(at(-14, 0, -24, Q, roof(0, 5.4, 0, 3, 4.4, 1.5)), 'team', { mat: (px, py, pz, T) => frac((px - pz) * 0.36) < 0.5 ? CREAM : null }); add(at(-14, 0, -24, Q, box(0, 2.2, 0, 2.2, 0.3, 3.4)), WOOD);
      [[-1.2, hexc('#c9443a')], [0.4, hexc('#e0a03c')], [1.8, hexc('#7fa64a')]].forEach(([v, col]) => add(at(-14, 0, -24, Q, sph(0, 3.1, v * 1.5, 0.95)), col));
    }
    return { prims: P, yaw: 0, r: 56, cy: 12, reach: 47, scale: 1.26 };
  }

  /* ---------- Pictures of the models, made once and kept ---------- */
  // The pictures outlive a reload of this script: rendering them again takes minutes
  const shots = window.M3_SHOTS || (window.M3_SHOTS = new Map()), FRAMES = 8;
  const KINDS = [...Object.keys(KIT), 'horsemen', 'settlers'];
  // frame: one of the eight moments of a stride, or -1 for the model at rest
  function build(key, frame = -1) {
    const [kind, a, b] = key.split('|'), ph = frame < 0 ? null : frame / FRAMES * Math.PI * 2;
    return kind === 'town' ? townModel(+a, b === '1') : kind === 'horsemen' ? horseModel(ph) : kind === 'settlers' ? wagonModel(ph) : manModel(KIT[kind], ph);
  }
  function picture(key, team, frame = -1, R = 8, yaw) {
    const id = [key, team, frame, R, yaw].join('|');
    if (!shots.has(id)) { const m = build(key, frame); if (yaw != null) m.yaw = yaw; shots.set(id, Object.assign(render(m, team, R), { model: m })); }
    return shots.get(id);
  }
  // Renders ahead of time, a little at a time so that the page stays alive; progress is in M3.done
  async function ready(teams = ['#2F9E44'], towns = ['town|1|0', 'town|3|1'], walk = false) {
    const t0 = performance.now(), jobs = [];
    for (const team of teams) { for (const key of [...KINDS, ...towns]) jobs.push([key, team, -1, 8]); if (walk) for (const key of KINDS) for (let f = 0; f < FRAMES; f++) jobs.push([key, team, f, 5]); }
    M3.done = 0; M3.total = jobs.length;
    for (const j of jobs) { picture(...j); M3.done++; await new Promise(r => setTimeout(r, 0)); }
    return jobs.length + ' pictures in ' + Math.round(performance.now() - t0) + ' ms';
  }
  // Whose unit it is: a ring of the owner's colour on the ground around its feet
  function ringOn(c, r, team) {
    c.beginPath(); c.ellipse(0, 0, r, r * 0.5, 0, 0, Math.PI * 2); c.fillStyle = team; c.globalAlpha = 0.3; c.fill(); c.globalAlpha = 1;
    c.lineWidth = 4.4; c.strokeStyle = 'rgba(16,24,20,.55)'; c.stroke();
    c.lineWidth = 2.8; c.strokeStyle = team; c.stroke();
    c.lineWidth = 0.8; c.strokeStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(0, -0.4, r, r * 0.5, 0, Math.PI * 0.95, Math.PI * 1.75); c.stroke();
  }
  function drawKey(c, key, team, frame = -1, R = 8, yaw) {
    const pic = picture(key, team, frame, R, yaw), m = pic.model; if (m.ring) ringOn(c, m.ring * m.scale, team);
    c.imageSmoothingQuality = 'high'; c.drawImage(pic, -62, -80, 124, 112);
  }
  function use(on) {
    if (!on) { paintUnit = O.paintUnit; paintCity = O.paintCity; Object.keys(BASE_W).forEach(k => delete BASE_W[k]); Object.assign(BASE_W, O.baseW); sprites.clear(); invalidate(); return 'Сейчас'; }
    // The models bring their own shadows, so the flat one the game lays under a unit shrinks to nothing
    KINDS.concat(Object.keys(O.baseW)).forEach(k => { BASE_W[k] = 0.01; });
    paintUnit = function (c, rule, frame, pose, muted, fort, owner, bare) {
      const art = artOf(rule), p = palette(muted, owner);
      if (!KINDS.includes(art)) return O.paintUnit(c, rule, frame, pose, muted, fort, owner, bare);
      // On the move the game asks for one of eight frames, and each is the same model a step further on
      if (pose === 'walk' && frame >= 0) drawKey(c, art, p.team, frame % FRAMES, 5); else drawKey(c, art, p.team);
      if (muted) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(40,52,60,.42)'; c.fillRect(-62, -82, 124, 114); c.globalCompositeOperation = 'source-over'; }
    };
    paintCity = function (c, band, walls, capital, owner) { drawKey(c, `town|${band}|${capital ? 1 : 0}`, playerColor(owner) || nation()[3]); };
    sprites.clear(); invalidate();
    return 'Модели';
  }
  const ground = (x, w, h) => { const bg = x.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#86b452'); bg.addColorStop(0.55, '#5f9a44'); bg.addColorStop(1, '#cfc283'); x.fillStyle = bg; x.fillRect(0, 0, w, h); };
  const send = async (g, to, name, type = 'image/jpeg') => { const blob = await new Promise(r => g.toBlob(r, type, 0.92)); const res = await fetch(to + name, { method: 'POST', body: blob }); return name + ' ' + blob.size + ' ' + res.status; };
  // Every model in one wide picture, five to a row, for a close look
  async function plate(to, team = '#2F9E44') {
    const cw = 150, ch = 205, cols = 5, d = 2, k = 1.9;
    const g = document.createElement('canvas'); g.width = cw * cols * d; g.height = ch * 2 * d; const x = g.getContext('2d'); x.scale(d, d); ground(x, cw * cols, ch * 2);
    ['warriors', 'phalanx', 'archers', 'legion', 'horsemen', 'explorer', 'workers', 'settlers', 'town|1|0', 'town|3|1'].forEach((key, i) => {
      const town = key.startsWith('town'), kk = town ? k * 0.7 : k;
      x.save(); x.translate((i % cols + 0.5) * cw, Math.floor(i / cols) * ch + ch * (town ? 0.66 : 0.8)); x.scale(kk, kk); drawKey(x, key, team); x.restore();
    });
    return send(g, to, 'models-sheet.jpg');
  }
  // Two towns large: the detail of walls and roofs does not show at the size of the map
  async function towns(to, team = '#2F9E44') {
    const cw = 420, ch = 330, d = 2, k = 3.1, g = document.createElement('canvas'); g.width = cw * 2 * d; g.height = ch * d; const x = g.getContext('2d'); x.scale(d, d); ground(x, cw * 2, ch);
    for (const [i, key] of ['town|1|0', 'town|3|1'].entries()) { x.save(); x.translate((i + 0.5) * cw, ch * 0.62); x.scale(k, k); drawKey(x, key, team, -1, 14); x.restore(); await new Promise(r => setTimeout(r, 0)); }
    return send(g, to, 'models-towns.jpg');
  }
  // One model turned to the eight sides it can face: nothing is redrawn, the same solids are lit again
  async function turns(to, keys = ['legion', 'horsemen'], team = '#2F9E44') {
    const cw = 118, ch = 150, d = 2, k = 1.5, g = document.createElement('canvas'); g.width = cw * 8 * d; g.height = ch * keys.length * d; const x = g.getContext('2d'); x.scale(d, d); ground(x, cw * 8, ch * keys.length);
    for (let j = 0; j < keys.length; j++) for (let i = 0; i < 8; i++) {
      x.save(); x.translate((i + 0.5) * cw, j * ch + ch * 0.78); x.scale(k, k); drawKey(x, keys[j], team, -1, 6, Math.PI / 4 + i * Math.PI / 4); x.restore();
      await new Promise(r => setTimeout(r, 0));
    }
    return send(g, to, 'models-turns.jpg');
  }
  // A stride as a strip of eight frames with a clear ground, for a page to play as a film.
  // yaw turns the walker: a quarter turn makes it cross the screen from left to right.
  async function strip(to, key, team = '#2F9E44', px = 3, yaw) {
    const fw = 110, fh = 104, g = document.createElement('canvas'); g.width = fw * px * FRAMES; g.height = fh * px; const x = g.getContext('2d');
    for (let f = 0; f < FRAMES; f++) { x.save(); x.translate((f * fw + 55) * px, 80 * px); x.scale(px, px); drawKey(x, key, team, f, 6, yaw); x.restore(); await new Promise(r => setTimeout(r, 0)); }
    return send(g, to, 'walk-' + key + '.png', 'image/png');
  }
  const M3 = window.M3 = { use, ready, plate, towns, turns, strip, picture, render, build, shots, KINDS, done: 0, total: 0 };
  return 'M3';
})()
