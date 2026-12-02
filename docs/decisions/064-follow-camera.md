# 064: A camera that follows the beats of a vertical video

## Context

Decision 063 made vertical video. Rendered, the scene used a third of the
frame at most, and its labels could not be read on a phone. That is the
geometry: with the projection turned 45°, a layout is drawn wider than tall
at every angle, so in a 9:16 frame the scene is framed by its width. The
`high` angle made almost no difference.

## Decision

- **In a vertical video, the camera follows the beats.** Each beat is
  framed on what it is about: both ends of each edge it flows, and each
  node it raises, highlights, labels, badges or keeps in a dim, with the
  cards on those nodes while it plays. Its routes do not count: a route
  that runs round the scene would frame it whole. A beat that names no node
  sees the scene whole.
- **The shot fills 86% of the content area**, never further out than the
  scene fitted whole, nor closer than 3× it or 120 px a grid unit. The
  camera holds the first shot from the scene's start and moves to each
  next as its beat starts, over 0.8 s or half the beat, eased. It is a
  timeline target like any other, so a frame still depends on its time
  alone.
- **The scene and the cards on its nodes move together**, seen through the
  content area (from 065, on down to the frame's bottom). The captions stay
  put. Cards are placed as before, then scaled with the scene, which makes
  them larger on a phone too. A flow's label is framed with the beat's
  nodes when it lies by them.
- **The checks measure what shows through that window.** A shape is cut at
  its edges, and one past them is not on screen. An off-frame warning under
  0.05 px, which its message would round to 0, is no longer given.
- **Landscape is unchanged**: its page and every golden still are the same,
  byte for byte.

## Alternatives

- **A staircase layout** (layers stepping along the grid's diagonal, drawn
  as a column). It fills the frame with the scene whole, but needs a second
  layout, its own routes and its own checks, and the boxes stay small when
  a scene has many nodes. It can still come, and the camera would work on
  it.
- **Another viewpoint** (an azimuth other than 45°). A new look for every
  shape, with the depth sorting and label placement it brings.
- **The user's per-scene camera** (decision 044). Static for a whole scene,
  so one zoom cannot serve a scene whose beats are far apart.

## Left for later

- A setting to turn the camera off, or on for landscape.
- A shot that keeps the previous beat's subjects in view when the new ones
  are close by, so the camera moves less.
