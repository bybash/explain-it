// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { edgeGeometry } from "../edges/geometry.ts";
import { type EdgeMoment, edgePicture } from "./edge.ts";
import { motionSheet } from "./keyframes.ts";
import { newDefs } from "./markup.ts";

const FPS = 30;
const LOOKS = { line: "", arrows: "", glow: "", core: "", wave: "", waveWidth: 4 };
/** Two straight stretches with a corner between them. */
const geometry = edgeGeometry(
  [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 12 },
  ],
  { scale: 12, originX: 300, originY: 100 },
  [],
);
const REST: EdgeMoment = { draw: 1, flow: 0, sent: 0, land: 0 };

const drawn = (moments: readonly EdgeMoment[], rest = 0, of = geometry, dashed = false) => {
  const sheet = motionSheet({ fps: FPS, seconds: moments.length / FPS + 1 });
  const defs = newDefs();
  const markup = edgePicture(
    { geometry: of, moments, rest, looks: LOOKS, dashed },
    { sheet, defs },
  );
  const root = document.createElement("div");
  root.innerHTML = `<svg><defs>${defs.markup()}</defs>${markup}</svg>`;
  const all = (selector: string) => [...root.querySelectorAll(selector)];
  return { all, css: sheet.css(), markup };
};
const number = (el: Element | undefined, name: string) => Number(el?.getAttribute(name));

/** The part of a line a dashed stroke covers, in pixels along it, as a browser paints it. */
const covered = (el: Element): [number, number] => {
  const [dash = 0, gap = 0] = (el.getAttribute("stroke-dasharray") ?? "").split(" ").map(Number);
  const start = -number(el, "stroke-dashoffset");
  // Dashes repeat every dash and gap: the one that reaches the line.
  const at = [start, start + dash + gap].find((s) => s + dash > 0) ?? 0;
  return [Math.max(0, at), Math.min(geometry.length, at + dash)];
};

