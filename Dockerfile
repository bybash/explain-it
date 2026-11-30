# explAIn-it in one image: the app, the CLI, Chrome's headless shell and ffmpeg (SPEC, Docker).
# The voice model is not in it: the voice downloads it into /app/cache on first use.
# How to run it: README, "Or run it with Docker". Licences: NOTICE.md.

# ffmpeg with only what explAIn-it asks of it (decision 055): PNG frames to
# H.264 and AAC in MP4, WAV, the GIF's palette, PNG stills, the loudness
# filters, and ffprobe, raw frames and a colour source (lavfi) for the tests.
# Built from Debian's own source package, which apt checks against Debian's
# keys, with libx264 for H.264 (GPL) and zlib for PNG, both asked for by name
# since autodetection is off. configure leaves out quietly what it cannot
# build, so the build checks each part used is there. Debian's ffmpeg package
# carries about 140 MB of codecs, devices and libraries none of this uses.
# Which Debian source it was built from goes in
# /usr/local/share/doc/ffmpeg/SOURCE, for the source offer (NOTICE.md; 056).
FROM node:24-bookworm-slim AS ffmpeg
RUN sed -i 's/^Types: deb$/Types: deb deb-src/' /etc/apt/sources.list.d/debian.sources \
  && apt-get update \
  && apt-get install -y --no-install-recommends build-essential nasm pkg-config libx264-dev zlib1g-dev dpkg-dev \
  && mkdir /src && cd /src && apt-get source --only-source ffmpeg \
  && cd ffmpeg-*/ \
  && v="$(dpkg-parsechangelog -S Version)" \
  && ./configure --prefix=/opt/ffmpeg \
    --disable-everything --disable-autodetect --disable-network --disable-doc \
    --disable-debug --disable-ffplay --enable-ffprobe \
    --enable-gpl --enable-libx264 --enable-zlib \
    --enable-protocol=file,pipe --enable-indev=lavfi \
    --enable-demuxer=image2pipe,png_pipe,wav,mov \
    --enable-muxer=mp4,mov,gif,wav,image2,image2pipe,null,rawvideo \
    --enable-decoder=png,h264,aac,pcm_s16le,pcm_f32le,rawvideo \
    --enable-encoder=libx264,aac,png,gif,pcm_s16le,rawvideo \
    --enable-parser=h264,aac,png \
    --enable-filter=scale,fps,split,palettegen,paletteuse,alimiter,loudnorm,ebur128,aresample,aformat,format,null,anull,setpts,trim,atrim,color \
  && make -j"$(nproc)" && make install \
  && f=/opt/ffmpeg/bin/ffmpeg \
  && for d in png h264 aac pcm_s16le; do $f -hide_banner -decoders | grep -q " $d " || { echo "no decoder $d"; exit 1; }; done \
  && for e in libx264 aac png gif pcm_s16le rawvideo; do $f -hide_banner -encoders | grep -q " $e " || { echo "no encoder $e"; exit 1; }; done \
  && for x in scale palettegen paletteuse alimiter loudnorm ebur128 aresample color; do $f -hide_banner -filters | grep -q " $x " || { echo "no filter $x"; exit 1; }; done \
  && for m in mp4 gif wav image2 image2pipe; do $f -hide_banner -muxers | grep -q " $m " || { echo "no muxer $m"; exit 1; }; done \
  && u="${v#*:}" && u="${u%%-*}" && test -n "$u" \
  && { $f -version | head -n 1 | grep -qF "$u" || { echo "ffmpeg is not $u"; exit 1; }; } \
  && printf '%s\n' \
    "FFmpeg $u, built from Debian's source package ffmpeg $v." \
    "Its source: https://snapshot.debian.org/package/ffmpeg/ keeps every version." \
    "Its build options: ffmpeg -buildconf, and the Dockerfile at https://github.com/bybash/explain-it." \
    "The source offer: /app/NOTICE.md." \
    > /opt/ffmpeg/SOURCE

# Node with Chrome's headless shell, ffmpeg and tini, shared by the tests and
# the app, and installed before any source is copied, so a change to the code
# keeps the same browser (the golden stills are drawn with it; decisions 046
# and 055). The headless shell is the Chromium that playwright-core pins, at
# the version in package-lock.json (a test checks the two agree), installed
# with only the libraries it needs. It renders, ffmpeg encodes and measures
# loudness, and tini passes on signals and reaps the browsers a render leaves.
FROM node:24-bookworm-slim AS browser
ARG PLAYWRIGHT_VERSION=1.65.1
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN apt-get update \
  && apt-get install -y --no-install-recommends tini libx264-164 \
  && npx -y "playwright-core@${PLAYWRIGHT_VERSION}" install --with-deps --only-shell chromium \
  && shell="$(find /ms-playwright -type f -perm -u+x \( -name chrome-headless-shell -o -name headless_shell \) | head -n 1)" \
  && test -n "$shell" && ln -s "$shell" /usr/local/bin/chrome-headless-shell \
  && rm -rf /var/lib/apt/lists/* /root/.npm
COPY --from=ffmpeg /opt/ffmpeg/bin/ffmpeg /opt/ffmpeg/bin/ffprobe /usr/local/bin/
COPY --from=ffmpeg /opt/ffmpeg/SOURCE /usr/local/share/doc/ffmpeg/SOURCE
ENV CHROME_PATH=/usr/local/bin/chrome-headless-shell

# The web app and the render page, built with the dev dependencies (Vite).
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build && npm run build:engine

# The tests that need Chromium and ffmpeg, as CI runs them (6.3): the golden
# stills, the renders and the checks, in the image's own browser.
FROM browser AS test
WORKDIR /app
COPY --from=build /app /app

FROM browser
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY scripts/prune-image.sh /tmp/prune-image.sh
# Without Vite, a render uses the page built above (src/render/page.ts). What
# Node never loads in the image goes: source maps, browser builds, other
# systems' binaries (scripts/prune-image.sh says which, and why).
RUN npm ci --omit=dev && npm cache clean --force \
  && sh /tmp/prune-image.sh && rm /tmp/prune-image.sh
COPY --from=build /app/dist ./dist
COPY src ./src
COPY assets ./assets
COPY examples ./examples
COPY LICENSE NOTICE.md ./
RUN ln -s /app/src/cli/main.ts /usr/local/bin/explain-it \
  && mkdir projects cache config \
  && chown node:node projects cache config
# Listens on every interface inside the container; `docker run -p 127.0.0.1:…`
# keeps it on this machine. A key saved in the settings page goes to its own
# volume, never beside the projects.
ENV NODE_ENV=production \
  HOST=0.0.0.0 \
  PORT=3000 \
  PROJECTS_DIR=/app/projects \
  CACHE_DIR=/app/cache \
  ENV_FILE=/app/config/.env
USER node
EXPOSE 3000
VOLUME ["/app/projects", "/app/cache", "/app/config"]
LABEL org.opencontainers.image.source="https://github.com/bybash/explain-it" \
  org.opencontainers.image.description="Turn any flow into an isometric explainer video." \
  org.opencontainers.image.licenses="MIT AND GPL-3.0-or-later AND LGPL-3.0-or-later AND GPL-2.0-or-later"
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "src/server/main.ts"]
