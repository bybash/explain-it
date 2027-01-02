# @openexplain/player

Play an [explAIn-it](https://github.com/openexplain/explain-it) explainer on any
page: one script, in the reader's browser, with no server.

```html
<script defer src="https://cdn.jsdelivr.net/npm/@openexplain/player@0/explain-player.js"></script>

<explain-it-player>
  <script type="text/vnd.explain-it">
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
  </script>
</explain-it-player>
```

The block is the `explain` format: see the project's SPEC, "The `explain`
format". Its header lines (`palette:`, `format:` and the rest) set the
look. The script carries the default font; the others are in the `fonts/`
folder beside it, so keep the folder with the script, and name the file in
its address as above.

- Several players can sit on one page. Each keeps its own look, and the
  page's styles never reach it.
- A mistake in a block shows in the player, by its line and column, and
  as the element's `data-error`. A ready player has `data-ready`.
- `step="3"` on the element opens the story on that step. `data-step` says which one is on show.
- `app="https://…"` on the element names where "Make your own from this"
  opens the explainer; the online editor at app.explain-it.dev by default.
- `defer` lets your page show while the script downloads; the players
  start once the page is read either way.
- **On a site where few pages hold a story**, load `explain-loader.js` in place of
  `explain-player.js`, on every page. It is about 1 KB, and fetches the player (0.8 MB) only when a
  reader nears a story. Until then the story reads as text, so write it straight in
  the element, with `<`, `>` and `&` escaped, not in a `<script>`, which shows nothing. It finds stories added
  later too. Keep it beside `explain-player.js`, and load it with `defer`, not as a module.
- From code: `ExplainIt.mount(element, blockText)` resolves when the player
  is ready. With a deferred script, call it once the page has loaded:
  `document.addEventListener("DOMContentLoaded", () => ExplainIt.mount(…))`.
- Take an `<explain-it-player>` off the page, as a site that changes pages without
  loading does, and it stops and leaves nothing behind; put back, it is at its step.
  With `mount` in any other element, call `leave()` on what it resolves to first,
  and `comeBack()` if you put it back.
- A header's logo (`logo: logo.svg`) is a file beside your page, as an
  image on it would be.
- A font or logo that does not load is named on the console: the font
  shows in the default one, the logo is left out, and the player plays.
- Copy `explain-player.js` and its `fonts/` folder beside your page to
  play it offline, from a file too.

MIT licence, except the name and the logo
([`NOTICE.md`](https://github.com/openexplain/explain-it/blob/main/NOTICE.md)). The script bundles other packages under their own licences,
listed in `LICENSES.md`, and the fonts under the SIL Open Font License,
each with its own in `fonts/<font>/OFL.txt`.
