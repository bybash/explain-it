# 070: The vertical column

## Context

Slice 8.4, from #134 by İsa Tanış. With 8.1 to 8.3, a vertical video lays
its bands out as a landscape one does: the titles at the top, the narration
along the bottom of the safe area, and the scene between them. On a 9:16
frame that leaves the narration far from the step caption it explains, and
the beat list (decision 048) and the bottom-left corner (decision 049)
need a width the frame lacks. Phone feeds read top down: stories show a
progress bar at the top, and Shorts covers the bottom fifth with its own
text. #134's first version of this broke the interactive page: a global
`.progress` rule in `stage.css` took the page's own step row out of the
layout, and it stopped taking clicks.

## Decision

- **A column**: at the top, in reading order, a progress bar, the scene
  title, the step caption as a headline (up to three lines) and the
  narration under it, left-aligned and lighter; the scene fills the rest of
  the safe area. `stageRegions` takes each format's layout from a table.
- **The scene is drawn on to the frame's foot**, under what Shorts lays
  over a video there, fading out over 240 px; the checks still measure only
  the content area. No word is drawn below the safe area.
- **The titles are drawn at the top** in a vertical video, whatever
  `captions.list` and `captions.place` say (`drawnCaptions`); the config
  keeps them as set, so turning back to landscape brings them back.
- **Narrower cards and callouts, larger card type**, from `CARD_SIZES` in
  `src/schema/stage.ts`, which the player sets on the page as CSS
  properties; landscape's are the sizes `stage.css` had. The end card
  leaves out its QR code: the phone that would read it is the one playing
  the video.
- **The column's styles are the stage's own**: `.frame .stage-progress`
  and rules under `[data-format="vertical"] .frame`, so nothing reaches a
  page that hosts the stage. A test clicks the interactive page's step row.
- **`angle` keeps its default.** #134 made vertical default to `high`,
  which made `angle` optional in the schema; a vertical project picks its
  angle as any other (decision 067).

## Alternatives

- **The narration at the bottom of the safe area**, as in landscape: far
  from the step caption on a tall frame, and just above Shorts' own text.
- **Rejecting `captions.list` and `place: "bottom"` when vertical**:
  switching the format back and forth would then break a valid config.
- **The progress bar under the narration**: stories and Shorts put it at
  the top, where viewers look for it.
