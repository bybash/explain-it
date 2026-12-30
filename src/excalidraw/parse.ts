import { defaultId } from "../explain/syntax.ts";
import { colourDiagram } from "../imported/colours.ts";
import { kindOfName } from "../imported/kinds.ts";
import { parseWith, type ValidationError } from "../schema/errors.ts";
import {
  type ExcalidrawElement as Element,
  ExcalidrawFileSchema,
  FRAME_TYPES,
  isShape,
  LINE_TYPES,
  SHAPE_KINDS,
  textOf,
} from "../schema/excalidraw.ts";
import {
  edgeIdBase,
  fitLabel,
  type Graph,
  type GraphEdge,
  type GraphNode,
  NODE_KINDS,
  type NodeKind,
  parseGraph,
} from "../schema/graph.ts";
import { fail, ok, type Result } from "../schema/result.ts";
import { NOTES } from "./notes.ts";
import { attachedText, readPlaces } from "./place.ts";

type Zone = Graph["zones"][number];

/** Text as one line: an element's text may wrap. */
const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

/** A kind written after a shape's text, in brackets: `Stock (database)`. */
const KIND_IN_TEXT = new RegExp(`^(.*?)\\s*\\((${NODE_KINDS.join("|")})\\)\\s*$`, "is");

/** The things of each type, in the order the types come. */
const byType = (elements: readonly Element[]) => Map.groupBy(elements, (element) => element.type);

/**
 * An Excalidraw drawing as a graph (SPEC, Excalidraw): rectangles,
 * diamonds and ellipses are nodes, named by their text, of the kind their
 * shape suggests unless the text names one (`Stock (database)`); arrows
 * between two of them are edges, labelled by their text; frames, and shapes
 * around others, are zones. What the author did not attach is read by where
 * it is (`readPlaces`). What is left out or changed is in `notes`, one for
 * all that are alike.
 */
