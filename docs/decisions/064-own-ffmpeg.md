# 064: explAIn-it's own ffmpeg, on npm

## Context

Slice 6.11. To install explAIn-it with one line and no Docker
(`npx -y explain-it`, slice 6.12), the user should need Node and nothing
else. A render needs Chrome, which `playwright-core` can download, and
ffmpeg, which most machines lack. Asking people to install ffmpeg first is
the step that loses them.

Others ship native programs on npm as one small package per machine, which
the main package lists as optional dependencies, so npm installs only the
one that matches (esbuild, SWC; Remotion ships its ffmpeg this way). No
install script runs, so it works where scripts are blocked, as in pnpm.

The Docker image already builds a minimal ffmpeg (decision 055).

## Decision

- **One package per machine**, `@bybash/explain-it-ffmpeg-<platform>-<arch>`,
  for macOS and Linux on Intel and Arm (`FFMPEG_TARGETS`). The scope is the
  maintainer's npm account: `@explain-it` and `explainit` were taken, and
  the main package, `explain-it`, needs no scope. Each declares its
  `os` and `cpu` (and `libc: glibc` on Linux), so npm installs only the
  right one. Each holds `bin/ffmpeg`, a `SOURCE` and the licences.
- **Built from pinned sources**: FFmpeg 7.1.3 from ffmpeg.org, x264 from
  Debian's archive on snapshot.debian.org (x264 has no releases), zlib
  1.3.1 from zlib.net, each checked against its SHA-256
  (`scripts/ffmpeg/sources.sh`). x264 and zlib are linked in, so the
  program needs only the system's own libraries: about 6 MB, 2.7 MB packed.
  Linux builds in Debian 11, so it runs on glibc 2.31 and later; macOS
  builds for 11 and later.
- **The same options and checks as the image**: `scripts/ffmpeg/options.txt`
  and `check.sh`, which the `Dockerfile` now uses too. FFmpeg 6.1 and later
  read and write `-` with the `fd` protocol and decode lavfi's frames with
  `wrapped_avframe`, so both are now enabled. That changes the image a
  little: its FFmpeg 5.1 warns of `fd` and builds `wrapped_avframe`. The
  check now also writes a frame to stdout and a second of H.264, in the
  image's build too.
- **Which ffmpeg runs** (`findFfmpeg`): `FFMPEG` when set, else the installed
  package for this machine, else `ffmpeg` on the PATH. Every place the app
  ran `ffmpeg` by name now runs this one.
- **CI** (`.github/workflows/npm.yml`, named `ffmpeg.yml` until 6.12) builds on each machine (and
  checks that macOS's runs on 11), then packs the package, installs it as a
  user's npm would, checks that the app finds it, and runs the repository's
  ffmpeg tests with it, and the render tests where the runner has Chrome;
  none may skip. The tests also run `ffprobe`, so the build makes one for
  them; the package carries only `ffmpeg`. A release tag publishes the four
  packages, with npm provenance, when the repository has an `NPM_TOKEN` and
  the tag is `package.json`'s version; a run again publishes only those
  missing.
- **Licence**: the packages are GPL-2.0-or-later. `SOURCE` names the
  archives; `NOTICE.md`'s source offer covers them (decision 056).

## Alternatives

- **`ffmpeg-static`** and similar packages: a full ffmpeg (40 to 80 MB)
  downloaded by an install script from someone else's builds. Larger, not
  our options, and blocked where scripts are.
- **Asking the user to install ffmpeg** (Homebrew, apt): one more step,
  the one this slice removes. The PATH stays the fallback.
- **Cross-compiling macOS Intel on Arm**: GitHub still has an Intel macOS
  runner (`macos-15-intel`, until about August 2027), and a native build
  can also be tested there. When it goes, cross-compile and test under
  Rosetta.
- **Windows**: left for later; Windows runs explAIn-it through Docker.
