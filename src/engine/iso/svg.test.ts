// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import type { GraphNode } from "../../schema/graph.ts";
import { buildScene } from "./scene.ts";
import { labelLines, renderNames, renderScene } from "./svg.ts";

/** A width a character, as a monospace font would measure it. */
const measure = (text: string) => text.length;

describe("labelLines", () => {
  it("keeps a label that fits on one line", () => {
    expect(labelLines("Web app", 10, measure)).toEqual(["Web app"]);
  });

  it("splits a long label in two where the longer line is shortest", () => {
    expect(labelLines("Deployment controller", 12, measure)).toEqual(["Deployment", "controller"]);
    expect(labelLines("The old ReplicaSet here", 14, measure)).toEqual([
      "The old",
      "ReplicaSet here",
    ]);
  });

  it("leaves one word on its line, for the font to shrink", () => {
    expect(labelLines("Authentication", 8, measure)).toEqual(["Authentication"]);
  });
});

describe("renderScene", () => {
  beforeAll(() => {
    // jsdom lays nothing out: every character is as wide as in a monospace font.
    Object.defineProperty(window.SVGElement.prototype, "getComputedTextLength", {
      configurable: true,
      value(this: SVGElement) {
        return (this.textContent?.length ?? 0) * 10;
      },
    });
  });

  const stageOf = (nodes: readonly GraphNode[]) => {
    const view = { scale: 40, originX: 400, originY: 300 };
    const positions = Object.fromEntries(nodes.map(({ id }, i) => [id, { x: i * 5, y: 0 }]));
    const scene = buildScene(
      { version: 1, title: "Test", nodes: [...nodes], edges: [], zones: [] },
      positions,
      view,
    );
    if (!scene.ok) throw new Error("no scene");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const style = document.createElement("style");
    style.textContent = "text { font-size: 20px }";
    document.body.replaceChildren(style, svg);
    const pose = renderScene(svg, scene.value, { node: (id) => id, zone: (id) => id });
    pose({});
    return { svg, scene: scene.value, pose };
  };
  const node = (svg: Element, id: string) => svg.querySelector(`.node[data-id="${id}"]`);

  it("draws each node as its object, with its outline for the checks and the keyboard", () => {
    const { svg, scene } = stageOf([
      { id: "db", label: "Orders", kind: "database" },
      { id: "mail", label: "Email", kind: "external", icon: "mail" },
    ]);
    expect(node(svg, "db")?.querySelectorAll("ellipse").length).toBeGreaterThan(3);
    expect(node(svg, "mail")?.querySelectorAll("rect").length).toBeGreaterThan(3);
    for (const { id, outline } of scene.nodes) {
      const drawn = node(svg, id)?.querySelector(".node-outline")?.getAttribute("points");
      expect(drawn?.split(" ")).toHaveLength(outline.length);
    }
  });

  it("moves the object and leaves its platform, name and outline where they are", () => {
    const { svg, pose } = stageOf([{ id: "db", label: "Orders", kind: "database" }]);
    const part = node(svg, "db");
    const object = part?.querySelector(".node-object");
    const atRest = object?.getAttribute("transform");
    pose({ db: { subject: 1 } });
    expect(object?.getAttribute("transform")).not.toBe(atRest);
    pose({ db: { subject: 1, press: 1 } });
    expect(object?.getAttribute("transform")).toBe(atRest);
    pose({ db: { shown: 0.4, subject: 1 } });
    // The whole part fades in with its platform, before the object.
    expect(part?.getAttribute("opacity")).toBe("0.400");
    expect(object?.getAttribute("opacity")).toBe("0.000");
    expect(part?.getAttribute("transform")).toBeNull();
    expect(part?.querySelector(".node-base")?.getAttribute("transform")).toBeNull();
  });

  it("draws a moment the same whatever was drawn before it", () => {
    const { svg, pose } = stageOf([{ id: "db", label: "Orders", kind: "database" }]);
    const moments = [
      {},
      { db: { shown: 0.7 } },
      { db: { subject: 1, press: 0.4 } },
      { db: { subject: 1, pulse: 0.5, dim: 0.3 } },
    ];
    const drawn = (state: (typeof moments)[number]) => {
      pose(state);
      return svg.innerHTML;
    };
    const forwards = moments.map(drawn);
    const backwards = moments.toReversed().map(drawn).reverse();
    expect(backwards).toEqual(forwards);
    expect(new Set(forwards).size).toBe(moments.length);
  });

  it("gives every gradient on the stage an id of its own", () => {
    const { svg } = stageOf([
      { id: "a", label: "A", kind: "database" },
      { id: "b", label: "B", kind: "database" },
      { id: "c", label: "C", kind: "actor" },
    ]);
    const ids = [...svg.querySelectorAll("linearGradient, radialGradient")].map((g) => g.id);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
  });

  it("puts an icon beside the name only when the object cannot show it, with room for both", () => {
    const { svg, scene } = stageOf([
      { id: "registry", label: "Registry", kind: "database", icon: "package" },
      { id: "database", label: "Database", kind: "database" },
    ]);
    const outlines = scene.nodes.map((n) => n.outline);
    renderNames(svg, scene, outlines, { x: 0, y: 0, width: 1600, height: 900 });
    const tag = (id: string) => node(svg, id)?.querySelector(".node-name");
    const width = (id: string) => Number(tag(id)?.querySelector("rect")?.getAttribute("width"));
    expect(tag("registry")?.querySelector(".tag-icon")).not.toBeNull();
    expect(tag("database")?.querySelector(".tag-icon")).toBeNull();
    expect(width("registry")).toBeGreaterThan(width("database") + 15);
  });
});