export const excalidrawToGraph = (
  data: unknown,
  { title }: { readonly title: string },
): Result<{ readonly graph: Graph; readonly notes: readonly string[] }, ValidationError> => {
  const file = parseWith(ExcalidrawFileSchema, data);
  if (!file.ok) return file;
  const elements = file.value.elements.filter((e) => !e.isDeleted);
  const places = readPlaces(elements);
  const notes: string[] = [];
  const taken = new Set<string>();
  const idFor = (name: string) => {
    const id = defaultId(name, taken);
    taken.add(id);
    return id;
  };
  const where = new Map<string, string>();
  const cut = (what: string, written: string): string => {
    const line = oneLine(written);
    const label = fitLabel(line);
    if (label !== line) notes.push(`${what} "${line}": its label is cut to "${label}"`);
    return label;
  };
  const nameOf = (element: Element): string | undefined => {
    const text = places.names.get(element.id);
    return text && textOf(text);
  };

  const zones: Zone[] = [];
  const zoneOf = new Map<string, Zone>();
  const addZone = (element: Element, what: string, written: string): Zone => {
    const label = cut(what, written);
    where.set(`zones[${zones.length}]`, `${what} "${oneLine(written)}"`);
    const zone = { id: idFor(label), label };
    zones.push(zone);
    zoneOf.set(element.id, zone);
    return zone;
  };
  const namelessFrames: string[] = [];
  for (const [i, frame] of elements.filter((e) => FRAME_TYPES.includes(e.type)).entries()) {
    const name = frame.name?.trim();
    const { label } = addZone(frame, "frame", name || `Frame ${i + 1}`);
    if (!name) namelessFrames.push(label);
  }
  const namelessGroups: string[] = [];
  for (const group of elements.filter((e) => places.groups.has(e.id))) {
    const name = nameOf(group);
    const zone = addZone(group, "group", name ?? `Group ${namelessGroups.length + 1}`);
    if (name === undefined) namelessGroups.push(zone.label);
  }
  notes.push(
    ...NOTES.nameless("frame", namelessFrames),
    ...NOTES.nameless("group", namelessGroups),
    ...NOTES.aroundGroups(
      elements
        .filter((e) => places.aroundGroups.has(e.id))
        .flatMap((e) => nameOf(e) ?? [])
        .map(oneLine),
    ),
  );

  const nodes: GraphNode[] = [];
  const nodeOf = new Map<string, GraphNode>();
  const addNode = (element: Element, written: string, label: string, kind: NodeKind) => {
    const zone = zoneOf.get(
      places.groups.has(element.id)
        ? element.id
        : (places.groupOf.get(element.id) ?? element.frameId ?? ""),
    );
    const node = { id: idFor(label), label, kind, ...(zone ? { zone: zone.id } : {}) };
    where.set(`nodes[${nodes.length}]`, `${element.type} "${oneLine(written)}"`);
    nodes.push(node);
    nodeOf.set(element.id, node);
  };
  const standIns: string[] = [];
  const namelessShapes: string[] = [];
  let decoration = 0;
  for (const element of elements) {
    const group = zoneOf.get(element.id);
    if (!places.nodes.has(element.id)) {
      const isDecoration =
        isShape(element.type) &&
        !(places.names.has(element.id) || group || places.partOf.has(element.id));
      if (isDecoration) decoration += 1;
      continue;
    }
    if (group) {
      standIns.push(group.label);
      addNode(element, group.label, group.label, "service");
      continue;
    }
    const text = (element.type === "text" ? textOf(element) : nameOf(element)) ?? "";
    const [, words = text, kind] = KIND_IN_TEXT.exec(text) ?? [];
    const written = words.trim() || `${element.type} ${nodes.length + 1}`;
    if (!words.trim()) namelessShapes.push(written);
    addNode(
      element,
      written,
      cut(element.type, written),
      NODE_KINDS.find((k) => k === kind?.toLowerCase()) ??
        (element.type === "diamond" ? undefined : kindOfName(written)) ??
        (isShape(element.type) ? SHAPE_KINDS[element.type] : "service"),
    );
  }
  if (nodes.length === 0 && decoration > 0)
    return fail([
      {
        path: "nodes",
        message: "no shape has a name or an arrow: write each shape's name on it",
      },
    ]);
  notes.push(
    ...NOTES.standIns(standIns),
    ...NOTES.nameless("shape", namelessShapes),
    ...NOTES.decoration(decoration),
    ...NOTES.steps(places.steps.size),
  );

  const edges: GraphEdge[] = [];
  const labels = attachedText(elements);
  const arrows = elements.filter((e) => LINE_TYPES.includes(e.type));
  const labelText = (arrow: Element) => {
    const text = labels.get(arrow.id);
    return text && textOf(text);
  };
  const notJoined: Element[] = [];
  const bothWays: string[] = [];
  let guessed = 0;
  for (const arrow of arrows) {
    const join = places.joins.get(arrow.id);
    const start = nodeOf.get(join?.from ?? "");
    const end = nodeOf.get(join?.to ?? "");
    if (!start || !end) {
      notJoined.push(arrow);
      continue;
    }
    if (join?.guessed) guessed += 1;
    const text = labelText(arrow);
    const named = `${arrow.type} "${text ? oneLine(text) : arrow.id}"`;
    // An arrowhead only at the start points the edge the other way.
    const reversed = Boolean(arrow.startArrowhead) && !arrow.endArrowhead;
    const [from, to] = reversed ? [end, start] : [start, end];
    if (arrow.startArrowhead && arrow.endArrowhead) bothWays.push(`${from.label} → ${to.label}`);
    const label = text && cut(arrow.type, text);
    where.set(`edges[${edges.length}]`, named);
    edges.push({
      id: idFor(label ?? edgeIdBase(from.id, to.id)),
      from: from.id,
      to: to.id,
      ...(label !== undefined ? { label } : {}),
    });
  }
  notes.push(...NOTES.bothWays(bothWays), ...NOTES.guessed(guessed));
  for (const [type, some] of byType(notJoined))
    notes.push(
      ...NOTES.notJoined(type, some.length, some.flatMap((e) => labelText(e) ?? []).map(oneLine)),
    );

  const used = new Set([
    ...nodeOf.keys(),
    ...[...places.names.values()].map((text) => text.id),
    ...arrows.flatMap((arrow) => labels.get(arrow.id)?.id ?? []),
  ]);
  const unused = byType(
    elements.filter(
      ({ id, type }) =>
        !used.has(id) &&
        !isShape(type) &&
        !LINE_TYPES.includes(type) &&
        !FRAME_TYPES.includes(type),
    ),
  );
  for (const [type, some] of unused)
    notes.push(
      ...(type === "text"
        ? NOTES.texts(some.flatMap((e) => textOf(e) ?? []).map(oneLine))
        : NOTES.notRead(type, some.length)),
    );

  // The drawing's own colours are not read, so only its groups can tell its nodes apart.
  const coloured = colourDiagram({ nodes, zones }, new Map());
  const graph = parseGraph({
    version: 1,
    title,
    nodes: coloured.nodes,
    edges,
    zones: coloured.zones,
  });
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
