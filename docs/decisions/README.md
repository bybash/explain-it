# Decision records

Short notes on why the design is what it is. `SPEC.md` describes the system;
these records explain how it got there.

Add one when a pull request changes `SPEC.md` in a meaningful way. Name it
`NNN-short-title.md` with the next number, and keep it to a page: context,
decision, alternatives considered. Records are not edited after merging; a
later record supersedes an earlier one and says so.

| # | Decision |
|---|---|
| [001](001-v1-product-and-stack.md) | v1 product shape and stack |
| [002](002-mcp-first.md) | MCP before the in-app LLM |
| [003](003-engineering-practices.md) | Engineering practices |
| [004](004-edge-routes-and-labels.md) | Edge routes and labels |
| [005](005-theme-tokens.md) | Theme tokens, kind defaults and bundled fonts |
| [006](006-overlay-bands-and-callout-placement.md) | Overlay bands, callout placement and badge tones |
| [007](007-beat-builder.md) | Beat builder timing, cues and scene layers |
| [008](008-render-page-and-capture.md) | Render page, capture and outputs |
| [009](009-title-and-end-cards.md) | Title and end cards, and the logo |
| [010](010-parallel-capture.md) | Parallel capture |
| [011](011-mcp-endpoint-and-tools.md) | MCP endpoint and project tools |
| [012](012-voice.md) | Voice with Kokoro |
| [013](013-narration-first-pacing.md) | Narration-first timing and pacing |
| [014](014-music-moods.md) | Music moods |
| [015](015-mix-and-outputs.md) | Mix and outputs |
| [016](016-layout-checks.md) | Layout checks |
| [017](017-timing-and-audio-checks.md) | Timing and audio checks |
| [018](018-contact-sheet.md) | Contact sheet |
| [019](019-llm-settings.md) | LLM settings |
| [020](020-chat-and-gates.md) | Chat and gates |
| [021](021-mermaid-round-trip.md) | Mermaid round-trip |
| [022](022-graph-gate-panel.md) | Graph gate panel |
| [023](023-tailwind.md) | The app's styles in Tailwind |
| [024](024-style-gate.md) | The style gate's panel |
| [025](025-sound-samples.md) | Samples of the voice and the music |
| [026](026-preview-gate.md) | The preview gate's player and its sound |
| [027](027-preview-checks.md) | The checks from the Preview gate |
| [028](028-render-gate.md) | The render gate |
| [029](029-story-guidance.md) | Storytelling guidance |
| [030](030-story-brief.md) | The story brief and house rules |
| [031](031-three-paths.md) | Three ways through one process, and the assistant |
| [032](032-script-editor.md) | The Script gate's editor |
| [033](033-llm-client.md) | The LLM client |
| [034](034-chat-assistant.md) | The chat assistant |
| [035](035-dim-focus.md) | A dim is its beat's focus |
| [036](036-context.md) | Context for the assistant |
| [037](037-project-page.md) | The project page |
| [038](038-checks-in-the-chat.md) | Checks in the chat |
| [039](039-drafting.md) | Drafting tools |
| [040](040-layout-repair.md) | Layout repair |
| [041](041-docker.md) | The Docker image |
| [042](042-dim-what-belongs-to-a-node.md) | A dim fades what belongs to the nodes it fades |
| [043](043-colours.md) | Colours for nodes, edges and areas |
| [044](044-framing.md) | Framing: the scene number, the title card and the camera |
| [045](045-badges-and-arrowheads.md) | Badges as tags, and arrowheads in sight |
| [046](046-golden-stills.md) | Golden stills in the Docker image |
| [047](047-angle.md) | The angle the scenes are seen from |
| [048](048-beat-list.md) | The beat list |
| [049](049-titles-bottom-left.md) | The titles in the bottom-left corner |
| [050](050-model-picker.md) | The model picker |
| [051](051-explain-change.md) | Explaining a code change over MCP |
| [052](052-gif.md) | One scene as a GIF |
| [053](053-card.md) | The TL;DR card |
| [054](054-smaller-image.md) | A smaller image, built faster |
| [055](055-headless-shell-and-ffmpeg.md) | Chrome's headless shell and a minimal ffmpeg |
| [056](056-source-offer.md) | A written offer of the image's GPL and LGPL source |
| [057](057-diagram.md) | The diagram export |
| [058](058-music-develops.md) | Music that develops |
| [059](059-approval-over-mcp.md) | The user approves over MCP |
| [060](060-interactive-page.md) | The interactive page |
| [061](061-voice-in-the-page.md) | The voice in the interactive page |
| [062](062-page-in-the-chat.md) | The interactive page in the chat (MCP Apps) |
| [063](063-one-line-install.md) | One line to install, one click to connect |
| [064](064-own-ffmpeg.md) | explAIn-it's own ffmpeg, on npm |
| [065](065-npx.md) | `npx -y explain-it` |
| [066](066-launcher.md) | `explain-it` is a launcher |
| [067](067-vertical-format.md) | A vertical format, for YouTube Shorts |
| [068](068-captions-by-format.md) | Captions and story targets by format |
| [069](069-follow-camera.md) | A camera that follows the beats, in a vertical video |
| [070](070-vertical-column.md) | The vertical column |
| [071](071-vertical-outputs.md) | A vertical video's other outputs |
| [072](072-h264-for-youtube.md) | H.264 as YouTube asks |
| [073](073-voice-models.md) | Voice models from Hugging Face |
| [074](074-launcher-name.md) | The launcher is `@bybash/explain-it` |
| [075](075-storyboard-strip.md) | The storyboard strip |
| [076](076-plugin.md) | One plugin for Cursor and Claude Code |
| [077](077-one-event-stream.md) | One event stream per browser |
| [078](078-render-moves-to-render.md) | A finished render moves the project to Render |
| [079](079-look-questions.md) | The agent asks about the look, and a default look |
| [080](080-elicitation.md) | MCP sessions, and the look asked in a form |
| [081](081-launcher-service.md) | Install scripts allowed, and starting at login |
| [082](082-smaller-video.md) | A smaller video |
| [083](083-own-port.md) | Port 3975 |
| [084](084-look-picker.md) | A look picker in the chat |
| [085](085-logo-align.md) | A logo centred on the progress bar |
| [086](086-callout-reading-time.md) | A callout is held until it is read |
| [087](087-landscape-camera.md) | The camera follows the beats in landscape too, when asked |
| [088](088-explore-parts.md) | Click a node or an edge to learn more |
| [089](089-release-on-merge.md) | Release on merge |
| [090](090-spread-first.md) | Spread first |
| [091](091-explain-format.md) | The `explain` format |
| [092](092-excalidraw-in.md) | Excalidraw in |
| [093](093-presenter-mode.md) | Presenter mode |
| [094](094-make-your-own.md) | Make your own from this |
| [095](095-what-a-part-is.md) | What a part is, and labels and edges that read |
| [096](096-browser-wav.md) | Browser-authored WAV in the interactive page |
| [097](097-narration-on-the-stage.md) | The narration on the stage |
| [099](099-look-in-the-explain-file.md) | The look and sound in the `explain` file |
| [100](100-links-the-user-typed.md) | A draft carries only links the user typed |
| [103](103-player-package.md) | The player as a package |
| [104](104-player-look-files.md) | Where the player finds a header's font and logo |
| [105](105-upright-names.md) | Upright names for nodes and zones |
| [106](106-framing-and-captions.md) | Follow the action and colour the names in captions |
| [107](107-one-subject-a-beat.md) | One subject a beat |
| [111](111-our-logo-in-the-mark.md) | Our logo in the made-with mark |
| [112](112-ask-less-over-mcp.md) | Ask less over MCP |
| [113](113-pictures-for-github.md) | The explainer as an animated picture for GitHub |
| [114](114-cards-as-blocks.md) | Cards as blocks, what a part gets and sends, and speaker notes by message |
| [115](115-the-app-in-paper-studio.md) | The app in Paper Studio |
| [116](116-the-picture-and-one-panel.md) | The picture in the middle, one panel beside it |
| [117](117-mark-in-the-corner.md) | The page's made-with mark in the stage's corner |
| [118](118-a-note-on-every-box.md) | A short note on every box, and a tip that boxes open |
| [119](119-details-at-the-box.md) | Details at the box, and the transcript under the player |
| [120](120-settings-that-say-their-value.md) | Settings that say their value, and one frame for every gate |
| [121](121-actions-that-start-together.md) | Actions that start together |
| [122](122-the-code-behind-a-box.md) | The code behind a box, and whether it exists yet |
| [123](123-narration-that-stands-alone.md) | Narration that stands alone |
| [124](124-narration-styles.md) | Narration styles |
| [125](125-what-a-prompt-cannot-change.md) | What a prompt cannot change |
| [126](126-a-step-at-rest-keeps-its-words.md) | A step at rest keeps its words |
| [127](127-anything-can-start-together.md) | Anything can start together |
| [128](128-mermaid-from-real-docs.md) | Mermaid from real docs |
| [129](129-colours-of-a-new-diagram.md) | The colours of a new diagram |
| [130](130-excalidraw-by-position.md) | An Excalidraw drawing read by where things are |
| [131](131-a-status-on-the-picture.md) | A status on the picture |
| [132](132-code-and-a-status-on-an-arrow.md) | Code and a status on an arrow |
| [133](133-one-name-for-the-block.md) | One name for the block |
| [134](134-the-format-on-one-page.md) | The format on one page |
| [135](135-a-file-needs-no-app.md) | A file needs no app |
| [136](136-the-skill-writes-a-file.md) | The skill writes a file |
| [137](137-published-as-openexplain.md) | Published as openexplain |
| [138](138-edit-online.md) | A file is edited online, and comes back as a file |
| [139](139-mcp-without-the-app.md) | An MCP server without the app |
| [140](140-a-player-that-leaves.md) | A player that leaves its page |
| [141](141-the-player-waits-for-a-reader.md) | The player waits for a reader |
| [142](142-one-package-of-markdown-plugins.md) | One package of Markdown plugins |
| [143](143-a-vs-code-extension.md) | A VS Code extension |
| [144](144-the-local-editors-removed.md) | The local editors, removed |
| [145](145-one-frame-and-a-low-bar.md) | One frame and a low bar |
| [146](146-make-your-own-opens-online.md) | Make your own opens online |
