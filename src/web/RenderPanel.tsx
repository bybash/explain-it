import { useEffect, useState } from "react";
import type { OpenedProject } from "../schema/api.ts";
import { DEFAULT_CONFIG, THEME_MODES } from "../schema/config.ts";
import type { RenderJob } from "../schema/render.ts";
import { RESOLUTIONS, type Resolution } from "../schema/stage.ts";
import { FinishedRender } from "./FinishedRender.tsx";
import { capitalised, dateTimeLabel, THEME_MODE_LABELS } from "./labels.ts";
import { jobLine, jobsToShow } from "./render-rows.ts";
import { Pill } from "./ui.tsx";
import { useRenders } from "./useRenders.ts";

/** A theme to render: one, or both. */
type ThemeMode = (typeof THEME_MODES)[number];

const CARD = "rounded-card border border-line bg-surface p-4";

/**
 * A render queued or running: what it is doing, a bar (moving while it
 * speaks or mixes, then filling with its frames), and Cancel. Its controls
 * name it by the time it was asked for, as several can be listed.
 */
const LiveJob = ({
  job,
  announced,
  cancel,
}: {
  job: RenderJob;
  announced: boolean;
  cancel: () => void;
}) => {
  const asked = dateTimeLabel(job.createdAt);
  const framing = job.state === "running" && job.step?.step === "frames" && job.progress;
  return (
    <li className="flex flex-wrap items-center gap-3 py-2" data-job={job.id}>
      <span className="font-semibold">{capitalised(job.state)}</span>
      <span className="text-muted text-sm" {...(announced ? { role: "status" } : {})}>
        {jobLine(job)}
      </span>
      {job.state === "running" && (
        <progress
          className="h-1.5 w-40"
          max={100}
          // Without a value the bar moves on its own: the voice and the mix have no frames to count.
          {...(framing ? { value: job.progress?.percent ?? 0 } : {})}
          aria-label={`Progress of the render asked for ${asked}`}
        />
      )}
      <Pill
        className="ml-auto"
        onClick={cancel}
        aria-label={`Cancel the render asked for ${asked}`}
      >
        Cancel
      </Pill>
    </li>
  );
};

/**
 * The Render gate (SPEC, Rendering): render the video with the style's
 * theme and resolution, or others chosen here (the style is not changed);
 * follow the render step by step, and cancel it; then play the newest render
 * and download it, with those before it under it. Renders run one at a time.
 */
export const RenderPanel = ({ opened }: { opened: OpenedProject }) => {
  const { slug } = opened;
  const config = opened.config ?? DEFAULT_CONFIG;
  const [theme, setTheme] = useState<ThemeMode>(config.theme.mode);
  const [resolution, setResolution] = useState<Resolution>(config.output.resolution);
  // A style saved since (in another tab, or over MCP) presets the form again.
  useEffect(() => setTheme(config.theme.mode), [config.theme.mode]);
  useEffect(() => setResolution(config.output.resolution), [config.output.resolution]);
  const { view, problem, render, cancel } = useRenders(slug);
  const jobs = view ? jobsToShow(view) : [];
  const renders = view?.renders ?? [];
  const live = jobs.filter((job) => job.state === "running" || job.state === "queued");
  const ended = jobs.filter((job) => !live.includes(job));

  return (
    <div className="mb-2 flex flex-col gap-4">
      <form
        className={`${CARD} flex flex-wrap items-end gap-x-4 gap-y-3`}
        aria-label="New render"
        onSubmit={(e) => {
          e.preventDefault();
          render({ theme, resolution });
        }}
      >
        <label className="flex flex-col gap-1 font-semibold text-sm">
          Theme
          <select
            className="field font-normal"
            value={theme}
            onChange={(e) => setTheme(e.target.value as ThemeMode)}
          >
            {THEME_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {THEME_MODE_LABELS[mode]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-semibold text-sm">
          Resolution
          <select
            className="field font-normal"
            value={resolution}
            onChange={(e) => setResolution(e.target.value as Resolution)}
          >
            {RESOLUTIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn">
          Render
        </button>
        <p className="w-full text-muted text-sm">
          As the style has them; a change here is for this render only.
          {live.length > 0 && " A new render starts when the one under way is done."}
        </p>
        {problem && <p className="w-full text-error text-sm">{problem}</p>}
      </form>

      {live.length > 0 && (
        <section className={CARD} aria-labelledby="render-jobs-heading">
          <h3 id="render-jobs-heading" className="mb-1 font-semibold text-lg">
            Renders under way
          </h3>
          <ul className="divide-y divide-line" aria-label="Render jobs">
            {live.map((job, i) => (
              <LiveJob
                key={job.id}
                job={job}
                // Only the first is running; its line alone is announced as it moves on.
                announced={i === 0}
                cancel={() => cancel(job.id)}
              />
            ))}
          </ul>
        </section>
      )}

      {ended.length > 0 && (
        <section className={CARD} aria-labelledby="render-ended-heading">
          <h3 id="render-ended-heading" className="mb-1 font-semibold text-lg">
            Renders that did not finish
          </h3>
          <ul className="divide-y divide-line" aria-label="Renders that did not finish">
            {ended.map((job) => (
              <li key={job.id} className="flex flex-wrap items-baseline gap-3 py-2">
                <span className="text-muted text-sm">{dateTimeLabel(job.createdAt)}</span>
                <span
                  className={job.state === "failed" ? "text-error text-sm" : "text-muted text-sm"}
                >
                  {jobLine(job)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="renders-heading">
        <h3 id="renders-heading" className="mb-3 font-semibold text-lg">
          Finished renders
        </h3>
        {!view ? (
          <p className="text-muted text-sm">Reading the renders…</p>
        ) : renders.length === 0 ? (
          <p className="text-muted text-sm">
            No renders yet: the first one shows here when it is done.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {renders.map((r, i) => (
              <FinishedRender key={r.stamp} slug={slug} render={r} newest={i === 0} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
