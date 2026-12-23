import { copyFile, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Browser, chromium, type Page } from "playwright-core";
import { z } from "zod";
import { stillAt } from "../checks/sheet.ts";
import { projectBeats } from "../engine/beats/build.ts";
import type { Diagram } from "../engine/diagram/draw.ts";
import type { InjectedProject } from "../engine/page/render.ts";
import type { ThemeMode } from "../engine/theme/palettes.ts";
import { themeFor } from "../engine/theme/theme.ts";
import { type BeatSpan, BeatSpanSchema } from "../schema/checks.ts";
import type { Config } from "../schema/config.ts";
import { formatErrors, orThrow, parseWith } from "../schema/errors.ts";
import {
  GIF_LIMITS,
  GIF_SIZES,
  RENDER_FILES,
  type RenderedPage,
  type RenderedTheme,
  type RenderProgress,
  type RenderStep,
} from "../schema/render.ts";
import { type Resolution, type Size, stageOf } from "../schema/stage.ts";
import { defaultCard } from "../share/card.ts";
import { sharedMermaid } from "../share/mermaid.ts";
import { stripTiles } from "../share/strip.ts";
import { launchChromium } from "./browser.ts";
import { drawCard } from "./card.ts";
import { encodeArgs, gifArgs, posterArgs, voiceArgs } from "./encode.ts";
import { appAddress, explainerData, explainerHtml } from "./explainer.ts";
import { pipeFrames, runFfmpeg } from "./ffmpeg.ts";
import { FPS, frameTimes, gifClip, posterTime } from "./frames.ts";
import { headlessShell } from "./headless-shell.ts";
import type { ProjectFiles } from "./load.ts";
import type { ExplainerPage } from "./page.ts";
import { captureInOrder } from "./parallel.ts";
import { writePictures } from "./pictures.ts";
import { drawSheet } from "./sheet.ts";
import { type SrtCue, toSrt } from "./srt.ts";
import { drawStrip } from "./strip.ts";

/** What to render: one video per theme, at one resolution. */
export type RenderSettings = {
  readonly themes: readonly ThemeMode[];
  readonly resolution: Resolution;
};

/** How a caller follows and stops a render. */
export type RenderControl = {
  /** Called at every hundredth of each theme's frames. */
  readonly onProgress?: (progress: RenderProgress) => void;
  /** Called as the render moves on: the voice, the mix, each theme's frames, then its files. */
  readonly onStep?: (step: RenderStep) => void;
  /** Called once the render's folder in `out/` is made, with its name. */
  readonly onFolder?: (stamp: string) => void;
  /** Stops the render at its next step: a frame, a theme, the poster. */
  readonly signal?: AbortSignal;
};

export type RenderOptions = RenderControl & {
  readonly project: ProjectFiles;
  readonly settings: RenderSettings;
  /** Each theme's files go in a folder of its own name here. */
  readonly outDir: string;
  /** The served render page (see `page.ts`). */
  readonly pageUrl: string;
  /** The interactive page as built, written into each theme's explainer.html (decision 060). */
  readonly explainerPage: ExplainerPage;
  /** How many pages capture frames at once; 4 by default (SPEC, Rendering). */
  readonly pages?: number;
  /** The mastered soundtrack, muxed into both videos and copied beside them; none for a silent video. */
  readonly audio?: string;
  /** The voice alone, mastered, for the interactive page (decision 061); none without a voice. */
  readonly voice?: string;
};

const PAGES = 4;

/** What the render page exposes once it is ready. */
type Seekable = {
  __seek: (t: number) => void;
  __duration: number;
  __cues: SrtCue[];
  __captions: (show: boolean) => void;
  __diagram: () => Diagram;
};

/**
 * Rasterize every frame in full, in software. With partial or GPU raster,
 * Chrome's anti-aliasing depends on what it painted before and on how busy
 * it is, so the same frame came out differently on parallel pages. Text is
 * not hinted to the pixel grid: Chrome's headless shell hints in full by
 * default, which makes a node's small, slanted label blotchy (6.8); Linux
 * only, so Chrome on a Mac draws as before.
 */
