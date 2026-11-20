#!/usr/bin/env python3
"""Plays one scripted opening through the interface on the running app and prints what happened.
Each step is the body of an async function: it returns what should be printed."""
import os
import subprocess
import sys
import time

WV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "wv.py")


def js(code):
    r = subprocess.run([sys.executable, WV, code], capture_output=True, text=True)
    return (r.stdout + r.stderr).strip()


def step(name, code, limit=700):
    print(f"{name}: {js(code)[:limit]}")


SLEEP = "const sleep = ms => new Promise(r => setTimeout(r, ms));"
step("start", "ui.setup = { hard: 0, size: 0, rivals: 0, land: 1 }; ui.pick = NATIONS.findIndex(n => S.pickable.has(n[7])); ACT.startGame(); return ui.screen;")
t0 = time.time()
while time.time() - t0 < 30 and js("return ui.screen === 'game' && !!G && G.units.length > 0;") != "true":
    time.sleep(0.5)
step("state", "return JSON.stringify({ t: Math.round(performance.now()), gold: G.gold, year: G.year, sel: ui.sel, research: G.research, units: G.units.map(u => [UNITS[u.type].name, u.x, u.y, u.moves]) });")
step("actions", SLEEP + "const s = G.units.find(u => u.type === 'Settlers'); select(s); await sleep(900); return JSON.stringify(unitActions(s));")
step("found", SLEEP + "const s = G.units.find(u => u.type === 'Settlers'); select(s); await sleep(800); ORDER.found(s); await sleep(1500); const m = document.querySelector('#modal'); return m.hidden ? 'no modal' : m.textContent.slice(0, 40) + ' / ' + (document.querySelector('#cityname') || {}).value;")
step("named", SLEEP + "if (!document.querySelector('#cityname')) return 'no dialog'; ACT.foundCity(); await sleep(2500); return JSON.stringify(G.cities.map(c => ({ n: c.name, s: c.size, q: c.queue, y: c.yld, w: c.worked.length, b: c.buildings })));")
step("city", SLEEP + "const c = G.cities[0]; if (!c) return 'no city'; openCity(c.id); await sleep(1200); const o = S.opts.get(c.id); return JSON.stringify({ screen: ui.screen, u: o && o.units.length, b: o && o.buildings.length, t: o && o.tiles.length, first: o && o.units[0] });")
step("production", SLEEP + "const c = G.cities[0]; if (!c) return 'no city'; goTo('production'); await sleep(700); ACT.enqueue('Workers'); await sleep(1200); return JSON.stringify(c.queue);")
step("research", SLEEP + "ui.screen = 'game'; ui.from = []; render(); const can = [...G.canLearn]; ACT.setTech(can[0]); await sleep(1200); return JSON.stringify({ can: can.slice(0, 5), r: G.research });")
step("endturn", SLEEP + "ui.forceEnd = true; const t = G.turn; ACT.endTurn(); for (let i = 0; i < 80 && G.turn === t; i++) await sleep(300); return JSON.stringify({ turn: G.turn, year: G.year, gold: G.gold, waiting: G.waiting, cities: G.cities.map(c => [c.name, c.yld]) });")
step("save", SLEEP + "ACT.saveNow(); await sleep(1500); return JSON.stringify(S.saves.slice(0, 3));")
step("diplomacy", SLEEP + "return JSON.stringify(G.rivals.map(p => [p.name, p.ds, p.nation, p.score, p.rgb]));")
step("journal", "return JSON.stringify(G.journal.slice(0, 5));")
step("log", "return JSON.stringify(FClog.slice(-3));")
