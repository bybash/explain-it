# 139: An MCP server without the app

## Context

Decision 135 plays a `.explain` file with no app, but an agent reaches that only through a
shell. The MCP server is the app's: 740 MB, and running. An agent in a chat with no shell has
nothing, and one with a shell shows the story in another window.

## Decision

- **`openexplain mcp`** is an MCP server on the process's input and output, which the agent
  starts itself. It is in the launcher's one script.
- **Three tools, and only reading**: `explain_format`, `check_story`, `show_story`. They take a story's
  text, never a path: the server opens no file, writes none and fetches nothing. Its names are not
  the app's, so an agent can have both.
- **`show_story` is an MCP App** (decision 062): the page is the player's script and a few lines
  that greet the chat. The story comes from the tool's arguments, else the result's `_meta`, else a
  resource by the id in the result's text, as chats differ in what they pass on.
  The server keeps the last 20 for that, by an id made of the text, so an old chat never plays another story.
- **A video, a voice or the editor is the app's.** The server says what that takes and leaves the
  install to the user. It never starts it.
- **`server.json`** names the package for the MCP Registry, and the package names it back (`mcpName`).

## Alternatives

- **The app's tools, smaller**: they work on projects in a folder, with gates. Here there is one text.
- **A tool that takes a path**: agents have files open already, and a server that reads any path
  it is told is one more thing to trust.
- **Our server on the web**: the story would leave the machine.
- **A package of its own**: a second name to find, and the same script twice.
