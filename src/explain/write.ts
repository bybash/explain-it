import { edgeIdBase, type Graph, type GraphEdge } from "../schema/graph.ts";
import type { Action, Beat } from "../schema/storyboard.ts";
import type { Explained } from "./parse.ts";
import { DEFAULT_TONE } from "./statements.ts";
import { defaultId, edgesBetween } from "./syntax.ts";

type Named = { readonly id: string; readonly label: string };

/**
 * A graph and its storyboard as an `explain` block (SPEC, The `explain`
 * format): every node, zone and edge declared first, in the graph's order,
 * then the scenes and their steps. Ids, scene nodes and edge names are
 * written only where the reader would not arrive at them by itself, so
 * `parseExplain` reads the text back to the same graph and storyboard.
 */
export const writeExplain = ({ graph, storyboard, notes }: Explained): string => {
  const out: string[] = [`title: ${graph.title}`, ""];
  const ids = idWriter();
  const nodeName = (id: string) => nameOf(graph.nodes, id);
  const zoneName = (id: string) => nameOf(graph.zones, id);

  for (const node of graph.nodes)
    out.push(
      `${node.label}: ${node.kind}${options([
        ids.option(node, unique(graph.nodes, node)),
        node.icon && `icon ${node.icon}`,
        node.zone && `in ${zoneName(node.zone)}`,
        node.category && `colour ${node.category}`,
      ])}`,
      ...described(notes?.nodes?.[node.id], notes?.links?.nodes?.[node.id]),
    );
  for (const zone of graph.zones)
    out.push(
      `${zone.label}: zone${options([ids.option(zone, unique(graph.zones, zone)), zone.category && `colour ${zone.category}`])}`,
    );
  if (graph.edges.length > 0) out.push("");
  for (const edge of graph.edges)
    out.push(
      `${arrow(edge, nodeName)}${edge.label ? `: ${edge.label}` : ""}${options([
        ids.option({ id: edge.id, label: edge.label ?? edgeIdBase(edge.from, edge.to) }),
        edge.category && `colour ${edge.category}`,
      ])}`,
      ...described(notes?.edges?.[edge.id], notes?.links?.edges?.[edge.id]),
    );

  const steps = idWriter();
  for (const scene of storyboard.scenes) {
    out.push(
      "",
      `# ${scene.title}${options([steps.option({ id: scene.id, label: scene.title })])}`,
    );
    const used = [
      ...new Set(scene.beats.flatMap((beat) => beat.actions.flatMap((a) => nodesOf(a, graph)))),
    ];
    if (used.join() !== scene.nodes.join())
      out.push(`nodes: ${scene.nodes.map(nodeName).join(", ")}`);
    for (const beat of scene.beats) out.push(...writeBeat(beat, graph, nodeName, steps));
  }
  return `${out.join("\n")}\n`;
};

/** A part's `about:` and `link:` lines, under it (decision 095); a note's line breaks become spaces. */
const described = (about: string | undefined, link: string | undefined): string[] => [
  ...(about !== undefined ? [`  about: ${about.replace(/\s*\n\s*/g, " ")}`] : []),
  ...(link !== undefined ? [`  link: ${link}`] : []),
];

const writeBeat = (
  beat: Beat,
  graph: Graph,
  nodeName: (id: string) => string,
  steps: ReturnType<typeof idWriter>,
): string[] => [
  `- ${beat.caption}${options([steps.option({ id: beat.id, label: beat.caption })])}`,
  ...(beat.say !== undefined ? [`  "${beat.say}"`] : []),
  ...(beat.notes?.split("\n").map((line) => `  notes: ${line}`) ?? []),
  ...beat.actions.map((action) => `  ${writeAction(action, graph, nodeName)}`),
];

const writeAction = (action: Action, graph: Graph, nodeName: (id: string) => string): string => {
  switch (action.type) {
    case "appear":
      return `show ${nodeName(action.node)}`;
    case "highlight":
      return `highlight ${nodeName(action.node)}`;
    case "callout":
      return `callout ${nodeName(action.node)}: ${action.title !== undefined ? `${action.title} | ` : ""}${action.text}`;
    case "badge":
      return `badge ${nodeName(action.node)}: ${action.text}${options([action.tone !== DEFAULT_TONE && `tone ${action.tone}`])}`;
    case "dim":
      return `dim all but ${action.except.map(nodeName).join(", ")}`;
    case "flow":
      return writeFlow(action, graph, nodeName);
  }
};

/** An arrow in a step: its ends and label, and its id only when they do not find it alone. */
const writeFlow = (
  flow: Extract<Action, { type: "flow" }>,
  graph: Graph,
  nodeName: (id: string) => string,
): string => {
  const edge = graph.edges.find((e) => e.id === flow.edge);
  if (!edge) return `// no edge "${flow.edge}"`;
  const found = edgesBetween(graph.edges, edge.from, edge.to, edge.label);
  const id = found.length > 1 ? `id ${edge.id}` : undefined;
  const flowLabel = flow.label !== undefined ? ` | ${flow.label}` : "";
  const named =
    edge.label !== undefined || flowLabel !== "" ? `: ${edge.label ?? ""}${flowLabel}` : "";
  return `${arrow(edge, nodeName)}${named}${options([id])}`;
};

const arrow = (edge: GraphEdge, nodeName: (id: string) => string) =>
  `${nodeName(edge.from)} -> ${nodeName(edge.to)}`;

/** The nodes an action names, in the order the reader collects a scene's nodes. */
const nodesOf = (action: Action, graph: Graph): string[] => {
  switch (action.type) {
    case "dim":
      return [...action.except];
    case "flow": {
      const edge = graph.edges.find((e) => e.id === action.edge);
      return edge ? [edge.from, edge.to] : [];
    }
    default:
      return [action.node];
  }
};

/** Whether a node's or zone's label finds it alone: no other has it, in any case, or has it as an id. */
const unique = (things: readonly Named[], thing: Named): boolean =>
  things.filter((t) => t.label.toLowerCase() === thing.label.toLowerCase()).length === 1 &&
  !things.some((t) => t !== thing && t.id === thing.label);

/** How a node or zone is named: its label when that alone finds it and reads back, else its id, which always does. */
const nameOf = (things: readonly Named[], id: string): string => {
  const thing = things.find((t) => t.id === id);
  if (!thing) return id;
  return unique(things, thing) && canName(thing.label) ? thing.label : id;
};

/** A label that reads back as itself where a line names a thing: in a list, after a keyword, around an arrow. */
const canName = (label: string): boolean => !/[,:|[\]]|->/.test(label) && label === label.trim();

/**
 * Writes `id x` only where the reader would give the thing another id: the
 * default from its name, among the ids before it, is what the reader gives
 * it too, since the reader also keeps clear of every id the text names.
 */
const idWriter = () => {
  const earlier = new Set<string>();
  return {
    option: (thing: Named, labelIsUnique = true): string | undefined => {
      const given =
        labelIsUnique && defaultId(thing.label, earlier) === thing.id
          ? undefined
          : `id ${thing.id}`;
      earlier.add(thing.id);
      return given;
    },
  };
};

const options = (parts: readonly (string | false | undefined)[]): string => {
  const kept = parts.filter((part): part is string => typeof part === "string" && part !== "");
  return kept.length > 0 ? ` [${kept.join(", ")}]` : "";
};
