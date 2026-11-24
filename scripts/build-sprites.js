#!/usr/bin/env node
// Renders the models of design/models.js into the pictures the game ships in design/sprites/.
// A picture of a model takes about a second, far too long for a phone, so every unit is rendered here
// once: standing and at eight moments of its stride (four for wheels, keels and wings), facing right
// and facing left.
//
// Usage: node scripts/build-sprites.js [name ...]     no names: everything; "towns": only the towns
//
// For each unit two sheets are written. <name>.png holds the frames with the owner's parts black,
// <name>-own.png holds what has to be added to turn those parts white. The game adds that second
// sheet multiplied by a player's colour, which paints the unit for any player.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'design', 'sprites');
const { Models } = require(path.join(ROOT, 'design', 'models.js'));
const UNIT_PX = +(process.env.UNIT_PX || 2.5), TOWN_PX = 3, SS = 2, STEP = +(process.env.STEP || 4), BOX = [-62, -80, 62, 32];
// How many moments of its stride a unit is rendered at: 8 for what walks, 4 for wheels, keels and wings
const stride = unit => Models.STRIDE[unit] || 8;
const TOWNS = []; for (const band of [1, 2, 3]) for (const cap of [0, 1]) for (const walls of [0, 1]) TOWNS.push([band, cap, walls]);

function build(job) {
  if (job.town) return Models.townModel(job.town[0], !!job.town[1], !!job.town[2]);
  const m = Models.UNITS[job.unit](job.frame < 0 ? null : job.frame / stride(job.unit) * Math.PI * 2);
  // Facing left is the same model turned, not its mirror: the light and the shadow stay where the map has them
  if (job.face < 0) m.yaw = -m.yaw;
  return m;
}
// The mean of SS x SS rendered pixels, weighted by how solid each is
function shrink(r) {
  const w = r.w / SS, h = r.h / SS, out = { w, h, black: new Uint8ClampedArray(w * h * 4), white: new Uint8ClampedArray(w * h * 4) };
  for (const key of ['black', 'white']) {
    const src = r[key], dst = out[key];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let R = 0, G = 0, B = 0, A = 0;
      for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) { const p = ((y * SS + j) * r.w + x * SS + i) * 4, a = src[p + 3]; R += src[p] * a; G += src[p + 1] * a; B += src[p + 2] * a; A += a; }
      const o = (y * w + x) * 4; if (A) { dst[o] = R / A; dst[o + 1] = G / A; dst[o + 2] = B / A; dst[o + 3] = A / (SS * SS); }
    }
  }
  return out;
}

/* ---------- Writing PNG files: node has the compression, the rest is a few lines ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = buf => { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]), sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, sum]);
}
function png(w, h, rgba) {
  const stride = w * 4, raw = Buffer.alloc((stride + 1) * h), line = new Uint8Array(stride);
  // Each row is stored the way that leaves the smallest numbers: as it is, or as the difference from the left or from above
  for (let y = 0; y < h; y++) {
    let best = 0, bestSum = Infinity; const row = y * stride;
    for (const f of [0, 1, 2, 4]) {
      let sum = 0;
      for (let x = 0; x < stride; x++) {
        const a = x >= 4 ? rgba[row + x - 4] : 0, b = y ? rgba[row - stride + x] : 0, c = x >= 4 && y ? rgba[row - stride + x - 4] : 0;
        let p = 0; if (f === 1) p = a; else if (f === 2) p = b; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
        const v = (rgba[row + x] - p) & 255; sum += v < 128 ? v : 256 - v;
      }
      if (sum < bestSum) { bestSum = sum; best = f; }
    }
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? rgba[row + x - 4] : 0, b = y ? rgba[row - stride + x] : 0, c = x >= 4 && y ? rgba[row - stride + x - 4] : 0;
      let p = 0; if (best === 1) p = a; else if (best === 2) p = b; else if (best === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      line[x] = (rgba[row + x] - p) & 255;
    }
    raw[y * (stride + 1)] = best; raw.set(line, y * (stride + 1) + 1);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/* ---------- Sheets ---------- */
