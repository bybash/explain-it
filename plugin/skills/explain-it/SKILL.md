---
name: explain-it
description: Make a short isometric explainer video of how something in the user's code works, or of a code change, with explAIn-it, and show its interactive page. Use when the user asks to explain a flow, a feature, a request path or a pull request as a video, a GIF, a diagram or a storyboard, or to show or share an explainer.
---

# explAIn-it

explAIn-it turns a flow into a short isometric video with captions, voice
and music, and an interactive page readers step through. It runs on the
user's machine; this plugin connects you to its MCP server at
`http://127.0.0.1:3975/mcp` (in Claude Code, on the port in
`EXPLAIN_IT_PORT` when the user set one).

## Before you start

- **The app must be running.** If the explain-it tools are missing or the
  server can't be reached, tell the user to start it, and stop:
  - `npx -y @bybash/explain-it` (macOS and Linux, needs only Node), or
  - the Docker line in the README (<https://github.com/bybash/explain-it>).
- **Read the guide first.** Call `get_guide` once per session. It holds the
  limits and the storytelling rules that every draft must meet.

## When to make a video

- The user asks how something works ("explain how sign-in works", "make a
  video of the checkout flow"): go on as below. The server's `explain_flow`
  prompt says the same, for a user who starts from it.
- The user asks to explain a change (a pull request, a diff, a branch): the
  server's `explain_change` prompt has the steps, and only the user can
  start a prompt. Ask them to start it (in Claude Code, type
  `/mcp__explain-it__explain_change`), or, if they'd rather not, make the
  video in three parts: before, after, and what to review. Then call the
  `explain_change` tool for a summary to post with it.
- Don't offer a video for a one-line answer. A flow worth a video has
  three or more parts talking to each other.

## How it goes

1. Read the code the flow runs through, then draft the graph with
   `create_project` (or `update_graph` on an existing project; find it
   with `list_projects` and `get_project`).
2. **Show the graph as Mermaid and the preview link, and ask.** Record the
   user's yes with `approve_gate` only after they say it. Asking for a video
   is not a yes. The server renders nothing until the graph and the script
   are approved.
3. Agree the story (`set_brief`), then write the script with
   `set_storyboard`. Show it with its timing, and ask again. Where the chat
   draws MCP Apps, `show_explainer` lets the user step through the script
   before they approve it.
4. **Ask about the look,** once, in the first of these ways that works.
   Once the script is approved, where your client shows forms, `approve_gate` asks the user in one form itself (the
   look, and whether to keep it for new projects), and says
   `look: "chosen"` when they filled it in: go on. Otherwise, where the
   chat draws MCP Apps (Cursor, VS Code, Claude Desktop), call
   `show_look_picker`: the user picks in the chat, and it saves the look
   and tells you. Otherwise its result
   lists what is still open (the format, palette, font, logo, voice,
   music, title card and end card), each with its choices. Ask them with
   your question tool if you have one (in Claude Code, multiple choice with
   the suggestion first), otherwise as one numbered list. Never answer for
   the user. Save their answers with `set_style` and `lookChosen: true`;
   the render waits until then. Ask whether to keep this look for new
   projects; if they say yes, add `saveAsDefault: true`, and later projects
   ask only what that look leaves open.
5. `check`, then `render`, then follow it with `render_status` until the
   files are written. `cancel_render` stops it.

A render writes, in each theme's folder: the video with and without
captions, the captions, a GIF of one scene, a TL;DR card, a storyboard
strip (the video in a few captioned stills, one image), the diagram, and
`explainer.html`, the interactive page. Beside the themes, `github/` holds
one scene as animated pictures that play in a README, and `scene.md`, the
Markdown to paste; the four pictures go in the README's folder.

## Showing the interactive page

- **Where the chat draws MCP Apps** (Cursor, VS Code, Claude Desktop):
  call `show_explainer`. Before a render it steps through the script, with
  its voice once the preview has made every line (silent until then); after
  one, it shows the newest render's page.
- **In Claude Code**, the terminal draws no MCP Apps. Give the user the path
  of the render's `explainer.html`, which opens in any browser, offline.
- **Publishing the page from Claude Code.** When the user asks to share the
  page or see it in a browser tab, publish that `explainer.html` as a
  claude.ai artifact with your Artifact tool. The page is one self-contained
  file: its player, its font and its voice are inside, and it fetches
  nothing. An artifact starts private; give the user the link and let them
  choose whom to share it with. Publish only when they ask.

## Posting

Never post a video, a summary or a link anywhere (a pull request, a chat, a
ticket) unless the user asks. For a pull request, `explain_change` returns
the summary and the paths of the GIF, the card and the strip to attach.
