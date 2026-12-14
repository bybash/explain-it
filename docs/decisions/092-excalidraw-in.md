# 092: Excalidraw in

## Context

Slice 11.4, from decision 090. Many people sketch a system in Excalidraw
before they explain it. Bringing that sketch in should save drawing the
graph again, the way pasting Mermaid already does.

## Decision

- **Read the file's JSON in the core**, beside Mermaid, through a loose zod
  schema that names only the fields the graph uses: Excalidraw adds fields
  often, and a file from a newer Excalidraw should still read.
- **Shapes are nodes, by their bound text.** The shape picks a kind
  (rectangle a service, ellipse an actor, diamond a decision), and a kind
  in brackets after the text overrides it, because a drawing has no other
  place for it and the text is what people already write.
- **Only arrows joined at both ends are edges.** A loose arrow points at
  nothing the graph knows, so it is skipped and named.
- **Frames are zones**, by their name and the `frameId` of the shapes in
  them. Groups are not zones: people group shapes to move them together.
- **Skip with a note, never refuse** for what a graph cannot hold (free
  text, pictures, freehand, text on what is skipped); an unnamed shape or
  frame gets a made name, noted too. The graph's own limits (labels, node counts)
  still refuse, with the error naming the drawn element.
- **The graph alone.** A drawing has no order to tell a story in, so the
  project starts at its graph gate without a storyboard.

- **Not in the app's chat yet.** The slice asked for the drawing in the
  app's chat too, but the app has no way to make a project from a file
  yet, for a block or a drawing; that comes with import in the app
  (ROADMAP, Carried over). The CLI and MCP have it now.

## Alternatives

- **Positions as the layout.** The drawing's x and y could seed the
  layout; the isometric layout is computed from the graph today, so this
  waits for a reason.
- **Groups as zones**: refused above.
- **Reading through Excalidraw's own library**: a large browser package
  for a file whose few fields are stable; not worth the dependency.