describe("an edge in the picture", () => {
  it("covers the share of the line that is drawn", () => {
    const { all } = drawn(
      [0.2, 0.5, 1].map((draw) => ({ ...REST, draw })),
      1,
    );
    const [from, to] = covered(all("[data-part=line]")[0] as Element);
    expect(from).toBe(0);
    expect(to).toBeCloseTo(geometry.length / 2, 0);
  });

  it("runs every stroke of the pulse up to its head, none of it before the line starts", () => {
    for (const sent of [0.1, 0.5, 0.9]) {
      const { all } = drawn([{ ...REST, sent }]);
      const strokes = all("[data-part=pulse] polyline").map(covered);
      expect(strokes).toHaveLength(16);
      const tails = strokes.map(([from]) => from);
      for (const [, head] of strokes) expect(head).toBeCloseTo(sent * geometry.length, 0);
      expect(tails[0]).toBeCloseTo(Math.max(0, sent * geometry.length - 130), 0);
    }
  });

  it("runs the tail in as the pulse lands, and spreads the wave", () => {
    const { all } = drawn([{ ...REST, sent: 1, land: 0.5 }]);
    const [first] = all("[data-part=pulse] polyline").map(covered);
    expect(first?.[0]).toBeCloseTo(geometry.length - 65, 0);
    expect(first?.[1]).toBeCloseTo(geometry.length, 0);
    const wave = all("ellipse")[0];
    // Half way from 15 to 36 pixels, its line still 4 wide once scaled.
    const scale = Number(/scale\(([\d.]+)\)/.exec(wave?.getAttribute("transform") ?? "")?.[1]);
    expect(number(wave, "rx") * scale).toBeCloseTo(25.5, 1);
    expect(number(wave, "stroke-width") * scale).toBeCloseTo(4, 1);
    expect(number(wave, "opacity")).toBeCloseTo(0.5, 2);
  });

  it("leaves out a pulse, a wave or arrows that never show", () => {
    const { all } = drawn([REST, REST]);
    expect(all("[data-part=pulse]")).toHaveLength(0);
    expect(all("ellipse")).toHaveLength(0);
    expect(drawn([{ ...REST, draw: 0 }]).markup).toBe("");
  });

  it("moves the arrows of each stretch along it, clipped to it", () => {
    const moments = Array.from({ length: 61 }, (_, i) => ({ ...REST, flow: i * 1.2 }));
    const { all, css } = drawn(moments, 10);
    const stretches = all("[data-part=arrows] svg");
    expect(stretches).toHaveLength(2);
    const [first, second] = geometry.points.slice(1).map((b, i) => {
      const a = geometry.points[i] ?? b;
      return Math.hypot(b.x - a.x, b.y - a.y);
    });
    for (const [i, length] of [first, second].entries()) {
      const row = stretches[i];
      // One pixel over at each end, for the arrows' round tips.
      expect(number(row, "width")).toBeCloseTo((length ?? 0) + 2, 0);
      const path = row?.querySelector("path");
      const flow = Number(/translate\(([\d.]+)/.exec(path?.getAttribute("transform") ?? "")?.[1]);
      expect(flow).toBeCloseTo(12, 1);
      const before = i === 0 ? 0 : (first ?? 0);
      const middles = [...(path?.getAttribute("d") ?? "").matchAll(/M(-?[\d.]+)/g)].map(
        ([, x]) => Number(x) + 2 + flow + before,
      );
      // The engine's own places: every 28 pixels from 14, moved on by the flow.
      for (const at of middles) expect((((at - 14 - 12) % 28) + 28.2) % 28).toBeLessThan(0.5);
      const shown = middles.filter((at) => at > before && at < before + (length ?? 0));
      expect(shown.length).toBeGreaterThanOrEqual(Math.floor((length ?? 0) / 28));
      // Enough of them wait before the stretch for the last frame too.
      expect(Math.min(...middles) - flow + 72).toBeLessThanOrEqual(before + 28);
    }
    // A steady flow needs two keyframes, however long it is.
    expect(css.match(/translate\(/g)).toHaveLength(2);
  });

  it("uncovers the arrows as the line is drawn, and needs no mask when it already is", () => {
    const growing = drawn(
      [0, 0.5, 1].map((draw) => ({ ...REST, draw })),
      1,
    );
    expect(growing.all("mask")).toHaveLength(1);
    const [, to] = covered(growing.all("mask polyline")[0] as Element);
    expect(to).toBeLessThan(geometry.length / 2);
    expect(growing.all("[data-part=arrows]")[0]?.getAttribute("mask")).toBe(
      `url(#${growing.all("mask")[0]?.id})`,
    );
    expect(drawn([REST]).all("mask")).toHaveLength(0);
  });

  it("moves a proposed line's dashes with its arrows, and uncovers them as it is drawn (decision 132)", () => {
    const moments = Array.from({ length: 61 }, (_, i) => ({ ...REST, flow: i * 1.2 }));
    const { all, css } = drawn(moments, 10, geometry, true);
    const line = all("[data-part=line]")[0];
    expect(line?.getAttribute("stroke-dasharray")).toBe("18 10");
    // Its dashes' middles are where the engine has its arrows: every 28 pixels from 14, moved on by the flow.
    const middle = 9 - number(line, "stroke-dashoffset");
    expect((((middle - 14 - 12) % 28) + 28.2) % 28).toBeLessThan(0.5);
    // A steady flow needs two keyframes here as well, and Safari no offset below zero.
    const offsets = [...css.matchAll(/stroke-dashoffset:(-?[\d.]+)/g)].map(([, at]) => Number(at));
    expect(offsets).toHaveLength(2);
    expect((offsets[0] ?? 0) - (offsets[1] ?? 0)).toBeCloseTo(72, 0);
    expect(Math.min(...offsets)).toBeGreaterThanOrEqual(0);
    expect(all("mask")).toHaveLength(0);

    const growing = drawn(
      [0, 0.5, 1].map((draw) => ({ ...REST, draw })),
      1,
      geometry,
      true,
    );
    const mask = growing.all("[data-part=line]")[0]?.getAttribute("mask") ?? "";
    const uncovers = growing.all(`${mask.slice(4, -1)} polyline`)[0] as Element;
    expect(covered(uncovers)[1]).toBeCloseTo(geometry.length / 2, 0);
  });

  it("gives a short line its one still arrow, once it is drawn", () => {
    const short = edgeGeometry(
      [
        { x: 0, y: 0 },
        { x: 3, y: 0 },
      ],
      { scale: 12, originX: 0, originY: 0 },
      [],
    );
    const at = (rest: number) =>
      drawn(
        [0.5, 1, 1].map((draw, i) => ({ ...REST, draw, flow: i * 9 })),
        rest,
        short,
      );
    expect(at(0).all("[data-part=arrows]")[0]?.getAttribute("opacity")).toBe("0");
    const arrows = at(2).all("[data-part=arrows]")[0];
    expect(arrows?.getAttribute("opacity")).toBeNull();
    expect(arrows?.querySelector("path")?.getAttribute("d")?.match(/M/g)).toHaveLength(1);
  });
});
