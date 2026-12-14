# 096: A title card that does not close the video

## Context

Without an end card, the title card closes the video too (decision 044):
the last scene fades out as the title fades back in. Feedback on the
hosted app (2026-12-14): people who see the title come back at the end,
and no end card in their list of cards, are surprised, and some want the
video to end on its last scene.

## Decision

- **`cards.title.again`**, a boolean, true when missing. False keeps the
  title card at the start only. The close then falls to the logo in the
  middle, or else to the last scene fading out to the background, as for
  a project with no cards.
- An end card still closes the video either way.
- Existing projects keep their close: the field is optional and
  defaults to the old behaviour, so no example or golden still changes.
- The logo closes as it does for a project with no cards, whatever its
  `show` says: a logo kept to the start still fills the last frame. That
  is the rule SPEC already had for no cards; this decision does not change it.
- The Look tab switches it ("Show it again at the end"), off while an end
  card closes the video. A drafted script does not suggest it, as it does
  not suggest how long the card holds.
- The guide the model reads lists the config's fields, so the LLM
  recordings were made again; their answers are unchanged in kind.

## Alternatives

- **No title card at the end ever.** Changes every existing video's
  close, and the title is a good last frame for a video shared alone.
- **A closing-card choice (title, logo, none).** More than anyone asked
  for: the logo already closes a video without cards, and an end card is
  the way to say something new at the end.