const DETERMINISTIC_RASTER = [
  "--disable-partial-raster",
  "--disable-gpu-rasterization",
  "--font-render-hinting=none",
];

/**
 * The Chromium at `CHROME_PATH` (as in Docker), else the installed Chrome,
 * else Chrome's headless shell, fetched once into the cache (`launchChromium`).
 */
export const launchBrowser = (): Promise<Browser> =>
  launchChromium({
    ...(process.env.CHROME_PATH ? { chromePath: process.env.CHROME_PATH } : {}),
    launch: (how) => chromium.launch({ args: DETERMINISTIC_RASTER, ...how }),
    shell: headlessShell,
  });

/**
 * Renders a project once per theme: several render pages, each in a browser
 * of its own, seek every frame at 30 fps between them; the frames are piped
 * into ffmpeg in order, which writes `video.mp4`, then `captions.srt` and
 * `poster.png` go into `<outDir>/<theme>/`. A missing Chrome or ffmpeg, or a
 * page that fails, is a broken environment, so it throws.
 */
export const renderProject = async (options: RenderOptions): Promise<RenderedTheme[]> => {
  const app = appAddress(process.env);
  // A browser per page: pages in one browser share its screenshot pipeline and barely speed up.
  const browsers = await allOrClose(
    Array.from({ length: Math.max(1, options.pages ?? PAGES) }, launchBrowser),
    (browser) => browser.close(),
  );
  try {
    // Encoded once, for every theme's interactive page.
    const voice = options.voice ? await encodedVoice(options.voice, options.outDir) : undefined;
    const rendered: RenderedTheme[] = [];
    const { themes } = options.settings;
    options.signal?.throwIfAborted();
    // Before the frames: they take a second, and one that cannot be drawn is told now, not after minutes.
    const github = await writePictures(
      options.project,
      options.outDir,
      (mode) => openPage(browsers[0] as Browser, options.pageUrl, { ...options.project, mode }),
      { voice: voice !== undefined },
    );
    for (const [themeIndex, theme] of themes.entries()) {
      options.signal?.throwIfAborted();
      rendered.push(
        await renderTheme(
          browsers,
          { theme, themeIndex, themes: themes.length, voice, app, github },
          options,
        ),
      );
    }
    return rendered;
  } finally {
    await closeAll(browsers, (browser) => browser.close());
  }
};

/** Waits for all of `starting`; if any fails, closes the ones that started and throws the first error. */
const allOrClose = async <T>(
  starting: readonly Promise<T>[],
  close: (started: T) => Promise<void>,
): Promise<T[]> => {
  const settled = await Promise.allSettled(starting);
  const started = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
  const failed = settled.find((s) => s.status === "rejected");
  if (failed) {
    await closeAll(started, close);
    throw failed.reason;
  }
  return started;
};

/**
 * Closes everything and ignores failed closes: on the error path they would
 * hide the real error, and after a render the files are already written.
 */
const closeAll = async <T>(items: readonly T[], close: (item: T) => Promise<void>) => {
  await Promise.allSettled(items.map(close));
};

