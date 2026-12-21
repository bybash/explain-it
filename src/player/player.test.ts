import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { projectBeats } from "../engine/beats/build.ts";
import { hasChrome } from "../render/chrome.testing.ts";
import { explainerData } from "../render/explainer.ts";
import { loadProject } from "../render/load.ts";
import { launchBrowser } from "../render/render.ts";
import { blockProject } from "../share/block.ts";
import { explainerSteps } from "../share/explainer.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const fixture = (name: string) =>
  readFileSync(join(ROOT, "src/explain/fixtures", `${name}.explain`), "utf8");

/** How many steps a block plays, as the interactive page counts them. */
const stepsOf = async (text: string): Promise<number> => {
  const made = await blockProject(text);
  if (!made.ok) throw new Error(JSON.stringify(made.errors));
  return explainerSteps(projectBeats(made.value)).length;
};

/**
 * A plain HTML page, as anyone writes one: the package's script, players
 * with their blocks, and elements its code hands a project to, by id. The
 * script may be deferred, as the docs suggest: the page's code then waits
 * for the page to load before it calls `mount`, which works either way.
 */
const plainPage = (
  blocks: Readonly<Record<string, string>>,
  projects: Readonly<Record<string, unknown>>,
  { defer = false }: { readonly defer?: boolean } = {},
): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>A post about our shop</title>
<script${defer ? " defer" : ""} src="explain-player.js"></script>
<style>
  /* The page's own styles, which must not reach into a player. */
  .count { color: rgb(255, 0, 0); }
  button { background: rgb(0, 255, 0) !important; }
</style>
</head>
<body>
<h1>How checkout works</h1>
${Object.entries(blocks)
  .map(
    ([id, text]) =>
      `<explain-it-player id="${id}">\n<script type="text/explain">\n${text}\n</script>\n</explain-it-player>`,
  )
  .join("\n<p>Some text between them.</p>\n")}
${Object.keys(projects)
  .map((id) => `<div id="${id}"></div>`)
  .join("\n")}
<script>
  const projects = ${JSON.stringify(projects).replaceAll("<", "\\u003c")};
  document.addEventListener("DOMContentLoaded", () =>
    Promise.allSettled(
      Object.entries(projects).map(([id, project]) => ExplainIt.mount(document.getElementById(id), project)),
    ).then(() => { document.body.dataset.code = "settled"; }),
  );
