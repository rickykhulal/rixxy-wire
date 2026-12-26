#!/usr/bin/env python3
"""Point the RIXXY MODZ decode at a new license server.

Usage:
    python work/repoint_server.py https://your-app.up.railway.app
    python work/repoint_server.py --show          # print the current server

It changes every copy of the old host in work/dec:
  - RemoteLicenseClient.smali   (DEFAULT_KEY_URL, ORIGIN, fetchConfig, validateJson)
  - RemoteLicenseClient.smali   (the host check inside requestJson)
  - RemoteLicenseClient$2.smali (callback base URL)
  - KeyActivity.smali           (postJson base URL)
  - BuildConfig.smali           (KEY_SYSTEM_BASE_URL)

After this, rebuild, align and sign.
"""

import sys
from pathlib import Path

OLD = "proxyapi-lnrpsgr3.manus.space"
OLD_URL = "https://" + OLD

DEC = Path(__file__).resolve().parent / "dec"
TARGETS = [
    "smali_classes2/com/dayo/ping/RemoteLicenseClient.smali",
    "smali_classes2/com/dayo/ping/RemoteLicenseClient$2.smali",
    "smali_classes2/com/dayo/ping/KeyActivity.smali",
    "smali_classes2/com/dayo/ping/BuildConfig.smali",
]


def files():
    for rel in TARGETS:
        p = DEC / rel
        if p.exists():
            yield p


def show():
    for p in files():
        for n, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            if OLD in line:
                print(f"{p.relative_to(DEC)}:{n}: {line.strip()}")


def repoint(base):
    base = base.rstrip("/")
    if not base.startswith("https://"):
        sys.exit("error: use a full https:// URL")
    host = base.split("://", 1)[1].split("/", 1)[0]

    total = 0
    for p in files():
        text = p.read_text(encoding="utf-8")
        n = text.count(OLD_URL) + text.count(OLD)
        if not n:
            continue
        text = text.replace(OLD_URL, base).replace(OLD, host)
        p.write_text(text, encoding="utf-8")
        total += n
        print(f"{p.relative_to(DEC)}: {n} change(s)")

    if not total:
        sys.exit("error: no server URL found to change")
    print(f"\nserver now: {base}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    if sys.argv[1] == "--show":
        show()
    else:
        repoint(sys.argv[1])
