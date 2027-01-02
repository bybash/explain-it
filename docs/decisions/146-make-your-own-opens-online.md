# 146: Make your own opens online

## Context

"Make your own from this" opened the local app unless a page named another
(decision 094). Now the player is on public pages, through its tag and the
Markdown plugins, and most of their readers have no local app: the button
took them to an address on their own computer where nothing answers.

## Decision

- **It opens the online editor**, `https://app.explain-it.dev`, unless the
  page names another app. `openexplain edit`, the app and the VS Code
  extension already open it there (decision 138).
- **The story still goes nowhere by itself.** It is after the address's `#`,
  which a browser never sends to a server.
- **`EXPLAIN_IT_APP_URL` and the tag's `app` stay**, for a team with an app
  of its own, or for the local one.

## Alternatives

- **Try the local app first**: a public page would be asking the reader's own
  computer, which browsers ask permission for or refuse.
- **No button unless the page names an app**: most pages would name none, and
  a reader would lose the way in.