</script>
</body>
</html>`;

describe.skipIf(!hasChrome)("the player package on a plain page (Chrome)", () => {
  const dir = mkdtempSync(join(tmpdir(), "explain-it-player-"));
  const page = join(dir, "post.html");
  const deferred = join(dir, "deferred.html");
  let browser: Browser;
  /** Requests for anything but the page and its script: the player must make none. */
  const fetched: string[] = [];
  const errors: string[] = [];
  let checkoutSteps = 0;
  let oauthSteps = 0;
  let script: Buffer;

  beforeAll(async () => {
    const built = join(dir, "build");
    execFileSync(
      join(ROOT, "node_modules/.bin/vite"),
      ["build", "--config", "vite.player.config.ts", "--logLevel", "error", "--outDir", built],
      { cwd: ROOT },
    );
    copyFileSync(join(built, "explain-player.js"), join(dir, "explain-player.js"));
    script = readFileSync(join(dir, "explain-player.js"));
    const pipeline = await loadProject(join(ROOT, "examples/ci-pipeline"));
    if (!pipeline.ok) throw new Error("the example does not load");
    const pipelineData = await explainerData(pipeline.value, "dark");
    const { fonts: _, ...withoutFonts } = pipelineData;
    const broken = "title: Broken\n\nA: service\nA -> B: reads\n# Scene\n- One step.\n  show A\n";
    writeFileSync(
      page,
      plainPage(
        {
          checkout: fixture("checkout"),
          oauth: fixture("oauth-login"),
          broken,
          manrope: fixture("checkout").replace("\n", "\nfont: manrope\n"),
          unmarked: fixture("checkout").replace("\n", "\nmark: off\n"),
          empty: "",
        },
        {
          // A chat's question button is the interactive page's, not an element's.
          code: { ...pipelineData, ask: { label: "Ask the chat" } },
          // No fonts handed over, and another font named: the default font's, as a block's.
          fonted: {
            ...withoutFonts,
            config: { ...pipeline.value.config, font: "manrope" },
          },
        },
      ),
    );
    writeFileSync(
      deferred,
      plainPage(
        { checkout: fixture("checkout"), oauth: fixture("oauth-login") },
        { code: pipelineData },
        { defer: true },
      ),
    );
    [checkoutSteps, oauthSteps] = await Promise.all([
      stepsOf(fixture("checkout")),
      stepsOf(fixture("oauth-login")),
    ]);
    browser = await launchBrowser();
  }, 180_000);
  afterAll(async () => {
    await browser?.close();
    rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  const open = async (file = page): Promise<Page> => {
    const tab = await browser.newPage({
      viewport: { width: 1100, height: 900 },
      reducedMotion: "reduce",
    });
    tab.on("pageerror", (error) => errors.push(error.message));
    await tab.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith("file:") || url.startsWith("data:")) return route.continue();
      fetched.push(url);
      return route.abort();
    });
    await tab.goto(pathToFileURL(file).href);
    await tab.waitForSelector("#checkout[data-ready]");
    await tab.waitForSelector("#oauth[data-ready]");
    await tab.waitForSelector("body[data-code]");
    await tab.waitForSelector("#code[data-ready]");
    return tab;
  };
  const count = (tab: Page, id: string) => tab.locator(`#${id} .count`).textContent();

  it("plays each block where it is, from a file, offline, and fetches nothing", async () => {
    const tab = await open();
    expect(await count(tab, "checkout")).toBe(`1 / ${checkoutSteps}`);
    expect(await count(tab, "oauth")).toBe(`1 / ${oauthSteps}`);
    expect(await tab.locator("#checkout .transcript li").count()).toBe(checkoutSteps);
    // The block's own text is not shown beside the player.
    expect(await tab.getByText("Shopper: actor").isVisible()).toBe(false);
    // Its title and address stay the page's.
    expect(await tab.title()).toBe("A post about our shop");
    expect(fetched).toEqual([]);
    expect(errors).toEqual([]);
    await tab.close();
  }, 60_000);

  it("steps the player the reader is in, and no other", async () => {
    const tab = await open();
    await tab.locator("#checkout .next").click();
    await expect.poll(() => count(tab, "checkout")).toBe(`2 / ${checkoutSteps}`);
    await tab.keyboard.press("ArrowRight");
    await expect.poll(() => count(tab, "checkout")).toBe(`3 / ${checkoutSteps}`);
    expect(await count(tab, "oauth")).toBe(`1 / ${oauthSteps}`);
    // Clicking a player's stage puts the reader in it.
    await tab.locator("#oauth .viewport").click({ position: { x: 5, y: 5 } });
    await tab.keyboard.press("ArrowRight");
    await expect.poll(() => count(tab, "oauth")).toBe(`2 / ${oauthSteps}`);
    await expect.poll(() => count(tab, "checkout")).toBe(`3 / ${checkoutSteps}`);
    // An element has no address of its own to change.
    expect(new URL(tab.url()).hash).toBe("");
    await tab.close();
  }, 60_000);

  it("says what is wrong with a block, by its line and column", async () => {
    const tab = await open();
    await tab.waitForSelector("#broken[data-error]");
    expect(await tab.locator("#broken").getAttribute("data-error")).toMatch(
      /^line \d+, column \d+: /,
    );
    const shown = tab.locator("#broken .error");
    expect(await shown.isVisible()).toBe(true);
    expect(await shown.textContent()).toMatch(
      /^This explainer could not open: line \d+, column \d+/,
    );
    await tab.close();
  }, 60_000);

  it("keeps the page's styles out, and each player's look to itself", async () => {
    const tab = await open();
    const colour = (selector: string, property: "color" | "backgroundColor") =>
      tab.locator(selector).evaluate((e, p) => getComputedStyle(e)[p], property);
    expect(await colour("#checkout .count", "color")).not.toBe("rgb(255, 0, 0)");
    expect(await colour("#checkout .next", "backgroundColor")).not.toBe("rgb(0, 255, 0)");
    const mode = (id: string) => tab.locator(`#${id} .explain-it`).getAttribute("data-mode");
    expect(await mode("checkout")).toBe("light");
    expect(await mode("code")).toBe("dark");
    await tab.close();
  }, 60_000);

  it("shows a block whose header names a font it does not carry in the default font", async () => {
    const tab = await open();
    await tab.waitForSelector("#manrope[data-ready]");
    const font = await tab
      .locator("#manrope .explain-it")
      .evaluate((e) => getComputedStyle(e).getPropertyValue("--font"));
    expect(font).toBe('"Inter"');
    await tab.close();
  }, 60_000);

  it("shows a project a page's code hands it, and refuses to draw over a player", async () => {
    const tab = await open();
    expect(await count(tab, "code")).toMatch(/^1 \/ \d+$/);
    const again = await tab.evaluate(() =>
      (
        window as unknown as { ExplainIt: { mount: (e: Element, s: string) => Promise<void> } }
      ).ExplainIt.mount(document.getElementById("checkout") as Element, "title: x").then(
        () => "drawn",
        (error: Error) => error.message,
      ),
    );
    expect(again).toBe("this element already shows an explainer");
    await tab.close();
  }, 60_000);

  it("is ASCII alone, so a page that names no charset still reads it", () => {
    expect(script.every((byte) => byte < 0x80)).toBe(true);
  });

  it("says an empty block is empty, and draws a project from code once one opens", async () => {
    const tab = await open();
    await tab.waitForSelector("#empty[data-error]");
    expect(await tab.locator("#empty").getAttribute("data-error")).toMatch(
      /^line 1, column 1: the block is empty/,
    );
    // A failed try can be tried again, in the same element.
    const tried = await tab.evaluate(async (text) => {
      const host = document.getElementById("broken") as HTMLElement;
      const player = (
        window as unknown as { ExplainIt: { mount: (e: Element, s: string) => Promise<void> } }
      ).ExplainIt;
      await player.mount(host, text);
      return host.dataset.error ?? "ready";
    }, fixture("checkout"));
    expect(tried).toBe("ready");
    expect(await count(tab, "broken")).toBe(`1 / ${checkoutSteps}`);
    expect(await tab.locator("#broken .error").isVisible()).toBe(false);
    await tab.close();
  }, 60_000);

  it("shows a project from code in the default font when it brings no fonts, and no question button", async () => {
    const tab = await open();
    await tab.waitForSelector("#fonted[data-ready]");
    const font = await tab
      .locator("#fonted .explain-it")
      .evaluate((e) => getComputedStyle(e).getPropertyValue("--font"));
    expect(font).toBe('"Inter"');
    expect(await tab.locator("#code .ask").isVisible()).toBe(false);
    await tab.close();
  }, 60_000);

  it("shows the made-with mark unless the block's header turns it off", async () => {
    const tab = await open();
    await tab.waitForSelector("#unmarked[data-ready]");
    expect(await tab.locator("#checkout .made-with").isVisible()).toBe(true);
    expect(await tab.locator("#unmarked .made-with").count()).toBe(0);
    await tab.close();
  }, 60_000);

  it("turns one player dark, and leaves the others as they are", async () => {
    const tab = await open();
    const mode = (id: string) => tab.locator(`#${id} .explain-it`).getAttribute("data-mode");
    await tab.locator("#checkout .mode").click();
    await expect.poll(() => mode("checkout")).toBe("dark");
    expect(await mode("oauth")).toBe("light");
    expect(await mode("code")).toBe("dark");
    // Still the reader's: the keys step it after the redraw.
    await tab.keyboard.press("ArrowRight");
    await expect.poll(() => count(tab, "checkout")).toBe(`2 / ${checkoutSteps}`);
    await tab.close();
  }, 60_000);

  it("scrolls its own transcript to the step, never the page around it", async () => {
    const tab = await open();
    await tab.locator("#checkout .open-transcript").click();
    const scrolled = () => tab.evaluate(() => window.scrollY);
    const before = await scrolled();
    for (let i = 1; i < checkoutSteps; i += 1) await tab.locator("#checkout .next").click();
    await expect.poll(() => count(tab, "checkout")).toBe(`${checkoutSteps} / ${checkoutSteps}`);
    expect(await scrolled()).toBe(before);
    const shown = await tab.locator("#checkout .transcript").evaluate((box) => {
      const here = box.querySelector('[aria-current="step"]');
      if (!here) return false;
      const outer = box.getBoundingClientRect();
      const inner = here.getBoundingClientRect();
      return inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
    });
    expect(shown).toBe(true);
    await tab.close();
  }, 60_000);

  it("goes full screen alone, and back", async () => {
    const tab = await open();
    const full = () => tab.evaluate(() => document.fullscreenElement?.id ?? "");
    await tab.locator("#oauth .full").click();
    await expect.poll(full).toBe("oauth");
    await expect.poll(() => tab.locator("#oauth .full").getAttribute("aria-pressed")).toBe("true");
    await tab.locator("#oauth .full").click();
    await expect.poll(full).toBe("");
    await expect.poll(() => tab.locator("#oauth .full").getAttribute("aria-pressed")).toBe("false");
    await tab.close();
  }, 60_000);

  it("plays its blocks when the page defers the script, and code mounts once the page has loaded", async () => {
    const tab = await open(deferred);
    expect(await count(tab, "checkout")).toBe(`1 / ${checkoutSteps}`);
    expect(await count(tab, "oauth")).toBe(`1 / ${oauthSteps}`);
    expect(await count(tab, "code")).toMatch(/^1 \/ \d+$/);
    expect(errors).toEqual([]);
    await tab.close();
  }, 60_000);
});