const renderTheme = async (
  browsers: readonly Browser[],
  {
    theme,
    themeIndex,
    themes,
    voice,
    app,
    github,
  }: {
    theme: ThemeMode;
    themeIndex: number;
    themes: number;
    voice: Buffer | undefined;
    app: string | undefined;
    github: string;
  },
  {
    project,
    settings,
    outDir,
    pageUrl,
    explainerPage,
    onProgress,
    onStep,
    signal,
    audio,
  }: RenderOptions,
): Promise<RenderedTheme> => {
  const dir = join(outDir, theme);
  await mkdir(dir, { recursive: true });
  const files: RenderedTheme = {
    theme,
    video: join(dir, RENDER_FILES.video),
    clean: join(dir, RENDER_FILES.clean),
    captions: join(dir, RENDER_FILES.captions),
    poster: join(dir, RENDER_FILES.poster),
    contactSheet: join(dir, RENDER_FILES.contactSheet),
    gif: join(dir, RENDER_FILES.gif),
    card: join(dir, RENDER_FILES.card),
    strip: join(dir, RENDER_FILES.strip),
    diagramSvg: join(dir, RENDER_FILES.diagramSvg),
    diagramPng: join(dir, RENDER_FILES.diagramPng),
    diagramMermaid: join(dir, RENDER_FILES.diagramMermaid),
    explainer: join(dir, RENDER_FILES.explainer),
    github,
    ...(audio ? { audio: join(dir, RENDER_FILES.audio) } : {}),
  };
  const narrationShown = project.config.captions.narration;
  const injected = { ...project, mode: theme };
  const pages = await allOrClose(
    browsers.map((browser) => openPage(browser, pageUrl, injected)),
    (page) => page.close(),
  );
  try {
    signal?.throwIfAborted();
    const [first] = pages;
    if (!first) throw new Error("no render page opened");
    const { duration, cues } = await first.evaluate(() => {
      const w = window as unknown as Seekable;
      return { duration: w.__duration, cues: w.__cues };
    });
    const times = frameTimes(duration);
    const resolution = settings.resolution;
    const { format } = project.config.output;
    let shown = 0;
    onStep?.({ step: "frames" });
    const encode = (out: string) =>
      encodeArgs({ fps: FPS, resolution, format, out, ...(audio ? { audio } : {}) });
    type Write = (frame: Buffer) => Promise<void>;
    /** Captures every frame into the captioned video and, when given one, the clean video. */
    const capture = (writeVideo: Write, writeClean?: Write) =>
      captureInOrder({
        count: times.length,
        workers: pages.length,
        // Two frames a page keeps every page busy while one waits on a slower neighbour.
        ahead: 2 * pages.length,
        capture: (worker, i) => {
          signal?.throwIfAborted();
          return framesAt(pages[worker] as Page, times[i] as number, writeClean !== undefined);
        },
        write: async (frames, i) => {
          await Promise.all([
            writeVideo(frames.captioned),
            frames.clean && writeClean ? writeClean(frames.clean) : undefined,
          ]);
          const hundredth = Math.floor(((i + 1) / times.length) * 100);
          if (hundredth > shown) {
            shown = hundredth;
            onProgress?.({ theme, done: i + 1, total: times.length, themeIndex, themes });
          }
        },
      });
    // One seek a frame feeds both videos: the clean frame is taken with the narration hidden.
    // Without narration captions the two would be the same, so the clean one is a copy.
    if (narrationShown)
      await pipeFrames(encode(files.video), (writeVideo) =>
        pipeFrames(encode(files.clean), (writeClean) => capture(writeVideo, writeClean)),
      );
    else {
      await pipeFrames(encode(files.video), (writeVideo) => capture(writeVideo));
      await copyFile(files.video, files.clean);
    }
    if (audio && files.audio) await copyFile(audio, files.audio);
    signal?.throwIfAborted();
    onStep?.({ step: "finishing" });
    const plan = projectBeats(project);
    const poster = await frameAt(first, Math.min(posterTime(plan), duration));
    await pipeFrames(posterArgs({ resolution, format, out: files.poster }), (write) =>
      write(poster),
    );
    await writeFile(files.captions, toSrt(cues));
    await writeFile(
      files.contactSheet,
      await contactSheetOf(browsers[0] as Browser, first, stageOf(format)),
    );
    const clip = gifClip(plan);
    await writeGif(files.video, clip, files.gif, stageOf(format), signal);
    // The card's still is the GIF scene's last beat, all drawn; the poster may be the title card, which the card already names.
    const landing = plan.beats.filter((b) => b.scene === clip.scene).at(-1);
    const still = landing ? await frameAt(first, Math.min(stillAt(landing), duration)) : poster;
    await writeCard(browsers[0] as Browser, project, theme, still, files.card);
    signal?.throwIfAborted();
    await writeStrip(browsers[0] as Browser, first, project, theme, duration, files.strip);
    // Last: the diagram is drawn over the video on its page.
    signal?.throwIfAborted();
    await writeDiagram(first, files);
    await writeFile(files.diagramMermaid, sharedMermaid(project.graph));
    await writeFile(
      files.explainer,
      explainerHtml(explainerPage, await explainerData(project, theme, voice, app)),
    );
    return files;
  } finally {
    await closeAll(pages, (page) => page.close());
  }
};

