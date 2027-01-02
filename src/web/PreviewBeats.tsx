import type { BeatSpan } from "../schema/checks.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { counted } from "./labels.ts";
import { clockTime } from "./preview-time.ts";
import { BeatCell, Strip } from "./Strip.tsx";

const NONE: ReadonlySet<string> = new Set();

/**
 * Every beat by scene, in a row under the player, each with when it starts:
 * the one on screen is marked, a click goes to it, and a beat the checks
 * warned about carries the count.
 */
export const PreviewBeats = ({
  storyboard,
  beats,
  current,
  warnings,
  warningsOutOfDate,
  stale = NONE,
  seek,
}: {
  storyboard: Storyboard;
  beats: readonly BeatSpan[];
  /** The beat on screen, by id. */
  current: string | undefined;
  /** How many warnings the last checks found at each beat. */
  warnings: ReadonlyMap<string, number>;
  /** The files have changed since those checks. */
  warningsOutOfDate: boolean;
  /** The beats a change to the graph has outdated, where that is said. */
  stale?: ReadonlySet<string>;
  /** Goes to a beat, by id. */
  seek: (beat: string) => void;
}) => {
  const startOf = new Map(beats.map((beat) => [beat.id, beat.start]));
  return (
    <Strip label="Beats" current={current}>
      {storyboard.scenes.map((scene, s) => (
        <div key={scene.id} className="shrink-0">
          <h3 className="mb-1 h-6 max-w-72 truncate px-1 font-semibold text-muted text-xs leading-6">
            {s + 1} · {scene.title}
          </h3>
          <ol className="flex gap-2" aria-label={`Beats of ${scene.title}`}>
            {scene.beats.map((beat, b) => {
              const startsAt = startOf.get(beat.id);
              const warned = warnings.get(beat.id) ?? 0;
              return (
                <li key={beat.id}>
                  <BeatCell
                    number={b + 1}
                    time={startsAt === undefined ? undefined : clockTime(startsAt)}
                    caption={beat.caption}
                    title={beat.say}
                    aria-current={current === beat.id}
                    data-beat={beat.id}
                    data-starts-at={startsAt}
                    onClick={() => seek(beat.id)}
                    marks={
                      <>
                        {stale.has(beat.id) && (
                          <span className="font-semibold text-warn group-aria-[current=true]:text-on-lime">
                            Stale
                          </span>
                        )}
                        {warned > 0 && (
                          <span
                            className={`group-aria-[current=true]:text-on-lime ${warningsOutOfDate ? "text-muted" : "text-error"}`}
                            title={
                              warningsOutOfDate
                                ? "From checks the project has changed since"
                                : counted(warned, "warning")
                            }
                          >
                            <span aria-hidden="true">▲ {warned}</span>
                            <span className="sr-only">
                              {counted(warned, "warning")}
                              {warningsOutOfDate
                                ? ", from checks the project has changed since"
                                : ""}
                            </span>
                          </span>
                        )}
                      </>
                    }
                  />
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </Strip>
  );
};
