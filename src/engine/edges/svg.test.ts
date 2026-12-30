// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import type { FloorPoint } from "../../schema/layout.ts";
import type { View } from "../iso/project.ts";
import { edgeTarget } from "./flow.ts";
import { edgeGeometry, pointList } from "./geometry.ts";
import { type EdgeDrawing, renderEdges } from "./svg.ts";

const SVG_NS = "http://www.w3.org/2000/svg";
const view: View = { scale: 10, originX: 100, originY: 50 };

beforeAll(() => {
  // jsdom lays nothing out; a label measures as a fixed box, as a font would give it.
  Object.defineProperty(window.SVGElement.prototype, "getBBox", {
    configurable: true,
    value: () => ({ x: 0, y: 0, width: 60, height: 14 }),
  });
  Object.defineProperty(window.SVGElement.prototype, "getComputedTextLength", {
    configurable: true,
    value: () => 40,
  });
});

/** One labelled edge, drawn into a fresh stage; returns its markup and the function that poses it. */
const stage = (
  route: readonly FloorPoint[] = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 10 },
  ],
  said: Pick<EdgeDrawing, "label" | "status"> = { label: "GET /login" },
) => {
  const svg = document.createElementNS(SVG_NS, "svg");
  const lines = document.createElementNS(SVG_NS, "g") as SVGGElement;
  const labels = document.createElementNS(SVG_NS, "g") as SVGGElement;
  svg.append(lines, labels);
  const geometry = edgeGeometry(route, view, []);
  const pose = renderEdges({ lines, labels }, [{ id: "login", geometry, category: "c1", ...said }]);
  return { pose, geometry, svg, markup: () => svg.innerHTML };
};

const target = edgeTarget("login");

