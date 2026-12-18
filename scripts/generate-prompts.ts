import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

// Bundles src/llm/prompts/*.md into a module, so drafting runs where there
// is no file system (a Worker, a browser). The Markdown stays the source.
const dir = new URL("../src/llm/prompts/", import.meta.url);
const out = new URL("../src/llm/prompt-texts.ts", import.meta.url);
const names = readdirSync(dir)
  .filter((file) => file.endsWith(".md"))
  .map((file) => file.slice(0, -".md".length))
  .toSorted();
const entries = names.map(
  (name) =>
    `  ${JSON.stringify(name)}: ${JSON.stringify(readFileSync(new URL(`${name}.md`, dir), "utf8"))},`,
);
writeFileSync(
  out,
  [
    "// Generated from src/llm/prompts/*.md by `npm run prompts`: edit the Markdown, not this file.",
    "export const PROMPT_TEXTS = {",
    ...entries,
    "} as const;",
    "",
  ].join("\n"),
);
execFileSync("npx", ["biome", "format", "--write", out.pathname], { stdio: "inherit" });
console.log(`wrote src/llm/prompt-texts.ts (${names.join(", ")})`);
