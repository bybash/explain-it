#!/bin/sh
# Builds explAIn-it's own ffmpeg for this machine (decision 064): zlib, x264
# and FFmpeg from the sources in sources.sh, linked into one program with
# only what explAIn-it uses (options.txt), then checked (check.sh).
# Usage: sh scripts/ffmpeg/build.sh <out-dir>
# Writes <out-dir>/bin/ffmpeg, <out-dir>/SOURCE (what it was built from)
# and the three licences, and <out-dir>/bin/ffprobe, which only the tests use
# (the package leaves it out). Needs a C compiler, make, curl, pkg-config,
# and on Intel nasm.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
. "$here/sources.sh"
out=${1:?usage: build.sh <out-dir>}
mkdir -p "$out/bin"
out=$(cd "$out" && pwd)
work=$(mktemp -d)
trap 'rm -rf "${work:?}"' EXIT
prefix="$work/prefix"
jobs=$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)
# On macOS, a program that runs on every version since Big Sur.
[ "$(uname -s)" = Darwin ] && export MACOSX_DEPLOYMENT_TARGET=11.0

sha256() {
  if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1
}
# Downloads one archive, checks it and unpacks it into $work/<name>.
fetch() { # <name> <url> <sha256>
  curl -fsSL --retry 3 -o "$work/$1.archive" "$2"
  got=$(sha256 "$work/$1.archive")
  [ "$got" = "$3" ] || { echo "$1: SHA-256 $got, expected $3" >&2; exit 1; }
  mkdir "$work/$1"
  tar -xf "$work/$1.archive" -C "$work/$1" --strip-components=1
}
fetch zlib "$ZLIB_URL" "$ZLIB_SHA256"
fetch x264 "$X264_URL" "$X264_SHA256"
fetch ffmpeg "$FFMPEG_URL" "$FFMPEG_SHA256"

(cd "$work/zlib" && ./configure --static --prefix="$prefix" && make -j"$jobs" && make install)
(cd "$work/x264" \
  && ./configure --prefix="$prefix" --enable-static --enable-pic --disable-cli --disable-opencl \
  && make -j"$jobs" && make install-lib-static)
# shellcheck disable=SC2046 # one option a line, none with spaces
(cd "$work/ffmpeg" \
  && PKG_CONFIG_PATH="$prefix/lib/pkgconfig" ./configure --prefix="$prefix" \
    $(grep -v '^#' "$here/options.txt") --enable-ffprobe \
    --pkg-config-flags=--static \
    --extra-cflags="-I$prefix/include" --extra-ldflags="-L$prefix/lib" \
  && make -j"$jobs" && make install)

for program in ffmpeg ffprobe; do
  cp "$prefix/bin/$program" "$out/bin/$program"
  strip "$out/bin/$program"
done
sh "$here/check.sh" "$out/bin/ffmpeg"
cp "$work/ffmpeg/COPYING.GPLv2" "$out/COPYING.GPLv2"
cp "$work/x264/COPYING" "$out/COPYING.x264"
cp "$work/zlib/LICENSE" "$out/LICENSE.zlib"
printf '%s\n' \
  "FFmpeg $FFMPEG_VERSION ($FFMPEG_URL, SHA-256 $FFMPEG_SHA256)," \
  "with x264 $X264_VERSION ($X264_URL, SHA-256 $X264_SHA256)" \
  "and zlib $ZLIB_VERSION ($ZLIB_URL, SHA-256 $ZLIB_SHA256)," \
  "built for $(uname -s) $(uname -m) by scripts/ffmpeg/build.sh at https://github.com/openexplain/explain-it." \
  "Its build options: ffmpeg -buildconf. The source offer: NOTICE.md in that repository." \
  > "$out/SOURCE"
"$out/bin/ffmpeg" -hide_banner -version | head -n 1
