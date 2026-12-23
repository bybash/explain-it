import type { NodeKind } from "../../../schema/graph.ts";
import { LUCIDE_GRID, LUCIDE_STROKE, lucideIcon } from "../../../schema/icons.ts";
import { KIND_STYLES } from "../../theme/kinds.ts";
import {
  block,
  type Drawing,
  type Frame,
  LINE_WIDTH,
  type LocalPoint,
  line,
  type Mark,
  polygon,
  projectLocal,
} from "./marks.ts";

const actor = ({ down, up }: Frame): Drawing => ({
  gradient: {
    type: "radial",
    stops: [
      [0, 3],
      [0.55, 24],
      [1, 66],
    ],
  },
  marks: [
    {
      tag: "path",
      attributes: { d: `M-23 0C-23 -32 23 -32 23 0A23 ${15 * down} 0 0 1 -23 0Z` },
      fill: "gradient",
    },
    { tag: "circle", attributes: { cx: 0, cy: -34 * up, r: 13 }, fill: "gradient" },
  ],
});

/** A rack of three units with the node's icon lying on top, so it can stand for any service. */
const service = (frame: Frame, icon: string): Drawing => {
  const { across, down, up } = frame;
  const units = [0, 16, 32].flatMap((z): Mark[] => [
    ...block(frame, { halfWidth: 23, halfDepth: 21, bottom: z, top: z + 13 }),
    line(frame, [-15, 21, z + 6], [-5, 21, z + 6], 2.6),
    ...[10, 15].map((x): Mark => {
      const [cx, cy] = projectLocal(frame, [x, 21, z + 6]);
      return { tag: "circle", attributes: { cx, cy, r: 1.55 }, fill: 100, stroke: "none" };
    }),
    ...[-10, -5, 0, 5, 10].map((y) => line(frame, [23, y, z + 4], [23, y, z + 9], LINE_WIDTH, 94)),
  ]);
  const size = 1.36;
  const top = -45 * up - LUCIDE_GRID * down * size;
  const matrix = [across * size, down * size, -across * size, down * size, 0, top];
  const drawing = lucideIcon(icon) ?? lucideIcon(KIND_STYLES.service.icon) ?? [];
  const stamp: Mark = {
    tag: "g",
    attributes: { transform: `matrix(${matrix})`, "stroke-width": LUCIDE_STROKE },
    fill: "none",
    children: drawing.map(([tag, attributes]) => ({ tag, attributes })),
  };
  return { marks: units, stamp };
};

const database = ({ across, down, up }: Frame): Drawing => {
  const radius = 23;
  const flat = (radius * down) / across;
  const height = 13 * up;
  return {
    gradient: {
      type: "linear",
      stops: [
        [0, 44],
        [0.24, 10],
        [0.67, 27],
        [1, 74],
      ],
    },
    marks: [0, 15, 30].flatMap((z): Mark[] => {
      const bottom = -up * z;
      const top = bottom - height;
      return [
        {
          tag: "path",
          attributes: {
            d: `M-${radius} ${top}v${height}a${radius} ${flat} 0 0 0 ${2 * radius} 0v-${height}`,
          },
          fill: "gradient",
        },
        { tag: "ellipse", attributes: { cx: 0, cy: top, rx: radius, ry: flat }, fill: 7 },
        {
          tag: "circle",
          attributes: { cx: -12, cy: bottom - height / 2 + flat * 0.84, r: 1.3 },
          fill: 100,
          stroke: "none",
        },
      ];
    }),
  };
};

const queue = (frame: Frame): Drawing => ({
  marks: [-22, 0, 22].flatMap((x) =>
    block(
      frame,
      { halfWidth: 9, halfDepth: 9, bottom: 0, top: 19, x },
      { left: 25, right: 60, top: 3 },
    ),
  ),
});

/** Three sheets with lines of text; the top one has a folded corner. */
const sheets = (frame: Frame): Drawing => ({
  marks: [
    ...[3, 8, 13].flatMap((z): Mark[] => [
      ...block(frame, { halfWidth: 18, halfDepth: 25, bottom: z - 3, top: z }),
      ...[-5, 2, 9, 16].map((y) => line(frame, [-12, y, z], [y === 16 ? 1 : 11, y, z])),
    ]),
    polygon(
      frame,
      [
        [6, -25, 13],
        [18, -13, 13],
        [6, -13, 13],
      ],
      46,
    ),
  ],
});

/** A diamond standing on its corner, with a path that splits in two on its face. */
const decision = (frame: Frame): Drawing => {
  const half = 30;
  const middle = 27;
  const [west, bottom, east, top]: readonly LocalPoint[] = [
    [-half, 5, middle],
    [0, 5, 0],
    [half, 5, middle],
    [0, 5, 2 * middle],
  ] as const;
  const side = ([ax, , az]: LocalPoint, [bx, , bz]: LocalPoint, tint: number): Mark =>
    polygon(
      frame,
      [
        [ax, 5, az],
        [bx, 5, bz],
        [bx, -5, bz],
        [ax, -5, az],
      ],
      tint,
    );
  return {
    marks: [
      side(bottom, east, 60),
      side(east, top, 18),
      side(top, west, 18),
      polygon(frame, [west, bottom, east, top], 5),
      line(frame, [0, 5, 15], [0, 5, 26]),
      line(frame, [0, 5, 26], [-9, 5, 35]),
      line(frame, [0, 5, 26], [9, 5, 35]),
    ],
  };
};

/** A globe, tilted as the Earth is. */
const external = (): Drawing => ({
  gradient: {
    type: "radial",
    stops: [
      [0, 0],
      [0.6, 17],
      [1, 58],
    ],
  },
  marks: [
    {
      tag: "g",
      attributes: { transform: "translate(0 -25) rotate(17)" },
      children: [
        { tag: "circle", attributes: { r: 25 }, fill: "gradient" },
        { tag: "ellipse", attributes: { rx: 12, ry: 25 }, fill: "none" },
        ...[1, -1].map(
          (flip): Mark => ({
            tag: "path",
            attributes: { transform: `scale(1 ${flip})`, d: "M-22 12Q0 5 22 12" },
            fill: "none",
          }),
        ),
        { tag: "path", attributes: { d: "M0 -25V25M-25 0H25" } },
      ],
    },
  ],
});

/** The shape of each kind. A service shows its icon too, as it can be anything. */
export const KIND_OBJECTS: Readonly<Record<NodeKind, (frame: Frame, icon: string) => Drawing>> = {
  actor,
  service,
  database,
  queue,
  document: sheets,
  decision,
  external,
};
