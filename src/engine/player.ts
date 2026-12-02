import { convexHull } from "../checks/geometry.ts";
import type { Shape } from "../schema/checks.ts";
import { DEFAULT_CATEGORY } from "../schema/colours.ts";
import {
  ANGLE_ELEVATIONS,
  type Camera,
  type Config,
  drawnAngle,
  drawnCaptions,
  type LogoImages,
} from "../schema/config.ts";
import { orThrow } from "../schema/errors.ts";
import type { Graph } from "../schema/graph.ts";
import type { Layout } from "../schema/layout.ts";
import type { Narration } from "../schema/narration.ts";
import { FOLLOW, type Format, stageOf } from "../schema/stage.ts";
import type { Beat, Storyboard } from "../schema/storyboard.ts";
import {
  type BeatPlan,
  beatOptions,
  buildBeats,
  type CardPlan,
  type ScenePlan,
  sceneTarget,
  scoped,
} from "./beats/build.ts";
import {
  type LogoDrawing,
  type Poser,
  renderEndCard,
  renderLogoCard,
  renderLogoLayer,
  renderTitleCard,
} from "./cards/html.ts";
import { logoShowsOn } from "./cards/show.ts";
import { edgeRoutes } from "./edges/fallback.ts";
import { edgeGeometry } from "./edges/geometry.ts";
import { renderEdges } from "./edges/svg.ts";
import {
  beatSubjects,
  boxAround,
  followTweens,
  type Shot,
  shotOf,
  shotTarget,
  WHOLE_SCENE,
} from "./iso/follow.ts";
import { fitView, withCamera } from "./iso/frame.ts";
import { framingPoints, nodePoints } from "./iso/framing.ts";
import type { View } from "./iso/project.ts";
import { buildScene, type Scene } from "./iso/scene.ts";
import { renderScene } from "./iso/svg.ts";
import { nodeTarget, zoneTarget } from "./iso/tweens.ts";
import { type OverlayDrawing, renderOverlays } from "./overlays/html.ts";
import { progressTweens, renderProgress } from "./overlays/progress.ts";
import { type StageRegions, stageRegions } from "./overlays/regions.ts";
import { wrappedLines } from "./overlays/wrap.ts";
import { drawnShapes } from "./shapes.ts";
import { applyTheme, type FontFiles, loadFont } from "./theme/apply.ts";
import { fontFor } from "./theme/fonts.ts";
import type { ThemeMode } from "./theme/palettes.ts";
import { themeFor } from "./theme/theme.ts";
import { type State, type TweenSpec, timeline } from "./timeline.ts";

/** A project's files, already validated, and the theme mode to draw it in. */
export type PlayerInput = {
  readonly graph: Graph;
  readonly storyboard: Storyboard;
  readonly layout: Layout;
  readonly config: Config;
  readonly mode: ThemeMode;
  /** Where the bundled fonts are: the URL of `assets/fonts/`, or the files as data URLs. */
  readonly fonts: FontFiles;
  /** The logo's images, when the config has a logo. */
  readonly logo?: LogoImages;
  /** Measured narration by beat; lines without it are estimated. */
  readonly narration?: Narration;
};

/** What a page exposes as `__seek`, `__duration` and `__cues` (SPEC, Engine). */
export type Player = {
  readonly seek: (t: number) => void;
  readonly duration: number;
  readonly cues: readonly { readonly start: number; readonly end: number; readonly text: string }[];
  readonly plan: BeatPlan;
  /** What is drawn now, for the checks (see `shapes.ts`). */
  readonly shapes: () => Shape[];
};

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Draws a project into `frame` and returns the player that seeks it. The
 * theme and font go on the document, and the font is loaded before anything
 * is measured. Each scene gets its own layer, framed to its own nodes; the
 * beat builder's plan poses every layer from the timeline. This is the
 * browser edge that the dev page and the render page share.
 */
