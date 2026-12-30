/**
 * A Mermaid diagram as plain data: what `src/server/mermaid.ts` reads from
 * Mermaid's own parser, with entity codes already decoded.
 */
export type Diagram = {
  /** Mermaid's diagram type: "flowchart" for flowchart and graph. */
  readonly type: string;
  readonly title?: string;
  readonly nodes: readonly {
    readonly id: string;
    readonly label: string;
    /** Mermaid's name for the node's shape; null when the diagram names it without brackets. */
    readonly shape: string | null;
    /** The colour the author filled it with, as written; none for white or no fill. */
    readonly fill?: string;
  }[];
  readonly edges: readonly DiagramEdge[];
  readonly subgraphs: readonly {
    readonly id: string;
    readonly title: string;
    /** Node ids, and the ids of subgraphs inside it. */
    readonly members: readonly string[];
  }[];
};

/** How an edge is drawn; the graph has one kind of edge, a plain arrow. */
export type Arrow =
  | "plain"
  | "dotted"
  | "thick"
  | "open"
  | "cross"
  | "circle"
  | "both"
  | "invisible";

export type DiagramEdge = {
  /** Set when the diagram names the edge (`from id@--> to`). */
  readonly id?: string;
  readonly from: string;
  readonly to: string;
  readonly label?: string;
  readonly arrow: Arrow;
};
