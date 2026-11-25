#!/usr/bin/env python3
"""Writes deps/i18n/fc-missing-<lang>.po: Freeciv strings a player of this app can see that the
language's catalog lacks (or has only fuzzy), as an empty .po for a translator to fill.
Seen by the player: server messages, common/ and ai/ texts, the classic and default rulesets
(Civilopedia help), the client's shared code. Not: server admin commands and settings help,
other clients' GUIs, other rulesets, tools."""
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
EXCL = ("server/settings.c", "server/stdinhand.c", "server/commands.c", "server/sernet.c", "server/connecthand.c",
        "server/console.c", "server/meta.c", "server/auth.c", "server/srv_main.c", "server/rssanity.c", "server/ruleload.c")
NPLURALS = {"de": 2, "fr": 2, "es": 2, "pt_BR": 2, "it": 2, "pl": 3, "uk": 3, "tr": 1, "id": 1, "ja": 1, "ko": 1, "zh_CN": 1}


def visible(files):
    for x in files:
        if x.startswith(EXCL):
            continue
        parts = x.split("/")
        if parts[0] in ("server", "common", "ai") or x.startswith(("data/classic/", "data/default/", "client/agents/")):
            return True
        if parts[0] == "client" and len(parts) == 2:
            return True
    return False


def blocks(path):
    out = {}
    for b in open(path, encoding="utf-8", errors="ignore").read().split("\n\n"):
        mid = re.search(r'^msgid ((?:".*"\n?)+)', b, re.M)
        if not mid:
            continue
        k = "".join(re.findall(r'"(.*)"', mid.group(1)))
        if not k:
            continue
        ms = re.findall(r'^msgstr(?:\[\d\])? ((?:".*"\n?)+)', b, re.M)
        done = "#, fuzzy" not in b and ms and all("".join(re.findall(r'"(.*)"', m)) for m in ms)
        out[k] = (done, b)
    return out


def main(lang):
    ref = blocks(f"{ROOT}/freeciv/translations/core/ru.po")
    have = blocks(f"{ROOT}/freeciv/translations/core/{lang}.po")
    extra = set()
    tdir = f"{ROOT}/android/translations"
    for f in os.listdir(tdir):
        if f == f"{lang}.po" or (f.startswith(f"{lang}-") and f.endswith(".po")):
            extra |= {k for k, (done, _) in blocks(os.path.join(tdir, f)).items() if done}
    n = NPLURALS[lang]
    out = ['msgid ""\nmsgstr ""\n"Content-Type: text/plain; charset=UTF-8\\n"\n']
    count = 0
    for k, (_, b) in ref.items():
        files = set(r.split(":")[0] for line in re.findall(r"^#: (.*)$", b, re.M) for r in line.split())
        if not visible(files) or (k in have and have[k][0]) or k in extra:
            continue
        lines = [l for l in b.split("\n") if l.startswith(("#.", "#:", "msgid", '"'))]
        flags = [l for l in b.split("\n") if l.startswith("#,")]
        flags = [l.replace("fuzzy, ", "").replace(", fuzzy", "") for l in flags if l.strip() != "#, fuzzy"]
        # keep comments, msgid and msgid_plural; drop the Russian msgstr
        body, keep = [], True
        for l in b.split("\n"):
            if l.startswith("msgstr"):
                keep = False
            elif l.startswith(("#.", "#:", "msgid")):
                keep = True
            if keep and (l.startswith(("#.", "#:", "msgid")) or (l.startswith('"') )):
                body.append(l)
        plural = any(l.startswith("msgid_plural") for l in body)
        head = [l for l in body if l.startswith("#")] + flags
        rest = [l for l in body if not l.startswith("#")]
        msgstr = [f'msgstr[{i}] ""' for i in range(n)] if plural else ['msgstr ""']
        out.append("\n".join(head + rest + msgstr) + "\n")
        count += 1
    os.makedirs(f"{ROOT}/deps/i18n", exist_ok=True)
    with open(f"{ROOT}/deps/i18n/fc-missing-{lang}.po", "w", encoding="utf-8") as f:
        f.write("\n".join(out))
    print(lang, count)


for l in sys.argv[1:]:
    main(l)
