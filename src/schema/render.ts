import { z } from "zod";
import { SlugSchema } from "./common.ts";
import { THEME_MODES } from "./config.ts";
import { RESOLUTIONS } from "./stage.ts";

/** A render job's life: queued, then running, then one of the three ends. */
export const RENDER_STATES = ["queued", "running", "done", "failed", "cancelled"] as const;
export const RenderStateSchema = z.enum(RENDER_STATES);

/** A video is one theme; "both" asks for one video of each. */
export const RenderedThemeModeSchema = z.enum(THEME_MODES).exclude(["both"]);

export const JobIdSchema = z.string().min(1).describe("The id of a job that render returned.");

/** What a render makes: the interactive page alone, without Chrome or a frame drawn, or the video with every file. */
export const MAKES = ["page", "video"] as const;
export const MakeSchema = z.enum(MAKES);

/** What to render. The theme and resolution default to the project's config when the job starts. */
export const RenderRequestSchema = z.strictObject({
  slug: SlugSchema,
  make: MakeSchema.optional().describe(
    '"page": the interactive page alone, quick to make; "video": the video and every other file, the page among them (the default).',
  ),
  theme: z
    .enum(THEME_MODES)
    .optional()
    .describe("Which theme to render, or both; the project's config by default."),
  resolution: z
    .enum(RESOLUTIONS)
    .optional()
    .describe("The video's resolution; the project's config by default."),
});

/** How far a render has got: frames captured of the current theme, and which theme of how many. */
export const RenderProgressSchema = z.object({
  theme: RenderedThemeModeSchema,
  done: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  themeIndex: z.number().int().nonnegative(),
  themes: z.number().int().positive(),
});

/** Each file a render writes in a theme's folder, `out/<time>/<theme>/` (SPEC, Rendering). */
export const RENDER_FILES = {
  video: "video.mp4",
  clean: "video-clean.mp4",
  captions: "captions.srt",
  audio: "audio.wav",
  poster: "poster.png",
  contactSheet: "contact-sheet.png",
  gif: "scene.gif",
  card: "card.png",
  strip: "storyboard.jpg",
  diagramSvg: "diagram.svg",
  diagramPng: "diagram.png",
  diagramMermaid: "diagram.md",
  explainer: "explainer.html",
} as const;

/**
 * The GIF of one scene a render makes (decision 052): short enough to play
 * through in a chat or a pull request, and small enough to attach to one.
 */
export const GIF_LIMITS = {
  /** The longest clip, in seconds. */
  seconds: 15,
  /** The size it aims under: GitHub's and Slack's limits for an image that plays inline. */
  bytes: 5 * 1024 * 1024,
  /** The colours in its palette, made for the clip. */
  colours: 128,
} as const;

/**
 * The GIF's sizes, tried in order until one is under `GIF_LIMITS.bytes`
 * (decision 052): each smaller in size or frame rate than the one before.
 * `side` is the frame's longer side, so a vertical GIF covers the same area
 * as a landscape one (decision 071).
 */
export const GIF_SIZES = [
  { side: 720, fps: 12 },
  { side: 640, fps: 10 },
  { side: 480, fps: 8 },
  { side: 400, fps: 6 },
] as const;
export type RenderFile = keyof typeof RENDER_FILES;

/**
 * The storyboard strip (decision 075): the video told in a few stills, each
 * with its caption, as one image that reads without sound where people post
 * images (Slack, a pull request, a ticket).
 */
export const STRIP_LIMITS = {
  /** The most stills it shows: every beat of a shorter video, else this many spread over it. */
  stills: 8,
  /** The size it aims under, to post as one image in Slack. */
  bytes: 1024 * 1024,
  /** The JPEG quality it is saved at. */
  quality: 85,
} as const;

/** A strip tile's longer side, in pixels, tried in order until the strip is under `STRIP_LIMITS.bytes`. */
export const STRIP_SIDES = [480, 400, 320] as const;

/** How each of a render's files is served. */
export const RENDER_FILE_TYPES: Readonly<Record<RenderFile, string>> = {
  video: "video/mp4",
  clean: "video/mp4",
  captions: "application/x-subrip",
  audio: "audio/wav",
  poster: "image/png",
  contactSheet: "image/png",
  gif: "image/gif",
  card: "image/png",
  strip: "image/jpeg",
  diagramSvg: "image/svg+xml",
  diagramPng: "image/png",
  diagramMermaid: "text/markdown; charset=utf-8",
  explainer: "text/html; charset=utf-8",
};

/** The folder of a render's pictures for GitHub, `out/<time>/github/`: one for all its themes (decision 113). */
export const PICTURE_DIR = "github";

/**
 * The GIF's clip as SVGs that play inside GitHub's Markdown, light and dark
 * whichever themes the video has, a still of each for readers who turned
 * motion off, and the Markdown that picks between them.
 */
export const PICTURE_FILES = {
  light: "scene-light.svg",
  dark: "scene-dark.svg",
  lightStill: "scene-light-still.svg",
  darkStill: "scene-dark-still.svg",
  markdown: "scene.md",
} as const;
export type PictureFile = keyof typeof PICTURE_FILES;

/** How each of them is served. */
export const PICTURE_FILE_TYPES: Readonly<Record<PictureFile, string>> = {
  light: "image/svg+xml",
  dark: "image/svg+xml",
  lightStill: "image/svg+xml",
  darkStill: "image/svg+xml",
  markdown: "text/markdown; charset=utf-8",
};

/** Written into `out/<time>/` once every theme is: a folder without it is not a finished render. */
export const RENDER_MANIFEST = "render.json";

