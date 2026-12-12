#!/usr/bin/env bash
# Installs the APK on the running emulator and runs every Maestro flow in
# .maestro/ in order, once in light mode and once in dark mode. Screenshots land
# in $OUT as <mode>-<name>.png. Results show as annotations on the run.
set -u
APK="$1"
OUT="$2"
APP_ID=com.sohaibidalin.fairshare
FLOWS="$PWD/.maestro"
mkdir -p "$OUT"
export PATH="$HOME/.maestro/bin:$PATH"

adb wait-for-device
if ! adb install -r "$APK" > "$OUT/install.txt" 2>&1; then
  echo "::error title=Install::$(tr '\n' ' ' < "$OUT/install.txt" | cut -c1-400)"
  exit 1
fi
adb logcat -c

failed=0
for MODE in light dark; do
  if [ "$MODE" = dark ]; then adb shell cmd uimode night yes; else adb shell cmd uimode night no; fi
  sleep 2
  for flow in "$FLOWS"/*.yaml; do
    name=$(basename "$flow" .yaml)
    log="$OUT/$MODE-$name.log"
    if (cd "$OUT" && maestro test -e MODE="$MODE" "$flow" > "$log" 2>&1); then
      echo "::notice title=$MODE $name::passed"
    else
      failed=1
      msg=$(grep -E 'FAILED|❌|not found|is false|Error|Exception' "$log" | head -n 4 | tr '\n' ' ' | cut -c1-700)
      echo "::error title=$MODE $name::failed: $msg"
      adb exec-out screencap -p > "$OUT/$MODE-$name-FAILED.png"
    fi
    cat "$log"
  done
done

adb logcat -d -b crash > "$OUT/crash.txt" 2>&1
if grep -qE "FATAL EXCEPTION|Fatal signal|backtrace:" "$OUT/crash.txt"; then
  failed=1
  echo "::error title=Crash::$(grep -m1 -A6 -E 'FATAL EXCEPTION|Fatal signal|Abort message' "$OUT/crash.txt" | tr '\n' ' ' | cut -c1-700)"
fi
js=$(adb logcat -d '*:E' | grep -E 'ReactNativeJS' | head -n 5 | tr '\n' ' ' | cut -c1-700)
[ -n "$js" ] && echo "::warning title=JS errors::$js"
exit $failed
