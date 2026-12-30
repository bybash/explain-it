# 128. Mermaid from real docs

## Context

Decision 021 keeps what fits of a Mermaid flowchart and names the rest, but a
graph the schema refuses was still refused. On 29 December 2026 we brought in
37 flowcharts from public repositories, and none opened. Most name their nodes
`A`, `B` and `C`, and an id must start with a lowercase letter; many labels
pass 24 characters; five have an arrow to a whole group. One diagram of 16
nodes listed 79 errors. Our own fixtures had only lowercase ids.

## Decision

- **Tidy, then read.** One step before the graph is built (`tidyDiagram`)
  makes the diagram fit. Both callers have it: the graph gate, and the hosted
  app's import.
- **An id the schema takes is never changed**, so what a project refers to by
  id stays. Any other gets one made as the `explain` format makes them, apart
  from every id the diagram or the project's edges have. No note says so:
  nobody sees an id. Errors and notes name a node as the diagram writes it.
- **A label that is too long is cut**, as in an Excalidraw drawing (decision
  092): its first line, cut at a word, with the whole label in a note. One
  that fits keeps its lines.
- **An arrow to a group gets a node to stand for the group**, in its zone and
  with its name, and a note. It says only what the diagram says. Mermaid also
  lists a group as a node when a style names it; that adds nothing.
- **Markup in a label is left out, and `->` is written `→`**, since `->` in a
  name is an arrow in an `explain` block. Only what is typed: the generator
  writes both as entity codes, so a saved label comes back as it was.
- **The `explain` block names a node by its id when its label starts as a
  step's line does** (`Show spinner -> API` would show a node). Real diagrams
  have such names, and the block did not read back.

## Alternatives

- **An arrow to the group's first node**: no extra node, but it claims a link
  the diagram does not make.
- **Leaving such an arrow out, with a note**: it loses what is often the main
  flow of the diagram.
- **Longer labels**: 24 characters is what fits on a node at the size it is
  drawn.
- **Real files as fixtures**: they carry their projects' licences. Ours are
  written in the same shapes.
