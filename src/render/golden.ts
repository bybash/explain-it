import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Browser, Page } from "playwright-core";
import { stillAt } from "../checks/sheet.ts";
import { beatOptions, buildBeats } from "../engine/beats/build.ts";
import { timelineOf } from "../engine/timeline.ts";
import type { Config } from "../schema/config.ts";
import { formatErrors } from "../schema/errors.ts";
import { loadProject, type ProjectFiles } from "./load.ts";
import { beatsOnPage, openPage } from "./render.ts";

/** The example projects, each with its golden stills (6.3, decision 046). */
export const EXAMPLES_DIR = resolve("examples");
export const GOLDEN_DIR = resolve("golden");
export const exampleNames = (): string[] =>
  readdirSync(EXAMPLES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

/**
 * The settings that draw a scene differently, each kept as golden stills of
 * one example at each scene's last beat, light: the angles (047), the beat
 * list (048), the titles in the bottom-left corner (049), and the camera
 * held still in landscape (106).
 */
const VARIANTS_EXAMPLE = "oauth-login";
const VARIANTS: Readonly<Record<string, (config: Config) => Config>> = {
  wide: (config) => ({ ...config, angle: "wide" }),
  high: (config) => ({ ...config, angle: "high" }),
  list: (config) => ({ ...config, captions: { ...config.captions, list: true } }),
  bottom: (config) => ({ ...config, captions: { ...config.captions, place: "bottom" } }),
  still: (config) => ({ ...config, follow: false }),
};
/** The variants kept at every beat, not just each scene's last: compare the fixed camera against each default shot. */
const EVERY_BEAT: ReadonlySet<string> = new Set(["still"]);

/**
 * Moments between beats' midpoints, of the same example: an object growing up
 * from its platform, one lifted and glowing, one on its way down as a flow
 * lands (decision 109), and a flow's pulse on a long line and landing
 * (decision 110). Each is this share of the way through the first tween
 * that moves the property up, of any target or of the one `on` names.
 */
const MOVES: Readonly<
  Record<string, { readonly property: string; readonly share: number; readonly on?: string }>
> = {
  rising: { property: "shown", share: 0.4 },
  glowing: { property: "pulse", share: 1 },
  pressed: { property: "press", share: 0.4 },
  sending: { property: "sent", share: 0.35, on: "edge:sign_in/callback" },
  landing: { property: "land", share: 0.4, on: "edge:sign_in/callback" },
};

/** Stills are kept at this width: large enough to see a label or a line go, small enough to keep in the repository. */
export const GOLDEN_WIDTH = 960;
/**
 * How far a still may drift from its golden one: a pixel counts as changed
 * when a channel moves more than `channel` steps (anti-aliasing moves a few),
 * and a still fails when more than `share` of its pixels changed.
 */
export const GOLDEN_TOLERANCE = { channel: 32, share: 0.001 } as const;

/** One beat's still, named so the stills sort in the order they play. */
export type Still = { readonly name: string; readonly png: Buffer };

const dataUrl = (png: Buffer) => `data:image/png;base64,${png.toString("base64")}`;
const pngOf = (url: string) => Buffer.from(url.slice(url.indexOf(",") + 1), "base64");

/**
 * Each beat of an example at the moment the checks look at it, light, and
 * each scene's last beat dark, as the render page draws them, shrunk to
 * `GOLDEN_WIDTH`. The narration is timed by its words, so the stills need no
 * voice.
 */
export const exampleStills = async (
  browser: Browser,
  pageUrl: string,
  name: string,
): Promise<Still[]> => {
  const project = await loadProject(join(EXAMPLES_DIR, name));
  if (!project.ok) throw new Error(`${name}:\n${formatErrors(project.errors).join("\n")}`);
  const tools = await browser.newPage();
  try {
    // Its closing card has everything one can: an end card, a logo and the made-with mark (decision 111).
    const closing = name === VARIANTS_EXAMPLE;
    const light = await stillsIn(
      browser,
      tools,
      pageUrl,
      { ...project.value, mode: "light" },
      { closing },
    );
    // Dark at each scene's last beat, when the most is drawn: a regression only dark shows is caught.
    const dark = await stillsIn(
      browser,
      tools,
      pageUrl,
      { ...project.value, mode: "dark" },
      {
        lastOfScene: true,
        prefix: "dark-",
        closing,
      },
    );
    const variants: Still[] = [];
    if (name === VARIANTS_EXAMPLE)
      for (const [id, change] of Object.entries(VARIANTS)) {
        const config = change(project.value.config);
        variants.push(
          ...(await stillsIn(
            browser,
            tools,
            pageUrl,
            { ...project.value, config, mode: "light" },
            {
              lastOfScene: !EVERY_BEAT.has(id),
              prefix: `${id}-`,
            },
          )),
        );
      }
    const moves =
      name === VARIANTS_EXAMPLE ? await movesIn(browser, tools, pageUrl, project.value) : [];
    return [...light, ...dark, ...variants, ...moves];
  } finally {
    await tools.close();
  }
};

/**
 * The stills of one mode: every beat's, or, with `lastOfScene`, each scene's
 * last beat's, named by mode; and, with `closing`, the video's end.
 */
const stillsIn = async (
  browser: Browser,
  tools: Page,
  pageUrl: string,
  project: Parameters<typeof openPage>[2] & { readonly mode: "light" | "dark" },
  {
    lastOfScene = false,
    prefix = "",
    closing = false,
  }: { readonly lastOfScene?: boolean; readonly prefix?: string; readonly closing?: boolean } = {},
): Promise<Still[]> => {
  const page = await openPage(browser, pageUrl, project);
  try {
    const beats = await beatsOnPage(page);
    const stills: Still[] = [];
    for (const [i, beat] of beats.entries()) {
      if (lastOfScene && beats[i + 1]?.scene === beat.scene) continue;
      const full = await stillOf(page, stillAt(beat));
      stills.push({
        name: `${prefix}${String(i + 1).padStart(2, "0")}-${beat.id}`,
        png: await shrink(tools, full),
      });
    }
    if (closing) {
      const end = await page.evaluate(
        () => (window as unknown as { __duration: number }).__duration,
      );
      stills.push({ name: `${prefix}closing`, png: await shrink(tools, await stillOf(page, end)) });
    }
    return stills;
  } finally {
    await page.close();
  }
};

/** A still of each of `MOVES`, light. */
const movesIn = async (
  browser: Browser,
  tools: Page,
  pageUrl: string,
  project: ProjectFiles,
): Promise<Still[]> => {
  const plan = buildBeats(
    project.storyboard,
    project.graph,
    beatOptions(project.config, project.narration),
  );
  const { tweens } = timelineOf(plan.tweens);
  const page = await openPage(browser, pageUrl, { ...project, mode: "light" });
  try {
    const stills: Still[] = [];
    for (const [id, { property, share, on }] of Object.entries(MOVES)) {
      const tween = tweens.find(
        (t) => (on ? t.target === on : t.target.startsWith("node:")) && t.to[property] === 1,
      );
      if (!tween) throw new Error(`nothing in ${VARIANTS_EXAMPLE} moves "${property}"`);
      const png = await stillOf(page, tween.start + share * tween.duration);
      stills.push({ name: `move-${id}`, png: await shrink(tools, png) });
    }
    return stills;
  } finally {
    await page.close();
  }
};

const stillOf = async (page: Page, at: number): Promise<Buffer> => {
  await page.evaluate((t) => (window as unknown as { __seek: (t: number) => void }).__seek(t), at);
  return page.screenshot({ type: "png" });
};

/** A still shrunk to `GOLDEN_WIDTH` by Chrome's own canvas, so no image library is needed. */
const shrink = async (tools: Page, png: Buffer): Promise<Buffer> =>
  pngOf(
    await tools.evaluate(
      async ({ src, width }) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = Math.round((image.height * width) / image.width);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("no 2d canvas");
        context.imageSmoothingQuality = "high";
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL("image/png");
      },
      { src: dataUrl(png), width: GOLDEN_WIDTH },
    ),
  );

