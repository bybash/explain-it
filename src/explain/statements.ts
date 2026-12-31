import type { ValidationError } from "../schema/errors.ts";
import { NODE_KINDS } from "../schema/graph.ts";
import { BADGE_TONES, type BadgeTone } from "../schema/storyboard.ts";
import {
  at,
  HEADER_KEYS,
  type HeaderKey,
  isNumber,
  isTwoNumbers,
  type Line,
  names,
  type Option,
  splitOptions,
} from "./syntax.ts";

/** What one line of `explain` text says. */
export type Statement = { readonly at: Line } & (
  | { readonly type: "title"; readonly text: string }
  /** A line of the header, which says a part of the look or sound (decision 099). */
  | { readonly type: "look"; readonly key: HeaderKey; readonly value: string }
  | {
      readonly type: "declare";
      readonly name: string;
      readonly what: Declarable;
      readonly options: readonly Option[];
    }
  | {
      readonly type: "arrow";
      readonly from: string;
      readonly to: string;
      readonly label?: string;
      readonly flowLabel?: string;
      readonly options: readonly Option[];
      /** In a step, an arrow also sends a flow along its edge. */
      readonly inStep: boolean;
    }
  | { readonly type: "scene"; readonly title: string; readonly options: readonly Option[] }
  | { readonly type: "sceneNodes"; readonly names: readonly string[] }
  | { readonly type: "beat"; readonly caption: string; readonly options: readonly Option[] }
  | { readonly type: "say"; readonly text: string }
  | { readonly type: "notes"; readonly text: string }
  /** What the part declared, or the arrow drawn, on the lines just above is (decision 095). */
  | { readonly type: "about"; readonly text: string }
  /** Where to read more about that part. */
  | { readonly type: "link"; readonly url: string }
  /** A function the node above is in the code, and its class (decision 122). */
  | { readonly type: "code"; readonly class?: string; readonly signature: string }
  /** Whether the node above is new, changed, removed or only proposed. */
  | { readonly type: "status"; readonly status: string }
  | { readonly type: "show"; readonly names: readonly string[]; readonly together: boolean }
  | { readonly type: "highlight"; readonly name: string; readonly together: boolean }
  | {
      readonly type: "callout";
      readonly name: string;
      readonly title?: string;
      readonly text: string;
      readonly together: boolean;
    }
  | {
      readonly type: "badge";
      readonly name: string;
      readonly text: string;
      readonly tone: BadgeTone;
      readonly options: readonly Option[];
    }
  | { readonly type: "dim"; readonly names: readonly string[]; readonly together: boolean }
);

/** A badge's tone when its line gives none. */
export const DEFAULT_TONE: BadgeTone = "info";

/** The words a declaration can end with: a node's kind, or `zone`. */
export const DECLARABLE = [...NODE_KINDS, "zone"] as const;
export type Declarable = (typeof DECLARABLE)[number];

/** The options each kind of line takes, in the order the writer puts them. */
export const OPTIONS = {
  node: ["id", "icon", "in", "colour", "at"],
  zone: ["id", "colour"],
  arrow: ["id", "colour"],
  /** An arrow in a step, which can start with the line above it, as any action can (decisions 121 and 127). */
  flow: ["id", "colour", "together"],
  scene: ["id", "zoom", "move"],
  beat: ["id"],
  badge: ["tone", "together"],
} as const;

const QUOTES = /^["“](.*)["”]$/;
const HEADER = new RegExp(
  `^(${HEADER_KEYS.join("|").replaceAll("colours", "colou?rs")})\\s*:\\s*(.*)$`,
  "i",
);
const ARROW = /^(.+?)\s*->\s*(.+?)(?:\s*:\s*(.*))?$/;
/** What a step's line can start with to say what it does. */
export const EXPLAIN_ACTIONS = ["show", "highlight", "callout", "badge", "dim all but"] as const;
/** A step's line that starts with what it does; a node's name at the start of a line cannot. */
export const ACTION = new RegExp(`^(${EXPLAIN_ACTIONS.join("|")})\\s+(.*)$`, "i");

