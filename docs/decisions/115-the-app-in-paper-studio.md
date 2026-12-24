# 115: The app in Paper Studio

## Context

The website, the hosted editor and the player share one look, Paper Studio.
The local app kept the first one it had: grey, violet, the browser's own
controls, and each page one long column. Decision 114 changed only its
header.

## Decision

Built in three slices: the shell, Home, Settings and Connect (3.26), then the
project page with the Graph and Script gates (3.27), then Style, Preview and
Render (3.28).

- **The colours by role, light and dark in one place.** Each token in
  `app.css` holds both values with `light-dark()`, and `color-scheme` picks
  one. The app follows the system until a theme is chosen in it.
- **Lime means chosen now:** the page one is at, the tab open, the ring round
  the field being typed in. The other pastels stay for the parts of a flow,
  as in the videos. Every control is ink, and an area has one filled button.
- **No labels in capitals.** The design spec sets field names in small mono
  capitals. They were taken out of the player (decision 114) as they read as
  decoration, so the app has none either. Mono is for code, files and
  addresses.
- **The browser's own selects, ticks and radios, drawn our way.** The
  keyboard, phones and screen readers work as people know, with no menu of
  our own to keep up.
- **The places beside the page.** A menu with words on Home, Settings and
  Connect; a rail of icons with small names beside a project, which needs the
  room; a bar over the page on a narrow screen.
- **Home** asks what to explain, then lists the projects as cards with how
  far each has got, and a search.
- **Settings, a part at a time**, each with its own address. The parts stay
  in the page, so what is typed in one is kept while another is looked at.
- **JetBrains Mono** (OFL, about 56 KB) ships in `src/web/fonts/`: only the
  app uses it, so it is not one of the videos' fonts in `assets/fonts/`.

## Alternatives

- **New colours on the old pages.** Smaller, but the long pages were the
  larger problem.
- **All the settings on one page with a menu that follows the scroll.** Tried
  first: a link to a lower part scrolled before the parts had loaded, and
  stopped in the wrong place.
- **A select of our own**, as the hosted editor has: more to build and to
  make work from a keyboard, for the look of an open menu.
