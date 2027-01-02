// The player (decision 060), stepped by the reader instead of a clock, in
// its place: the interactive page, or an element on any page (12.1,
// decision 103). The steps, the subtitle and the moves are pure
// (share/explainer.ts), and this file keeps the clock, draws, and listens.

import type { Held } from "../engine/overlays/tweens.ts";
import { mountPlayer, type Player } from "../engine/player.ts";
import type { FontFiles } from "../engine/theme/apply.ts";
import type { ThemeMode } from "../engine/theme/palettes.ts";
import { exportExplain } from "../explain/export.ts";
import type { Explained } from "../explain/parse.ts";
import { HOSTED_APP_URL } from "../schema/address.ts";
import { type LogoImages, parseConfig, parseLogoImages } from "../schema/config.ts";
import { orThrow } from "../schema/errors.ts";
import type { ExplainerData } from "../schema/explainer.ts";
import { parseGraph } from "../schema/graph.ts";
import { parseLayout } from "../schema/layout.ts";
import { parseNarration } from "../schema/narration.ts";
import { notesToDraw } from "../schema/notes.ts";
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
  subtitleOpacity,
  transcriptOf,
  voiceSpan,
} from "../share/explainer.ts";
import { heldAt } from "../share/held.ts";
import { linkPayload, makeOwnLink } from "../share/link.ts";
import { aboutPart, type PartRef } from "../share/parts.ts";
import { detailsPanel } from "./details.ts";
import { fillDetails, partsOn, signaturesIn } from "./parts.ts";
import { type NotesWindow, openNotesWindow, PRESENTER_KEYS } from "./presenter.ts";
import { partTip } from "./tip.ts";
import { transcriptPanel } from "./transcript.ts";
import { Voice } from "./voice.ts";
import { askHook, blockNotes, fitSubtitle, KEYS, markLink, placeSubtitle } from "./widgets.ts";

/**
 * Whether the stage keeps its step and narration bands, by format: the page
 * shows the step's narration as its own subtitle. A landscape stage keeps the
 * bands, and a step at rest its caption (decision 126); a vertical one's column
 * gives them to the scene, so no empty band is left in it (decision 071).
 */
const STAGE_CAPTION_BANDS: Readonly<Record<Format, boolean>> = { landscape: true, vertical: false };

/**
 * Where a player is. The interactive page is one, and owns its window: its
 * title, its address (`#step=`), the keys wherever the focus is, presenting
 * and the speaker notes. An element on another page (12.1) is one of
 * several there: it takes keys only while the reader is in it, and leaves
 * the page's title and address alone.
 */
export type Place = {
  /** Where the player's own elements are: the page's document, or the element's shadow root. */
  readonly scope: ParentNode;
  /** What the theme's tokens, the stage's size and its format go on. */
  readonly theme: HTMLElement;
  /** What its state classes and the marks a host waits for (`data-ready`, `data-playing`) go on. */
  readonly marks: HTMLElement;
  /** What goes full screen, and hears the keys. */
  readonly whole: HTMLElement;
  /** Whether this is the interactive page itself. */
  readonly page: boolean;
  /** The step it opens on, as the page's address says it (`#step=4`); any other text is the first. */
  readonly opensAt: string;
};

/** The interactive page as a place: the whole document. */
export const pagePlace = (): Place => ({
  scope: document,
  theme: document.documentElement,
  marks: document.body,
  whole: document.documentElement,
  page: true,
  opensAt: location.hash,
});

const finder =
  (scope: ParentNode) =>
  <T extends Element>(selector: string): T => {
    const found = scope.querySelector<T>(selector);
    if (!found) throw new Error(`missing ${selector}`);
    return found;
  };

/** Shows why the player could not open, in it, and marks it for a host that waits. */
export const showFailure = (place: Place, error: unknown): string => {
  const shown = place.scope.querySelector<HTMLElement>(".error");
  const message = error instanceof Error ? error.message : String(error);
  if (shown) {
    shown.textContent = `This explainer could not open: ${message}`;
    shown.hidden = false;
  }
  place.marks.dataset.error = message;
  return message;
};

/**
 * Files a host found for a project's look, in place of the data's (15.4): the
 * player's fonts folder beside its script, and a logo beside its page, by
 * address. The interactive page carries its own and gives none.
 */
export type MountFiles = { readonly fonts?: FontFiles; readonly logo?: LogoImages };

/**
 * What a page that takes the player away calls, and one that puts it back:
 * in between it plays nothing and hears nothing of the window, so nothing
 * keeps it once the page lets it go. Its step stays.
 */
export type Mounted = { readonly leave: () => void; readonly comeBack: () => void };

