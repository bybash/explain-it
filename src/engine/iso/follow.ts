import type { Point, Rect } from "../../checks/geometry.ts";
import { FOLLOW, type ShotLimits } from "../../schema/stage.ts";
import type { Beat } from "../../schema/storyboard.ts";
import type { TweenSpec } from "../timeline.ts";

/**
 * Where the camera that follows the beats looks (decision 069): the scene,
 * drawn as fitted, scaled by `zoom` from the stage's corner and moved by
 * `x` and `y` pixels. The scene fitted whole is `WHOLE_SCENE`.
 */
export type Shot = { readonly zoom: number; readonly x: number; readonly y: number };

export const WHOLE_SCENE: Shot = { zoom: 1, x: 0, y: 0 };

/** The timeline target of a scene's shot. */
export const shotTarget = (scene: string): string => `shot:${scene}`;

/**
 * The nodes a beat is about: both ends of each edge it flows, and each node
 * it raises, highlights, labels or keeps in focus. A beat that only speaks
 * is about none, and is seen whole.
 */
export const beatSubjects = (
  beat: Beat,
  edgeEnds: ReadonlyMap<string, readonly [string, string]>,
): string[] => {
  const nodes = beat.actions.flatMap((action) => {
    switch (action.type) {
      case "flow":
        return [...(edgeEnds.get(action.edge) ?? [])];
      case "dim":
        return action.except;
      default:
        return [action.node];
    }
  });
  return [...new Set(nodes)];
};

/** The smallest box round the points, or none without any. */
export const boxAround = (points: readonly Point[]): Rect | undefined => {
  if (points.length === 0) return undefined;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};

/**
 * The shot that frames `subjects` (a box on the scene as fitted) in the
 * content area: as close as fills `fill` of it, never further out than
 * the scene fitted whole, nor closer than `maxZoom`; centred on them.
 */
export const shotOf = (
  subjects: Rect | undefined,
  content: Rect,
  maxZoom: number,
  fill: ShotLimits["fill"],
): Shot => {
  if (!subjects) return WHOLE_SCENE;
  const fits = Math.min(
    (content.width * fill.width) / Math.max(subjects.width, 1),
    (content.height * fill.height) / Math.max(subjects.height, 1),
  );
  const zoom = Math.max(1, Math.min(maxZoom, fits));
  if (zoom === 1) return WHOLE_SCENE;
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    zoom: round(zoom),
    x: round(content.x + content.width / 2 - zoom * (subjects.x + subjects.width / 2)),
    y: round(content.y + content.height / 2 - zoom * (subjects.y + subjects.height / 2)),
  };
};

/**
 * The tweens that move a scene's camera from shot to shot: it holds the
 * first from the scene's start, and moves to each next one as its beat
 * starts, over `FOLLOW.move` or half the beat, whichever is shorter.
 */
export const followTweens = (
  target: string,
  shots: readonly { readonly at: number; readonly until: number; readonly shot: Shot }[],
): TweenSpec[] =>
  shots.flatMap(({ at, until, shot }, i) => {
    const before = shots[i - 1]?.shot ?? shot;
    if (i > 0 && sameShot(before, shot)) return [];
    return [
      {
        target,
        from: before,
        to: shot,
        duration: i === 0 ? 0 : Math.min(FOLLOW.move, (until - at) / 2),
        ease: "inOutCubic",
        at,
      },
    ];
  });

const sameShot = (a: Shot, b: Shot) => a.zoom === b.zoom && a.x === b.x && a.y === b.y;

/** Fade a peripheral name as a unit before the moving camera cuts a word in half. */
export const nameOpacity = (box: Rect, shot: Shot, window: Rect, offsetY = 0): number => {
  const x = box.x * shot.zoom + shot.x - window.x;
  const y = (box.y + offsetY) * shot.zoom + shot.y - window.y;
  const room = Math.min(
    x,
    y,
    window.width - x - box.width * shot.zoom,
    window.height - y - box.height * shot.zoom,
  );
  return Math.min(1, Math.max(0, room / 12));
};
