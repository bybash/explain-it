// Prototype (14.3): a project's clip as an animated SVG for GitHub Markdown,
// light and dark, each with a still for readers who turn motion off.
// Usage: node dev/svg-export/export.ts examples/checkout [--full] [--player <address>] [--check]
// Writes to shots/svg/, with the Markdown to paste; `--player` links it to the interactive page and
// adds the button. `--check` compares it with the engine's own frames. Needs Chrome.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { type Browser, chromium, type Page } from "playwright-core";
import { stillAt } from "../../src/checks/sheet.ts";
import { fontFor } from "../../src/engine/theme/fonts.ts";
import { launchChromium } from "../../src/render/browser.ts";
import { FPS, gifClip } from "../../src/render/frames.ts";
import { compareStills } from "../../src/render/golden.ts";
import { loadProject } from "../../src/render/load.ts";
import { buildRenderPage, FONTS, serveRenderPage } from "../../src/render/page.ts";
import { beatsOnPage, openPage } from "../../src/render/render.ts";
import { MADE_WITH } from "../../src/schema/config.ts";
import { formatErrors, orThrow } from "../../src/schema/errors.ts";
import { stageOf } from "../../src/schema/stage.ts";
import { escapeHtml } from "../../src/share/html.ts";
import { FLATTEN_DEFAULTS, type Flattened, flatten } from "./flatten.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OUT = join(ROOT, "shots", "svg");
const LOGO = join(ROOT, "plugin", "assets", "logo.svg");
/** What the button offers that an image cannot: sound when there is a voice, else the reader's own pace. */
const BUTTONS = {
  voice: { text: "Play with sound", icon: "sound" },
  silent: { text: "Play at your own pace", icon: "play" },
} as const;

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    full: { type: "boolean", default: false },
    player: { type: "string" },
    check: { type: "boolean", default: false },
  },
});
const [folder = "examples/checkout"] = positionals;
const loaded = await loadProject(folder);
if (!loaded.ok) throw new Error(formatErrors(loaded.errors).join("\n"));
const project = loaded.value;
const { config, graph } = project;
const NAME = `${basename(resolve(folder))}-${flags.full ? "full" : "clip"}`;

type Clip = { readonly start: number; readonly end: number };
type Seekable = { __seek: (t: number) => void };

/** Whether a CSS `unicode-range` has any of these characters. */
const covers = (range: string, characters: string): boolean =>
  range.split(",").some((part) => {
    const [from = 0, to = from] = part
      .slice(2)
      .split("-")
      .map((hex) => Number.parseInt(hex, 16));
    return [...characters].some((c) => {
      const point = c.codePointAt(0) ?? 0;
      return point >= from && point <= to;
    });
  });

/**
 * The font files the drawn letters need, as data URLs: an image loads nothing
 * else. Whole files, or cut to those letters when `PYFTSUBSET` names
 * fontTools' command; a real export needs that done in TypeScript.
 */
const fontFaces = (characters: string, scratch: string): string =>
  orThrow(fontFor(config.font), "font")
    .files.filter((f) => covers(f.unicodeRange, characters))
    .map(({ file, weight, unicodeRange }) => {
      let path = join(FONTS, file);
      const subset = process.env.PYFTSUBSET;
      if (subset) {
        const cut = `${scratch}-${basename(file)}`;
        const wanted = [`--text=${characters}`, "--layout-features=kern,liga", "--flavor=woff2"];
        execFileSync(subset, [path, ...wanted, `--output-file=${cut}`]);
        path = cut;
      }
      const data = readFileSync(path).toString("base64");
      if (subset) rmSync(path);
      return `@font-face{font-family:F;font-weight:${weight};unicode-range:${unicodeRange};src:url(data:font/woff2;base64,${data}) format("woff2")}`;
    })
    .join("");

