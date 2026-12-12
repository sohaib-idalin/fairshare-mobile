#!/usr/bin/env bash
# Installs the APK on the running emulator, runs each Maestro flow in order and
# reports every result as an annotation on the run, plus any crash in the log.
set -u
APK="$1"
OUT="$2"
APP_ID="${APP_ID:-com.sohaibidalin.fairshare}"
FLOWS="${FLOWS:-.maestro}"
mkdir -p "$OUT"
export PATH="$HOME/.maestro/bin:$PATH"

adb wait-for-device
adb shell getprop ro.product.cpu.abilist
if ! adb install -r "$APK" > "$OUT/install.txt" 2>&1; then
  echo "::error title=Install::$(tr '\n' ' ' < "$OUT/install.txt" | cut -c1-400)"
  exit 1
fi
echo "::notice title=Install::APK installed ($(adb shell dumpsys package $APP_ID | grep -m1 primaryCpuAbi | tr -d ' '))"
adb logcat -c

# The web-version app opens in Chrome. Chrome on this fresh emulator stops at its
# own first-run screen, which only the phone's owner should accept, so the test
# turns Chrome off and the app's emulator build falls back to an Android WebView.
if [ "$APP_ID" = com.sohaibidalin.fairshare.web ]; then
  adb shell pm disable-user --user 0 com.android.chrome > /dev/null 2>&1 || true
  echo "::notice title=WebView::$(adb shell dumpsys webviewupdate | grep -m1 -i 'Current WebView package' | tr -s ' ')"
fi

# Start the app once and check it is still running, with the reason if not.
adb shell monkey -p $APP_ID -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
sleep 20
if adb shell pidof $APP_ID > /dev/null; then
  echo "::notice title=Launch::the app is running"
else
  why=$(adb logcat -d | grep -E 'Fatal signal|AndroidRuntime|FATAL|linker|dlopen|UnsatisfiedLink|SIGILL|SIGSEGV|abort|fairshare' | head -n 12 | tr '\n' ' ' | cut -c1-900)
  echo "::error title=Launch::the app closed by itself: $why"
fi
adb shell am force-stop $APP_ID

# What the screen shows right now: every text and accessibility label, in order.
screen_texts() {
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
  adb pull /sdcard/ui.xml "$OUT/$1-ui.xml" > /dev/null 2>&1
  texts=$(grep -oE '(text|content-desc)="[^"]+"' "$OUT/$1-ui.xml" | sed -E 's/^[a-z-]+="//; s/"$//' | awk '!seen[$0]++' | tr '\n' '|' | cut -c1-1500)
  running=no; adb shell pidof $APP_ID > /dev/null && running=yes
  front=$(adb shell dumpsys window | grep -m1 -E 'mCurrentFocus' | sed -E 's/.*\{[^ ]+ [^ ]+ //; s/\}.*//')
  why=$(adb logcat -d | grep -E "Fatal signal|FATAL EXCEPTION|E AndroidRuntime|E ReactNativeJS|Process $APP_ID .* has died|ANR in" | tail -n 6 | tr '\n' ' ' | cut -c1-700)
  echo "::notice title=$1 screen::app running: $running, in front: $front | $texts"
  [ -n "$why" ] && echo "::notice title=$1 log::$why"
}

failed=0
for flow in "$FLOWS"/*.yaml; do
  name=$(basename "$flow" .yaml)
  if maestro test --test-output-dir "$OUT" "$flow" > "$OUT/$name.log" 2>&1; then
    echo "::notice title=$name::passed"
  else
    failed=1
    msg=$(grep -E 'FAILED|❌|not found|is false|Error|Exception' "$OUT/$name.log" | head -n 4 | tr '\n' ' ' | cut -c1-700)
    echo "::error title=$name::failed: $msg"
    screen_texts "$name"
  fi
  cat "$OUT/$name.log"
done

adb logcat -d -b crash > "$OUT/crash.txt" 2>&1
adb logcat -d '*:E' > "$OUT/errors.txt" 2>&1
if grep -qE "FATAL EXCEPTION|Fatal signal|backtrace:" "$OUT/crash.txt"; then
  failed=1
  echo "::error title=Crash::$(grep -m1 -A6 -E 'FATAL EXCEPTION|Fatal signal|Abort message' "$OUT/crash.txt" | tr '\n' ' ' | cut -c1-700)"
else
  echo "::notice title=Crash::no app crash in the log"
fi
js=$(grep -E 'ReactNativeJS' "$OUT/errors.txt" | head -n 3 | tr '\n' ' ' | cut -c1-500)
[ -n "$js" ] && echo "::warning title=JS errors::$js"
exit $failed
