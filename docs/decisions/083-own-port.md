# 083: Port 3975

## Context

Slice 6.14, from the first run of 0.5.0 (ROADMAP, Feedback 2026-12-07). The
app listened on 3000 by default, the default of Next.js, Create React App,
Rails, Express's examples and Grafana. A developer trying explAIn-it is
likely to have one of them running. Then either the app refused to start
("Port 3000 is in use"), or worse, the app was not running and the agent's
`/mcp` requests reached another app, which answered with confusing errors.
The address was also fixed in the plugin, so an app started on another
port was out of the plugin's reach.

## Decision

- **3975, "EXPL" on a phone keypad.**
  - It is above 1024 (no root needed) and below the systems' temporary
    ports (from 32768).
  - It is clear of the common dev ports: 3000, 5000 (AirPlay on macOS),
    5173, 8000, 8080 and 8888.
  - IANA lists it for an obscure 2005 service, Air Shot; no common
    software uses it.
- **`EXPLAIN_IT_PORT` names it, before `PORT`.** `PORT` is set for other
  apps too. The app reads `EXPLAIN_IT_PORT`, then `PORT`, then 3975.
- **The Claude Code plugin reads the same variable.** Its `.mcp.json`
  gives `http://127.0.0.1:${EXPLAIN_IT_PORT:-3975}/mcp`, so an app started
  with `EXPLAIN_IT_PORT=4100` and a Claude Code started with the same
  variable find each other. Tried in a scratch Claude Code: connected on
  3459 with the variable set, and on 3975 without it.
- **Cursor's manifest and the repository's configs name 3975.** It has
  not been shown that Cursor and VS Code expand `${VAR:-default}`, so their
  configs stay literal. On another port, add the server by hand with its
  address, as the Connect page gives it.
- **Docker moves to 3975 inside the container too** (`-p
  127.0.0.1:3975:3975`), so the address the app prints at start is the one
  to open. An update means running the README's line again, with the new
  port.
- **Everyone set up on 3000 connects again.** An agent configured with
  `claude mcp add … 127.0.0.1:3000/mcp`, or Cursor's one-click config,
  points at the old port. The changelog of the release that brings this
  says so, with the Connect page's link (in CHANGELOG.md's "Unreleased"
  until then).

## Alternatives

- **A free port picked at start.** The agent's config and the plugin need
  an address they can know, and a port that moves breaks them at each
  start.
- **Keep 3000, and say so better when it is taken.** That does not cover
  the worse case, an agent talking to another app.
- **Keep 3000 inside the container**, mapped from 3975 outside. The old
  line would keep working on an update, but the app would print the inner
  address, 3000, at start, sending people to the wrong port.
