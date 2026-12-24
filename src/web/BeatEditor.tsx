import { useId } from "react";
import type { Graph } from "../schema/graph.ts";
import { ACTION_TYPES, type Beat, MAX_CAPTION, MAX_SAY, type Scene } from "../schema/storyboard.ts";
import { ACTION_LABELS, ActionRow } from "./ActionRow.tsx";
import { type ActionType, type BeatHint, newAction, withText } from "./script-model.ts";
import { HINT, LABEL, Pill } from "./ui.tsx";

/** What the beat's editor can do to its beat and its place, wired by the panel. */
type BeatControls = {
  readonly change: (beat: Beat) => void;
  readonly addAction: (type: ActionType) => void;
  readonly removeAction: (index: number) => void;
  readonly move: (by: -1 | 1) => void;
  readonly remove: () => void;
  readonly addAfter: () => void;
};

/**
 * One beat, open in the Script gate's Edit tab: its caption, its narration
 * and its actions, how long it lasts and what to change, and whether a graph
 * edit made it stale. `errors` are the problems the schema finds in it.
 */
export const BeatEditor = ({
  number,
  count,
  sceneNumber,
  beat,
  scene,
  graph,
  hint,
  stale,
  errors,
  controls,
}: {
  number: number;
  /** How many beats the scene has. */
  count: number;
  sceneNumber: number;
  beat: Beat;
  scene: Scene;
  graph: Graph;
  hint: BeatHint | undefined;
  stale: boolean;
  errors: readonly string[];
  controls: BeatControls;
}) => {
  const id = useId();
  const name = `Beat ${number}`;
  return (
    <section aria-labelledby={`${id}-name`} className="flex flex-col gap-4">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h3 id={`${id}-name`} className="font-semibold text-lg">
            {name}
          </h3>
          {hint && <span className="text-muted text-sm tabular-nums">{hint.seconds} s</span>}
          {stale && (
            <span className="rounded-full bg-warn/15 px-2 text-sm text-warn">
              Stale: the graph changed
            </span>
          )}
        </div>
        <p className="text-muted text-sm">
          Scene {sceneNumber} · {scene.title || "No title"}
        </p>
      </div>
      {errors.length > 0 && (
        <ul className="text-error text-sm" aria-label={`Problems in ${name}`}>
          {errors.map((e, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: two problems may read the same.
            <li key={`${i}-${e}`}>{e}</li>
          ))}
        </ul>
      )}
      {(hint?.hints.length ?? 0) > 0 && (
        <ul className="text-sm text-warn" aria-label={`Hints for ${name}`}>
          {hint?.hints.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}

      <label className="flex flex-col gap-1">
        <span className={LABEL}>Caption</span>
        <input
          className="field"
          value={beat.caption}
          maxLength={MAX_CAPTION}
          onChange={(e) => controls.change({ ...beat, caption: e.target.value })}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className={LABEL}>Narration</span>
        <textarea
          className="field min-h-24"
          value={beat.say ?? ""}
          maxLength={MAX_SAY}
          placeholder="What the voice says. Without it, the beat is timed by its caption."
          onChange={(e) => controls.change(withText(beat, "say", e.target.value))}
        />
      </label>

      <div className="flex flex-col gap-2">
        <h4 className={LABEL}>What happens</h4>
        {beat.actions.length === 0 ? (
          <p className={HINT}>Nothing yet: the beat shows its caption over the scene.</p>
        ) : (
          <ul className="flex flex-col gap-2" aria-label={`Actions of ${name}`}>
            {beat.actions.map((action, i) => (
              <ActionRow
                // Actions have no ids; their place is what the editor changes.
                // biome-ignore lint/suspicious/noArrayIndexKey: see above.
                key={i}
                action={action}
                scene={scene}
                graph={graph}
                change={(next) =>
                  controls.change({
                    ...beat,
                    actions: beat.actions.map((a, j) => (j === i ? next : a)),
                  })
                }
                remove={() => controls.removeAction(i)}
              />
            ))}
          </ul>
        )}
        <select
          className="field"
          aria-label={`Add an action to ${name}`}
          value=""
          onChange={(e) => controls.addAction(e.target.value as ActionType)}
        >
          <option value="">Add an action…</option>
          {ACTION_TYPES.map((type) => (
            <option key={type} value={type} disabled={!newAction(type, scene, graph)}>
              {ACTION_LABELS[type]}
            </option>
          ))}
        </select>
      </div>

      <fieldset className="flex flex-wrap gap-2 border-line border-t pt-4">
        <legend className="sr-only">{name} in its scene</legend>
        <Pill onClick={() => controls.move(-1)} disabled={number === 1}>
          Move earlier
        </Pill>
        <Pill onClick={() => controls.move(1)} disabled={number === count}>
          Move later
        </Pill>
        <Pill onClick={controls.addAfter}>Add a beat after</Pill>
        <Pill onClick={controls.remove}>Remove the beat</Pill>
      </fieldset>
    </section>
  );
};
