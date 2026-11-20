#!/usr/bin/env python3
"""Compares the turn numbers shown on a path with how long the unit really takes.
Starts a game with several kinds of units and sends them around. Usage: pathcheck.py [samples]"""
import json
import os
import subprocess
import sys
import time

WV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "wv.py")
SAMPLES = int(sys.argv[1]) if len(sys.argv) > 1 else 30


def js(code):
    r = subprocess.run([sys.executable, WV, code], capture_output=True, text=True)
    return (r.stdout + r.stderr).strip()


# One trip: picks a unit and a known tile, reads the prediction, walks there ending turns as needed
TRIP = """
const sleep = ms => new Promise(r => setTimeout(r, ms));
closeModal();
const units = G.units.filter(u => u.mine && u.moves > 0 && !u.status);
if (!units.length) { ui.forceEnd = true; const t = G.turn; ACT.endTurn(); for (let i = 0; i < 100 && G.turn === t; i++) await sleep(100); await sleep(300); return JSON.stringify({ skip: 'no free unit' }); }
const u = units[Math.floor(Math.random() * units.length)];
const cand = [];
for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = u.x + dx, y = u.y + dy; if ((dx || dy) && inMap(x, y) && G.seen[K(x, y)] && !unitsAt(x, y).some(o => !o.mine) && !cityAt(x, y)) cand.push([x, y]); }
cand.sort(() => Math.random() - 0.5);
let path = null, tgt = null;
for (const c of cand.slice(0, 12)) { findPath(u, c[0], c[1]); await sleep(60); const p = findPath(u, c[0], c[1]); if (p && p.length && !p.pending && p.length <= 5) { path = p; tgt = c; break; } }
if (!path) { send('order', u.id, 'skip'); await sleep(150); return JSON.stringify({ skip: 'no path' }); }
const predicted = pathInfo(u, path).turns, start = G.turn, moves = u.moves, text = pathText(u, path), rule = u.type;
sendUnit(u, path, { x: tgt[0], y: tgt[1] });
for (let guard = 0; guard < 14; guard++) {
  for (let i = 0; i < 25 && (u.x !== tgt[0] || u.y !== tgt[1]); i++) await sleep(100);
  if (u.x === tgt[0] && u.y === tgt[1]) break;
  if (!G.units.includes(u)) return JSON.stringify({ skip: 'unit gone' });
  closeModal(); ui.forceEnd = true; const t = G.turn; ACT.endTurn(); for (let i = 0; i < 100 && G.turn === t; i++) await sleep(100); await sleep(250);
}
return JSON.stringify({ rule, moves: +moves.toFixed(2), tiles: path.length, predicted, actual: G.turn - start + 1, text, arrived: u.x === tgt[0] && u.y === tgt[1], terrain: path.map(p => G.map[p[1]][p[0]]).join('') });
"""

print(js("""const n = NATIONS.find(n => S.pickable.has(n[7])); G = null; S.game = {}; S.centered = false; ui.screen = 'loading'; ui.from = []; render();
send('newgame', n[7], ['/set mapsize XYSIZE', '/set xsize 40', '/set ysize 40', '/set topology ""', '/set wrap ""', '/set aifill 2', '/set startunits cxwwaad', '/set generator FRACTAL', '/easy'].join('|')); return 'start';"""))
t0 = time.time()
while time.time() - t0 < 40 and js("return ui.screen === 'game' && !!G && G.units.length > 0;") != "true":
    time.sleep(0.5)
good = bad = 0
for i in range(SAMPLES):
    out = js(TRIP)
    try:
        d = json.loads(out)
    except ValueError:
        print("ERROR", out[:400])
        break
    if "skip" in d:
        continue
    ok = d["arrived"] and d["predicted"] == d["actual"]
    good += ok
    bad += not ok
    print("ok " if ok else "BAD", json.dumps(d, ensure_ascii=False), flush=True)
print(f"matched {good}, wrong {bad}")
