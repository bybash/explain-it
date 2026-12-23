# 114. Cards as blocks, what a part gets and sends, and speaker notes by message

## Context

A callout had a thick stripe down one side, a tinted title and a soft
shadow. The transcript repeated the stripe and set its headings in small
capitals. None of it matched the objects, which are blocks with one even
outline, and it read as a generic template. The drawer of a part without
a note was nearly empty.

The speaker notes opened an empty window in the local app. The app serves
the interactive page sandboxed, in an origin of its own, so Chrome does not
let it write in a window it opens. The test opened the page from a file,
where it may.

## Decision

- **A callout is a block, as the objects are**: one even outline in its
  node's colour, a side and an underside in its shades, its words in the
  text's colour, no stripe and no soft shadow. The card's size is unchanged
  and its depth is drawn outside it, so no scene moves.
- **The transcript and a part's drawer** mark the step on screen by its
  background alone, and part what differs with a line.
- **A node's drawer lists what it gets and sends**, from the graph's own
  edges. It is not a description, which stays the author's (decision 095).
- **The notes window is written directly where the browser allows it, and
  by messages where it does not.** Each side listens only to the other.

## Alternatives

- **Serving the page with `allow-same-origin`**: its script would then run
  as the app, which the sandbox is there to prevent.
- **Messages everywhere**: the window then needs a script of its own, which
  a host that allows only the scripts it knows would block.
