# 122. The code behind a box, and whether it exists yet

Partly superseded by [131](131-a-status-on-the-picture.md): the picture shows
a node's status too; and by [132](132-code-and-a-status-on-an-arrow.md): an
arrow can have both fields.

## Context

Agents over MCP explain code they have just read, and changes and proposals.
A box's details (decisions 095, 118, 119) say what it does, but not which
class or function it is, nor whether it is there yet. In a trial, an agent
put file paths in 8 of its 13 notes, as they had no other place to say where
a box is in the code.

## Decision

- **Two fields in `notes.json`, by node id.** `code` holds one to three
  functions, a signature each, and a class where there is one. `status` is
  `new`, `changed`, `removed` or `proposed`. They are notes, not the graph:
  the graph's schema is part of the LLM prompts, and nothing draws them.
- **No file names.** A reader knows a function by its name; a path is long,
  and goes stale. The guide keeps them out of notes as well.
- **A signature is trimmed to one line**, its name first, and a click or its
  button shows it whole. Half of this repository's own are over 60
  characters, and the details have to fit beside a box.
- **"Suggested code"** heads the functions of a proposed node, and the status
  is a word with an outline, never a colour alone.
- **The limits are for reading**: a class of 80 characters and a signature of
  300. The agent is asked for one function, since three make the details
  too tall for a small stage.
- **In an `explain` block, `code:` and `status:`** go under a node, in lower
  case. A colon with a space after it ends the class's name, so
  `code std::vector: push(value: T)` reads as meant. Editing a project's own
  text would drop them if it had no lines for them.

## Alternatives

- **The code in the note's own words.** That is what agents did: it takes the
  note's room and cannot be trimmed.
- **Two lines before trimming.** Easier to read, but more details would leave
  the box and open under the player.
- **Marking the status on the picture.** Useful for a change, and a drawing
  question of its own; left for later.

## Consequences

- A version before this one refuses a project or a block with these fields.
- An indented lower-case line such as `code: document`, `code review: service`
  or `status: service` under another part is now read as its code or status.
  With a capital, or not indented, it is a node as before.
- Nothing checks that a signature is real.
