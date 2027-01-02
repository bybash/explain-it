# @openexplain/markdown

Play [Explain It](https://github.com/openexplain/explain-it) stories in your docs. Write a
fenced block named `explain-it`, and readers get an animated walkthrough they can
play, pause and step through.

````md
```explain-it
title: Checkout

Shopper: actor
Web app: service
Orders: database

# Checkout
- The shopper pays in the web app.
  show Shopper, Web app
  Shopper -> Web app: Pay
- The web app saves the order.
  show Orders
  Web app -> Orders: Save order
- The web app thanks the shopper.
  Web app -> Shopper: Thank you
```
````

[The format on one page](https://github.com/openexplain/explain-it/blob/main/docs/format.md)
has the rest.

```sh
npm install @openexplain/markdown
```

Then add two things to your site: the plugin, and the script that plays the blocks.

## Docusaurus

```js
// docusaurus.config.js
import { loaderScript } from "@openexplain/markdown";
import { remarkExplainIt } from "@openexplain/markdown/remark";

export default {
  scripts: [loaderScript],
  presets: [["classic", { docs: { remarkPlugins: [remarkExplainIt] } }]],
};
```

The blog and the pages take `remarkPlugins` of their own.

## Astro Starlight

Since Astro 7, with `npm install @astrojs/markdown-satteri` too:

```js
// astro.config.mjs
import { satteri } from "@astrojs/markdown-satteri";
import starlight from "@astrojs/starlight";
import { loaderScript } from "@openexplain/markdown";
import { satteriExplainIt } from "@openexplain/markdown/satteri";
import { defineConfig } from "astro/config";

export default defineConfig({
  markdown: { processor: satteri({ mdastPlugins: [satteriExplainIt] }) },
  integrations: [
    starlight({ title: "My docs", head: [{ tag: "script", attrs: loaderScript }] }),
  ],
});
```

A site that keeps remark, with `unified()` or on an older Astro, gives `remarkExplainIt` to its `remarkPlugins`.

## VitePress

```js
// .vitepress/config.js
import { loaderScript } from "@openexplain/markdown";
import { markdownItExplainIt } from "@openexplain/markdown/markdown-it";

export default {
  head: [["script", { src: loaderScript.src, defer: "" }]],
  markdown: { config: (md) => md.use(markdownItExplainIt) },
};
```

## Anything else

Any tool that takes a remark, Sätteri or markdown-it plugin can use these. Put
`<script defer src="…">` on its pages, with the address in `loaderScript.src`.

## Good to know

- **It is light.** The script on every page is about 1 KB. It fetches the player (0.8 MB) only
  when a reader nears a story.
- **A story reads as text** in a feed, in a search engine, and where JavaScript is off or the player does
  not load.
- **From your own server.** `loaderScript` comes from a CDN, of this package's version. To serve it
  yourself, copy `explain-loader.js`, `explain-player.js` and `fonts/` from `@openexplain/player` into
  one folder of your site and name that address instead.
- **With a content security policy**, allow scripts and fonts from that address, `data:` fonts, and inline
  styles: the player carries its own.
- **A mistake in a story** shows in its place, with its line and column. `npx -y openexplain check`
  finds it in a `.explain` file before you publish.

MIT licence.
