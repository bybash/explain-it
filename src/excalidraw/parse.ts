import { defaultId } from "../explain/syntax.ts";
import { parseWith, type ValidationError } from "../schema/errors.ts";
import {
  type ExcalidrawElement as Element,
  ExcalidrawFileSchema,
  FRAME_TYPES,
  LINE_TYPES,
  SHAPE_KINDS,
} from "../schema/excalidraw.ts";
import {
  edgeIdBase,
  type Graph,
  type GraphEdge,
  type GraphNode,
  MAX_NODE_LABEL,
  NODE_KINDS,
  type NodeKind,
  parseGraph,
} from "../schema/graph.ts";
import { fail, ok, type Result } from "../schema/result.ts";

const isShape = (type: string): type is keyof typeof SHAPE_KINDS =>
  Object.hasOwn(SHAPE_KINDS, type);

/** Text as one line: an element's text may wrap. */
const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

/** A kind written after a shape's text, in brackets: `Stock (database)`. */
const KIND_IN_TEXT = new RegExp(`^(.*?)\\s*\\((${NODE_KINDS.join("|")})\\)\\s*$`, "i");

/** A shape's or an arrow's text: the text bound to it, on one line. */
const textIn = (elements: readonly Element[], containerId: string): string | undefined => {
  const bound = elements.find((e) => e.type === "text" && e.containerId === containerId);
  const text = bound?.originalText ?? bound?.text;
  return text === undefined ? undefined : oneLine(text) || undefined;
};

/** A label the schema takes: cut at a word to its limit. */
const fitted = (label: string): string => {
  if (label.length <= MAX_NODE_LABEL) return label;
  const cut = label.slice(0, MAX_NODE_LABEL + 1);
  const space = cut.lastIndexOf(" ");
  return (space > 0 ? cut.slice(0, space) : label.slice(0, MAX_NODE_LABEL)).trim();
};

/**
 * An Excalidraw drawing as a graph (SPEC, Excalidraw): rectangles,
 * diamonds and ellipses are nodes, named by their text, of the kind their
 * shape suggests unless the text names one (`Stock (database)`); arrows
 * bound to a node at both ends are edges, labelled by their text; frames
 * are zones. Anything else is skipped, and each skipped element, cut
 * label or reversed arrow is named in `notes`.
 */
export const excalidrawToGraph = (
  data: unknown,
  { title }: { readonly title: string },
): Result<{ readonly graph: Graph; readonly notes: readonly string[] }, ValidationError> => {
  const file = parseWith(ExcalidrawFileSchema, data);
  if (!file.ok) return file;
  const elements = file.value.elements.filter((e) => !e.isDeleted);
  const notes: string[] = [];
  const taken = new Set<string>();
  const idFor = (name: string) => {
    const id = defaultId(name, taken);
    taken.add(id);
    return id;
  };
  const where = new Map<string, string>();

  const frames = elements.filter((e) => FRAME_TYPES.includes(e.type));
  const zoneOf = new Map<string, string>();
  const zones = frames.map((frame, i) => {
    const name = frame.name?.trim();
    const label = fitted(name || `Frame ${i + 1}`);
    if (!name) notes.push(`frame "${frame.id}" has no name, so it is "${label}"`);
    else if (label !== name) notes.push(`frame "${name}": its name is cut to "${label}"`);
    const id = idFor(label);
    zoneOf.set(frame.id, id);
    where.set(`zones[${i}]`, `frame "${frame.name ?? frame.id}"`);
    return { id, label };
  });

  const nodeOf = new Map<string, GraphNode>();
  const nodes: GraphNode[] = [];
  for (const shape of elements) {
    if (!isShape(shape.type)) continue;
    const shapeKind: NodeKind = SHAPE_KINDS[shape.type];
    const text = textIn(elements, shape.id);
    const named = text === undefined ? undefined : KIND_IN_TEXT.exec(text);
    const kind = NODE_KINDS.find((k) => k === named?.[2]?.toLowerCase()) ?? shapeKind;
    const name = (named?.[1] ?? text)?.trim();
    const written = name || `${shape.type} ${nodes.length + 1}`;
    if (!name) notes.push(`${shape.type} "${shape.id}" has no name, so it is "${written}"`);
    const label = fitted(written);
    if (label !== written) notes.push(`${shape.type} "${written}": its label is cut to "${label}"`);
    const zone = shape.frameId ? zoneOf.get(shape.frameId) : undefined;
    const node = { id: idFor(label), label, kind, ...(zone !== undefined ? { zone } : {}) };
    where.set(`nodes[${nodes.length}]`, `${shape.type} "${written}"`);
    nodes.push(node);
    nodeOf.set(shape.id, node);
  }

  const edges: GraphEdge[] = [];
  for (const arrow of elements.filter((e) => LINE_TYPES.includes(e.type))) {
    const start = arrow.startBinding ? nodeOf.get(arrow.startBinding.elementId) : undefined;
    const end = arrow.endBinding ? nodeOf.get(arrow.endBinding.elementId) : undefined;
    const text = textIn(elements, arrow.id);
    const named = text ? `${arrow.type} "${text}"` : `${arrow.type} "${arrow.id}"`;
    if (!start || !end) {
      notes.push(`${named} is skipped: it is not joined to a shape at both ends`);
      continue;
    }
    // An arrowhead only at the start points the edge the other way.
    const reversed = Boolean(arrow.startArrowhead) && !arrow.endArrowhead;
    const [from, to] = reversed ? [end, start] : [start, end];
    if (arrow.startArrowhead && arrow.endArrowhead)
      notes.push(`${named} points both ways; it is drawn from "${from.label}" to "${to.label}"`);
    const label = text === undefined ? undefined : fitted(text);
    if (label !== undefined && label !== text)
      notes.push(`${named}: its label is cut to "${label}"`);
    where.set(`edges[${edges.length}]`, named);
    edges.push({
      id: idFor(label ?? edgeIdBase(from.id, to.id)),
      from: from.id,
      to: to.id,
      ...(label !== undefined ? { label } : {}),
    });
  }

  const read = new Set([
    ...nodeOf.keys(),
    ...frames.map((f) => f.id),
    ...elements.filter((e) => LINE_TYPES.includes(e.type)).map((e) => e.id),
  ]);
  const kept = `only ${[...Object.keys(SHAPE_KINDS), ...LINE_TYPES, "frame"].map((t) => `${t}s`).join(", ")} are read`;
  for (const e of elements) {
    if (read.has(e.id)) continue;
    if (e.type === "text") {
      if (e.containerId && read.has(e.containerId)) continue;
      notes.push(
        `text "${oneLine(e.originalText ?? e.text ?? "")}" is skipped: it is not on a shape or an arrow`,
      );
    } else notes.push(`${e.type} "${e.id}" is skipped: ${kept}`);
  }

  const graph = parseGraph({ version: 1, title, nodes, edges, zones });
  if (!graph.ok)
    return fail(
      graph.errors.map((error) => {
        const match = /^((?:nodes|edges|zones)\[\d+\])\.?(.*)$/.exec(error.path);
        const place = match ? where.get(match[1] ?? "") : undefined;
        return place
          ? { path: match?.[2] ? `${place}: ${match[2]}` : place, message: error.message }
          : error;
      }),
    );
  return ok({ graph: graph.value, notes });
};
