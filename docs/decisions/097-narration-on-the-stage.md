# 097: The narration on the stage

## Context

The interactive page shows a step's narration as text in a band below the
stage (7.6). The band keeps its height when a step has no narration, as on
the title and end cards, so the page shows an empty strip between the
stage and the controls. Meanwhile a landscape stage keeps the video's own
narration band (decision 071 keeps it), which sits empty at rest because
the page hides the burned-in captions. Feedback on the hosted app
(2026-12-14): the empty strip looks broken, and the stage could be larger.

## Decision

- The page shows the narration **on the stage**, in a layer the stage's
  size that scales with it, at the video's narration size.
- Where it goes (`subtitleBox`): the narration band when the stage keeps
  one (landscape with narration captions on); else two lines under the
  safe area, where a vertical stage has room (the band YouTube Shorts
  covers in a video, empty on the page); else, in a landscape stage whose
  bottom margin is too small, resting on the safe area's bottom edge,
  over the scene.
- The text has a backing of the stage's background, so it reads where it
  rests over the scene. A step without narration shows nothing.
- The room the band below the stage took goes to the stage.
- Presenting still hides it: the presenter speaks.

## Alternatives

- **Collapse the band below the stage when a step has no narration**: the
  smallest change, but the player's height would jump between steps.
- **Always over the scene, like a film's subtitles**: simpler, but it
  would cover the lower part of the diagram, where the layout puts nodes.
