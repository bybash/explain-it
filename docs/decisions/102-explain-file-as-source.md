# 102: The project's explain file is its source

## Context

Slice 15.3. The `explain` format holds a graph, its story and, since 15.1,
its look and sound (decisions 091, 099, 101). A project still kept them in
five JSON files that the app, MCP, the checks and the renderer read and
write. Milestones 15 to 19 make the file the source of truth: one text a
person can read, edit, commit and share.

## Decision

- **`project.explain` in the project folder is the source; the JSON files
  are made from it and kept.** Every reader stays as it is. Only the lock
  that every change takes knows the file: it reads the file in before a
  change and writes it after, so the app, MCP and the layout fix needed no
  change of their own.
- **A hash says which side changed.** `.explain-hash` beside the file keeps
  its SHA-256 from when both last said the same; not `project.json`, which
  the app, agents and the in-app assistant read (a field there changed the
  assistant's prompts). A file with another hash was
  edited (by hand, or by an agent's file tools) and is read in; else the
  JSON files changed and the file is written from them.
- **A file read in is saved part by part, as a panel saves it**, so stale
  beats, layout and the gate behave as for any other edit.
- **Writing keeps what was typed where it can**: the look through
  `changeLook` (15.3a); the graph and the story written again under the
  header as typed when they change. Keeping comments through those is left
  for later.
- **A file that does not read refuses other changes** until it does: a
  change saved meanwhile would be lost when the file is read in. Opening
  still works and names its errors. The chat and context files are not
  part of the file, so they are not refused.
- **Old projects are moved over on first open**, even where the text says
  a part differently (decided 2026-12-20), with the differences named in
  comments at the top of the file. A text that would not read at all is
  not written, and the project stays on its JSON files.
- **A look line taken out means explAIn-it's default**, not the user's
  default look, which can change later. A new file writes every look line.
- **When**: on the next open or change (decided 2026-12-20); the server
  does not watch the file.

## Alternatives

- **Read the file everywhere and drop the JSON files**: every reader would
  change, the renderer and the interactive page included, for the same
  result.
- **Write the file from every save function**: a dozen call sites to keep
  in step, and a missed one leaves the file behind.
- **Watch the file** and push changes to the open app: more parts and
  flakier tests; reload is enough for now.
- **Compare by time** instead of a hash: copies, checkouts and clocks
  change times without changing the text.
