# 088: Click a node or an edge to learn more

Partly superseded by [110](110-pulses-and-arrows-inside-lines.md): an edge's
dashes are gone, and its line thickens with its arrows instead.

## Context

Slice 7.6e. The interactive page (decision 060) lets a reader step through
the video, but the diagram itself is a picture: a reader who wonders what
"Sessions" is, or what an edge carries, has only the narration. Each part's
role also changes from beat to beat: the identity provider hands off in one
beat and asks for the password in the next.

## Decision

- **Every node and edge on the stage is a button.** On hover or focus a
  node lifts with a shadow and an edge's dashes flow and its line
  thickens, so they read as clickable. An edge gets a wider, unseen line
  to aim at. The parts are reached with Tab and opened with Enter or
  Space; their name says what they are. The cards and captions over the
  scene let the pointer through.
- **A click opens a drawer in the transcript's place** (one of the two is
  open at a time). It says:
  - what the part is: a node's kind and zone, an edge's ends;
  - its note from `notes.json`;
  - what it does in the step shown, from the beat's actions (it appears,
    is highlighted, shows a card, is marked, sends or gets a flow, is kept
    in focus), from the beat's words when they name it, and from the
    beat's note;
  - the steps it is in, each a link to step there.
  The drawer follows the page as it steps; its step links jump as the
  transcript's do, not through the address, which a chat may not let a page
  change. Escape closes it and gives the focus back to the part. A flow's
  label is not a target: it stays in place, unseen, once its edge has gone.
- **The words come from the project first** (`aboutPart` in
  `src/share/parts.ts`, pure). Notes are optional.
- **Notes are `notes.json`**: a note per node and edge, and per beat for
  what a part does there, each at most 280 characters. `set_notes`
  refuses a note on a part or beat that is not there. Read with the
  project, such a note is left out instead: it is stale after the graph or
  script changed, and nothing in the app can edit notes yet, so it must not
  stop a render. The page carries them, so it is still one
  file that opens offline.

## Alternatives

- **Notes inside graph.json and storyboard.json**: they would be in every
  prompt and every check of the graph and the script, for a page few
  renders are read in.
- **An LLM note made at render time**: renders would need a key and a call,
  and could not be repeated; notes are written once, and kept.
- **A tooltip on hover instead of a drawer**: too small for a part's steps,
  and out of reach of the keyboard and of a phone.

## Consequences

- The in-app assistant cannot write notes yet, and the Script gate cannot
  edit them: carried over as 7.6f.
- `get_project` does not return the notes yet, so an agent replaces them
  whole without reading them first (carried over).
