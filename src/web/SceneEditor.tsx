import type { Graph } from "../schema/graph.ts";
import { MAX_CAPTION, MAX_SCENE_NODES, type Scene } from "../schema/storyboard.ts";
import { HINT, LABEL, Pill } from "./ui.tsx";

/** A scene, open in the Script gate's Edit tab: its title, and the graph's nodes it shows. */
export const SceneEditor = ({
  number,
  graph,
  scene,
  errors,
  canRemove,
  title,
  nodes,
  remove,
  addBeat,
}: {
  number: number;
  graph: Graph;
  scene: Scene;
  errors: readonly string[];
  canRemove: boolean;
  title: (title: string) => void;
  nodes: (nodes: string[]) => void;
  remove: () => void;
  addBeat: () => void;
}) => {
  const full = scene.nodes.length >= MAX_SCENE_NODES;
  return (
    <section className="flex flex-col gap-4" aria-label={`Scene ${number}`}>
      <h3 className="font-semibold text-lg">Scene {number}</h3>
      {errors.length > 0 && (
        <ul className="text-error text-sm" aria-label={`Problems in scene ${number}`}>
          {errors.map((e, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: two problems may read the same.
            <li key={`${i}-${e}`}>{e}</li>
          ))}
        </ul>
      )}
      <label className="flex flex-col gap-1">
        <span className={LABEL}>Title</span>
        <input
          className="field"
          value={scene.title}
          maxLength={MAX_CAPTION}
          placeholder="Shown as the scene starts"
          onChange={(e) => title(e.target.value)}
        />
      </label>
      <fieldset>
        <legend className={LABEL}>Nodes in this scene</legend>
        <p className={HINT}>
          {scene.nodes.length} of at most {MAX_SCENE_NODES}
        </p>
        <div className="mt-2 flex flex-col gap-2">
          {graph.nodes.map((node) => {
            const on = scene.nodes.includes(node.id);
            return (
              <label key={node.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!on && full}
                  onChange={(e) =>
                    nodes(
                      e.target.checked
                        ? [...scene.nodes, node.id]
                        : scene.nodes.filter((n) => n !== node.id),
                    )
                  }
                />
                {node.label}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2 border-line border-t pt-4">
        <Pill onClick={addBeat}>Add a beat</Pill>
        {canRemove && <Pill onClick={remove}>Remove the scene</Pill>}
      </div>
    </section>
  );
};
