import type { ValidationError } from "../schema/errors.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { removeBeat } from "./script-model.ts";

/** A part of the script asked for: the story, or a scene or a beat by its id. */
export type Asked =
  | { readonly kind: "story" }
  | { readonly kind: "scene" | "beat"; readonly id: string };

/** The part of the script being edited, by its place in it. */
export type Pick =
  | { readonly kind: "story" }
  | { readonly kind: "scene"; readonly scene: number }
  | { readonly kind: "beat"; readonly scene: number; readonly beat: number };

const placeOf = (script: Storyboard, wanted: (id: string) => boolean): Pick | undefined => {
  for (const [scene, { beats }] of script.scenes.entries()) {
    const beat = beats.findIndex((b) => wanted(b.id));
    if (beat >= 0) return { kind: "beat", scene, beat };
  }
  return undefined;
};

/**
 * What the Script gate's editor shows: the part asked for, while the script
 * has it; else the first beat the graph has outdated, else the first beat.
 * Without a script there is only the story.
 */
export const pickOf = (
  script: Storyboard | null,
  asked: Asked | undefined,
  stale: ReadonlySet<string> = new Set(),
): Pick => {
  if (!script || asked?.kind === "story") return { kind: "story" };
  if (asked?.kind === "scene") {
    const scene = script.scenes.findIndex((s) => s.id === asked.id);
    if (scene >= 0) return { kind: "scene", scene };
  }
  return (
    (asked?.kind === "beat" ? placeOf(script, (id) => id === asked.id) : undefined) ??
    placeOf(script, (id) => stale.has(id)) ??
    placeOf(script, () => true) ?? { kind: "story" }
  );
};

/** The problems the schema finds, by where the editor says them, and the first place to put right. */
export const problemsAt = (errors: readonly ValidationError[]) => {
  const placed = errors.map(({ path, message }) => {
    const where = /^scenes\[(\d+)\](?:\.beats\[(\d+)\])?\.?(.*)$/.exec(path);
    const field = where ? where[3] : path;
    return {
      scene: where ? Number(where[1]) : undefined,
      beat: where?.[2] === undefined ? undefined : Number(where[2]),
      text: field ? `${field}: ${message}` : message,
    };
  });
  const at = (scene: number | undefined, beat: number | undefined): readonly string[] =>
    placed.filter((p) => p.scene === scene && p.beat === beat).map((p) => p.text);
  const [first] = placed
    .flatMap(({ scene, beat }) => (scene === undefined ? [] : [{ scene, beat }]))
    .sort((a, b) => a.scene - b.scene || (a.beat ?? -1) - (b.beat ?? -1));
  return {
    whole: at(undefined, undefined),
    scene: (scene: number) => at(scene, undefined),
    beat: (scene: number, beat: number) => at(scene, beat),
    first: first && pickAt(first.scene, first.beat),
  };
};

const pickAt = (scene: number, beat: number | undefined): Pick =>
  beat === undefined ? { kind: "scene", scene } : { kind: "beat", scene, beat };

/** The part of the script at a place in it, asked for by its id. */
export const askedOf = (script: Storyboard, pick: Pick): Asked => {
  if (pick.kind === "story") return pick;
  const scene = script.scenes[pick.scene];
  const id = pick.kind === "scene" ? scene?.id : scene?.beats[pick.beat]?.id;
  return id === undefined ? { kind: "story" } : { kind: pick.kind, id };
};

/** The beat a change to the script put in it, or the first one of a new script. */
export const addedBeat = (before: Storyboard | null, after: Storyboard): Asked | undefined => {
  const had = new Set(before?.scenes.flatMap((s) => s.beats).map((b) => b.id));
  const beat = after.scenes.flatMap((s) => s.beats).find((b) => !had.has(b.id));
  return beat && { kind: "beat", id: beat.id };
};

/** The script without a beat, and what is next to it to open: a beat, or the scene once it has none. */
export const withoutBeat = (script: Storyboard, scene: number, beat: number) => {
  const left = removeBeat(script, scene, beat);
  const last = (left.scenes[scene]?.beats.length ?? 0) - 1;
  const next: Pick =
    last < 0 ? { kind: "scene", scene } : { kind: "beat", scene, beat: Math.min(beat, last) };
  return { script: left, next: askedOf(left, next) };
};
