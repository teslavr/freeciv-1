#!/usr/bin/env python3
"""Checks a filled .po: every entry translated, the same printf conversions as the original
(order may change only with %1$s style), and line breaks at the start and end kept.
python3 scripts/po-check.py file.po [file.po ...]; exit 1 on any problem."""
import re
import sys

SPEC = re.compile(r"%(?:(\d+)\$)?[-+ #0']*\d*(?:\.\d+)?(?:hh|h|ll|l|L|z|j|t)?([diouxXeEfgGcsp%])")


def specs(s):
    out = []
    for m in SPEC.finditer(s):
        if m.group(2) == "%":
            continue
        t = m.group(2).replace("i", "d")
        out.append((int(m.group(1)) if m.group(1) else None, t))
    return out


def same(a, b):
    sa, sb = specs(a), specs(b)
    if any(p for p, _ in sb):  # positional in the translation: compare as a set of (position, type)
        norm = lambda s: sorted((p or i + 1, t) for i, (p, t) in enumerate(s))
        return norm(sa) == norm(sb)
    return [t for _, t in sa] == [t for _, t in sb]


def parse(path):
    for b in open(path, encoding="utf-8").read().split("\n\n"):
        mid = re.search(r'^msgid ((?:".*"\n?)+)', b, re.M)
        if not mid:
            continue
        k = "".join(re.findall(r'"((?:[^"\\]|\\.)*)"', mid.group(1)))
        if not k:
            continue
        mp = re.search(r'^msgid_plural ((?:".*"\n?)+)', b, re.M)
        strs = ["".join(re.findall(r'"((?:[^"\\]|\\.)*)"', m)) for m in re.findall(r'^msgstr(?:\[\d\])? ((?:".*"\n?)+)', b, re.M)]
        yield k, "".join(re.findall(r'"((?:[^"\\]|\\.)*)"', mp.group(1))) if mp else None, strs, bool(re.search(r"^#,.*(?<!no-)c-format", b, re.M))


bad = 0
for path in sys.argv[1:]:
    n = 0
    for k, kp, strs, cfmt in parse(path):
        n += 1
        why = None
        if not strs or not all(strs):
            why = "empty"
        elif k.startswith("?") and ":" in k and any(s.startswith(k.split(":")[0] + ":") for s in strs):
            why = "kept the ?qualifier: prefix"
        else:
            for i, s in enumerate(strs):
                src = k if (kp is None or i == 0) else kp
                if cfmt and not (same(src, s) or (kp and same(kp, s))):
                    # a language with one form may use either original
                    why = f"conversions differ in form {i}"
                    break
                if k.endswith("\\n") != s.endswith("\\n") or k.startswith("\\n") != s.startswith("\\n"):
                    why = "line breaks at the ends differ"
                    break
        if why:
            bad += 1
            print(f"{path}: {why}: {k[:90]}")
    print(f"{path}: {n} entries")
sys.exit(1 if bad else 0)
