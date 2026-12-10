# 086: A callout is held until it is read

## Context

Slice 2.10. A callout stays until its beat's narration ends (SPEC, Timing).
When the line is short and the card is long, the card goes before anyone
can read it: the narration sets the pace, not the card.

## Decision

- **A callout needs its reading time on screen**: its title and text at
  250 words a minute, plus 1 s to find it and look back at the scene
  (`CALLOUT_READING`). Words, not characters, because a card is read as
  prose, not followed as a subtitle.
- **The beat waits at its end.** Its actions are timed as before; when a
  callout would not have its reading time by the beat's end, the beat holds
  there until it has, with no pause after it: the extra second of the
  reading time is that pause, and covers the card's fade out at its end.
- **The callout stays** until the narration ends or it has been read,
  whichever is later, within its beat.
- **A beat whose narration is longer changes nothing.**
- **The reading-speed check names a callout** on screen for less than its
  reading time, by its beat. Beat timing never makes one, so the check
  guards the rule, as narration fit does for spoken lines.

## Alternatives

- **Spreading the extra time between the actions**, as a beat's spare time
  is: it pushes a callout that comes last later, by the shares before it,
  so it costs the beat more than the card needs (6.4 s for a 3.6 s card in
  the ci-pipeline example, against 1.6 s).
- **Characters a second, as the captions are read**: a card is read as
  prose, at a glance, not followed as a subtitle, and its title counts.

## Consequences

- The ci-pipeline example's `report` beat holds 1.6 s longer, and its
  golden stills from that beat on move with it.
- The callout's description in the storyboard schema still says "shown
  until the narration ends". Changing it changes the LLM prompts, whose
  recorded fixtures would then need recording again; it is carried over.
