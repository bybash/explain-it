import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { projectBeats } from "../engine/beats/build.ts";
import { themeFor } from "../engine/theme/theme.ts";
import { EXPLAIN_MEDIA_TYPE } from "../explain/syntax.ts";
import { hasChrome } from "../render/chrome.testing.ts";
import { explainerData } from "../render/explainer.ts";
import { loadProject } from "../render/load.ts";
import { FONTS, serveRenderPage } from "../render/page.ts";
import { launchBrowser } from "../render/render.ts";
import { blockProject } from "../share/block.ts";
import { explainerSteps } from "../share/explainer.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const fixture = (name: string) =>
  readFileSync(join(ROOT, "src/explain/fixtures", `${name}.explain`), "utf8");
/** The checkout block with header lines under its title, where a header goes. */
const withHeader = (lines: string) => fixture("checkout").replace("\n", `\n${lines}\n`);
/** A logo as a page keeps it beside itself. */
const LOGO =
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#e4572e"/></svg>';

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
      `<explain-it-player id="${id}">\nThis story needs JavaScript.\n<script type="${EXPLAIN_MEDIA_TYPE}">\n${text}\n</script>\n</explain-it-player>`,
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
  /** What the player tells the page's console, as a note on a font or a logo it could not use. */
  const warnings: string[] = [];
  /** The folder served over http, as a site or a CDN serves the package and the page. */
  let served: { origin: string; close: () => Promise<void> };
  const look = join(dir, "look.html");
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
    // The fonts folder beside the script, as the package has it; and a logo beside the page.
    cpSync(FONTS, join(dir, "fonts"), { recursive: true });
    writeFileSync(join(dir, "logo.svg"), LOGO);
    // An SVG with no size of its own, which an <img> still draws.
    writeFileSync(
      join(dir, "sizeless.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></svg>',
    );
    // A copy of the script with no fonts folder beside it.
    mkdirSync(join(dir, "bare"));
    copyFileSync(join(built, "explain-player.js"), join(dir, "bare", "explain-player.js"));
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
    writeFileSync(
      join(dir, "bare", "post.html"),
      plainPage(
        {
          checkout: fixture("checkout"),
          oauth: fixture("oauth-login"),
          manrope: withHeader("font: manrope"),
        },
        { code: pipelineData },
      ),
    );
    writeFileSync(
      look,
      plainPage(
        {
          checkout: fixture("checkout"),
          oauth: fixture("oauth-login"),
          styled: withHeader(
            "palette: sunset, dark\nfont: manrope\nformat: vertical\nlogo: logo.svg, show all\nmark: off",
          ),
          lost: withHeader("logo: missing.svg, show all"),
          coded: fixture("checkout").replace(
            /^Stock: database.*$/m,
            "$&\n  code StockStore: hold(items: Item[], order: OrderId, until: Date): Promise<Hold>\n  status: proposed",
          ),
          sizeless: withHeader("logo: sizeless.svg, show all"),
        },
        { code: pipelineData },
      ),
    );
    const server = await serveRenderPage(dir);
    served = { origin: new URL(server.url).origin, close: server.close };
    [checkoutSteps, oauthSteps] = await Promise.all([
      stepsOf(fixture("checkout")),
      stepsOf(fixture("oauth-login")),
    ]);
    browser = await launchBrowser();
  }, 180_000);
  afterAll(async () => {
    await browser?.close();
    await served?.close();
    rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  const open = async (file = page): Promise<Page> => {
    const tab = await browser.newPage({
      viewport: { width: 1100, height: 900 },
      reducedMotion: "reduce",
    });
    tab.on("pageerror", (error) => errors.push(error.message));
    tab.on("console", (message) => {
      if (message.type() === "warning") warnings.push(message.text());
    });
    const address = file.startsWith("http") ? file : pathToFileURL(file).href;
    const origin = address.startsWith("http") ? new URL(address).origin : undefined;
    await tab.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith("file:") || url.startsWith("data:")) return route.continue();
      if (origin && url.startsWith(`${origin}/`)) return route.continue();
      fetched.push(url);
      return route.abort();
    });
    await tab.goto(address);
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

  it("shows a block's font from the folder beside the script, from a file too (15.4)", async () => {
    const tab = await open();
    await tab.waitForSelector("#manrope[data-ready]");
    const font = await tab
      .locator("#manrope .explain-it")
      .evaluate((e) => getComputedStyle(e).getPropertyValue("--font"));
    expect(font).toBe('"Manrope"');
    await tab.close();
  }, 60_000);

  it("shows a block's font in the default one when no folder beside the script has it, and says so (15.4)", async () => {
    const tab = await open(join(dir, "bare", "post.html"));
    await tab.waitForSelector("#manrope[data-ready]");
    const font = await tab
      .locator("#manrope .explain-it")
      .evaluate((e) => getComputedStyle(e).getPropertyValue("--font"));
    expect(font).toBe('"Inter"');
    expect(await count(tab, "manrope")).toBe(`1 / ${checkoutSteps}`);
    await expect.poll(() => warnings.some((w) => w.includes('"manrope"'))).toBe(true);
    await tab.close();
  }, 60_000);

  it("plays a block in its header's look over http, offline: its palette, mode, format, font and logo (15.4)", async () => {
    const tab = await open(`${served.origin}/look.html`);
    await tab.waitForSelector("#styled[data-ready]");
    const root = tab.locator("#styled .explain-it");
    const token = (name: string) => root.evaluate((e, n) => e.style.getPropertyValue(n), name);
    const sunset = themeFor("sunset", "dark");
    if (!sunset.ok) throw new Error("no sunset palette");
    for (const [name, value] of Object.entries(sunset.value.tokens))
      expect(await token(name), name).toBe(value);
    expect(await root.getAttribute("data-mode")).toBe("dark");
    expect(await token("--stage-aspect")).toBe("1080 / 1920");
    expect(await token("--font")).toBe('"Manrope"');
    // Its labels are drawn in it, from the folder beside the script, not a fallback.
    const loaded = await tab.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts]
        .filter((face) => face.family.replaceAll('"', "") === "Manrope")
        .map((face) => face.status);
    });
    expect(loaded.length).toBeGreaterThan(0);
    expect(loaded).toContain("loaded");
    const logo = tab.locator("#styled img.logo").first();
    await expect.poll(() => logo.getAttribute("src")).toBe(`${served.origin}/logo.svg`);
    expect(await logo.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBe(64);
    expect(await tab.locator("#styled .made-with").count()).toBe(0);
    // The other players keep the default look.
    expect(
      await tab
        .locator("#checkout .explain-it")
        .evaluate((e) => e.style.getPropertyValue("--font")),
    ).toBe('"Inter"');
    expect(fetched).toEqual([]);
    expect(errors).toEqual([]);
    await tab.close();
  }, 60_000);

  it("shows the code behind a box in its details, and opens a trimmed signature (decision 122)", async () => {
    const tab = await browser.newPage({ viewport: { width: 420, height: 900 } });
    tab.setDefaultTimeout(10_000);
    await tab.goto(pathToFileURL(look).href);
    await tab.waitForSelector("#coded[data-ready]");
    const player = tab.locator("#coded");
    await player.locator('.node[data-id="stock"]').first().dispatchEvent("click");
    const details = player.locator(".part-details");
    expect(await details.locator(".part-status").textContent()).toBe("Proposed");
    expect(await details.locator("h3").textContent()).toBe("Suggested code StockStore");
    const more = details.getByRole("button", { name: "Show the whole signature" });
    await more.click();
    expect(await more.getAttribute("aria-expanded")).toBe("true");
    await details.locator("code").click();
    expect(await more.getAttribute("aria-expanded")).toBe("false");
    await tab.close();
  }, 60_000);

  it("plays without a logo it cannot find, and says which file (15.4)", async () => {
    const tab = await open(`${served.origin}/look.html`);
    await tab.waitForSelector("#lost[data-ready]");
    expect(await tab.locator("#lost img.logo").count()).toBe(0);
    // One with no size of its own still shows.
    await tab.waitForSelector("#sizeless[data-ready]");
    await expect
      .poll(() => tab.locator("#sizeless img.logo").first().getAttribute("src"))
      .toBe(`${served.origin}/sizeless.svg`);
    await expect.poll(() => warnings.some((w) => w.includes("missing.svg"))).toBe(true);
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

  it("shows a project from code in its font from the folder when it brings no fonts, and no question button", async () => {
    const tab = await open();
    await tab.waitForSelector("#fonted[data-ready]");
    const font = await tab
      .locator("#fonted .explain-it")
      .evaluate((e) => getComputedStyle(e).getPropertyValue("--font"));
    expect(font).toBe('"Manrope"');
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

  it("adds one low bar to the picture, which takes the width the page gives it (20.12)", async () => {
    const tab = await open();
    const sizes = await tab.locator("#checkout").evaluate((host) => {
      const stage = host.shadowRoot?.querySelector(".viewport")?.getBoundingClientRect();
      const whole = host.getBoundingClientRect();
      return stage && { around: whole.height - stage.height, beside: whole.width - stage.width };
    });
    // A pixel of frame each side, the progress line, and the buttons.
    expect(sizes).toEqual({ around: 41, beside: 2 });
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
      return (
        inner.top >= outer.top - 1 &&
        inner.bottom <= outer.bottom + 1 &&
        inner.left >= outer.left - 1 &&
        inner.right <= outer.right + 1
      );
    });
    expect(shown).toBe(true);
    // The page grows for it, so it is under the player at any width.
    expect(await tab.locator("#checkout .transcript").getAttribute("data-place")).toBe("under");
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

  /** A page that plays `text` in `#live`, and the means to sweep its memory. */
  const livePage = async (text: string) => {
    const file = join(dir, "live.html");
    writeFileSync(file, plainPage({ live: text }, {}));
    const tab = await browser.newPage();
    await tab.goto(pathToFileURL(file).href);
    await tab.locator("#live[data-ready]").waitFor();
    const session = await tab.context().newCDPSession(tab);
    return { tab, sweep: () => session.send("HeapProfiler.collectGarbage") };
  };

  it("leaves nothing behind when it is taken off the page while it plays", async () => {
    const { tab, sweep } = await livePage(fixture("checkout"));
    await tab.locator("#live .play").click();
    await tab.locator("#live[data-playing]").waitFor();
    await tab.evaluate(() => {
      const gone = document.querySelector("#live");
      if (!gone) throw new Error("no player");
      Object.assign(window, { gone: new WeakRef(gone) });
      gone.remove();
    });
    // A listener on the window, or a clock still going, would keep the whole player.
    await expect
      .poll(async () => {
        await sweep();
        return tab.evaluate(
          () => (window as unknown as { gone: WeakRef<Element> }).gone.deref() === undefined,
        );
      })
      .toBe(true);
    await tab.close();
  }, 60_000);

  it("stops when it leaves the page, and goes on from its step when it is put back", async () => {
    const { tab } = await livePage(fixture("checkout"));
    const live = tab.locator("#live");
    await live.locator(".next").click();
    await tab.locator("#live[data-playing]").waitFor();
    const playing = await tab.evaluate(async () => {
      const player = document.querySelector<HTMLElement>("#live");
      if (!player) throw new Error("no player");
      // Moved in one go, as a framework reorders a list: it plays on.
      document.body.prepend(player);
      await new Promise((done) => setTimeout(done, 50));
      const moved = player.dataset.playing !== undefined;
      player.remove();
      await new Promise((done) => setTimeout(done, 50));
      const removed = player.dataset.playing !== undefined;
      document.body.append(player);
      return { moved, removed };
    });
    expect(playing).toEqual({ moved: true, removed: false });
    expect(await live.locator(".count").textContent()).toMatch(/^2 \//);
    await live.locator(".next").click();
    await expect.poll(() => live.locator(".count").textContent()).toMatch(/^3 \//);
    // It hears the window again: a full screen shows on its button.
    await live.locator(".full").click();
    await expect.poll(() => live.locator(".full").getAttribute("aria-pressed")).toBe("true");
    // Taken away while it is full, which ends that.
    await tab.evaluate(async () => {
      const player = document.querySelector("#live");
      if (!player) throw new Error("no player");
      player.remove();
      await new Promise((done) => setTimeout(done, 300));
      document.body.append(player);
    });
    expect(await live.locator(".full").getAttribute("aria-pressed")).toBe("false");
    await tab.close();
  }, 60_000);

  it("asks nothing a page's strict content policy has to block (14.6)", async () => {
    const tab = await browser.newPage();
    await tab.addInitScript(() => {
      const blocked: string[] = [];
      Object.assign(window, { blocked });
      document.addEventListener("securitypolicyviolation", (e) =>
        blocked.push(`${e.violatedDirective} ${e.blockedURI}`),
      );
    });
    writeFileSync(
      join(dir, "strict.html"),
      `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; font-src 'self' data:; img-src data:"><script defer src="explain-player.js"></script><explain-it-player><script type="${EXPLAIN_MEDIA_TYPE}">${fixture("checkout")}</script></explain-it-player>`,
    );
    await tab.goto(`${served.origin}/strict.html`);
    await tab.waitForSelector("explain-it-player[data-ready]");
    expect(await tab.evaluate(() => (window as unknown as { blocked: string[] }).blocked)).toEqual(
      [],
    );
    await tab.close();
  }, 60_000);

  it("opens on the step its `step` names, and says which one is on show (14.6)", async () => {
    const { tab } = await livePage(fixture("checkout"));
    const shown = await tab.evaluate(async (text) => {
      const { ExplainIt } = window as unknown as {
        ExplainIt: { mount: (e: HTMLElement, s: string) => Promise<unknown> };
      };
      const on = async (step: string) => {
        const host = document.body.appendChild(document.createElement("div"));
        host.setAttribute("step", step);
        await ExplainIt.mount(host, text);
        return host.dataset.step;
      };
      return [await on("3"), await on("99"), await on("two")];
    }, fixture("checkout"));
    expect(shown).toEqual(["3", "1", "1"]);
    await tab.close();
  }, 60_000);

  it("in any other element, stops when the page's code says it leaves", async () => {
    const { tab, sweep } = await livePage(fixture("checkout"));
    await tab.evaluate(async (text) => {
      const host = document.body.appendChild(document.createElement("div"));
      const { ExplainIt } = window as unknown as {
        ExplainIt: { mount: (e: HTMLElement, s: string) => Promise<{ leave: () => void }> };
      };
      const player = await ExplainIt.mount(host, text);
      Object.assign(window, { gone: new WeakRef(host) });
      player.leave();
      host.remove();
    }, fixture("checkout"));
    await expect
      .poll(async () => {
        await sweep();
        return tab.evaluate(
          () => (window as unknown as { gone: WeakRef<Element> }).gone.deref() === undefined,
        );
      })
      .toBe(true);
    await tab.close();
  }, 60_000);
});
