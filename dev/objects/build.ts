import { mkdirSync, readFileSync as read, writeFileSync } from "node:fs";
import { build } from "vite";
import { themeFor } from "../../src/engine/theme/theme.ts";

// Node 24, from this worktree's root. The study opens offline.

const result = await build({
  configFile: false,
  build: {
    write: false,
    lib: { entry: "dev/objects/view.ts", name: "ObjectStudy", formats: ["iife"] },
  },
});
const chunk = Array.isArray(result) ? result[0] : result;
if (!chunk || !("output" in chunk)) throw Error("Missing study bundle");
const { output } = chunk;
const font = read("assets/fonts/manrope/manrope-latin-wght-normal.woff2").toString("base64");
const theme = (mode: "light" | "dark") => {
  const result = themeFor("sunset", mode);
  if (!result.ok) throw Error("Missing theme");
  return Object.entries(result.value.tokens)
    .map(([k, v]) => `${k}:${v}`)
    .join(";");
};
const css =
  read("src/engine/stage.css", "utf8") +
  `
@font-face{font-family:Manrope;src:url(data:font/woff2;base64,${font});font-weight:200 800}
:root{${theme("light")};--font:Manrope} :root.dark{${theme("dark")}}
` +
  read("dev/objects/view.css", "utf8");
mkdirSync("shots", { recursive: true });
writeFileSync(
  "shots/objects.html",
  read("dev/objects/view.html", "utf8")
    .replace("/*styles*/", () => css)
    .replace("/*script*/", () => output[0].code.replaceAll("</script", "<\\/script")),
);
