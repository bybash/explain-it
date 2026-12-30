import { describe, expect, it } from "vitest";
import { fromMermaidDb } from "./mermaid-db.ts";

describe("fromMermaidDb", () => {
  it("reads Mermaid's flowchart database as a plain diagram, entity codes decoded", () => {
    expect(
      fromMermaidDb({
        type: "flowchart-v2",
        title: "",
        vertices: [
          {
            id: "a",
            text: "x ﬂ°quot¶ßyﬂ°quot¶ß ﬂ°lt¶ßbﬂ°gt¶ß ﬂ°°124¶ß ﬂ°°96¶ß ﬂ°°35¶ß ﬂ°amp¶ß z<br>w",
            type: "stadium",
            styles: [],
            classes: [],
          },
          { id: "b", text: "B", type: "square", styles: [], classes: [] },
          { id: "c", text: "c", type: null, styles: [], classes: [] },
        ],
        edges: [
          {
            id: "e1",
            start: "a",
            end: "b",
            text: "go",
            type: "arrow_point",
            stroke: "normal",
            isUserDefinedId: true,
          },
          {
            id: "L_a_b_0",
            start: "a",
            end: "b",
            text: "",
            type: "arrow_point",
            stroke: "dotted",
            isUserDefinedId: false,
          },
        ],
        subgraphs: [{ id: "zone", title: "Zone", nodes: ["b"] }],
        classes: [],
      }),
    ).toEqual({
      type: "flowchart",
      nodes: [
        { id: "a", label: 'x "y" <b> | ` # & z\nw', shape: "stadium" },
        { id: "b", label: "B", shape: "square" },
        { id: "c", label: "c", shape: null },
      ],
      edges: [
        { id: "e1", from: "a", to: "b", label: "go", arrow: "plain" },
        { from: "a", to: "b", arrow: "dotted" },
      ],
      subgraphs: [{ id: "zone", title: "Zone", members: ["b"] }],
    });
  });

  it("takes markup out of a label and writes an arrow in it as one character, but keeps what is escaped", () => {
    const label = (text: string) =>
      fromMermaidDb({
        type: "flowchart-v2",
        vertices: [{ id: "a", text, type: "square", styles: [], classes: [] }],
        edges: [],
        subgraphs: [],
        classes: [],
      }).nodes[0]?.label;
    expect(label("<b>Bold</b><br><span style='color:red'>x</span> &amp; y")).toBe("Bold\nx & y");
    // Mermaid gives an arrow as written, or as HTML when the label has a tag.
    expect(label("OUT_OF_STOCK -> 409")).toBe("OUT_OF_STOCK → 409");
    expect(label("OUT_OF_STOCK --&gt; 409")).toBe("OUT_OF_STOCK → 409");
    expect(label("Client <-> Server, a <--&gt; b")).toBe("Client ↔ Server, a ↔ b");
    expect(label("<h3>Title</h3><kbd>K</kbd> 1 < 2 > 0")).toBe("TitleK 1 < 2 > 0");
    // The generator escapes these, so a saved label comes back as it was.
    expect(label("ﬂ°lt¶ßbﬂ°gt¶ß -ﬂ°gt¶ß ﬂ°lt¶ßbrﬂ°gt¶ß")).toBe("<b> -> <br>");
  });

  it("names every kind of link Mermaid draws", () => {
    const arrows = [
      ["arrow_point", "normal"],
      ["arrow_point", "thick"],
      ["arrow_open", "invisible"],
      ["arrow_open", "normal"],
      ["arrow_cross", "normal"],
      ["arrow_circle", "normal"],
      ["double_arrow_point", "normal"],
      ["double_arrow_circle", "normal"],
    ].map(
      ([type = "", stroke = ""]) =>
        fromMermaidDb({
          type: "flowchart-v2",
          vertices: [],
          subgraphs: [],
          classes: [],
          edges: [
            { id: "x", start: "a", end: "b", text: "", type, stroke, isUserDefinedId: false },
          ],
        }).edges[0]?.arrow,
    );
    expect(arrows).toEqual([
      "plain",
      "thick",
      "invisible",
      "open",
      "cross",
      "circle",
      "both",
      "both",
    ]);
  });

  it("keeps the diagram title, and names other diagram types plainly", () => {
    const empty = { vertices: [], edges: [], subgraphs: [], classes: [] };
    expect(fromMermaidDb({ type: "flowchart-v2", title: "OAuth", ...empty }).title).toBe("OAuth");
    expect(fromMermaidDb({ type: "sequence", ...empty }).type).toBe("sequence");
  });
});
