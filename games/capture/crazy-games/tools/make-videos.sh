#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Requires ffmpeg and optional @napi-rs/canvas (npm install --no-save --package-lock=false @napi-rs/canvas).
mkdir -p videos
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
for format in landscape portrait; do
  if [[ "$format" == landscape ]]; then
    w=960; h=540; size=1920:1080
  else
    w=540; h=810; size=1080:1620
  fi
  W="$w" H="$h" SIZE="$size" START=4 DUR=8 node tools/render-video.mjs forest-6 "$tmp/forest.mp4"
  W="$w" H="$h" SIZE="$size" START=2 DUR=8 node tools/render-video.mjs desert-6 "$tmp/desert.mp4"
  ffmpeg -y -loglevel error -loop 1 -i "images/cover-$format.jpg" -t 0.5 -r 24 -vf "scale=$size,setsar=1" -c:v libx264 -threads 2 -preset fast -crf 20 -pix_fmt yuv420p -an "$tmp/intro.mp4"
  printf "file 'intro.mp4'\nfile 'forest.mp4'\nfile 'desert.mp4'\n" > "$tmp/concat.txt"
  ffmpeg -y -loglevel error -f concat -safe 0 -i "$tmp/concat.txt" -c copy -movflags +faststart -an "videos/trailer-$format.mp4"
done
