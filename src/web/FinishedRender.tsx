import { useRef, useState } from "react";
import {
  PICTURE_DIR,
  type PictureFile,
  type RenderedFolder,
  type RenderFile,
} from "../schema/render.ts";
import { renderFileUrl } from "./api.ts";
import { capitalised, dateTimeLabel } from "./labels.ts";
import { clockTime } from "./preview-time.ts";
import { fileGroups, sizeLabel, themesOf } from "./render-rows.ts";
import { Tabs } from "./ui.tsx";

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

/** Files to download, each with its size, under what they are for. */
const FileList = ({
  title,
  label,
  files,
}: {
  title: string;
  /** Names the list where its title alone would not, as with two themes. */
  label: string;
  files: readonly { readonly name: string; readonly href: string; readonly bytes: number }[];
}) => (
  <div>
    <h4 className="font-semibold text-sm">{title}</h4>
    <ul className="mt-1 divide-y divide-line" aria-label={label}>
      {files.map(({ name, href, bytes }) => (
        <li key={name} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
          <a className="underline" href={href} download>
            {name}
          </a>
          <span className="text-muted tabular-nums">{sizeLabel(bytes)}</span>
        </li>
      ))}
    </ul>
  </div>
);

type Theme = RenderedFolder["themes"][number];

/** One theme of a render: the video or the page, the button for it, and its other files folded away. */
const ThemeResult = ({
  slug,
  render,
  theme,
  newest,
  files,
}: {
  slug: string;
  render: RenderedFolder;
  theme: Theme;
  newest: boolean;
  files: RenderedFolder["files"];
}) => {
  const where = (name: string) => ({ stamp: render.stamp, folder: theme, name });
  const named = (file: RenderFile) => files.find((f) => f.file === file);
  const video = named("video");
  const poster = named("poster");
  const page = named("explainer");
  // One main button on the page: the newest render's.
  const main = newest ? "btn" : "btn btn-secondary";
  return (
    <>
      {video ? (
        <video
          controls
          preload="metadata"
          aria-label={`The ${theme} video`}
          src={renderFileUrl(slug, where(video.name))}
          {...(poster ? { poster: renderFileUrl(slug, where(poster.name)) } : {})}
          className="aspect-video max-h-[60dvh] w-full rounded-box border border-line bg-page"
        />
      ) : render.make === "page" && page ? (
        <iframe
          title={`The ${theme} interactive page`}
          src={renderFileUrl(slug, where(page.name))}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          className="aspect-video max-h-[60dvh] w-full rounded-box border border-line bg-page"
        />
      ) : (
        <p className="text-muted text-sm">The video is missing from this render's folder.</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {video && (
          <a className={main} href={renderFileUrl(slug, where(video.name), true)} download>
            Download the video
          </a>
        )}
        {page && (
          <a
            className={video ? "btn btn-secondary" : main}
            href={renderFileUrl(slug, where(page.name))}
            target="_blank"
            rel="noreferrer"
          >
            Open the interactive page
          </a>
        )}
      </div>
      <details className="mt-4">
        <summary className="w-fit font-semibold text-muted text-sm hover:text-ink">
          All files
        </summary>
        <div className="mt-3 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {fileGroups(files).map((group) => (
            <FileList
              key={group.label}
              title={group.label}
              label={`${group.label}, ${theme}`}
              files={group.files.map((file) => ({
                name: FILE_LABELS[file.file],
                href: renderFileUrl(slug, where(file.name), true),
                bytes: file.bytes,
              }))}
            />
          ))}
        </div>
      </details>
    </>
  );
};

/** The clip as pictures that play on GitHub (decision 113): one set, whatever themes the video has. */
const GitHubPictures = ({ slug, render }: { slug: string; render: RenderedFolder }) =>
  render.github.length > 0 && (
    <details className="mt-3">
      <summary className="w-fit font-semibold text-muted text-sm hover:text-ink">
        Pictures for GitHub
      </summary>
      <p className="mt-2 max-w-[62ch] text-muted text-sm">
        One scene as a picture that plays in a README, in the reader's light or dark theme. Put the
        four pictures beside your README, then paste the Markdown into it. To have a click open the
        interactive page, give its address at the Style gate, under Link from GitHub, and render
        again.
      </p>
      <div className="mt-3 max-w-md">
        <FileList
          title="The pictures and their Markdown"
          label="Pictures for GitHub"
          files={render.github.map(({ file, name, bytes }) => ({
            name: PICTURE_LABELS[file],
            href: renderFileUrl(slug, { stamp: render.stamp, folder: PICTURE_DIR, name }, true),
            bytes,
          }))}
        />
      </div>
    </details>
  );

/** A finished render, to play and to download: the newest one open, those before it closed to a line. */
export const FinishedRender = ({
  slug,
  render,
  newest,
}: {
  slug: string;
  render: RenderedFolder;
  newest: boolean;
}) => {
  const themes = themesOf(render);
  const body = useRef<HTMLDivElement>(null);
  // Open from the start when it is the newest, and then as the user has it: a render done since does
  // not close the one being watched.
  const [open, setOpen] = useState(newest);
  /** A video out of sight would play on unseen. */
  const pause = () => {
    for (const video of body.current?.querySelectorAll("video") ?? []) video.pause();
  };
  const [theme, setTheme] = useState<Theme | undefined>(themes[0]?.theme);
  const result = (of: (typeof themes)[number]) => (
    <ThemeResult slug={slug} render={render} theme={of.theme} newest={newest} files={of.files} />
  );
  const [only] = themes;
  return (
    <article aria-label={`Render of ${dateTimeLabel(render.createdAt)}`}>
      <details
        className="rounded-card border border-line bg-surface p-4"
        open={open}
        onToggle={(e) => {
          // One inside it, such as its list of files, says so here too.
          if (e.target !== e.currentTarget) return;
          setOpen(e.currentTarget.open);
          if (!e.currentTarget.open) pause();
        }}
      >
        <summary>
          <span className="font-semibold">{dateTimeLabel(render.createdAt)}</span>
          <span className="text-muted text-sm">
            {" "}
            · {render.make === "page" ? "interactive page" : render.resolution} ·{" "}
            {clockTime(render.seconds)}
          </span>
        </summary>
        <div className="mt-3" ref={body}>
          {themes.length > 1 && theme ? (
            <Tabs
              label="Theme of the video"
              selected={theme}
              select={(next) => {
                pause();
                setTheme(next);
              }}
              tabs={themes.map((of) => ({
                id: of.theme,
                label: capitalised(of.theme),
                content: result(of),
              }))}
            />
          ) : (
            only && result(only)
          )}
          <GitHubPictures slug={slug} render={render} />
        </div>
      </details>
    </article>
  );
};
