import { MAX_ID_LENGTH } from "../schema/common.ts";
import { type Camera, FITTED_CAMERA } from "../schema/config.ts";
import { MERMAID_KEYWORDS } from "../schema/graph.ts";

/** A line of `explain` text, trimmed, with where it starts. */
export type Line = {
  readonly line: number;
  readonly column: number;
  readonly text: string;
};

/** The type of a `<script>` that holds a block in a page (decision 133). */
export const EXPLAIN_MEDIA_TYPE = "text/vnd.explain-it";

/** Where a problem is, said the way an editor shows it. */
export const at = (line: number, column: number): string => `line ${line}, column ${column}`;

/** The lines that say something: not blank, not a `//` comment, and not the code fence around them. */
export const meaningfulLines = (text: string): Line[] =>
  text.split(/\r?\n/).flatMap((raw, i) => {
    const text = raw.trim();
    if (text === "" || text.startsWith("//") || /^(```|~~~)/.test(text)) return [];
    return [{ line: i + 1, column: raw.length - raw.trimStart().length + 1, text }];
  });

/**
 * The lines at the top of a block that say its look and sound (decision
 * 099), in the order the writer puts them.
 */
export const HEADER_KEYS = [
  "palette",
  "colours",
  "dark colours",
  "font",
  "view",
  "camera",
  "format",
  "pace",
  "voice",
  "voice model",
  "captions",
  "music",
  "logo",
  "mark",
  "page link",
  "start card",
  "start text",
  "start time",
  "end card",
  "end link",
  "end where",
  "end credit",
] as const;
export type HeaderKey = (typeof HEADER_KEYS)[number];

/** A number as the writer puts it, which may be as small as `5e-7`. */
export const NUMBER = "[-+]?\\d+(?:\\.\\d+)?(?:e[-+]?\\d+)?";
const ONLY_A_NUMBER = new RegExp(`^${NUMBER}$`, "i");
export const isNumber = (value: string): boolean => ONLY_A_NUMBER.test(value);
/** Whether a value is two numbers, as a scene's `move` (right, then down) and a node's `at` (across, then down) are. */
export const isTwoNumbers = (value: string): boolean => {
  const parts = value.split(/\s+/);
  return parts.length === 2 && parts.every(isNumber);
};

/** A node's place on the floor's grid from its `at 6 2`. */
export const pointOf = (at: string): { readonly x: number; readonly y: number } => {
  const [x, y] = at.split(/\s+/);
  return { x: Number(x), y: Number(y) };
};

/** A scene's camera from its `[zoom 1.2, move 0.1 0]`, or nothing when it has neither. */
export const cameraOf = (
  zoom: string | undefined,
  move: string | undefined,
): Camera | undefined => {
  if (zoom === undefined && move === undefined) return undefined;
  const [x, y] = move?.split(/\s+/) ?? [];
  return {
    zoom: Number(zoom ?? FITTED_CAMERA.zoom),
    x: Number(x ?? FITTED_CAMERA.x),
    y: Number(y ?? FITTED_CAMERA.y),
  };
};

/** One `key value` from a line's trailing `[…]`, with its column. */
export type Option = { readonly key: string; readonly value: string; readonly column: number };

/**
 * A line's trailing `[key value, key value]`, and the text before it. The
 * options are the parts of a thing that its words do not say: its id, icon,
 * zone or colour.
 */
export const splitOptions = (
  line: Line,
): { readonly body: string; readonly options: readonly Option[] } => {
  const match = /\s*\[([^[\]]*)\]$/.exec(line.text);
  if (!match) return { body: line.text, options: [] };
  const inside = match[1] ?? "";
  const start = line.column + match.index + match[0].indexOf("[") + 1;
  let offset = 0;
  const options = inside.split(",").flatMap((part) => {
    const column = start + offset + (part.length - part.trimStart().length);
    offset += part.length + 1;
    const trimmed = part.trim();
    if (trimmed === "") return [];
    const space = trimmed.search(/\s/);
    return [
      space < 0
        ? { key: trimmed.toLowerCase(), value: "", column }
        : {
            key: trimmed.slice(0, space).toLowerCase(),
            value: trimmed.slice(space).trim(),
            column,
          },
    ];
  });
  return { body: line.text.slice(0, match.index), options };
};

/** A list of names: `A, B, C`. */
export const names = (text: string): string[] =>
  text
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "");

/**
 * The id a name takes when the text gives none: its words in lower case,
 * joined by `_`, numbered after the first (`run`, `run_2`) so it is unique
 * among `taken`. A Mermaid keyword, or a name that does not start with a
 * letter, gets a prefix so the schema takes it.
 */
export const defaultId = (name: string, taken: ReadonlySet<string>): string => {
  let base = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!/^[a-z]/.test(base)) base = `n_${base}`.replace(/_+$/, "");
  if ((MERMAID_KEYWORDS as readonly string[]).includes(base)) base = `${base}_1`;
  // Room for a `_99` suffix inside the id limit.
  base = base.slice(0, MAX_ID_LENGTH - 3).replace(/_+$/, "");
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
  return id;
};

/**
 * The edges an arrow from `from` to `to` can mean: those between them, and
 * of those, the ones with its label when it gives one. The reader and the
 * writer both use it, so what one writes the other finds.
 */
export const edgesBetween = <
  N,
  E extends { readonly from: N; readonly to: N; readonly label?: string | undefined },
>(
  edges: readonly E[],
  from: N,
  to: N,
  label: string | undefined,
): E[] =>
  edges.filter((e) => e.from === from && e.to === to && (label === undefined || e.label === label));

type Nameable = { readonly id: string; readonly label: string };

/** What a name finds: one thing, several (a label they share), or nothing. */
export type Found<T> = { readonly thing: T } | { readonly ambiguous: readonly T[] } | undefined;

/**
 * The thing a name in the text means: the one with that id, else the one
 * with that label in any case. An id wins, so the writer can always name a
 * thing whose label another shares.
 */
export const findNamed = <T extends Nameable>(things: readonly T[], name: string): Found<T> => {
  const byId = things.find((t) => t.id === name);
  if (byId) return { thing: byId };
  const lower = name.toLowerCase();
  const labelled = things.filter((t) => t.label.toLowerCase() === lower);
  if (labelled.length === 1 && labelled[0]) return { thing: labelled[0] };
  return labelled.length > 1 ? { ambiguous: labelled } : undefined;
};

/** The error for a name several things answer to. */
export const ambiguousName = (name: string, things: readonly Nameable[]): string =>
  `"${name}" could be ${things.map((t) => t.id).join(" or ")}: name it by its id`;
