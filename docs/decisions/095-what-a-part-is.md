# 095: What a part is, and labels and edges that read

Partly superseded by [110](110-pulses-and-arrows-inside-lines.md): a line is
12 px wide, with small arrows inside it and no arrowhead.

## Context

Feedback on the hosted app (2026-12-13). A reader clicks a node or an edge
to learn what it is, often because its name is an abbreviation. The
drawer from decision 088 answered with sentences made from the project:
"A person or system that starts the flow", what the part does in the
step shown, and the list of steps it is in, the step shown marked with a
bar. That repeated what the stage already shows and said little of what
the part is. Long node names also shrank to a small font on one line,
and edges and arrowheads looked thin beside the boxes.

## Decision

- **The drawer says only what the author wrote.** The part's name, one
  short line of its kind (a node's kind and zone, an edge's ends), its
  description, the note for the step shown, and a Read more link, each
  only when there is one. With nothing written, the drawer shows the name
  and kind alone. The step lists and the made sentences are gone.
- **Descriptions stay in `notes.json`**, which already held a note per
  part, and it gains `links`. The graph's schema is unchanged: it is in
  the LLM's prompts, so changing it would change every recorded fixture,
  and notes are optional for every project that has none.
- **The `explain` format carries them**: `about:` and `link:` lines under a
  node's declaration or an arrow outside a step. A step's notes on its
  parts stay out of the format; export says so.
- **A host can offer a question button.** The page's data may hold
  `ask: { label }`. Then a button shows in the controls and on the drawer,
  and a press tells the host by a message to the frame's parent and an
  event on the window, with the part when there is one. The open-source
  page never asks a model by itself and shows no button without a host
  that offers one: a hosted app can answer with its own model.
- **Labels wrap, then shrink.** A label too long for the top splits at
  the space that keeps its longer line shortest, then takes a smaller
  font only if a line is still too long. The icon and label are centred
  together, so wide, shallow boxes have even room above and below.
- **Edges are 10 px wide with a 26 px arrowhead** (6 and 16 before); the
  label pills keep their size, so they keep clear of the zone labels.

## Alternatives

- **A `description` and `link` on each node and edge in `graph.json`.**
  Closer to the part, but the graph's schema goes into the prompts.
- **Options on the declaration (`[about …]`).** Options split on commas,
  and a description has them.
- **The page calling a model when a key is set.** The page runs anywhere
  it is embedded; a key in it would be anyone's.
