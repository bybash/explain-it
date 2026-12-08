# 080: MCP sessions, and the look asked in a form

## Context

Slice 4.7b. Decision 079 has the agent ask about the look, using the
questions `approve_gate` returns. That still relies on the agent. MCP
elicitation lets the server ask the user itself: in the middle of a tool
call it sends a form (fields of text, or text from a list), the client
shows it, and the call waits for the answer.

The server sends that request on the stream of the call that asks, and
the client answers with a new POST, which must reach the same server. The
`/mcp` endpoint was stateless (decision 011): a fresh server for each POST,
answering with JSON, with no stream and no way back to a waiting call.

## Decision

- **A client that initializes gets a session.** The transport generates an
  `Mcp-Session-Id`, and later requests that carry it reach the same server
  (`mcp-sessions.ts`). Its answers come as a stream of events, so a form
  can go out with a call. GET opens the session's stream, and DELETE ends
  it. A session nobody has used for an hour is closed on the next request.
  An unknown session gets a 404, so the client initializes again; that also
  happens after the app restarts, since sessions live in memory.
- **A request without a session is answered as before**, by a fresh server
  with JSON. That keeps one-off calls and older clients working. GET or
  DELETE without a session still answer 405.
- **Approving the script asks the look in one form**, when the client
  declared it can show forms (`elicitation`, with `form` or, from before the
  modes, empty). The fields are 4.7's open questions (`lookForm`):
  - a list of choices for each, with the suggestion as its default;
  - the logo as the path of an image, which may be left empty;
  - the cards as yes or no, with their words beside;
  - whether to keep the look for new projects, as the agent asks in words.

  The form waits up to half an hour, not the SDK's minute: a dozen fields
  and a logo to find take longer. A client on an older protocol may not
  show the defaults, and then the user picks each answer.
- **The answers are checked and saved** as `set_style` with `lookChosen`
  saves them (`lookAnswers`). The result says `look: "chosen"`, and the
  agent goes on to the render.
- **Anything else falls back to 4.7.** The fallback covers a client
  without forms, a form the user declines or closes, an answer that does
  not fit the form, and answers that cannot be saved, such as a missing
  logo file or an end card without its headline. In each case the result
  lists the questions (`nextStep`), with the reason when there was one,
  and the agent asks in words.
- **The in-app assistant is unchanged:** its context has no way to ask,
  and its user picks the look in the Style gate.
- **A change in the app's Style gate while the form is open** is replaced
  by the form's answers when they are saved, as any later `set_style`
  would replace it.

## Alternatives

- **Elicitation over the session's GET stream only**, with JSON answers
  kept. The form would not be tied to its call, and a client that never
  opens that stream would never see it.
- **Sessions for every request.** That breaks one-off calls without an
  `initialize`, which the tests and simple scripts use, for nothing they
  need.
- **A form per question.** That is eight or nine dialogs in a row, where
  one form shows every choice at once, already filled in with the
  suggestions.
- **URL-mode elicitation**, sending the user to the app's Style gate.
  Richer, but the user leaves the chat; the look picker in the chat (4.8)
  is the richer path.
