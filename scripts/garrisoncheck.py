#!/usr/bin/env python3
"""Plays AI-only games on the host server and counts, every few turns, the towns standing empty,
with one soldier, and with two or more.

Usage: garrisoncheck.py [--seeds 3] [--turns 150] [--stock] LEVELS...

The server comes from scripts/build-host-server.sh; --stock plays on Freeciv without this
project's changes (deps/hostsrv/stock).
"""
import argparse
import os
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOST = os.path.join(ROOT, "deps", "hostsrv")
# Players are created as p0..p3 (the server shows them as P0..P3); barbarians are left out
LUA = """function fc_garrison_count(turn, year)
  if turn % 10 ~= 0 then return end
  for p in players_iterate() do
    if p.is_alive and string.match(p.name, "^[pP]%d$") then
      local n0, n1, n2, all = 0, 0, 0, 0
      for c in p:cities_iterate() do
        local s = 0
        for u in c.tile:units_iterate() do
          if u.owner == p and not u.utype:has_flag("NonMil") then s = s + 1 end
        end
        all = all + 1
        if s == 0 then n0 = n0 + 1 elseif s == 1 then n1 = n1 + 1 else n2 = n2 + 1 end
      end
      log.normal("GARRISON %d %d %d %d %d %d", turn, p.id, all, n0, n1, n2)
    end
  end
end
signal.connect("turn_begin", "fc_garrison_count")
"""


def play(job):
    n, level, seed, a = job
    d = os.path.join(HOST, "garrison", f"g{n}")
    shutil.rmtree(d, ignore_errors=True)
    os.makedirs(d)
    cmds = ["rulesetdir classic", "set mapsize XYSIZE", f"set xsize {a.size}", f"set ysize {a.size}", 'set topology ""', 'set wrap ""',
            "set aifill 0", "set landmass 30", "set generator FRACTAL", "set startunits c", "set borders EXPAND", "set citymindist 4"]
    for i in range(a.rivals):
        cmds += [f"create p{i}", f"{level} p{i}"]
    with open(os.path.join(d, "g.lua"), "w") as f:
        f.write(LUA)
    cmds += ["lua file g.lua", f"set mapseed {seed}", f"set gameseed {seed}", f"set endturn {a.turns}", "set timeout -1",
             "set minplayers 0", 'set autosaves ""', "start"]
    with open(os.path.join(d, "t.serv"), "w") as f:
        f.write("\n".join(cmds) + "\n")
    with open(os.path.join(d, "out.txt"), "w") as out:
        try:
            subprocess.run([a.server, "-p", str(5800 + n), "-r", "t.serv", "-q", "0", "--exit-on-end", "-l", "srv.log"], cwd=d,
                           stdout=out, stderr=out, stdin=subprocess.DEVNULL, timeout=a.limit)
        except subprocess.TimeoutExpired:
            pass
    rows = []
    for line in open(os.path.join(d, "out.txt"), errors="replace"):
        if "GARRISON " in line:
            rows.append([int(x) for x in line[line.index("GARRISON ") + 9:].split()])
    return rows


def main():
    p = argparse.ArgumentParser()
    p.add_argument("levels", nargs="+")
    p.add_argument("--seeds", type=int, default=3)
    p.add_argument("--turns", type=int, default=150)
    p.add_argument("--rivals", type=int, default=4)
    p.add_argument("--size", type=int, default=40)
    p.add_argument("--limit", type=int, default=1500)
    p.add_argument("--stock", action="store_true")
    a = p.parse_args()
    a.server = os.path.join(HOST, "stock" if a.stock else "install", "bin", "freeciv-server")
    jobs = [(i * 10 + s, lv, 100 + s, a) for i, lv in enumerate(a.levels) for s in range(1, a.seeds + 1)]
    with ThreadPoolExecutor(max(1, (os.cpu_count() or 4) - 2)) as pool:
        res = list(pool.map(play, jobs))
    for lv in a.levels:
        print(f"\n{lv}{' (stock)' if a.stock else ''}: turn  towns  empty  one  two+")
        for t in range(30, a.turns + 1, 30):
            tot = [0, 0, 0, 0]
            for job, rows in zip(jobs, res):
                if job[1] == lv:
                    for r in rows:
                        if r[0] == t:
                            for k in range(4):
                                tot[k] += r[2 + k]
            if tot[0]:
                print(f"  {t:4d}  {tot[0]:5d}  {tot[1]:4d} ({100 * tot[1] // tot[0]:2d}%)  {tot[2]:4d}  {tot[3]:4d}")


main()
