# 116: The picture in the middle, one panel beside it

## Context

The Script gate was every beat's form in one column: 5,600 pixels tall for
the OAuth example, with no picture of what was being written. The chat, the
form and a switch between three layouts (decision 037) shared the page, and
the diagram and its code took turns in the same box. Going to another page
dropped edits not saved without a word.

## Decision

- **What the gate makes is in the middle**, as large as the window leaves:
  the diagram, or the video.
- **One panel beside it, with two tabs: Chat and Edit.** This replaces the
  Chat, Split and Panel switch of decision 037. Both tabs stay in the page,
  so nothing typed is lost. A button widens the panel for long replies.
- **One beat at a time.** A strip under the video has the story, the scenes
  and the beats; the one picked opens in Edit, and the video goes to it. The
  address names the beat, so a link from the chat or the checks opens the
  same place, and a reload stays there.
- **The video shows the saved script**, and says so while there are changes.
  A script being written is often not valid, and then cannot be drawn.
- **Leaving asks, when edits would be lost**: by a link, the back button or a
  typed address in the app, and by the browser when the tab is closed.
  Another beat of the same script is not leaving.
- **The page fits the window**, and its parts scroll. On a narrow screen the
  panel goes under the picture and the page scrolls.

Style, Preview and Render follow in 3.28 (decision 120).

## Alternatives

- **The editing under the video, and the chat always beside it.** The form
  has half the height, so the video leaves the screen while it is edited.
- **Saving by itself.** No question to ask, but a half-written script is not
  valid, and each save may mark or clear stale beats.
- **The video drawn from the draft as it is typed**, as at the Style gate.
  Smoother, but the picture would vanish or lag whenever the draft is not
  valid.
