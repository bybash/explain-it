import { FORMAT_URL, LAUNCHER_PACKAGE } from "../schema/address.ts";

/**
 * The comment at the very top of a new file (20.4, decision 136), for
 * whoever opens it next, most likely another agent: how to play it, and where
 * the format is taught. Taken out of a file, it stays out.
 */
export const HOW_TO_PLAY = `// Play this file: npx -y ${LAUNCHER_PACKAGE} play <this file>
// The format: ${FORMAT_URL}
`;

/** Whether a file has the comment, whatever its line endings. */
export const saysHowToPlay = (text: string): boolean =>
  text.replaceAll("\r\n", "\n").includes(HOW_TO_PLAY.trimEnd());

/** A new file's text under the comment, once. */
export const withHowToPlay = (text: string): string =>
  saysHowToPlay(text) ? text : `${HOW_TO_PLAY}${text}`;
