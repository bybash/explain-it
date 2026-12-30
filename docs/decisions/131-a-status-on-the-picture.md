# 131. A status on the picture

Extended by [132](132-code-and-a-status-on-an-arrow.md): an arrow has a status
too.

## Context

A node can say it is new, changed, removed or only proposed (decision 122),
but only in its details, which open with a click. A video, a GIF or a picture
has no click, and a reader of a proposal took what is only planned for what is
there. Decision 122 left marking it as a drawing question of its own.

## Decision

- **The word is on the node's name tag**, after the name, on a small chip:
  New, Changed, Removed or Proposed. It is a word, never a colour alone, and
  the same one the details use. A project with no status is drawn as
  before, to the pixel.
- **A proposed node's floor has bands** from its far corner to its near one,
  upright on screen. It is the one status that says "not there yet", so it is
  seen without reading.
- **The bands are drawn as shapes, not as a pattern fill.** They follow the
  camera's angle, and a video, a still, an animated SVG and a standalone SVG
  all draw them alike.
- **Where there is no room beside the name, the word goes under it.** The
  names without a status choose their places first, and one with a status then
  takes the layout that covers nothing.
- **It is still a note, not the graph.** `notes.json` keeps it, so the graph's
  schema and the prompts are as they were. Whatever draws a project now reads
  its notes: the render, the interactive page, the app's preview, the diagram.

## Alternatives

- **A dashed edge on the platform.** A zone's edge is dashed already, and it
  is lost at the size of a phone.
- **Thin lines, or lines along the floor's own sides.** Thin ones blur in a
  small video, and lines along the sides look like the floor's grid.
- **A colour for each status.** Colour already says a node's kind.

## Consequences

- A name with a status is wider, so names near it can take another place.
- Every video of a project with a status looks different once made again.
- The checks' report on a project goes out of date when a status changes, as
  its names may have moved.
- Mermaid text, on GitHub or in a change's summary, shows no status.
- An edge has no status yet, so nothing marks one that is only proposed.
