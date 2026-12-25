// The stage's parts as buttons, and the details that say what one is
// (decision 088). What they say is worked out in share/parts.ts;
// this file only draws it and listens.

import type { Graph } from "../schema/graph.ts";
import type { PartStatus } from "../schema/notes.ts";
import type { PartAbout, PartFlow, PartRef } from "../share/parts.ts";

/** What a drawn element is. A flow's label is not a target: it stays in place, unseen, once its edge has gone. */
type Drawn = PartRef;

/** One key per part, so two refs to the same part compare equal. */
const keyOf = (ref: PartRef): string => `${ref.kind}:${ref.id}`;

/** A stage element as a part. An edge's id on the stage is scoped by its scene's layer: `scene/edge`. */
const drawnOf = (el: Element): Drawn | undefined => {
  const id = el.getAttribute("data-id") ?? "";
  if (el.classList.contains("node")) return { kind: "node", id };
  const edge = id.slice(id.indexOf("/") + 1);
  return edge ? { kind: "edge", id: edge } : undefined;
};

/**
 * The stage's nodes and edges as parts a reader can open: each is a button,
 * by pointer and by keyboard, named for what it is; an edge gets a wider,
 * unseen line to aim at, kept on its drawn line. The stage is drawn again
 * when the theme changes, so `wire` finds the parts again.
 */
export const partsOn = (
  frame: HTMLElement,
  graph: Pick<Graph, "nodes" | "edges">,
  open: (ref: PartRef) => void,
) => {
  const labels = new Map([
    ...graph.nodes.map((n) => [keyOf({ kind: "node", id: n.id }), n.label] as const),
    ...graph.edges.map((e) => [keyOf({ kind: "edge", id: e.id }), e.label ?? e.id] as const),
  ]);
  const all = (): [Element, Drawn][] =>
    [...frame.querySelectorAll(".scene-layer .node, .scene-layer .edge")].flatMap((el) => {
      const drawn = drawnOf(el);
      return drawn ? [[el, drawn] as [Element, Drawn]] : [];
    });
  const wire = () => {
    for (const [el, drawn] of all()) {
      const ref = drawn;
      el.classList.add(`part-${drawn.kind}`);
      el.addEventListener("click", () => open(ref));
      el.setAttribute("tabindex", "0");
      el.setAttribute("role", "button");
      el.setAttribute("aria-label", `${labels.get(keyOf(ref)) ?? ref.id}: what it is`);
      el.addEventListener("keydown", (event) => {
        const key = (event as KeyboardEvent).key;
        if (key !== "Enter" && key !== " ") return;
        // The page's own keys would step the video: this one opens the part.
        event.preventDefault();
        event.stopPropagation();
        open(ref);
      });
      if (drawn.kind === "edge") {
        const hit = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
        hit.setAttribute("class", "edge-hit");
        el.prepend(hit);
      }
    }
  };
  wire();
  const is = (drawn: Drawn, ref: PartRef | undefined) =>
    ref !== undefined && keyOf(drawn) === keyOf(ref);
  /** The part's element on screen: it may be in several scenes, and not drawn yet in this one. */
  const shown = (ref: PartRef): Element | undefined =>
    all().find(
      ([el, drawn]) => is(drawn, ref) && el.checkVisibility({ opacityProperty: true }),
    )?.[0];
  return {
    wire,
    /** Keeps each edge's unseen line on its drawn one, as the line draws in. */
    follow: () => {
      for (const hit of frame.querySelectorAll(".edge-hit")) {
        const points = hit.parentElement?.querySelector(".edge-line")?.getAttribute("points");
        if (points) hit.setAttribute("points", points);
        else hit.removeAttribute("points");
      }
    },
    /** Marks the part whose details are open, in every scene it is in. */
    choose: (ref: PartRef | undefined) => {
      for (const [el, drawn] of all()) el.classList.toggle("chosen", is(drawn, ref));
    },
    shown,
    /** Gives the focus back to the part, in the scene shown. */
    focus: (ref: PartRef) => (shown(ref) as SVGElement | undefined)?.focus({ preventScroll: true }),
  };
};

/**
 * Writes a part's details (decision 095): its name and kind, whether it
 * exists yet and the code it is (decision 122), what a node gets and sends,
 * and the author's description, link and note for the step shown, each only
 * when there is one. `ask`, when the host offers it, is a button that asks
 * the host about the part.
 */
