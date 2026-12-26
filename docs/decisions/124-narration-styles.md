# 124. Narration styles

## Context

One way of telling does not suit every listener: users asked for narration
that is simple, technical, detailed, or told as a story.

## Decision

- **One choice sets the voice and the length**: `narration` in `brief.json`.
  Technical is direct and short (30 to 60 s), Simple uses everyday words (45
  to 90 s), Detailed gives every step its reason (75 to 150 s), and Story
  carries a complex flow with one analogy (90 to 180 s).
- **Left out is Auto**: told as suits the viewers. An agent over MCP does not
  ask; it sets a style only when the user's words call for one.
- **A drafting call reads only the chosen style's rules**, beside the brief,
  so the long system prompt stays the same for every style.
- **An edit reads them too**, so a changed line keeps the voice.

## Alternatives

- **A length setting of its own**: two choices that can contradict each
  other, such as a succinct script of three minutes.
- **Free text only**, in the brief's notes: it works, but nobody finds it,
  and the length check cannot read it.
