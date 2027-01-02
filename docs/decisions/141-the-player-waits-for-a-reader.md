# 141: The player waits for a reader

## Context

The player's script is 2.4 MB, 0.8 MB compressed. A post that holds one story can carry that. A
docs site puts the same script on every page, and most of its pages hold no story.

## Decision

- **A loader beside the player**: `explain-loader.js`, about 1 KB, in `@openexplain/player`. A site
  puts it on every page. It fetches `explain-player.js`, from the folder it came from, when an
  `<explain-it-player>` is within about a screen of the reader.
- **Until then a story that is the element's text reads as text** (one in a `<script>` shows nothing), which is also what a reader gets when the player cannot load, or
  has JavaScript off. The loader tries again when a story next comes near.
- **It watches the page for new stories**, as docs sites change pages without loading. Once the player is
  there it stops watching: the element starts each story itself.
- **A classic script**, as the player is, so it knows its own address. `<script defer src>`, not a module.

## Alternatives

- **Split the player**, with the layout engine fetched on its own: a smaller first download for every page, but a
  second file `play` would have to carry too. Still open, as its own slice.
- **Each docs plugin loads the player its own way**: three copies of one small idea, and none for a
  hand-written page.
- **`loading="lazy"` on the element**: it means nothing until the script that defines it has loaded.
