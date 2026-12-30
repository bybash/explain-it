import {
  type ExcalidrawElement as Element,
  isShape,
  LINE_TYPES,
  textOf,
} from "../schema/excalidraw.ts";
import { MAX_GRAPH_NODES } from "../schema/graph.ts";
import {
  areaOf,
  boxOf,
  distanceTo,
  distanceToBorder,
  holdsBox,
  holdsPoint,
  middleOf,
  type Placed,
  type Point,
} from "./geometry.ts";

/**
 * How near an arrow has to end to a shape to join it, in the drawing's own
 * pixels: people stop an arrow a little short of what it points at. Further
 * out, more ends meet the wrong neighbour (decision 130).
 */
const REACH = 20;

/** What an arrow joins, by its elements' ids; `guessed` when an end was found by where it is. */
export type Join = { readonly from: string; readonly to: string; readonly guessed: boolean };

/** What a drawing says, by what is attached and by where things are (decision 130). */
export type Reading = {
  /** The elements that are nodes: a group is one when an arrow joins it. */
  readonly nodes: ReadonlySet<string>;
  /** The text that names a shape, by the shape's id. */
  readonly names: ReadonlyMap<string, Element>;
  /** What each arrow or line joins, by its id; none when an end joins nothing. */
  readonly joins: ReadonlyMap<string, Join>;
  /** Shapes that hold only a step's number, joined to nothing. */
  readonly steps: ReadonlySet<string>;
} & Groups;

type Groups = {
  /** The shapes around others that are groups. */
  readonly groups: ReadonlySet<string>;
  /** The innermost group that holds an element, by the element's id. */
  readonly groupOf: ReadonlyMap<string, string>;
  /** Shapes that hold nothing but other groups. */
  readonly aroundGroups: ReadonlySet<string>;
  /** Shapes that are one with another: a nameless one round it, or an icon in it. */
  readonly partOf: ReadonlyMap<string, string>;
};

/** The text attached to each element that has one, by the element's id. */
export const attachedText = (elements: readonly Element[]): ReadonlyMap<string, Element> => {
  const texts = new Map<string, Element>();
  for (const e of elements)
    if (e.type === "text" && e.containerId && textOf(e) && !texts.has(e.containerId))
      texts.set(e.containerId, e);
  return texts;
};

/** Text that is only a number: people number the steps of a flow with these. */
const isNumber = (text: Element | undefined) => /^\d{1,2}$/.test((text && textOf(text)) ?? "");

/**
 * Names each shape: by the text attached to it, else by the top one of the
 * texts that lie on it. `onShape` is the shape a text is a part of; `around`
 * the shapes round others that have words.
 */
const nameShapes = (
  attached: ReadonlyMap<string, Element>,
  shapes: readonly Placed[],
  freeTexts: readonly Placed[],
) => {
  const names = new Map(attached);
  const liesOn = new Map<string, string>();
  for (const { element, box } of freeTexts) {
    const under = shapes.find((shape) => holdsPoint(shape.box, middleOf(box)));
    if (under) liesOn.set(element.id, under.element.id);
  }
  const hasWords = new Set([
    ...names.keys(),
    ...freeTexts.flatMap(({ element }) =>
      isNumber(element) ? [] : (liesOn.get(element.id) ?? []),
    ),
  ]);
  const around = new Set<string>();
  for (const { element, box } of shapes) {
    const held = shapes.filter((inner) => holdsBox(box, inner.box));
    const isAround = held.some((inner) => hasWords.has(inner.element.id));
    if (isAround) around.add(element.id);
    if (names.has(element.id)) continue;
    // A title is above or below all that is in the shape: text between is about something in it.
    const isBetween = (text: Placed) =>
      isAround &&
      held.some((inner) => inner.box.bottom <= text.box.top) &&
      held.some((inner) => inner.box.top >= text.box.bottom);
    const candidates = freeTexts.filter(
      (text) => liesOn.get(text.element.id) === element.id && !isBetween(text),
    );
    const name = candidates.find((text) => !isNumber(text.element)) ?? candidates[0];
    if (name) names.set(element.id, name.element);
  }
  const onShape = (text: Element): string | undefined => {
    const shape = liesOn.get(text.id);
    // In a shape around others, any text but its name stands alone.
    if (shape === undefined || (around.has(shape) && names.get(shape) !== text)) return;
    return shape;
  };
  return { names, around, onShape };
};

/**
 * The groups among `shapes`, which come smallest first, and the innermost
 * group of each of `parts`: the shapes and texts that are named or joined.
 */
const groupShapes = (
  shapes: readonly Placed[],
  parts: readonly Placed[],
  isNamed: (id: string) => boolean,
  joined: ReadonlySet<string>,
): Groups => {
  const groups = new Set<string>();
  const groupOf = new Map<string, string>();
  const partOf = new Map<string, string>();
  const aroundGroups = new Set<string>();
  for (const { element, box } of shapes) {
    const within = parts
      .filter((part) => holdsBox(box, part.box) && !partOf.has(part.element.id))
      .map((part) => part.element);
    const [only] = within;
    if (!only) continue;
    // Two shapes, one in the other, with one name between them are one.
    if (within.length === 1 && !groups.has(only.id)) {
      if (!isNamed(element.id)) {
        partOf.set(element.id, only.id);
        continue;
      }
      if (isShape(only.type) && !isNamed(only.id)) {
        partOf.set(only.id, element.id);
        continue;
      }
    }
    const own = within.filter(
      ({ id }) => !groupOf.has(id) && !groups.has(id) && !aroundGroups.has(id),
    );
    if (own.length > 0 || joined.has(element.id)) {
      groups.add(element.id);
      for (const { id } of own) groupOf.set(id, element.id);
    } else aroundGroups.add(element.id);
  }
  return { groups, groupOf, partOf, aroundGroups };
};

