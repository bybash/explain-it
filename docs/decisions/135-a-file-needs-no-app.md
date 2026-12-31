# 135: A file needs no app

## Context

To play one `.explain` file, a person or an agent had to install the whole
app, about 740 MB, most of it the voice engine, and start it. The player is
one script and the format is read in the core, so neither needs the app.

## Decision

- **`check`, `play` and `link` run in the launcher**, `@bybash/explain-it`,
  under the one command people know. The rest still installs the app on first use.
- **One bundled script, no dependencies.** `src/light/` may import only the
  core (dependency-cruiser checks it). Vite makes it one script for Node,
  put where the launcher imports it. The package grows from 37 KB to 1.4 MB, and npx still
  installs it at once.
- **Node 20.12 for these, 24 for the app.** The launcher says so itself when
  the app is asked for on an older one.
- **`play` writes a page**, rather than keeping a server running: it can be
  kept, sent and opened offline. The story goes in as a string, so nothing in
  it is read as HTML. `--watch` does serve, on this machine alone, and answers
  only its own address, so another site cannot read the file through it.
- **`link` holds the file after the `#`**, which a browser does not send. It
  prints the link alone on the output, for a script or an agent to take.
- **`--help` installs nothing.**

## Alternatives

- **A package of its own** (`@bybash/explain-it-lite`): a second name to learn, and agents
  would still find the first one.
- **Dependencies on the parser and the layout engine**: npx would fetch more packages, and an
  install script could run.
- **A page beside the story by default**: a 2.4 MB file someone commits by mistake.
