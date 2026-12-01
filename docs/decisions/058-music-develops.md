# 058: Music that develops

## Context

Feedback (2026-11-30): the music repeated too much. Each mood was one loop:
four chords, a chord a bar, with the same arpeggio pattern in every bar for
the whole video. The seed chose only the chord it started on and the
pattern. upbeat repeated exactly every 9.6 s, technical every 8.7 s and
calm every 32 s. A one-minute video heard the same loop six times.

## Decision

- **Sections that follow the story.** The music is made of sections. A new
  one starts at each scene of the video, on the bar nearest the scene's
  start, so the music moves on when the story does. A scene longer than the
  mood's section is cut into even parts, none longer, so a long scene moves
  on too and no part is a leftover bar. A section is four bars of calm
  (32 s), or eight of upbeat (about 19 s) or technical (about 17.5 s).
  Scenes that start on the same bar share a section. Without scenes, the
  sections come every section length. The Style gate's 15 s sample plays
  the intro, then from halfway the full music.
- **Each section unlike the one before.** Each mood has three progressions
  in its key: the first is the old one, and the others mix the same chords
  with one more. Each section plays a different progression, and a
  different one of the mood's three patterns, from the section before.
- **A shape.** A section alone is full. Otherwise the first is an intro
  (half the pattern's notes, no pulse) and the last is full. Those between
  are light (every note, the pulse on every other beat), full (twice as
  often), or a break: a few notes an octave higher. A break never comes
  right after the intro, where the story starts, and never two in a row.
- **Phrases.** Each four-bar phrase in a section starts the pattern one step
  later than the phrase before, and its last bar plays the pattern
  backwards. So a phrase never replays the one before, even under the same
  chords.
- **Small changes.** A note of the pattern rests (8 %, never the bar's
  first) or moves to the chord note beside it (15 %, turning back at the
  chord's top and bottom).
- **Still seeded.** The seed makes every choice, so a project still always
  gets the same music. The same seed now gives different music than before.
- **Tested for variety, judged by ear.** The tests check:
  - that over three minutes more than half the bars are distinct;
  - that few notes match the note a phrase earlier;
  - that sections start at the scenes, are never longer than the mood's,
    differ from the one before, and build from a sparser intro to a full
    end.

  How it sounds is judged by ear from the PR's samples.

## Alternatives

- **Longer loops.** These push the repeat further away but keep it.
- **Random notes.** These don't repeat, but they don't sound like music
  either. A pattern varied a little stays a tune.
- **Sections on a fixed grid only.** This is simpler, but the music would
  change in the middle of a scene and stay put across a scene change.
- **A generative model or recorded loops.** Decision 014 rules them out.