export const fillDetails = (
  panel: HTMLElement,
  about: PartAbout,
  ask: AskHook | undefined,
): void => {
  const find = <T extends HTMLElement>(selector: string): T => {
    const found = panel.querySelector<T>(selector);
    if (!found) throw new Error(`missing ${selector}`);
    return found;
  };
  find("h2").textContent = about.label;
  find(".part-what").textContent = about.what;
  const shown = (selector: string, text: string | undefined) => {
    const el = find(selector);
    el.hidden = text === undefined;
    el.textContent = text ?? "";
  };
  shown(".part-status", about.status && STATUS_NAMES[about.status]);
  if (about.status) find(".part-status").dataset.status = about.status;
  shown(".part-note", about.note);
  shown(".part-now", about.now);
  fillCode(find(".part-code"), about);
  fillFlows(find(".part-flows"), about.flows ?? []);
  // The link is made here, with its address: the page's markup has none to give it.
  panel.querySelector(".part-link")?.remove();
  const button = find<HTMLButtonElement>(".ask-part");
  if (about.link) {
    const link = document.createElement("a");
    link.className = "part-link";
    link.href = about.link;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Read more";
    button.before(link);
  }
  button.hidden = ask === undefined;
  button.textContent = ask?.label ?? "";
  button.onclick = ask
    ? () => ask.ask({ kind: about.kind, id: about.id, label: about.label })
    : null;
  find(".part-more").hidden = !about.link && button.hidden;
};

const STATUS_NAMES: Readonly<Record<PartStatus, string>> = {
  new: "New",
  changed: "Changed",
  removed: "Removed",
  proposed: "Proposed",
};

/**
 * The functions a node is in the code: each a line, trimmed, with a button
 * for the whole of it. The first one's class is in the heading, and
 * another's above it where the class changes. What is only proposed is said to be suggested. A step to the
 * same part writes nothing again, so what a reader opened stays open.
 */
const fillCode = (section: HTMLElement, { id, code = [], status }: PartAbout): void => {
  const says = JSON.stringify([id, code, status]);
  if (section.dataset.says === says) return;
  section.dataset.says = says;
  section.hidden = code.length === 0;
  const title = section.querySelector(".code-title");
  const first = section.querySelector(".code-class");
  const list = section.querySelector("ul");
  if (!title || !first || !list) throw new Error("missing the code's list");
  title.textContent = status === "proposed" ? "Suggested code" : "Code";
  first.textContent = code[0]?.class ?? "";
  list.replaceChildren(
    ...code.map((one, i) => {
      const item = document.createElement("li");
      if (i > 0 && one.class !== code[i - 1]?.class) {
        const name = document.createElement("span");
        name.className = "code-class";
        name.textContent = one.class ?? "In no class";
        name.classList.toggle("none", !one.class);
        item.append(name);
      }
      const signature = document.createElement("code");
      signature.id = `part-code-${i}`;
      signature.textContent = one.signature;
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", "Show the whole signature");
      button.setAttribute("aria-controls", signature.id);
      button.setAttribute("aria-expanded", "false");
      item.append(signature, button);
      return item;
    }),
  );
};

/**
 * Lets a reader open a trimmed signature, by its button or by a click on it,
 * and close it again. `changed` is told each time, as the details are then
 * another size.
 */
export const signaturesIn = (panel: HTMLElement, changed: (opened: boolean) => void) => {
  const list = panel.querySelector(".part-code ul");
  if (!list) throw new Error("missing the code's list");
  list.addEventListener("click", (event) => {
    const item = (event.target as Element).closest("li");
    const button = item?.querySelector("button");
    if (!item || !button || item.classList.contains("fits")) return;
    // Words being selected, to copy them, are not a click to open.
    const root = panel.getRootNode() as Document & { getSelection?: () => Selection | null };
    const selected = (root.getSelection?.() ?? document.getSelection())?.toString();
    if (selected && !(event.target as Element).closest("button")) return;
    const open = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", String(open));
    changed(open);
  });
  return {
    /** Offers the button only where a signature is trimmed, which its width decides. */
    trim: () => {
      for (const item of list.children) {
        const signature = item.querySelector("code");
        const open = item.querySelector("button")?.getAttribute("aria-expanded") === "true";
        if (!signature || open) continue;
        item.classList.toggle("fits", signature.scrollWidth <= signature.clientWidth);
      }
    },
  };
};

/** What a node gets and sends, a row for each way with every edge that goes it. */
const fillFlows = (list: HTMLElement, flows: readonly PartFlow[]): void => {
  const add = (tag: string, text: string, parent: HTMLElement) => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  list.hidden = flows.length === 0;
  list.replaceChildren();
  for (const [way, title, side] of [
    ["gets", "Gets", "from"],
    ["sends", "Sends", "to"],
  ] as const) {
    const going = flows.filter((flow) => flow.way === way);
    if (going.length === 0) continue;
    const row = add("div", "", list);
    add("dt", title, row);
    for (const { what, other } of going) {
      const each = add("dd", "", row);
      if (what) add("b", what, each);
      add("span", `${side} ${other}`, each);
    }
  }
};

/** A host's question button (decision 095): its label, and what a press tells the host. */
export type AskHook = {
  readonly label: string;
  readonly ask: (part?: PartRef & { readonly label: string }) => void;
};
