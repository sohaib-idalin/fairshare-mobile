#!/usr/bin/env bash
# Reads the screenshots printed into a "FairShare v2" run's log and saves them
# as JPEGs in screens/<run id>/. Usage: tools/screens.sh <run id>
set -eu
RUN="$1"
REPO="${REPO:-sohaib-idalin/fairshare-mobile}"
OUT="screens/$RUN"
mkdir -p "$OUT"
JOB=$(gh api "repos/$REPO/actions/runs/$RUN/jobs" --jq '.jobs[] | select(.name=="emulator") | .id')
gh api "repos/$REPO/actions/jobs/$JOB/logs" > "$OUT/log.txt"
python3 - "$OUT" <<'PY'
import base64, re, sys
out = sys.argv[1]
name, buf = None, []
for line in open(f"{out}/log.txt", encoding="utf-8", errors="replace"):
    text = re.sub(r"^\S+Z ", "", line.rstrip("\n"))
    m = re.match(r"=====SCREENSHOT (.+)=====$", text)
    if m:
        name, buf = m.group(1), []
    elif name and text == f"=====END {name}=====":
        open(f"{out}/{name}.jpg", "wb").write(base64.b64decode("".join(buf)))
        print(f"{out}/{name}.jpg")
        name = None
    elif name:
        buf.append(text.strip())
PY
