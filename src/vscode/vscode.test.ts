import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import MarkdownIt from "markdown-it";
import { describe, expect, it } from "vitest";
import { EXPLAIN_ACTIONS } from "../explain/statements.ts";
import { HEADER_KEYS } from "../explain/syntax.ts";
import { LOADER_SCRIPT, PLAYER_SCRIPT } from "../player/files.ts";
import { hasChrome } from "../render/chrome.testing.ts";
import { launchBrowser } from "../render/render.ts";
import { NODE_KINDS } from "../schema/graph.ts";
import { VERSION } from "../version.ts";
import { playsInPreview } from "./markdown-preview.ts";
import { mistakesIn } from "./mistakes.ts";
import { previewPage, type ToPage } from "./preview-page.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const manifest = JSON.parse(read("vscode/package.json"));
const story = read("src/explain/fixtures/checkout.explain");

describe("the mistakes the editor underlines (14.6)", () => {
  it("finds none in a story that reads, nor in one with no step yet", async () => {
    expect(await mistakesIn(story)).toEqual([]);
    expect(await mistakesIn("title: Checkout\n\nShop: service\n")).toEqual([]);
  });

  it("underlines from the mistake to its line's end, counted from zero, whatever ends the lines", async () => {
    for (const end of ["\n", "\r\n"]) {
      const text = [
        "title: Broken",
        "A: service",
        "# Scene",
        "- One.",
        "  show A",
        "- Two.",
        "  show C  ",
        "- Three.",
      ].join(end);
      const found = await mistakesIn(text);
      expect(found).toHaveLength(1);
      const [first] = found;
      expect(first).toMatchObject({ line: 6, from: 2, to: "  show C".length });
      expect(first?.message).not.toMatch(/^line/);
    }
  });

  it("puts one with no place of its own on the first line, with what it is about", async () => {
    const [first] = await mistakesIn("a".repeat(300 * 1024));
    expect(first).toMatchObject({ line: 0, message: expect.stringContaining("256 KB") });
  });
});

describe("a story in the editor's Markdown preview (14.6)", () => {
  const html = (markdown: string) => playsInPreview(new MarkdownIt()).render(markdown);
  const ids = (markdown: string) =>
    [...html(markdown).matchAll(/<explain-it-player id="([^"]+)"/g)].map((m) => m[1]);
  const fence = (text: string) => `\`\`\`explain-it\n${text}\n\`\`\`\n`;

  it("is another element once it changes, so the preview draws it again, and the same one until then", () => {
    const [was] = ids(fence("title: One"));
    expect(ids(`New words above.\n\n${fence("title: One")}`)).toEqual([was]);
    expect(ids(fence("title: Two"))).not.toEqual([was]);
  });

  it("has an id of its own beside its twin", () => {
    expect(new Set(ids(fence("title: One") + fence("title: One"))).size).toBe(2);
  });

  it("leaves other blocks to the editor", () => {
    expect(html("```js\n1\n```")).toBe(new MarkdownIt().render("```js\n1\n```"));
  });
});

describe("the extension's manifest", () => {
  it("is of the app's version, and the files it names are there", () => {
    expect(manifest.version).toBe(VERSION);
    const { languages, grammars } = manifest.contributes;
    const files = [
      manifest.icon,
      languages[0].configuration,
      ...grammars.map((g: { path: string }) => g.path),
    ];
    for (const file of files)
      expect(existsSync(new URL(`../../vscode/${file}`, import.meta.url))).toBe(true);
    expect(manifest.contributes["markdown.previewScripts"]).toEqual([`./dist/${LOADER_SCRIPT}`]);
  });

  it("colours every word the format has", () => {
    const grammar = read("vscode/syntaxes/explain-it.tmLanguage.json");
    const lists = [...grammar.matchAll(/\(\?i:([^)]*)\)/g)].map((m) => (m[1] ?? "").split("|"));
    const words = new Set(lists.flat());
    for (const word of [...HEADER_KEYS, ...EXPLAIN_ACTIONS, ...NODE_KINDS])
      expect(words).toContain(word);
  });
});

describe.skipIf(!hasChrome)("the preview beside a file (14.6)", () => {
  it("plays each change on the step on show, and keeps the last story while one cannot play", async () => {
    const dir = mkdtempSync(join(tmpdir(), "explain-it-vscode-"));
    const browser = await launchBrowser();
    try {
      const root = fileURLToPath(new URL("../../", import.meta.url));
      execFileSync(
        join(root, "node_modules/.bin/vite"),
        ["build", "--config", "vite.player.config.ts", "--logLevel", "error", "--outDir", dir],
        { cwd: root },
      );
      const page = await browser.newPage();
      // As VS Code gives a webview its way to talk to the extension.
      await page.addInitScript(() => {
        Object.assign(window, { acquireVsCodeApi: () => ({ postMessage: () => {} }) });
      });
      writeFileSync(
        join(dir, "preview.html"),
        previewPage({
          title: "checkout.explain",
          player: PLAYER_SCRIPT,
          source: "file:",
          nonce: "n",
          app: "https://app.example",
        }),
      );
      await page.goto(`file://${join(dir, "preview.html")}`);
      const send = (message: ToPage) =>
        page.evaluate((data) => window.postMessage(data, "*"), message);
      const shown = page.locator("explain-it-player:not(.next)");
      const said = page.locator("p[role=status]");

      await send({ story });
      await shown.locator(".next").click();
      await expect.poll(() => shown.getAttribute("data-step")).toBe("2");
      await send({ story: story.replace("The web app passes the order on.", "Said anew.") });
      await expect
        .poll(() =>
          shown.evaluate((player) => player.shadowRoot?.textContent?.includes("Said anew")),
        )
        .toBe(true);
      expect(await shown.getAttribute("data-step")).toBe("2");

      await send({ mistake: "Line 3: no" });
      await expect.poll(() => said.textContent()).toBe("Line 3: no");
      // It reads, so it is no mistake, but has no step to play: the reason is said in place of the last.
      await send({ story: "title: Checkout\n\nShop: service\n" });
      await expect.poll(() => said.textContent()).toMatch(/scene|step/);
      expect(await shown.count()).toBe(1);
      await send({ story });
      await expect.poll(() => said.isHidden()).toBe(true);
      expect(await page.locator("explain-it-player").count()).toBe(1);
    } finally {
      await browser.close();
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
