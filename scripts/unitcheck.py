#!/usr/bin/env python3
"""Checks the "to unit" and "next" buttons, above all for units standing in a city."""
import os
import subprocess
import sys
import time

WV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "wv.py")


def js(code):
    r = subprocess.run([sys.executable, WV, code], capture_output=True, text=True)
    return (r.stdout + r.stderr).strip()


print(js("""const n = NATIONS.find(n => S.pickable.has(n[7])); G = null; S.game = {}; S.centered = false; ui.screen = 'loading'; ui.from = []; render();
send('newgame', n[7], ['/set mapsize XYSIZE', '/set xsize 40', '/set ysize 40', '/set topology ""', '/set wrap ""', '/set aifill 2', '/set startunits cwwx', '/easy'].join('|')); return 'start';"""))
t0 = time.time()
while time.time() - t0 < 30 and js("return ui.screen === 'game' && !!G && G.units.some(u => u.mine);") != "true":
    time.sleep(0.5)
HELP = "const sleep = ms => new Promise(r => setTimeout(r, ms)); const state = () => ({ sel: ui.sel, type: selected() && selected().type, card: !!document.querySelector('.card .head'), idle: idleUnits().map(u => u.id), inCity: selected() ? !!cityAt(selected().x, selected().y) : null, centered: selected() ? Math.abs(cam.x - (selected().x - selected().y) * 48) < 2 : null });"
print("found:", js(HELP + "const s = G.units.find(u => u.mine && u.type === 'Settlers'); select(s); await sleep(600); ORDER.found(s); await sleep(1200); ACT.foundCity(); await sleep(1500); return JSON.stringify({ cities: G.cities.map(c => [c.x, c.y]), units: G.units.filter(u => u.mine).map(u => [u.id, u.type, u.x, u.y]), ...state() });"))
print("deselect, then to unit:", js(HELP + "ACT.deselect(); await sleep(500); const before = state(); ACT.nextUnit(); await sleep(800); return JSON.stringify({ before: before.sel, after: state() });"))
print("next, next, next:", js(HELP + "const out = []; for (let i = 0; i < 3; i++) { ACT.nextUnit(); await sleep(600); out.push(ui.sel); } return JSON.stringify({ out, ...state() });"))
print("deselect, to unit again:", js(HELP + "ACT.deselect(); await sleep(400); ACT.nextUnit(); await sleep(700); return JSON.stringify(state());"))
print("away from the unit, to unit:", js(HELP + "const id = ui.sel; ACT.deselect(); await sleep(300); cam.x += 900; cam.y += 700; invalidate(); ACT.nextUnit(); await sleep(800); return JSON.stringify(state());"))
print("order moves on:", js(HELP + "const u = selected(), id = u.id; ORDER.sentry(u); await sleep(900); return JSON.stringify({ was: id, status: u.status, ...state() });"))
print("skipped by next, then the only one left:", js(HELP + """closeModal(); ui.forceEnd = true; const t = G.turn; ACT.endTurn(); for (let i = 0; i < 80 && G.turn === t; i++) await sleep(150); await sleep(800);
  for (const u of G.units.filter(x => x.mine && x.status === 'sentry')) send('order', u.id, 'wake'); await sleep(800);
  const list = idleUnits(); select(list[0]); await sleep(500); const first = ui.sel; ACT.nextUnit(); await sleep(700); const second = ui.sel;
  for (const u of idleUnits().filter(u => u.id !== first)) { select(u); await sleep(400); ORDER.sentry(u); await sleep(700); }
  ACT.deselect(); await sleep(400); const btn = (document.querySelector('[data-act=nextUnit]') || {}).textContent; ACT.nextUnit(); await sleep(900);
  return JSON.stringify({ idleAtStart: list.map(u => u.id), first, second, btn, ...state() });"""))
print("after turn:", js(HELP + "closeModal(); ui.forceEnd = true; const t = G.turn; ACT.endTurn(); for (let i = 0; i < 80 && G.turn === t; i++) await sleep(150); await sleep(800); ACT.deselect(); await sleep(300); ACT.nextUnit(); await sleep(700); return JSON.stringify({ turn: G.turn, ...state() });"))
