import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AUDIO_RATE } from "../audio/level.ts";
import { encodeWav } from "../audio/wav.ts";
import { projectBeats } from "../engine/beats/build.ts";
import { formatErrors, parseWith } from "../schema/errors.ts";
import {
  EXPLAINER_DATA_ID,
  EXPLAINER_LIMITS,
  type ExplainerData,
  ExplainerDataSchema,
} from "../schema/explainer.ts";
import { explainerSteps, subtitleAt } from "../share/explainer.ts";
import { hasChrome } from "./chrome.testing.ts";
import { voiceArgs } from "./encode.ts";
import { explainerData, explainerHtml } from "./explainer.ts";
import { runFfmpeg } from "./ffmpeg.ts";
import { loadProject, type ProjectFiles } from "./load.ts";
import { buildExplainerPage, type ExplainerPage } from "./page.ts";
import { launchBrowser } from "./render.ts";

const example = async (): Promise<ProjectFiles> => {
  const loaded = await loadProject(
    new URL("../../examples/oauth-login/", import.meta.url).pathname,
  );
  if (!loaded.ok) throw new Error(formatErrors(loaded.errors).join("\n"));
  return loaded.value;
};

/** The JSON in the page's data element, read back the way the page reads it. */
const dataIn = (html: string): unknown => {
  const open = `<script type="application/json" id="${EXPLAINER_DATA_ID}">`;
  const start = html.indexOf(open) + open.length;
  return JSON.parse(html.slice(start, html.indexOf("</script>", start)));
};

describe("the interactive page as one file", () => {
  const page: ExplainerPage = {
    html: `<head><script type="module" crossorigin src="./bundle/a.js"></script><link rel="stylesheet" crossorigin href="./bundle/a.css"></head><body><script type="application/json" id="${EXPLAINER_DATA_ID}"></script></body>`,
    script: 'console.log("</script>", "$&");',
    style: "body{margin:0}",
  };

  it("inlines the script, the stylesheet and the project, so it names no other file", async () => {
    const data = await explainerData(await example(), "dark");
    const html = explainerHtml(page, data);
    expect(html).not.toMatch(/<script[^>]* src=|<link[^>]* href=/);
    expect(html).toContain("<style>body{margin:0}</style>");
    expect(dataIn(html)).toEqual(JSON.parse(JSON.stringify(data)));
    expect(Object.keys(data.fonts).length).toBeGreaterThan(0);
    for (const font of Object.values(data.fonts)) expect(font).toMatch(/^data:font\/woff2;base64,/);
  });

  it("carries the voice as a data URL, or none past the size limit", async () => {
    const project = await example();
    const voice = Buffer.from("not really AAC, but bytes all the same");
    const voiced = await explainerData(project, "light", voice);
    expect(voiced.voice).toBe(`data:audio/mp4;base64,${voice.toString("base64")}`);
    expect((await explainerData(project, "light")).voice).toBeUndefined();
    const big = Buffer.alloc(EXPLAINER_LIMITS.voiceBytes + 1);
    expect((await explainerData(project, "light", big)).voice).toBeUndefined();
    // The schema holds the limit too, for a page written by anything else.
    const atLimit = `data:audio/mp4;base64,${Buffer.alloc(EXPLAINER_LIMITS.voiceBytes).toString("base64")}`;
    const over = `data:audio/mp4;base64,${big.toString("base64")}`;
    const parsed = (voice: string) => parseWith(ExplainerDataSchema, { ...voiced, voice }).ok;
    expect(parsed(atLimit)).toBe(true);
    expect(parsed(over)).toBe(false);
  });

  it("keeps text that looks like markup inside its element", async () => {
    const project = await example();
    const [scene] = project.storyboard.scenes;
    const [beat] = scene?.beats ?? [];
    if (!scene || !beat) throw new Error("the example has a beat");
    const caption = "</script><img src=x onerror=alert(1)> $& done";
    const data: ExplainerData = {
      ...(await explainerData(project, "light")),
      storyboard: {
        ...project.storyboard,
        scenes: [{ ...scene, beats: [{ ...beat, caption }] }],
      },
    };
    const html = explainerHtml(page, data);
    // Two elements close: the script, then the data; the caption's own `</script>` is not one of them.
    expect(html.match(/<\/script>/g)).toHaveLength(2);
    expect(html).toContain('console.log("<\\/script>", "$&");');
    expect(dataIn(html)).toMatchObject({
      storyboard: { scenes: [{ beats: [{ caption }] }] },
    });
  });
});

