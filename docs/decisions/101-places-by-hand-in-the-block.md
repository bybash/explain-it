# 101: Boxes placed by hand are written in the block

## Context

Slices 15.2 and 15.3. The `explain` file is to hold a whole project (15.3),
but a box placed by hand lived only in `layout.json`, as an override. The
checks' layout fix (5.6) writes those overrides, and people can edit the
file. A block exported from such a project, imported again, laid that box
out somewhere else. Projects before their script had no block at all, as a
block needed a scene.

## Decision

- **`[at x y]` on a node's line.** Two numbers, across then down the
  floor's grid, separated by a space as a scene's `move` is; the options
  in brackets are separated by commas, so the `[at 6, 2]` first sketched in
  the ROADMAP could not work. It is exactly the override: the layout snaps
  it to the half step, and it wins over the computed place.
- **No app drags boxes** (decided 2026-12-20): 15.2 was folded into 15.3.
  A place comes from the layout fix, from `layout.json` or from the text.
- **A block with no scene and no step is a graph alone**, with no
  storyboard. It writes back without scenes, imports with no
  `storyboard.json`, and a project before its script exports to one.
- **Everything that writes a block carries the places**: CLI `export` (a
  `layout.json` that does not read is named, and no places come along) and
  "Make your own from this".

## Alternatives

- **A layout section in the header** (`places: stock 6 2, shopper 0 0`):
  one more line to keep in step with the nodes, far from the node it moves.
- **Leave places out of the format** and drop overrides when the file
  becomes the source: the layout fix would lose its way to move a box.
- **Dragging in the app**: not asked for, and against the SPEC's "the
  engine lays out"; the override stays the exception it is.
