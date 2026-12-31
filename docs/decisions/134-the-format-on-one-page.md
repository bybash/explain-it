# 134: The format on one page

## Context

The grammar lived in the SPEC, among the app's own rules. An agent, a
chatbot or someone writing another reader had to find it there, and nothing
told them whether they had it right. Slice 11.3 had a prompt for chatbots,
waiting on new LLM recordings because it also changed the app's guide.

## Decision

- **`docs/format.md` is the page to send anyone**: the lines, the limits, what
  goes wrong, how to handle a stranger's file, a prompt to copy, and how to
  put a story in a page without running a command.
- **It is version 1.** The version is the page's, not a line in each file: a
  line every author must write, to say the only version there is, helps no one yet.
- **Test files say what a reader must do**: `docs/format/valid/` with what each
  file reads as, and `docs/format/invalid/` with the line each is refused at.
  Only the line is fixed, so another reader may use its own words.
- **Tests hold the page to the code**: every block in it reads, its limits are
  the schemas', and its prompt is `src/guidance/explain.ts`'s. CI runs them when only the page changes.
- **The app's authoring guide stays as it is**, so no LLM answer is recorded
  again. That part of 11.3 is left there.
- **Anyone may build a reader**, and one that passes the files may say it
  supports explain-it blocks.

## Alternatives

- **The SPEC's section alone**: complete, and too long to paste or to fetch.
- **A formal grammar (EBNF)**: precise for the lines, silent on names, ids and
  limits, which is where readers differ.
