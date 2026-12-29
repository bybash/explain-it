import { colourDiagram } from "../imported/colours.ts";
import { kindOfName } from "../imported/kinds.ts";
import { MAX_ID_LENGTH } from "../schema/common.ts";
import type { ValidationError } from "../schema/errors.ts";
import {
  edgeIdBase,
  type Graph,
  type GraphEdge,
  type NodeKind,
  parseGraph,
} from "../schema/graph.ts";
import { fail, ok, type Result } from "../schema/result.ts";
import type { Arrow, Diagram } from "./diagram.ts";
import { fillOf } from "./fill.ts";
import { KIND_SHAPES } from "./generate.ts";
import { readable } from "./mermaid-db.ts";
import { tidyDiagram } from "./tidy.ts";

/** What a drawn edge loses as a plain arrow. */
const ARROW_NOTES: Readonly<Record<Exclude<Arrow, "plain">, string>> = {
  dotted: "a dotted line is drawn as a plain arrow",
  thick: "a thick line is drawn as a plain arrow",
  open: "a line without an arrowhead is drawn as an arrow",
  cross: "a cross end is drawn as an arrowhead",
  circle: "a circle end is drawn as an arrowhead",
  both: "an arrow both ways is drawn one way",
  invisible: "an invisible link is drawn as an arrow",
};

/** The kind each Mermaid shape reads back as: the generator's table, turned round. */
const KIND_OF_SHAPE: ReadonlyMap<string, NodeKind> = new Map(
  (Object.entries(KIND_SHAPES) as [NodeKind, (typeof KIND_SHAPES)[NodeKind]][]).map(
    ([kind, shape]) => [shape.mermaid, kind],
  ),
);

const SHAPE_NAMES: Readonly<Record<string, string>> = {
  round: "a round box",
  circle: "a circle",
  doublecircle: "a double circle",
  ellipse: "an ellipse",
  lean_right: "a parallelogram",
  lean_left: "a parallelogram",
  trapezoid: "a trapezoid",
  inv_trapezoid: "a trapezoid",
};

/** The kind a node takes when its shape has none and it is new. */
const DEFAULT_KIND: NodeKind = "service";

/** `a_to_b`, then `a_to_b_2` and on for more edges between the same nodes, cut to an id's limit. */
const numbered = (base: string, n: number) => {
  const suffix = n === 1 ? "" : `_${n}`;
  return `${base.slice(0, MAX_ID_LENGTH - suffix.length).replace(/_+$/, "")}${suffix}`;
};

/** Shapes that say nothing of what a node is, so its name may. */
const PLAIN_SHAPES: readonly (string | null)[] = ["square", "rect", "round", "rounded", null];

/** What a diagram reads as. */
export type ReadDiagram = {
  readonly graph: Graph;
  readonly notes: readonly string[];
  /** The nodes told apart by the fill the author gave them, by their ids as written. */
  readonly fillsKept: ReadonlySet<string>;
};

/**
 * A Mermaid flowchart as the graph (SPEC, Mermaid): each node's kind from
 * its shape, zones from subgraphs, and what Mermaid cannot say (icons,
 * categories, an edge's id) kept from `previous`, matched by id. Without a
 * `previous`, its colours come from its groups or its author, and a plain box
 * may be named for its kind (decision 129). What does
 * not fit is kept as near as it can be and named in `notes`; a diagram that
 * is not a flowchart, or a graph the schema refuses, is an error that names
 * the node, edge or subgraph.
 */