describe.skipIf(!hasChrome)("the interactive page in a browser (Chrome)", () => {
  const dir = mkdtempSync(join(tmpdir(), "explain-it-explainer-"));
  const file = join(dir, "explainer.html");
  let browser: Browser;
  let project: ProjectFiles;
  /** Requests for anything but the file itself: the page must make none. */
  const fetched: string[] = [];
  const errors: string[] = [];

  beforeAll(async () => {
    project = await example();
    const [page, data] = await Promise.all([buildExplainerPage(), explainerData(project, "light")]);
    writeFileSync(file, explainerHtml(page, data));
    browser = await launchBrowser();
  }, 120_000);
  // Closing Chrome can take a while on a busy machine.
  afterAll(async () => {
    await browser?.close();
    rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  const open = async (hash = "", reducedMotion: "reduce" | "no-preference" = "reduce") => {
    const page = await browser.newPage({ viewport: { width: 900, height: 900 }, reducedMotion });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith("file:") || url.startsWith("data:")) return route.continue();
      fetched.push(url);
      return route.abort();
    });
    await page.goto(`${pathToFileURL(file).href}${hash}`);
    await page.waitForSelector("body[data-ready], body[data-error]");
    expect(await page.evaluate(() => document.body.dataset.error)).toBeUndefined();
    return page;
  };
  const text = (page: Page, selector: string) =>
    page.locator(selector).evaluate((e) => e.textContent ?? "");

  const plan = () => projectBeats(project);
  const steps = () => explainerSteps(plan());
  const subtitleOf = (step: number) => {
    const at = steps()[step];
    if (!at) throw new Error(`no step ${step}`);
    return subtitleAt(plan().cues, steps(), at.end) ?? "";
  };

  it("opens from the file, offline, on the first step, and fetches nothing", async () => {
    const page = await open();
    expect(await text(page, ".count")).toBe(`1 / ${steps().length}`);
    expect(await page.title()).toBe(project.graph.title);
    // A page without a voice has no voice button.
    expect(await page.locator(".sound").isVisible()).toBe(false);
    expect(await page.locator(".transcript li").count()).toBe(steps().length);
    expect(await page.locator(".progress span").count()).toBe(steps().length);
    expect(await page.locator(".progress span.here").count()).toBe(1);
    expect(fetched).toEqual([]);
    expect(errors).toEqual([]);
    await page.close();
  }, 60_000);

  it("plays the next step and stops on it, with its subtitle; Back goes to the one before", async () => {
    const page = await open("", "no-preference");
    await page.getByRole("button", { name: "Next step" }).click();
    await expect
      .poll(() => page.locator(".play").getAttribute("aria-label"), { timeout: 20_000 })
      .toBe("Play");
    expect(await text(page, ".count")).toBe(`2 / ${steps().length}`);
    expect(await text(page, ".subtitle")).toBe(subtitleOf(1));
    expect(page.url()).toMatch(/#step=2$/);
    await page.getByRole("button", { name: "Previous step" }).click();
    expect(await text(page, ".count")).toBe(`1 / ${steps().length}`);
    await page.close();
  }, 60_000);

  it("steps with the keys and the transcript, and opens on a linked step", async () => {
    const page = await open();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    expect(await text(page, ".count")).toBe(`3 / ${steps().length}`);
    expect(await text(page, ".subtitle")).toBe(subtitleOf(2));
    const toggle = page.getByRole("button", { name: "Transcript", exact: true });
    expect(await page.locator(".transcript").isVisible()).toBe(false);
    await toggle.click();
    expect(await toggle.getAttribute("aria-expanded")).toBe("true");
    await page.locator(".transcript li button").nth(4).click();
    expect(await text(page, ".count")).toBe(`5 / ${steps().length}`);
    expect(await page.locator(".transcript li button").nth(4).getAttribute("aria-current")).toBe(
      "step",
    );
    await page.getByRole("button", { name: "Close the transcript" }).click();
    expect(await page.locator(".transcript").isVisible()).toBe(false);
    await page.close();

    const linked = await open("#step=4");
    expect(await text(linked, ".count")).toBe(`4 / ${steps().length}`);
    expect(await text(linked, ".subtitle")).toBe(subtitleOf(3));
    await linked.close();
  }, 60_000);

  it("switches between the light and the dark theme", async () => {
    const page = await open();
    const mode = () => page.evaluate(() => document.documentElement.dataset.mode);
    expect(await mode()).toBe("light");
    await page.getByRole("button", { name: "Dark theme" }).click();
    await expect.poll(mode).toBe("dark");
    expect(
      await page.getByRole("button", { name: "Dark theme" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(await text(page, ".count")).toBe(`1 / ${steps().length}`);
    expect(errors).toEqual([]);
    await page.close();
  }, 60_000);
});

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

describe.skipIf(!hasChrome || !hasFfmpeg)("the interactive page's voice (Chrome, ffmpeg)", () => {
  const dir = mkdtempSync(join(tmpdir(), "explain-it-explainer-voice-"));
  const file = join(dir, "explainer.html");
  let browser: Browser;
  let project: ProjectFiles;

  beforeAll(async () => {
    project = await example();
    // Silence as long as the video, encoded the way a render encodes the voice.
    const seconds = Math.ceil(projectBeats(project).duration) + 1;
    const wav = join(dir, "voice.wav");
    const aac = join(dir, "voice.mp4");
    writeFileSync(
      wav,
      encodeWav({ samples: new Float32Array(seconds * AUDIO_RATE), sampleRate: AUDIO_RATE }),
    );
    await runFfmpeg(voiceArgs({ audio: wav, out: aac }));
    const page = await buildExplainerPage();
    writeFileSync(
      file,
      explainerHtml(page, await explainerData(project, "light", readFileSync(aac))),
    );
    browser = await launchBrowser();
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
    rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  const audio = (page: Page) =>
    page.locator("audio.voice").evaluate((a: HTMLAudioElement) => ({
      paused: a.paused,
      at: a.currentTime,
    }));

  it("is off until turned on, then says the step that plays and stops with it", async () => {
    const steps = explainerSteps(projectBeats(project));
    const [first, second] = steps;
    if (!first || !second) throw new Error("the example has two steps");
    const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
    await page.goto(pathToFileURL(file).href);
    await page.waitForSelector("body[data-ready]");
    const sound = page.getByRole("button", { name: "Voice" });
    expect(await sound.getAttribute("aria-pressed")).toBe("false");

    // Off: a step plays in silence.
    await page.getByRole("button", { name: "Next step" }).click();
    expect((await audio(page)).paused).toBe(true);
    await page.getByRole("button", { name: "Previous step" }).click();

    await sound.click();
    expect(await sound.getAttribute("aria-pressed")).toBe("true");
    await page.getByRole("button", { name: "Next step" }).click();
    await expect.poll(async () => (await audio(page)).paused).toBe(false);
    expect((await audio(page)).at).toBeGreaterThanOrEqual(first.end - 0.05);
    // The step ends, and the voice with it, where the step rests.
    await expect.poll(async () => (await audio(page)).paused, { timeout: 30_000 }).toBe(true);
    expect((await audio(page)).at).toBeCloseTo(second.end, 0);
    await page.close();
  }, 60_000);
});
