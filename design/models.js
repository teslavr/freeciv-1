// The figures and towns of the game as solid models, and the renderer that turns a model into a picture.
// A model is put together from simple solids; the renderer lights it from the upper left, lays its shadow
// on the ground and looks at it from above at the angle of the map. This is slow work, seconds for a
// picture, so it is done once on the computer (scripts/build-sprites.js) and the game ships the pictures.
// The file runs both under node and in a page.
(function (root) {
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
  const ell = (cx, cy, cz, rx, ry, rz) => Object.assign((x, y, z) => { const px = x - cx, py = y - cy, pz = z - cz, a = px / rx, b = py / ry, c = pz / rz, k0 = sqrt(a * a + b * b + c * c), d = px / (rx * rx), e = py / (ry * ry), f = pz / (rz * rz), k1 = sqrt(d * d + e * e + f * f); return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -min(rx, ry, rz); }, { b: [cx, cy, cz, max(rx, ry, rz)] });
  const hash3 = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
  // A soft unevenness, from 0 to 1, for fur, thatch, plaster and cloth
  function noise(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
    const m = (a, b, t) => a + (b - a) * t;
    return m(m(m(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), u), m(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), u), v), m(m(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), u), m(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), u), v), w);
  }

  /* ---------- The renderer ---------- */
  // Makes two pictures of the model in one pass: with the owner's parts black and with them white. Any
  // owner's colour lies between the two, so the game can colour the same picture for any player.
  // R: pixels to one unit; box: the piece of the sprite to render, in units from its origin, y down.
  function render(model, R = 4, box = [-62, -80, 62, 32]) {
    const w = Math.round((box[2] - box[0]) * R), h = Math.round((box[3] - box[1]) * R), A = new Uint8ClampedArray(w * h * 4), W = new Uint8ClampedArray(w * h * 4), P = model.prims, n = P.length;
    const yc = Math.cos(model.yaw || 0), ys = Math.sin(model.yaw || 0), F = P.map(p => p.f), B = P.map(p => p.f.b), T0 = [0, 0, 0], T1 = [1, 1, 1];
    const own = (col, T) => col === 'team' ? T : col === 'team-' ? dim(T, 0.62) : col;
    let hit = -1;
    const sc = model.scale || 1, inv = 1 / sc;
    const dist = (wx, wy, wz) => {
      const x = wx * inv, y = wy * inv, z = wz * inv, lx = x * yc - z * ys, lz = x * ys + z * yc; let d = 1e9;
      for (let i = 0; i < n; i++) { const b = B[i], ax = lx - b[0], ay = y - b[1], az = lz - b[2]; if (sqrt(ax * ax + ay * ay + az * az) - b[3] >= d) continue; const v = F[i](lx, y, lz); if (v < d) { d = v; hit = i; } }
      return d * sc;
    };
    // hard: how sharp the edge of the shadow is. What flies high would otherwise darken half a tile under it.
    const [lx, ly, lz] = LIGHT, br = model.r * sc, bcy = model.cy * sc, e = 0.06, hard = model.hard || 7;
    const shadow = (x, y, z) => { let res = 1, t = 0.9; for (let i = 0; i < 26 && t < 70; i++) { const d = dist(x + lx * t, y + ly * t, z + lz * t); if (d < 0.03) return 0; const k = hard * d / t; if (k < res) res = k; t += d < 0.7 ? 0.7 : d > 5 ? 5 : d; } return res; };
    const occl = (x, y, z, nx, ny, nz) => { let o = 0, s = 1; for (let i = 1; i <= 4; i++) { const hh = i * 1.3; o += (hh - dist(x + nx * hh, y + ny * hh, z + nz * hh)) * s; s *= 0.55; } return max(0, 1 - o * 0.22); };
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const s = (px + 0.5) / R + box[0], up = -box[1] - (py + 0.5) / R, ox = s, oy = CE * up + SE * 150, oz = -SE * up + CE * 150, o4 = (py * w + px) * 4;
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
        const X = x * inv, Z = z * inv, mx = X * yc - Z * ys, my = y * inv, mz = X * ys + Z * yc;
        // Every surface is a little uneven, as paint on a model is
        const rough = prim.spec ? 1 : 0.93 + noise(mx * 0.7, my * 0.7, mz * 0.7) * 0.14;
        const nd = nx * lx + ny * ly + nz * lz, lam = max(0, nd), sh = lam > 0 ? shadow(x + nx * 0.12, y + ny * 0.12, z + nz * 0.12) : 0, ao = occl(x, y, z, nx, ny, nz);
        const sky = 0.5 + 0.5 * ny, gnd = 0.5 - 0.5 * ny, dl = lam * sh * 0.86, wrap = max(0, nd * 0.5 + 0.5) * 0.12;
        // Warm sun, cool sky from above, a little green thrown back by the grass
        let lr0 = (dl * 1.08 + wrap + (sky * 0.34 + gnd * 0.18) * ao) * rough, lg0 = (dl + wrap + (sky * 0.37 + gnd * 0.22) * ao) * rough, lb0 = (dl * 0.84 + wrap + (sky * 0.44 + gnd * 0.14) * ao) * rough;
        let sp = 0; if (prim.glow) { lr0 = lg0 = lb0 = prim.glow; } if (prim.spec) { const hx = lx, hy = ly + SE, hz = lz + CE, hl = sqrt(hx * hx + hy * hy + hz * hz); sp = Math.pow(max(0, (nx * hx + ny * hy + nz * hz) / hl), 28) * sh * prim.spec; }
        // The edge that faces away darkens a little, which draws the shape without drawing a line
        const edge = 1 - max(0, 1 - (ny * SE + nz * CE)) * 0.22;
        for (const [out, T] of [[A, T0], [W, T1]]) {
          let c = own(prim.col, T); if (prim.mat) { const mc = prim.mat(mx, my, mz, T); if (mc) c = mc; }
          out[o4] = tone((c[0] * lr0 + sp) * edge) * 255; out[o4 + 1] = tone((c[1] * lg0 + sp) * edge) * 255; out[o4 + 2] = tone((c[2] * lb0 + sp) * edge) * 255; out[o4 + 3] = 255;
        }
      } else if (model.shade !== false) {
        // The ground under the ray: is the model between it and the sun
        const tg = oy / SE, gx = ox, gz = oz - CE * tg, rr = gx * gx + gz * gz, lim = (model.reach || model.r * 1.25) * sc;
        if (rr < lim * lim) {
          const sh = shadow(gx, 0.05, gz), near = max(0, 1 - dist(gx, 0.4, gz) / 4.5), fade = min(1, (lim - sqrt(rr)) / 6);
          const a = max((1 - sh) * 0.36, near * 0.3) * fade;
          if (a > 0.004) for (const out of [A, W]) { out[o4] = 10; out[o4 + 1] = 22; out[o4 + 2] = 20; out[o4 + 3] = a * 255; }
        }
      }
    }
    return { w, h, black: A, white: W };
  }
  // Bright parts are pressed together and dark ones lifted, so that white cloth keeps its folds and shade keeps its colour
  const tone = v => min(1, 1.6 * v / (1 + 0.75 * v));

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
  // What each unit on foot wears and carries. The keys are the names the rules give the units.
  const KIT = {
    Warriors: { tunic: '#dba87e', skirt: '#6b4a32', fur: 1, legs: '#dba87e', feet: '#7a5a3c', hat: 'band', beard: 1, weapon: 'club', shield: 'hide', bareArms: 1, strap: 1 },
    Phalanx: { tunic: '#efe6d0', legs: '#dba87e', feet: '#7a5a3c', greaves: 1, hat: 'corinth', weapon: 'spear', shield: 'hoplon', bareArms: 1, trim: 1 },
    Archers: { tunic: '#7a5634', skirt: '#4d7a3e', legs: '#5b4630', feet: '#3d2b20', boots: 1, hat: 'hood', weapon: 'bow', quiver: 1, cloak: 1 },
    Legion: { tunic: '#a8443a', legs: '#dba87e', feet: '#7a5a3c', hat: 'galea', weapon: 'sword', shield: 'scutum', armor: 1 },
    Pikemen: { tunic: '#8a93a0', legs: '#4a4538', feet: '#3d2b20', boots: 1, hat: 'kettle', weapon: 'pike', quilt: 1 },
    Musketeers: { tunic: 'team', legs: '#e6e0cf', feet: '#2a2320', boots: 1, hat: 'tricorn', weapon: 'musket', belts: 1 },
    Riflemen: { tunic: '#6a7350', legs: '#4f5740', feet: '#2a2320', boots: 1, hat: 'steel', hatCol: '#5c6650', weapon: 'gun', pouch: 1 },
    'Alpine Troops': { tunic: '#e3e8ee', legs: '#b9c0c9', feet: '#4a3a2c', boots: 1, hat: 'cap', hatCol: '#d5dbe2', weapon: 'gun', pack: 1, scarf: 1 },
    Partisan: { tunic: '#6d5a3d', legs: '#43392a', feet: '#2a2320', boots: 1, hat: 'beret', hatCol: '#3f4a2a', weapon: 'gun', belts: 1, beard: 1 },
    Fanatics: { tunic: '#2f7a4d', skirt: '#efe9d6', legs: '#efe9d6', feet: '#7a5a3c', hat: 'turban', beard: 1, weapon: 'sword' },
    Marines: { tunic: '#2c3e5e', legs: '#232c3f', feet: '#16181c', boots: 1, hat: 'steel', hatCol: '#20252e', weapon: 'gun', pouch: 1 },
    Paratroopers: { tunic: '#66744a', legs: '#4c5a38', feet: '#2a2320', boots: 1, hat: 'steel', hatCol: '#56633e', weapon: 'gun', pack: 2 },
    Explorer: { tunic: '#7f8f5a', legs: '#5a4a35', feet: '#3d2b20', boots: 1, hat: 'wide', weapon: 'staff', pack: 1, scarf: 1 },
    Workers: { tunic: '#b59a66', legs: '#6a5840', feet: '#3d2b20', hat: 'straw', weapon: 'pick', bareArms: 1 },
    Engineers: { tunic: '#d08a2e', legs: '#3d4450', feet: '#2a2320', boots: 1, hat: 'hardhat', weapon: 'hammer', pouch: 1 },
    Migrants: { tunic: '#c9a66b', legs: '#8a6a48', feet: '#7a5a3c', hat: 'straw', weapon: 'staff', pack: 1 },
    Diplomat: { tunic: '#2c3038', skirt: '#2c3038', legs: '#22252b', feet: '#16181c', hat: 'tophat', weapon: 'case', scarf: 1 },
    Spy: { tunic: '#6b5d4c', skirt: '#6b5d4c', legs: '#2e2a26', feet: '#16181c', hat: 'fedora', weapon: 'none', coat: 1 },
    Leader: { tunic: 'team', legs: '#4a3a5a', feet: '#3d2b20', boots: 1, hat: 'crown', beard: 1, weapon: 'sword', cape: 1 },
    'Barbarian Leader': { tunic: '#6b4a32', skirt: '#6b4a32', fur: 1, legs: '#4a3626', feet: '#3d2b20', boots: 1, hat: 'fur', beard: 1, weapon: 'axe', shield: 'hide', bareArms: 1, strap: 1 }
  };
  // Who rides: the rider's own kit, the horse's coat, and a cloth over the horse where there is one
  const RIDERS = {
    Horsemen: { tunic: '#efe6d0', legs: '#4f5a6e', feet: '#3d2b20', boots: 1, hat: 'helm', weapon: 'lance', shield: 'round' },
    Knights: { tunic: '#aab2ba', legs: '#8a929a', feet: '#5c646c', boots: 1, hat: 'greathelm', weapon: 'lance', shield: 'round', armor: 1, horse: '#5a4634', barding: 1 },
    Crusaders: { tunic: '#f2eee2', legs: '#8a929a', feet: '#5c646c', boots: 1, hat: 'greathelm', weapon: 'sword', shield: 'round', trim: 1, horse: '#a09484', barding: 1 },
    Dragoons: { tunic: '#35603f', legs: '#e6e0cf', feet: '#2a2320', boots: 1, hat: 'tricorn', weapon: 'sword', belts: 1 },
    Cavalry: { tunic: '#2f4b7c', legs: '#c9c2ae', feet: '#16181c', boots: 1, hat: 'cap', hatCol: '#1f2a44', weapon: 'sword', belts: 1, horse: '#4a3626' }
  };
  function hat(add, k, y, col) {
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
    else if (k === 'kettle') { add(cut(sph(0, y + 0.6, 0, 5.6), 0, -1, 0, -(y + 0.6)), STEEL, { spec: 0.5 }); add(cone(0, y + 1.2, 0, 0, y + 0.2, 0, 5.4, 7.8), STEEL, { spec: 0.4 }); }
    else if (k === 'greathelm') { add(blend(0.8, cyl(0, y - 3.4, 0.2, 0, y + 3.6, 0.2, 5.5), sph(0, y + 3, 0.2, 5.3)), STEEL, { spec: 0.5, mat: (x, yy, z) => z > 3.6 && abs(yy - (y + 0.6)) < 0.45 && abs(x) < 3.6 ? DARK : z > 4.6 && abs(x) < 0.4 && yy < y + 0.6 ? DARK : null }); add(cone(0, y + 8, 0, 0, y + 12, -1.6, 1.5, 0.6), 'team'); }
    else if (k === 'tricorn') { const c = hexc(col || '#2b2b33'); add(cyl(0, y + 2.6, 0.2, 0, y + 3.3, 0.2, 7.6), c); add(cyl(0, y + 3.3, 0.2, 0, y + 6, 0.2, 4.5), c); [[0, 5.6], [-5.2, -3], [5.2, -3]].forEach(([hx, hz]) => add(ell(hx, y + 4.6, hz + 0.2, 3.4, 1.8, 3.4), c)); add(sph(-3.4, y + 5, 4.4, 1.25), 'team'); }
    else if (k === 'steel') { const c = hexc(col || '#5c6650'); add(cut(sph(0, y + 0.8, 0, 5.9), 0, -1, 0, -(y + 0.4)), c, { spec: 0.15 }); add(cone(0, y + 1, 0, 0, y + 0.3, 0, 5.8, 6.9), c, { spec: 0.15 }); }
    else if (k === 'cap') { const c = hexc(col || '#c94b3f'); add(cyl(0, y + 2.4, 0.1, 0, y + 5.6, 0.1, 4.8), c); add(cyl(0, y + 2.4, 0.1, 0, y + 3.4, 0.1, 4.95), 'team'); add(box(0, y + 2.5, 5.4, 3.2, 0.3, 1.8, 0.3), DARK); }
    else if (k === 'beret') { add(ell(-0.8, y + 4.4, 0, 6, 2, 5.8), hexc(col || '#3f4a2a')); add(sph(-3.6, y + 5, 3.4, 1), 'team'); }
    else if (k === 'turban') { const c = hexc('#f2eedf'); add(blend(1.2, cut(sph(0, y + 2, -0.2, 6), 0, -1, 0, -(y + 0.6)), sph(0, y + 5.4, -0.4, 3.8)), c, { mat: (x, yy, z) => frac((yy + x * 0.5) * 0.9) < 0.14 ? dim(c, 0.84) : null }); add(sph(0, y + 3.2, 5.6, 1.1), 'team'); }
    else if (k === 'tophat') { const c = hexc('#1e2127'); add(cyl(0, y + 3, 0.2, 0, y + 3.6, 0.2, 6.4), c); add(cyl(0, y + 3.6, 0.2, 0, y + 10.6, 0.2, 4.3), c); add(cyl(0, y + 3.6, 0.2, 0, y + 5, 0.2, 4.45), 'team'); }
    else if (k === 'fedora') { const c = hexc(col || '#3d342c'); add(cyl(0, y + 2.8, 0.2, 0, y + 3.4, 0.2, 7.6), c); add(blend(0.9, cyl(0, y + 3.4, 0.2, 0, y + 6.2, 0.2, 4.5), ell(0, y + 6.2, 0.2, 4.4, 1.4, 4.4)), c); add(cyl(0, y + 3.4, 0.2, 0, y + 4.4, 0.2, 4.65), DARK); }
    else if (k === 'hardhat') { const c = hexc('#f0c23a'); add(cut(sph(0, y + 0.8, 0, 5.9), 0, -1, 0, -(y + 0.6)), c, { spec: 0.25 }); add(box(0, y + 0.9, 5, 3.6, 0.35, 2.2, 0.3), c); add(box(0, y + 6.6, 0, 0.7, 0.5, 4.6, 0.3), c); }
    else if (k === 'crown') { add(sub(cyl(0, y + 2.2, 0.2, 0, y + 4.8, 0.2, 5), cyl(0, y + 3, 0.2, 0, y + 6, 0.2, 4.2)), GOLD, { spec: 0.5 }); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; add(cone(Math.sin(a) * 4.6, y + 4.6, 0.2 + Math.cos(a) * 4.6, Math.sin(a) * 4.8, y + 7.4, 0.2 + Math.cos(a) * 4.8, 0.9, 0.3), GOLD, { spec: 0.5 }); } add(sph(0, y + 3.5, 5.2, 0.85), 'team'); }
    else if (k === 'fur') { const c = hexc('#5a3d28'); add(cut(sph(0, y + 0.8, -0.2, 6), 0, -1, 0, -(y + 0.2)), c, { mat: (x, yy, z) => furAt(x, yy, z, c) }); [-1, 1].forEach(sd => add(blend(0.8, cone(sd * 4.6, y + 3.4, 0, sd * 7.6, y + 5.4, 0.4, 1.2, 0.8), cone(sd * 7.6, y + 5.4, 0.4, sd * 8.4, y + 9.4, 1, 0.8, 0.25)), CREAM)); }
    else if (k === 'straw') { add(cyl(0, y + 2.9, 0.2, 0, y + 3.5, 0.2, 10.4), STRAW, { mat: (x, yy, z) => frac(Math.atan2(x, z - 0.2) * 5.1) < 0.16 ? dim(STRAW, 0.82) : null }); add(cone(0, y + 3.5, 0.2, 0, y + 8.4, 0.2, 5, 1.3), STRAW, { mat: (x, yy) => frac(yy * 1.1) < 0.2 ? dim(STRAW, 0.82) : null }); }
  }
  // A man or a woman on foot, or the upper half of one in a saddle
  function figure(add0, d, o = {}) {
    const ph = o.ph, walk = ph != null && !o.seat, own = d.tunic === 'team', tn = own ? 'team' : hexc(d.tunic), lg = hexc(d.legs), feet = hexc(d.feet || '#3d2b20'), sleeve = d.bareArms ? SKIN : tn, hy = 44.4;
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
    add(body, tn, d.quilt ? { mat: (x, y, z) => abs(frac(x / 2.2) - 0.5) < 0.08 || abs(frac(y / 2.6) - 0.5) < 0.07 ? dim(hexc(d.tunic), 0.74) : null } : d.belts ? { mat: (x, y, z) => z > 0 && y > 27 && (abs(x - (y - 32) * 0.62) < 0.75 || abs(x + (y - 32) * 0.62) < 0.75) ? CREAM : null } : d.armor ? { mat: (x, y) => y > 27.2 && y < 37 ? (frac(y / 2.05) < 0.16 ? dim(STEEL, 0.6) : STEEL) : null, spec: 0.3 } : d.trim ? { mat: (x, y, z, T) => y < 27.6 ? T : abs(abs(x) - 2.9) < 0.75 && z > 0 && y > 30 ? lite(BRONZE, 0.1) : null } : null);
    if (d.armor) { add(cut(sph(-6.2, 36.9, 0, 3.3), 0, -1, 0, -35.6), STEEL, { spec: 0.4 }); add(cut(sph(6.2, 36.9, 0, 3.3), 0, -1, 0, -35.6), STEEL, { spec: 0.4 }); }
    const sk = d.skirt ? hexc(d.skirt) : tn, folds = (x, y, z) => 0.2 * Math.sin(Math.atan2(x, z) * 9) * clamp01((26 - y) / 5);
    add(bump(cone(0, 25.6, 0, 0, 18.8, 0, 5.25, 6.7), folds), sk, d.fur ? { mat: (x, y, z) => furAt(x, y, z, sk) } : d.armor ? { mat: (x, y, z) => frac(Math.atan2(x, z) * 9 / (2 * Math.PI)) < 0.5 ? LEATHER : null } : null);
    add(cyl(0, 24.5, 0, 0, 26.3, 0, 5.85), LEATHER); add(sph(0, 25.4, 5.8, 0.9), GOLD, { spec: 0.4 });
    add(cyl(0, 26.3, 0, 0, 27.2, 0, 5.62), 'team'); add(box(-2.5, 21.9, 5.9, 1.3, 3.2, 0.4, 0.3), 'team');
    if (d.coat) add(cut(bump(cone(0, 27, 0, 0, 12.5, 0, 5.6, 7.6), (x, y, z) => 0.18 * Math.sin(Math.atan2(x, z) * 7)), 0, 0, 1, 6.2), hexc(d.tunic));
    if (d.cape) add(cut(bump(cone(0, 39, -1.4, 0, 12, -3, 5.6, 8.4), (x, y, z) => 0.22 * Math.sin(x * 2.1)), 0, 0, 1, 0.6), 'team-');
    if (d.pouch) add(box(-4.6, 24.2, 3.6, 1.5, 1.7, 1.4, 0.6), LEATHER);
    if (d.strap) add(cap(-4.6, 37.4, 1.4, 4.7, 26.6, 2.6, 1.35), hexc('#6b4a32'), { mat: (x, y, z) => furAt(x, y, z, hexc('#6b4a32')) });
    add(cap(0, 38.2, 0, 0, 40.4, 0.2, 1.9), SKIN);
    if (d.scarf) { add(cyl(0, 38.3, 0.2, 0, 40, 0.2, 3.3), 'team'); add(cone(0.6, 38.6, 3.2, 1.6, 34.6, 4, 1.5, 0.5), 'team'); }
    if (d.cloak) { const g = hexc('#4d7a3e'); add(cut(bump(cone(0, 39, -1.4, 0, 21, -2.6, 5.6, 7.6), (x, y, z) => 0.22 * Math.sin(x * 2.1)), 0, 0, 1, 1.2), g); add(blend(1.4, sph(-5.2, 37.2, 0, 3.4), sph(5.2, 37.2, 0, 3.4), sph(0, 38.4, -0.6, 4.2)), g); }
    add(blend(1.5, sph(0, hy + 0.3, 0.2, 4.75), sph(0, hy - 2, 1.3, 3.5), sph(0, hy - 0.7, 4.9, 0.95)), SKIN);
    add(sph(-4.65, hy - 0.2, 0.1, 1.05), SKIN); add(sph(4.65, hy - 0.2, 0.1, 1.05), SKIN);
    add(sph(-1.8, hy + 0.5, 4.35, 0.64), DARK); add(sph(1.8, hy + 0.5, 4.35, 0.64), DARK);
    add(cut(sph(0, hy + 1, -0.9, 5), 0, 0, 1, 2.3), HAIR);
    if (d.beard) add(cut(cut(sph(0, hy - 2.1, 1.7, 3.8), 0, 1, 0, hy - 1), 0, 0, -1, -1.2), HAIR);
    hat(add, d.hat, hy, d.hatCol);
    if (d.pack) {
      add(box(0, 31.5, -5.9, 4, 5.6, 2.4, 1.5), d.pack === 2 ? CREAM : TAN, { mat: (x, y) => abs(y - 33.5) < 0.4 ? LEATHER : null }); add(cap(-4.3, 38.8, -5.5, 4.3, 38.8, -5.5, 2.05), CREAM, { mat: x => abs(abs(x) - 2.6) < 0.35 ? LEATHER : null });
      add(cap(-3.6, 37.6, -3.4, -3.9, 30, 3.9, 0.75), LEATHER); add(cap(3.6, 37.6, -3.4, 3.9, 30, 3.9, 0.75), LEATHER);
      add(box(4.9, 24.4, 3.2, 1.4, 1.8, 1.5, 0.6), LEATHER);
    }
    if (d.quiver) { add(cone(2.8, 26.6, -4.6, -1.8, 41.4, -5, 1.4, 1.75), LEATHER); [[-2.1, 0], [-1.2, -0.7], [-2.9, -0.5]].forEach(([x, z]) => { add(cap(x, 41.6, -5 + z, x - 0.7, 46.4, -5.2 + z, 0.3), WOOD); add(sph(x - 0.75, 46, -5.2 + z, 0.75), 'team'); }); }
    const arm = (s, e, h, bare) => { add(cone(s * 5.9, 36.4, 0, e[0], e[1], e[2], 2.2, 1.85), bare ? SKIN : sleeve === 'team' ? 'team-' : sleeve); add(cone(e[0], e[1], e[2], h[0], h[1], h[2], 1.75, 1.45), SKIN); add(sph(h[0], h[1], h[2], 1.8), SKIN); };
    // An arm that carries nothing swings against the leg on its side
    const swing = s => { const a = walk ? -Math.sin((ph || 0) + (s < 0 ? 0 : Math.PI)) * 0.5 : 0, e = [s * 7.1, 36.4 - Math.cos(a) * 6.3, Math.sin(a) * 6.3], f = a + 0.32; return [e, [s * 7, e[1] - Math.cos(f) * 5.6, e[2] + Math.sin(f) * 5.6]]; };
    const w = d.weapon;
    if (w === 'bow') {
      arm(-1, [-6.8, 33, 5], [-6.8, 32, 10.8]); add(cyl(-6.8, 31.2, 7.4, -6.8, 32.6, 9.4, 1.75), LEATHER);
      [[46, 8.4, 39.6, 12.3], [39.6, 12.3, 32, 13.4], [32, 13.4, 24.4, 12.3], [24.4, 12.3, 18, 8.4]].forEach(q => add(cap(-6.8, q[0], q[1], -6.8, q[2], q[3], 0.8), WOOD));
      add(cap(-6.8, 46, 8.4, -6.8, 18, 8.4, 0.22), DARK); add(cyl(-6.8, 30.6, 13.3, -6.8, 33.4, 13.3, 1.05), LEATHER);
      arm(1, [7, 31.5, 2.2], [3.2, 32, 6.4]);
    } else if (w === 'none' || w === 'case') {
      // Nothing to fight with: both arms swing, and one may carry a case
      const q = swing(1), r2 = swing(-1); arm(1, q[0], q[1]); arm(-1, r2[0], r2[1]);
      if (w === 'case') { const h = q[1]; add(at(h[0] + 0.4, h[1] - 4.2, h[2], 0, box(0, 0, 0, 1.1, 2.9, 3.7, 0.5)), hexc('#6b4526'), { mat: (x, y) => abs(y - (h[1] - 3.4)) < 0.28 ? GOLD : null }); add(cap(h[0] + 0.4, h[1] - 1.6, h[2] - 1.2, h[0] + 0.4, h[1] - 1.6, h[2] + 1.2, 0.4), DARK); }
    } else {
      arm(1, [7.6, 30.6, 1.3], [7.8, 27.6, 4.8], d.bareArms);
      if (w === 'spear') { add(cap(7.8, 1, 4.8, 7.8, 56, 4.8, 0.8), WOOD); add(cone(7.8, 56, 4.8, 7.8, 62.5, 4.8, 1.6, 0.15), STEEL, { spec: 0.6 }); add(cone(7.8, 1.4, 4.8, 7.8, -0.4, 4.8, 0.95, 0.3), BRONZE); }
      else if (w === 'lance') { add(cap(7.8, 8, 4.8, 7.8, 57, 4.8, 0.75), WOOD); add(cone(7.8, 57, 4.8, 7.8, 63.5, 4.8, 1.5, 0.15), STEEL, { spec: 0.6 }); add(at(7.8, 0, 4.8, -0.5, box(0, 53, -3.6, 0.28, 2.6, 3.4, 0.2)), 'team', { mat: (x, y, z, T) => abs(y - 53) < 0.8 ? lite(T, 0.6) : null }); }
      else if (w === 'pike') { add(cap(7.8, 1, 4.8, 7.8, 57, 4.8, 0.8), WOOD); add(cone(7.8, 57, 4.8, 7.8, 63, 4.8, 1.5, 0.15), STEEL, { spec: 0.6 }); add(at(7.8, 0, 4.8, -0.5, box(0, 52.4, -3, 0.28, 2.2, 2.8, 0.2)), 'team'); }
      else if (w === 'musket' || w === 'gun') {
        // Carried at the shoulder: the butt by the hand, the barrel up past the head
        add(cone(7.4, 23.6, 3.4, 8.2, 31, 5.4, 1.5, 0.95), hexc('#5a3d24')); add(cap(8.2, 31, 5.4, 9.6, 49, 9.6, 0.72), w === 'gun' ? hexc('#33373d') : hexc('#4a4038'), { spec: 0.3 });
        if (w === 'musket') add(cone(9.6, 49, 9.6, 10.1, 55.5, 11.2, 0.5, 0.12), STEEL, { spec: 0.7 }); else add(box(8.6, 34.6, 6.9, 0.8, 1.6, 0.9, 0.3), hexc('#33373d'));
      }
      else if (w === 'axe') { add(cap(7.8, 23, 4.8, 9.2, 45, 8.6, 0.85), WOOD); add(at(9.1, 0, 8.4, 0.35, box(0, 42.6, 2.6, 0.4, 3.4, 2.6, 0.3)), STEEL, { spec: 0.6 }); }
      else if (w === 'hammer') { add(cap(7.8, 23, 4.8, 8.8, 43, 7.8, 0.85), WOOD); add(at(8.8, 0, 7.8, 0, box(0, 43.6, 0.4, 1.5, 1.5, 3.1, 0.5)), hexc('#7f8890'), { spec: 0.4 }); }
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
  // The same builder somewhere else: moved over the ground, or raised and lowered
  const moved = (add, dx, dz) => (f, col, o) => add(at(dx, 0, dz, 0, f), col, o && o.mat ? Object.assign({}, o, { mat: (x, y, z, T) => o.mat(x - dx, y, z - dz, T) }) : o);
  const raised = (add, dy) => !dy ? add : (f, col, o) => add(at(0, dy, 0, 0, f), col, o && o.mat ? Object.assign({}, o, { mat: (x, y, z, T) => o.mat(x, y - dy, z, T) }) : o);
  // Four legs that trot: the pairs on a diagonal move together
  function quadLegs(add, ph, col, dark, q) {
    const walk = ph != null;
    [[-1, 0, 1], [1, Math.PI, 1], [-1, Math.PI, 0], [1, 0, 0]].forEach(([s, off, front]) => {
      const p = (ph || 0) + off, a = walk ? Math.sin(p) * q.swing : 0, lift = walk ? max(0, Math.cos(p)) : 0;
      const bent = q.straight ? 0 : 1, k2 = q.thick || 0.56;
      const x = s * q.x, y0 = q.y - q.drop, z0 = front ? q.zf : q.zb, up = (front ? 0 : -0.28 * bent) + a + lift * (front ? 0.35 : 0.2), lo = (front ? 0 : 0.22 * bent) + a - lift * (front ? 1.1 : 0.85);
      const ky = y0 - Math.cos(up) * q.up, kz = z0 + Math.sin(up) * q.up, fy = ky - Math.cos(lo) * q.lo, fz = kz + Math.sin(lo) * q.lo;
      add(cone(x, y0, z0, x, ky, kz, front || q.straight ? q.r : q.r * 1.3, q.r * max(0.62, k2)), col);
      add(cone(x, ky, kz, x, fy, fz, q.r * k2, q.r * k2 * 0.8), dark); add(sph(x, fy, fz, q.r * k2), dark);
      add(cone(x, fy - 0.3, fz + 0.1, x, fy - 2.1 + Math.sin(lo) * 0.9, fz + 0.5, q.r * (k2 + 0.04), q.r * (k2 + 0.22)), q.foot || DARK);
    });
  }
  function horseModel(d, ph) {
    const P = [], add = (f, col, o) => P.push(Object.assign({ f, col }, o));
    horse(add, d, ph, true);
    return { prims: P, yaw: Math.PI / 4, r: 52, cy: 38, reach: 36, ring: 22, scale: 1.2 };
  }
  // A horse; with a rider it is saddled and carries the owner's cloth
  function horse(add0, d, ph, ridden) {
    const hc = hexc(d.horse || '#8a5a34'), hd = dim(hc, 0.45), walk = ph != null;
    const drop = walk ? 16.2 * (1 - Math.cos(Math.sin(ph) * 0.42)) : 0, sway = walk ? Math.sin(ph) * 1.6 : 0, nod = walk ? Math.sin(ph * 2) * 0.5 : 0;
    quadLegs(add0, ph, hc, hd, { x: 3.3, y: 20.6, zf: 7.6, zb: -8.2, up: 8.6, lo: 7.6, r: 2.5, swing: 0.42, drop });
    const add = (f, col, o) => add0(drop ? at(0, -drop, 0, 0, f) : f, col, o && o.mat && drop ? Object.assign({}, o, { mat: (x, y, z, T) => o.mat(x, y + drop, z, T) }) : o);
    // The body, the neck and the head run into one another like flesh, not like joined toys
    add(blend(2.6, ell(0, 23.5, -0.5, 5.7, 5.9, 9.8), sph(0, 23.8, 7.4, 6.1), sph(0, 24.3, -8.6, 6.4), cone(0, 26.5, 9, 0, 38.5 + nod, 14.8, 4.7, 2.9), blend(1.2, cone(0, 40 + nod, 14.6, 0, 35.2 + nod, 21.8, 3, 1.9), sph(0, 37.2 + nod, 16.2, 2.7))), hc, { mat: (x, y, z) => z > 19.6 && y < 38.5 ? hd : null });
    add(bump(cap(0, 30.5, 5.4, 0, 41.8 + nod, 11.6, 1.6), (x, y, z) => 0.2 * Math.sin(y * 2.6)), hd); add(sph(0, 41.6 + nod, 15, 1.4), hd);
    add(cone(-1.6, 41.6 + nod, 13.6, -2, 45 + nod, 13, 0.95, 0.3), hc); add(cone(1.6, 41.6 + nod, 13.6, 2, 45 + nod, 13, 0.95, 0.3), hc);
    add(sph(-2.35, 38.6 + nod, 18, 0.62), DARK); add(sph(2.35, 38.6 + nod, 18, 0.62), DARK);
    add(blend(1.4, cone(0, 25.8, -14.6, 0, 16.5, -19, 1.9, 1.6), cone(0, 16.5, -19, sway, 7.5, -18.2, 1.6, 0.6)), hd);
    if (!ridden) return;
    if (d.barding) {
      // A cloth to the knees over the whole horse, in the owner's colour, with a pale hem
      add(cut(bump(blend(2.4, ell(0, 23, -0.5, 6.4, 7.4, 10.6), sph(0, 23.4, 7.6, 6.8), sph(0, 23.8, -8.8, 7.1), cone(0, 26.5, 9, 0, 34, 12.6, 5.3, 4)), (x, y, z) => 0.2 * Math.sin(z * 1.9) * clamp01((22 - y) / 5)), 0, -1, 0, -15.6), 'team', { mat: (x, y, z, T) => y < 17.4 ? lite(T, 0.6) : null });
    } else add(cut(ell(0, 23.6, -1.5, 6.3, 6.5, 5.8), 0, -1, 0, -21.2), 'team', { mat: (x, y, z, T) => abs(z + 1.5) > 4.5 || y < 22.4 ? lite(T, 0.6) : null });
    add(cut(cyl(0, 23.5, -1.3, 0, 23.5, -0.3, 6.45), 0, 1, 0, 21.4), LEATHER);
    add(ell(0, 29.7, -1.6, 3.7, 1.5, 4.9), LEATHER); add(sph(0, 30.7, 2.8, 1.3), LEATHER); add(sph(0, 31, -5.8, 1.7), LEATHER);
    [-1, 1].forEach(s => add(cap(s * 1.7, 36.4 + nod, 19.4, s * 3.4, 37.6, 3, 0.3), LEATHER));
    add(cyl(0, 36.9 + nod, 18.2, 0, 36.2 + nod, 19.4, 2.55), LEATHER);
    figure(add, d, { seat: 1, oy: 6.2, oz: -1.6 });
  }
  // A wheel of any size: spoked wood, solid planks, or a tyre on steel spokes
  function wheel(add, x, z, turn, r = 5.9, o = {}) {
    const y = r, rim = o.tyre ? RUBBER : WOOD, in2 = o.tyre ? SLATE : DWOOD;
    if (o.solid) { add(cyl(x - 0.7, y, z, x + 0.7, y, z, r), WOOD, { mat: (px, py, pz) => { const a = py - y, b = pz - z, t = Math.atan2(a, b) + turn * 5; return a * a + b * b > r * r * 0.72 ? DWOOD : abs(Math.cos(t) * a - Math.sin(t) * b) < 0.3 || abs(Math.sin(t) * a + Math.cos(t) * b) < 0.3 ? DWOOD : null; } }); add(cyl(x - 1, y, z, x + 1, y, z, r * 0.24), DWOOD); return; }
    add(sub(cyl(x - 0.6, y, z, x + 0.6, y, z, r), cyl(x - 1.2, y, z, x + 1.2, y, z, r * 0.8)), rim, o.tyre ? null : { mat: (px, py, pz) => frac(Math.atan2(py - y, pz - z) * 2.5 / Math.PI + turn) < 0.08 ? DWOOD : null });
    for (let i = 0; i < 5; i++) { const a = turn + i * Math.PI * 0.4; add(cap(x, y, z, x, y + Math.sin(a) * r * 0.83, z + Math.cos(a) * r * 0.83, r * 0.076), in2); }
    add(cyl(x - 1.1, y, z, x + 1.1, y, z, r * 0.23), in2);
  }
  function wagonModel(ph, open) {
    const P = [], add = (f, col, o) => P.push(Object.assign({ f, col }, o)), ox = hexc('#96683f'), od = hexc('#5a3a22'), walk = ph != null;
    // The wheels turn by one spoke over a stride, so that the last frame leads into the first
    const turn = walk ? -ph * 0.2 : 0, drop = walk ? 12.4 * (1 - Math.cos(Math.sin(ph) * 0.3)) : 0, nod = walk ? Math.sin(ph * 2) * 0.4 : 0;
    [[-7.6, -15.6], [7.6, -15.6], [-7.6, -3.4], [7.6, -3.4]].forEach(([x, z]) => wheel(add, x, z, turn));
    add(cap(-7.6, 5.9, -15.6, 7.6, 5.9, -15.6, 0.6), DWOOD); add(cap(-7.6, 5.9, -3.4, 7.6, 5.9, -3.4, 0.6), DWOOD);
    add(box(0, 10.6, -9.5, 6.7, 2.7, 10.5, 0.5), WOOD, { mat: (x, y) => frac(y / 1.75 + 0.2) < 0.13 ? DWOOD : null });
    add(box(0, 13.6, -9.5, 6.95, 0.45, 10.75, 0.3), DWOOD);
    // The canvas: hoops show through it, and the two ends are open and dark
    if (open) {
      // The caravan: bales and jars and a chest under a cloth of the owner's colour
      add(box(0, 16.6, -13.6, 5.2, 2.6, 4.8, 1.4), 'team', { mat: (x, y, z, T) => abs(frac((x + z) / 2.6) - 0.5) < 0.1 ? lite(T, 0.6) : null });
      add(box(-2.6, 15.6, -5.4, 2.4, 1.8, 2.6, 0.4), WOOD, { mat: (x, y) => abs(y - 15.6) < 0.3 ? GOLD : null }); add(blend(0.8, sph(3, 16, -5.4, 2.3), cyl(3, 17.6, -5.4, 3, 19.2, -5.4, 1)), hexc('#b9703f'));
      add(cap(-4.6, 15.4, -1.4, 4.6, 15.4, -1.4, 1.5), TAN, { mat: x => abs(abs(x) - 2.6) < 0.3 ? LEATHER : null });
    } else add(cut(cut(bump(cap(0, 14.6, -17.2, 0, 14.6, -1.8, 7.6), (x, y, z) => 0.26 * Math.pow(Math.cos((z + 9.5) * 1.02), 8)), 0, -1, 0, -13.9), 0, 0, 1, -1.4), CREAM, { mat: (x, y, z, T) => z > -1.6 ? hexc('#4a3a2c') : abs(z + 9.5) < 2.2 ? T : frac(y * 0.9 + noise(x, y, z) * 0.6) < 0.1 ? dim(CREAM, 0.9) : null });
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
  function townModel(band, capital, walls) {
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
    add(blend(1.2, cone(-25, 0, 8, -25, 4.6, 8, 3.4, 2.2), sph(-25, 5.4, 8, 2.2)), STRAW, { mat: (px, py, pz) => dim(STRAW, 0.8 + noise(px * 1.2, py * 3, pz * 1.2) * 0.4) });
    [[17, 18, 2.6], [20.4, 16.4, 2.2]].forEach(([bx, bz, bh]) => add(cyl(bx, 0, bz, bx, bh * 1.7, bz, 1.5), WOOD, { mat: (px, py) => abs(frac(py / 1.5) - 0.5) < 0.1 ? DARK : null }));
    for (let i = 0; i < 4; i++) { const fx = -32 + i * 4.4, fz = 4 - i * 4.4; add(cap(fx, 0, fz, fx, 3.4, fz, 0.42), DWOOD); if (i < 3) { add(cap(fx, 2.7, fz, fx + 4.4, 2.7, fz - 4.4, 0.26), WOOD); add(cap(fx, 1.5, fz, fx + 4.4, 1.5, fz - 4.4, 0.26), WOOD); } }
    if (band >= 2) { house(add, 22, -2, 5.5, 7.1, 7.2, 5.6); house(add, -24, -12, 5.5, 7.1, 7.4, 5.8, { a: -Q, thatch: 1 }); }
    if (band >= 3) {
      // The tower: laid stone, a crown of battlements and a pointed roof of slate
      add(cyl(17, 0, -18, 17, 24, -18, 5), STONE, { mat: (px, py, pz) => abs(py - 15) < 1.5 && abs(frac(Math.atan2(px - 17, pz + 18) * 2 / Math.PI + 0.12) - 0.5) < 0.06 ? DARK : stoneAt(Math.atan2(px - 17, pz + 18) * 5, py, hexc('#b3a88f')) });
      add(cyl(17, 23, -18, 17, 24.6, -18, 5.7), dim(STONE, 0.9));
      for (let i = 0; i < 8; i++) { const a = i * Q + 0.2; add(at(17 + Math.sin(a) * 5, 0, -18 + Math.cos(a) * 5, a, box(0, 25.8, 0, 1.1, 1.2, 0.8)), hexc('#b3a88f')); }
      add(bump(cone(17, 25, -18, 17, 35.5, -18, 4.6, 0.3), (px, py) => 0.12 * Math.sin(py * 4.6)), hexc('#3e7f86'), { mat: (px, py) => frac(py * 0.73) < 0.2 ? dim(hexc('#3e7f86'), 0.75) : null });
      house(add, -5, 23, 5.1, 6.6, 6.8, 5.2, { thatch: 1 }); house(add, 33, -11, 5.1, 6.5, 6.8, 5.2, { a: -Q });
      // A market stall under an awning striped in the owner's colour
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([u, v]) => add(at(-14, 0, -24, Q, cap(u * 3.6, 0, v * 2.4, u * 3.6, 5.6, v * 2.4, 0.32)), DWOOD));
      add(at(-14, 0, -24, Q, roof(0, 5.4, 0, 3, 4.4, 1.5)), 'team', { mat: (px, py, pz, T) => frac((px - pz) * 0.36) < 0.5 ? CREAM : null }); add(at(-14, 0, -24, Q, box(0, 2.2, 0, 2.2, 0.3, 3.4)), WOOD);
      [[-1.2, hexc('#c9443a')], [0.4, hexc('#e0a03c')], [1.8, hexc('#7fa64a')]].forEach(([v, col]) => add(at(-14, 0, -24, Q, sph(0, 3.1, v * 1.5, 0.95)), col));
    }
    if (walls) {
      // A wall of laid stone along the two near edges of the tile, a tower at each corner and a gate
      const wc = hexc('#b3a88f'), ends = [[-42, 4], [0, 44], [42, 4]];
      for (let k = 0; k < 2; k++) {
        const [x0, z0] = ends[k], [x1, z1] = ends[k + 1], L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ca = Math.cos(a), sa = Math.sin(a);
        const along = (px, pz) => (px - cx) * sa + (pz - cz) * ca;
        add(at(cx, 0, cz, a, box(0, 3.3, 0, 0.95, 3.3, L / 2)), wc, { mat: (px, py, pz) => { const t = along(px, pz); return k === 1 && abs(t) < 2.3 && py < 4.6 - t * t * 0.28 ? hexc('#3a2a1e') : stoneAt(t, py, wc); } });
        for (let t = -L / 2 + 4.4; t < L / 2 - 3.6; t += 3.2) add(at(cx, 0, cz, a, box(0, 7.3, t, 1.05, 0.8, 0.95)), wc, { mat: (px, py, pz) => stoneAt(along(px, pz), py, wc) });
      }
      ends.forEach(([x, z]) => {
        add(cyl(x, 0, z, x, 10.4, z, 3.3), wc, { mat: (px, py, pz) => stoneAt(Math.atan2(px - x, pz - z) * 3.3, py, wc) });
        add(cyl(x, 9.8, z, x, 11.2, z, 3.9), dim(wc, 0.9));
        for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3; add(at(x + Math.sin(a) * 3.3, 0, z + Math.cos(a) * 3.3, a, box(0, 12.2, 0, 0.9, 1, 0.7)), wc); }
      });
    }
    return { prims: P, yaw: 0, r: 58, cy: 12, reach: 47, scale: 1.26 };
  }


  /* ---------- Carts, beasts and engines of war ---------- */
  const OLIVE = hexc('#6f7a52'), IRON = hexc('#3a3a3c'), RUBBER = hexc('#2a2a2c'), GREY = hexc('#8f979e'), SLATE = hexc('#5c646c'), GLASS = hexc('#9fc3d6'), WHITE = hexc('#e8e6de');
  const newModel = () => { const P = []; return [P, (f, col, o) => P.push(Object.assign({ f, col }, o))]; };
  // A flag on a staff: the cloth is the owner's colour with a pale band
  function flag(add, x, y0, z, h, w = 5.4) {
    add(cap(x, y0, z, x, y0 + h, z, 0.4), DWOOD);
    add(at(x, 0, z, 0.5, box(w / 2 + 0.3, y0 + h - 1.9, 0, w / 2, 1.8, 0.2)), 'team', { mat: (px, py, pz, T) => abs(py - (y0 + h - 1.9)) < 0.55 ? lite(T, 0.7) : null });
  }
  function chariotModel(ph) {
    const [P, add] = newModel(), walk = ph != null, turn = walk ? -ph * 0.2 : 0;
    horse(moved(add, -4.7, 17), { horse: '#6f4a2c' }, ph, false); horse(moved(add, 4.7, 17), { horse: '#8a5a34' }, ph, false);
    wheel(add, -8.4, -8, turn, 6.6); wheel(add, 8.4, -8, turn, 6.6); add(cap(-8.4, 6.6, -8, 8.4, 6.6, -8, 0.6), DWOOD);
    add(box(0, 7.4, -8.6, 6.4, 0.6, 5.2, 0.3), WOOD);
    // The breastwork: a curved front in the owner's colour under a gilded rail
    add(cut(sub(cyl(0, 7.6, -7.6, 0, 16.6, -7.6, 6.9), cyl(0, 7, -7.6, 0, 17.2, -7.6, 6.1)), 0, 0, -1, 8.6), 'team', { mat: (x, y, z, T) => y > 15.5 ? GOLD : abs(y - 11.6) < 0.55 ? lite(T, 0.6) : null });
    add(cap(0, 8, -3, 0, 28.6, 21.5, 0.7), WOOD); add(cap(-8, 29.4, 21.5, 8, 29.4, 21.5, 0.75), WOOD);
    [-1, 1].forEach(s => add(cap(s * 1.6, 25, -5, s * 4.7, 36.6, 35.6, 0.24), LEATHER));
    figure(add, { tunic: '#efe6d0', legs: '#dba87e', feet: '#7a5a3c', hat: 'helm', weapon: 'spear', bareArms: 1, trim: 1 }, { oy: 7.8, oz: -9.4 });
    return { prims: P, yaw: Math.PI / 4, r: 60, cy: 32, reach: 50, ring: 27, scale: 1.05 };
  }
  function elephantModel(ph) {
    const [P, add0] = newModel(), ec = hexc('#8f8b86'), ed = dim(ec, 0.72), walk = ph != null;
    const drop = walk ? 19 * (1 - Math.cos(Math.sin(ph) * 0.26)) : 0, nod = walk ? Math.sin(ph * 2) * 0.5 : 0, sw = walk ? Math.sin(ph) : 0;
    quadLegs(add0, ph, ec, ec, { x: 5.4, y: 22, zf: 8.5, zb: -9.5, up: 10, lo: 9, r: 3.9, swing: 0.26, drop, thick: 0.86, straight: 1, foot: ed });
    const add = raised(add0, -drop), skin = (x, y, z) => dim(ec, 0.86 + noise(x * 0.5, y * 1.6, z * 0.5) * 0.28);
    add(blend(3, ell(0, 28.5, -1, 8.8, 9, 13.5), sph(0, 30, 9, 8.2), sph(0, 28.5, -10, 8.6), sph(0, 33 + nod, 15.5, 7), sph(0, 37 + nod, 14.5, 4.6)), ec, { mat: skin });
    [-1, 1].forEach(s => {
      add(ell(s * 8.6, 32 + nod, 12.5, 1.1, 6.6, 5.4), ed);
      add(blend(0.8, cone(s * 3.4, 27 + nod, 20.5, s * 4.8, 21 + nod, 26, 1.3, 0.9), cone(s * 4.8, 21 + nod, 26, s * 4.2, 21.5 + nod, 30.5, 0.9, 0.25)), CREAM, { spec: 0.3 });
      add(sph(s * 5.2, 34 + nod, 20.3, 0.8), DARK);
    });
    add(blend(1.6, cone(0, 30 + nod, 21, 0, 19 + nod, 24.5, 3.4, 2.5), cone(0, 19 + nod, 24.5, 0, 9, 23.5 + sw, 2.5, 1.7), cone(0, 9, 23.5 + sw, 0, 5.5, 26.5 + sw, 1.7, 1.2)), ec, { mat: skin });
    add(cone(0, 30, -14.5, sw, 16, -16.5, 1.1, 0.5), ed); add(sph(sw, 15.2, -16.6, 1.2), DARK);
    add(cut(ell(0, 28.8, -1.5, 9.4, 9.6, 9), 0, -1, 0, -24), 'team', { mat: (x, y, z, T) => y < 25.6 || abs(z + 1.5) > 7.6 ? GOLD : abs(frac(z / 4) - 0.5) + abs(frac(y / 4) - 0.5) < 0.18 ? lite(T, 0.6) : null });
    // The howdah: a box of wood on the cloth, its panels in the owner's colour, and an archer in it
    add(box(0, 40.4, -2, 6, 2.6, 7.4, 0.5), 'team', { mat: (x, y, z) => y > 42.2 || y < 38.6 || abs(abs(z + 2) - 3.7) < 0.5 ? WOOD : null });
    figure(add, { tunic: '#efe6d0', legs: '#dba87e', feet: '#7a5a3c', hat: 'turban', beard: 1, weapon: 'bow', quiver: 1 }, { oy: 19, oz: -2 });
    return { prims: P, yaw: Math.PI / 4, r: 62, cy: 34, reach: 46, ring: 26, scale: 1 };
  }
  // Things on wheels that are pulled or pushed into place: a catapult, and the guns of three ages
  function gunModel(kind, ph) {
    const [P, add] = newModel(), walk = ph != null, turn = walk ? -ph * 0.2 : 0;
    if (kind === 'catapult') {
      [[-7.6, -8], [7.6, -8], [-7.6, 8], [7.6, 8]].forEach(([x, z]) => wheel(add, x, z, turn, 4.4, { solid: 1 }));
      [-5.6, 5.6].forEach(x => { add(box(x, 6.6, 0, 1, 1, 12, 0.3), WOOD); add(cap(x, 7, 3, x, 21, 1.5, 1), WOOD); add(cap(x, 7.4, -6.4, x, 19.4, 1.2, 0.7), DWOOD); });
      add(box(0, 6.6, 10, 5.6, 0.8, 0.9, 0.3), WOOD); add(box(0, 6.6, -10.6, 5.6, 0.8, 0.9, 0.3), WOOD);
      add(cap(-6.4, 21, 1.5, 6.4, 21, 1.5, 1.4), LEATHER);
      add(cyl(-6, 8.4, 3.4, 6, 8.4, 3.4, 1.8), hexc('#c9b48a'), { mat: (x) => frac(x / 0.9) < 0.3 ? hexc('#9a8660') : null });
      add(cone(0, 8.4, 3.4, 0, 13.6, -15, 1.15, 0.8), WOOD);
      add(sub(sph(0, 14.5, -16.5, 3), sph(0, 15.8, -16.5, 2.5)), DWOOD); add(sph(0, 15.4, -16.5, 2.1), STONE, { mat: (x, y, z) => dim(STONE, 0.8 + noise(x * 2, y * 2, z * 2) * 0.4) });
      add(cyl(-5, 8.6, -10.6, 5, 8.6, -10.6, 1.3), DWOOD); add(cap(0, 9.4, -10.6, 0, 13, -14.4, 0.3), hexc('#c9b48a'));
      flag(add, 5.6, 7, 11.4, 21);
      return { prims: P, yaw: Math.PI / 4, r: 46, cy: 14, reach: 38, ring: 19, scale: 1.45 };
    }
    if (kind === 'cannon') {
      wheel(add, -6.6, 1, turn, 6.6); wheel(add, 6.6, 1, turn, 6.6); add(cap(-6.6, 6.6, 1, 6.6, 6.6, 1, 0.7), DWOOD);
      // The carriage is painted in the owner's colour, as carriages were
      [-2.5, 2.5].forEach(x => add(box(x, 7.8, -2.4, 0.8, 1.7, 7.2, 0.4), 'team'));
      add(cone(0, 7, -8, 0, 1.6, -17.5, 2, 1.3), 'team-');
      add(cone(0, 10.7, -7, 0, 12.8, 14.5, 2.45, 1.8), BRONZE, { spec: 0.5, mat: (x, y, z) => abs(z + 3) < 0.5 || abs(z - 4.5) < 0.5 || z > 13.4 ? dim(BRONZE, 0.7) : null });
      add(cyl(0, 12.7, 13.8, 0, 12.85, 15, 2.2), BRONZE, { spec: 0.5 }); add(sph(0, 10.5, -8.4, 1.55), BRONZE, { spec: 0.5 });
      [[9.4, 1.7, -9.4], [11.8, 1.7, -7.8], [9.6, 1.7, -6.4], [10.4, 4.2, -7.9]].forEach(q => add(sph(q[0], q[1], q[2], 1.7), IRON, { spec: 0.4 }));
      return { prims: P, yaw: Math.PI / 4, r: 40, cy: 10, reach: 34, ring: 17, scale: 1.5 };
    }
    if (kind === 'artillery') {
      wheel(add, -7.2, 1, turn, 5.8, { tyre: 1 }); wheel(add, 7.2, 1, turn, 5.8, { tyre: 1 }); add(cap(-7.2, 5.8, 1, 7.2, 5.8, 1, 0.7), SLATE);
      add(box(0, 11.4, 3.4, 7.2, 4.4, 0.4, 0.3), OLIVE, { mat: (x, y, z, T) => abs(y - 13.8) < 0.8 ? T : abs(x) < 1.5 && y > 9.6 && y < 13 ? DARK : null });
      add(cyl(0, 11.4, -3, 0, 13.6, 19, 0.95), IRON, { spec: 0.3 }); add(cyl(0, 10.2, -3, 0, 11.4, 9, 0.85), SLATE, { spec: 0.2 });
      add(box(0, 10.8, -3.6, 1.7, 1.6, 2, 0.5), IRON, { spec: 0.2 }); add(box(0, 8, -0.4, 2.6, 1.4, 3.4, 0.5), OLIVE);
      [-1, 1].forEach(s => { add(cone(s * 1.6, 7.6, -2.6, s * 6.4, 1.5, -16.5, 1.3, 1), OLIVE); add(box(s * 6.4, 1.5, -17, 1.6, 1.5, 0.35, 0.2), SLATE); });
      return { prims: P, yaw: Math.PI / 4, r: 42, cy: 10, reach: 34, ring: 17, scale: 1.5 };
    }
    // The howitzer: a short thick barrel that looks at the sky
    wheel(add, -7.6, 0, turn, 6.4, { tyre: 1 }); wheel(add, 7.6, 0, turn, 6.4, { tyre: 1 }); add(cap(-7.6, 6.4, 0, 7.6, 6.4, 0, 0.8), SLATE);
    add(box(0, 8.6, -1, 3.4, 2, 4.6, 0.6), OLIVE); [-1, 1].forEach(s => add(box(s * 4.8, 11, 1.6, 1.3, 3.6, 0.35, 0.3), OLIVE));
    add(cone(0, 10.6, -4, 0, 21.4, 9.6, 2.5, 2.1), IRON, { spec: 0.3, mat: (x, y, z, T) => abs(z - 3.4) < 1.1 ? T : null }); add(cyl(0, 20.6, 8.6, 0, 22.4, 10.8, 2.7), SLATE, { spec: 0.3 });
    add(cyl(0, 9.6, -5.4, 0, 12.2, -2.2, 1.9), SLATE, { spec: 0.2 });
    add(box(0, 4.4, -10.6, 1.5, 1.2, 7.4, 0.5), OLIVE); add(box(0, 1.6, -18.4, 3.4, 1.6, 0.4, 0.2), SLATE);
    return { prims: P, yaw: Math.PI / 4, r: 44, cy: 12, reach: 34, ring: 17, scale: 1.5 };
  }
  // A wheel of a motor: a tyre round a steel disc, with a mark that shows it turning
  function tyre(add, x, z, r, turn) {
    const s = x < 0 ? -1 : 1;
    add(cyl(x - 1.2, r, z, x + 1.2, r, z, r), RUBBER, { mat: (px, py, pz) => { const a = py - r, b = pz - z, rr = sqrt(a * a + b * b); return rr < r * 0.52 ? (frac(Math.atan2(a, b) * 3 / Math.PI + turn) < 0.18 ? SLATE : GREY) : null; } });
    add(sph(x + s * 1.1, r, z, r * 0.2), SLATE);
  }
  function tankModel(kind, ph) {
    const [P, add] = newModel(), walk = ph != null, roll = walk ? ph / (Math.PI * 2) : 0, bob = walk ? Math.sin(ph * 2) * 0.22 : 0, od = dim(OLIVE, 0.72);
    if (kind === 'armor') {
      [-1, 1].forEach(s => add(box(s * 7.7, 4.3, 0, 2.1, 3.9, 13.2, 2.4), RUBBER, { mat: (x, y, z) => {
        // On the outer side the road wheels show; everywhere else the links of the track run by
        if (abs(x) > 9.5) for (let i = -2; i <= 2; i++) { const rr = Math.hypot(y - 3.5, z - i * 5.2); if (rr < 2.3) return rr < 0.8 ? SLATE : GREY; }
        return frac((y > 6 ? -z : y < 2.4 ? z : z + y) / 1.7 + roll * 3) < 0.34 ? IRON : null;
      } }));
      add(cut(box(0, 7.7 + bob, 0, 6.5, 2.6, 12.6, 1), 0, 0.6, 0.8, 14.2 + bob * 0.6), OLIVE);
      add(blend(1.5, box(0, 12.2 + bob, -1.2, 5, 2.1, 5.6, 1.6), sph(0, 12.5 + bob, 3.4, 3.4)), OLIVE, { mat: (x, y, z, T) => abs(y - 12.4 - bob) < 0.6 ? T : null });
      add(cyl(0, 12.4 + bob, 4, 0, 12.9 + bob, 21.5, 0.95), od, { spec: 0.2 }); add(cyl(0, 12.86 + bob, 21, 0, 12.94 + bob, 23.4, 1.4), od, { spec: 0.2 });
      add(cyl(-1.9, 14.2 + bob, -2.6, -1.9, 14.9 + bob, -2.6, 1.7), od); add(cap(2.6, 14.6 + bob, -3, 2.6, 15.4 + bob, 1.4, 0.4), IRON);
      add(cap(3.4, 14 + bob, -5.4, 3.4, 27 + bob, -5.8, 0.18), IRON); add(at(3.4, 0, -5.6, 0.5, box(1.9, 25.4 + bob, 0, 1.8, 1.2, 0.15)), 'team');
      return { prims: P, yaw: Math.PI / 4, r: 46, cy: 10, reach: 32, ring: 18, scale: 1.6 };
    }
    [-8.4, 0, 8.4].forEach(z => { tyre(add, -6.6, z, 3.7, roll * 6); tyre(add, 6.6, z, 3.7, roll * 6); });
    add(cut(box(0, 8.4 + bob, -0.4, 6.1, 3.6, 12.2, 1.2), 0, 0.55, 0.83, 14.6 + bob * 0.5), OLIVE, { mat: (x, y, z, T) => abs(y - 9.8 - bob) < 0.55 && abs(x) > 5.6 ? T : abs(x) > 5.9 && abs(abs(z + 3) - 3.2) < 0.2 && y < 9 + bob ? od : null });
    add(cyl(0, 12 + bob, 2.4, 0, 13.9 + bob, 2.4, 2.9), OLIVE); add(cyl(0, 13 + bob, 4.4, 0, 13.5 + bob, 14, 0.5), IRON, { spec: 0.2 });
    add(box(0, 12.3 + bob, -6.4, 3.4, 0.4, 3.2, 0.3), od); add(cap(-4.6, 12 + bob, -9, -4.6, 25 + bob, -9.4, 0.18), IRON); add(at(-4.6, 0, -9.2, 0.5, box(1.9, 23.4 + bob, 0, 1.8, 1.2, 0.15)), 'team');
    return { prims: P, yaw: Math.PI / 4, r: 44, cy: 10, reach: 32, ring: 18, scale: 1.55 };
  }
  // The lorry that carries freight: its cab is the owner's colour
  function truckModel(ph) {
    const [P, add] = newModel(), walk = ph != null, roll = walk ? ph / (Math.PI * 2) : 0, bob = walk ? Math.sin(ph * 2) * 0.2 : 0;
    [-9, -2.6, 10].forEach(z => { tyre(add, -6, z, 3.5, roll * 6); tyre(add, 6, z, 3.5, roll * 6); });
    add(box(0, 5.4 + bob, 0, 5, 1, 14, 0.4), IRON);
    add(box(0, 10 + bob, 10.4, 5.4, 3.6, 3.4, 1), 'team', { mat: (x, y, z) => y > 10.4 + bob && y < 12.6 + bob && (z > 13.4 || abs(x) > 5.1) ? GLASS : null });
    add(box(0, 7.6 + bob, 14.6, 5.2, 1.4, 1.4, 0.5), SLATE);
    add(box(0, 11.6 + bob, -5, 5.6, 5.2, 8.6, 0.8), CREAM, { mat: (x, y, z, T) => abs(z + 5) < 1.4 ? T : abs(frac(z / 2.9) - 0.5) < 0.05 ? dim(CREAM, 0.82) : null });
    return { prims: P, yaw: Math.PI / 4, r: 44, cy: 10, reach: 32, ring: 18, scale: 1.5 };
  }

  /* ---------- Ships ---------- */
  // The hull: a long drop of wood or steel, flat at the deck and cut off at the water, in a line of foam
  function hull(add, sea, w, h, L, deck, col, deckCol, side) {
    add(cut(cut(ell(0, deck - h * 0.45, 0, w, h, L), 0, 1, 0, deck), 0, -1, 0, 0.3), col, { mat: (x, y, z, T) => y > deck - 0.25 ? (abs(frac(x / 1.2) - 0.5) < 0.06 ? dim(deckCol, 0.8) : deckCol) : side ? side(x, y, z, T) : null });
    sea(ell(0, 0, 0, w * 0.93 + 1.2, 0.42, L + 1.6), hexc('#e4f3f6'), { glow: 0.95 });
  }
  // A square sail filled by the wind from astern
  const sail = (add, y, z, sw, sh, mat) => add(cut(ell(0, y, z + 0.2, sw, sh, 1.5), 0, 0, -1, -z), CREAM, { mat });
  // A three-cornered sail along the ship: tall at z0, down to nothing at z1
  function lateen(add, z0, z1, y0, h, mat) {
    const n = Math.hypot(z1 - z0, h);
    add(Object.assign((x, y, z) => max(abs(x) - 0.32, y0 - y, z0 - z, ((y - y0) * (z1 - z0) - h * (z1 - z)) / n), { b: [0, y0 + h / 2, (z0 + z1) / 2, n / 2 + 1] }), CREAM, { mat });
    add(cap(0, y0 + h + 0.6, z0 - 0.6, 0, y0 - 0.4, z1 + 0.8, 0.5), DWOOD);
  }
  function sailShip(kind, ph) {
    const [P, sea] = newModel(), walk = ph != null, bob = walk ? Math.sin(ph) * 0.4 : 0, add = raised(sea, bob), deckc = hexc('#b89462');
    const mast = (z, y0, h, r = 0.75) => add(cap(0, y0, z, 0, y0 + h, z, r), DWOOD), yard = (y, z, w) => add(cap(-w, y, z + 0.2, w, y, z + 0.2, 0.5), DWOOD);
    const pennant = (z, y) => add(at(0, 0, z, 0.5, box(2.6, y, 0, 2.5, 1.1, 0.18)), 'team');
    if (kind === 'trireme') {
      const wood = hexc('#8a5c34');
      hull(add, sea, 4.9, 6, 23, 4.6, wood, deckc, (x, y, z, T) => y > 3.3 ? T : null);
      add(cone(0, 1, 21.5, 0, 0.7, 28.5, 1.7, 0.4), BRONZE, { spec: 0.5 });
      add(blend(1, cone(0, 4, -21.5, 0, 12.5, -25.6, 1.5, 1.1), cone(0, 12.5, -25.6, 0, 15, -21.6, 1.1, 0.6)), wood);
      [-1, 1].forEach(s => add(sph(s * 3.1, 3.5, 17.6, 0.85), CREAM));
      mast(2, 4.6, 21); yard(23, 2, 9.8); sail(add, 15.8, 2.4, 9.2, 7.2, (x, y, z, T) => abs(x) < 2.3 ? T : null); pennant(2, 27);
      for (let i = 0; i < 6; i++) [-1, 1].forEach(s => { const q = (ph || 0) + i * 0.5, zi = -15 + i * 5.6; add(cap(s * 4.3, 3.9, zi, s * 13.6, walk ? 0.5 + max(0, Math.cos(q)) * 1.8 : 0.5, zi - 2.6 + (walk ? Math.sin(q) * 2.6 : 0), 0.42), WOOD); });
      return { prims: P, yaw: Math.PI / 4, r: 50, cy: 12, reach: 40, ring: 25, scale: 1.3 };
    }
    if (kind === 'caravel') {
      const wood = hexc('#7a5230');
      hull(add, sea, 5.9, 7.6, 17.5, 6.4, wood, deckc, (x, y, z, T) => y > 5 ? T : null);
      add(box(0, 8.6, -12.6, 4.6, 2.2, 4.6, 0.6), wood, { mat: (x, y, z) => y > 10.2 ? DWOOD : abs(y - 8.8) < 0.7 && abs(frac(z / 2.2) - 0.5) < 0.18 ? DARK : null }); add(box(0, 7.4, 12.6, 3.4, 1.1, 3, 0.5), wood);
      mast(2, 6.4, 24); mast(-11.6, 10.6, 14, 0.6); add(cap(0, 7, 15.5, 0, 10.4, 23.5, 0.55), DWOOD);
      lateen(add, -7, 10.5, 11, 17.5, (x, y, z, T) => abs(y - 17.4) < 1.3 ? T : null); lateen(add, -18, -6.5, 13, 10.5, null); pennant(2, 30.4);
      return { prims: P, yaw: Math.PI / 4, r: 46, cy: 14, reach: 38, ring: 21, scale: 1.45 };
    }
    if (kind === 'galleon') {
      const wood = hexc('#6f4a2c');
      hull(add, sea, 7.1, 9.6, 22, 8.4, wood, deckc, (x, y, z, T) => abs(y - 6.2) < 0.7 ? T : y > 7.5 ? GOLD : null);
      add(box(0, 11.4, -15.6, 5.8, 3, 6, 0.6), wood, { mat: (x, y, z) => y > 13.8 ? GOLD : abs(y - 11.4) < 0.8 && abs(frac(z / 2.4) - 0.5) < 0.18 ? DARK : null });
      add(box(0, 15.6, -18, 4.8, 1.4, 3.6, 0.5), wood, { mat: (x, y) => y > 16.5 ? GOLD : null }); add(sph(0, 18.6, -21.6, 1.2), GOLD, { spec: 0.6 });
      add(box(0, 10.2, 15, 4.4, 1.8, 4.2, 0.5), wood); add(cap(0, 9.4, 19, 0, 13.4, 28.5, 0.6), DWOOD);
      mast(11, 12, 23); mast(0, 8.4, 34); mast(-14, 14.4, 19, 0.65);
      const cross = (cy) => (x, y, z, T) => abs(x) < 1.5 || abs(y - cy) < 1.5 ? T : null;
      yard(26, 11, 8.4); sail(add, 20.4, 11.4, 8, 5.4, null); yard(34.4, 11, 6.4); sail(add, 30.6, 11.4, 6, 3.8, null);
      yard(29.4, 0, 10); sail(add, 22.6, 0.4, 9.5, 6.6, cross(22.6)); yard(41, 0, 7.4); sail(add, 36, 0.4, 7, 4.8, null);
      lateen(add, -22, -9, 18, 12.5, null); pennant(0, 43.4); pennant(11, 35.6);
      return { prims: P, yaw: Math.PI / 4, r: 58, cy: 20, reach: 42, ring: 25, scale: 1.3 };
    }
    // The frigate: a black hull with a pale band of gun ports, three masts and the owner's ensign astern
    const wood = hexc('#2c2a28');
    hull(add, sea, 6.3, 8.6, 24, 7.2, wood, deckc, (x, y, z, T) => abs(y - 4.5) < 1 ? (abs(frac(z / 3.2) - 0.5) < 0.16 ? DARK : hexc('#e8d9a0')) : y > 6.3 ? T : null);
    add(box(0, 8.6, -16.4, 5, 1.4, 6, 0.5), wood, { mat: (x, y) => y > 9.4 ? deckc : null }); add(cap(0, 7.8, 21, 0, 12, 31, 0.6), DWOOD);
    mast(13, 7.2, 28); mast(0, 7.2, 34); mast(-14, 10, 24, 0.65);
    [[13, 20, 8, 5.2, 29.6, 6, 3.8], [0, 22, 9, 6, 33.4, 6.8, 4.4], [-14, 21.4, 7, 4.4, 30, 5.2, 3.2]].forEach(([z, y1, w1, h1, y2, w2, h2]) => { yard(y1 + h1 + 0.6, z, w1 + 0.6); sail(add, y1, z + 0.4, w1, h1, null); yard(y2 + h2 + 0.5, z, w2 + 0.5); sail(add, y2, z + 0.4, w2, h2, null); });
    lateen(add, 14, 29, 9.6, 16, null);
    add(cap(0, 10, -22.6, 0, 20, -24.6, 0.4), DWOOD); add(at(0, 0, -24.4, 0.4, box(3.4, 17.6, 0, 3.3, 2.3, 0.2)), 'team', { mat: (x, y, z, T) => abs(y - 17.6) < 0.7 ? lite(T, 0.7) : null });
    return { prims: P, yaw: Math.PI / 4, r: 58, cy: 18, reach: 44, ring: 27, scale: 1.25 };
  }
  function steelShip(kind, ph) {
    const [P, sea] = newModel(), walk = ph != null, bob = walk ? Math.sin(ph) * 0.35 : 0, add = raised(sea, bob), deckc = hexc('#a39d8c');
    const turret = (z, y, r, len, dir, n = 2) => { add(cyl(0, y, z, 0, y + r * 0.62, z, r), GREY, { spec: 0.15 }); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * r * 0.55; add(cap(x, y + r * 0.4, z, x, y + r * 0.58, z + dir * len, r * 0.14), SLATE, { spec: 0.2 }); } };
    // A funnel carries a band of the owner's colour under its black top
    const funnel = (z, y, h, r) => add(cone(0, y, z, 0, y + h, z - 0.9, r, r * 0.9), GREY, { mat: (px, py, pz, T) => py > y + h * 0.84 ? DARK : py > y + h * 0.56 ? T : null });
    const ensign = (z, y) => { add(cap(0, y, z, 0, y + 7, z - 1, 0.3), SLATE); add(at(0, 0, z - 0.9, 0.4, box(2.7, y + 5.4, 0, 2.6, 1.7, 0.18)), 'team', { mat: (px, py, pz, T) => abs(py - y - 5.4) < 0.5 ? lite(T, 0.7) : null }); };
    const windows = (y) => (px, py) => abs(py - y) < 0.5 ? hexc('#26343f') : null;
    if (kind === 'ironclad') {
      hull(add, sea, 6.5, 6, 20, 4.2, IRON, hexc('#8a7a62'));
      add(cut(roof(0, 4.1, 0, 6, 11.6, 6.6), 0, 1, 0, 7.8), hexc('#4c4640'), { mat: (x, y, z) => abs(y - 5.7) < 0.6 && abs(frac(z / 4.2 + 0.5) - 0.5) < 0.12 ? DARK : y > 7.5 ? hexc('#6a6258') : abs(frac(z / 2.1) - 0.5) < 0.05 ? hexc('#3a3632') : null });
      funnel(1, 7.8, 9.4, 1.9); add(cone(0, 1.2, 19, 0, 0.8, 23.6, 1.6, 0.4), IRON);
      [9, -8.6].forEach(z => { add(cap(0, 7.8, z, 0, 21, z, 0.45), DWOOD); add(cap(-4, 17, z, 4, 17, z, 0.35), DWOOD); });
      ensign(-18, 4.4);
      return { prims: P, yaw: Math.PI / 4, r: 46, cy: 10, reach: 38, ring: 23, scale: 1.4 };
    }
    if (kind === 'submarine') {
      const c = hexc('#4a5158');
      add(cut(cap(0, 0.6, -19, 0, 0.6, 19, 3.9), 0, -1, 0, 0.3), c); add(box(0, 3.9, 2, 1.7, 0.6, 15, 0.5), dim(c, 0.86));
      add(box(0, 7.4, 3, 1.5, 3.4, 3.7, 1.2), c, { mat: (x, y, z, T) => abs(y - 9) < 0.7 ? T : null }); add(box(0, 6.6, 5.6, 4.2, 0.25, 1, 0.2), c);
      add(cap(0, 10.6, 3.6, 0, 15.6, 3.6, 0.3), SLATE); add(cap(0, 10.6, 2, 0, 13.4, 2, 0.25), SLATE);
      sea(ell(0, 0, 0, 5, 0.42, 21), hexc('#e4f3f6'), { glow: 0.95 });
      return { prims: P, yaw: Math.PI / 4, r: 40, cy: 4, reach: 34, ring: 22, scale: 1.4 };
    }
    if (kind === 'destroyer') {
      hull(add, sea, 4.7, 7, 25, 5.2, GREY, deckc);
      add(box(0, 5.8, 15.6, 3.2, 0.7, 7.6, 0.4), GREY); add(box(0, 8.4, 8, 3, 3.2, 3.4, 0.5), GREY, { mat: windows(10.2) });
      funnel(1.4, 5.2, 6.8, 1.55); funnel(-4.6, 5.2, 6.4, 1.5);
      turret(16.6, 6.4, 1.9, 5, 1); turret(-14.6, 5.2, 1.9, 5, -1); add(cyl(-2.6, 6, -9, 2.6, 6, -9, 0.8), SLATE);
      add(cap(0, 11.4, 7.4, 0, 22, 6.8, 0.35), SLATE); add(cap(-2.4, 18.6, 7, 2.4, 18.6, 7, 0.25), SLATE); ensign(-22, 5.2);
      return { prims: P, yaw: Math.PI / 4, r: 50, cy: 10, reach: 42, ring: 27, scale: 1.3 };
    }
    if (kind === 'cruiser') {
      hull(add, sea, 5.9, 8, 27, 5.8, GREY, deckc);
      add(box(0, 8.4, 3, 3.6, 2.6, 7.4, 0.5), GREY, { mat: windows(9.4) }); add(box(0, 12.6, 6.6, 2.6, 2.4, 2.6, 0.4), GREY, { mat: windows(13.4) });
      funnel(0.6, 11, 6.4, 1.9); funnel(-4.8, 11, 6, 1.8);
      turret(19, 5.8, 2.6, 7, 1); turret(12.6, 7.6, 2.6, 7, 1); turret(-17, 5.8, 2.6, 7, -1);
      add(cap(0, 15, 6.6, 0, 26, 6.2, 0.4), SLATE); add(cap(-2.8, 22, 6.4, 2.8, 22, 6.4, 0.25), SLATE); ensign(-24, 5.8);
      return { prims: P, yaw: Math.PI / 4, r: 52, cy: 12, reach: 44, ring: 29, scale: 1.25 };
    }
    if (kind === 'aegis') {
      hull(add, sea, 6.1, 8, 27, 6, GREY, dim(GREY, 0.82));
      // The tall house with the eight-sided faces of its radar
      add(box(0, 10.8, 4, 4.6, 4.8, 7.6, 0.4), hexc('#9aa2a9'), { mat: (x, y, z) => abs(y - 12.4) < 1.5 && ((z > 11.2 && abs(x) < 1.6) || (abs(x) > 4.3 && abs(z - 7.4) < 1.6)) ? SLATE : abs(y - 8.6) < 0.4 ? hexc('#26343f') : null });
      add(box(0, 8.8, -9.6, 4, 2.8, 5, 0.4), hexc('#9aa2a9')); add(box(0, 12.6, -8.4, 1.9, 1.8, 2.4, 0.4), SLATE);
      add(cone(0, 15.6, 2, 0, 27, 1.4, 1.1, 0.3), SLATE); add(cap(-3.4, 22.6, 1.6, 3.4, 22.6, 1.6, 0.3), SLATE); add(sph(0, 17.6, -2, 1.9), WHITE);
      turret(19, 6, 1.7, 5, 1, 1);
      add(box(0, 6.25, 13.6, 2.6, 0.2, 2.4, 0.1), SLATE, { mat: (x, y, z) => abs(frac(x / 1.3) - 0.5) < 0.1 || abs(frac(z / 1.2) - 0.5) < 0.1 ? DARK : null });
      add(cyl(0, 6, -20, 0, 6.3, -20, 4), dim(GREY, 0.8), { mat: (x, y, z) => { const rr = Math.hypot(x, z + 20); return abs(rr - 2.8) < 0.3 || (abs(x) < 0.25 && rr < 2.8) ? WHITE : null; } });
      ensign(-25.6, 6);
      return { prims: P, yaw: Math.PI / 4, r: 52, cy: 12, reach: 44, ring: 29, scale: 1.25 };
    }
    if (kind === 'battleship') {
      hull(add, sea, 7.5, 9, 30, 6.4, GREY, hexc('#b89f72'));
      add(box(0, 9.4, 1, 4.4, 3, 9.6, 0.5), GREY, { mat: windows(10.4) }); add(box(0, 15.4, 6, 2.8, 4.6, 2.8, 0.5), GREY, { mat: windows(17.6) }); add(box(0, 20.8, 6, 3.4, 0.9, 3.2, 0.4), SLATE);
      funnel(0, 12.4, 7.6, 2.3); funnel(-6.4, 12.4, 7, 2.2);
      turret(21.4, 6.4, 3.6, 10, 1, 3); turret(13.4, 8.8, 3.6, 10, 1, 3); turret(-18.4, 6.4, 3.6, 10, -1, 3);
      [-1, 1].forEach(s => [-4, 3].forEach(z => add(sph(s * 5.6, 7.4, z, 1.7), GREY, { spec: 0.15 })));
      add(cap(0, 12.4, -11, 0, 26, -11.6, 0.4), SLATE); ensign(-27.6, 6.4);
      return { prims: P, yaw: Math.PI / 4, r: 58, cy: 14, reach: 48, ring: 32, scale: 1.14 };
    }
    if (kind === 'carrier') {
      hull(add, sea, 7.5, 9.6, 31, 7, GREY, GREY);
      add(box(0, 7.7, 0, 9.4, 0.55, 31, 0.3), hexc('#6c7278'), { mat: (x, y, z) => y < 8 ? null : (abs(x + 1.6) < 0.35 && frac(z / 5) < 0.6) || abs(abs(x + 1.6) - 6.6) < 0.22 ? WHITE : abs(x - 2.6) < 2.6 && abs(abs(z) - 13) < 3 ? dim(hexc('#6c7278'), 0.86) : null });
      add(box(7.2, 12.2, 3, 1.8, 4, 5.6, 0.4), GREY, { mat: windows(14) }); add(box(7.2, 17.4, 0.4, 1.4, 1.6, 1.8, 0.3), SLATE, { mat: (x, y, z, T) => y > 17.6 ? T : null });
      add(cap(7.2, 16, 5, 7.2, 27, 4.6, 0.35), SLATE); add(cap(5, 23.4, 4.8, 9.4, 23.4, 4.8, 0.25), SLATE);
      // Three aircraft parked on the deck, their tails in the owner's colour
      [[-4.6, 15, 0.5], [-5, 5, 0.5], [2, -17, -0.3]].forEach(([x, z, a]) => { add(at(x, 0, z, a, cap(0, 9.2, -3.4, 0, 9.2, 3, 0.75)), hexc('#aab2ba')); add(at(x, 0, z, a, box(0, 9.1, 0.4, 4.2, 0.18, 1, 0.15)), hexc('#aab2ba')); add(at(x, 0, z, a, box(0, 10.3, -3.2, 0.2, 1.1, 0.8, 0.15)), 'team'); });
      ensign(-29, 8.2);
      return { prims: P, yaw: Math.PI / 4, r: 60, cy: 12, reach: 50, ring: 33, scale: 1.12 };
    }
    // The transport: a red hull, a white house astern, and boxes on deck, some of them in the owner's colour
    hull(add, sea, 6.9, 8, 26, 6, hexc('#7d4a3a'), dim(GREY, 0.9), (x, y) => y > 4.6 ? IRON : null);
    add(box(0, 10.4, -17, 4.8, 4.2, 4.6, 0.5), WHITE, { mat: (x, y) => abs(y - 12.6) < 0.55 || abs(y - 9.6) < 0.45 ? hexc('#26343f') : null }); funnel(-20.4, 14.6, 4.4, 1.7);
    [[-8, 0], [-2, 1], [4, 2], [10, 3], [16, 0]].forEach(([z, k]) => [-2.7, 2.7].forEach((x, j) => add(box(x, 7.8 + (k === 2 ? 1.4 : 0), z, 2.4, 1.7 + (k === 2 ? 1.4 : 0), 2.6, 0.2), (k + j) % 4 === 1 ? 'team' : [hexc('#c9443a'), hexc('#2f6f9e'), hexc('#d9a93c'), hexc('#5d8a4a')][(k + j) % 4], { mat: (px, py, pz) => abs(frac(pz / 0.9) - 0.5) < 0.06 ? DARK : null })));
    [-11.4, 13].forEach(z => { add(cap(0, 6, z, 0, 18, z, 0.5), hexc('#d9a93c')); add(cap(0, 17.4, z, 0, 14, z + 6, 0.4), hexc('#d9a93c')); });
    ensign(-24.6, 6);
    return { prims: P, yaw: Math.PI / 4, r: 52, cy: 10, reach: 44, ring: 28, scale: 1.25 };
  }

  /* ---------- Things that fly ---------- */
  // A flat three-cornered wing: its point looks forward
  const delta = (y, half, z0, z1, t = 0.4) => { const n = Math.hypot(z1 - z0, half); return Object.assign((px, py, pz) => max(abs(py - y) - t, z0 - pz, (abs(px) * (z1 - z0) - half * (z1 - pz)) / n), { b: [0, y, (z0 + z1) / 2, Math.hypot(half, (z1 - z0) / 2) + 1] }); };
  // A screw seen as two blades; they turn by a quarter of half a turn from frame to frame, which the eye reads as spinning
  const screw = (add, x, y, z, R, a) => { add(sph(x, y, z, R * 0.2), SLATE); add(cap(x - Math.cos(a) * R, y - Math.sin(a) * R, z, x + Math.cos(a) * R, y + Math.sin(a) * R, z, R * 0.09), DARK); };
  function planeModel(kind, ph) {
    const [P, add] = newModel(), fly = ph != null, bob = fly ? Math.sin(ph) * 0.7 : 0, spin = fly ? ph * 0.5 + 0.4 : 0.4;
    const roundel = (cx, cz, r) => (x, y, z, T) => { const rr = Math.hypot(abs(x) - cx, z - cz); return rr < r * 0.45 ? WHITE : rr < r ? T : null; };
    if (kind === 'fighter') {
      const A = 30 + bob, c = hexc('#7d8a5c');
      add(blend(1.2, cone(0, A, -12, 0, A, 6, 1.3, 2.7), ell(0, A, 8, 2.5, 2.5, 4)), c, { mat: (x, y, z, T) => abs(z + 6) < 0.8 ? T : null });
      add(cone(0, A, 11.4, 0, A, 13.8, 1.7, 0.4), 'team'); screw(add, 0, A, 12.5, 5.2, spin);
      add(ell(0, A - 0.8, 2.5, 16, 0.5, 3.6), c, { mat: roundel(10.6, 2.5, 2.3) });
      add(ell(0, A + 0.3, -10.6, 5.6, 0.35, 1.9), c); add(ell(0, A + 2.8, -11, 0.35, 2.9, 2.1), 'team');
      add(ell(0, A + 2.2, 2.4, 1.3, 1.3, 2.9), GLASS, { spec: 0.6 });
      return { prims: P, yaw: Math.PI / 4, r: 50, cy: 22, reach: 40, ring: 20, hard: 26, scale: 1.2 };
    }
    if (kind === 'bomber') {
      const A = 32 + bob, c = hexc('#6f7a52');
      add(blend(1.4, cone(0, A, -17, 0, A, 9, 1.6, 3), ell(0, A, 11, 2.8, 2.7, 4)), c, { mat: (x, y, z, T) => abs(z + 9) < 0.9 ? T : null });
      add(ell(0, A + 0.4, 13.4, 2, 1.9, 2.2), GLASS, { spec: 0.6 }); add(ell(0, A + 2.6, 5, 1.5, 1.4, 2.6), GLASS, { spec: 0.6 });
      add(ell(0, A + 0.6, 1, 24, 0.55, 4.4), c, { mat: roundel(18.6, 1, 2.6) });
      [-14.4, -7.4, 7.4, 14.4].forEach(x => { add(cap(x, A - 0.3, 0.4, x, A - 0.3, 6, 1.5), dim(c, 0.84)); screw(add, x, A - 0.3, 7.6, 3.8, spin + x); });
      add(ell(0, A + 0.6, -15.6, 8, 0.35, 2.3), c); add(ell(0, A + 3.6, -16, 0.4, 3.4, 2.4), 'team');
      return { prims: P, yaw: Math.PI / 4, r: 56, cy: 24, reach: 44, ring: 24, hard: 26, scale: 1.08 };
    }
    if (kind === 'stealthFighter' || kind === 'stealthBomber') {
      const big = kind === 'stealthBomber', A = (big ? 32 : 30) + bob, c = hexc(big ? '#2e3136' : '#33373d'), half = big ? 22 : 12;
      add(delta(A - 0.2, half, big ? -7 : -9, 9.5), c, { mat: (x, y, z, T) => abs(x) > half * 0.5 && abs(abs(x) - half * 0.66) < 0.6 ? T : null });
      add(ell(0, A + 0.4, big ? 0.6 : 1, big ? 3.8 : 2.7, big ? 1.7 : 1.5, big ? 7.6 : 13.5), c);
      add(ell(0, A + 1.5, big ? 3 : 5.4, big ? 1.8 : 1.2, 1, 2.6), hexc('#b89a4a'), { spec: 0.7 });
      if (!big) [-1, 1].forEach(s => add(ell(s * 2.9, A + 1.9, -8.6, 0.35, 2.1, 2.5), c));
      [-1, 1].forEach(s => add(sph(s * (big ? 2.4 : 1.2), A + 0.2, big ? -6.6 : -12.6, 0.9), hexc('#ffb347'), { glow: 1.3 }));
      return { prims: P, yaw: Math.PI / 4, r: 54, cy: 24, reach: 42, ring: big ? 24 : 20, hard: 26, scale: big ? 1.05 : 1.2 };
    }
    if (kind === 'awacs') {
      const A = 32 + bob, c = hexc('#d9dde0'), turn = fly ? ph * 0.5 : 0.3;
      add(blend(1.4, cap(0, A, -17, 0, A, 12, 2.7), ell(0, A - 0.2, 14, 2.4, 2.2, 3.4)), c, { mat: (x, y, z, T) => abs(y - A - 0.6) < 0.35 ? hexc('#26343f') : y < A - 1.2 ? dim(c, 0.82) : null });
      add(delta(A - 0.8, 20, -6, 7, 0.38), c, { mat: (x, y, z, T) => abs(x) > 17 ? T : null });
      [-12.6, -6.6, 6.6, 12.6].forEach(x => add(cap(x, A - 2.2, -0.6 - abs(x) * 0.34, x, A - 2.2, 3.6 - abs(x) * 0.34, 1.25), SLATE));
      add(delta(A + 0.6, 7.4, -18.6, -13, 0.3), c); add(ell(0, A + 4, -16, 0.4, 3.9, 2.6), 'team');
      // The dish on its two legs turns as the aircraft flies
      [-1.6, 1.6].forEach(x => add(cap(x, A + 2.2, -5.6, x * 1.6, A + 6, -6, 0.4), SLATE));
      add(cyl(0, A + 6, -6, 0, A + 7.1, -6, 6.3), hexc('#33373d'), { mat: (x, y, z) => abs(x * Math.cos(turn) + (z + 6) * Math.sin(turn)) < 1.3 ? WHITE : null });
      return { prims: P, yaw: Math.PI / 4, r: 58, cy: 24, reach: 44, ring: 24, hard: 26, scale: 1.1 };
    }
    // The helicopter
    const A = 24 + bob, c = OLIVE;
    add(blend(1.5, ell(0, A, 2, 3.6, 3.3, 7.2), cone(0, A + 0.8, -4, 0, A + 1.6, -17, 2.2, 0.8)), c, { mat: (x, y, z, T) => z < -9 && z > -11.6 ? T : null });
    add(ell(0, A + 0.2, 6.6, 3, 2.6, 3.4), GLASS, { spec: 0.6 }); add(ell(0, A + 3.4, -17, 0.35, 2.6, 1.7), 'team');
    add(at(0.9, 0, -17.4, 0, cap(0, A + 3.6 - Math.sin(spin * 2) * 2.6, -Math.cos(spin * 2) * 2.6, 0, A + 3.6 + Math.sin(spin * 2) * 2.6, Math.cos(spin * 2) * 2.6, 0.22)), DARK);
    add(cap(0, A + 3, 1, 0, A + 5.4, 1, 0.6), SLATE); add(at(0, 0, 1, spin, box(0, A + 5.6, 0, 17.5, 0.16, 0.9, 0.15)), DARK);
    [-1, 1].forEach(s => { add(cap(s * 3.3, A - 4.7, -3, s * 3.3, A - 4.7, 8, 0.4), SLATE); add(cap(s * 2.4, A - 2.6, 0, s * 3.3, A - 4.7, 0, 0.3), SLATE); add(cap(s * 2.4, A - 2.6, 5, s * 3.3, A - 4.7, 5, 0.3), SLATE); add(cap(s * 4.8, A - 1.4, 0, s * 4.8, A - 1.4, 5, 1.1), IRON); });
    return { prims: P, yaw: Math.PI / 4, r: 52, cy: 18, reach: 40, ring: 21, hard: 26, scale: 1.15 };
  }
  function missileModel(kind, ph) {
    const [P, add] = newModel(), fly = ph != null;
    if (kind === 'cruise') {
      const A = 22 + (fly ? Math.sin(ph) * 0.5 : 0), flick = fly ? abs(Math.sin(ph * 2)) * 1.8 : 0, c = hexc('#d9dde0');
      add(cap(0, A, -11, 0, A, 8, 1.8), c, { mat: (x, y, z, T) => abs(z + 2) < 1.6 ? T : abs(z - 5.4) < 0.3 ? DARK : null }); add(cone(0, A, 8, 0, A, 13.4, 1.8, 0.3), hexc('#c9443a'));
      add(box(0, A, -1, 7.6, 0.25, 1.8, 0.2), c); add(box(0, A, -10, 3.6, 0.25, 1.4, 0.2), c); add(ell(0, A + 1.9, -10, 0.25, 1.9, 1.4), c); add(box(0, A - 2, -4, 0.9, 0.7, 2.2, 0.5), SLATE);
      add(cone(0, A, -12.6, 0, A, -18.5 - flick, 1.5, 0.2), hexc('#ff9a3c'), { glow: 1.4 }); add(cone(0, A, -12.6, 0, A, -15.5 - flick * 0.5, 0.9, 0.15), hexc('#fff0a0'), { glow: 1.6 });
      return { prims: P, yaw: Math.PI / 4, r: 44, cy: 16, reach: 34, ring: 15, hard: 26, scale: 1.2 };
    }
    // The great missile travels lying on its carrier
    const roll = fly ? ph / (Math.PI * 2) : 0, bob = fly ? Math.sin(ph * 2) * 0.2 : 0;
    [-12, -5.4, 4.6, 11.2].forEach(z => { tyre(add, -5.8, z, 3.3, roll * 6); tyre(add, 5.8, z, 3.3, roll * 6); });
    add(box(0, 5.8 + bob, 0, 5.2, 1.3, 15.6, 0.6), OLIVE); add(box(0, 8.8 + bob, 12.8, 5, 2.4, 2.8, 0.8), OLIVE, { mat: (x, y, z) => y > 9 + bob && y < 10.6 + bob && (z > 15.2 || abs(x) > 4.7) ? hexc('#26343f') : null });
    add(cap(0, 11 + bob, -12.6, 0, 13.4 + bob, 7, 3), hexc('#dfe2e4'), { mat: (x, y, z, T) => abs(z + 3) < 1.5 ? T : z > -11 && z < -7.4 ? (frac((z + x) / 1.6) < 0.5 ? hexc('#f0c23a') : DARK) : null });
    add(cone(0, 13.4 + bob, 7, 0, 14.2 + bob, 13.4, 3, 0.5), hexc('#c9443a'));
    [-1, 1].forEach(s => add(box(s * 3.4, 9 + bob, -13.6, 1.6, 0.25, 1.6, 0.2), SLATE)); add(box(0, 8 + bob, -4, 3.4, 1, 1.6, 0.4), SLATE);
    return { prims: P, yaw: Math.PI / 4, r: 46, cy: 10, reach: 32, ring: 19, scale: 1.45 };
  }

  // Every unit that has a model: its name in the rules, and how to build it at a moment of its stride
  const UNITS = {};
  Object.keys(KIT).forEach(k => { UNITS[k] = ph => manModel(KIT[k], ph); });
  Object.keys(RIDERS).forEach(k => { UNITS[k] = ph => horseModel(RIDERS[k], ph); });
  Object.assign(UNITS, {
    Settlers: ph => wagonModel(ph), Caravan: ph => wagonModel(ph, true), Freight: ph => truckModel(ph), Chariot: chariotModel, Elephants: elephantModel,
    Catapult: ph => gunModel('catapult', ph), Cannon: ph => gunModel('cannon', ph), Artillery: ph => gunModel('artillery', ph), Howitzer: ph => gunModel('howitzer', ph),
    Armor: ph => tankModel('armor', ph), 'Mech. Inf.': ph => tankModel('mech', ph),
    Trireme: ph => sailShip('trireme', ph), Caravel: ph => sailShip('caravel', ph), Galleon: ph => sailShip('galleon', ph), Frigate: ph => sailShip('frigate', ph),
    Ironclad: ph => steelShip('ironclad', ph), Destroyer: ph => steelShip('destroyer', ph), Cruiser: ph => steelShip('cruiser', ph), 'AEGIS Cruiser': ph => steelShip('aegis', ph),
    Battleship: ph => steelShip('battleship', ph), Submarine: ph => steelShip('submarine', ph), Carrier: ph => steelShip('carrier', ph), Transport: ph => steelShip('transport', ph),
    Fighter: ph => planeModel('fighter', ph), Bomber: ph => planeModel('bomber', ph), Helicopter: ph => planeModel('helicopter', ph),
    'Stealth Fighter': ph => planeModel('stealthFighter', ph), 'Stealth Bomber': ph => planeModel('stealthBomber', ph), AWACS: ph => planeModel('awacs', ph),
    'Cruise Missile': ph => missileModel('cruise', ph), Nuclear: ph => missileModel('nuclear', ph)
  });
  // Things on wheels, keels and wings change little from one moment to the next: four pictures of the stride are enough for them
  const STRIDE = {};
  Object.keys(UNITS).forEach(k => { STRIDE[k] = KIT[k] || RIDERS[k] || ['Settlers', 'Caravan', 'Chariot', 'Elephants'].includes(k) ? 8 : 4; });
  // The app icon's covered wagon: the settlers' wagon drawn large and with more care than a map figure
  // needs. A boat-shaped blue bed on red wheels, big ones behind, under a canvas bonnet on hoops whose
  // ends lean out. Front is +z. Only design/icon/icon.html uses it.
  function iconWagonModel() {
    const P = [], add = (f, col, o) => P.push(Object.assign({ f, col }, o));
    const BLUE = hexc('#2f5f8f'), DBLUE = hexc('#24486c'), RED = hexc('#b4412e'), DRED = hexc('#7e2c20'), TYRE = hexc('#3b3633'), CANVAS = hexc('#f1ead8'), INSIDE = hexc('#3a2c20');
    const spoked = (x, z, r, n, side) => {
      const y = r, w = 0.55;
      add(sub(cyl(x - w, y, z, x + w, y, z, r), cyl(x - 1.2, y, z, x + 1.2, y, z, r - 0.55)), TYRE, { spec: 0.25 });
      add(sub(cyl(x - w * 0.9, y, z, x + w * 0.9, y, z, r - 0.5), cyl(x - 1.2, y, z, x + 1.2, y, z, r - 1.35)), RED, { mat: (px, py, pz) => frac(Math.atan2(py - y, pz - z) * n / (2 * Math.PI)) < 0.05 ? DRED : null });
      for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n + 0.15; add(cone(x + side * 0.35, y, z, x, y + Math.sin(a) * (r - 1), z + Math.cos(a) * (r - 1), r * 0.06, r * 0.04), RED); }
      add(blend(0.4, cyl(x - 1.3 * side, y, z, x + 0.9 * side, y, z, r * 0.17), cyl(x + 0.9 * side, y, z, x + 1.5 * side, y, z, r * 0.11)), DRED, { mat: (px) => abs(px - x - 0.9 * side) < 0.18 ? TYRE : null });
    };
    // Wheels: big ones under the back, small ones in front; axles and the reach pole between them
    [-1, 1].forEach(s => { spoked(s * 7.4, -9.6, 7.2, 14, s); spoked(s * 7.4, 9.2, 5.6, 12, s); });
    add(box(0, 7.2, -9.6, 7, 0.7, 0.8, 0.3), DRED); add(box(0, 5.6, 9.2, 7, 0.6, 0.7, 0.3), DRED);
    add(box(0, 8.4, 0, 0.6, 0.45, 12, 0.2), DRED);
    // The bed: higher at both ends, as a boat is, with plank lines and a darker rail along the top
    const top = z => 13.6 + 0.011 * z * z, bed = Object.assign((x, y, z) => max(abs(x) - 5.6, abs(z) - 13.2 - 0.12 * (y - 8.5), 8.5 - y, y - top(z)), { b: [0, 12, 0, 16] });
    add(bed, BLUE, { mat: (x, y, z) => y > top(z) - 0.6 ? DBLUE : frac((y - 8.5) / 1.3) < 0.09 ? DBLUE : abs(frac(z / 4.4) - 0.5) < 0.04 && abs(x) > 5.4 ? DBLUE : dim(BLUE, 0.95 + noise(x * 2, y * 3, z * 0.4) * 0.1) });
    // A toolbox on the side and the driver's lazy board
    add(box(5.9, 10.4, 2.2, 0.7, 1.1, 2.4, 0.2), WOOD, { mat: (x, y) => abs(y - 11.3) < 0.15 ? DWOOD : null });
    add(box(6.6, 8.9, -2.4, 1.1, 0.22, 2.4, 0.1), WOOD);
    // The bonnet: canvas over hoops, its ends rising and leaning out; dark inside where it opens
    const yc = z => 14 + 0.016 * z * z, rr = z => 6.4 + 0.004 * z * z, L = 13.8;
    const bonnet = Object.assign((x, y, z) => {
      const dy = y - yc(z), q = Math.hypot(x, max(dy, 0) * 0.92) , shell = abs(q - rr(z)) - 0.32;
      return max(shell, top(z) - 0.2 - y, abs(z) - L - 0.32 * (y - 13));
    }, { b: [0, 18, 0, 20] });
    add(bump(bonnet, (x, y, z) => -0.16 * Math.pow(max(0, Math.cos(z * Math.PI / 3.1)), 10)), CANVAS, { mat: (x, y, z) => {
      const dy = y - yc(z), q = Math.hypot(x, max(dy, 0) * 0.92);
      if (q < rr(z) - 0.12) return dim(INSIDE, 0.8 + 0.2 * (y - 13) / 8);
      return dim(CANVAS, 0.9 + noise(x * 0.6, y * 1.2, z * 0.35) * 0.12 - (abs(frac(z / 3.1) - 0.5) > 0.44 ? 0.06 : 0));
    } });
    // The tongue with its crossbar, resting forward on the ground
    add(cap(0, 6, 10, 0, 2.2, 25, 0.5), DRED); add(cap(-3.4, 2.6, 23.6, 3.4, 2.6, 23.6, 0.45), WOOD);
    // A bucket hung under the back
    add(cyl(0, 7.6, -14.4, 0, 9.6, -14.4, 1.3), WOOD, { mat: (x, y) => abs(y - 8.2) < 0.2 || abs(y - 9.2) < 0.2 ? TYRE : null });
    return { prims: P, yaw: Math.PI / 4, r: 30, cy: 12, reach: 46, ring: 22, scale: 1 };
  }

  root.Models = { render, tone, UNITS, STRIDE, townModel, iconWagonModel };
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.FC = window.FC || {}));
