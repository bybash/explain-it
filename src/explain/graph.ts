import type { ValidationError } from "../schema/errors.ts";
import { edgeIdBase, type Graph, type NodeKind } from "../schema/graph.ts";
import type { FloorPoint } from "../schema/layout.ts";
import type { Notes } from "../schema/notes.ts";
import { fail, ok } from "../schema/result.ts";
import type { Places } from "./places.ts";
import { option, type Statement } from "./statements.ts";
import {
  ambiguousName,
  at,
  defaultId,
  edgesBetween,
  type Found,
  findNamed,
  type Line,
  pointOf,
} from "./syntax.ts";

/** A node, zone or edge as the text builds it; ids are settled at the end. */
export type Thing = { id: string; readonly label: string; readonly at: Line };
export type NodeDraft = Thing & {
  kind: NodeKind;
  declared: boolean;
  icon?: string;
  zone?: { readonly name: string; readonly column: number };
  category?: string;
  placed?: FloorPoint;
};
type ZoneDraft = Thing & { category?: string };
export type EdgeDraft = Thing & {
  readonly from: NodeDraft;
  readonly to: NodeDraft;
  category?: string;
};

/** The graph a block's statements build, and what its story needs from them. */
export type Built = {
  readonly graph: Omit<Graph, "$schema">;
  readonly nodeNamed: (name: string) => Found<NodeDraft>;
  readonly flows: ReadonlyMap<Statement, EdgeDraft>;
  /** What `about:` and `link:` lines say of the parts, as notes.json holds it (decision 095). */
  readonly notes?: Described;
  /** Where nodes were placed by hand (`at x y`), by id: layout.json's overrides. */
  readonly placed?: Readonly<Record<string, FloorPoint>>;
};

/** Notes and links on nodes and edges, by id: notes.json without its version or its notes by beat. */
export type Described = Omit<Notes, "$schema" | "version" | "beats">;

/** One `about:` or `link:` line, and the part it describes. */
type Description = {
  readonly kind: "node" | "edge";
  readonly part: Thing;
  readonly field: "about" | "link";
  readonly value: string;
  readonly at: Line;
};

