import { describe, expect, it } from "vitest";
import { orThrow } from "../schema/errors.ts";
import { type Graph, parseGraph } from "../schema/graph.ts";
import { sharedMermaid } from "./diagram.ts";

const graph = orThrow(
  parseGraph({
    version: 1,
    title: 'Sign in with "Google"',
    nodes: [
      { id: "user", label: "User", kind: "actor" },
      { id: "app", label: "Web app", kind: "service", zone: "backend" },
    ],
    edges: [
      { id: "open", from: "user", to: "app", label: "Opens" },
      { id: "back", from: "app", to: "user" },
    ],
    zones: [{ id: "backend", label: "Your app" }],
  }),
  "graph",
) satisfies Graph;

describe("sharedMermaid", () => {
  it("is a Mermaid block to paste into GitHub or Notion: titled, edges unnamed", () => {
    expect(sharedMermaid(graph).split("\n")).toEqual([
      "```mermaid",
      "---",
      'title: "Sign in with \\"Google\\""',
      "---",
      "flowchart LR",
      '  subgraph backend["Your app"]',
      '    app["Web app"]',
      "  end",
      '  user(["User"])',
      '  user -->|"Opens"| app',
      "  app --> user",
      "```",
      "",
    ]);
  });
});
