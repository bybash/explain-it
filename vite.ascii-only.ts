import type { Plugin } from "vite";

/**
 * The script in ASCII alone: a page that names no charset reads it as
 * Windows-1252, where a library's `/[\u0300-\u036f]/`, written as the
 * characters themselves, is no longer a regular expression. Each other
 * character is written as its `\uXXXX` escape, which means the same in a string,
 * a template, a regular expression and a name.
 */
export const asciiOnly = (): Plugin => ({
  name: "ascii-only",
  // Once minified: the minifier writes escaped characters back as themselves.
  generateBundle: (_, bundle) => {
    for (const file of Object.values(bundle))
      if (file.type === "chunk")
        file.code = file.code.replace(
          /[^\0-\x7f]/g,
          (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
        );
  },
});
