import { FRAME_TYPES, LINE_TYPES, SHAPE_KINDS } from "../schema/excalidraw.ts";
import { fitLabel } from "../schema/graph.ts";

/** The first few names a note gives of many, and how much of a long one. */
const SHOWN = 3;
const MAX_SHOWN = 40;

/** The first names, in quotes, and how many more there are. */
const some = (names: readonly string[]): string => {
  const first = names
    .slice(0, SHOWN)
    .map((name) => `"${name.length > MAX_SHOWN ? `${fitLabel(name, MAX_SHOWN)}…` : name}"`);
  const more = names.length - first.length;
  return `${first.join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
};

const READ_TYPES = new Intl.ListFormat("en-GB").format(
  [...Object.keys(SHAPE_KINDS), ...LINE_TYPES, ...FRAME_TYPES.slice(0, 1)].map((t) => `${t}s`),
);

/** A sentence for one, and for more than one. */
const say = (n: number, one: string, more: string): string[] =>
  n === 0 ? [] : [`${n} ${n === 1 ? one : more}`];
/** The same, ending with the names there are. */
const sayNames = (names: readonly string[], n: number, one: string, more: string): string[] =>
  say(n, one, more).map((note) => (names.length > 0 ? `${note}: ${some(names)}` : note));

/** What reading a drawing left out or made up, one note for all that are alike. */
export const NOTES = {
  /** Frames, groups or shapes that are given a name. */
  nameless: (what: string, made: readonly string[]) =>
    say(
      made.length,
      `${what} has no name, so it is ${some(made)}`,
      `${what}s have no name, so they are ${some(made)}`,
    ),
  aroundGroups: (names: readonly string[]) =>
    sayNames(
      names,
      names.length,
      "group is left out, as it holds only other groups",
      "groups are left out, as they hold only other groups",
    ),
  /** Groups that an arrow joins. */
  standIns: (names: readonly string[]) =>
    sayNames(
      names,
      names.length,
      "group is joined by an arrow, so a node in it stands for it",
      "groups are joined by an arrow, so a node in each stands for it",
    ),
  decoration: (n: number) =>
    say(
      n,
      "shape is left out, as it has no name and no arrow",
      "shapes are left out, as they have no name and no arrow",
    ),
  steps: (n: number) => say(n, "step number is left out", "step numbers are left out"),
  guessed: (n: number) =>
    say(
      n,
      "arrow is joined to the nearest shape, as it is not attached to one",
      "arrows are joined to the nearest shape, as they are not attached to one",
    ),
  /** Arrows with two heads, as they are drawn: `A → B`. */
  bothWays: (drawn: readonly string[]) =>
    sayNames(
      drawn,
      drawn.length,
      "arrow points both ways, so it is drawn one way",
      "arrows point both ways, so they are drawn one way",
    ),
  /** Arrows or lines, with the labels of those that have one. */
  notJoined: (type: string, n: number, labels: readonly string[]) =>
    sayNames(
      labels,
      n,
      `${type} is left out, as it is not joined to a shape at both ends`,
      `${type}s are left out, as they are not joined to a shape at both ends`,
    ),
  texts: (texts: readonly string[]) =>
    sayNames(
      texts,
      texts.length,
      "text is left out, as it is not on a shape or an arrow",
      "texts are left out, as they are not on a shape or an arrow",
    ),
  notRead: (type: string, n: number) =>
    say(
      n,
      `${type} is left out, as only ${READ_TYPES} are read`,
      `${type}s are left out, as only ${READ_TYPES} are read`,
    ),
};