export const buildGraph = (statements: readonly Statement[], places: Places) => {
  const errors: ValidationError[] = [];
  const nodes: NodeDraft[] = [];
  const zones: ZoneDraft[] = [];
  const edges: EdgeDraft[] = [];
  const flows = new Map<Statement, EdgeDraft>();
  let title: { text: string; at: Line } | undefined;
  // The part the last declaration or arrow outside a step made, which `about:` and `link:` describe.
  let described:
    | { readonly kind: "node"; readonly part: NodeDraft }
    | { readonly kind: "edge"; readonly part: EdgeDraft }
    | undefined;
  const descriptions: Description[] = [];

  // Ids the text gives are reserved first, so a default never takes one.
  const taken = new Set(
    statements.flatMap((s) => {
      const id =
        "options" in s && s.type !== "scene" && s.type !== "beat"
          ? option(s.options, "id")
          : undefined;
      return id === undefined ? [] : [id];
    }),
  );
  const idFor = (name: string, given: string | undefined) => {
    const id = given ?? defaultId(name, taken);
    taken.add(id);
    return id;
  };
  /** The thing a name finds; a name several share is an error, and the first of them stands in. */
  const byName = <T extends Thing>(
    things: readonly T[],
    name: string,
    line: Line,
  ): T | undefined => {
    const found = findNamed(things, name);
    if (found === undefined) return undefined;
    if ("thing" in found) return found.thing;
    errors.push({
      path: at(line.line, line.column),
      message: ambiguousName(name, found.ambiguous),
    });
    return found.ambiguous[0];
  };
  const nodeFor = (name: string, line: Line): NodeDraft => {
    const found = byName(nodes, name, line);
    if (found) return found;
    const node: NodeDraft = {
      id: idFor(name, undefined),
      label: name,
      at: line,
      kind: "service",
      declared: false,
    };
    nodes.push(node);
    return node;
  };

  for (const s of statements) {
    if (s.type === "about" || s.type === "link") {
      const field = s.type;
      const value = s.type === "about" ? s.text : s.url;
      const twice = descriptions.some((d) => d.part === described?.part && d.field === field);
      if (!described)
        errors.push({
          path: at(s.at.line, s.at.column),
          message: `${field}: describes a part: put it under a node's declaration or an arrow`,
        });
      else if (twice)
        errors.push({
          path: at(s.at.line, s.at.column),
          message: `"${described.part.label}" has one ${field}: line`,
        });
      else descriptions.push({ ...described, field, value, at: s.at });
      continue;
    }
    described = undefined;
    if (s.type === "title") title = { text: s.text, at: s.at };
    if (s.type === "declare" && s.what === "zone") {
      const given = option(s.options, "id");
      const twice =
        given === undefined
          ? zones.some((z) => z.label.toLowerCase() === s.name.toLowerCase())
          : zones.some((z) => z.id === given);
      if (twice)
        errors.push({
          path: at(s.at.line, s.at.column),
          message: `zone "${s.name}" is declared twice: give each its own [id …]`,
        });
      const category = option(s.options, "colour");
      zones.push({
        id: idFor(s.name, option(s.options, "id")),
        label: s.name,
        at: s.at,
        ...(category ? { category } : {}),
      });
    } else if (s.type === "declare") {
      const given = option(s.options, "id");
      const sameLabel = (n: NodeDraft) => n.label.toLowerCase() === s.name.toLowerCase();
      const existing =
        given === undefined
          ? byName(nodes, s.name, s.at)
          : (nodes.find((n) => n.id === given) ?? nodes.find((n) => !n.declared && sameLabel(n)));
      if (existing?.declared) {
        errors.push({
          path: at(s.at.line, s.at.column),
          message: `"${s.name}" is declared twice: give each its own [id …]`,
        });
        continue;
      }
      const node: NodeDraft = existing ?? {
        id: idFor(s.name, given),
        label: s.name,
        at: s.at,
        kind: "service",
        declared: false,
      };
      if (!existing) nodes.push(node);
      if (given !== undefined) node.id = given;
      if (s.what !== "zone") node.kind = s.what;
      node.declared = true;
      const icon = option(s.options, "icon");
      const category = option(s.options, "colour");
      const zone = s.options.find((o) => o.key === "in");
      if (icon !== undefined) node.icon = icon;
      if (category !== undefined) node.category = category;
      if (zone) node.zone = { name: zone.value, column: zone.column };
      const place = option(s.options, "at");
      if (place !== undefined) node.placed = pointOf(place);
      if (s.what !== "zone") described = { kind: "node", part: node };
    } else if (s.type === "arrow") {
      const from = nodeFor(s.from, s.at);
      const to = nodeFor(s.to, s.at);
      const given = option(s.options, "id");
      const inBeat = s.inStep;
      let edge = inBeat ? matchEdge(edges, from, to, s.label, given) : undefined;
      if (typeof edge === "string") {
        errors.push({ path: at(s.at.line, s.at.column), message: edge });
        continue;
      }
      if (!edge) {
        const category = option(s.options, "colour");
        edge = {
          id: idFor(s.label ?? edgeIdBase(from.id, to.id), given),
          label: s.label ?? "",
          at: s.at,
          from,
          to,
          ...(category ? { category } : {}),
        };
        edges.push(edge);
      }
      if (inBeat) flows.set(s, edge);
      else described = { kind: "edge", part: edge };
    }
  }

  const zoneIds = new Map<NodeDraft, string>();
  for (const node of nodes) {
    if (!node.zone) continue;
    const zone = byName(zones, node.zone.name, { ...node.at, column: node.zone.column });
    if (zone) zoneIds.set(node, zone.id);
    else
      errors.push({
        path: at(node.at.line, node.zone.column),
        message: `no zone "${node.zone.name}": declare it with "${node.zone.name}: zone"`,
      });
  }
  if (errors.length > 0) return fail(errors);

  if (title) places.set("title", title.at);
  nodes.forEach((n, i) => {
    places.set(`nodes[${i}]`, n.at);
  });
  zones.forEach((z, i) => {
    places.set(`zones[${i}]`, z.at);
  });
  edges.forEach((e, i) => {
    places.set(`edges[${i}]`, e.at);
  });
  const firstScene = statements.find((s) => s.type === "scene");
  const graph = {
    version: 1 as const,
    title: title?.text ?? (firstScene?.type === "scene" ? firstScene.title : "Untitled"),
    nodes: nodes.map((n) => ({
      id: n.id,
      label: n.label,
      kind: n.kind,
      ...(n.icon !== undefined ? { icon: n.icon } : {}),
      ...(zoneIds.has(n) ? { zone: zoneIds.get(n) } : {}),
      ...(n.category !== undefined ? { category: n.category } : {}),
    })),
    edges: edges.map((e) => ({
      id: e.id,
      from: e.from.id,
      to: e.to.id,
      ...(e.label ? { label: e.label } : {}),
      ...(e.category !== undefined ? { category: e.category } : {}),
    })),
    zones: zones.map((z) => ({
      id: z.id,
      label: z.label,
      ...(z.category !== undefined ? { category: z.category } : {}),
    })),
  };
  const notes = describedNotes(descriptions, places);
  const placed = nodes.flatMap((n) => (n.placed ? [[n.id, n.placed] as const] : []));
  return ok<Built>({
    graph,
    nodeNamed: (name) => findNamed(nodes, name),
    flows,
    ...(notes ? { notes } : {}),
    ...(placed.length > 0 ? { placed: Object.fromEntries(placed) } : {}),
  });
};

/** The edge an arrow in a step flows along: the one it names, or the one between its ends. */
const matchEdge = (
  edges: readonly EdgeDraft[],
  from: NodeDraft,
  to: NodeDraft,
  label: string | undefined,
  id: string | undefined,
): EdgeDraft | string | undefined => {
  if (id !== undefined) {
    const named = edges.find((e) => e.id === id);
    if (named && (named.from !== from || named.to !== to))
      return `edge "${id}" goes from "${named.from.label}" to "${named.to.label}"`;
    return named;
  }
  const between = edgesBetween(edges, from, to, label);
  if (between.length > 1)
    return `${between.length} edges go from "${from.label}" to "${to.label}": name one with [id …]`;
  return between[0];
};

/** The `about:` and `link:` lines as notes, each placed at its line for the schema's errors. */
const describedNotes = (
  descriptions: readonly Description[],
  places: Places,
): Described | undefined => {
  if (descriptions.length === 0) return undefined;
  const notes: Record<string, Record<string, string>> = {};
  const links: Record<string, Record<string, string>> = {};
  for (const d of descriptions) {
    const group = d.kind === "node" ? "nodes" : "edges";
    const into = d.field === "about" ? notes : links;
    into[group] = { ...into[group], [d.part.id]: d.value };
    places.set(`notes.${d.field === "link" ? "links." : ""}${group}.${d.part.id}`, d.at);
  }
  return { ...notes, ...(Object.keys(links).length > 0 ? { links } : {}) };
};
