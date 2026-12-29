import { defaultId } from "../explain/syntax.ts";
import { fitLabel, type Graph, isDiagramId, isEdgeId, MAX_TITLE } from "../schema/graph.ts";
import type { Diagram } from "./diagram.ts";

/** A diagram the graph can take, and what its author would want to know was changed. */
export type Tidied = {
  readonly diagram: Diagram;
  /** An id as the diagram writes it, to name a node or zone by in a note or an error. */
  readonly asWritten: (id: string) => string;
  /** The nodes that stand for a group, which the diagram does not have. */
  readonly standIns: ReadonlySet<string>;
  readonly notes: readonly string[];
};

/**
 * A label short enough to show: as it is when it fits, and otherwise its first
 * line, cut at a word (a second line mostly describes the first).
 */
const shorten = (label: string): string => {
  if (fitLabel(label) === label) return label;
  const lines = label.split("\n").map((line) => line.trim());
  return fitLabel(lines.find((line) => line !== "") ?? "");
};

/**
 * A diagram as people write them, made to fit the graph (decision 128): an
 * id the schema refuses (`A`, `:app`, `End`) gets one made from it, a label
 * that is too long is cut, and a group that an arrow names gets a node to
 * stand for it. An id the schema takes is never changed, so what a project
 * refers to by id stays.
 */
export const tidyDiagram = (diagram: Diagram, previous?: Graph): Tidied => {
  const notes: string[] = [];
  const groups = new Set(diagram.subgraphs.map((s) => s.id));
  const ends = new Set(diagram.edges.flatMap((e) => [e.from, e.to]));
  const edgeIds = diagram.edges.flatMap((e) => (e.id === undefined ? [] : [e.id]));

  const taken = new Set([
    ...[...diagram.nodes.map((n) => n.id), ...groups].filter(isDiagramId),
    ...edgeIds.filter(isEdgeId),
    ...(previous?.edges.map((e) => e.id) ?? []),
  ]);
  const madeFrom = new Map<string, string>();
  const make = (written: string) => {
    const id = defaultId(written, taken);
    taken.add(id);
    madeFrom.set(id, written);
    return id;
  };
  const idsFor = (written: Iterable<string>, fits: (id: string) => boolean) =>
    new Map([...new Set(written)].map((id) => [id, fits(id) ? id : make(id)]));

  // Mermaid lists a group as a node too when an arrow or a style names it.
  const nodes = diagram.nodes.filter((n) => !groups.has(n.id));
  const ids = idsFor([...nodes.map((n) => n.id), ...groups], isDiagramId);
  const edgeIdOf = idsFor(edgeIds, isEdgeId);
  const standIns = new Map([...groups].filter((id) => ends.has(id)).map((id) => [id, make(id)]));
  const idOf = (written: string) => ids.get(written) ?? written;
  const endOf = (written: string) => standIns.get(written) ?? idOf(written);

  const noteCut = (what: string, label: string, short: string): string => {
    if (short !== label) notes.push(`${what} "${label.replace(/\s+/g, " ")}" is cut to "${short}"`);
    return short;
  };
  const title =
    diagram.title && noteCut("title", diagram.title, fitLabel(diagram.title, MAX_TITLE));
  const labels = new Map(
    nodes.map((n) => {
      const label = n.label.trim() === "" ? n.id : n.label;
      return [n.id, noteCut(`node "${n.id}": its label`, label, shorten(label))];
    }),
  );
  const subgraphs = diagram.subgraphs.map((s, i) => {
    const place = `subgraph "${s.id}"`;
    const name = s.title.trim() === "" ? `Group ${i + 1}` : s.title;
    if (name !== s.title) notes.push(`${place} has no name, so it is "${name}"`);
    const label = noteCut(`${place}: its label`, name, shorten(name));
    const standIn = standIns.get(s.id);
    if (standIn !== undefined)
      notes.push(
        `${place}: an arrow cannot join a zone, so a node in it, "${label}", stands for it`,
      );
    return { ...s, title: label, standIn };
  });
  const titles = new Map(subgraphs.map((s) => [s.id, s.title]));

  return {
    diagram: {
      type: diagram.type,
      ...(title ? { title } : {}),
      nodes: diagram.nodes.flatMap((n) => {
        if (!groups.has(n.id))
          return [{ ...n, id: idOf(n.id), label: labels.get(n.id) ?? n.label }];
        const standIn = standIns.get(n.id);
        return standIn === undefined
          ? []
          : [{ id: standIn, label: titles.get(n.id) ?? n.label, shape: null }];
      }),
      edges: diagram.edges.map(({ id, label, ...e }) => ({
        ...e,
        ...(id === undefined ? {} : { id: edgeIdOf.get(id) ?? id }),
        from: endOf(e.from),
        to: endOf(e.to),
        ...(label?.trim()
          ? { label: noteCut(`edge ${e.from} --> ${e.to}: its label`, label, shorten(label)) }
          : {}),
      })),
      subgraphs: subgraphs.map(({ id, title, members, standIn }) => ({
        id: idOf(id),
        title,
        members: [...members.map(idOf), ...(standIn === undefined ? [] : [standIn])],
      })),
    },
    asWritten: (id) => madeFrom.get(id) ?? id,
    standIns: new Set(standIns.values()),
    notes,
  };
};
