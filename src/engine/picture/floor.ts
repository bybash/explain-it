import { painted } from "./colour.ts";
import type { Pen } from "./pen.ts";

/** The floor's own grid, in pixels: fine enough for a close camera, and its steps stay two digits long. */
const FLOOR_GRID = 0.25;
/** How far outside the frame a dot may lie and still show its edge, in pixels. */
const DOT_ROOM = 4;

/** The parts of the floor the camera ever shows, each as left, top, right and bottom. */
const viewsOf = (el: Element, pen: Pen): readonly (readonly number[])[] => {
  const { width, height } = pen.stage;
  const shot = el.closest(".shot");
  if (!shot) return [[0, 0, width, height]];
  const views = new Map<string, readonly number[]>();
  for (const { matrix } of pen.samples.of(shot)) {
    const [zoom, , , , x, y] = matrix;
    const view = [-x, -y, width - x, height - y].map((v) => Math.round(v / zoom));
    views.set(view.join(" "), view);
  }
  return [...views.values()];
};

/**
 * The floor's many dots, as one path for each size and strength, each dot
 * written as the step from the one before. Those the camera never shows are
 * left out: the floor is the largest part of a picture.
 */
export const floorPicture = (el: Element, pen: Pen): string => {
  const views = viewsOf(el, pen);
  const shown = (x: number, y: number) =>
    views.some(
      ([left = 0, top = 0, right = 0, bottom = 0]) =>
        x > left - DOT_ROOM && x < right + DOT_ROOM && y > top - DOT_ROOM && y < bottom + DOT_ROOM,
    );
  const first = el.firstElementChild;
  if (!first) return "";
  const paths = new Map<string, { d: string; x: number; y: number }>();
  for (const dot of el.children) {
    const strength = Math.round(Number(dot.getAttribute("opacity")) * 8) / 8;
    const at = ["cx", "cy"].map((name) => Number(dot.getAttribute(name)));
    if (strength <= 0 || !shown(at[0] ?? 0, at[1] ?? 0)) continue;
    const key = ` stroke-width="${(2 * Number(dot.getAttribute("r"))) / FLOOR_GRID}" opacity="${strength}"`;
    const [x = 0, y = 0] = at.map((v) => Math.round(v / FLOOR_GRID));
    const path = paths.get(key) ?? { d: "", x: 0, y: 0 };
    const down = y - path.y;
    path.d += `m${x - path.x}${down < 0 ? "" : " "}${down}h0`;
    [path.x, path.y] = [x, y];
    paths.set(key, path);
  }
  const ink = painted("stroke", getComputedStyle(first).fill);
  const drawn = [...paths].map(([key, { d }]) => `<path${key} d="${d}"/>`).join("");
  return `<g transform="scale(${FLOOR_GRID})" fill="none"${ink} stroke-linecap="round">${drawn}</g>`;
};
