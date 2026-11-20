// Lays every terrain out in patches on the trial map, to see at a glance that no two look alike.
// Run in the page after a game has started: eval(await fetch('/sketches/terrain-legend.js').then(r => r.text()))
(() => {
  const kinds = ['g', 'p', 's', 'W', 'U', 'I', 'J', 'f', 'h', 'm', 'w', 'D'], n = G.n, size = 3, gap = 1, cols = 3;
  // The trial game keeps its rows as strings, which cannot be written to
  G.map = G.map.map(r => [...r]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { G.map[y][x] = 'w'; G.seen[K(x, y)] = 2; }
  G.imp = {}; G.ex = {}; G.cities.length = 0; G.units.length = 0; if (G.owners) G.owners.clear();
  const x0 = 2, y0 = 2, where = [];
  kinds.forEach((k, i) => {
    const cx = x0 + (i % cols) * (size + gap), cy = y0 + Math.floor(i / cols) * (size + gap);
    for (let y = cy; y < cy + size; y++) for (let x = cx; x < cx + size; x++) if (y < n && x < n) G.map[y][x] = k;
    where.push([k, cx + 1, cy + 1]);
  });
  // A river, a road and a field, to see them on the new ground
  [[2, 2], [3, 2], [4, 2]].forEach(([x, y]) => { G.ex[K(x, y)] = ['River']; });
  [[6, 2], [7, 3], [8, 4]].forEach(([x, y]) => { G.imp[K(x, y)] = 'road'; });
  G.imp[K(3, 4)] = 'irrigate'; G.imp[K(4, 12)] = 'mine'; G.ex[K(7, 2)] = ['Wheat']; G.ex[K(11, 3)] = ['Oasis']; G.ex[K(3, 7)] = ['Peat'];
  if (window.LEGEND_FOG) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) G.seen[K(x, y)] = x + y > 24 ? 0 : x + y > 19 ? 1 : 2;
  ui.sel = null; AT.reset(); miniFor = null; cam.z = window.LEGEND_Z || 0.62; centerOn(7, 8); invalidate();
  return where.map(w => w.join(' ')).join(', ');
})()
