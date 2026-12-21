// One scene drawn on its own layer: its nodes, edges and overlays, framed in the
// content area, and, in a vertical video, its camera (decision 069). The player
// draws each scene with `drawScene` and poses it from the timeline.
import { convexHull } from "../checks/geometry.ts";
import { DEFAULT_CATEGORY } from "../schema/colours.ts";
import type { Camera } from "../schema/config.ts";
import { orThrow } from "../schema/errors.ts";
import type { Graph } from "../schema/graph.ts";
import type { Layout } from "../schema/layout.ts";
import { type BeatPlan, type ScenePlan, sceneTarget, scoped } from "./beats/build.ts";
import type { edgeRoutes } from "./edges/fallback.ts";
import { edgeGeometry } from "./edges/geometry.ts";
import { renderEdges } from "./edges/svg.ts";
import { followTweens, nameOpacity, shotTarget } from "./iso/follow.ts";
import { fitView, withCamera } from "./iso/frame.ts";
import { framingPoints, nodePoints } from "./iso/framing.ts";
import { nameRegion, rectangle } from "./iso/names.ts";
import type { View } from "./iso/project.ts";
import { buildScene, type Scene } from "./iso/scene.ts";
import { renderNames, renderScene } from "./iso/svg.ts";
import { nodeTarget, zoneTarget } from "./iso/tweens.ts";
import { type CaptionWriter, captionWriter } from "./overlays/caption.ts";
import { type OverlayDrawing, onNode, renderOverlays } from "./overlays/html.ts";
import type { StageRegions } from "./overlays/regions.ts";
import { type Follow, poseShot, sceneShots, shotLayer, shotNow } from "./shot.ts";
import type { State, TweenSpec } from "./timeline.ts";

const SVG_NS = "http://www.w3.org/2000/svg";

export type Drawing = {
  readonly graph: Graph;
  readonly layout: Layout;
  readonly routes: ReturnType<typeof edgeRoutes>;
  readonly plan: BeatPlan;
  readonly regions: StageRegions;
  /** Each scene's camera, by scene id (decision 044). */
  readonly cameras: Readonly<Record<string, Camera>>;
  /** The degrees the scenes are seen from, for an angle other than isometric (decision 047). */
  readonly elevation: number | undefined;
  /** What a camera that follows the beats looks at, when there is one (decision 069). */
  readonly follow?: Follow;
};

/** The graph cut down to one scene: its nodes, and the edges it flows. */
const sceneGraph = (graph: Graph, scene: ScenePlan): Graph => {
  const nodes = new Set(scene.nodes);
  const edges = new Set(scene.edges);
  return {
    ...graph,
    nodes: graph.nodes.filter((n) => nodes.has(n.id)),
    edges: graph.edges.filter((e) => edges.has(e.id)),
  };
};

/** Frames a scene's nodes, zones and routes into the content region. */
const framed = (
  { layout, routes, regions, cameras, elevation }: Drawing,
  scene: ScenePlan,
  cut: Graph,
): { view: View; shape: Scene } => {
  const positions = Object.fromEntries(
    scene.nodes.flatMap((id) => {
      const at = layout.positions[id];
      return at ? [[id, at]] : [];
    }),
  );
  const shapeAt = (view: View) => orThrow(buildScene(cut, positions, view), `scene ${scene.id}`);
  const unitView: View = { scale: 1, originX: 0, originY: 0, elevation };
  const unit = shapeAt(unitView);
  const fitted = fitView(
    framingPoints(
      unit,
      scene.edges.map((id) => routes[id] ?? []),
      unitView,
    ),
    nameRegion(regions.content),
  );
  const view = withCamera({ ...fitted, elevation }, regions.content, cameras[scene.id]);
  return { view, shape: shapeAt(view) };
};

/**
 * Draws one scene on its own layer and returns the function that poses it,
 * with the tweens of its camera when it follows the beats.
 */