describe("renderEdges", () => {
  it("draws a hidden edge the same however the player got there", () => {
    const seeked = stage();
    // Played to the end, then sought back to before the edge draws in.
    seeked.pose({
      [target]: { draw: 1, flow: 37, sent: 0.6, label: 1, dim: 1 },
    });
    seeked.pose({});
    const fresh = stage();
    fresh.pose({});
    expect(seeked.markup()).toBe(fresh.markup());
  });

  it("draws a half-drawn edge the same after a later moment as straight away", () => {
    const later = { [target]: { draw: 1, flow: 37, sent: 0.6, label: 1 } };
    const half = { [target]: { draw: 0.5, flow: 4 } };
    const seeked = stage();
    seeked.pose(later);
    seeked.pose(half);
    const fresh = stage();
    fresh.pose(half);
    expect(seeked.markup()).toBe(fresh.markup());
  });

  it("draws each moment of a flow the same in any order", () => {
    const moments = [
      {},
      { draw: 0.97 },
      { draw: 1, sent: 0.02 },
      { draw: 1, sent: 0.5, label: 1 },
      { draw: 1, sent: 1, land: 0.4, label: 1 },
      { draw: 1, sent: 1, land: 1, label: 1, dim: 0.3 },
    ];
    const { pose, markup } = stage();
    const drawn = (state: (typeof moments)[number]) => {
      pose({ [target]: state });
      return markup();
    };
    const forwards = moments.map(drawn);
    expect(moments.toReversed().map(drawn).reverse()).toEqual(forwards);
    expect(new Set(forwards).size).toBe(moments.length);
  });

  const attribute = (svg: Element, selector: string, name: string) =>
    svg.querySelector(selector)?.getAttribute(name);

  it("shows the pulse only while it travels or lands, its head where it has come to", () => {
    const { pose, svg, geometry } = stage();
    const head = (sent: number) => {
      pose({ [target]: { draw: 1, sent } });
      const points = attribute(svg, ".edge-pulse polyline", "points") ?? "";
      return Number(points.split(" ").at(-1)?.split(",")[0]);
    };
    const shown = (state: Record<string, number>) => {
      pose({ [target]: { draw: 1, ...state } });
      return attribute(svg, ".edge-pulse", "visibility") !== "hidden";
    };
    expect(shown({ sent: 0 })).toBe(false);
    expect(shown({ sent: 0.5 })).toBe(true);
    expect(shown({ sent: 1, land: 0.5 })).toBe(true);
    expect(shown({ sent: 1, land: 1 })).toBe(false);
    // The first run goes right on screen.
    expect(head(0.2)).toBeGreaterThan(head(0.1));
    expect(head(0.1)).toBeGreaterThan(geometry.points[0]?.x ?? Number.NaN);
  });

  it("runs its line from end to end, with nothing on its tip", () => {
    const { pose, svg, geometry } = stage();
    pose({ [target]: { draw: 1, sent: 1, land: 1 } });
    expect(attribute(svg, ".edge-line", "points")).toBe(pointList(geometry.points));
  });

  /** Each arrow as its three points: an arm's end, the tip, the other arm's end. */
  const arrowsOf = (svg: Element) =>
    (attribute(svg, ".edge-arrows", "d") ?? "")
      .split("M")
      .slice(1)
      .map((d) =>
        d.split("L").map((p) => {
          const [x = Number.NaN, y = Number.NaN] = p.split(" ").map(Number);
          return { x, y };
        }),
      );

  it("points every arrow the way the line runs there, and moves them on with the flow", () => {
    const { pose, svg, geometry } = stage();
    pose({ [target]: { draw: 1, flow: 0 } });
    const still = arrowsOf(svg);
    expect(still.length).toBeGreaterThan(3);
    const [, corner] = geometry.points;
    for (const [from, tip, to] of still) {
      if (!from || !tip || !to || !corner) throw new Error("an arrow has three points");
      const ahead = { x: tip.x - (from.x + to.x) / 2, y: tip.y - (from.y + to.y) / 2 };
      // Right and down to the corner, left and down after it.
      expect(ahead.x > 0).toBe(tip.y <= corner.y);
      expect(ahead.y).toBeGreaterThan(0);
    }
    pose({ [target]: { draw: 1, flow: 5 } });
    const moved = arrowsOf(svg);
    expect((moved[0]?.[1]?.x ?? 0) - (still[0]?.[1]?.x ?? 0)).toBeCloseTo(
      5 * Math.cos(Math.PI / 6),
      1,
    );
  });

  it.each([
    [
      "straight",
      [
        { x: 0, y: 0 },
        { x: 1.4, y: 0 },
      ],
    ],
    [
      "with a corner in its middle",
      [
        { x: 0, y: 0 },
        { x: 1.2, y: 0 },
        { x: 1.2, y: 1.2 },
      ],
    ],
  ])("shows the direction of a very short line at every moment: %s", (_, route) => {
    const { pose, svg } = stage(route);
    for (let flow = 0; flow < 60; flow += 1) {
      pose({ [target]: { draw: 1, flow } });
      expect(arrowsOf(svg).length, `flow ${flow}`).toBeGreaterThan(0);
    }
  });

  it("leaves its arrow out where a very short line has a corner in both of its places", () => {
    // Corners a half and three quarters of the way along.
    const { pose, svg } = stage([
      { x: 0, y: 0 },
      { x: 2.4, y: 0 },
      { x: 2.4, y: 1.2 },
      { x: 3.6, y: 1.2 },
    ]);
    pose({ [target]: { draw: 1 } });
    expect(attribute(svg, ".edge-arrows", "d")).toBe("");
  });

  describe("with a status (decision 132)", () => {
    const LINE = [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
    ];
    /** Where each dash is, from its start to its end, in pixels along a line of `length`. */
    const dashesOf = (svg: Element, length: number) => {
      const [solid = 0, gap = 0] = (attribute(svg, ".edge-line", "stroke-dasharray") ?? "")
        .split(" ")
        .map(Number);
      const from = -Number(attribute(svg, ".edge-line", "stroke-dashoffset"));
      const dashes: [number, number][] = [];
      for (let at = from; at < length; at += solid + gap) dashes.push([at, at + solid]);
      return dashes;
    };

    it.each([
      ["a long line", LINE],
      [
        "a short one",
        [
          { x: 0, y: 0 },
          { x: 3, y: 0 },
        ],
      ],
      [
        "a short one with a corner in its middle",
        [
          { x: 0, y: 0 },
          { x: 1.2, y: 0 },
          { x: 1.2, y: 1.2 },
        ],
      ],
    ])("keeps every arrow on a dash of a proposed line, however far it flows: %s", (_, route) => {
      const { pose, svg, geometry } = stage(route, { status: "proposed" });
      const [start] = geometry.points;
      for (let flow = 0; flow < 90; flow += 3.5) {
        pose({ [target]: { draw: 1, flow } });
        const dashes = dashesOf(svg, geometry.length);
        const arrows = arrowsOf(svg);
        expect(arrows.length).toBeGreaterThan(0);
        for (const [back, tip] of arrows) {
          if (!back || !tip || !start) throw new Error("an arrow has three points");
          // Along the line, which for these is straight up to its corner.
          const corner = geometry.points[1] ?? start;
          const before = tip.x <= corner.x + 0.01 && tip.y <= corner.y + 0.01;
          const along = before
            ? Math.hypot(tip.x - start.x, tip.y - start.y)
            : Math.hypot(corner.x - start.x, corner.y - start.y) +
              Math.hypot(tip.x - corner.x, tip.y - corner.y);
          expect(
            dashes.some(([from, to]) => from < along - 4 && along < to),
            `flow ${flow}: an arrow at ${along} is in a gap`,
          ).toBe(true);
        }
      }
    });

    it("draws the line of any other status whole", () => {
      for (const status of ["new", "changed", "removed"] as const) {
        const { pose, svg } = stage(LINE, { status });
        pose({ [target]: { draw: 1 } });
        expect(attribute(svg, ".edge-line", "stroke-dasharray")).toBeNull();
      }
    });

    it("says it after the label, inside the pill, and alone where there is no label", () => {
      const { svg } = stage(LINE, { label: "GET /login", status: "changed" });
      const number = (selector: string, name: string) => Number(attribute(svg, selector, name));
      expect([...svg.querySelectorAll(".edge-label text")].map((el) => el.textContent)).toEqual([
        "GET /login",
        "Changed",
      ]);
      const chip = number(".tag-status rect", "x");
      const end = chip + number(".tag-status rect", "width");
      // The label is 60 wide in jsdom, set by its middle.
      expect(number(".edge-label > text", "x") + 30).toBeLessThan(chip);
      expect(end).toBeLessThan(
        number(".edge-label > rect", "x") + number(".edge-label > rect", "width"),
      );
      const alone = stage(LINE, { status: "new" }).svg;
      expect([...alone.querySelectorAll(".edge-label text")].map((el) => el.textContent)).toEqual([
        "New",
      ]);
      expect(alone.querySelector(".edge-label > rect")).toBeNull();
      expect(stage(LINE, {}).svg.querySelector(".edge-label")).toBeNull();
    });
  });

  it("puts arrows only on the part of the line already drawn", () => {
    const { pose, svg, geometry } = stage();
    pose({ [target]: { draw: 0.4 } });
    const drawnTo = geometry.pointAt(0.4 * geometry.length).at.x;
    const arrows = arrowsOf(svg);
    expect(arrows.length).toBeGreaterThan(0);
    for (const arrow of arrows) for (const p of arrow) expect(p.x).toBeLessThan(drawnTo);
  });

  it("sends a wave over the floor as the pulse lands, gone once it has", () => {
    const { pose, svg } = stage();
    const wave = (land: number) => {
      pose({ [target]: { draw: 1, sent: 1, land } });
      return {
        shown: attribute(svg, ".edge-wave", "visibility") === "visible",
        ...Object.fromEntries(
          ["rx", "ry", "opacity"].map((name) => [name, Number(attribute(svg, ".edge-wave", name))]),
        ),
      } as { shown: boolean; rx: number; ry: number; opacity: number };
    };
    const [early, late] = [wave(0.2), wave(0.8)];
    expect(late.rx).toBeGreaterThan(early.rx);
    expect(late.opacity).toBeLessThan(early.opacity);
    // As flat as the floor is.
    expect(late.ry / late.rx).toBeCloseTo(Math.tan(Math.PI / 6), 2);
    expect([wave(0).shown, wave(1).shown]).toEqual([false, false]);
  });

  it("draws a line with no length without a broken number", () => {
    const svg = document.createElementNS(SVG_NS, "svg");
    const [lines, labels] = [0, 1].map(() =>
      svg.appendChild(document.createElementNS(SVG_NS, "g")),
    ) as [SVGGElement, SVGGElement];
    const still = edgeGeometry(
      [
        { x: 1, y: 1 },
        { x: 1, y: 1 },
      ],
      view,
      [],
    );
    const pose = renderEdges({ lines, labels }, [{ id: "e", geometry: still, category: "c1" }]);
    pose({ [edgeTarget("e")]: { draw: 1, sent: 0.5 } });
    expect(svg.innerHTML).not.toContain("NaN");
  });
});
