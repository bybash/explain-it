// The interactive page (decision 060): the player, stepped by the reader
// instead of a clock. The project is in the page, as JSON; the steps, the
// subtitle and the moves are pure (share/explainer.ts), and this file keeps
// the clock, draws, and listens.

import { LINE_HEIGHT } from "../engine/overlays/regions.ts";
import { mountPlayer, type Player } from "../engine/player.ts";
import type { ThemeMode } from "../engine/theme/palettes.ts";
import { exportExplain } from "../explain/export.ts";
import type { Explained } from "../explain/parse.ts";
import { LOCAL_APP_URL } from "../schema/address.ts";
import { MADE_WITH, parseConfig, parseLogoImages } from "../schema/config.ts";
import { orThrow, parseWith } from "../schema/errors.ts";
import { EXPLAINER_DATA_ID, type ExplainerData, ExplainerDataSchema } from "../schema/explainer.ts";
import { parseGraph } from "../schema/graph.ts";
import { parseLayout } from "../schema/layout.ts";
import { parseNarration } from "../schema/narration.ts";
import { type Notes, parseNotes } from "../schema/notes.ts";
import { type Format, stageOf } from "../schema/stage.ts";
import { parseStoryboard } from "../schema/storyboard.ts";
import {
  explainerSteps,
  type Move,
  moved,
  type Playback,
  speakerNote,
  startOf,
  stepFromHash,
  stepIndex,
  stepShare,
  subtitleAt,
  type TranscriptLine,
  transcriptOf,
  voiceSpan,
} from "../share/explainer.ts";
import { linkPayload, makeOwnLink } from "../share/link.ts";
import { aboutPart, type PartRef } from "../share/parts.ts";
import { inHost, projectFromHost } from "./host.ts";
import { type AskHook, fillDrawer, partsOn } from "./parts.ts";
import { type NotesWindow, openNotesWindow, PRESENTER_KEYS } from "./presenter.ts";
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
  const subtitle = element<HTMLElement>(".subtitle span");
  const count = element<HTMLElement>(".count");
  const sceneName = element<HTMLElement>(".scene");
  const buttons = {
    prev: element<HTMLButtonElement>(".prev"),
    play: element<HTMLButtonElement>(".play"),
    next: element<HTMLButtonElement>(".next"),
    mode: element<HTMLButtonElement>(".mode"),
    full: element<HTMLButtonElement>(".full"),
    present: element<HTMLButtonElement>(".present"),
    notes: element<HTMLButtonElement>(".speaker-notes"),
    makeOwn: element<HTMLButtonElement>(".make-own"),
    sound: element<HTMLButtonElement>(".sound"),
    openTranscript: element<HTMLButtonElement>(".open-transcript"),
    ask: element<HTMLButtonElement>(".ask"),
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
  placeSubtitle(element<HTMLElement>(".subtitle"), player.subtitle, stage);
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
  const resume = /^(#step=\d+)&at=(0(?:\.\d+)?|1)$/.exec(location.hash);
  const linked = steps[stepFromHash(resume?.[1] ?? location.hash, steps) ?? -1];
  const fraction = resume?.[2] === undefined ? 1 : Number(resume[2]);
  let state: Playback = linked
    ? {
        t: linked.start + fraction * (linked.end - linked.start),
        playing: false,
        until: linked.end,
      }
    : startOf(steps);

  const jump = (to: number) => go({ type: "jump", to });
  const lines = transcriptOf(steps, storyboard, config.cards);
  const items = transcript(lines, jump);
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
    const progress = step ? stepShare(step, state.t) : 1;
    document.body.dataset.stepProgress = String(progress);
    count.textContent = `${here + 1} / ${steps.length}`;
    const scene = step?.scene ? scenes.get(step.scene) : undefined;
    sceneName.textContent = scene ?? "";
    const said = subtitleAt(player.plan.cues, steps, state.t) ?? "";
    if (subtitle.textContent !== said) {
      subtitle.textContent = said;
      fitSubtitle(subtitle, player.subtitle.fontSize);
    }
    buttons.play.setAttribute("aria-label", state.playing ? "Pause" : "Play");
    // For a host that plays the page from its own buttons (12.9): its label is for people, and may change.
    if (state.playing) document.body.dataset.playing = "";
    else delete document.body.dataset.playing;
    buttons.prev.disabled = here === 0 && !state.playing;
    buttons.next.disabled = here === steps.length - 1;
    segments.forEach((segment, i) => {
      segment.classList.toggle("played", i < here);
      segment.classList.toggle("here", i === here);
    });
    // As a story's bar does (12.9): the reader sees how much of the step is left.
    segments[here]?.style.setProperty(
      "--fill",
      `${((state.playing ? progress : 1) * 100).toFixed(1)}%`,
    );
    items.forEach((item, i) => {
      if (i === here) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    if (main.classList.contains("with-transcript"))
      items[here]?.scrollIntoView({ block: "nearest" });
    // At rest, the address names the step, so a link opens here.
    if (!state.playing) linkTo(here);
    if (chosen && here !== drawnFor) showPart(chosen, here);
    if (notesWindow?.closed()) notesWindow = undefined;
    notesWindow?.show(speakerNote(lines, here));
  };

  // A part's drawer (decisions 088, 095): what the node or edge is, as its author describes it.
  const partDrawer = element<HTMLElement>(".part-drawer");
  const closePart = element<HTMLButtonElement>(".close-part");
  const ask = askHook(data.ask);
  buttons.ask.hidden = ask === undefined;
  if (ask) {
    buttons.ask.setAttribute("aria-label", ask.label);
    buttons.ask.title = ask.label;
    buttons.ask.addEventListener("click", () => ask.ask());
  }
  let chosen: PartRef | undefined;
  let drawnFor = -1;
  const showPart = (ref: PartRef, here: number) => {
    const step = steps[here];
    const about = aboutPart(ref, { graph, notes }, step?.kind === "beat" ? step.id : undefined);
    if (!about) return;
    drawnFor = here;
    fillDrawer(partDrawer, about, ask);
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
  let nextFrame: number | undefined;
  const syncVoice = (): boolean => {
    const time = voice.time();
    if (time === undefined || !state.playing) return false;
    state = moved(state, { type: "tick", seconds: Math.max(0, time - state.t) }, playing());
    return true;
  };
  const tick = (now: number) => {
    nextFrame = undefined;
    const seconds = last === undefined ? 0 : (now - last) / 1000;
    last = now;
    if (!syncVoice()) {
      state = moved(state, { type: "tick", seconds }, playing());
      if (state.playing) voice.follow(state.t);
    }
    draw();
    if (state.playing) nextFrame = requestAnimationFrame(tick);
    else last = undefined;
  };
  const go = (move: Move) => {
    syncVoice();
    const before = state;
    state = moved(state, move, playing());
    voice.say(voiceSpan(before, state, move, playing()));
    draw();
    if (state.playing) nextFrame ??= requestAnimationFrame(tick);
    else if (nextFrame !== undefined) {
      cancelAnimationFrame(nextFrame);
      nextFrame = undefined;
      last = undefined;
    }
  };

  buttons.sound.hidden = !voice.carried;
  buttons.sound.addEventListener("click", () => {
    // Turned on while a step plays, the voice joins it from here: what the clock still plays.
    syncVoice();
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
    // Leaving full screen (Escape) ends presenting too.
    if (!document.fullscreenElement && presenting()) void present(false);
  });
  // Presenting (12.3): the presenter speaks, so the page's voice goes quiet.
  let notesWindow: NotesWindow | undefined;
  /** Whether presenting went full screen itself, so ending it leaves a full screen the reader chose. */
  let presentedFull = false;
  buttons.present.hidden = !document.fullscreenEnabled;
  buttons.notes.hidden = inChat();
  const showPresenting = (on: boolean) => {
    document.body.classList.toggle("presenting", on);
    buttons.present.setAttribute("aria-pressed", String(on));
  };
  const present = async (on: boolean) => {
    if (!on) {
      showPresenting(false);
      fitSubtitle(subtitle, player.subtitle.fontSize);
      if (presentedFull && document.fullscreenElement) await document.exitFullscreen();
      presentedFull = false;
      return;
    }
    go({ type: "pause" });
    voice.off();
    buttons.sound.setAttribute("aria-pressed", "false");
    if (!document.fullscreenElement) {
      // A browser that refuses full screen leaves the page as it was.
      const full = await document.documentElement.requestFullscreen().then(
        () => true,
        () => false,
      );
      if (!full) return;
      presentedFull = true;
    }
    showPresenting(true);
  };
  const presenting = () => document.body.classList.contains("presenting");
  buttons.present.addEventListener("click", () => void present(true));
  const openNotes = () => {
    if (notesWindow?.closed()) notesWindow = undefined;
    notesWindow ??= openNotesWindow(graph.title, (move) => go({ type: move }));
    draw();
  };
  buttons.notes.addEventListener("click", openNotes);
  window.addEventListener("pagehide", () => notesWindow?.close());
  document.addEventListener("keydown", (event) => {
    // A focused button or link answers Space and Enter itself.
    if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement)
      if (event.key === " " || event.key === "Enter") return;
    // Cmd or Ctrl with a letter is the browser's (print, a new window), never the page's.
    const plain = !event.metaKey && !event.ctrlKey && !event.altKey;
    if (plain && (event.key === "f" || event.key === "F") && !buttons.full.hidden) {
      event.preventDefault();
      void toggleFullScreen();
      return;
    }
    if (plain && (event.key === "p" || event.key === "P") && !buttons.present.hidden) {
      event.preventDefault();
      void present(!presenting());
      return;
    }
    if (plain && (event.key === "n" || event.key === "N") && !buttons.notes.hidden) {
      event.preventDefault();
      openNotes();
      return;
    }
    if (event.key === "Escape" && chosen) {
      event.preventDefault();
      hidePart();
      return;
    }
    // A clicker's keys step while presenting, or with the notes open; otherwise they scroll.
    const clicker =
      presenting() || notesWindow !== undefined ? PRESENTER_KEYS[event.key] : undefined;
    const move = clicker ? { type: clicker } : KEYS[event.key]?.(state);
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
  // After the page is ready, since the link takes a moment to compress.
  if (config.mark) {
    element(".controls").after(markLink());
    main.classList.add("with-mark");
  }
  void offerMakeOwn(
    buttons.makeOwn,
    {
      graph,
      storyboard,
      ...blockNotes(notes),
      // Boxes placed by hand come along, so the copy is laid out as this one is.
      ...(Object.keys(layout.overrides).length > 0 ? { placed: layout.overrides } : {}),
    },
    data.app ?? LOCAL_APP_URL,
  );
};

/**
 * Make your own from this (12.4, decision 094): the project as an explain
 * block in a link to an app. Offered only where the block reads back as the
 * project (a label the format cannot carry would make another one), where
 * the browser can compress it, and not in a chat, which has no page of its
 * own to leave (an embed on any other page has).
 */
const offerMakeOwn = async (
  button: HTMLButtonElement,
  project: Explained,
  app: string,
): Promise<void> => {
  if (inChat() || typeof CompressionStream !== "function") return;
  const { text, notes } = exportExplain(project);
  if (notes.length > 0) return;
  const link = makeOwnLink(app, await linkPayload(text));
  button.addEventListener("click", () => window.open(link, "_blank", "noopener"));
  button.dataset.link = link;
  button.hidden = false;
};

/** The made-with mark under the controls (12.2, decision 090): a link a reader can follow, where the video can only name it. */
const markLink = (): HTMLAnchorElement => {
  const link = document.createElement("a");
  link.className = "made-with";
  link.textContent = MADE_WITH.text;
  link.href = MADE_WITH.url;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
};

/**
 * Puts the subtitle where the player says, in stage pixels: its layer is the
 * stage's size and scales with it, so the text keeps the video's proportions.
 */
const placeSubtitle = (
  line: HTMLElement,
  { box, fontSize }: Player["subtitle"],
  stage: { readonly width: number; readonly height: number },
): void => {
  const layer = line.parentElement;
  if (layer) Object.assign(layer.style, { width: `${stage.width}px`, height: `${stage.height}px` });
  Object.assign(line.style, {
    left: `${box.x}px`,
    top: `${box.y}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    fontSize: `${fontSize}px`,
    lineHeight: String(LINE_HEIGHT),
  });
};

/**
 * At rest the page can show several cues together. Keep the largest font
 * that lets the entire line stay inside its reserved stage box.
 */
const fitSubtitle = (text: HTMLElement, fontSize: number): void => {
  const line = text.parentElement;
  if (!line || line.clientHeight === 0) return;
  const fits = () => text.offsetHeight <= line.clientHeight && text.scrollWidth <= line.clientWidth;
  line.style.fontSize = `${fontSize}px`;
  if (fits()) return;
  let low = 1;
  let high = fontSize;
  while (high - low > 1) {
    const size = (low + high) / 2;
    line.style.fontSize = `${size}px`;
    if (fits()) low = size;
    else high = size;
  }
  line.style.fontSize = `${low}px`;
};

/** Whether the page is in a chat, which gave it its project (decision 062), rather than any other page's frame. */
const inChat = (): boolean => document.body.classList.contains("in-chat");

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
  lines: readonly TranscriptLine[],
  jump: (to: number) => void,
): HTMLButtonElement[] => {
  const list = element<HTMLOListElement>(".transcript ol");
  return lines.map((line, i) => {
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

/** What a press of an ask button sends the host (decision 095). */
const ASK_MESSAGE = "explain-it:ask";

/**
 * The host's question buttons, when the page's data offers them (decision
 * 095): a press tells the frame's host by a message, and a page that holds
 * the player by an event, which part it is about, if any. The page itself
 * asks nothing: with no `ask` in its data, it shows no button.
 */
const askHook = (offer: { readonly label: string } | undefined): AskHook | undefined =>
  offer && {
    label: offer.label,
    ask: (part) => {
      const detail = { type: ASK_MESSAGE, ...(part ? { part } : {}) };
      window.dispatchEvent(new CustomEvent(ASK_MESSAGE, { detail }));
      if (window.parent !== window) window.parent.postMessage(detail, "*");
    },
  };

/** The notes a block can carry: what the parts are and their links, not a step's notes on them. */
const blockNotes = (notes: Notes | undefined): { notes?: Notes } => {
  if (!notes) return {};
  const { beats: _, ...parts } = notes;
  return parts.nodes || parts.edges || parts.links ? { notes: parts } : {};
};
