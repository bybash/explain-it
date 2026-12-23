/** What the timeline says of a node at one moment (see `tweens.ts`); at rest when it says nothing. */
type NodeState = {
  readonly shown?: number;
  readonly subject?: number;
  readonly pulse?: number;
  readonly press?: number;
};

/** How a node's parts are drawn at one moment (decision 109). */
export type ObjectPose = {
  /** How opaque the platform is, and the object on it. */
  readonly platform: number;
  readonly object: number;
  /** How far the object is off its platform, in its own units. */
  readonly lift: number;
  /** The object's size, grown from the middle of its platform. */
  readonly scale: number;
};

/** How far an object lifts, in its own units: while a beat is about it, and more while highlighted. */
const LIFT = { subject: 3, highlight: 1.5 };

/** The highest an object ever is off its platform: names and cards keep clear of it there. */
export const MAX_LIFT = LIFT.subject + LIFT.highlight;

/** An appearing object starts at this share of its size, once its platform is this far shown. */
const APPEAR = { from: 0.7, after: 0.5 };

/**
 * Only the object moves: its platform, its shadow and the lines that meet
 * them stay on the floor. As a node appears its platform fades in and the
 * object grows up from it; an arriving flow presses it down to the platform.
 */
export const objectPose = ({
  shown = 1,
  subject = 0,
  pulse = 0,
  press = 0,
}: NodeState): ObjectPose => {
  const grown = Math.max(0, (shown - APPEAR.after) / (1 - APPEAR.after));
  return {
    platform: shown,
    object: grown,
    lift: (LIFT.subject * subject + LIFT.highlight * pulse) * (1 - press),
    scale: APPEAR.from + (1 - APPEAR.from) * grown,
  };
};
