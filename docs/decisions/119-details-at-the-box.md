# 119. Details at the box, and the transcript under the player

## Context

A box's details and the transcript shared a drawer on the right (decisions
060, 088). Opening it narrowed the player by 316 px: the picture a reader
had just clicked shrank and moved, and the words were at the far side of the
page from the box they were about. Opening one closed the other. The
transcript ran down while the steps' progress bar runs left to right.

A prototype compared three places for the details: at the box, over the
stage's edge, and under the player. The owner chose the first.

## Decision

- **The player keeps its size**, whatever opens. Beside a player in the
  middle of a wide window, it may move over.
- **The details open at the box**, as a block in the box's colour, its side
  and underside shaded, as a callout is (decision 114). No pointer: they are
  near enough, and in its colour.
- **Words on the stage come first.** The details never cover a callout, a
  badge, a title, a logo, the made-with mark or the spoken line. They would
  rather cover part of their own box. With no spot near it, or on a phone,
  they are under the player, so they are whole and never scroll in themselves.
- **They hold still.** A spot is left only for a clearly better one, so they
  do not chase a panning scene; when a pan costs them their spot, they are out of
  sight until the box stands still. While a step plays they do not go from
  the box to under the player, or back, which would move the page.
- **The transcript is a row under the player**, left to right, the step on
  screen kept in the middle. Where the window has no height for it, it is a
  list beside the player, or over the stage's edge and above the spoken line.
- **Each opens and closes on its own.** Escape closes the one the reader is
  in. A click on the picture, on no part of it, closes the details.
- **The choice of a spot is a pure function** (`detailsSpot`), given what is
  on screen as rectangles. The page only measures.

The stage is left out of the browser's scroll anchoring. The browser could
hold a page still by a box in the scene, and so scroll the page around a
player as the scene panned.

## Alternatives

- **A panel over the stage's edge.** Always in one place, but far from the
  box, and it covers callouts.
- **Under the player always.** Never over the picture, but below the fold in
  most windows, as the stage fills their height.
- **The details at the box even on a phone.** They would cover the stage.
