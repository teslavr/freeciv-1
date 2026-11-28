#!/usr/bin/env python3
"""Grows a game for screenshots on this Mac (deps/apple/macos/fchost): the AI plays the player's
nation too until the given turn, then the player takes it back and the game is saved.
Usage: ios/host/makegame.py <nation rule name> <turn> [rivals] [map side]   -> prints the save's path"""
import json, os, queue, subprocess, sys, tempfile, threading, time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
NATION, TURN = sys.argv[1], int(sys.argv[2])
RIVALS = int(sys.argv[3]) if len(sys.argv) > 3 else 5
SIDE = int(sys.argv[4]) if len(sys.argv) > 4 else 80
home = tempfile.mkdtemp(prefix='fcgame-')
env = dict(os.environ, HOME=home, USER='player', TMPDIR=home, FREECIV_DATA_PATH=os.path.join(ROOT, 'deps/build/data-stage/freeciv'), LANGUAGE='en', LANG='en_US.UTF-8')
p = subprocess.Popen([os.path.join(ROOT, 'deps/apple/macos/fchost'), os.path.join(home, 'client.log')], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                     env=env, cwd=home, text=True, bufsize=1, errors='backslashreplace')
events, state = queue.Queue(), {}

def reader():
    for line in p.stdout:
        line = line[line.find('{'):] if '{' in line else ''
        try:
            m = json.loads(line)
        except ValueError:
            continue
        if m.get('t') in ('game', 'rules'):
            state[m['t']] = m
        if m.get('t') == 'players':
            for x in m.get('d', []):
                state.setdefault('names', {})[x['id']] = x.get('name')
        events.put(m)
    events.put(None)
threading.Thread(target=reader, daemon=True).start()
send = lambda *f: (p.stdin.write('\t'.join(str(x) for x in f) + '\n'), p.stdin.flush())

def wait(pred, secs, what):
    t0 = time.time()
    while time.time() - t0 < secs:
        try:
            m = events.get(timeout=0.5)
        except queue.Empty:
            continue
        if m is None:
            sys.exit(f'engine exited during {what}; log in {home}')
        if pred(m):
            return m
    sys.exit(f'timed out: {what}; log in {home}')

wait(lambda m: m['t'] == 'ready', 30, 'ready')
send('server')
wait(lambda m: m['t'] == 'pickable', 60, 'pickable')
nation = next(n['id'] for n in state['rules']['nations'] if n['rule'] == NATION)
CMDS = ['/rulesetdir classic', '/set mapsize XYSIZE', f'/set xsize {SIDE}', f'/set ysize {SIDE}', '/set topology ""', '/set wrap ""',
        f'/set aifill {RIVALS + 2}', '/set landmass 30', '/set generator FRACTAL', '/set startunits c', '/set borders EXPAND',
        '/set citymindist 4', '/set nationset all', '/hard']
send('newgame', nation, '|'.join(CMDS))
wait(lambda m: m['t'] == 'game' and m.get('state') == 3 and m.get('turn', 0) >= 1, 120, 'start')
me = state['game']['me']
for _ in range(40):
    if state.get('names', {}).get(me): break
    time.sleep(0.25)
name = state['names'][me]
send('chat', f'/aitoggle "{name}"')
# The server still waits for the player's end of turn, so each turn is ended here
while state['game']['turn'] < TURN:
    t = state['game']['turn']
    send('endturn')
    wait(lambda m: m['t'] == 'game' and m.get('turn', 0) > t, 300, f'turn {t + 1}')
send('chat', f'/aitoggle "{name}"')
time.sleep(2)
send('save')
time.sleep(4)
saves = os.path.join(home, '.freeciv', 'saves')
best = max((os.path.join(saves, f) for f in os.listdir(saves)), key=os.path.getmtime)
print(best)
p.stdin.close(); p.kill()
