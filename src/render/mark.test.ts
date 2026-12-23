import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FONTS } from "../engine/theme/fonts.ts";
import { FORMATS, SAFE_INSETS, stageOf } from "../schema/stage.ts";
import { hasChrome } from "./chrome.testing.ts";
import { loadProject, type ProjectFiles } from "./load.ts";
import { buildRenderPage, type RenderPageBuild, serveRenderPage } from "./page.ts";
import { launchBrowser, openPage } from "./render.ts";

/** The made-with mark on the closing card, as a video draws it (decision 111). */
describe.skipIf(!hasChrome)("the made-with mark in a video (Chrome)", () => {
  let build: RenderPageBuild;
  let server: Awaited<ReturnType<typeof serveRenderPage>>;
  let browser: Browser;
  let project: ProjectFiles;
  beforeAll(async () => {
    build = await buildRenderPage();
    server = await serveRenderPage(build.dir);
    browser = await launchBrowser();
    const loaded = await loadProject(
      new URL("../../examples/oauth-login/", import.meta.url).pathname,
    );
    if (!loaded.ok) throw new Error("the example does not load");
    project = loaded.value;
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
    await server?.close();
    await build?.remove();
  }, 60_000);

  it.each(FORMATS)(
    "stays inside a %s video's safe area in every font",
    async (format) => {
      const { width } = stageOf(format);
      const safe = SAFE_INSETS[format];
      const { config } = project;
      for (const { id } of FONTS) {
        const page = await openPage(browser, server.url, {
          ...project,
          mode: "light",
          config: { ...config, font: id, output: { ...config.output, format } },
        });
        // The stage's own pixels, whatever size the page draws it at.
        const { left, right } = await page.locator(".card-mark").evaluate((mark) => {
          const frame = mark.closest<HTMLElement>(".frame");
          if (!frame) throw new Error("no frame");
          const stage = frame.getBoundingClientRect();
          const scale = stage.width / frame.offsetWidth;
          const line = mark.getBoundingClientRect();
          return {
            left: (line.left - stage.left) / scale,
            right: (line.right - stage.left) / scale,
          };
        });
        await page.close();
        expect(left, id).toBeGreaterThanOrEqual(safe.left * width);
        expect(right, id).toBeLessThanOrEqual((1 - safe.right) * width);
      }
    },
    60_000,
  );

  it("writes the logo's letters in the theme's text colour, light and dark", async () => {
    const colours = [];
    for (const mode of ["light", "dark"] as const) {
      const page = await openPage(browser, server.url, { ...project, mode });
      const { letters, title } = await page.evaluate(() => {
        const colourOf = (selector: string) => {
          const el = document.querySelector(selector);
          if (!el) throw new Error(`no ${selector}`);
          return getComputedStyle(el);
        };
        return {
          letters: colourOf('.card-mark .brand-logo [fill="currentColor"]').fill,
          title: colourOf(".card-headline").color,
        };
      });
      await page.close();
      expect(letters).toBe(title);
      colours.push(letters);
    }
    expect(new Set(colours).size).toBe(2);
  }, 60_000);
});
