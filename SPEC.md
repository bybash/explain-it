# explAIn-it: specification

explAIn-it turns a described flow into a short isometric explainer video with
captions, voice and music. You describe the flow in a chat (in your own words
or as a Mermaid flowchart), approve the graph, approve the script, pick a style,
watch a preview, and download the video.

It is open source (MIT), runs on your own machine (`npm` or Docker), and uses
your own LLM key. Nothing is hosted by the project.

There are two ways in, both writing the same project folders:

- **The web app**: a chat in the browser, using your LLM key.
- **MCP**: your IDE's agent (Claude Code, Cursor, VS Code and others) connects
  to the running app, reads your repository itself, and writes the graph and
  script through tools. No LLM key is needed in explAIn-it.

This document is the source of truth for v1. Decisions that change it are made
in a pull request that edits this file.

## Goals

- Any flow, not only software: a login, a CI pipeline, an order, a process.
- From description to a 1–3 minute video in under an hour, most of it review.
- No hand-placed timings or positions: narration sets timing, the engine lays out.
- Easy to clone and run: one language (TypeScript), no database, no Python.
- Deterministic rendering: the same project renders the same frames.
- Usable from the IDE: explain a feature of the repository you are working in.

## Non-goals for v1

- Hosting, accounts, login, telemetry.
- explAIn-it cloning or exploring a Git repository itself. The web app takes
  pasted or uploaded text; through MCP, the IDE's agent reads the repository.
- Images or whiteboard photos as input; Mermaid diagram types other than `flowchart`.
- Bundled voices in languages other than English (captions can be any language).
  Voice models for other languages are installed by the user (decision 073).
- Flat 2D style, GIF output.
- Checking a video against source code. Sources are recorded (see Project)
  but not yet checked.

## User flow

A project's page shows what its gate makes in the middle, the diagram or the
video, and beside it one panel with two tabs: **Chat**, and **Edit** for the
gate's own form (decision 116). The browser keeps the tab chosen. A project an
IDE's agent made starts on Edit, since its chat is the IDE's beside the app,
and the choice for those projects is kept apart (3.25). The panel widens for
long replies. The page fits the window; on a narrow screen the panel goes
under the picture. Leaving a gate with changes not saved asks first. The
Preview gate's second tab is Checks, and the Render gate has only the chat
beside it (3.28). A button in the header lists the project's files; a broken
one is said at every gate. Messages show as
Markdown; HTML in them shows as text and images are never loaded (decision
037). Work moves through five **gates**. Each gate shows its result on the page; the user approves it
by chat or by button, or edits it, either through chat or directly in its form.

**Three ways through, one process** (decision 031). The gates, the files
and the checks are the same whoever does the work, and the ways can be
mixed on one project:

- **The chat.** With an LLM key in Settings, the assistant does the work:
  it calls the same tools as an MCP agent, gate by gate, and waits for the
  user's approval in the chat. From 5.8 it runs the checks itself and offers
  a fix for what they find (see LLM).
- **MCP.** An agent in the user's IDE, with their own LLM, calls the tools
  (see MCP).
- **By hand.** Without a key, the user does each gate in its form: the
  Mermaid editor, the brief and the beat editor, the style form, the
  preview and the render; or writes the files and uses the CLI. The chat
  says that no LLM is connected and points at the Edit tab and Settings.

| Gate | The LLM produces | The page shows | Direct edits |
|---|---|---|---|
| 1. Graph | `graph.json` from the description and context | The diagram, also full screen, with its Mermaid code in the Edit tab | Edit the Mermaid code |
| 2. Script | `brief.json`, the story, then `storyboard.json`: scenes and beats | The video as last saved, over a strip of the story, the scenes and the beats; the one picked open in the Edit tab, a beat with its length and hints | Edit the brief; start a script from the graph; edit scenes, captions, narration, actions |
| 3. Style | Nothing (defaults are filled in) | The video as the form has it, saved or not, with a button for each beat; the settings in groups in the Edit tab | The form |
| 4. Preview | Nothing (voice is generated here) | The video with its sound, over a strip of its beats; the warnings and the contact sheet in the Checks tab | Jump to a beat and edit it |
| 5. Render | Nothing | Render progress, then the newest video to play and download, its other files grouped | Cancel, render again |

Rules:

- The LLM drafts right away and states its assumptions. It asks at most two
  questions, and only when it cannot draft anything sensible.
- The user can go back to any gate. Editing the graph marks only the beats
  that reference changed nodes or edges as stale; the script gate lists them.
  A beat references what its actions name (a dim action names the nodes it
  keeps); a scene's node list does not make its beats stale, and nor does a
  change of colour (a `category`), which no line depends on (decision 043).
  A stale beat stops being stale once it is rewritten.
- The Script gate's editor (decision 032) makes a starter script from the
  graph when there is none: one scene, a beat for each edge that shows its
  ends and sends its flow, captions from the labels, and no narration yet.
  Actions are picked from the scene's own nodes and edges. Beside each
  beat it shows its length and hints, worked out in the browser as the
  user types: from the reading-speed check, a line or caption that goes by
  too fast to read; from the story checks (2.8), a hook that is not said or
  too long, an ending on another step, and a beat that does more than one
  thing. Hints show while the script is valid. A line already spoken is
  timed by its voice, as the checks time it; any other by its words. The
  script saves only when it is valid, as `set_storyboard` saves it.
- Under the video, a strip has the story, each scene and each beat. A click
  opens one in the Edit tab and shows the beat in the video; the address
  names a beat (`#/projects/<slug>/script/<beat>`), not the story or a scene. The strip marks a beat that is
  stale and one with a problem. The video is the saved script, so it follows
  on Save (decision 116).
- The gates and the Approve button are across the top, and stay there as
  the rest scrolls. A graph saved by the assistant, or over MCP, shows
  at once unless the user has edits of their own, which are kept and the
  saved graph offered.
- Style can be changed at any later gate without going back.
- `project.json` keeps the furthest gate reached. Approving moves on from that
  gate only, so a second click or an old tab changes nothing; the graph and
  script gates need their file, valid. A finished render moves the project
  to the Render gate too, from the app, over MCP or from the command line
  (decision 078). Going back to an earlier gate shows it
  (the address names it, `#/projects/<slug>/<gate>`) and keeps it approved.
- Chat messages are saved to `chat.jsonl`, each with the gate it was sent at.
  The assistant answers each message in the background, one at a time per
  project; the line for each change it makes (`kind: "step"`, such as
  "Saved the graph.") and its reply are added as they come, and the chat
  says while it is working. Without a key, its reply says so and points at
  the Edit tab and Settings (decision 034). Gates are approved with their
  button, or by the assistant when the user approves in the chat.
- Checks warn and never block. The user can always render.

## Data model

All files are JSON, validated with zod. JSON Schemas are generated from the zod
schemas and published in `schemas/`.

### Graph (`graph.json`)

The source of truth for the structure. Mermaid is generated from it for
display and parsed back into it after a user edit; fields that Mermaid cannot
express (kind, icon, category) are kept by matching node and edge ids.

```ts
type Graph = {
  version: 1;
  title: string;
  nodes: GraphNode[];   // at most 36 in total
  edges: GraphEdge[];
  zones: Zone[];        // Mermaid subgraphs
};

type GraphNode = {
  id: string;           // [a-z][a-z0-9_]*, stable across edits; not a Mermaid keyword (end, graph, subgraph…)
  label: string;        // shown in an upright tag, ≤ 24 characters
  kind: NodeKind;
  icon?: string;        // a Lucide icon name, validated against the icon set
  zone?: string;        // a zone id
  category?: string;    // a palette category name; default by kind
};

type NodeKind =
  | "actor" | "service" | "database" | "queue"
  | "document" | "decision" | "external";
// The eighth kind from the design, "group", is a Zone.

type GraphEdge = { id: string; from: string; to: string; label?: string; category?: string };
// An edge id may be a Mermaid keyword except end, graph, flowchart, subgraph, style, class
// and default, which break an edge in the diagram.
type Zone = { id: string; label: string; category?: string };
```

Each kind has a drawing of its own, and a default category and icon. A zone is drawn
as a tinted platform under its nodes. A dashed upright heading outside the
platform points back to its edge (decision 105). Categories are `accent`, `muted` and
`c1` to `c6`; a palette with fewer than six category colours repeats them in
order, and an unknown category draws in the accent colour. Edges and zones
without a category use the accent. An edge's pulse takes its edge's
colour. A colour is always a category, never a hex value, so it follows the
palette in light and dark; a colour of one's own goes in a custom palette
(decision 043).

### Storyboard (`storyboard.json`)

```ts
type Storyboard = {
  version: 1;
  scenes: Scene[];      // 1–3
};

type Scene = {
  id: string;
  title: string;        // e.g. "Login"; shown as "1 · Login", or "Login" when it is the only scene
  nodes: string[];      // the subset of graph nodes in this scene, ≤ 12
  beats: Beat[];        // 3–10
};

type Beat = {
  id: string;
  caption: string;      // the step caption, ≤ 60 characters
  say?: string;         // the narration line; without it the beat is timed by its actions and caption
  actions: Action[];
  notes?: string;       // the author's own notes; never shown
};

type Action =
  | { type: "appear"; node: string; together?: true }
  | { type: "flow"; edge: string; label?: string; together?: true }
  | { type: "highlight"; node: string; together?: true }
  | { type: "callout"; node: string; title?: string; text: string; together?: true }
  | { type: "dim"; except: string[]; together?: true }
  | { type: "badge"; node: string; text: string; tone: "info" | "ok" | "warn" | "error"; together?: true };
```

The camera follows the beats by default. Landscape scenes stay fixed when
the author sets a camera for that scene or turns following off (decision 106). A scene's
camera in `config.json` zooms in (up to three times as close) and moves the scene
from where it fits, by a share of the area it is framed in (below the
titles and above the captions, up to half of it), so a scene
with room around it can fill the frame; the layout checks say whether it
still fits (decision 044). Scenes change with a short transition.

### Brief (`brief.json`)

The story the script tells, agreed before the beats are written (decision
030). Every field is optional; the file is replaced whole.

```ts
type Brief = {
  version: 1;
  audience?: string;  // who the video is for, ≤ 80 characters
  takeaway?: string;  // the one thing to remember, ≤ 140 characters
  shape?: "problem" | "before-after" | "failure" | "zoom";  // src/schema/story.ts
  narration?: "simple" | "story" | "detailed" | "technical";  // how it is told and how long it runs
  hook?: string;      // what the first beat says, ≤ 140 characters
  notes?: string;     // this project's own notes and rules for the story, ≤ 2000 characters
};
```

`narration` sets the voice and the length together (decision 124):
Technical 30 to 60 s, Simple 45 to 90 s, Detailed 75 to 150 s, Story 90 to
180 s. Left out, the lines are told as suits the viewers, within the
format's own length. A draft under 30 s or over 180 s is sent back
(decision 123).

### TL;DR card (`card.json`)

What the card every render draws says (decision 053): a headline and the
points that sum the video up, such as what changed, why, and what to look
at. It is optional and replaced whole; without it, the card is the graph's
title and each scene's last caption, for the last three scenes at most,
where the video lands. An agent writes it with `set_card`.

```ts
type Card = {
  version: 1;
  title: string;      // ≤ 60 characters
  bullets: string[];  // 1 to 3, each ≤ 80 characters (src/schema/card.ts)
};
```

### Notes on the parts (`notes.json`)

What the interactive page's details say of a node or an edge beyond what
the project says of it (decisions 088, 095), and the status its picture shows: a note on what each part is,
a link to read more about it, and, by beat, a note on what it does there,
where its role changes from beat to beat. It is optional and replaced
whole; every id must be in the graph and the script when it is written,
and a link is http or https. An `explain` block carries the notes on the
parts and their links (`about:` and `link:`), not the notes by beat. A note on a part or beat that is gone since is
left out when the project is read, so a renamed node never stops a
render. An agent writes it with `set_notes`, a short note on every node
once the script is saved and before the render, as the guide and each
result's next step say (decision 118); `get_project` gives the notes back,
so the next agent keeps what still holds. A note it writes is at most 140
characters; a file or a block may hold up to 280, as notes once did.

By node or edge id it also holds the code behind a part (decisions 122 and 132): `code`, one
to three functions, each a `signature` of at most 300 characters on one
line, its name first, and its `class` if it has one (at most 80, no
spaces); and `status`, `new`, `changed`, `removed` or `proposed`, with none
for what exists as it is. An agent is told to copy what it read, to make
up nothing but what it marks as proposed, and to leave out file names,
modifiers and default values. Both are in an `explain` block too (`code:`
and `status:`). The picture shows the status wherever it is drawn (decisions
131 and 132); Mermaid text does not. The code is only in the details.

```ts
type Notes = {
  version: 1;
  nodes?: Record<string, string>;   // by node id, each ≤ 280 characters, ≤ 140 when an agent writes it (src/schema/notes.ts)
  edges?: Record<string, string>;   // by edge id
  beats?: Record<string, { nodes?: Record<string, string>; edges?: Record<string, string> }>;
  links?: { nodes?: Record<string, string>; edges?: Record<string, string> };   // http or https
  code?: Record<string, { class?: string; signature: string }[]>;   // by node or edge id, 1 to 3 each
  status?: Record<string, "new" | "changed" | "removed" | "proposed">;   // by node or edge id
};
```

**House rules** are the user's rules for every project's story, such as "no
jargon" or "end with a link to the docs": free text, at most 4000
characters, in `house-rules.md` in the projects folder. The Settings page
edits them, and they can be written or shared by hand. The guide puts them
first, above the advice they override, and `get_project` returns them.

**The default look** is a project's look and its logo, kept in
`.default-look/look.json` in the projects folder (decision 079): all of its
`config.json` but the title card, which names one video, the scenes'
cameras and the page's address, with the parts of the look the user decided. Every new
project, made in the app or over MCP, starts from it. The Style gate keeps
a project's look as it ("Use this look for new projects"), as does
`set_style` with `saveAsDefault`; Settings shows it and forgets it.

### Config (`config.json`)

