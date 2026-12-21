# 103: The player as a package

## Context

Slice 12.1. Spread first (decision 090) wants explainers where people
read: posts, docs, a README as a site. Until now a page showed one by
embedding `explainer.html` in an `<iframe>`, a file made by a render.
Decision 060 left a web component out, as it needs a script hosted
somewhere. The `explain` format (decision 091) now holds a whole project in
a few lines a person types, so a page can carry the explainer itself, if a
script can play it.

## Decision

- **One script, `explain-player.js`**, published as
  `@bybash/explain-it-player`, which jsDelivr and unpkg serve by the
  package's name. It is a classic script, not a module, so it also runs
  from a page opened as a file, offline.
- **`<explain-it-player>` with the block inside**, in a
  `<script type="text/explain">` so the page's HTML leaves its `<` and `>`
  alone; **`ExplainIt.mount(element, source)`** for code, with a block's
  text or a project as `explainer.html` carries it. An `app` attribute (or
  argument) names where "Make your own from this" opens.
- **The reader's browser makes the project**: it reads the block as the
  format does, lays it out with elkjs (the boxes placed by hand kept) and
  lays the header's look over the default look. So the layout engine is in
  the script: about 2.4 MB, 0.8 MB gzipped, read once.
- **The default font is in the script**; one other that a header names
  shows in it for now, and comes from a `fonts/` folder beside the script
  in 15.4 (decision 104). A block with no scene has nothing to play, and says so.
- **The interactive page is built from the same code.** Its script is now
  a mount function told where it is: the page owns its window (title,
  `#step=` links, keys anywhere, presenting and the speaker notes, the
  chat's host); an element is one part of a page, so it takes keys only
  while the reader is in it and leaves the title and address alone.
  `explainer.html` is the same to a reader, still with no layout engine.
- **A shadow root per element**: the page's styles and the player's never
  meet, ids and SVG definitions stay apart, and each player keeps its own
  theme, which the engine now puts on the player's root instead of the
  document. The page's rules keyed to the window's width are repeated for
  the element's own width, since an element on a wide page may be narrow.
- **Not in an element yet**: presenting and the speaker notes, a link to a
  step, the host's question button, and a voice (a block has no
  recording; its narration shows as text).

## Alternatives

- **An iframe of `explainer.html`**, as before: it needs a render, and a
  host for the file, for each explainer; the block in the page needs
  neither.
- **Layout in a second file, loaded when a block needs it**: a smaller
  first script, but two files to copy, and one more request for the
  common case, a block.
- **Every font in the script**: about 700 KB more for every reader, for
  blocks that mostly use the default.
- **No shadow root, the player's styles under a class**: a page's own
  rules (`button {…}`) would still reach it, and two players' ids would
  clash.
- **Only a GitHub release file**: no address a CDN serves, so every page
  would have to host the script itself.
