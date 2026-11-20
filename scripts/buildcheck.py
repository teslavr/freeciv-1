#!/usr/bin/env python3
"""Checks that a player's city never picks its own production: idle after founding and after finishing a build."""
import json
import os
import subprocess
import sys
import time

WV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "wv.py")


def js(code):
    r = subprocess.run([sys.executable, WV, code], capture_output=True, text=True)
    return (r.stdout + r.stderr).strip()


HELP = """const sleep = ms => new Promise(r => setTimeout(r, ms));
const clear = async () => { for (let k = 0; k < 6; k++) { if (!document.querySelector('#modal').hidden) closeModal(); await sleep(120); } };
const endT = async () => { await clear(); ui.forceEnd = true; const t = G.turn; ACT.endTurn(); for (let j = 0; j < 200 && G.turn === t; j++) await sleep(100); await sleep(2000); };
const st = c => ({ turn: G.turn, q: c.queue.map(x => x.k), idle: cityIdle(c), gold: G.gold, sh: c.shields, surplus: c.yld.shields, units: unitsAt(c.x, c.y).filter(u => u.mine).map(u => u.type), people: [c.size, c.worked.length, cityTiles(c).filter(p => c.worked.includes(K(p[0], p[1]))).length] });
"""

print(js("""const n = NATIONS.find(n => S.pickable.has(n[7])); G = null; S.game = {}; S.centered = false; ui.screen = 'loading'; ui.from = []; render();
send('newgame', n[7], ['/set mapsize XYSIZE', '/set xsize 40', '/set ysize 40', '/set topology ""', '/set wrap ""', '/set aifill 2', '/set huts 0', '/set startunits cc', '/easy'].join('|')); return 'start';"""))
t0 = time.time()
while time.time() - t0 < 40 and js("return ui.screen === 'game' && !!G && G.units.some(u => u.mine);") != "true":
    time.sleep(0.5)
print("founded", js(HELP + """await sleep(2500); const s = G.units.find(u => u.mine && UNITS[u.type].settle); ORDER.found(s); await sleep(1500); if (document.querySelector('#doFound')) ACT.foundCity(); await sleep(1500); const c = G.cities[0]; ui.city = c.id; return JSON.stringify(st(c));"""))
print("ordered", js(HELP + """const c = G.cities[0]; ACT.enqueue('Warriors'); await sleep(1200); return JSON.stringify(st(c));"""))
for i in range(30):
    r = js(HELP + """const c = G.cities[0]; await endT(); await sleep(1200); const h = document.querySelector('#modal h2'); const d = st(c); d.asked = h && h.textContent; return JSON.stringify(d);""")
    print(r[:260])
    d = json.loads(r)
    if "Warriors" in d["units"]:
        break
print("idle list", js(HELP + """await clear(); ui.city = G.cities[0].id; goTo('cities'); await sleep(300); const t = document.querySelector('#app .scroll .item').textContent; back(); await sleep(300); return JSON.stringify({ row: t, badge: [...document.querySelectorAll('nav button')].find(b => b.textContent.includes('Города')).textContent });"""))
print("leftover kept when switching kind", js(HELP + """const c = G.cities[0]; const a = st(c); send('cityopts', 0, c.id); await sleep(500); const o = S.opts.get(c.id); const b = o.buildings.map(([id]) => R.builds[id]).find(x => !x.wonder && x.rule !== 'Coinage'); ACT.enqueue(b.rule); await sleep(1200); return JSON.stringify([a, b.rule, st(c)]);"""))
print("next turn", js(HELP + """const c = G.cities[0]; await endT(); return JSON.stringify(st(c));"""))
print("removed", js(HELP + """const c = G.cities[0]; while (c.queue.length) ACT.unqueue(0); await sleep(1200); const a = st(c); await endT(); return JSON.stringify([a, st(c)]);"""))
print("coinage chosen", js(HELP + """const c = G.cities[0]; ACT.enqueue('Coinage'); await sleep(1200); const a = st(c); await endT(); const b = st(c); await endT(); return JSON.stringify([a, b, st(c)]);"""))
print("coinage survives load", js(HELP + """await clear(); send('save'); await sleep(2500); send('saves'); await sleep(1000); const r = allSaves()[0]; ACT.loadName(r.file); await sleep(800); const b = document.querySelector('#modal button.main'); if (b) b.click(); for (let i = 0; i < 80 && !(ui.screen === 'game' && G && G.cities.length && G.cities[0].yld); i++) await sleep(250); await sleep(3000); return JSON.stringify(G.cities.map(st));"""))
print("coinage removed", js(HELP + """const c = G.cities[0]; ACT.unqueue(0); await sleep(1200); const a = st(c); await endT(); return JSON.stringify([a, st(c)]);"""))
print("worker tally", js(HELP + """const c = G.cities[0]; ui.city = c.id; goTo('city'); ACT.cityTab('people'); await sleep(200); const t = document.querySelector('#app .scroll .sub').textContent; ACT.cityTab('main'); back(); return t;"""))
print("many turns for the AI", js(HELP + """for (let i = 0; i < 12; i++) await endT(); await clear(); send('save'); await sleep(2500); send('saves'); await sleep(1000); return JSON.stringify({ turn: G.turn, file: allSaves()[0].file });"""))
