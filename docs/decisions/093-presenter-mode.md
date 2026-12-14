# 093: Presenter mode

## Context

Slice 12.3, from decision 090. People explain systems in meetings: a
weekly review, a design talk, an onboarding call. The interactive page
already steps by hand, so it can be the slides, if it looks like slides
and a presenter can drive it from a clicker while reading notes.

## Decision

- **A mode of the same page**, not a new page: Present (or P) goes full
  screen and hides everything but the stage. Leaving full screen (Escape)
  ends it, so there is one way out that everybody knows.
- **The presenter is the voice.** Presenting turns the page's voice off
  and stops the clock; each Next plays one step and rests, as it does for
  a reader.
- **Clickers send PageDown and PageUp**, the keys slide software listens
  to, so they step as the arrows do while presenting or with the notes
  open; otherwise they scroll the page, as readers expect.
- **Speaker notes in a second window**, opened by the page and filled by
  it, so it needs no server and no messaging: the step's number and
  scene, its caption, the line to say, and what comes next, with Back and
  Next buttons and the same keys.
- **Not on phones**, and no notes button in a chat's frame, which may
  open no window. In the app's sandboxed preview the browser blocks the
  window and the button does nothing; the standalone page is the one
  presented.

## Alternatives

- **A presenter view in one window** (stage and notes side by side, the
  stage mirrored to the projector): needs the Presentation API or screen
  capture, which few browsers allow; a second window works everywhere.
- **Notes from `notes.json`**: those describe parts, not what to say;
  the spoken line is what a presenter reads.
