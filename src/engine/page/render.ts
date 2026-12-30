// The page the renderer captures. The CLI puts the project's files on
// `window.__project` before the page loads; the page validates them, draws
// them and exposes `__seek`, `__duration`, `__cues`, `__diagram` and `__picture`, then sets
// `data-ready` on the body. Errors go on `data-error` so the capture can
// report them.

import { parseConfig, parseLogoImages } from "../../schema/config.ts";
import { orThrow } from "../../schema/errors.ts";
import { parseGraph } from "../../schema/graph.ts";
import { parseLayout } from "../../schema/layout.ts";
import { parseNarration } from "../../schema/narration.ts";
import { notesToDraw } from "../../schema/notes.ts";
import { parseStoryboard } from "../../schema/storyboard.ts";
import { drawDiagram } from "../diagram/draw.ts";
import { drawPicture, type PictureClip } from "../picture/draw.ts";
import { expose, mountPlayer } from "../player.ts";
import type { ThemeMode } from "../theme/palettes.ts";

/** What the renderer injects: the project's JSON files as read, and the theme mode. */
export type InjectedProject = {
  readonly graph: unknown;
  readonly storyboard: unknown;
  readonly layout: unknown;
  readonly config: unknown;
  /** The logo's files as data URLs, when the config has a logo. */
  readonly logo?: unknown;
  /** Measured narration by beat, when the voice has been generated. */
  readonly narration?: unknown;
  /** The notes on its parts, when it has any, for the status its nodes and edges say. */
  readonly notes?: unknown;
  readonly mode: ThemeMode;
};

const start = async (): Promise<void> => {
  const injected = (window as { __project?: InjectedProject }).__project;
  if (!injected) throw new Error("no project: the renderer sets window.__project");
  const frame = document.querySelector<HTMLElement>(".frame");
  if (!frame) throw new Error("missing .frame");
  const graph = orThrow(parseGraph(injected.graph), "graph.json");
  const logo =
    injected.logo === undefined ? undefined : orThrow(parseLogoImages(injected.logo), "logo");
  const narration =
    injected.narration === undefined
      ? undefined
      : orThrow(parseNarration(injected.narration), "narration");
  const storyboard = orThrow(parseStoryboard(injected.storyboard, graph), "storyboard.json");
  const notes = notesToDraw(injected.notes, graph, storyboard);
  const layout = orThrow(parseLayout(injected.layout, graph), "layout.json");
  const config = orThrow(parseConfig(injected.config), "config.json");
  const player = await mountPlayer(frame, {
    graph,
    storyboard,
    layout,
    config,
    mode: injected.mode,
    fonts: new URL("/assets/fonts/", location.href),
    ...(logo ? { logo } : {}),
    ...(narration ? { narration } : {}),
    ...(notes ? { notes } : {}),
  });
  expose(player);
  Object.assign(window, {
    // The whole graph as one still, drawn over the video once its frames are taken (decision 057).
    __diagram: () => drawDiagram(frame, { graph, layout, config, notes }),
    // A part of the video as an SVG that plays by itself (decision 113).
    __picture: (clip: PictureClip) => drawPicture(frame, player, clip),
  });
  player.seek(0);
  document.body.dataset.ready = "true";
};

start().catch((error: unknown) => {
  document.body.dataset.error = error instanceof Error ? error.message : String(error);
});
