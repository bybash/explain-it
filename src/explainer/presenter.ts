import type { Move, SpeakerNote } from "../share/explainer.ts";

/** A step either way, as the page's moves name it. */
export type StepMove = Extract<Move["type"], "next" | "prev">;

/** The notes window's look: big, plain text to read from a laptop while the stage is on the projector. */
const NOTES_STYLE = `
  body { font: 18px/1.5 system-ui, sans-serif; margin: 0; padding: 24px; background: #111827; color: #f9fafb; }
  header { display: flex; gap: 12px; align-items: baseline; color: #9ca3af; font-size: 15px; }
  h1 { font-size: 28px; line-height: 1.25; margin: 12px 0; }
  .say { font-size: 22px; color: #e5e7eb; }
  .coming { margin-top: 24px; color: #9ca3af; }
  nav { margin-top: 24px; display: flex; gap: 12px; }
  button { font: inherit; padding: 8px 20px; border-radius: 8px; border: 1px solid #4b5563; background: #1f2937; color: inherit; cursor: pointer; }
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

const add = (parent: HTMLElement, tag: string, className: string, text: string): HTMLElement => {
  const element = parent.ownerDocument.createElement(tag);
  element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
};

/**
 * Opens the speaker notes in a second window, which the page fills as it
 * steps; its buttons and keys step the page. Undefined where the browser
 * gives no window (a blocked pop-up, a chat's frame).
 */
export const openNotesWindow = (
  title: string,
  step: (move: StepMove) => void,
): NotesWindow | undefined => {
  // A window of its own each time, so two pages never share one.
  const opened = window.open("", "_blank", "popup,width=560,height=640");
  if (!opened) return undefined;
  const doc = opened.document;
  doc.title = `Notes: ${title}`;
  const style = doc.createElement("style");
  style.textContent = NOTES_STYLE;
  doc.head.replaceChildren(style);
  const main = doc.createElement("main");
  doc.body.replaceChildren(main);
  doc.addEventListener("keydown", (event) => {
    const move = PRESENTER_KEYS[event.key];
    if (!move) return;
    event.preventDefault();
    step(move);
  });
  let shown = "";
  return {
    show: (note) => {
      // The page draws every frame while a step plays; the notes change only with the step.
      const key = JSON.stringify(note);
      if (key === shown) return;
      shown = key;
      main.replaceChildren();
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
      ] as const) {
        const button = add(nav, "button", move, label);
        button.addEventListener("click", () => step(move));
      }
    },
    close: () => opened.close(),
    closed: () => opened.closed,
  };
};