```ts
type Config = {
  theme: { palette: string | CustomPalette; mode: "light" | "dark" | "both" };
  font: string;                         // a bundled font id or an uploaded font file
  pacing: "relaxed" | "normal" | "brisk";                   // how unhurried the video is; "relaxed" by default
  voice: { enabled: boolean; id: string; speed: number;      // a kokoro voice, e.g. "af_heart"
           model?: { repo: string; revision: string; voice?: string; language?: string } };   // an installed voice model (decision 073)
  captions: { narration: boolean; step: boolean; list: boolean; size: "S" | "M" | "L"; place: "top" | "bottom" };
                                        // list: the step captions down the left side (off by default)
                                        // place: the scene title and step captions at the top (default) or bottom left
  music: { enabled: boolean; mood: "calm" | "upbeat" | "technical"; seed: number; volumeDb: number }; // volumeDb: under the voice, −12 by default
  output: { resolution: "1080p" | "720p"; format: "landscape" | "vertical" };
                                        // format: 16:9, or 9:16 for YouTube Shorts (decision 067)
  cards?: {
    title?: { title: string; description?: string; seconds?: number }; // ≤ 100 and ≤ 160 characters, wrapped; seconds: 2–10
    end?: {
      headline: string;                 // ≤ 100 characters, wrapped
      link?: string;                    // an http(s) URL, ≤ 200 characters; also drawn as a QR code
      where?: string;                   // where to find the feature, ≤ 80 characters
      credit?: string;                  // who made the video, or the company, ≤ 80 characters
    };
  };
  logo?: {
    light?: string;                     // a file name in assets/ (no folders) ending in lower-case .png, .jpg, .jpeg or .svg, at most 2 MB;
    dark?: string;                      // at least one of the two; one serves both modes
    corner?: "top-right" | "bottom-right";              // default "top-right"
    align?: "corner" | "progress";      // default "corner"; "progress" centres a vertical top-right logo on the progress bar
    show?: "start" | "end" | "both" | "all";            // the title card, the end card, both (default), or every frame;
                                                        // the title card closing the video counts as the end card
  };
  angle: "isometric" | "wide" | "high";  // the angle the scenes are seen from; "isometric" by default
  camera?: Record<string, { zoom: number; x: number; y: number }>;
                                        // by scene id: zoom 1–2, x and y −0.5–0.5 (right and down positive)
  follow?: boolean;                     // follow by default, false holds a landscape scene still
  mark: boolean;                        // "Made with" and explAIn-it's logo on the closing card and the interactive page; true by default (decisions 090, 111)
  explainerUrl?: string;                     // where the author put the interactive page: https, not this machine, ≤ 500 characters (decision 113)
};

type CustomPalette = {
  background: string; surface: string; text: string; muted: string; accent: string;
  categories: string[];                 // up to 6 colours
  dark?: Omit<CustomPalette, "dark">;   // generated from the light palette when missing
};
```

### Project folder

```text
projects/<slug>/
  project.explain     the project as one explain block: the source of the JSON files below (15.3)
  .explain-hash       its SHA-256 when they last said the same, to tell a hand edit
  project.json        name, furthest gate reached, stale beat ids, timestamps
  chat.jsonl          the conversation, one message per line
  context/            uploaded text files
  graph.json
  layout.json         computed positions plus the boxes placed by hand (overrides)
  storyboard.json
  brief.json          the story brief
  card.json           the TL;DR card (optional)
  notes.json          notes on the parts, and each one's status (optional)
  config.json
  assets/             the logo, referred to from config.json
  cache/tts/          <hash of model + voice + speed + text>.wav (decisions 012, 073)
  out/<timestamp>/    rendered outputs
```

Projects are plain folders: they can be committed, diffed and shared. There is
no database.

### The project's explain file (15.3)

A project's `project.explain` is its source (decision 102): its graph,
storyboard, look and sound, the notes on its parts and the boxes placed by
hand, in the `explain` format. `graph.json`, `storyboard.json`,
`config.json`, `layout.json` and `notes.json` are made from it, and every
reader (the render, the checks, the preview, the interactive page) reads
them as before. What the format has no line for stays in its own file: the
gate, the stale beats, the brief, the card, the chat, the context and the
notes on parts in a step.

- **Every change writes the file.** A panel's edit, an MCP tool and the
  checks' layout fix change the JSON files under the project lock, and the
  lock writes the file after: only the look lines that changed when the
  look did, the graph and the story again when they did (under the header
  as typed), nothing when the file already says it. Comments typed in the
  graph and the story are lost when those are written again.
- **An edit in the file shows in the app** the next time the project is
  opened or changed: the lock reads the file in first when its SHA-256 is
  not the one `.explain-hash` beside it keeps. Each part it says
  differently is saved as a panel saves it, so the beats a graph change
  touches go stale and boxes are laid out again. A look line taken out
  means explAIn-it's own default, not the default look. The CLI's `render`,
  `check` and `export` do the same first.
- **A file that does not read** changes nothing: the project stays as it
  last was, opening it names the file's errors by line, and any other
  change is refused (409, or the errors over MCP) until it reads, so none
  is lost when it does. The chat and context files are not refused.
- **A project made before the file** is moved over when it is first
  opened: the file is written from its JSON files, with every look line.
  What reads back differently (a note's line break) is named in `//` lines
  at the top, and the project then says what the file says. A project
  whose JSON files do not read, or that has no graph yet, has no file.
- **Logo files** a file names lie in the project's `assets/`.

### Project (`project.json`)

```ts
type Project = {
  version: 1;
  name: string;
  gate: "graph" | "script" | "style" | "preview" | "render";
  staleBeats: string[];
  origin: "web" | "mcp";
  sources?: { path: string; commit?: string }[];  // files the video explains, filled in over MCP
  createdAt: string;
  updatedAt: string;
};
```

`sources` is stored but not checked in v1. It allows a later check that lists
the files changed since the video was made.

## Engine

The engine runs in the browser. The same page is used for the live preview and
for frame capture, so what the user approves is what gets rendered.

- **Layout.** elkjs (`layered`, orthogonal edge routing, zones as compound
  nodes) computes positions in grid units; positions are snapped to the grid.
  Manual overrides in `layout.json` win. Layout runs on the server and is
  saved, so the page never lays out.
- **Isometric drawing.** One projection function maps grid positions to the
  screen. A node is a recognisable object on a thin square platform
  (decision 108): each kind has its own, and some icons choose another, such
  as an envelope for `mail`. An object that cannot show the icon the graph
  chose leaves it to the name's tag, small, before the name. Every platform
  is the same size, 2.8 grid units a side, and the layout keeps 3 for it. A
  node's saved position is the corner of the box its kind had before, so
  older layouts keep every node's middle where it was.
  Its name sits upright in a tinted tag, preferably above the object, then
  higher, to one side or below. A long name splits at the space that keeps
  the longer line shortest before the font shrinks. Name text has at least
  4.5:1 contrast against the tag before dimming. While a beat is about
  the node, its tag fills with the node's colour, the name in an ink with
  the same contrast against it (decision 107). Names are placed once per
  scene, before edge labels and cards (decision 105). A node's status is a
  word on a chip after its name (decision 131), or under the name where there
  is no room beside it; names without one are placed first. A proposed node's
  platform also has bands from its far corner to its near one. The floor is a dotted grid. Elements are depth-sorted.
  The `angle` setting draws the scenes flatter or deeper than isometric
  (decision 047): wide draws the floor as it looks from 25° above it, so a
  layout fills a 16:9 frame with larger objects; high as from 50°, for a tall
  layout. Objects are drawn as they look from there, so from lower down they
  stand taller and hide more of the floor behind them.
- **Movement** (decision 109). Only a node's object moves: its platform,
  shadow and name, and the lines that meet it, stay where they are. An
  appearing node's platform fades in and the object grows up from it. While
  a beat is about a node its object is lifted, and it lifts a little more,
  with a glow, as it is highlighted. When a flow's pulse lands, the object that
  receives it goes down to its platform and springs back, in 0.3 s: the
  shortest pause after a beat, so a step that has ended never shows one half
  pressed. Names, cards, lines and the camera keep clear of an object at its
  highest; the checks measure it at rest. The exported diagram shows every
  object at rest.
- **Theme.** A palette (a preset or a custom palette) and a mode become CSS
  custom properties on the page; the stylesheet only refers to them. Presets
  carry a hand-picked dark variant; a custom palette without one gets a
  generated dark variant that keeps every hue and meets fixed contrast
  (text 7:1, muted text 4.5:1, accent and categories 3:1 on the background).
  Fonts are bundled as woff2 files and loaded before the scene is drawn, since
  labels are fitted by measuring them. Each ships its Latin and Latin
  Extended subsets, so languages such as Turkish (ğ, ş, İ) and Polish draw
  in the chosen font.
- **Edges.** The routed path is drawn on the floor, 12 px wide, so it
  reads beside the objects (decision 095). It runs from platform to platform,
  with nothing on its ends; small arrows inside it, 28 px apart, show its
  direction all along it, also in a still picture and in the exported diagram
  (decision 110). `flow` draws the line in, and the arrows move along it with
  the timeline. Then a pulse with a fading tail runs along the line in 1.1 s,
  bright inside a glow of the line's colour. It lands as the receiver is
  pressed down: its tail runs in and one wave spreads over the floor, in the
  same 0.3 s. The label sits on the longest visible segment, in a pill drawn
  above the nodes, with the edge's status on a chip after its words, or the
  chip alone where there are none (decision 132). The line of a proposed edge
  is dashed, a dash for each small arrow, and the two move together. A run of a saved route that
  an object hides is drawn past what it hides, or in front of it, where
  there is room; the runs that end on a platform stay. Layout
  straightens jogs shorter than a grid step that snapping leaves in a route.
  Where the layout dropped a route (an end was overridden), the engine draws
  a simple orthogonal one: straight between platforms that share enough of a
  side, otherwise with one bend.
- **Caption colours** (decision 106). The step, beat list, narration and
  interactive subtitle use the scene's node colours for whole names.
  Match the longest name first, ignoring case. Leave ambiguous names in
  the normal text colour. Mentions have at least 4.5:1 contrast against the
  theme background. Narration uses the full text colour in both formats.
  The words and timings stay the same.
- **Overlays.** HTML on top of the SVG: callout cards, badges, step caption,
  narration caption, scene title. Anchored to projected node positions. The
  stage is split into bands inside the safe area: the scene title at the top
  left, the step caption under it, the narration caption along the bottom (at
  most two lines), and the content between them, where the scene is framed.
  A caption that is turned off gives its band to the content. With the
  step captions listed (`captions.list`, decision 048), they run down a
  column on the left, a third of the width, under the scene title: each
  beat's caption appears as its beat starts and stays to the scene's end,
  solid while its beat is on and faded to 45% after, and the content moves
  to the right of the column. With `captions.place` at "bottom" (decision 049), the
  scene title and the step caption go in the bottom-left corner (42% of the
  width), above the narration, the step caption on up to two lines, and the
  scene is framed in the whole height above the narration: an isometric
  layout usually leaves that corner empty, and the checks report it when it
  does not. The beat list then rises from above the title, the current line
  at the bottom. At the top, the step band takes two lines when a step
  caption does not fit on one in the video's font. A callout card
  sits beside its node, to the right if that side is free, else the left,
  above or below, sliding along a side before covering an object or an edge
  label. It is a block, as the objects are: one even outline in its node's
  colour, a side and an underside in its shades, and its words in the
  text's colour (decision 114). The block's depth is outside the card, so it
  takes no part in where the card goes. A badge prefers the place above its object and moves aside or below to clear
  names and other obstacles. It has pointed ends and is
  outlined in its tone over a grey from the palette, so a node's state never
  reads as an edge's label pill (decision 045). Badge tones keep fixed
  hues in every palette (info is the accent, ok green, warn amber, error
  red), lightened or darkened to the accent's contrast.
- **Cards.** An optional title card opens the video and an optional end
  card closes it, set in `config.json` (see Config). The title card shows
  the title in the middle with the description under it. The end card
  shows the headline, then the link with its QR code beside it, then where
  to find the feature and the credit. The QR code is dark on a light tile
  in both modes, encodes the link as UTF-8, and grows with the link so a
  module stays at least 4 px at 720p. Only the title and the headline are
  required; every other line, and the logo, can be left out. Text wraps, to
  at most three lines for a title, headline or description. Cards have no
  step or narration caption.
- **The made-with mark** (decisions 090 and 111). Unless `mark` is false,
  the card that closes the video (the end card, the title card again, or
  the logo alone) says "Made with", then shows explAIn-it's logo (Dash and
  the name "explain it"), without an address. The line is small, its words
  muted, and it fades with the card. It is centred, on the safe area's
  bottom edge, clear of what Shorts lays over a vertical video, and above a
  bottom-right logo. A video that ends on its last scene has no card to
  carry it. The logo is drawn as shapes, so it needs no font; its letters
  take the palette's text colour, and the face and the "ai" keep their own
  (`src/engine/brand/`). `mark` covers this card and the interactive page;
  the pictures for GitHub are always signed (decision 113).
- **Logo.** Drawn as an `<img>` (an SVG runs no script that way), fitted
  inside 200×64 px at 1080p in the chosen corner of the safe area, keeping
  its aspect ratio. `align: "corner"` (the default) puts that box on the
  corner, and the image on the box's outer corner. `align: "progress"`
  centres it on the progress bar, and only a vertical video's top-right
  corner has that bar: the box rises into the top margin by half the
  difference of their heights, the image is centred in the box, it stays
  inside the frame, and the safe-area check allows that rise. On any other
  placement it stays on the corner, including a logo drawn on a title or
  end card. The every-frame logo keeps the lifted place, so it does not
  jump when a card is up. On scene frames (`show: "all"`), the band in that
  corner leaves room for it. Without an end card and a title card, the
  ending shows it in the middle, fitted inside 480×160 px.
- **Timeline.** Our own, not GSAP. Tweens with eases, staggers and labels;
  `seek(t)` sets the whole scene from `t` alone, so any frame can be rendered
  in any order. The page exposes `__seek(t)`, `__duration` and `__cues`.
