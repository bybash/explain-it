# 062: The interactive page in the chat (MCP Apps)

## Context

Slice 7.6c. The interactive page (decisions 060 and 061) is a file: the
user opens it, or puts it on a host. The places people ask an agent to
explain something are chats, in Claude, Claude Desktop, VS Code and
Cursor. Those hosts now draw MCP Apps (the `io.modelcontextprotocol/ui`
extension, SEP-1865, January 2026): a tool names a `ui://` HTML resource,
and the host draws it in a sandboxed frame beside the tool's result. The
page is already one self-contained file that runs sandboxed, so it fits.

Hosts differ in practice. Cursor (3.33) draws the page but drops the
tool result's `_meta` before passing it on, and keeps app-only tools from
the page as well as from the agent ("Tool not found"). The default policy
of a host allows no font source, so the page's fonts, data URLs, did not
load.

## Decision

- **One tool, `show_explainer`** (slug, optional theme), whose description
  names the page as `_meta.ui.resourceUri`. It shows the newest render's
  page in that theme, voice and all; before a render, the project as it
  stands, timed by its cached voice and carrying it when every line is
  cached (the preview makes them), else silent and timed by estimate.
  The voices made this way are kept in memory, the last four
  (`PageVoices`, in `src/render/`, where the mixing is); only a missing
  ffmpeg makes it silent, any other failure is reported.
- **The render's page in that theme**: the newest render that has one that
  reads; a newer render without the theme, or a page cut short, is passed
  over. The theme left out is the project's, light when it has both
  (`pageTheme`).
- **The page as the resource, with no project in it**
  (`ui://explain-it/explainer.html`, `text/html;profile=mcp-app`): the
  same build as `explainer.html`, its data slot empty. An empty slot in a
  frame means a host: the page greets it (`ui/initialize`), takes its
  project from the tool's result, reports its size, and answers the host's
  pings and teardown.
- **The agent sees a few lines, the page gets the data.** The result's text
  is the slug, the theme, the title, what is shown, the file and a preview
  link; the project (70 KB to 1.5 MB with a voice) goes in the result's
  `_meta`, which the spec keeps from the model.
- **Where `_meta` is dropped, the page asks**, each way in turn until one
  answers: `explainer_data` (an app-only tool, the spec's way), then
  `show_explainer` itself (whose direct reply keeps `_meta`), then the
  resource `explain-it://explainer/{slug}{?theme}`. It names the project
  by the tool's arguments, or by the slug and theme in the result's text,
  as Cursor may not pass the arguments either. Each request has 30
  seconds; when none answers, the page says why, by each way. In Cursor
  the resource answers.
- **Fonts from bytes.** A data URL font is decoded and given to `FontFace`
  as bytes, which no content policy governs. The render's fonts, served by
  URL, are unchanged.
- **A smaller bar in a chat**: smaller buttons and type among the
  messages; the file on its own keeps its sizes.
- **No other origin, no state on the server.** The page declares no CSP
  domains and fetches nothing; `/mcp` stays stateless (decision 011).

## Alternatives

- **The project in `structuredContent`.** The spec keeps it from the model
  too, but several hosts give it to the model, and 1.5 MB in an agent's
  context is worse than a silent page. Kept out.
- **The project in the result's text.** Every host passes text, but the
  agent would read all of it. Kept out.
- **A link to the page, served by the app.** Hosts open links outside the
  chat, and the chat is the point.
- **The official `@modelcontextprotocol/ext-apps` package** for the page's
  side. The protocol the page needs is a few messages; a dependency for it
  is not worth its weight (AGENTS.md, Dependencies).
- **Embedding by URL in Notion and Confluence** needs the page on a public
  host, which changes the SPEC's local-only rule: slice 7.6d.