/**
 * The interactive page alone, for each theme: the same page a whole render
 * writes, without opening Chrome or capturing a frame, so it takes little more than its voice.
 */
export const renderPagesOnly = async ({
  project,
  settings,
  outDir,
  explainerPage,
  voice,
  onStep,
  signal,
}: Omit<RenderOptions, "pageUrl" | "pages" | "audio">): Promise<RenderedPage[]> => {
  const app = appAddress(process.env);
  onStep?.({ step: "finishing" });
  const encoded = voice ? await encodedVoice(voice, outDir) : undefined;
  const rendered: RenderedPage[] = [];
  for (const theme of settings.themes) {
    signal?.throwIfAborted();
    const explainer = join(outDir, theme, RENDER_FILES.explainer);
    await mkdir(join(outDir, theme), { recursive: true });
    await writeFile(
      explainer,
      explainerHtml(explainerPage, await explainerData(project, theme, encoded, app)),
    );
    rendered.push({ theme, explainer });
  }
  return rendered;
};

/** Where the voice is encoded for the pages, removed once read. */
const VOICE_AAC = "voice.mp4";

/** The voice-only mix as the interactive page carries it: mono AAC, read back and the file removed. */
export const encodedVoice = async (voice: string, outDir: string): Promise<Buffer> => {
  const out = join(outDir, VOICE_AAC);
  await mkdir(outDir, { recursive: true });
  try {
    await runFfmpeg(voiceArgs({ audio: voice, out }));
    return await readFile(out);
  } finally {
    await rm(out, { force: true });
  }
};

/** Opens the render page with the project on it, and waits until it is drawn. */
export const openPage = async (
  browser: Browser,
  url: string,
  project: InjectedProject & { readonly config: Config },
): Promise<Page> => {
  const page = await browser.newPage({ viewport: stageOf(project.config.output.format) });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((injected) => {
    (window as unknown as { __project: unknown }).__project = injected;
  }, project);
  await page.goto(url);
  await page.waitForFunction(
    () => document.body.dataset.ready === "true" || document.body.dataset.error !== undefined,
    undefined,
    { timeout: 30_000 },
  );
  const failed = await page.evaluate(() => document.body.dataset.error);
  if (failed !== undefined || errors.length > 0)
    throw new Error(`the render page failed:\n${[failed, ...errors].filter(Boolean).join("\n")}`);
  return page;
};

/**
 * The frame at `t`, drawn from scratch: Chrome otherwise keeps pieces of the
 * frame before, a few of whose edge pixels then differ by a step or two, so
 * a video would depend on how its frames were shared out between pages.
 */
const frameAt = async (page: Page, t: number): Promise<Buffer> => {
  await page.evaluate((time) => {
    (window as unknown as Seekable).__seek(time);
    const { style } = document.body;
    style.display = "none";
    // Reading a size makes Chrome lay the page out without it.
    void document.body.offsetHeight;
    style.display = "";
  }, t);
  return page.screenshot({ type: "png" });
};

/** The frame at `t` with its narration captions, and, when asked, the same frame without them. */
const framesAt = async (
  page: Page,
  t: number,
  clean: boolean,
): Promise<{ readonly captioned: Buffer; readonly clean?: Buffer }> => {
  const captioned = await frameAt(page, t);
  if (!clean) return { captioned };
  await page.evaluate(() => (window as unknown as Seekable).__captions(false));
  const bare = await page.screenshot({ type: "png" });
  await page.evaluate(() => (window as unknown as Seekable).__captions(true));
  return { captioned, clean: bare };
};

