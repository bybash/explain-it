# 133: One name for the block

## Context

A block was fenced as `explain` in Markdown and typed `text/explain` in a
page (decisions 091 and 103). Databases use `explain` for query plans, and
many Markdown files already have a fence by that name, so a docs plugin
or a host could not tell ours from theirs. `text/explain` also takes a
general name in the standard types, where a vendor's own goes under `vnd.`.

## Decision

- **In Markdown the fence is `explain-it`**, the name of the command and the
  packages.
- **In a page the type is `text/vnd.explain-it`**.
- **A file still ends in `.explain`**, and the format is still called the
  `explain` format.
- **A clean switch.** The project is young, so the docs and examples change at
  once and nothing maps the old names. The reader has always skipped any
  fence line, so text copied with an old fence still reads. The player reads an
  element's own text when it finds no block of the new type, so a page with
  only the old `<script>` in its element happens to play; this is not a
  promise.
- **Words beside the block.** An element with a block plays the block alone, so a
  page may put a line in it for readers without JavaScript.

## Alternatives

- **Keep `explain`**: shorter, and shared with query plans.
- **Read both names for a while**: more to document and to test for very few pages.
