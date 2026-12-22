# 107. One subject a beat

## Context

Every node in a scene was drawn at the same strength unless the author
dimmed the rest. A viewer had to work out which box the narration meant.
The narration could also talk about one thing while the beat showed
another, and nothing said so.

## Decision

Each beat keeps the nodes it is about in full colour from its start and
quiets the others to 55% opacity, with their edges, badges and zones, until
a dim in it. The nodes a beat is about are the ones the camera already
follows (decision 106): both ends of each edge it flows, and each node it
raises, highlights, labels or keeps. Their name tags fill with the node's
colour, with the name in an ink that keeps 4.5:1 contrast. A dim still
fades to 22%, so an author's own focus stays stronger. A beat about no node
quiets nothing. There is no setting to turn this off.

A story check, "names what it shows", warns when a narrated beat says none
of the names of the nodes it is about. A name counts in full or by its last
word, so "the app" names the Web app and "the provider" the Identity
provider; case, plurals and "'s" are ignored. The first beat is a hook and
is not checked. Like the other story checks it is advice and never fails a
run. The assistant does not repair its drafts against it until its
conversations are recorded again.

## Alternatives

Only the full name made 8 of the 27 narrated beats in the examples warn,
nearly all for natural short forms. Any word of the name would let a
common word such as "API" pass. Quieting to the dim's 22% hid the rest of
the flow. A solid tag on one node only needed a tie-break between a flow's
two ends.
