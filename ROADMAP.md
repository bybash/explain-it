# Roadmap

v1 is built as a series of small pull requests. Each one does one thing, can
be reviewed in one sitting, and leaves `main` working. The design is in
[`SPEC.md`](SPEC.md).

## How we work

1. Each slice below is one pull request. Its title is a
   [Conventional Commits](https://www.conventionalcommits.org/) title ending
   with the slice ID, for example `feat(engine): isometric primitives [1.3]`.
   There are no issues for slices; this file is the backlog.
2. Work happens on a branch named after the slice: `1.3-isometric-primitives`.
3. The pull request says what to look at and shows the result: test output,
   a screenshot, a still or a short clip.
4. CI must pass (lint, typecheck, tests). `main` is protected: changes go in
   only through pull requests.
5. A maintainer reviews, then the PR is squash-merged. The PR title becomes
   the commit title on `main`.
6. If review changes the design, the same PR updates `SPEC.md`.
7. The slice's PR also marks it done here by adding ✅ before its ID.
8. Anything the slice deliberately leaves out goes under **Carried over**
   below, named for the slice that should pick it up. That slice removes the
   items it finishes. Problems found outside the slice go there too.

**Done when** lists what the reviewer checks before merging.

## Order

Slices keep their IDs, but after Milestone 1 they are built in this order:

1. **3.1** Server and shell: the MCP endpoint lives on the app server.
2. **4.1 to 4.4**, MCP: the first way to make a video end to end
   (decision 002), silent with captions until audio comes.
3. **Milestone 2**, audio and checks.
4. **3.2 to 3.5**, then **3.10** (the app's styles in Tailwind, before the
   remaining panels add more CSS), then **3.7**, **3.11**, **3.8**, **3.13**,
   **3.9**, **4.5** (storytelling guidance, so MCP agents tell better
   stories straight away) with **3.14** (the story brief and rules), and
   **3.6** (the script gate's editor): the rest of the web app. 3.6 closes
   the path by hand, so a video can be made in the app without an LLM
   (decision 031). 3.12 moved to **Later**.
5. **Milestone 5**, the assistant: **5.1**, then **5.7** (the chat agent,
   built first so the chat works as soon as there is a client), **5.2**,
   **5.8** (checks in the chat), then **5.3**, **5.4** with
   **2.8** (story checks, which the agent runs on its own drafts), **5.5**
   and **5.6**. Then **Milestone 6**, with **3.15** (the Colours tab) and
   **3.16** (framing: the scene number, the title card's length and the
   camera) before 6.2, so the new examples can use them.
6. **Milestone 7**, share outputs: not placed in the order yet. Its open
   questions (below the table) are settled first, in a decision record.
7. **Milestones 11 to 14**, spread first (decision 090): the order is in
   **Direction (2026-12-12)**, below Milestone 10.
8. **Milestones 15 to 19**, richer styles and explainers: the order is in
   **Direction (2026-12-19)**, below Milestone 14.

Audio waits because the engine already renders a complete silent video.
MCP needs only the server to reach a finished video from the IDE, whereas
the web app needs all of Milestone 3 and the LLM. Where an MCP slice needs
audio, it leaves that part under **Carried over** for the Milestone 2 slice
that adds it. For example, 4.3's `check` reports voice and the contact sheet
only once 2.1 and 2.7 exist.

## Milestone 0: repository

| ID | Slice | Done when |
|---|---|---|
| ✅ 0.1 | **Repository basics**: `README`, `SPEC.md`, `ROADMAP.md`, `CONTRIBUTING.md`, `AGENTS.md` and `CLAUDE.md` for coding agents, `.gitignore`, pull request and issue templates | The docs read well; an agent opening the repo knows how to pick up the next slice |
| ✅ 0.2 | **Tooling**: `package.json`, TypeScript strict, Vitest, Biome, `.nvmrc` (Node 24), a GitHub Actions workflow running lint, typecheck and tests | CI is green on a trivial test |

## Milestone 1: engine

The goal: the CLI renders a hand-written example to an MP4, with no LLM and no voice.

| ID | Slice | Done when |
|---|---|---|
| ✅ 1.1 | **Schemas**: zod schemas for graph, storyboard, config and project; cross-reference validation (beats refer to existing nodes and edges) with errors that name the exact field; the shared `Result` type; JSON Schema generation with a CI check that generated files are current; dependency-cruiser boundary rules in CI; `fast-check`; the hand-written `examples/oauth-login` graph and storyboard | Tests, written first, cover valid and invalid documents; the example validates; CI fails on a stale `schemas/` file or a forbidden import |
| ✅ 1.2 | **Timeline core**: tweens, eases, staggers, labels, a pure `seek(t)`, `duration` | Unit tests show seeking forwards, backwards and out of order gives identical state |
| ✅ 1.3 | **Isometric primitives**: projection, boxes with three faces, node tops, the dotted floor, zone platforms, depth sorting; a dev page showing a static scene with fixed positions | A screenshot of the dev page in the PR |
| ✅ 1.4 | **Layout**: elkjs layered layout with orthogonal routing, zones as compound nodes, grid snapping, manual overrides, writing `layout.json` | Tests: no overlapping boxes on the example; no zone platform reaches under a node outside the zone; overrides win |
| ✅ 1.5 | **Edges**: routed paths on the floor, draw-in, the moving dot, flowing dashes driven by the timeline, labels on the longest segment; a simple orthogonal fallback route where the layout dropped one (an overridden end); no near-zero jogs left by grid snapping | A short clip of the dev page in the PR; tests for the fallback route and for jog removal |
| ✅ 1.6 | **Theme**: tokens, light and dark, the palette presets, bundled fonts, Lucide icons on node tops | Screenshots of the example in two palettes, light and dark |
| ✅ 1.7 | **Overlays**: callout cards, badges, step and narration captions, the scene title, anchored to projected nodes | Screenshots in the PR |
| ✅ 1.8 | **Beat builder**: storyboard to timeline, default action durations, estimated narration length, scene transitions; exposes `__seek`, `__duration`, `__cues` | The example plays end to end in the dev page |
| ✅ 1.9 | **Capture and CLI render**: Playwright frame capture, ffmpeg encoding, `.srt`, poster, `explain-it render` | `explain-it render examples/oauth-login` writes an MP4, attached to the PR |
| ✅ 1.10 | **Parallel capture**: 4 pages, each in its own browser, capture interleaved frames; they are put back in order for one ffmpeg (decision 010) | The output is identical to 1.9 and faster; timings in the PR |
| ✅ 1.11 | **Title card and logo**: `cards.title` and `logo` in the config schema; logo files in `assets/` (PNG, JPG or SVG, light and dark); the title card on screen from the first frame, held max(3 s, reading time), fading into the first scene; the logo in its corner on the title card or every frame; the poster is the title card (SPEC, Cards, Logo, Opening and ending; decision 009) | The example renders with a title card and its logo; stills of both, light and dark, in the PR |
| ✅ 1.12 | **End card and ending**: `cards.end` in the config schema; the headline, link with its QR code, where to find the feature and credit; the last scene fades out and the closing card (end card, else title card, else the logo in the middle) fades in and holds to the last frame (SPEC, Cards, Opening and ending; decision 009) | The example ends on its end card with a scannable QR code; stills of the three closing cards, light and dark, in the PR |

## Milestone 2: audio and checks

| ID | Slice | Done when |
|---|---|---|
| ✅ 2.1 | **Voice**: the `TtsProvider` interface, the kokoro-js provider, model download into the cache, per-line hash cache | A test generates a line; the second run hits the cache |
| ✅ 2.2 | **Narration-first timing**: measured voice lengths drive beat lengths | The example's beats follow its narration; the cues line up |
| ✅ 2.3 | **Music**: three procedural moods, seeded, ported from the prototype | Three short samples attached to the PR |
| ✅ 2.4 | **Mix and outputs**: ducking, −16 LUFS normalisation, muxing; the captioned and clean MP4s, `audio.wav`, light, dark and both | The example renders with voice and music |
| ✅ 2.5 | **Layout checks**: overlap (polygons) and off-frame at each beat's midpoint, including boxes moved onto each other or onto another zone by manual overrides; a JSON report; `explain-it check` | A broken fixture is caught; an overlapping override is reported; the example passes |
| ✅ 2.6 | **Timing and audio checks**: reading speed, narration fit, loudness | Same as 2.5 |
| ✅ 2.7 | **Contact sheet**: one still per beat on one image | A contact sheet of the example in the PR |
| ✅ 2.8 | **Story checks**: pure checks on the script's shape: the first beat is narrated and short (the hook), the last shows the outcome, the video's length is within a target, and no narrated beat does more than one thing. The assistant runs them on its own drafts and repairs what they find before the user sees the script (5.4); the Script gate's editor shows them as hints beside each beat, and `check` reports them. Judgement calls (jargon, tone) stay with the LLM | A broken fixture is caught; the example passes |
| ✅ 2.9 | **Music that develops**: sections that follow the video's scenes, each with another progression, pattern and fullness, building from an intro; small variations in every bar | No mood loops: over three minutes most bars play notes no other bar does; samples of the three moods in the PR |

## Milestone 3: web app

| ID | Slice | Done when |
|---|---|---|
| ✅ 3.1 | **Server and shell**: Hono, the projects API over folders, SSE, `127.0.0.1` by default, a Vite and React shell listing projects, `npm run dev` and `npm start` | Projects can be created, listed and opened |
| ✅ 3.2 | **Settings**: base URL, key and model read from and written to `.env`; keys are never logged or sent to the browser in full | Settings round-trip; the key is masked in the UI |
| ✅ 3.3 | **Chat and gates**: the chat column, the gate stepper, the split layout, `chat.jsonl`; no LLM yet (a stub reply) | Messages persist across restarts |
| ✅ 3.4 | **Mermaid round-trip**: Mermaid to graph (jsdom, pinned version) and graph to Mermaid, keeping kind, icon and category by id | Round-trip tests on all examples and a set of Mermaid fixtures |
| ✅ 3.5 | **Graph gate panel**: a Mermaid editor with the rendered diagram, approve and edit | Editing the Mermaid updates `graph.json` |
| ✅ 3.6 | **Script gate panel**: the scene and beat editor, a form (captions, narration, actions picked from the scene's nodes and edges), with a starter script made from the graph, live hints beside each beat (its length, and a caption or line that reads too fast), and stale beats after graph edits | Changing a node marks only its beats as stale |
| ✅ 3.7 | **Style gate panel, the look**: palette and mode, font, title and end cards, logo upload, output, with a live preview drawn by the render player | Changes show in the preview straight away |
| ✅ 3.8 | **Preview gate**: the player with its sound (the voice generated with progress, mixed as the render mixes it), play and pause, a scrubber and the beat list | The example can be previewed with voice |
| ✅ 3.9 | **Render gate**: the job queue, progress over SSE, cancel, downloads | The example renders from the UI |
| ✅ 3.11 | **Style gate panel, the sound**: voice picker with a sample, voice speed, pacing, captions, music | A voice sample plays from the panel |
| ✅ 3.13 | **Preview gate checks**: run the checks from the panel, warnings that jump to their beat, the contact sheet | A warning in the example jumps to its beat |
| ✅ 3.10 | **App styles in Tailwind**: Tailwind v4 through its Vite plugin; the colour tokens and the dark set become `@theme` values; `app.css` moves to utility classes, keeping plain CSS only for CodeMirror's and Mermaid's own classes; the video's styles (`src/engine/`) are untouched; a decision record | Screenshots of each page, light and dark, look the same before and after |
| ✅ 3.22 | **Model picker**: the model picked from a list, grouped by family (Claude, Gemini, GPT, others), on the Settings page and above the chat's message box; one setting, `LLM_MODEL`; "Another model…" to type any id | A model picked in the chat shows in Settings, and a typed one in the chat (browser test) |
| ✅ 3.20 | **Titles bottom left**: `captions.place` puts the scene title and a two-line step caption in the bottom-left corner, above the narration, the scene framed in the whole height; the beat list rises from there; in the Captions card | Stills at the bottom, with the wide angle and the list; oauth-login and checkout check clean at the bottom with the wide angle |
| ✅ 3.19 | **Beat list**: `captions.list` lists the step captions down a column on the left, the current one solid and the ones before it faded, the content to its right; in the Captions card; measured and read by the checks | A still of the list; the plan's lines and their fade tested; oauth-login checks clean with it on |
| ✅ 3.18 | **Angle**: an `angle` in `config.json` (isometric, wide or high) and in the Look tab; the projection seen from an elevation, isometric unchanged to the pixel | Wide and high stills of the example; isometric stills byte-identical to before |
| ✅ 3.17 | **Badges and arrowheads**: a badge is a tag with pointed ends and a grey fill, apart from the edge label pills; an edge that arrives from behind its target stops just outside the box's outline, so its arrowhead is in sight | Stills show tags apart from pills, and arrowheads in sight on edges from behind |
| ✅ 3.16 | **Framing**: no scene number when there is only one scene; a shorter title card (20 characters a second, 3 to 5 s) with a "How long" setting (`cards.title.seconds`, 2 to 10 s); a camera for each scene (`config.camera`, zoom 1 to 2, moved up to half the frame), set with sliders and Reset in the Look tab, and by agents with `set_style` | A one-scene video shows no number; a set title card holds as set; a zoomed and moved scene shows in the preview and the render, and stills without a camera are unchanged |
| ✅ 3.15 | **Colours tab**: a Colours tab in the Style gate, a palette category for each node, edge and area with the default marked, "every node of this kind", saved to `graph.json` alone (`PUT /api/projects/:slug/colours`); a change of colour marks no beat stale; `get_project` and the chat's graph edits see what each category looks like, so "make it green" finds its category | A colour picked in the tab shows in the preview and is saved, with no beat stale; a recorded edit turns "make the identity provider pink" into its category |
| ✅ 3.14 | **Story brief and rules**: an optional brief for the script (the audience, the one takeaway, the shape of the story from 4.5's list, the hook), the project's own notes and rules (what to stress, what to leave out), and house rules in Settings that every project follows (for example "no jargon", "end with the docs link"); all in the zod schemas with their limits, in `brief.json` (set with `set_brief` and the Script gate) and `house-rules.md`, and given to MCP agents in `get_project` and the `explain_flow` prompt | A brief and a house rule set in the app reach an agent through the prompt and `get_project` |

3.14's open questions (where the brief and the house rules live, and how
rules are written) are settled in decision 030.

## Milestone 4: MCP

The goal: make a video end to end from an IDE, with no LLM in explAIn-it.

| ID | Slice | Done when |
|---|---|---|
| ✅ 4.1 | **MCP endpoint and project tools**: `/mcp` over Streamable HTTP with the MCP TypeScript SDK; `list_projects`, `get_project`, `create_project`, `update_graph`, `set_storyboard`, `set_style` (with the cards, and the logo as a file path or data URL copied into `assets/`); `origin` and `sources` on the project; a preview link in every result | Tests call each tool through an in-memory MCP client; invalid input returns readable errors |
| ✅ 4.2 | **Guidance and the `explain_flow` prompt**: authoring guidance in `src/guidance/` (schemas, limits, node kinds, actions, beats, approval steps), served as an MCP prompt and in the tool descriptions | The prompt lists correctly in an MCP client; the guidance is one source the LLM slices can reuse |
| ✅ 4.3 | **Check and render tools**: `check` (voice, checks, contact sheet returned as an image), `render`, `render_status` | A test project goes from `create_project` to an MP4 through tools alone |
| ✅ 4.4 | **IDE setup**: README configuration for Claude Code, Cursor and VS Code; a walkthrough explaining a feature of this repository | A video of an explAIn-it feature made from Claude Code, attached to the PR |
| ✅ 4.5 | **Storytelling guidance**: how to shape the whole story, not only a beat, in `src/guidance/`: who it is for, the one takeaway, a hook in the first few seconds, and a few story shapes to pick from (problem, how it works, outcome; before and after; the happy path, then what goes wrong; the whole system, then one part). The agent agrees the story with the user before writing the beats; served in `get_guide` and the `explain_flow` prompt, and reused by 5.4 | The prompt shows the shapes and the brief step; the example's script follows one shape |
| ✅ 4.6 | **The user approves over MCP**: `set_storyboard` refuses before the graph is approved and `render` before the script is; `approve_gate` over MCP, on the user's word only; `nextStep` in the results of `create_project`, `update_graph` and `set_storyboard`; the guide asks who the video is for and what to remember first; `sources` shows its shape (decision 059) | An agent cannot render a project whose graph and script the user has not approved; tests call each step through an in-memory MCP client, and the render end to end approves first |

## Milestone 5: the assistant

The goal: the chat on the left does the work for the user, from the first
message to the render, with their own key (decision 031). The in-app LLM
is an agent with the same tools MCP agents have, so the app, the IDE and
the path by hand stay one process. Without a key, the chat says so and the
user works by hand or over MCP.

| ID | Slice | Done when |
|---|---|---|
| ✅ 5.1 | **LLM client**: AI SDK with OpenRouter, Anthropic's own API (a Claude key) and OpenAI-compatible providers, structured calls, the repair loop, fixture recording and replay | Tests replay fixtures without a key |
| ✅ 5.2 | **Context**: pasted text and file upload, the 100k-character limit, storing files in `context/` | Oversized context is refused with a clear message |
| ✅ 5.3 | **Graph drafting**, through the chat agent (5.7): chat and context to `graph.json`, shown in the Mermaid view once saved, at most two questions | Fixtures: three described flows give valid graphs |
| ✅ 5.4 | **Script drafting**, through the chat agent (5.7): the story brief first (3.14), for approval, keeping to the project's and the house rules; then graph to scenes and beats, and a suggested title card, validated by the schema, the quick checks and 2.8's story checks, and repaired before the user sees it | Fixtures: the three graphs give valid storyboards |
| ✅ 5.5 | **Edits through chat**: JSON Patches for the graph and the storyboard | Fixtures: "rename X", "add a retry step", "shorten beat 3" |
| ✅ 5.6 | **Layout repair**: check failures the layout engine cannot fix go back to the LLM | A crowded fixture is fixed |
| ✅ 5.7 | **Chat agent**: the in-app LLM calls the same tools as MCP agents, in-process (the graph, the brief, the storyboard, the style, the checks, the render), following the guide with the house rules; it works gate by gate and waits for the user's approval in the chat; the panel follows each change; without a key, the chat points at the panel and Settings | Fixtures: a described flow goes from the first message to an approved graph and script through tools alone |
| ✅ 5.8 | **Checks in the chat**: the quick checks after every script change, the full checks when the Preview gate opens and when a render is asked for; the assistant reports them in plain words, each with a Fix. A fix that changes the user's words is offered first; a layout fix is applied and said. Every fix can be undone | Fixtures: a beat that reads too fast is fixed with one click, then undone |
| ✅ 5.9 | **Fuller drafts**: the graph draft says who the video is for and what to remember; the script draft suggests an end card and a palette when the user asks for them; the guide and prompts keep links off the graph, ask for one concrete example when explaining an idea, and keep the narration from repeating the caption. A draft carries only web addresses the user typed (decision 100) | The fixtures are recorded again, with an idea whose context file plants another link: the end card has the user's link |

## Milestone 6: ship

| ID | Slice | Done when |
|---|---|---|
| ✅ 6.1 | **Docker**: a slim image with Chromium and ffmpeg, volumes for projects and cache, a GHCR publish workflow on tags | `docker run` works on a clean machine |
| ✅ 6.2 | **Examples**: `ci-pipeline` and `checkout`, approved and rendered | All three examples render without a key |
| ✅ 6.3 | **Golden stills in CI**: stills of each example compared against stored images | CI fails on a visual regression |
| ✅ 6.4 | **Docs**: README with a demo video, `docs/ARCHITECTURE.md`, final `CONTRIBUTING.md`, tested models list | A new contributor can run the app from the README alone |
| ✅ 6.5 | **Release v0.1.0**: changelog, tag, image | The release is published: [v0.1.0](https://github.com/bybash/explain-it/releases/tag/v0.1.0), `ghcr.io/bybash/explain-it:0.1.0` pulled with no login and rendering the checkout example |
| ✅ 6.6 | **A smaller image, built faster**: the image leaves out what Node never loads in it (source maps, browser builds, other systems' binaries); Arm builds on GitHub's Arm runner, not emulated; CI renders an example in the image | CI's image job prints the size and renders the checkout example, voice and all, in the image |
| ✅ 6.7 | **Docs PRs skip the image**: CI's image job lists what changed and skips its steps when only docs did (`docs/`, a Markdown file at the top, `LICENSE`), still passing the check `main` requires | A docs-only PR's image check passes in seconds; one that touches code runs it all |
| ✅ 6.8 | **Chrome's headless shell and a minimal ffmpeg** in the image: the Chromium `playwright-core` pins, unhinted text; ffmpeg built from Debian's source with only what is used, each part checked at build time | Every test in the image passes, the golden stills that differ differ only in glyph edges and are made again, and the image is smaller |
| ✅ 6.9 | **Source offer**: `NOTICE.md` offers the source of the image's GPL and LGPL software for three years, and the image records which Debian source its FFmpeg was built from, checked at build time against the FFmpeg built | CI's image job reads the record in the image |
| ✅ 6.10 | **One line to install, one click to connect**: the README's `docker run` line keeps the app running in the background with the projects in `~/explain-it`; a Connect page in the app adds it to Cursor and VS Code by their install links, and gives the line for Claude Code and the config for Claude Desktop; `HOST_PROJECTS_DIR` makes the paths in MCP results the user's own (decision 063) | A developer goes from nothing to an agent that makes a video with one line and one click: the links' configs are tested, and an MCP result names a render's file in the host's folder |
| ✅ 6.11 | **explAIn-it's own ffmpeg on npm**: one package per machine (`@bybash/explain-it-ffmpeg-<platform>-<arch>`, macOS and Linux, Intel and Arm), built in CI from pinned sources with the image's options and checks, published on release tags; the app runs `FFMPEG`, else the installed package, else the PATH's (decision 064) | CI builds all four, installs each as npm would, and the app finds it and passes the ffmpeg tests with it, the render tests too where the runner has Chrome, none skipped |
| ✅ 6.12 | **`npx -y explain-it`**: the app as an npm package, built to JavaScript, with the ffmpeg packages as optional dependencies, rendering with the installed Chrome or else Chrome's headless shell fetched on first use; it starts the app and says where to connect; the README gives two lines, Node or Docker (decision 065) | On a machine with only Node, `npx -y explain-it` renders the example, and the Connect page works: CI installs the packed app in an empty folder on Linux (Intel, and Arm with no Chrome) and macOS, renders the checkout example and checks the web app and MCP answer |
| ✅ 6.13 | **One line on every system**: `explain-it` becomes a launcher with no dependencies, which installs the app (`@bybash/explain-it-app`) into the cache on first run, with the voice engine's GPU fetch turned off, then starts it; so Linux x64 needs no setting | `npx -y explain-it` alone installs and renders the example on Linux x64, Linux Arm and macOS in CI |
| ✅ 6.14 | **A port of explAIn-it's own**: 3000 is the default of Next.js, Create React App, Rails and Grafana, so the app often finds it taken, or an agent connects to another app there. Move `DEFAULT_PORT` to a fixed port few tools use (above 1024, below the systems' temporary ports at 32768, clear of 5000, 5173, 8000, 8080 and 8888; 3975, "EXPL" on a phone keypad, if nothing common uses it), with a decision record; everything that names the address takes it from `DEFAULT_PORT` (the plugin, `.mcp.json`, `.cursor/mcp.json`, the Connect page, the Docker line, the README); the plugin gets a way to use another port: `EXPLAIN_IT_PORT`, which the app reads before `PORT` and the Claude Code plugin reads where Claude Code runs (Cursor's stays on the default; decision 083); the changelog tells people set up on 3000 to connect again | `npx -y @bybash/explain-it` and the Docker line serve on the new port; the plugin and the Connect page reach it, and the plugin reaches an app started with another `EXPLAIN_IT_PORT` |

## Milestone 7: share outputs

The goal: explain a code change, a new feature or an idea where people
already read (Slack, Jira, Notion, a PR), to readers who skip long PRs and
documents. Each output is made from the same project (graph, script,
renderer), so the outputs and the video always agree.

| ID | Slice | Done when |
|---|---|---|
| ✅ 7.1 | **Storyboard strip**: 4 to 8 stills, each with its caption, as one image, built on the contact sheet's page (2.7); exported from MCP and the render gate | The example's strip reads without sound and posts to Slack under 1 MB |
| ✅ 7.2 | **GIF clip**: one scene, at most 15 s, captions burned in, no sound, from the renderer and ffmpeg | A scene of the example plays inline in Slack and in a GitHub comment, under 5 MB |
| ✅ 7.3 | **Diagram export**: the graph as SVG and PNG, plus its Mermaid text (3.4) | The example's diagram pastes into Notion, and its Mermaid draws on GitHub |
| ✅ 7.4 | **TL;DR card and summary**: a title, at most three bullets (what changed, why, what to look at) and a still, as one image; and a short Markdown summary from the script's captions (the summary is there since 7.5: `changeSummary`) | The example gives a card that reads at a glance and a summary for a PR body |
| ✅ 7.5 | **Change explainer over MCP**: an `explain_change` prompt and tool. The agent, which already has the diff, drafts the components a change touches as the graph, then before, after and what to review as the script, and gets the summary and the video back (the GIF and the card are 7.5b) | A pull request in this repository gets its explainer posted by the agent: #105 |
| ✅ 7.5b | **The GIF and the card in the change explainer**: `explain_change` also returns the GIF (7.2) and the TL;DR card (7.4) | A pull request gets the GIF and the card with its summary |
| ✅ 7.6 | **Interactive page**: one self-contained HTML file a render (`explainer.html`) with the player, stepped by the reader: Next, Back, Play, the arrow keys and Space; the narration as text below the stage; a transcript by scene, clicking a step to play it; a link to a step (`#step=n`); both themes; reduced motion; silent (decision 060) | The file opens offline in a browser and plays the example: a browser test opens it from a file with the network blocked and steps it by button, key, transcript and link |
| ✅ 7.6b | **Voice in the interactive page**: the narration alone (no music) as mono AAC in the file, off by default, saying what plays and stopping with it, and the step shown drawn with reduced motion; a size limit in the schema (decision 061) | Stepping plays only that step's lines, and the example's file stays under the limit: a browser test turns the voice on and Next plays it from the step before's rest to the step's own; the example's voice is 0.24 MB of the 4 MiB limit |
| ✅ 7.6c | **The interactive page in the chat**: `show_explainer` shows the page as an MCP App in Claude, Claude Desktop, VS Code and Cursor; the newest render's page, or before a render the project with its cached voice; the data out of the agent's context, fetched by the page where the host drops it; fonts that load under the host's policy; a smaller bar in a chat (decision 062) | The page plays in Cursor's chat: a browser test opens it in a host that passes `_meta`, and in one that drops it and the tool's arguments and keeps app-only tools from the page, as Cursor does |
| 7.6d | **Hosting and embedding the interactive page**: putting the page on a host the user chooses (GitHub Pages, their own site), an `<iframe>` snippet in the outputs and from `explain_change`, and the README's how-to; what Notion (`/embed`) and Confluence (an HTML or iframe macro) do with it, tried and written down. Changes the SPEC's local-only rule for files the user publishes | The self-explainer plays from a public URL, embedded in a Notion page, and the README says what works in Notion and Confluence |
| 7.8 | **A plugin for Cursor and Claude Code**: one package in the open Agent Plugins format (the MCP server's config and a skill: when to make a video, when to show the page, and in Claude Code, publishing the page as a claude.ai artifact) | It installs in both from this repository, and an agent in each makes and shows a video from a one-line ask |
| 7.8b | **The plugin in Cursor, and in each marketplace**: Cursor reads a plugin's `.cursor-plugin/plugin.json`, which `plugin/` lacks, and its own plugins give a remote server as `"type": "http"`, not the open format's `streamable-http`; add that manifest, kept equal to the others by `plugin.test.ts` and checked against Cursor's schema (github.com/cursor/plugins), and the release bump for it; the README's Cursor steps as tried; submit to Cursor's public marketplace (cursor.com/marketplace/publish, reviewed by hand) and Claude Code's; the README's `claude mcp add` gains `--scope user`, as the Connect page has | Cursor lists the plugin installed from this repository (`~/.cursor/plugins/local`, or `cursor-agent plugin marketplace add`) and its agent makes and shows a video; the listings are submitted |

Open questions, settled before the milestone starts:

- **Sharing beyond the machine.** The SPEC keeps everything local, with no
  login. Files (image, GIF, Markdown, an HTML file) fit that. Hosted links,
  link unfurls and Slack or Jira apps would change the SPEC.
- **Trust.** An explainer of a change should say what it covered. Checking
  a video against the source code is a v1 non-goal; `sources` is recorded
  but not checked yet, and that check would back the change explainer.
- **Limits per format** (GIF length, card bullets, strip stills) live in
  the zod schemas, as every other limit does, so the LLM's drafts keep to
  them.

## Milestone 8: vertical video

The goal: a 9:16 video for YouTube Shorts and other phone feeds, from the
same project files. Proposed in #135, split from #134 (by İsa Tanış, whose
code each slice starts from). Landscape output stays identical in each
slice except 8.6, which changes it on purpose.

## Milestone 9: voices in other languages

The goal: narration in the caption's language, not only English. Kokoro
stays the default; a project can name a voice model the user installs.
Proposed and built by İsa Tanış in #133, split after its review.

| ID | Slice | Done when |
|---|---|---|
| ✅ 9.1 | **Supertonic voice models from Hugging Face**: `explain-it voice add <owner/name>[@revision]` installs a model pinned to a commit into `cache/voices/`, refusing private, gated and unknown models; a project's `voice.model` speaks with it; speaking never downloads (decision 073) | Every file's size and hash is checked while it downloads, and over 2 GB is refused; a Turkish line is spoken from an installed model with the network off; Kokoro's cache keys are unchanged |
| 9.2 | **EMA Lightning, for Turkish**: a second model family, with its text normaliser | Its WebAssembly normaliser runs with a time and memory limit, and the decision says plainly that it runs downloaded code; the ported code is listed in `NOTICE.md` |

| ID | Slice | Done when |
|---|---|---|
| ✅ 8.1 | **The format alone**: `output.format: "landscape" \| "vertical"` in the config, the Look tab and `set_style`; every size that follows the frame in `src/schema/stage.ts` (the stage, the safe area's margins, the resolutions' sizes), read by the CSS, the preview, the render, the checks and the interactive page; `angle` keeps its default (decision 067) | A vertical project renders at 1080×1920; `check` measures it against the vertical safe area; the landscape golden stills are unchanged |
| ✅ 8.2 | **Captions and story targets by format**: the cue length, caption sizes, the title card's hold, and the hook and length targets, one entry per format; the authoring guide gives the vertical targets too | A vertical script gets the vertical targets in the guide and in `check` |
| ✅ 8.3 | **A camera that follows the beats**: each beat framed on its nodes and their cards, eased on the timeline so the render stays deterministic; the shot in its own file, not in `player.ts` | The checks measure what shows through the camera's window; a vertical contact sheet reads at phone size |
| ✅ 8.4 | **The vertical column**: a progress bar, the scene title, the step caption and the narration at the top, the scene under them; its CSS scoped to the stage, so nothing leaks into `explainer.html` | The interactive page, in landscape, is unchanged and its step row still takes clicks |
| ✅ 8.5 | **Outputs for vertical**: the interactive page's vertical layout, with nothing drawn twice; the TL;DR card keeps the still's shape; the GIF sized by area | All three outputs of a vertical project look right next to their landscape ones |
| ✅ 8.6 | **H.264 as YouTube asks**, in both formats: High profile, two B-frames, a closed GOP of half the frame rate | The golden stills are made again in the Docker image and looked at; `ffprobe` shows the new settings |
| ✅ 8.7 | **The camera follows the beats in landscape too, when asked**: vertical videos follow each beat with the camera (8.3, decision 069), switched on only for that format (`FOLLOWS` in `player.ts`); a `follow` setting (top-level, as `camera` is keyed by scene) turns it on for landscape, off by default so landscape videos and their golden stills stay as they are; the shot's zoom and margins tuned for 16:9, so a beat of two nodes does not fill the frame; the toggle in the Look tab, `set_style`, the guide, and 4.7/4.8's look questions ("zoom to each step?"); the in-app assistant's LLM fixtures recorded again, as the config schema is in its guide | A landscape example with the camera on: its contact sheet reads, the checks pass through the camera's window, and a golden still guards it; with it off, the landscape golden stills are unchanged |

## Milestone 10: a tray app

The goal: see at a glance whether explAIn-it is running, and start, stop
and open it, without a terminal: an icon in the macOS menu bar, and in the
Windows and Linux trays. Built with Electron, for its reach across systems
and to stay in TypeScript (decided with the user, 2026-12-08); its size
(a Chromium of its own) is the price.

| ID | Slice | Done when |
|---|---|---|
| 10.1 | **The icon and its state**: an Electron tray app that shows running, stopped or rendering (with progress), from the app's API on its port (`EXPLAIN_IT_PORT`); a menu with Open explAIn-it, Connect your agent, the version and Quit | On macOS the icon follows the app being started, stopped and rendering, and Open shows the app in the browser |
| 10.2 | **Start, stop and at login**: Start runs the app as the launcher does (`npx -y openexplain`, its own node and npx), Stop ends it, and Start at login is `service install` and `uninstall` (6.16) | After a restart the icon is there and the app running; Stop and Start work from the menu |
| 10.3 | **Signed, notarized and released**: built for macOS (Intel and Arm), Windows and Linux in CI on a release tag; signed and notarized for macOS (an Apple Developer account), signed for Windows where possible; attached to the GitHub release; updates from the releases | A fresh Mac downloads it, opens it without a warning, and is told of the next release |
| 10.4 | **Windows and Linux trays**: the same menu in the Windows notification area and a Linux tray (AppIndicator), where each system allows | On Windows and on a Linux desktop the icon shows the app's state and starts it |

Open questions, settled in a decision record before 10.1:

- **Where it lives**: a folder of this repository (`tray/`, its own
  package) or a repository of its own; how it shares the port and the
  API's types.
- **Signing**: an Apple Developer account and a Windows certificate are
  the user's to hold; until then, unsigned builds and the warning they get.
- **What it bundles**: the app itself (a full desktop app, no npx), or only
  the tray, starting the app as `npx` does.

## Direction (2026-12-12): spread first

Decided with the user over 2026-12-10 to 12 (decision 090). explAIn-it
grows by people sharing what they make: the format and the player go
where people already read and write (docs, Notion, agent chats), and the
core is published as packages others can build on. The agent plugin in
the marketplaces (7.8, 7.8b) is part of it.

Order: **11**, **12**, **13**, **7.8** and **7.8b**, then **14**; but
**14.3a** to **14.3c** come before what is left of them (agreed 2026-12-23).

## Milestone 11: the `explain` format

The goal: one block of plain text that is both the diagram and the
script, easy to write by hand or with any chatbot, and the thing the
player, the docs plugins and the app all read. Mermaid draws the
diagram; explain-it tells the story.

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

Each `- ` line is a step, with its caption; the quoted line under it is
spoken, and its arrows send flows (adding the edges and the nodes they
name). The grammar is in the SPEC (The `explain` format) and decision 091.

| ID | Slice | Done when |
|---|---|---|
| 11.1 ✅ | **The grammar and its parser**: nodes, edges and their labels, a step per line, its narration, scenes, and the few options a step needs (a callout, a badge, a failure edge); parsed in the core into the graph and the storyboard, with errors that name the line and column; the grammar in the SPEC, its limits from the zod schemas | Test first: the three examples written in the format parse to graphs and storyboards that validate and render; a broken line gets an error naming it; a property test round-trips format → project → format |
| 11.2 ✅ | **The format out**: a project written back as the format, where it can be (and what cannot, said); `explain-it import <file>` and an MCP tool that take it | The examples export, and import again to the same project |
| 11.3 | **The format in the authoring guide** (the prompt for any chatbot is in 20.2; the app's guide and its recordings are left): the guide (and so the in-app assistant and MCP agents) can write it; a "copy the prompt" text for any chatbot, made from the guide, that asks for the format back | A chatbot given the prompt and a description returns a block that parses; the LLM fixtures are recorded again |
| 11.4 ✅ | **Excalidraw in**: an Excalidraw file as a graph, in the core beside Mermaid: shapes as nodes, arrows bound at both ends as edges, the others skipped with a warning naming each; in the app's chat, MCP and `explain-it import` | An Excalidraw drawing of the checkout example imports to its graph |
| 11.5 ✅ | **Arrows that play together** (decision 121): an arrow or a highlight that ends in `[together]` starts with the line above it; the story check counts such arrows as one thing; the guide tells the agents when to use it | In a browser, four arrows of one step are drawn at the same moments, their labels clear of each other, in the time of one; the examples' golden stills do not change |

## Milestone 12: the player, to embed and present

The goal: the interactive page as a small player any page can load, so
explainers live where people read, and the presenter's own screen in a
meeting.

| ID | Slice | Done when |
|---|---|---|
| 12.1 ✅ | **The player as a package**: the interactive page's player (7.6) split out, loading a project (or an `explain` block) into any element, in the reader's browser, no server; `explainer.html` built from it | A plain HTML page with the package and an `explain` block plays it; `explainer.html` is unchanged to a reader |
| 12.2 ✅ | **"Made with explAIn-it"**: a small mark and link in the player, the page and the video's end card, on by default, a setting to turn it off (decision 090) | The mark shows by default in all three and the setting hides it |
| 12.3 ✅ | **Presenter mode**: full screen, Next and Back on the keyboard (and a clicker), the voice off, the narration as speaker notes on a second window if wanted | A step-through is presented full screen from the keyboard; the notes window follows it |
| 12.4 ✅ | **Make your own from this**: a button in the player that opens the project in an app, carried in the link; the app's address is a setting (the local app by default; the online editor since 20.12) | From an embed, the button opens the same explainer in the local app, ready to edit |
| 12.6 ✅ | **What a part is**: the drawer says a part's name and kind and what its author wrote of it (a description, a note for the step, a Read more link), without the step lists; `about:` and `link:` lines in the `explain` format; a host's question button (decision 095); labels wrap to two lines before they shrink; thicker edges and arrowheads | A node with a description and a link shows both; one with neither shows its name and kind alone; a page given `ask` posts the part to its host; long labels read on two lines |
| 12.10 ✅ | **Play browser-authored narration**: the interactive page can take bounded mono PCM WAV, with the media clock driving playback while sound plays (decision 096) | The player accepts a valid embedded recording, rejects an invalid payload, and plays it offline with the existing sound control. Selecting a finished step again with reduced motion restarts its narration and keeps the diagram still |
| 12.8 ✅ | **The narration on the stage**: the interactive page shows a step's narration in the video's narration band on the stage, or under a vertical stage's safe area, instead of in a band below the stage that stays empty on cards (decision 097) | A step's narration shows on the stage in landscape and vertical, a card shows nothing there, and the stage takes the height the band below it had |
| 12.9 ✅ | **A progress row that fills**: the interactive page's segment for the step on screen fills as the step plays, as a story's bar does, and is full at rest | While a step plays its segment is part filled, at rest it is full, played steps stay full and steps ahead empty |
| 12.5 | **The core as packages**: the schemas, the `explain` format, layout and the engine published on npm with a stated public API, so other apps build on them; the dependency rules say what each may import | A sample app outside the repository installs the packages and renders the example |

## Milestone 13: a sketchy isometric theme

The goal: a hand-drawn look, free, that people want to share. The same
isometric geometry, layout, camera and checks; only the drawing changes.

| ID | Slice | Done when |
|---|---|---|
| 13.1 | **Rough strokes**: boxes, edges and areas drawn with rough, hand-drawn strokes from a seeded generator (Rough.js, MIT, takes a seed), so a frame at time t is always the same; a hand-drawn font with an open licence; a theme in the Look tab and `set_style` | An example in the theme renders twice to the same frames; its contact sheet reads; the other themes' golden stills are unchanged |
| 13.2 | **Lines that draw themselves in**: a node's outline and an edge sketched in as they appear, on the timeline | A golden still mid-sketch guards it; seeking in any order gives the same frame |

## Milestone 14: docs plugins

The goal: an `explain` block in the docs people already write plays as
the player.

| ID | Slice | Done when |
|---|---|---|
| 14.1a ✅ | **The player waits for a reader**: `explain-loader.js`, a small script a site puts on every page, which fetches the player only when a story is near (decision 141) | A page whose story is far below asks for no player until the reader scrolls there |
| 14.1b ✅ | **Docusaurus, VitePress and Astro Starlight**: one package, `@openexplain/markdown`, with a plugin for each kind of Markdown they use, renders an `explain-it` fenced block with the player (decision 142) | A sample site of each plays the example from a fenced block |
| 14.2 | **Where embeds work, written down**: Notion's `/embed`, Confluence Cloud (likely a link card without an iframe app), GitHub (the animated SVG of 14.3b, and a link), Slack and Teams (a preview image), tried and in the README | The README's table is tried in each place |
| 14.3a ✅ | **Our logo in the made-with mark**: Dash and the name "explain it", as one logo, after "Made with" on the closing card and the interactive page; Dash as the app's and the plugin's icon (decision 111) | The mark reads in both modes and both formats, on the card and under the controls; the setting still hides it |
| 14.3b ✅ | **The explainer as an animated SVG**: an image that plays in GitHub Markdown, where scripts and iframes do not run. Every render of the video gives the GIF's clip, light and dark, and a still of each for readers who turn motion off, picked by a `<picture>` whose Markdown is given to paste. A strip under the clip always has the made-with mark; `mark` does not remove it. No script, no link and no outside file in it, and every text from a project escaped (decision 113) | Every example's SVG matches the engine's own frames within a tolerance, at each beat and mid-move, in both modes and both formats; a project whose texts hold markup gives an SVG that shows it as text; the clip plays in a README on GitHub, in Chrome, Safari and Firefox |
| 14.3c ✅ | **The image opens the player**: the author gives the address of the interactive page; the image links to it, and its strip has a button: "Play with sound" when that page has the voice, else "Play at your own pace" | The Markdown to paste links the image to the address; the button says what the page offers; without an address there is no button |
| 14.6 ✅ | **A VS Code extension**: a `.explain` file plays beside its text, with mistakes underlined and words coloured, and `explain-it` blocks play in the Markdown preview (decision 143) | In the real VS Code, a story plays beside its file, an edit redraws it on the same step, and a Markdown preview draws a block |

GitHub draws only the diagram kinds it has built in, so an `explain` block
in a README stays text there; drawing it as an image is under Later (14.4
and 14.5).

## Direction (2026-12-19): richer styles and explainers

Agreed with the user. explAIn-it explains any topic that has parts, steps
and a story, not only software, and has more ways to show one. The rules
for everything in Milestones 15 to 19:

- **The interactive page stays light**: one HTML file that plays offline, in
  an embed and on a phone. So no three.js, no pre-rendered 3D, no physics
  engine, and no full-frame blur. A more real isometric comes from light and
  shadow drawn in SVG.
- **One line in the `explain` file** for each new feature, and one control
  in the app that writes the same line.
- **The `explain` file is the source of truth** for the whole project.
- **General use**: no feature that serves a single field.

They are built in number order among themselves, and 17.1 comes before
Milestone 13, which draws through it. Where they go against 12.5,
Milestone 14, 7.8 and 7.8b is not settled yet. Each milestone's syntax
below is a sketch: the slice that adds it settles it in the SPEC, with a
decision record.

## Milestone 15: one `explain` file

The goal: one text file holds a project, its look and sound as well as its
graph and story, and the player can load it directly.

| ID | Slice | Done when |
|---|---|---|
| 15.1 ✅ | **The look and sound in a header**: an optional line for each part of today's config (palette and mode, font, format, voice, captions, music, cards, logo, angle, camera), its limits from the zod schemas; what is left out comes from the default look; files such as a logo are named, and travel beside the block | Test first: the examples with a full header read and write back to the same text and the same config; a block without a header reads as it does today |
| 15.2 | **Folded into 15.3** (2026-12-20): a node placed off the computed layout keeps its place on its line (15.3b); no app drags boxes | See 15.3b |
| 15.3a ✅ | **Changing a look in a text**: the first part of 15.3, for an app's panels: functions in the core that change or remove a block's look lines and a scene's camera, and leave the rest as typed | Random looks over random default looks: the changed text makes the config asked for, and every other line is the same |
| 15.3b ✅ | **Boxes placed by hand, and a graph alone, in a text** (15.2 folded in): `[at x y]` on a node is its place by hand, `layout.json`'s override (decision 101); a block with no scene is a graph without a storyboard; CLI `export` and "Make your own from this" carry the places; no app drags boxes | A project with a box placed by hand exports to a block with `at`, and importing it gives the same layout; random places and graphs alone read and write back to the same text |
| 15.3 ✅ | **The file as the source**: a project keeps its `project.explain`, and the graph, storyboard, config, layout and notes are made from it (decision 102); a node placed off the computed layout carries its place on its line (15.3b); the lock every change takes reads the file in first and writes it after, so the app's panels, MCP and the layout fix write to it; an edit in the file is read in on the next open; a file that does not read refuses other changes; projects made before are moved over on first open; no app drags boxes | An old project opens, is moved over and its graph, storyboard, config and layout files stay byte for byte (so its stills are the same); a panel's or an MCP edit shows in the file, an edit in the file shows in the panel, and a box placed by hand shows as `[at x y]` |
| 15.4 ✅ | **The player reads the header**: a page with the player and a block shows it in the block's own look | A plain HTML page with a block and its header plays in that look, offline |

## Milestone 16: an isometric that is easy to read

A viewer should be able to connect what they read or hear to the drawing
at a glance. Upright names and matching caption colours help viewers
find a node. The camera follows the action by default. The next step
is to make the subject of each beat stand out from its neighbours.

| ID | Slice | Done when |
|---|---|---|
| 16.1 ✅ | **Upright names**: a node's name on an upright tag at its box, as an edge's label is, with the icon on the top face; zone names too | The examples' stills, before and after, in both modes and both formats; no tag covers another or a label |
| 16.2 ✅ | **Scenes fill the frame, and words match the picture**: tighter framing; the narration in full text colour; a node's name in a caption or the narration in that node's colour | The examples' contact sheets, before and after; coloured words meet the theme's contrast |
| 16.3 ✅ | **One subject a beat**: the node a beat is about in full colour, the others quieter; a check that warns when the narration does not name it | The check finds a beat in a test project whose narration names something else; stills |
| 16.4A ✅ | **A shape for each kind, the study**: sixteen objects, thin platforms and directional pulses compared side by side in `dev/objects/` | The study passes its checks in Chrome; the owner approves the designs |
| 16.4B.1 ✅ | **Production object geometry**: the approved objects as engine modules, chosen by kind and icon; the study draws with them, the videos not yet | The study's drawings and the examples' golden stills do not change |
| 16.4B.2 ✅ | **A shape for each kind**, switched on: the scenes draw the objects on thin platforms, with connectors that meet their shapes | A still of every kind, told apart without its name; layout still never overlaps boxes |
| 16.5 ✅ | **Boxes that react**: they rise as they appear, lift as the subject, and press down as a flow arrives | Golden stills mid-move; seeking in any order gives the same frame; still under reduced motion |
| 16.6 ✅ | **Packets and the floor**: a glowing pulse runs along a flow, its label staying beside the line; a wave on the floor where it lands; small arrows inside the line, which meets both platforms, in place of the arrowhead; finished paths stay lit | As 16.5 |
| 16.7 | **Light and shadow**, not built: one light, soft gradients on the faces and shadows were tried in light and dark, and the owner preferred the flat look of 16.4B.2 to 16.6 | Nothing to do |

## Milestone 17: views and directions

The goal: the same project as an isometric or a flat 2D diagram, running
left to right or top to bottom.

| ID | Slice | Done when |
|---|---|---|
| 17.1 | **One place that draws**: an interface for a view (project a point; draw a node, an edge, a zone and the floor), with today's isometric behind it; an app built on the packages (12.5) can add its own | The golden stills are unchanged; a test adds a small view from outside the engine |
| 17.2 | **Direction**: flows run right or down; a vertical video runs down unless set | The examples in both directions, in both formats; an existing project's layout is unchanged |
| 17.3 | **The flat 2D view**: nodes as cards, with right-angle edges. Changes the SPEC's "Flat 2D style" non-goal and decision 090's order | The examples in the flat view, in both directions and both modes, pass the checks |
| 17.4 | **A budget for the interactive page**: a limit on its size and a check that it plays smoothly on a slow device, which every later look must pass | CI fails when a test page goes over the limit |

## Milestone 18: scene moves and big nodes

The goal: scenes that flow into each other instead of fading, and a closer
look at one part.

| ID | Slice | Done when |
|---|---|---|
| 18.1 | **Shared nodes move**: a node in both scenes slides to its new place as the others fade; a `moves` setting, with today's crossfade as a choice | Seeking in any order gives the same frame; a golden still mid-move; a crossfade under reduced motion |
| 18.2 | **The camera travels**: scenes lie in one world and the camera goes from one to the next | As 18.1 |
| 18.3 | **Carried by a line, and pushed through**: the camera follows an edge out of one scene into the next, or zooms into a node to reach it | As 18.1 |
| 18.4 | **`focus`**: one node fills the frame as a large card, with its neighbours small beside it; the card can turn over to show why, or a number | An example beat in both views and both formats |
| 18.5 | **`open`**: zoom into a part, which opens into its own diagram. Needs a design session first | Decided in the design session |

## Milestone 19: for any topic

The goal: someone explaining a loan approval or the water cycle is as well
served as someone explaining a checkout.

| ID | Slice | Done when |
|---|---|---|
| 19.1 | **Plain words**: kinds of node that fit any topic, beside today's; prompts and the authoring guide that do not assume software; three examples from other fields | The LLM fixtures are recorded again; a description from each field drafts a graph and a script that pass the checks |
| 19.2 | **Numbers on screen**: counters, and edges that carry an amount and are as thick as it is large | An example with both; the numbers at time `t` are always the same |
| 19.3 | **Charts**: a bar or line chart drawn beat by beat | An example scene; its golden still |
| 19.4 | **A timeline**: a scene whose steps lie along time | An example scene; its golden still |
| 19.5 | **Questions in the interactive page**: the player stops at a question and shows the answer on Next | A browser test answers one by keyboard; the video leaves questions out |

## Milestone 20: write it and play it, without the app

The goal: a person or a coding agent writes one `.explain` file, checks it
and plays it in seconds, with nothing big to install. The app stays for
voice, video and the gates.

| ID | Slice | Done when |
|---|---|---|
| 20.1 ✅ | **One name for the block**: `explain-it` after a Markdown fence, and `text/vnd.explain-it` on a page's `<script>` (decision 133) | The player plays a block under the new type, and every documented block reads |
| 20.2 ✅ | **The format on one page**: `docs/format.md` with the grammar, a version, an example, the security notes, a prompt for any chatbot (from 11.3) and files that must pass or fail | Every example and test file runs in CI |
| 20.3 ✅ | **`check`, `play` and `link`** in the launcher, for a `.explain` file, with no app installed; `play --watch` shows each change | From an empty folder, a file becomes a playing page without the app |
| 20.4 ✅ | **The skill around the file**: write, check, play; a comment at the top of a new file that says how to play it; `openexplain init` for `AGENTS.md` | The comment stays through import, an edit in the app and export |
| 20.5 ✅ | **Published as openexplain**: the repository, the packages and the command, in place of `bybash` (decision 137) | Nothing we ship or tell people to run names the old packages, but for a note that they moved |
| 20.6 ✅ | **Said by what it does**: the npm packages, the agent plugin and the image describe writing and playing a `.explain` file, not making a video, and the npm packages have keywords | A search for a diagram or a walkthrough can find the packages, and each one says what it is |
| 20.7 ✅ | **`edit`**: a `.explain` file opens as a copy in the online editor, under its own name, and comes back with Save as .explain (decision 138) | From a file, one command opens it in the editor, a long one and one with a mistake too |
| 20.8 ✅ | **`openexplain mcp`**: the format, a check and the player in the chat, as an MCP server an agent starts itself, with no app (decision 139) | The built package's server plays a story in a chat's frame, under the chat's own policy |
| 20.9 ✅ | **A player that leaves its page leaves nothing behind**: it stops, and lets go of the window, so a site that changes pages without loading keeps none (decision 140) | A player removed while it plays is swept from the browser's memory |
| 20.10 ✅ | **The plugin plays a story in the chat**: it brings the server of `openexplain mcp`, beside the app's, and the skill says when to use it | With the plugin installed and no app running, an agent checks and shows a story |
| 20.11 ✅ | **The local editors, removed**: the app keeps voice, look, preview and video; its graph and script change in the chat, in the text file, or in the online editor, and an edited file is brought back (decision 144) | A new project takes a `.explain` file, an edited copy replaces a project's own, and one with a mistake changes nothing |
| 20.12 ✅ | **Compact player controls**: one frame around the picture and a low, quiet bar, Play the size of its neighbours and in the text's colour (decision 145); "Make your own from this" opens the online editor by default (decision 146) | At a docs page's width the controls add 41 px around the picture, where they added 112, every button keeps its name, key and tip, and each works by keyboard and by touch |

## Feedback (2026-11-24)

From using the app after 5.7, in the user's words where possible. Built
as three pull requests (decision 037) and one fix (decision 035).

**The video**

- ✅ Scene 2 of a video went semi-transparent: `dim` only ever faded out.
  Fixed: a dim is now its beat's focus (decision 035).

**The Graph gate**

- ✅ The Mermaid text and the drawn graph are one view with a toggle icon
  button, and the diagram opens full screen, with zoom.
- ✅ "Approve and go to …" is at the top right, at every gate.
- ✅ The assistant's graph shows in the viewer, not as text in its reply.

**The chat**

- ✅ Replies show as Markdown. Writing stays plain text: a rich editor
  (Milkdown) was weighed and left out (decision 037).
- ✅ Chat, Split or Panel: the chat alone on the page, beside the gate's
  panel, or the panel alone.
- ✅ Replies are short: the panel shows the files, so the assistant does not
  paste the graph or the script.

## Feedback (2026-11-26)

From watching a one-scene video (a small neural network) in the Preview
gate, in the user's words where possible. The first three are slice 3.16
(decision 044); the angle and the beat list are not placed yet.

**The video**

- ✅ When there is only one scene, the scene label needs no number: "How
  neurons form a network", not "1 · How neurons form a network".
- ✅ The title card stays on screen too long. Make it a little shorter, or let
  the user set how long it stays (a card setting in the Style gate).
- ✅ A camera the user can set: zoom in a little and move the graph left,
  right, up and down, so a graph fills the frame. In the neuron video the
  beat's title sits at the top left and the graph leaves space to the right
  and at the top; zoomed and moved, the graph could be larger.
- ✅ Another angle as an option: "about 60°" could fit a 16:9 frame better
  than isometric and leave room to zoom in. Slice 3.18: wide draws the floor
  as from 25° above it (60° from the vertical is 30°), which fits a 16:9
  frame better when the frame's height is what limits a layout; high is
  there for tall layouts (decision 047).
- ✅ Or keep the angle and use the empty left side for the beat titles, listed
  from top to bottom: the current beat's title solid, the ones before it
  semi-dimmed. Slice 3.19 (decision 048).

## Feedback (2026-11-27)

From watching the examples rendered in 6.2.

- ✅ A badge looked like an edge's label: badges are tags now (3.17).
- ✅ Arrowheads were hidden behind the boxes they point at (3.17).
- ✅ Badges and zone labels did not fade with a dim: fixed in #87 (decision
  042), which the 6.2 videos had not yet included.

## Feedback (2026-11-27, later)

- ✅ With the wide angle, the titles at the top hold the scene down from a
  bigger zoom, and a step caption cannot break onto a second line: titles
  can go in the bottom-left corner, two lines for the step caption; at the
  top the step band takes two lines when a caption needs them; the camera
  zooms to 3× (3.20).
- ✅ The beat list as an option: there since 3.19, and it rises from the
  bottom-left corner when the titles are there (3.20).
- ✅ A model selection for the chat, with Claude, Gemini, GPT and other
  models (3.22).

### Not placed yet, from 3.22

- The list is written by hand from OpenRouter's catalogue (2026-11-27), so a
  model it names can be retired; nothing checks it. Listing the endpoint's
  own models (OpenRouter's `/models`) would keep it current, at the cost of a
  call and a very long list.
- The model is one setting for the whole app, not per project or per chat.
- The chat's picker cuts a long note at a narrow column's edge.
- The chat reads the model when it opens, so a change in Settings in another
  tab shows there only once the chat opens again.

## Feedback (2026-11-30)

- ✅ The music repeated too much: each mood looped four chords with one
  pattern, every 9 to 32 s. It develops now, in sections that follow the
  scenes (2.9).

## Feedback (2026-12-02)

From a first run of the 0.1.3 image with Claude Code:

- ✅ Asked for a video, the agent asked nothing and went straight from the
  graph to the render, though the guide says to wait. The server now holds
  it to the graph and script gates (4.6).
- ✅ `sources` came as one object with a list of files; the error did not
  show the shape. It does now (4.6).
- The first scene was mostly empty grid: one zone held every node. Not
  placed yet, below.

## Feedback (2026-12-03)

From the self-explainer's page on the maintainer's site:

- ✅ On a big window the page sat small at the top. It now fills the
  window, in the middle, and has a full-screen button (and F).
- ✅ In a narrow card (about 330 px) the step's number ran under the
  buttons. A narrow or short page now gets the smaller bar.
- ✅ A phone held sideways hid the controls below the stage. The stage
  now fits the height too.

## Feedback (2026-12-07)

From a first run of 0.5.0 installed with `npx -y @bybash/explain-it`, from
Cursor and the Claude Code CLI. Built in this order, one pull request
each, stacked.

| ID | Slice | Done when |
|---|---|---|
| ✅ 3.23 | **One event stream per browser**: every panel opened its own `EventSource`, and Chrome allows six open connections to one host across all tabs, so with two tabs open a reload or the graph's request waited forever. One stream per tab, shared by its panels, and one between tabs (a tab leads and passes events on) | Three tabs of a project stay live, and a reload loads at once: a browser test |
| ✅ 3.24 | **A render moves the project to Render**: over MCP a render needs only the graph and the script approved, but the app showed the Render gate only after Style and Preview, so a project rendered from the IDE stayed at Style; a render that finishes moves the project to the Render gate (files arriving move it forward, never back) | A project rendered over MCP opens on its Render gate with its files |
| ✅ 4.7 | **The agent asks about the look**: after the script, one step asks the palette, the font, the logo, the voice and music, the title and end cards and the format, each with choices and a suggestion, listed in `approve_gate`'s result for the script, and `render` waits for the answers; the guide and the skill tell the agent to ask with its own question tool (or a numbered list); the server asking itself, with MCP elicitation, needs sessions on `/mcp` and is 4.7b; what the project or the user already decided is not asked again, and a default look in Settings carries over between projects | A project made over MCP is asked about its look before the render, once, and a second project starts from the default look |
| ✅ 4.7b | **The server asks itself (MCP elicitation)**: `/mcp` keeps sessions (an `Mcp-Session-Id`, a GET stream, DELETE), so a tool can ask the user mid-call; after the script, the server asks 4.7's questions as an elicitation form (each a list of choices), where the client says it supports elicitation, and saves the answers as `set_style` with `lookChosen` would; clients without it keep 4.7's questions in `nextStep` | In a client with elicitation, approving the script shows the form, and the answers are in `config.json`; a client without it is asked as before |
| ✅ 3.25 | **The app beside an IDE**: a project made over MCP (`origin: "mcp"`) opens on the Panel view, the chat a click away; the app gets a favicon | A project from the IDE opens without the chat; the tab shows the icon |
| ✅ 6.15 | **The terminal says what happens**: a line when a project is made, a gate approved, a render starts, moves on and ends (with its folder), and for each error | A render over MCP shows its lines in the terminal |
| 6.16 | **The launcher, after a restart and with a stricter npm**: the launcher approves the install scripts the app needs (`onnxruntime-node`, `sharp`, `protobufjs`), so npm's `allowScripts` warning goes and a later npm that blocks them still installs a working app; `explain-it service install` starts explAIn-it at login (launchd on macOS, systemd on Linux) and `service uninstall` stops that; where the deprecated `boolean` comes from, and whether it can go | After a restart the app is running; the install prints no `allowScripts` warning |
| 6.17 | **`explain-it status`**: says whether explAIn-it is running, on which address and port, which version, and whether it starts at login (`service install`); exits 0 when running, 1 when not, so a script or the tray app (Milestone 10) can ask too | Run with the app up and down, and with a service installed, it says each right; `--json` gives the same for a program |
| ✅ 7.9 | **A smaller video to share**: the video is CRF 18 with a keyframe every half second (8.6, as YouTube asks), about 3 Mbit/s at 1080p for a video of mostly still diagrams (44 MB for 2 minutes); keep that one for uploading, and make the one to share smaller (a higher CRF, a keyframe every 2 s, tuned for animation), measured on a real project first (built as one encoding for every video, as YouTube encodes uploads again: decision 082) | The shared video of the 2-minute project is several times smaller and looks the same at a glance (2.2 to 2.8 times; the same to the eye, SSIM 0.999) |
| 7.10 | **The soundtrack as M4A**: `audio.wav`, the uncompressed mix (16-bit, 48 kHz, decision 015), is about 12.5 MB for 2 minutes; save it as `audio.m4a`, the AAC track copied out of the video with no new encode (the same sound, about 1/8 of the size), everywhere it is named (the render gate, `render_status`, `explain_change`, SPEC); the WAV stays the mix's working file and is not kept | A render's soundtrack is `audio.m4a`, byte-for-byte the video's audio track, and no `audio.wav` is left in its folder |
| 4.8 | **A look picker in the chat**: an MCP App, like `show_explainer`, with the palettes as swatches, the music to listen to and a logo to drop, where the chat draws MCP Apps | The look is chosen in Cursor's chat from the picker |

Then 7.8b (the plugin in Cursor) and 6.14 (a port of explAIn-it's own).
Not tried yet: Claude Code Desktop, and the plugin in Cursor.

## Feedback (2026-12-09)

From watching and embedding renders (the video and `explainer.html` both
work embedded in a Notion page).

| ID | Slice | Done when |
|---|---|---|
| ✅ 2.10 | **A card stays long enough to read**: a beat with a callout or a card holds at least its reading time (about 250 words a minute plus a second, as the title card holds by its text), waiting when the narration is shorter and changing nothing when it is longer; the reading-speed check flags a callout that cannot be held, by its beat | A beat whose callout has more words than its line can say is held until the callout reads, and the check names one that is still too fast |
| ✅ 7.6e | **Click a node or an edge to learn more**, in the interactive page: on hover a node lifts with a shadow and an edge's flow runs, so they read as clickable; a click opens a drawer about the part: what it is, what it does in the beat shown (its role changes from beat to beat), and the beats it appears in, each a link to step there; reachable by keyboard and screen reader. The words come first from what the project has (labels, the captions and narration that name the part, its source files), then, optionally, from an LLM: a short note per node and edge, and per beat, written by the in-app assistant or the agent over MCP into the project (`notes.json`, checked as any file, edited at the Script gate); the page carries them, still one file that opens offline | In the example's page every node and edge opens its drawer with what it does in the beat shown; with notes written, the drawer shows them; the page still opens offline from a file |
| ✅ 7.6g | **A short note on every box** (decision 118): an agent over MCP writes one for each node by default, at most 140 characters, and `get_project` gives them back; a tip in the interactive page says the boxes can be clicked | A project made over MCP is told to write its notes before its render, and a note too long is refused; the tip shows once the page rests on a step, covers nothing drawn, and goes when a box is opened |
| ✅ 7.6i | **Details at the box, the transcript under the player** (decision 119): neither takes from the player's size; the details are a block in the box's colour that covers no callout or words; the transcript is a row, left to right; each opens and closes on its own | In the browser, every box of every step of the example opens its details at the box, on the stage and over no words, and the player is the same size before and after; on a phone both are under it |
| ✅ 7.6h | **The code behind a box, and whether it exists yet** (decision 122): up to three functions a node, each its class and signature, trimmed to a line and opened by a click, and a status, new, changed, removed or proposed; in `notes.json` and the `explain` block | A page of a proposal shows its new functions as suggested code; a long signature opens in full by pointer and by keyboard |
| ✅ 7.6j | **A status on the picture** (decision 131): the word New, Changed, Removed or Proposed on the node's name tag, and bands on a proposed node's floor, in the video, the interactive page, the app's preview and every picture | Every example with a status on each node has no name over another, wide and upright; without one, every still is as it was, to the byte |
| ✅ 7.6k | **Code and a status on an arrow** (decision 132): both fields of a node, in `notes.json`, the `explain` block and the arrow's details; on the picture, the word on its label and a dashed line for one that is only proposed | Every example with a status on each node and arrow has no name or label over another, wide and upright; each small arrow of a dashed line stays on a dash at every moment; without a status, every still is as it was, to the byte |

## Feedback (2026-12-10)

Releases are cut by hand today (the `explain-it-release` skill): bump the
version in six files, write the CHANGELOG, open and merge a release PR, tag,
and watch npm and Docker publish from the tag.

| ID | Slice | Done when |
|---|---|---|
| ✅ 6.18 | **Release on merge**: a GitHub Actions workflow keeps a release PR open (release-please, or the same done in our own script): each merge of a pull request that needs a release, by its Conventional Commit title (`feat`, `fix`, `perf`, or a breaking `!`), updates it; `docs`, `test`, `chore`, `ci` and `refactor` merges leave it alone. Before 1.0 a `feat` bumps the minor and anything else the patch, as the skill does. The PR bumps what the skill bumps (`package.json`, the lock file's two root versions by hand, `src/version.ts`, the three `plugin.json`) and drafts the CHANGELOG section from the merged titles, to be rewritten for people who use the app before merging. Merging it tags `vX.Y.Z` and makes the GitHub release; the tag starts `npm.yml` and `docker.yml` as now, which needs a GitHub App token or a fine-grained PAT, as a tag pushed with the workflow's own `GITHUB_TOKEN` starts no other workflow. Free: GitHub Actions' standard runners cost nothing on a public repository. The decision record says whether to keep the release PR as the human step or release on every such merge | Merging a `feat` PR opens or updates the release PR with the next version; a docs-only merge changes nothing; merging the release PR publishes to npm and Docker and makes the GitHub release with no hand step; the `explain-it-release` skill shrinks to reviewing the release PR |

## Feedback (2026-12-23)

From using the MCP server every day: the look form was long and some clients
drew it badly, and two approvals made a quick explainer slow.

| ID | Slice | Done when |
|---|---|---|
| ✅ 4.9 | **Ask less over MCP**: no approvals unless the user's defaults ask for them, three questions at most (a page or a video, the sound, the voice), the interactive page alone without a video render, and defaults kept from the chat or Settings (decision 112) | With defaults set, an agent makes a page from a flow with no question; without them it asks only what the request left open |

## Feedback (2026-12-24)

The local app kept its first look while the website, the hosted editor and
the player moved to Paper Studio, and its pages had grown long: the Script
gate of the OAuth example was 5,600 pixels tall.

| ID | Slice | Done when |
|---|---|---|
| ✅ 3.26 | **The app in Paper Studio: shell, Home, Settings, Connect**: the colours, type and shapes as tokens, light or dark as the system or as chosen; a menu beside the page; projects as cards with a search; the settings a part at a time (decision 115) | Every page in the new colours, light and dark, and on a phone; `web-e2e` finds a project, keeps a theme and opens a part of the settings by its address |
| ✅ 3.27 | **The project page: Graph and Script**: the picture large in the middle, the chat and the editing in one panel beside it, the beats in a strip under the player, one beat edited at a time, and a warning before unsaved edits are lost (decision 116) | The Script gate fits a window at 1280 × 800, with the player in view while a beat is edited |
| ✅ 3.28 | **Style, Preview and Render in the same frame**: the player in view while the style changes, its settings in groups (decision 120), the checks beside the player, the page and the video first among the downloads | The Style gate changes a setting with the player in view; the downloads are grouped |

## Feedback (2026-12-26)

Heard without the captions, or read as subtitles, a drafted video lost its
story: the guide told the narration never to say what the caption says, so
"Add salt and whisk" was narrated as "A pinch is plenty".

| ID | Slice | Done when |
|---|---|---|
| ✅ 5.10 | **Narration that stands alone**: each line says its beat's step before it adds to it, and follows from the line before; the guide and its worked example show it | The fixtures are recorded again, and the drafted scripts' lines tell every step when read alone, without captions |
| ✅ 5.11 | **Narration styles** (decision 124): Simple, Story, Detailed or Technical in the brief, each with its voice and its length | One flow drafted in each style sounds different and keeps to its style's length |
| ✅ 5.12 | **What a prompt cannot change** (decision 125): a file cannot pose as the user, edits and the assistant's saves add no link the user did not type, and no text adds a line to an `explain` block | The planted instructions in the tests change nothing, in code, whatever the model answers |

## Feedback (2026-12-28)

A callout showed only while its beat played: a reader who stepped to it, or
an author who had just written it, looked at a picture without it.

| ID | Slice | Done when |
|---|---|---|
| ✅ 12.11 | **A step at rest keeps its words** (decision 126): the interactive page keeps a step's caption and callouts on screen where it rests, and fades them as it plays on; the video is unchanged | A link to a step with a callout opens with the callout on screen, and so does playing to it; the golden stills are the same |
| ✅ 12.12 | **Anything can start together** (decision 127): `[together]` also ends a `show`, a `callout`, a `badge` or a `dim all but`, in groups of any size; the checks advise against more than four at once | A node, an arrow, a callout and a badge of one step come up at the same moment in a browser; every script without the mark plays as before |
| ✅ 12.13 | **Mermaid from real docs** (decision 128): ids in capitals, long labels, HTML in labels and arrows to whole groups read, with notes, where they were refused | Fixtures in the shapes real diagrams have read, write back and read the same; the 37 public flowcharts that all failed are tried again |
| ✅ 12.14 | **The colours of a new diagram** (decision 129): an imported Mermaid diagram is coloured by its groups, else by its author's fills, and a box named for a database or a person is one | Real diagrams with groups or colours come in with more than one colour, and a graph that exists does not change |
| ✅ 12.15 | **Excalidraw from real life** (decision 130): a drawing is read by where things are: text on a shape names it, an arrow joins the nearest shape, and a shape around others is a group | Drawings from public repositories come in with their own names, arrows and groups, and what is attached still wins |
| ✅ 12.16 | **Colours and kinds for a drawing** (decisions 129 and 130): an Excalidraw drawing is coloured by its groups, and a shape named for a database or a person is one, with the code Mermaid uses | A drawing with groups comes in with more than one colour, and Redis is a database |

## Carried over

### From 20.11

- **The online editor does not write back by itself**: its file is saved, then brought back by hand.
- **Publish comes before Save as .explain** in the online editor, which the app's text has to explain.
- **The server's Mermaid reader** (`src/server/mermaid.ts`, its worker, and jsdom in the app's package) has no caller but its tests: move it beside them, and make the app lighter.
- **Hints beside a beat while it is written** (too fast to read, a hook too long) are in the checks alone now.
- **A file changed on disk shows when the page is loaded again**, not as it is saved.

### From 14.6

- **Not in the marketplaces yet**: its owner makes the publisher `openexplain` in each, then publishes (docs/RELEASING.md).
- **Tried in VS Code on a Mac alone**, by a script that drives it. Not in Cursor, on Windows or on Linux, and that script is not in CI.
- **Mistakes in a Markdown block** show in the preview, not under the text.
- **vscode.dev**: it needs a build for the browser.
- **The preview follows the player's step, not the text cursor.**

### From 14.1b

- **The sample sites are not in CI**: the engines are, each with a test. The three sites were built and opened by hand.
- **A player in a dark docs page is light** unless its story says `palette: …, dark`: it does not follow the site's switch.
- **The page moves when a story's text becomes the player**, which is a different height.

### From 20.8

- **The MCP Registry**: `server.json` is ready; its owner signs in and publishes it after that release.
- **Tried by hand in the real chats** (Cursor, VS Code, Claude Desktop): a test chat stands in for them.
- **A lighter player**: the page a chat loads is 2.4 MB.

### From 20.7

- **Saving to the same file** from the editor, where the browser can (Chrome and Edge).
- **The local app has no page for `edit`**: with `EXPLAIN_IT_APP_URL` naming it, the command opens its home.

### From 20.5

- **Two descriptions still say `explain-it voice add`**, in
  `src/schema/voice-model.ts`: the assistant's recorded answers are keyed by
  their words. Change them with the next recording.

### From 20.4

- **The trial again**: ten everyday requests, each in a project that has never
  seen explain-it, with Claude Code, Codex and Cursor.
- **The other agents' instruction files**: `init` writes `AGENTS.md` alone.

### From 20.3

- **`play` with a logo or another font**: the page has neither; put their files
  in it as data, as `explainer.html` does.
- **`play --watch` goes back to the first step** at each change; stay on the step.
- **Advice in `check`**: the story checks (a hook, one thing a step) need only the core, so `check`
  could give them for a file too.
- **A smaller player**: `play` puts 2.4 MB in each page.
- **`play --watch` on Windows** was not tried.

### From 12.15

- **A name under an icon**, or beside a drawn cylinder, does not name it.
- **An arrow that ends more than 20 pixels short** is left out, and so is the
  text that lies along an arrow without being attached to it.
- **The numbers of the steps** are left out; they could give the script its
  order.
- **A drawing over 36 nodes** is refused.
- **A new cloud test** with `fixtures/by-position.excalidraw`, with the next pin.

### From 12.14

- **The hosted app reads Mermaid's database with a copy of its own**: with the
  next core it calls `readMermaidDb`, and passes `fillsKept` to
  `ignoredLines`.
- **An author's red** is not matched to a red in the palette: categories are
  given in order. `red` and `#f00` count as two colours.

### From 12.13

Found by bringing in 48 Mermaid diagrams and 19 Excalidraw drawings from
public repositories:

- **The same note or error for many parts** should be one line. A diagram with
  a style on each node has a note for each.
- **Sequence diagrams** (and state, class and entity ones) are refused. A
  sequence diagram's messages are already in order.
- **A shape newer than the first ones** (`cyl`) is a service, though it means
  a database, and an icon in a label (`fa:fa-user`) stays as text.
- **Two long paths can be cut to the same name**
  (`:features:basket-page:ui` and `:features:basket-page:data`): their ends
  would tell them apart.
- **Diagrams over 36 nodes** are refused, also when the nodes that stand for
  groups take one past it; the error does not say that they count.
- **The first script** says "X to Y" for each arrow.
- **A Markdown file** with a diagram in it cannot be opened.
- **A name that starts with `# `, `- `, `//` or three backticks** does not
  read back from an `explain` block.

### From 5.10

- An edit asked for in the chat ("add ten beats") is not held to 30 s and
  3 minutes; only a draft is sent back for its length.
- "Names what it shows" knows a label by all of it or its last word, so a
  line about "the pan" is sent back when the box is "Pan on low heat". Its
  first noun should count too.

### From 11.5

- Nothing can start a moment after another: only with it, or once it is over.

### From 3.26

- The product's name in the app's older texts (the chat, the notes on the
  Connect page) is `explAIn-it`; its new texts say `explain-it`, and the
  tab's title `explain it`, as the logo does.

### From 3.27

- A gate approved over MCP while its form here has edits not saved still
  moves an open page on, and drops them.
- The settings page does not ask before unsaved changes are lost.
- A script saved elsewhere while this page has edits is not said, as it is for
  the graph: saving here replaces it.

### From the player's new look (decision 114)

- The speaker notes window stays empty if it is reloaded where the page
  writes in it directly (a page opened as a file, or on a host of its own).
  Closing it and opening it again fills it.

### From 14.3c

- **The pictures again without the video.** The address of the interactive
  page is often known only once a first render has made the page, and setting
  it then takes another whole render. The pictures alone need a second or two.

### From 14.3b

- An uploaded SVG logo with neither a size nor a `viewBox` is drawn beside
  its corner in the pictures for GitHub.
- A caption that is one unbroken word, wider than its box, runs past the box
  in the pictures; the video cuts it.

### From 4.9

- **The app's Render gate always makes the video.** The API could take `make`
  as `render` does over MCP, and the form offer the page alone.
- **A GIF without a whole video**, for a pull request: the clip is cut from
  the video today. The animated SVG (14.3b) may take its place: it needs
  Chrome for a second or two, but no video, and is made with the video only.
- **MCP sessions** (decision 080) no longer carry forms. They stay for clients
  that open one; whether they earn their keep is open.

### From 16.6

- A zone's name does not keep clear of the lines: in the checkout example's
  exported diagram one runs over "Our shop", as it did before.

### From 16.4B.2

- Lines a moved node left without a saved route (`fallbackRoute`) do not
  look for a way round the objects between their ends, as before.

### From 16.1

- Check the CI pipeline example when changing angles with a manual zoom.
  In wide landscape the platform and staging leave the safe area. In high
  vertical the last staging badge still overlaps the registry.

### For later, from 15.3

- **Keep comments through graph and story edits**: a change from a panel
  or MCP writes the graph and the story again under the header as typed,
  so comments typed there are lost; edit them line by line, as
  `changeLook` does for the header.
- **Show a hand edit at once**: the file is read in on the next open or
  change; the server could watch it and tell the open app.
- **The file in the app**: a text view of `project.explain`, beside the
  panels, that saves to it.
- **Tell agents about the file**: the MCP guide and `import_explain`'s
  description still speak of the JSON files; saying that `project.explain`
  is the source changes the in-app assistant's prompt, so its LLM fixtures
  are recorded again in a batch of their own.
- **Folders that are not a project's name**: the CLI reads the file in
  only for a folder named as a project is (a slug).
- **Shrink a migration's comments**: the `//` lines that name what read
  back differently stay until the user deletes them.

### Not placed yet, from 12.1

- **In an element, the page's other parts**: presenting and the speaker
  notes, a link to a step (`#step=`), the host's question button (decision
  095), and loading a block from a URL.
- **A block's voice**: a block has no recording, so its narration shows
  as text only.
- **A module build** for pages that bundle their scripts.
- **The size**: 2.4 MB, 0.8 MB gzipped, mostly elkjs; layout could load on
  demand if pages ask for less.
- **An element taken off the page keeps its listeners** on the document
  (full screen, leaving the page) until the page closes; a page that makes
  and drops many players would want them removed on disconnect.
- **Page or element, asked in many places**: `mount.ts` checks
  `place.page` for the title, the address, the keys and presenting. Each
  item above that comes to elements adds one; small behaviours on `Place`
  would gather them.
- **The window's width rules twice**: `player.css` repeats the page's
  narrow-width rules for the element's width. Container queries in
  `explainer.css` could serve both, once the page's stills are compared.

### Not placed yet, from 12.2

- **A video with no closing card has no mark**: one that ends on its last
  scene has nowhere to put it without covering the scene.

### Not placed yet, from the prompt cache

- **Claude's own API is not asked to cache**: only calls through OpenRouter
  send `cache_control`. With an Anthropic key, the system prompt would need
  a cache point of its own (the Anthropic provider's `cacheControl` option).

### Not placed yet, from the 0.8.0 release

- **The look picker test (4.8) fails on the Intel Mac runner**: after
  Save, its end-card error never shows there, three runs in a row, and it
  could not be reproduced on Apple silicon. The npm workflow's package
  jobs now leave it out (CI's Linux run keeps it). Find the cause with a
  failure dump on that runner, then let the package jobs run it again.

### For the cards, from 5.9

- **A link typed by hand is checked less**: `EndCardSchema` takes any http or
  https address, so also `https://google.com@evil.example`, look-alike
  letters and hidden characters. Hold it, and the `explain` file's `end
  link`, to the rules in `src/llm/links.ts`.
- **The app's assistant can save a link the user typed without asking**: code
  keeps out any other (decision 125), but only its instructions tell it to
  show the address and wait for a yes.
- **An edit cannot change a card**: "put a QR code on the end card" asked of
  `edit_script` reaches only the script.

### For 15.3, from 15.3a

- **Nothing calls `changeLook` and `removeLook` yet**: the app's panels
  still write `config.json`.

### For 15.3, from 15.1

- **An exported block in the app**: the app imports a pasted block or a
  link with its look, but has no button that exports one; only the CLI
  does. Once the file is the source, the app shows and saves it.
- **A logo over MCP or in the app**: text alone brings no files, so a logo
  a block names is left out with a note (in the app, only in the server's
  terminal). The app could ask for the file.
- **The AI does not write these lines**: no prompt or guide names them, so
  no recording changed.

### Not placed yet, from 15.1 and 15.4

- **"Make your own from this" carries no look**: the link's block opens in
  the reader's own default look, as before. Carrying it changes every
  interactive page's link and the app's import, so it was left out of 15.4
  (the player).
- **Fonts from a CDN on another site** need the CDN to allow them (CORS):
  jsDelivr and unpkg do. The tests serve the page and the script from one
  local server.

### Not placed yet, from 11.1, 11.2 and 11.4

- **Some labels cannot be written as they are**: a label with `->`, or a
  label, title or caption starting with `#`, `//`, a code fence, `- ` or a
  keyword (`show`, `badge`, `title:`); a graph title that is a kind
  (`service`); a spoken line or notes with a line break or spaces at
  either end. `explain-it export` names each one; a way to quote them
  would let the format carry them.
- **An edge's made id is not remade** when a later declaration gives one
  of its nodes an id (`A -> DB`, then `DB: database [id store]` keeps
  `a_to_db`). The project reads the same; only the written text adds the
  id.
- **The app imports a block only from a link** (12.4): the Graph gate
  could take a pasted block or an Excalidraw drawing (11.4 asked for the
  drawing in the app's chat), and the render's files could include the
  block. The CLI and MCP have them. `explain-it import` writes the
  folder without telling a running app (it shows the project once its
  list reloads) and records the project as made in the app
  (`origin: "web"`).
- **Export needs the script**: a project before its Script gate has no
  storyboard, and a block without steps does not read. A block of
  declarations and arrows alone could be allowed.
- **Export names only the lines that do not read** when the written block
  fails to read; the parts that would come back different are named once
  those lines are fixed.
- **A "make your own" link carries the graph and script only** (12.4,
  decision 094): the look (palette, logo, voice) and the layout start
  from the reader's own. A project the format cannot carry as it is
  shows no button; quoting labels would let it. Very long projects
  (past 256 KiB as a block) would need an upload, for the hosted app.
- **An Excalidraw drawing's positions, colours and icons** are not kept:
  the layout is made from the graph, as for Mermaid, and ids come from the
  labels (decision 092). A drawing of the checkout example reads to its
  labels, kinds, zone and edges, with its own ids.

### Not placed yet, from 6.18

- **The release app is not set up yet.** A maintainer creates the GitHub
  App and adds `RELEASE_APP_ID` and `RELEASE_APP_PRIVATE_KEY`
  (CONTRIBUTING, Releasing); until then the workflow only warns. The first
  run after that opens the release PR for what merged since 0.6.0.

### Not placed yet, from 7.6e

- **7.6f: notes written in the app.** The in-app assistant has no
  `set_notes` tool yet, and the Script gate cannot show or edit
  `notes.json`; only an agent over MCP writes them. Adding the tool to the
  assistant changes its prompts, so its fixtures are recorded again.
- **The details do not name the part's source files**: `sources` are the
  project's, not a part's; a note can name them.

### Not placed yet, from 7.6g

- **A project with notes on some nodes only** is not asked for the rest: the
  next step names the notes while there are none. An agent may leave out a
  node it knows nothing of, so asking each time would be noise.
- **The tip counts the notes on nodes**, not those written for one beat only.

### Not placed yet, from 7.6i

- **The details cover an edge's label or another box** where a small stage
  leaves no other spot near theirs; only words over the scene are never
  covered.
- **The transcript as a list over the stage** covers what is drawn at that
  edge, callouts too; the details keep clear of it.

### Not placed yet, from 7.6h

- **Nobody checks that a signature is real**: the agent is told to copy it,
  and the code is not there to compare with once the page is made.
- **On a small stage more details open under the player**, as code makes
  them taller: of the 38 boxes over the example's steps at 1024×640, 1 with
  no code, 3 with one function each and 20 with three.

### Not placed yet, from 2.10

- **The chat report and the Script gate's hints leave callouts out**: they
  mark a caption or a line read too fast, and a callout is held so it
  never is; only the reading-speed check names one.

### Not placed yet, from 8.5

- **A stopped step shows no step caption** in the landscape interactive
  page: the page stops on a step's end, where its caption has ended, so
  the band under the scene title is empty. The vertical page leaves the
  bands out; the landscape one could stop just before the end, or draw the
  step's caption itself.
- **The vertical page's player is at least 560 px wide** for its controls;
  on a phone narrower than that it is the window's width, as before.

### Not placed yet, from 8.3

- **What the shot cuts off is not checked.** The checks measure what shows
  through the camera's window, so an edge label or card the shot cuts at
  the window's edge is left out rather than flagged. A check that a beat's
  subjects and their cards lie whole inside the window would catch it.
- **Some beats stay nearly whole-scene.** A beat that flows a long edge
  across the scene frames both its ends, so its labels stay small on a
  phone (the OAuth example's hand-off, callback and last beats).
- **`sceneShots` has no unit test**: it reads the drawn cards and labels
  from the page, so only the Chrome check test covers which cards and
  labels a beat's shot takes.

### Not placed yet, from 6.13

- **Nothing runs the published packages.** CI runs the launcher on the
  packed tarballs (`EXPLAIN_IT_APP`), never its default install of
  `@openexplain/app@<version>` from the registry; a job after the
  release, running plain `npx -y openexplain --help`, would. The ffmpeg
  packages are also packed again from the build at publish time, not taken
  from the tested tarballs (as since 6.11).
- **Removing older versions** does not check whether one is still running
  (two terminals on two versions); its files go from under it.
- **The first run's install is npm's own output**, about a minute, with no
  progress of ours beyond one line; an install that fails names npm's error
  and the command to try by hand.
- **An app update needs a new launcher**: `npx -y openexplain` takes the
  latest launcher, which installs the app of its version; there is no
  separate check for updates.

### Not placed yet, from 6.12

- **The install is large**: about 740 MB in `node_modules`. The voice
  engine (`onnxruntime-node`) carries every system's build (208 MB), and
  transformers.js brings its web build (91 MB). Mermaid (122 MB) and jsdom
  are there only for the server's flowchart parser; building that parser
  into `dist/` would drop about 130 MB.
- **Node 24**: the package is JavaScript now, so older Node may work; not
  tried, so `engines` still says 24.
- **It runs while its terminal is open.** Docker's line keeps it running;
  an `explain-it` service (launchd, systemd) would too.
- **Windows** has no ffmpeg package, so `npx` there needs ffmpeg on the
  PATH; the README sends Windows to Docker.
- **macOS Intel** runs the ffmpeg tests in CI, but not the installed app.
- **On a bare Linux machine** the headless shell may need system libraries
  (`playwright-core install-deps`, with sudo); the error names the command,
  but nothing installs them.

### Not placed yet, from 6.11

- **npm's Trusted Publishing**: a release publishes with an `NPM_TOKEN`
  until each package trusts the workflow (`docs/RELEASING.md`). npm plans to
  stop such tokens publishing on 28 February 2027.
- **Windows**: no ffmpeg package; Windows runs explAIn-it through Docker.
- **macOS Intel builds on `macos-15-intel`**, GitHub's last Intel image
  (until about August 2027); then cross-compile on Arm.
- **The image's FFmpeg is Debian's 5.1, the packages' 7.1.3**: the same
  options and checks, different versions. Moving the image to the pinned
  sources too would make them one.

### Not placed yet, from 6.10

- **The released image (0.2.0) has neither the Connect page nor
  `HOST_PROJECTS_DIR`**: the README's line holds from the next release.
- **The install links are tested by their configs, not clicked**: Cursor's
  `config` is the server object alone (`{ "url": … }`), as its docs'
  stdio example is not clear on it; try it in Cursor and VS Code.
- **The line is not run yet** against an image with this slice (none is
  published, and a local build is a large download): run it once the
  next image is out, in zsh, bash and PowerShell.
- **Linux**: a folder Docker makes is root's, and the image writes as uid
  1000; the README says to make the folder first, and to pass `--user`
  otherwise.
- **Paths going in are not mapped**: a logo's path passed to `set_style`
  is read inside the container, so under Docker a logo outside the
  projects folder cannot be read; a tool that throws gets the SDK's own
  message, with the container's paths.
- **Claude Desktop needs Node** for `mcp-remote`; a Desktop extension
  (`.mcpb`) would not.
- **Discovery**: the official MCP Registry, Docker's MCP Catalog, and
  Cursor's directory list servers; not done.

### Not placed yet, from 7.6c

- **Cursor drops a tool result's `_meta`** and hides app-only tools from
  the page, so there the page fetches its data as a resource, a second
  round trip. Drop the fallbacks once Cursor follows the spec.
- **Tried in Cursor only.** VS Code and Claude Desktop draw MCP Apps too,
  and pass `_meta`, the page's first way; not tried yet. Claude Desktop
  reaches the local server only through a bridge (`mcp-remote`), and
  claude.ai only through a public address.
- **The page takes the theme the agent asks for**, not the chat's, which
  the host gives (`hostContext.theme`).
- **No full-screen button**: hosts offer `ui/request-display-mode`; the
  page declares only inline.

### Not placed yet, from 7.6b

- **Why a page has no voice**: a voice past the limit is left out without
  a word. A check warning, or a line in the render's output, would say so.

### Not placed yet, from 7.6

- **Music in the interactive page**: left out (decision 060); a render
  option if someone asks.
- **Hosting**: the file is for the user's own host; the app serving it to
  others would change the SPEC's local-only rule. For 7.6d, which puts it
  on a host the user chooses.
- **The file's size**: about 0.7 MB, most of it the full icon set. Carrying
  only the icons the graph uses would halve it.

### Not placed yet, from 4.6

- **Edits after approval**: changing the graph or the script after the user
  approved it keeps the approval. Asking again for a big change would need
  a measure of what counts as big.
- **One zone around everything**: a zone that holds every node frames the
  first scene with mostly empty grid. A check, or guidance against it.
- **Which server made it**: the user had two explAIn-it servers in Claude
  Code (the dev app and the image) and the agent used the dev app while
  saying it used the image. The tool results could name the server's
  projects folder or version.

### Not placed yet, from 2.9

- The music is judged by ear; the tests check that it varies and follows
  the scenes, not that it sounds good.
- A section changes on the bar nearest a scene's start, not on the scene's
  first frame; a calm bar is 8 s, so the change can be up to 4 s off.
- Changing the music changed every project's music for the same seed: a
  project that liked its old take may want another seed.
- The Style gate's music sample is 15 s, an intro and then the full music,
  so it does not show the sections' other progressions and breaks.
- `src/audio/music.ts` is about 360 lines: the plan and the synthesis. The
  synthesis (instruments, mastering, loudness) could be a file of its own.

### Not placed yet, from 7.3

- The diagram SVG's text names the video's font without embedding it, so a
  viewer without that font draws its labels in a system font; the PNG is
  exact.
- The diagram is drawn with every render, as the card is; the graph gate
  has no button for it alone, so a new diagram needs a new render.
- Pasting the diagram into Notion, and Notion's view of the Mermaid block,
  are checked by hand, not by a test.

### Not placed yet, from 7.4

- The card is set over MCP (`set_card`) or by hand; the web app has no
  field for it yet, and the in-app assistant does not draft one.
- The card's text uses the system font, not the video's.
- The still on the card is about 520 px wide, so the diagram's labels are
  too small to read there; the card's words carry it.
- The summary (`changeSummary`, 7.5) lists every caption; a shorter one,
  for a PR body that only skims, could take each scene's last caption.
- The card is drawn with every render, not on its own, so a new card needs
  a new render.

### Not placed yet, from 7.2

- The GIF's scene is chosen by a rule (the second scene, else the first);
  there is no setting to pick another, and the rule agreed first (the scene
  the brief's takeaway lands in) needs the brief in the render and a way to
  place the takeaway (decision 052).
- A GIF over 5 MB even at the smallest size is kept, with no warning.
- The GIF is checked to play inline on GitHub (the PR shows it); Slack's
  inline playback is by its documented limits, not tried.
- Every render makes the GIF, adding a few seconds per theme.

### Not placed yet, from 7.5

- The video has to be attached to a pull request by hand: GitHub's API has
  no upload for comment attachments, so an agent can post the summary and a
  link, not the file.
- `sources` is recorded, not checked: nothing compares what the video says
  with the diff (the "Trust" open question).

Work a finished slice left for a later one. Each list is removed by the slice
that finishes it.

### Not placed yet, from 2.5

- The layout engine now keeps routes in sight of boxes and places edge
  labels and badges clear of boxes and of each other; the example passes
  its checks. What it cannot fix stays a warning in `checks.json`, which
  5.6 sends to the LLM. On a crowded line a label may sit a few label
  heights off its line (the example's "save session").
- Not checked yet: the title and end cards, and edges against zone labels.

### Not placed yet, from 5.1, 5.3, 5.4 and 5.7

- Every step sends the whole guide as the system prompt; prompt caching
  (Claude's own API) would cut the cost of a long turn.
- A turn cannot be cancelled from the chat, and a message sent while the
  assistant is answering is refused (409).
- The assistant reads earlier turns as text only; a long conversation sends
  them all. A summary of older turns can come when it matters.
- `approve_gate` is guarded by its description and the system prompt
  only: the model is trusted to call it after the user approves. 5.8's
  checks can run when it is called.
- Recorded answers replay by a hash of everything asked
  (`src/llm/fixtures/`); a changed guide, tool or prompt needs
  `npm run llm:record` again (the scripted conversation is in
  `src/server/assistant-conversation.ts`).
- A personal Anthropic key that is not scoped to a workspace needs the
  `anthropic-workspace-id` header; the client does not send one.

### Not placed yet, from 5.2

- Once the assistant has read a context file, its text is sent again on
  every later step of that turn (and read again on the next turn, as earlier
  turns are kept as text only).
- A context file is UTF-8 text; a file in another encoding is refused in
  the chat rather than converted. PDFs and images are not context.
- Characters are counted as JavaScript counts them, so an emoji is two.

### Not placed yet, from 5.6 and 5.8

- A layout repair is offered once, from what the full checks found; it is
  not checked again in Chrome before it is offered (decision 040). The
  next checks say whether it worked, and a problem already reported is not
  said again, so a repair that falls short leaves it to the user.
- Loudness has no fix in the chat; the mix is made to the target, so a
  miss means a bug in `src/audio/`, not something to fix by hand.

### Not placed yet, from 5.8

- What the chat reported is kept in memory (`checksChat`), so a restart
  may report a problem once more. The checks that run before a render do
  not hold it: the render starts with them.
- The Preview gate's Checks tab still jumps to a warning in the player;
  its beat list has an Edit link to the beat in the Script gate.
- The story checks (2.8) reach the chat with the full checks (when the
  Preview gate opens), not after each script change, and have no fix.
- The Script gate's hints (`beatHints` in `src/web/script-model.ts`) and the
  chat's problems (`wordProblems`) read the same quick checks each their
  own way; a Fix in the editor beside a hint could share the chat's.

### For 6.5 (release), from 6.1 and 6.4

The release is prepared (version 0.1.0, `CHANGELOG.md`); what is left needs
a maintainer, and is listed as steps in [`docs/RELEASING.md`](docs/RELEASING.md):
the licence check of the image's GPL and LGPL parts, uploading the demo
video so the README plays it inline, the `v0.1.0` tag (which runs the
publish workflow for the first time), and making the GHCR package public.

### Not placed yet, from 3.20

- ✅ In the bottom-left corner (42% of the width), a step caption at the
  60-character limit in size L could need three lines and was cut at two:
  the player now wraps every step caption at the band's width, word by word
  in the video's font, and gives the band the lines the longest one needs
  (two at most at the top, three in the corner).
- With the titles at the bottom and the wide angle, the CI pipeline's area
  label leaves the frame by 12 px: the framing fits the area's outline, not
  its label, which lies outside it.
- ✅ Golden stills now cover the titles at the bottom (`bottom-` stills of oauth-login).

### Not placed yet, from 3.19

- With the beat list on, the scene is framed in less width: in the
  examples, checkout gets a 9 px badge overlap and the CI pipeline's
  camera, tuned for the full width, puts Staging out of the frame. The
  checks report both; the examples keep the list off.
- ✅ Golden stills now cover the beat list (`list-` stills of oauth-login); no test shows a list too long
  for its column: there the oldest lines leave from the top
  (`listFitter`), which was checked only by reading the code.
- The list shows the step captions, the only title a beat has; a separate,
  shorter beat title would read better in a narrow column.

### Not placed yet, from 3.18

- At the high angle, labels and badges keep their size while the drawing
  is stretched, so some meet: in the examples, an edge label over a zone's
  label (18 px) and a badge over a node (22 px). The checks report them.
- ✅ Golden stills now cover the wide and high angles (`wide-` and `high-` stills of oauth-login).

### Not placed yet, from 6.3

- ✅ The golden stills were light only; each scene's last beat is now kept
  in dark too.
- A still fails past about 500 changed pixels at 960 px: one arrowhead or
  a short label can change by less.
- The CI smoke test starts the image and checks that it answers, but does
  not render in it: that needs the voice model (about 300 MB) or a project
  with the voice off. The render test runs in the test stage, which shares
  the image's browser and ffmpeg.

### Not placed yet, from 3.16

- The Camera card has no browser test of its own (3.16 agreed the pure,
  schema and MCP seams, and stills by eye).
- ✅ The camera's sliders showed whole percents, so a camera set more
  finely over MCP showed rounded; they now go by a tenth of a percent.
- The layout repair's recording (5.6) holds only for some answers: three
  fresh recordings of the same prompt each left a zone label covered by
  about 12 px. Record it again only with `repair.test.ts` run after.

### Not placed yet, from 3.15

- The style form's colours have no browser test of their own (3.15 agreed the pure,
  API, MCP and recorded-LLM seams); it was checked by hand, with
  screenshots. The e2e flow could pick a colour and save it.

### Not placed yet, from 6.1

- The image is about 1.65 GB: Chromium and ffmpeg with their libraries
  are about 800 MB, and the runtime `node_modules` about 640 MB. Mermaid,
  CodeMirror and React (about 200 MB) are only bundled into the web app,
  but they are `dependencies`, which `npm ci --omit=dev` keeps; moving them
  to `devDependencies` needs the dependency-cruiser rule against dev
  dependencies in `src/` to allow the web app.
- A render in the container uses about 2.5 GB of memory (four Chrome
  pages, decision 010); Docker needs at least 4 GB.

### Found outside a slice

- ✅ Pressing Play just after "The voice and the music are ready" could
  leave the sound paused. The measured voice retimes the beats a moment
  after the sound is ready; the new length restarted the play loop, whose
  pause cut the pending play short, and that interrupted play was taken as
  a refusal, which stopped the player. The loop now reads the length from a
  ref, and only a real refusal stops it (`stopsPlaying`). The beat's start
  moving in the same moment was the test's (fixed in 0.1.1).
- ✅ `explain-it check` ended with "libc++abi: terminating … mutex lock
  failed" (exit code 134, not 1) when it found problems in a project whose
  voice it had just generated (6.2): `process.exit` tore the process down
  with the voice's ONNX threads still about. It now sets the exit code and
  lets Node exit. Its error paths (`fail`) now do the same: they set the
  exit code and end the command, and Node exits by itself.
- `serves a part of a video, so a player can seek` in
  `src/server/render-routes.test.ts` sometimes passes its 5-second timeout
  under load (twice so far: locally in 5.8, on CI in 6.1), and passes when
  run again.
- The starter script (`starterScript`) makes one scene of at most 12
  nodes and 10 beats; a larger graph keeps its other nodes and edges out
  of the starter, for the user, or the assistant, to add as scenes.
- The Script gate has no browser test of its own (3.6, 5.8 and 5.4 agreed
  other seams): the e2e flow could add its steps and a fix applied from the
  chat.
- Under an estimated voice, a narration caption goes at about the voice's
  pace whatever the line's length (4 words a second against 17 characters a
  second), so a line of long words reads too fast however short it is. The
  chat's shorter-words fix (5.8) asks for fewer characters; plainer words
  would help more.

- ✅ Edge labels could overlap each other (`authorization code` and
  `authorize`), an edge label could cover a node's label (`GET /photos +
  token` over `Photos API`), and a zone label could hide behind a node box
  (`Your…` behind `Web app`). Fixed since by label placement that keeps
  clear of boxes and earlier labels (`placeLabel`) and by the layout's
  routes (2.5): the stills show none of them, and the layout checks report
  each case (two overlays, an overlay on a node, a zone's label covered),
  where oauth-login, checkout and ci-pipeline check clean (2026-11-27).
- ✅ Seeking left stale attributes on hidden edges (points, dash offsets set
  by a later time), and on hidden lines of the beat list (their place).
  Nothing hidden is drawn, so frames were unaffected, but the page at time
  `t` depended on earlier seeks. A hidden edge and a hidden list line now go
  back to how they were drawn (`edges/svg.test.ts`, `overlays/html.test.ts`).

## Later

- **`explain` blocks in a README, drawn (14.4 and 14.5, deferred
  2026-12-23).** `explain-it md README.md` draws each `explain` block with
  14.3b and keeps the image above it up to date, with the block folded under
  it: a block written by hand counts as approved, an edited one changes its
  own image alone, and one that does not parse is named by line and its image
  left. Then a GitHub Action that runs it on a push and commits the images
  that changed, with no LLM key, as the block holds the whole story. It
  could do the same for a pull request's description, which is no file. To
  settle first: where the images are kept, as each redraw adds about 260 KB
  to the history; protected branches; and pull requests from forks, whose
  token can only read.
- **A long video from several projects, and Shorts from one (2026-12-10).**
  A series: a list of projects joined into one long video, a chapter card
  between them, the captions shifted, the music blended, and the YouTube
  chapters written from where each starts. Each project is already the
  length of a Short. A Shorts cutter (one scene as a vertical clip) is the
  smaller half. Ideas to keep a long video watchable, from the same talk: a
  system map between chapters, opening a node into its own diagram, a code
  screen, sound effects, a second voice.
- **A hosted sharing service, to revisit (2026-12-03).** The user's own
  host (7.6d) needs a host; a service of ours would give a link and an
  `<iframe>` from one `share` step, for Notion, Confluence and chats.
  Storage only, rendering stays local: about $8 a month at 1,000 shares a
  month kept a year, about $30 at 10,000, about $280 at 100,000 (Cloudflare
  R2 and Workers, 15 MB a share; free egress, so views cost little), less
  with links that expire or without the MP4. The real costs are abuse
  (uploads take the page's data only, and the server builds the page;
  served from a separate domain), privacy (unguessable links, deletion, a
  policy, GDPR), accounts and limits, and someone answering takedowns. It
  changes the SPEC's local-only rule. Monetisation to think through:
  anonymous links that expire, and a plan for links that live long or for
  more than N graphs.

- Sequence diagrams; images as input.
- **explAIn-it in CI**: a GitHub Action that, on a pull request, drafts the
  change explainer and posts the GIF, the card and the summary. It needs the
  LLM key in CI and changes Milestone 7's open question on sharing beyond
  the machine (2026-11-27). The Action of 14.5, above, is not this: it draws
  blocks people wrote, so it needs no key.
- A desktop app was considered and left: the app already runs in the browser
  on this machine, and a desktop shell would still need Chrome and ffmpeg,
  and add packaging, signing and updates for each OS (2026-11-27).
- Streaming a draft into the Mermaid view as it is written (left out of 5.3,
  decision 039): the graph shows once it is saved.
- Git repository exploration inside the web app (the place where an agent
  framework such as LangGraph may fit).
- MCP: exporting a project into the user's repository, a stdio shim that
  starts the app, elicitation for approvals, a check that lists `sources`
  changed since the video was made.
- More voices and languages: installing and choosing voice models in the
  web app, and more model families such as VITS (decision 073 has the
  first, Supertonic, from the command line; 9.2 adds EMA Lightning).
- More inputs for Milestone 7's outputs: a ticket or epic as a short idea
  pitch, a release as one card or clip per feature, a module as an
  onboarding walkthrough (as 4.4's walkthrough of this repository).
- The narration alone as audio, to listen to away from the screen.
- Style extras (was 3.12): a custom palette editor and font upload. A
  palette set over MCP shows as "Custom" but cannot be edited in the
  Style gate. `fontFor` (`src/engine/theme/fonts.ts`) knows only bundled
  fonts; an uploaded one needs the renderer, the checks and the preview to
  load it from `assets/`, and the checks' `filesKey`
  (`src/render/check-files.ts`) to hash the files the config names, so a
  replaced font or logo marks an older report out of date.
- Render speed (from 1.10, 2.4 and 3.9): a render captures every frame
  twice (captioned and clean), about twice the time; making the clean video
  optional, caching the music by mood, seed and length (1.4–2.8 s per
  75 s), and choosing the page count from the CPU count (`PAGES` in
  `src/render/render.ts`, 4 by default) would each help. One render at a
  time stays: one fills the machine (4 pages capture about 61 fps, 8 about
  68), and two at once each run at about half speed; overlapping renders
  still came out byte-identical to each rendered alone, so the queue is
  for speed and memory, not for determinism.
- Housekeeping (from 2.1, 3.7 and 3.9): old lines stay in `cache/tts/` when a
  line is edited; taking a logo out leaves its file in `assets/`; the Render gate cannot delete a render; renders made
  before 3.9 have no `render.json`, so the gate does not list them; and a
  cancel waits for a voice model download already under way. The gate
  re-reads every render on each progress event; with many renders, the
  event could carry the job and the disk list be read only when a job ends.
  Renders that failed or were cancelled stay listed until the app restarts.
