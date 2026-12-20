import { type Config, FITTED_CAMERA } from "../schema/config.ts";
import type { Validated } from "../schema/errors.ts";
import { fail, ok } from "../schema/result.ts";
import { NEEDS, titleLines } from "./look.ts";
import { parseExplain } from "./parse.ts";
import { readStatements, type Statement } from "./statements.ts";
import { HEADER_KEYS, type HeaderKey, meaningfulLines, splitOptions } from "./syntax.ts";
import { cameraOptions, headerLines, options, wholeLook } from "./write.ts";

/** The lines that say one thing together: changing one writes them all, as the reader replaces them whole. */
const TOGETHER: readonly (readonly HeaderKey[])[] = [
  ["palette", "colours", "dark colours"],
  ["voice", "voice model"],
  ["start card", "start text", "start time"],
  ["end card", "end link", "end where", "end credit"],
];

/**
 * Makes a block say a changed look, as a panel in an app changes it:
 * `before` is the config the block makes now, over whatever default look,
 * and `after` the one it should make. Only the lines that change are
 * written, whole; the rest of the text, its comments and spacing included,
 * stays as typed. A mistake elsewhere in the text does not stop it, but a
 * scene's camera needs a text that reads, as scenes are found by id.
 */
export const changeLook = (text: string, before: Config, after: Config): Validated<string> => {
  const framed = changeCameras(text, before, after);
  if (!framed.ok) return framed;
  const was = headerLines(wholeLook(before));
  const now = headerLines(wholeLook(after));
  const changed = HEADER_KEYS.filter((key) => was.get(key) !== now.get(key));
  const written = HEADER_KEYS.filter((key) =>
    changed.some((c) => c === key || TOGETHER.some((t) => t.includes(c) && t.includes(key))),
  );
  return ok(written.reduce((block, key) => setLine(block, key, now.get(key)), framed.value));
};

/** A block without the named look lines and those that need them (`end link:` needs its `end card:`). */
export const removeLook = (text: string, keys: readonly HeaderKey[]): string =>
  HEADER_KEYS.filter((key) => keys.some((k) => k === key || k === NEEDS[key])).reduce(
    (block, key) => setLine(block, key, undefined),
    text,
  );

type LookLine = Extract<Statement, { readonly type: "look" }>;

/** Puts a look line in place of the one the text has, or where an export would; without `line`, takes it out. */
const setLine = (text: string, key: HeaderKey, line: string | undefined): string => {
  const rows = text.split("\n");
  const { statements } = readStatements(meaningfulLines(text));
  const header = statements.filter((s) => s.type === "look");
  const [own, ...repeated] = header.filter((s) => s.key === key).map((s) => s.at.line - 1);
  if (own === undefined) {
    if (line === undefined) return text;
    const end = text.includes("\r\n") ? "\r" : "";
    return rows.toSpliced(placeOf(key, text, statements, header), 0, `${line}${end}`).join("\n");
  }
  return rows
    .flatMap((row, i) => {
      if (repeated.includes(i)) return [];
      if (i !== own) return [row];
      return line === undefined ? [] : [inPlaceOf(row, line)];
    })
    .join("\n");
};

/** The row a new look line goes to: after those an export puts before it, else before the others, else under the title or at the top. */
const placeOf = (
  key: HeaderKey,
  text: string,
  statements: readonly Statement[],
  header: readonly LookLine[],
): number => {
  const order = (line: LookLine) => HEADER_KEYS.indexOf(line.key);
  const earlier = header
    .filter((line) => order(line) < HEADER_KEYS.indexOf(key))
    .toSorted((a, b) => order(a) - order(b))
    .at(-1);
  if (earlier) return earlier.at.line;
  if (header[0]) return header[0].at.line - 1;
  const first = statements.find(
    (s) => s.type === "title" || s.type === "scene" || s.type === "beat",
  );
  if (first?.type === "title") return first.at.line;
  return (meaningfulLines(text)[0]?.line ?? text.split("\n").length) - 1;
};

/** A row's new text, with the indent and line end the row has. */
const inPlaceOf = (row: string, text: string): string =>
  `${/^\s*/.exec(row)?.[0] ?? ""}${text}${row.endsWith("\r") ? "\r" : ""}`;

/** The block with each changed camera on its scene's title line. */
const changeCameras = (text: string, before: Config, after: Config): Validated<string> => {
  const said = (config: Config, id: string) =>
    cameraOptions(config.camera?.[id] ?? FITTED_CAMERA).join(", ");
  const ids = new Set([...Object.keys(before.camera ?? {}), ...Object.keys(after.camera ?? {})]);
  const changed = [...ids].filter((id) => said(before, id) !== said(after, id));
  if (changed.length === 0) return ok(text);
  const read = parseExplain(text);
  if (!read.ok) return read;
  const scenes = read.value.storyboard?.scenes ?? [];
  const lines = titleLines(readStatements(meaningfulLines(text)).statements, { scenes });
  const rows = text.split("\n");
  for (const id of changed) {
    const line = lines.get(id)?.at;
    if (line) {
      const { body, options: given } = splitOptions(line);
      const others = given.filter((o) => o.key !== "zoom" && o.key !== "move");
      const kept = others.map((o) => `${o.key} ${o.value}`);
      const title = `${body}${options([...kept, ...cameraOptions(after.camera?.[id])])}`;
      rows[line.line - 1] = inPlaceOf(rows[line.line - 1] ?? "", title);
    } else if (scenes.some((scene) => scene.id === id))
      return fail([
        {
          path: `camera.${id}`,
          message:
            "this scene has no title line to say its camera on: add `# Title` above its steps",
        },
      ]);
  }
  return ok(rows.join("\n"));
};
