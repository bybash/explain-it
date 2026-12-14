# 091: The `explain` format

## Context

Slice 11.1, from decision 090. explAIn-it needs one block of plain text
that is both the diagram and the script: easy to write by hand, easy for
any chatbot to write when asked, and what the player, the docs plugins and
the app read. Mermaid says the graph but not the story; the JSON files say
both but are not for writing by hand.

## Decision

- **Line based, one statement a line**, so an error names a line and a
  column, and a chatbot's slip breaks one line, not the block.
- **Steps are captions.** `- Caption` starts a beat, because the schema
  needs a caption for every beat; the spoken line goes under it in
  quotes, as in a screenplay.
- **Actions are written, not guessed.** `show`, an arrow, `highlight`,
  `callout`, `badge` and `dim all but` keep their order. An earlier sketch
  made a node appear the first time a step named it, but the examples show
  nodes that are on screen from a scene's start (scene 2 of `ci-pipeline`),
  so the guess would have changed them.
- **Arrows do double duty.** In a step, `A -> B` flows along the edge
  between A and B and adds the edge (and the nodes) when there is none, so
  a short block needs no declarations at all. Outside a step it only adds
  the edge.
- **Names, not ids.** Things are named by their labels; ids are made from
  them the way a person would, and an `[id …]` option is there for the
  rest. Ids the text gives are reserved before any are made, so a made id
  never takes one.
- **Options in one trailing `[key value, …]`** on any line, for what the
  words do not say: id, icon, zone, colour, a badge's tone.
- **The schemas decide the limits.** The format checks only its own
  grammar; the graph and the storyboard go through `parseGraph` and
  `parseStoryboard`, and their errors are said at the line that wrote the
  part.
- **It is written back** from any graph and storyboard, with ids and lists
  only where reading would not arrive at them, so it round-trips. What a
  project holds that the format cannot say (a label with `[`, `|` or `,`
  where they mean something) is slice 11.2's to report.

## Alternatives

- **YAML or JSON5.** Readable, but indentation and quoting trip chatbots
  and people alike, and errors name keys, not lines people wrote.
- **Mermaid with comments for the script.** Mermaid parses only on the
  server today (decision 011), and its comments carry no structure.
- **A step per arrow, as first sketched.** Shorter, but a beat without a
  flow (a callout, a badge, a dim) has no line of its own, and a caption
  would have to be guessed.

## Consequences

- The examples are written in the format (`src/explain/fixtures/`), and a
  test reads them to their exact JSON files.
- A property test writes random projects, reads them back and writes them
  again: the same project and the same text.