export const diagramToGraph = (
  source: Diagram,
  {
    previous,
    declaredAt,
  }: {
    readonly previous?: Graph | undefined;
    /** The line that says what kind of diagram it is, to name in an error. */
    readonly declaredAt?: number | undefined;
  } = {},
): Result<ReadDiagram, ValidationError> => {
  if (source.type !== "flowchart")
    return fail([
      {
        path: declaredAt === undefined ? "(diagram)" : `line ${declaredAt}`,
        message: `a ${source.type} diagram: only a flowchart (or graph) becomes the graph`,
      },
    ]);
  const { diagram, asWritten, standIns, notes: tidied } = tidyDiagram(source, previous);
  const notes = [...tidied];
  const before = new Map(previous?.nodes.map((n) => [n.id, n]));
  const subgraphIds = new Set(diagram.subgraphs.map((s) => s.id));
  const zoneOf = new Map<string, string>();
  for (const subgraph of diagram.subgraphs)
    for (const member of subgraph.members)
      if (!subgraphIds.has(member) && !zoneOf.has(member)) zoneOf.set(member, subgraph.id);

  const nodes = diagram.nodes.map((node) => {
    const old = before.get(node.id);
    // A node named without brackets keeps the kind it had; a new one is a service.
    const kept = old?.kind ?? DEFAULT_KIND;
    const named =
      previous === undefined && !standIns.has(node.id) && PLAIN_SHAPES.includes(node.shape)
        ? kindOfName(node.label)
        : undefined;
    const fromShape = named ?? (node.shape === null ? kept : KIND_OF_SHAPE.get(node.shape));
    if (fromShape === undefined && node.shape !== null) {
      const shape = SHAPE_NAMES[node.shape] ?? `a ${node.shape} shape`;
      notes.push(
        `node "${asWritten(node.id)}": ${shape} has no kind, so it ${old ? "stays" : "is"} a ${kept}`,
      );
    }
    const kind = fromShape ?? kept;
    const zone = zoneOf.get(node.id);
    return {
      id: node.id,
      label: node.label,
      kind,
      ...(old?.icon !== undefined ? { icon: old.icon } : {}),
      ...(zone !== undefined ? { zone } : {}),
      ...(old?.category !== undefined ? { category: old.category } : {}),
    };
  });

  // An edge without an id takes one from the previous graph between the same nodes, so its
  // category and the storyboard's references to it survive; otherwise it is named by its ends.
  const unclaimed = [...(previous?.edges ?? [])];
  const taken = new Set(diagram.edges.flatMap((e) => (e.id ? [e.id] : [])));
  const others = new Set([...diagram.nodes, ...diagram.subgraphs].map((thing) => thing.id));
  const oldEdges = new Map(previous?.edges.map((e) => [e.id, e]));
  const edges = diagram.edges.map((edge): GraphEdge => {
    if (edge.arrow !== "plain")
      notes.push(
        `edge ${asWritten(edge.from)} --> ${asWritten(edge.to)}: ${ARROW_NOTES[edge.arrow]}`,
      );
    let id = edge.id;
    if (id === undefined) {
      const match = unclaimed.find(
        (e) => e.from === edge.from && e.to === edge.to && !taken.has(e.id),
      );
      id = match?.id;
      if (id === undefined) {
        const base = edgeIdBase(edge.from, edge.to);
        let n = 1;
        while (taken.has(numbered(base, n)) || others.has(numbered(base, n))) n++;
        id = numbered(base, n);
      }
    }
    taken.add(id);
    const category = oldEdges.get(id)?.category;
    return {
      id,
      from: edge.from,
      to: edge.to,
      ...(edge.label ? { label: edge.label } : {}),
      ...(category !== undefined ? { category } : {}),
    };
  });

  const oldZones = new Map(previous?.zones.map((z) => [z.id, z]));
  for (const subgraph of diagram.subgraphs)
    for (const member of subgraph.members)
      if (subgraphIds.has(member))
        notes.push(
          `subgraph "${asWritten(subgraph.id)}": zones cannot nest, so "${asWritten(member)}" is a zone of its own`,
        );
  const zones = diagram.subgraphs.map((subgraph) => {
    const category = oldZones.get(subgraph.id)?.category;
    return {
      id: subgraph.id,
      label: subgraph.title,
      ...(category !== undefined ? { category } : {}),
    };
  });

  // The previous graph's order, which the generator does not keep (it writes zones first); new nodes after.
  const order = new Map(previous?.nodes.map((n, i) => [n.id, i]));
  const rank = (id: string) => order.get(id) ?? Number.MAX_SAFE_INTEGER;
  nodes.sort((a, b) => rank(a.id) - rank(b.id));

  const fills = new Map(diagram.nodes.flatMap((n) => (n.fill ? [[n.id, n.fill] as const] : [])));
  const { fillsKept, ...parts } = previous
    ? { nodes, zones, fillsKept: new Set<string>() }
    : colourDiagram({ nodes, zones }, fills);
  const graph = {
    version: 1 as const,
    title: diagram.title || previous?.title || "Untitled",
    ...parts,
    edges,
  };
  const parsed = parseGraph(graph);
  if (!parsed.ok)
    return fail(parsed.errors.map((e) => ({ ...e, path: inDiagram(graph, e.path, asWritten) })));
  return ok({ graph: parsed.value, notes, fillsKept: new Set([...fillsKept].map(asWritten)) });
};

/** A schema error's place, said the way the Mermaid names it: `node "app": label`. */
const inDiagram = (
  graph: Pick<Graph, "nodes" | "edges" | "zones">,
  path: string,
  asWritten: (id: string) => string,
): string => {
  const match = /^(nodes|edges|zones)\[(\d+)\]\.?(.*)$/.exec(path);
  if (!match) return path;
  const [, list, index, rest] = match;
  const i = Number(index);
  const where =
    list === "nodes"
      ? `node "${asWritten(graph.nodes[i]?.id ?? "")}"`
      : list === "edges"
        ? `edge ${asWritten(graph.edges[i]?.from ?? "")} --> ${asWritten(graph.edges[i]?.to ?? "")}`
        : `subgraph "${asWritten(graph.zones[i]?.id ?? "")}"`;
  return rest ? `${where}: ${rest}` : where;
};

