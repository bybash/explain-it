# 059: The user approves over MCP

Partly superseded by [078](078-render-moves-to-render.md): a render that
finishes now moves the project to the Render gate from Style or Preview.

## Context

Feedback (2026-12-02): asked to "create a video" of this repository over
MCP, Claude Code went straight from the graph to the render. It asked
nothing about who the video was for, and showed neither the graph nor the
script for approval. The guide says to wait at both, and the agent had read
it; it explained afterwards that "since you asked for the finished video, I
went straight through". Decision 011 left approval to the IDE's chat, and
the server never held a render back, so nothing stopped it.

The same run sent `sources` as `{ commit, files: [...] }`. The tool and the
guide said "files, with their commit", and the error, `expected array, got
object`, did not show the shape either.

## Decision

- **The server holds the agent to the gates.** `set_storyboard` refuses a
  project whose graph the user has not approved (a script would move it
  past the graph's gate), and `render` refuses one whose script is not
  approved. Each refusal says what to show the user and how to record
  their approval. A style no longer moves the gate (it moved a project to
  the style gate, past both approvals); only approving the script reaches
  it. The in-app assistant calls the same tools, so it is held to the same
  gates; its steps already waited at them.
- **`approve_gate` over MCP**, the in-app assistant's tool (decision 034),
  with a slug; the assistant's now calls it. Its description allows it only
  after the user has said they approve, in advance or not, and says that
  asking for a video is not approving it. Like the app's Approve button it
  takes any gate; only the graph and the script hold anything back. The
  user can also approve in the web app, at the preview link.
- **The next step in the result.** `create_project`, `update_graph` and
  `set_storyboard` return `nextStep` while a gate waits: show the user this,
  wait, then `approve_gate`. Agents follow what a tool returns more closely
  than a guide read at the start. The in-app assistant's results leave it
  out; its own steps say what to do.
- **The guide asks first.** Its IDE steps open with the rule, and ask the
  user who the video is for and what to remember when they have not said.
- **`sources` shows its shape**: a list of `{ path, commit }`, with an
  example, in the tool's description, the guide and the error.

## Alternatives

- **MCP elicitation**: the server asks the user itself, and Claude Code
  shows a dialog. The agent could not skip it. But `/mcp` is stateless
  (decision 011), so a tool call cannot wait for an answer; it needs
  sessions. Not placed yet.
- **Only stronger wording in the guide**: the guide already said wait, and
  the agent decided otherwise.
- **The user's words as an argument of `approve_gate`**, quoted from their
  message: an agent that would skip the step would also fill it in. The
  description says the same without a field nothing checks.
- **Approval only in the web app**: no agent could approve for the user,
  but every IDE user would have to open a browser twice per video.
