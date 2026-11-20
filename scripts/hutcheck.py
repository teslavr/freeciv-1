#!/usr/bin/env python3
"""Plays turns on a map full of villages with exploring units and reports every reward window that opened."""
import json
import os
import subprocess
import sys
import time

WV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "wv.py")
TURNS = int(sys.argv[1]) if len(sys.argv) > 1 else 12


def js(code):
    r = subprocess.run([sys.executable, WV, code], capture_output=True, text=True)
    return (r.stdout + r.stderr).strip()


print(js("""const n = NATIONS.find(n => S.pickable.has(n[7])); G = null; S.game = {}; S.centered = false; ui.screen = 'loading'; ui.from = []; render();
send('newgame', n[7], ['/set mapsize XYSIZE', '/set xsize 50', '/set ysize 50', '/set topology ""', '/set wrap ""', '/set aifill 2', '/set landmass 60', '/set generator FRACTAL', '/set huts 500', '/set startunits cxxxxdd', '/set borders EXPAND', '/easy'].join('|')); return 'start';"""))
t0 = time.time()
while time.time() - t0 < 40 and js("return ui.screen === 'game' && !!G && G.units.some(u => u.mine);") != "true":
    time.sleep(0.5)
print(js("""window.__huts = []; window.__tech = 0; window.__events = [];
const baseFound = hutFound; hutFound = m => { window.__events.push([m.ev, m.turn, m.text]); baseFound(m); };
const baseModal = modal; modal = inner => { baseModal(inner); const h = document.querySelector('#modal h2'); window.__huts.push([G.turn, h ? h.textContent : '?', S.hut ? [S.hut.x, S.hut.y] : null]); };
return 'hooked ' + G.units.filter(u => u.mine).length;"""))
print(js("""const sleep = ms => new Promise(r => setTimeout(r, ms)); const out = [];
for (const u of G.units.filter(x => x.mine)) { const d = UNITS[u.type]; if (d.work && !d.settle) continue; if (d.settle) continue; send('order', u.id, 'explore'); out.push(u.type); await sleep(150); }
await sleep(1500); return JSON.stringify(out);"""))
for i in range(TURNS):
    print(js("""const sleep = ms => new Promise(r => setTimeout(r, ms));
const closeAll = async () => { for (let i = 0; i < 12; i++) { if (!document.querySelector('#modal').hidden) { const main = document.querySelector('#modal button.main') || document.querySelector('#modal button.btn'); main.click(); } await sleep(150); } };
await closeAll(); ui.forceEnd = true; const t = G.turn; ACT.endTurn(); for (let j = 0; j < 200 && G.turn === t; j++) { await sleep(100); }
await sleep(2500); await closeAll();
return JSON.stringify({ turn: G.turn, units: G.units.filter(u => u.mine).length, windows: window.__huts.length, events: window.__events.length, queued: S.huts.length });"""))
print(js("return JSON.stringify({ windows: window.__huts, events: window.__events }, null, 0);"))
