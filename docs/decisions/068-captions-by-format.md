# 068: Captions and story targets by format

## Context

Slice 8.2, from #134 by İsa Tanış. With 8.1 a vertical video has its own
frame, but its captions are sized and split for landscape: 42 characters a
line at 30 px, in a band 885 px wide, read on a phone at arm's length. The
story checks and the authoring guide aimed every video at a 5 s hook and
45 to 90 s, while a Short is scrolled past sooner and is shown as a Short
only up to 180 s.

## Decision

- **Captions by format**: a vertical video's step and narration captions
  are larger (`CAPTION_FONT`, 48 to 66 px for the step caption by size),
  its scene title too, and its narration lines hold 28 characters, not 42
  (`CAPTION_LINE_CHARS`, beside the fonts), so a cue is at most 56.
- **The plan knows its format** (`BeatPlan.format`): the cues and the story
  checks follow it.
- **A shorter title card** (`TITLE_CARD_HOLD`): a vertical video's holds
  2 s, the least it may, unless the user set its seconds; a landscape one
  still holds by its text. The guide says so.
- **Story targets by format** (`HOOK_SECONDS`, `TARGET_SECONDS`): the hook
  within 4 s (5 s landscape), the length 15 to 60 s (45 to 90 s). Past
  180 s the length warning says YouTube will not show it as a Short.
- **The guide gives both formats' targets.** It is read before a project
  exists and for any project, so it does not know the format; it says the
  landscape target and the vertical one beside it. That changes its text,
  so the LLM fixtures were recorded again.

## Alternatives

- **A guide for each format**: the agent asks for the guide before it
  knows the format, and most of the text is the same.
- **Captions scaled by the frame's width**: a phone shows the whole frame
  smaller, not just narrower; the sizes are chosen for reading, not scaled.
