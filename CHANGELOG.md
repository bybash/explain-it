# Changelog

What each release adds, for people who use explAIn-it. The plan and the
reasons are in [`ROADMAP.md`](ROADMAP.md) and [`docs/decisions/`](docs/decisions/README.md).

## [0.9.0](https://github.com/bybash/explain-it/compare/v0.8.0...v0.9.0) (2026-12-23)


### Features

* **engine:** a shape for each kind [16.4B.2] ([#231](https://github.com/bybash/explain-it/issues/231)) ([c53ff26](https://github.com/bybash/explain-it/commit/c53ff26808ea0c1277efb7ca16745afdcac9fdff))
* **engine:** boxes that react [16.5] ([#232](https://github.com/bybash/explain-it/issues/232)) ([78b89d4](https://github.com/bybash/explain-it/commit/78b89d46d1dd999675a9f36cfacdc492cff7e38b))
* **engine:** framing and coloured captions [16.2] ([#226](https://github.com/bybash/explain-it/issues/226)) ([507d0e7](https://github.com/bybash/explain-it/commit/507d0e74af473b5e9acf16ffa481590f0d857d8e))
* **engine:** one subject a beat [16.3] ([#228](https://github.com/bybash/explain-it/issues/228)) ([fbad471](https://github.com/bybash/explain-it/commit/fbad471fedca31b60ee453d18ea1eae01c9eee3b))
* **engine:** our logo in the made-with mark [14.3a] ([#236](https://github.com/bybash/explain-it/issues/236)) ([4d3e129](https://github.com/bybash/explain-it/commit/4d3e129eb30baac7906b7ff1c227d4e3bc668aa6))
* **engine:** packets and the floor [16.6] ([#233](https://github.com/bybash/explain-it/issues/233)) ([38c767b](https://github.com/bybash/explain-it/commit/38c767b385140e7deb7cb9b5bc756e72d1a50e30))
* **engine:** upright names [16.1] ([#225](https://github.com/bybash/explain-it/issues/225)) ([274f5b8](https://github.com/bybash/explain-it/commit/274f5b8f813731b3091b64cc77336d0dc3efc041))
* **explain:** boxes placed by hand, and a graph alone, in a text [15.3b] ([#218](https://github.com/bybash/explain-it/issues/218)) ([17b9d88](https://github.com/bybash/explain-it/commit/17b9d887566f6bb8f1888ec311eff45f0bee87fe))
* **explain:** change a look line and keep the rest as typed [15.3a] ([#216](https://github.com/bybash/explain-it/issues/216)) ([ac0f8a2](https://github.com/bybash/explain-it/commit/ac0f8a27a726b74df06a293a11fff68d67e03986))
* **explainer:** block cards, tooltips, notes that open, and our logo in the app ([#241](https://github.com/bybash/explain-it/issues/241)) ([061f01b](https://github.com/bybash/explain-it/commit/061f01bf264c2dfff4a0ba42b215012af2978547))
* **explain:** the look and sound in the file's header [15.1] ([#215](https://github.com/bybash/explain-it/issues/215)) ([a3c15bc](https://github.com/bybash/explain-it/commit/a3c15bc315670f5db0980adfaccbd28c15ff2f96))
* **llm:** bundle the prompts so drafting runs without a file system ([#210](https://github.com/bybash/explain-it/issues/210)) ([38d26e0](https://github.com/bybash/explain-it/commit/38d26e051be2b36b74ac042b0f3ef50e035d8f69))
* **llm:** cache Claude prompts on OpenRouter and report each call's usage ([#212](https://github.com/bybash/explain-it/issues/212)) ([be28145](https://github.com/bybash/explain-it/commit/be28145b2fb8d6020bc420c9c197274d05eaf152))
* **llm:** fuller drafts, with an end card, a palette and only the user's links [5.9] ([#217](https://github.com/bybash/explain-it/issues/217)) ([ee69e61](https://github.com/bybash/explain-it/commit/ee69e615492bdbd0e8cb4be7828464cac380f6a4))
* **mcp:** ask less over MCP [4.9] ([#237](https://github.com/bybash/explain-it/issues/237)) ([c5c1970](https://github.com/bybash/explain-it/commit/c5c19707c8cd45085902d35e27357ef8b4ca49b2))
* **player:** the player as a package [12.1] ([#221](https://github.com/bybash/explain-it/issues/221)) ([772d362](https://github.com/bybash/explain-it/commit/772d362aedf688067401086fd01c7aa93a857c75))
* **player:** the player reads the header [15.4] ([#222](https://github.com/bybash/explain-it/issues/222)) ([cec6321](https://github.com/bybash/explain-it/commit/cec63210879af84d7055781934d1f163ca919646))
* **render:** the explainer as an animated SVG [14.3b] ([#238](https://github.com/bybash/explain-it/issues/238)) ([cc6cb56](https://github.com/bybash/explain-it/commit/cc6cb561bc318018f3c2489042c7bfa67ae6ee5d))
* **render:** the picture opens the interactive page [14.3c] ([#239](https://github.com/bybash/explain-it/issues/239)) ([9a74e0f](https://github.com/bybash/explain-it/commit/9a74e0f0e2a829b3451abeb9cbe15dba2247b1c6))
* **server:** the explain file as the project's source [15.3] ([#219](https://github.com/bybash/explain-it/issues/219)) ([7bc4c28](https://github.com/bybash/explain-it/commit/7bc4c285598140d475fcfccefaf6e28e99ca3183))

## 0.8.0

- **Write a whole explainer as one block of text.** The new `explain`
  format is the diagram and the script in one: each `- ` line is a step
  with its caption, the quoted line under it is what the voice says, and
  lines such as `Web app -> Payments: charges the card`, `show`,
  `highlight`, `callout`, `badge` and `dim all but` say what happens.
  Arrows add the boxes they name, so a short block needs no declarations,
  and mistakes are named by line and column.
  - `npx explain-it import flow.explain` makes a project from a block, at
    its Graph gate, so you still approve the graph and the script.
    `npx explain-it export projects/paying` writes any project back as a
    block, and says what it could not carry. Agents can send a block with
    the new `import_explain` tool.
  - Indent `about:` and `link:` lines under a box or an arrow to say what
    it is and where to read more.
- **Bring in an Excalidraw sketch.** `npx explain-it import
  system.excalidraw` (or `import_excalidraw` for agents) turns boxes,
  ellipses and diamonds into parts, joined arrows into arrows and frames
  into zones. Write a kind after a box's text, as in `Stock (database)`.
  Anything else is skipped, with a note naming it.
- **Present an interactive page as slides.** Press P (or Present): the
  diagram fills the screen with the voice off, and the arrow keys or a
  clicker step through it. Press N for speaker notes in a second window,
  with the step's caption, the line to say and what comes next. P again or
  Escape ends it.
- **"Make your own from this".** A reader of a shared page, or of an
  embed, can press it to open the same flow in their own explAIn-it app,
  ready to change. The flow travels in the link itself, and the app asks
  before it makes anything. Set `EXPLAIN_IT_APP_URL` to send readers to
  another app, such as your team's.
- **Clicking a part shows what it is.** The panel now shows only what you
  wrote: its name, its kind, your description, the note for the step on
  screen and a **Read more** link. Long labels wrap before they shrink,
  and arrows are thicker, so they read better in a small embed.
- **"Made with explAIn-it".** The closing card of a video and the
  interactive page carry a small, muted line saying where they came from.
  It is on by default and free to turn off: untick **Show the mark** in the
  Look tab, or set `mark` to `false` in `config.json`.
- **Captions on the stage.** In the interactive page the narration now
  shows inside the diagram, in landscape and vertical, and the current
  step's bar fills as it plays.
- **Narration recorded in a browser plays in the page.** The interactive
  page can carry a WAV recording made in the browser and play it offline,
  with the diagram kept in time with the voice. The voice stays off until
  the reader turns it on. With reduced motion on, choosing a step plays its
  line again.

## 0.7.0

- **Click any node or edge in the interactive page to learn more.** When
  you point at a box, it lifts with a shadow; when you point at an arrow,
  its line thickens and its dashes run, so you can tell they can be
  clicked. A click opens a panel beside the diagram. It says what the part
  is, what it does in the step you are on, and which steps it appears in;
  click one of those steps to go there. It works from the keyboard too:
  Tab to a part, Enter to open it, Escape to close it.
  - Your agent can add short notes to that panel with the new `set_notes`
    tool: what each part is, and what it does in a step where its role
    changes. They are saved with the project as `notes.json` and go into
    the page, which still opens offline from one file.
- **Zoom in on each step, in landscape videos too.** Tick **Zoom in on
  each step** in the Look tab (or answer "zoom to each step" when your
  agent asks about the look), and the camera moves to what each step is
  about, as a vertical video already does. It stays further out than in a
  vertical video, so two boxes never fill the frame. It is off by default,
  so your existing videos look the same.
- **Cards stay on screen long enough to read.** A callout card now stays
  until it can be read, at about 250 words a minute plus a second. When
  the narration is shorter than the card, the step waits for it; when the
  narration is longer, nothing changes. The reading-speed check also names
  a card that goes too fast.
- **A logo can sit on a vertical video's progress bar.** Set `logo.align`
  to `progress` and a logo in the top-right corner is centred on the bar,
  so a wordmark there is no longer cut off. Thanks to İsa Tanış.

## 0.6.0

- **explAIn-it moves to port 3975** (from 3000, which Next.js, Rails and
  Grafana use too). If you connected your agent before, connect it again
  from the Connect page (<http://127.0.0.1:3975/#/connect>), or change
  `3000` to `3975` in its config. With Docker, run the README's line again.
  `EXPLAIN_IT_PORT` picks another port, and the Claude Code plugin follows it.
- **Your agent asks about the look before it renders**: landscape or
  vertical, the palette, light or dark, the font, your logo, the voice, the
  music, the title and end cards, each with choices and a suggestion. It
  renders nothing until you have answered.
  - Where your IDE shows forms, explAIn-it asks you itself, in one form,
    when you approve the script.
  - Where the chat draws apps (Cursor, VS Code, Claude Desktop), the agent
    can show a **look picker** in the chat: palettes as swatches, a ▶ to
    hear each voice and music mood, a logo to drop.
  - Elsewhere the agent asks you as multiple-choice questions.
- **A default look.** Keep a project's look for your next projects ("Use
  this look for new projects" at the Style gate, in the picker, or tell the
  agent), and they ask only about the rest. Settings shows it and forgets it.
- **Videos are less than half the size**, the same to the eye: a
  2-minute video went from 44 MB to about 16 MB.
- **The terminal says what happens**: an agent connecting, a project made,
  a gate approved, a render and its folder, and what failed and why.
- **Start explAIn-it at login** with
  `npx -y @bybash/explain-it service install` (macOS and Linux). It retries
  a minute later when a start fails; `service uninstall` stops it.
- **A quieter install.** npm no longer warns that the app's install scripts
  are not allowed, and they keep running on the npm that will block them.
- **A project made from your IDE opens on its panel,** without the app's
  chat, which is in your IDE already. The app also has an icon in its tab.
- **A render shows in the app.** A project rendered from your IDE or from
  the command line moves to its Render gate, so the app shows its files.
- **Fixes:** reloading a project's page could hang with two tabs open; it
  no longer does. The plugin now installs in Cursor by its own manifest.

## 0.5.0

0.4.1 was tagged but never published, so this release brings its change
too (the last item in this list).

- **A storyboard strip with every render.** Next to the video,
  `storyboard.jpg` tells it in one image, for Slack, a ticket or a pull
  request: the video's title, then up to eight numbered stills, each over
  its step caption, in the video's palette and theme. It stays under 1 MB.
  The render gate lists it as **Storyboard strip**, and `explain_change`
  returns its path to attach to a pull request.
- **A plugin for Claude Code and Cursor.** It connects your agent to
  explAIn-it and adds a skill that tells it when to make a video, to wait
  for your approval, and how to show the page. In Claude Code it can also
  publish the page as a claude.ai artifact when you ask. In Claude Code:
  `/plugin marketplace add bybash/explain-it`, then
  `/plugin install explain-it@explain-it`. Cursor reads the same plugin, in
  `plugin/`. Start the app first; the plugin doesn't start it. See **The
  plugin for Claude Code and Cursor** in the README.
- **Turkish and other Latin letters draw in the video's font.** ğ, ş, İ
  and the other letters beyond Latin-1 used to fall back to another font in
  captions and titles. Every bundled font now carries them.
- **OpenRouter no longer refuses calls while you still have credit.** It
  used to hold about $1.30 against your credit for each call and refuse
  when less was left. explAIn-it now asks it for at most 16,000 tokens, as
  it already did with Anthropic.
- **The one-line install is `npx -y @bybash/explain-it`.** npm refused the
  plain name `explain-it` as too like another package's, so 0.4.0's
  launcher was never published. The command it installs is still
  `explain-it`.

## 0.4.0

0.3.0 was tagged but never published, so this release brings its changes
too (the second half of this list).

- **Vertical video, for YouTube Shorts and phone feeds.** Pick
  **Vertical** in the Look tab's Output card (or set
  `output.format: "vertical"`), and the same project renders at 1080 × 1920,
  or 720 × 1280 at 720p:
  - its words and the scene stay clear of what Shorts lays over a video;
  - a progress bar, the scene title, the step and the narration stack at
    the top, and the scene fills the rest;
  - a camera follows the beats, framing each on what it is about;
  - its captions are larger;
  - its checks aim for a hook within 4 s and 15 to 60 s in all, and warn
    past 3 minutes, where YouTube no longer shows it as a Short;
  - its interactive page, TL;DR card and GIF keep its shape.

  Landscape videos look as before.
- **Videos seek faster.** Every MP4 now has a keyframe every half second,
  as YouTube recommends: High profile, two B-frames, closed GOPs.
- **Voices in other languages.** Kokoro speaks English. For another
  language, install a voice model from Hugging Face with
  `explain-it voice add`. Supertonic 3 speaks 31 languages, Turkish among
  them. Each file is checked against the Hub's size and hash, and
  speaking never downloads. See **Voices in other languages** in the
  README. With thanks to İsa Tanış, who also contributed vertical video.
- **One line to install, with only Node**: `npx -y @bybash/explain-it` installs
  explAIn-it and starts it, on macOS and Linux, Intel and Arm. It brings
  its own ffmpeg, renders with your Chrome or fetches Chrome's headless
  shell once, and keeps your projects in `~/explain-it`. The first run
  installs the app into your cache folder: about 740 MB, once per version.
  On Windows, use Docker.
- **One click to connect your coding agent.** The app's Connect page
  (<http://127.0.0.1:3000/#/connect>) adds explAIn-it to Cursor and VS Code
  with one click, and gives the one line for Claude Code and the settings
  for Claude Desktop.
- **The Docker line keeps running** in the background and after a restart,
  and with `HOST_PROJECTS_DIR` the agent sees the files at the paths on
  your machine, not the container's.
- **The interactive page in the chat.** Where the chat draws MCP Apps
  (Cursor, VS Code, Claude Desktop), the agent shows the page right in the
  chat with `show_explainer`: before the render, to step through the
  script with its voice, or after it.
- **The interactive page fills the window**, with a smaller bar on narrow
  and short screens, and a full-screen button.

## 0.2.0

- **An interactive page.** Every render also writes `explainer.html`:
  one file that opens offline, where readers step through the flow at
  their own pace. Next plays a step and stops on it, Back goes back, Play
  runs to the end. The narration shows as text, a transcript opens beside
  the diagram, and a link can open on a step (`#step=4`). It opens in the
  render's theme, with a switch for the other, and respects reduced
  motion. Put it on any static host and embed it with an `<iframe>`.
- **The voice in the interactive page**, off until the reader turns it on:
  the narration without the music, about 0.36 MB a minute.
- **You approve over MCP too.** An IDE agent now has to show you the graph
  and the script and wait for your yes: the server refuses a script
  before you approve the graph, and a render before you approve the
  script. The agent records your yes with `approve_gate`, or you click
  Approve in the app's preview. Projects made over MCP before this need
  your approval before their next script or render.
- **The agent asks first.** Without being told who the video is for and
  what to remember, it asks you.
- **`sources` explains itself**: the tool and its error show the shape, a
  list of `{ path, commit }`.
- **Setting a style no longer moves a project past the graph and script
  gates.**
- The README gives the 0.1.3 image's measured size: about 430 MB to
  download, 1.1 GB unpacked.

## 0.1.3

- **Music that develops.** It changes at each scene: a sparser intro, then
  sections that each play a different progression and pattern, lighter or
  fuller, ending full. It no longer loops the same four chords. The same
  seed now gives different music, so an existing project sounds different
  when rendered again.
- **The diagram as a file.** Each render also writes the whole diagram as
  `diagram.svg`, `diagram.png` and `diagram.md` (a Mermaid block for a pull
  request or a doc). `explain_change` returns them too.
- **Play keeps playing** when pressed right after the sound is ready.
- **A smaller image**: Chrome's headless shell instead of the full browser,
  and an ffmpeg with only what the app uses.
- **A source offer** in `NOTICE.md` for the GPL and LGPL software in the
  image; the image says which Debian source its ffmpeg was built from.

## 0.1.2

- **A smaller image**: it leaves out what Node never loads in it (source
  maps, browser builds, other systems' binaries), so it downloads and
  unpacks smaller.
- **A faster release build**: the Arm image is built on an Arm machine, not
  emulated on an Intel one.
- 0.1.1's image was never published (its build was stopped); its changes,
  below, are in this image.

## 0.1.1

- **The start-up line gives the address to open.** In Docker it said
  `http://0.0.0.0:3000`, which the app refuses; it now says
  `open http://127.0.0.1:3000`.
- **The README's demo plays inline** as a GIF of the checkout example, and
  links the full video on the release.

## 0.1.0

The first release: a described flow becomes an isometric explainer video
with voice, music and captions, on your own machine.

### Making a video

- **The web app**, five gates beside a chat: Graph, Script, Style, Preview
  and Render. The assistant, with your own LLM key (OpenRouter, Anthropic or
  any OpenAI-compatible endpoint, local ones included), drafts the graph
  from your description and context files, agrees a story brief with you,
  drafts the script from it, and makes the edits you ask for. Every step can
  also be done by hand.
- **From your IDE**: an MCP server at `/mcp` with the same tools, a guide
  and the `explain_flow` prompt, so Claude Code, Cursor or VS Code can make
  a video from your repository.
- **Explain a code change**: the `explain_change` prompt and tool. The
  agent, which has the diff, makes a video of before, after and what to
  review, and gets a summary to post on the pull request, with the GIF and
  a TL;DR card. The summary is plain text, made from the script, and names
  the files it covers.
- **Pick the model** from a list (Claude, Gemini, GPT and others) in
  Settings or above the chat, or type any id.
- **From the terminal**: `explain-it render` and `explain-it check`.

### The video

- An isometric engine: boxes for actors, services, databases, queues and
  more, with Lucide icons; zones; routed edges with flowing dashes, a
  travelling dot and an arrowhead; callouts, badges and dims; title and end
  cards with a QR code; your logo.
- Narration with Kokoro, generated on your machine; music in three seeded
  moods; one mix at −16 LUFS; captions in the video and as `.srt`.
- Six palettes in light and dark, eight fonts, your own colours for nodes,
  edges and areas, and a camera for each scene, up to three times as close.
- Three angles (isometric, wide and high); the scene title and the step
  caption at the top or in the bottom-left corner, where a long caption
  takes the lines it needs; and an optional list of the beats.
- 1080p or 720p H.264, captioned and clean, with a poster; four browsers
  capture in parallel, and the same project always gives the same video.
- For sharing: one scene as a GIF (at most 15 s, captions burned in, aiming
  under 5 MB), which plays inline in a pull request or a chat, and a TL;DR
  card (1200 × 630): a headline, up to three points and a still, from
  `card.json` or the script.

### Checking it

- Checks for overlaps, anything off the frame, reading speed, narration
  fit, loudness and the story (a hook, the outcome, one thing per beat),
  with a contact sheet. In the app they are said in the chat, with fixes to
  apply and undo.

### Running it

- `npm` (Node 24) or Docker: one image with Chromium and ffmpeg, for Intel
  and Arm, published to `ghcr.io/bybash/explain-it`.
- Golden stills of the examples, in every angle and layout, guard the look
  in CI.
- Three examples: OAuth login, a CI pipeline and checkout.
