# 108. A shape for each kind

## Context

Every node was a box, told apart by the icon on its top and its colour. The
study in `dev/objects/` (16.4A) drew sixteen objects on thin platforms, and
the owner approved them. Switching them on raised three questions: every
platform is the same size while each kind's box had its own, saved layouts
hold the corners of those boxes, and an object is taller than its box was.

## Decision

- **Nodes are objects.** The scenes, the diagram and the interactive page
  draw the approved objects. The kind chooses one, and some icons choose
  another. Where the graph chose an icon its object cannot show, the icon
  goes before the name on the tag.
- **The layout keeps more room, and the platforms keep their size.** Every
  node gets 3 by 3 grid units for a platform of 2.8. The examples are drawn
  about 2% smaller for it.
- **Positions keep their meaning.** A position in `layout.json`, or after
  `at` in an `explain` block, is still the corner of the box the kind used
  to have. `sizes.ts` keeps those sizes only to find the middle, so a saved
  project's nodes stand where they stood and no file changes.
- **One outline for everything.** The outline of a node's drawing, worked out
  from its geometry, is what names, cards, badges, connectors, the camera and
  the checks keep clear of. A test in Chrome holds it to what is drawn.
- **Lines meet the platforms, and stay in sight.** Both ends of a route are
  cut or drawn on to the platform's edge. How much floor an object hides is
  measured on its drawing at the angle in use, not kept in a table, and a run
  of a saved route that is now hidden steps aside when it is drawn, where
  there is room for it.
- **Parts saved very close can touch.** Two queues placed by hand 2 units
  apart had a gap between their boxes, and their platforms overlap. The
  checks report it, and laying the project out again, or moving one, fixes
  it. Moving them unasked would undo what an author placed. In 600 random
  older automatic layouts no platforms touched; in 34 an object covered up to
  18 px of its neighbour.
- **Objects are drawn as seen from each angle.** Boxes kept isometric's ratio
  of height to floor at every angle (decision 047); objects do not, as a
  person or a padlock would look squashed.

## Alternatives

Smaller platforms would have fitted the old layouts' boxes exactly, but the
objects on them were approved at this size. Rewriting saved positions as
middles would have changed the file format and every `explain` block with a
place in it. A height for each kind, as the boxes had, was tried first: it was
wrong for most objects, and lines the checks passed ran behind them.