/** Draws a project in its place and wires the controls; it is ready when this resolves. */
export const mountExplainer = async (
  place: Place,
  data: ExplainerData,
  files: MountFiles = {},
): Promise<Mounted> => {
  const element = finder(place.scope);
  const graph = orThrow(parseGraph(data.graph), "graph.json");
  const storyboard = orThrow(parseStoryboard(data.storyboard, graph), "storyboard.json");
  const layout = orThrow(parseLayout(data.layout, graph), "layout.json");
  const config = orThrow(parseConfig(data.config), "config.json");
  const logo =
    files.logo ??
    (data.logo === undefined ? undefined : orThrow(parseLogoImages(data.logo), "logo"));
  const narration =
    data.narration === undefined ? undefined : orThrow(parseNarration(data.narration), "narration");
  const notes = notesToDraw(data.notes, graph, storyboard);
  if (place.page) document.title = graph.title;

  const main = element<HTMLElement>(".explainer");
  const frame = element<HTMLElement>(".frame");
  frame.setAttribute(
    "aria-label",
    `${graph.title}: the diagram, as each step draws it; each part opens what it does`,
  );
  const viewport = element<HTMLElement>(".viewport");
  // In an element, a click on the stage puts the reader in this player, so its keys step it.
  if (!place.page) viewport.tabIndex = -1;
  // The stage's own size, which the page scales to its width, and its shape (decision 067).
  const stage = stageOf(config.output.format);
  place.theme.style.setProperty("--stage-aspect", `${stage.width} / ${stage.height}`);
  const subtitle = element<HTMLElement>(".subtitle > span");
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
  };

  let mode: ThemeMode = data.mode;
  const drawPlayer = (): Promise<Player> =>
    mountPlayer(frame, {
      graph,
      storyboard,
      layout,
      config,
      captionBands: STAGE_CAPTION_BANDS[config.output.format],
      mode,
      fonts: files.fonts ?? data.fonts,
      root: place.theme,
      ...(logo ? { logo } : {}),
      ...(narration ? { narration } : {}),
      ...(notes ? { notes } : {}),
    });
  let player = await drawPlayer();
  placeSubtitle(element<HTMLElement>(".subtitle"), player.subtitle, stage);
  const parts = partsOn(frame, graph, (ref) => openPart(ref));
  const tip = partTip(element<HTMLElement>(".part-tip"), { main, viewport, config, notes });
  const steps = explainerSteps(player.plan);
  const scenes = new Map(player.plan.scenes.map((s) => [s.id, s.title]));
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const playing = () => ({
    steps,
    duration: player.duration,
    reducedMotion: reducedMotion.matches,
  });

  // A link to a step, or an element's `step`, opens on it, drawn; otherwise it opens on the first step.
  const hash = place.opensAt;
  const resume = /^(#step=\d+)&at=(0(?:\.\d+)?|1)$/.exec(hash);
  const linked = steps[stepFromHash(resume?.[1] ?? hash, steps) ?? -1];
  const fraction = resume?.[2] === undefined ? 1 : Number(resume[2]);
  /** How the page last stood still, once it plays on from there: what was kept on screen fades from it. */
  let left: Playback | undefined;
  let held: readonly Held[] = [];
  let state: Playback = linked
    ? {
        // Its end to the bit, where a page rests on it.
        t: fraction === 1 ? linked.end : linked.start + fraction * (linked.end - linked.start),
        playing: false,
        until: linked.end,
      }
    : startOf(steps);

  const jump = (to: number) => go({ type: "jump", to });
  const lines = transcriptOf(steps, storyboard, config.cards);
  const { whole } = place;
  // Asked of the player's own tree: in another element's shadow root, the document names that element.
  const isFull = () => (whole.getRootNode() as Document | ShadowRoot).fullscreenElement === whole;
  // What opens at the player, which keeps its size (decision 119).
  const around = {
    player: element<HTMLElement>(".player"),
    viewport,
    /** Whether the page around the player takes the height it needs: a chat, or an article it is an element of. */
    grows: () => (place.page ? inChat(place) : !isFull()),
  };
  const transcriptEl = element<HTMLElement>(".transcript");
  const transcript = transcriptPanel(transcriptEl, {
    ...around,
    subtitle: element<HTMLElement>(".subtitle"),
    toggle: buttons.openTranscript,
    lines,
    jump,
  });
  const partDetails = element<HTMLElement>(".part-details");
  const details = detailsPanel(partDetails, { ...around, transcript, subtitle });
  let chosen: PartRef | undefined;
  let drawnFor = -1;
  const placeDetails = () => {
    details.place(chosen && parts.shown(chosen), state.playing, new Set(held.map((h) => h.id)));
    if (!partDetails.hidden) signatures.trim();
  };
  const signatures = signaturesIn(partDetails, (opened) => {
    if (opened) details.resized();
    placeDetails();
    if (opened) partDetails.scrollIntoView({ block: "nearest" });
  });
  // The progress row, for the pointer only: the transcript is the way to a step by keyboard.
  const segments = steps.map((_, i) => {
    const segment = document.createElement("span");
    segment.addEventListener("click", () => jump(i));
    return segment;
  });
  element<HTMLElement>(".progress").append(...segments);

  let subtitleScene: string | undefined;
  const draw = () => {
    held = heldAt(player.plan.overlays, steps, state, left);
    player.seek(state.t, held);
    parts.follow();
    const here = stepIndex(steps, state.t);
    const step = steps[here];
    const progress = step ? stepShare(step, state.t) : 1;
    place.marks.dataset.stepProgress = String(progress);
    place.marks.dataset.step = String(here + 1);
    count.textContent = `${here + 1} / ${steps.length}`;
    const scene = step?.scene ? scenes.get(step.scene) : undefined;
    sceneName.textContent = scene ?? "";
    const said = subtitleAt(player.plan.cues, steps, state.t) ?? "";
    if (subtitle.textContent !== said || subtitleScene !== step?.scene) {
      subtitleScene = step?.scene;
      const write = subtitleScene && player.subtitle.writers.get(subtitleScene);
      if (write) write(subtitle, said);
      else subtitle.textContent = said;
      fitSubtitle(subtitle, player.subtitle.fontSize);
    }
    subtitle.style.opacity = String(subtitleOpacity(steps, state.t));
    buttons.play.setAttribute("aria-label", state.playing ? "Pause" : "Play");
    // For a host that plays the page from its own buttons (12.9): its label is for people, and may change.
    if (state.playing) place.marks.dataset.playing = "";
    else delete place.marks.dataset.playing;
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
    transcript.follow(here);
    // At rest, the address names the step, so a link opens here.
    if (!state.playing && place.page) linkTo(here);
    if (chosen && here !== drawnFor) showPart(chosen, here);
    placeDetails();
    tip.at({ resting: !state.playing, beat: step?.kind === "beat" });
    if (notesWindow?.closed()) notesWindow = undefined;
    notesWindow?.show(speakerNote(lines, here));
  };

  // A part's details (decisions 088, 095): what the node or edge is, as its author describes it.
  const closePart = element<HTMLButtonElement>(".close-part");
  const ask = askHook(data.ask);
  buttons.ask.hidden = ask === undefined;
  if (ask) {
    buttons.ask.setAttribute("aria-label", ask.label);
    buttons.ask.addEventListener("click", () => ask.ask());
  }
  const showPart = (ref: PartRef, here: number) => {
    const step = steps[here];
    const about = aboutPart(ref, { graph, notes }, step?.kind === "beat" ? step.id : undefined);
    if (!about) return;
    drawnFor = here;
    fillDetails(partDetails, about, ask);
  };
  const openPart = (ref: PartRef) => {
    chosen = ref;
    tip.done();
    parts.choose(ref);
    showPart(ref, stepIndex(steps, state.t));
    details.forget();
    partDetails.hidden = false;
    placeDetails();
    closePart.focus({ preventScroll: true });
    partDetails.scrollIntoView({ block: "nearest" });
  };
  const hidePart = () => {
    const was = chosen;
    chosen = undefined;
    parts.choose(undefined);
    partDetails.hidden = true;
    placeDetails();
    if (was) parts.focus(was);
  };
  closePart.addEventListener("click", hidePart);
  // Escape closes the panel the reader is in, and leaves the other open.
  const escapes = (panel: HTMLElement, close: () => void) =>
    panel.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    });
  escapes(partDetails, hidePart);
  // A click on the picture itself, on no part of it, closes them too.
  viewport.addEventListener("click", (event) => {
    if (chosen && !(event.target as Element).closest(".part-node, .part-edge")) hidePart();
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
    left = state.playing && !before.playing && state.t === before.t ? before : undefined;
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
      player = await drawPlayer();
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
  const toggleFullScreen = () => (isFull() ? document.exitFullscreen() : whole.requestFullscreen());
  buttons.full.addEventListener("click", () => toggleFullScreen());
  const showFull = () => {
    const full = isFull();
    buttons.full.setAttribute("aria-pressed", String(full));
    // Leaving full screen (Escape) ends presenting too.
    if (!full && presenting()) void present(false);
  };
  // Presenting (12.3): the presenter speaks, so the page's voice goes quiet.
  let notesWindow: NotesWindow | undefined;
  /** Whether presenting went full screen itself, so ending it leaves a full screen the reader chose. */
  let presentedFull = false;
  // Presenting and the notes are the page's: an element is one part of a page someone reads.
  buttons.present.hidden = !place.page || !document.fullscreenEnabled;
  buttons.notes.hidden = !place.page || inChat(place);
  const showPresenting = (on: boolean) => {
    place.marks.classList.toggle("presenting", on);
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
      const full = await whole.requestFullscreen().then(
        () => true,
        () => false,
      );
      if (!full) return;
      presentedFull = true;
    }
    showPresenting(true);
  };
  const presenting = () => place.marks.classList.contains("presenting");
  buttons.present.addEventListener("click", () => void present(true));
  const openNotes = () => {
    if (notesWindow?.closed()) notesWindow = undefined;
    notesWindow ??= openNotesWindow(graph.title, (move) => go({ type: move }));
    draw();
  };
  buttons.notes.addEventListener("click", openNotes);
  // The page hears every key; an element, only those pressed while the reader is in it.
  const keys: EventTarget = place.page ? document : whole;
  keys.addEventListener("keydown", (pressed) => {
    const event = pressed as KeyboardEvent;
    // A focused button or link answers Space and Enter itself; in an element, the event names its host.
    const target = event.composedPath()[0];
    if (target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement)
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
  const followAddress = () => {
    const to = stepFromHash(location.hash, steps);
    if (to !== undefined && to !== stepIndex(steps, state.t)) go({ type: "jump", to });
  };

  const placePanels = () => {
    transcript.place();
    placeDetails();
  };
  new ResizeObserver(([entry]) => {
    const width = entry?.contentRect.width ?? stage.width;
    viewport.style.setProperty("--scale", String(width / stage.width));
    tip.fit(width);
    placePanels();
  }).observe(viewport);

  // What it hears outside itself, all here: each would keep a player that has left.
  let heard: AbortController | undefined;
  const comeBack = () => {
    if (heard) return;
    heard = new AbortController();
    const { signal } = heard;
    document.addEventListener("fullscreenchange", showFull, { signal });
    // A window can grow taller and leave the stage as it is, with room under it now.
    window.addEventListener("resize", placePanels, { signal });
    // What it missed while it was away.
    showFull();
    if (!place.page) return;
    window.addEventListener("pagehide", () => notesWindow?.close(), { signal });
    window.addEventListener("hashchange", followAddress, { signal });
  };
  const leave = () => {
    heard?.abort();
    heard = undefined;
    if (state.playing) go({ type: "pause" });
    // With less motion, a step stands still while its voice speaks.
    voice.say(undefined);
  };
  comeBack();

  const showTranscript = (open: boolean) => {
    transcript.show(open);
    placeDetails();
  };
  buttons.openTranscript.addEventListener("click", () =>
    showTranscript(transcriptEl.hidden === true),
  );
  transcript.close.addEventListener("click", () => showTranscript(false));
  escapes(transcriptEl, () => showTranscript(false));

  showMode();
  tip.fit(viewport.clientWidth);
  draw();
  main.removeAttribute("aria-busy");
  place.marks.dataset.ready = "true";
  // After the page is ready, since the link takes a moment to compress.
  if (config.mark) {
    viewport.append(markLink(logo !== undefined && config.logo?.corner === "top-right"));
  }
  void offerMakeOwn(
    place,
    buttons.makeOwn,
    {
      graph,
      storyboard,
      ...blockNotes(notes),
      // Boxes placed by hand come along, so the copy is laid out as this one is.
      ...(Object.keys(layout.overrides).length > 0 ? { placed: layout.overrides } : {}),
    },
    data.app ?? HOSTED_APP_URL,
  );
  return { leave, comeBack };
};

/**
 * Make your own from this (12.4, decision 094): the project as an explain
 * block in a link to an app. Offered only where the block reads back as the
 * project (a label the format cannot carry would make another one), where
 * the browser can compress it, and not in a chat, which has no page of its
 * own to leave (an embed on any other page has).
 */
const offerMakeOwn = async (
  place: Place,
  button: HTMLButtonElement,
  project: Explained,
  app: string,
): Promise<void> => {
  if (inChat(place) || typeof CompressionStream !== "function") return;
  const { text, notes } = exportExplain(project);
  if (notes.length > 0) return;
  const link = makeOwnLink(app, await linkPayload(text));
  button.addEventListener("click", () => window.open(link, "_blank", "noopener"));
  button.dataset.link = link;
  button.hidden = false;
};

/** Whether the page is in a chat, which gave it its project (decision 062), rather than any other page's frame. */
const inChat = (place: Place): boolean => place.page && document.body.classList.contains("in-chat");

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
