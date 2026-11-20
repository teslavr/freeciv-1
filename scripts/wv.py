#!/usr/bin/env python3
"""Runs JavaScript in the game's WebView on the connected device and prints the result.

Usage: wv.py 'expression'   (an async expression is awaited)
"""
import base64
import json
import os
import re
import socket
import struct
import subprocess
import sys
import urllib.request

ADB = os.path.expanduser("~/Library/Android/sdk/platform-tools/adb")
PORT = 9333


def ws_connect(url):
    m = re.match(r"ws://([^:/]+):(\d+)(/.*)", url)
    s = socket.create_connection((m.group(1), int(m.group(2))), timeout=500)
    key = base64.b64encode(os.urandom(16)).decode()
    s.sendall((f"GET {m.group(3)} HTTP/1.1\r\nHost: {m.group(1)}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
               f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
    buf = b""
    while b"\r\n\r\n" not in buf:
        buf += s.recv(4096)
    return s


def ws_send(s, text):
    data = text.encode()
    mask = os.urandom(4)
    n = len(data)
    head = bytes([0x81]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack(">H", n) if n < 65536
                            else bytes([0x80 | 127]) + struct.pack(">Q", n))
    s.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))


def recv_n(s, n):
    buf = b""
    while len(buf) < n:
        chunk = s.recv(n - len(buf))
        if not chunk:
            raise EOFError
        buf += chunk
    return buf


def ws_recv(s):
    out = b""
    while True:
        a, b = recv_n(s, 2)
        n = b & 0x7F
        if n == 126:
            n = struct.unpack(">H", recv_n(s, 2))[0]
        elif n == 127:
            n = struct.unpack(">Q", recv_n(s, 8))[0]
        out += recv_n(s, n)
        if a & 0x80:
            return out.decode()


def main():
    try:
        pid = subprocess.check_output([ADB, "shell", "pidof", "org.freeciv.android"]).decode().strip().split()[0]
    except subprocess.CalledProcessError:
        sys.exit("the game is not running")
    subprocess.check_call([ADB, "forward", f"tcp:{PORT}", f"localabstract:webview_devtools_remote_{pid}"], stdout=subprocess.DEVNULL)
    pages = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json"))
    s = ws_connect(pages[0]["webSocketDebuggerUrl"])
    ws_send(s, json.dumps({"id": 1, "method": "Runtime.evaluate", "params": {
        "expression": "(async()=>{" + sys.argv[1] + "})()", "awaitPromise": True, "returnByValue": True}}))
    while True:
        msg = json.loads(ws_recv(s))
        if msg.get("id") == 1:
            r = msg["result"]
            if "exceptionDetails" in r:
                print("EXCEPTION:", json.dumps(r["exceptionDetails"], ensure_ascii=False)[:1500])
                sys.exit(1)
            v = r["result"].get("value")
            print(v if isinstance(v, str) else json.dumps(v, ensure_ascii=False))
            return


main()
