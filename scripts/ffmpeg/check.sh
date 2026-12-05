#!/bin/sh
# Checks that an ffmpeg has each part explAIn-it uses (options.txt): its
# decoders, encoders, filters and muxers. Usage: sh check.sh <ffmpeg>
set -eu
f=${1:?usage: check.sh <ffmpeg>}
has() { # <list> <names...>
  list=$1
  shift
  for name in "$@"; do
    "$f" -hide_banner "-$list" | grep -q " $name " || { echo "no $list: $name" >&2; exit 1; }
  done
}
has decoders png h264 aac pcm_s16le
has encoders libx264 aac png gif pcm_s16le rawvideo
has filters scale palettegen paletteuse alimiter loudnorm ebur128 aresample color
has muxers mp4 gif wav image2 image2pipe
# Then what the app does with them: a frame of lavfi to stdout (as the
# tests make their frames), and a second of H.264 into an MP4.
tmp=$(mktemp -d)
trap 'rm -rf "${tmp:?}"' EXIT
"$f" -loglevel error -f lavfi -i color=c=teal:s=64x64 -frames:v 1 -f image2pipe -c:v png - > "$tmp/frame.png"
[ -s "$tmp/frame.png" ] || { echo "no frame on stdout" >&2; exit 1; }
"$f" -loglevel error -f lavfi -i color=c=teal:s=64x64:d=1 -c:v libx264 -pix_fmt yuv420p "$tmp/clip.mp4"
[ -s "$tmp/clip.mp4" ] || { echo "no H.264 clip" >&2; exit 1; }
