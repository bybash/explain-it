import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PALETTES } from "../engine/theme/palettes.ts";
import { lookQuestions } from "../guidance/look.ts";
import type { LookPickerData } from "../schema/look-picker.ts";
import { hasChrome } from "./chrome.testing.ts";
import { inlinedPage } from "./explainer.ts";
import { buildLookPickerPage } from "./page.ts";
import { launchBrowser } from "./render.ts";

const asScript = (value: unknown): string => JSON.stringify(value).replaceAll("<", "\\u003c");

const data: LookPickerData = {
  slug: "oauth",
  title: "Signing in",
  questions: lookQuestions({}, { title: "Signing in" }).map((q) => ({
    ...q,
    choices: [...q.choices],
  })),
  palettes: Object.fromEntries(
    Object.entries(PALETTES).map(([name, p]) => [
      name,
      {
        light: {
          background: p.light.background,
          surface: p.light.surface,
          accent: p.light.accent,
          text: p.light.text,
        },
        dark: {
          background: p.dark.background,
          surface: p.dark.surface,
          accent: p.dark.accent,
          text: p.dark.text,
        },
      },
    ]),
  ),
};

/**
 * A page that plays an MCP Apps host: it answers the picker's greeting,
 * passes the tool's result with the data in its text only (as Cursor, which
 * drops `_meta`), records every message, and answers tools and `ui/message`.
 */
const hostPage = (app: string): string => `<!doctype html>
<body style="margin:0">
<iframe sandbox="allow-scripts" style="border:0;width:760px;height:400px"></iframe>
<script>
const frame = document.querySelector("iframe");
window.received = [];
const send = (message) => frame.contentWindow.postMessage({ jsonrpc: "2.0", ...message }, "*");
window.addEventListener("message", (event) => {
  if (event.source !== frame.contentWindow) return;
  const message = event.data;
  window.received.push(message);
  if (message.method === "ui/initialize")
    send({ id: message.id, result: { protocolVersion: "2026-01-26", hostInfo: { name: "test", version: "1" }, hostCapabilities: {}, hostContext: {} } });
  if (message.method === "ui/notifications/initialized")
    send({ method: "ui/notifications/tool-result", params: { content: [{ type: "text", text: ${asScript(JSON.stringify(data))} }] } });
  if (message.method === "tools/call" || message.method === "ui/message")
    send({ id: message.id, result: { content: [{ type: "text", text: "{}" }] } });
  if (message.method === "ui/notifications/size-changed") frame.style.height = message.params.height + "px";
});
frame.srcdoc = ${asScript(app)};
</script>
</body>`;

describe.skipIf(!hasChrome)("the look picker in a chat (Chrome, 4.8)", () => {
  const dir = mkdtempSync(join(tmpdir(), "explain-it-look-picker-"));
  let browser: Browser;
  let app: string;

  beforeAll(async () => {
    app = inlinedPage(await buildLookPickerPage());
    browser = await launchBrowser();
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
    rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  it("draws the questions from the tool's text, plays a sample, and saves the look with set_style", async () => {
    const file = join(dir, "host.html");
    writeFileSync(file, hostPage(app));
    const host = await browser.newPage();
    const errors: string[] = [];
    host.on("pageerror", (error) => errors.push(error.message));
    host.on("console", (m) => console.log("DIAG console", m.type(), m.text().slice(0, 300)));
    await host.goto(pathToFileURL(file).href);
    const picker = host.frameLocator("iframe");
    await picker.locator("h1").waitFor();
    expect(await picker.locator("h1").textContent()).toContain("Signing in");
    expect(await picker.locator(".swatch").count()).toBe(Object.keys(PALETTES).length);

    // A music mood plays its sample, asked of look_sample.
    await picker.locator("label.chip", { hasText: "upbeat" }).locator("button.play").click();
    await picker.locator(".swatch", { hasText: "ocean" }).click();
    await picker.locator("label.chip", { hasText: "upbeat" }).locator("input").check();
    await picker.locator("label.chip", { hasText: "vertical" }).locator("input").check();
    // An end card without its headline is named, and nothing is saved.
    await picker.locator("input[name=endCard]").check();
    await picker.getByRole("button", { name: "Save the look" }).click();
    await host.waitForTimeout(1000);
    console.log("DIAG state", JSON.stringify(await host.frames()[1]?.evaluate(() => ({
      status: [...document.querySelectorAll("[role=status],[role=alert]")].map((e) => `${e.getAttribute("role")}: ${e.textContent}`),
      endCard: (document.querySelector("input[name=endCard]") as HTMLInputElement | null)?.checked,
      saveDisabled: (document.querySelector("button[type=button]:last-of-type") as HTMLButtonElement | null)?.disabled,
      fields: [...new FormData(document.querySelector("form") as HTMLFormElement).entries()].map(([k, v]) => `${k}=${String(v).slice(0, 40)}`),
    }))), "errors:", JSON.stringify(errors), "received:", JSON.stringify(await host.evaluate(() => (window as unknown as { received: { method?: string }[] }).received.map((m) => m.method ?? "answer"))));
    expect(await picker.locator("[role=alert]").textContent()).toContain("endCardHeadline");
    await picker.locator("input[name=endCardHeadline]").fill("Try it");
    await picker.locator("input[name=saveAsDefault]").check();
    await picker.getByRole("button", { name: "Save the look" }).click();
    await picker.locator("[role=status]", { hasText: "Saved" }).waitFor();

    const received = (await host.evaluate(
      () => (window as unknown as { received: unknown[] }).received,
    )) as {
      method?: string;
      params?: { name?: string; arguments?: Record<string, unknown> };
    }[];
    const calls = received.filter((m) => m.method === "tools/call").map((m) => m.params);
    expect(calls[0]).toEqual({
      name: "look_sample",
      arguments: { slug: "oauth", kind: "music", mood: "upbeat" },
    });
    const saved = calls.find((c) => c?.name === "set_style");
    expect(saved?.arguments).toMatchObject({
      slug: "oauth",
      lookChosen: true,
      saveAsDefault: true,
      config: {
        output: { format: "vertical" },
        theme: { palette: "ocean" },
        music: { enabled: true, mood: "upbeat" },
        cards: { title: { title: "Signing in" }, end: { headline: "Try it" } },
      },
    });
    // The chat is told, a moment after the page says it saved.
    await expect
      .poll(() =>
        host.evaluate(() =>
          (window as unknown as { received: { method?: string }[] }).received.some(
            (m) => m.method === "ui/message",
          ),
        ),
      )
      .toBe(true);
    expect(errors).toEqual([]);
    await host.close();
  }, 120_000);
});
