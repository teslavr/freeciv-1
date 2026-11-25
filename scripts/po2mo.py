#!/usr/bin/env python3
"""Compiles a .po file to .mo. Same result as msgfmt for what the game needs, without gettext installed."""
import ast
import struct
import sys


def parse(path):
    entries = {}
    cur = None
    field = None
    fuzzy = False

    def flush():
        nonlocal cur
        if cur and cur.get("msgid") is not None:
            if "msgstr[0]" in cur:
                forms = [cur[k] for k in sorted((k for k in cur if k.startswith("msgstr[")), key=lambda k: int(k[7:-1]))]
                if any(forms) and not cur.get("fuzzy"):
                    entries[cur["msgid"] + "\0" + cur["msgid_plural"]] = "\0".join(forms)
            elif cur.get("msgstr") and (not cur.get("fuzzy") or cur["msgid"] == ""):
                entries[cur["msgid"]] = cur["msgstr"]
        cur = None

    with open(path, encoding="utf-8") as f:
        for raw in f:
            line = raw.strip()
            if line.startswith("#,") and "fuzzy" in line:
                fuzzy = True
            if not line or line.startswith("#"):
                if line.startswith("#~"):
                    continue
                if not line:
                    flush()
                    fuzzy = False
                continue
            if line.startswith('"'):
                if cur is not None and field:
                    cur[field] += ast.literal_eval(line)
                continue
            key, _, rest = line.partition(" ")
            if key == "msgid" and cur is not None and "msgstr" in str(list(cur)):
                flush()
            if cur is None:
                cur = {"fuzzy": fuzzy}
            field = key
            cur[key] = ast.literal_eval(rest.strip())
    flush()
    return entries


def write(entries, path):
    keys = sorted(entries, key=lambda s: s.encode("utf-8"))
    ids, strs = b"", b""
    offsets = []
    for k in keys:
        a, b = k.encode("utf-8"), entries[k].encode("utf-8")
        offsets.append((len(a), len(ids), len(b), len(strs)))
        ids += a + b"\0"
        strs += b + b"\0"
    n = len(keys)
    start_ids = 28 + 16 * n
    start_strs = start_ids + len(ids)
    out = struct.pack("<7I", 0x950412de, 0, n, 28, 28 + 8 * n, 0, start_ids)
    for la, oa, _, _ in offsets:
        out += struct.pack("<2I", la, oa + start_ids)
    for _, _, lb, ob in offsets:
        out += struct.pack("<2I", lb, ob + start_strs)
    with open(path, "wb") as f:
        f.write(out + ids + strs)


# po2mo.py in.po out.mo [more.po ...]: the extra files add strings the main one lacks and fix wrong ones
entries = parse(sys.argv[1])
for extra in sys.argv[3:]:
    for k, v in parse(extra).items():
        if k:
            entries[k] = v
write(entries, sys.argv[2])
print(f"{sys.argv[1]}: {len(entries)} strings")
