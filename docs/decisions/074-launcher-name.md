# 074: The launcher is `@bybash/explain-it`

## Context

Decisions 065 and 066 published the launcher as the plain npm name
`explain-it`, so the one line was `npx -y explain-it`. Releasing 0.4.0, npm
refused that name with a 403: "Package name too similar to existing package
explainit". The ffmpeg packages and `@bybash/explain-it-app` were already
published at 0.4.0, so 0.4.0 could not be published again with the launcher
fixed.

## Decision

- **The launcher's package is `@bybash/explain-it`** (`LAUNCHER_PACKAGE` in
  `src/cli/npm-package.ts`), and the one line is `npx -y @bybash/explain-it`.
  It's the name npm suggests, and under our own scope it can't be refused.
- **Its command stays `explain-it`**, so a global install and the CLI's
  usage lines don't change.
- **Released as 0.4.1.** No launcher was ever published, so nobody has to
  move from the old name.

## Alternatives

- **Another plain name**, such as `explain-it-cli`: npm's similarity check
  could refuse it too, and we would find out only at publish time.
- **Asking npm for the name**: slow, with no certain outcome, while the
  release waits.