/** How a still compares with its golden one, and an image of the difference: changed pixels in red over a faded golden. */
export type Comparison = {
  readonly changed: number;
  readonly total: number;
  readonly diff: Buffer;
  /** When the sizes differ, what they are; every pixel then counts as changed. */
  readonly resized?: string;
};

export const compareStills = async (
  tools: Page,
  golden: Buffer,
  actual: Buffer,
): Promise<Comparison> => {
  const result = await tools.evaluate(
    async ({ a, b, channel }) => {
      const load = async (src: string) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return image;
      };
      const [first, second] = await Promise.all([load(a), load(b)]);
      const width = first.width;
      const height = first.height;
      const pixels = (image: HTMLImageElement) => {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("no 2d canvas");
        context.drawImage(image, 0, 0, width, height);
        return { canvas, context, data: context.getImageData(0, 0, width, height) };
      };
      const before = pixels(first);
      const after = pixels(second);
      const sizeChanged = second.width !== width || second.height !== height;
      const out = before.context.createImageData(width, height);
      let changed = 0;
      for (let i = 0; i < before.data.data.length; i += 4) {
        let moved = sizeChanged;
        for (let c = 0; c < 3 && !moved; c++)
          moved =
            Math.abs((before.data.data[i + c] ?? 0) - (after.data.data[i + c] ?? 0)) > channel;
        if (moved) changed++;
        const grey = (before.data.data[i] ?? 0) * 0.3 + 170;
        out.data[i] = moved ? 230 : grey;
        out.data[i + 1] = moved ? 30 : grey;
        out.data[i + 2] = moved ? 30 : grey;
        out.data[i + 3] = 255;
      }
      before.context.putImageData(out, 0, 0);
      return {
        changed,
        total: width * height,
        diff: before.canvas.toDataURL("image/png"),
        resized: sizeChanged
          ? `${second.width}×${second.height}, where the golden still is ${width}×${height}`
          : "",
      };
    },
    { a: dataUrl(golden), b: dataUrl(actual), channel: GOLDEN_TOLERANCE.channel },
  );
  return {
    changed: result.changed,
    total: result.total,
    diff: pngOf(result.diff),
    ...(result.resized ? { resized: result.resized } : {}),
  };
};
