import { type Config, FITTED_CAMERA, parseConfig } from "../schema/config.ts";
import type { Graph } from "../schema/graph.ts";
import { merged } from "../schema/merge-patch.ts";
import type { Notes } from "../schema/notes.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import type { Look } from "./look.ts";
import { type Explained, parseExplain } from "./parse.ts";
import { writeExplain } from "./write.ts";

/** A project as an `explain` block, and what the block cannot say as it is. */
export type Exported = { readonly text: string; readonly notes: readonly string[] };

/**
 * A graph and storyboard as an `explain` block (SPEC, The `explain`
 * format), with a note for each part that would read back differently:
 * the block is read again and compared, so a note names exactly what the
 * format could not carry, such as a label with a comma.
 */
export const exportExplain = (project: Explained): Exported => {
  // `$schema` is for editors, not part of the project.
  const { $schema: _graph, ...graph } = project.graph;
  const story = project.storyboard && withoutSchema(project.storyboard);
  const text = writeExplain({
    graph,
    ...(story ? { storyboard: story } : {}),
    ...(project.placed ? { placed: project.placed } : {}),
    ...(project.notes ? { notes: project.notes } : {}),
    ...(project.look ? { look: project.look } : {}),
  });
  const back = parseExplain(text);
  const lines = text.split("\n");
  if (!back.ok)
    return {
      text,
      notes: back.errors.map((e) => {
        const line = Number(/^line (\d+)/.exec(e.path)?.[1]);
        const written = lines[line - 1]?.trim();
        return `${e.path}${written ? ` ("${written}")` : ""} does not read back: ${e.message}`;
      }),
    };
  return {
    text,
    notes: [
      ...graphNotes(project.graph, back.value.graph),
      ...storyNotes(project.storyboard, back.value.storyboard),
      ...placeNotes(project.placed, back.value.placed),
      ...lostNotes(project.notes, back.value.notes),
      ...lookNotes(project.look, back.value.look, project.storyboard),
    ],
  };
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const changed = (what: string, before: unknown, after: unknown) =>
  `${what} reads back as ${JSON.stringify(after)}, not ${JSON.stringify(before)}`;

const graphNotes = (before: Graph, after: Graph): string[] => {
  const notes: string[] = [];
  if (before.title !== after.title) notes.push(changed("the title", before.title, after.title));
  const lists = [
    ["node", before.nodes, after.nodes],
    ["edge", before.edges, after.edges],
    ["zone", before.zones, after.zones],
  ] as const;
  for (const [what, was, now] of lists) {
    was.forEach((thing, i) => {
      const back = now[i];
      if (!same(thing, back)) notes.push(changed(`${what} "${thing.id}"`, thing, back ?? null));
    });
    if (now.length > was.length) notes.push(`${now.length - was.length} more ${what}s read back`);
  }
  return notes;
};

const withoutSchema = ({ $schema: _, ...storyboard }: Storyboard): Storyboard => storyboard;

const storyNotes = (before: Storyboard | undefined, after: Storyboard | undefined): string[] => {
  const notes: string[] = [];
  if ((before === undefined) !== (after === undefined))
    return [before ? "the script reads back as none" : "a script reads back where there was none"];
  before?.scenes.forEach((scene, s) => {
    const back = after?.scenes[s];
    const { beats, ...rest } = scene;
    const { beats: backBeats = [], ...backRest } = back ?? { beats: [] };
    if (!same(rest, backRest))
      notes.push(changed(`scene "${scene.id}"`, rest, back ? backRest : null));
    beats.forEach((beat, b) => {
      if (!same(beat, backBeats[b]))
        notes.push(changed(`step "${beat.id}"`, beat, backBeats[b] ?? null));
    });
  });
  return notes;
};

/** The nodes whose place by hand reads back as another, or as none. */
const placeNotes = (before: Explained["placed"], after: Explained["placed"]): string[] =>
  Object.entries(before ?? {})
    .filter(([id, point]) => !same(point, after?.[id]))
    .map(([id, point]) => changed(`the place of node "${id}"`, point, after?.[id] ?? null));

/** What the parts' notes lose: a beat's notes have no line in the format, and a note's line breaks become spaces. */
const lostNotes = (before: Notes | undefined, after: Notes | undefined): string[] => {
  const notes: string[] = [];
  for (const group of ["nodes", "edges"] as const) {
    for (const [id, note] of Object.entries(before?.[group] ?? {}))
      if (after?.[group]?.[id] !== note)
        notes.push(
          changed(
            `the about: of ${group.slice(0, -1)} "${id}"`,
            note,
            after?.[group]?.[id] ?? null,
          ),
        );
    for (const [id, link] of Object.entries(before?.links?.[group] ?? {}))
      if (after?.links?.[group]?.[id] !== link)
        notes.push(
          changed(
            `the link: of ${group.slice(0, -1)} "${id}"`,
            link,
            after?.links?.[group]?.[id] ?? null,
          ),
        );
  }
  if (Object.keys(before?.beats ?? {}).length > 0)
    notes.push("the notes on parts in a step have no line in the format, so they are left out");
  return notes;
};

/** The settings whose names in the config are not a reader's. */
const LOOK_WORDS: Partial<Readonly<Record<keyof Config, string>>> = {
  theme: "palette",
  angle: "view",
  output: "format",
  pacing: "pace",
  explainerUrl: "page link",
};

/** What of the look reads back as something else, setting by setting. */
const lookNotes = (
  before: Look | undefined,
  after: Look | undefined,
  storyboard: Storyboard | undefined,
): string[] => {
  const was = settings(before, storyboard);
  const now = settings(after, storyboard);
  if (!was || !now) return [];
  return (Object.keys(was) as (keyof Config)[])
    .filter((key) => !same(was[key], now[key]))
    .map((key) => changed(`the ${LOOK_WORDS[key] ?? key}`, was[key], now[key] ?? null));
};

/** A look as a config that says everything, without the cameras that frame nothing. */
const settings = (
  look: Look | undefined,
  storyboard: Storyboard | undefined,
): Config | undefined => {
  const config = parseConfig(merged({}, look ?? {}));
  if (!config.ok) return undefined;
  const camera = Object.fromEntries(
    (storyboard?.scenes ?? []).flatMap(({ id }) => {
      const set = config.value.camera?.[id];
      return set && !same(set, FITTED_CAMERA) ? [[id, set]] : [];
    }),
  );
  return { ...config.value, cards: { ...config.value.cards }, camera };
};