// Every frame of one sheet is cut to the same box, the smallest that holds them all, so the game finds a frame by its number
function sheet(name, frames, cols, px) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1; const W = frames[0].w;
  for (const f of frames) for (let p = 3, i = 0; p < f.black.length; p += 4, i++) if (f.black[p]) { const x = i % W, y = (i - x) / W; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const cw = x1 - x0 + 3, ch = y1 - y0 + 3, rows = Math.ceil(frames.length / cols), sw = cw * cols, sh = ch * rows;
  const base = new Uint8ClampedArray(sw * sh * 4), own = new Uint8ClampedArray(sw * sh * 4);
  frames.forEach((f, n) => {
    const cx = (n % cols) * cw + 1, cy = Math.floor(n / cols) * ch + 1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const s = (y * W + x) * 4, d = ((cy + y - y0) * sw + cx + x - x0) * 4;
      // Colours are kept to steps of STEP and soft shadow to steps of 16: the eye does not see it, and the files halve
      const al = f.black[s + 3], q = v => Math.min(255, Math.round(v / STEP) * STEP);
      if (al) { base[d] = q(f.black[s]); base[d + 1] = q(f.black[s + 1]); base[d + 2] = q(f.black[s + 2]); base[d + 3] = al > 250 ? 255 : Math.round(al / 16) * 16; if (!base[d + 3]) base[d] = base[d + 1] = base[d + 2] = 0; }
      const r = q(f.white[s]) - base[d], g = q(f.white[s + 1]) - base[d + 1], b = q(f.white[s + 2]) - base[d + 2];
      if (al > 250 && Math.max(r, g, b) >= STEP) { own[d] = Math.max(0, r); own[d + 1] = Math.max(0, g); own[d + 2] = Math.max(0, b); own[d + 3] = 255; }
    }
  });
  const a = png(sw, sh, base), b = png(sw, sh, own);
  fs.writeFileSync(path.join(OUT, name + '.png'), a); fs.writeFileSync(path.join(OUT, name + '-own.png'), b);
  // ox, oy: where the origin of the sprite lies inside a cell, in pixels of the file
  return { f: name, cw, ch, cols, ox: -BOX[0] * px - x0 + 1, oy: -BOX[1] * px - y0 + 1, bytes: a.length + b.length };
}
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

async function main() {
  const want = process.argv.slice(2), units = Object.keys(Models.UNITS).filter(u => !want.length || want.includes(u) || want.includes(slug(u))), towns = !want.length || want.includes('towns');
  fs.mkdirSync(OUT, { recursive: true });
  const jobs = [];
  for (const unit of units) for (const face of [1, -1]) for (let frame = -1; frame < stride(unit); frame++) jobs.push({ unit, face, frame });
  if (towns) TOWNS.forEach(town => jobs.push({ town }));
  const done = new Map(), t0 = Date.now(); let next = 0, left = jobs.length;
  await new Promise((resolve, reject) => {
    const n = Math.max(1, Math.min(os.cpus().length - 2, jobs.length));
    for (let i = 0; i < n; i++) {
      const w = new Worker(__filename);
      const give = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else w.terminate(); };
      w.on('message', m => { done.set(JSON.stringify(m.job), m); if (--left % 40 === 0) process.stdout.write(`  ${jobs.length - left} of ${jobs.length}\r`); if (!left) resolve(); give(); });
      w.on('error', reject); give();
    }
  });
  const get = job => done.get(JSON.stringify(job));
  // The index the game reads: what was there stays, so that one unit can be rendered again on its own
  const file = path.join(OUT, 'index.js'); let index = { px: UNIT_PX, townPx: TOWN_PX, units: {}, towns: null };
  if (fs.existsSync(file)) { try { index = Object.assign(index, JSON.parse(fs.readFileSync(file, 'utf8').replace(/^[^{]*/, '').replace(/;\s*$/, ''))); } catch (e) { /* written anew */ } }
  let bytes = 0;
  for (const unit of units) {
    const frames = [], n = stride(unit); for (const face of [1, -1]) for (let frame = -1; frame < n; frame++) frames.push(get({ unit, face, frame }));
    const s = sheet(slug(unit), frames, n + 1, UNIT_PX); bytes += s.bytes; delete s.bytes;
    // n: the moments of the stride; a row of the sheet is the unit standing and then those, first facing right, then left
    index.units[unit] = Object.assign(s, { n, ring: +frames[0].ring.toFixed(1) });
  }
  if (towns) { const s = sheet('towns', TOWNS.map(town => get({ town })), 4, TOWN_PX); bytes += s.bytes; delete s.bytes; index.towns = Object.assign(s, { order: TOWNS.map(t => t.join('')) }); }
  index.px = UNIT_PX; index.townPx = TOWN_PX; delete index.frames;
  fs.writeFileSync(file, '// Written by scripts/build-sprites.js: where each frame lies in the sheets of this folder\nwindow.SPRITE_INDEX = ' + JSON.stringify(index) + ';\n');
  console.log(`${jobs.length} pictures in ${((Date.now() - t0) / 1000).toFixed(0)} s, ${(bytes / 1024).toFixed(0)} KB written to ${path.relative(ROOT, OUT)}`);
}

if (!isMainThread) {
  parentPort.on('message', job => {
    const px = job.town ? TOWN_PX : UNIT_PX, m = build(job), r = shrink(Models.render(m, px * SS, BOX));
    parentPort.postMessage({ job, w: r.w, h: r.h, black: r.black, white: r.white, ring: m.ring ? m.ring * m.scale : 0 }, [r.black.buffer, r.white.buffer]);
  });
} else main().catch(e => { console.error(e); process.exit(1); });
