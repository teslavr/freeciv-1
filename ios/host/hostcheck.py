#!/usr/bin/env python3
"""Plays the Apple engine build on this Mac (deps/apple/macos/fchost): new game, a few turns,
a second new game over the running one (the server thread stops and starts again), then a load.
Usage: ios/host/hostcheck.py [turns]"""
import json, os, queue, subprocess, sys, tempfile, threading, time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
HOST = os.path.join(ROOT, 'deps/apple/macos/fchost')
DATA = os.path.join(ROOT, 'deps/build/data-stage/freeciv')
TURNS = int(sys.argv[1]) if len(sys.argv) > 1 else 5
home = tempfile.mkdtemp(prefix='fchost-')
env = dict(os.environ, HOME=home, USER='player', TMPDIR=home, FREECIV_DATA_PATH=DATA, LANGUAGE='en', LANG='en_US.UTF-8')
WRAP = os.environ.get('FCHOST_WRAP', '').split()  # e.g. "lldb --batch -o run -o 'bt 30' --"
p = subprocess.Popen(WRAP + [HOST, os.path.join(home, 'client.log')], stdin=subprocess.PIPE, stdout=subprocess.PIPE, env=env, cwd=home, text=True, bufsize=1, errors='backslashreplace')
events = queue.Queue()
state = {}

evlog = open(os.path.join(home, 'events.log'), 'w')

def reader():
    for line in p.stdout:
        evlog.write(line[:300].rstrip() + '\n'); evlog.flush()
        # The server thread's console prompt ('> ') shares stdout with the events
        line = line[line.find('{'):] if '{' in line else ''
        try:
            m = json.loads(line)
        except ValueError:
            continue
        if m.get('t') == 'game':
            state['game'] = m
        events.put(m)
    events.put(None)
threading.Thread(target=reader, daemon=True).start()

def send(*f):
    p.stdin.write('\t'.join(str(x) for x in f) + '\n'); p.stdin.flush()

def wait(pred, secs, what):
    t0 = time.time()
    while time.time() - t0 < secs:
        try:
            m = events.get(timeout=0.5)
        except queue.Empty:
            continue
        if m is None:
            sys.exit(f'FAIL {what}: engine exited ({p.poll()}); log in {home}')
        if pred(m):
            return m
    sys.exit(f'FAIL {what}: timed out; log in {home}')

CMDS = '|'.join(['/rulesetdir classic', '/set mapsize XYSIZE', '/set xsize 40', '/set ysize 40', '/set topology ""', '/set wrap ""',
                 '/set aifill 4', '/set landmass 30', '/set generator FRACTAL', '/set startunits c', '/set borders EXPAND',
                 '/set citymindist 4', '/set nationset all', '/hard'])
ok = lambda: print('ok', time.strftime('%H:%M:%S'), *[x for x in [state.get('game', {}).get('turn')] if x])

wait(lambda m: m['t'] == 'ready', 30, 'ready'); ok()
send('server')
pick = wait(lambda m: m['t'] == 'pickable', 60, 'pickable')
print('pickable nations:', len(pick['ids']))
GAMES = int(os.environ.get('GAMES', '2'))
for game in range(1, GAMES + 1):
    send('newgame', pick['ids'][0], CMDS)
    wait(lambda m: m['t'] == 'game' and m.get('state') == 3 and m.get('turn', 0) >= 1, 90, f'game {game} running'); ok()
    for _ in range(TURNS):
        t = state['game']['turn']
        send('endturn')
        wait(lambda m: m['t'] == 'game' and m.get('turn', 0) > t, 120, f'turn {t + 1}')
    ok()
send('saves')
saves = wait(lambda m: m['t'] == 'saves' and m['d'], 20, 'saves')['d']
import re
turn_of = lambda r: int(re.search(r'T(\d+)', r['name']).group(1)) if re.search(r'T(\d+)', r['name']) else 0
best = max(saves, key=turn_of); name = best['name']
print('loading', name)
send('load', name)
wait(lambda m: m['t'] == 'game' and m.get('state') == 3 and m.get('turn', 0) == turn_of(best), 90, 'loaded game')
t = state['game']['turn']; send('endturn')
wait(lambda m: m['t'] == 'game' and m.get('turn', 0) > t, 120, 'turn after load'); ok()
print('PASS: two new games and a load in one process; log in', home)
p.stdin.close(); p.kill()
