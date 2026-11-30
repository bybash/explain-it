# 057: The diagram export

## Context

Milestone 7 asks for the graph as SVG and PNG, plus its Mermaid text (7.3).
It should paste into Notion, and its Mermaid should draw on GitHub. The
video's frames show one scene at a time, framed to that scene's nodes, so
none of them is the whole graph. The Mermaid the app shows names each edge
by its id (`a e1@--> b`), so edits can be matched back (3.4). Edge ids need
Mermaid 11.6 or later, newer than GitHub's may be.

## Decision

- **Every render writes `diagram.svg`, `diagram.png` and `diagram.md`** per
  theme, as it does the GIF and the card (052, 053), so they match the
  video.
- **The video's renderer draws it.** Once the frames are taken, the render
  page draws the whole graph on the stage (`src/engine/diagram/draw.ts`):
  - every node, zone and edge, with each edge drawn and its label shown;
  - framed together, with no captions and no camera;
  - in the palette and theme already on the page.

  The drawing is cut to what it covers, with a margin. The PNG is a
  screenshot of that part of the stage.
- **The SVG stands alone.** A copy of the stage gets each shown element's
  computed fill, stroke and text style, except where it is SVG's default.
  Classes and custom properties are removed, and hidden elements and the
  floor dots outside the drawing are dropped. A background in the page's
  colour goes behind it. Chrome reports a `color-mix()` as `color(srgb …)`,
  which many viewers cannot read, so it is written as `rgb()` or `rgba()`
  (`plainColour`). Its text names the video's font, with a system fallback.
- **The Mermaid is a fenced block** (`src/share/mermaid.ts`): the graph's
  title as front matter, and its edges unnamed, so GitHub draws it when it
  is pasted. Notion takes it as a Mermaid code block; the PNG is what pastes
  into Notion as a picture.
- **`explain_change` returns both** the Mermaid block and the newest
  render's diagram PNG, so an agent can put the graph in the pull request's
  body.

## Alternatives

- **Mermaid's own SVG.** It is a different picture from the video, and on
  the server it needs a browser too.
- **The poster or a frame of the last scene.** Neither shows the whole
  graph.
- **Embedding the font in the SVG.** The text would be exact, but the file
  grows by about 100 KB a weight. It is carried over.
- **A diagram drawn on its own, without a render.** It is quicker to update,
  but needs a new route and a button at the graph gate. It is carried over.