- **Timing.**
  1. Each action type has a default duration, and actions always run at it:
     a pace or a short line never speeds an animation up.
  2. Narration and actions start 0.3 s into a beat. A beat lasts until the
     longer of them ends, plus the pace's pause, and at least the pace's
     shortest beat:

     | Pace | Pause after | Shortest beat |
     |---|---|---|
     | relaxed (default) | 1.0 s | 3 s |
     | normal | 0.6 s | 2 s |
     | brisk | 0.3 s | 1.5 s |

     A beat also lasts at least its step caption's reading time, 15
     characters per second, spoken or not (decision 017).
  3. Actions run in order at their default length, with the spare time
     shared out after each. An action marked `together`, of any type,
     starts with the action before it (on a beat's first action the mark
     does nothing); those that start together take as long as the longest of
     them, and the next action waits for that (decisions 121 and 127). Callouts stay
     until the narration ends, and at least until they are read: their
     title and text at 250 words a minute, plus 1 s. A callout that needs longer than its beat leaves it
     holds the beat at its end, the actions where they were, with no pause
     after: its extra second is the pause (decision 086). Badges stay
     until the scene ends. A `dim` is its beat's focus: from its start,
     every node it does not keep, and each edge touching one, fades
     back, and what it keeps comes back, so a later dim moves the focus and
     a node both keep stays bright. Each beat, as it starts, keeps what
     it is about (both ends of each edge it flows, and each node it
     raises, highlights, labels or marks: what the camera follows) and
     quiets the rest to 55%, and the edges touching them to 80%, so the way
     so far can be followed (dimmed is 22%, for both), until a dim in it; a beat about none brings everything back
     (decision 107). The last beat's focus holds through the scene's
     fade-out (decision 035). What belongs to a faded node fades with it:
     its label and icon, the badges and callouts on it, and its zone, name
     and all, once the focus keeps none of the zone's nodes (decision 042).
  4. Narration longer than the caption band's two lines is split into cues,
     between sentences, else clauses, else words; each cue is on screen for
     its share of the line's characters. A line holds 42 characters, or 28 in
     a vertical video, whose captions are larger, and whose title card holds
     2 s unless set (decision 068). The cues are `__cues` and the `.srt`.
  5. Each scene is drawn on its own layer, framed to its own nodes, and
     scenes crossfade; a scene of a few nodes is not zoomed past a fixed
     largest scale. A scene draws only the edges it flows; its nodes
     without an `appear` are there from its start, and a zone's platform
     fades in with the first of its nodes to appear.
  Narration is first: a spoken line's length is measured from its audio
  once the voice exists (the MCP `check` tool, and every render, generate
  it); before that it is estimated at 2.5 words per second. With the voice
  off, a line is timed by reading it, at 15 characters per second; with the
  narration captions off as well, nothing carries it, and it does not time
  its beat. Decision 013 says why.
- **Opening and ending.** An end card holds for max(3 s, its text length ÷
  15 characters per second). A title card is read with nothing else on
  screen, so it holds for its text length ÷ 20 characters per second, 3 to
  5 s, or as long as its `seconds` (decision 044). The title card is on screen from the first frame,
  and fades out over the scene transition (0.8 s) as the first scene fades
  in. The video ends the same way: the last scene fades out over the scene
  transition as the closing card fades in, and the card holds to the last
  frame. The closing card is the end card, or else the title card again,
  or else the logo in the middle. With none of them, the last scene fades
  to the empty background, which holds for 1.2 s.

## Audio

- **Voice.** A `TtsProvider` interface; v1 ships `kokoro-js` (Kokoro-82M ONNX,
  q8, about 92 MB, English voices). The model downloads on first use into
  the app's cache directory, `cache/models/` (`CACHE_DIR`, `./cache` by
  default); the 28 voices ship with kokoro-js, and `config.voice.id` must
  be one of them. Lines are 16-bit mono WAV at 24 kHz, keyed by model,
  kokoro-js version, voice, speed and text, so editing one line
  regenerates only that line. They are generated by the MCP `check` tool,
  by every render while the voice is on, and, from the Preview gate (3.8),
  when a project enters it. A render cannot go on without its voice: when
  the voice fails, turning it off renders without it. Decisions 012 and
  013 say why.
- **Voice models.** `config.voice.model` names a voice model from Hugging
  Face, pinned to a commit, that speaks instead of Kokoro: a Supertonic
  model, through transformers.js (Supertonic 3 speaks 31 languages, in ten
  voices). The user installs it first with `openexplain voice add`, into
  `cache/voices/`: only the files its family needs, each checked against
  the size and hash the Hub lists while it downloads, at most
  `MAX_VOICE_MODEL_BYTES` (2 GB) in all. Speaking never downloads, and a
  model that is not installed fails its line with the command to run. Its
  lines are keyed by the model, its voice and language, the speed and the
  text. Decision 073 says why.
- **Music.** Procedural, ported from the prototype's numpy code: three moods,
  each seeded, so a project always gets the same music. calm is a warm pad
  with sparse plucks (about 60 bpm); upbeat a brighter major with a bouncy
  arpeggio and a soft pulse on the beat (100 bpm); technical a cool modal
  sequence of short glassy notes over a drone (110 bpm). The music develops
  rather than loops (decision 058): it is made of sections, a new one at
  each scene of the video, on the bar nearest it. A scene longer than the
  mood's section (four bars of calm, 32 s; eight of upbeat, about 19 s, or
  of technical, about 17.5 s) is cut into even parts, none longer. Each
  section plays one of the mood's three progressions and one of its three
  patterns, unlike the section before, at a fullness: alone, full; else the
  first an intro (half the notes, no pulse), the last full, and those
  between light, full or a break (a few notes an octave higher; never right
  after the intro, nor two running). Each four-bar phrase starts the pattern
  a step later and plays it backwards in its last bar, and a note now and
  then rests (8 %) or moves to the chord note beside it (15 %). The seed
  makes every choice, and every note's phase and small changes in
  loudness.
  Music is made at 48 kHz for the video's length with the prototype's
  lowpass and echo, fades in over 3 s and out over 5 s (shorter on short
  music), and every mood sits at −22 dBFS RMS with peaks under −1 dBFS;
  `music.volumeDb` is applied in the mix. `npm run music` writes a sample.
  Decision 014 says why.
- **Mix.** Each voice line starts at its beat's narration start, and the
  voice is levelled to −18 dBFS RMS while it speaks. The music sits
  `music.volumeDb` (−12 by default) under the voice while nobody speaks,
  and dips 6 dB further while the voice speaks: it starts to dip about
  0.17 s before a line and is fully down 0.05 s before it (the prototype's
  envelope). Without a voice the music is the whole mix, so `volumeDb` has
  no effect. Voice lines (Kokoro's at 24 kHz, a voice model's at its own rate)
  are resampled to 48 kHz by windowed sinc.
  The mix
  is normalised to −16 LUFS integrated with a true peak at or below −1 dBTP
  (its spikes limited, then ffmpeg's loudnorm in two passes), written as
  `audio.wav` (16-bit, 48 kHz),
  and muxed into both videos as AAC at 192 kbps. With neither voice nor
  music the videos are silent and there is no `audio.wav`. Decision 015
  says why.

## Checks

Checks run on the server against the preview page before rendering, and write
a JSON report, `checks.json` in the project's folder, that the Preview gate
shows as warnings linked to beats. `openexplain check` and the MCP `check`
tool run them, timed by the voice. The page seeks each beat's midpoint and
reports what it draws (`__shapes()`): every node's outline, every zone's platform
and label, every edge as drawn so far, and every overlay (scene title,
captions, callouts, badges, node names, edge labels, the logo). The overlap check counts
two nodes, a node on a zone it is not in, a zone's label under another heading,
a node or an overlay, an edge through a node it does not connect, an overlay on a node
(but not a callout or badge on its own node), and two overlays. An edge
under an object counts as running through it: the object hides that stretch of
floor. The title and end cards are laid out on their own and are not
checked. Reading speed and narration fit come from the beat plan the video
plays; loudness from the soundtrack a render would make, mixed into a
scratch file and measured. A loudness warning is about the whole video, so
it names no beat. With narration-first timing a line always fits the beat
built from it, so narration fit guards that rule. Title cards, end cards
and scene titles hold their text long enough by design and are not
reading-checked. A check that cannot run (no Chrome for the layout, no
ffmpeg for loudness, no voice for narration fit and loudness) is listed in
the report as skipped, with the reason; the others still run. `openexplain check` exits 1 when it finds problems (the story
checks are advice, and do not count) and 2 when it cannot check. Layout warnings do not stop a render; the layout engine keeps
routes out from behind objects and places edge labels and badges clear of objects and
of each other. Decision 016 says why.

The Preview gate runs the same checks from a button. They wait for the
preview's sound (see Audio), so narration fit is timed by its voice and
loudness measures its soundtrack, `cache/preview/<key>.wav`, which is
mixed as a render mixes it, instead of mixing another. When the voice
failed, narration fit and loudness are skipped; when only the mix failed,
loudness is skipped with the mix's own words. Running them asks for the
sound again, so a sound that failed is tried once more. Each step (waiting,
each beat checked, done) is told over the event stream and its progress
("beat 4 of 10") read from the API; a newer run stops the older and starts
once it has ended. A file edited while the checks wait for the sound makes
them wait for the sound of the new files. The report keeps a key of the
files it checked (`filesKey`: the graph, the script, the layout and the
style), so the gate shows an older report marked as out of date rather
than hiding it. Decision 027 says why.

| Check | Measured | Warns when |
|---|---|---|
| Overlap | Node outlines and overlay boxes, at each beat's midpoint | Two elements overlap by more than 4 px (they would have to move more than 4 px apart; an edge runs more than 4 px inside a box) |
| Off frame | The same shapes | Anything leaves the format's safe area: a 5% margin on 1920×1080; on a vertical 1080×1920, 11% at the top, 12% at the right, 21% at the bottom and 6% at the left, clear of what YouTube Shorts lays over a video |
| Reading speed | Caption characters ÷ seconds on screen; a callout's seconds on screen against its words | Above 15 characters per second for a step caption, or 17 for a narration caption (a subtitle of speech also heard); a callout on screen for less than its words at 250 a minute plus 1 s |
| Narration fit | Voice length against the room its beat leaves it, from the lead-in to the beat's end | A line would need speeding up by more than 1.05× |
| Loudness | ffmpeg `ebur128` on the final mix, made by the check as a render would | Outside −16 ± 1 LUFS or true peak above −1 dBTP |
| Hook (story) | The first beat, timed as it plays | It has no narration, or takes more than 5 s (4 s in a vertical video) |
| Outcome (story) | The last beat's actions | It flows another edge, rather than showing where the flow ends |
| One thing (story) | Each narrated beat, and what starts together in any | More than two flows, where those that play together are one (decision 121), or more than two sentences (three in the Story style). More than four actions that start together, or two `dim`s that do, as only the last shows (decision 127) |
| Names what it shows (story) | Each narrated beat after the first, against the nodes it is about | Its narration says none of their names, in full or by the name's last word ("the app" for Web app), ignoring case, plurals and "'s" (decision 107) |
| Length (story) | The whole video | Outside the length of the brief's narration style; without one, outside 45 to 90 s, or 30 to 60 s for a vertical video. Under 30 s or over 180 s it says never to; a vertical video past 180 s, that YouTube will not show it as a Short |

The story checks (2.8) are pure, on the script and its plan: the Script
gate shows them as hints, `check` reports them, and the assistant's
`draft_script` repairs its own script against them. Judgement calls
(jargon, tone) stay with the LLM.

Layout problems go back to the layout engine first and to the LLM second.

The **contact sheet** is one still per beat on a single image: each beat at
its midpoint, four to a row, labelled with its number, scene, beat and time,
and outlined in red with a count when the checks found warnings there. Chrome
lays it out from a page, so the labels need no font tools. `check` writes
`contact-sheet.png` beside `checks.json`, and a small JPEG (up to 1280 px wide)
that the MCP tool returns as an image; every render writes one per theme.
Decision 018 says why.

## Rendering

- Playwright drives headless Chromium. The page is captured frame by frame at
  30 fps by seeking the timeline. 4 pages, each in a browser of its own,
  capture interleaved frames in parallel; they are put back in order and
  piped to one ffmpeg, so the video is identical to a one-page capture.
  Chromium rasterizes in full and in software, so a frame's pixels depend
  only on its time (decision 010).
- The page is built with Vite into `dist/render/` and served on `127.0.0.1`
  with the bundled fonts. The renderer puts the project's files on
  `window.__project` before the page loads; the page validates them again,
  draws them and exposes `__seek`, `__duration` and `__cues`. The dev page
  and the render page share one player, so what is previewed is what is
  rendered.
- ffmpeg encodes H.264 and AAC. Frames are piped to it as PNGs; 720p is
  captured at 1080p and scaled down. The H.264, in both formats, is High
  profile with two B-frames and closed GOPs, as YouTube recommends for
  uploads (decision 072), at CRF 23 tuned for animation, with four
  reference frames (Level 4.0 at 1080p) and a keyframe every 2 s: about
  1 MB for each 10 s at 1080p, the same to the eye as YouTube's half-second
  keyframes and CRF 18 at less than half the size (decision 082).
- **The format** (`output.format`, decision 067): `landscape`, 1920×1080,
  or `vertical`, 1080×1920, for YouTube Shorts and other phone feeds; the
  resolution names the shorter side, so a vertical 720p video is 720×1280.
  Every size that follows the frame is in one table, `src/schema/stage.ts`:
  the stage, the safe area's margins, and the resolutions' sizes. The
  player sizes the page from it, and the render, the checks, the contact
  sheet, the app's preview and the interactive page read it.
- **A camera that follows the beats** in a vertical video (decision 069):
  a layout is drawn wider than tall at every angle, so a whole scene in a
  9:16 frame is small. Each beat is framed on what it is about (both ends
  of each flow, every node it names) and the cards on them, in the content
  area, up to 3.2× closer than the scene fitted whole and at most 134 px a
  grid unit. With a manual camera, vertical retains its earlier limits of
  3× and 120 px a grid unit. A beat with no subject sees the scene whole.
  Landscape follows by default unless a scene has a manual camera or
  the author disabled “Zoom in on each step” (decision 106). Landscape
  shots use at most 1.32× zoom and 112 px a grid unit. Subjects aim to
  fit inside 76% of the content width and 82% of its height. Nearby flow
  labels count towards the shot. Names, flow labels and badges fade as a
  unit before the window cuts through them. The camera eases from shot to shot on
  the timeline (0.8 s, or half the beat), so a frame still depends only on
  its time. The scene and the cards on its nodes are seen through the
  content area; the layout checks measure what shows there.
- **The vertical column** (decision 070): a vertical video stacks its words
  at the top, in reading order: a progress bar (a segment a beat, filled as
  each starts), the scene title, the step caption as a headline and the
  narration under it, left-aligned. The scene fills the rest of the safe
  area, and is drawn on past it to the frame's foot, under what Shorts lays
  over a video there, fading out; no word is drawn there. The beat list and
  the bottom-left corner need width the frame lacks, so a vertical video
  draws its titles at the top whatever `captions.list` and `captions.place`
  say; the config keeps them for landscape. Its cards and callouts are
  narrower and the cards' type larger (`CARD_SIZES` in
  `src/schema/stage.ts`), and its end card shows the link without a QR
  code, as the phone that would read it is the one playing the video. The
  column's styles are the stage's own (`.frame .stage-progress`), so they
  never reach a page that hosts the stage.
