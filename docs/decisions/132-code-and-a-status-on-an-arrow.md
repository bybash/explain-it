# 132. Code and a status on an arrow

## Context

A node can say which functions it is and whether it is new, changed, removed
or only proposed (decision 122), and the picture shows the second (decision
131). An arrow could say neither. In a change, the call between two services
is often what is new, while both of them stay as they were.

## Decision

- **The same two fields of `notes.json`, by node or edge id.** An id is one
  part's alone in a graph, so `code` and `status` need no word for which kind
  it is, and a file written before this one reads as it did.
- **In an `explain` block, `code:` and `status:` go under an arrow too**, one
  outside a step, where its `about:` and `link:` already go.
- **An arrow's details show both**, as a node's do: up to three functions,
  under "Suggested code" when it is only proposed.
- **The word is on the arrow's label**, after its words, on the chip a node's
  tag has. An arrow without a label shows the chip alone.
- **A proposed arrow's line is dashed.** Each small arrow inside it (decision
  110) rides on a dash of its own, and the two move together, so none is ever
  lost in a gap.

## Alternatives

- **Fields of their own, such as `edgeStatus`.** Two names for one thing, and
  every reader would have to ask for both.
- **Dashes that stand still while the arrows move.** The arrows are the
  colour of the background, so each would blink as it crossed a gap.
- **Bands, as on a proposed node's floor.** A line is too thin to show them.

## Consequences

- A version before this one refuses a project or a block with code or a
  status on an arrow.
- A label with a status is wider, so labels near it can take another place.
- Mermaid text shows neither, as for a node.
