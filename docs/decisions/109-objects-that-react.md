# 109. Objects that react

## Context

A node slid up 28 px as it appeared and hopped 8 px when highlighted, as one
piece. Since decision 108 lines end on a node's platform, so both moves pulled
the platform off its lines. The node a beat is about was told only by its
colours, and nothing happened where a flow arrived.

## Decision

- **Only the object moves.** The platform, its shadow, the name and the lines
  stay on the floor. The owner chose this over moving the whole node.
- **The subject stays lifted for its whole beat,** 3 of the object's own units
  (about 6 px on a full-size stage, more when the camera is close), so a paused
  picture shows it too. A highlight lifts it 1.5 units more and keeps its glow.
- **A landing flow presses the receiver** down to its platform for 0.1 s, and
  it springs back in 0.2 s. That is brisk's pause after a beat, the shortest
  there is, so the press always ends before the step does. No beat became
  longer.
- **An appearing object grows** from 70% of its size out of the middle of its
  platform, which fades in first.
- **Names, cards, line ends and the camera keep clear of the object at its
  highest. The checks measure it at rest.** Measuring the highest point too
  reported a line that is in full view, and three times as many overlaps in
  older layouts, for a lift of a few pixels.

The state of a node is still a function of the time alone, and the movement is
worked out in one place (`src/engine/iso/motion.ts`).

## Alternatives

A single hop as a beat starts would leave a paused picture without it. A
longer press would have needed longer beats, or been cut off at a brisk pace.
