import type { Validated, ValidationError } from "../schema/errors.ts";
import { fail, ok } from "../schema/result.ts";
import type { Action, Storyboard } from "../schema/storyboard.ts";
import type { Built } from "./graph.ts";
import type { Places } from "./places.ts";
import { option, type Statement } from "./statements.ts";
import { ambiguousName, at, defaultId, type Line } from "./syntax.ts";

/** An action's mark that it starts with the one before it: left out where it does not. */
const marked = (together: boolean) => (together ? { together: true as const } : {});

export const buildStoryboard = (
  statements: readonly Statement[],
  built: Built,
  places: Places,
): Validated<Omit<Storyboard, "$schema">> => {
  const errors: ValidationError[] = [];
  const taken = new Set(
    statements.flatMap((s) => {
      const id = s.type === "scene" || s.type === "beat" ? option(s.options, "id") : undefined;
      return id === undefined ? [] : [id];
    }),
  );
  const idFor = (name: string, given: string | undefined) => {
    const id = given ?? defaultId(name, taken);
    taken.add(id);
    return id;
  };
  type BeatDraft = {
    id: string;
    caption: string;
    say: string[];
    notes?: string;
    actions: Action[];
  };
  type SceneDraft = {
    id: string;
    title: string;
    nodes?: string[];
    used: string[];
    beats: BeatDraft[];
  };
  const scenes: SceneDraft[] = [];
  const node = (name: string, line: Line): string | undefined => {
    const found = built.nodeNamed(name);
    if (found && "thing" in found) {
      const scene = scenes.at(-1);
      if (scene && !scene.used.includes(found.thing.id)) scene.used.push(found.thing.id);
      return found.thing.id;
    }
    if (found) {
      errors.push({
        path: at(line.line, line.column),
        message: ambiguousName(name, found.ambiguous),
      });
      return undefined;
    }
    errors.push({
      path: at(line.line, line.column),
      message: `no node "${name}": declare it (${name}: service) or use it in an arrow`,
    });
    return undefined;
  };
  const sceneFor = (s: Statement) => {
    const scene = scenes.at(-1);
    if (scene) return scene;
    const title = built.graph.title;
    const implicit: SceneDraft = { id: idFor(title, undefined), title, used: [], beats: [] };
    places.set(`scenes[0]`, s.at);
    scenes.push(implicit);
    return implicit;
  };

  for (const s of statements) {
    const scene = scenes.at(-1);
    const beat = scene?.beats.at(-1);
    const where = () => `scenes[${scenes.length - 1}].beats[${(scene?.beats.length ?? 1) - 1}]`;
    const act = (action: Action) => {
      if (!beat) return;
      places.set(`${where()}.actions[${beat.actions.length}]`, s.at);
      beat.actions.push(action);
    };
    switch (s.type) {
      case "scene":
        places.set(`scenes[${scenes.length}]`, s.at);
        scenes.push({
          id: idFor(s.title, option(s.options, "id")),
          title: s.title,
          used: [],
          beats: [],
        });
        break;
      case "sceneNodes": {
        const target = sceneFor(s);
        places.set(`scenes[${scenes.length - 1}].nodes`, s.at);
        target.nodes = s.names.flatMap((name) => node(name, s.at) ?? []);
        break;
      }
      case "beat": {
        const target = sceneFor(s);
        places.set(`scenes[${scenes.length - 1}].beats[${target.beats.length}]`, s.at);
        target.beats.push({
          id: idFor(s.caption, option(s.options, "id")),
          caption: s.caption,
          say: [],
          actions: [],
        });
        break;
      }
      case "say":
        if (beat) {
          if (beat.say.length === 0) places.set(`${where()}.say`, s.at);
          beat.say.push(s.text);
        }
        break;
      case "notes":
        if (beat) {
          places.set(`${where()}.notes`, s.at);
          beat.notes = beat.notes === undefined ? s.text : `${beat.notes}\n${s.text}`;
        }
        break;
      case "show":
        for (const name of s.names) {
          const id = node(name, s.at);
          if (id) act({ type: "appear", node: id, ...marked(s.together) });
        }
        break;
      case "highlight": {
        const id = node(s.name, s.at);
        if (id) act({ type: "highlight", node: id, ...marked(s.together) });
        break;
      }
      case "callout": {
        const id = node(s.name, s.at);
        if (id)
          act({
            type: "callout",
            node: id,
            ...(s.title ? { title: s.title } : {}),
            text: s.text,
            ...marked(s.together),
          });
        break;
      }
      case "badge": {
        const id = node(s.name, s.at);
        if (id)
          act({
            type: "badge",
            node: id,
            text: s.text,
            tone: s.tone,
            ...marked(option(s.options, "together") !== undefined),
          });
        break;
      }
      case "dim": {
        const except = s.names.flatMap((name) => node(name, s.at) ?? []);
        act({ type: "dim", except, ...marked(s.together) });
        break;
      }
      case "arrow": {
        const edge = built.flows.get(s);
        if (!edge) break;
        node(edge.from.id, s.at);
        node(edge.to.id, s.at);
        act({
          type: "flow",
          edge: edge.id,
          ...(s.flowLabel ? { label: s.flowLabel } : {}),
          ...marked(option(s.options, "together") !== undefined),
        });
        break;
      }
    }
  }
  if (errors.length > 0) return fail(errors);
  return ok({
    version: 1 as const,
    scenes: scenes.map((scene) => ({
      id: scene.id,
      title: scene.title,
      nodes: scene.nodes ?? scene.used,
      beats: scene.beats.map((b) => ({
        id: b.id,
        caption: b.caption,
        ...(b.say.length > 0 ? { say: b.say.join(" ") } : {}),
        actions: b.actions,
        ...(b.notes !== undefined ? { notes: b.notes } : {}),
      })),
    })),
  });
};
