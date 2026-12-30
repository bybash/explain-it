// The preview page, shown in an iframe by a gate's panel: it draws the
// project with the player the renderer captures, so what is previewed is
// what is rendered, and scales the frame (its format's stage) to fit the iframe.
// It takes messages only from the app's own pages (see preview-protocol.ts).

// Imported, not linked from the page: the stage sits outside the web app's folder, which
// Vite's dev server serves as its root, so a link to it would not load under `npm run dev`.
import "../engine/stage.css";
import { mountPlayer, type Player } from "../engine/player.ts";
import { FONTS_PATH } from "../schema/api.ts";
import { DEFAULT_CONFIG, parseConfig, parseLogoImages } from "../schema/config.ts";
import { orThrow } from "../schema/errors.ts";
import { parseGraph } from "../schema/graph.ts";
import { parseLayout } from "../schema/layout.ts";
import { parseNarration } from "../schema/narration.ts";
import { notesToDraw } from "../schema/notes.ts";
import { type Size, stageOf } from "../schema/stage.ts";
import { parseStoryboard } from "../schema/storyboard.ts";
import {
  type DrawMessage,
  type FromPreview,
  type Mark,
  ToPreviewSchema,
} from "./preview-protocol.ts";

/** The stage being drawn: the default format's until a project says otherwise. */
let stage: Size = stageOf(DEFAULT_CONFIG.output.format);
const frame = document.querySelector<HTMLElement>(".frame");
if (!frame) throw new Error("missing .frame");

// The frame is scaled from its corner, and nothing scrolls past it.
frame.style.transformOrigin = "0 0";
document.body.style.overflow = "hidden";
/** Fits the whole stage in the iframe, centred across: a vertical one is fitted by its height. */
const scaleToFit = () => {
  const scale = Math.min(innerWidth / stage.width, innerHeight / stage.height);
  const left = Math.max(0, (innerWidth - stage.width * scale) / 2);
  frame.style.transform = `translateX(${left}px) scale(${scale})`;
};
addEventListener("resize", scaleToFit);
scaleToFit();

const answer = (message: FromPreview) => parent.postMessage(message, location.origin);

/** Where to look in the video: the title card, the middle of each beat, the end. */
const marksOf = (player: Player): Mark[] => {
  const { cards, beats, duration } = player.plan;
  const title = cards.find((c) => c.id === "title");
  return [
    ...(title ? [{ label: "Title", at: title.start + 0.5 }] : []),
    ...beats.map((beat, i) => ({
      label: `Beat ${i + 1}`,
      at: (beat.start + beat.end) / 2,
      scene: beat.scene,
    })),
    { label: "End", at: Math.max(0, duration - 0.5) },
  ];
};

let player: Player | undefined;
/** Each drawing is numbered, so a slow one that a newer one has overtaken is dropped. */
let drawing = 0;

const draw = async (message: DrawMessage) => {
  const asked = ++drawing;
  const graph = orThrow(parseGraph(message.graph), "graph.json");
  const config = orThrow(parseConfig(message.config), "config.json");
  const storyboard = orThrow(parseStoryboard(message.storyboard, graph), "storyboard.json");
  const notes = notesToDraw(message.notes, graph, storyboard);
  const drawn = await mountPlayer(frame, {
    graph,
    storyboard,
    layout: orThrow(parseLayout(message.layout, graph), "layout.json"),
    config,
    mode: message.mode,
    fonts: new URL(FONTS_PATH, location.href),
    ...(message.logo === undefined ? {} : { logo: orThrow(parseLogoImages(message.logo), "logo") }),
    ...(message.narration === undefined
      ? {}
      : { narration: orThrow(parseNarration(message.narration), "narration") }),
    ...(notes ? { notes } : {}),
  });
  if (asked !== drawing) return;
  stage = stageOf(config.output.format);
  scaleToFit();
  player = drawn;
  drawn.seek(Math.min(message.at, drawn.duration));
  answer({
    type: "drawn",
    duration: drawn.duration,
    marks: marksOf(drawn),
    beats: drawn.plan.beats.map(({ id, scene, start, end }) => ({ id, scene, start, end })),
  });
};

addEventListener("message", (event: MessageEvent<unknown>) => {
  // Only the panel that shows this page drives it.
  if (event.origin !== location.origin || event.source !== parent) return;
  const message = ToPreviewSchema.safeParse(event.data);
  if (!message.success) return;
  if (message.data.type === "seek") player?.seek(Math.min(message.data.at, player.duration));
  else
    draw(message.data).catch((error: unknown) =>
      answer({ type: "failed", message: error instanceof Error ? error.message : String(error) }),
    );
});
