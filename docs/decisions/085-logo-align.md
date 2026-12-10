# 085: A logo centred on the progress bar

## Context

A logo on every frame of a vertical video sits in a 200×64 box whose top
is the top of the safe area. The progress bar in that corner is 12 px tall
and shares that top, so the two are top-aligned and their centres are 26 px
apart. A wordmark tall enough to read cannot be centred inside the box
without being clipped. Callers also should not send a pixel offset: the
offset is half the difference of those two heights, and both heights belong
to the engine.

## Decision

`logo.align` is `"corner"` (the default) or `"progress"`. `"progress"`
centres a top-right logo on a vertical video's progress bar. The box rises
into the top margin by that 26 px and stays inside the frame. The layout
check allows a logo that rise and still reports one that goes further, or
that leaves the safe area on any other side. On a landscape frame, or in
the bottom-right corner, `"progress"` stays on the corner, because there is
no progress bar there to meet.

`set_style` and the style API take `align` with the logo's other placement.
Free coordinates are not a setting.

## Alternatives

- **An x and y offset.** Any caller can place the logo, and can also put it
  under the Shorts buttons or off the frame. The useful offset is one number
  the engine already knows.
- **Making the progress bar 64 px tall.** That would centre the two by
  making the bar as tall as the logo, and would push the title and the scene
  down on every vertical video.
