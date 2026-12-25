# 121: Actions that start together

## Context

A beat's actions always played one after another. "The shop calls two
servers at the same time" showed as one call, then the other, and each more
call made the step 2 s longer.

## Decision

- **A `flow` or a `highlight` can be marked `together`**, and then starts at
  the same moment as the action before it. Several marked in a row all start
  with the first. On a beat's first action the mark does nothing, so moving
  or removing actions never makes a script invalid.
- **They take the time of the longest.** The next action waits for it, and
  spare time is shared between the groups. Four flows together last 3.3 s at
  the relaxed pace, as one does; one after another they last 9.3 s.
- **The `explain` block says it at the line's end**: `A -> B: Ask
  [together]`. Every reader before this one refuses the mark on an arrow, so
  no block that worked has another meaning now.
- **A beat still has one caption and one spoken line**, and the camera
  frames every part it names, as before. Labels already keep clear of each
  other, as a scene places them all at once.
- **Flows that play together are one thing** to the story check, which asks
  for a beat with more than two flows to be split.
- **The field is only ever `true`**, so a storyboard says "one after
  another" in one way, by leaving it out, and text and files read back the
  same.

Recording the assistant's answers again for this showed the guide asking for
a hook of about 12 words, which the story check refuses: it had not counted
the beat's lead-in and pause. The guide now works its number out from the
same timing: 9 words, or 6 in a vertical video. The script's
prompt now also says how many assumptions there may be and how long: drafts
spent their repairs on that list, and none were left for the story.

A script without the mark plays exactly as before. One with it needs this
version: an older explain-it says it does not know the option.

## Alternatives

- **A word before the arrow** (`with A -> B`, `also A -> B`, `& A -> B`), or
  a list of targets (`A -> B, C`). All of these read today, as a node with an
  odd name, so they would change what a block already means.
- **A group in the storyboard**, a list of actions inside the list. Every
  reader of a beat's actions would have to know of it, and every place of an
  action in an error or a patch would change.
- **A start time or a delay for each action.** More control than the story
  needs, and more to get wrong by hand.
- **The mark on every kind of action.** Several nodes in one `show` are
  still raised one by one; parts, badges and callouts can follow if they are
  asked for.
