# 069: A camera that follows the beats, in a vertical video

## Context

Slice 8.3, from #134 by İsa Tanış. With the projection turned 45°, an
axis-aligned layout is drawn wider than tall at every angle: by
`1/sin(elevation)`, 1.73 times at isometric. In a 9:16 frame a whole scene
is framed by its width and fills about a third of the content area, too
small to read on a phone (8.1's contact sheet). "Camera moves within a
scene" was a v1 non-goal; the per-scene camera of decision 044 is fixed for
the whole scene.

## Decision

- **In a vertical video the camera follows the beats** (`FOLLOWS` in
  `src/schema/stage.ts`); a landscape video shows each scene whole, as
  before.
- **A beat's shot frames what it is about**: both ends of each edge it
  flows, and each node it raises, highlights, labels or keeps in focus
  (`beatSubjects`), with the cards on them while it plays, and a flow's
  label when it lies by those nodes. It fills 94% of the content area's
  width or 90% of its height, at most 3× the scene fitted whole and at most
  120 px a grid unit, and never further out than the scene fitted whole. A
  beat about nothing in particular sees the scene whole.
- **Deterministic**: the shots are tweens on the timeline, eased over
  0.8 s or half the beat, so a frame depends only on its time.
- **The shot is a layer**: the scene's SVG and the cards on its nodes move
  in it, scaled from the stage's corner; the titles and captions stay above
  it. It is seen through the content area, faded at its top and bottom. Its
  code is `src/engine/shot.ts` and `src/engine/iso/follow.ts`, not the
  player.
- **The checks measure what shows**: the shapes are clipped to the content
  area (`clipPolygon`, `clipPolyline`, now shared with callout placement),
  so what the shot cuts off is not "off frame".

## Alternatives

- **A taller layout for vertical** (a "staircase" along the grid's
  diagonal): no camera, but it changes the layout engine and every graph's
  shape. It may pair with this later.
- **Pillarboxing**: the scene stays a third of the frame.
- **The camera in landscape too**: a 16:9 frame already shows a scene at a
  readable size; moving it would change every landscape video.
