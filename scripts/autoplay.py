#!/usr/bin/env python3
"""Plays many turns against the AI through the interface and reports trouble. Usage: autoplay.py [turns] [size] [level]"""
import json
import os
import subprocess
import sys
import time

WV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "wv.py")
TURNS = int(sys.argv[1]) if len(sys.argv) > 1 else 30
SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else 0
LEVEL = int(sys.argv[3]) if len(sys.argv) > 3 else 1  # 0 easy, 1 normal, 2 hard
TIMEOUT = 120


def js(code):
    r = subprocess.run([sys.executable, WV, code], capture_output=True, text=True)
    return (r.stdout + r.stderr).strip()


# Gives every free unit and idle city something sensible to do, the way a lazy player would
ROUND = """
const sleep = ms => new Promise(r => setTimeout(r, ms));
const notes = [];
const m = document.querySelector('#modal');
if (!m.hidden) { notes.push('modal: ' + m.textContent.slice(0, 80)); if (S.deal) { ACT.treatyCancel(); } else if (ACT._actor) { const a = ACT._actionData; notes.push('actions: ' + a.list.map(x => x.name).join(',')); ACT.doAction(0); } else if (document.querySelector('#cityname')) { ACT.foundCity(); } else closeModal(); await sleep(300); }
for (const u of G.units.filter(x => x.mine && x.moves > 0 && !x.status).slice(0, 14)) {
  select(u); await sleep(220);
  const can = S.can.get(u.id) || [], has = id => can.some(c => c.id === id);
  if (has('found') && G.cities.length < 8) { ORDER.found(u); await sleep(500); if (document.querySelector('#cityname')) ACT.foundCity(); await sleep(250); }
  else if (has('auto')) ORDER.autowork(u);
  else if (has('explore')) ORDER.autoexplore(u);
  else if (has('fortify')) ORDER.fortify(u);
  else ORDER.skip(u);
  await sleep(120);
  if (ACT._actor) { const a = ACT._actionData; notes.push('actions: ' + a.list.map(x => x.name).join(',')); ACT.cancelAction(); }
}
for (const c of G.cities) { if (c.queue.length < 2) { const opts = await (async () => { send('cityopts', 0, c.id); await sleep(150); return S.opts.get(c.id); })(); if (opts) { const list = opts.buildings.length ? opts.buildings : opts.units; const it = list[Math.random() * list.length | 0]; if (it) { const k = opts.buildings.length ? R.builds[it[0]].rule : R.units[it[0]].rule; if (!c.queue.some(q => q.k === k)) { c.queue.push({ k }); queueChanged(c); } } } } }
if (!G.research.cur && G.canLearn.size) ACT.setTech([...G.canLearn][0]);
const met = G.rivals.filter(p => p.ds !== undefined && p.ds !== 5 && p.ai);
if (met.length && !window.__talked) { window.__talked = 1; ACT.talk(met[0].id); await sleep(800); notes.push('treaty: ' + JSON.stringify(S.deal && { clauses: S.deal.clauses.length, mine: S.deal.myTechs.length, theirs: S.deal.theirTechs.length })); if (S.deal) { ACT.clauseAdd(S.game.me + ':' + CLAUSE.embassy + ':0'); await sleep(700); notes.push('clause: ' + JSON.stringify(S.deal.clauses) ); ACT.treatyAccept(); await sleep(800); if (S.deal) ACT.treatyCancel(); } }
ui.forceEnd = true; const t = G.turn, t0 = performance.now(); ACT.endTurn();
for (let i = 0; i < 200 && G.turn === t; i++) await sleep(150);
return JSON.stringify({ turn: G.turn, ms: Math.round(performance.now() - t0), gold: G.gold, cities: G.cities.length, units: G.units.filter(x => x.mine).length, foreign: G.units.length - G.units.filter(x => x.mine).length, others: G.others.length, met: met.length, tech: G.techs.length, year: G.year, journal: G.journal.length, notes });
"""

print(js("ui.setup = { hard: %d, size: %d, rivals: 1, land: 1 }; ui.pick = NATIONS.findIndex(n => S.pickable.has(n[7])); ACT.startGame(); if (document.querySelector('#okBtn')) ACT._confirmRun(); return 'start';" % (LEVEL, SIZE)))
t0 = time.time()
while time.time() - t0 < 40 and js("return ui.screen === 'game' && !!G && G.units.length > 0;") != "true":
    time.sleep(0.5)
print("world ready in", round(time.time() - t0, 1), "s", js("return JSON.stringify({ n: G.n, seen: G.seen.filter(Boolean).length })"))
last = None
for i in range(TURNS):
    out = js(ROUND)
    print(out[:520], flush=True)
    if "not running" in out or "EXCEPTION" in out:
        break
    try:
        d = json.loads(out)
    except ValueError:
        break
    if last == d["turn"]:
        print("STUCK: the turn did not change", flush=True)
        break
    last = d["turn"]
print(js("return JSON.stringify(G.journal.slice(0, 12).map(j => j.kind + ': ' + j.text))")[:1400])
