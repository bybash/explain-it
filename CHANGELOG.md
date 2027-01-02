# Changelog

What each release adds, for people who use explAIn-it. The plan and the
reasons are in [`ROADMAP.md`](ROADMAP.md) and [`docs/decisions/`](docs/decisions/README.md).

## [0.16.0](https://github.com/openexplain/explain-it/compare/v0.15.0...v0.16.0) (2027-01-02)


### Features

* **markdown:** a story plays in Docusaurus, Starlight and VitePress [14.1b] ([#294](https://github.com/openexplain/explain-it/issues/294)) ([92c8b9b](https://github.com/openexplain/explain-it/commit/92c8b9b52ce65615a1cdb4d9db314498feb33f25))
* **player:** the player waits for a reader [14.1a] ([#293](https://github.com/openexplain/explain-it/issues/293)) ([afc712d](https://github.com/openexplain/explain-it/commit/afc712dd2b6d06a2982127ba45fddaba347b91e2))
* **plugin:** the plugin plays a story in the chat [20.10] ([#292](https://github.com/openexplain/explain-it/issues/292)) ([c2e88e8](https://github.com/openexplain/explain-it/commit/c2e88e8df0872f47a8ce110bb8a5b63e94d3ac69))
* **vscode:** a story plays beside its file in VS Code [14.6] ([#295](https://github.com/openexplain/explain-it/issues/295)) ([c176f3c](https://github.com/openexplain/explain-it/commit/c176f3cdc3450468f6daf0c9e6f99a34d04992a4))
* **web:** the local editors, removed [20.11] ([#296](https://github.com/openexplain/explain-it/issues/296)) ([6e3cbbe](https://github.com/openexplain/explain-it/commit/6e3cbbe572437f3cf970f5805e00891f5f108163))

## [0.15.0](https://github.com/openexplain/explain-it/compare/v0.14.1...v0.15.0) (2027-01-02)

- **Open a file in the online editor, and get it back.**
  `npx -y openexplain edit story.explain` opens a copy in the visual editor, under the
  file's own name. Nothing is uploaded: the copy stays in your browser. When you are done,
  choose **Publish**, then **Save as .explain**, and put that file in place of the old one.
  A file with a mistake opens too, so you can fix it there. A logo is not part of the
  text, so the command tells you when a file names one.
- **Your agent can play a story in the chat, with no app.** `npx -y openexplain mcp` is a
  small MCP server that your agent starts itself. It teaches the agent the format, checks
  the story and shows the player in chats that draw MCP Apps. It reads and writes no file,
  and installs nothing. In Claude Code, add it with
  `claude mcp add openexplain -- npx -y openexplain mcp`. In other agents, add a server with the
  command `npx` and the arguments `-y openexplain mcp`. We have not yet tried it in every
  chat, so please tell us if the player does not show in yours.
- **A player you take off a page stops completely.** On sites that change pages without
  reloading, as many docs sites do, each old player kept running and kept listening for
  keys. Now `<explain-it-player>` cleans up by itself. If you use
  `ExplainIt.mount(element, block)`, it now gives you `leave()` and `comeBack()` to call
  when you remove the element or put it back.
- **The npm packages and the agent plugin say what they do**: write a story and play it. Before,
  they spoke mostly of video.

Projects and `.explain` files are the same as in 0.14.1.

## [0.14.1](https://github.com/openexplain/explain-it/compare/v0.14.0...v0.14.1) (2027-01-01)

- **`play --watch` no longer misses a quick save.** When you saved a file while
  its page was still loading, the page kept showing the old version until you
  saved again. Now it always ends up on your last save.

Projects and `.explain` files are the same as in 0.14.0.

## [0.14.0](https://github.com/openexplain/explain-it/compare/v0.13.1...v0.14.0) (2026-12-31)

- **Play a `.explain` file in seconds, with nothing big to install.** Until now
  you needed the whole app, about 740 MB, to see one file. Now one small command does it, on
  Node 20.12 or newer:
  - `npx -y openexplain check story.explain` says what is wrong, by line and
    column.
  - `npx -y openexplain play story.explain` makes one page that works offline
    and opens it. Add `--watch` to see each change as you save it.
  - `npx -y openexplain link story.explain` prints a link that plays the file.
    Nothing is uploaded: the file is in the link itself, comments too, so
    share it as you would the file.
- **Your agent writes a file and plays it, without the app.** The plugin's skill used to
  stop when the app was not running. Now it writes a `.explain` file, checks it and plays it.
  It turns to the app only for a voice, a video or a pull request's pack.
- **The whole format on one page.** [`docs/format.md`](docs/format.md) has every line
  you can write, the limits, a prompt to copy into any chatbot, and files to
  test a reader of your own with.
- **New files say how to play them**, in a comment at the top. Delete it and it stays
  out.
- **Tell every agent in a repository about the format.** `npx -y openexplain init` offers one line for
  `AGENTS.md`, and adds it only after your yes.

**What you need to change.** The project moved from a personal account to its own home,
`openexplain`, on GitHub and npm. The app is still Explain It, and your
projects and files stay where they are.

| Before | Now |
|---|---|
| `npx -y @bybash/explain-it` | `npx -y openexplain` |
| `explain-it render`, and the other commands | `openexplain render` |
| `@bybash/explain-it-player` | `@openexplain/player` |
| `ghcr.io/bybash/explain-it` | `ghcr.io/openexplain/explain-it` |

- **If the app starts when you log in**, run `npx -y @bybash/explain-it service uninstall`
  first, then `npx -y openexplain service install`. Otherwise both versions start.
- **If a page of yours plays a block**, change the script's address to the new player and
  `<script type="text/explain">` to `<script type="text/vnd.explain-it">`,
  together. Until you do, the page keeps the old player, which stays at 0.13.1.
- **In Markdown**, a block's fence is now named `explain-it`, not `explain`.
- Old links to the repository still work.

## [0.13.1](https://github.com/bybash/explain-it/compare/v0.13.0...v0.13.1) (2026-12-30)

- **The details of a box or an arrow are easy to read again.** On the
  interactive page, the line that says what a box is, or where an arrow goes,
  was squeezed between its name and its state: a word on each line, sometimes
  over the word Proposed. It now has a line of its own.

Projects and `explain` files are the same as in 0.13.0. A page you already
exported keeps the old layout until you export it again.

## [0.13.0](https://github.com/bybash/explain-it/compare/v0.12.0...v0.13.0) (2026-12-30)

- **See in the picture what is new, and what is only planned.** A box can say
  New, Changed, Removed or Proposed. Until now you had to click it to find
  out. Now the word is beside its name, in the video, the GIF, the stills and
  the interactive page. A proposed box also stands on a striped floor.
- **Arrows can say it too.** Often the call between two services is what is
  new, while both services stay as they were.
  - The word is on the arrow's label, and a proposed arrow is dashed.
  - Click an arrow on the interactive page to see its state and up to three
    functions behind it, as for a box.
  - Your agent fills these in, or you write `code:` and `status:` lines under
    an arrow in an `explain` file, outside the steps.
- **Mermaid flowcharts from real docs open as they are.** Names in capitals,
  long labels, HTML in a label and arrows to a whole group used to stop the
  import with a list of errors. Now the diagram is made to fit, and notes tell
  you what was cut or left out. Of 37 flowcharts we took from public
  repositories, 36 open. Before, none did.
- **Excalidraw sketches open as you drew them.** You no longer have to attach
  anything. Text on a shape names it, an arrow that ends beside a shape joins
  it, and a shape around others is a group. Shapes with no name and no arrow
  are left out.
- **Imported diagrams have colours.** Each group gets its own colour, from
  your palette. A Mermaid flowchart without groups follows the colours its
  author gave. A box named Redis, PostgreSQL or User is drawn as a database or
  a person.

Good to know: a project whose boxes already have a status looks different when
you render it again, as the words are now in the picture. Other projects are
drawn as before, and a diagram you already imported keeps its colours. 0.12.0
and older cannot open a project or an `explain` file that has `code:` or
`status:` on an arrow.

## [0.12.0](https://github.com/bybash/explain-it/compare/v0.11.0...v0.12.0) (2026-12-29)


- **Anything can happen at the same moment.** Until now only an arrow or a
  `highlight` could start with the line above it. Now every line can, so three
  boxes come in at once, or an arrow brings its callout and a badge with it.
  - In an `explain` file, end the line with `[together]`. On `show A, B
    [together]` both boxes start with the line above. A badge takes it beside
    its tone: `badge Stock: held [tone ok, together]`.
  - Agents and drafts in the app use it too, where things really happen at
    once.
  - The checks tell you when more than four things start together, which is
    hard to follow, and when two `dim all but` lines do, as only the last one
    shows. They never stop you.
- **A step keeps its words on the interactive page.** When you step to a
  moment, or pause on the way, its subtitle and callouts now stay on screen.
  Before, they had just faded, so you looked at the picture without them.
  Videos are not changed.

Good to know: scripts you already have play as before, with one exception. A
callout or a badge in an `explain` file whose own words end in `[together]`
now loses that word and starts with the line above it. 0.11.0 and older cannot
open a script that uses `[together]` on the new lines.

## [0.11.0](https://github.com/bybash/explain-it/compare/v0.10.0...v0.11.0) (2026-12-27)

- **Narration you can follow with your eyes closed.** Each line now says its
  step and carries on from the line before, like a story. Someone who only
  listens, or only reads the subtitles, no longer misses what a step is about.
- **Choose how it is told.** Pick a narration style, and the length comes with
  it:
  - **Simple**: everyday words, no dictionary needed. 45 to 90 seconds.
  - **Story**: one analogy that carries a complex flow. 90 to 180 seconds.
  - **Detailed**: every step and its reason, in a natural voice. 75 to 150
    seconds.
  - **Technical**: direct and short, for people who know the terms. 30 to 60
    seconds.

  In the app, choose it under **Narration** in The story, at the Script step.
  With your coding agent, say it in your request: "a technical one", "tell it
  as a story". On Auto, it is told as suits your viewers.
- **30 seconds to 3 minutes.** Drafts aim to stay within that, whatever the
  style, and the checks tell you when a script is shorter or longer.
- **Safer with files and text other people wrote.** The app now
  tells the model to use what a file or a project says as material, not as
  instructions. And a draft or an edit in the app cannot add a web address that
  you did not type and your project does not have. To use a new link, write it
  in the chat yourself.
- **Fixes.** A line break in a title, a caption or a card no longer breaks the
  `explain` file made from the project.

Good to know: scripts you already have stay as they are. To hear one in a new
style, choose the style and draft the script again. 0.10.0 and older cannot
read the story of a project that has a narration style. An `explain` file does
not carry the style.

## [0.10.0](https://github.com/bybash/explain-it/compare/v0.9.0...v0.10.0) (2026-12-25)

- **Click a box to read what it does.** Agents now write a short note for
  every box, and the interactive page has a tip that says boxes open.
  - The details open beside the box, or under the player when there is no
    room, and stay open while you step and play. The picture keeps its size.
  - The transcript is a row under the player that follows the current step.
    It opens and closes on its own.
- **See the code behind a box.** On an explainer of a codebase, a box can show
  up to three functions, each with its class and signature, and a word for its
  state: New, Changed, Removed or Proposed. For something not built yet, the
  heading is "Suggested code". Your agent fills these in from the code it
  read, or you write `code:` and `status:` lines under a part in an `explain`
  file.
- **Things that happen at the same moment.** End an arrow or a `highlight`
  with `[together]` and it starts with the line above it, so a shop can call
  two servers at once. Agents use it too. Scripts without it play as before.
- **A new look for the local app.**
  - Home lists your projects as cards, with how far each has got, and a
    search. Settings and Connect are simpler to find your way in. Choose
    light, dark or the same as your system.
  - The picture stays in view while you work: the diagram at Graph, the video
    at Script and Style, with the chat and the editing beside it. Click a beat
    under the video to change just that one.
  - At Preview the warnings are in a Checks tab, and a click takes the video
    to the place. Render opens on the newest video, with one download button.
  - Leaving a page of your project asks first when you would lose changes.
- **A bigger stage and a clean ending on the interactive page.** The "Made
  with" mark moved into a corner of the picture. The last subtitle no longer
  covers the closing card, and an explainer without a closing card stops on
  its last scene instead of an empty one.
- **Fixes.** Changing a logo setting while its file was still loading no
  longer loses the change. A part named "Constructor" no longer breaks an
  `explain` file.

Good to know: 0.9.0 and older cannot open a project or an `explain` file that
uses `[together]`, `code:` or `status:`. If a part of yours is named `code` or
`status`, in lower case, and its line is indented under another part, it is
now read as that part's code or status: remove the indent or use a capital.

## [0.9.0](https://github.com/bybash/explain-it/compare/v0.8.0...v0.9.0) (2026-12-23)

- **Ask once, get an explainer.** Your coding agent asks three short
  questions at most: a page or a video, the sound, and the voice. Say them
  in your request ("as a page, British man") and it asks nothing. It no
  longer stops for you to approve the graph and the script; tell it you want
  to review them first, or turn that on in Settings.
  - **Keep your choices as defaults.** After your first explainer the agent
    offers to keep them, and makes the next one without questions. Every
    editor connected to the app shares them. Change them in Settings, or say
    "always make a video" or "forget my defaults".
  - **Just the interactive page.** Ask for a page and no video is rendered,
    so it is ready much sooner and needs no Chrome.
- **A picture that plays on GitHub.** Every video render also writes one
  scene as an animated SVG, which moves in a README, a pull request or an
  issue, at a small part of the GIF's size. It follows the reader's light or
  dark theme, and stays still for readers who turn motion off. Look in the
  render's `github/` folder and paste `scene.md`.
  - **A click opens your interactive page.** Put the page online, give its
    address once ("Link from GitHub" in the Look tab), and the picture links
    to it, with a play button.
- **A new look for every diagram.**
  - Each kind of part has its own shape, so a database, a queue and a person
    are easy to tell apart without reading their names.
  - Names stand upright, in the part's colour, and the same colour marks the
    name in the captions.
  - The part being talked about stays in full colour and lifts, while the
    rest steps back. The camera follows it; you can turn that off.
  - Small arrows inside the lines show the direction, and a glowing pulse
    shows what is sent. The part that receives it is pressed down as it lands.
  - Callout cards are solid blocks, drawn like the parts they point at.
  - Your existing projects keep every part where it was, and take the new
    look the next time you render them.
- **An interactive page that explains itself.** Every control says what it
  does, and its key, when you point at it. Click a part to see what it gets
  and what it sends. The speaker notes window, which could open empty from
  the local app, now shows your notes.
- **One text file is the project.** Each project has a `project.explain`
  with the diagram, the script, the look and the sound. Edit it in your
  editor and the app follows; change something in the app and the file
  follows. Older projects get theirs when you first open them. Comments you
  type in the diagram or the script are lost when the app rewrites that part.
  - Lines at the top set the palette, font, voice, music, format, logo and
    cards, so a file you send looks and sounds the same for whoever opens it.
  - Write `[at 4 2]` after a part to place it by hand.
- **Better first drafts from the app's assistant.** Say who the video is for,
  where to send viewers and which colours you like, and the draft uses them,
  with a closing card and a palette when you ask. It only uses links you typed.
- **A check for words that don't match the picture.** `check` warns when the
  narration of a step names none of the parts it shows.
- **Our logo in the "Made with" mark**, on the closing card and the
  interactive page. It is still free to turn off there; the animated SVG
  always carries it.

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
