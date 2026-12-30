import type { ExcalidrawElement as Element } from "../schema/excalidraw.ts";

export type Point = { readonly x: number; readonly y: number };
export type Box = {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
};
/** An element and where it is. */
export type Placed = { readonly element: Element; readonly box: Box };

/** Where an element is; undefined when the file does not say. */
export const boxOf = ({ x, y, width, height }: Element): Box | undefined => {
  if (x === undefined || y === undefined || width === undefined || height === undefined) return;
  return {
    left: Math.min(x, x + width),
    top: Math.min(y, y + height),
    right: Math.max(x, x + width),
    bottom: Math.max(y, y + height),
  };
};

export const areaOf = (box: Box): number => (box.right - box.left) * (box.bottom - box.top);

export const middleOf = (box: Box): Point => ({
  x: (box.left + box.right) / 2,
  y: (box.top + box.bottom) / 2,
});

export const holdsPoint = (box: Box, { x, y }: Point): boolean =>
  x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;

export const holdsBox = (outer: Box, inner: Box): boolean =>
  areaOf(outer) > areaOf(inner) &&
  holdsPoint(outer, { x: inner.left, y: inner.top }) &&
  holdsPoint(outer, { x: inner.right, y: inner.bottom });

/** How far a point is from a box: 0 inside it. */
export const distanceTo = (box: Box, { x, y }: Point): number =>
  Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));

/** How far a point is from a box's border, from either side. */
export const distanceToBorder = (box: Box, point: Point): number =>
  holdsPoint(box, point)
    ? Math.min(point.x - box.left, box.right - point.x, point.y - box.top, box.bottom - point.y)
    : distanceTo(box, point);
