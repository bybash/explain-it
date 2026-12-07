# 075: The storyboard strip

## Context

Slice 7.1. Milestone 7's outputs explain a change where people already
read. The GIF (decision 052) plays one scene, and the TL;DR card (053)
gives the point and one still. Neither tells the whole video without
sound in a form Slack shows inline. The ROADMAP asks for 4 to 8 stills,
each with its caption, as one image under 1 MB, built on the contact
sheet's page and exported from MCP and the render gate.

## Decision

- **A render writes `storyboard.jpg`** in each theme's folder:
  - the video's title;
  - the stills in a grid, up to four in a row and two rows at most, each
    numbered over its step caption (three lines at most).

  It uses the video's palette in that theme, as the card does.
- **Which beats:** a video of up to eight beats shows them all; a longer
  one, eight spread evenly from the first beat to the last (`stripTiles`).
  A video of fewer than four beats shows the ones it has: the ROADMAP's "4 to
  8" is what a video of four beats or more gets, and a still repeated to
  make up four would add nothing.
- **Built on the contact sheet's capture, not its page.** The strip takes
  its stills as the sheet does (`beatsOnPage`, `stillAt`), but its page is
  its own (`stripHtml`): the sheet's labels are beat ids, times and
  warnings, for checking, not captions for a reader.
- **The stills** are the beats' midpoints, where the contact sheet and the
  checks look, without the narration. The tile's caption stands for it,
  and narration is unreadable at tile size.
- **A JPEG at quality 85, aiming under 1 MB.** Like the GIF, it tries
  smaller tiles (`STRIP_SIDES`: a longer side of 480, 400, then 320 px)
  until one fits, and keeps the smallest when none does. A tile keeps the
  frame's shape, so a vertical video's strip has tall tiles. The OAuth
  example's strip is 2040 × 738 and 154 KB.
- **Where it shows:** the render gate lists it as "Storyboard strip", and
  `explain_change` returns its path as `strip`, beside the GIF and the card.
- **The limits live in `src/schema/render.ts`** (`STRIP_LIMITS`,
  `STRIP_SIDES`), as the milestone's open questions asked.

## Alternatives

- **A PNG:** two to five times the size for photographs of a scene, and
  over 1 MB at eight tiles.
- **A strip of the contact sheet itself:** its labels are for checking
  (beat ids, times, warnings), not for a reader.
- **One still per scene:** a one-scene video would have one still and
  tell nothing.
