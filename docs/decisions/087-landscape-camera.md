# 087: The camera follows the beats in landscape too, when asked

## Context

Slice 8.7. A vertical video follows each beat with the camera (decision
069); a landscape one shows each scene whole, because 16:9 already shows a
scene at a readable size. In a busy scene, though, a viewer has to find
what the beat is about, and a closer shot says it at a glance.

## Decision

- **`follow` in config.json**, a boolean, off by default, so landscape
  videos and their golden stills stay as they were. A vertical video
  always follows the beats, whatever it says.
- **Top-level, not `camera.follow`.** `camera` holds each scene's camera
  by scene id, so a scene named `follow` would clash with it.
- **The same camera, tuned for 16:9** (`SHOT_LIMITS` in
  `src/schema/stage.ts`): at most 1.8× closer and 90 px a grid unit (3×
  and 120 px in vertical), the beat's subjects filling 60% of the content
  area's width and 70% of its height (94% and 90%), so a beat of two nodes
  does not fill the frame. A flow's label is framed with its nodes when it
  lies within their box's size of them (half of it in vertical), as a wide
  frame has room for it.
- **The scene is seen through the content area**, fading in over 48 px
  from each of its edges, so no part of the scene shows under the titles
  and captions round it (a vertical frame fades out at its foot instead,
  decision 070).
- **Asked and set like the rest of the look**: the Look tab's "Zoom in on
  each step" (checked and fixed for vertical), `set_style`'s config, and a
  look question, "zoom to each step" or "each scene whole", asked only of
  a project that is not vertical.
- **Guarded by golden stills**: the oauth-login example with the camera on,
  at every beat, not just each scene's last, since each beat has its own
  shot.

## Consequences

- The config schema is in the in-app assistant's guide, so its recorded
  LLM fixtures are recorded again. With them goes what 2.10 left for this:
  the callout's description says a long card holds its beat, and the
  guide says to keep a card short (decision 086).
- What a shot cuts off at the content area's edge is still not checked
  (carried over from 8.3); a wide frame cuts less.
