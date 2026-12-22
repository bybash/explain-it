import type { NodeShape } from "../../src/engine/iso/scene.ts";
import { lucideIcon } from "../../src/schema/icons.ts";
import type { Point } from "./semantic.ts";
import { semanticObject } from "./semantic.ts";
// Orthographic local coordinates. The two floor axes come from the engine.
export function drawNodeObject(
  box: SVGGElement,
  n: NodeShape,
  create: typeof import("./drawing.ts").create,
  id: string,
  basis: string,
) {
  const {
    width,
    depth,
    transform: [a, b, c, d, e, f],
  } = n.topContent;
  const X = e + (a * width + c * depth) / 2,
    Y = f + (b * width + d * depth) / 2;
  const floor = Y + (2 * b * width * n.box.h) / n.box.w;
  const thin = basis === "tile",
    bare = basis === "bare";
  const scale = width / n.box.w / (bare ? 21 : 24);
  const y = bare ? floor : thin ? floor - 3.5 * Math.sqrt(1 - b * b) * scale : Y;
  box.replaceChildren();
  const g = create(box, "g", {
    transform: `translate(${X} ${y}) scale(${scale})`,
    stroke: "var(--cat)",
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
    "stroke-width": 1.5,
  });
  const color = (p: number) => `color-mix(in srgb,var(--cat) ${p}%,var(--surface))`;
  const v = Math.sqrt(1 - (b / a) ** 2);
  const projectLocal = ([x, y, z]: Point): [number, number] => [(x - y) * a, (x + y) * b - z * v];
  const poly = (pts: Point[], p: number) =>
    create(g, "polygon", {
      points: pts.map((q) => projectLocal(q).join(",")).join(" "),
      style: "stroke:var(--cat);stroke-width:1.45",
      fill: color(p),
    });
  const line = (p: Point, q: Point, stroke = "var(--cat)", w = 1.5) => {
    const [x1, y1] = projectLocal(p),
      [x2, y2] = projectLocal(q);
    create(g, "line", { x1, y1, x2, y2, stroke, "stroke-width": w });
  };
  const cube = (r: number, t: number, z: number, h: number) => {
    poly(
      [
        [-r, t, z],
        [r, t, z],
        [r, t, h],
        [-r, t, h],
      ],
      23,
    );
    poly(
      [
        [r, t, z],
        [r, -t, z],
        [r, -t, h],
        [r, t, h],
      ],
      58,
    );
    poly(
      [
        [-r, -t, h],
        [r, -t, h],
        [r, t, h],
        [-r, t, h],
      ],
      5,
    );
  };
  if (thin) cube(34, 34, -3.5, 0);
  create(g, "ellipse", {
    cx: 3,
    cy: 2,
    rx: 31,
    ry: 21 * b,
    fill: "var(--cat)",
    opacity: 0.16,
    stroke: "none",
  });
  const gradient = (type: "linearGradient" | "radialGradient", stops: [number, number][]) => {
    const gr = create(g, type, {
      id,
      ...(type === "radialGradient" ? { cx: ".3", cy: ".23", r: ".76" } : {}),
    });
    for (const [offset, p] of stops) create(gr, "stop", { offset, "stop-color": color(p) });
    return `url(#${id})`;
  };
  if (
    (n.kind === "service" || n.kind === "external") &&
    semanticObject(n.icon, { g, create, a, b, v, color, cube, line, poly, gradient })
  )
    return;
  if (n.kind === "database") {
    const fill = gradient("linearGradient", [
      [0, 44],
      [0.24, 10],
      [0.67, 27],
      [1, 74],
    ]);
    for (const h of [0, 15, 30]) {
      const y = -v * h,
        r = (23 * b) / a,
        z = 13 * v;
      create(g, "path", {
        d: `M-23 ${y - z}v${z}a23 ${r} 0 0 0 46 0v-${z}`,
        fill,
      });
      create(g, "ellipse", { cx: 0, cy: y - z, rx: 23, ry: r, fill: color(7) });
      create(g, "circle", {
        cx: -12,
        cy: y - z / 2 + r * 0.84,
        r: 1.3,
        fill: "var(--cat)",
        stroke: "none",
      });
    }
  } else if (n.kind === "service") {
    for (const z of [0, 16, 32]) {
      cube(23, 21, z, z + 13);
      line([-15, 21, z + 6], [-5, 21, z + 6], "var(--cat)", 2.6);
      for (const x of [10, 15]) {
        const [cx, cy] = projectLocal([x, 21, z + 6]);
        create(g, "circle", { cx, cy, r: 1.55, stroke: "none", fill: "var(--cat)" });
      }
      for (let i = -10; i <= 10; i += 5) line([23, i, z + 4], [23, i, z + 9], color(94));
    }
    const size = 1.36;
    const stamp = create(g, "g", {
      transform: `matrix(${[a * size, b * size, c * size, d * size, 0, -45 * v - 24 * b * size]})`,
      fill: "none",
      "stroke-width": 2,
    });
    for (const [name, attrs] of lucideIcon(n.icon) ?? lucideIcon("server") ?? [])
      create(stamp, name as keyof SVGElementTagNameMap, attrs);
  } else if (n.kind === "actor") {
    const fill = gradient("radialGradient", [
      [0, 3],
      [0.55, 24],
      [1, 66],
    ]);
    create(g, "path", { d: `M-23 0C-23 -32 23 -32 23 0A23 ${15 * b} 0 0 1 -23 0Z`, fill });
    create(g, "circle", { cx: 0, cy: -34 * v, r: 13, fill });
  } else if (n.kind === "external") {
    const fill = gradient("radialGradient", [
      [0, 0],
      [0.6, 17],
      [1, 58],
    ]);
    const globe = create(g, "g", { transform: "translate(0 -25) rotate(17)" });
    create(globe, "circle", { r: 25, fill });
    create(globe, "ellipse", { rx: 12, ry: 25, fill: "none" });
    for (const flip of [1, -1])
      create(globe, "path", {
        transform: `scale(1 ${flip})`,
        d: "M-22 12Q0 5 22 12",
        fill: "none",
      });
    create(globe, "path", { d: "M0 -25V25M-25 0H25" });
  } else if (n.kind === "queue") {
    for (const x of [-22, 0, 22]) {
      const shift = ([i = 0, j = 0, h = 0]: number[]): Point => [i + x, j, h];
      poly(
        [
          [-9, 9, 0],
          [9, 9, 0],
          [9, 9, 19],
          [-9, 9, 19],
        ].map(shift),
        25,
      );
      poly(
        [
          [9, 9, 0],
          [9, -9, 0],
          [9, -9, 19],
          [9, 9, 19],
        ].map(shift),
        60,
      );
      poly(
        [
          [-9, -9, 19],
          [9, -9, 19],
          [9, 9, 19],
          [-9, 9, 19],
        ].map(shift),
        3,
      );
    }
  } else if (n.kind === "document") {
    for (const h of [3, 8, 13]) {
      cube(18, 25, h - 3, h);
      for (const y of [-5, 2, 9, 16]) line([-12, y, h], [y === 16 ? 1 : 11, y, h]);
    }
    poly(
      [
        [6, -25, 13],
        [18, -13, 13],
        [6, -13, 13],
      ],
      46,
    );
  } else if (n.kind === "decision") {
    const r = 30,
      h = 27;
    const pts: Point[] = [
      [-r, 5, h],
      [0, 5, 0],
      [r, 5, h],
      [0, 5, 2 * h],
    ];
    for (const i of [1, 2, 3]) {
      const a = pts[i],
        b = pts[(i + 1) % 4];
      if (!a || !b) continue;
      poly([a, b, [b[0], -5, b[2]], [a[0], -5, a[2]]], i === 1 ? 60 : 18);
    }
    poly(pts, 5);
    line([0, 5, 15], [0, 5, 26]);
    line([0, 5, 26], [-9, 5, 35]);
    line([0, 5, 26], [9, 5, 35]);
  }
}
