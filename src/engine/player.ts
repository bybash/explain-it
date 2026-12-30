import type { Shape } from "../schema/checks.ts";
import { ANGLE_ELEVATIONS, type Config, type LogoImages } from "../schema/config.ts";
import { orThrow } from "../schema/errors.ts";
import type { Graph } from "../schema/graph.ts";
import type { Layout } from "../schema/layout.ts";
import type { Narration } from "../schema/narration.ts";
import type { Notes } from "../schema/notes.ts";
import {
  CARD_LINES,
  CARD_SIZES,
  type Format,
  follows,
  SAFE_INSETS,
  stageOf,
} from "../schema/stage.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { type BeatPlan, beatOptions, buildBeats, type CardPlan } from "./beats/build.ts";
import {
  type LogoDrawing,
  type Poser,
  renderEndCard,
  renderLogoCard,
  renderLogoLayer,
  renderMarkLayer,
  renderTitleCard,
} from "./cards/html.ts";
import { closingCardOf, logoShowsOn } from "./cards/show.ts";
import { edgeRoutes } from "./edges/fallback.ts";
import type { EdgeGeometry } from "./edges/geometry.ts";
import type { CaptionWriter } from "./overlays/caption.ts";
import { progressTweens, renderProgress } from "./overlays/progress.ts";
import { type Rect, type StageRegions, stageRegions, subtitleBox } from "./overlays/regions.ts";
import { type Held, overlayTarget } from "./overlays/tweens.ts";
import { wrappedLines } from "./overlays/wrap.ts";
import { drawScene } from "./scene-layer.ts";
import { drawnShapes } from "./shapes.ts";
import { followOf } from "./shot.ts";
import { applyTheme, type FontFiles, loadFont } from "./theme/apply.ts";
import { fontFor } from "./theme/fonts.ts";
import type { ThemeMode } from "./theme/palettes.ts";
import { themeFor } from "./theme/theme.ts";
import { type State, timelineOf } from "./timeline.ts";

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
  /** The notes on its parts, for the status a node's tag and an edge's label say (decision 131). */
  readonly notes?: Pick<Notes, "status">;
  /**
   * Whether the layout keeps bands for the step and narration captions; true
   * unless the page shows them itself (the vertical interactive page,
   * decision 071). The layout alone: the plan keeps its cues, which the
   * page's subtitle reads, so the captions' config cannot be changed instead.
   */
  readonly captionBands?: boolean;
  /**
   * The element the theme's tokens and the stage's size go on: the document
   * by default, or the player's own root, so players on one page each keep
   * their own look (12.1).
   */
  readonly root?: HTMLElement;
};

/** What a page exposes as `__seek`, `__duration` and `__cues` (SPEC, Engine). */
export type Player = {
  /** `held` are overlays a page at rest shows past their time in the video (decision 126). */
  readonly seek: (t: number, held?: readonly Held[]) => void;
  /** The timeline's state at `t`, for the animated picture, which moves lines without redrawing them. */
  readonly stateAt: (t: number) => State;
  /** The way every scene's lines go, by their `data-id`. */
  readonly edges: ReadonlyMap<string, EdgeGeometry>;
  readonly duration: number;
  readonly cues: readonly { readonly start: number; readonly end: number; readonly text: string }[];
  readonly plan: BeatPlan;
  /** What is drawn now, for the checks (see `shapes.ts`). */
  readonly shapes: () => Shape[];
  /** Where a page shows the narration itself, on the stage, and its size in stage pixels (12.8). */
  readonly subtitle: {
    readonly box: Rect;
    readonly fontSize: number;
    readonly writers: ReadonlyMap<string, CaptionWriter>;
  };
};

/**
 * Draws a project into `frame` and returns the player that seeks it. The
 * theme and font go on the document (or `root`), and the font is loaded before anything
 * is measured. Each scene gets its own layer, framed to its own nodes; the
 * beat builder's plan poses every layer from the timeline. This is the
 * browser edge that the dev page and the render page share.
 */
