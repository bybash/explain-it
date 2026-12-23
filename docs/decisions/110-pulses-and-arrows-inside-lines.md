# 110. Pulses, and arrows inside the lines

## Context

A flow drew its line in and sent a small dot along it, in the line's own
colour, which was easy to miss. An arrowhead told the direction. For a line
from behind its target it had to stop where the object's outline began
(decision 045), so the line ended in the air, short of the platform. Where
several lines met, the arrowheads piled up. Once a later beat was about other
nodes, the line faded to 55% with them, so the way the story had come was hard
to follow.

## Decision

- **A line runs from platform to platform, with nothing on its ends.** An
  object in front of it may hide its last stretch, as it would on a real floor.
- **Small arrows inside the line show its direction,** all along it and in a
  still picture. They replace the flowing dashes and move with the timeline.
  The line is 12 px wide, not 10, so they sit well inside it. They do the same
  in the exported diagram.
- **A pulse with a fading tail replaces the dot.** It is bright inside a glow
  of the line's own colour. It is built from strokes laid over each other, as a
  gradient cannot follow a line round its corners, and needs no blur. As it
  lands, one wave spreads over the floor, in the 0.3 s in which the receiver is
  pressed down and springs back (decision 109). No beat became longer.
- **A line a beat is not about goes back to 80%,** not 55%. A `dim` still fades
  it as far as the nodes.
- **On the interactive page a line thickens under the pointer,** with its
  arrows. It used to set the dashes moving, to show the direction, which now
  shows by itself.

## Alternatives

The first version ended each line in a ring on the floor, short of the
platform. The owner found that it looked unconnected. A ring with the line
running on through it was connected, but looked like a stop on the way, and
rings still piled up where lines meet. The roadmap had the label travel with
the pulse: a moving label is hard to read, and a long one ("authorization
code") would cover the objects.
