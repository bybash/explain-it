# 113. The explainer as an animated picture for GitHub

## Context

Much of what people explain is explained in a README or a pull request on
GitHub, which runs no script and shows no iframe: the interactive page and
the player cannot play there. A GIF does, but it takes several hundred KB for
a clip (877 KB for the checkout example's, against 77 KB for the picture),
has one theme and gets blurred. A prototype (#234) showed that one SVG file
with CSS animation plays there as an image.

## Decision

- **Every render of the video makes the pictures**: the GIF's clip as an
  SVG, light and dark whichever themes the video has, as a reader may use
  either, and a still of each. They are in a folder of their own, `github/`,
  with the Markdown to paste. The page alone (decision 112) comes without
  them, as it opens no Chrome.
- **The page picks the file, not the picture.** A `<picture>` chooses by the
  reader's theme and motion setting. An SVG shown as an image does not
  reliably learn either.
- **The motion is read from the engine, frame by frame**, and cut down to
  the keyframes it needs, instead of being written a second time from the
  script. So the picture shows what the video shows. What it has no way to
  draw or move stops the render and is named, so a new effect in the engine
  cannot go missing unnoticed.
- **CSS keyframes only, on opacity, transform, filter, colour, dashes and
  stroke width**, as these play in an image in Chrome, Safari and Firefox. A line and its
  pulse are one long dash that slides along the route. Its arrows are a row
  that slides behind a window on each straight part.
- **The font is cut to the letters used**, with `subset-font`. The whole
  font would be most of the file, and a picture cannot load one from
  elsewhere.
- **Always signed.** The strip under the clip says "Made with" and shows the
  logo, also when `mark` is off. The setting is for the video and the page
  people hand on as their own; the picture is free, and the strip is how a
  reader learns where it came from.
- **A click opens the interactive page, once its author says where it is**
  (14.3c). We host nothing, so the address is a setting, `explainerUrl`: https,
  as GitHub's readers get it, and not on this machine. The Markdown makes
  the link, as an image is one link as a whole; the strip's button only says
  what is there, sound or not. The address is that one explainer's, so a
  default look never keeps it. It is read when the pictures are drawn:
  setting it later needs another render.

## Alternatives

- **Write the SVG from the script** (nodes, edges and tweens): smaller code
  for one moment, but every effect of the engine would be made twice, and
  the two would drift apart.
- **SMIL animation** (`<animateMotion>`): shorter for the pulse, but it
  shares no clock with CSS, so the two would drift within a loop.
- **Theme and motion rules inside one SVG**: one file, but twice as large,
  and a browser does not always pass them on to an image.
- **An animated WebP or AVIF**: larger, and one theme.
- **Our own font subsetter**: no dependency, but a font's tables for shapes,
  widths and kerning are not a small thing to write.
