# Explain It

**Stories you can play.** `.explain` is an open format for animated,
interactive explanations. Write a few lines of text, start with a Mermaid
flowchart or ask your coding agent to trace a request through your code.
Readers can pause on any step and inspect a node or an arrow.

**Does `GET /profile` reach the database?**

<a href="https://app.explain-it.dev/#/make?explain=fZJNTgMxDIX3OcUTLACpLftZIPUHUCWECuoF0tTtRJ1OWtsDqsSaA3BEToIyk-kPVCyTPL_Pfo56LShDH866nLD2IkbUssJZnmcoQ0nG2TWxzSDqi8KYYeGp1AzWaWDTn4wzCPGbd2SG0SXD3KqdWSEzGhwdUiG6d6iLHu-nuN1wWPiCDGBnodIMS9JJc3ddCfF4Hrnsy-UNvj-_kN6MuUSye6VtRaJYBN6_djHNCa4RcCMQWCRazwAXRworK4HmVM9BXFsdxBcGkDy8J2Andm-A_6Zp-MnN5eSSf51yTX_wLNo5hv6RHbjxaBA5EZdCfgphVW3aUev1eQGtN7qrCWO9iiPHlXYg4Ri1rYg9Nax2PQfcaGAAZ4siVNrChvvvgQ88hzYb5MTUQ19Wp16HZuMPeKmId6nRVoKFL-dNB7-XspcwacXlqSh2ORrsUz-78CXpeec0vlBEe8XMuhW0iaaprf3bnNM_bxk_">
<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/profile/scene-dark-still.svg">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/profile/scene-light-still.svg">
  <source media="(prefers-color-scheme: dark)" srcset="docs/profile/scene-dark.svg">
  <img alt="The API checks the cache, queries the database and sends the profile back to the client. Open the interactive example in Studio." src="docs/profile/scene-light.svg">
</picture>
</a>

[**Play the example in Studio**][demo] · [Get the .explain file](docs/profile/profile.explain) · [Try a cache hit](docs/profile/README.md)

Click the `GET /profile` arrow in the player to see the function signature.
Then choose **Make it mine** and change what the cache returns.

## Try it

Explain It is the app and the player; `openexplain` is its home on GitHub and npm,
and the command you type (before 0.14.0: `@bybash/explain-it`).

**Play a file in seconds** (new in 0.14.0), with Node 20.12 or newer and nothing
big to install. Save the [starter](docs/profile/starter.explain) as
`story.explain`, then:

```sh
npx -y openexplain check story.explain          # what is wrong, by line
npx -y openexplain play story.explain --watch   # plays it, and each change you save
npx -y openexplain link story.explain           # a link that holds the whole file
npx -y openexplain edit story.explain           # a copy in the online editor (new in 0.15.0)
```

`play` without `--watch` makes one page that works offline; `--out page.html`
says where. A link uploads nothing: the file is in the link itself, comments
too, so share it as you would the file. `edit` uploads nothing either: your browser
keeps the copy, and **Save as .explain** in the editor gives you the file back. [The format on one page](docs/format.md)
teaches the rest.

To have every coding agent in a repository know the format, run
`npx -y openexplain init` in it: it offers one line for `AGENTS.md`, and adds it
only after your yes.

**From your agent's chat** (new in 0.15.0): a small MCP server gives it the
format, a check, and the player, drawn in chats that show MCP Apps. It takes the
story's text, reads and writes no file, and installs nothing. In Claude Code:

```sh
claude mcp add openexplain -- npx -y openexplain mcp
```

Elsewhere, add a server with the command `npx` and the arguments `-y openexplain mcp`.

