# 082: A smaller video

## Context

Slice 7.9, from the first run of 0.5.0 (ROADMAP, Feedback 2026-12-07). A
2-minute video at 1080p was 44 MB ("woow it is big for the video"), about
2.8 Mbit/s for drawings that mostly stand still. Decision 072 encoded every
video as YouTube recommends for uploads: CRF 18, with a closed GOP of half
the frame rate, a keyframe every half second.

Measured on that video, re-encoded:

| CRF | Keyframe every | Size |
|---|---|---|
| 18 | 0.5 s (as rendered) | 44 MB |
| 18 | 2 s | 21 MB |
| 23 | 2 s | 16 MB |
| 23 | 10 s | 10 MB |

Then on the OAuth example, rendered from its frames at 1080p (73 s): 18 MB
before, 8.0 MB after, at Level 4.0 both. The frames of the two compared at 5, 20, 40 and 60 s
have an SSIM of 0.999 to 0.9999, and they look the same
(`docs/screenshots/7.9-crf18-vs-crf23.png`).

## Decision

- **One encoding for every video:** CRF 23, `-tune animation` (for flat
  colour and sharp edges), and a keyframe every 2 s. It keeps decision
  072's High profile, two B-frames and closed GOPs. The tune's six
  reference frames would lift 1080p to Level 5.0, past what some older
  phones and TVs decode; four (`-refs 4`) keep it at Level 4.0, as before,
  at the same size.
- **About 2.2 to 2.8 times smaller**, not more: what is left is mostly the
  first frame of each keyframe interval and the sound (AAC at 192 kbps).
- **Not a second, larger file for YouTube.** YouTube encodes every upload
  again. Its half-second keyframes and high bit rates are what it would
  like to receive, not what it needs, and on these drawings a lower rate
  loses nothing it can show.

## Alternatives

- **A second file per render, one for sharing and one for uploading.** It
  is another encode of every theme in every render, and another file
  beside the video, the clean video, the GIF and the rest.
- **A quality setting** (`output.quality`). It is one more choice for every
  user to make, and it changes the guide the in-app assistant reads, and so
  its recorded LLM fixtures, for a difference no one sees.
- **Keyframes every 10 s**, a further third off. Seeking in a player waits
  for the keyframe before it, and 2 s keeps that quick.