const endsOf = (joins: Iterable<Join>) => new Set([...joins].flatMap(({ from, to }) => [from, to]));

/**
 * Reads a drawing by where its elements are, for what its author did not
 * attach: text on a shape names it, an arrow that ends at a shape joins it,
 * and a shape around others is a group. What is attached always wins, and an
 * element without a place is only what it is attached to.
 */
export const readPlaces = (elements: readonly Element[]): Reading => {
  const all = readWith(elements, { textNodes: true });
  // Text of its own is a node only while there is room, so it never costs a drawing its shapes.
  return all.nodes.size <= MAX_GRAPH_NODES ? all : readWith(elements, { textNodes: false });
};

const readWith = (
  elements: readonly Element[],
  { textNodes }: { readonly textNodes: boolean },
): Reading => {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const placed = (wanted: (e: Element) => boolean): Placed[] =>
    elements.flatMap((element) => {
      const box = wanted(element) ? boxOf(element) : undefined;
      return box ? [{ element, box }] : [];
    });
  // The smallest first, so the first shape that holds something is the innermost.
  const shapes = placed((e) => isShape(e.type)).sort((a, b) => areaOf(a.box) - areaOf(b.box));
  const isFree = (e: Element) =>
    e.type === "text" && textOf(e) !== undefined && !(e.containerId && byId.has(e.containerId));
  const freeTexts = placed(isFree).sort((a, b) => a.box.top - b.box.top);
  const attached = [...attachedText(elements)].filter(([id]) => isShape(byId.get(id)?.type ?? ""));
  const { names, around, onShape } = nameShapes(new Map(attached), shapes, freeTexts);

  // Numbers are a flow's steps beside shapes with words; with none, they are the names there are.
  const hasWords = [...names.values()].some((text) => !isNumber(text));
  const isStep = ({ id }: Element) => hasWords && isNumber(names.get(id) ?? byId.get(id));
  const ownTexts = textNodes ? freeTexts.filter(({ element }) => !onShape(element)) : [];

  const nearest = (things: readonly Placed[], point: Point): string | undefined => {
    let best: { readonly id: string; readonly distance: number } | undefined;
    for (const { element, box } of things) {
      if (isStep(element)) continue;
      // Inside a shape around others is not at that shape, unless it is by its border.
      const distance = (around.has(element.id) ? distanceToBorder : distanceTo)(box, point);
      if (distance <= REACH && (!best || distance < best.distance))
        best = { id: element.id, distance };
    }
    return best?.id;
  };
  type End = { readonly id: string; readonly guessed: boolean };
  const endAt = (arrow: Element, end: "start" | "end"): End | undefined => {
    const found = (id: string | undefined, guessed: boolean) =>
      id === undefined ? undefined : { id, guessed };
    const to = byId.get(arrow[`${end}Binding`]?.elementId ?? "");
    if (to && isShape(to.type)) return found(to.id, false);
    if (to && isFree(to)) return found(onShape(to) ?? (textNodes ? to.id : undefined), false);
    if (to) {
      // Attached to a picture or the like: at most the shape it is on, never a neighbour.
      const box = boxOf(to);
      const under = box && shapes.find((shape) => holdsBox(shape.box, box))?.element.id;
      return found(under !== undefined && around.has(under) ? undefined : under, true);
    }
    // A line is mostly decoration, so it joins only what it is attached to.
    if (arrow.type !== "arrow") return;
    const [dx, dy] = arrow.points?.at(end === "start" ? 0 : -1) ?? [];
    if (arrow.x === undefined || arrow.y === undefined) return;
    if (dx === undefined || dy === undefined) return;
    const point = { x: arrow.x + dx, y: arrow.y + dy };
    return found(nearest(shapes, point) ?? nearest(ownTexts, point), true);
  };
  const drawnJoins = new Map<string, Join>();
  for (const arrow of elements.filter((e) => LINE_TYPES.includes(e.type))) {
    const from = endAt(arrow, "start");
    const to = endAt(arrow, "end");
    const guessed = Boolean(from?.guessed || to?.guessed);
    if (from && to && !(guessed && from.id === to.id))
      drawnJoins.set(arrow.id, { from: from.id, to: to.id, guessed });
  }

  const drawnEnds = endsOf(drawnJoins.values());
  const steps = new Set(
    elements
      .filter((e) => isShape(e.type) && isStep(e) && !drawnEnds.has(e.id))
      .map((step) => step.id),
  );
  const parts = [...shapes, ...ownTexts].filter(
    ({ element: { id } }) => drawnEnds.has(id) || (names.has(id) && !steps.has(id)),
  );
  const found = groupShapes(
    shapes.filter(({ element }) => !steps.has(element.id)),
    parts,
    (id) => names.has(id),
    drawnEnds,
  );

  // An arrow to a part of a shape is an arrow to that shape, and one between the two is none.
  const wholeOf = (id: string): string => {
    const whole = found.partOf.get(id);
    return whole === undefined ? id : wholeOf(whole);
  };
  const joins = new Map<string, Join>();
  for (const [id, join] of drawnJoins) {
    const [from, to] = [wholeOf(join.from), wholeOf(join.to)];
    if (from !== to || join.from === join.to) joins.set(id, { ...join, from, to });
  }
  const ends = endsOf(joins.values());
  const isNode = ({ id }: Element) =>
    ends.has(id) ||
    (names.has(id) &&
      !(
        found.groups.has(id) ||
        found.partOf.has(id) ||
        found.aroundGroups.has(id) ||
        steps.has(id)
      ));
  return {
    nodes: new Set(elements.filter(isNode).map((e) => e.id)),
    names,
    joins,
    steps,
    ...found,
  };
};
