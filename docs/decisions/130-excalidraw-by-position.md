# 130. An Excalidraw drawing read by where things are

## Context

Decision 092 reads only what a drawing's author attached: text bound to a
shape, arrows bound at both ends, frames. In 19 drawings from public
repositories few do that. 90 of 520 shapes had a name, 117 of 249 arrows
joined two shapes, none used a frame, and two drawings were refused for
decoration that counted as nodes. People put text on a box, end an arrow
beside it, and draw a big box around small ones.

## Decision

- **What is attached always wins.** Places are only read for the rest: a
  file without them has the names and arrows it had. An arrow attached to a
  picture joins at most the shape under it, never a neighbour.
- **Text on a shape names it**: the innermost shape under the text's middle,
  and the top text of several.
- **An arrow joins the nearest shape within 20 pixels** of its end, else text
  that stands alone there, which becomes a node while there is room for it. At 25 more ends met the
  wrong neighbour, at 10 fewer met any. A note counts the arrows joined this
  way. Lines are mostly decoration, so they join only what they are attached
  to.
- **A shape around others is a group**, a zone like a frame. Its name is text
  above or below all that is in it: text between is about something in it. A
  node is in the innermost one, as zones cannot nest, and a group with only
  groups in it is left out. An arrow to a group joins a node that stands for
  it, as for Mermaid (decision 128).
- **Two shapes with one name between them are one**: a border round a box, or
  a box round its icon.
- **Decoration is left out**: a shape with no name and no arrow, and a step's
  number (`1`, beside shapes with words), which would use up the 36 nodes. A drawing with nothing else
  is an error that says to write the names on the shapes.
- **Colours and kinds as for Mermaid** (decision 129): two or more groups each
  have a colour, and a shape named for a database or a person is one, an
  ellipse too: a whole name says more than how a box was drawn. A diamond
  stays a decision, and a kind in brackets still wins.
- **One note for all that are alike.** Some drawings gave over 90. A cut label
  keeps its own, as it has the whole text.

## Alternatives

- **Asking a model to read a picture of the drawing**: it costs a call for each
  import, which is free and works offline today, and it reads differently
  each time.
- **Keeping nameless shapes as "rectangle 7"**: they say nothing, and are what
  made drawings pass 36 nodes.
- **Excalidraw's own groups as zones**: still no (decision 092): people group
  shapes to move them together.
