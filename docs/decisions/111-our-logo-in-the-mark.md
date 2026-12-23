# 111. Our logo in the made-with mark

## Context

The made-with mark (decision 090) wrote the project's name in the video's own
font, so it looked like any other line of small text. The project now has a
logo: Dash, a face in the shape of an "e", beside the name "explain it", with
its "ai" in colour. The app and the plugin still had an older icon, a purple
block.

## Decision

- **"Made with", then the logo,** on the video's closing card and under the
  interactive page's controls. The logo replaces the typed name; its colour
  marks the "ai", so capitals are not needed.
- **The video no longer writes the project's address.** The card stays quiet,
  and the name is enough to find the project. The page's mark is still a link.
- **One drawing for every palette.** It is drawn as shapes in the page
  (`src/engine/brand/`), so it needs no font or image file. The letters take the
  palette's text colour; Dash and the "ai" keep theirs.
- **It is read out as "explain it"** by a screen reader.
- **Dash alone is the icon** of the app and of the plugin.
- **The logo is not under the MIT licence.** `NOTICE.md` says what others may
  do with it: keep it in what explAIn-it makes, and not use it as their own.
- **Text keeps "explAIn-it"**: the docs, the packages and the app's titles.

## Alternatives

- **Two image files, light and dark**: the page would have to swap them with
  its theme, and a palette of one's own could suit neither.
- **The logo under the MIT licence like the code**: simpler, but then anyone
  could sign another product with it.
