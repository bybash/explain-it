import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { projectBeats } from "../engine/beats/build.ts";
import { formatErrors } from "../schema/errors.ts";
import { EXPLAINER_DATA_ID, type ExplainerData } from "../schema/explainer.ts";
import { explainerSteps, subtitleAt } from "../share/explainer.ts";
import { hasChrome } from "./chrome.testing.ts";
import { explainerData, explainerHtml } from "./explainer.ts";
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
