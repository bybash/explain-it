// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { drawObject } from "./object-svg.ts";
import type { NodeObject } from "./objects/object.ts";

const SVG_NS = "http://www.w3.org/2000/svg";

const drawn = (object: Partial<NodeObject>, id = "ink"): Element => {
  const parent = document.createElementNS(SVG_NS, "g");
  drawObject(parent, { x: 100, y: 50, scale: 2, marks: [], ...object }, id);
  const root = parent.firstElementChild;
  if (!root) throw new Error("nothing drawn");
  return root;
};

describe("drawObject", () => {
  it("places the object and draws its marks in order, children inside their parent", () => {
    const root = drawn({
      marks: [
        { tag: "circle", attributes: { r: 4 } },
        {
          tag: "g",
          attributes: { transform: "scale(2)" },
          children: [{ tag: "path", attributes: { d: "M0 0H1", rx: undefined } }],
        },
      ],
    });
    expect(root.getAttribute("transform")).toBe("translate(100 50) scale(2)");
    expect([...root.children].map((el) => el.tagName)).toEqual(["circle", "g"]);
    const path = root.querySelector("g > path");
    expect(path?.getAttribute("d")).toBe("M0 0H1");
    expect(path?.hasAttribute("rx")).toBe(false);
  });

  it("paints tints with the node's colour and the theme's surface, never a fixed colour", () => {
    const root = drawn({
      marks: [{ tag: "circle", attributes: {}, fill: 40, stroke: "none" }],
    });
    const circle = root.querySelector("circle");
    expect(circle?.getAttribute("fill")).toBe("color-mix(in srgb,var(--cat) 40%,var(--surface))");
    expect(circle?.getAttribute("stroke")).toBe("none");
    expect(root.getAttribute("stroke")).toBe("var(--cat)");
  });

  it("keeps a fill that an icon's own drawing sets", () => {
    const root = drawn({ marks: [{ tag: "circle", attributes: { fill: "currentColor" } }] });
    expect(root.querySelector("circle")?.getAttribute("fill")).toBe("currentColor");
  });

  it("outlines polygons itself, over the page's style for a box's faces", () => {
    const root = drawn({
      marks: [{ tag: "polygon", attributes: { points: "0,0", "stroke-width": 3 }, stroke: 100 }],
    });
    const style = root.querySelector("polygon")?.getAttribute("style");
    expect(style).toContain("stroke-width:3");
    expect(style).toContain("stroke:var(--cat)");
  });

  it("lets a polygon inside an icon keep the icon's own line", () => {
    const root = drawn({
      marks: [
        {
          tag: "g",
          attributes: { "stroke-width": 2 },
          children: [{ tag: "polygon", attributes: { points: "0,0" } }],
        },
      ],
    });
    expect(root.querySelector("polygon")?.getAttribute("style")).toBe(
      "stroke:inherit;stroke-width:inherit",
    );
  });

  it("gives the gradient the caller's id, so two objects on a page never share one", () => {
    const object: Partial<NodeObject> = {
      gradient: {
        type: "linear",
        stops: [
          [0, 10],
          [1, 70],
        ],
      },
      marks: [{ tag: "circle", attributes: {}, fill: "gradient" }],
    };
    for (const id of ["login/app", "login/db"]) {
      const root = drawn(object, id);
      expect(root.querySelector("linearGradient")?.id).toBe(id);
      expect(root.querySelectorAll("stop")).toHaveLength(2);
      expect(root.querySelector("circle")?.getAttribute("fill")).toBe(`url("#${id}")`);
    }
    expect(drawn({}).querySelector("linearGradient, radialGradient")).toBeNull();
  });
});
