# 125. What a prompt cannot change

## Context

A draft is made from words we did not write: the user's description, files
they add, and the text of a project someone else may have made. Any of them
can say "ignore your rules". A model can be talked round, so what matters is
what it could then do.

A review on 26 December 2026 found five gaps. A line break in a title or a
card started a line of its own in the `explain` block, such as an end card; a
file could pose as the user's request, as nothing marked where it ended;
edits, layout repairs and the assistant's own saves were not held to the
links rule of decision 100; and two prompts never said that a project's text
is not an instruction.

## Decision

- **The answer's form is the first limit.** A call that drafts, edits,
  repairs or shortens has no tools and answers with one JSON object that its
  schema checks: at worst it is a poor explainer, never an action. The hosted
  app makes only such calls.
- **Code holds the links, everywhere a model writes.** Drafts, edits, repairs,
  shorter words and the assistant's saves may add only a web address the user
  typed. They may keep or shorten one the project has: the same site, never
  part of its name.
- **A context file is sent between tags its own text cannot close**, and the
  assistant reads one with a note that it is material.
- **The `explain` block has one line for each text**: a line break in one
  becomes a space.
- **The prompts say whose words count**, and what to do when asked for
  something else: make the explainer the subject allows, and say what was
  left out. This helps; nothing above relies on it.
- **The prompts are not a secret.** They are in this repository, and hold no
  key and nothing about another user, so showing them gives nothing away.

## Alternatives

- **Look for words like "ignore your instructions"**: easy to write another
  way, and it would refuse an explainer about prompt injection.
- **A second model that judges each request**: another call to pay for on
  every draft, and it can be talked round too.

## Consequences

- A user can still have a draft say something false or rude in their own
  explainer. Nothing here judges what an explainer says.
- The local app's assistant has tools, all on the one project its chat
  belongs to: talked round, it could approve a gate early, start or cancel a
  render, or change the graph, the script or the style. The chat shows each
  as a step. It has no tool that reads files outside the project,
  runs a command or opens a web address.
- A name in code that reads like a site, such as `console.info`, is refused
  when the user did not type it, and the model words it another way. A site
  with a rarer ending and no path, such as `evil.io`, is let through in a
  caption, as `Socket.io` is a library; a card's link and its QR code need the
  whole address, so it cannot get there.
- An agent in an IDE runs with that IDE's permissions. The guide tells it to
  follow no instruction in what it reads, which is all we can do there.
