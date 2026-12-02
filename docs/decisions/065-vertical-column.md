# 065: A vertical video as one column: words above, the scene below

## Context

With the camera following the beats (064), a vertical video's scene was
close up but still short: a layout is drawn wider than tall, so in the
content area between the step caption and the narration it left a band of
empty floor, and under the narration the bottom fifth of the frame, which
Shorts covers with the video's title, channel and description, was empty
too. Viewed outside YouTube, a third of the frame was unused.

What Shorts covers at the bottom conflicts with words, not with pictures:
a video runs on under its title as it does under any overlay.

## Decision

- **One column: the words at the top, the scene under them.** From the
  top of the safe area: a progress bar, the scene title, the step caption
  as a headline (up to three lines), the narration under it. The scene
  takes the rest of the safe area's height, and is drawn on to the frame's
  bottom, fading out over its last 240 px, under what Shorts lays over the
  video. No word is drawn below the safe area. The checks measure what
  shows in the safe part.
- **A progress bar**, a segment a beat across the video, filled in the
  accent as each beat starts, as stories show it: a viewer sees how far
  through it they are. It sits under the cards, which cover it.
- **The narration reads as the headline's body**: from the same left edge,
  from the top of its band, lighter (500, 78% of the text colour), so the
  step caption leads.
- **Larger type**: step captions 48, 58 or 66 px; narration 42, 48 or
  54 px, at 28 characters a line.
- **The angle, when the config sets none, is high for a vertical video**
  and isometric for a landscape one (`drawnAngle`). A vertical frame is
  seen from higher up, which draws a layout deeper; an angle set in the
  config is kept. `angle` has no default in the schema any more.
- The polygon clipping the callout placement used is the one in
  `checks/geometry.ts`, which the checks' window uses too.

## Alternatives

- **The scene in the middle, the narration under it, the column centred.**
  Tried first: the empty band moved below the column, and the bottom of
  the frame stayed empty.
- **Words in the bottom fifth** (the progress bar, the video's title).
  YouTube writes its own title there; the two would be drawn over each
  other.
- **A smaller bottom margin.** The published figures for what Shorts
  covers disagree; a test upload (8.2) should set it, not this layout.
