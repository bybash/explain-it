# 084: A look picker in the chat

## Context

Slice 4.8. Decisions 079 and 080 ask about the look in words or in a form.
Neither can show a palette, play a voice or music, or take a dropped logo.
Where the chat draws MCP Apps (Cursor, VS Code, Claude Desktop), a page can
do all of that, as the interactive page already does in the chat (decision
062).

## Decision

- **`show_look_picker` draws a page in the chat** with:
  - the open questions as choices (every question, when the look was
    chosen before, so it can change);
  - the palettes as swatches of their background, surface, accent and text;
  - a ▶ beside each voice and music mood;
  - a logo to pick;
  - the cards' words;
  - "keep this look for my new projects".
- **Only what every host passes.** The picker's data is in the tool's text
  as well as its `_meta`, which Cursor drops. Its samples come from
  `look_sample`, and Save calls `set_style`; both are ordinary tools,
  because Cursor keeps app-only tools from a page. A voice sample reads the
  script's first line, as the Style gate's does, through a shared
  `voiceSample`; a music sample is 6 s, light enough to send.
- **The answers go through `lookAnswers`**, as the form's do, plus the
  logo as a data URL, with `lookChosen` and, when ticked, `saveAsDefault`.
- **The agent hears of it** through `ui/message`. A host that cannot take
  it gets "Saved. Tell the agent to go on." on the page.
- **Save is a button's click, not a form's submit.** A host's sandbox
  without `allow-forms` drops a submit without a word.
- **Built as the interactive page is,** one script and one stylesheet
  inlined into one page (`buildLookPickerPage`, `inlinedPage`), into
  `dist/look-picker` for the npm package.

- **One way of asking, the first that works.** Approving the script asks
  in a form where the client shows forms (080). When the user filled it in,
  the result says `look: "chosen"` and the agent goes on. Otherwise, where
  the chat draws MCP Apps, the agent shows the picker; elsewhere it asks in
  words (079). The guide, the skill and `nextStep` say so, so no one is
  asked twice.
- **The swatches follow light or dark:** dark draws each palette's dark
  colours, and light and both its light ones. A colour is set as a style
  property, never as CSS text.
- **A logo is dropped on its box, or picked.** One over the logo limit is
  refused before it is sent.

## Alternatives

- **Elicitation only (080).** It has no swatches, no sound and no file
  picker, and the form's fields are only text.
- **App-only tools for samples and saving**, as `explainer_data`. Cursor
  would show the picker but could not save from it.
- **A link to the app's Style gate** (URL-mode elicitation). The user
  leaves the chat for a whole app.
