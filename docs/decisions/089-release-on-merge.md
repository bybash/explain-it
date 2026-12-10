# 089: Release on merge

## Context

Slice 6.18. A release was cut by hand, by the `explain-it-release` skill:
pick the version from the merged titles, bump it in six files, write the
CHANGELOG, open and merge a release PR, tag, push the tag, and make the
GitHub release. Only the tag's publishing (`npm.yml`, `docker.yml`) was
automatic. Every step but the CHANGELOG follows from the merged PR titles,
which are Conventional Commits already.

## Decision

- **One release PR, kept by release-please** (`googleapis/release-please-action`),
  updated on every push to `main` with the next version and a CHANGELOG
  draft. Only `feat`, `fix`, `perf` and breaking changes release; `docs`,
  `test`, `chore`, `ci` and `refactor` do not. Before 1.0 a `feat` or a
  breaking change bumps the minor, anything else the patch, as the skill
  did.
- **It bumps every version the skill bumped**: `package.json` and the lock
  file's root (release-please's node type), `src/version.ts` and the
  README's **Status** line (marked `x-release-please-version`), and the
  three plugin manifests (`$.version`).
- **Merging the PR is the release.** release-please tags `vX.Y.Z` and makes
  the GitHub release; the workflow then sets its notes to the version's
  CHANGELOG.md section (`scripts/release-notes.ts`), so the notes are the
  section rewritten for users, not the draft. The tag starts `npm.yml` and
  `docker.yml` as before.
- **A person still merges it, and the CHANGELOG is still written for
  users**: the draft lists titles, so before merging, the section is
  rewritten in the PR's branch (the skill does it, from the PRs' bodies).
- **It runs as a GitHub App** (`RELEASE_APP_ID`, `RELEASE_APP_PRIVATE_KEY`),
  its token narrowed to contents, pull requests, issues (the release PR's
  labels) and workflows.
  What a workflow makes with its own `GITHUB_TOKEN` starts no other
  workflow, so the release PR would have no CI checks, which `main`'s
  rule needs, and its tag would publish nothing. Without the app the
  workflow warns and does nothing.

## Alternatives

- **Release on every `feat` or `fix` merge, with no PR**: no token needed,
  but the version in the repository would lag (stamped in at publish), and
  the CHANGELOG could not be written for users.
- **An LLM in the workflow writing the CHANGELOG**: an API key in CI and a
  call on every merge, for a section read once, at release.
- **A fine-grained personal access token** instead of an app: simpler, but
  tied to one person's account, and it expires.
- **semantic-release**: releases on every merge, the alternative above.

## Consequences

- A merge to `main` after the CHANGELOG is rewritten drafts it again, so it
  is rewritten last, just before merging.
- release-please's CHANGELOG headings carry a compare link and a date
  (`## [1.2.3](…) (2026-12-11)`); the rewrite may keep or plain them, and
  `scripts/release-notes.ts` reads both.