/** The beats the render page reports (`__beats`), checked: the page is ours, so a bad one is a bug. */
export const beatsOnPage = async (page: Page): Promise<BeatSpan[]> => {
  const reported = parseWith(
    z.array(BeatSpanSchema),
    await page.evaluate(() => (window as unknown as { __beats: unknown }).__beats),
  );
  if (!reported.ok)
    throw new Error(
      `the render page reported beats it should not:\n${formatErrors(reported.errors).join("\n")}`,
    );
  return reported.value;
};

/** One still per beat, at the moment the checks look at, on one image (SPEC, Rendering); a render runs no checks, so none is marked. */
const contactSheetOf = async (browser: Browser, page: Page, stage: Size): Promise<Buffer> => {
  const beats = await beatsOnPage(page);
  const stills: Buffer[] = [];
  for (const beat of beats) stills.push(await frameAt(page, stillAt(beat)));
  return drawSheet(browser, { beats, stills, warnings: [], size: "full", stage });
};

/**
 * The storyboard strip (decision 075): the stills of `stripTiles`' beats,
 * without the narration, which the tile's own caption stands for.
 */
const writeStrip = async (
  browser: Browser,
  page: Page,
  project: ProjectFiles,
  theme: ThemeMode,
  duration: number,
  out: string,
): Promise<void> => {
  const tiles = stripTiles(await beatsOnPage(page), project.storyboard);
  const stills: Buffer[] = [];
  await page.evaluate(() => (window as unknown as Seekable).__captions(false));
  try {
    for (const tile of tiles) stills.push(await frameAt(page, Math.min(tile.at, duration)));
  } finally {
    await page.evaluate(() => (window as unknown as Seekable).__captions(true));
  }
  const colours = orThrow(themeFor(project.config.theme.palette, theme), "the palette").colours;
  const stage = stageOf(project.config.output.format);
  await writeFile(
    out,
    await drawStrip(browser, { title: project.graph.title, tiles, stills, colours, stage }),
  );
};

/**
 * Cuts `clip` of the captioned video into a GIF at `out`, at the first of
 * `GIF_SIZES` that is under its limit in bytes; when none is, the smallest
 * is kept, as the best that can be had (decision 052).
 */
const writeGif = async (
  video: string,
  clip: { readonly start: number; readonly end: number },
  out: string,
  stage: Size,
  signal: AbortSignal | undefined,
): Promise<void> => {
  for (const size of GIF_SIZES) {
    signal?.throwIfAborted();
    await runFfmpeg(gifArgs({ video, ...clip, ...size, stage, out }));
    if ((await stat(out)).size <= GIF_LIMITS.bytes) return;
  }
};

/**
 * The whole graph as one still, as SVG and as a PNG of the same part of the
 * stage (decision 057). It replaces the video on `page`.
 */
const writeDiagram = async (
  page: Page,
  files: Pick<RenderedTheme, "diagramSvg" | "diagramPng">,
): Promise<void> => {
  const { svg, box } = await page.evaluate(() => (window as unknown as Seekable).__diagram());
  await writeFile(files.diagramSvg, svg);
  await writeFile(files.diagramPng, await page.screenshot({ type: "png", clip: box }));
};

/**
 * Draws the TL;DR card (decision 053): the project's `card.json`, or one made
 * from its script, beside `still`, in the video's palette and theme.
 */
const writeCard = async (
  browser: Browser,
  project: ProjectFiles,
  theme: ThemeMode,
  still: Buffer,
  out: string,
): Promise<void> => {
  const card = project.card ?? defaultCard(project.graph.title, project.storyboard);
  const colours = orThrow(themeFor(project.config.theme.palette, theme), "the palette").colours;
  const stage = stageOf(project.config.output.format);
  await writeFile(out, await drawCard(browser, card, { still, colours, stage }));
};
