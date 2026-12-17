# Changelog

What each release adds, for people who use explAIn-it. The plan and the
reasons are in [`ROADMAP.md`](ROADMAP.md) and [`docs/decisions/`](docs/decisions/README.md).

## [0.8.0](https://github.com/bybash/explain-it/compare/v0.7.0...v0.8.0) (2026-12-17)


### Features

* **excalidraw:** Excalidraw in [11.4] ([#199](https://github.com/bybash/explain-it/issues/199)) ([cfbab15](https://github.com/bybash/explain-it/commit/cfbab15decff4b57703505e83985486a3c2c0c0d))
* **explainer:** made with explAIn-it [12.2] ([#204](https://github.com/bybash/explain-it/issues/204)) ([988e0bb](https://github.com/bybash/explain-it/commit/988e0bba353708c46da1e6839aa524c72279b8e2))
* **explainer:** make your own from this [12.4] ([#201](https://github.com/bybash/explain-it/issues/201)) ([2a1a872](https://github.com/bybash/explain-it/commit/2a1a8720172290e463964038b6bc4edc44a17109))
* **explainer:** play browser-authored WAV narration [12.10] ([#205](https://github.com/bybash/explain-it/issues/205)) ([a722a4d](https://github.com/bybash/explain-it/commit/a722a4de96080c81e00aa29261689de854aa93c8))
* **explainer:** presenter mode [12.3] ([#200](https://github.com/bybash/explain-it/issues/200)) ([2c7e998](https://github.com/bybash/explain-it/commit/2c7e998e01fef862d6016c18d6f941fc77efdd0c))
* **explainer:** show stage captions and fill step progress [12.8–12.9] ([#206](https://github.com/bybash/explain-it/issues/206)) ([cd5ee8b](https://github.com/bybash/explain-it/commit/cd5ee8be691889de99525a48a229ae829b67d7e9))
* **explainer:** what a part is [12.6] ([#202](https://github.com/bybash/explain-it/issues/202)) ([d8a53c6](https://github.com/bybash/explain-it/commit/d8a53c6e8a0fbb2a4c6ce6aca1dcaece5a36499a))
* **explain:** the explain format, its grammar and parser [11.1] ([#196](https://github.com/bybash/explain-it/issues/196)) ([ecfe921](https://github.com/bybash/explain-it/commit/ecfe921f7d2e924512a6adcf75a8dc79309d21ae))
* **explain:** the format out, import and export [11.2] ([#198](https://github.com/bybash/explain-it/issues/198)) ([168702d](https://github.com/bybash/explain-it/commit/168702d5e661d8d08be207e91c303aacf6f3dee2))


### Fixes

* **explainer:** replay narration with reduced motion [12.10] ([#208](https://github.com/bybash/explain-it/issues/208)) ([5d125dc](https://github.com/bybash/explain-it/commit/5d125dc1b7471ffe4b96a7fbeaa215bdaf320130))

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
