import type { BeatPlan } from "../engine/beats/build.ts";
import { startingTogether, tenth } from "../engine/beats/timing.ts";
import { beatSubjects } from "../engine/iso/follow.ts";
import { type BeatWarning, type CheckWarning, MAX_TOGETHER, ONE_THING } from "../schema/checks.ts";
import type { ValidationError } from "../schema/errors.ts";
import type { Graph } from "../schema/graph.ts";
import {
  HOOK_SECONDS,
  LENGTH_LIMITS,
  type NarrationStyle,
  narrationStyle,
  TARGET_SECONDS,
} from "../schema/story.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { wordProblems } from "./chat-report.ts";

/** Sentences in a line: each ends with a full stop, a question or an exclamation. */
const sentences = (text: string) =>
  text.split(/[.!?](?:\s|$)/).filter((s) => s.trim() !== "").length;

/**
 * The story checks (2.8; SPEC, Checks): pure checks on the script's shape,
 * from the guide's advice on telling the story. The first beat is narrated
 * and short (the hook); the last shows the outcome rather than another
 * step; the video is within the target length; no narrated beat does more
 * than one thing, where flows that play together are one; and no beat starts
 * more at one moment than can be followed (decision 127). The brief's
 * narration style, when it has one, sets the length and the sentences a line
 * may have (decision 124). Judgement calls (jargon, tone) stay with the LLM.
 */
export const storyWarnings = (
  plan: BeatPlan,
  storyboard: Storyboard,
  narration?: NarrationStyle,
): CheckWarning[] => {
  const hookSeconds = HOOK_SECONDS[plan.format];
  const { shortsLimit } = TARGET_SECONDS[plan.format];
  const style = narrationStyle(narration);
  const target = style?.seconds ?? TARGET_SECONDS[plan.format];
  const mostSentences = style?.sentences ?? ONE_THING.sentences;
  const beats = storyboard.scenes.flatMap((s) => s.beats);
  const timed = new Map(plan.beats.map((b) => [b.id, b]));
  const warnings: CheckWarning[] = [];
  const at = (id: string) => {
    const span = timed.get(id);
    return span
      ? { scene: span.scene, beat: id, at: span.start, length: span.end - span.start }
      : undefined;
  };

  const first = beats[0];
  const opening = first && at(first.id);
  if (first && opening) {
    const { length, ...where } = opening;
    if (first.say === undefined)
      warnings.push({
        check: "hook",
        ...where,
        message: "the first beat has no narration; a hook is said",
      });
    else if (length > hookSeconds)
      warnings.push({
        check: "hook",
        ...where,
        message: `the first beat takes ${tenth(length)} s; a hook lands within ${hookSeconds} s`,
      });
  }

  const last = beats.at(-1);
  const ending = last && at(last.id);
  if (last && ending && last.actions.some((a) => a.type === "flow")) {
    const { length: _, ...where } = ending;
    warnings.push({
      check: "outcome",
      ...where,
      message: "the last beat is another step of the flow; end on what the user has at the end",
    });
  }

  for (const beat of beats) {
    const place = at(beat.id);
    if (!place) continue;
    const { length: _, ...where } = place;
    const groups = startingTogether(beat.actions);
    const most = Math.max(0, ...groups.map((group) => group.length));
    if (most > MAX_TOGETHER)
      warnings.push({
        check: "one-thing",
        ...where,
        message: `${most} actions start together; more than ${MAX_TOGETHER} are hard to follow, so let some wait their turn`,
      });
    if (groups.some((group) => group.filter((a) => a.type === "dim").length > 1))
      warnings.push({
        check: "one-thing",
        ...where,
        message: "two dims start together, and only the last shows; keep one, naming every node",
      });
    if (beat.say === undefined) continue;
    const flows = groups.filter((group) => group.some((a) => a.type === "flow")).length;
    const said = sentences(beat.say);
    if (flows > ONE_THING.flows || said > mostSentences)
      warnings.push({
        check: "one-thing",
        ...where,
        message: `the beat does more than one thing (${flows} flows, ${said} sentences); split it`,
      });
  }

  if (shortsLimit !== undefined && plan.duration > shortsLimit)
    warnings.push({
      check: "length",
      message: `the video runs ${tenth(plan.duration)} s; YouTube shows a video as a Short only up to ${shortsLimit} s, and it is best kept to ${target.min} to ${target.max} s`,
    });
  else if (plan.duration < target.min || plan.duration > target.max)
    warnings.push({
      check: "length",
      message: `the video runs ${tenth(plan.duration)} s; ${
        plan.duration < LENGTH_LIMITS.min || plan.duration > LENGTH_LIMITS.max
          ? `never make one under ${LENGTH_LIMITS.min} s or over ${LENGTH_LIMITS.max} s, and `
          : ""
      }${style ? `the ${style.label} style` : "it"} is best kept to ${target.min} to ${target.max} s`,
    });
  return warnings;
};

