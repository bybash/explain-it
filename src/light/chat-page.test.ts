import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasChrome } from "../render/chrome.testing.ts";
import { launchBrowser } from "../render/render.ts";
import { STORY_APP, STORY_TOOLS } from "../schema/story-mcp.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const STORY = `title: Paying </script><script>window.ran = true</script>
# Paying
- The shopper pays.
  Shopper -> Shop: pays
- The shop charges the card.
  Shop -> Bank: charge
- The card is charged.
`;
/** The policy an MCP Apps host gives a page that declares no other origins (SEP-1865). */
const HOST_POLICY =
  "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data:; connect-src 'none'";
const asScript = (value: unknown) => JSON.stringify(value).replaceAll("<", "\\u003c");

/** A chat written from the spec: it greets the page, sends it `notes`, and answers what it reads from `resources`. */
const chat = (
  app: string,
  notes: unknown[],
  resources: Record<string, unknown> = {},
) => `<!doctype html>
<meta charset="utf-8">
<body style="margin:0">
<iframe sandbox="allow-scripts" style="border:0;width:800px;height:600px"></iframe>
<script>
const frame = document.querySelector("iframe");
window.received = [];
const resources = ${asScript(resources)};
const send = (message) => frame.contentWindow.postMessage({ jsonrpc: "2.0", ...message }, "*");
window.addEventListener("message", ({ source, data }) => {
  if (source !== frame.contentWindow) return;
  window.received.push(data);
  if (data.method === "ui/initialize")
    send({ id: data.id, result: { protocolVersion: "2026-01-26", hostInfo: { name: "test", version: "1" }, hostCapabilities: {}, hostContext: {} } });
  if (data.method === "ui/notifications/initialized") {
    send({ id: 900, method: "ping" });
    for (const note of ${asScript(notes)}) send(note);
  }
  if (data.method === "resources/read")
    send({ id: data.id, ...(resources[data.params.uri] ? { result: resources[data.params.uri] } : { error: { message: "none" } }) });
});
frame.srcdoc = ${asScript(app)};
</script>`;

describe.skipIf(!hasChrome)("openexplain mcp, built, with a chat (Chrome)", () => {
  const dir = mkdtempSync(join(tmpdir(), "story-mcp-"));
  let browser: Browser;
  let client: Client;
  let app = "";
  let result: { content: unknown; _meta?: unknown };
  let id = "";

  beforeAll(async () => {
    // The layout of the package: the script, and the player two folders up.
    const vite = (config: string, outDir: string) =>
      execFileSync(
        join(ROOT, "node_modules/.bin/vite"),
        ["build", "--config", config, "--logLevel", "error", "--outDir", outDir],
        { cwd: ROOT },
      );
    vite("vite.light.config.ts", join(dir, "src/light"));
    vite("vite.player.config.ts", join(dir, "dist/player"));
    writeFileSync(join(dir, "package.json"), '{"type":"module"}');
    // What the launcher does, with the script where its package has it.
    writeFileSync(
      join(dir, "start.js"),
      `import { runLight } from "./src/light/run.js";
process.exitCode = await runLight(process.argv.slice(2), ${JSON.stringify({
        cacheDir: join(dir, "cache"),
        playerScript: join(dir, "dist/player/explain-player.js"),
      })});
`,
    );
    client = new Client({ name: "test", version: "1" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [join(dir, "start.js"), "mcp"],
        stderr: "ignore",
      }),
    );
    const page = await client.readResource({ uri: STORY_APP.uri });
    app = String((page.contents[0] as { text: string }).text).replace(
      "<head>",
      `<head><meta http-equiv="Content-Security-Policy" content="${HOST_POLICY}">`,
    );
    result = (await client.callTool({
      name: STORY_TOOLS.show,
      arguments: { story: STORY },
    })) as typeof result;
    id = JSON.parse((result.content as { text: string }[])[0]?.text ?? "{}").id;
    browser = await launchBrowser();
  }, 120_000);
  afterAll(async () => {
    await client?.close();
    await browser?.close();
    rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  const open = async (notes: unknown[], resources?: Record<string, unknown>) => {
    const file = join(dir, "chat.html");
    writeFileSync(file, chat(app, notes, resources));
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(pathToFileURL(file).href);
    const received = () =>
      page.evaluate(
        () => (window as unknown as { received: { id?: number; method?: string }[] }).received,
      );
    return { page, frame: page.frameLocator("iframe"), errors, received };
  };
  const input = { method: "ui/notifications/tool-input", params: { arguments: { story: STORY } } };
  const resultNote = (params: unknown) => ({ method: "ui/notifications/tool-result", params });

  it("plays the story of the tool's arguments once, under the chat's policy", async () => {
    const { page, frame, errors, received } = await open([input, resultNote(result)]);
    await frame.locator("explain-it-player[data-ready]").waitFor();
    expect(await frame.locator("explain-it-player .play").count()).toBe(1);
    expect(await frame.locator("body").evaluate(() => "ran" in window)).toBe(false);
    await expect
      .poll(async () => (await received()).map((m) => m.method))
      .toContain("ui/notifications/size-changed");
    // It answered the chat's ping, and read nothing it already had.
    const messages = await received();
    expect(messages.some((m) => m.id === 900 && m.method === undefined)).toBe(true);
    expect(messages.map((m) => m.method)).not.toContain("resources/read");
    expect(errors).toEqual([]);
    await page.close();
  }, 30_000);

  it("plays it from the result alone", async () => {
    const { page, frame } = await open([resultNote(result)]);
    await frame.locator("explain-it-player[data-ready]").waitFor();
    await page.close();
  }, 30_000);

  it("asks for it by its id where the chat drops both", async () => {
    const uri = `${STORY_APP.storyUri}${id}`;
    const { page, frame } = await open([resultNote({ content: result.content })], {
      [uri]: await client.readResource({ uri }),
    });
    await frame.locator("explain-it-player[data-ready]").waitFor();
    await page.close();
  }, 30_000);

  it("says what to do when the chat passes the story no way at all", async () => {
    const { page, frame } = await open([resultNote({ content: result.content })]);
    await frame.getByText("Save it as a .explain file").waitFor();
    await page.close();
  }, 30_000);

  it("says so when the story is cancelled, or does not read", async () => {
    const cancelled = await open([{ method: "ui/notifications/tool-cancelled", params: {} }]);
    await cancelled.frame.getByText("This was cancelled.").waitFor();
    await cancelled.page.close();
    const mistaken = await open([resultNote({ isError: true, content: result.content })]);
    await mistaken.frame.getByText("The story does not read yet.").waitFor();
    // The story, once it comes, takes the words' place.
    await mistaken.page.evaluate((story) => {
      document
        .querySelector("iframe")
        ?.contentWindow?.postMessage(
          {
            jsonrpc: "2.0",
            method: "ui/notifications/tool-input",
            params: { arguments: { story } },
          },
          "*",
        );
    }, STORY);
    await mistaken.frame.locator("explain-it-player[data-ready]").waitFor();
    expect(await mistaken.frame.locator("body > p").isVisible()).toBe(false);
    await mistaken.page.close();
  }, 30_000);

  it("ends when the agent closes its input", async () => {
    const child = spawn(process.execPath, [join(dir, "start.js"), "mcp"], {
      stdio: ["pipe", "pipe", "ignore"],
    });
    child.stdin.end();
    const [code] = await once(child, "exit");
    expect(code).toBe(0);
    expect(readFileSync(join(dir, "src/light/LICENSES.md"), "utf8")).toContain(
      "@modelcontextprotocol/sdk",
    );
  }, 30_000);
});
