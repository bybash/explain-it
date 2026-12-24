// The stage's parts as buttons, and the details that say what one is
// (decision 088). What they say is worked out in share/parts.ts;
// this file only draws it and listens.

import type { Graph } from "../schema/graph.ts";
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
 * Writes a part's details (decision 095): its name and kind,
 * what a node gets and sends, and the author's description, link and note for the step shown, each only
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
  shown(".part-note", about.note);
  shown(".part-now", about.now);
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
