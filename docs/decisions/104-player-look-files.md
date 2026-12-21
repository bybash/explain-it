# 104: Where the player finds a header's font and logo

## Context

Slice 15.4. The player (decision 103) laid a block's look over the default
look, but it carried only the default font, and a header's logo names a
file that cannot travel inside the page's text. A block should play in the
look its header writes, offline too.

## Decision

- **Fonts from a `fonts/` folder beside the script.** The package carries
  every font but the default one there, with each font's licence. The
  script reads its own address while it runs and loads a header's font
  from that folder before the first label is measured. The page loads only
  the font its blocks name.
- **The script's address names the file**:
  `…/@bybash/explain-it-player@0/explain-player.js`. A CDN serves the
  package by its name alone too, but that address has no folder to find
  `fonts/` in.
- **A logo beside the page**, as an `<img>` on it finds its file. A header
  names a file, never a folder or a site, so a block reaches no other
  place. A logo is drawn by its address, so it shows from a page opened as
  a file too.
- **What does not load falls back, with a note on the console**: a font
  that does not load shows in the default one, and a logo file that does
  not load is left out. The player still plays.

## Alternatives

- **Every font in the script**: about 700 KB more for every reader (see
  decision 103).
- **Fonts as small scripts**, so they load from a page opened as a file in
  any browser: a third bigger, and Chrome loads the woff2 files from a
  file page anyway.
- **The logo beside the script**: the logo is the page's author's, not the
  package's.
- **The logo read into a data URL**, as the interactive page carries it:
  needs `fetch`, which a page opened as a file cannot use.
