# 118. A short note on every box, and a tip that boxes open

## Context

A click on a box opens a drawer that shows the note its author wrote
(decisions 088, 095). Agents were told the notes were optional, for when a
user asked for richer pages, and after the script their next step was the
render. So hardly any page had them: the drawer showed a kind and what the
box gets and sends. Nothing on the page said that boxes can be clicked,
either: a box lifts under the pointer, which a reader sees only by chance,
and never on a touch screen.

## Decision

- **A note on every node is a step of its own**, after the script and before
  the render: in the guide, in the guide for a code change, and as the next
  step a tool's result names while a project has none. An agent leaves out a
  node it knows nothing more of. Edges and beats get one only where it adds
  something.
- **A note is at most 140 characters**, one sentence or two: what the part
  does, and a rule or a catch. It was 280. The limit is for what an agent
  writes; a file or an `explain` block may still hold 280, so no project
  made before stops opening.
- **`get_project` returns the notes**, only when there are some. `set_notes`
  replaces them whole, so an agent that could not read them lost them. The
  in-app assistant shares the tool, so it now reads them too in a project that
  has some; in one without, as in its recorded fixtures, nothing changes.
- **A tip, "Click a box for details"**, from the first time the page rests on
  a beat until the reader opens a part, only where some node has a note. It
  sits at the empty end of the scene title's row, where no scene draws; under
  the stage where that row is taken or small. It is ink on the surface, as
  the accent is for what is chosen, and takes no clicks itself.
- **It is remembered for the visit only.** A page opened from a file has no
  storage it can count on.

## Alternatives

- **The render refusing a project without notes.** Surer, but a flow that is
  only described may have nothing more to say of its boxes.
- **A mark on every box that can be opened.** Always there, on a stage that
  shows one thing at a time, and it would be drawn over the video's picture.
- **The tip in the control bar.** Never over the stage, but far from the boxes,
  and there is no room for it on a phone.