/** Text compared as read: accents composed, any case. */
const plain = (text: string) => text.normalize("NFKC").toLowerCase();

/** A text's words, without a plural or possessive ending, so "Providers'" and "provider's" read as "provider". */
const words = (text: string): string[] =>
  (plain(text).match(/[\p{L}\p{N}\p{M}]+(?:['’]s)?/gu) ?? []).map((w) =>
    w.replace(/['’]s$/, "").replace(/(?<=..)s$/, ""),
  );

/** Scripts written without spaces between words: a name in them is found anywhere in the line. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/** Whether `said` has `phrase`'s words, in order, as whole words. */
const hasPhrase = (said: readonly string[], phrase: readonly string[]) =>
  phrase.length > 0 && said.some((_, i) => phrase.every((w, j) => said[i + j] === w));

/** Whether a line says a name, in full or by its last word ("the app" for Web app). */
const saysName = (line: string, name: string) => {
  if (UNSPACED.test(name)) return plain(line).includes(plain(name));
  const said = words(line);
  const phrase = words(name);
  return hasPhrase(said, phrase) || hasPhrase(said, phrase.slice(-1));
};

/** A name made of letters or digits; a symbol alone cannot be said. */
const sayable = (name: string) => UNSPACED.test(name) || words(name).length > 0;

/**
 * The subject check (16.3; SPEC, Checks): a narrated beat says the name of
 * at least one node it is about (the nodes the camera follows), in full or
 * by its last word, so "the app" names the Web app. The opening beat is a
 * hook and may ask a question instead. Advice, like the story checks; kept
 * apart from them because it needs the graph's names.
 */
export const subjectWarnings = (
  plan: BeatPlan,
  storyboard: Storyboard,
  graph: Graph,
): BeatWarning[] => {
  const labels = new Map(graph.nodes.map((n) => [n.id, n.label]));
  const edgeEnds = new Map(graph.edges.map((e) => [e.id, [e.from, e.to] as const]));
  const timed = new Map(plan.beats.map((b) => [b.id, b]));
  return storyboard.scenes
    .flatMap((s) => s.beats)
    .slice(1)
    .flatMap((beat) => {
      const span = timed.get(beat.id);
      if (!span || beat.say === undefined) return [];
      const say = beat.say;
      const subjects = beatSubjects(beat, edgeEnds)
        .flatMap((id) => labels.get(id) ?? [])
        .filter(sayable);
      if (subjects.length === 0 || subjects.some((name) => saysName(say, name))) return [];
      return [
        {
          check: "names-subject",
          scene: span.scene,
          beat: beat.id,
          at: span.start,
          message: `the narration does not name what the beat shows (${subjects.join(", ")}); say one of them`,
        },
      ];
    });
};

/**
 * What a drafted script is sent back for (5.4), each named by its place in
 * the script: the story checks, a beat that names nothing it shows, and
 * words that cannot be read or said in time, with the most characters that
 * would fit.
 */
export const scriptProblems = (
  plan: BeatPlan,
  storyboard: Storyboard,
  graph: Graph,
  narration?: NarrationStyle,
): ValidationError[] => {
  const places = new Map(
    storyboard.scenes.flatMap((scene, i) =>
      scene.beats.map((beat, j) => [beat.id, `scenes[${i}].beats[${j}]`] as const),
    ),
  );
  const story = [
    ...storyWarnings(plan, storyboard, narration),
    ...subjectWarnings(plan, storyboard, graph),
  ].map((w) => ({
    path: "beat" in w ? (places.get(w.beat) ?? "scenes") : "scenes",
    message: w.message,
  }));
  const words = wordProblems(plan, storyboard, {}).map((p) => ({
    path: `${places.get(p.beat) ?? "scenes"}.${p.field}`,
    message:
      p.why === "fit"
        ? `is too long to say in its beat; keep it to ${p.most} characters`
        : p.field === "caption"
          ? `goes by too fast to read; keep it to ${p.most} characters`
          : // A line's captions go at the voice's pace, so plainer words help more than fewer.
            "is said faster than its captions can be read; use shorter, plainer words",
  }));
  return [...story, ...words];
};
