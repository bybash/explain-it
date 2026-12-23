import { dimFor, NODE_TIMING } from "../iso/tweens.ts";
import type { TweenSpec } from "../timeline.ts";

/**
 * How a `flow` plays, in seconds: the edge draws in, its label fades in near
 * the end of the draw-in, then a pulse travels from source to target and lands
 * there, while the arrows inside the line keep moving. The beat builder
 * (beats/build.ts) starts flows and decides how long the arrows keep moving.
 */
export const EDGE_TIMING = {
  draw: 0.9,
  /**
   * The label starts fading in this far into the draw-in, as a share of it:
   * late enough that the eased line is all but drawn, so it never shows ahead of it.
   */
  labelAt: 0.9,
  labelFade: 0.35,
  send: 1.1,
  /** The pulse runs in and sends out a wave while the receiver goes down and springs back. */
  land: NODE_TIMING.press + NODE_TIMING.spring,
  /** How fast the arrows move, in pixels per second. */
  arrowSpeed: 36,
  /** The opacity of a line a later beat is not about: above a node's, so the way so far can be followed. */
  used: 0.8,
} as const;

/** The `dim` that leaves a line at `EDGE_TIMING.used`. */
export const USED = dimFor(EDGE_TIMING.used);

/** The timeline target that holds one edge's state. */
export const edgeTarget = (id: string): string => `edge:${id}`;

/**
 * The tweens for one `flow`, on the edge's target:
 * - `draw`: the share of the path drawn, 0..1
 * - `label`: the label's opacity
 * - `sent`: the pulse's share of the way along
 * - `land`: 0 until it arrives, 1 once its tail has run in
 * - `flow`: how far the arrows have moved, in pixels
 */
export const flowTweens = (
  id: string,
  { at, flowFor }: { readonly at: number; readonly flowFor: number },
): TweenSpec[] => {
  const target = edgeTarget(id);
  const { draw, labelAt, labelFade, send, land, arrowSpeed } = EDGE_TIMING;
  const drawn = at + draw;
  return [
    { target, from: { draw: 0 }, to: { draw: 1 }, duration: draw, ease: "inOutCubic", at },
    {
      target,
      from: { label: 0 },
      to: { label: 1 },
      duration: labelFade,
      ease: "outQuad",
      at: at + draw * labelAt,
    },
    { target, from: { sent: 0 }, to: { sent: 1 }, duration: send, ease: "inOutSine", at: drawn },
    // An edge can flow again in its scene: until this pulse arrives, it has not landed.
    { target, from: { land: 0 }, to: { land: 0 }, duration: send, at: drawn },
    {
      target,
      from: { land: 0 },
      to: { land: 1 },
      duration: land,
      ease: "outQuad",
      at: drawn + send,
    },
    { target, from: { flow: 0 }, to: { flow: flowFor * arrowSpeed }, duration: flowFor, at: drawn },
  ];
};