- **A vertical video's other outputs** (decision 071): the interactive page
  keeps its own clickable step row, subtitle and controls, and the stage's
  column, without the stage's progress bar or its caption bands (a stopped
  step sits at its end, where its captions have ended), so nothing is drawn
  twice and no band is left empty; the player is at least 560 px
  wide so its controls fit, with the stage, fitted by the window's height,
  in its middle. The TL;DR card keeps the still's shape, as tall as the card
  allows. The GIF's sizes name the frame's longer side, so a vertical GIF
  is 406×720, the area of a landscape one.
- Which ffmpeg runs: the one `FFMPEG` names; else explAIn-it's own for this
  machine, when its npm package is installed (`@openexplain/ffmpeg-<platform>-<arch>`,
  for macOS and Linux on Intel and Arm); else `ffmpeg` on the PATH. Its own
  is FFmpeg with x264 and zlib, built from pinned sources with only what the
  app uses (`scripts/ffmpeg/`: the same options and checks as the Docker
  image's), linked into one program of about 6 MB (decision 064).
- The poster is the title card when there is one. Otherwise it is the
  frame in the middle of the first scene's last beat, when that scene is
  fully drawn. Outputs go in `out/<timestamp>/<theme>/`.
- One render job runs at a time, in an in-process queue, with progress over
  SSE and a cancel button: each change to a job is an event, and the page
  reads the job, with its folder in `out/`, from the API. A job names its step: the voice, line by line;
  the mix; each theme's frames, by the hundredth; then its files. When the
  Preview gate has mixed the same soundtrack (`cache/preview/<key>.wav`, its
  key a hash of what the sound follows), the render copies it instead of
  mixing again.
- A finished render writes `out/<timestamp>/render.json` last: when it
  started, its resolution, its themes and the video's length. The Render
  gate lists every folder that has one, newest first, so renders made
  before a restart, or by MCP or the CLI, are listed too; a folder without
  one is a render still running, or one stopped part way. The gate serves
  a finished render's files, in byte ranges so its player can seek, and as
  downloads (decision 028).
- **The pictures for GitHub** (decision 113): `out/<timestamp>/github/`,
  one folder a render of the video, whichever themes it has; the page alone
  comes without them, as it opens no Chrome. GitHub's Markdown
  runs no script and shows no iframe, but plays an animated SVG as an image.
  - `scene-light.svg` and `scene-dark.svg`: the GIF's clip, held for 1.5 s
    at its end before it starts again. `scene-light-still.svg` and
    `scene-dark-still.svg`: the middle of the clip's last beat, for a reader
    who turned motion off.
  - `scene.md`: a `<picture>` to paste, which shows the file of the
    reader's theme and motion setting. It names the files alone, so they go
    in the folder of the page it is pasted into. A vertical clip is shown
    400 px wide.
  - **With `explainerUrl`** they open the interactive page: `scene.md` links the
    pictures to it, and the strip has a button, "Play with sound" when that
    render's page carries the voice, else "Play at your own pace". The
    address is not in the SVGs, where a link would open nothing. Without it
    there is no link and no button.
  - Each file is whole in itself: CSS keyframes and the part of the video's
    font that it uses, with no script, no link and no address outside. Every
    text of the project is escaped. A clip aims under 100 KB.
  - The motion is the engine's own (`src/engine/picture/`): the page is put
    at each frame of the clip, how each element looks is noted, and as few
    keyframes as follow that within a small tolerance are written. Something
    the picture has no way to draw or to move stops the render with an error
    that names it, before the frames are captured.
  - A strip under the clip says "Made with" and shows explAIn-it's logo,
    also when `mark` is off.
- Outputs per theme (light, dark or both):
  - `video.mp4`: with captions and audio
  - `video-clean.mp4`: no burned-in narration captions (the step captions
    stay), with audio. It is captured in the same pass, a second screenshot
    of each frame with the narration hidden, so capture takes about twice
    as long; with narration captions off it is a copy of `video.mp4`.
  - `captions.srt`
  - `audio.wav`, when the video has voice or music
  - `poster.png`
  - `contact-sheet.png`
  - `scene.gif`: one scene, for a chat or a pull request, where a GIF
    plays inline and a video does not. It is the second scene when there
    is one, else the first, from its first beat to the last that ends within
    15 s, cut from `video.mp4` (so its captions are burned in), with no
    sound, aiming under 5 MB: ffmpeg makes a palette for the clip and
    tries smaller sizes until one fits, keeping the smallest when none does
    (decision 052).
  - `card.png`: the TL;DR card, 1200 × 630 (the size link previews
    show): `card.json`'s headline and points on the left, a still of the
    GIF's scene, all drawn, on the right, in the video's palette and theme;
    long text shrinks until it fits (decision 053).
  - `storyboard.jpg`: the storyboard strip, the video told without sound
    in one image, for Slack, a ticket or a pull request: the video's title,
    then up to eight stills, numbered, each over its step caption, in the
    video's palette and theme. A video of up to eight beats shows every
    beat; a longer one, eight spread from the first beat to the last. Each
    still is the beat's midpoint, as the contact sheet takes it, without the
    narration. A JPEG aiming under 1 MB, at smaller tiles until it fits
    (`STRIP_LIMITS`, `STRIP_SIDES`; decision 075).
  - `diagram.svg` and `diagram.png`: the whole graph as one still, every
    node, zone and edge with its label, drawn by the video's renderer in
    its palette and theme, framed together and cut to the drawing. The SVG
    needs no page styles: each element carries its computed look, in
    colours any viewer reads; its text names the video's font, which a
    viewer without it replaces (decision 057).
  - `diagram.md`: the graph as a fenced Mermaid block, titled, with its
    edges unnamed (`a -->|"label"| b`), which GitHub draws when it is
    pasted; Notion takes it as a Mermaid code block.
  - `explainer.html` (the only file when the page alone is made, which mixes
    the voice and opens no Chrome): the interactive page, one HTML file that opens from
    a file, offline, and fetches nothing: the video's own player, script
    and stylesheet inlined, the project in it as JSON, and its font as data
    URLs, about 0.7 MB. The reader steps through it: Next plays the next
    step (a card or a beat) and stops on it, Back shows the one before,
    Play runs to the end of the last step and rests there, drawn (a video
    without a closing card fades on to an empty stage); the arrow keys and
    Space do the same. The
    narration shows as text, line by line while a step
    plays and whole once it rests, in place of the burned-in captions.
    A step that rests, or is paused on its way there, keeps its callouts on
    screen, and its caption where the stage has one, though the video fades
    them by its end; they fade as the page plays on, the caption at once when
    the next one comes up. Playing through, everything is as in the video
    (decision 126). It
    shows on the stage (decision 097): in the narration band when the stage
    keeps one, else under a vertical stage's safe area, else resting on the
    safe area's bottom edge over the scene, at the video's narration size
    on a backing of the background; a step without narration shows none. It
    goes as the last beat ends, before a closing card has faded in. A
    transcript, behind a button beside the theme's, lists every step by
    scene, and clicking one plays it. What opens at the player never takes
    from its size (decision 119): the transcript is under it as one row,
    left to right as the progress bar runs, with the step on screen kept in
    view; in a window without the height for that, a list beside the player,
    or else over the stage's edge, ending above the spoken line. In a chat,
    in an element on a page and on a phone it is always under. A row
    of segments under the stage, one a step, shows how far the reader is:
    the step on screen fills its segment as it plays, as a story's bar
    does, and is full at rest, as played steps are. While it plays, the
    page's body has `data-playing`, for a host that plays it from its own
    buttons.
    The controls are drawn in the video's palette: Play filled in its
    accent, the step's number as a chip like the scene's. On hover or
    keyboard focus each says what a press does, and its key. On its own the
    page fills the window: the stage as large as both the width and the
    height allow, in the middle, so the controls stay on screen on a phone
    held sideways; on a narrow or short page the bar is smaller, and a
    button (or F) shows it full screen where the browser allows. The
    address names the step at rest (`#step=3`), so a link opens on it.
    **Presenting** (decision 093): Present (or P) shows the stage alone,
    full screen, with the voice off and the clock stopped, so the presenter
    speaks; the arrows and a clicker's PageDown and PageUp step it (those
    two scroll the page otherwise), and P again, or leaving full screen,
    ends it. Speaker notes (or N) open a second window that follows the
    step: its number and scene, its caption, the spoken line to read, and
    the next step's caption, with Back and Next. The page writes in that
    window itself, or sends it messages where it may not (the app serves
    the page sandboxed, in an origin of its own; decision 114). Open them before
    presenting: some browsers (Chrome on Linux) leave full screen when a
    window opens, which ends presenting. In a chat the notes button
    is not shown; neither button shows on a phone. Unless the project's
    `mark` is false, a quiet link to the project, "Made with" and
    explAIn-it's logo, sits in the stage's top-right corner, in its
    margin, and takes no height of its own (decision 117). A project's own
    logo in that corner sends it to the bottom-right one. A small stage
    shows the logo alone, reaching just under its thinner margin, and a
    landscape one keeps it at the top, beside the project's own. It stays on the closing card, whose own mark the page
    leaves out; while presenting it is hidden, and the card shows its own.
    **Make your own from this** (decision 094): a button opens an app's
    `#/make?explain=<payload>` page in a new tab, the payload being the
    page's graph and script written as an `explain` block, deflated and
    base64url, so no server holds it. The app is the local one
    (`http://127.0.0.1:3975`) unless the page names another: renders write
    `EXPLAIN_IT_APP_URL` into it. The app's page shows what the link holds
    (its title, parts, scenes and steps, and the block) and makes the
    project only when the user clicks Make the project (`POST
    /api/projects/import`, as `import_explain` does), at its Graph gate,
    from the default look. The button shows in an embed on any page, but
    not in a chat, nor on a phone, nor for a project the format cannot
    carry as it is (11.2's notes). A link opens to at most 256 KiB, and
    what a chat adds to it (`&utm_source=…`, percent-encoding) is let go.
    `EXPLAIN_IT_APP_URL` must be http or https with no query or `#`; a
    render checks it before it starts.
    Each node and edge can be clicked, or reached with Tab and opened with
    Enter (decision 088): on hover a node's object lifts with a shadow and an edge's
    line thickens with its arrows. It opens its details with the
    part's name, a short line on what kind of thing it is (a node's kind
    and zone, an edge's ends), and only what its author wrote of it
    (decision 095): its note from `notes.json`, the note for the step
    shown, and a Read more link, each only when there is one; its
    status as a word beside its name, and its functions, under "Code", or
    "Suggested code" when it is only proposed (decisions 122 and 132): each is
    trimmed to a line, and a click on it or its button shows it whole; a part with
    none shows its name and kind, and a node what it gets and sends, which
    it always lists from the graph's own edges: each one's label and the
    part at its other end (decision 114). The details open at the box
    (decision 119), as a block in its colour like a callout: near it, never
    over a callout, a badge, a title, a logo, the made-with mark or the
    spoken line, and over part of the box itself or another only where there
    is no better spot; a callout a step at rest keeps past its time is covered
    where there is no spot off it (decision 126). They hold
    still while a scene pans, out of sight once that costs them their spot,
    move with the box from step to step, and are out of sight while it is not
    on screen. Where there is no such spot they open under the player, and
    stay in sight there; so they do on a stage narrower than 700 px, unless
    the window has empty sides for them, as beside a vertical video. While a
    step plays they never go from one place to the other. Their close button, Escape or a
    click on the picture, on no part of it, closes them. They and the
    transcript open and close each on its own. Where some node has a note, a tip
    says "Click a box for details" ("Tap" on a touch screen) from the first
    time the page rests on a beat until a part is opened, on each visit
    (decision 118): at the empty end of the scene title's row, or under the
    stage where it is narrower than 800 px, vertical, or has its title at
    the bottom. It takes no clicks, waits while a card shows, and is not
    shown while presenting. A host can offer a question button
    (the page's data `ask: { label }`, at most 24 characters): it shows in
    the controls and in the details, and a press posts
    `{ type: "explain-it:ask", part? }` to the frame's parent and
    dispatches it as an `explain-it:ask` event on the window; the page
    asks nothing itself and shows no button without it. It
    opens in its folder's theme, with a button for the other; with reduced
    motion, each step is shown drawn, and Play shows one step at a time.
    The app serves it sandboxed (`Content-Security-Policy: sandbox
    allow-scripts allow-popups allow-popups-to-escape-sandbox`), so its
    script never runs as the app; a link it opens, such as Read more, opens
    in a tab of its own. It carries the
    voice when the video has one: the narration alone, mixed as the
    soundtrack is but without music, as mono AAC at 48 kbps (about 0.36 MB
    a minute), up to 4 MiB of audio (about 11 minutes; a third more once
    in the page as base64), past which it is left out. An authoring app can
    also supply a canonical mono, 16-bit PCM WAV as an embedded data URL,
    up to 16 MiB decoded (decision 096). While that WAV plays its clock
    advances the diagram. The voice is off
    until the reader turns it on; then it says what plays (a step, or the
    rest of the video) and stops where that stops; with reduced motion it
    says the step shown drawn, except on Back. Selecting that step again
    replays its narration while the diagram stays drawn. No music
    (decisions 060 and 061).

## LLM

- **The assistant is an agent.** The in-app LLM calls the same tools as an
  MCP agent, in-process, on the chat's own project, reads the same guide with
  the house rules, and stops for the user's approval at each gate. Like an
  MCP agent whose user reviews (decisions 059 and 112), it has
  `approve_gate`, and the same tools hold it to the gates: no script before the graph is approved, no render before
  the script is. Its instructions allow `approve_gate` only when the user approved that gate in their last message (the
  model is trusted to follow them; the server checks only that the gate is
  the one reached and its file is valid). It reads the
  conversation as text (not its earlier tool calls), and the project through
  `get_project`. Its tool results leave out links and times, so a recorded
  conversation replays exactly. A turn stops at `MAX_AGENT_STEPS` steps (16). It has every MCP project
  tool but `create_project`, `list_projects` and `get_guide`, which a chat on
  one project has no use for.
- **Drafting tools.** Drafting a gate's file is one of the assistant's
  tools, which only the app has (an IDE's agent drafts itself): one
  structured call with the repair loop, its prompt in `src/llm/prompts/` as
  Markdown, built from the authoring guide's part on that file and the house
  rules, never written again. `draft_graph` (5.3) drafts graph.json from the
  user's description and the context files the assistant names, with a
  brief to suggest (who the video is for and what to remember), what
  it assumed and at most two questions, and saves it as `update_graph`
  does. `draft_script` (5.4) drafts storyboard.json for the graph once a
  brief is agreed, following it and the house rules; the story checks and
  the quick checks send its answer back for repair, and when the repairs run
  out the last script that fits the graph is kept, with what is left, for
  the assistant to say. It suggests a title card, and an end card and a
  palette when the user asked for them (5.9). Both drafts carry only web
  addresses the user typed, never one from a context file: another link on
  the end card is left out, and a draft that says one elsewhere is refused
  (decision 100). An edit, a layout repair, shorter words and what the
  assistant saves itself are held to the same: they may keep an address the project has, and
  add only one the user typed. A context file is sent between tags its text
  cannot close (decision 125). A change the user asks
  for in the chat ("rename X", "add a retry step", "shorten beat 3") goes
  to `edit_graph` or `edit_script` (5.5): one structured call that answers
  with a JSON Patch on the current file, applied and checked as the file
  is, so everything it does not touch stays as it was. Nothing is streamed: the graph
  shows in the Graph gate once it is saved (decision 039).
- **Checks become fixes.** The quick checks run after every script change,
  and the full checks when the Preview gate opens and before a render. The
  assistant reports what they find in plain words, each with a Fix, and
  only problems it has not reported yet. A fix that changes the user's
  words (a shorter caption or line, which the LLM proposes) is offered
  first; a layout fix (a box put by hand laid out again) is applied and
  said. A layout problem that does not cover goes to the LLM (5.6), which
  may shorten labels or move nodes to another scene, never a box by
  coordinates; its repair is offered, as it changes the user's words, and
  the next checks say whether it worked (decision 040). Every fix can be undone, unless what it changed has changed since
  (decision 038).
  The assistant runs the checks on its own drafts and repairs them before
  showing them, so most problems never reach the user.
- Vercel AI SDK. Providers: OpenRouter (default), Anthropic's own API for a
  Claude key (native structured output), and any OpenAI-compatible
  endpoint (OpenAI, Ollama, LM Studio). Settings: base URL, API key, model.
  The OpenRouter and Anthropic presets suggest a model their API knows
  (`claude-opus-5-5` for Anthropic); for OpenAI and local endpoints the
  user names the model. A key echoed in an endpoint's error is never
  repeated.
  One model for every call in v1.
- Drafting is one of the assistant's tools: one structured call per file,
  each with its own zod schema:
  - **Graph:** the chat and context in, `graph.json` out. Streamed, so the
    Mermaid view builds up live.
  - **Script:** the approved graph in, `storyboard.json` out.
  - **Edit:** a chat message and the current JSON in, a JSON Patch out, so the
    model cannot silently drop parts it was not asked to change.
- Every result is validated (schema, then references between graph and
  storyboard, then the checks that apply). Errors are sent back to the model,
  at most twice.
- The client makes two kinds of call: a structured call (JSON in a
  schema's shape) and an agent's step (the conversation so far and the tools
  on offer in, the model's text and the tools it calls out; the agent runs
  them). Both are recorded and replayed the same way.
- One client for every endpoint: the AI SDK's Anthropic provider for
  `api.anthropic.com`, its OpenAI-compatible provider for the rest, with the
  settings read on every call. A failed call names its cause so
  the user can act on it: a refused key, an unknown model or base URL, a
  host that cannot be reached, a missing key. An endpoint on this machine
  (Ollama, LM Studio) needs no key. Calls to Claude's API and OpenRouter
  ask for at most `MAX_OUTPUT_TOKENS` (16,000): asked for no limit,
  OpenRouter holds the model's whole output limit against the credit and
  refuses the call when that costs more than the credit left. Other
  endpoints keep their own limit, as some refuse `max_tokens`.
- Calls to a Claude model through OpenRouter (`anthropic/…`) ask it to cache
  the prompt (`cache_control`, five minutes): the guide every call repeats
  is then read at a tenth of the input price. The provider client reports
  what each call used (tokens in and out, cache reads and writes, and the
  cost where OpenRouter gives it) to a caller that counts what a task
  spent; `npm run llm:record` prints it for the calls it records.
- Prompts live in `src/llm/prompts/` as Markdown files. `npm run prompts`
  bundles them into `src/llm/prompt-texts.ts`, so the calls read no files and
  run where there is no file system, such as a Worker; a test fails when the
  bundle is out of date.
- Context: pasted text and uploaded `.md`, `.txt`, `.mmd` and source files
  (`CONTEXT_EXTENSIONS`), kept as text in the project's `context/`, up to
  100,000 characters in total (`MAX_CONTEXT_CHARS`). Above that nothing is
  kept, and the user is told by how much and asked to remove or trim a
  file; nothing is summarised silently. A binary file is refused. The
  assistant's prompt lists the files by name and size, and its
  `read_context` tool reads one when it needs it, so the text is not sent
  on every step (decision 036). Context is added from the chat: attach a
  file, or add what is typed in the message box as a file.
- The README lists models tested for structured output. Local models are best
  effort.

## MCP

The running app serves an MCP endpoint at `http://127.0.0.1:3975/mcp`
(Streamable HTTP), using the official MCP TypeScript SDK. It shares the
process, project folders, render queue and preview pages with the web app, and
works the same under Docker. The app must be running for the IDE to connect.

The app's **Connect** page (`#/connect`) adds the server to a coding agent
(decision 063): an install link for Cursor and for VS Code, which ask
before they add it; the command for Claude Code; the config for Claude
Desktop, through the `mcp-remote` bridge. The address is the one the page is
opened at. The empty project list points to it, and so does the server's
start-up line (`docker logs explain-it` under Docker). Under Docker,
`HOST_PROJECTS_DIR` names the projects folder as the user's machine sees it:
a path in the projects folder, in a tool's result or error, is given in it,
for an agent outside the container to open the file. Paths an agent passes
in, such as a logo's, are still read inside the container.

In MCP mode explAIn-it makes no LLM calls. The IDE's agent reads the user's
repository, writes the graph and storyboard, and calls the tools below. The
server validates, lays out, checks, previews and renders.

| Tool | Does | Returns |
|---|---|---|
| `get_guide` | Reads the authoring guide | The guide as text, with the house rules, the same as `explain_flow` |
| `list_projects` | Lists projects | Names, gates, last update |
| `get_project` | Reads one project | Its files, the notes on its parts when it has some (`notes`), the current gate, the house rules, and what each colour category looks like in its palette (`colours`) |
| `create_project` | Creates a project from a graph, with optional `sources` (a list of `{ path, commit }`) | Validation errors or the Mermaid, the next step, and a preview link |
| `import_excalidraw` | Creates a project from an Excalidraw drawing's graph, at the graph gate | Errors, or the Mermaid, the notes on what was skipped, the next step, and a preview link |
| `import_explain` | Creates a project from an `explain` block: its graph and storyboard, at the graph gate | Errors by line and column, or the Mermaid, the next step, and a preview link |
| `update_graph` | Replaces the graph or applies a JSON Patch | Errors or the Mermaid; stale beats; the next step |
| `set_brief` | Replaces the story brief | Errors or the brief, and a preview link |
| `set_card` | Replaces the TL;DR card | Errors or the card, and a preview link |
| `set_notes` | Replaces the notes on the parts, `notes.json` | Errors (a note over 140 characters is one, and a fourth function) or the notes, and a preview link |
| `set_storyboard` | Replaces the storyboard or applies a JSON Patch; for a user who reviews, once the graph is approved | Errors, timing (measured for lines already voiced, else estimated, with a count of each), check warnings; the next step |
| `approve_gate` | For a user who reviews: records that they approved the gate the project is at (the graph, then the script) | The gate approved and the gate reached; or why not |
| `set_style` | Updates `config.json`; `lookChosen` records that the user settled the whole look, `saveAsDefault` keeps the look for new projects | The config, a preview link |
| `set_defaults` | Keeps what new explainers are made with: `make`, `sound`, `voice`, `review`, and a project's look by its `slug`; `forget` clears them | The defaults, and what a new explainer would still ask |
| `check` | Generates the voice if needed and runs the checks | The report (readiness, the voice, every check by beat, the timing) and the contact sheet as an image |
| `render` | Makes the interactive page alone or the video (`make`), with the `sound` and `voice` the user said | A job and what is being made, or `questions`, three at most, or why not |
| `render_status` | Reads a render job | Progress, then the output paths and the links that open the interactive page; after the first explainer, a step to offer keeping the choices |
| `cancel_render` | Cancels a queued or running render | The job; no partial files are left |
| `explain_change` | Sums up a change's video, to post where the change is discussed | Markdown from the script (name, takeaway, each scene's captions, the files covered, the GIF when given as `gif_url`, the video's link when given as `video_url`), the graph as a Mermaid block to paste, and the newest render's video, poster, GIF, card, storyboard strip, diagram and interactive page paths |
| `show_explainer` | Shows the interactive page in the chat, where the host draws MCP Apps | The slug, theme, title, what is shown and the file's path for the agent; the page's data in `_meta`, for the page alone |
| `show_look_picker` | Shows a picker for the look in the chat, where the host draws MCP Apps (4.8) | The open questions and each palette's colours, in its text and `_meta`, for the picker |
| `look_sample` | Only for the picker: a few seconds of a voice reading the script, or of a music mood | WAV audio |

A client that initializes gets a session (`Mcp-Session-Id`, decision 080):
its own MCP server on the shared projects, answering on a stream of
events (no tool asks the user on it since decision 112); GET opens its
stream and DELETE ends it, and a session unused for an hour is let go. A
request without a session gets a fresh server and answers with JSON, and
GET or DELETE without one answer 405. It sits behind the same host and
origin checks as the API. Tool arguments are checked by the project's own
schemas, so an error names its place (`graph.nodes[2].kind: …`) the way
the rest of the app does, and an error about a project ends with its
preview link. A JSON Patch is RFC 6902. `set_style`'s settings merge like
a JSON Merge Patch (RFC 7386): objects merge, `null` removes, anything else
replaces. A logo comes as an absolute file path or a data URL and is
checked like any logo before it is copied into `assets/`; a logo named in
the settings must already be there. Graph changes are laid out again at
once, keeping manual positions, and `update_graph` also lists the
storyboard lines the new graph breaks. A broken `layout.json` or
`config.json` that a tool replaces is reported as a warning. Changes to one
project are made one at a time.

Gates only move forward. **Over MCP nothing waits for an approval** (decision
112): the agent writes the graph, the story and the script and renders,
and its user sees the result. At most three questions are asked, all at
once: a page or a video, the sound, and the voice. A question is left out
when the request answers it, the project's `config.json` does as written, or
the user's defaults do. `render` returns the ones still open as `questions`
and makes nothing until it is called with the answers. The server never
sends a form, and the rest of the look is never asked: it comes from the
default look, else explAIn-it's own. A project made once is made the same
way again, a page or a video, unless the user says otherwise.

**The defaults** say what is made without asking: `make` and `review` in
`.defaults.json` in the projects folder, and the sound and the voice in the
default look, so each is kept once. A project made before they were set
takes the sound and the voice from them at its next render, unless its own
`config.json` names a voice. `set_defaults` changes them in the chat,
Settings in the app, and `get_guide` tells the agent what they settle, so it
knows before it starts. After a user's first explainer, `render_status`
tells the agent to offer keeping the choices, once. With `review`, the user
approves the graph and then the script as in the app (decision 059).

A render that finishes also moves the project to the Render
gate, from any gate before it, so the app shows its files: its files have
arrived, and the checks ran before it (decision 078). Every change is
announced over SSE, so an open preview page follows along. Decision 011
says why.

A browser opens one event stream to the app, whatever the number of its
tabs and panels: one tab holds it and passes its events to the others over
a `BroadcastChannel`, and when that tab closes the next takes over (a Web
Lock); a browser without these opens one stream per tab. Chrome allows
six open connections to one host across all its tabs, so a stream per
panel left a reload or a request waiting (decision 077).

**Explaining a change.** A second prompt, `explain_change` (with an optional
`change`, such as "pull request #105"), adds to the guide how to explain a
code change the agent has the diff of: a graph of only the parts it touches,
named as the code names them, with the changed files as `sources`; a
`before-after` brief; three scenes, Before, After and What to review; then
check, render, and `explain_change` for the summary to post with the video.
The summary is made from the script alone, so it says what the video says,
and it names the files it covers, or says they were not recorded. It links
the video and shows the GIF only at addresses given as `video_url` and
`gif_url`, never a path or address of this machine; the tool returns the
render's video, poster, GIF and card paths for the agent to put there. The agent posts only when the user says so (decision 051).

**Guidance.** An MCP prompt, `explain_flow`, and the tool descriptions carry
what the agent needs to write good files: the schemas, the limits, the node
kinds and actions, how to shape the whole story (who it is for, the one
thing to remember, the hook, the length, and one of a few story shapes in
`src/schema/story.ts`), how to tell it in beats, and what to ask the
user. The in-app LLM prompts are built from the same guidance.
The guide is one text in `src/guidance/` (`authoringGuide()`): the file
formats are generated from the zod schemas as TypeScript-like types, with
every field, limit, default and description, and the other lists come
from the code, so it cannot drift from what the tools accept. The prompt takes an optional
`topic`. An agent cannot open a prompt by itself (an IDE offers it to the
user, as a slash command in Claude Code), so `get_guide` returns the same
text, and the graph and storyboard tools carry a short summary of their
format that points at it.

**In the app** the same guide has steps of its own (`authoringGuide({ where:
"app" })`): the page beside the chat shows what each gate makes, so the
assistant never pastes the graph or the script; it says what it made and asks. Its tools leave
out the Mermaid too. Everything after the steps is the same text.

**Approval** over MCP (decisions 059 and 112) is only for a user whose
defaults say `review`. Then the guide has the agent show the Mermaid, and
later the script, and wait for a yes; `create_project`, `update_graph` and
`set_storyboard` repeat the step (`nextStep`), `set_storyboard` refuses a
project whose graph is not approved, and `render` one whose script is not.
The agent records the yes with `approve_gate`, only on the user's word (given
in advance, in so many words, counts), or the user approves in the web app.
For everyone else `nextStep` says to go straight on. The in-app assistant
always waits: its user has each file beside the chat. Every tool result
includes the preview link.

**In the chat** (decision 062). `show_explainer` names the interactive
page as an MCP App (`ui://explain-it/explainer.html`, the
`io.modelcontextprotocol/ui` extension), which hosts that draw MCP Apps
(Cursor, VS Code, Claude Desktop) show in the chat; others show its text.
The page is the same build as `explainer.html` with no project in it; it
greets the host and takes the project from the tool's result: the newest
render's page in the theme asked for (the project's own when none is, light
when it has both), or before a render, the project as it stands, timed by
its cached voice and carrying it when every line is cached, else silent.
The agent's text is a few lines (the slug, the theme, the title, what is
shown, the file and a preview link); the data goes in the result's
`_meta`. Where a host drops `_meta` (Cursor), the page asks for it: the
app-only tool `explainer_data`, then `show_explainer` itself, then the
resource `explain-it://explainer/{slug}{?theme}`, each within 30 seconds,
and says why when none answers. Its fonts load from bytes, so the host's
default policy, which allows no font source, does not stop them, and in a
chat its bar is smaller.

**The look picker** (decision 084). `show_look_picker` draws a page in the
chat, as `show_explainer` does, for the look: the open questions as
choices, the palettes as swatches, a ▶ beside each voice and music mood
that plays a few seconds of it (`look_sample`), a logo to drop, the cards'
words, and whether to keep the look for new projects. Its data is in the
tool's text as well as its `_meta`, since some hosts drop `_meta`. Save
calls `set_style` with `lookChosen` (and `saveAsDefault`), the same tool an
agent calls, since some hosts keep app-only tools from a page, and the
answers are checked by `lookAnswers`. It is shown only when the user asks
to choose the look by eye (decision 112), never as a step.
The page then adds a
message to the chat (`ui/message`) for the agent to go on, or asks the user
to say so where the host cannot. Save is a button, not a form's submit,
which a sandbox without forms would block. The page is built like the
interactive page, into `dist/look-picker`.

**Projects** created over MCP live in the server's `projects/` folder, like any
other. Exporting a project into the user's repository comes later.

**Setup.** The README gives a one-line configuration for Claude Code, Cursor
and VS Code, and a walkthrough. The repository carries `.mcp.json` (read by
Claude Code and VS Code) and `.cursor/mcp.json`, both pointing at the
default address. A stdio shim that starts the app when it is not running
comes later.

**The plugin** (decision 076). `plugin/` is one plugin for Cursor and
Claude Code. It carries two MCP servers and a skill: write a `.explain`
file, check it and play it, with no app (decision 136). `openexplain` is the chat's own
server (decision 139), which the agent starts with `npx -y openexplain mcp`; `explain-it` is the
running app's address. The app is for a
voice, a video or a pull request's pack; for those the skill says when to show the page with
`show_explainer`, and in Claude Code, publishing `explainer.html` as a claude.ai
artifact when the user asks. It has three manifests side by side: the open Agent Plugins
format (`plugin.json`, `mcp.json`); Claude Code's (`.claude-plugin/plugin.json`);
and Cursor's (`.cursor-plugin/plugin.json`, with a logo), which is what
Cursor reads, as its own plugins show (7.8b). Claude Code and Cursor both
connect to the app with a server of type `http`. All are named
`explain-it` and carry the app's version. The repository is a marketplace for each:
`.claude-plugin/marketplace.json` and `.cursor-plugin/marketplace.json` list
`plugin/`. The plugin never starts the app: for the parts that need it, it must already be running.

## Mermaid

- Input: `flowchart` (and `graph`) only. Subgraphs become zones.
- Parsing uses the full `mermaid` package (pinned version) with jsdom globals
  on the server, reading nodes, edges and subgraphs from the diagram's
  internal database. This is not a public Mermaid API, so it is wrapped in one
  module with round-trip tests. It runs in a worker thread of its own, so the
  browser globals Mermaid needs never reach the server's thread, where other
  libraries (transformers.js) would take them for a browser.
- Reading back: each node's kind comes from its shape (the shapes the
  generator writes); a node named without brackets keeps the kind it had; icons and categories, and the order of nodes, come from
  the graph before the edit, matched by id. An edge keeps the id the diagram
  names (`from id@--> to`); an edge without one takes the id of the previous
  edge between the same nodes, or `<from>_to_<to>`. The title comes from the
  diagram's front matter, else the graph before.
