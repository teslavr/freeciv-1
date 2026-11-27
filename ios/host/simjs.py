#!/usr/bin/env python3
"""Runs JavaScript in the iOS app's page on a simulator (debug builds): ios/host/simjs.py '<code>'
The code is an async function body; `return` its result. Device: $SIM or the "Freeciv iPhone" simulator."""
import os, subprocess, sys, time
SIM = os.environ.get('SIM', 'E32DFD38-FF5D-4647-9F2B-2D30B37DC276')
data = subprocess.run(['xcrun', 'simctl', 'get_app_container', SIM, 'app.civport.game', 'data'], capture_output=True, text=True, timeout=60).stdout.strip()
home = os.path.join(data, 'Library/Application Support/freeciv')
out = os.path.join(home, 'eval.out')
if os.path.exists(out): os.remove(out)
code = sys.argv[1] if len(sys.argv) > 1 else sys.stdin.read()
with open(os.path.join(home, 'eval.js.tmp'), 'w') as f: f.write(code)
os.rename(os.path.join(home, 'eval.js.tmp'), os.path.join(home, 'eval.js'))
for _ in range(int(float(os.environ.get('WAIT', '30')) * 10)):
    if os.path.exists(out):
        time.sleep(0.05); print(open(out).read()); os.remove(out); break
    time.sleep(0.1)
else:
    sys.exit('no answer (is the page loaded and the app a debug build?)')
