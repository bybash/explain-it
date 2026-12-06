# 071: A vertical video's other outputs

## Context

Slice 8.5, the outputs #134 left landscape-shaped (its review, points 3 and
5). A render writes, besides the video, an interactive page, a TL;DR card
and a GIF. With 8.1 to 8.4 a vertical project's page drew the stage's
progress bar and scene title and then its own row and scene name beside
them; the stage kept a narration band the page hides, so the column had an
empty band; and the page's controls overlapped in a stage-wide player. The
card cropped a vertical still to 16:9, and the GIF was sized by width, so a
vertical one had about three times the pixels of a landscape one.

## Decision

- **The interactive page draws each thing once**: its own step row (which
  takes clicks), its subtitle and its controls, with the stage's column;
  the stage's progress bar and the page's scene name are left out, and the
  stage is laid out without its step and narration bands (`captionBands:
  false`, a player option for the layout only, so the plan keeps its cues
  for the page's subtitle). A stopped step sits at its end, where its
  captions have ended, so those bands would be empty. A landscape page is
  unchanged: its stage keeps the bands, as before. The format's choice is a
  table, `STAGE_CAPTION_BANDS`.
- **The vertical player is at least 560 px wide**, so its controls fit; the
  stage, fitted by the window's height, sits in its middle.
- **The card keeps the still's shape**: the still is as wide as 520 px
  allows and as tall as the card does, so a landscape one is 520×292.5 px as
  before, and a vertical one 291.4×518 px.
- **The GIF is sized by its longer side** (`GIF_SIZES[].side`): a landscape
  GIF is 720×406 as before, a vertical one 406×720, the same area.

## Alternatives

- **Hiding the page's row and using the stage's bar**: the stage's bar only
  shows; the page's row is how a reader jumps to a step.
- **Drawing the narration in the stage's column**: a stopped step sits at
  its end, where the narration's last cue has ended, so the band would be
  empty most of the time.
- **A GIF of fixed width at a lower frame rate**: the size limit (5 MB)
  would be reached sooner, and the GIF would be larger than the video's
  phone-sized frame needs.
