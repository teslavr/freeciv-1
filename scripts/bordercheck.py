#!/usr/bin/env python3
"""Founds a city and checks that everything inside its borders is visible at once."""
import os
import subprocess
import sys
import time

WV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "wv.py")


def js(code):
    r = subprocess.run([sys.executable, WV, code], capture_output=True, text=True)
    return (r.stdout + r.stderr).strip()


# Tiles within the border radius, seen and owned, away from the map edge
COUNT = """const c = G.cities[0], r2 = %d, list = [];
for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) { const x = c.x + dx, y = c.y + dy; if (dx * dx + dy * dy <= r2 && inMap(x, y)) list.push(K(x, y)); }
return JSON.stringify({ inside: list.length, seen: list.filter(k => G.seen[k]).length, inSight: list.filter(k => G.seen[k] === 2).length, owned: list.filter(k => G.owners.get(k) === S.game.me).length, seenTotal: G.seen.filter(Boolean).length });"""
print(js("ui.setup = { hard: 1, size: 3, rivals: 1, land: 1 }; ui.pick = NATIONS.findIndex(n => S.pickable.has(n[7])); ACT.startGame(); if (document.querySelector('#okBtn')) ACT._confirmRun(); return 'start';"))
t0 = time.time()
while time.time() - t0 < 30 and js("return ui.screen === 'game' && !!G && G.units.some(u => u.mine);") != "true":
    time.sleep(0.5)
print("before:", js("return JSON.stringify({ seen: G.seen.filter(Boolean).length, borders: FClog.filter(s => /borders/.test(s)).slice(-1) });"))
print("found:", js("const sleep = ms => new Promise(r => setTimeout(r, ms)); const s = G.units.find(u => u.mine); select(s); await sleep(700); ORDER.found(s); await sleep(1200); ACT.foundCity(); await sleep(2000); return JSON.stringify(G.cities.map(c => [c.name, c.x, c.y]));"))
print("after:", js(COUNT % 5))
print("radius 17:", js(COUNT % 17))
# The border grows with the city: every owned tile must be in sight, and none may stay unknown
GROW = """const sleep = ms => new Promise(r => setTimeout(r, ms)); const c = G.cities[0]; closeModal();
for (let i = 0; i < 40 && c.size < %d; i++) { closeModal(); ui.forceEnd = true; const t = G.turn; ACT.endTurn(); for (let j = 0; j < 80 && G.turn === t; j++) await sleep(100); await sleep(150); }
await sleep(800); const r2 = 5 + c.size, list = [];
for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) { const x = c.x + dx, y = c.y + dy; if (dx * dx + dy * dy <= r2 && inMap(x, y)) list.push(K(x, y)); }
const owned = [...G.owners.entries()].filter(e => e[1] === S.game.me).map(e => e[0]);
return JSON.stringify({ turn: G.turn, size: c.size, r2, inRadius: list.length, seen: list.filter(k => G.seen[k]).length, owned: owned.length, ownedInSight: owned.filter(k => G.seen[k] === 2).length, ownedFogged: owned.filter(k => G.seen[k] === 1).length });"""
print("size 3:", js(GROW % 3))
print("size 5:", js(GROW % 5))
