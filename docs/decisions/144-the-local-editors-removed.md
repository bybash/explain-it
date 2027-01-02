# 144: The local editors, removed

## Context

The app had a Mermaid editor for the graph (decision 022) and a form for each beat (decision 032). Since decision 138 a `.explain` file
opens in the online editor, which edits the same story on its picture. Two editors meant each new feature built twice, and the local
one was behind already: it could not show an action's `together` mark. The owner decided on 31 December 2026 to keep one.

## Decision

- **The local app edits no graph and no script.** It keeps what needs the machine: voice, music, the look, preview, checks and video.
- **The Graph and Script gates show**: the diagram, and the script as a video over its beats. Beats outdated by the graph are still marked.
- **The Edit tab says how to change them**: in the chat or from an agent; in `project.explain`, in any text editor; or in the
  online editor, by a link that carries a copy. **Bring back a .explain file** puts the edited one in its place.
- **A file brought is read before it replaces anything.** One with a mistake is its errors, by line. It may replace a file that does not read.
- **It gives a new project its first graph and script too**, in place of the starter diagram and the starter script.
- **The brief, the style form and the colours stay.** The file says the look too, so one brought back replaces it; the brief is not in it.
- **Mermaid is drawn, not read.** A Mermaid diagram starts a story in the online editor, or an agent reads it.
- **A logo's picture does not travel in text.** One the project lacks is left out, and the app says so.
- **No aliases.** The routes the editors used (`graph`, `graph/read`, `storyboard`, `narration`) are gone; MCP's tools are as they were.

## Alternatives

- **The online editor inside the app**: its code is not in this repository, and the app works with no network.
- **A plain text box for the file**: a third editor, worse than the one people have. VS Code plays the file beside its text (decision 143).
- **The online editor writes back by itself**: a public page that can write to a local app needs a pairing of its own. A file is enough for now.
