# 115. The page's made-with mark in the stage's corner

## Context

The interactive page showed the made-with mark (decisions 090 and 111) on a
row of its own under the controls. That row took 28 pixels of height from the
stage in every page and embed, for a line that should be quiet.

## Decision

- **The mark is in the stage's top-right corner,** over the stage, so the
  stage gets the row's height back. This supersedes decision 111's "under the
  interactive page's controls".
- **One mark at a time.** The link stays on the closing card, so the page does
  not draw the card's own mark. The video does, and so does presenting, which
  hides the link.
- **It fits in the margin,** where no scene draws. Under about 800 pixels wide
  the margin is thinner than the mark, which then reaches a few pixels into the
  title's row, empty on that side, or into the scene's corner when the title is
  at the bottom.
- **A small stage shows the logo alone,** without "Made with". A screen reader
  still says the whole line.
- **A project's own logo comes first.** When it is top-right, the mark goes to
  the bottom-right corner, on every step, so it does not move between scenes.
  A small landscape stage has no room there, so the mark is the logo alone,
  beside the project's.

## Alternatives

- **In the margin above a project's logo**: it fits, but reads as a banner over
  it, wider and brighter than the logo itself.
- **Always a bottom corner**: on a phone the margin is about ten pixels high, and the
  mark met the subtitle.
- **In the controls' bar**: it is full on a narrow page.
- **Shown only on hover**: a phone has no hover, so most readers would never
  see it.
