import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasChrome } from "../render/chrome.testing.ts";
import { serveRenderPage } from "../render/page.ts";
import { launchBrowser } from "../render/render.ts";
import { LOADER_SCRIPT, PLAYER_SCRIPT, PLAYER_TAG } from "./files.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const story = (id: string) => `<${PLAYER_TAG} id="${id}">title: ${id}</${PLAYER_TAG}>`;
const pageWith = (body: string) =>
  `<!doctype html><meta charset="utf-8"><script defer src="${LOADER_SCRIPT}"></script>${body}`;
/** Stands in for the real player, which player.test.ts tries: it says when it starts on an element. */
const PLAYER = `customElements.define("${PLAYER_TAG}", class extends HTMLElement {
  connectedCallback() { this.dataset.ready = ""; }
});`;

describe.skipIf(!hasChrome)(
  "the loader, which fetches the player for a story in sight (14.1)",
  () => {
    const dir = mkdtempSync(join(tmpdir(), "explain-it-loader-"));
    let browser: Browser;
    let served: { origin: string; close: () => Promise<void> };

    beforeAll(async () => {
      execFileSync(
        join(ROOT, "node_modules/.bin/vite"),
        ["build", "--config", "vite.loader.config.ts", "--logLevel", "error", "--outDir", dir],
        { cwd: ROOT },
      );
      writeFileSync(join(dir, PLAYER_SCRIPT), PLAYER);
      writeFileSync(join(dir, "top.html"), pageWith(story("top")));
      writeFileSync(
        join(dir, "far.html"),
        pageWith(`<p>Text</p><div style="height: 9000px"></div>${story("far")}`),
      );
      writeFileSync(join(dir, "none.html"), pageWith("<p id='text'>No story here.</p>"));
      writeFileSync(
        join(dir, "strict.html"),
        pageWith(story("strict"))
          .replace("<script", '<script nonce="once"')
          .replace(
            "<meta",
            `<meta http-equiv="Content-Security-Policy" content="script-src 'nonce-once'"><meta`,
          ),
      );
      const server = await serveRenderPage(dir);
      served = { origin: new URL(server.url).origin, close: server.close };
      browser = await launchBrowser();
    }, 60_000);
    afterAll(async () => {
      await browser?.close();
      await served?.close();
      rmSync(dir, { recursive: true, force: true });
    }, 60_000);

    /** A page opened, with the count of times it asked for the player. */
    const open = async (name: string): Promise<{ page: Page; asked: () => number }> => {
      const page = await browser.newPage();
      let times = 0;
      page.on("request", (request) => {
        if (request.url().endsWith(`/${PLAYER_SCRIPT}`)) times += 1;
      });
      await page.goto(`${served.origin}/${name}`);
      return { page, asked: () => times };
    };
    const ready = (page: Page, id: string) => page.waitForSelector(`#${id}[data-ready]`);

    it("plays a story at the top of the page at once", async () => {
      const { page, asked } = await open("top.html");
      await ready(page, "top");
      expect(asked()).toBe(1);
      await page.close();
    });

    it("leaves the player alone until the reader nears the story, which reads as text meanwhile", async () => {
      const { page, asked } = await open("far.html");
      // Two frames and a task: the browser has told the loader what is in sight.
      await page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done))),
          ),
      );
      expect(asked()).toBe(0);
      expect(await page.locator("#far").textContent()).toBe("title: far");
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await ready(page, "far");
      expect(asked()).toBe(1);
      await page.close();
    });

    it("finds a story on a page the site opens without loading, and fetches the player once", async () => {
      const { page, asked } = await open("none.html");
      for (const id of ["first", "second"]) {
        await page.evaluate((html) => {
          const main = document.createElement("main");
          main.innerHTML = html;
          document.body.replaceChildren(main);
        }, story(id));
        await ready(page, id);
      }
      expect(asked()).toBe(1);
      await page.close();
    });

    it("keeps the text when the player does not load, and tries again when the reader comes back", async () => {
      const page = await browser.newPage();
      let fails = true;
      await page.route(`**/${PLAYER_SCRIPT}`, (route) =>
        fails ? route.abort() : route.continue(),
      );
      const failed = page.waitForEvent("requestfailed");
      await page.goto(`${served.origin}/top.html`);
      await failed;
      expect(await page.locator("#top").textContent()).toBe("title: top");
      fails = false;
      await page.evaluate(() => {
        document.body.append(
          Object.assign(document.createElement("div"), { style: "height: 9000px" }),
        );
        window.scrollTo(0, document.body.scrollHeight);
      });
      await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
      await page.evaluate(() => window.scrollTo(0, 0));
      await ready(page, "top");
      await page.close();
    });

    it("plays on a page whose content policy asks each script for its word", async () => {
      const { page } = await open("strict.html");
      await ready(page, "strict");
      await page.close();
    });

    it("is small, and in ASCII, for a page that names no charset", () => {
      const script = readFileSync(join(dir, LOADER_SCRIPT), "utf8");
      expect(statSync(join(dir, LOADER_SCRIPT)).size).toBeLessThan(2000);
      expect(script).toMatch(/^[\0-\x7f]*$/);
    });
  },
);
