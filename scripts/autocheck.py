#!/usr/bin/env python3
"""Sets every kind of unit to automatic and checks what it really does over a few turns."""
import json
import os
import subprocess
import sys
import time

WV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "wv.py")


def js(code):
    r = subprocess.run([sys.executable, WV, code], capture_output=True, text=True)
    return (r.stdout + r.stderr).strip()


print(js("""const n = NATIONS.find(n => S.pickable.has(n[7])); G = null; S.game = {}; S.centered = false; ui.screen = 'loading'; ui.from = []; render();
send('newgame', n[7], ['/set mapsize XYSIZE', '/set xsize 60', '/set ysize 60', '/set topology ""', '/set wrap ""', '/set aifill 2', '/set startunits ccxwdda', '/set borders EXPAND', '/easy'].join('|')); return 'start';"""))
t0 = time.time()
while time.time() - t0 < 30 and js("return ui.screen === 'game' && !!G && G.units.some(u => u.mine);") != "true":
    time.sleep(0.5)
SNAP = "return JSON.stringify({ turn: G.turn, seen: G.seen.filter(Boolean).length, units: G.units.filter(u => u.mine).map(u => [u.type, u.x, u.y, u.status]), imp: Object.keys(G.imp).length });"
print("start", js(SNAP))
print("auto:", js("""const sleep = ms => new Promise(r => setTimeout(r, ms)); const out = [];
for (const u of G.units.filter(x => x.mine)) { select(u); await sleep(500); const a = unitActions(u), quick = [...a.orders.filter(x => x.id.startsWith('auto'))]; out.push([u.type, quick.map(q => q.id)]); if (quick[0]) ORDER[quick[0].id](u); await sleep(300); }
return JSON.stringify(out);"""))
for i in range(5):
    print(js("""const sleep = ms => new Promise(r => setTimeout(r, ms)); closeModal(); ui.forceEnd = true; const t = G.turn; ACT.endTurn(); for (let j = 0; j < 100 && G.turn === t; j++) await sleep(100); await sleep(700);""" + SNAP)[:420])