export const mountPlayer = async (frame: HTMLElement, input: PlayerInput): Promise<Player> => {
  const { graph, storyboard, layout, config, mode } = input;
  const theme = orThrow(themeFor(config.theme.palette, mode), "theme");
  const font = orThrow(fontFor(config.font), "font");
  applyTheme(document.documentElement, theme, font);
  const { format } = config.output;
  applyStage(document.documentElement, format);
  await loadFont(font, input.fonts);

  const logo: LogoDrawing | undefined =
    config.logo && input.logo
      ? { src: input.logo[mode], corner: config.logo.corner, show: config.logo.show, format }
      : undefined;
  const onEveryFrame = logo && logoShowsOn(logo.show, "frames") ? logo : undefined;
  const captions = drawnCaptions(config.captions, format);
  const elevation = ANGLE_ELEVATIONS[drawnAngle(config)];
  const sized = (lines: number) => stageRegions(captions, onEveryFrame?.corner, lines, format);
  const regions = withStepLines(sized(1), storyboard, font.family, sized);
  const routes = edgeRoutes(graph, layout);
  const plan = buildBeats(storyboard, graph, beatOptions(config, input.narration));
  frame.replaceChildren();
  // A vertical frame is too narrow for a whole scene to read, so its camera follows the beats (decision 064).
  const follow: Follow | undefined =
    format === "vertical"
      ? {
          beats: new Map(storyboard.scenes.flatMap((s) => s.beats.map((b) => [b.id, b] as const))),
          edgeEnds: new Map(graph.edges.map((e) => [e.id, [e.from, e.to] as const])),
        }
      : undefined;
  const scenes = plan.scenes.map((scene) =>
    drawScene(
      frame,
      {
        graph,
        layout,
        routes,
        plan,
        regions,
        cameras: config.camera ?? {},
        elevation,
        ...(follow ? { follow } : {}),
      },
      scene,
    ),
  );
  const posers = scenes.map((scene) => scene.pose);
  // Under the cards, which cover it while they show.
  const progress = regions.progress;
  if (progress) posers.push(renderProgress(frame, progress, plan.beats.length));
  for (const card of plan.cards) posers.push(drawCard(frame, card.id, config, logo));
  if (onEveryFrame) posers.push(renderLogoLayer(frame, onEveryFrame));
  await Promise.all([...frame.querySelectorAll("img")].map((img) => img.decode()));
  const tl = [
    ...plan.tweens,
    ...scenes.flatMap((scene) => scene.tweens),
    ...(progress ? progressTweens(plan.beats) : []),
  ]
    .reduce((builder, tween) => builder.add(tween), timeline())
    .build();
  return {
    seek: (t) => {
      const state = tl.seek(t);
      for (const pose of posers) pose(state);
    },
    duration: plan.duration,
    cues: plan.cues.map(({ start, end, text }) => ({ start, end, text })),
    plan,
    shapes: () => drawnShapes(frame, graph, follow ? regions.content : undefined),
  };
};

/**
 * Sizes the stage for the video's format: the CSS reads the frame's size from
 * these properties, and the cards their layout from `data-format`.
 */
const applyStage = (root: HTMLElement, format: Format): void => {
  const { width, height } = stageOf(format);
  root.style.setProperty("--stage-width", `${width}px`);
  root.style.setProperty("--stage-height", `${height}px`);
  root.dataset.format = format;
};

/** Draws one of the plan's cards; the plan only has a card the config can fill. */
const drawCard = (
  frame: HTMLElement,
  id: CardPlan["id"],
  config: Config,
  logo: LogoDrawing | undefined,
): Poser => {
  const missing = () => new Error(`the plan has a ${id} card the config cannot fill`);
  const { title, end } = config.cards ?? {};
  switch (id) {
    case "title":
    case "title-again":
      if (!title) throw missing();
      return renderTitleCard(frame, id, title, logo);
    case "end":
      if (!end) throw missing();
      return renderEndCard(frame, end, logo, config.output.format);
    case "logo":
      if (!logo) throw missing();
      return renderLogoCard(frame, logo.src);
  }
};

/**
 * The regions with a step band as tall as the longest step caption needs,
 * wrapped at the band's width in the video's font (decision 049); the font is
 * loaded first, so the measure is the one the page draws with.
 */
const withStepLines = (
  regions: StageRegions,
  storyboard: Storyboard,
  family: string,
  sized: (lines: number) => StageRegions,
): StageRegions => {
  const band = regions.step;
  if (!band) return regions;
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return regions;
  context.font = `700 ${regions.fonts.step}px "${family}"`;
  const measure = (text: string) => context.measureText(text).width;
  const needed = Math.max(
    1,
    ...storyboard.scenes.flatMap((scene) =>
      scene.beats.map((beat) => wrappedLines(beat.caption, band.width, measure)),
    ),
  );
  return needed === 1 ? regions : sized(needed);
};

