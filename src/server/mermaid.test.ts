import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseExplain } from "../explain/parse.ts";
import { writeExplain } from "../explain/write.ts";
import { graphToMermaid } from "../mermaid/generate.ts";
import {
  type Graph,
  MAX_NODE_LABEL,
  MERMAID_EDGE_KEYWORDS,
  MERMAID_KEYWORDS,
  NODE_KINDS,
  parseGraph,
} from "../schema/graph.ts";
import { mermaidToGraph } from "./mermaid.ts";

const examples = new URL("../../examples/", import.meta.url).pathname;
const fixtures = new URL("../mermaid/fixtures/", import.meta.url).pathname;

describe("mermaidToGraph, with the pinned mermaid", () => {
  it("reads every example's Mermaid back to the same graph", async () => {
    for (const { name } of readdirSync(examples, { withFileTypes: true }).filter((e) =>
      e.isDirectory(),
    )) {
      const read = parseGraph(JSON.parse(readFileSync(join(examples, name, "graph.json"), "utf8")));
      if (!read.ok) throw new Error(`examples/${name}/graph.json is invalid`);
      const { $schema: _, ...graph } = read.value;
      expect(await mermaidToGraph(graphToMermaid(read.value), read.value), name).toEqual({
        ok: true,
        value: { graph, notes: [] },
      });
    }
  });

  it("reads each fixture, and what it reads writes back and reads the same", async () => {
    const files = readdirSync(fixtures).filter((f) => f.endsWith(".mmd"));
    expect(files.length).toBeGreaterThanOrEqual(3);
    for (const file of files) {
      const first = await mermaidToGraph(readFileSync(join(fixtures, file), "utf8"));
      if (!first.ok) throw new Error(`${file}: ${JSON.stringify(first.errors)}`);
      const again = await mermaidToGraph(graphToMermaid(first.value.graph), first.value.graph);
      expect(again, file).toEqual({ ok: true, value: { graph: first.value.graph, notes: [] } });
    }
  });

  it("reads zones inside zones as zones of their own, and names it", async () => {
    const result = await mermaidToGraph(readFileSync(join(fixtures, "nested-zones.mmd"), "utf8"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.graph.nodes.map((n) => [n.id, n.zone ?? null])).toEqual([
      ["api", "vpc"],
      ["db", "vpc"],
      ["cdn", "cloud"],
      ["browser", null],
      ["cache", null],
    ]);
    expect(result.value.notes).toEqual([
      'subgraph "cloud": zones cannot nest, so "vpc" is a zone of its own',
    ]);
  });

  it("reads back every graph the generator writes, labels with Mermaid's own syntax included", async () => {
    const id = fc
      .stringMatching(/^[a-z][a-z0-9_]{0,7}$/)
      // Edge ids are e0, e1…; a node may not share one.
      .filter(
        (candidate) =>
          !(MERMAID_KEYWORDS as readonly string[]).includes(candidate) && !/^e\d+$/.test(candidate),
      );
    // Printable text with the characters Mermaid reads as syntax, trimmed as labels are.
    const label = fc
      .string({
        unit: fc.constantFrom(..."ab Z9#\"|<>`&;:()[]{}-_./'é→"),
        minLength: 1,
        maxLength: MAX_NODE_LABEL,
      })
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const graphs = fc
      .uniqueArray(id, { minLength: 1, maxLength: 8 })
      .chain((ids) =>
        fc.record({
          version: fc.constant(1 as const),
          title: fc.constant("Random"),
          nodes: fc.tuple(
            ...ids.map((nodeId, i) =>
              fc.record({
                id: fc.constant(nodeId),
                label,
                kind: fc.constantFrom(...NODE_KINDS),
                zone: fc.constant(i % 3 === 0 ? "zone_a" : undefined),
              }),
            ),
          ),
          edges: fc
            .array(fc.tuple(fc.constantFrom(...ids), fc.constantFrom(...ids), fc.option(label)), {
              maxLength: 6,
            })
            .map((list) =>
              list.map(([from, to, edgeLabel], i) =>
                edgeLabel === null
                  ? { id: `e${i}`, from, to }
                  : { id: `e${i}`, from, to, label: edgeLabel },
              ),
            ),
          zones: fc.constant([{ id: "zone_a", label: "Zone A" }]),
        }),
      )
      .map(
        (g): Graph => ({
          version: 1,
          title: "Random",
          nodes: g.nodes.map(({ zone, ...n }) => (zone ? { ...n, zone } : n)),
          edges: g.edges.map((e) => ({ ...e })),
          zones: [{ id: "zone_a", label: "Zone A" }],
        }),
      );
    await fc.assert(
      fc.asyncProperty(graphs, async (graph) => {
        // With the graph it came from, it comes back the same; without, in the generator's order.
        expect(await mermaidToGraph(graphToMermaid(graph), graph)).toEqual({
          ok: true,
          value: { graph, notes: [] },
        });
        const alone = await mermaidToGraph(graphToMermaid(graph));
        const byId = (g: Graph) => [...g.nodes].sort((a, b) => a.id.localeCompare(b.id));
        expect(alone.ok && byId(alone.value.graph)).toEqual(byId(graph));
      }),
      { numRuns: 60 },
    );
  }, 60_000);

  it("reads an edge named by any keyword the schema allows; the ones it refuses do break", async () => {
    const failed: string[] = [];
    for (const keyword of MERMAID_KEYWORDS) {
      const graph: Graph = {
        version: 1,
        title: "Keywords",
        nodes: [
          { id: "a", label: "A", kind: "service" },
          { id: "b", label: "B", kind: "service" },
        ],
        edges: [{ id: keyword, from: "a", to: "b" }],
        zones: [],
      };
      const back = await mermaidToGraph(graphToMermaid(graph), graph);
      if (!back.ok) failed.push(keyword);
      else expect(back.value.graph).toEqual(graph);
    }
    // Exactly the keywords that break an edge in Mermaid are the ones the schema refuses.
    expect(failed).toEqual([...MERMAID_EDGE_KEYWORDS]);
  });

  it("reads a diagram written by hand, keeping what fits and naming the rest", async () => {
    const text = readFileSync(
      new URL("../mermaid/fixtures/hand-written.mmd", import.meta.url),
      "utf8",
    );
    const result = await mermaidToGraph(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { graph, notes } = result.value;
    expect(graph.title).toBe("Checkout");
    expect(graph.nodes.map((n) => [n.id, n.label, n.kind, n.zone ?? null])).toEqual([
      ["shopper", "Shopper", "actor", null],
      ["cart", "Cart service", "service", "shop"],
      ["stock", "Stock DB", "database", "shop"],
      ["psp", "Payment provider", "external", null],
      ["hook", "Webhook", "document", null],
      ["orders", "Order queue", "queue", "shop"],
      ["ok", "Paid?", "decision", null],
    ]);
    expect(graph.edges.map((e) => [e.id, e.from, e.to, e.label ?? null])).toEqual([
      ["shopper_to_cart", "shopper", "cart", null],
      ["cart_to_stock", "cart", "stock", "reserve"],
      ["cart_to_psp", "cart", "psp", "pay #1"],
      ["psp_to_hook", "psp", "hook", null],
      ["hook_to_orders", "hook", "orders", null],
      ["orders_to_ok", "orders", "ok", null],
    ]);
    expect(graph.zones).toEqual([{ id: "shop", label: "Our shop" }]);
    expect(notes).toEqual([
      "line 18: click is not kept; the video has no links",
      "edge cart --> psp: a dotted line is drawn as a plain arrow",
      "edge hook --> orders: a thick line is drawn as a plain arrow",
    ]);
  });

  const fixture = (name: string) => mermaidToGraph(readFileSync(join(fixtures, name), "utf8"));

  it("reads a diagram with ids in capitals and long labels, as READMEs have them", async () => {
    const result = await fixture("capital-ids.mmd");
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const { graph, notes } = result.value;
    expect(graph.nodes.map((n) => [n.id, n.label, n.kind, n.zone ?? null])).toEqual([
      ["a", "OrderSubmissionStartup", "service", null],
      ["b", "InventoryReservationProv", "service", "backend"],
      ["c", "Is it in stock?", "decision", null],
      ["d", "Stock DB", "database", "backend"],
      ["end_1", "Refused\nTell the shopper", "service", null],
    ]);
    expect(graph.edges.map((e) => [e.from, e.to, e.label ?? null])).toEqual([
      ["a", "b", null],
      ["b", "c", null],
      ["c", "d", "the item is available in"],
      ["c", "end_1", "No"],
    ]);
    expect(graph.zones).toEqual([{ id: "backend", label: "Order handling and stock" }]);
    expect(notes).toEqual([
      "line 12: style is not kept; colours come from the palette",
      'node "A": its label "OrderSubmissionStartup Reads the settings" is cut to "OrderSubmissionStartup"',
      'node "B": its label "InventoryReservationProviderFactory" is cut to "InventoryReservationProv"',
      'subgraph "Backend": its label "Order handling and stock keeping" is cut to "Order handling and stock"',
      'edge C --> D: its label "the item is available in the warehouse" is cut to "the item is available in"',
    ]);
  });

  it("reads arrows to whole groups, and adds nothing for a group that is only styled", async () => {
    const result = await fixture("arrows-to-groups.mmd");
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const { graph } = result.value;
    const label = (id: string) => graph.nodes.find((n) => n.id === id)?.label;
    expect(graph.edges.map((e) => [label(e.from), label(e.to)])).toEqual([
      ["Browser", "Web servers"],
      ["Web servers", "App"],
      ["App", "Store"],
      ["Proxy", "Static files"],
    ]);
    const inZone = (id: string) => graph.nodes.filter((n) => n.zone === id).map((n) => n.label);
    expect(graph.zones.map((z) => [z.label, inZone(z.id).sort()])).toEqual([
      ["Web servers", ["Proxy", "Static files", "Web servers"]],
      ["App", ["API", "App"]],
      ["Store", ["Main DB", "Store"]],
      ["Tools", ["Linter"]],
    ]);
  });

  it("reads ids that are paths, and a label with an arrow in it as a block can hold it", async () => {
    const result = await fixture("paths-and-codes.mmd");
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const { graph } = result.value;
    expect(graph.nodes.map((n) => n.id)).toContain("features_shopping_basket_repository");
    expect(graph.nodes.at(-1)?.label).toBe("OUT_OF_STOCK → 409");
    const back = parseExplain(writeExplain({ graph }));
    expect(back.ok && back.value.graph).toEqual(graph);
  });

  it("reads the author's colours from styles and classes, and a plain name for its kind", async () => {
    const result = await fixture("author-colours.mmd");
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const { graph, notes } = result.value;
    expect(graph.nodes.map((n) => [n.label, n.kind, n.category ?? null])).toEqual([
      ["Visitor", "actor", null],
      ["Web app", "service", "c2"],
      ["Orders", "service", null],
      ["Search", "service", null],
      ["Redis", "database", "c3"],
      ["Orders archive", "service", "c3"],
      // White, and the default class, are no colour.
      ["Report", "service", null],
    ]);
    // Kept: the fills of B, E and F. Named: the rest of the styling, the default class included.
    expect(notes.map((note) => note.split(" is not kept")[0])).toEqual([
      "line 4: classDef",
      "line 5: classDef",
      "line 6: :::class",
      "line 14: style",
      "line 15: style",
      "line 16: linkStyle",
    ]);
  });

  it("takes one colour written two ways as one, and white as none", async () => {
    const result = await mermaidToGraph(
      "flowchart LR\n  A --> B --> C --> D\n  style A fill:#f00\n  style B fill:#FF0000 !important\n  style C fill:#fff!important",
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.value.graph.nodes.map((n) => n.category)).toEqual([
      "c1",
      "c1",
      undefined,
      undefined,
    ]);
  });

  it("leaves the colours and kinds of a graph that exists, and names the styling", async () => {
    const text = "flowchart LR\n  a[Redis] --> b[Web]";
    const previous = {
      version: 1 as const,
      title: "T",
      nodes: [
        { id: "a", label: "Redis", kind: "service" as const },
        { id: "b", label: "Web", kind: "service" as const },
      ],
      edges: [],
      zones: [],
    };
    const result = await mermaidToGraph(`${text}\n  style a fill:#f00`, previous);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.value.graph.nodes).toEqual(previous.nodes);
    expect(result.value.notes).toEqual([
      "line 3: style is not kept; colours come from the palette",
    ]);
  });

  it("colours a new diagram by its groups", async () => {
    const result = await fixture("arrows-to-groups.mmd");
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const { graph } = result.value;
    const zones = new Map(graph.zones.map((z) => [z.id, z.category]));
    expect([...zones.values()]).toEqual(["c2", "c3", "c4", "c5"]);
    for (const node of graph.nodes)
      expect(node.category, node.label).toBe(node.zone && zones.get(node.zone));
  });

  it("keeps a saved label as it is, whatever Mermaid would read in it", async () => {
    const labels = ["A &amp; B", "&lt;id&gt; & x", "x -> <b>y</b>", "a <-> b <br>"];
    const graph: Graph = {
      version: 1,
      title: "T",
      nodes: labels.map((label, i) => ({ id: `n${i}`, label, kind: "service" })),
      edges: [],
      zones: [],
    };
    expect(await mermaidToGraph(graphToMermaid(graph), graph)).toEqual({
      ok: true,
      value: { graph, notes: [] },
    });
  });

  it("names the line Mermaid cannot read, after front matter and directives too", async () => {
    const after = await mermaidToGraph(
      "---\ntitle: X\n---\n%%{init: {}}%%\nflowchart LR\n  a --> b\n  b -->\n",
    );
    expect(after.ok === false && after.errors[0]?.path).toBe("line 7");
  });

  it("keeps a node's kind when an edit names it without brackets", async () => {
    const result = await mermaidToGraph("flowchart LR\n  user --> app", {
      version: 1,
      title: "T",
      nodes: [
        { id: "user", label: "User", kind: "actor" },
        { id: "app", label: "App", kind: "database" },
      ],
      edges: [],
      zones: [],
    });
    expect(result.ok && result.value.graph.nodes.map((n) => n.kind)).toEqual(["actor", "database"]);
  });

  it("names the line Mermaid cannot read", async () => {
    const result = await mermaidToGraph("flowchart LR\n  a --> b\n  b -->\n");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.path).toBe("line 3");
  });

  it("refuses a diagram that is not a flowchart, and text that is no diagram", async () => {
    expect(await mermaidToGraph("sequenceDiagram\n  a->>b: hi\n")).toEqual({
      ok: false,
      errors: [
        {
          path: "line 1",
          message: "a sequence diagram: only a flowchart (or graph) becomes the graph",
        },
      ],
    });
    const none = await mermaidToGraph("hello there");
    expect(none.ok).toBe(false);
  });

  it("leaves the server's own globals alone", async () => {
    await mermaidToGraph("flowchart LR\n  a --> b");
    expect("window" in globalThis).toBe(false);
    expect("document" in globalThis).toBe(false);
  });
});
