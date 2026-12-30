import { describe, expect, it } from "vitest";
import { MAX_ID_LENGTH } from "../schema/common.ts";
import type { Graph } from "../schema/graph.ts";
import type { Diagram } from "./diagram.ts";
import {
  declarationLine,
  diagramToGraph,
  frontMatterTitle,
  ignoredLines,
  sourceLine,
} from "./parse.ts";

const diagram = (part: Partial<Diagram>): Diagram => ({
  type: "flowchart",
  nodes: [],
  edges: [],
  subgraphs: [],
  ...part,
});

const previous: Graph = {
  version: 1,
  title: "OAuth login",
  nodes: [
    { id: "user", label: "User", kind: "actor", icon: "user", category: "c1" },
    { id: "app", label: "App", kind: "service", icon: "server", zone: "backend" },
  ],
  edges: [{ id: "sign_in", from: "user", to: "app", label: "Sign in", category: "c2" }],
  zones: [{ id: "backend", label: "Your backend", category: "c3" }],
};

describe("diagramToGraph", () => {
  it("reads each kind from its shape, and zones from subgraphs", () => {
    const result = diagramToGraph(
      diagram({
        nodes: [
          { id: "a", label: "A", shape: "stadium" },
          { id: "b", label: "B", shape: "square" },
          { id: "c", label: "C", shape: "cylinder" },
          { id: "d", label: "D", shape: "subroutine" },
          { id: "e", label: "E", shape: "odd" },
          { id: "f", label: "F", shape: "diamond" },
          { id: "g", label: "G", shape: "hexagon" },
        ],
        subgraphs: [{ id: "zone_1", title: "Zone one", members: ["b", "c"] }],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.graph.nodes.map((n) => [n.id, n.kind, n.zone])).toEqual([
      ["a", "actor", undefined],
      ["b", "service", "zone_1"],
      ["c", "database", "zone_1"],
      ["d", "queue", undefined],
      ["e", "document", undefined],
      ["f", "decision", undefined],
      ["g", "external", undefined],
    ]);
    expect(result.value.graph.zones).toEqual([{ id: "zone_1", label: "Zone one" }]);
    expect(result.value.notes).toEqual([]);
  });

  it("keeps what Mermaid cannot say from the previous graph, matched by id", () => {
    const result = diagramToGraph(
      diagram({
        nodes: [
          { id: "user", label: "Person", shape: "stadium" },
          { id: "app", label: "App", shape: "square" },
        ],
        edges: [{ from: "user", to: "app", label: "Log in", arrow: "plain" }],
        subgraphs: [{ id: "backend", title: "Backend", members: ["app"] }],
      }),
      { previous },
    );
    expect(result.ok && result.value.graph).toEqual({
      version: 1,
      title: "OAuth login",
      nodes: [
        { id: "user", label: "Person", kind: "actor", icon: "user", category: "c1" },
        { id: "app", label: "App", kind: "service", icon: "server", zone: "backend" },
      ],
      // An edge without an id takes the id of the previous edge between the same nodes.
      edges: [{ id: "sign_in", from: "user", to: "app", label: "Log in", category: "c2" }],
      zones: [{ id: "backend", label: "Backend", category: "c3" }],
    });
  });

  it("keeps a node's kind when the diagram names it without brackets", () => {
    const result = diagramToGraph(
      diagram({
        nodes: [
          { id: "user", label: "user", shape: null },
          { id: "fresh", label: "fresh", shape: null },
        ],
      }),
      { previous },
    );
    expect(result.ok && result.value.graph.nodes.map((n) => [n.id, n.kind])).toEqual([
      ["user", "actor"],
      ["fresh", "service"],
    ]);
    expect(result.ok && result.value.notes).toEqual([]);
  });

  it("keeps the previous graph's order, with new nodes after it", () => {
    const result = diagramToGraph(
      diagram({
        nodes: [
          { id: "app", label: "App", shape: "square" },
          { id: "fresh", label: "Fresh", shape: "square" },
          { id: "user", label: "User", shape: "stadium" },
        ],
      }),
      { previous },
    );
    expect(result.ok && result.value.graph.nodes.map((n) => n.id)).toEqual([
      "user",
      "app",
      "fresh",
    ]);
  });

  it("takes the title from the diagram's front matter, else the previous graph's", () => {
    const text = "---\ntitle: Checkout flow\n---\nflowchart LR\n  a --> b";
    expect(frontMatterTitle(text)).toBe("Checkout flow");
    expect(frontMatterTitle('---\ntitle: "Quoted: yes"\n---\nflowchart LR')).toBe("Quoted: yes");
    expect(frontMatterTitle("---\ntitle: <b>Sign in</b> -> out\n---\nflowchart LR")).toBe(
      "Sign in → out",
    );
    expect(frontMatterTitle("flowchart LR\n  a --> b")).toBeUndefined();
  });

  it("names a new edge by its ends, and keeps an id written in the diagram", () => {
    const result = diagramToGraph(
      diagram({
        nodes: [
          { id: "a", label: "A", shape: "square" },
          { id: "b", label: "B", shape: "square" },
        ],
        edges: [
          { from: "a", to: "b", arrow: "plain" },
          { from: "a", to: "b", arrow: "plain" },
          { id: "back", from: "b", to: "a", arrow: "plain" },
        ],
      }),
    );
    expect(result.ok && result.value.graph.edges.map((e) => e.id)).toEqual([
      "a_to_b",
      "a_to_b_2",
      "back",
    ]);
  });

  it("keeps what fits and names the rest", () => {
    const result = diagramToGraph(
      diagram({
        nodes: [
          { id: "app", label: "App", shape: "circle" },
          { id: "new_one", label: "New", shape: "round" },
        ],
        edges: [{ from: "app", to: "new_one", arrow: "dotted" }],
        subgraphs: [
          { id: "outer", title: "Outer", members: ["inner"] },
          { id: "inner", title: "Inner", members: ["app"] },
        ],
      }),
      { previous },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.graph.nodes.map((n) => [n.id, n.kind, n.zone])).toEqual([
      ["app", "service", "inner"],
      ["new_one", "service", undefined],
    ]);
    expect(result.value.notes).toEqual([
      'node "app": a circle has no kind, so it stays a service',
      'node "new_one": a round box has no kind, so it is a service',
      "edge app --> new_one: a dotted line is drawn as a plain arrow",
      'subgraph "outer": zones cannot nest, so "inner" is a zone of its own',
    ]);
  });

  it("names the node or edge a schema error is about, as the diagram writes it", () => {
    const result = diagramToGraph(
      diagram({
        nodes: [{ id: "App", label: "App", shape: "square" }],
        edges: [
          { id: "again", from: "App", to: "App", arrow: "plain" },
          { id: "again", from: "App", to: "App", arrow: "plain" },
        ],
      }),
    );
    expect(result).toEqual({
      ok: false,
      errors: [{ path: "edge App --> App: id", message: 'duplicate id "again"' }],
    });
  });

  it("makes an id the graph takes from one it does not, and leaves the others alone", () => {
    const result = diagramToGraph(
      diagram({
        nodes: [
          { id: "A", label: "First", shape: "square" },
          { id: "a", label: "Second", shape: "square" },
          { id: "End", label: "Third", shape: "square" },
          { id: ":features:notes", label: "Fourth", shape: "square" },
        ],
        edges: [
          { from: "A", to: "a", arrow: "plain" },
          { id: "E1", from: "End", to: ":features:notes", arrow: "plain" },
        ],
        subgraphs: [{ id: "Zone", title: "Zone", members: ["A"] }],
      }),
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const { graph, notes } = result.value;
    expect(graph.nodes.map((n) => [n.id, n.label, n.zone])).toEqual([
      ["a_2", "First", "zone"],
      ["a", "Second", undefined],
      ["end_1", "Third", undefined],
      ["features_notes", "Fourth", undefined],
    ]);
    expect(graph.edges).toEqual([
      { id: "a_2_to_a", from: "a_2", to: "a" },
      { id: "e1", from: "end_1", to: "features_notes" },
    ]);
    // Nobody sees an id, so changing one is not worth a note.
    expect(notes).toEqual([]);
  });

  it("does not give a new node the id of an edge the project has", () => {
    const result = diagramToGraph(
      diagram({
        nodes: [
          { id: "user", label: "User", shape: "stadium" },
          { id: "app", label: "App", shape: "square" },
          { id: "Sign_In", label: "Sign in page", shape: "square" },
        ],
        edges: [{ from: "user", to: "app", arrow: "plain" }],
      }),
      { previous },
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.value.graph.nodes.map((n) => n.id)).toEqual(["user", "app", "sign_in_2"]);
    expect(result.value.graph.edges.map((e) => e.id)).toEqual(["sign_in"]);
  });

  it("keeps an edge's made id within the limit, and apart from the nodes' ids", () => {
    const long = "a_module_with_quite_a_long_name";
    const result = diagramToGraph(
      diagram({
        nodes: [long, "b", "b_to_b"].map((id) => ({ id, label: "X", shape: "square" })),
        edges: [
          { from: long, to: long, arrow: "plain" },
          { from: long, to: long, arrow: "plain" },
          { from: "b", to: "b", arrow: "plain" },
        ],
      }),
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const ids = result.value.graph.edges.map((e) => e.id);
    expect(ids).toEqual([
      "a_module_with_quite_a_long_name_to_a_mod",
      "a_module_with_quite_a_long_name_to_a_m_2",
      "b_to_b_2",
    ]);
    for (const id of ids) expect(id.length).toBeLessThanOrEqual(MAX_ID_LENGTH);
  });

  it("shortens a label or title that is too long, and gives the whole of it in a note", () => {
    const result = diagramToGraph(
      diagram({
        title: "word ".repeat(20).trim(),
        nodes: [
          { id: "A", label: "KafkaListener\nReads each new message", shape: "square" },
          { id: "B", label: "The service, that sends, every email", shape: "square" },
          { id: "C", label: "Short\ntwo lines", shape: "square" },
          { id: "D", label: " ", shape: "square" },
        ],
        edges: [{ from: "A", to: "B", label: "x".repeat(30), arrow: "plain" }],
        subgraphs: [
          { id: "G", title: "Everything that runs on the server", members: ["A"] },
          { id: "subGraph1", title: "", members: ["B"] },
        ],
      }),
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const { graph, notes } = result.value;
    expect(graph.title).toBe("word ".repeat(16).trim());
    expect(graph.nodes.map((n) => n.label)).toEqual([
      "KafkaListener",
      "The service, that sends",
      "Short\ntwo lines",
      "D",
    ]);
    expect(graph.edges[0]?.label).toBe("x".repeat(24));
    expect(graph.zones.map((z) => z.label)).toEqual(["Everything that runs on", "Group 2"]);
    expect(notes).toEqual([
      `title "${"word ".repeat(20).trim()}" is cut to "${"word ".repeat(16).trim()}"`,
      'node "A": its label "KafkaListener Reads each new message" is cut to "KafkaListener"',
      'node "B": its label "The service, that sends, every email" is cut to "The service, that sends"',
      'subgraph "G": its label "Everything that runs on the server" is cut to "Everything that runs on"',
      'subgraph "subGraph1" has no name, so it is "Group 2"',
      `edge A --> B: its label "${"x".repeat(30)}" is cut to "${"x".repeat(24)}"`,
    ]);
  });

  it("stands a node in a group for the group, when an arrow names the group", () => {
    const result = diagramToGraph(
      diagram({
        nodes: [
          { id: "user", label: "User", shape: "stadium" },
          { id: "Web", label: "Web", shape: null },
          { id: "proxy", label: "Proxy", shape: "square" },
          // Mermaid lists a group that is styled as a node too.
          { id: "tools", label: "tools", shape: null },
        ],
        edges: [
          { from: "user", to: "Web", arrow: "plain" },
          { from: "Web", to: "proxy", arrow: "plain" },
        ],
        subgraphs: [
          { id: "Web", title: "Web servers", members: ["proxy"] },
          { id: "tools", title: "Tools", members: [] },
        ],
      }),
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const { graph, notes } = result.value;
    expect(graph.nodes).toEqual([
      { id: "user", label: "User", kind: "actor" },
      { id: "web_2", label: "Web servers", kind: "service", zone: "web" },
      { id: "proxy", label: "Proxy", kind: "service", zone: "web" },
    ]);
    expect(graph.edges.map((e) => [e.from, e.to])).toEqual([
      ["user", "web_2"],
      ["web_2", "proxy"],
    ]);
    expect(notes).toEqual([
      'subgraph "Web": an arrow cannot join a zone, so a node in it, "Web servers", stands for it',
    ]);
  });

  it("refuses a diagram that is not a flowchart, naming the line that says what it is", () => {
    expect(diagramToGraph(diagram({ type: "sequence" }), { declaredAt: 4 })).toEqual({
      ok: false,
      errors: [
        {
          path: "line 4",
          message: "a sequence diagram: only a flowchart (or graph) becomes the graph",
        },
      ],
    });
  });
});

describe("sourceLine", () => {
  it("counts back the front matter and directives Mermaid takes out before it counts lines", () => {
    const text = [
      "---",
      "title: X",
      "---",
      "%%{init: {}}%%",
      "flowchart LR",
      "  a --> b",
      "  b -->",
    ].join("\n");
    // Mermaid reads "flowchart LR" as its line 1 and "  b -->" as its line 3.
    expect(sourceLine(text, 1)).toBe(5);
    expect(sourceLine(text, 3)).toBe(7);
    expect(sourceLine("flowchart LR\n  a --> b", 2)).toBe(2);
  });

  it("finds the line that declares the diagram", () => {
    expect(
      declarationLine("---\ntitle: X\n---\n\n%% a comment\nsequenceDiagram\n  a->>b: hi"),
    ).toBe(6);
  });
});

describe("ignoredLines", () => {
  it("does not take ::: inside a quoted label for a class", () => {
    expect(ignoredLines('flowchart LR\n  a["x:::y"] --> b')).toEqual([]);
  });

  it("names the styling and links the graph does not keep, by line", () => {
    const text = [
      "flowchart LR",
      "  a --> b",
      "  style a fill:#f00",
      "  classDef hot fill:#f00",
      "  class a hot",
      "  b:::hot --> c",
      '  click a href "https://example.com"',
      "  linkStyle 0 stroke:red",
    ].join("\n");
    expect(ignoredLines(text)).toEqual([
      "line 3: style is not kept; colours come from the palette",
      "line 4: classDef is not kept; colours come from the palette",
      "line 5: class is not kept; colours come from the palette",
      "line 6: :::class is not kept; colours come from the palette",
      "line 7: click is not kept; the video has no links",
      "line 8: linkStyle is not kept; colours come from the palette",
    ]);
  });

  it("does not name the fills that are kept, only the styling that is not", () => {
    const lines = [
      ["  a --> b:::hot", null],
      ["  b --> c:::thick", ":::class"],
      ["  style a fill:#f00,stroke:#000", null],
      ["  style b stroke:#000", "style"],
      ["  style c fill:#fff !important", "style"],
      ["  style group fill:#f00", "style"],
      ["  classDef hot fill:#f00", null],
      ["  classDef thick stroke-width:4px", "classDef"],
      ["  classDef default fill:#eee", "classDef"],
      ["  class a,c hot", null],
      ["  class a thick", "class"],
      ["  class group hot", "class"],
      ["  linkStyle 0 stroke:red", "linkStyle"],
    ] as const;
    const text = lines.map(([line]) => line).join("\n");
    expect(ignoredLines(text, new Set(["a", "b"]))).toEqual(
      lines.flatMap(([, name], i) =>
        name ? [`line ${i + 1}: ${name} is not kept; colours come from the palette`] : [],
      ),
    );
  });
});
