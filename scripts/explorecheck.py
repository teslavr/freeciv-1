#!/usr/bin/env python3
"""Plays turns with every unit exploring and measures how evenly the land gets explored."""
import json
import math
import os
import subprocess
import sys
import time

WV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "wv.py")
TURNS = int(sys.argv[1]) if len(sys.argv) > 1 else 30
SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else 80


def js(code):
    r = subprocess.run([sys.executable, WV, code], capture_output=True, text=True)
    return (r.stdout + r.stderr).strip()


print(js(f"""const n = NATIONS.find(n => S.pickable.has(n[7])); G = null; S.game = {{}}; S.centered = false; ui.screen = 'loading'; ui.from = []; render();
send('newgame', n[7], ['/set mapsize XYSIZE', '/set xsize {SIZE}', '/set ysize {SIZE}', '/set topology ""', '/set wrap ""', '/set aifill 2', '/set landmass 60', '/set generator FRACTAL', '/set startunits cddax', '/set borders EXPAND', '/easy'].join('|')); return 'start';"""))
t0 = time.time()
while time.time() - t0 < 40 and js("return ui.screen === 'game' && !!G && G.units.some(u => u.mine);") != "true":
    time.sleep(0.5)
# A city gives the units a home to spread out from
print(js("""const sleep = ms => new Promise(r => setTimeout(r, ms)); const s = G.units.find(u => u.mine && u.type === 'Settlers'); ORDER.found(s); await sleep(1200); const name = document.querySelector('#doFound'); if (name) ACT.foundCity(); await sleep(1200); return JSON.stringify({ cities: G.cities.map(c => [c.name, c.x, c.y]) });"""))
print(js("""const sleep = ms => new Promise(r => setTimeout(r, ms)); const out = [];
window.__cams = []; const baseCenter = centerOn; centerOn = (x, y, a) => { window.__cams.push([x, y, Math.round(performance.now())]); baseCenter(x, y, a); };
for (const u of G.units.filter(x => x.mine)) { const d = UNITS[u.type]; if (d.work && !d.settle) continue; select(u); await sleep(400); send('order', u.id, 'explore'); out.push(u.type); await sleep(200); }
return JSON.stringify(out);"""))
traces = {}
home = json.loads(js("return JSON.stringify([G.cities[0].x, G.cities[0].y]);"))
curve = []
for i in range(TURNS):
    r = js("""const sleep = ms => new Promise(r => setTimeout(r, ms)); closeModal(); ui.forceEnd = true; const t = G.turn; window.__cams.length = 0; ACT.endTurn(); for (let j = 0; j < 150 && G.turn === t; j++) await sleep(100); await sleep(2500); return JSON.stringify({ turn: G.turn, seen: G.seen.filter(Boolean).length, units: G.units.filter(u => u.mine).map(u => [u.id, u.type, u.x, u.y, u.status]), cams: window.__cams.length });""")
    try:
        d = json.loads(r)
    except Exception:
        print("bad", r[:300])
        continue
    curve.append(d["seen"])
    for uid, typ, x, y, st in d["units"]:
        traces.setdefault((uid, typ), []).append((x, y))
    print(d["turn"], "seen", d["seen"], "camera moves", d["cams"], [(u[1][:4], u[2], u[3], u[4]) for u in d["units"]])
# How long a unit keeps walking in one direction
for key, t in traces.items():
    best = cur = 1
    prev = None
    for a, b in zip(t, t[1:]):
        dd = (b[0] > a[0]) - (b[0] < a[0]), (b[1] > a[1]) - (b[1] < a[1])
        cur = cur + 1 if dd == prev and dd != (0, 0) else 1
        prev = dd
        best = max(best, cur)
    print(key, "longest straight run", best, "farthest from home", round(max(math.hypot(x - home[0], y - home[1]) for x, y in t)))
print(js(f"""const c = [{home[0]}, {home[1]}]; let far = 0, inside = 0, open = 0; for (let y = 0; y < {SIZE}; y++) for (let x = 0; x < {SIZE}; x++) if (G.seen[K(x, y)]) far = Math.max(far, Math.hypot(x - c[0], y - c[1])); for (let y = 0; y < {SIZE}; y++) for (let x = 0; x < {SIZE}; x++) if (Math.hypot(x - c[0], y - c[1]) <= far) {{ inside++; if (G.seen[K(x, y)]) open++; }} return JSON.stringify({{ far: Math.round(far), inside, open, percent: Math.round(100 * open / inside) }});"""))
print("map:")
print(js(f"""let out = ''; const c = [{home[0]}, {home[1]}]; for (let y = 0; y < {SIZE}; y += 2) {{ for (let x = 0; x < {SIZE}; x++) {{ const k = K(x, y); out += x === c[0] && y === c[1] ? 'H' : !G.seen[k] ? ' ' : T(x, y).ocean ? '~' : '#'; }} out += '\\n'; }} return out;"""))