/** The `title:` in a diagram's front matter (`---` lines before it), which names the graph. */
export const frontMatterTitle = (text: string): string | undefined => {
  const front = /^\s*---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1];
  const title = front && /^title:\s*(.+?)\s*$/m.exec(front)?.[1];
  if (!title) return undefined;
  const quoted = /^(["'])(.*)\1$/.exec(title);
  return readable(quoted?.[2] ?? title);
};

/** A `%%{ … }%%` directive on a line of its own, which Mermaid takes out before it counts lines. */
const DIRECTIVE = /^\s*%%\{.*\}%%\s*$/;

/**
 * The source lines Mermaid counts: without the front matter and directives
 * it takes out before parsing, each with its line number in the source.
 */
const countedLines = (text: string): { readonly line: number; readonly text: string }[] => {
  const lines = text.split(/\r?\n/);
  let start = 0;
  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((l, i) => i > 0 && l.trim() === "---");
    if (end > 0) start = end + 1;
  }
  return lines
    .map((l, i) => ({ line: i + 1, text: l }))
    .slice(start)
    .filter((l) => !DIRECTIVE.test(l.text));
};

/** The source line of the line Mermaid's parser calls `counted`. */
export const sourceLine = (text: string, counted: number): number =>
  countedLines(text)[counted - 1]?.line ?? counted;

/** The line that says what kind of diagram it is: the first that is not blank or a comment. */
export const declarationLine = (text: string): number | undefined =>
  countedLines(text).find((l) => l.text.trim() !== "" && !l.text.trim().startsWith("%%"))?.line;

const PALETTE = "colours come from the palette";

/** Statements the graph does not keep, matched at the start of a line. */
const IGNORED: readonly {
  readonly pattern: RegExp;
  readonly name: string;
  readonly why: string;
}[] = [
  { pattern: /^\s*style\s/, name: "style", why: PALETTE },
  { pattern: /^\s*classDef\s/, name: "classDef", why: PALETTE },
  { pattern: /^\s*class\s/, name: "class", why: PALETTE },
  { pattern: /^\s*click\s/, name: "click", why: "the video has no links" },
  { pattern: /^\s*linkStyle\s/, name: "linkStyle", why: PALETTE },
  { pattern: /:::[A-Za-z_]/, name: ":::class", why: PALETTE },
];

/** `style a,b fill:#f00`, `classDef hot fill:#f00` or `class a,b hot`: its names, then the rest. */
const STYLING = /^\s*(style|classDef|class)\s+(\S+)\s+(.*)$/;

/** Whether a line of styling gave a node the fill it was coloured by. */
const fillsNodes = (
  line: string,
  filled: ReadonlySet<string>,
  fillingClasses: ReadonlySet<string>,
): boolean => {
  const [, statement, names = "", rest = ""] = STYLING.exec(line) ?? [];
  const named = (known: ReadonlySet<string>) => names.split(",").some((name) => known.has(name));
  if (statement === "style") return named(filled) && fillOf([rest]) !== undefined;
  if (statement === "classDef") return named(fillingClasses);
  if (statement === "class") return named(filled) && fillingClasses.has(rest.replace(/;?\s*$/, ""));
  const applied = [...line.matchAll(/:::([\w-]+)/g)].map((match) => match[1] ?? "");
  return applied.length > 0 && applied.every((name) => fillingClasses.has(name));
};

/**
 * The lines of Mermaid text whose styling or links the graph leaves out, each
 * named. Those that filled the nodes in `fillsKept` are not left out.
 */
export const ignoredLines = (
  text: string,
  fillsKept: ReadonlySet<string> = new Set(),
): string[] => {
  // Quoted labels can hold anything, ::: included, so they are left out of the match.
  const lines = text.split(/\r?\n/).map((line) => line.replace(/"[^"]*"/g, '""'));
  // Mermaid's own `default` class fills every node, so it tells none apart.
  const fillingClasses = new Set(
    lines.flatMap((line) => {
      const [, statement, names = "", rest = ""] = STYLING.exec(line) ?? [];
      return statement === "classDef" && fillOf([rest]) !== undefined
        ? names.split(",").filter((name) => name !== "default")
        : [];
    }),
  );
  return lines.flatMap((line, i) => {
    const ignored = IGNORED.find((rule) => rule.pattern.test(line));
    if (!ignored || (fillsKept.size > 0 && fillsNodes(line, fillsKept, fillingClasses))) return [];
    return [`line ${i + 1}: ${ignored.name} is not kept; ${ignored.why}`];
  });
};