/** The mark at the end of a line with no other options, whose names or words may end in brackets of their own. */
const TOGETHER = /^(.*\S)\s*\[\s*together\s*\]$/i;
/** What such a line says, and whether it starts with the line above it. */
const marked = (rest: string): { readonly said: string; readonly together: boolean } => {
  const said = TOGETHER.exec(rest)?.[1];
  return { said: said ?? rest, together: said !== undefined };
};
const DECLARATION = /^(.+):\s*([a-z]+)$/i;

/**
 * Reads each line into a statement. A line's meaning can depend on where it
 * is: an arrow inside a step sends a flow along its edge; outside one, it
 * only adds the edge.
 */
export const readStatements = (
  lines: readonly Line[],
): { readonly statements: readonly Statement[]; readonly errors: readonly ValidationError[] } => {
  const statements: Statement[] = [];
  const errors: ValidationError[] = [];
  let inStory = false;
  let inBeat = false;
  // Indented under a part, the lines in DESCRIBING describe it, even when what they say ends like a kind.
  let underPart = false;
  for (const line of lines) {
    const read = readLine(line, { inStory, inBeat, underPart });
    if ("error" in read) {
      errors.push({ path: at(line.line, read.column ?? line.column), message: read.error });
      continue;
    }
    if (read.type === "scene") inBeat = false;
    if (read.type === "beat") inBeat = true;
    if (read.type === "scene" || read.type === "beat") inStory = true;
    underPart =
      read.type === "declare" ||
      (read.type === "arrow" && !read.inStep) ||
      (isDescribing(read) && underPart);
    errors.push(...optionErrors(read));
    statements.push(read);
  }
  return { statements, errors };
};

/** The lines that describe the part above them. */
const DESCRIBING = ["about", "link", "code", "status"] as const;
export type Describing = Extract<Statement, { readonly type: (typeof DESCRIBING)[number] }>;
export const isDescribing = (statement: Statement): statement is Describing =>
  (DESCRIBING as readonly string[]).includes(statement.type);

type Read = Statement | { readonly error: string; readonly column?: number };

/** Where a line is, which its meaning can depend on. */
type Place = {
  /** After the first scene's title or the first step. */
  readonly inStory: boolean;
  readonly inBeat: boolean;
  readonly underPart: boolean;
};

