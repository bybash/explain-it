---
name: explain-it
description: Explain how something in the user's code works, or what a code change does, as an animated walkthrough they can play, pause and step through. Write one small .explain text file, check it and play it, with nothing big to install. Use when the user asks to explain, visualise, diagram, animate or walk through a flow, a feature, a request path or a pull request, asks for a video, a GIF or a storyboard of one, or has a .explain file to play, change or share.
---

# explain-it

Write a `.explain` file, check it, play it. It needs Node 20.12 or newer and
no running app.

## The three steps

1. **Read the code the flow runs through.** Follow the calls in the source; never
   guess an arrow. Then write `<name>.explain` where the user keeps docs, or in
   the current folder.
2. **Check it**, and fix what it names by line, until it says `ok`:

   ```sh
   npx -y openexplain check <name>.explain
   ```

3. **Play it** for the user. It writes one page that works offline, opens it in the
   browser and prints its path, in a cache folder unless you add `--out <page.html>`:

   ```sh
   npx -y openexplain play <name>.explain
   ```

   In a chat that draws MCP Apps (Cursor, VS Code, Claude Desktop), call `show_story` with
   the file's text instead, and the story plays right there. Claude Code in a terminal draws none.

   Add `--no-open` where there is no screen. While the user asks for changes,
   run it in the background with `--watch`: each save shows at once.

Then tell the user in a line or two what the story shows, where the file is, and any
arrow you are not sure of. Ask nothing before the first version: choose the
story yourself and let them ask for changes.

## Start every file with these two lines

They tell the next person, or agent, what the file is. Leave them out if the user asks.

```text
// Play this file: npx -y openexplain play <this file>
// The format: https://github.com/openexplain/explain-it/blob/main/docs/format.md
```

## How to write it

Use one statement per line. Tell one story from the first action to its outcome. Keep to the facts you were given and leave out guesses.

Name the whole on the first line: title: Checkout. Then declare each part once as Name: kind. Kinds: actor, service, database, queue, document, decision, external.
Use short, distinct names made of words and spaces. Spell them the same way throughout.
Save square brackets and the vertical bar for syntax. Keep them out of names, captions and labels.
Avoid starting a name with show, highlight, callout, badge or dim all but, even with capital letters. These start actions. Use Card Reader instead of Badge Reader so its arrow sends a flow.
Start each scene with # Heading. Write 1 to 3 scenes, each with 3 to 10 steps and at most 12 of the parts.
Start each step with - Caption. Under it, indent a spoken sentence in double quotes, then the actions, one per line:
  show A, B        bring parts into view, again in each scene they are in
  A -> B: label    send something from A to B
  highlight A      draw attention to A
  badge A: text    mark a result on A
Replace A and B with the declared names. Leave out the explanations on the right.
Character limits: part names and arrow labels 24, headings and captions 60, spoken lines 300, badges 16.

Example:
```explain-it
title: Checkout

Shopper: actor
Web app: service
Payments: external

# Paying
- The shopper places an order.
  "What happens when you press Pay?"
  show Shopper, Web app
  Shopper -> Web app: Order
- The app requests payment.
  "The shop sends the amount to its payment provider."
  show Payments
  Web app -> Payments: Charge
- The shop confirms the order.
  "Once the payment clears, the shop confirms your order."
  Payments -> Web app: Paid
  badge Web app: Confirmed
```

The first step is a hook: ask the question the story answers. Say one thing a
step, in plain words, and name the part it is about. End on the outcome. To explain a
change, show the path before, then after, and what to look at in review.

The whole format, with looks, notes on parts and code:
<https://github.com/openexplain/explain-it/blob/main/docs/format.md>

## Sharing

- `npx -y openexplain link <name>.explain` prints a link that plays the file.
  The link holds the whole file, so anyone who has it can read it. Make one only
  when the user asks to share.
- `npx -y openexplain edit <name>.explain` opens a copy in the online editor, when the
  user wants to change it by eye. Nothing is uploaded, and the file changes only once they
  save the copy and put it in its place. Until then, don't change the file yourself.
- In a page or a site's Markdown, the format's page shows the script and the
  `explain-it` block.
- Never post a file, a link or a summary anywhere (a pull request, a chat, a
  ticket) unless the user asks.

## When the user wants a voice, a video or a pull request's pack

Only these need the app: a spoken voice, music, an MP4 or a GIF, or the
summary and pictures to post on a pull request. It runs on the user's machine, and this plugin
connects you to its MCP server, `explain-it`, at `http://127.0.0.1:3975/mcp` (in Claude Code,
on the port in `EXPLAIN_IT_PORT` when the user set one).

- **If its tools are missing** (`check_story` and `show_story` are not its own; they need no app), say the app takes about 740 MB and Node 24, and
  let the user start it: `npx -y openexplain`. Never install it
  unasked, and offer the `.explain` file meanwhile.
- **Read the guide first**: call `get_guide` once per session. It holds the
  steps, the limits and what to ask.
- **From a file you already wrote**: `import_explain` makes a project of it.
  Otherwise `create_project`, `set_brief`, then `set_storyboard`.
- **Make it**: run `check` and fix what it lists, then `render` with `make`, `sound` and
  `voice` as the user said them, and follow it with `render_status`. Give the
  user the `open` link and the preview link.
- **For a pull request**, `explain_change` returns a summary and the paths of
  the GIF, the card and the pages to attach.
- **To show the page**: `show_explainer` where the chat draws MCP Apps (Cursor,
  VS Code, Claude Desktop). In Claude Code give the path of the render's
  `explainer.html`, one file that opens offline; when the user asks to share it, publish it as a claude.ai
  artifact with your Artifact tool.
