# Notices

explAIn-it is MIT licensed (see `LICENSE`). The videos people make are
theirs.

The Docker image carries other software under its own licences. Most is
permissive (MIT, Apache-2.0, ISC, BSD, OFL); its licence file is in the
image next to it, under `/app/node_modules/<package>/` for npm packages and
`/usr/share/doc/<package>/copyright` for Debian packages. These parts are
not permissive (SPEC, Licences; decision 012):

| Part | Licence | Where it is | Source |
|---|---|---|---|
| eSpeak NG, inside kokoro-js's `phonemizer` | GPL-3.0-or-later | `/app/node_modules/phonemizer/` | <https://github.com/espeak-ng/espeak-ng>, built by <https://github.com/xenova/phonemizer> |
| libvips, inside `sharp` | LGPL-3.0-or-later | `/app/node_modules/@img/sharp-libvips-*/` | <https://github.com/lovell/sharp-libvips> |
| FFmpeg, run as a separate program; built with libx264 | GPL-2.0-or-later | `/usr/local/bin/ffmpeg`, `/usr/local/bin/ffprobe` | Debian's `ffmpeg` source package, built with the options in the `Dockerfile` (its `ffmpeg` stage) |
| x264 (libx264), which FFmpeg links | GPL-2.0-or-later | Debian's `libx264-164` | Debian's `x264` source package |
| Chromium's headless shell, run as a separate program | BSD-3-Clause and others | `/ms-playwright/` | <https://chromium.googlesource.com/chromium/src>, at the version the image's `playwright-core` pins, built by Playwright |

The Debian packages' exact versions (FFmpeg's source among them) are listed by
`docker run --rm --entrypoint dpkg ghcr.io/bybash/explain-it -l`; their
sources are at <https://snapshot.debian.org>. Nothing in the image changes
any of these parts.
