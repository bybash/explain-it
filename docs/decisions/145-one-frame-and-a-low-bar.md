# 145: One frame and a low bar

## Context

The player's controls took 112 pixels of height around the picture on a docs
page: a large Play filled in the accent, in a bar with its own border, under
a progress row with its own room. On a page someone reads, the buttons drew
the eye before the picture did.

## Decision

- **One frame holds the picture and the buttons**, and the progress row is
  the line between them. The player is one object on the page, and the
  picture has the frame's whole width.
- **Every button is the same size**, 32 pixels, in the text's colour with no
  fill. Play is told from the others by its solid drawing. A finger gets
  36 pixels where the page has the width for it.
- **The accent marks only where the reader is**, in the progress row. The
  step's number is plain text.
- **One size everywhere.** The bar is low enough for a chat and a phone, so
  the smaller one they had is gone.
- **In an element, the player has no room of its own around it**: the page
  gives it that. Nor does it paint a background outside its frame.
- **The logo in the made-with mark is as far from the stage's top as from its
  side.** On a stage whose margin is thinner than that, it reaches just into
  the title's row, empty on that side, and the tip about boxes sits under it.

It adds 41 pixels to the picture's height, 45 for a finger.

## Alternatives

- **The same bar without its box**: 61 pixels, and the buttons float between
  the picture and the page.
- **The progress line in the row with the buttons**: 39 pixels, but each
  step's part of it is short in a long story, and the scene's name has to go.
- **Buttons over the picture**, as on video sites: no height at all, but they
  cover the spoken line just when a reader has paused to read it.
- **A grey progress line**: quieter still, and the story loses its one colour
  in the bar.
