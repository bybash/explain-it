# 137: Published as openexplain

## Context

The repository and the packages were under a person's account, `bybash`. A
format that others are asked to read, write and build on should not look
like one person's. The package's name goes into each new `.explain`
file and into other people's `AGENTS.md`, where we cannot change it later.
`explain-it` is taken on GitHub, and on npm both as a name (decision 074) and as a scope.

## Decision

- **`openexplain` is the home**, an organization on GitHub and on npm. The
  repository is `openexplain/explain-it`, and the image is under it.
- **The launcher is the plain package `openexplain`**, and its command has the same
  name: `npx -y openexplain play story.explain`. One word to learn. It replaces decision 074.
- **The rest is in the scope**: `@openexplain/app`, `@openexplain/player` and
  `@openexplain/ffmpeg-<platform>-<arch>`.
- **The product is still Explain It**, at explain-it.dev. The `.explain` file, the
  `explain-it` block, the plugin, the MCP server and the folders on a
  user's machine keep their names.
- **A clean switch, in 0.14.0.** The old packages stay as they are, and say
  they moved. The login service has a new name on macOS (`dev.explain-it`), so an
  old one is uninstalled first, with the old command.

## Alternatives

- **`explain-it-dev`**: reads as a development version, and is close to somebody else's scope.
- **`dotexplain`**: as good a fit; the owner preferred this one.
- **`@openexplain/cli`** for the launcher: longer to type, and what we use if npm refuses the plain name.
