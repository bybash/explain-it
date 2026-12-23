---
name: explain-it
description: Make a short isometric explainer, an interactive page or a video, of how something in the user's code works, or of a code change, with explAIn-it, and show its interactive page. Use when the user asks to explain a flow, a feature, a request path or a pull request as a video, a GIF, a diagram or a storyboard, or to show or share an explainer.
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

Ask little and make it quickly. The user sees the result and asks for changes
there, so never stop to show the graph or the script, unless the guide says
this user wants to review them.

1. **Settle what to make, once.** The guide's first step says what the user's
   defaults already answer, and which of three questions are left: a page or
   a video, the sound, and the voice. Skip what the request answers. Ask the
   rest together, with your question tool if you have one. With defaults set,
   ask nothing: say "Using your defaults" and start.
2. Read the code the flow runs through. Choose the audience, the takeaway and
   the shape of the story yourself.
3. `create_project` (or `update_graph` on an existing project; find it with
   `list_projects` and `get_project`), `set_brief`, then `set_storyboard`.
4. `render` with `make`, `sound` and `voice` as the user said them. If it
   returns `questions`, ask those and call it again. Follow it with
   `render_status`; `cancel_render` stops it. Before a video, run `check` and
   fix what it lists yourself.
5. Give the user the `open` link and the preview link, in a line or two.
6. After their first explainer the result says to offer keeping the choices:
   ask once, and `set_defaults` keeps them. Call it again whenever they want
   to change them ("always make a video", "use a British man", "show me the
   script first", "forget my defaults").

Change the look only when asked: `set_style` takes it in words, and
`show_look_picker` shows a picker, only where the chat draws MCP Apps and
only when they ask to choose by eye.

A page alone is one file, `explainer.html`, and takes little more than
its voice. A video
render writes, in each theme's folder: the video with and without
captions, the captions, a GIF of one scene, a TL;DR card, a storyboard
strip (the video in a few captioned stills, one image), the diagram, and
`explainer.html`, the interactive page. Beside the themes, `github/` holds
one scene as animated pictures that play in a README, and `scene.md`, the
Markdown to paste; the four pictures go in the README's folder. When the
user says where `explainer.html` will be on the web, `set_style` with
`explainerUrl` before the render makes a click on the picture open it.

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
the summary and the paths of the GIF, the card, the strip and the interactive
page to attach.
