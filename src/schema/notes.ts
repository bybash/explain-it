import { z } from "zod";
import { IdSchema, SchemaKeySchema } from "./common.ts";
import { orThrow, parseWith, type Validated, type ValidationError } from "./errors.ts";
import type { Graph } from "./graph.ts";
import { fail, ok } from "./result.ts";
import type { Storyboard } from "./storyboard.ts";

/**
 * How long a note may be, so it reads in the interactive page's details at a
 * glance: `note` when an agent writes one (decision 118), and `read` in a
 * file, where notes were longer once (decision 088) and must still open.
 */
export const NOTE_LIMITS = { note: 140, read: 280 } as const;

/**
 * How much code a part's details hold (decision 122): this many functions,
 * and the length of a class's name and of a signature.
 */
export const CODE_LIMITS = { functions: 3, class: 80, signature: 300 } as const;

/** Whether what a node or an edge is exists yet: one without a status does, unchanged (decisions 122, 132). */
export const PART_STATUSES = ["new", "changed", "removed", "proposed"] as const;
export type PartStatus = (typeof PART_STATUSES)[number];

/** Each status as a reader sees it: on the node's name tag or the edge's label, and in its details. */
export const STATUS_NAMES: Readonly<Record<PartStatus, string>> = {
  new: "New",
  changed: "Changed",
  removed: "Removed",
  proposed: "Proposed",
};

const CodeSchema = z.strictObject({
  class: z
    .string()
    .trim()
    .min(1)
    .max(CODE_LIMITS.class)
    .regex(/^\S+$/, "a class is its name alone, with no spaces")
    .optional()
    .describe("The class it belongs to, by its name alone."),
  signature: z
    .string()
    .trim()
    .min(1)
    .max(CODE_LIMITS.signature)
    .regex(/^[^\r\n\u2028\u2029]+$/, "a signature is one line")
    .describe("Its name first, then what it takes and returns, on one line."),
});

/** A link to read more about a part: the page opens it in a new tab (decision 095). */
const LinkSchema = z.url({ protocol: /^https?$/ });

/** Notes by node and by edge id, each at most `max` characters. */
const partNotes = (max: number) => {
  const note = z.string().trim().min(1).max(max);
  return z.strictObject({
    nodes: z.record(IdSchema, note).optional().describe("A note per node, by its id."),
    edges: z.record(IdSchema, note).optional().describe("A note per edge, by its id."),
  });
};
const PartNotesSchema = partNotes(NOTE_LIMITS.read);
const NewPartNotesSchema = partNotes(NOTE_LIMITS.note);

/**
 * A project's notes on its parts (`notes.json`, decision 088): what each node
 * and edge is, and what it does in a beat, where its role changes from beat
 * to beat. The interactive page shows them in the details a click on a part
 * opens, beside what the project itself says of it.
 */
export const NotesSchema = z
  .strictObject({
    $schema: SchemaKeySchema,
    version: z.literal(1),
    nodes: PartNotesSchema.shape.nodes.describe("What each node is, by its id."),
    edges: PartNotesSchema.shape.edges.describe("What each edge carries, by its id."),
    beats: z
      .record(IdSchema, PartNotesSchema)
      .optional()
      .describe("By beat id: what a node or edge does in that beat, where it differs."),
    links: z
      .strictObject({
        nodes: z.record(IdSchema, LinkSchema).optional(),
        edges: z.record(IdSchema, LinkSchema).optional(),
      })
      .optional()
      .describe("By node and edge id: an http or https address to read more about it."),
    code: z
      .record(IdSchema, z.array(CodeSchema).min(1).max(CODE_LIMITS.functions))
      .optional()
      .describe("By node or edge id: the functions it is in the code."),
    status: z
      .record(IdSchema, z.enum(PART_STATUSES))
      .optional()
      .describe("By node or edge id: whether it is new, changed, removed or only proposed."),
  })
  .describe("Notes on the graph's parts, for the interactive page's details.");

/** Notes as an agent may write them now: shorter than a file's may be. */
export const NewNotesSchema = NotesSchema.extend({
  ...NewPartNotesSchema.shape,
  beats: z.record(IdSchema, NewPartNotesSchema).optional(),
});

