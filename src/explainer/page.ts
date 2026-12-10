// The interactive page (decision 060): the player, stepped by the reader
// instead of a clock. The project is in the page, as JSON; the steps, the
// subtitle and the moves are pure (share/explainer.ts), and this file keeps
// the clock, draws, and listens.

import { mountPlayer, type Player } from "../engine/player.ts";
import type { ThemeMode } from "../engine/theme/palettes.ts";
import { type Config, parseConfig, parseLogoImages } from "../schema/config.ts";
import { orThrow, parseWith } from "../schema/errors.ts";
import { EXPLAINER_DATA_ID, type ExplainerData, ExplainerDataSchema } from "../schema/explainer.ts";
import { parseGraph } from "../schema/graph.ts";
import { parseLayout } from "../schema/layout.ts";
import { parseNarration } from "../schema/narration.ts";
import { parseNotes } from "../schema/notes.ts";
import { type Format, stageOf } from "../schema/stage.ts";
import { parseStoryboard, type Storyboard } from "../schema/storyboard.ts";
import {
  explainerSteps,
  type Move,
  moved,
  type Playback,
  type Step,
  startOf,
  stepFromHash,
  stepIndex,
  subtitleAt,
  transcriptOf,
  voiceSpan,
} from "../share/explainer.ts";
import { aboutPart, type PartRef } from "../share/parts.ts";
import { inHost, projectFromHost } from "./host.ts";
import { fillDrawer, partsOn } from "./parts.ts";
import { Voice } from "./voice.ts";

/**
 * Whether the stage keeps its step and narration bands, by format: the page
 * shows the step's narration as its own subtitle, and a stopped step sits at
 * its end, where its captions have ended. A landscape stage keeps the bands,
 * as it always has; a vertical one's column gives them to the scene, so no
 * empty band is left in it (decision 071).
 */
const STAGE_CAPTION_BANDS: Readonly<Record<Format, boolean>> = { landscape: true, vertical: false };

const element = <T extends Element>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`missing ${selector}`);
  return found;
};

/** The project written into the page, or, without one, from the chat that shows it (decision 062). */
const readData = async (): Promise<ExplainerData> => {
  const text = document.getElementById(EXPLAINER_DATA_ID)?.textContent?.trim();
  if (!text && !inHost()) throw new Error("no project in this page");
  if (!text) document.body.classList.add("in-chat");
  const data = text ? JSON.parse(text) : await projectFromHost();
  return orThrow(parseWith(ExplainerDataSchema, data), "the page's data");
};

