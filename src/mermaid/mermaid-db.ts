import { z } from "zod";
import type { Arrow, Diagram } from "./diagram.ts";
import { fillOf } from "./fill.ts";

/**
 * What Mermaid's flowchart database holds, as `src/server/mermaid-worker.ts`
 * reads it. This is Mermaid's internal API, not a public one (SPEC, Mermaid),
 * so it is read in this one place, checked by this schema as it comes from
 * the worker, and by the round-trip tests: a change to it fails loudly.
 */
export const MermaidDbSchema = z.object({
  type: z.string(),
  title: z.string().optional(),
  vertices: z.array(
    // A node named without brackets has no type.
    z.object({
      id: z.string(),
      text: z.string(),
      type: z.string().nullable(),
      /** Its own styles (`fill:#f00`), and the names of its classes. */
      styles: z.array(z.string()),
      classes: z.array(z.string()),
    }),
  ),
  edges: z.array(
    z.object({
      id: z.string(),
      start: z.string(),
      end: z.string(),
      text: z.string(),
      type: z.string(),
      stroke: z.string(),
      isUserDefinedId: z.boolean(),
    }),
  ),
  subgraphs: z.array(z.object({ id: z.string(), title: z.string(), nodes: z.array(z.string()) })),
  /** What `classDef` lines say, by class. */
  classes: z.array(z.object({ id: z.string(), styles: z.array(z.string()) })),
});
export type MermaidDb = z.output<typeof MermaidDbSchema>;

/** Mermaid's flowchart database, as far as this reads it; `MermaidDbSchema` checks what comes of it. */
type FlowDb = {
  getDiagramTitle?: () => unknown;
  getVertices: () => ReadonlyMap<string, Readonly<Record<string, unknown>>>;
  getEdges: () => readonly Readonly<Record<string, unknown>>[];
  getSubGraphs: () => readonly Readonly<Record<string, unknown>>[];
  getClasses: () => ReadonlyMap<string, Readonly<Record<string, unknown>>>;
};

/**
 * What Mermaid read, as plain data to check with `MermaidDbSchema`: passed on
 * as Mermaid gives it, so no default hides a change. Whoever runs Mermaid
 * calls this: the server's worker, and the hosted app in its page.
 */
export const readMermaidDb = (diagram: {
  readonly type: string;
  readonly db: unknown;
}): unknown => {
  const { type } = diagram;
  if (!type.startsWith("flowchart"))
    return { type, vertices: [], edges: [], subgraphs: [], classes: [] };
  const db = diagram.db as FlowDb;
  const title = db.getDiagramTitle?.();
  return {
    type,
    ...(title ? { title } : {}),
    vertices: [...db.getVertices().values()].map((v) => ({
      id: v.id,
      text: v.text,
      type: v.type ?? null,
      styles: v.styles,
      classes: v.classes,
    })),
    edges: db.getEdges().map((e) => ({
      id: e.id,
      start: e.start,
      end: e.end,
      text: e.text,
      type: e.type,
      stroke: e.stroke,
      isUserDefinedId: e.isUserDefinedId === true,
    })),
    subgraphs: db.getSubGraphs().map((s) => ({ id: s.id, title: s.title, nodes: s.nodes })),
    classes: [...db.getClasses().values()].map((c) => ({ id: c.id, styles: c.styles })),
  };
};

/** Mermaid keeps entity codes as placeholders while it parses: ﬂ°°35¶ß for #35; and ﬂ°quot¶ß for #quot;. */
const NAMED: Readonly<Record<string, string>> = {
  quot: '"',
  lt: "<",
  gt: ">",
  amp: "&",
  apos: "'",
  nbsp: " ",
};

/** An HTML entity that stands for one of those. */
const ENTITY = new RegExp(`&(${Object.keys(NAMED).join("|")});`, "g");

/**
 * Text as it reads: `<br>` as a line break, other tags left out (Mermaid
 * itself drops those it does not know), and an arrow as one character, since
 * `->` in a name is an arrow in an `explain` block. Entity codes come back to
 * their characters last: they are how the generator writes a label that has
 * these on purpose.
 */
export const readable = (text: string): string =>
  text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[a-z][^<>]*>/gi, "")
    .replace(ENTITY, (whole, name: string) => NAMED[name] ?? whole)
    .replace(/<-+>/g, "↔")
    .replace(/-+>/g, "→")
    .replace(/ﬂ°°(\d+)¶ß/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/ﬂ°(\w+)¶ß/g, (whole, name: string) => NAMED[name] ?? whole);

/** How a Mermaid link is drawn, from its type and stroke. */
const arrowOf = (type: string, stroke: string): Arrow => {
  if (stroke === "dotted" || stroke === "thick" || stroke === "invisible") return stroke;
  if (type.startsWith("double_")) return "both";
  if (type === "arrow_open") return "open";
  if (type === "arrow_cross") return "cross";
  if (type === "arrow_circle") return "circle";
  return "plain";
};

/** Mermaid's flowchart database as a plain diagram (see `parse.ts`). */
export const fromMermaidDb = (db: MermaidDb): Diagram => {
  const classStyles = new Map(db.classes.map((c) => [c.id, c.styles]));
  return {
    type: db.type === "flowchart-v2" || db.type === "flowchart" ? "flowchart" : db.type,
    ...(db.title ? { title: readable(db.title) } : {}),
    nodes: db.vertices.map((v) => {
      const fill = fillOf([
        ...v.classes.flatMap((name) => classStyles.get(name) ?? []),
        ...v.styles,
      ]);
      return { id: v.id, label: readable(v.text), shape: v.type, ...(fill ? { fill } : {}) };
    }),
    edges: db.edges.map((e) => ({
      ...(e.isUserDefinedId ? { id: e.id } : {}),
      from: e.start,
      to: e.end,
      ...(e.text ? { label: readable(e.text) } : {}),
      arrow: arrowOf(e.type, e.stroke),
    })),
    subgraphs: db.subgraphs.map((s) => ({
      id: s.id,
      title: readable(s.title),
      members: [...s.nodes],
    })),
  };
};
