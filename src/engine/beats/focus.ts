import { edgeTarget, USED } from "../edges/flow.ts";
import { dimTweens, nodeTarget, QUIET, subjectTweens, zoneTarget } from "../iso/tweens.ts";
import { overlayTarget } from "../overlays/tweens.ts";
import type { TweenSpec } from "../timeline.ts";

/**
 * A change of a scene's focus: the nodes it keeps, and whether the rest are
 * only `quiet`, as at the start of a beat about them, or fade back as far as
 * a dim takes them; keeping none means keeping all.
 */
export type Focus = {
  readonly at: number;
  readonly kept?: ReadonlySet<string>;
  readonly quiet?: boolean;
};

/** The nodes a beat is about, from its start: their name tags are solid (16.3). */
export type Subjects = { readonly at: number; readonly nodes: ReadonlySet<string> };

/**
 * What a scene's focus can fade: its nodes, the edges it draws and what they
 * join, the zones its nodes are in, the badges and callouts on its nodes (by
 * overlay id), and where each is drawn.
 */
export type FocusScene = {
  readonly nodes: readonly string[];
  readonly edges: readonly string[];
  readonly edgeEnds: ReadonlyMap<string, readonly [string, string]>;
  readonly zoneOf: ReadonlyMap<string, string | undefined>;
  readonly onNode: ReadonlyMap<string, string>;
  readonly inScene: (id: string) => string;
};

/**
 * A scene's focus as its beats go (SPEC, Timing; decisions 035 and 107):
 * from a dim's start, every node it does not keep, and each edge touching
 * one, fades back, and what it keeps comes back, so a later dim moves the
 * focus and a node both keep stays bright. Each beat, as it starts, keeps
 * the nodes it is about and quiets the others, less than a dim does, and
 * the lines less than the nodes (decision 110); a beat about none brings
 * everything back. The last focus holds through the scene's fade-out. What
 * belongs to a node fades with it: the badges and callouts on it, and its
 * zone, label and all, once the focus keeps none of the zone's nodes.
 */
export const focusTweens = (
  { nodes, edges, edgeEnds, zoneOf, onNode, inScene }: FocusScene,
  focuses: readonly Focus[],
): TweenSpec[] => {
  const zones = new Set(nodes.flatMap((n) => zoneOf.get(n) ?? []));
  const tweens: TweenSpec[] = [];
  let before = new Map<string, number>();
  // Of the changes at one moment, a beat's start and a dim as it starts, the last is the focus.
  const changes = focuses.filter((f, i) => focuses[i + 1]?.at !== f.at);
  for (const { at, kept, quiet = false } of changes) {
    const [level, lineLevel] = quiet ? [QUIET, USED] : [1, 1];
    const outOfFocus = new Set(kept ? nodes.filter((n) => !kept.has(n)) : []);
    const lines = edges
      .filter((e) => edgeEnds.get(e)?.some((n) => outOfFocus.has(n)))
      .map((e) => [edgeTarget(inScene(e)), lineLevel] as const);
    const others = [
      ...[...outOfFocus].map((n) => nodeTarget(inScene(n))),
      ...[...zones]
        .filter((z) => nodes.every((n) => zoneOf.get(n) !== z || outOfFocus.has(n)))
        .map((z) => zoneTarget(inScene(z))),
      ...[...onNode].filter(([, n]) => outOfFocus.has(n)).map(([id]) => overlayTarget(id)),
    ];
    const now = new Map([...lines, ...others.map((target) => [target, level] as const)]);
    for (const target of new Set([...before.keys(), ...now.keys()])) {
      const from = before.get(target) ?? 0;
      const to = now.get(target) ?? 0;
      if (from !== to) tweens.push(...dimTweens(target, at, from, to));
    }
    before = now;
  }
  return tweens;
};

/** Each beat's subjects take a solid name tag as it starts, and give it back as the next starts. */
export const subjectsTweens = (
  inScene: (id: string) => string,
  beats: readonly Subjects[],
): TweenSpec[] => {
  const tweens: TweenSpec[] = [];
  let before = new Set<string>();
  for (const { at, nodes } of beats) {
    for (const n of nodes)
      if (!before.has(n)) tweens.push(...subjectTweens(nodeTarget(inScene(n)), at, 0, 1));
    for (const n of before)
      if (!nodes.has(n)) tweens.push(...subjectTweens(nodeTarget(inScene(n)), at, 1, 0));
    before = new Set(nodes);
  }
  return tweens;
};
