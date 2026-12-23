import type { Move, SpeakerNote } from "../share/explainer.ts";

/** A step either way, as the page's moves name it. */
export type StepMove = Extract<Move["type"], "next" | "prev">;

/** The notes window's look: big, plain text to read from a laptop while the stage is on the projector. */
const NOTES_STYLE = `
  body { font: 18px/1.5 Inter, system-ui, sans-serif; margin: 0; padding: 28px; background: #f3f0ea; color: #141414; }
  header { display: flex; gap: 12px; align-items: baseline; color: #5e5c57; font-size: 15px; font-variant-numeric: tabular-nums; }
  h1 { font-size: 22px; font-weight: 650; line-height: 1.25; letter-spacing: -0.015em; margin: 8px 0 16px; }
  .say { font-size: 28px; line-height: 1.38; margin: 0; }
  .coming { margin: 28px 0 0; padding-top: 16px; border-top: 1px solid #dad5cb; color: #5e5c57; }
  nav { margin-top: 20px; display: flex; gap: 8px; }
  button { font: inherit; font-size: 16px; font-weight: 600; padding: 8px 22px; border-radius: 999px; border: 1.5px solid #141414; background: transparent; color: inherit; cursor: pointer; }
  button.next { background: #141414; color: #f3f0ea; }
  button:focus-visible { outline: 2.5px solid #141414; outline-offset: 2px; }
`;

/** The keys a clicker or a keyboard sends to step: a clicker sends PageDown and PageUp. */
export const PRESENTER_KEYS: Readonly<Record<string, StepMove>> = {
  ArrowRight: "next",
  PageDown: "next",
  ArrowLeft: "prev",
  PageUp: "prev",
};

export type NotesWindow = {
  readonly show: (note: SpeakerNote) => void;
  readonly close: () => void;
  readonly closed: () => boolean;
};

/** Marks the messages between the page and its notes window, where they talk by messages. */
const NOTES_MESSAGE = "explain-it:notes";

const add = (parent: HTMLElement, tag: string, className: string, text: string): HTMLElement => {
  const element = parent.ownerDocument.createElement(tag);
  element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
};

/** A step's notes, as the window's body holds them. */
const notesHtml = (note: SpeakerNote): string => {
  const main = document.createElement("main");
  const header = add(main, "header", "where", "");
  add(header, "span", "count", note.count);
  if (note.scene) add(header, "span", "scene", note.scene);
  add(main, "h1", "caption", note.caption);
  if (note.say) add(main, "p", "say", note.say);
  add(main, "p", "coming", note.next ? `Next: ${note.next}` : "The last step");
  const nav = add(main, "nav", "", "");
  for (const [move, label] of [
    ["prev", "Back"],
    ["next", "Next"],
  ] as const)
    add(nav, "button", move, label).dataset.move = move;
  return main.outerHTML;
};

/** The window's head: its title and its look. */
const notesHead = (title: string): string => {
  const head = document.createElement("head");
  add(head, "title", "", `Notes: ${title}`);
  add(head, "style", "", NOTES_STYLE);
  return head.innerHTML;
};

/** The step a press or a key in the notes window asks for, if any. */
const moveOf = (event: Event): StepMove | undefined => {
  if (event.type === "keydown") return PRESENTER_KEYS[(event as KeyboardEvent).key];
  const move = (event.target as Element | null)?.closest<HTMLElement>("[data-move]")?.dataset.move;
  return move === "next" || move === "prev" ? move : undefined;
};

/** How the page reaches its notes window: puts a step's notes in it, and lets go of it. */
type Reach = { readonly put: (html: string) => void; readonly drop: () => void };

/** Writes in the window itself. Throws where this page may not touch it. */
const byHand = (opened: Window, title: string, step: (move: StepMove) => void): Reach => {
  const doc = opened.document;
  doc.head.innerHTML = notesHead(title);
  for (const type of ["keydown", "click"])
    doc.addEventListener(type, (event) => {
      const move = moveOf(event);
      if (!move) return;
      event.preventDefault();
      step(move);
    });
  return {
    put: (html) => {
      doc.body.innerHTML = html;
    },
    drop: () => {},
  };
};

/**
 * Gives the window a page of its own, which draws the notes it is sent and
 * sends back each step asked for. Each side listens only to the other.
 */
const byMessage = (opened: Window, title: string, step: (move: StepMove) => void): Reach => {
  const script = `
    const type = "${NOTES_MESSAGE}";
    const keys = ${JSON.stringify(PRESENTER_KEYS)};
    const tell = (move) => opener?.postMessage({ type, move }, "*");
    addEventListener("message", (event) => {
      if (event.source === opener && event.data?.type === type) document.body.innerHTML = event.data.html;
    });
    addEventListener("keydown", (event) => {
      if (!Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      tell(keys[event.key]);
    });
    addEventListener("click", (event) => {
      const move = event.target.closest("[data-move]")?.dataset.move;
      if (move) tell(move);
    });
    tell();`;
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8">${notesHead(title)}</head><body></body><script>${script}</script></html>`;
  const address = URL.createObjectURL(new Blob([page], { type: "text/html" }));
  let ready = false;
  let last = "";
  const send = () => {
    if (ready) opened.postMessage({ type: NOTES_MESSAGE, html: last }, "*");
  };
  const heard = (event: MessageEvent) => {
    if (event.source !== opened || event.data?.type !== NOTES_MESSAGE) return;
    const { move } = event.data;
    if (move === "next" || move === "prev") return step(move);
    // Its page is up (or up again, after a reload): it is owed the notes.
    ready = true;
    send();
  };
  window.addEventListener("message", heard);
  opened.location.replace(address);
  return {
    put: (html) => {
      last = html;
      send();
    },
    drop: () => {
      window.removeEventListener("message", heard);
      URL.revokeObjectURL(address);
    },
  };
};

/**
 * Opens the speaker notes in a second window, which follows the page's steps;
 * its buttons and keys step the page. The app serves this page sandboxed, in
 * an origin of its own, where it may not touch a window it opens: there the
 * two talk by messages. A host whose policy lets no such page run its script
 * (the hosted site) shares its origin, so there this page writes the notes
 * itself. Undefined where the browser gives no window (a blocked pop-up, a
 * chat's frame).
 */
export const openNotesWindow = (
  title: string,
  step: (move: StepMove) => void,
): NotesWindow | undefined => {
  // A window of its own each time, so two pages never share one.
  const opened = window.open("", "_blank", "popup,width=560,height=640");
  if (!opened) return undefined;
  const reach = (() => {
    try {
      return byHand(opened, title, step);
    } catch {
      return byMessage(opened, title, step);
    }
  })();
  let shown = "";
  return {
    show: (note) => {
      // The page draws every frame while a step plays; the notes change only with the step.
      const key = JSON.stringify(note);
      if (key === shown) return;
      shown = key;
      reach.put(notesHtml(note));
    },
    close: () => {
      reach.drop();
      opened.close();
    },
    closed: () => {
      if (opened.closed) reach.drop();
      return opened.closed;
    },
  };
};
