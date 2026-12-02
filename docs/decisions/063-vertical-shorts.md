# 063: Vertical video for YouTube Shorts

## Context

Every video was 1920×1080. People asked for a version for YouTube Shorts:
9:16, 1080×1920, with what Shorts lays over the video (the channel bar,
the title and description, the buttons down the right) kept clear. SPEC
listed "9:16 vertical" as a v1 non-goal.

The frame's size lived in one constant, `STAGE`, but 16:9 had leaked into
the stage CSS, the preview, the interactive page, the overlay bands, the
cue length (42 characters a line, whatever the band's width) and the
checks' safe area.

The isometric drawing has a limit worth stating. With the projection
turned 45°, an axis-aligned layout of any size is drawn wider than tall:
`1/sin(elevation)`, which is 1.73 isometric, 2.37 wide and 1.31 high. In a
vertical frame a scene is framed by its width.

## Decision

- **`output.format`: `"landscape"` (default) or `"vertical"`**, in the
  config. It is a project setting, not a render choice: the camera, the
  captions and `checks.json` (whose key hashes the config) all depend on
  the frame, so a render may not change it. A video in both formats is two
  projects. `output.resolution` names the frame's shorter side.
- **One table for every size that follows the frame**
  (`src/schema/stage.ts`): the stage, the safe area's margins
  (`SAFE_INSETS`) and the characters a narration line holds
  (`CAPTION_LINE_CHARS`). The CSS reads the stage's size from properties
  the player sets.
- **The vertical safe area** keeps 11% at the top, 21% at the bottom, 12%
  on the right and 6% on the left. The published figures disagree
  (bottom 270 to 390 px, top 180 to 210 px); these are on the safe side,
  and are to be checked against a test upload.
- **Vertical captions are larger and their lines shorter**: 30 characters
  a line, so a two-line cue is at most 60 characters. The beat list
  (048) and the bottom-left corner (049) need width the frame lacks, so a
  vertical video draws the titles at the top; the config keeps those
  settings for landscape.
- **The hook comes sooner.** A vertical title card holds 2 s unless set.
  The story checks take their targets by format: the hook within 4 s
  (5 s landscape), the length 15 to 60 s (45 to 90 s), and past 180 s
  they say YouTube will not show it as a Short.
- **No QR code on a vertical end card**: the phone that would read it is
  the one playing the video. The link is shown as text.
- **H.264 as YouTube asks**: High profile, two B-frames, a closed GOP of
  half the frame rate, for both formats.

## Alternatives

- **Format as a render choice, or `format: "both"`.** One project, two
  videos. But the checks would describe one frame and the video another,
  and every camera would need a value per format.
- **Per-format overrides in the config** (a `vertical: { camera, captions }`
  block). Possible later; a copy of the project is simpler, and a Short's
  script is shorter anyway.
- **Rejecting `captions.list` and `captions.place: "bottom"` when
  vertical.** Turning the format back and forth would then break a valid
  config.
- **A new viewpoint for tall layouts** (another azimuth than 45°). Left
  for later. A layout along the grid's diagonal (a "staircase") is drawn
  as a column with today's projection and is to be tried first.

## Left for later

- Loudness at −14 LUFS when vertical (YouTube turns louder videos down to
  −14, never quieter ones up): the preview's soundtrack cache would need
  the target in its key.
- A layout that fills a vertical frame (the staircase above).
- Golden stills of the vertical examples.
- Vertical guidance in the authoring guide and the LLM's prompts, which
  needs the LLM fixtures recorded again.
