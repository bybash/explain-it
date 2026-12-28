# 098. Writing a block with a chatbot

## Context

A reader can import a block without configuring a model. A chatbot needs
the grammar, the limits and an example to produce a block the reader can use.

## Decision

Share a short subset of the authoring guide with a copyable prompt in
the README. Derive the limits from the schemas. Test the published prompt
against the guide and read its example with the parser. The app may show
a block on explicit request. Project edits still follow the approval gates.

## Alternatives

Copying the whole guide would include tool instructions a standalone
chatbot cannot use. Keeping a separate prompt by hand would let its
examples and limits drift.
