# Notices

explAIn-it is MIT licensed (see `LICENSE`). The videos people make are
theirs.

## The name and the logo

The MIT licence covers the code, not the name explAIn-it or its logo: Dash,
the face, and the lettering "explain it" (`src/engine/brand/`,
`src/web/favicon.svg`, `plugin/assets/logo.svg`). They may stay in what
explAIn-it makes, and be used to say that something was made with it or
works with it. Please don't use them as the name or logo of another product,
or to suggest that we made or endorse it.

## Other software

The Docker image carries other software under its own licences. Most is
permissive (MIT, Apache-2.0, ISC, BSD, OFL); its licence file is in the
image next to it, under `/app/node_modules/<package>/` for npm packages and
`/usr/share/doc/<package>/copyright` for Debian packages. These parts are
not permissive (SPEC, Licences; decision 012):

| Part | Licence | Where it is | Source |
|---|---|---|---|
| eSpeak NG, inside kokoro-js's `phonemizer` | GPL-3.0-or-later | `/app/node_modules/phonemizer/` | <https://github.com/espeak-ng/espeak-ng>, built by <https://github.com/xenova/phonemizer> |
| libvips, inside `sharp` | LGPL-3.0-or-later | `/app/node_modules/@img/sharp-libvips-*/` | <https://github.com/lovell/sharp-libvips> |
| FFmpeg, run as a separate program; built with libx264 | GPL-2.0-or-later | `/usr/local/bin/ffmpeg`, `/usr/local/bin/ffprobe` | Debian's `ffmpeg` source package, built with the options in `scripts/ffmpeg/options.txt` (the `Dockerfile`'s `ffmpeg` stage) |
| x264 (libx264), which FFmpeg links | GPL-2.0-or-later | Debian's `libx264-164` | Debian's `x264` source package |
| Chromium's headless shell, run as a separate program | BSD-3-Clause and others | `/ms-playwright/` | <https://chromium.googlesource.com/chromium/src>, at the version the image's `playwright-core` pins, built by Playwright |

Which Debian source FFmpeg was built from is in the image, in
`/usr/local/share/doc/ffmpeg/SOURCE`; its build options are printed by
`ffmpeg -buildconf` and set in `scripts/ffmpeg/options.txt`. The other Debian packages'
exact versions are listed by
`docker run --rm --entrypoint dpkg ghcr.io/openexplain/explain-it -l`, and
<https://snapshot.debian.org> keeps every version's source. The npm
packages' exact versions are in the image's `/app/package-lock.json`.
Nothing in the image changes any of these parts.

## The ffmpeg packages on npm

explAIn-it's own ffmpeg is published as one npm package per machine,
`@openexplain/ffmpeg-<platform>-<arch>`. Each carries FFmpeg (GPL-2.0-or-later),
linked with x264 (GPL-2.0-or-later) and zlib (zlib licence), with their
licences beside it. Its `SOURCE` file names the exact source archives and
their SHA-256, and `scripts/ffmpeg/` in this repository builds it from them;
`ffmpeg -buildconf` prints its options. The source offer below covers these
packages.

## Source offer

The image carries GPL and LGPL software: the parts in the table above, the
Debian packages it is built on (the base image's and the browser's
libraries), and the libraries Chromium and `sharp` bundle; the ffmpeg
packages on npm carry FFmpeg and x264. For at least three years after we
last make an image version or an ffmpeg package version available, anyone
can get the complete corresponding source code of that version's GPL and
LGPL software from us, with the scripts that build it. We send it as a download
link, or on a medium customarily used for software interchange, for no more
than what sending it costs us. To ask, open an issue at
<https://github.com/openexplain/explain-it/issues>, naming the image tag or digest, or the package and its version.
