import { graphToMermaid } from "../mermaid/generate.ts";
import type { Graph } from "../schema/graph.ts";

/**
 * The graph as a fenced Mermaid block (decision 057), which GitHub and
 * Notion both draw when it is pasted: titled with the graph's title, as
 * front matter, and with its edges unnamed, as edge ids need a newer Mermaid
 * than GitHub's may be.
 */
export const sharedMermaid = (graph: Graph): string =>
  [
    "```mermaid",
    "---",
    `title: ${JSON.stringify(graph.title)}`,
    "---",
    graphToMermaid(graph, { ids: false }),
    "```",
    "",
  ].join("\n");
