import type { NodeKind } from "../../schema/graph.ts";

/** A place on the floor, in grid units. */
export type FloorSpot = { readonly x: number; readonly y: number };

/** A part of the floor, in grid units: its corner, width along x and depth along y. */
export type Footprint = FloorSpot & { readonly w: number; readonly d: number };

/**
 * What a node's position is the corner of: the box its kind had before the
 * objects (decision 108). Saved layouts and `at x y` hold such corners, so
 * these sizes never change; they only say where the node's middle is.
 */
const POSITION_BOXES: Readonly<Record<NodeKind, { readonly w: number; readonly d: number }>> = {
  actor: { w: 2.6, d: 2.4 },
  service: { w: 3, d: 2.6 },
  database: { w: 2.8, d: 2.6 },
  queue: { w: 3.4, d: 1.6 },
  document: { w: 2.4, d: 2.8 },
  decision: { w: 2.6, d: 2.6 },
  external: { w: 3, d: 2.6 },
};

/** Positions are snapped to multiples of this, in grid units. */
export const GRID = 0.5;

/** An object's own units in one grid unit, on its platform. */
export const UNITS_PER_GRID = 24;

/** The thin platform under every object, in the object's own units. */
export const PLATFORM = { half: 34, height: 3.5 };

const PLATFORM_SIZE = (2 * PLATFORM.half) / UNITS_PER_GRID;

/** The side of the square the layout keeps for a node: its platform, and a little air. */
export const ROOM = 3;

/** The middle of a node of `kind` whose position is `at`. */
export const centreOf = (kind: NodeKind, at: FloorSpot): FloorSpot => ({
  x: at.x + POSITION_BOXES[kind].w / 2,
  y: at.y + POSITION_BOXES[kind].d / 2,
});

/** The position that puts the middle of a node of `kind` at `centre`. */
export const positionOf = (kind: NodeKind, centre: FloorSpot): FloorSpot => ({
  x: centre.x - POSITION_BOXES[kind].w / 2,
  y: centre.y - POSITION_BOXES[kind].d / 2,
});

const square = (centre: FloorSpot, side: number): Footprint => ({
  x: centre.x - side / 2,
  y: centre.y - side / 2,
  w: side,
  d: side,
});

/** The floor the layout keeps for a node of `kind` placed at `at`. */
export const footprintOf = (kind: NodeKind, at: FloorSpot): Footprint =>
  square(centreOf(kind, at), ROOM);

/** The floor its platform covers, where connectors meet it. */
export const platformOf = (kind: NodeKind, at: FloorSpot): Footprint =>
  square(centreOf(kind, at), PLATFORM_SIZE);

/** How far a zone platform reaches beyond its members' room, in grid units. */
export const ZONE_MARGIN = 0.6;