- What the graph cannot hold is kept as near as it can be and named in notes:
  styling (`style`, `classDef`, `class`, `:::`, `linkStyle`) and `click`
  lines, shapes with no kind (a service, or the node's kind before), line
  kinds other than a plain arrow, nested subgraphs (each its own zone). A
  diagram that is not a flowchart, or that Mermaid cannot read, is an error
  naming its line in the text as written (Mermaid counts without the front
  matter and `%%{init}%%` directives, so its count is mapped back); a graph the schema refuses names the node or edge
  (decision 021).
- A diagram is made to fit the graph before it is read (decision 128). An id
  the schema refuses (`A`, `:app`, `End`) gets one made from it, as the
  `explain` format makes ids; one it takes is never changed. A label or title
  that is too long is cut (a label to its first line, at a word), with the
  whole of it in a note. A node or group without a name takes its id, or
  `Group 1`. A group that an arrow names gets a node of its own in its zone,
  with its name, and a note. HTML in a label or title is left out but for
  `<br>`, and a typed `->` becomes `→`. What still does not fit, such as more than 36 nodes,
  is an error.
- A diagram read with no graph before it is coloured in palette categories
  (decision 129): by its groups when two or more hold nodes, each group and
  its nodes sharing one; else by the fills its author gave (`style`,
  `classDef`), and a line whose fill is used is then not in the notes.
  Categories no other node has by its kind are given first. Edges stay in the
  accent. A plain box whose whole name is a database's or a person's (`Redis`,
  `User`) takes that kind; an emoji before the name, a number after it, and a
  database's tag or "DB" (`redis:7-alpine`) do not count.
- The web UI renders Mermaid on the client.
- The graph gate is the diagram, with the code it is drawn from beside it, in
  CodeMirror. The code is read on the server as it is typed (after a short
  pause), so the notes on what the graph leaves out, and an error marked on
  its line, show before saving. Save keeps the code as written and writes
  `graph.json` the way MCP's
  `update_graph` does: the layout again, keeping manual positions, and the
  beats an edit touches marked stale. A project with no graph starts from a
  small diagram, and the gate cannot be approved while edits are unsaved
  (decision 022).
- The style gate is the video, with the form in the Edit tab. The video is
  the render page's player, in an iframe of its own, drawing the unsaved
  form straight away; it plays without its sound, and has buttons for the
  title card, each beat and the end. Save sends what changed as a JSON Merge Patch with any
  new logo files and writes `config.json` the way MCP's `set_style` does;
  the gate cannot be approved while changes are unsaved (decision 024).
  The form is one list of groups (decision 120): the look (theme, output,
  camera), the cards and the logo, the sound, the colours in the diagram, and
  where the video is shown. Only the theme is open to start with; a closed
  group says what it is set to, and is marked while it has changes not saved.
  The title card's group sets how long it holds (Auto, which is 2 s in a
  vertical video, or 2 to 10 s). Camera has Zoom, Left or right and Up or
  down sliders for one scene at a time, with Reset (decision 044). Link from
  GitHub takes the interactive page's address (`explainerUrl`).
  The colours list the nodes, edges and areas (zones), each with the
  palette's category swatches, the default marked; a node's row can give its
  colour to every node of its kind. Save writes only the categories in
  `graph.json`, with nothing laid out again and no beat stale (decision 043).
  Its sound has samples: the voice speaks the script's first line (a
  sentence of its own when there is no narration yet) in the chosen voice
  and speed (or in the voice model `config.json` names, which the panel
  shows in place of the Kokoro voices; it is set in the file or over MCP), cached with the video's lines, and the music plays 15 s of the
  chosen mood and take at the chosen volume (decision 025).