const exportMode = async (browser: Browser, url: string, mode: "light" | "dark") => {
  const page = await openPage(browser, url, { ...project, mode });
  const beats = await beatsOnPage(page);
  const scenes = [...new Set(beats.map((b) => b.scene))].map((id) => ({ id }));
  const last = beats.at(-1);
  if (!last) throw new Error("no beats");
  const duration = await page.evaluate(
    () => (window as unknown as { __duration: number }).__duration,
  );
  const clip: Clip = flags.full ? { start: 0, end: duration } : gifClip({ scenes, beats });
  // A first beat longer than the GIF's limit is cut, so a beat counts when any of it is in the clip.
  const inClip = beats.filter((b) => b.start < clip.end - 1e-6 && b.end > clip.start + 1e-6);
  const within = (t: number) => Math.min(clip.end, Math.max(clip.start, t));
  const rest = within(stillAt(inClip.at(-1) ?? last));
  const button = config.voice.enabled ? BUTTONS.voice : BUTTONS.silent;
  const mark = {
    text: MADE_WITH.text,
    logo: `data:image/svg+xml;base64,${readFileSync(LOGO).toString("base64")}`,
  };
  const footer = { ...(config.mark ? { mark } : {}), ...(flags.player ? { button } : {}) };
  const { head, motion, tail, characters, keyframes }: Flattened = await page.evaluate(flatten, {
    ...FLATTEN_DEFAULTS,
    ...clip,
    rest,
    fps: FPS,
    title: graph.title,
    ...(Object.keys(footer).length > 0 ? { footer } : {}),
  });
  const base = join(OUT, `${NAME}-${mode}`);
  const font = fontFaces(characters, base);
  const svg = head + font + motion + tail;
  writeFileSync(`${base}.svg`, svg);
  // A rule in the SVG for reduced motion does not reach an `<img>` in Chrome, so a still is a file of its own.
  writeFileSync(`${base}-still.svg`, head + font + tail);
  const kb = (bytes: number) => `${(bytes / 1024).toFixed(0)} KB`;
  console.log(
    `${base}.svg: ${(clip.end - clip.start).toFixed(1)} s, ${kb(Buffer.byteLength(svg))} (${kb(gzipSync(svg).length)} gzipped), ${keyframes} keyframes`,
  );
  if (flags.check) {
    // Each beat as it settles, and early on, while most of it moves; and near the clip's ends, where the cards are.
    const times = [
      clip.start + 1,
      ...inClip.flatMap((b) => [b.start + 0.4, stillAt(b)]),
      clip.end - 1,
    ].map(within);
    await check(browser, page, base, clip, times, rest);
  }
  await page.close();
};

/** Seeks the engine and the SVG to the same moments, and the still to its own, and reports how many pixels differ. */
const check = async (
  browser: Browser,
  engine: Page,
  base: string,
  clip: Clip,
  times: readonly number[],
  rest: number,
): Promise<void> => {
  const viewport = stageOf(config.output.format);
  const [moving, still, tools] = await Promise.all([
    browser.newPage({ viewport }),
    browser.newPage({ viewport }),
    browser.newPage(),
  ]);
  await Promise.all([moving.goto(`file://${base}.svg`), still.goto(`file://${base}-still.svg`)]);
  const differs = async (drawn: Page, t: number) => {
    await engine.evaluate((at) => (window as unknown as Seekable).__seek(at), t);
    const [wanted, got] = await Promise.all([engine.screenshot(), drawn.screenshot()]);
    const { changed, total, diff } = await compareStills(tools, wanted, got);
    return { t, share: changed / total, wanted, got, diff };
  };
  let worst: Awaited<ReturnType<typeof differs>> | undefined;
  for (const t of times) {
    await moving.evaluate(
      (ms) => {
        for (const animation of document.getAnimations()) {
          animation.pause();
          animation.currentTime = ms;
        }
      },
      (t - clip.start) * 1000,
    );
    const found = await differs(moving, t);
    if (!worst || found.share > worst.share) worst = found;
  }
  if (!worst) throw new Error("nothing was compared");
  writeFileSync(`${base}-worst-engine.png`, worst.wanted);
  writeFileSync(`${base}-worst-svg.png`, worst.got);
  writeFileSync(`${base}-worst-diff.png`, worst.diff);
  const percent = (share: number) => `${(share * 100).toFixed(2)}%`;
  const { share } = await differs(still, rest);
  console.log(
    `${basename(base)}: ${times.length} moments, worst ${percent(worst.share)} of pixels at ${worst.t.toFixed(1)} s; the still ${percent(share)}`,
  );
  await Promise.all([moving.close(), still.close(), tools.close()]);
};

/** What to paste: the image for the reader's theme and motion, in a link when there is a player to open. */
const markdown = (): string => {
  const source = (media: string, file: string) =>
    `  <source media="${media}" srcset="${NAME}-${file}.svg">`;
  const dark = "(prefers-color-scheme: dark)";
  const reduced = "(prefers-reduced-motion: reduce)";
  const picture = [
    "<picture>",
    source(`${reduced} and ${dark}`, "dark-still"),
    source(reduced, "light-still"),
    source(dark, "dark"),
    `  <img alt="${escapeHtml(graph.title)}, animated" src="${NAME}-light.svg">`,
    "</picture>",
  ].join("\n");
  return flags.player
    ? `<a href="${escapeHtml(flags.player)}">\n${picture}\n</a>\n`
    : `${picture}\n`;
};

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, `${NAME}.md`), markdown());
const build = await buildRenderPage();
const server = await serveRenderPage(build.dir);
const chromePath = process.env.CHROME_PATH;
const browser = await launchChromium({
  ...(chromePath ? { chromePath } : {}),
  launch: (how) => chromium.launch(how),
  shell: () => Promise.reject(new Error("install Chrome, or set CHROME_PATH")),
});
try {
  await Promise.all([
    exportMode(browser, server.url, "light"),
    exportMode(browser, server.url, "dark"),
  ]);
} finally {
  await browser.close();
  await server.close();
  await build.remove();
}
