#!/usr/bin/env python3
"""Checks the city governor: with a goal the city picks its own production, without one it waits for the player."""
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
const endT = async () => { await clear(); ui.forceEnd = true; const t = G.turn; ACT.endTurn(); for (let j = 0; j < 300 && G.turn === t; j++) await sleep(100); await sleep(1500); };
const st = c => ({ name: c.name, turn: G.turn, on: c.gov.on, goal: c.gov.goal, q: c.queue.map(x => x.k), idle: cityIdle(c), size: c.size, sh: c.shields, surplus: c.yld.shields, food: c.yld.surplus });
const found = async () => { for (const s of G.units.filter(u => u.mine && UNITS[u.type].settle)) { ui.sel = s.id; ORDER.found(s); await sleep(1500); if (document.querySelector('#doFound')) ACT.foundCity(); await sleep(1500); await clear(); } };
"""

if len(sys.argv) > 1 and sys.argv[1] == "nothing":
    # No techs, a defender and a worker at hand, size 1: nothing is worth building until the city grows
    print(js("""const n = NATIONS.find(n => S.pickable.has(n[7])); G = null; S.game = {}; S.centered = false; ui.screen = 'loading'; ui.from = []; render();
send('newgame', n[7], ['/rulesetdir classic', '/set mapsize XYSIZE', '/set xsize 40', '/set ysize 40', '/set topology ""', '/set wrap ""', '/set aifill 2', '/set huts 0', '/set startunits cdw', '/easy'].join('|')); return 'start';"""))
    t0 = time.time()
    while time.time() - t0 < 40 and js("return ui.screen === 'game' && !!G && G.units.some(u => u.mine);") != "true":
        time.sleep(0.5)
    print("founded", js(HELP + """await sleep(2500); await found(); return JSON.stringify(G.cities.map(st));"""))
    print("goal set", js(HELP + """await clear(); const c = G.cities[0]; ui.city = c.id; ACT.govGoal('shields'); await sleep(1500); ui.cityTab = 'main'; goTo('city'); await sleep(400); const text = document.querySelector('#screen').textContent; const gold = !!document.querySelector('#screen .box[style*="--gold"]'); back(); await sleep(200); goTo('cities'); await sleep(300); const row = document.querySelector('#screen .scroll .item').textContent; back(); return JSON.stringify({ c: st(c), note: /Управляющему пока нечего строить/.test(text), gold, row });"""))
    for i in range(45):
        r = js(HELP + """await endT(); const c = G.cities[0]; const h = document.querySelector('#modal h2'); return JSON.stringify([st(c), h && h.textContent, G.units.filter(u => u.mine).map(u => u.type)]);""")
        print(r[:300])
        if '"q":[]' not in r:
            break
    sys.exit(0)

print(js("""const n = NATIONS.find(n => S.pickable.has(n[7])); G = null; S.game = {}; S.centered = false; ui.screen = 'loading'; ui.from = []; render();
send('newgame', n[7], ['/rulesetdir classic', '/set mapsize XYSIZE', '/set xsize 40', '/set ysize 40', '/set topology ""', '/set wrap ""', '/set aifill 2', '/set huts 0', '/set startunits cccc', '/set techlevel 25', '/set dispersion 4', '/set citymindist 2', '/easy'].join('|')); return 'start';"""))
t0 = time.time()
while time.time() - t0 < 40 and js("return ui.screen === 'game' && !!G && G.units.some(u => u.mine);") != "true":
    time.sleep(0.5)
print("settlers", js(HELP + """await sleep(2500); return JSON.stringify(G.units.filter(u => u.mine).map(u => [u.type, u.x, u.y]));"""))
print("founded", js(HELP + """await found(); return JSON.stringify(G.cities.map(st));"""))
print("no goal, three turns", js(HELP + """for (let i = 0; i < 3; i++) await endT(); return JSON.stringify(G.cities.map(st));"""))
print("goals set", js(HELP + """await clear(); const goals = ['food', 'shields', 'sci']; G.cities.slice(0, 3).forEach((c, i) => { ui.city = c.id; ACT.govGoal(goals[i]); }); await sleep(2000); return JSON.stringify(G.cities.map(st));"""))
for i in range(50):
    r = js(HELP + """await endT(); const o = G.cities.map(c => [c.name, c.gov.on ? c.gov.goal : '-', c.size, c.yld.surplus, c.yld.shields, c.queue.map(x => x.k).join(',')]); return JSON.stringify([G.turn, G.units.filter(u => u.mine).length, o]);""")
    print(r[:520])
print("journal", js("""return G.journal.filter(j => /совет|advisor/i.test(j.text)).slice(0, 40).reverse().map(j => j.turn + " " + j.text).join("\\n");""")[:3600])
print("own order first", js(HELP + """await clear(); const c = G.cities[0]; ui.city = c.id; c.queue = []; queueChanged(c); await sleep(800); send('cityopts', 0, c.id); await sleep(500); const b = S.opts.get(c.id).buildings.map(([id]) => R.builds[id]).find(x => !x.wonder && x.rule !== 'Coinage'); ACT.enqueue(b ? b.rule : 'Warriors'); await sleep(1200); return JSON.stringify(st(c));"""))
print("chosen coinage", js(HELP + """await clear(); const c = G.cities[1]; ui.city = c.id; c.queue = [{ k: COINAGE }]; queueChanged(c); await sleep(1000); for (let i = 0; i < 2; i++) await endT(); return JSON.stringify(st(c));"""))
print("switched off", js(HELP + """await clear(); const c = G.cities.find(o => o.gov.on && o.queue.length && o.queue[0].k !== COINAGE); ui.city = c.id; ACT.govToggle(); await sleep(800); c.queue = []; queueChanged(c); await sleep(800); for (let i = 0; i < 2; i++) await endT(); return JSON.stringify(st(c));"""))
print("tile tap", js(HELP + """await clear(); const c = G.cities.find(o => o.gov.on && o.queue.length && o.queue[0].k !== COINAGE); if (!c) return 'no city with a goal'; ui.city = c.id; const before = st(c); const p = cityTiles(c).find(p => !(p[0] === c.x && p[1] === c.y)); cityWorkerTap(c, p[0], p[1]); await sleep(300); const said = document.querySelector('#toast') ? document.querySelector('#toast').textContent : ''; await sleep(1000); const after = st(c); c.queue = []; queueChanged(c); await sleep(800); for (let i = 0; i < 2; i++) await endT(); const h = document.querySelector('#modal h2'); return JSON.stringify({ before, said, after, later: st(c), window: h && h.textContent });"""))
print("before load", js(HELP + """await clear(); send('save'); await sleep(2500); send('saves'); await sleep(1000); return JSON.stringify(G.cities.map(st));"""))
print("after load", js(HELP + """const r = allSaves()[0]; ACT.loadName(r.file); await sleep(800); const b = document.querySelector('#modal button.main'); if (b) b.click(); for (let i = 0; i < 80 && !(ui.screen === 'game' && G && G.cities.length && G.cities[0].yld); i++) await sleep(250); await sleep(3000); return JSON.stringify(G.cities.map(st));"""))
print("turn after load", js(HELP + """await endT(); return JSON.stringify(G.cities.map(st));"""))