- The preview gate plays the video with its sound. Opening it
  speaks every line not cached yet, with progress ("line 4 of 10") over the
  event stream, then mixes the soundtrack as the render does, into
  `cache/preview/<key>.wav`, the key a hash of the voice model and the
  files the sound follows; a change to them makes it again, speaking only
  the lines that changed. Until it is ready the video plays silently with
  estimated timing; then the picture follows the soundtrack's clock, timed
  by the measured narration. Under it a strip of the beats by scene, each
  with when it starts: the one on screen is marked, a click goes to it, and a
  beat the checks warned about carries the count (decision 026). A link opens
  the beat on screen in the Script gate. The Checks tab beside it runs the
  checks (see Checks) and lists their warnings, those about the
  whole video and the skipped checks first, then those at beats in the
  order they show; a click on one goes to where it shows, and the list stays.
  Under them is the contact sheet the checks drew. The tab's name has the
  number of warnings. A report older than
  the files is shown, marked as out of date (decision 027).
- The render gate renders the video with the style's theme and
  resolution, or others chosen there without changing the style. A render
  under way says its step ("Speaking line 4 of 10", "Capturing the light
  video: frame 812 of 1950") with a bar and Cancel; renders queue behind
  it. The newest render is open: its video plays inline, its poster first,
  with a button to download it and one to open the interactive page; every
  file is listed under that with its size, grouped by what it is for, and the
  pictures for GitHub apart. A render in both themes has a tab for each.
  Earlier renders are closed to a line (decision 028).

## The `explain` format

One block of plain text that holds a graph, the story told over it and,
in its header, the look and sound, easy to write by hand or with any
chatbot (decisions 091 and 099). It is read in the core (`src/explain/`),
into the graph, the storyboard and the config, and written back from them;
the same schemas check it, so its limits are theirs. A file ends in
`.explain`. In Markdown the block's fence is named `explain-it`, and in a
page it is a `<script type="text/vnd.explain-it">` (decision 133).
[`docs/format.md`](docs/format.md) teaches it on one page, as version 1, with
a prompt for any chatbot and the files another reader must read or refuse
(decision 134). A file the project writes new, or exports, starts with a comment that
says how to play it; one taken out of a project's file stays out (decision 136).

````text
```explain-it
title: Checkout in our shop

Shopper: actor
Web app: service [in Our shop]
Stock: database [in Our shop, icon box]
Our shop: zone [id shop, colour c3]

# Checkout
- The shopper clicks pay in the web app.
  "Can a paid order run out of stock?"
  show Shopper, Web app
  Shopper -> Web app: Pay
- The app holds the stock first.
  show Stock
  Web app -> Stock: Reserve stock [colour c2]
  callout Stock: Held first | Stock is held before any payment is taken.
  badge Stock: Held [tone ok]
- The shopper's order is placed.
  dim all but Shopper, Stock
```
````

- **One statement a line.** `title:`, `nodes:`, `notes:`, `about:`,
  `link:`, `code:` and `status:` are keywords (outside a step, `Notes: document` still declares a
  node). Blank lines, `//` comments and a code fence
  around the block are skipped. Indentation is free; a step's lines are
  indented only to read well.
- **The graph.** `title: …` names it (else the first scene's title).
  `Name: kind` declares a node (`actor`, `service`, `database`, `queue`,
  `document`, `decision`, `external`) or a zone (`Name: zone`).
  `A -> B: label` adds an edge; a node an arrow names and nothing declares
  is a service. Indented under a node's declaration or an arrow outside a
  step, `about: …` says what the part is and `link: https://…` where to read
  more (decision 095); they become `notes.json`'s note and link for it,
  one of each a part, and the writer puts them back under it. In the
  same place, `code Checkout: placeOrder(basket: Basket): Order`
  names a function it is in the code, with or without a class, up to three,
  and `status: proposed` says it is not there yet (decisions 122 and 132). These two
  are read in lower case only, so a node named `Code` or `Status` still is one.
- **Options** go in a trailing `[key value, …]`: `id`, `icon`, `in <zone>`,
  `colour` and `at` on a node; `id` and `colour` on a zone or an edge; `id`
  on a scene or a step; `tone` on a badge (`info` unless set); `together`,
  which has no value, on any line that says what happens in a step.
- **A box placed by hand** says where it stands: `Stock: database [at 6 2]`,
  two numbers across then down the floor's grid (decision 101). It is
  `layout.json`'s override for that node, so it wins over the computed
  place, and the layout snaps it to the half step as it does any override.
  No app drags boxes; a place comes from the checks' layout fix (5.6), from
  `layout.json`, or from the text.
- **A graph alone.** A block with no scene and no step is a graph without a
  storyboard, as a project is before its script; it writes back without
  one.
- **Names.** A node or zone is named by its id, or else by its label, in
  any case; a label several share is an error that asks for the id. Ids
  not given are made from the name: its words in lower case joined
  by `_` (`Web app` → `web_app`), numbered when taken, and never one the
  text gives elsewhere. An edge's comes from its label, else
  `<from>_to_<to>`; a step's from its caption.
- **The story.** `# Title` starts a scene; `- Caption` starts a step (a
  beat). Under a step: a line in double quotes is spoken (several join with
  a space); `notes: …` are the author's own; `show A, B` makes nodes
  appear; `A -> B` sends a flow along the edge between them, and adds it if
  there is none (`A -> B: label | flow label` gives the flow its own label;
  `[id …]` picks one edge of several); `highlight A`; `callout A: title |
  text` (the title is optional); `badge A: text [tone ok]`;
  `dim all but A, B`. The actions keep their order. One that
  ends in `[together]` starts with the action above it, so
  `Shop -> Orders: Ask` and then `Shop -> Stock: Ask [together]` ask both at
  the same time (decisions 121 and 127); `show A, B [together]` brings both in
  with the line above. A failure edge is an
  edge with a colour of its own (`All passed? -> GitHub Actions: failed
  [colour c4]` in `ci-pipeline`), often with an error badge.
- **A scene's nodes** are those its steps name, in the order they name
  them, unless `nodes: A, B, …` under its title lists them. Nodes a scene
  lists and does not `show` are there from its start (Engine).
- **Errors** name the line and column: what the format cannot read first,
  then what the schemas refuse, at the line that wrote it
  (`line 7, column 1: caption: 74 characters, max 60`).
- **Writing it back** declares every node, zone and edge first, in the
  graph's order, then the scenes. It writes an id, a scene's nodes or an
  arrow's id only where the reader would not arrive at them by itself, so
  text → project → text gives the same text. A label that cannot name its
  thing on a line (a comma, a colon, `|`, brackets or `->`, or a start such as
  `show`, which a step's line has) names it by its
  id. Exporting reads the block again and names each part that comes back
  different, or the line that does not read (CLI `export`). It writes `at`
  for each box placed by hand, and a project with no script yet as its
  graph alone; "Make your own from this" (12.4) carries the places too.
- **Importing** (CLI `import`, MCP `import_explain`) makes a project with
  the graph laid out, its boxes placed by hand where the block says, and the
  storyboard when the block has one, at the graph gate: in the
  app the user still approves the graph and the script. Its look is the default look with the
  block's header over it. Exporting a project and importing the block gives
  the same layout.

### The look and sound

Lines at the top, before the first scene, say the project's `config.json`
(decision 099). Each is optional, and may be given once, in any order:

````text
```explain-it
title: Checkout in our shop
palette: sunset, light
font: manrope
view: isometric
camera: still
format: landscape 1080p
pace: relaxed
voice: af_heart 1
captions: narration, steps, size M, top
music: calm, take 3, -12 dB
logo: logo-light.svg, logo-dark.svg, bottom-right
mark: on
start card: Checkout in our shop
start text: Stock is held first, so a paid order never runs out.
end card: See how orders are handled
end link: https://example.com/docs/checkout
end where: Help centre › Orders

Shopper: actor

# The gate [zoom 1.15, move 0 -0.04]
- The shopper pays.
  show Shopper
- The app holds the stock.
- The order is placed.
```
````

| Line | Says | In `config.json` |
|---|---|---|
| `palette:` | A palette, `light`, `dark` or `both`, or the two | `theme` |
| `colours:`, `dark colours:` | A palette of your own: `background #…, surface #…, text #…, muted #…, accent #…, categories #… #…`; `palette:` then says only the mode | `theme.palette` |
| `font:` | A bundled font's id | `font` |
| `view:` | The angle | `angle` |
| `camera:` | `follow` or `still` | `follow` |
| `format:` | The shape, the resolution, or both | `output` |
| `pace:` | The pacing | `pacing` |
| `voice:` | A voice, a speed, or both; `off` for none | `voice` |
| `voice model:` | `owner/name@commit`, then `voice F1` and `language tr` where the model has several | `voice.model` |
| `captions:` | Which of `narration`, `steps` and `list` show, or `none`; `size M`; `top` or `bottom` | `captions` |
| `music:` | A mood, `take 3` (the seed), a level in dB; `off` for none | `music` |
| `logo:` | The light mode's file, then the dark mode's (`dark logo.svg` when that is the only one), the corner, `show …`, `align …`; or `none` | `logo` |
| `mark:` | `on` or `off`: the made-with line | `mark` |
| `page link:` | The https address of the interactive page, which the pictures for GitHub open | `explainerUrl` |
| `start card:`, `start text:`, `start time:` | The title card: its title, its text, its time (`4 s`); `start card: none` for no card | `cards.title` |
| `end card:`, `end link:`, `end where:`, `end credit:` | The closing card; `end card: none` for no card | `cards.end` |
| `# Title [zoom 1.2, move 0.1 -0.05]` | The scene's camera: its zoom, and how far it moves right and down | `camera` |

- **What a line leaves out** stays as the default look has it: `palette:
  dark` keeps the palette, `voice: af_bella` the speed. Four things are
  replaced whole, so two projects' never mix: a logo, a card, a custom
  palette, and the voice with its model (naming a voice drops the default
  look's model). `captions:` that names what shows hides the rest; one that
  names only a size or a place hides nothing. A `voice:` or `music:` line
  without `off` turns it on.
- **A card's text** is the rest of its line. In double quotes it is taken
  as it is, for a text that would read as something else (`"none"`).
- **A node wins**: `Voice: service` declares a node, as before these lines.
- **Errors** name the word that does not fit and what does (`line 2,
  column 10: "sunsett" does not fit palette: …`), or the config's own limit
  at its line.
- **Logo files** are named, not held: they lie beside the block. `import`
  copies them into the project; one that is missing or not an image is left
  out with a note, and the project is still made. Text sent over MCP or
  pasted in the app brings no files, so its logo is left out with a note.
- **Exporting** (CLI `export`) writes every line but an empty `page link:`
  (no default look has one), also for what the project
  does not have (`logo: none`), so the block looks the same over anyone's
  default look. With `--out`, the logo's files are copied beside the block;
  one whose name another file there has is numbered (`logo-light-2.svg`),
  never written over it. A `config.json` that does not read is named, and
  the block is written without these lines.
- **Changing a look in a text** (`src/explain/edit.ts`), as the project's
  file does (15.3): `changeLook(text, before, after)` writes the lines whose
  config changed, each whole, and leaves every other line as typed, comments
  and spacing included. A card, a palette and the voice are written with all
  their lines, as they are read. A new line goes where an export puts it. It
  works while another line of the text is wrong, except for a scene's
  camera, which needs the scenes' ids. `removeLook(text, keys)` takes look
  lines out, with those that need them (`end link:` goes with `end card:`).
- The player package (12.1) lays a block's look over the default look: a
  font from the folder beside its script and a logo from beside the page
  (15.4, decision 104). "Make your own from this" links carry no look.

## Excalidraw

A drawing made in Excalidraw imports as a graph (decision 092), with
`openexplain import drawing.excalidraw` or the MCP tool
`import_excalidraw`. The core reads the file's JSON (or what Excalidraw
copies to the clipboard) and keeps only what a graph can hold:

| In the drawing | In the graph |
|---|---|
| A rectangle, ellipse or diamond | A node named by its text: a service, an actor or a decision, unless the text ends with a kind in brackets (`Stock (database)`) |
| An arrow between two such shapes | An edge labelled by its text; a head only at the start points it the other way |
| A line attached to two such shapes | The same |
| A frame | A zone named by the frame's name (`Frame 1` when it has none); the shapes in it are in the zone |
| A shape around others | A zone, as a frame is (`Group 1` when it has no name) |
| Text that stands alone, with an arrow to it | A node |
| Anything else (other text, pictures, freehand, a loose arrow, a shape with no name and no arrow, a step's number: one or two digits, when other shapes have words) | Left out |

What the author attached comes first: a text to its shape, an arrow to what it
joins. The rest is read by where it is (decision 130, `readPlaces`): text on a
shape names it; an arrow joins the nearest shape within 20 pixels of its end, else text
that stands alone there, while there is room for it as a node;
a node is in the innermost shape around it; and a group's name is above or
below all that is in it. Two shapes, one in the other, with one name between
them are one node. An arrow to a group joins a node that stands for it.
Groups are coloured, and names say a kind, as in a new Mermaid diagram
(decision 129), but for a diamond, which is a decision.

Ids are made from the labels, as the `explain` format makes them. A label
longer than the schema takes is cut at a word. What is left out, made up or guessed is in the notes, one for all that
are alike, and a cut label has its own; the CLI prints them and the MCP
result returns them. A drawing where no shape has a name or an arrow is an
error. The project has no storyboard:
it starts at its graph gate, and the script is written as for any graph.

## App and stack

- Node 24 LTS, TypeScript (strict), one npm package.
- Web: Vite and React, styled with Tailwind (decision 023). Server: Hono.
  Progress: Server-Sent Events.
- The app's look is Paper Studio (decision 115): warm paper, ink controls,
  and lime for what is chosen now, in Space Grotesk, Inter and JetBrains
  Mono, bundled. It is light or dark as the system is, or as chosen in the
  app, which the browser keeps; the videos keep their own theme. Home starts
  a project and finds one by its name or folder; the settings show one part
  at a time, each with an address (`#/settings/story`).
- `npm run dev` for development. `npm start` runs one Node process that
  serves the built UI and the API.
- The server listens on `127.0.0.1:3975` by default. No login, no telemetry.
  Its terminal says what happens, a line each with the time (6.15): an
  agent connecting over MCP, a project made, a gate approved, and a render
  queued, started, at each step and each quarter of its frames, then done
  with its folder, failed with why, or cancelled; a tool call over MCP it
  refuses, with its first reason; checks that could not run, and why; and
  a request that fails on the server (a bug, a broken disk), by its first
  line, answered to the page as an error that points at the terminal. A
  request the app turns down (bad input, a gate not reached) is answered to
  the page only. Each line is one line of plain text,
  cut at 300 characters, whatever a client's name or an error held.
  Nothing is sent anywhere.
  `VOICE=tone` swaps Kokoro for a tone a word, with no model, for the
  browser test. `HOST` and `EXPLAIN_IT_PORT`, else `PORT`, change where it
  listens: 3975 by default, "EXPL" on a phone keypad, as 3000 is many dev
  servers' (decision 083). The Claude Code plugin reads `EXPLAIN_IT_PORT`
  too; Cursor's and the repository's configs name 3975. Under `npm run
  dev`, that port is Vite's dev server and `DEV_API_PORT`, 3001 by default,
  the API behind it. `EXPLAIN_IT_APP_URL` names the app an interactive
  page's "Make your own from this" opens (a hosted one, say), the local
  one by default. `PROJECTS_DIR` sets where the
  projects folder is (`./projects` by default), and `PUBLIC_URL` the
  address preview links use when the app sits behind a proxy, as it does
  under `npm run dev`. With no login, the API
  answers only its own pages: it refuses requests addressed to another host
  name (DNS rebinding) or sent from another site's page, takes request bodies
  only as JSON (which a cross-site form cannot send), and caps them at 1 MB,
  except a style edit, which may carry two logos (about 6 MB). Uploaded
  files are checked by type and size; a logo comes from the page as data,
  never as a path on the server.
- Keys: read from `.env`; the settings page writes to it. Docker users pass
  `-e OPENROUTER_API_KEY=…`. The variables are `LLM_BASE_URL` (OpenRouter by
  default), `LLM_MODEL` and `LLM_API_KEY`, with `OPENROUTER_API_KEY` read as
  the key when `LLM_API_KEY` is not set. The model is picked from a list,
  grouped by family (Claude, Gemini, GPT and others; OpenRouter's ids, or
  Anthropic's and OpenAI's own for their APIs), on the settings page and
  above the chat's message box, both writing `LLM_MODEL`, or typed as
  "Another model…"; a local or custom endpoint has the box alone
  (decision 050). Each setting is looked up in the
  environment first, then in `.env`, so a variable the environment sets wins
  (even `OPENROUTER_API_KEY` over an `LLM_API_KEY` in `.env`), and the page
  shows it but cannot change it. Only its owner
  can read the `.env` the page writes, and the page sees the key only as its
  last four characters. `ENV_FILE` moves the file (decision 019).
  The app has no TLS, so a key never travels over plain HTTP between
  machines: the page saves a key only when it is opened at a name of this
  machine (`localhost`, `127.0.0.1`, `[::1]`), and a base URL may use
  `http://` only for this machine or Docker's `host.docker.internal`. Any
  program on this machine can still call the API; with no login, that is
  accepted.
- Visuals: Lucide icons (ISC); about 8 bundled OFL fonts; about 6 palettes,
  each with light and dark variants.
- Layout: elkjs (EPL-2.0, used as a dependency).
- Tests: Vitest. LLM calls are recorded as fixtures and replayed in CI, so CI
  needs no API key. Each example's beats are drawn as stills (light, and
  each scene's last beat dark, plus oauth-login's scenes at the wide and high
  angles, with the beat list and with the titles at the bottom, and its
  closing card, light and dark; timed by the estimated voice, 960 px wide)
  and compared with the golden stills
  in `golden/` within a small tolerance; CI runs them, the render test and
  the layout repair inside the Docker image's test stage, where the golden
  stills are made, so the browser and fonts match (decision 046).
- Lint and format: Biome.

### CLI

```text
openexplain [start]
openexplain --help
openexplain render <project> [--make page|video] [--theme light|dark|both] [--resolution 720p]
openexplain check  <project>
openexplain import <file> [--name <name>]   a project from an explain block or a .excalidraw drawing, at its graph gate
openexplain export <project> [--out <file>] a project as an explain block; what it cannot say goes to stderr
openexplain voice add <owner/name>[@revision]   install a voice model (decision 073)
openexplain voice list
```

Creating and editing projects happens in the web UI, or from an
`explain` block with `import`. `openexplain` alone
starts the app, as `npm start` does.

### npm

One line installs and starts the app with only Node:
`npx -y openexplain` (decision 065). It is a launcher, and its command has
the same name (decision 137); the app is `@openexplain/app` (decision 066).

- **A `.explain` file needs no app** (20.3, decision 135). `check`, `play` and
  `link` with a `.explain` file run in the launcher itself, from Node 20.12, and install
  nothing: the package carries them as one script, with the player's.
  `check` names mistakes by line and column and exits 1 when there are any.
  `play` writes one page that holds the player and the story, into the cache
  folder's `pages/` or where `--out` says (never over a file it did not make),
  and opens it; `--no-open` only prints its address. `play --watch` serves the
  page on 127.0.0.1 alone, at a free port, and shows each saved change, or what
  is wrong with it. `link` prints an address of the hosted app (or
  `EXPLAIN_IT_APP_URL`'s) with the file after its `#`, so nothing is uploaded. A file over 256 KB is
  refused. A header's logo, and any font but the default, are not in the page;
  the command says so. `--help` lists these and the app's commands, with no
  install. `check` on a project folder is still the app's.
  `init` offers one line on the format for the folder's `AGENTS.md`, and adds
  it, once, only after a yes in the terminal or as `--yes` (20.4).
- **`edit` opens a copy in the online editor** (20.7, decision 138), at
  `#/edit?explain=<payload>&file=<name>` of the hosted app (or `EXPLAIN_IT_APP_URL`), through a
  page in the cache that goes on to it. It prints the address, and `--no-open` does
  only that. The file itself is never written; one with a mistake opens too.
- **`mcp` serves an agent with no app** (20.8, decision 139), on its input and output:
  `explain_format`, `check_story` and `show_story`, which take a story's text and only read.
  `show_story` draws the player in the chat as an MCP App. The app's own server, at `/mcp`, is another.
- **The launcher** has no dependencies, so npx installs it at once. On its
  first run it installs the app of its own version with npm into
  `<cache>/app/<version>`, then runs the app's command with the same
  arguments, passing on its exit code and stop signals. The install goes
  into a hidden folder renamed when complete, so a failed one is tried
  again on the next run; once a version is in, older versions' folders are
  removed. `EXPLAIN_IT_APP` (a list, separated as `PATH` is) installs other
  packages in place of the app, such as packed tarballs before a release.

- The package is `src/` as JavaScript in the same layout (Node strips no
  types under `node_modules`), the pages built into `dist/`, and the
  assets, examples and prompts as git has them (`npm run package`, which
  makes the launcher's package too). It
  depends only on what its server and command line import; the web app's
  libraries are built into `dist/web`.
- ffmpeg comes with it: the packages of decision 064 are its optional
  dependencies, so npm installs the one for the machine (macOS and Linux).
- The browser: `CHROME_PATH`, else the installed Chrome, else, when there is
  none, Chrome's headless shell, fetched once into the cache with
  Playwright's installer (about 100 MB), the same one the image has. On a
  bare Linux machine it may need system libraries; its error names the
  command.
- Installed, it keeps the projects in `~/explain-it`, as the Docker line
  does, and the cache and the settings (`.env`) where the system keeps an
  app's: `~/Library/Caches` and `~/Library/Application Support` on macOS,
  `~/.cache` and `~/.config` (or the XDG folders) on Linux. Run from a
  checkout, it keeps the repository's `projects/`, `cache/` and `.env`.
  The environment's `PROJECTS_DIR`, `CACHE_DIR` and `ENV_FILE` win.
- A port in use says so, as explAIn-it is most often running already.
- On Linux x64, the voice engine's installer (`onnxruntime-node` 1.21.0,
  which transformers.js pins) fetches a GPU build that is no longer there,
  and the install fails, unless `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` is set.
  The launcher sets it for the app's install, unless the user set it.
- npm 11 warns about a dependency's install script that `allowScripts`
  does not cover, and blocks it by default from npm 12: the launcher writes
  a `package.json` in the install's folder whose `allowScripts` allows
  those the app needs (`onnxruntime-node`, `sharp`, `protobufjs`; decision
  081). The deprecated `boolean` npm still warns about comes with the voice
  engine's installer (`global-agent`, through `roarr`), and cannot go.
- `openexplain service install` starts the app at login, and now: a launchd
  agent on macOS, its output in `~/Library/Logs/explain-it.log`; a systemd
  user unit on Linux, which starts at login (at boot only with
  `loginctl enable-linger`). It runs `npx -y openexplain` with the
  node and npx that ran `service install`, so each login takes the newest
  version, and a start that fails (offline, the port taken) tries again a
  minute later. Installing again restarts it. `openexplain service
  uninstall` stops it and removes the file. Windows keeps it running with
  Docker.
- CI packs the app, the launcher and the machine's ffmpeg, runs
  `npx -y` on the launcher from an empty folder, renders an example and
  serves the pages, on Linux (Intel and Arm, the Arm one with no Chrome)
  and macOS. A release tag publishes the ffmpeg packages, then the app,
  then the launcher.
- Releases follow the merged PR titles (decision 089): a workflow keeps
  one release PR open with the next version, by Conventional Commits
  (before 1.0, `feat` or a breaking change bumps the minor, `fix` and
  `perf` the patch; other types release nothing), and its CHANGELOG draft. A maintainer rewrites
  the section for users and merges it, which tags the release, makes the
  GitHub release from that section, and publishes.

### The player package

Any page can show an explainer with one script, `explain-player.js`, the
npm package `@openexplain/player` (12.1, decision 103), which CDNs
serve. Its address names the file, so the script finds the folder beside
it (decision 104). It is a classic script, so a page opened as a file
plays it offline. `defer` lets the page show while it downloads; without
it, it still works:

```html
<script defer src="https://cdn.jsdelivr.net/npm/@openexplain/player@0/explain-player.js"></script>
<explain-it-player>
  <script type="text/vnd.explain-it">
    title: Checkout
    ...
  </script>
</explain-it-player>
```

- The element plays the `explain` block inside it (or its own text). The
  reader's browser makes the project: the format reads it, elkjs lays it
  out with the boxes placed by hand kept, and the header's look goes over
  the default look. A mistake shows in the player by its line and column,
  and as the element's `data-error`; an empty block, or one with no scene,
  says it has nothing to play. An element with no block and no text waits
  for `mount`. Ready, the element has `data-ready`, and `data-playing`
  while it plays.
- `ExplainIt.mount(element, source, app?)` does the same from code (once
  the page has loaded, when the script is deferred), with a
  block's text or a project as `explainer.html` carries it (its fonts may
  be left out for the default font's; its `ask` is left out, as the host's
  question button is the interactive page's). It resolves once the player
  is ready, and refuses an element that already shows one; after a failure
  the same element may be tried again.
- Taken off the page, an `<explain-it-player>` stops and lets go of the window, so the browser
  can sweep it; put back, it is at its step (20.9, decision 140). For any other element, the page
  calls `leave` and `comeBack` on what `mount` resolves to.
- `explain-loader.js`, beside it in the package, is for a site with few stories (14.1, decision 141). It is
  about 1 KB and fetches the player when an `<explain-it-player>` is within about a screen of the reader,
  on a page the site opened without loading too. Until then, or if the player does not load, the element shows its own text.
- The element's `step` attribute is the step it opens on, drawn to its end; the first when it names none. Its
  `data-step` is the one on show (14.6).
- The player needs no `eval`, so a page with a strict content policy has nothing to block but inline styles.
- The element's `app` attribute names where "Make your own from this"
  opens (12.4); the local app when none does. The made-with mark shows
  unless the look's `mark` is off.
- Each player draws in its own shadow root, so the page's styles and its
  own never meet, and keeps its own theme. It takes the width the page
  gives it; the page's narrow-width rules apply to that width. It takes
  keys only while the reader is in it (a click on the stage puts them
  there), never changes the page's title or address, and goes full screen
  alone. Presenting, the speaker notes, step links, the host's question
  button and a voice are the interactive page's.
- The script carries the layout engine, every icon and the default font:
  about 2.4 MB, 0.8 MB gzipped, in ASCII alone, so a page that names no
  charset still reads it. The other fonts are in a `fonts/` folder beside
  the script (15.4, decision 104): a header's font loads from it before
  the first label is measured. A header's logo loads from beside the page,
  as an `<img>` would find it; a header names a file, never a folder or a
  site. A font or logo that does not load is named on the console: the
  font shows in the default one, the logo is left out, and the player
  plays. A project from code that brings no fonts takes the folder's too.
  `npm run package` makes the package, with the licences of what the
  script bundles (`LICENSES.md`) and the fonts'.
- The interactive page is built from the same code: a mount function told
  whether it owns the window, so `explainer.html` is the same to a reader.

### The Markdown plugins

`@openexplain/markdown` (14.1b, decision 142) makes an `explain-it` fenced block play on a docs site. It has a plugin
for each engine: `/remark` (Docusaurus), `/satteri` (Astro and Starlight, since Astro 7) and `/markdown-it` (VitePress).
Each puts an `<explain-it-player>` in the block's place, with the story as its text, and leaves every other block to the
site. `loaderScript` is the loader's address, at the package's own version, which the site adds to its pages. The package
has no dependencies.

### The VS Code extension

`openexplain.explain-it` (14.6, decision 143) plays a `.explain` file beside its text when asked. It reads the text as it is
in the editor, 200 ms after the last key, and underlines each mistake from its column to its line's end. A change is drawn out of sight on the step
on show, then swapped in; a text with a mistake leaves the last story playing and names the mistake above it. `explain-it` blocks play in the built-in
Markdown preview. It runs in untrusted folders too, as it runs nothing of theirs, and fetches and sends nothing.

### Docker

A slim Node base (Debian) with Chrome's headless shell and an ffmpeg built
with only what explAIn-it uses, for Intel and Arm machines, published to
GHCR from CI when a release is tagged (decisions 041 and 055). The headless
shell is the Chromium the app's `playwright-core` pins, so the image draws
with the browser the tests use; text is not hinted (`--font-render-hinting=none`). The voice model is not in the image: it downloads into the cache
volume the first time a voice is generated. Nor are voice models from
Hugging Face: `docker run … ghcr.io/openexplain/explain-it openexplain voice add
<owner/name>`, with the same cache volume, installs one there.

The install is this one line, then the Connect page (decision 063). It runs
in the background, starts again with Docker, keeps the projects in
`~/explain-it` and the cache and the settings in named volumes:

```sh
docker run -d --name explain-it --restart unless-stopped -p 127.0.0.1:3975:3975 -v "$HOME/explain-it:/app/projects" -e HOST_PROJECTS_DIR="$HOME/explain-it" -v explain-it-cache:/app/cache -v explain-it-config:/app/config ghcr.io/openexplain/explain-it
```

- Inside the container the app listens on every interface (`HOST=0.0.0.0`);
  publishing the port on `127.0.0.1` keeps it on this machine.
- A key saved in the settings page goes to `/app/config/.env`
  (`ENV_FILE`), its own volume, never beside the projects. A key passed
  with `-e` needs no file.
- It runs as the image's `node` user (uid 1000). On Linux, folders mounted
  from the host and owned by another user need `--user "$(id -u):$(id -g)"`.
- The image carries GPL and LGPL parts; `NOTICE.md`, copied into it, says
  which and where their source is.
- The CLI is in the image: `docker run … ghcr.io/openexplain/explain-it
  openexplain render projects/<name>`.

Supported: macOS and Linux natively; Windows through Docker.

## Repository layout

```text
src/
  schema/      zod schemas for graph, storyboard, config, project
  layout/      elkjs layout, grid snapping, overrides
  engine/      iso, edges, overlays, timeline, theme (browser)
  audio/       tts providers, music, mix
  checks/      overlap, frame, reading speed, narration fit, loudness, contact sheet
  render/      capture, encode, outputs, job queue
  share/       the outputs' pure parts: card, Mermaid, the interactive page's steps
  explainer/   the interactive page (browser), written into each render
  light/       check, play and link for a `.explain` file, with only the core: the launcher carries them (20.3)
  player/      the player package (browser): the interactive page in an element of any page (12.1), and its loader (14.1a)
  vscode/      the VS Code extension's code; its manifest and colours are in vscode/ at the root (14.6)
  markdown/    the Markdown plugins package: an `explain-it` block as a player, for remark, Sätteri and markdown-it (14.1b)
  look-picker/ the look picker (browser), an MCP App the chat draws (4.8)
  mermaid/     parse and generate
  explain/     the `explain` format: read and write
  excalidraw/  an Excalidraw drawing as a graph
  imported/    what the readers of diagrams share: colours by group, kinds by name
  guidance/    authoring guidance shared by the MCP prompt and the LLM prompts
  llm/         client, calls, repair loop, prompts/, fixtures
  mcp/         MCP endpoint and tools
  server/      Hono app, projects API, SSE, settings
  web/         React app: chat, gates, panels, player
  cli/         render and check
assets/        the videos' bundled fonts with their licences (the app's own is in src/web/fonts; palettes are in src/engine/theme; icons come from lucide)
examples/      oauth-login, ci-pipeline, checkout (approved projects)
golden/        the examples' golden stills, one per beat
schemas/       generated JSON Schemas
docs/          ARCHITECTURE.md and other docs
```

## Examples

Three approved example projects in `examples/`, which render without an API
key and also serve as test fixtures:

- **OAuth login**: browser, app, identity provider, token exchange.
- **CI pipeline**: push, lint, tests and build side by side, a gate with a
  failure branch back to the pipeline, then the registry and staging. Dark,
  with a camera on its second scene.
- **Checkout**: shopper, order service, stock held before the payment
  provider takes the money, confirmation email.

OAuth login uses the default look. The CI pipeline and checkout examples
each have their own palette and font, their own colours for some nodes,
edges and areas, title and end cards, a logo and a brief, so the three show
the range; they began as the assistant's recorded drafts, edited by hand.

## Milestones

1. **Engine.** The CLI renders a hand-written example to MP4, with no LLM and
   no voice.
2. **Audio and checks.** Voice, narration-first timing, music, mix, checks,
   contact sheet.
3. **Web app.** The five gates, Mermaid round-trip, editors, preview, render queue.
4. **MCP.** The endpoint, the tools and the `explain_flow` prompt: the first
   way to make a video end to end, from the IDE, with no LLM in explAIn-it.
5. **The assistant.** The in-app LLM as an agent with the MCP tools, checks
   in the chat with Fix and undo, graph and script drafting through it, edits
   through chat, layout repair.
6. **Ship.** Docker on GHCR, three examples, docs, v0.1.0.

The pull requests that make up each milestone are listed in [`ROADMAP.md`](ROADMAP.md).

## Licences

- explAIn-it is MIT. The videos people make are theirs.
- Dependencies: Mermaid (MIT) with jsdom (MIT) to parse it on the server,
  CodeMirror (MIT, the graph editor), Tailwind CSS (MIT, the app's styles),
  Playwright (Apache-2.0), Kokoro-82M and
  kokoro-js (Apache-2.0), transformers.js (Apache-2.0), onnxruntime-node
  (MIT), AI SDK (Apache-2.0), MCP TypeScript SDK (MIT),
  fast-json-patch (MIT),
  subset-font (BSD-3-Clause) with harfbuzzjs (MIT), which cut a picture's
  font to its letters, Lucide (ISC), elkjs (EPL-2.0), qrcode-generator (MIT, the end card's QR
  code; jsQR, Apache-2.0, checks it in tests),
  fonts (OFL), ffmpeg (LGPL/GPL, called as a separate program).
- Two parts the voice brings in are not permissive and run in the app's
  process: eSpeak NG (GPL-3.0-or-later), bundled in kokoro-js's
  `phonemizer`, and libvips (LGPL-3.0-or-later), in `sharp`. A build that
  includes them, such as the Docker image, must meet those licences.
  Decision 012 says why.
- Voice models are downloaded by the user from Hugging Face, under their
  own licences; none ships with explAIn-it. Supertonic 3's weights are
  under the OpenRAIL-M licence, which allows commercial use but forbids
  some uses, and those restrictions pass on to whoever uses its speech.
  `openexplain voice add` does not judge a licence: before it downloads, it
  prints the licence the model card names, or says it names none and that
  the user must find out the terms, and `voice list` shows it again. It
  installs a model with a restrictive licence or none all the same; using
  it within its terms is the user's part. Decision 073.
- The Docker image also carries FFmpeg and x264 (GPL-2.0-or-later). The
  image records which Debian source FFmpeg was built from, and `NOTICE.md`
  makes a written offer of the source of the image's GPL and LGPL software,
  valid for three years after an image version was last available
  (decision 056).
- explAIn-it's own ffmpeg packages on npm are GPL-2.0-or-later too: each
  carries the licences and a `SOURCE` naming the exact archives it was
  built from, and the same offer covers them (decision 064).
- No GSAP and no MusicGen.
