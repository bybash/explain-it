# 106. Follow the action and colour the names in captions

## Context

A scene fitted to the last beat can leave the first two boxes small.
A viewer reading a step has to find the same names in the drawing.

## Decision

Follow the beat by default, keeping the camera limits in the stage
settings. The landscape switch still turns this off. A landscape scene
with its own camera keeps that framing. Vertical always follows and
keeps the earlier shot limits for a scene with a manual camera. This
updates decisions 069 and 087. Re-rendering a project without a camera
preference will change its framing. An explicit `camera: still` stays still
in landscape.

Fade labels and badges before the window cuts a word. Use the same
scene names and palette for video captions and the interactive subtitle.
Give a whole name its node colour, adjusted for contrast. Keep the
longest match and leave duplicate names plain. Use text nodes so the
words stay literal. Exported subtitle files and timing stay unchanged.

## Alternatives

The closer camera lost more neighbouring nodes in the examples.
Tinted highlights drew attention away from the upright name tags.
Matching short aliases could colour an unrelated word. The exact
scene names need no extra settings or language model.