const start = async (): Promise<void> => {
  const data = await readData();
  const graph = orThrow(parseGraph(data.graph), "graph.json");
  const storyboard = orThrow(parseStoryboard(data.storyboard, graph), "storyboard.json");
  const layout = orThrow(parseLayout(data.layout, graph), "layout.json");
  const config = orThrow(parseConfig(data.config), "config.json");
  const logo = data.logo === undefined ? undefined : orThrow(parseLogoImages(data.logo), "logo");
  const narration =
    data.narration === undefined ? undefined : orThrow(parseNarration(data.narration), "narration");
  const notes =
    data.notes === undefined
      ? undefined
      : orThrow(parseNotes(data.notes, graph, storyboard, { stale: "drop" }), "notes.json");
  document.title = graph.title;

  const main = element<HTMLElement>(".explainer");
  const frame = element<HTMLElement>(".frame");
  frame.setAttribute(
    "aria-label",
    `${graph.title}: the diagram, as each step draws it; each part opens what it does`,
  );
  const viewport = element<HTMLElement>(".viewport");
  // The stage's own size, which the page scales to its width, and its shape (decision 067).
  const stage = stageOf(config.output.format);
  document.documentElement.style.setProperty("--stage-aspect", `${stage.width} / ${stage.height}`);
  const subtitle = element<HTMLElement>(".subtitle");
  const count = element<HTMLElement>(".count");
  const sceneName = element<HTMLElement>(".scene");
  const buttons = {
    prev: element<HTMLButtonElement>(".prev"),
    play: element<HTMLButtonElement>(".play"),
    next: element<HTMLButtonElement>(".next"),
    mode: element<HTMLButtonElement>(".mode"),
    full: element<HTMLButtonElement>(".full"),
    sound: element<HTMLButtonElement>(".sound"),
    openTranscript: element<HTMLButtonElement>(".open-transcript"),
    closeTranscript: element<HTMLButtonElement>(".close-transcript"),
  };
  const drawer = element<HTMLElement>(".transcript");

  let mode: ThemeMode = data.mode;
  const mount = (): Promise<Player> =>
    mountPlayer(frame, {
      graph,
      storyboard,
      layout,
      config,
      captionBands: STAGE_CAPTION_BANDS[config.output.format],
      mode,
      fonts: data.fonts,
      ...(logo ? { logo } : {}),
      ...(narration ? { narration } : {}),
    });
  let player = await mount();
  const parts = partsOn(frame, graph, (ref) => openPart(ref));
  const steps = explainerSteps(player.plan);
  const scenes = new Map(player.plan.scenes.map((s) => [s.id, s.title]));
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const playing = () => ({
    steps,
    duration: player.duration,
    reducedMotion: reducedMotion.matches,
  });

  // A link to a step opens on it, drawn; otherwise the page opens on the first step.
  const linked = steps[stepFromHash(location.hash, steps) ?? -1];
  let state: Playback = linked
    ? { t: linked.end, playing: false, until: linked.end }
    : startOf(steps);

  const jump = (to: number) => go({ type: "jump", to });
  const items = transcript(steps, storyboard, config.cards, jump);
  // The progress row, for the pointer only: the transcript is the way to a step by keyboard.
  const segments = steps.map((_, i) => {
    const segment = document.createElement("span");
    segment.addEventListener("click", () => jump(i));
    return segment;
  });
  element<HTMLElement>(".progress").append(...segments);

  const draw = () => {
    player.seek(state.t);
    parts.follow();
    const here = stepIndex(steps, state.t);
    const step = steps[here];
    count.textContent = `${here + 1} / ${steps.length}`;
    const scene = step?.scene ? scenes.get(step.scene) : undefined;
    sceneName.textContent = scene ?? "";
    subtitle.textContent = subtitleAt(player.plan.cues, steps, state.t) ?? "";
    buttons.play.setAttribute("aria-label", state.playing ? "Pause" : "Play");
    buttons.prev.disabled = here === 0 && !state.playing;
    buttons.next.disabled = here === steps.length - 1;
    segments.forEach((segment, i) => {
      segment.classList.toggle("played", i < here);
      segment.classList.toggle("here", i === here);
    });
    items.forEach((item, i) => {
      if (i === here) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    if (main.classList.contains("with-transcript"))
      items[here]?.scrollIntoView({ block: "nearest" });
    // At rest, the address names the step, so a link opens here.
    if (!state.playing) linkTo(here);
    if (chosen && here !== drawnFor) showPart(chosen, here);
  };

  // A part's drawer (decision 088): what the node or edge is, what it does in the step shown, and the steps it is in.
  const partDrawer = element<HTMLElement>(".part-drawer");
  const closePart = element<HTMLButtonElement>(".close-part");
  const stepOfBeat = new Map(
    steps.flatMap((step, i) => (step.kind === "beat" ? [[step.id, i] as const] : [])),
  );
  let chosen: PartRef | undefined;
  let drawnFor = -1;
  const showPart = (ref: PartRef, here: number) => {
    const about = aboutPart(ref, { graph, storyboard, notes });
    if (!about) return;
    drawnFor = here;
    const step = steps[here];
    fillDrawer(partDrawer, about, {
      jump,
      here,
      beat: step?.kind === "beat" ? step.id : undefined,
      stepOfBeat,
    });
  };
  const openPart = (ref: PartRef) => {
    if (main.classList.contains("with-transcript")) showTranscript(false);
    chosen = ref;
    parts.choose(ref);
    showPart(ref, stepIndex(steps, state.t));
    partDrawer.hidden = false;
    main.classList.add("with-part");
    closePart.focus();
  };
  const hidePart = () => {
    const was = chosen;
    chosen = undefined;
    parts.choose(undefined);
    partDrawer.hidden = true;
    main.classList.remove("with-part");
    if (was) parts.focus(was);
  };
  closePart.addEventListener("click", hidePart);
  partDrawer.addEventListener("keydown", (event) => {
    if (event.key === "Escape") hidePart();
  });

  const audio = document.createElement("audio");
  audio.className = "voice";
  audio.preload = "auto";
  main.append(audio);
  const voice = new Voice(audio, data.voice);
  let last: number | undefined;
  const tick = (now: number) => {
    const seconds = last === undefined ? 0 : (now - last) / 1000;
    last = now;
    state = moved(state, { type: "tick", seconds }, playing());
    if (state.playing) voice.follow(state.t);
    draw();
    if (state.playing) requestAnimationFrame(tick);
    else last = undefined;
  };
  const go = (move: Move) => {
    const before = state;
    state = moved(state, move, playing());
    voice.say(voiceSpan(before, state, move, playing()));
    draw();
    if (state.playing && !before.playing) requestAnimationFrame(tick);
  };

  buttons.sound.hidden = !voice.carried;
  buttons.sound.addEventListener("click", () => {
    // Turned on while a step plays, the voice joins it from here: what the clock still plays.
    const on = voice.toggle(voiceSpan(state, state, { type: "pause" }, playing()));
    buttons.sound.setAttribute("aria-pressed", String(on));
  });

  buttons.prev.addEventListener("click", () => go({ type: "prev" }));
  buttons.next.addEventListener("click", () => go({ type: "next" }));
  buttons.play.addEventListener("click", () => go({ type: state.playing ? "pause" : "play" }));
  // Redrawing takes a moment: the clock stops and the button waits, so one stage is drawn at a time.
  buttons.mode.addEventListener("click", async () => {
    go({ type: "pause" });
    buttons.mode.disabled = true;
    mode = mode === "light" ? "dark" : "light";
    try {
      player = await mount();
      parts.wire();
      parts.choose(chosen);
    } finally {
      buttons.mode.disabled = false;
    }
    showMode();
    draw();
  });
  const showMode = () => {
    buttons.mode.setAttribute("aria-pressed", String(mode === "dark"));
  };
  // Full screen where the page may have it: not in a chat's frame, nor on an iPhone.
  buttons.full.hidden = !document.fullscreenEnabled;
  const toggleFullScreen = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
  buttons.full.addEventListener("click", () => toggleFullScreen());
  document.addEventListener("fullscreenchange", () => {
    buttons.full.setAttribute("aria-pressed", String(document.fullscreenElement !== null));
  });
  document.addEventListener("keydown", (event) => {
    // A focused button or link answers Space and Enter itself.
    if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement)
      if (event.key === " " || event.key === "Enter") return;
    if ((event.key === "f" || event.key === "F") && !buttons.full.hidden) {
      event.preventDefault();
      void toggleFullScreen();
      return;
    }
    if (event.key === "Escape" && chosen) {
      event.preventDefault();
      hidePart();
      return;
    }
    const move = KEYS[event.key]?.(state);
    if (!move) return;
    event.preventDefault();
    go(move);
  });
  window.addEventListener("hashchange", () => {
    const to = stepFromHash(location.hash, steps);
    if (to !== undefined && to !== stepIndex(steps, state.t)) go({ type: "jump", to });
  });

  new ResizeObserver(([entry]) => {
    const width = entry?.contentRect.width ?? stage.width;
    viewport.style.setProperty("--scale", String(width / stage.width));
  }).observe(viewport);

  /** Opens or closes the transcript beside the player; the stage rescales to what is left. */
  const showTranscript = (open: boolean) => {
    if (open && chosen) hidePart();
    drawer.hidden = !open;
    main.classList.toggle("with-transcript", open);
    buttons.openTranscript.setAttribute("aria-expanded", String(open));
    if (open) {
      items[stepIndex(steps, state.t)]?.scrollIntoView({ block: "nearest" });
      buttons.closeTranscript.focus();
    } else buttons.openTranscript.focus();
  };
  buttons.openTranscript.addEventListener("click", () =>
    showTranscript(!main.classList.contains("with-transcript")),
  );
  buttons.closeTranscript.addEventListener("click", () => showTranscript(false));
  drawer.addEventListener("keydown", (event) => {
    if (event.key === "Escape") showTranscript(false);
  });

  showMode();
  draw();
  main.removeAttribute("aria-busy");
  document.body.dataset.ready = "true";
};

/**
 * Names the step in the page's address, so a link opens on it. A page in a
 * chat has no address of its own to change, and may not be let to.
 */
const linkTo = (step: number): void => {
  try {
    history.replaceState(null, "", `#step=${step + 1}`);
  } catch {
    // The host's sandbox keeps the address; the page works the same without it.
  }
};

/** What each key does: the arrows step, Space plays and pauses. */
const KEYS: Readonly<Record<string, (state: Playback) => Move>> = {
  ArrowRight: () => ({ type: "next" }),
  ArrowLeft: () => ({ type: "prev" }),
  " ": (state) => ({ type: state.playing ? "pause" : "play" }),
};

/** The transcript's list: a button a step, under its scene's title where a scene starts. */
const transcript = (
  steps: readonly Step[],
  storyboard: Storyboard,
  cards: Config["cards"],
  jump: (to: number) => void,
): HTMLButtonElement[] => {
  const list = element<HTMLOListElement>(".transcript ol");
  return transcriptOf(steps, storyboard, cards).map((line, i) => {
    const item = document.createElement("li");
    if (line.scene) {
      const heading = document.createElement("h3");
      heading.textContent = line.scene;
      item.append(heading);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = line.caption;
    if (line.say) {
      const say = document.createElement("span");
      say.className = "say";
      say.textContent = line.say;
      button.append(say);
    }
    button.addEventListener("click", () => jump(i));
    item.append(button);
    list.append(item);
    return button;
  });
};

start().catch((error: unknown) => {
  const shown = document.querySelector<HTMLElement>(".error");
  const message = error instanceof Error ? error.message : String(error);
  if (shown) {
    shown.textContent = `This explainer could not open: ${message}`;
    shown.hidden = false;
  }
  document.body.dataset.error = message;
});
