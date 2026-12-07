# 079: The agent asks about the look, and a default look

## Context

Slice 4.7, from the first run of 0.5.0 (ROADMAP, Feedback 2026-12-07). In
Cursor and in Claude Code, the agent asked about the graph and the script,
then rendered. It never asked about the logo, the palette, the music or the
cards. The guide called the style "optional", and the skill said to set it
"when the user wants". The user wants it asked at every step, unless they
decided it before, as choices to pick from.

## Decision

- **Approving the script returns the questions** (`nextStep`): one for
  each part of the look that `config.json` leaves open. The parts are the
  format, palette, light or dark, font, logo, voice, music, title card and
  end card. Each
  comes with its choices, from the same lists the schemas use
  (`lookQuestions` in `src/guidance/look.ts`), and a suggestion. The agent
  asks them with its client's question tool, or as one numbered list.
- **A part is decided once `config.json` has it**, whoever wrote it: the
  Style gate, `set_style`, or the default look the project started from.
  "Decided" reads the file as written, not the schema's defaults, and
  looks at the choice, not its level: a voice's speed alone leaves the
  voice to ask.
- **`render` over MCP waits for the answers.** `set_style` with
  `lookChosen: true` records them in `project.json`. A project whose user
  approved the Style gate in the app is not asked. Over MCP, `check` says
  the look is still open too, since it makes the voice. Like the approvals of
  decision 059, this keeps an agent from skipping the step. The in-app
  assistant's render is unchanged, because its user picks the look in the
  Style gate beside the chat.
- **A default look carries over.** `set_style`'s `saveAsDefault`, or the
  Style gate's "Use this look for new projects", keeps the project's look in
  `.default-look/look.json` in the projects folder, with its logo files:
  - its settings (`config`), all of `config.json` but the title card, which
    names one video, and the cameras, which name its scenes (`lookToKeep`);
  - the parts the user decided (`decided`), every part once they answered
    the questions, since "no logo" or a suggestion taken leaves no setting
    behind.

  Every new project starts from it (`lookDecided` in `project.json`), so
  the agent asks only about the rest. Settings shows it and can forget it.
- **The look is checked like any file read** (`DefaultLookSchema`, and its
  settings as a config): its logo names are file names in `assets/`, never
  paths, and a logo it names must be there. A broken look is named in
  Settings and left out of new projects, which are made anyway. A save is
  written beside the old look and moved over it, under a lock of its own,
  so a failed or concurrent save never leaves half a look.
- **No new fields reach the in-app assistant.** Its `set_style` leaves
  out `lookChosen` and `saveAsDefault`, and `nextStep` is filtered from its
  tool results, so its recorded LLM fixtures are unchanged.

## Alternatives

- **The server asks the user itself (MCP elicitation)**, a form of fixed
  choices that the client shows. It doesn't rely on the agent, but the
  `/mcp` endpoint is stateless (decision 011), and a server can only ask in
  the middle of a tool call over a session. That is slice 4.7b, with this
  decision's questions as its form, and this one as the fallback for
  clients without elicitation.
- **Only the guide and the skill.** That is what failed: an agent that
  thinks it has enough skips an optional step.
- **A picker in the chat (an MCP App)** with swatches and samples. It is
  richer, but only where a chat draws MCP Apps: slice 4.8, later.
- **The default look in Settings as its own form.** A second Style gate to
  keep in step. Keeping a finished project's look reuses the one form
  there is.
