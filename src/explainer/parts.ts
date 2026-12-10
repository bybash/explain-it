// The stage's parts as buttons, and the drawer that says what one is
// (decision 088). What the drawer says is worked out in share/parts.ts;
// this file only draws it and listens.

import type { Graph } from "../schema/graph.ts";
import type { PartAbout, PartRef } from "../share/parts.ts";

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
      el.setAttribute("aria-label", `${labels.get(keyOf(ref)) ?? ref.id}: what it does`);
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
    /** Marks the part whose drawer is open, in every scene it is in. */
    choose: (ref: PartRef | undefined) => {
      for (const [el, drawn] of all()) el.classList.toggle("chosen", is(drawn, ref));
    },
    /** Gives the focus back to the part, in the scene shown. */
    focus: (ref: PartRef) => {
      const shown = all().find(
        ([el, drawn]) => is(drawn, ref) && (el as SVGElement).checkVisibility?.() !== false,
      );
      (shown?.[0] as SVGElement | undefined)?.focus();
    },
  };
};

const listItem = (child: Node | string): HTMLLIElement => {
  const li = document.createElement("li");
  li.append(child);
  return li;
};

/**
 * Writes what the drawer says of a part: what it is, its note, what it does
 * in the step shown (`beat`, none for a card), and the steps it is in, each
 * a link to step there.
 */
export const fillDrawer = (
  drawer: HTMLElement,
  about: PartAbout,
  {
    here,
    beat,
    stepOfBeat,
    jump,
  }: {
    /** Steps there: a link's own address may not move a page in a chat, nor one already at it. */
    readonly jump: (step: number) => void;
    readonly here: number;
    readonly beat: string | undefined;
    readonly stepOfBeat: ReadonlyMap<string, number>;
  },
): void => {
  const find = <T extends HTMLElement>(selector: string): T => {
    const found = drawer.querySelector<T>(selector);
    if (!found) throw new Error(`missing ${selector}`);
    return found;
  };
  find("h2").textContent = about.label;
  find(".part-what").textContent = about.what;
  const note = find(".part-note");
  note.hidden = about.note === undefined;
  note.textContent = about.note ?? "";
  const now = about.beats.find((b) => b.beat === beat);
  const lines = now ? [...now.doing, ...(now.note ? [now.note] : [])] : [];
  let said: HTMLElement;
  if (lines.length > 0) {
    said = document.createElement("ul");
    said.append(...lines.map(listItem));
  } else {
    said = document.createElement("p");
    said.textContent = now ? "It is on screen." : "It does nothing in this step.";
  }
  find(".part-now").replaceChildren(said);
  find(".part-steps").replaceChildren(
    ...about.beats.flatMap((b) => {
      const at = stepOfBeat.get(b.beat);
      if (at === undefined) return [];
      const link = document.createElement("a");
      link.href = `#step=${at + 1}`;
      link.textContent = `${at + 1}. ${b.caption}`;
      if (at === here) link.setAttribute("aria-current", "step");
      link.addEventListener("click", (event) => {
        event.preventDefault();
        jump(at);
      });
      return [listItem(link)];
    }),
  );
};
