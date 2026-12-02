# 055: Chrome's headless shell and a minimal ffmpeg

## Context

After 6.6, the image was 1.33 GB unpacked. Debian's `chromium` and `ffmpeg`
packages, with what they pull in, were about 853 MB of it: a desktop
toolkit, software 3D (`libllvm15`, Mesa) and about 140 MB of codecs,
devices and libraries that a headless render never uses.

## Decision

- **Chrome's headless shell**, installed with `playwright-core install
  --with-deps --only-shell chromium` at the version in `package-lock.json`
  (`ARG PLAYWRIGHT_VERSION`; a test checks the two agree). The image then
  draws with the Chromium the tests use, and only that browser's libraries
  come in. `CHROME_PATH` points at it.
- **No text hinting** (`--font-render-hinting=none`). The headless shell
  hints text in full by default, which made a node's small, slanted label
  blotchy; Debian's Chromium had followed the system's light hinting. The
  switch is Linux only.
- **ffmpeg built from Debian's own source package** (`apt-get source`, which
  apt checks against Debian's keys), with everything off but what explAIn-it
  uses: PNG frames to H.264 (libx264) and AAC in MP4, WAV, PNG stills, the
  GIF's palette, the loudness filters (`alimiter`, `loudnorm`, `ebur128`),
  and `ffprobe`, raw frames and a colour source for the tests. zlib (for
  PNG) and libx264 are asked for by name, as autodetection is off.
  configure leaves out quietly what it cannot build, so the build checks
  that each decoder, encoder, filter and format used is there.
- **The golden stills made again where they differ.** With the hinting off,
  ci-pipeline's still match the old ones; checkout's and oauth-login's
  differ by a few pixels on some glyphs (an apostrophe, a `+`), the newer
  Chromium's drawing of them, and are replaced from CI's `golden-out`.

## Measured

The published 0.1.3 image is 431 MB to download for Intel and 427 MB for
Arm (its compressed layers, from the registry), down from 520 MB for 0.1.2.
Unpacked on an Arm Mac it is 1.11 GB, down from 1.33 GB.

## Alternatives

- **Google's own Chrome for Testing headless shell.** It has no Linux Arm
  build; Playwright's has both.
- **A static ffmpeg from a third-party build.** Bigger (every codec), and a
  binary from outside Debian to trust.
- **Fetching the browser and ffmpeg on first run.** The same bytes later,
  a render that needs the network, and a browser version to pin and check
  at runtime.
