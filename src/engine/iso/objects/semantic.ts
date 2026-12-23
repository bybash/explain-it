import {
  block,
  type Drawing,
  type Frame,
  type LocalPoint,
  line,
  type Mark,
  polygon,
} from "./marks.ts";
import type { SemanticObject } from "./select.ts";

/**
 * Upright faces lean back slightly, so their fronts still show from steep
 * angles. Each is drawn flat, x to the right and y down from the floor.
 */
const leanOf = ({ across, down, up }: Frame) => ({
  a: across,
  b: down * 0.68,
  c: -down * 0.26,
  d: up + down * 0.34,
});

/** An upright face `forward` of the object's middle and `raised` off the floor. */
const panel = (frame: Frame, forward: number, children: readonly Mark[], raised = 0): Mark => {
  const { a, b, c, d } = leanOf(frame);
  const x = -forward * frame.across;
  const y = forward * frame.down - raised * frame.up;
  return {
    tag: "g",
    attributes: { transform: `matrix(${a} ${b} ${c} ${d} ${x} ${y})` },
    children,
  };
};

type RectSize = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rx?: number;
};

const rect = ({ rx = 0, ...size }: RectSize, tint: number): Mark => ({
  tag: "rect",
  attributes: { ...size, rx },
  fill: tint,
});

const path = (d: string, tint?: number, width = 1.6): Mark => ({
  tag: "path",
  attributes: { d, "stroke-width": width },
  fill: tint ?? "none",
});

const disc = (cx: number, cy: number, r: number, tint: number): Mark => ({
  tag: "circle",
  attributes: { cx, cy, r },
  fill: tint,
});

const pin = (cx: number, cy: number, r: number, tint = 100): Mark => ({
  ...disc(cx, cy, r, tint),
  stroke: "none",
});

/** Every value from `from` up to `to`, `step` apart. */
const steps = (from: number, to: number, step: number): readonly number[] =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

/** An upright plate, its thickness drawn as close layers, with `details` on its front. */
const plate = (
  frame: Frame,
  size: { readonly width: number; readonly height: number; readonly radius: number },
  tint: number,
  details: readonly Mark[],
): readonly Mark[] => {
  const { width, height, radius } = size;
  const half = 3;
  const outline = { x: -width / 2, y: -height, width, height, rx: radius };
  return [
    ...steps(-half, half, 1.4).map((at) => panel(frame, at, [rect(outline, 56)])),
    panel(frame, half, [rect(outline, tint), ...details]),
  ];
};

const envelope = (frame: Frame): Drawing => ({
  marks: [
    panel(frame, -6, [path("M-30 0V-30L-3 -49Q0 -51 3 -49L30 -30V0Z", 50)]),
    ...steps(-5, 6, 1.5).map((at) =>
      panel(frame, at, [rect({ x: -30, y: -30, width: 60, height: 30, rx: 1 }, 54)]),
    ),
    panel(frame, 0, [
      rect({ x: -23, y: -46, width: 46, height: 44, rx: 2 }, 0),
      path("M-15 -39H11M-15 -33H15M-15 -27H5"),
    ]),
    panel(frame, 6, [
      path("M-30 0V-30L0 -10L30 -30V0Z", 28),
      path("M-30 0L-3 -17Q0 -19 3 -17L30 0Z", 6),
    ]),
  ],
});

const card = (frame: Frame): Drawing => ({
  marks: plate(frame, { width: 68, height: 43, radius: 5 }, 12, [
    rect({ x: -34, y: -35, width: 68, height: 7 }, 82),
    rect({ x: -26, y: -22, width: 14, height: 10, rx: 2 }, 40),
    path("M-26 -17H-12M-19 -22V-12M-25 -6H-15M-10 -6H1"),
    disc(18, -11, 5, 64),
    disc(24, -11, 5, 3),
  ]),
});

const appWindow = (frame: Frame): Drawing => ({
  marks: plate(frame, { width: 66, height: 48, radius: 4 }, 3, [
    path("M-33 -37H33"),
    ...[-26, -20, -14].map((x) => pin(x, -42.5, 1.6)),
    rect({ x: -26, y: -31, width: 16, height: 24, rx: 1 }, 26),
    rect({ x: -4, y: -31, width: 30, height: 10, rx: 1 }, 60),
    path("M-4 -15H25M-4 -9H16"),
  ]),
});

/** The two angle brackets and the slash of a code tag, standing up. */
const codeTag = (frame: Frame): Drawing => ({
  marks: steps(-5, 5, 1).map((at) => {
    const front = at === 5;
    return panel(frame, at, [
      ...[-1, 1].map(
        (side): Mark => ({
          tag: "g",
          attributes: { transform: `scale(${side} 1)` },
          children: [path("M11 -38L18 -44L36 -24L18 -4L11 -10L24 -24Z", front ? 10 : 56)],
        }),
      ),
      path("M4 -49H12L-4 0H-12Z", front ? 35 : 70),
    ]);
  }),
});

