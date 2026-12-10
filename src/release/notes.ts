/**
 * A version's section of CHANGELOG.md, without its heading, as the GitHub
 * release's notes (decision 089). The heading is `## 1.2.3`, as the release
 * skill writes it, or release-please's `## [1.2.3](compare link) (date)`;
 * the section runs to the next version's heading. Undefined when the file
 * has no section for the version.
 */
export const changelogSection = (changelog: string, version: string): string | undefined => {
  const lines = changelog.split("\n");
  const versionOf = (line: string) => /^## \[?(\d+\.\d+\.\d+[^\]\s]*)/.exec(line)?.[1];
  const start = lines.findIndex((line) => versionOf(line) === version);
  if (start === -1) return undefined;
  const after = lines.slice(start + 1);
  const end = after.findIndex((line) => versionOf(line) !== undefined);
  return (end === -1 ? after : after.slice(0, end)).join("\n").trim();
};
