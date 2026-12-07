# 076: One plugin for Cursor and Claude Code

Amended by 7.8b: Cursor reads `.cursor-plugin/plugin.json`, not the open
format's `plugin.json` (as github.com/cursor/plugins shows), so the plugin
has Cursor's manifest too, pointing at `.mcp.json`: Cursor's own plugins
give a remote server as `"type": "http"`, and its default, a `mcp.json` at
the plugin's root, is the open format's `streamable-http`.

## Context

Slice 7.8. Connecting explAIn-it meant a line of MCP config per IDE, and
the agent learned how to use it only from the tools' descriptions and the
guide. The ROADMAP asks for one package in the open Agent Plugins format,
carrying the MCP server's config and a skill: when to make a video, when
to show the page and, in Claude Code, publishing the page as a claude.ai
artifact.

## Decision

- **One folder, `plugin/`, two manifests side by side:**
  - the open Agent Plugins 1.0 format (`plugin.json` and `mcp.json`, with
    `type: "streamable-http"`), which Cursor reads;
  - Claude Code's own (`.claude-plugin/plugin.json` and `.mcp.json`, with
    `type: "http"`, the same as the repository's `.mcp.json`).

  Claude Code doesn't read the Agent Plugins manifest, so both are needed.
  They share the name `explain-it`, the skill and the app's version. A test
  keeps them in step with the server's name, its default address and
  `package.json`.
- **One skill, `explain-it`**, that names only tools and prompts the server
  has (a test checks it). It says when to make a video and when not to, to
  ask before `approve_gate`, when to call `show_explainer`, and to publish
  `explainer.html` as an artifact in Claude Code only when the user asks.
  The page fits an artifact because it is one file that fetches nothing.
- **The repository is the marketplace**, for Claude Code
  (`.claude-plugin/marketplace.json`) and for Cursor
  (`.cursor-plugin/marketplace.json`), each listing `plugin/`.
- **The plugin starts nothing.** It points at `http://127.0.0.1:3000/mcp`.
  When the tools are missing, the skill tells the user how to start the app.
  A stdio shim that starts it stays on the ROADMAP's Later list.
- **Its version is the app's**, so Claude Code offers the update with each
  release. A release bumps it with the app's (a test fails when they
  differ).

## Alternatives

- **Only Claude Code's format:** Cursor reads it too, but the open format
  is what the ROADMAP asks for, and other clients read it.
- **A separate repository for the plugin:** its tests could not read the
  server's tool names, and its version would drift.
- **A stdio server in the plugin that starts the app:** that's the Later
  item. It needs the app installed, and a second way to run it.
