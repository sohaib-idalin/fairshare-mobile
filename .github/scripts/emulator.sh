#!/usr/bin/env bash
# Installs the APK on the running emulator and runs every Maestro flow in
# .maestro/ in order, once for each mode in $MODES (default "light dark"; "large"
# is light mode with Android's text size at 130%). Screenshots land in $OUT as
# <mode>-<name>.png. Results show as annotations on the run.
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
for MODE in ${MODES:-light dark}; do
  if [ "$MODE" = dark ]; then adb shell cmd uimode night yes; else adb shell cmd uimode night no; fi
  if [ "$MODE" = large ]; then adb shell settings put system font_scale 1.3; else adb shell settings put system font_scale 1.0; fi
  # Switching night mode restarts the UI, which can drop Maestro's driver.
  sleep 8
  # Each mode gets its own copy of the flows with ${MODE} filled in, so the
  # screenshot names and typed text don't depend on Maestro's variables.
  dir="$OUT/$MODE"
  mkdir -p "$dir"
  for src in "$FLOWS"/*.yaml; do sed "s/\${MODE}/$MODE/g" "$src" > "$dir/$(basename "$src")"; done
  for flow in "$dir"/*.yaml; do
    name=$(basename "$flow" .yaml)
    log="$OUT/$MODE-$name.log"
    run() { (cd "$dir" && maestro test --test-output-dir "$dir/debug-$name" "$flow" > "$log" 2>&1); }
    ok=0
    if run; then ok=1
    # 01-start clears the app's data first, so it is safe to run again. Its
    # rare failures come before any step (the driver lost after a mode switch).
    elif [ "$name" = 01-start ]; then echo "::warning title=$MODE $name::retrying once"; sleep 5; run && ok=1
    fi
    if [ "$ok" = 1 ]; then
      echo "::notice title=$MODE $name::passed"
    else
      failed=1
      msg=$(grep -E 'FAILED|❌|not found|is false|Error|Exception' "$log" | head -n 4 | tr '\n' ' ' | cut -c1-700)
      echo "::error title=$MODE $name::failed: $msg"
      adb exec-out screencap -p > "$OUT/$MODE-$name-FAILED.png"
      # What was on screen, as test ids and text, to see why a step missed.
      adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
      echo "----- screen at failure ($MODE $name) -----"
      adb exec-out cat /sdcard/ui.xml | grep -oE '(resource-id|text|content-desc)="[^"]+"' | head -n 150 | tr '\n' ' '
      echo
    fi
    cat "$log"
  done
done

# Maestro saves takeScreenshot pictures inside each flow's output folder.
# Keep the ones the flows named (<mode>-...); its own debug pictures stay out.
find "$OUT" -mindepth 2 -type f \( -name 'light-*.png' -o -name 'dark-*.png' -o -name 'large-*.png' \) | while read -r f; do
  mv "$f" "$OUT/"
done
echo "Collected $(find "$OUT" -maxdepth 1 -name '*.png' | wc -l) screenshots"
find "$OUT" -mindepth 2 -name '*.png' | head -n 5
rm -rf "$OUT"/*/debug-*

adb logcat -d -b crash > "$OUT/crash.txt" 2>&1
if grep -qE "FATAL EXCEPTION|Fatal signal|backtrace:" "$OUT/crash.txt"; then
  failed=1
  echo "::error title=Crash::$(grep -m1 -A6 -E 'FATAL EXCEPTION|Fatal signal|Abort message' "$OUT/crash.txt" | tr '\n' ' ' | cut -c1-700)"
fi
js=$(adb logcat -d '*:E' | grep -E 'ReactNativeJS' | head -n 5 | tr '\n' ' ' | cut -c1-700)
[ -n "$js" ] && echo "::warning title=JS errors::$js"
exit $failed
