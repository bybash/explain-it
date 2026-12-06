# 067: A vertical format, for YouTube Shorts

## Context

Slice 8.1, the first of Milestone 8 (#135), split from #134 by İsa Tanış.
explAIn-it made only 1920×1080 videos, and the SPEC listed 9:16 as a
non-goal. A short explainer is mostly watched in a phone feed, where a
YouTube Short, a Reel or a TikTok is 9:16. The frame's size was a literal in
about a dozen places: `STAGE` and `SAFE_MARGIN` in the schema, 1920 and 1080
in the CSS, the preview, the interactive page and the encoder.

## Decision

- **`output.format: "landscape" | "vertical"`** in the config, the Look
  tab's Output card and, through its config, `set_style`. It is a project
  setting, not a render option like the resolution: the layout, the captions
  and the checks all depend on the frame, so `checks.json` must be made for
  the frame that is rendered.
- **One table of every size that follows the frame**, `src/schema/stage.ts`,
  in `Record<Format, …>` tables: the stage (1920×1080 or 1080×1920), the
  safe area's margins, and the resolutions, each named by the frame's shorter
  side, so a vertical 720p video is 720×1280. `STAGE` and `SAFE_MARGIN` are
  gone; the player sets the stage's size on the page as CSS properties, and
  the CSS, the preview, the interactive page, the render's viewport, the
  encoder, the contact sheet and the checks read it from there or the table.
- **A vertical safe area clear of what Shorts lays over a video**: 11% at
  the top (the channel bar), 21% at the bottom (the title, description and
  sound), 12% at the right (the buttons), 6% at the left. Its edges are
  rounded to whole pixels, so a band laid against one is never measured a
  fraction of a pixel past it. Landscape's are unchanged (5%).
- **`angle` keeps its default**, isometric. #134 made it optional, so a
  vertical project could default to `high`; that changed `config.schema.json`
  for every project. A vertical project picks its angle as any other.
- **The render page's viewport** says `width=device-width` in place of
  `width=1920`: the renderer sets the page's size to the format's stage.
- **Nothing else changes with the format yet.** The captions (with the
  characters a caption line holds, still 42), the story
  targets, the camera and the column come in 8.2 to 8.4; until then a
  vertical video lays out its bands as a landscape one does, in the taller
  safe area, and its scene is small.

## Alternatives

- **The resolution as the switch** (`1080x1920`): mixes size and shape,
  and the checks would have to follow a render option.
- **Pillarboxing the 16:9 video** in a 9:16 frame: no change to the
  engine, but the scene fills about a third of the frame's height.
- **Default fallbacks in the CSS** (`var(--stage-width, 1920px)`): would
  keep the literal the table replaces. Every page that loads `stage.css`
  mounts the player, which sets the size first.