type Drawing = {
  readonly graph: Graph;
  readonly layout: Layout;
  readonly routes: ReturnType<typeof edgeRoutes>;
  readonly plan: BeatPlan;
  readonly regions: StageRegions;
  /** Each scene's camera, by scene id (decision 044). */
  readonly cameras: Readonly<Record<string, Camera>>;
  /** The degrees the scenes are seen from, for an angle other than isometric (decision 047). */
  readonly elevation: number | undefined;
  /** What a camera that follows the beats needs, when there is one (decision 064). */
  readonly follow?: Follow;
};

/** The script's beats by id, and each edge's ends: what a camera that follows the beats looks at. */
type Follow = {
  readonly beats: ReadonlyMap<string, Beat>;
  readonly edgeEnds: ReadonlyMap<string, readonly [string, string]>;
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
    regions.content,
  );
  const view = withCamera({ ...fitted, elevation }, regions.content, cameras[scene.id]);
  return { view, shape: shapeAt(view) };
};

/**
 * Draws one scene on its own layer and returns the function that poses it,
 * with the tweens of its camera when it follows the beats.
 */
const drawScene = (
  frame: HTMLElement,
  drawing: Drawing,
  scene: ScenePlan,
): { readonly pose: (state: State) => void; readonly tweens: readonly TweenSpec[] } => {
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
    ? shotLayer(drawing.regions.content, drawing.regions.stage)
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
    boxes,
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
  // Callouts keep clear of edge label pills as well as boxes; the pills are already measured.
  const pills = [...stage.querySelectorAll<SVGGElement>(".edge-label")].map((pill) => {
    const { x, y, width, height } = pill.getBBox();
    return [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
    ];
  });
  const obstacles = [...occluders, ...pills];
  const onNodes = (o: OverlayDrawing) => o.kind === "callout" || o.kind === "badge";
  const applyOverlays = shot
    ? (() => {
        const bands = renderOverlays(
          overlayRoot,
          overlays.filter((o) => !onNodes(o)),
          drawing.regions,
          obstacles,
        );
        const cards = renderOverlays(
          cardRoot,
          overlays.filter(onNodes),
          drawing.regions,
          obstacles,
        );
        return (state: State) => {
          bands(state);
          cards(state);
        };
      })()
    : renderOverlays(overlayRoot, overlays, drawing.regions, obstacles);

  const follow = drawing.follow;
  const tweens =
    follow && shot
      ? followTweens(
          shotTarget(scene.id),
          sceneShots({
            drawing,
            follow,
            scene,
            view,
            cardRoot,
            stage,
            overlays,
            nodeAt: shapeOf,
            has: (id) => shapes.has(id),
          }),
        )
      : [];

  return {
    tweens,
    pose: (state) => {
      const opacity = state[sceneTarget(scene.id)]?.opacity ?? 1;
      layer.style.visibility = opacity > 0 ? "visible" : "hidden";
      layer.style.opacity = opacity.toFixed(3);
      if (opacity <= 0) return;
      if (shot) {
        const { zoom, x, y } = (state[shotTarget(scene.id)] as Shot | undefined) ?? WHOLE_SCENE;
        shot.inner.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${zoom.toFixed(4)})`;
      }
      applyNodes(state);
      applyEdges(state);
      applyOverlays(state);
    },
  };
};

/**
 * The shot's two layers: the outer one shows the scene from the content
 * area's top, faded in over `FOLLOW.fade` under the words, down to the
 * frame's bottom, under what Shorts lays over it, where it fades out over
 * `FOLLOW.tail`; the inner one is what the camera moves.
 */
const shotLayer = (content: StageRegions["content"], stage: StageRegions["stage"]) => {
  const outer = document.createElement("div");
  outer.className = "shot-window";
  const top = content.y;
  const mask = `linear-gradient(to bottom, transparent ${top}px, #000 ${top + FOLLOW.fade}px, #000 ${stage.height - FOLLOW.tail}px, transparent ${stage.height}px)`;
  outer.style.maskImage = mask;
  outer.style.setProperty("-webkit-mask-image", mask);
  const inner = document.createElement("div");
  inner.className = "shot";
  outer.append(inner);
  return { outer, inner };
};

/**
 * Each beat's shot (decision 064): what the beat is about, its nodes and
 * the cards on them while it plays, framed in the
 * content area; a beat about nothing in particular sees the scene whole. The
 * first shot holds from the scene's start.
 */
const sceneShots = ({
  drawing,
  follow,
  scene,
  view,
  cardRoot,
  stage,
  overlays,
  nodeAt,
  has,
}: {
  readonly drawing: Drawing;
  readonly follow: Follow;
  readonly scene: ScenePlan;
  readonly view: View;
  readonly cardRoot: HTMLElement;
  readonly stage: SVGSVGElement;
  readonly overlays: readonly OverlayDrawing[];
  readonly nodeAt: (id: string) => Scene["nodes"][number];
  readonly has: (id: string) => boolean;
}) => {
  const cardBoxes = new Map(
    [...cardRoot.querySelectorAll<HTMLElement>("[data-overlay]")].map((el) => [
      el.dataset.overlay ?? "",
      [
        { x: el.offsetLeft, y: el.offsetTop },
        { x: el.offsetLeft + el.offsetWidth, y: el.offsetTop + el.offsetHeight },
      ],
    ]),
  );
  const maxZoom = Math.min(FOLLOW.maxZoom, FOLLOW.maxScale / view.scale);
  return drawing.plan.beats
    .filter((b) => b.scene === scene.id)
    .map((b, i) => {
      const beat = follow.beats.get(b.id);
      const subjects = new Set((beat ? beatSubjects(beat, follow.edgeEnds) : []).filter(has));
      // Its nodes and their cards, not the routes it flows: a route that runs round the scene would
      // frame it whole, and the flow is between nodes the shot already holds. A flow's label is
      // framed too when it lies by those nodes, so it is not left at the edge of the shot.
      const nodes = [...subjects].flatMap((id) => nodePoints(nodeAt(id)));
      const near = nearBox(boxAround(nodes));
      const labels = (beat?.actions ?? []).flatMap((a) => {
        if (a.type !== "flow") return [];
        const pill = stage.querySelector<SVGGElement>(
          `.edge-label[data-id="${scoped(scene.id, a.edge)}"]`,
        );
        const box = pill?.getBBox();
        if (!box || !near(box.x + box.width / 2, box.y + box.height / 2)) return [];
        return [
          { x: box.x, y: box.y },
          { x: box.x + box.width, y: box.y + box.height },
        ];
      });
      const points = [
        ...nodes,
        ...labels,
        ...overlays.flatMap((o) =>
          (o.kind === "callout" || o.kind === "badge") &&
          subjects.has(o.nodeId) &&
          (o.shown === undefined || (o.shown.at < b.end && o.shown.until > b.start))
            ? (cardBoxes.get(o.id) ?? [])
            : [],
        ),
      ];
      const shot = shotOf(boxAround(points), drawing.regions.content, maxZoom);
      return { at: i === 0 ? scene.start : b.start, until: b.end, shot };
    });
};

/** Whether a point lies within a box grown by half its size on every side: near what it frames. */
const nearBox =
  (box: { x: number; y: number; width: number; height: number } | undefined) =>
  (x: number, y: number): boolean =>
    box !== undefined &&
    x >= box.x - box.width / 2 &&
    x <= box.x + box.width * 1.5 &&
    y >= box.y - box.height / 2 &&
    y <= box.y + box.height * 1.5;

/**
 * Puts the player on the page as `__seek`, `__duration` and `__cues`, for
 * capture, and `__captions(show)`, which hides the narration captions for
 * the clean video (SPEC, Rendering). For the checks: `__beats`, each beat's
 * scene and span, and `__shapes()`, what is drawn at the moment.
 */
export const expose = (player: Player): void => {
  Object.assign(window, {
    __seek: player.seek,
    __duration: player.duration,
    __cues: player.cues,
    __beats: player.plan.beats.map(({ id, scene, start, end }) => ({ id, scene, start, end })),
    __shapes: player.shapes,
    __captions: (show: boolean) => document.body.classList.toggle("without-narration", !show),
  });
};
