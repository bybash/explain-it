# 112: Ask less over MCP

## Context

Making an explainer from an IDE took a yes for the graph, a yes for the
script, and up to ten questions about the look, in a form the server sent
(decision 080) or a picker in the chat (084). Some clients drew the form or
the picker badly, which looked broken. Most answers were the suggestions. A
user who only wanted the interactive page still waited for a whole video.

## Decision

- **No approvals over MCP.** The agent goes straight from the code to the
  result, and the user asks for changes there: a page is quick to make
  again, as only the changed lines are spoken. This supersedes the stops of
  decision 059 over MCP; `review: true` in the defaults brings both back,
  held by the server as before.
- **Three questions at most, once:** a page or a video, the sound, the voice.
  Each is left out when the request, the project or the defaults answer it.
  The guide lists what is open for this user, so the agent asks before it
  starts. `render` returns what is still open, so none is skipped.
- **The agent asks, with its client's own question tool.** The server sends
  no form: this replaces the form of decision 080, whose sessions stay, and
  the gate on the look of decision 079. The picker of decision
  084 is no longer a step; it stays for a user who asks to choose by eye.
- **A project is made again as it was made last,** a page or a video, so
  "shorter" asks nothing.
- **The page alone** (`make: "page"`): the voice mixed and the page written,
  with no Chrome and no frames. The app lists it with the renders.
- **Defaults**, in `set_defaults` and Settings. The sound and the voice are in
  the default look, where they already were; `.defaults.json` holds only
  `make` and `review`. They live with the app, so every editor shares them.
  They are offered after the first explainer, not at the install: by then the
  user has seen what they are choosing.
- **The in-app assistant is unchanged,** with its approvals, its tools'
  arguments and its recorded LLM fixtures.

Two small things came with it: `explain-it render --make page`, as the CLI
shares the renderer, and an idle connection is now kept for 75 s, as making
the voice can hold the app longer than Node's five and an agent following a
render was cut off.

## Alternatives

- **Fix the form.** How it looks is the client's, not ours, and ten questions
  are too many however they are drawn.
- **Approvals on, with a default to skip them.** The first explainer, the one
  that decides whether someone stays, would be the slowest.
- **A skill written for each user from their defaults.** It would go stale
  when they change, and each editor keeps its skills elsewhere.
