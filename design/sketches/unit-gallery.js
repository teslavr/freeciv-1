(() => {
  let g = document.getElementById('gal'); if (g) g.remove();
  g = document.createElement('canvas'); g.id = 'gal';
  const W = innerWidth, H = innerHeight, d = 2;
  g.width = W * d; g.height = H * d; g.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9999';
  document.body.appendChild(g);
  const x = g.getContext('2d'); x.scale(d, d);
  x.fillStyle = 'rgb(116,172,72)'; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgb(238,202,130)'; x.fillRect(0, 0, W / 3, H);
  x.fillStyle = 'rgb(44,156,190)'; x.fillRect(W * 2 / 3, 0, W / 3, H);
  const list = [['warriors', 'Warriors'], ['phalanx', 'Phalanx'], ['archers', 'Archers'], ['legion', 'Legion'], ['pikemen', 'Pikemen'], ['rifle', 'Musketeers'], ['rifle', 'Riflemen'], ['rifle', 'Alpine Troops'], ['rifle', 'Partisan'], ['rifle', 'Fanatics'], ['rifle', 'Marines'], ['rifle', 'Paratroopers'], ['explorer', 'Explorer'], ['workers', 'Workers'], ['workers', 'Engineers'], ['diplomat', 'Diplomat'], ['diplomat', 'Spy'], ['settlers', 'Settlers'], ['horsemen', 'Horsemen'], ['horsemen', 'Knights'], ['horsemen', 'Crusaders'], ['horsemen', 'Dragoons'], ['horsemen', 'Cavalry'], ['chariot', 'Chariot'], ['elephants', 'Elephants'], ['siege', 'Catapult'], ['siege', 'Cannon'], ['siege', 'Artillery'], ['tank', 'Armor'], ['tank', 'Mech. Inf.'], ['sail', 'Trireme'], ['sail', 'Caravel'], ['sail', 'Galleon'], ['sail', 'Frigate'], ['steam', 'Ironclad'], ['steam', 'Destroyer'], ['plane', 'Fighter'], ['plane', 'Bomber'], ['plane', 'Helicopter'], ['missile', 'Cruise']];
  const old = artOf, map = new Map(list.map(([a, r]) => [r, a])); artOf = r => map.get(r) || old(r);
  const cols = window.GAL_COLS || 8, cw = W / cols, s = window.GAL_S || 1, rowH = 96 * s;
  const from = window.GAL_FROM || 0;
  list.slice(from).forEach(([a, r], i) => {
    const cx = (i % cols + .5) * cw, cy = 80 * s + Math.floor(i / cols) * rowH;
    x.save(); x.translate(cx, cy); x.scale(s, s);
    if (window.GAL_DRAW) window.GAL_DRAW(x, r, i); else {
      // through the same cache the map uses, so the picture is the one the player gets
      const img = document.createElement('canvas'); img.width = SPRITE_W * 3; img.height = SPRITE_H * 3;
      const q = img.getContext('2d'); q.scale(3, 3); q.translate(SPRITE_X, SPRITE_Y); paintUnit(q, r, window.GAL_FRAME != null ? window.GAL_FRAME : i % 2 ? 3 : -1, window.GAL_POSE != null ? window.GAL_POSE : i % 2 ? 'walk' : '', i % 9 === 8, i % 7 === 6, i % 3); unevenly(q, img.width, img.height);
      x.fillStyle = 'rgba(10,25,20,.3)'; x.beginPath(); x.ellipse(3, 4, baseOf(r), baseOf(r) * 0.44, 0, 0, Math.PI * 2); x.fill();
      x.drawImage(img, -SPRITE_X, -SPRITE_Y, SPRITE_W, SPRITE_H);
    }
    x.restore();
  });
  artOf = old;
  return list.length;
})()
