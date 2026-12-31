import { readFile, writeFile } from "node:fs/promises";
import { FORMAT_URL, LAUNCHER_PACKAGE } from "../schema/address.ts";

export const AGENTS_FILE = "AGENTS.md";

/** The one line that tells every coding agent in a repository about the format. */
export const AGENTS_LINE = `- To explain a flow or a code change, write a \`.explain\` file, then run \`npx -y ${LAUNCHER_PACKAGE} check <file>\` and \`npx -y ${LAUNCHER_PACKAGE} play <file>\`. The format: ${FORMAT_URL}`;

/** The launcher's own name, not part of another, such as the player's or the repository's. */
const NAMES_IT = new RegExp(`(?<![\\w@/-])${LAUNCHER_PACKAGE}(?![\\w/-])`);

type InitIo = {
  readonly log: (line: string) => void;
  readonly error: (line: string) => void;
  /** Asks a yes-or-no question; undefined where nobody can answer. */
  readonly ask: (question: string) => Promise<boolean | undefined>;
};

/**
 * `openexplain init`: offers to add the line to the repository's AGENTS.md,
 * and adds it only after a yes, asked here or given as `--yes`. Returns the exit code.
 */
export const init = async (
  file: string,
  { yes }: { readonly yes: boolean },
  io: InitIo,
): Promise<number> => {
  const before = await readFile(file, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return "";
    return undefined;
  });
  if (before === undefined) {
    io.error(`${file}: cannot be read`);
    return 1;
  }
  if (NAMES_IT.test(before)) {
    io.log(`${AGENTS_FILE} already mentions ${LAUNCHER_PACKAGE}; nothing changed.`);
    return 0;
  }
  io.log(`This line tells coding agents here how to explain things:\n\n${AGENTS_LINE}\n`);
  const agreed = yes || (await io.ask(`Add it to ${file}? [y/N] `));
  if (agreed === undefined) {
    io.log(
      `Nothing changed. To add it, run openexplain init --yes, or paste it into ${AGENTS_FILE}.`,
    );
    return 0;
  }
  if (!agreed) {
    io.log("Nothing changed.");
    return 0;
  }
  const gap = before === "" || before.endsWith("\n") ? "" : "\n";
  try {
    await writeFile(file, `${before}${gap}${AGENTS_LINE}\n`);
  } catch {
    io.error(`${file}: cannot be written`);
    return 1;
  }
  io.log(`Added to ${file}.`);
  return 0;
};
