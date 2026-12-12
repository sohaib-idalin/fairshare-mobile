#!/usr/bin/env bash
# Prints every screenshot in $1 into the log as a half-size JPEG in base64,
# between markers, so it can be read back from the job log.
set -u
DIR="$1"
[ -d "$DIR" ] || exit 0
find "$DIR" -name '*.png' | sort | while read -r f; do
  name=$(basename "$f" .png)
  convert "$f" -resize 50% -quality 82 "/tmp/$name.jpg"
  echo "=====SCREENSHOT $name====="
  base64 -w 1000 "/tmp/$name.jpg"
  echo "=====END $name====="
done
