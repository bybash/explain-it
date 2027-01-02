# 142: One package of Markdown plugins

## Context

Slice 14.1 asked for a plugin each for Docusaurus, VitePress and Astro Starlight. They read Markdown with three
engines: Docusaurus with remark, VitePress with markdown-it, and Astro, since version 7, with its own, Sätteri.
Each also does something to what a plugin writes: Docusaurus and Starlight dress every `<pre>` as code, MDX
reads braces as code, and Vue folds line ends and fills in `{{ }}`.

## Decision

- **One package, `@openexplain/markdown`**, with a way in for each engine: `/remark`, `/satteri` and
  `/markdown-it`. A few lines each around one shared answer, and no dependencies.
- **The story goes in as the element's own text**, which the player has always read. It needs no `<script>`, which React
  and Vue each refuse or escape, and it is what a feed, a search engine and a reader without the player see.
- **The text has a style, the element none**: what a page sets on the element, the player inside inherits.
- **The site adds the loader itself** (decision 141), in its own setting for scripts. `loaderScript` has the
  address, of the package's own version, so a site's player changes only when it updates the package.
- **Only the fence `explain-it`** (decision 133).

## Alternatives

- **A package for each tool**: easier to find by name, but three to publish and keep in step. Keywords name the tools.
- **An integration for each tool that adds the script too**: one line less to write in each, and three more APIs to follow.
- **The story in an attribute**: nothing to read without the player.
- **Drawn at build time**: every site's build would need a browser.
