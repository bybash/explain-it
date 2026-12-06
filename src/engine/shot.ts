import type { Point } from "../checks/geometry.ts";
import type { Graph } from "../schema/graph.ts";
import { FOLLOW } from "../schema/stage.ts";
import type { Beat, Storyboard } from "../schema/storyboard.ts";
import { type BeatPlan, type ScenePlan, scoped } from "./beats/build.ts";
import { beatSubjects, boxAround, type Shot, shotOf, WHOLE_SCENE } from "./iso/follow.ts";
import { nodePoints } from "./iso/framing.ts";
import type { NodeShape } from "./iso/scene.ts";
import type { OverlayDrawing } from "./overlays/html.ts";
import type { Rect } from "./overlays/regions.ts";
import type { State } from "./timeline.ts";

/**
 * What a camera that follows the beats looks at (decision 069): the script's
 * beats by id, and each edge's ends.
 */
export type Follow = {
  readonly beats: ReadonlyMap<string, Beat>;
  readonly edgeEnds: ReadonlyMap<string, readonly [string, string]>;
};

export const followOf = (storyboard: Storyboard, graph: Graph): Follow => ({
  beats: new Map(storyboard.scenes.flatMap((s) => s.beats.map((b) => [b.id, b] as const))),
  edgeEnds: new Map(graph.edges.map((e) => [e.id, [e.from, e.to] as const])),
});

/** The cards drawn on nodes, which move with the scene in a shot; the bands stay put above it. */
export const onNode = (overlay: OverlayDrawing): boolean =>
  overlay.kind === "callout" || overlay.kind === "badge";

/**
 * A scene's shot: `window` shows the scene through `content`, faded in and
 * out over `FOLLOW.fade` at its top and bottom, and `inner`, inside it, is
 * what the camera moves; the scene and its cards are drawn into `inner`.
 */
export const shotLayer = (content: Rect): { window: HTMLElement; inner: HTMLElement } => {
  const window = document.createElement("div");
  window.className = "shot-window";
  const top = content.y;
  const bottom = content.y + content.height;
  const mask = `linear-gradient(to bottom, transparent ${top}px, #000 ${top + FOLLOW.fade}px, #000 ${bottom - FOLLOW.fade}px, transparent ${bottom}px)`;
  window.style.maskImage = mask;
  window.style.setProperty("-webkit-mask-image", mask);
  const inner = document.createElement("div");
  inner.className = "shot";
  window.append(inner);
  return { window, inner };
};

/** Poses a shot from the timeline: the scene scaled from the stage's corner and moved. */
export const poseShot = (inner: HTMLElement, shot: Shot | undefined): void => {
  const { zoom, x, y } = shot ?? WHOLE_SCENE;
  inner.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${zoom.toFixed(4)})`;
};

/** Whether a point lies within a box grown by half its size on every side: near what it frames. */
const nearBox =
  (box: Rect | undefined) =>
  (p: Point): boolean =>
    box !== undefined &&
    p.x >= box.x - box.width / 2 &&
    p.x <= box.x + box.width * 1.5 &&
    p.y >= box.y - box.height / 2 &&
    p.y <= box.y + box.height * 1.5;

/** A drawn element's box, as two corners, in the stage's pixels before the shot moves it. */
const corners = (x: number, y: number, width: number, height: number): Point[] => [
  { x, y },
  { x: x + width, y: y + height },
];

/**
 * Each beat's shot in a scene (decision 069): what the beat is about, its
 * nodes and the cards on them while it plays, framed in `content`; a beat
 * about nothing in particular sees the scene whole. The first shot holds
 * from the scene's start. A flow's label is framed too when it lies by those
 * nodes, so it is not left at the shot's edge; the route itself is not, as a
 * route round the scene would frame it whole.
 */
export const sceneShots = ({
  plan,
  scene,
  follow,
  content,
  scale,
  nodeAt,
  stage,
  cards,
  overlays,
}: {
  readonly plan: BeatPlan;
  readonly scene: ScenePlan;
  readonly follow: Follow;
  readonly content: Rect;
  /** The scene's pixels per grid unit as fitted, which bounds how close the camera goes. */
  readonly scale: number;
  /** The scene's node, by id, when it is drawn in this scene. */
  readonly nodeAt: (id: string) => NodeShape | undefined;
  readonly stage: SVGSVGElement;
  /** The layer the cards on nodes are drawn in, by `data-overlay`. */
  readonly cards: HTMLElement;
  readonly overlays: readonly OverlayDrawing[];
}): readonly { readonly at: number; readonly until: number; readonly shot: Shot }[] => {
  const cardBoxes = new Map(
    [...cards.querySelectorAll<HTMLElement>("[data-overlay]")].map((el) => [
      el.dataset.overlay ?? "",
      corners(el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight),
    ]),
  );
  const maxZoom = Math.min(FOLLOW.maxZoom, FOLLOW.maxScale / scale);
  return plan.beats
    .filter((b) => b.scene === scene.id)
    .map((b, i) => {
      const beat = follow.beats.get(b.id);
      const subjects = new Set(
        (beat ? beatSubjects(beat, follow.edgeEnds) : []).filter((id) => nodeAt(id)),
      );
      const nodes = [...subjects].flatMap((id) => {
        const node = nodeAt(id);
        return node ? nodePoints(node) : [];
      });
      const near = nearBox(boxAround(nodes));
      const labels = (beat?.actions ?? []).flatMap((a) => {
        if (a.type !== "flow") return [];
        const box = stage
          .querySelector<SVGGElement>(`.edge-label[data-id="${scoped(scene.id, a.edge)}"]`)
          ?.getBBox();
        if (!box || !near({ x: box.x + box.width / 2, y: box.y + box.height / 2 })) return [];
        return corners(box.x, box.y, box.width, box.height);
      });
      const cardsShown = overlays.flatMap((o) =>
        onNode(o) &&
        "nodeId" in o &&
        subjects.has(o.nodeId) &&
        (o.shown === undefined || (o.shown.at < b.end && o.shown.until > b.start))
          ? (cardBoxes.get(o.id) ?? [])
          : [],
      );
      const shot = shotOf(boxAround([...nodes, ...labels, ...cardsShown]), content, maxZoom);
      return { at: i === 0 ? scene.start : b.start, until: b.end, shot };
    });
};

/** The shot the timeline has for a scene now. */
export const shotNow = (state: State, target: string): Shot | undefined =>
  state[target] as Shot | undefined;
