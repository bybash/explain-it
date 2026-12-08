# 078: A finished render moves the project to Render

## Context

Slice 3.24, from the first run of 0.5.0 (ROADMAP, Feedback 2026-12-07).
Over MCP a render needs only the graph and the script approved (decision
059): the Style and Preview gates hold nothing back, since the agent sets
the style with `set_style` and `check` runs the checks. The web app shows
the Render gate, with the render's files, only once Style and Preview are
approved. So a project rendered from Cursor stayed at Style in the app,
with its video on disk and no way to see it there.

## Decision

- **A render that finishes moves the project to the Render gate**, from
  wherever it was (`reachRender`, under the project's lock). Its files have
  arrived, and files arriving move a project forward, never back, as a
  saved script moves it to Script. A render that fails or is cancelled
  moves nothing.
- **Every render counts**, whether the web app, the in-app assistant or an
  agent over MCP started it: they share one queue, and its `done` moves
  the gate. The app hears `project-updated` and opens on Render. A render
  from the command line (`explain-it render`) moves the folder it rendered
  after it finishes (see Left out, then done).
- **Skipping Preview skips nothing the user needs**: the full checks run
  before every render (SPEC, Checks), and the user can still go back to
  Style or Preview, as to any gate reached.

## Alternatives

- **Leave the gate, and open the Render tab whenever renders exist.** The
  gate would then not say where the project is: the stepper would show
  Style as current with a Render tab past it, and an agent reading
  `get_project` would see a project at Style that has a video.
- **Hold an MCP render until Style and Preview are approved.** Two more
  approvals before every video, for choices the agent already asked about;
  decision 059 chose the two that matter.

## Left out, then done

`npx explain-it render` from the command line renders without the queue,
so at first its files did not move the gate. It now moves the project
folder it rendered the same way, after its render. An app that has the
project open hears nothing, as the command is another process, and shows
the gate when the page reads the project again.
