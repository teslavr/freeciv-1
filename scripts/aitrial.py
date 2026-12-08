#!/usr/bin/env python3
"""Plays games of AI players alone on a server built for this computer and prints how they did.

Usage: aitrial.py [--turns 150] [--seeds 6] [--rivals 4] [--size 40] LEVELS...

A LEVELS word is either one level for everybody (easy) or a mix, one level per player (easy,easy,hard,hard).
Each game is played on the settings the app uses. The numbers are the average over the players of a level
at the turns in --at; "alive" is the share of them still in the game.

The server comes from scripts/build-host-server.sh.
"""
import argparse
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOST = os.path.join(ROOT, "deps", "hostsrv")
SERVER = os.path.join(HOST, "install", "bin", "freeciv-server")
TAGS = ["cities", "citizens", "techs", "munits", "mfg", "score", "unitsbuilt", "unitskilled", "unitslost", "wonders", "taken", "lost"]
# Towns changing hands are not in the score log: a script on the server prints each one
LUA = """function fc_trial_taken(city, loser, winner, reason)
  log.normal("TAKEN %d %d %d %s", game.current_turn(), loser.id, winner.id, reason)
end
signal.connect("city_transferred", "fc_trial_taken")
"""


def play(job):
    n, levels, seed, a = job
    d = os.path.join(HOST, "trial", f"g{n}")
    shutil.rmtree(d, ignore_errors=True)
    os.makedirs(d)
    names = [f"p{i}" for i in range(len(levels))]
    cmds = ["rulesetdir classic", "set mapsize XYSIZE", f"set xsize {a.size}", f"set ysize {a.size}", 'set topology ""', 'set wrap ""',
            "set aifill 0", f"set landmass {a.land}", "set generator FRACTAL", "set startunits c", "set borders EXPAND", "set citymindist 4"]
    cmds += a.set
    for name, level in zip(names, levels):
        cmds += [f"create {name}", f"{level} {name}"]
    with open(os.path.join(d, "taken.lua"), "w") as f:
        f.write(LUA)
    cmds += ["lua file taken.lua"]
    cmds += [f"set mapseed {seed}", f"set gameseed {seed}", f"set endturn {a.turns}", "set timeout -1", "set scorelog enabled",
             "set minplayers 0", 'set autosaves ""', "start"]
    with open(os.path.join(d, "t.serv"), "w") as f:
        f.write("\n".join(cmds) + "\n")
    with open(os.path.join(d, "out.txt"), "w") as out:
        try:
            subprocess.run([a.server, "-p", str(5700 + n), "-r", "t.serv", "-q", "0", "--exit-on-end", "-l", "srv.log"], cwd=d, stdout=out, stderr=out, stdin=subprocess.DEVNULL, timeout=a.limit)
        except subprocess.TimeoutExpired:
            return levels, None
    # The score log: "addplayer turn id name", "delplayer turn id", "data turn tag player value"
    tags, ids, gone, data = {}, {}, {}, {}
    path = os.path.join(d, "freeciv-score.log")
    if not os.path.exists(path):
        return levels, None
    for line in open(path, errors="replace"):
        w = line.split()
        if not w:
            continue
        if w[0] == "tag":
            tags[int(w[1])] = w[2]
        elif w[0] == "addplayer":
            ids[int(w[2])] = " ".join(w[3:])
        elif w[0] == "delplayer":
            gone[int(w[2])] = int(w[1])
        elif w[0] == "data":
            data[(int(w[1]), tags.get(int(w[2])), int(w[3]))] = float(w[4])
            if tags.get(int(w[2])) in ("happypop", "contentpop", "unhappypop", "specialists"):
                key = (int(w[1]), "citizens", int(w[3]))
                data[key] = data.get(key, 0) + float(w[4])
    # "TAKEN turn loser winner reason", with the players' numbers, which the score log shares
    takes = []
    for line in open(os.path.join(d, "out.txt"), errors="replace"):
        if "TAKEN " in line:
            w = line[line.index("TAKEN ") + 6:].split()
            if w[3] == "conquest":
                takes.append((int(w[0]), int(w[1]), int(w[2])))
    for t in a.at:
        for pid in ids:
            data[(t, "taken", pid)] = float(sum(1 for turn, lo, wi in takes if wi == pid and turn <= t))
            data[(t, "lost", pid)] = float(sum(1 for turn, lo, wi in takes if lo == pid and turn <= t))
    order = sorted(ids)  # players are created in the order of the levels
    rows = []
    for i, pid in enumerate(order[:len(levels)]):
        rows.append({"level": levels[i], "gone": gone.get(pid), "at": {t: {k: data.get((t, k, pid)) for k in TAGS} for t in a.at}})
    return levels, rows


def main():
    p = argparse.ArgumentParser()
    p.add_argument("levels", nargs="+")
    p.add_argument("--turns", type=int, default=150)
    p.add_argument("--seeds", type=int, default=6)
    p.add_argument("--rivals", type=int, default=4)
    p.add_argument("--size", type=int, default=40)
    p.add_argument("--land", type=int, default=30)
    p.add_argument("--at", default="50,100,150")
    p.add_argument("--limit", type=int, default=900)
    p.add_argument("--set", action="append", default=[], help="an extra server command, for example 'set foodbox 80'")
    p.add_argument("--stock", action="store_true", help="play on Freeciv without this project's changes (deps/hostsrv/stock)")
    p.add_argument("--server", help="play on another freeciv-server binary, for comparing a change")
    a = p.parse_args()
    a.server = a.server or (os.path.join(HOST, "stock", "bin", "freeciv-server") if a.stock else SERVER)
    a.at = [int(t) for t in a.at.split(",") if int(t) <= a.turns]
    if not os.path.exists(a.server):
        sys.exit("no server: run scripts/build-host-server.sh first")
    jobs, n = [], 0
    for word in a.levels:
        levels = word.split(",") if "," in word else [word] * a.rivals
        for seed in range(1, a.seeds + 1):
            jobs.append((n, levels, 100 + seed, a))
            n += 1
    with ThreadPoolExecutor(max(1, (os.cpu_count() or 4) - 2)) as pool:
        done = list(pool.map(play, jobs))
    for word in a.levels:
        levels = word.split(",") if "," in word else [word] * a.rivals
        games = [rows for lv, rows in done if lv == levels]
        failed = sum(1 for g in games if g is None)
        print(f"\n== {word}: {len(games) - failed} games" + (f", {failed} did not finish" if failed else ""))
        for level in dict.fromkeys(levels):
            rows = [r for g in games if g for r in g if r["level"] == level]
            if not rows:
                continue
            print(f"  {level}: {len(rows)} players")
            print("    turn  alive " + " ".join(f"{k[:8]:>8}" for k in TAGS))
            for t in a.at:
                live = [r for r in rows if r["at"][t]["cities"] is not None and (r["gone"] is None or r["gone"] > t)]
                cells = []
                for k in TAGS:
                    v = [r["at"][t][k] for r in live if r["at"][t][k] is not None]
                    cells.append(f"{sum(v) / len(v):8.1f}" if v else "       -")
                print(f"    {t:4d}  {len(live) / len(rows):5.2f} " + " ".join(cells))


main()
