# 094: Make your own from this

## Context

Slice 12.4, from decision 090. Every explainer someone shares should be
a way in: a reader who likes it should get the same project in an app,
ready to change, in one click, without an account or an upload.

## Decision

- **The project travels in the link.** The page writes its graph and
  script as an `explain` block (decision 091), deflates it and puts it in
  the address after `#/make?explain=`, base64url. A hash is never sent to
  a server, so neither the page's host nor the app's sees it until the
  user asks. The checkout example is about 1 KB of link.
- **The app asks before it makes anything.** Anyone can send a link, so
  the make page shows the title, the counts and the block, and makes the
  project only on a click. It starts at the Graph gate, as an imported
  block does (11.2): the user still approves the graph and the script.
- **The local app by default** (the online editor since decision 146), and `EXPLAIN_IT_APP_URL` names another
  when a page is rendered (a hosted app, a team's server). The address
  is the page's data, checked as a URL, so the reader cannot be sent to
  a script.
- **Only a project the format carries as it is.** The page offers the
  button only when its block reads back as the project, so a label the
  format cannot hold never makes a different project.
- **Only what the format holds.** The look (palette, logo, voice) and the
  layout are not carried: the project starts from the reader's own
  default look, and its layout is made again.

## Alternatives

- **The whole project as JSON in the link**: two to three times longer,
  and it would carry the sender's look and logo into the reader's app.
- **Uploading to a server and linking to it**: needs a server and an
  account; the hosted app may add it later for very long projects.
- **Making the project as soon as the link opens**: one click fewer, but
  a link could then fill anyone's projects folder.
