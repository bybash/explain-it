import { useEffect, useRef } from "react";
import { MAX_SCENES } from "../schema/storyboard.ts";
import { ZoomInIcon } from "./icons.tsx";
import { counted } from "./labels.ts";
import type { Asked, Pick } from "./script-pick.ts";
import type { Script } from "./useScript.ts";

/** What is picked is lime, as the place one is at is everywhere. */
const PICKED =
  "group cursor-pointer border border-line bg-surface transition-colors hover:border-ink aria-[current=true]:border-ink aria-[current=true]:bg-lime aria-[current=true]:text-on-lime";

/**
 * The story and every beat by scene, in a row under the picture: a click
 * opens one to edit, and shows it. A beat says how long it lasts, whether
 * the graph has outdated it, and whether something in it is to put right.
 */
export const BeatStrip = ({
  script,
  picked,
  playing,
  pick,
  addScene,
}: {
  script: Script;
  picked: Pick;
  /** The beat on screen, by id. */
  playing: string | undefined;
  pick: (asked: Asked) => void;
  addScene: () => void;
}) => {
  const { draft } = script;
  const strip = useRef<HTMLElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new pick is brought into sight.
  useEffect(() => {
    strip.current
      ?.querySelector("[aria-current=true]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [JSON.stringify(picked)]);
  return (
    <nav
      ref={strip}
      aria-label="Story and beats"
      className="mt-auto flex shrink-0 items-stretch gap-4 overflow-x-auto p-1 pb-3"
    >
      <button
        type="button"
        aria-current={picked.kind === "story"}
        className={`${PICKED} mt-7 h-20 w-24 shrink-0 rounded-box p-2.5 text-left font-semibold text-sm`}
        onClick={() => pick({ kind: "story" })}
      >
        The story
      </button>
      {draft?.scenes.map((scene, s) => {
        const wrong = script.problems.scene(s).length;
        return (
          <div key={scene.id} className="shrink-0">
            <button
              type="button"
              aria-label={`Scene ${s + 1}: ${scene.title || "no title"}`}
              aria-current={picked.kind === "scene" && picked.scene === s}
              className={`${PICKED} mb-1 h-6 max-w-72 truncate rounded-full px-2.5 font-semibold text-muted text-xs`}
              onClick={() => pick({ kind: "scene", id: scene.id })}
            >
              {s + 1} · {scene.title || "No title"}
              {wrong > 0 && (
                <span className="text-error group-aria-[current=true]:text-on-lime"> ▲</span>
              )}
            </button>
            <ol className="flex gap-2" aria-label={`Beats of scene ${s + 1}`}>
              {scene.beats.map((beat, b) => {
                const seconds = script.hints?.get(beat.id)?.seconds;
                const problems = script.problems.beat(s, b).length;
                const stale = script.stale.has(beat.id);
                return (
                  <li key={beat.id}>
                    <button
                      type="button"
                      data-beat={beat.id}
                      data-playing={playing === beat.id}
                      aria-current={
                        picked.kind === "beat" && picked.scene === s && picked.beat === b
                      }
                      className={`${PICKED} flex h-20 w-36 flex-col rounded-box p-2.5 text-left text-sm data-[playing=true]:border-ink`}
                      onClick={() => pick({ kind: "beat", id: beat.id })}
                    >
                      <span className="flex w-full items-baseline gap-1.5 text-xs">
                        <span className="font-semibold">Beat {b + 1}</span>
                        {seconds !== undefined && (
                          <span className="tabular-nums opacity-70">{seconds} s</span>
                        )}
                        {stale && (
                          <span className="ml-auto font-semibold text-warn group-aria-[current=true]:text-on-lime">
                            Stale
                          </span>
                        )}
                        {problems > 0 && (
                          <span
                            className={`text-error group-aria-[current=true]:text-on-lime ${stale ? "" : "ml-auto"}`}
                            title={counted(problems, "problem")}
                          >
                            <span aria-hidden="true">▲</span>
                            <span className="sr-only">{counted(problems, "problem")}</span>
                          </span>
                        )}
                      </span>
                      <span className="mt-1 line-clamp-2 leading-snug">
                        {beat.caption || <span className="opacity-70">No caption yet</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
      {draft && draft.scenes.length < MAX_SCENES && (
        <button
          type="button"
          className={`${PICKED} mt-7 flex h-20 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-box text-muted text-sm`}
          onClick={addScene}
        >
          <ZoomInIcon />
          Add a scene
        </button>
      )}
    </nav>
  );
};