export const drawScene = (
  frame: HTMLElement,
  drawing: Drawing,
  scene: ScenePlan,
): {
  readonly id: string;
  readonly caption: CaptionWriter;
  readonly pose: (state: State) => void;
  readonly tweens: readonly TweenSpec[];
} => {
  const layer = document.createElement("div");
  layer.className = "scene-layer";
  layer.dataset.scene = scene.id;
  const stage = document.createElementNS(SVG_NS, "svg");
  stage.setAttribute("class", "stage");
  stage.setAttribute(
    "viewBox",
    `0 0 ${drawing.regions.stage.width} ${drawing.regions.stage.height}`,
  );
  const overlayRoot = document.createElement("div");
  overlayRoot.className = "overlays";
  // With a camera that follows the beats, the scene and the cards on its nodes move together in a
  // shot, seen through the content area; the titles and captions stay where they are, above it.
  const shot = drawing.follow
    ? shotLayer(drawing.regions.content, drawing.regions.stage, drawing.follow.format)
    : undefined;
  const cardRoot = shot ? document.createElement("div") : overlayRoot;
  if (shot) {
    cardRoot.className = "overlays";
    shot.inner.append(stage, cardRoot);
    layer.append(shot.outer, overlayRoot);
  } else layer.append(stage, overlayRoot);
  frame.appendChild(layer);

  const cut = sceneGraph(drawing.graph, scene);
  const { view, shape } = framed(drawing, scene, cut);
  const applyNodes = renderScene(stage, shape, {
    node: (id) => nodeTarget(scoped(scene.id, id)),
    zone: (id) => zoneTarget(scoped(scene.id, id)),
  });

  const occluders = shape.nodes.flatMap((n) => [n.faces.top, n.faces.left, n.faces.right]);
  /** Each box's outline on screen: labels keep clear of them, and an edge stops at its target's. */
  const outlines = new Map(shape.nodes.map((n) => [n.id, convexHull(nodePoints(n))]));
  const boxes = [...outlines.values()];
  const lines = stage.querySelector<SVGGElement>(".edges");
  const labels = stage.querySelector<SVGGElement>(".edge-labels");
  if (!lines || !labels) throw new Error("missing edge layers");
  const { content, place, title, step } = drawing.regions;
  const obstacles = renderNames(
    stage,
    shape,
    boxes,
    shot
      ? {
          x: content.x + 14,
          y: content.y + 14,
          width: content.width - 28,
          height: content.height - 28,
        }
      : content,
    place === "bottom" && !shot ? [rectangle(title), ...(step ? [rectangle(step)] : [])] : [],
  );
  const applyEdges = renderEdges(
    { lines, labels },
    cut.edges.map((edge) => {
      const label = scene.edgeLabels[edge.id] ?? edge.label;
      return {
        id: scoped(scene.id, edge.id),
        geometry: edgeGeometry(
          drawing.routes[edge.id] ?? [],
          view,
          occluders,
          outlines.get(edge.to),
        ),
        ...(label === undefined ? {} : { label }),
        category: edge.category ?? DEFAULT_CATEGORY,
      };
    }),
    obstacles,
    drawing.regions.content,
  );

  const shapes = new Map(shape.nodes.map((n) => [n.id, n]));
  const shapeOf = (id: string) => {
    const node = shapes.get(id);
    if (!node) throw new Error(`no shape for node "${id}" in scene "${scene.id}"`);
    return node;
  };
  const overlays = drawing.plan.overlays
    .filter((o) => o.scene === scene.id)
    .map((o): OverlayDrawing => {
      const shown = { at: o.at, until: o.until };
      switch (o.kind) {
        case "callout": {
          const node = shapeOf(o.node);
          return {
            kind: "callout",
            id: o.id,
            shown,
            nodeId: o.node,
            node: node.faces,
            text: o.text,
            category: node.category,
            ...(o.title === undefined ? {} : { title: o.title }),
          };
        }
        case "badge":
          return {
            kind: "badge",
            id: o.id,
            shown,
            nodeId: o.node,
            node: shapeOf(o.node).faces,
            text: o.text,
            tone: o.tone,
          };
        case "list":
          return { kind: "list", id: o.id, shown, text: o.text, scene: o.scene, index: o.index };
        default:
          return { kind: o.kind, id: o.id, shown, text: o.text };
      }
    });
  for (const pill of stage.querySelectorAll<SVGGElement>(".edge-label")) {
    obstacles.push(rectangle(pill.getBBox()));
    if (shot) {
      // The camera fade multiplies the flow's own timeline opacity.
      const wrap = document.createElementNS(stage.namespaceURI, "g");
      wrap.setAttribute("class", "edge-heading");
      pill.replaceWith(wrap);
      wrap.append(pill);
    }
  }
  const caption = captionWriter(shape.nodes);
  const applyBands = renderOverlays(
    overlayRoot,
    shot ? overlays.filter((o) => !onNode(o.kind)) : overlays,
    drawing.regions,
    obstacles,
    caption,
  );
  const applyCards = shot
    ? renderOverlays(
        cardRoot,
        overlays.filter((o) => onNode(o.kind)),
        drawing.regions,
        obstacles,
      )
    : undefined;

  // Measure once, before the timeline starts. The zone's leader fades with its heading.
  const windowBounds =
    drawing.follow?.format === "vertical"
      ? {
          x: 0,
          y: content.y,
          width: drawing.regions.stage.width,
          height: drawing.regions.stage.height - content.y,
        }
      : content;
  const names = shot
    ? [...stage.querySelectorAll<SVGGElement>(".node-name,.zone-heading,.edge-heading")].map(
        (tag) => ({
          tag,
          owner: tag.closest<SVGGElement>(".node"),
          box: (tag.querySelector<SVGGElement>(".zone-name") ?? tag).getBBox(),
        }),
      )
    : [];
  const target = shotTarget(scene.id);
  const tweens =
    drawing.follow && shot
      ? followTweens(
          target,
          sceneShots({
            plan: drawing.plan,
            scene,
            follow: drawing.follow,
            manual: drawing.cameras[scene.id] !== undefined,
            content: drawing.regions.content,
            scale: view.scale,
            nodeAt: (id) => shapes.get(id),
            stage,
            cards: cardRoot,
            overlays,
          }),
        )
      : [];

  return {
    tweens,
    id: scene.id,
    caption,
    pose: (state) => {
      const opacity = state[sceneTarget(scene.id)]?.opacity ?? 1;
      layer.style.visibility = opacity > 0 ? "visible" : "hidden";
      layer.style.opacity = opacity.toFixed(3);
      if (opacity <= 0) return;
      applyNodes(state);
      if (shot) {
        const camera = shotNow(state, target);
        poseShot(shot.inner, camera);
        applyCards?.(state, (box) => nameOpacity(box, camera, windowBounds));
        for (const { tag, box, owner } of names) {
          // poseNode has just set the owner's translation for this exact frame.
          const offsetY = owner?.transform.baseVal.getItem(0).matrix.f ?? 0;
          tag.style.opacity = String(nameOpacity(box, camera, windowBounds, offsetY));
        }
      }
      applyEdges(state);
      applyBands(state);
    },
  };
};
