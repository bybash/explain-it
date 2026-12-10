// Prints a version's section of CHANGELOG.md, the GitHub release's notes
// (decision 089). Exits 1 when CHANGELOG.md has no section for it.
// Usage: node scripts/release-notes.ts 1.2.3 > notes.md
import { readFileSync } from "node:fs";
import { changelogSection } from "../src/release/notes.ts";

const version = (process.argv[2] ?? "").replace(/^v/, "");
const section = changelogSection(readFileSync("CHANGELOG.md", "utf8"), version);
if (section === undefined) {
  console.error(`CHANGELOG.md has no section for ${version || "(no version given)"}`);
  process.exit(1);
}
console.log(section);