export const mountPlayer = async (frame: HTMLElement, input: PlayerInput): Promise<Player> => {
  const { graph, storyboard, layout, config, mode } = input;
  const theme = orThrow(themeFor(config.theme.palette, mode), "theme");
  const font = orThrow(fontFor(config.font), "font");
  const root = input.root ?? document.documentElement;
  applyTheme(root, theme, font);
  const { format } = config.output;
  applyStage(root, format);
  await loadFont(font, input.fonts);

  const logo: LogoDrawing | undefined =
    config.logo && input.logo
      ? {
          src: input.logo[mode],
          corner: config.logo.corner,
          show: config.logo.show,
          align: config.logo.align,
          format,
        }
      : undefined;
  const onEveryFrame = logo && logoShowsOn(logo.show, "frames") ? logo : undefined;
  const captions = {
    ...config.captions,
    narration: config.captions.narration && input.captionBands !== false,
    step: config.captions.step && input.captionBands !== false,
  };
  const sized = (lines: number) =>
    stageRegions(format, captions, onEveryFrame?.corner, lines, config.logo?.align ?? "corner");
  const regions = withStepLines(sized(1), storyboard, font.family, sized);
  const elevation = ANGLE_ELEVATIONS[config.angle];
  const routes = edgeRoutes(graph, layout, elevation);
  const plan = buildBeats(storyboard, graph, beatOptions(config, input.narration));
  frame.replaceChildren();
  // A manual landscape camera already specifies the exact framing for that scene.
  const follow = follows(format, config.follow) ? followOf(storyboard, graph, format) : undefined;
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
        statuses: input.notes?.status ?? {},
        ...(follow && (format === "vertical" || !config.camera?.[scene.id]) ? { follow } : {}),
      },
      scene,
    ),
  );
  const posers = scenes.map((scene) => scene.pose);
  // Under the cards, which cover it while they show.
  const progress = regions.progress;
  if (progress) posers.push(renderProgress(frame, progress, plan.beats.length));
  for (const card of plan.cards) posers.push(drawCard(frame, card.id, config, logo));
  const closing = closingCardOf(plan.cards);
  if (config.mark && closing) posers.push(renderMarkLayer(frame, closing.id, logo));
  if (onEveryFrame) posers.push(renderLogoLayer(frame, onEveryFrame));
  await Promise.all([...frame.querySelectorAll("img")].map((img) => img.decode()));
  const tl = timelineOf([
    ...plan.tweens,
    ...scenes.flatMap((scene) => scene.tweens),
    ...(progress ? progressTweens(plan.beats) : []),
  ]);
  return {
    seek: (t, held = []) => {
      const state = withHeld(tl.seek(t), held);
      for (const pose of posers) pose(state);
    },
    stateAt: (t) => tl.seek(t),
    edges: new Map(scenes.flatMap((scene) => [...scene.edges])),
    duration: plan.duration,
    cues: plan.cues.map(({ start, end, text }) => ({ start, end, text })),
    plan,
    shapes: () => drawnShapes(frame, graph, follow ? regions.content : undefined),
    subtitle: {
      box: subtitleBox(regions),
      fontSize: regions.fonts.narration,
      writers: new Map(scenes.map((s) => [s.id, s.caption])),
    },
  };
};

/** The state with each held overlay in its place and as visible as asked; one its node's focus dims stays dimmed. */
const withHeld = (state: State, held: readonly Held[]): State =>
  held.length === 0
    ? state
    : {
        ...state,
        ...Object.fromEntries(
          held.map(({ id, opacity }) => {
            const target = overlayTarget(id);
            return [target, { ...state[target], opacity, shift: 0, scale: 1 }];
          }),
        ),
      };

/**
 * Sizes the stage for the video's format: `stage.css` reads the frame's size
 * from these properties (decision 067).
 */
const applyStage = (root: HTMLElement, format: Format): void => {
  const { width, height } = stageOf(format);
  root.style.setProperty("--stage-width", `${width}px`);
  root.style.setProperty("--stage-height", `${height}px`);
  // camelCase keys as kebab-case properties: cardTitleSize is --card-title-size.
  for (const [key, px] of Object.entries(CARD_SIZES[format]))
    root.style.setProperty(`--${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, `${px}px`);
  root.style.setProperty("--card-lines", String(CARD_LINES[format]));
  // The safe area's bottom margin: the made-with mark sits on it, clear of what Shorts lays over a vertical video.
  root.style.setProperty("--safe-bottom", `${SAFE_INSETS[format].bottom * height}px`);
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
