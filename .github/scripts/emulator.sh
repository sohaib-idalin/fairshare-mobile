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
# "motion" turns Android's animations on and records the screen while the
# flows in .maestro/motion/ run, then turns the video into contact sheets
# (motion-<flow>-sheet-NN.png, 4 frames a second) printed like screenshots.
motion() {
  adb shell settings put global window_animation_scale 1
  adb shell settings put global transition_animation_scale 1
  adb shell settings put global animator_duration_scale 1
  adb shell cmd uimode night no
  adb shell settings put system font_scale 1.0
  sleep 8
  dir="$OUT/motion"
  mkdir -p "$dir"
  # A fresh install opens on the welcome screen: set the app up first.
  sed "s/\${MODE}/motion/g" "$FLOWS/01-start.yaml" > "$dir/01-start.yaml"
  (cd "$dir" && maestro test "$dir/01-start.yaml" > "$OUT/motion-01-start.log" 2>&1) || { sleep 5; (cd "$dir" && maestro test "$dir/01-start.yaml" > "$OUT/motion-01-start.log" 2>&1); } || echo "::warning title=motion 01-start::setup failed"
  for flow in "$FLOWS"/motion/*.yaml; do
    [ -f "$flow" ] || continue
    name=$(basename "$flow" .yaml)
    cp "$flow" "$dir/"
    adb shell rm -f /sdcard/rec.mp4
    adb shell screenrecord --size 540x1200 --bit-rate 3000000 --time-limit 180 /sdcard/rec.mp4 &
    rec=$!
    sleep 1
    if (cd "$dir" && maestro test --test-output-dir "$dir/debug-$name" "$dir/$name.yaml" > "$OUT/motion-$name.log" 2>&1); then
      echo "::notice title=motion $name::passed"
    else
      failed=1
      echo "::error title=motion $name::failed: $(grep -E 'FAILED|not found|is false' "$OUT/motion-$name.log" | head -n 3 | tr '\n' ' ' | cut -c1-500)"
    fi
    cat "$OUT/motion-$name.log"
    adb shell pkill -INT screenrecord || true
    wait "$rec" 2>/dev/null || true
    sleep 3
    adb pull /sdcard/rec.mp4 "$OUT/motion-$name.mp4" > /dev/null 2>&1 || { echo "::warning title=motion $name::no recording"; continue; }
    frames="$OUT/frames-$name"
    mkdir -p "$frames"
    ffmpeg -loglevel error -i "$OUT/motion-$name.mp4" -vf "fps=4,scale=270:-2" "$frames/f%04d.png"
    n=$(ls "$frames" | wc -l)
    echo "motion $name: $n frames"
    # 24 frames a sheet, each labelled with its time in seconds.
    i=0
    for f in "$frames"/f*.png; do
      t=$(awk -v k="$i" 'BEGIN{printf "%.2f", k/4}')
      convert "$f" -gravity north -background white -splice 0x18 -pointsize 14 -annotate +0+2 "${t}s" "$f"
      i=$((i+1))
    done
    ls "$frames"/f*.png | split -l 24 - "$frames/list-"
    k=0
    for l in "$frames"/list-*; do
      k=$((k+1))
      montage $(cat "$l") -tile 6x4 -geometry +2+2 "$OUT/motion-$name-sheet-$(printf %02d $k).png"
    done
    rm -rf "$frames" "$OUT/motion-$name.mp4"
  done
}

# "perf" sets the app up with demo data, then runs the speed flow in
# .maestro/perf/ three times from a cold start and prints each screen's time
# (FSPERF lines from the app) and the cold start time Android reports.
perf() {
  # Animations on, as on a real phone, so the page fade-in plays while timed.
  adb shell settings put global window_animation_scale 1
  adb shell settings put global transition_animation_scale 1
  adb shell settings put global animator_duration_scale 1
  adb shell cmd uimode night no
  adb shell settings put system font_scale 1.0
  sleep 8
  dir="$OUT/perf"
  mkdir -p "$dir"
  sed "s/\${MODE}/perf/g" "$FLOWS/01-start.yaml" > "$dir/01-start.yaml"
  (cd "$dir" && maestro test "$dir/01-start.yaml" > "$OUT/perf-01-start.log" 2>&1) || { sleep 5; (cd "$dir" && maestro test "$dir/01-start.yaml" > "$OUT/perf-01-start.log" 2>&1); } || echo "::warning title=perf 01-start::setup failed"
  cp "$FLOWS"/perf/*.yaml "$dir/"
  : > "$OUT/perf.txt"
  for round in 1 2 3; do
    adb shell am force-stop "$APP_ID"
    sleep 2
    adb logcat -c
    start=$(adb shell am start -W -n "$APP_ID/.MainActivity" | grep -E 'TotalTime' | tr -dc '0-9')
    echo "round $round cold-start ms=$start" | tee -a "$OUT/perf.txt"
    if (cd "$dir" && maestro test "$dir/10-speed.yaml" > "$OUT/perf-$round.log" 2>&1); then
      echo "::notice title=perf round $round::passed"
    else
      failed=1
      echo "::error title=perf round $round::failed: $(grep -E 'FAILED|not found|is false' "$OUT/perf-$round.log" | head -n 3 | tr '\n' ' ' | cut -c1-500)"
      cat "$OUT/perf-$round.log"
    fi
    adb logcat -d | grep -oE 'FSPERF .*' | sed "s/^/round $round /" | tee -a "$OUT/perf.txt"
  done
  echo "===== SPEED SUMMARY ====="
  cat "$OUT/perf.txt"
  echo "===== END SPEED SUMMARY ====="
  adb shell settings put global window_animation_scale 0
  adb shell settings put global transition_animation_scale 0
  adb shell settings put global animator_duration_scale 0
}

# "profile" samples the app's threads with simpleperf (the emulator allows
# root) for the first seconds after a cold start, and prints which threads
# were busy and what the JavaScript thread spent its time in.
profile() {
  adb root; sleep 4; adb wait-for-device
  echo "profile: running as $(adb shell id -u), simpleperf at $(adb shell which simpleperf)"
  adb shell settings put global window_animation_scale 1
  adb shell settings put global transition_animation_scale 1
  adb shell settings put global animator_duration_scale 1
  adb shell cmd uimode night no
  adb shell settings put system font_scale 1.0
  sleep 6
  dir="$OUT/profile"
  mkdir -p "$dir"
  sed "s/\${MODE}/profile/g" "$FLOWS/01-start.yaml" > "$dir/01-start.yaml"
  (cd "$dir" && maestro test "$dir/01-start.yaml" > "$OUT/profile-01-start.log" 2>&1) || { sleep 5; (cd "$dir" && maestro test "$dir/01-start.yaml" > "$OUT/profile-01-start.log" 2>&1); } || echo "::warning title=profile 01-start::setup failed"
  echo "===== PROFILE ====="
  for round in 1 2; do
    adb shell am force-stop "$APP_ID"
    sleep 3
    adb logcat -c
    adb shell am start -n "$APP_ID/.MainActivity" > /dev/null
    pid=""
    for i in $(seq 1 100); do pid=$(adb shell pidof "$APP_ID" | tr -d '\r'); [ -n "$pid" ] && break; sleep 0.05; done
    echo "round $round pid=$pid"
    # cpu-clock: the emulator has no hardware cycle counter.
    adb shell simpleperf record -e cpu-clock -p "$pid" --call-graph dwarf -f 800 --duration 7 -o /data/local/tmp/fs.data 2>&1 | tail -n 5
    adb logcat -d | grep -oE 'FSPERF (busy|event|home).*' | sed "s/^/round $round /"
    echo "--- round $round threads"
    adb shell simpleperf report -i /data/local/tmp/fs.data --sort comm -n 2>/dev/null | head -n 25
    echo "--- round $round busiest threads by library"
    adb shell simpleperf report -i /data/local/tmp/fs.data --sort comm,dso -n --percent-limit 1 2>/dev/null | head -n 50
    JS=$(adb shell simpleperf report -i /data/local/tmp/fs.data --sort comm -n 2>/dev/null | grep -oE 'mqt_[a-z_]*js[a-z_]*' | head -n 1)
    echo "--- round $round JS thread ($JS): own time by function"
    adb shell simpleperf report -i /data/local/tmp/fs.data --comms "$JS" --sort dso,symbol -n --percent-limit 0.7 2>/dev/null | head -n 90
    echo "--- round $round JS thread ($JS): time including callees"
    adb shell simpleperf report -i /data/local/tmp/fs.data --comms "$JS" --children --sort dso,symbol -n --percent-limit 3 2>/dev/null | head -n 90
  done
  echo "===== END PROFILE ====="
  adb shell settings put global window_animation_scale 0
  adb shell settings put global transition_animation_scale 0
  adb shell settings put global animator_duration_scale 0
}

for MODE in ${MODES:-light dark}; do
  if [ "$MODE" = motion ]; then motion; continue; fi
  if [ "$MODE" = perf ]; then perf; continue; fi
  if [ "$MODE" = profile ]; then profile; continue; fi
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
find "$OUT" -mindepth 2 -type f \( -name 'light-*.png' -o -name 'dark-*.png' -o -name 'large-*.png' -o -name 'motion-*.png' \) | while read -r f; do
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