const disk = (frame: Frame): Drawing => {
  const { across, down, up } = frame;
  const lid = 17;
  return {
    marks: [
      ...block(frame, { halfWidth: 26, halfDepth: 21, bottom: 0, top: lid }),
      ...[-19, -13, -7, -1].map((x) => line(frame, [x, 21, 6], [x, 21, 11])),
      line(frame, [13, 21, 8], [19, 21, 8], 3),
      ...[16, 6, 2].map(
        (r): Mark => ({
          tag: "ellipse",
          attributes: { cx: 0, cy: -lid * up, rx: r, ry: (r * down) / across },
          fill: r === 6 ? 5 : 32,
        }),
      ),
      line(frame, [20, -13, lid + 1], [6, -4, lid + 1], 3),
    ],
  };
};

const magnifier = (frame: Frame): Drawing => ({
  marks: steps(-4, 4, 1).map((at) => {
    const front = at === 4;
    return panel(frame, at, [
      path("M3 -19L10 -26L30 -6Q33 -3 25 1Z", front ? 38 : 76),
      disc(-10, -36, 22, front ? 30 : 70),
      ...(front ? [disc(-10, -36, 16, 4), path("M-21 -38Q-19 -46 -12 -47", undefined, 2.5)] : []),
    ]);
  }),
});

const padlock = (frame: Frame): Drawing => {
  const height = 32;
  const half = 22;
  const depth = 10;
  const { a, b, c, d } = leanOf(frame);
  // One step from the middle to the front, along the floor, as the leaning face measures it.
  const forward = { x: -depth * frame.across, y: depth * frame.down };
  const area = a * d - b * c;
  const step = {
    x: (d * forward.x - c * forward.y) / area,
    y: (a * forward.y - b * forward.x) / area,
  };
  const corner = (x: number, y: number, side: 1 | -1): string =>
    `${x + side * step.x},${y + side * step.y}`;
  const [front, back] = [1, -1] as const;
  const lid = [
    corner(-half, -height, front),
    corner(half, -height, front),
    corner(half, -height, back),
    corner(-half, -height, back),
  ];
  const rightSide = [
    corner(half, -height, front),
    corner(half, -height, back),
    corner(half, 0, back),
    corner(half, 0, front),
  ];
  // Everything on the lid is drawn from its middle, so the shackle stands in its sockets.
  const shackle = ([width, tint]: readonly [number, number]): Mark => {
    const arch = path("M-13 -32V-45A13 13 0 0 1 13 -45V-32", undefined, width);
    return {
      ...arch,
      attributes: { ...arch.attributes, "stroke-linecap": "butt" },
      stroke: tint,
    };
  };
  const body = panel(frame, 0, [
    path(`M${lid.join("L")}Z`, 7),
    path(`M${rightSide.join("L")}Z`, 55),
    ...[-13, 13].map(
      (cx): Mark => ({
        tag: "ellipse",
        attributes: { cx, cy: -height, rx: 5.4, ry: 2.5 },
        fill: 64,
      }),
    ),
    shackle([9, 100]),
    shackle([5.5, 16]),
  ]);
  const face = panel(frame, depth, [
    rect({ x: -half, y: -height, width: 2 * half, height }, 21),
    pin(0, -19, 4),
    path("M0 -18V-10", undefined, 4),
  ]);
  return { marks: [body, face] };
};

const bell = ({ across, down, up }: Frame): Drawing => {
  const flat = (24 * down) / across;
  const height = 45 * up;
  return {
    gradient: {
      type: "linear",
      stops: [
        [0, 48],
        [0.3, 6],
        [1, 65],
      ],
    },
    marks: [
      disc(0, -49 * up, 5, 40),
      // The near lip hides the upper half of the clapper.
      disc(0, flat - 1, 5.5, 34),
      {
        tag: "path",
        attributes: {
          d: `M-24 -5C-13 -14 -25 ${-height} 0 ${-height}S13 -14 24 -5A24 ${flat} 0 0 1 -24 -5Z`,
        },
        fill: "gradient",
      },
      {
        tag: "path",
        attributes: { d: `M-24 -5a24 ${flat} 0 0 0 48 0v4a24 ${flat} 0 0 1 -48 0Z` },
        fill: 46,
      },
    ],
  };
};

const chip = (frame: Frame): Drawing => {
  const core: readonly LocalPoint[] = [
    [-9, -9, 15],
    [9, -9, 15],
    [9, 9, 15],
    [-9, 9, 15],
  ];
  return {
    marks: [
      ...[-15, -9, -3, 3, 9, 15].flatMap((at) => [
        line(frame, [-29, at, 3], [29, at, 3], 3, 95),
        line(frame, [at, -29, 3], [at, 29, 3], 3, 95),
      ]),
      ...block(frame, { halfWidth: 21, halfDepth: 21, bottom: 1, top: 11 }),
      ...block(frame, { halfWidth: 14, halfDepth: 14, bottom: 11, top: 15 }),
      polygon(frame, core, 36),
    ],
  };
};

/** The things an icon can show, each drawn from back to front. */
export const SEMANTIC_OBJECTS: Readonly<Record<SemanticObject, (frame: Frame) => Drawing>> = {
  envelope,
  card,
  window: appWindow,
  code: codeTag,
  disk,
  magnifier,
  padlock,
  bell,
  chip,
};
