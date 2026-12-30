// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import type { GraphNode } from "../../schema/graph.ts";
import { buildScene, type Statuses } from "./scene.ts";
import { renderNames, renderScene } from "./svg.ts";
import { labelLines } from "./tag.ts";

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

  const stageOf = (nodes: readonly GraphNode[], status: Statuses = {}) => {
    const view = { scale: 40, originX: 400, originY: 300 };
    const positions = Object.fromEntries(nodes.map(({ id }, i) => [id, { x: i * 5, y: 0 }]));
    const scene = buildScene(
      { version: 1, title: "Test", nodes: [...nodes], edges: [], zones: [] },
      positions,
      view,
      status,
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

  it("says a node's status on its name tag, with room for both, and leaves the others as they were", () => {
    const nodes = [
      { id: "a", label: "Orders", kind: "database" },
      { id: "b", label: "Orders", kind: "database", icon: "package" },
      { id: "c", label: "Orders", kind: "database" },
    ] as const;
    const tags = (status: Statuses) => {
      const { svg, scene } = stageOf(nodes, status);
      renderNames(
        svg,
        scene,
        scene.nodes.map((n) => n.outline),
        { x: 0, y: 0, width: 1600, height: 900 },
      );
      return (id: string) => {
        const tag = node(svg, id)?.querySelector(".node-name");
        if (!tag) throw new Error(`no tag on ${id}`);
        return tag;
      };
    };
    const number = (el: Element | null, key: string) => Number(el?.getAttribute(key));
    const plain = tags({});
    const said = tags({ a: "changed", b: "proposed" });
    expect(said("c").outerHTML).toBe(plain("c").outerHTML);
    for (const [id, word] of [
      ["a", "Changed"],
      ["b", "Proposed"],
    ] as const) {
      const tag = said(id);
      expect(tag.querySelector(".tag-status text")?.textContent).toBe(word);
      expect(tag.querySelector(".label")?.textContent).toBe("Orders");
      const box = tag.querySelector("rect");
      const chip = tag.querySelector(".tag-status rect");
      expect(number(box, "width")).toBeGreaterThan(
        number(plain(id).querySelector("rect"), "width"),
      );
      // The word is inside the tag, and after the name.
      const [left, right] = [number(box, "x"), number(box, "x") + number(box, "width")];
      expect(number(chip, "x") + number(chip, "width")).toBeLessThan(right);
      const nameEnds = number(tag.querySelector(".label"), "x") + ("Orders".length * 10) / 2;
      expect(number(chip, "x")).toBeGreaterThan(nameEnds);
      expect(nameEnds).toBeGreaterThan(left);
    }
  });

  /** The boxes on a's name tag, and b's, as they are laid out between `walls`. */
  const boxesOf = (
    nodes: readonly GraphNode[],
    status: Statuses,
    walls: readonly (readonly [left: number, right: number])[] = [],
  ) => {
    const { svg, scene } = stageOf(nodes, status);
    renderNames(
      svg,
      scene,
      scene.nodes.map((n) => n.outline),
      { x: 0, y: 0, width: 1600, height: 900 },
      walls.map(([left, right]) => [
        { x: left, y: 0 },
        { x: right, y: 0 },
        { x: right, y: 900 },
        { x: left, y: 900 },
      ]),
    );
    const box = (id: string, selector: string) => {
      const el = node(svg, id)?.querySelector(`.node-name ${selector}`);
      const at = (key: string) => Number(el?.getAttribute(key));
      return {
        left: at("x"),
        right: at("x") + at("width"),
        top: at("y"),
        bottom: at("y") + at("height"),
      };
    };
    const name = Number(node(svg, "a")?.querySelector(".label")?.getAttribute("y"));
    const placed = node(svg, "a")?.querySelector(".tag-icon")?.getAttribute("transform");
    const icon = Number(placed?.match(/,([-0-9.]+)\)/)?.[1]);
    return {
      a: box("a", "> rect"),
      b: box("b", "> rect"),
      chip: box("a", ".tag-status rect"),
      name,
      icon,
    };
  };
  const email: GraphNode = { id: "a", label: "Email service", kind: "service" };

  it("puts a status under the name where there is no room beside it", () => {
    const wide = boxesOf([email], { a: "proposed" });
    expect(wide.chip.top).toBeLessThan(wide.name);
    // Room for the name alone, above the object and below it.
    const tight = boxesOf([email], { a: "proposed" }, [
      [0, 310],
      [505, 1600],
    ]);
    expect(tight.a.left).toBeGreaterThan(310);
    expect(tight.a.right).toBeLessThan(505);
    expect(tight.chip.top).toBeGreaterThan(tight.name);
    expect(tight.chip.bottom).toBeLessThan(tight.a.bottom);
    expect(tight.chip.left).toBeGreaterThan(tight.a.left);
    expect(tight.chip.right).toBeLessThan(tight.a.right);
    // A tag's icon stays level with the name, not with the whole tag.
    const level = (walls: readonly (readonly [number, number])[]) => {
      const { name, icon } = boxesOf(
        [{ ...email, kind: "database", icon: "package" }],
        { a: "proposed" },
        walls,
      );
      return icon - name;
    };
    expect(
      level([
        [0, 290],
        [525, 1600],
      ]),
    ).toBeCloseTo(level([]), 6);
  });

  it("gives the names without a status their places first, whatever the graph's order", () => {
    // Two on the same spot want the same place: the one without a status has it, as it would alone.
    const pay: GraphNode = { id: "b", label: "Email service", kind: "service" };
    const place = (status: Statuses) => {
      const { svg, scene } = stageOf([email, pay], status);
      const [first] = scene.nodes;
      if (!first) throw new Error("no node");
      renderNames(svg, scene, [first.outline, first.outline], {
        x: 0,
        y: 0,
        width: 1600,
        height: 900,
      });
      return (id: string) =>
        Number(node(svg, id)?.querySelector(".node-name rect")?.getAttribute("y"));
    };
    const plain = place({});
    const said = place({ a: "proposed" });
    expect(plain("a")).not.toBe(plain("b"));
    expect(said("b")).toBe(plain("a"));
  });
});
