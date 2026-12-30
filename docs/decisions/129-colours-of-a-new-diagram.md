# 129. The colours of a new diagram

## Context

A plain Mermaid box says nothing of what it is, so it is a service, and a
service is drawn as a server in the accent. In the 66 real flowcharts that
open since decision 128, 92% of the nodes were that: imported explainers were
all one colour. The styling that would tell nodes apart was left out.

34 of the 66 have two or more groups, 19 more have only colours of their own,
and 13 have neither. In 30 of the 38 with two or more colours, each coloured
node has a different one, and typically a quarter of the nodes have one:
authors use colour to pick nodes out, not to group them.

## Decision

- **Groups first.** When two or more groups hold nodes, each group and its
  nodes share a category. A group's colour replaces its nodes' kinds' colours;
  their objects still say the kind.
- **Else the author's fills**: nodes filled alike share a category, and the
  others keep their kind's. White and Mermaid's `default` class are no colour.
- **Else nothing.** Made-up colours would suggest a meaning.
- **Palette categories, never the diagram's own hex** (as in decision 043), so
  they follow the theme and dark mode. Those that no other node has by its
  kind are given first; after six they come round again.
- **Edges stay in the accent**, so the flow stands out.
- **A plain box named for a database or a person is one** (`Redis`,
  `PostgreSQL`, `User`), by its whole name, but for an emoji before it, a
  number after it, and a database's tag or "DB" (`redis:7-alpine`). Part of a
  name says little: "Save to MongoDB" is not a database, nor `/users` a
  person. A node that stands for a group (decision 128) is not a box the
  author drew, so its name is not read.
- **A note only for what is lost.** A line whose fill coloured a node is not
  in the notes; other styling still is.
- **Only a new diagram.** A graph that exists keeps its colours and kinds when
  its Mermaid is edited.
- **One reader of Mermaid's database** (`readMermaidDb`), for the server's
  worker, and for the hosted app's page in place of its copy.

## Alternatives

- **The author's colours first**: a diagram with groups would show a few
  highlights and lose its groups.
- **Asking a model for each node's kind**: it costs a call for each import,
  and the import is free and works offline.