/** What a render is doing: speaking its voice, mixing its sound, capturing frames, or finishing its files. */
export const RenderStepSchema = z.discriminatedUnion("step", [
  z.object({ step: z.literal("voice"), spoken: z.int().min(0), total: z.int().min(0) }),
  z.object({ step: z.literal("mix") }),
  z.object({ step: z.literal("frames") }),
  z.object({ step: z.literal("finishing") }),
]);

/** The files written for one theme. */
export const RenderedThemeSchema = z.object({
  theme: RenderedThemeModeSchema,
  /** With the narration captions burned in. */
  video: z.string(),
  /** Without them, for players and platforms that show the .srt. */
  clean: z.string(),
  captions: z.string(),
  poster: z.string(),
  /** One still per beat on one image. */
  contactSheet: z.string(),
  /** One scene as a GIF, captions burned in, no sound (decision 052). */
  gif: z.string(),
  /** The TL;DR card: a title, its points and a still, as one image (decision 053). */
  card: z.string(),
  /** The storyboard strip: up to eight stills, each with its caption, as one image (decision 075). */
  strip: z.string(),
  /** The whole graph as one drawing, as SVG and PNG, and as a Mermaid block (decision 057). */
  diagramSvg: z.string(),
  diagramPng: z.string(),
  diagramMermaid: z.string(),
  /** The interactive page: the video stepped by the reader, as one HTML file (decision 060). */
  explainer: z.string(),
  /** The folder of the pictures for GitHub and the Markdown to paste, the same for every theme (decision 113). */
  github: z.string(),
  /** The soundtrack, when the video has voice or music. */
  audio: z.string().optional(),
});

/** The one file a render of the page alone writes for a theme. */
export const RenderedPageSchema = RenderedThemeSchema.pick({ theme: true, explainer: true });

/** A render job as `render`, `render_status` and the event stream show it. */
export const RenderJobSchema = z.object({
  id: JobIdSchema,
  slug: SlugSchema,
  state: RenderStateSchema,
  request: RenderRequestSchema,
  createdAt: z.iso.datetime(),
  startedAt: z.iso.datetime().optional(),
  finishedAt: z.iso.datetime().optional(),
  /** Its folder in the project's `out/`, once the render has started writing it. */
  stamp: z.string().optional(),
  /** What it is doing now; the frames' progress is `progress`. */
  step: RenderStepSchema.optional(),
  /** Over the whole job: every theme counts the same. */
  progress: RenderProgressSchema.extend({ percent: z.number().min(0).max(100) }).optional(),
  outputs: z.array(z.union([RenderedThemeSchema, RenderedPageSchema])).optional(),
  error: z.string().optional(),
});

/** On `/api/events`, each time a render job changes. */
export const RenderEventSchema = z.object({
  type: z.literal("render"),
  job: JobIdSchema,
  slug: SlugSchema,
  state: RenderStateSchema,
  percent: z.number().optional(),
});

/** A render's folder name: the time it started, to the millisecond, made safe for a path. */
export const renderStamp = (now: Date): string => now.toISOString().replaceAll(":", "-");

/** The timestamp folder a render writes into: `out/<time>/`, named by `renderStamp`. */
export const RenderStampSchema = z
  .string()
  .regex(
    /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/,
    "a render's folder, such as 2026-11-23T10-00-00.000Z",
  );

/**
 * `out/<time>/render.json`, written once every theme is: what was rendered.
 * A folder without one is a render still running, or one that stopped.
 */
export const RenderManifestSchema = z.strictObject({
  version: z.literal(1),
  createdAt: z.iso.datetime(),
  resolution: z.enum(RESOLUTIONS),
  themes: z.array(RenderedThemeModeSchema).min(1),
  /** The video's length. */
  seconds: z.number().nonnegative(),
  /** Said when the interactive page alone was made; a render without it has every file. */
  make: z.literal("page").optional(),
});

/** A finished render as the Render gate lists it: its folder, what it is, and each theme's files with their sizes. */
export const RenderedFolderSchema = RenderManifestSchema.omit({ version: true }).extend({
  stamp: RenderStampSchema,
  files: z.array(
    z.object({
      theme: RenderedThemeModeSchema,
      file: z.enum(Object.keys(RENDER_FILES) as [RenderFile, ...RenderFile[]]),
      name: z.enum(Object.values(RENDER_FILES) as [string, ...string[]]),
      bytes: z.int().nonnegative(),
    }),
  ),
  /** The pictures for GitHub and their Markdown; none in a render made before there were any. */
  github: z.array(
    z.object({
      file: z.enum(Object.keys(PICTURE_FILES) as [PictureFile, ...PictureFile[]]),
      name: z.enum(Object.values(PICTURE_FILES) as [string, ...string[]]),
      bytes: z.int().nonnegative(),
    }),
  ),
});

export type RenderState = z.output<typeof RenderStateSchema>;
export type RenderStep = z.output<typeof RenderStepSchema>;
export type RenderManifest = z.output<typeof RenderManifestSchema>;
export type RenderedFolder = z.output<typeof RenderedFolderSchema>;
export type RenderRequest = z.output<typeof RenderRequestSchema>;
export type RenderProgress = z.output<typeof RenderProgressSchema>;
export type Make = z.output<typeof MakeSchema>;
export type RenderedPage = z.output<typeof RenderedPageSchema>;
export type RenderedTheme = z.output<typeof RenderedThemeSchema>;
export type RenderJob = z.output<typeof RenderJobSchema>;
