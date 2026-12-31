import { snap } from "../layout/layout.ts";
import { type Config, FITTED_CAMERA, parseConfig } from "../schema/config.ts";
import type { Validated } from "../schema/errors.ts";
import type { Graph } from "../schema/graph.ts";
import type { FloorPoint } from "../schema/layout.ts";
import { merged } from "../schema/merge-patch.ts";
import type { Notes } from "../schema/notes.ts";
import { fail, ok } from "../schema/result.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { changeLook } from "./edit.ts";
import { withHowToPlay } from "./how-to-play.ts";
import { parseExplain } from "./parse.ts";
import { readStatements } from "./statements.ts";
import { meaningfulLines } from "./syntax.ts";
import { wholeLook, writeExplain } from "./write.ts";

/**
 * What a project's `explain` file says (15.3): its graph, its story when it
 * has one, what its parts are, the boxes placed by hand and its whole look.
 * The rest of a project (the gate, the brief, the chat, the notes on parts
 * in a step) lives in its own files beside it.
 */
export type InFile = {
  readonly graph: Graph;
  readonly storyboard?: Storyboard;
  readonly notes?: Notes;
  readonly placed?: Readonly<Record<string, FloorPoint>>;
  readonly config: Config;
};

/**
 * A project's file as what it says. Its look is its header over explAIn-it's
 * own defaults, not over a default look, which can change after: a line
 * taken out means the default.
 */
export const readFileText = (text: string): Validated<InFile> => {
  const read = parseExplain(text);
  if (!read.ok) return read;
  const { look, ...rest } = read.value;
  const config = parseConfig(merged({}, look ?? {}));
  return config.ok ? ok({ ...rest, config: config.value }) : fail(config.errors);
};

/**
 * The text a project's file should have, from the text it has now: the same
 * text when it already says the project; only the look lines that changed
 * when the rest is the same (comments and spacing kept); else the graph and
 * the story written again under the header as typed. A new file, or one that
 * does not read, is written whole, with every look line, so it says the
 * whole project over anyone's default look, under the comment that says how to
 * play it.
 */
export const fileText = (previous: string | undefined, project: InFile): string => {
  const written = writeExplain({
    graph: project.graph,
    ...(project.storyboard ? { storyboard: project.storyboard } : {}),
    ...(project.notes ? { notes: project.notes } : {}),
    ...(project.placed ? { placed: project.placed } : {}),
    look: wholeLook(project.config),
  });
  const fresh = withHowToPlay(written);
  if (previous === undefined) return fresh;
  const before = readFileText(previous);
  if (!before.ok) return fresh;
  let text = previous;
  if (!same(lookOf(before.value), lookOf(project))) {
    const changed = changeLook(previous, before.value.config, project.config);
    if (!changed.ok) return fresh;
    text = changed.value;
  }
  if (same(bodyOf(before.value), bodyOf(project))) return text;
  return `${headerOf(text, project.graph.title).join("\n")}\n\n${graphOn(fresh).join("\n")}`;
};

/** A part of what a file says; `colours` when the graph's colours alone changed (decision 043). */
export type FilePart = "graph" | "colours" | "placed" | "storyboard" | "notes" | "look";

/** The parts two projects say differently in a file. */
export const changedParts = (a: InFile, b: InFile): ReadonlySet<FilePart> => {
  const was = bodyOf(a);
  const now = bodyOf(b);
  const parts = new Set<FilePart>();
  if (!same(was.graph, now.graph))
    parts.add(same(uncoloured(was.graph), uncoloured(now.graph)) ? "colours" : "graph");
  if (!same(was.placed, now.placed)) parts.add("placed");
  if (!same(was.storyboard, now.storyboard)) parts.add("storyboard");
  if (!same(was.notes, now.notes)) parts.add("notes");
  if (!same(lookOf(a), lookOf(b))) parts.add("look");
  return parts;
};

const uncoloured = (graph: Omit<Graph, "$schema">) => ({
  ...graph,
  nodes: graph.nodes.map(({ category: _, ...n }) => n),
  edges: graph.edges.map(({ category: _, ...e }) => e),
  zones: graph.zones.map(({ category: _, ...z }) => z),
});

/**
 * What a project says in a file, to compare two: the same data for two that
 * would write the same file, whatever their keys' order, `$schema`, the
 * notes on parts in a step, or the look's defaults said or left out.
 */
export const whatItSays = (project: InFile): string =>
  canonical({ ...bodyOf(project), look: lookOf(project) });

/** The whole look, with a camera only for a scene the story has that is not the fitted one: what a file can say of it. */
const lookOf = ({ config, storyboard }: InFile) => {
  const scenes = new Set(storyboard?.scenes.map((s) => s.id));
  const camera = Object.entries(config.camera ?? {}).filter(
    ([id, set]) => scenes.has(id) && !same(set, FITTED_CAMERA),
  );
  return { ...wholeLook(config), camera: Object.fromEntries(camera) };
};

/** Whether two values are the same data, whatever their keys' order. */
const same = (a: unknown, b: unknown): boolean => canonical(a) === canonical(b);
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x.localeCompare(y)))
      : v,
  );

/** What a file says besides its look, as the reader gives it back: no `$schema`, and of the notes only what has a line. */
const bodyOf = ({ graph, storyboard, notes, placed }: InFile) => {
  const { $schema: _g, ...g } = graph;
  const s = storyboard && (({ $schema: _, ...rest }) => rest)(storyboard);
  const said = {
    nodes: notes?.nodes ?? {},
    edges: notes?.edges ?? {},
    links: { nodes: notes?.links?.nodes ?? {}, edges: notes?.links?.edges ?? {} },
    code: notes?.code ?? {},
    status: notes?.status ?? {},
  };
  // A place is said as the layout snaps it, so `at 6.3 2` and the layout's 6.5 are the same.
  const snapped = Object.fromEntries(
    Object.entries(placed ?? {}).map(([id, p]) => [id, { x: snap(p.x), y: snap(p.y) }]),
  );
  return { graph: g, storyboard: s ?? null, notes: said, placed: snapped };
};

/** The row (from 1) of a text's first line that is neither its title nor a look line, if it has one. */
const bodyStart = (text: string): number | undefined =>
  readStatements(meaningfulLines(text)).statements.find(
    (s) => s.type !== "title" && s.type !== "look",
  )?.at.line;

/** The text above its graph, as typed, with its title line saying `title`. */
const headerOf = (text: string, title: string): string[] => {
  const rows = text.split("\n");
  const start = bodyStart(text);
  const header = start === undefined ? rows : rows.slice(0, start - 1);
  while (header.length > 0 && header.at(-1)?.trim() === "") header.pop();
  const titled = readStatements(meaningfulLines(header.join("\n"))).statements.find(
    (s) => s.type === "title",
  );
  if (titled) header[titled.at.line - 1] = `title: ${title}`;
  // Under the comments at the top, where the one on playing it is.
  else header.splice(leadingComments(header), 0, `title: ${title}`);
  return header;
};

/** How many rows at the top are comments. */
const leadingComments = (rows: readonly string[]): number => {
  const first = rows.findIndex((row) => !row.trim().startsWith("//"));
  return first < 0 ? rows.length : first;
};

/** A written text from its graph on. */
const graphOn = (text: string): string[] => {
  const start = bodyStart(text);
  return start === undefined ? [""] : text.split("\n").slice(start - 1);
};