const readLine = (line: Line, { inStory, inBeat, underPart }: Place): Read => {
  const text = line.text;
  const rest = (prefix: number) => text.slice(prefix).trim();
  if (text.startsWith("#")) {
    const { body, options } = splitOptions({
      ...line,
      column: line.column + text.length - rest(1).length,
      text: rest(1),
    });
    return { at: line, type: "scene", title: body.trim(), options };
  }
  if (text.startsWith("- ") || text === "-") {
    const { body, options } = splitOptions({ ...line, column: line.column + 2, text: rest(1) });
    return { at: line, type: "beat", caption: body.trim(), options };
  }
  const keyed = /^(title|nodes|notes|about|link)\s*:\s*(.*)$/i.exec(text);
  // Indented under a part, so `About: document` on a line of its own still declares a node.
  const describes = underPart && line.column > 1 && /^(about|link)$/i.test(keyed?.[1] ?? "");
  if (keyed && (inBeat || describes || !isDeclaration(splitOptions(line).body))) {
    const key = keyed[1]?.toLowerCase();
    const value = keyed[2] ?? "";
    if (key === "title" && inBeat)
      return { error: "the title belongs before the first scene, not in a step" };
    if (key === "title") return { at: line, type: "title", text: value };
    if (key === "nodes") return { at: line, type: "sceneNodes", names: names(value) };
    if ((key === "about" || key === "link") && inBeat)
      return {
        error: `${key}: describes a part: put it under the part's declaration or arrow, before the steps`,
      };
    if (key === "about") return { at: line, type: "about", text: value.trim() };
    if (key === "link") return { at: line, type: "link", url: value.trim() };
    if (!inBeat) return { error: "notes belong to a step: put them under a `- ` line" };
    return { at: line, type: "notes", text: value };
  }
  const inCode = readInCode(line, { inBeat, underPart });
  if (inCode) return inCode;
  const header = HEADER.exec(text);
  if (header && !isDeclaration(splitOptions(line).body)) {
    const key = HEADER_KEYS.find(
      (k) => k === header[1]?.toLowerCase().replace("colors", "colours"),
    ) as HeaderKey;
    if (inStory) return { error: `${key}: belongs at the top, before the first scene` };
    return { at: line, type: "look", key, value: header[2] ?? "" };
  }
  const quoted = QUOTES.exec(text);
  if (quoted) {
    if (!inBeat) return { error: "a spoken line belongs to a step: put it under a `- ` line" };
    return { at: line, type: "say", text: (quoted[1] ?? "").trim() };
  }
  if (inBeat) {
    const action = readAction(line);
    if (action) return action;
  }
  const { body, options } = splitOptions(line);
  const arrow = ARROW.exec(body);
  if (arrow) {
    const [label, flowLabel, ...more] = (arrow[3] ?? "").split("|").map((part) => part.trim());
    if (more.length > 0)
      return { error: "an arrow takes one `|`: `A -> B: edge label | flow label`" };
    if (flowLabel !== undefined && !inBeat)
      return {
        error: "a flow's label (after `|`) belongs to a step: put the arrow under a `- ` line",
      };
    return {
      at: line,
      type: "arrow",
      from: (arrow[1] ?? "").trim(),
      to: (arrow[2] ?? "").trim(),
      ...(label ? { label } : {}),
      ...(flowLabel ? { flowLabel } : {}),
      options,
      inStep: inBeat,
    };
  }
  const declaration = DECLARATION.exec(body);
  if (declaration) {
    const what = DECLARABLE.find((d) => d === declaration[2]?.toLowerCase());
    if (what === undefined)
      return {
        error: `"${declaration[2]}" is not a kind: use one of ${DECLARABLE.join(", ")}`,
        column: line.column + body.lastIndexOf(declaration[2] ?? ""),
      };
    return { at: line, type: "declare", name: (declaration[1] ?? "").trim(), what, options };
  }
  return {
    error: inBeat
      ? "not a step line: use a spoken line in quotes, an arrow (A -> B), show, highlight, callout, badge, dim all but, or notes:"
      : "not a line the format knows: use title:, a look line (such as palette:), a declaration (Name: kind), an arrow (A -> B), a scene (# Title) or a step (- Caption)",
  };
};

/**
 * `code: fill(gaps)`, `code GapFiller: fill(gaps)` or `status: new`, in
 * lower case, so `Code: document` and `Status -> App` are the parts they
 * always were. The first colon with a space after it ends a class's name,
 * as `std::vector` has colons of its own.
 */
const readInCode = (
  line: Line,
  { inBeat, underPart }: Pick<Place, "inBeat" | "underPart">,
): Read | undefined => {
  const match = /^(?:(status)|code(?:\s+(\S+)(?=:\s))?)\s*:\s*(.*)$/.exec(line.text);
  if (!match) return undefined;
  const [, status, name, value = ""] = match;
  const { body } = splitOptions(line);
  const describes = underPart && line.column > 1;
  if (!describes && (isDeclaration(body) || ARROW.test(body))) return undefined;
  const key = status ?? "code";
  if (inBeat)
    return {
      error: `${key}: describes a part: put it under the part's declaration or arrow, before the steps`,
    };
  if (status) return { at: line, type: "status", status: value.trim() };
  return { at: line, type: "code", ...(name ? { class: name } : {}), signature: value.trim() };
};

