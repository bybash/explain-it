# The explainer as an animated SVG: prototype for 14.3

A study, not the feature: nothing in `src/` uses it. It shows that a clip can
be one SVG file that plays in GitHub Markdown, and gives the next person a
working start. The slice is 14.3 in [`ROADMAP.md`](../../ROADMAP.md).

```sh
node dev/svg-export/export.ts examples/checkout            # the GIF's clip, light and dark, and a still of each, into shots/svg/
node dev/svg-export/export.ts examples/checkout --check    # and compare it with the engine's own frames
```

`--full` takes the whole video. `--player <address>` links the image to the
interactive page and adds the footer's button. The Markdown to paste is written
beside the images. It needs Chrome. Set `PYFTSUBSET` to fontTools' `pyftsubset` to cut the font to
the letters used; the sizes below are with it.

## How it works

`flatten.ts` runs in the render page. It seeks the engine 30 times a second,
notes what each element's opacity, place, colour and dash are, and keeps only
the keyframes that hold each within a small tolerance. HTML captions, cards,
callouts and badges become SVG shapes and text. `export.ts` adds the font and
writes the files.

## What it measured

On `main` at `f213fe0`: each beat as it settles and 0.4 s in, near both ends,
and the still, light and dark.
A pixel counts as different as in the golden stills (`GOLDEN_TOLERANCE`).

| Project | Length | Size | Gzipped | Most pixels that differ |
|---|---|---|---|---|
| checkout, whole | 67 s | 135 KB | 32 KB | 0.70% |
| oauth-login, whole | 78 s | 192 KB | 49 KB | 0.54% |
| ci-pipeline, whole | 69 s | 206 KB | 48 KB | 0.65% |
| checkout, vertical, the GIF's clip | 13 s | 56 KB | 19 KB | 0.92% |
| checkout, whole, with the list captions, at the bottom, from the `high` angle | 67 s | 127 KB | 30 KB | 0.25% |

What is left is anti-aliasing. An earlier version of the checkout clip was
44 KB against 303 KB for its GIF. That version played in a GitHub issue and
a README, in Chrome, Safari and Firefox. This one, with the moving camera, has
been checked in Chrome only.

## What it taught

- **A viewer cannot pause or click an image.** Scripts, links and outside files
  do not work in an SVG shown by `<img>`, so the link goes round the image, and
  the font and logo are inside it.
- **Reduced motion needs a second file.** A `prefers-reduced-motion` rule inside
  the SVG did nothing in Chrome when it was shown by `<img>`. `<picture>` picks
  the still instead, as in the Markdown the script writes.
- **Round time finely.** Rounding a keyframe or the loop's length to a
  hundredth put a moving camera several pixels behind late in a video.
- **Anyone who sees the image can read all its text**, also what shows for a
  moment only.

## Before it is the feature

1. **Edges after 16.5 and 16.6.** `edge()` knows today's line, dashes, arrowhead
   and dot by class. #232 and #233 draw arrows and a pulse instead, and the
   export then stops with an error that says so. Start from `main` once they
   merge.
2. **Ask the engine, do not read its page.** Reading computed styles works, but
   any new effect is missed in silence. Look first at taking the timeline's
   tweens as they are, or at a drawing interface as in 17.1.
3. **Cut the font in TypeScript.** The repository has no Python. This needs a
   small dependency, or the whole Latin file (about 20 KB more for Manrope).
4. **Test the escaping** with titles, labels and captions that hold markup.
   `flatten.ts` escapes them, and a project tried by hand gave no elements of
   its own, but no test says so.
5. **The still's moment** is the middle of the clip's last beat; choose it as the
   poster is.
6. **Which words the button says.** The prototype asks whether the project's voice
   is on. What counts is whether the page behind the link has the voice.
7. **Wire it in**: the render outputs, the app, the CLI and MCP, a setting for the
   address, the SPEC and a decision record.
8. **Small gap**: the first segment of a vertical video's progress bar has square
   ends, as clipping by a parent's round corners is not drawn. Uploaded logos and
   the `wide` angle are untried.
9. **Split `flatten.ts`**, which is one function so that Playwright can send it.
   Built with Vite like the render page, it can be modules with tests.
