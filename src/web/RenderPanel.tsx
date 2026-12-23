import { useEffect, useState } from "react";
import type { OpenedProject } from "../schema/api.ts";
import { DEFAULT_CONFIG, THEME_MODES } from "../schema/config.ts";
import {
  PICTURE_DIR,
  type PictureFile,
  type RenderedFolder,
  type RenderFile,
  type RenderJob,
} from "../schema/render.ts";
import { RESOLUTIONS, type Resolution } from "../schema/stage.ts";
import { renderFileUrl } from "./api.ts";
import { capitalised, dateTimeLabel, THEME_MODE_LABELS } from "./labels.ts";
import { clockTime } from "./preview-time.ts";
import { jobLine, jobsToShow, sizeLabel, themesOf } from "./render-rows.ts";
import { Pill } from "./ui.tsx";
import { useRenders } from "./useRenders.ts";

/** A theme to render: one, or both. */
type ThemeMode = (typeof THEME_MODES)[number];

/** How each of a render's files is named for download. */
const FILE_LABELS: Readonly<Record<RenderFile, string>> = {
  video: "Video with captions",
  clean: "Video without captions",
  captions: "Captions (.srt)",
  audio: "Soundtrack",
  poster: "Poster",
  contactSheet: "Contact sheet",
  gif: "One scene as a GIF",
  card: "TL;DR card",
  strip: "Storyboard strip",
  diagramSvg: "Diagram (.svg)",
  diagramPng: "Diagram (.png)",
  diagramMermaid: "Diagram as Mermaid (.md)",
  explainer: "Interactive page (.html)",
};

/** How each of the pictures for GitHub is named for download. */
const PICTURE_LABELS: Readonly<Record<PictureFile, string>> = {
  light: "Animated, light (.svg)",
  dark: "Animated, dark (.svg)",
  lightStill: "Still, light (.svg)",
  darkStill: "Still, dark (.svg)",
  markdown: "Markdown to paste (.md)",
};

const CARD = "rounded-box border border-line bg-surface p-4";

/** Files to download, each with its size. */
const FileList = ({
  label,
  files,
}: {
  label: string;
  files: readonly { readonly name: string; readonly href: string; readonly bytes: number }[];
}) => (
  <ul className="mt-1 divide-y divide-line" aria-label={label}>
    {files.map(({ name, href, bytes }) => (
      <li key={name} className="flex items-baseline justify-between gap-3 py-1.5">
        <a className="underline" href={href} download>
          {name}
        </a>
        <span className="text-muted text-sm tabular-nums">{sizeLabel(bytes)}</span>
      </li>
    ))}
  </ul>
);

/** The clip as pictures that play on GitHub (decision 113): one set, whatever themes the video has. */
const GitHubPictures = ({ slug, render }: { slug: string; render: RenderedFolder }) =>
  render.github.length > 0 && (
    <section className="mt-4" aria-label="Pictures for GitHub">
      <h5 className="font-semibold text-muted text-sm">For GitHub</h5>
      <p className="mt-1 text-sm text-muted">
        One scene as a picture that plays in a README, in the reader's light or dark theme. Put the
        four pictures beside your README, then paste the Markdown into it. To have a click open the
        interactive page, give its address in the Look tab of the Style gate and render again.
      </p>
      <FileList
        label="Pictures for GitHub"
        files={render.github.map(({ file, name, bytes }) => ({
          name: PICTURE_LABELS[file],
          href: renderFileUrl(slug, { stamp: render.stamp, folder: PICTURE_DIR, name }, true),
          bytes,
        }))}
      />
    </section>
  );

/** A finished render: each theme's video to play, and every file to download with its size. */
const FinishedRender = ({ slug, render }: { slug: string; render: RenderedFolder }) => (
  <article className={CARD} aria-label={`Render of ${dateTimeLabel(render.createdAt)}`}>
    <h4 className="font-semibold">
      {dateTimeLabel(render.createdAt)}
      <span className="font-normal text-muted text-sm">
        {" "}
        · {render.make === "page" ? "interactive page" : render.resolution} ·{" "}
        {clockTime(render.seconds)}
      </span>
    </h4>
    {themesOf(render).map(({ theme, files }) => {
      const named = (file: RenderFile) => files.find((f) => f.file === file);
      const video = named("video");
      const poster = named("poster");
      const page = named("explainer");
      const where = (name: string) => ({ stamp: render.stamp, folder: theme, name });
      return (
        <div key={theme} className="mt-3 grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {video ? (
            <video
              controls
              preload="metadata"
              aria-label={`The ${theme} video`}
              src={renderFileUrl(slug, where(video.name))}
              {...(poster ? { poster: renderFileUrl(slug, where(poster.name)) } : {})}
              className="aspect-video w-full rounded-box border border-line bg-page"
            />
          ) : render.make === "page" && page ? (
            <iframe
              title={`The ${theme} interactive page`}
              src={renderFileUrl(slug, where(page.name))}
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
              className="aspect-video w-full rounded-box border border-line bg-page"
            />
          ) : (
            <p className="text-muted text-sm">The video is missing from this render's folder.</p>
          )}
          <div>
            {page && (
              <a
                className="btn mb-3 inline-block"
                href={renderFileUrl(slug, where(page.name))}
                target="_blank"
                rel="noreferrer"
              >
                Open the interactive page
              </a>
            )}
            <h5 className="font-semibold text-muted text-sm">{capitalised(theme)}</h5>
            <FileList
              label={`Files of the ${theme} video`}
              files={files.map((file) => ({
                name: FILE_LABELS[file.file],
                href: renderFileUrl(slug, where(file.name), true),
                bytes: file.bytes,
              }))}
            />
          </div>
        </div>
      );
    })}
    <GitHubPictures slug={slug} render={render} />
  </article>
);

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
          className="h-1.5 w-40 accent-accent"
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
 * The Render gate's panel (SPEC, Rendering): render the video with the
 * style's theme and resolution, or others chosen here (the style is not
 * changed); follow the render step by step, and cancel it; then play each
 * finished render and download its files. Renders run one at a time.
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
    <div className="mt-3 mb-2 flex flex-col gap-6">
      <section className={CARD} aria-labelledby="render-form-heading">
        <h3 id="render-form-heading" className="mb-3 font-bold text-base">
          New render
        </h3>
        <form
          className="flex flex-wrap items-end gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            render({ theme, resolution });
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            Theme
            <select
              className="field"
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
          <label className="flex flex-col gap-1 text-sm">
            Resolution
            <select
              className="field"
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
          <button type="submit" className="btn px-4 py-1.5">
            Render
          </button>
        </form>
        <p className="mt-3 text-muted text-sm">
          The style's theme and resolution are chosen; changing them here does not change the style.
          {live.length > 0 && " A new render starts when the one under way is done."}
        </p>
        {problem && <p className="mt-2 text-error text-sm">{problem}</p>}
      </section>

      {live.length > 0 && (
        <section className={CARD} aria-labelledby="render-jobs-heading">
          <h3 id="render-jobs-heading" className="mb-1 font-bold text-base">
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
          <h3 id="render-ended-heading" className="mb-1 font-bold text-base">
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
        <h3 id="renders-heading" className="mb-3 font-bold text-base">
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
            {renders.map((r) => (
              <FinishedRender key={r.stamp} slug={slug} render={r} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
