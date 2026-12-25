import { byId } from "../schema/common.ts";
import type { Graph, NodeKind } from "../schema/graph.ts";
import type { Notes, PartCode, PartNotes, PartStatus } from "../schema/notes.ts";

/** A part of the graph a reader can click in the interactive page: a node or an edge (decision 088). */
export type PartRef = { readonly kind: "node" | "edge"; readonly id: string };

/**
 * What the details say of a part (decision 095): its name, what kind of
 * thing it is, and what the author wrote of it, if anything: a description,
 * a link to read more, and a note for the beat on screen.
 */
export type PartAbout = PartRef & {
  readonly label: string;
  /** A node's kind and zone, an edge's ends: a short line, never a description. */
  readonly what: string;
  /** What a node gets and sends: the edges into it and out of it, in the graph's order. */
  readonly flows?: readonly PartFlow[];
  /** The author's description of it (notes.json, or `about:` in a block). */
  readonly note?: string;
  /** Where to read more about it. */
  readonly link?: string;
  /** The functions a node is in the code (decision 122). */
  readonly code?: readonly PartCode[];
  /** Whether a node is new, changed, removed or only proposed; without one it exists as it is. */
  readonly status?: PartStatus;
  /** The author's note on it for the beat on screen, where its role there differs. */
  readonly now?: string;
};

/** An edge at a node, as the node sees it: what it carries, when it has a label, and the part at its other end. */
export type PartFlow = {
  readonly way: "gets" | "sends";
  readonly what?: string;
  readonly other: string;
};

/** Each kind of node, named for the details. */
const KIND_NAMES: Readonly<Record<NodeKind, string>> = {
  actor: "Actor",
  service: "Service",
  database: "Database",
  queue: "Queue",
  document: "Document",
  decision: "Decision",
  external: "Outside service",
};

type Project = {
  readonly graph: Pick<Graph, "nodes" | "edges" | "zones">;
  readonly notes?: Notes | undefined;
};

/**
 * What the details say of one part, or undefined for a part the graph does
 * not have. Only the author's words describe it: a part with none shows its
 * name and kind, and a node what it gets and sends. `beat` is the beat on screen, for its note there.
 */
export const aboutPart = (
  ref: PartRef,
  { graph, notes }: Project,
  beat?: string,
): PartAbout | undefined => {
  const nodeLabel = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;
  const node = ref.kind === "node" ? graph.nodes.find((n) => n.id === ref.id) : undefined;
  const edge = ref.kind === "edge" ? graph.edges.find((e) => e.id === ref.id) : undefined;
  let label: string;
  let what: string;
  if (node) {
    const zone = graph.zones?.find((z) => z.id === node.zone);
    label = node.label;
    what = `${KIND_NAMES[node.kind]}${zone ? ` in ${zone.label}` : ""}`;
  } else if (edge) {
    const ends = `${nodeLabel(edge.from)} to ${nodeLabel(edge.to)}`;
    label = edge.label ?? ends;
    what = `From ${ends}`;
  } else return undefined;
  const flowsOf = (way: PartFlow["way"]): PartFlow[] =>
    graph.edges
      .filter((e) => (way === "gets" ? e.to : e.from) === node?.id)
      .map((e) => ({
        way,
        ...(e.label ? { what: e.label } : {}),
        other: nodeLabel(way === "gets" ? e.from : e.to),
      }));
  const flows = node ? [...flowsOf("gets"), ...flowsOf("sends")] : [];
  const noteOn = (part: PartNotes | undefined) =>
    byId(ref.kind === "node" ? part?.nodes : part?.edges, ref.id);
  const note = noteOn(notes);
  const link = noteOn(notes?.links);
  const code = node && byId(notes?.code, node.id);
  const status = node && byId(notes?.status, node.id);
  const now = beat === undefined ? undefined : noteOn(byId(notes?.beats, beat));
  return {
    ...ref,
    label,
    what,
    ...(flows.length === 0 ? {} : { flows }),
    ...(note === undefined ? {} : { note }),
    ...(link === undefined ? {} : { link }),
    ...(code === undefined ? {} : { code }),
    ...(status === undefined ? {} : { status }),
    ...(now === undefined ? {} : { now }),
  };
};
