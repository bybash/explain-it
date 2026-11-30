# 056: A written offer of the image's GPL source

## Context

The published image carries GPL parts: FFmpeg and x264 (GPL-2.0-or-later)
and eSpeak NG (GPL-3.0-or-later). libvips is LGPL. Distributing their
binaries means also making their source available. Since 6.8, FFmpeg is no
longer Debian's binary package, built from Debian's source package with our
own options, so `dpkg -l` no longer lists it, and nothing in the image said
which source it came from.

## Decision

- **The image records FFmpeg's source.** The ffmpeg build stage writes
  `/usr/local/share/doc/ffmpeg/SOURCE`: the Debian source package's version,
  how to fetch it (`apt-get source ffmpeg=<version>`, or
  snapshot.debian.org), and where the build options are (`ffmpeg -buildconf`,
  the `Dockerfile`). Before writing it, the build checks that the ffmpeg it
  built reports that upstream version. CI checks the file is in the image.
- **`NOTICE.md` makes a written offer.** For at least three years after the
  last image version is published, anyone can ask for the complete
  corresponding source of that version's GPL and LGPL parts, at no more than
  the cost of sending it. Requests go through the repository's issues, so no
  personal address is published.

## Alternatives

- **Ship FFmpeg's source in the image.** It meets the licence without any
  offer, but adds about 10 MB to every pull for something almost nobody reads.
- **Attach the source to each GitHub release.** It also works, but adds a
  release step and an upload of every GPL part's source each time. The offer
  plus Debian's snapshot archive covers the same need.
- **Point to Debian alone, with no offer.** Under the GPL, a third party's
  server holding the source is only enough if we make sure it stays
  available. The offer is what makes us answerable for that.

This is a common way to meet these licences. It is not legal advice.
