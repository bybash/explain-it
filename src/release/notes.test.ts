import { describe, expect, it } from "vitest";
import { changelogSection } from "./notes.ts";

const CHANGELOG = `# Changelog

What each release adds, for people who use explAIn-it.

## [0.7.0](https://github.com/bybash/explain-it/compare/v0.6.0...v0.7.0) (2026-12-11)

- **Cards stay long enough to read.**
- **Zoom in on each step** in a landscape video.

## 0.6.0

- **explAIn-it moves to port 3975.**

### Fixes

- A fix.

## 0.5.0

- Older.
`;

describe("changelogSection", () => {
  it("takes a version's section, without its heading, up to the next version", () => {
    expect(changelogSection(CHANGELOG, "0.6.0")).toBe(
      "- **explAIn-it moves to port 3975.**\n\n### Fixes\n\n- A fix.",
    );
  });

  it("reads release-please's linked heading as well as a plain one", () => {
    expect(changelogSection(CHANGELOG, "0.7.0")).toBe(
      "- **Cards stay long enough to read.**\n- **Zoom in on each step** in a landscape video.",
    );
  });

  it("takes the last section to the end of the file", () => {
    expect(changelogSection(CHANGELOG, "0.5.0")).toBe("- Older.");
  });

  it("finds nothing for a version with no section, nor for one that only starts the same", () => {
    expect(changelogSection(CHANGELOG, "0.8.0")).toBeUndefined();
    expect(changelogSection(CHANGELOG, "0.7")).toBeUndefined();
  });
});
