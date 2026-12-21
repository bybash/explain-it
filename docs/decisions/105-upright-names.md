# 105: Upright names for nodes and zones

## Context

A name lying on a box gets harder to read as the camera flattens the floor.
A name along a platform edge can disappear behind a neighbouring box.
The diagram and the moving scene need the same names at every angle.

## Decision

Keep the icon centred on the top face. Give the name its own upright tag,
tinted with the node's colour. Measure the chosen font, split long names
at a space and shrink only when the longest line still needs it. Check
the ink against the actual tint, including in custom palettes.

Place names for the whole scene before drawing edge labels, badges and
callouts. Prefer above the box, then try higher, sideways and below.
Give a zone a dashed heading with a short line to the platform. Keep
each name in its owner's group so it rises or fades with that owner.
Frame the subject's name when following a beat. Fade peripheral names
before the moving camera cuts through a word.

## Alternatives

Keeping the names on the top faces made the letters too shallow at low
angles. Turning the icons upright too made them look detached from the
boxes. A projected icon keeps the connection to the face. A heading
outside the platform stays clear of the boxes along its edge.

## Consequences

Appearance order and seeking cannot rearrange names. Reserving space
for a hidden node can leave a gap. In a crowded scene the least covered
candidate can still overlap something. The layout checks measure the
tags as well as the boxes and report these conflicts.

This replaces the name placement in decision 095. No project settings change.
