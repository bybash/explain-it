/**
 * Whether a command is about a `.explain` file, or asks for help, so it needs
 * no app. Apart from the commands themselves, so the launcher can ask without
 * loading them.
 */
export const isLight = ([command, ...rest]: readonly string[]): boolean =>
  command === "play" ||
  command === "link" ||
  command === "edit" ||
  command === "mcp" ||
  command === "init" ||
  command === "help" ||
  command === "--help" ||
  command === "-h" ||
  (command === "check" && (rest.length === 0 || rest.some(isStory) || asksHelp(rest)));

/** Whether a command's arguments ask what it takes. */
export const asksHelp = (args: readonly string[]): boolean =>
  args.includes("--help") || args.includes("-h");

const isStory = (argument: string) => argument.toLowerCase().endsWith(".explain");
