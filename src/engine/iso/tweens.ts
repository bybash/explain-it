import type { TweenSpec } from "../timeline.ts";

/** How long nodes take to change, in seconds, and how far they fade. */
export const NODE_TIMING = {
  appear: 0.6,
  /** A highlight swells for `swell` seconds, then settles for the rest. */
  highlight: 1.2,
  swell: 0.4,
  /**
   * A flow's pulse lands: the object goes down for `press` seconds and comes
   * back for `spring`. Together they fit the shortest pause after a beat, so
   * a paused step never shows an object half pressed.
   */
  press: 0.1,
  spring: 0.2,
  dim: 0.6,
  /** The opacity a dimmed node, zone, edge or overlay fades back to. */
  dimmed: 0.22,
  /** The opacity of what a beat is not about, when it dims nothing (16.3): quieter, still read. */
  quieted: 0.55,
} as const;

/** The timeline target that holds one node's state. */
export const nodeTarget = (id: string): string => `node:${id}`;

/** The timeline target that holds one zone platform's state: `shown`, as for a node. */
export const zoneTarget = (id: string): string => `zone:${id}`;

/** `shown`: 0 while hidden, 1 once it stands in the scene. */
export const appearTweens = (target: string, at: number): TweenSpec[] => [
  {
    target,
    from: { shown: 0 },
    to: { shown: 1 },
    duration: NODE_TIMING.appear,
    ease: "outCubic",
    at,
  },
];

/** `pulse`: swells from 0 to 1 and settles back to 0. */
export const highlightTweens = (target: string, at: number): TweenSpec[] => {
  const { highlight, swell } = NODE_TIMING;
  return [
    { target, from: { pulse: 0 }, to: { pulse: 1 }, duration: swell, ease: "outQuad", at },
    {
      target,
      from: { pulse: 1 },
      to: { pulse: 0 },
      duration: highlight - swell,
      ease: "inOutSine",
      at: at + swell,
    },
  ];
};

/** `press`: 1 while an arriving flow holds the object down on its platform. */
export const pressTweens = (target: string, at: number): TweenSpec[] => {
  const { press, spring } = NODE_TIMING;
  return [
    { target, from: { press: 0 }, to: { press: 1 }, duration: press, ease: "outQuad", at },
    {
      target,
      from: { press: 1 },
      to: { press: 0 },
      duration: spring,
      ease: "outCubic",
      at: at + press,
    },
  ];
};

/** How opaque a `dim` leaves what it fades: 1 in full colour, `NODE_TIMING.dimmed` faded back. */
export const dimOpacity = (dim: number | undefined): number =>
  1 - (dim ?? 0) * (1 - NODE_TIMING.dimmed);

/** The `dim` that leaves something this opaque: `dimOpacity` the other way round. */
export const dimFor = (opacity: number): number => (1 - opacity) / (1 - NODE_TIMING.dimmed);

/** The `dim` that leaves what a beat is not about at `NODE_TIMING.quieted`; its lines have `USED`. */
export const QUIET = dimFor(NODE_TIMING.quieted);

/** A property eased from one value to another as the focus changes, over `NODE_TIMING.dim`. */
const fade =
  (prop: "dim" | "subject") =>
  (target: string, at: number, from: number, to: number): TweenSpec[] => [
    {
      target,
      from: { [prop]: from },
      to: { [prop]: to },
      duration: NODE_TIMING.dim,
      ease: "inOutSine",
      at,
    },
  ];

/**
 * `dim` from one level to another: 0 in full colour, `QUIET` or `USED`
 * quieter, 1 faded back. Used on node, zone, edge and overlay targets alike.
 */
export const dimTweens = fade("dim");

/** `subject`: 1 while a beat is about the node, so its name tag is solid (16.3) and its object lifted; 0 otherwise. */
export const subjectTweens = fade("subject");
