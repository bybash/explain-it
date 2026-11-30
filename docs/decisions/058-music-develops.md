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
  mood's section (two bars of calm, 16 s; eight of upbeat or technical,
  about 19 s) is split, so a long scene moves on too. Scenes that start on
  the same bar share a section. Without scenes, sections come every section
  length; the Style gate's 15 s sample plays the intro, then from halfway
  the full music.
- **Each section unlike the one before.** Each mood has three progressions
  in its key: the first is the old one, the others the same chords and one
  more, in other orders. Each section plays another progression and another
  of the mood's three patterns than the section before.
- **A shape.** The first section is an intro (half the pattern's notes, no
  pulse), and the last is full. Those between are light (every note, the
  pulse on every other beat), full, or a break: a few notes an octave
  higher, never at the first scene and never two running.
- **Small changes in every bar.** A note of the pattern moves to the chord
  note beside it (15 %) or rests (8 %, never the first), and each four-bar
  phrase's last bar plays the pattern backwards. Every choice is drawn for
  every step, played or not, so one change does not shift the rest.
- **Still seeded.** The seed makes every choice, so a project still always
  gets the same music. The same seed gives other music than before.
- **Tested for variety, judged by ear.** A test counts the distinct bars over
  three minutes (more than half for every mood). Others check that sections
  start at the scenes, that each differs from the one before, and that the
  intro is sparser than what follows. How it sounds is judged by ear from
  the PR's samples.

## Alternatives

- **Longer loops.** These push the repeat further away but keep it.
- **Random notes.** These don't repeat, but they don't sound like music
  either. A pattern varied a little stays a tune.
- **Sections on a fixed grid only.** This is simpler, but the music would
  change in the middle of a scene and stay put across a scene change.
- **A generative model or recorded loops.** Decision 014 rules them out.
