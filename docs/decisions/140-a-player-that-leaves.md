# 140: A player that leaves its page

## Context

The player was written for a page that ends with it. Documentation sites (Docusaurus, Starlight,
VitePress) change pages without loading: they take one page's elements away and draw the
next. A player taken away kept its clock and voice going, and its listeners on the window kept all
of it in memory, one more for each page read.

## Decision

- **`<explain-it-player>` notices by itself.** Off the page, it pauses and stops hearing the window;
  nothing else holds it, so the browser can sweep it. Put back, it listens again, at the step it was on.
- **A move is not a leave**: an element back on the page within the same task plays on, as when a
  framework reorders a list.
- **For any other element**, `mount` resolves to the player's `leave` and `comeBack`, as the page alone
  knows when it takes that element away.

## Alternatives

- **Empty the element and draw it again** when it is back: loses the step, and a project that code gave it.
- **Watch the whole document for removals**: an observer on every page, for what the element is told.