/** `Name: kind`, so `Notes: document` declares a node rather than writing notes. */
export const isDeclaration = (body: string): boolean => {
  const what = DECLARATION.exec(body)?.[2]?.toLowerCase();
  return what !== undefined && (DECLARABLE as readonly string[]).includes(what);
};

/** The lines that only a step holds: what happens on screen besides a flow. */
const readAction = (line: Line): Read | undefined => {
  const match = ACTION.exec(line.text);
  if (!match) return undefined;
  const word = (match[1] ?? "").toLowerCase();
  const rest = (match[2] ?? "").trim();
  const { said, together } = marked(rest);
  switch (word) {
    case "show":
      return { at: line, type: "show", names: names(said), together };
    case "dim all but":
      return { at: line, type: "dim", names: names(said), together };
    case "highlight":
      return { at: line, type: "highlight", name: said, together };
    case "callout": {
      const colon = said.indexOf(":");
      if (colon < 0) return { error: "a callout needs a colon: `callout Node: text`" };
      const [first, second, ...more] = said
        .slice(colon + 1)
        .split("|")
        .map((part) => part.trim());
      if (more.length > 0)
        return { error: "a callout takes one `|`: `callout Node: title | text`" };
      return {
        at: line,
        type: "callout",
        name: said.slice(0, colon).trim(),
        ...(second !== undefined ? { title: first ?? "", text: second } : { text: first ?? "" }),
        together,
      };
    }
    default: {
      const { body, options } = splitOptions({
        ...line,
        text: rest,
        column: line.column + line.text.length - rest.length,
      });
      const colon = body.indexOf(":");
      if (colon < 0) return { error: "a badge needs a colon: `badge Node: text`" };
      const tone = option(options, "tone");
      return {
        at: line,
        type: "badge",
        name: body.slice(0, colon).trim(),
        text: body.slice(colon + 1).trim(),
        tone: BADGE_TONES.find((t) => t === tone) ?? DEFAULT_TONE,
        options,
      };
    }
  }
};

const optionErrors = (statement: Statement): ValidationError[] => {
  if (!("options" in statement)) return [];
  const allowed: readonly string[] =
    statement.type === "declare"
      ? statement.what === "zone"
        ? OPTIONS.zone
        : OPTIONS.node
      : statement.type === "arrow" && statement.inStep
        ? OPTIONS.flow
        : OPTIONS[statement.type];
  return statement.options.flatMap((option) => {
    const key = option.key === "color" ? "colour" : option.key;
    const where = at(statement.at.line, option.column);
    if (key === "together" && (statement.type === "arrow" || statement.type === "badge")) {
      if (statement.type === "arrow" && !statement.inStep)
        return [
          { path: where, message: "together belongs to a step: put the arrow under a `- ` line" },
        ];
      return option.value === ""
        ? []
        : [{ path: where, message: "together takes no value: write [together]" }];
    }
    if (!allowed.includes(key))
      return [
        { path: where, message: `unknown option "${option.key}": use ${allowed.join(", ")}` },
      ];
    if (option.value === "") return [{ path: where, message: `"${option.key}" needs a value` }];
    if (key === "tone" && !(BADGE_TONES as readonly string[]).includes(option.value))
      return [{ path: where, message: `tone must be one of ${BADGE_TONES.join(", ")}` }];
    if (key === "zoom" && !isNumber(option.value))
      return [{ path: where, message: "zoom takes a number, such as zoom 1.2" }];
    if (key === "at" && !isTwoNumbers(option.value))
      return [
        {
          path: where,
          message: "at takes two numbers, across then down the floor's grid, such as at 6 2",
        },
      ];
    if (key === "move" && !isTwoNumbers(option.value))
      return [
        { path: where, message: "move takes two numbers, right then down, such as move 0.1 -0.05" },
      ];
    return [];
  });
};

/** An option's value, by key, empty for one that takes none; `colour` also answers to `color`. */
export const option = (options: readonly Option[], key: string): string | undefined =>
  options.find((o) => o.key === key || (key === "colour" && o.key === "color"))?.value;
