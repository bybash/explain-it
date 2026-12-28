# 126: A step at rest keeps its words

## Context

The interactive page rests at the end of a step, which is also where the
video has just faded that step's caption and callouts out (decision 086). So a
reader who steps through sees a callout come and go, and then looks at a
picture without it, for as long as they like. In the app's editor it was worse:
a callout just written was nowhere to be seen, as the player opens at rest.

## Decision

- **A step the page rests on keeps its caption and its callouts.** While the
  page plays a step to rest on it, they do not start to fade.
- **They fade as the page plays on** from that rest, over the usual exit.
- **The video is unchanged.** What is kept is laid over the timeline's state by
  the page alone (`heldAt`, `Player.seek`'s second argument), so renders,
  pictures and the golden stills are as they were. Playing the whole explainer
  through is also as the video is, up to the step it stops on.
- **A box's details may cover a kept callout**, only where there is no spot at
  the box off it (decision 119): its time is over, and going under the player
  would move the page.
- **A callout that went before the last one came up stays gone**, as the later
  one may have been put in its spot.

## Alternatives

- **Resting a little before the step's end.** The callout can go well before
  it, when the narration ends, and the drawing would rest unfinished.
- **Keeping callouts until the beat's end in the video too.** It changes every
  render, and at the very end they have still faded.
