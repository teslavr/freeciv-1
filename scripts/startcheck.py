#!/usr/bin/env python3
"""Checks every way of getting into a game: from the menu, over a running game, loading, and after the server died."""
import json
import os
import subprocess
import sys
import time

WV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "wv.py")
ADB = os.path.expanduser("~/Library/Android/sdk/platform-tools/adb")


def js(code):
    r = subprocess.run([sys.executable, WV, code], capture_output=True, text=True)
    return (r.stdout + r.stderr).strip()


def wait_game(secs=30):
    t0 = time.time()
    while time.time() - t0 < secs:
        if js("return ui.screen === 'game' && !!G && G.units.some(u => u.mine);") == "true":
            return True
        time.sleep(0.5)
    return False


STATE = "return JSON.stringify({ screen: ui.screen, errors: window.__errs, game: !!G, turn: G && G.turn, units: G && G.units.filter(u => u.mine).map(u => UNITS[u.type].name), cities: G && G.cities.map(c => c.name), modal: document.querySelector('#modal').hidden ? '' : document.querySelector('#modal').textContent.slice(0, 60) });"
js("window.__errs = []; const h = HANDLERS.error; HANDLERS.error = m => { window.__errs.push(m.what); h(m); }; return 1;")
print("nation shown:", js("goTo('newgame'); const t = document.querySelector('#screen').textContent; back(); return /Не выбрана/.test(t) ? 'Не выбрана' : t.slice(0, 60);"))
print("start without nation:", js("ACT.startGame(); const s = ui.screen; ui.screen = 'menu'; ui.from = []; render(); return s;"))
js("ui.setup = { hard: 1, size: 0, rivals: 0, land: 1 }; ui.pick = NATIONS.findIndex(n => S.pickable.has(n[7])); ACT.startGame(); return 1;")
print("1 from menu:", wait_game(), js(STATE))
print("  found:", js("const sleep = ms => new Promise(r => setTimeout(r, ms)); if (!G.research.cur && G.canLearn.size) { ACT.setTech([...G.canLearn][0]); await sleep(500); } if (!document.querySelector('#modal').hidden) closeModal(); const s = G.units.find(u => u.mine); select(s); await sleep(600); ORDER.found(s); for (let i = 0; i < 100 && !document.querySelector('#cityname'); i++) await sleep(100); ACT.foundCity(); await sleep(1500); ui.forceEnd = true; const t = G.turn; ACT.endTurn(); for (let i = 0; i < 80 && G.turn === t; i++) await sleep(150); await sleep(1500); send('saves'); await sleep(500); return JSON.stringify({ cities: G.cities.map(c => c.name), turn: G.turn, saves: S.saves.length });"))
print("2 new game over a running one:", js("ui.screen = 'menu'; ui.from = []; render(); ACT.startGame(); const m = document.querySelector('#modal').textContent.slice(0, 30); ACT._confirmRun(); return m;"))
print("  ", wait_game(), js(STATE))
print("3 load over a running one:", js("ui.screen = 'menu'; ui.from = []; render(); const f = S.saves.find(r => /T0002/.test(r.name)) || S.saves[0]; ACT.loadName(f.name); ACT._confirmRun(); return f.name;"))
print("  ", wait_game(), js(STATE))
# The save holds a town and no unit: the view must still come to the player's land
time.sleep(1)
print("   view on the town:", js("const c = G.cities[0], [x, y] = tileAt(W / 2, centerY()); return c ? Math.max(Math.abs(x - c.x), Math.abs(y - c.y)) <= 1 : 'no town';"))
pid = subprocess.run([ADB, "shell", "ps -A | grep libfreeciv-server | awk '{print $2}'"], capture_output=True, text=True).stdout.split()
print("4 server killed:", pid)
for p in pid:
    subprocess.run([ADB, "shell", "run-as", "org.freeciv.android", "kill", "-9", p])
time.sleep(4)
print("  ", js(STATE), js("return JSON.stringify({ rules: R.ready, toast: document.querySelector('#toast').textContent.slice(0, 60), saves: S.saves.length });"))
print("5 new game after that:", js("ACT.startGame(); return ui.screen;"))
print("  ", wait_game(), js(STATE))
