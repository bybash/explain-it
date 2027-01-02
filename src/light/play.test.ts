import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { hasChrome } from "../render/chrome.testing.ts";
import { launchBrowser } from "../render/render.ts";
import { lightCommand } from "./commands.ts";
import { servePage } from "./watch.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const story = (title: string) =>
  `title: ${title}\n# Paying\n- The shopper pays.\n  Shopper -> Shop: pays\n- The shop charges the card.\n  Shop -> Bank: charge\n- The card is charged.\n`;

const dir = mkdtempSync(join(tmpdir(), "explain-it-play-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** What a request with this Host header is answered with. */
const statusFor = (url: string, host: string): Promise<number | undefined> =>
  new Promise((done, failed) => {
    request(url, { headers: { host } }, (response) => {
      response.resume();
      done(response.statusCode);
    })
      .on("error", failed)
      .end();
  });

/** What a page that listens here is told in its first half second. */
const firstNews = async (url: URL): Promise<string> => {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 500);
  try {
    const { body } = await fetch(url, { signal: stop.signal });
    const { value } = (await body?.getReader().read()) ?? {};
    return new TextDecoder().decode(value);
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
};

describe("the page of a file being watched", () => {
  it("answers this machine's address alone, so no other site can read the file", async () => {
    const file = join(dir, "host.explain");
    writeFileSync(file, story("Host"));
    const served = await servePage({ file, page: async () => "the page", onChange: () => {} });
    try {
      expect(served.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
      expect(await (await fetch(served.url)).text()).toBe("the page");
      expect(await statusFor(served.url, "evil.test")).toBe(403);
      expect((await fetch(`${served.url}host.explain`)).status).toBe(404);
    } finally {
      await served.close();
    }
  });
});

describe("a page that is still loading when its file changes", () => {
  it("is told as soon as it listens", async () => {
    const file = join(dir, "loading.explain");
    writeFileSync(file, story("Before"));
    let changes = 0;
    const served = await servePage({
      file,
      page: async (listenAt) => listenAt,
      onChange: () => changes++,
    });
    try {
      // macOS tells of the files made just now a little late.
      await new Promise((done) => setTimeout(done, 500));
      const listenAt = await (await fetch(served.url)).text();
      const before = changes;
      writeFileSync(file, story("After"));
      await expect.poll(() => changes, { timeout: 5_000 }).toBeGreaterThan(before);
      expect(await firstNews(new URL(listenAt, served.url))).toContain("data: changed");
      // The page as it is now has nothing to be told.
      const now = await (await fetch(served.url)).text();
      expect(await firstNews(new URL(now, served.url))).toBe("");
    } finally {
      await served.close();
    }
  }, 20_000);
});

describe("watching a file that is a link to another", () => {
  it("sees the file it leads to change", async () => {
    const real = join(dir, "real");
    mkdirSync(real);
    writeFileSync(join(real, "story.explain"), story("Before"));
    const file = join(dir, "linked.explain");
    symlinkSync(join(real, "story.explain"), file);
    let changes = 0;
    const served = await servePage({ file, page: async () => "", onChange: () => changes++ });
    try {
      // macOS tells of the files made just now a little late.
      await new Promise((done) => setTimeout(done, 500));
      const before = changes;
      writeFileSync(join(real, "story.explain"), story("After"));
      await expect.poll(() => changes, { timeout: 5_000 }).toBeGreaterThan(before);
    } finally {
      await served.close();
    }
  }, 20_000);
});

describe.skipIf(!hasChrome)("openexplain play in a browser (Chrome)", () => {
  const playerScript = join(dir, "explain-player.js");
  let browser: Browser;
  beforeAll(async () => {
    execFileSync(
      join(ROOT, "node_modules/.bin/vite"),
      ["build", "--config", "vite.player.config.ts", "--logLevel", "error", "--outDir", dir],
      { cwd: ROOT },
    );
    browser = await launchBrowser();
  }, 120_000);
  afterAll(() => browser?.close(), 60_000);

  const io = (opened: string[], signal?: AbortSignal) => ({
    env: {},
    pagesDir: join(dir, "pages"),
    playerScript,
    cwd: dir,
    ask: async () => undefined,
    log: () => {},
    error: () => {},
    open: (target: string) => opened.push(target),
    serve: async () => {},
    ...(signal ? { signal } : {}),
  });

  it("plays the file from one page, offline, and fetches nothing", async () => {
    const file = join(dir, "pay.explain");
    writeFileSync(file, story("Paying </script><script>window.ran = true</script>"));
    const opened: string[] = [];
    expect(await lightCommand(["play", file], io(opened))).toBe(0);
    const context = await browser.newContext({ offline: true });
    const page = await context.newPage();
    const fetched: string[] = [];
    page.on("request", (r) => fetched.push(r.url()));
    const address = pathToFileURL(opened[0] ?? "").href;
    await page.goto(address);
    await page.locator("explain-it-player[data-ready]").waitFor();
    expect(fetched.filter((url) => !/^(data|blob):/.test(url))).toEqual([address]);
    expect(await page.evaluate(() => "ran" in window)).toBe(false);
    await context.close();
  });

  it("goes on to the editor's address from the page edit opens, however long it is", async () => {
    const file = join(dir, "long story.explain");
    // Comments that do not compress, past every limit a program that opens addresses has.
    const noise = Array.from({ length: 3000 }, () => `// ${randomUUID()}`).join("\n");
    writeFileSync(file, `${noise}\n${story("Long")}`);
    const opened: string[] = [];
    const printed: string[] = [];
    const editor = createServer((_, answer) => answer.end("the editor")).listen(0, "127.0.0.1");
    await once(editor, "listening");
    const { port } = editor.address() as AddressInfo;
    const at = {
      ...io(opened),
      env: { EXPLAIN_IT_APP_URL: `http://127.0.0.1:${port}` },
      log: (line: string) => printed.push(line),
    };
    expect(await lightCommand(["edit", file], at)).toBe(0);
    expect(printed[0]?.length).toBeGreaterThan(60_000);
    const page = await browser.newPage();
    await page.goto(pathToFileURL(opened[0] ?? "").href);
    await page.getByText("the editor", { exact: true }).waitFor();
    expect(page.url()).toBe(printed[0]);
    await page.close();
    editor.close();
  }, 30_000);

  it("with --watch, shows a saved change, says what broke, and plays again once mended", async () => {
    const file = join(dir, "live.explain");
    writeFileSync(file, story("Before"));
    const opened: string[] = [];
    const stop = new AbortController();
    const running = lightCommand(["play", file, "--watch"], io(opened, stop.signal));
    await vi.waitFor(() => expect(opened).toHaveLength(1), 10_000);
    const page = await browser.newPage();
    await page.goto(opened[0] ?? "");
    await page.locator("explain-it-player[data-ready]").waitFor();
    // As many editors save: a new file in the old one's place.
    const save = (text: string) => {
      writeFileSync(`${file}.tmp`, text);
      renameSync(`${file}.tmp`, file);
    };
    await expect.poll(() => page.title()).toBe("Before");
    save(story("After"));
    await expect.poll(() => page.title(), { timeout: 10_000 }).toBe("After");
    save("nonsense\n");
    const broken = page.locator("explain-it-player[data-error]");
    await broken.waitFor({ timeout: 10_000 });
    expect(await broken.getAttribute("data-error")).toContain("line 1, column 1");
    save(story("Mended"));
    await page.locator("explain-it-player[data-ready]").waitFor({ timeout: 10_000 });
    expect(await page.title()).toBe("Mended");
    stop.abort();
    expect(await running).toBe(0);
    await page.close();
  }, 60_000);
});