**For voice, video and the visual editor**, start the app. The **local app and MCP server are open source** under the [MIT licence](#licence).
Start both with [Node.js 24](https://nodejs.org).

```sh
npx -y openexplain
```

1. Open [Connect](http://127.0.0.1:3975/#/connect) to add your agent.
   The [IDE setup guide](#use-it-from-your-ide) also covers manual MCP setup.
2. Ask your agent to **trace a request from a route handler to the database
   and back, then use Explain It to show each step**.
3. Check the arrows against your code. Share the interactive HTML or export
   a video with voice, music and captions.

The app’s built-in chat needs your own LLM key or a local model.
Your connected coding agent can use MCP without an extra key for Explain It.

[Docker and first run](#docker-and-first-run) · [Write a script](#write-it-as-text-new-in-080) · [Contribute](CONTRIBUTING.md) · [Website](https://explain-it.dev/)

## What you get

Every render writes, in a light theme, a dark one or both:

- **The video**: an MP4 with voice, music and captions, a copy without the
  burned-in captions, and the captions as `.srt`.
- **An interactive page** (new in 0.2.0): `explainer.html`, one file
  that opens offline and fetches nothing. Readers go through the flow at
  their own pace: Next plays a step and stops on it, Back goes back, Play
  runs to the end, and the arrow keys and Space do the same. The narration
  shows as text under the diagram. A transcript under the player jumps to any
  step, and a link can open on one (`explainer.html#step=4`). Clicking a
  node or an edge (new in 0.7.0) says what it is, what it
  gets and sends (new in 0.9.0) and what it does in that step, with your agent's note on it. On a
  codebase it also shows the code behind a node or an arrow, and whether it is new, changed,
  removed or only proposed (new in 0.10.0; on arrows, and marked in the
  picture, new in 0.13.0). The voice
  is in the file too, off until the reader turns it on. To present it in
  a meeting (new in 0.8.0), press P: the diagram fills the screen, a clicker steps it,
  and N opens your speaker notes in a second window. A reader who likes
  it can press "Make your own from this" (new in 0.8.0) to open the same flow in their
  own explAIn-it app, ready to change (set `EXPLAIN_IT_APP_URL` to point
  readers at another app). Put the file on
  any static host and embed it in a page with an `<iframe>`.
- **A picture that plays on GitHub** (new in 0.9.0): one scene as
  an animated SVG, in the `github/` folder of the render. It follows the
  reader's light or dark theme, and is a still for one who turned motion
  off. Put the four pictures beside your README and paste `scene.md` into
  it. They always say "Made with" explAIn-it, in a strip under the clip.
  If you host the interactive page, give its address at the Style gate, under Link from GitHub, before
  you render: a click on the picture then opens it, and a button says "Play
  with sound", or "Play at your own pace" for a page without the voice.
- **The player on any page**: one script plays an `explain` block written
  right in your post, docs or site, in the reader's browser, with no
  render and no server. Several can sit on one page, each with its own
  look, and the page's styles never reach them:

  ```html
  <script defer src="https://cdn.jsdelivr.net/npm/@openexplain/player@0/explain-player.js"></script>
  <explain-it-player>
    <script type="text/vnd.explain-it">
      title: Checkout
      ...
    </script>
  </explain-it-player>
  ```

  `defer` lets the page show while the script (about 0.8 MB) downloads.
  Code can call `ExplainIt.mount(element, block)` instead, once the page
  has loaded (`DOMContentLoaded`). To host the player yourself, run
  `npm run build:engine` in a checkout and put the resulting
  `dist/player/explain-player.js` beside your page.
- **The player in your docs site** (new in 0.16.0): an `explain-it` block in Markdown plays in
  Docusaurus, Astro Starlight and VitePress, with [`@openexplain/markdown`](src/markdown/README.md).
  The player loads only when a reader nears the block.
- **The player in VS Code** (new in 0.16.0): [an extension](vscode/README.md) plays a `.explain` file beside its text,
  underlines its mistakes, and plays `explain-it` blocks in the Markdown preview.
- **The page in your chat** (new in 0.4.0): where the chat draws MCP Apps (tried in
  Cursor; VS Code and Claude Desktop draw them too), the agent can show the
  interactive page right in the chat with `show_explainer`, to step
  through before or after a render, with the voice once it is made. Other chats show a line of text instead.
- **A vertical video** (new in 0.4.0) for YouTube Shorts and phone feeds:
  pick Vertical at the Style gate, under Output, and the same project renders at 9:16,
  with its words at the top, clear of what Shorts lays over a video, and a
  camera that follows each beat.
- **Landscape framing** now follows each step by default, including when
  you render an older project with no camera preference. To keep the
  whole scene in view, clear **Zoom in on each step** at the Style gate or
  use `camera: still` in an `explain` file. An explicit opt-out stays in
  effect. A manual landscape camera takes priority for its scene.
- **Narration in the style you choose** (new in 0.11.0): Simple, Story,
  Detailed or Technical, each with its own length, from 30 seconds to 3
  minutes. Every line says its step, so the voice or the subtitles alone tell
  the whole flow. Tell your agent, or choose it at the Script gate.
- **Names and captions.** Node names sit in upright tags near their
  boxes. Dashed headings point to zones. Steps, the beat list and
  narration highlight complete node names in matching colours. For
  example, “GitHub Actions” takes the colour of that node even if the
  scene also has a node called “GitHub”. Duplicate names stay plain.
  The interactive subtitle uses the same colours. Downloaded subtitle
  files keep the original words and timing.
- **For a pull request or a chat**: a GIF of one scene, a TL;DR card, a
  storyboard strip (new in 0.5.0: the video in a few captioned stills, one image), the
  diagram as SVG and PNG, the graph as a Mermaid block GitHub draws, and a
  short summary in Markdown.
- **A contact sheet** of every beat, and the checks: overlaps, reading
  speed, narration fit and loudness.

![The interactive page of the OAuth example, on its sixth step: the browser hands the code to the app](docs/screenshots/readme-explainer.png)

**It asks little** (new in 0.9.0). Your agent asks at most three things, and only what you
have not said: a page or a video, with sound or without, and which voice.
Then it makes it, and you ask for changes on the result. Set your defaults,
in the chat or in Settings, and it asks nothing. To see the graph and the
script before anything is made, say "show me the script first" or tick it in
Settings. In the app's own chat you approve both as you go.

### Watch a narrated example

[![The checkout example playing: the shopper pays in the web app, which passes the order on](docs/screenshots/demo-checkout.gif)](https://github.com/openexplain/explain-it/releases/download/v0.1.0/6.4-demo-checkout.mp4)

**[Watch the checkout example](https://github.com/openexplain/explain-it/releases/download/v0.1.0/6.4-demo-checkout.mp4)** (64 s, with
voice and music), one of the three in [`examples/`](examples/), made from
the assistant's own draft.

## Docker and first run

To run with [Docker](https://docs.docker.com/get-started/get-docker/) (at least
4 GB of memory), in the background and again after a restart:

```sh
docker run -d --name explain-it --restart unless-stopped -p 127.0.0.1:3975:3975 -v "$HOME/explain-it:/app/projects" -e HOST_PROJECTS_DIR="$HOME/explain-it" -v explain-it-cache:/app/cache -v explain-it-config:/app/config ghcr.io/openexplain/explain-it
```

Then open <http://127.0.0.1:3975/#/connect> and add it to your coding
agent: one click for Cursor and VS Code, one line for Claude Code. Ask the
agent:

> Use explain-it to make a short video explaining how login works in this
> repository.

It asks what you left open, makes it, and gives you a link to open.
Your projects and videos are in `~/explain-it`. The first voice downloads
the voice model (about 100 MB), which takes a minute or two. The app's own
chat, at <http://127.0.0.1:3975>, needs an LLM key (Settings); your agent
needs none.

- **With `npx`**, nothing else is needed on macOS or Linux: explAIn-it
  brings its own ffmpeg. It renders with your Chrome, or, with none, fetches
  Chrome's headless shell the first time it needs a browser (about 100 MB;
  on a bare Linux machine it may also need
  `sudo npx playwright-core install-deps chromium-headless-shell`). The
  first run installs the app into your cache folder, once for each version:
  with its dependencies, the voice engine among them, about 740 MB. It runs
  while the terminal is open, which says what it is doing: an agent
  connecting, a project made, a gate approved, a render and its folder.
  `npx -y openexplain` again starts it, or
  `npx -y openexplain service install` (new in 0.6.0) starts it now and at every
  login from then on, on macOS and Linux. It then runs without a terminal;
  on macOS its lines go to `~/Library/Logs/explain-it.log`. Run
  `service install` again to restart it, and `service uninstall` to stop
  it. If a version before 0.14.0 starts at login, stop that one first:
  `npx -y @bybash/explain-it service uninstall`. On Windows, use Docker.
- **With Docker**, on Linux, run `mkdir ~/explain-it` first, so the folder
  is yours and not root's. More on Docker, `npm` and your IDE below.

Found a problem, or have an idea? [Open an issue](https://github.com/openexplain/explain-it/issues/new/choose):
what you did, what you expected, and what happened. A screenshot, the
project folder or `checks.json` helps.

## Status

Released: v0.15.0. <!-- x-release-please-version --> In the web app, a chat with your own LLM key
drafts the graph and the script with you; from your IDE, its agent can do
the same over MCP, asking you three short questions at most, and explain a
code change as before, after and what to review, with a GIF, a TL;DR card
and a summary to post on the pull request.
Either way the result is an MP4 with voice, music and captions, in a light
or dark theme, and an interactive page (`explainer.html`, one file that
opens offline) where readers step through it at their own pace, made on your machine with `npm` or Docker. The design is in [`SPEC.md`](SPEC.md), how it is built in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), and the plan, one pull
request at a time, in [`ROADMAP.md`](ROADMAP.md).

## Requirements

To run explAIn-it from this repository, rather than with `npx` or Docker:

- Node 24 (`nvm use` reads `.nvmrc`).
- Google Chrome, for rendering. Another Chromium works through `CHROME_PATH`.
- ffmpeg on your `PATH`, for rendering.
- About 100 MB of disk for the voice model (Kokoro-82M), which downloads
  into `cache/` the first time a project's voice is generated.
- For the app's chat: an LLM key, from OpenRouter, Anthropic or another
  provider, or a local model (see Models). Making a video by hand in the
  app, from your IDE's agent, or rendering the examples needs none.

## Start the app

```sh
git clone https://github.com/openexplain/explain-it.git
cd explain-it
npm install
npm run build
npm start
```

The app runs on <http://127.0.0.1:3975>, and only there: it listens on
your own machine. Projects are kept in `projects/`. Keep it running while
your IDE uses it. `HOST`, `EXPLAIN_IT_PORT` (or `PORT`), `PROJECTS_DIR`
and `CACHE_DIR` change these; with another address, change the URL in
your IDE's config to match. The Claude Code plugin reads
`EXPLAIN_IT_PORT` too, so with it set in your shell, the plugin finds the
app on that port.

Then:

1. Open **Settings**, choose your provider (OpenRouter is the default;
   Anthropic's API or any OpenAI-compatible endpoint, such as Ollama, also
   works), and paste its key. The key is saved to `.env`, which only you
   can read, and shown as its last four characters.
2. On the home page, name a **New project** and **Create** it, then
   describe the flow in the chat. The assistant drafts the graph; approve
   it, agree the story, approve the script, pick a style, preview it and
   render it.

To try an example first, copy one into your projects and open it:

```sh
cp -R examples/checkout projects/
```

Or render one straight from the terminal; the video goes to
`examples/checkout/out/`:

```sh
npx openexplain render examples/checkout
```

## More on Docker

The image carries Node, Chromium and ffmpeg, so Docker is all you need
(on Windows, it is the way to run explAIn-it). It is published to GHCR for
Intel and Arm: about 430 MB to download, 1.1 GB once unpacked, pulled once.
Or build it from this repository: `docker build -t explain-it .`, then run
`explain-it` in place of the GHCR name.

The line in **Try it** runs it in the background (`-d`) and again after a
restart. Your projects go to `~/explain-it`; `HOST_PROJECTS_DIR` tells the
app that path, so the files a tool names are where your agent can open
them. The voice model and your settings stay in the `explain-it-cache` and
`explain-it-config` volumes. `docker logs explain-it` shows what it is
doing; `docker rm -f explain-it` stops and removes it, and keeps your
projects.

Give Docker at least 4 GB of memory: a render runs four Chrome browsers. A
key saved in Settings is kept in the config volume; or pass it with
`-e OPENROUTER_API_KEY=...`. The image runs as uid 1000: on Linux, if
`id -u` says otherwise, add `--user "$(id -u):$(id -g)"`. Render from the
command line with
`docker run --rm -v "$HOME/explain-it:/app/projects" -v explain-it-cache:/app/cache ghcr.io/openexplain/explain-it openexplain render projects/<name>`.
To reach an LLM on your own machine (Ollama, LM Studio), use
`http://host.docker.internal:<port>` as its base URL (on Linux, also pass
`--add-host=host.docker.internal:host-gateway`).

## Models

The app's own LLM (Settings) can be OpenRouter, Anthropic's API with a
Claude key, or any OpenAI-compatible endpoint, including Ollama and LM
Studio. Pick the model from a list, in Settings or above the chat's message
box: Claude, Gemini, GPT and others on OpenRouter, each with a word on what
it suits, or type any model's id. Models tested for structured output:

| Model | Endpoint | Tested |
|---|---|---|
| `anthropic/claude-haiku-5.5` | OpenRouter | The recorded fixtures in `src/llm/fixtures/`: structured calls, graph and script drafting, edits, layout repair, shorter words, and a whole conversation with the assistant (5.1 to 6.2) |

The app suggests `anthropic/claude-sonnet-5.5` on OpenRouter when no model
is set; it has not been recorded, though a stronger model of the same
family is expected to do at least as well.

Other models should work if they answer with structured output (a JSON
Schema); they have not been recorded yet. To test one, set it in Settings
(or `LLM_MODEL` in `.env`), delete the fixtures, run `npm run llm:record`
(a few dozen calls; with Haiku, a few cents), and run `npm test`: the tests then replay that
model's answers. A model that cannot keep to the schemas shows up there,
as a call that ran out of repairs.

## Voices in other languages

Kokoro speaks English. For another language, install a voice model from
Hugging Face and name it in a project's `config.json`. Supertonic models
for transformers.js work; Supertonic 3 speaks 31 languages in ten voices.

```sh
npx -y openexplain voice add open-world-group/Supertonic-3-ONNX
npx -y openexplain voice list
```

From this repository, `npx openexplain voice add …` does the same.

`voice add` downloads only the files the model needs into `cache/voices/`,
pinned to the model's current commit and checked against the hashes
Hugging Face lists, and prints what to put in `config.json`, for example:

```json
{ "voice": { "model": { "repo": "open-world-group/Supertonic-3-ONNX", "revision": "0642207fc25f1a390cde0d7a4536de477d372b4a", "voice": "F1", "language": "tr" } } }
```

A model with several voices or languages also needs `voice` (such as `F1`)
and `language` (such as `tr`). Speaking never downloads: a project that
names a model that is not installed says what to run. Each model has its
own licence, shown by `voice add`; check it before you publish what it
says. In Docker, run it as
`docker run --rm -v ./cache:/app/cache ghcr.io/openexplain/explain-it openexplain voice add <owner/name>`.

## Write it as text (new in 0.8.0)

One block of plain text can hold the diagram and the script: a step per
`- ` line with its caption, the spoken line in quotes under it, and arrows
for what flows. [The format on one page](docs/format.md) has the grammar, the
limits and a prompt to copy into any chatbot.

````text
```explain-it
# Paying
- The shopper pays in the web app.
  "The shopper pays in the web app."
  show Shopper, Web app
  Shopper -> Web app: pays for the order
- The app asks the payment service to charge the card.
  show Payments
  Web app -> Payments: charges the card
- The card is charged.
  badge Payments: paid [tone ok]
```
````

```sh
npx openexplain import paying.explain       # a new project, at its Graph gate in the app
npx openexplain export projects/paying      # any project back as a block
```

Agents over MCP can send a block with `import_explain`.

What happens in a step plays one line after another. End an arrow or a
`highlight` with `[together]` (new in 0.10.0) and it starts with the line above
it. So can `show`, `callout`, `badge` and `dim all but` (new in 0.12.0), so
three nodes come in at once, or an arrow brings its callout. Under a node,
`code:` and `status:` lines (new in 0.10.0) say which function it is and whether it exists
yet. They go under an arrow too (new in 0.13.0).

The same file can say how the video looks and sounds, in lines at its top.
Each is optional; what you leave out comes from your default look:

````text
```explain-it
title: Paying
palette: sunset, light
font: manrope
voice: af_heart 1.1
music: calm, -12 dB
logo: logo.svg, bottom-right
end card: See how orders are handled
end link: https://example.com/docs/orders

# Paying
- The shopper pays in the web app.
  Shopper -> Web app: pays for the order
- The app charges the card.
- The card is charged.
```
````

Keep the logo's file beside the block. `npx openexplain export
projects/paying --out paying.explain` writes every line and copies the logo
there, so someone else who imports it gets the same video. The SPEC has
every line (The look and sound).

Every project keeps its own block (new in 0.9.0) as `projects/<name>/project.explain`, and
it is the project's source: what you change in the app shows there, and
what you change there shows in the app the next time you open the project.
A box you want somewhere else says where on its line, as in
`Stock: database [at 6 2]`; a block with no scenes is a graph alone.

A drawing made in [Excalidraw](https://excalidraw.com) imports too: its
boxes become the graph's nodes, its arrows the edges, and its frames and the
boxes around others the zones (`npx openexplain import system.excalidraw`, or
`import_excalidraw` over MCP). Nothing has to be attached (new in 0.13.0): text
on a box names it, and an arrow that ends beside a box joins it. Write a kind after a
box's text, as in `Stock (database)`.

## Use it from your IDE

The app serves MCP at `http://127.0.0.1:3975/mcp`. Add it to your IDE once:
the app's **Connect** page (<http://127.0.0.1:3975/#/connect>) does it in a
click for Cursor and VS Code, and gives the line for Claude Code and the
config for Claude Desktop. Or by hand:

**Claude Code**, for every repository:

```sh
claude mcp add --transport http --scope user explain-it http://127.0.0.1:3975/mcp
```

**VS Code** (Copilot agent mode) and **Claude Code** read `.mcp.json` at the
root of a repository:

```json
{
  "mcpServers": {
    "explain-it": {
      "type": "http",
      "url": "http://127.0.0.1:3975/mcp"
    }
  }
}
```

**Cursor** reads `.cursor/mcp.json` in a repository, or `~/.cursor/mcp.json`
for every one:

```json
{
  "mcpServers": {
    "explain-it": {
      "url": "http://127.0.0.1:3975/mcp"
    }
  }
}
```

This repository carries both files, so opening it in any of the three
offers to connect explAIn-it. Your IDE asks before it trusts them. Older
versions of VS Code read `.vscode/mcp.json` instead, with `servers` in
place of `mcpServers`.

### The plugin for Claude Code and Cursor (new in 0.5.0)

The plugin adds a skill: your agent writes a `.explain` file, checks it and
plays it (new in 0.14.0), with no app running. In a chat that draws MCP Apps, the
story plays right there (new in 0.16.0): the plugin adds the small server of
`openexplain mcp`, which your agent starts itself. It also connects the app, for
a voice, a video or a pull request's pack: start the app when you want one
of those; the plugin doesn't start it, and until you do your agent may list its
server, `explain-it`, as not connected. In
Claude Code it can also publish a rendered page as a claude.ai artifact when you
ask. The plugin connects
both servers itself, so if you added one before (`claude mcp add`, or this
repository's `.mcp.json`), remove that one, or the agent sees its tools
twice.

**Claude Code:**

```text
/plugin marketplace add openexplain/explain-it
/plugin install explain-it@explain-it
```

**Cursor** reads the same folder, `plugin/`, by its own manifest
(`.cursor-plugin/plugin.json`). Add this repository as a marketplace from
Cursor's agent on the command line, then pick explAIn-it in `/plugin`'s
Marketplace tab:

```sh
cursor-agent plugin marketplace add https://github.com/openexplain/explain-it
```

Or copy the folder in by hand, then reload Cursor's window:

```sh
git clone --depth 1 https://github.com/openexplain/explain-it /tmp/explain-it-src
cp -R /tmp/explain-it-src/plugin ~/.cursor/plugins/local/explain-it
```

A team can import this repository as a marketplace in Cursor's dashboard
(Plugins, Add Marketplace, Import from Repo). Cursor may not pick up a
newer version of a marketplace it added; removing and adding it again
does. All three ways are Cursor's documented steps, not yet tried with
this plugin.

## Walkthrough: explain a feature of your repository

1. Start the app (the line in **Try it**, or `npm start`) and open your
   repository in your IDE, with explAIn-it connected.
2. Ask the agent for a video. For example:

   > Use explain-it to make a short video explaining how a request is
   > authenticated in this repository.

   In Claude Code you can also start from the `explain_flow` prompt: type
   `/mcp__explain-it__explain_flow` and give it the topic. To explain a
   code change, such as a pull request, use `/mcp__explain-it__explain_change`
   instead: the video shows before, after and what to review, and the agent
   gets a summary to post with it.
3. The agent reads the guide (`get_guide`) and asks what you left open, all
   at once: an interactive page or a video, the sound, and the voice.
4. It reads your code, then writes the graph (`create_project`), the story
   (`set_brief`) and the script (`set_storyboard`) without stopping.
5. It makes the page or the video with `render`, follows it with
   `render_status`, and gives you a link to the interactive page and one to
   the project in the app. A page alone takes little more than making its voice.
   `cancel_render` stops it.
6. Ask for changes in the chat ("shorter", "darker", "a British woman"), or
   make them in the app. The agent looks for problems with `check`, and changes
   the look with `set_style`.
7. After your first explainer it offers to keep your choices. Say yes, and the
   next one is made without questions (`set_defaults`). Change them whenever you like ("always
   make a video", "show me the script first"), or in Settings.

[This video](docs/clips/4.4-render-job-walkthrough.mp4), on how a render
job runs in explAIn-it, was made from Claude Code, run headless
(`claude -p`) with only the explAIn-it tools and read access to this
repository. It was made when the agent still waited for approvals, so the
prompt gave them in advance:

> Use explain-it to make a short video explaining how a render job runs in
> this repository: from an agent calling the render MCP tool, through the
> render queue, to the MP4, captions and poster on disk (and what happens
> on cancel). This is a non-interactive run, so I approve the graph and the
> script in advance: show me the Mermaid and the script in your messages
> as the guide says, but carry on without waiting for my reply. Keep it to
> about 30–45 seconds of video. Use the light theme at 720p.

The video, its captions (`.srt`) and a poster are in
`projects/<project>/out/<time>/<theme>/`. The preview link shows the project
in the browser at any point. To render again from a terminal:

```sh
npx openexplain render projects/<project> --theme both
```

## Develop

```sh
npm install
npm run dev         # the app with hot reload on http://127.0.0.1:3975
npm test            # the tests; the Chrome and ffmpeg ones skip themselves without them
```

[`CONTRIBUTING.md`](CONTRIBUTING.md) says how a change is made and reviewed,
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) how the code fits together, and
[`AGENTS.md`](AGENTS.md) every command and rule (coding agents start there).

## Licence

[MIT](LICENSE), except the name and the logo ([`NOTICE.md`](NOTICE.md)).

[demo]: https://app.explain-it.dev/#/make?explain=fZJNTgMxDIX3OcUTLACpLftZIPUHUCWECuoF0tTtRJ1OWtsDqsSaA3BEToIyk-kPVCyTPL_Pfo56LShDH866nLD2IkbUssJZnmcoQ0nG2TWxzSDqi8KYYeGp1AzWaWDTn4wzCPGbd2SG0SXD3KqdWSEzGhwdUiG6d6iLHu-nuN1wWPiCDGBnodIMS9JJc3ddCfF4Hrnsy-UNvj-_kN6MuUSye6VtRaJYBN6_djHNCa4RcCMQWCRazwAXRworK4HmVM9BXFsdxBcGkDy8J2Andm-A_6Zp-MnN5eSSf51yTX_wLNo5hv6RHbjxaBA5EZdCfgphVW3aUev1eQGtN7qrCWO9iiPHlXYg4Ri1rYg9Nax2PQfcaGAAZ4siVNrChvvvgQ88hzYb5MTUQ19Wp16HZuMPeKmId6nRVoKFL-dNB7-XspcwacXlqSh2ORrsUz-78CXpeec0vlBEe8XMuhW0iaaprf3bnNM_bxk_
