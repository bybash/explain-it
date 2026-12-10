import type { Graph, NodeKind } from "../schema/graph.ts";
import type { Notes, PartNotes } from "../schema/notes.ts";
import type { Beat, Storyboard } from "../schema/storyboard.ts";

/** A part of the graph a reader can click in the interactive page: a node or an edge (decision 088). */
export type PartRef = { readonly kind: "node" | "edge"; readonly id: string };

/** What a part does in one beat it is in: the beat, and each thing the beat does with it. */
export type PartInBeat = {
  readonly beat: string;
  readonly caption: string;
  /** Each a short sentence, from the beat's actions and words; empty when the beat only shows it. */
  readonly doing: readonly string[];
  /** The note on the part for this beat, from notes.json. */
  readonly note?: string;
};

/** What the drawer says of a part: its name, what it is, its note, and the beats it is in, in story order. */
export type PartAbout = PartRef & {
  readonly label: string;
  /** What it is: a node's kind and zone, an edge's ends. */
  readonly what: string;
  readonly note?: string;
  readonly beats: readonly PartInBeat[];
};

/** What each kind of node is, as the drawer says it. */
const KIND_WORDS: Readonly<Record<NodeKind, string>> = {
  actor: "A person or system that starts the flow",
  service: "A service",
  database: "A database",
  queue: "A queue",
  document: "A document",
  decision: "A decision",
  external: "An outside service",
};

type Project = {
  readonly graph: Pick<Graph, "nodes" | "edges" | "zones">;
  readonly storyboard: Pick<Storyboard, "scenes">;
  readonly notes?: Notes | undefined;
};

/** Whether `text` names `label` as words, not inside another word. */
const names = (text: string | undefined, label: string): boolean => {
  if (!text) return false;
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|\\W)${escaped}(\\W|$)`, "i").test(text);
};

const quoted = (text: string | undefined): string => (text ? ` "${text}"` : "");

/** What a node is, and what a beat does with it. */
const nodeSide = (
  node: Graph["nodes"][number],
  graph: Project["graph"],
): { label: string; what: string; doing: (beat: Beat) => string[] } => {
  const nodeLabel = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;
  const edges = new Map(graph.edges.map((e) => [e.id, e]));
  const zone = graph.zones?.find((z) => z.id === node.zone);
  const on = (id: string, said: string) => (id === node.id ? [said] : []);
  return {
    label: node.label,
    what: `${KIND_WORDS[node.kind]}${zone ? `, in ${zone.label}` : ""}.`,
    doing: (beat) =>
      beat.actions.flatMap((action): string[] => {
        switch (action.type) {
          case "appear":
            return on(action.node, "It appears.");
          case "highlight":
            return on(action.node, "It is highlighted.");
          case "callout":
            return on(
              action.node,
              `It shows a card: "${action.title ? `${action.title}: ` : ""}${action.text}"`,
            );
          case "badge":
            return on(action.node, `It is marked "${action.text}".`);
          case "dim":
            return action.except.includes(node.id) ? ["The beat keeps it in focus."] : [];
          case "flow": {
            const edge = edges.get(action.edge);
            const carried = quoted(action.label ?? edge?.label);
            if (edge?.from === node.id) return [`It sends${carried} to ${nodeLabel(edge.to)}.`];
            if (edge?.to === node.id) return [`It gets${carried} from ${nodeLabel(edge.from)}.`];
            return [];
          }
          default:
            return [];
        }
      }),
  };
};

/** What an edge is, and what a beat does with it. */
const edgeSide = (
  edge: Graph["edges"][number],
  graph: Project["graph"],
): { label: string; what: string; doing: (beat: Beat) => string[] } => {
  const nodeLabel = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;
  const ends = `from ${nodeLabel(edge.from)} to ${nodeLabel(edge.to)}`;
  return {
    label: edge.label ?? `${nodeLabel(edge.from)} to ${nodeLabel(edge.to)}`,
    what: `F${ends.slice(1)}.`,
    doing: (beat) =>
      beat.actions.flatMap((action) =>
        action.type === "flow" && action.edge === edge.id
          ? [`It carries${quoted(action.label ?? edge.label)} ${ends}.`]
          : [],
      ),
  };
};

/**
 * Everything the project says of one part (decision 088), for the drawer:
 * the beats whose actions touch it or whose caption or narration names it,
 * each with what that beat does with it, and the notes on it. Undefined for
 * a part the graph does not have.
 */
export const aboutPart = (ref: PartRef, project: Project): PartAbout | undefined => {
  const { graph, storyboard, notes } = project;
  const node = ref.kind === "node" ? graph.nodes.find((n) => n.id === ref.id) : undefined;
  const edge = ref.kind === "edge" ? graph.edges.find((e) => e.id === ref.id) : undefined;
  const side = node ? nodeSide(node, graph) : edge ? edgeSide(edge, graph) : undefined;
  if (!side) return undefined;
  const noteIn = (part: PartNotes | undefined) =>
    (ref.kind === "node" ? part?.nodes : part?.edges)?.[ref.id];
  const beats = storyboard.scenes.flatMap((scene) =>
    scene.beats.flatMap((beat): PartInBeat[] => {
      const did = side.doing(beat);
      const named = names(beat.caption, side.label) || names(beat.say, side.label);
      const note = noteIn(notes?.beats?.[beat.id]);
      if (did.length === 0 && !named && note === undefined) return [];
      return [
        {
          beat: beat.id,
          caption: beat.caption,
          doing: named ? [...did, "Its words name it."] : did,
          ...(note === undefined ? {} : { note }),
        },
      ];
    }),
  );
  const note = noteIn(notes);
  return {
    ...ref,
    label: side.label,
    what: side.what,
    ...(note === undefined ? {} : { note }),
    beats,
  };
};
