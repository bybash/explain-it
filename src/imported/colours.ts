import { KIND_STYLES } from "../engine/theme/kinds.ts";
import { NUMBERED_CATEGORIES } from "../schema/colours.ts";
import type { Graph, GraphNode } from "../schema/graph.ts";

type Parts = Pick<Graph, "nodes" | "zones">;

/**
 * A category for each key, in the order given: first those no other node has
 * by its kind, so a colour does not suggest what is not there, then the rest,
 * and round again when there are more keys than colours.
 */
const categoriesFor = (
  keys: readonly string[],
  others: readonly GraphNode[],
): ReadonlyMap<string, string> => {
  const used = new Set(others.map((node) => KIND_STYLES[node.kind].category));
  const order = [
    ...NUMBERED_CATEGORIES.filter((category) => !used.has(category)),
    ...NUMBERED_CATEGORIES.filter((category) => used.has(category)),
  ];
  return new Map(
    [...new Set(keys)].flatMap((key, i) => {
      const category = order[i % order.length];
      return category === undefined ? [] : [[key, category] as const];
    }),
  );
};

/** The things whose key has a category, with it; the others as they are. */
const coloured = <T>(
  things: readonly T[],
  categories: ReadonlyMap<string, string>,
  keyOf: (thing: T) => string | undefined,
): T[] =>
  things.map((thing) => {
    const category = categories.get(keyOf(thing) ?? "");
    return category === undefined ? thing : { ...thing, category };
  });

/**
 * A new diagram's nodes told apart by colour (decision 129): by their group
 * when two or more hold nodes, else by the fill the author gave them (`fills`,
 * by node id, where the reader has them), always as palette categories. A diagram with neither keeps its
 * kinds' colours, as made-up ones would suggest a meaning. Edges stay in the
 * accent, so the flow stands out. `fillsKept` has the nodes whose fill was used.
 */
export const colourDiagram = (
  { nodes, zones }: Parts,
  fills: ReadonlyMap<string, string>,
): Parts & { readonly fillsKept: ReadonlySet<string> } => {
  const filled = zones.map((z) => z.id).filter((id) => nodes.some((n) => n.zone === id));
  if (filled.length >= 2) {
    const categories = categoriesFor(
      filled,
      nodes.filter((n) => n.zone === undefined),
    );
    return {
      nodes: coloured(nodes, categories, (n) => n.zone),
      zones: coloured(zones, categories, (z) => z.id),
      fillsKept: new Set(),
    };
  }
  const used = nodes.flatMap((n) => fills.get(n.id) ?? []);
  const tellsApart = new Set(used).size >= 2 || (used.length > 0 && used.length < nodes.length);
  if (!tellsApart) return { nodes, zones, fillsKept: new Set() };
  const categories = categoriesFor(
    used,
    nodes.filter((n) => !fills.has(n.id)),
  );
  return {
    nodes: coloured(nodes, categories, (n) => fills.get(n.id)),
    zones,
    fillsKept: new Set(fills.keys()),
  };
};
