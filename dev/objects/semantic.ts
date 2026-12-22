import type { create } from "./drawing.ts";

// The same object can belong to the app or to an external provider.
// Geometry follows the icon. The category colour stays with the node.
const aliases = new Map([
  ["mail", "mail"],
  ["mail-open", "mail"],
  ["credit-card", "card"],
  ["app-window", "window"],
  ["panels-top-left", "window"],
  ["code", "api"],
  ["code-xml", "api"],
  ["hard-drive", "disk"],
  ["search", "search"],
  ["lock", "lock"],
  ["lock-keyhole", "lock"],
  ["shield-check", "lock"],
  ["bell", "bell"],
  ["cpu", "chip"],
  ["brain-circuit", "chip"],
]);

export type Point = [number, number, number];
type Tools = {
  g: SVGGElement;
  create: typeof create;
  a: number;
  b: number;
  v: number;
  color: (p: number) => string;
  cube: (r: number, t: number, z: number, h: number) => void;
  line: (p: Point, q: Point, stroke?: string, w?: number) => void;
  poly: (pts: Point[], p: number) => void;
  gradient: (type: "linearGradient" | "radialGradient", stops: [number, number][]) => string;
};
export function semanticObject(icon: string, tools: Tools) {
  const shape = aliases.get(icon);
  if (!shape) return false;
  const { g, create, a, b, v, color, cube, line, poly } = tools;
  // Lean upright faces slightly back to expose the front at steep elevations.
  // Draw the rear first, then the sides, then the face and its details.
  const plane = new DOMMatrix([a, b * 0.68, -b * 0.26, v + b * 0.34, 0, 0]);
  const panel = (depth: number, z = 0) =>
    create(g, "g", {
      transform: `matrix(${plane.a} ${plane.b} ${plane.c} ${plane.d} ${-depth * a} ${depth * b - z * v})`,
    });
  const rect = (
    parent: Element,
    x: number,
    y: number,
    width: number,
    height: number,
    rx: number,
    tint: number,
  ) => create(parent, "rect", { x, y, width, height, rx, fill: color(tint) });
  const path = (parent: Element, d: string, tint?: number, weight = 1.6) =>
    create(parent, "path", {
      d,
      fill: tint === undefined ? "none" : color(tint),
      "stroke-width": weight,
    });
  const pin = (parent: Element, cx: number, cy: number, r: number, tint = 100) =>
    create(parent, "circle", { cx, cy, r, fill: color(tint), stroke: "none" });
  const slab = (
    width: number,
    height: number,
    depth: number,
    radius: number,
    tint: number,
    z = 0,
  ) => {
    for (let i = -depth; i < depth; i += 1.4)
      rect(panel(i, z), -width / 2, -height, width, height, radius, 56);
    const face = panel(depth, z);
    rect(face, -width / 2, -height, width, height, radius, tint);
    return face;
  };
  switch (shape) {
    case "mail": {
      const rear = panel(-6);
      path(rear, "M-30 0V-30L-3 -49Q0 -51 3 -49L30 -30V0Z", 50);
      for (let i = -5; i <= 6; i += 1.5) rect(panel(i), -30, -30, 60, 30, 1, 54);
      const page = panel(0);
      rect(page, -23, -46, 46, 44, 2, 0);
      path(page, "M-15 -39H11M-15 -33H15M-15 -27H5");
      const folds = panel(6);
      path(folds, "M-30 0V-30L0 -10L30 -30V0Z", 28);
      path(folds, "M-30 0L-3 -17Q0 -19 3 -17L30 0Z", 6);
      break;
    }
    case "card": {
      const face = slab(68, 43, 3, 5, 12);
      rect(face, -34, -35, 68, 7, 0, 82);
      rect(face, -26, -22, 14, 10, 2, 40);
      path(face, "M-26 -17H-12M-19 -22V-12M-25 -6H-15M-10 -6H1");
      for (const x of [18, 24])
        create(face, "circle", { cx: x, cy: -11, r: 5, fill: color(x === 18 ? 64 : 3) });
      break;
    }
    case "window": {
      const face = slab(66, 48, 3, 4, 3);
      path(face, "M-33 -37H33");
      for (const x of [-26, -20, -14]) pin(face, x, -42.5, 1.6);
      rect(face, -26, -31, 16, 24, 1, 26);
      rect(face, -4, -31, 30, 10, 1, 60);
      path(face, "M-4 -15H25M-4 -9H16");
      break;
    }
    case "api": {
      for (let i = -5; i <= 5; i++) {
        const face = panel(i);
        for (const side of [-1, 1]) {
          const half = create(face, "g", { transform: `scale(${side} 1)` });
          path(half, "M11 -38L18 -44L36 -24L18 -4L11 -10L24 -24Z", i === 5 ? 10 : 56);
        }
        path(face, "M4 -49H12L-4 0H-12Z", i === 5 ? 35 : 70);
      }
      break;
    }
    case "disk": {
      cube(26, 21, 0, 17);
      for (const x of [-19, -13, -7, -1]) line([x, 21, 6], [x, 21, 11]);
      line([13, 21, 8], [19, 21, 8], color(100), 3);
      for (const r of [16, 6, 2])
        create(g, "ellipse", {
          cx: 0,
          cy: -17 * v,
          rx: r,
          ry: (r * b) / a,
          fill: color(r === 6 ? 5 : 32),
        });
      line([20, -13, 18], [6, -4, 18], color(100), 3);
      break;
    }
    case "search": {
      for (let i = -4; i <= 4; i++) {
        const face = panel(i);
        path(face, "M3 -19L10 -26L30 -6Q33 -3 25 1Z", i === 4 ? 38 : 76);
        create(face, "circle", { cx: -10, cy: -36, r: 22, fill: color(i === 4 ? 30 : 70) });
        if (i === 4) {
          create(face, "circle", { cx: -10, cy: -36, r: 16, fill: color(4) });
          path(face, "M-21 -38Q-19 -46 -12 -47", undefined, 2.5);
        }
      }
      break;
    }
    case "lock": {
      // The shackle sits halfway between the front and back edges of the lid.
      const height = 32;
      const depth = 10;
      const body = panel(0);
      const half = 22;
      const shift = plane.inverse().transformPoint({ x: -depth * a, y: depth * b });
      const corner = (x: number, y: number, side: number) => [
        x + side * shift.x,
        y + side * shift.y,
      ];
      const frontLeft = corner(-half, -height, 1),
        frontRight = corner(half, -height, 1);
      const backRight = corner(half, -height, -1),
        backLeft = corner(-half, -height, -1);
      path(body, `M${frontLeft}L${frontRight}L${backRight}L${backLeft}Z`, 7);
      path(body, `M${frontRight}L${backRight}L${corner(half, 0, -1)}L${corner(half, 0, 1)}Z`, 55);
      const face = panel(depth);
      rect(face, -half, -height, 2 * half, height, 0, 21);
      for (const x of [-13, 13])
        create(body, "ellipse", { cx: x, cy: -height, rx: 5.4, ry: 2.5, fill: color(64) });
      for (const [width, p] of [
        [9, 100],
        [5.5, 16],
      ] as const) {
        const arch = path(body, "M-13 -32V-45A13 13 0 0 1 13 -45V-32", undefined, width);
        arch.setAttribute("stroke", color(p));
        arch.setAttribute("stroke-linecap", "butt");
      }
      pin(face, 0, -19, 4);
      path(face, "M0 -18V-10", undefined, 4);
      break;
    }
    case "bell": {
      const shade = tools.gradient("linearGradient", [
        [0, 48],
        [0.3, 6],
        [1, 65],
      ]);
      create(g, "circle", { cx: 0, cy: -49 * v, r: 5, fill: color(40) });
      const r = (24 * b) / a;
      const height = 45 * v;
      // The near lip hides the upper half of the clapper.
      create(g, "circle", { cx: 0, cy: r - 1, r: 5.5, fill: color(34) });
      create(g, "path", {
        d: `M-24 -5C-13 -14 -25 ${-height} 0 ${-height}S13 -14 24 -5A24 ${r} 0 0 1 -24 -5Z`,
        fill: shade,
      });
      create(g, "path", {
        d: `M-24 -5a24 ${r} 0 0 0 48 0v4a24 ${r} 0 0 1 -48 0Z`,
        fill: color(46),
      });
      break;
    }
    case "chip": {
      for (const i of [-15, -9, -3, 3, 9, 15]) {
        line([-29, i, 3], [29, i, 3], color(95), 3);
        line([i, -29, 3], [i, 29, 3], color(95), 3);
      }
      cube(21, 21, 1, 11);
      cube(14, 14, 11, 15);
      poly(
        [
          [-9, -9, 15],
          [9, -9, 15],
          [9, 9, 15],
          [-9, 9, 15],
        ],
        36,
      );
      break;
    }
  }
  return true;
}
