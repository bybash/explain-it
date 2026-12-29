# 126: A step at rest keeps its words

## Context

The interactive page rests at the end of a step, which is also where the
video has just faded that step's caption and callouts out (decision 086). So a
reader who steps through sees a callout come and go, and then looks at a
picture without it, for as long as they like. In the app's editor it was worse:
a callout just written was nowhere to be seen, as the player opens at rest.

## Decision

- **A step the page rests on keeps its caption and its callouts.** While the
  page plays a step to rest on it, they do not start to fade, and pausing on
  the way there does not take them away. A vertical page draws no caption on
  the stage, so there it is the callouts alone.
- **They fade as the page plays on** from there, over the usual exit. A caption
  makes way at once when the next step's comes up, as both have one place.
- **The video is unchanged.** What is kept is laid over the timeline's state by
  the page alone (`heldAt`, `Player.seek`'s second argument), so renders,
  pictures and the golden stills are as they were. Playing the whole explainer
  through is also as the video is, up to the step it stops on.
- **A box's details may cover a kept callout**, where there is no spot at the
  box off it (decision 119): its time is over, and going under the player would
  move the page. It is a cost, far above the others, not a ban.
- **A callout that went before the last one came up stays gone**, as the later
  one may have been put in its spot.

## Alternatives

- **Resting a little before the step's end.** The callout can go well before
  it, when the narration ends, and the drawing would rest unfinished.
- **Keeping callouts until the beat's end in the video too.** It changes every
  render, and at the very end they have still faded.

## Left as it is

A callout keeps clear of the badges on screen with it in the video. A badge
that comes up after a callout has gone was never one of them, so at rest the
two could touch. Placing them apart would move callouts in the video too.
