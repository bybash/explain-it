# 060: The interactive page

## Context

Slice 7.6, asked for again on 2026-12-02: something a reader can step
through in a web page, Notion or Confluence, going next and back and seeing
the flow, with subtitles that follow, and voice perhaps optional. Milestone
7's open questions bear on it: everything stays on the user's machine, with
no hosting and no login.

The video's frames already come from browser code, the player, which the
web app's preview runs live. A page that runs the same player stays the
same as the video by construction.

## Decision

- **One HTML file a render.** Each theme's folder gets `explainer.html`:
  the interactive page's script and stylesheet (built by Vite, one of
  each) inlined, the project's files as JSON in a data element, and the
  font's files as data URLs. It opens from a file, offline, and fetches
  nothing; any static host serves it, and an `<iframe>` embeds it. About
  0.7 MB for the example, most of it the icon set every node may use.
- **Steps, not a timeline.** The steps are the cards and the beats, in the
  order they play. Next plays the next step from where the last one rests
  and stops on it; Back shows the step before, drawn; Play runs to the
  end; a step in the transcript plays from the step before. The arrow keys
  and Space do the same. The moves are pure (`src/share/explainer.ts`), so
  the page keeps only the clock.
- **Subtitles as text.** The burned-in narration captions are hidden; the
  narration shows below the stage, line by line while a step plays and
  whole once it rests, so a step reads without sound. Screen readers hear
  it (a polite live region). The transcript lists each step's caption and
  narration by scene, in a drawer that opens on the right from the control
  bar, so the stage and its controls fit the first screen.
- **A link to a step.** At rest the address is `#step=n`, and a page opened
  on one starts there, so a doc can point at a moment.
- **Themes and motion.** It opens in its folder's theme with a button for
  the other, which redraws the stage. With reduced motion, each step is
  shown drawn instead of played, and Play shows one step at a time.
- **Sandboxed in the app.** The Render gate serves HTML with
  `Content-Security-Policy: sandbox allow-scripts`: the page's script runs
  in an origin of its own, so a project's page can never act as the app.
- **The data is checked** when the page opens: the page's own fields by
  `ExplainerDataSchema`, the project's files by their own schemas.
- **Silent.** No voice and no music in this slice. Voice, optional and off
  by default, is 7.6b (decision 061). Music would cut out at every stop and add weight;
  it is not planned.
- **The page is shell code** in `src/explainer/`, like the web app: it
  reads the DOM and runs a clock. The fonts can come as data URLs now
  (`FontFiles`), so the engine needs no server for them.

## Alternatives

- **A folder (page, script, fonts):** smaller to update, but a folder is
  harder to attach, mail or upload than one file.
- **Hosting, or publishing for the user** (GitHub Pages, a link the app
  serves to others): it would change the SPEC's local-only rule, and is
  left to the user's own host.
- **The video in a page with chapter marks:** simpler, but the text is
  burned in, the picture blurs when scaled, and a step cannot be linked or
  read as text.
- **A web component** (`<explain-it-player>`) for pages to include: needs a
  script hosted somewhere; an iframe of the file does the same without one.
- **Keeping the burned-in captions:** they would scale down with the stage
  and be unreadable on a phone, and could not be selected or read aloud.
