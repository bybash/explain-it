# 061: The voice in the interactive page

## Context

Slice 7.6b. The interactive page (decision 060) was silent. The plan said
voice optional and off by default, and no music. A render already speaks
every line and mixes them with the music into one soundtrack; the page
needs the voice without the music, timed as the video is.

## Decision

- **The voice alone, mixed as the soundtrack is.** The render mixes a
  second track with the music off: the same lines at the same beats,
  mastered the same way. Every theme's page gets it. A render with no
  voice mixes none, and its pages have no voice button.
- **Mono AAC at 48 kbps** in MP4, encoded once by ffmpeg: clear speech at
  about 0.36 MB a minute, and a format every browser plays. It goes in the
  page as a data URL, so the page still names no other file.
- **A limit, `EXPLAINER_LIMITS.voiceBytes`** (4 MiB of audio, about 11
  minutes; the page carries a third more, as base64). Past it the page is
  written without the voice, as one that is too big to attach is worse
  than one that is silent. The schema holds the limit too. The example's
  voice is 0.24 MB.
- **Off until turned on.** Browsers do not play sound a page starts on its
  own, and most readers skim. The voice button, beside the transcript's,
  turns it on.
- **It says what plays, and stops with it** (`voiceSpan`, pure): a step
  from where the one before rests, or the rest of the video on Play.
  Back says nothing. With reduced motion, a step shown drawn is still
  said, wherever it is chosen. The page's clock leads; once the voice has
  played half a second, it is put back when it drifts more than 0.2 s, so
  a voice that starts late keeps its first words.

## Alternatives

- **The soundtrack as it is, music and all:** no second mix, but the music
  would cut off at every stop.
- **A clip a step:** each step's lines alone, but more files in the page
  and gaps between them; one track seeks to any step.
- **Opus:** smaller at the same clarity, but older Safari does not play it
  in every container.
- **Making the voice in the browser:** no voice model to ship in a page.
