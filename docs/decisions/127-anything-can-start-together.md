# 127: Anything can start together

## Context

Decision 121 let an arrow or a highlight start with the action before it, and
left the rest until someone asked. The owner did, on 28 December 2026: more
than two at a time, and different types of action. Any number of arrows and
highlights could already, and either could join a node that comes in. A node,
a callout, a badge or a dim could not be the one that joins.

## Decision

- **Every action can be marked `together`**, with the same meaning: it starts
  with the action before it, and does nothing on a beat's first.
- **In an `explain` block the mark ends any such line.** `show A, B [together]`
  marks both, so both come in with the line above. On a badge it is one of the
  options: `[tone ok, together]`.
- **Timing is as it was.** A group lasts as long as its longest action, and a
  callout still holds its beat until it is read.
- **The story check advises** when more than four actions start at one moment,
  and when two dims do, as only the last of those shows. It never refuses them.

A script without the mark plays as before. An older explain-it refuses one that
has it on these lines. One thing changes meaning: a callout whose own words end
in `[together]` is now marked, and loses them. Written from a project whose
callout or badge says that, the block has `(together)` instead, so it never
turns into the mark.

## Alternatives

- **All but `dim`**, as two of them cannot both show. One rule for every line is
  easier to learn, and a dim beside an arrow is useful.
- **A start a moment after the one before.** It needs a number to get right by
  hand, and groups may be enough. Left until it is asked for.