export type Notes = z.output<typeof NotesSchema>;
/** One function a node or an edge is in the code. */
export type PartCode = z.output<typeof CodeSchema>;
/** Notes by node and by edge id: the whole project's, or one beat's. */
export type PartNotes = z.output<typeof PartNotesSchema>;

/**
 * Reads notes.json, checking every id it names against the graph and the
 * script: a note on a part or a beat that is not there is an error, named by
 * its place, or, when reading a project whose graph or script changed since
 * the notes were written, left out, so a stale note never stops a render.
 */
export const parseNotes = (
  data: unknown,
  graph: Pick<Graph, "nodes" | "edges">,
  storyboard: Pick<Storyboard, "scenes">,
  {
    stale = "fail",
  }: {
    /** What to do with a note on a part or beat that is gone: refuse it, as a write does, or leave it out, as a read does. */
    readonly stale?: "fail" | "drop";
  } = {},
): Validated<Notes> => {
  const parsed = parseWith(NotesSchema, data);
  if (!parsed.ok) return parsed;
  const nodes = new Set(graph.nodes.map((n) => n.id));
  const edges = new Set(graph.edges.map((e) => e.id));
  // An id is one part's alone in a graph, so these two need not say which kind it is.
  const parts = new Set([...nodes, ...edges]);
  const beats = new Set(storyboard.scenes.flatMap((s) => s.beats.map((b) => b.id)));
  const errors: ValidationError[] = [];
  const known = (
    at: string,
    notes: { readonly nodes?: object | undefined; readonly edges?: object | undefined },
  ) => {
    for (const id of Object.keys(notes.nodes ?? {}))
      if (!nodes.has(id)) errors.push({ path: `${at}nodes.${id}`, message: "no such node" });
    for (const id of Object.keys(notes.edges ?? {}))
      if (!edges.has(id)) errors.push({ path: `${at}edges.${id}`, message: "no such edge" });
  };
  known("", parsed.value);
  if (parsed.value.links) known("links.", parsed.value.links);
  for (const field of ["code", "status"] as const)
    for (const id of Object.keys(parsed.value[field] ?? {}))
      if (!parts.has(id)) errors.push({ path: `${field}.${id}`, message: "no such node or edge" });
  for (const [id, notes] of Object.entries(parsed.value.beats ?? {})) {
    if (!beats.has(id)) errors.push({ path: `beats.${id}`, message: "no such beat" });
    else known(`beats.${id}.`, notes);
  }
  if (errors.length === 0) return ok(parsed.value);
  if (stale === "fail") return fail(errors);
  const keep = <T>(record: Readonly<Record<string, T>> | undefined, known: ReadonlySet<string>) =>
    record && Object.fromEntries(Object.entries(record).filter(([id]) => known.has(id)));
  const keepParts = <P extends PartNotes | NonNullable<Notes["links"]>>(notes: P): P => {
    const kept = { nodes: keep(notes.nodes, nodes), edges: keep(notes.edges, edges) };
    return Object.fromEntries(Object.entries(kept).filter(([, v]) => v !== undefined)) as P;
  };
  const { beats: beatNotes, links, code, status, ...rest } = parsed.value;
  const keptBeats = keep(beatNotes, beats);
  const keptCode = keep(code, parts);
  const keptStatus = keep(status, parts);
  return ok({
    ...rest,
    ...keepParts(rest),
    ...(links ? { links: keepParts(links) } : {}),
    ...(keptCode ? { code: keptCode } : {}),
    ...(keptStatus ? { status: keptStatus } : {}),
    ...(keptBeats
      ? {
          beats: Object.fromEntries(Object.entries(keptBeats).map(([id, n]) => [id, keepParts(n)])),
        }
      : {}),
  });
};

/** The notes of a project to be drawn, stale ones left out; none when it has none. Throws on notes that do not read. */
export const notesToDraw = (
  data: unknown,
  graph: Pick<Graph, "nodes" | "edges">,
  storyboard: Pick<Storyboard, "scenes">,
): Notes | undefined =>
  data === undefined
    ? undefined
    : orThrow(parseNotes(data, graph, storyboard, { stale: "drop" }), "notes.json");
