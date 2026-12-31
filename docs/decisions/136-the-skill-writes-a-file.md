# 136: The skill writes a file

## Context

The plugin's skill told an agent to stop when the app was not running, so
the first request ended in an install of about 740 MB. The commands of
decision 135 need no app. Once a file is written, whoever finds it next
has to know what it is.

## Decision

- **Write, check, play is the skill's way.** It carries the short guide of
  decision 134 word for word (a test holds it), so an agent needs no other page.
  It asks nothing before the first version.
- **The app is for a voice, a video or a pull request's pack.** The skill says
  what it costs and leaves starting it to the user.
- **A new file starts with a comment**: how to play it, and where the
  format is taught. Our writer puts it in a project's new file and in an export, and the skill has an
  agent start with it. The links that carry a story do not have it added, to stay short.
- **Deleting it is the way to turn it off.** The file keeps its header as typed, and an
  export follows the project's file.
- **`explain-it init` offers one line for `AGENTS.md`.** It shows the line and adds
  it only after a yes. With nobody to answer, it changes nothing.

## Alternatives

- **A setting for the comment**: one more thing to find, for a line anyone can delete.
- **Writing to `AGENTS.md` when a file is first played**: it is the user's file, and nobody asked.
