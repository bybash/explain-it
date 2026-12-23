# 090: Spread first

## Context

explAIn-it makes accurate explainers of how a system works, on the user's
machine. People find it today through the README, npm and Docker. What it
already has that could spread by itself: the interactive page, which
plays embedded in a Notion page; the agent in the user's chat
(`show_explainer`); and a project format other tools could read. What
holds people back: they have to describe a flow in a chat or draw it in
Mermaid before anything moves, and an explainer lives in a file, not in
the docs they write.

## Decision

- **A plain-text format, `explain`** (Milestone 11): one block that is both
  the diagram and the script, a step per line, easy to write by hand or
  with any chatbot; and Excalidraw files as another way in, beside
  Mermaid. Mermaid draws the diagram; explain-it tells the story.
- **The player, to embed and to present** (Milestone 12): the interactive
  page's player as a package any page can load, presenter mode for
  meetings, and a "make your own from this" button that opens an
  explainer in the app.
- **A "made with explAIn-it" mark**, on by default in the player, the page
  and the video's end card, free to turn off. (Decision 112: the pictures
  for GitHub are always signed.)
- **The core as packages** (12.5): the schemas, the format, layout and the
  engine published with a stated public API, so other apps can build on
  them.
- **A sketchy isometric theme** (Milestone 13), free, before any flat 2D
  look, which would change a non-goal.
- **Docs plugins** (Milestone 14) and the agent plugin in the marketplaces
  (7.8, 7.8b), so explainers live where people already write.

## Alternatives

- **More looks and screens first** (a flat 2D style, code screens, long
  videos from several projects): they make better videos, but do not help
  people find the tool or make their first explainer. Kept under Later.
- **Mermaid only, no format of our own**: Mermaid has no place for the
  script, so a diagram would still need a second step to become an
  explainer.
- **No mark**: cleaner, but it gives up the main way a viewer learns where
  an explainer came from.

## Consequences

- The packages' public API is a promise: other apps build on it, so
  changing it is a breaking change.
- The format's grammar is settled in 11.1, with its own decision record.
