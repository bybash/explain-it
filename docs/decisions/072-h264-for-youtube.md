# 072: H.264 as YouTube asks

## Context

Slice 8.6, the last of Milestone 8, from #134 by İsa Tanış. The videos were
x264's defaults at `-crf 18`: already High profile with B-frames (an
earlier render probes as `High`, with two B-frames) and closed GOPs, but
with x264's default keyframe interval of 250 frames (over 8 s at 30 fps).
YouTube's upload guidance asks for H.264 High profile, two consecutive
B-frames and a closed GOP of half the frame rate. A Short is scrubbed and
looped, and a long keyframe interval makes seeking slow in some players.
#134 made this change inside its first slice; its review asked for it on
its own, because it changes every landscape video too.

## Decision

- **`-profile:v high -bf 2 -g <fps/2> -flags +cgop`**, beside the existing
  `-preset medium -crf 18 -pix_fmt yuv420p`, for both formats. What
  changes is a keyframe every 15 frames at 30 fps; the profile, the
  B-frames and the closed GOP, which x264 already chose, are now asked for,
  so another x264 build or preset cannot choose otherwise.
- **The keyframes are forced every half second too**
  (`-force_key_frames expr:gte(t,n_forced*0.5)`). Debian's x264, which the
  Docker image links, placed a keyframe 16 frames after the last with
  `-g 15` and B-frames, where Homebrew's kept to 15. Forcing them keeps the
  interval whatever the x264 build.
- **The videos change; the stills do not.** Files are a little larger for
  the extra keyframes. The golden stills are captures of the render page,
  not frames of the encoded video, so they stay the same; CI's golden check
  compares them in the Docker image as for every change.
- **Tested with ffprobe**: the profile is High with two B-frames, and no
  run between keyframes is longer than half a second. A closed GOP is not
  told apart by ffprobe; x264 makes them by default, and the flag keeps it so.

## Alternatives

- **Vertical only**: two encoder settings to keep; YouTube asks the same of
  every upload.
- **A bitrate target** in place of `-crf 18`: YouTube re-encodes every
  upload; quality by CRF keeps the file what the frames need.
