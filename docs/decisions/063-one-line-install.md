# 063: One line to install, one click to connect

## Context

Slice 6.10. explAIn-it should be easy to find, install and use from the
coding agent a developer already has. Installing took several steps: clone
or `docker run` with three folders, keep the app running, then write each
agent's MCP config by hand. The agent then got paths inside the container
(`/app/projects/...`), which it cannot open from the user's machine.

A render needs Chrome and ffmpeg. With `npm`, the user installs both first;
the image carries them.

## Decision

- **Docker is the one way to install** for people who use explAIn-it. One
  line starts it in the background (`-d`), again after a restart
  (`--restart unless-stopped`), with the projects in `~/explain-it`, the
  cache and the settings in named volumes, and no key: the agent needs none.
  Its parts are the image's own (6.1); the line as a whole is not tried
  yet, as no published image has this slice. zsh, bash and PowerShell all
  expand `$HOME` in double quotes. `npm` stays for people who work on explAIn-it.
- **The Connect page** (`#/connect`, in the header) adds the server to an
  agent from the address the page is opened at:
  - Cursor: its install link (`cursor://anysphere.cursor-deeplink/mcp/install`,
    the config `{ "url": … }` as base64);
  - VS Code: its install link (`vscode:mcp/install?{json}`, `"type": "http"`);
  - Claude Code: `claude mcp add --transport http --scope user …`, to copy;
  - Claude Desktop: the config for the `mcp-remote` bridge, to copy, as it
    starts its servers itself.

  Both editors ask before they add a server. The empty project list and the
  server's start-up line point to the page.
- **`HOST_PROJECTS_DIR`**: the projects folder as the user's machine names
  it. A string in an MCP tool's result or error that is a path in the
  projects folder is given in it, so the paths of a render, a GIF or a page
  open outside the container. Text that only mentions such a path, and a
  folder beside it, stay as they are. The interactive page's data, which
  holds no paths, is left alone.

## Alternatives

- **An npm package with a stdio entry** (`npx -y explain-it mcp`). The
  usual way for an MCP server, but it needs a JavaScript build (Node does
  not strip types under `node_modules`), and the user still installs Chrome
  and ffmpeg. One way that works beats two that half work. It stays in
  **Later**.
- **An install script** (`curl … | sh`) that runs Docker and writes each
  agent's config. Writing other tools' config files is fragile, and piping
  a script to a shell asks for more trust than a `docker run`.
- **Plugins for Cursor and Claude Code** (7.8). They add a skill, which
  makes the agent use explAIn-it well; they build on this, and need the app
  running all the same.
- **A hosted service.** The smoothest, but it changes the SPEC's
  local-only rule and has costs; kept for later (ROADMAP, Later).
