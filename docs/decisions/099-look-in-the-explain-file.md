# 099: The look and sound in the `explain` file

## Context

Slice 15.1. An `explain` block held the graph and the story (decision 091),
but the look, the voice, the music and the cards stayed behind in
`config.json`, so a block someone else imported came out in their default
look. The `explain` file is to be the source of truth for a whole project,
and these lines are the first step.

## Decision

- **A line for each part, in words people use**: `palette: sunset, dark`,
  `view: wide`, `music: calm, take 3, -12 dB`. A line's words go in any
  order where they cannot be confused, and the words are the config's own
  values, so a new palette or font needs no change here.
- **A patch over the config, not a config.** A block says only what it
  cares about; the rest is the default look's (decision 079). The reader
  returns a merge patch in which `null` takes a part away, so `logo: none`
  can be told from a block that does not speak of a logo.
- **Whole things are replaced whole**: a logo, a card, a custom palette,
  and a voice's model. One person's dark logo beside another's light one,
  or their link under someone else's headline, is never what was meant.
- **The config's schema checks it**, and its errors are said at the line
  that wrote the part, as the graph's and the storyboard's are. The format
  repeats none of its limits.
- **Exporting writes every line**, also what the project does not have.
  A shorter block that leaves out the defaults would read well, but look
  different over another person's default look.
- **A scene's camera sits on the scene's line** (`[zoom 1.15, move 0
  -0.04]`), as it is about that scene and follows it when it moves.
- **Logo files are named and lie beside the block.** A missing one is a
  note, not an error: the project is worth having without its logo. It
  does not fall back to the reader's own logo, which would put their brand
  on someone else's explainer.
- **Older blocks read as they did.** Every look line was an error before,
  except one that declares a node (`Voice: service`), which still does.

## Alternatives

- **YAML front matter.** Known from Markdown, but a second grammar in one
  file, with errors that name keys; chatbots and people trip on its
  indentation and quoting (as in decision 091).
- **The config's own names** (`theme.palette: sunset`). Nothing to learn
  for those who know `config.json`, and nothing anyone else would write.
- **The logo inside the block**, as base64. One file to send, but not one
  to read or write by hand.

## Consequences

- 0.8.0 and older cannot read a block with these lines; they say which line
  they do not know, and nothing is lost.
- A new setting in `config.json` needs a line here, or an export drops it.
  The export reads its block again and names what came back different.
- The number 098 is taken by a slice still being built.
