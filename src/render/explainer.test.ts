import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser, Locator, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AUDIO_RATE } from "../audio/level.ts";
import { encodeWav } from "../audio/wav.ts";
import { projectBeats } from "../engine/beats/build.ts";
import { logoBox } from "../engine/overlays/regions.ts";
import { exportExplain } from "../explain/export.ts";
import { HOSTED_APP_URL } from "../schema/address.ts";
import { MADE_WITH } from "../schema/config.ts";
import { formatErrors, parseWith } from "../schema/errors.ts";
import {
  EXPLAINER_APP,
  EXPLAINER_DATA_ID,
  EXPLAINER_LIMITS,
  type ExplainerData,
  ExplainerDataSchema,
  VOICE_WAV_PREFIX,
} from "../schema/explainer.ts";
import { SAFE_INSETS, stageOf } from "../schema/stage.ts";
import { MAX_SAY } from "../schema/storyboard.ts";
import { explainerSteps, subtitleAt, transcriptOf } from "../share/explainer.ts";
import { MAKE_ROUTE, textFromPayload } from "../share/link.ts";
import { hasChrome } from "./chrome.testing.ts";
import { voiceArgs } from "./encode.ts";
import { appAddress, dataInPage, explainerData, explainerHtml } from "./explainer.ts";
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

describe("appAddress (12.4)", () => {
  it("takes an http or https address from EXPLAIN_IT_APP_URL, and none when it is unset", () => {
    expect(appAddress({})).toBeUndefined();
    expect(appAddress({ EXPLAIN_IT_APP_URL: "" })).toBeUndefined();
    expect(appAddress({ EXPLAIN_IT_APP_URL: "https://app.example/team/" })).toBe(
      "https://app.example/team/",
    );
  });

  it("refuses, naming the variable, what a link cannot be built on", () => {
    for (const wrong of [
      "javascript:alert(1)",
      "https://app.example/?a=1",
      "https://app.example/#/x",
    ])
      expect(() => appAddress({ EXPLAIN_IT_APP_URL: wrong })).toThrow(/EXPLAIN_IT_APP_URL/);
  });
});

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
    expect(dataInPage(html)).toEqual(JSON.parse(JSON.stringify(data)));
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

  it("accepts bounded mono PCM WAV and rejects a forged WAV payload", async () => {
    const data = await explainerData(await example(), "light");
    const samples = new Float32Array(240);
    const bytes = Buffer.from(encodeWav({ samples, sampleRate: 24000 }));
    const voice = (bytes: Buffer) => `${VOICE_WAV_PREFIX}${bytes.toString("base64")}`;
    expect(parseWith(ExplainerDataSchema, { ...data, voice: voice(bytes) }).ok).toBe(true);
    const truncated = bytes.subarray(0, -2);
    const malformed = parseWith(ExplainerDataSchema, { ...data, voice: voice(truncated) });
    expect(malformed.ok ? "" : malformed.errors[0]?.message).toMatch(/PCM WAV/);
    const stereo = Buffer.from(bytes);
    stereo.writeUInt16LE(2, 22);
    expect(parseWith(ExplainerDataSchema, { ...data, voice: voice(stereo) }).ok).toBe(false);
    expect(
      parseWith(ExplainerDataSchema, { ...data, voice: "https://example.com/voice.wav" }).ok,
    ).toBe(false);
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
    expect(dataInPage(html)).toMatchObject({
      storyboard: { scenes: [{ beats: [{ caption }] }] },
    });
  });
});

describe.skipIf(!hasChrome)("the interactive page in a browser (Chrome)", () => {
  const dir = mkdtempSync(join(tmpdir(), "explain-it-explainer-"));
  const file = join(dir, "explainer.html");
  let browser: Browser;
  let project: ProjectFiles;
  let built: ExplainerPage;
  /** Requests for anything but the file itself: the page must make none. */
  const fetched: string[] = [];
  const errors: string[] = [];

  beforeAll(async () => {
    project = await example();
    const [page, data] = await Promise.all([buildExplainerPage(), explainerData(project, "light")]);
    built = page;
    writeFileSync(file, explainerHtml(page, data));
    browser = await launchBrowser();
  }, 120_000);
  // Closing Chrome can take a while on a busy machine.
  afterAll(async () => {
    await browser?.close();
    rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  const open = async (
    hash = "",
    reducedMotion: "reduce" | "no-preference" = "reduce",
    viewport = { width: 900, height: 900 },
  ) => {
    const page = await browser.newPage({ viewport, reducedMotion });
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

  it("colours the user's name in the interactive subtitle with reduced motion", async () => {
    const page = await open("#step=2");
    expect(await text(page, ".subtitle")).toBe(subtitleOf(1));
    expect(await page.locator(".subtitle > span span").allTextContents()).toContain("user");
    await page.close();
  }, 60000);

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

  it("keeps a step's caption and callout on screen once it rests, and lets them go as it plays on (decision 126)", async () => {
    const callout = plan().overlays.find((o) => o.kind === "callout");
    if (!callout) throw new Error("the example has a callout");
    const step = steps().findIndex((s) => s.end > callout.at);
    const caption = plan().overlays.find((o) => o.id === `step:${steps()[step]?.id}`);
    const opacity = (page: Page, of: string) =>
      page.locator(of).evaluate((e) => Number(getComputedStyle(e).opacity));
    const card = `.callout[data-overlay="${callout.id}"]`;
    const shownCaption = (page: Page) =>
      page
        .locator(".step-caption")
        .evaluateAll((all) =>
          all.filter((e) => e.checkVisibility({ opacityProperty: true })).map((e) => e.textContent),
        );

    // A link to the step, and Back to it from the next one.
    const still = await open(`#step=${step + 1}`);
    expect(await opacity(still, card)).toBe(1);
    expect(await shownCaption(still)).toEqual([caption && "text" in caption ? caption.text : ""]);
    await still.getByRole("button", { name: "Next step" }).click();
    expect(await opacity(still, card)).toBe(0);
    await still.getByRole("button", { name: "Previous step" }).click();
    expect(await opacity(still, card)).toBe(1);
    await still.close();

    const page = await open(`#step=${step}`, "no-preference");
    await page.getByRole("button", { name: "Next step" }).click();
    await expect
      .poll(() => page.locator(".play").getAttribute("aria-label"), { timeout: 20_000 })
      .toBe("Play");
    expect(await opacity(page, card)).toBe(1);
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect.poll(() => opacity(page, card), { timeout: 5_000 }).toBe(0);
    await page.close();
  }, 60_000);

  it("plays an embedded WAV offline and replays the same step with reduced motion", async () => {
    const duration = Math.ceil(projectBeats(project).duration);
    const samples = Float32Array.from(
      { length: duration * AUDIO_RATE },
      (_, t) => Math.sin(t / 17) * 0.1,
    );
    const wavBytes = Buffer.from(encodeWav({ samples, sampleRate: AUDIO_RATE }));
    const data = await explainerData(project, "light");
    const voiced = join(dir, "wav.html");
    writeFileSync(
      voiced,
      explainerHtml(built, {
        ...data,
        voice: `${VOICE_WAV_PREFIX}${wavBytes.toString("base64")}`,
      }),
    );
    const context = await browser.newContext({ offline: true, reducedMotion: "no-preference" });
    try {
      const page = await context.newPage();
      const network: string[] = [];
      page.on("request", (request) => {
        if (/^https?:/.test(request.url())) network.push(request.url());
      });
      await page.goto(pathToFileURL(voiced).href);
      await page.waitForSelector("body[data-ready]");
      // Read directly from the element. A locator processes the multi-megabyte data URL
      // on every poll, which is slow on macOS CI runners.
      const audio = <K extends "currentTime" | "paused">(key: K) =>
        page.evaluate((k) => (document.querySelector("audio.voice") as HTMLAudioElement)[k], key);
      const time = () => audio("currentTime");
      const paused = () => audio("paused");
      expect(await paused()).toBe(true);
      await page.getByRole("button", { name: "Voice" }).click();
      await page.getByRole("button", { name: "Play", exact: true }).click();
      await expect.poll(time).toBeGreaterThan(0.3);
      await page.getByRole("button", { name: "Pause", exact: true }).click();
      expect(await paused()).toBe(true);
      const at = await time();
      await page.getByRole("button", { name: "Play", exact: true }).click();
      await expect.poll(time).toBeGreaterThan(at + 0.2);
      await page.getByRole("button", { name: "Voice" }).click();
      expect(await paused()).toBe(true);

      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.reload();
      await page.waitForSelector("body[data-ready]");
      await page.getByRole("button", { name: "Voice" }).click();
      const step = page.locator(".progress span").nth(1);
      await step.click();
      await expect.poll(paused).toBe(false);
      await expect.poll(paused, { timeout: 20_000 }).toBe(true);
      await step.click();
      await expect.poll(paused).toBe(false);
      expect(await text(page, ".count")).toBe(`2 / ${steps().length}`);
      expect(await page.locator(".play").getAttribute("aria-label")).toBe("Play");
      expect(network).toEqual([]);
    } finally {
      await context.close();
    }
  }, 60_000);

  it("jumps to a step from the progress row, which the stage's own styles leave alone (8.4)", async () => {
    const page = await open("", "no-preference");
    const row = page.locator(".progress");
    expect(await row.evaluate((el) => getComputedStyle(el).position)).not.toBe("absolute");
    await row.locator("span").nth(3).click();
    await expect.poll(() => text(page, ".count")).toBe(`4 / ${steps().length}`);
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

    const resumed = await open("#step=4&at=0.375");
    expect(await text(resumed, ".count")).toBe(`4 / ${steps().length}`);
    expect(Number(await resumed.locator("body").getAttribute("data-step-progress"))).toBeCloseTo(
      0.375,
      4,
    );
    expect(await resumed.getByRole("button", { name: "Play", exact: true }).isVisible()).toBe(true);
    await resumed.close();

    const linked = await open("#step=4");
    expect(await text(linked, ".count")).toBe(`4 / ${steps().length}`);
    expect(await text(linked, ".subtitle")).toBe(subtitleOf(3));
    await linked.close();
  }, 60_000);

  it("opens in a chat as an MCP App, its project from the tool's result, under the host's policy", async () => {
    const app = explainerHtml(built).replace(
      "<head>",
      `<head><meta http-equiv="Content-Security-Policy" content="${HOST_DEFAULT_CSP}">`,
    );
    const data = await explainerData(project, "light");
    const result = {
      content: [{ type: "text", text: "{}" }],
      _meta: { [EXPLAINER_APP.metaKey]: data },
    };
    const hostFile = join(dir, "host.html");
    writeFileSync(hostFile, hostPage(app, result));
    const host = await browser.newPage({
      viewport: { width: 900, height: 900 },
      reducedMotion: "reduce",
    });
    host.on("pageerror", (error) => errors.push(error.message));
    host.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await host.goto(pathToFileURL(hostFile).href);
    const frame = host.frameLocator("iframe");
    await frame.locator("body[data-ready], body[data-error]").waitFor();
    expect(await frame.locator("body").getAttribute("data-error")).toBeNull();
    expect(await frame.locator(".count").textContent()).toBe(`1 / ${steps().length}`);
    // Among a chat's messages, the bar stays low.
    const bar = await frame.locator(".controls").evaluate((e) => e.getBoundingClientRect().height);
    expect(bar).toBeLessThan(40);
    await frame.getByRole("button", { name: "Next step" }).click();
    expect(await frame.locator(".count").textContent()).toBe(`2 / ${steps().length}`);
    expect(await frame.locator(".subtitle").textContent()).toBe(subtitleOf(1));
    // The font is drawn from the page's own bytes, which the policy cannot block.
    const font = data.fonts && Object.keys(data.fonts).length > 0;
    expect(font).toBe(true);
    expect(
      await frame
        .locator("body")
        .evaluate(() => [...document.fonts].some((face) => face.status === "loaded")),
    ).toBe(true);
    // The page greeted the host, then told it its height, and the host made room for it.
    const methods = await host.evaluate(() =>
      (window as unknown as { received: { method?: string }[] }).received.map((m) => m.method),
    );
    expect(methods.slice(0, 2)).toEqual(["ui/initialize", "ui/notifications/initialized"]);
    expect(methods).toContain("ui/notifications/size-changed");
    const height = await host.locator("iframe").evaluate((e) => e.getBoundingClientRect().height);
    expect(height).toBeGreaterThan(300);
    expect(errors).toEqual([]);
    await host.close();
  }, 60_000);

  /** Opens the page in a host that drops the result's _meta and the tool's arguments, as Cursor does. */
  const openStripped = async (answers: Record<string, unknown>) => {
    const shown = { slug: "oauth-login", theme: "light", title: "Signing in with OAuth" };
    const stripped = { content: [{ type: "text", text: JSON.stringify(shown) }] };
    const hostFile = join(dir, "host-without-meta.html");
    writeFileSync(hostFile, hostPage(explainerHtml(built), stripped, { answers, input: false }));
    const host = await browser.newPage({ reducedMotion: "reduce" });
    await host.goto(pathToFileURL(hostFile).href);
    const frame = host.frameLocator("iframe");
    await frame.locator("body[data-ready], body[data-error]").waitFor();
    const asked = await host.evaluate(() =>
      (window as unknown as { received: { method?: string; params?: unknown }[] }).received
        .filter((m) => m.method === "tools/call" || m.method === "resources/read")
        .map((m) => m.params),
    );
    return { host, frame, asked };
  };

  it("fetches its project from a resource where the host keeps every way but that from it", async () => {
    const data = await explainerData(project, "light");
    const { host, frame, asked } = await openStripped({
      "tools/call:explainer_data": {
        error: { code: -32602, message: "Tool not found: explainer_data" },
      },
      "tools/call:show_explainer": { result: { content: [{ type: "text", text: "{}" }] } },
      "resources/read": { result: { contents: [{ uri: "x", text: JSON.stringify(data) }] } },
    });
    expect(await frame.locator("body").getAttribute("data-error")).toBeNull();
    expect(await frame.locator(".count").textContent()).toBe(`1 / ${steps().length}`);
    // Each way in turn, named by the slug and theme in show_explainer's own result.
    const named = { slug: "oauth-login", theme: "light" };
    expect(asked).toEqual([
      { name: "explainer_data", arguments: named },
      { name: "show_explainer", arguments: named },
      { uri: "explain-it://explainer/oauth-login?theme=light" },
    ]);
    await host.close();
  }, 60_000);

  it("says why, by each way it asked, when no way gives it its project", async () => {
    const { host, frame } = await openStripped({
      "tools/call:explainer_data": {
        error: { code: -32602, message: "Tool not found: explainer_data" },
      },
      "tools/call:show_explainer": { result: { content: [{ type: "text", text: "{}" }] } },
      "resources/read": { error: { code: -32601, message: "Method not found" } },
    });
    expect(await frame.locator("body").getAttribute("data-error")).toBe(
      "the chat could not fetch the project (explainer_data: Tool not found: explainer_data; show_explainer: {}; resources/read: Method not found)",
    );
    await host.close();
  }, 60_000);

  it("fetches its project with explainer_data where the host drops the result's _meta", async () => {
    const data = await explainerData(project, "light");
    const { host, frame, asked } = await openStripped({
      "tools/call:explainer_data": {
        result: { content: [{ type: "text", text: JSON.stringify(data) }] },
      },
    });
    expect(await frame.locator("body").getAttribute("data-error")).toBeNull();
    expect(await frame.locator(".count").textContent()).toBe(`1 / ${steps().length}`);
    // Called with the slug and theme show_explainer's own result names.
    expect(asked).toEqual([
      { name: "explainer_data", arguments: { slug: "oauth-login", theme: "light" } },
    ]);
    await host.close();
  }, 60_000);

  /** Where an element is on the page. */
  const box = async (page: Page, selector: string) => {
    const found = await page.locator(selector).boundingBox();
    if (!found) throw new Error(`${selector} is not shown`);
    return found;
  };

  it("fills a big window, in its middle, and keeps the controls on a short one", async () => {
    const big = await open("", "reduce", { width: 2560, height: 1300 });
    const player = await box(big, ".player");
    // Wider than the old cap of 1280 px, and as far from the top as from the bottom.
    expect(player.width).toBeGreaterThan(1600);
    const below = 1300 - (player.y + player.height);
    expect(Math.abs(player.y - below)).toBeLessThan(40);
    await big.close();
    // A phone held sideways: the stage shrinks so the controls stay on screen.
    const short = await open("", "reduce", { width: 956, height: 440 });
    const controls = await box(short, ".controls");
    expect(controls.y + controls.height).toBeLessThanOrEqual(440);
    await short.close();
  }, 60_000);

  it("keeps every control apart on a narrow page", async () => {
    const page = await open("", "reduce", { width: 330, height: 700 });
    const shown = await page.locator(".controls button:visible, .controls .count").all();
    const boxes = (await Promise.all(shown.map((e) => e.boundingBox()))).filter(
      (b): b is NonNullable<typeof b> => b !== null,
    );
    expect(boxes.length).toBeGreaterThanOrEqual(6);
    const bar = await box(page, ".controls");
    for (const [i, a] of boxes.entries()) {
      expect(a.x + a.width, `control ${i} inside the bar`).toBeLessThanOrEqual(
        bar.x + bar.width + 0.5,
      );
      for (const b of boxes.slice(i + 1))
        expect(
          a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5,
          `control ${i} overlaps`,
        ).toBe(true);
    }
    await page.close();
  }, 60_000);

  it("keeps its buttons low, alike and in the text's colour, and larger for a finger (20.12)", async () => {
    const look = (page: Page) =>
      page.evaluate(() => {
        const text = getComputedStyle(document.body).color;
        const height = (selector: string) =>
          document.querySelector(selector)?.getBoundingClientRect().height ?? 0;
        const buttons = [...document.querySelectorAll<HTMLElement>(".controls button.icon")].filter(
          (b) => b.checkVisibility(),
        );
        return {
          around: height(".shell") - height(".viewport"),
          sizes: [...new Set(buttons.map((b) => b.getBoundingClientRect().height))],
          plain: buttons.every((b) => {
            const { color, backgroundColor, boxShadow } = getComputedStyle(b);
            return color === text && backgroundColor === "rgba(0, 0, 0, 0)" && boxShadow === "none";
          }),
          named: buttons.every((b) => b.getAttribute("aria-label")),
        };
      });
    const page = await open();
    expect(await look(page)).toEqual({ around: 41, sizes: [32], plain: true, named: true });
    await page.close();
    const phone = await browser.newPage({
      viewport: { width: 390, height: 800 },
      reducedMotion: "reduce",
      hasTouch: true,
      isMobile: true,
    });
    await phone.goto(pathToFileURL(file).href);
    await phone.waitForSelector("body[data-ready]");
    expect(await look(phone)).toEqual({ around: 45, sizes: [36], plain: true, named: true });
    // A finger near a button's top edge presses it, not the progress line's taller area above it.
    const next = await box(phone, ".controls .next");
    await phone.touchscreen.tap(next.x + next.width / 2, next.y + 4);
    await expect.poll(() => text(phone, ".count")).toBe(`2 / ${steps().length}`);
    await phone.close();
  }, 60_000);

  it("goes full screen and back, by its button and the F key", async () => {
    const page = await open();
    const button = page.getByRole("button", { name: "Full screen" });
    const full = () => page.evaluate(() => document.fullscreenElement !== null);
    await button.click();
    await expect.poll(full).toBe(true);
    await expect.poll(() => button.getAttribute("aria-pressed")).toBe("true");
    await page.keyboard.press("f");
    await expect.poll(full).toBe(false);
    await expect.poll(() => button.getAttribute("aria-pressed")).toBe("false");
    await page.close();
  }, 60_000);

  it("presents full screen from the keyboard, steps with a clicker's keys, and the notes window follows (12.3)", async () => {
    const page = await open();
    const lines = transcriptOf(steps(), project.storyboard, project.config.cards);
    const full = () => page.evaluate(() => document.fullscreenElement !== null);
    const classes = () => page.locator("body").getAttribute("class");
    const count = () => text(page, ".count");
    const windows = () => page.context().pages().length;
    // Outside presenting, a clicker's keys are the page's: they scroll.
    await page.keyboard.press("PageDown");
    expect(await count()).toBe(`1 / ${steps().length}`);

    // The notes first, as a presenter sets up: opening a window leaves full screen in some
    // browsers (Chrome on Linux), which ends presenting as Esc does.
    const [notes] = await Promise.all([
      page.context().waitForEvent("page"),
      page.keyboard.press("n"),
    ]);
    await expect.poll(() => notes.locator("h1").textContent()).toBe(lines[0]?.caption);
    await page.bringToFront();
    await page.keyboard.press("p");
    await expect.poll(full).toBe(true);
    await expect.poll(classes).toContain("presenting");
    await expect.poll(() => page.locator(".controls").isVisible()).toBe(false);
    await expect.poll(() => page.locator(".made-with").isVisible()).toBe(false);
    // With the link gone, the closing card has its own mark again.
    expect(
      await page.locator(".card-layer-mark").evaluate((l) => getComputedStyle(l).display),
    ).toBe("flex");
    await page.keyboard.press("PageDown");
    await page.keyboard.press("PageDown");
    await expect.poll(count).toBe(`3 / ${steps().length}`);
    await expect.poll(() => notes.locator("h1").textContent()).toBe(lines[2]?.caption);
    expect(await notes.locator(".coming").textContent()).toBe(`Next: ${lines[3]?.caption}`);
    await notes.keyboard.press("PageDown");
    await expect.poll(count).toBe(`4 / ${steps().length}`);
    await expect.poll(() => notes.locator("h1").textContent()).toBe(lines[3]?.caption);
    await notes.getByRole("button", { name: "Back" }).click();
    await expect.poll(count).toBe(`3 / ${steps().length}`);
    await page.keyboard.press("PageUp");
    await expect.poll(() => notes.locator("h1").textContent()).toBe(lines[1]?.caption);

    // P ends presenting and the full screen it began; then leaving full screen ends it too.
    await page.bringToFront();
    await page.keyboard.press("p");
    await expect.poll(classes).not.toContain("presenting");
    await expect.poll(full).toBe(false);
    await page.keyboard.press("p");
    await expect.poll(classes).toContain("presenting");
    await page.evaluate(() => document.exitFullscreen());
    await expect.poll(classes).not.toContain("presenting");
    await expect.poll(() => page.locator(".controls").isVisible()).toBe(true);
    await expect.poll(() => page.locator(".made-with").isVisible()).toBe(true);

    // Closed by the presenter, the notes open again with N, once the page sees them gone.
    await notes.close();
    await expect
      .poll(async () => {
        if (windows() < 2) await page.keyboard.press("n");
        return windows();
      })
      .toBe(2);
    const again = page
      .context()
      .pages()
      .find((p) => p !== page);
    await expect.poll(() => again?.locator("h1").textContent()).toBe(lines[1]?.caption);
    await again?.close();
    await page.close();
  }, 60_000);

  it("fills the notes window where the app serves the page sandboxed, in a tab and in a frame", async () => {
    const lines = transcriptOf(steps(), project.storyboard, project.config.cards);
    const sandbox = "allow-scripts allow-popups allow-popups-to-escape-sandbox";
    const html = readFileSync(join(dir, "explainer.html"));
    const server = createServer((request, response) => {
      response.setHeader("content-type", "text/html; charset=utf-8");
      if (request.url === "/framed")
        return response.end(`<iframe src="/page" sandbox="${sandbox}" width="1200" height="800">`);
      response.setHeader("content-security-policy", `sandbox ${sandbox}`);
      response.end(html);
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address() as AddressInfo;
    for (const path of ["page", "framed"]) {
      const page = await browser.newPage();
      await page.goto(`http://127.0.0.1:${port}/${path}`);
      const at = path === "framed" ? page.frameLocator("iframe") : page;
      await at.locator("body[data-ready]").waitFor();
      const [notes] = await Promise.all([
        page.waitForEvent("popup"),
        at.locator(".speaker-notes").click(),
      ]);
      const heading = () => notes.locator("h1").textContent();
      // The notes change as the video reaches the step, 0.8 s after Next: a second is too short on a slow runner.
      const soon = { message: path, timeout: 10_000 };
      await expect.poll(heading, soon).toBe(lines[0]?.caption);
      expect(await notes.title()).toMatch(/^Notes: /);
      await notes.getByRole("button", { name: "Next" }).click();
      await expect.poll(heading, soon).toBe(lines[1]?.caption);
      await notes.keyboard.press("PageUp");
      await expect.poll(heading, soon).toBe(lines[0]?.caption);
      await at.locator(".controls .next").click();
      await expect.poll(heading, soon).toBe(lines[1]?.caption);
      await notes.close();
      await page.close();
    }
    await new Promise((done) => server.close(done));
  }, 60_000);

  it("says what each control does over it, inside the page", async () => {
    for (const width of [1280, 800, 330]) {
      const page = await open("", "reduce", { width, height: 700 });
      const tip = (control: Locator) =>
        control.evaluate((el) => getComputedStyle(el, "::after").content.replaceAll('"', ""));
      const controls = await page.locator(".controls button.icon:visible").all();
      expect(controls.length).toBeGreaterThanOrEqual(5);
      for (const control of controls) {
        await control.hover({ force: true });
        expect((await tip(control)).trim()).not.toMatch(/^(none|normal|)$/);
        // No tip makes the page scroll sideways.
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
          `${await control.getAttribute("class")} at ${width}`,
        ).toBeLessThanOrEqual(0);
      }
      // The words, with the key where there is one.
      if (width === 1280)
        for (const [name, words] of [
          ["prev", "Previous step (←)"],
          ["play", "Play (Space)"],
          ["speaker-notes", "Speaker notes (N)"],
          ["full", "Full screen (F)"],
        ] as const) {
          const control = page.locator(`.controls .${name}`);
          await control.hover({ force: true });
          expect((await tip(control)).replaceAll(/\s+/g, " ")).toBe(words);
          expect(await control.evaluate((el) => getComputedStyle(el).opacity), name).toBe("1");
        }
      // By keyboard too.
      await page.mouse.move(0, 0);
      await page.keyboard.press("Tab");
      await page.locator(".controls .open-transcript").focus();
      expect(await tip(page.locator(".controls .open-transcript"))).toContain("Transcript");
      // A pressed control says what the next press does.
      const mode = page.locator(".controls .mode");
      await mode.hover();
      expect(await tip(mode)).toContain("Dark theme");
      await mode.click();
      expect(await tip(mode)).toContain("Light theme");
      await page.close();
    }
  }, 60_000);

  it("links to the online editor with the project as an explain block, to make your own from it (12.4)", async () => {
    const page = await open();
    const button = page.locator(".make-own");
    await expect.poll(() => button.isVisible()).toBe(true);
    const link = (await button.getAttribute("data-link")) ?? "";
    const start = `${HOSTED_APP_URL}/${MAKE_ROUTE}`;
    expect(link.startsWith(start)).toBe(true);
    expect(await textFromPayload(link.slice(start.length))).toEqual({
      ok: true,
      value: exportExplain(project).text,
    });
    await page.close();
  }, 60_000);

  it("offers it in an embed on another page, to the app the page names (12.4)", async () => {
    const named = join(dir, "named.html");
    writeFileSync(
      named,
      explainerHtml(
        built,
        await explainerData(project, "light", undefined, "https://app.example/team/"),
      ),
    );
    const host = join(dir, "embed.html");
    writeFileSync(
      host,
      `<!doctype html><iframe src="named.html" width="900" height="700"></iframe>`,
    );
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
    await page.goto(pathToFileURL(host).href);
    const button = page.frameLocator("iframe").locator(".make-own");
    await expect.poll(() => button.isVisible(), { timeout: 20_000 }).toBe(true);
    expect(await button.getAttribute("data-link")).toMatch(
      new RegExp(
        `^https://app\\.example/team/${MAKE_ROUTE.replace(/[?#]/g, "\\$&")}[A-Za-z0-9_-]+$`,
      ),
    );
    await page.close();
  }, 60_000);

  it("lays a vertical video out once: the stage's column with no caption bands, the page's row and subtitle (decision 071)", async () => {
    const vertical = {
      ...project,
      config: {
        ...project.config,
        output: { ...project.config.output, format: "vertical" as const },
      },
    };
    const tallFile = join(dir, "vertical.html");
    writeFileSync(tallFile, explainerHtml(built, await explainerData(vertical, "light")));
    const page = await browser.newPage({
      viewport: { width: 900, height: 900 },
      reducedMotion: "reduce",
    });
    await page.goto(pathToFileURL(tallFile).href);
    await page.waitForSelector("body[data-ready]");
    /** Whether any element `selector` finds is drawn on the page. */
    const shown = (selector: string) =>
      page.evaluate(
        (s) =>
          [...document.querySelectorAll(s)].some((e) => {
            const style = getComputedStyle(e);
            return (
              style.display !== "none" &&
              style.visibility !== "hidden" &&
              e.getBoundingClientRect().height > 1
            );
          }),
        selector,
      );
    // The page's own row steps through the video; the stage's bar, which only shows, is left out.
    expect(await shown(".frame .stage-progress")).toBe(false);
    expect(await shown(".shell > .progress")).toBe(true);
    await page.locator(".shell > .progress span").nth(2).click();
    await expect.poll(() => text(page, ".count")).toBe(`3 / ${steps().length}`);
    // The page shows the step's narration as its subtitle; the stage's column leaves no band for it.
    expect(await page.locator(".frame .narration-caption, .frame .step-caption").count()).toBe(0);
    const tallPlan = projectBeats(vertical);
    const tallSteps = explainerSteps(tallPlan);
    expect(await text(page, ".subtitle")).toBe(
      subtitleAt(tallPlan.cues, tallSteps, tallSteps[2]?.end ?? 0),
    );
    expect(await shown(".subtitle")).toBe(true);
    expect(await shown(".where .scene")).toBe(false);
    // The stage is drawn taller than wide, inside the window.
    const box = await page.locator(".viewport").boundingBox();
    expect(box && box.height > box.width && box.height <= 900).toBe(true);
    await page.close();
  }, 60_000);

  it("fits maximum-length narration inside the vertical stage caption box", async () => {
    const said = "W".repeat(MAX_SAY);
    const vertical = {
      ...project,
      config: {
        ...project.config,
        output: { ...project.config.output, format: "vertical" as const },
      },
      storyboard: {
        ...project.storyboard,
        scenes: project.storyboard.scenes.map((scene, s) => ({
          ...scene,
          beats: scene.beats.map((beat, b) => (s === 0 && b === 0 ? { ...beat, say: said } : beat)),
        })),
      },
    };
    const longFile = join(dir, "vertical-long-subtitle.html");
    writeFileSync(longFile, explainerHtml(built, await explainerData(vertical, "light")));
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const firstBeat = explainerSteps(projectBeats(vertical)).findIndex(
      (step) => step.kind === "beat",
    );
    await page.goto(`${pathToFileURL(longFile).href}#step=${firstBeat + 1}`);
    await page.waitForSelector("body[data-ready]");
    const caption = page.locator(".viewport .subtitle > span");
    await expect.poll(async () => (await caption.textContent())?.replace(/\s/g, "")).toBe(said);
    expect(
      await caption.evaluate((span) => {
        const rect = span.getBoundingClientRect();
        const band = span.parentElement?.getBoundingClientRect();
        return Boolean(
          band &&
            rect.left >= band.left - 1 &&
            rect.right <= band.right + 1 &&
            rect.top >= band.top - 1 &&
            rect.bottom <= band.bottom + 1,
        );
      }),
    ).toBe(true);
    await page.close();
  }, 60_000);

  it("fills the playing step's segment as it plays, and full at rest (12.9)", async () => {
    const page = await open("", "no-preference");
    const fill = () =>
      page
        .locator(".progress span.here")
        .evaluate((e) => parseFloat(e.style.getPropertyValue("--fill")));
    expect(await fill()).toBe(100);
    const playing = () => page.evaluate(() => document.body.dataset.playing !== undefined);
    expect(await playing()).toBe(false);
    await page.locator(".play").click();
    await expect.poll(fill).toBeLessThan(100);
    await expect.poll(fill).toBeGreaterThan(0);
    expect(await playing()).toBe(true);
    await page.locator(".play").click();
    await expect.poll(playing).toBe(false);
    await expect.poll(fill).toBe(100);
    await page.close();
  }, 60_000);

  it("shows a step's narration on the stage, and none on a card (12.8)", async () => {
    const beat = steps().findIndex((_, i) => i > 0 && subtitleOf(i) !== "");
    const onBeat = await open(`#step=${beat + 1}`);
    await expect
      .poll(() => onBeat.locator(".subtitle > span").textContent())
      .toBe(subtitleOf(beat));
    const [box, stage] = await Promise.all([
      onBeat.locator(".subtitle > span").boundingBox(),
      onBeat.locator(".viewport").boundingBox(),
    ]);
    if (!box || !stage) throw new Error("no box");
    expect(box.y).toBeGreaterThan(stage.y);
    expect(box.y + box.height).toBeLessThanOrEqual(stage.y + stage.height);
    // Back on the title card, a card says nothing there.
    await onBeat.evaluate(() => {
      location.hash = "#step=1";
    });
    await expect.poll(() => onBeat.locator(".subtitle > span").isVisible()).toBe(false);
    await onBeat.close();
  }, 60_000);

  it("links to explAIn-it in the stage's corner and on the closing card, unless the project turns the mark off (12.2)", async () => {
    const page = await open();
    const link = page.locator(".made-with");
    expect(await link.isVisible()).toBe(true);
    expect(await page.getByRole("link", { name: "Made with explain it" }).count()).toBe(1);
    expect(await link.getAttribute("href")).toBe(MADE_WITH.url);
    expect(await page.locator(".card-mark").count()).toBe(1);
    expect(await page.locator(".card-mark .brand-logo").count()).toBe(1);
    expect((await page.locator(".card-mark").textContent())?.trim()).toBe(MADE_WITH.words);
    // Over the closing card, not covering it.
    expect(
      await page.locator(".card-layer-mark").evaluate((l) => getComputedStyle(l).backgroundColor),
    ).toBe("rgba(0, 0, 0, 0)");
    await page.close();

    const plain = join(dir, "no-mark.html");
    writeFileSync(
      plain,
      explainerHtml(
        built,
        await explainerData({ ...project, config: { ...project.config, mark: false } }, "light"),
      ),
    );
    const off = await browser.newPage();
    await off.goto(pathToFileURL(plain).href);
    await off.waitForSelector("body[data-ready]");
    expect(await off.locator(".made-with").count()).toBe(0);
    expect(await off.locator(".card-mark").count()).toBe(0);
    await off.close();
  }, 60_000);

  it("keeps the made-with mark in the stage's margin, and gives the corner up to a project's own logo", async () => {
    const boxes = async (page: Page) => {
      const [mark, stage] = await Promise.all([
        page.locator(".made-with").boundingBox(),
        page.locator(".viewport").boundingBox(),
      ]);
      if (!mark || !stage) throw new Error("no box");
      return { mark, stage, margin: stage.height * SAFE_INSETS.landscape.top };
    };
    const words = (page: Page) => page.locator(".made-with .words").isVisible();
    const large = { width: 1280, height: 900 };
    const phone = { width: 390, height: 700 };

    // No logo of its own: the top margin, where no scene draws; on a phone the logo alone, still said in full.
    const { logo: _, ...config } = project.config;
    const file = join(dir, "no-logo.html");
    const { logo: _images, ...bare } = project;
    writeFileSync(file, explainerHtml(built, await explainerData({ ...bare, config }, "light")));
    const plain = await browser.newPage({ viewport: large });
    await plain.goto(pathToFileURL(file).href);
    await plain.waitForSelector("body[data-ready] .made-with");
    const top = await boxes(plain);
    // The logo is as far from the stage's top as from its side, at any size (20.12).
    const insets = async () => {
      const [logo, stage] = await Promise.all([
        box(plain, ".made-with .brand-logo"),
        box(plain, ".viewport"),
      ]);
      return { top: logo.y - stage.y, right: stage.x + stage.width - logo.x - logo.width };
    };
    for (const width of [1280, 900, 690, 390]) {
      await plain.setViewportSize({ width, height: 900 });
      await expect
        .poll(async () => (await box(plain, ".viewport")).width)
        .toBeGreaterThan(width - 40);
      const { top: above, right: beside } = await insets();
      expect(Math.abs(above - beside), `at ${width}`).toBeLessThan(0.6);
      expect(above).toBeGreaterThanOrEqual(9.5);
    }
    expect(top.mark.y).toBeGreaterThanOrEqual(top.stage.y);
    expect(top.mark.y + top.mark.height).toBeLessThanOrEqual(top.stage.y + top.margin);
    await plain.setViewportSize(phone);
    await expect.poll(() => words(plain)).toBe(false);
    expect(await plain.getByRole("link", { name: "Made with explain it" }).count()).toBe(1);
    await plain.close();

    // The example's logo is top-right: the bottom margin, and beside the logo on a phone, where the subtitle is close.
    expect(project.config.logo?.corner).toBe("top-right");
    const page = await open();
    await page.setViewportSize(large);
    await expect.poll(() => words(page)).toBe(true);
    // One mark at a time: the closing card's own is for the video.
    expect(
      await page.locator(".card-layer-mark").evaluate((l) => getComputedStyle(l).display),
    ).toBe("none");
    const bottom = await boxes(page);
    const end = bottom.stage.y + bottom.stage.height;
    expect(bottom.mark.y).toBeGreaterThanOrEqual(end - bottom.margin);
    expect(bottom.mark.y + bottom.mark.height).toBeLessThanOrEqual(end);
    await page.setViewportSize(phone);
    await expect.poll(() => words(page)).toBe(false);
    const small = await boxes(page);
    const own = logoBox("landscape", "top-right");
    const scale = small.stage.width / stageOf("landscape").width;
    expect(small.mark.x + small.mark.width).toBeLessThanOrEqual(small.stage.x + own.x * scale);
    expect(small.mark.y).toBeLessThan(small.stage.y + small.stage.height / 2);
    await page.close();

    // A vertical stage has room at the bottom, words and all, where a landscape one of its width has none.
    const tall = join(dir, "vertical-logo.html");
    const output = { ...project.config.output, format: "vertical" as const };
    writeFileSync(
      tall,
      explainerHtml(
        built,
        await explainerData({ ...project, config: { ...project.config, output } }, "light"),
      ),
    );
    const vertical = await browser.newPage({ viewport: { width: 740, height: 1500 } });
    await vertical.goto(pathToFileURL(tall).href);
    await vertical.waitForSelector("body[data-ready] .made-with");
    const upright = await boxes(vertical);
    expect(upright.stage.width).toBeGreaterThan(600);
    expect(upright.stage.width).toBeLessThan(800);
    expect(await words(vertical)).toBe(true);
    expect(upright.mark.y).toBeGreaterThan(upright.stage.y + upright.stage.height * 0.9);
    await vertical.close();
  }, 60_000);

  it("clears the subtitle while the closing card fades in", async () => {
    const page = await open(`#step=${steps().length - 1}`);
    const span = page.locator(".subtitle > span");
    expect(await span.textContent()).not.toBe("");
    expect(await span.evaluate((s) => getComputedStyle(s).opacity)).toBe("1");
    // What each drawn frame shows over the card, until the card is a step of its own.
    const seen = page.evaluate(
      () =>
        new Promise<number>((done) => {
          const line = document.querySelector<HTMLElement>(".subtitle > span");
          const card = document.querySelector(".card-layer-end");
          if (!line || !card) throw new Error("no subtitle or card");
          let most = 0;
          const look = () => {
            const shown = Number(getComputedStyle(card).opacity);
            const text = line.textContent ? Number(getComputedStyle(line).opacity) : 0;
            if (shown > 0.2) most = Math.max(most, text);
            if (shown < 1) requestAnimationFrame(look);
            else done(most);
          };
          look();
        }),
    );
    await page.locator(".next").click();
    expect(await seen).toBe(0);
    await page.close();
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

/** The policy an MCP Apps host gives a page that declares no other origins (SEP-1865). */
const HOST_DEFAULT_CSP =
  "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data:; connect-src 'none'";

/** Text that can sit in a script element as a JavaScript value. */
const asScript = (value: unknown): string => JSON.stringify(value).replaceAll("<", "\\u003c");

/**
 * A page that plays an MCP Apps host (decision 062), written from the spec
 * (SEP-1865) rather than the page's own constants: it draws `app` in a
 * sandboxed frame under the host's default policy, answers its greeting,
 * sends it the tool's result, answers the page's requests from `answers`
 * (by method, or `tools/call:<name>`), and keeps every message it gets.
 */
const hostPage = (
  app: string,
  result: unknown,
  { answers = {}, input = true }: { answers?: Record<string, unknown>; input?: boolean } = {},
): string => `<!doctype html>
<meta charset="utf-8">
<body style="margin:0">
<iframe sandbox="allow-scripts" style="border:0;width:800px;height:150px"></iframe>
<script>
const frame = document.querySelector("iframe");
window.received = [];
const send = (message) => frame.contentWindow.postMessage({ jsonrpc: "2.0", ...message }, "*");
window.addEventListener("message", (event) => {
  if (event.source !== frame.contentWindow) return;
  const message = event.data;
  window.received.push(message);
  if (message.method === "ui/initialize")
    send({ id: message.id, result: { protocolVersion: "2026-01-26", hostInfo: { name: "test", version: "1" }, hostCapabilities: {}, hostContext: { theme: "light", displayMode: "inline" } } });
  if (message.method === "ui/notifications/initialized") {
    ${input ? `send({ method: "ui/notifications/tool-input", params: { arguments: { slug: "oauth-login" } } });` : ""}
    send({ method: "ui/notifications/tool-result", params: ${asScript(result)} });
  }
  const answers = ${asScript(answers)};
  const key = message.method === "tools/call" ? "tools/call:" + message.params.name : message.method;
  if (message.id !== undefined && key in answers) send({ id: message.id, ...answers[key] });
  if (message.method === "ui/notifications/size-changed") frame.style.height = message.params.height + "px";
});
frame.srcdoc = ${asScript(app)};
</script>
</body>`;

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

describe.skipIf(!hasChrome)(
  "a part's details in the interactive page (Chrome, decisions 088, 095)",
  () => {
    const dir = mkdtempSync(join(tmpdir(), "explain-it-parts-"));
    const file = join(dir, "explainer.html");
    const asking = join(dir, "asking.html");
    const bare = join(dir, "bare.html");
    const titled = join(dir, "titled.html");
    const vertical = join(dir, "vertical.html");
    const branded = join(dir, "branded.html");
    const LINK = "https://openid.net/developers/how-connect-works/";
    let browser: Browser;
    const errors: string[] = [];
    const NOTE = "Any OpenID Connect provider: it holds the password.";
    const IN_CONSENT = "It asks for the password here.";

    beforeAll(async () => {
      const project = await example();
      const notes = {
        version: 1 as const,
        nodes: { idp: NOTE },
        links: { nodes: { idp: LINK } },
        beats: { consent: { nodes: { idp: IN_CONSENT } } },
      };
      const [page, data] = await Promise.all([
        buildExplainerPage(),
        explainerData({ ...project, notes }, "light"),
      ]);
      writeFileSync(file, explainerHtml(page, data));
      writeFileSync(asking, explainerHtml(page, { ...data, ask: { label: "Ask about it" } }));
      const { notes: _, ...unsaid } = data;
      writeFileSync(bare, explainerHtml(page, unsaid));
      const looking = (config: object) => explainerHtml(page, { ...data, config });
      const { captions, output } = project.config;
      writeFileSync(
        titled,
        looking({ ...project.config, captions: { ...captions, place: "bottom" } }),
      );
      writeFileSync(
        vertical,
        looking({ ...project.config, output: { ...output, format: "vertical" } }),
      );
      const image = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="64"><rect width="200" height="64"/></svg>').toString("base64")}`;
      const logo = {
        light: "logo.svg",
        dark: "logo.svg",
        corner: "top-right",
        show: "all",
      };
      writeFileSync(
        branded,
        explainerHtml(page, {
          ...data,
          config: { ...project.config, logo },
          logo: { light: image, dark: image },
        }),
      );
      browser = await launchBrowser();
    }, 120_000);
    afterAll(async () => {
      await browser?.close();
      rmSync(dir, { recursive: true, force: true });
    }, 60_000);

    const open = async (hash: string, at = file) => {
      const page = await browser.newPage({
        viewport: { width: 1300, height: 900 },
        reducedMotion: "reduce",
      });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${pathToFileURL(at).href}${hash}`);
      await page.waitForSelector("body[data-ready]");
      return page;
    };

    it("opens a node's details on a click: its name, kind, description, link and its note in this step", async () => {
      const page = await open("#step=4");
      await page.locator('.scene-layer[data-scene="sign_in"] .node[data-id="idp"]').click();
      const details = page.locator(".part-details");
      await expect.poll(() => details.isVisible()).toBe(true);
      expect(await details.locator("h2").textContent()).toBe("Identity provider");
      expect(await details.locator(".part-what").textContent()).toBe("Outside service");
      expect(await details.locator(".part-note").textContent()).toBe(NOTE);
      expect(await details.locator(".part-now").textContent()).toBe(IN_CONSENT);
      expect(await details.locator(".part-link").getAttribute("href")).toBe(LINK);
      expect(await details.locator(".part-link").getAttribute("target")).toBe("_blank");
      // With no host to ask, there is no button to ask with.
      expect(await details.locator(".ask-part").isVisible()).toBe(false);
      expect(await page.locator(".controls .ask").isVisible()).toBe(false);
      // Another step: the note for this one goes, the description stays.
      await page.locator(".controls .next").click();
      await expect.poll(() => details.locator(".part-now").isVisible()).toBe(false);
      expect(await details.locator(".part-note").textContent()).toBe(NOTE);
      expect(errors).toEqual([]);
      await page.close();
    }, 60_000);

    it("shows the name and kind of a part with nothing written of it, and what it gets and sends", async () => {
      const page = await open("#step=3");
      await page.locator('.scene-layer[data-scene="sign_in"] .node[data-id="browser"]').click();
      const details = page.locator(".part-details");
      await expect.poll(() => details.isVisible()).toBe(true);
      expect(await details.locator("h2").textContent()).toBe("Browser");
      const rows = details.locator(".part-flows > div");
      expect(await rows.locator("dt").allTextContents()).toEqual(["Gets", "Sends"]);
      expect(await rows.locator("dd b").allTextContents()).toEqual([
        "Sign in",
        "authorization code",
        "GET /login",
        "authorize",
        "callback with code",
      ]);
      expect(await rows.locator("dd span").first().textContent()).toBe("from User");
      for (const empty of [".part-note", ".part-now", ".part-more"])
        expect(await details.locator(empty).isVisible(), empty).toBe(false);
      expect(errors).toEqual([]);
      await page.close();
    }, 60_000);

    it("says boxes can be clicked once the page rests on a step, clear of the drawing, until one is opened (decision 118)", async () => {
      // The title card has no boxes to click.
      const page = await open("");
      const tip = page.locator(".part-tip");
      expect(await tip.isVisible()).toBe(false);
      await page.locator(".controls .next").click();
      await expect.poll(() => tip.isVisible()).toBe(true);
      expect((await tip.textContent())?.trim()).toBe("Click a box for details");
      const steps = Number((await page.locator(".count").textContent())?.split("/")[1]);
      for (let step = 2; step < steps; step++) {
        const { corner, over } = await tip.evaluate((el) => {
          const at = el.getBoundingClientRect();
          const stage = document.querySelector(".viewport")?.getBoundingClientRect();
          const drawn = [
            ...document.querySelectorAll(
              ".scene-layer .node, .scene-layer .edge-line, .overlays *",
            ),
          ].filter(
            (d) =>
              d.tagName !== "svg" &&
              d.checkVisibility({ opacityProperty: true }) &&
              d.children.length === 0,
          );
          return {
            corner:
              stage !== undefined &&
              at.top >= stage.top &&
              at.right <= stage.right &&
              at.left > stage.left + stage.width / 2 &&
              at.bottom < stage.top + stage.height / 5,
            over: drawn
              .filter((d) => {
                const b = d.getBoundingClientRect();
                return (
                  b.width > 0 &&
                  b.left < at.right &&
                  b.right > at.left &&
                  b.top < at.bottom &&
                  b.bottom > at.top
                );
              })
              .map((d) => `${d.tagName}.${d.getAttribute("class")}`),
          };
        });
        expect(corner, `step ${step}`).toBe(true);
        expect(over, `step ${step}`).toEqual([]);
        if (step < steps - 1) await page.locator(".controls .next").click();
      }
      // A click on the tip lands on the stage under it.
      expect(
        await tip.evaluate((el) => {
          const { left, top, width, height } = el.getBoundingClientRect();
          const under = document.elementFromPoint(left + width / 2, top + height / 2);
          return under !== null && !el.contains(under);
        }),
      ).toBe(true);
      // The closing card has no boxes either; back on a step, the tip is there again.
      await page.locator(".controls .next").click();
      await expect.poll(() => tip.isVisible()).toBe(false);
      await page.locator(".controls .prev").click();
      await expect.poll(() => tip.isVisible()).toBe(true);
      await page.evaluate(() => {
        location.hash = "#step=4";
      });
      await page.locator('.scene-layer[data-scene="sign_in"] .node[data-id="idp"]').click();
      await expect.poll(() => tip.isVisible()).toBe(false);
      await page.locator(".close-part").click();
      await page.locator(".controls .prev").click();
      expect(await tip.isVisible()).toBe(false);
      expect(errors).toEqual([]);
      await page.close();
    }, 60_000);

    it("waits with the tip while a step plays, until the page rests", async () => {
      const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
      await page.goto(pathToFileURL(file).href);
      await page.waitForSelector("body[data-ready]");
      await page.locator(".controls .next").click();
      // The Intel Mac runner can take more than a second, poll's own limit, to answer a click.
      await expect
        .poll(() => page.locator(".count").textContent(), { timeout: 10_000 })
        .toMatch(/^2 \//);
      expect(await page.locator("body[data-playing]").count()).toBe(1);
      expect(await page.locator(".part-tip").isVisible()).toBe(false);
      await page.locator(".controls .play").click();
      await expect
        .poll(() => page.locator(".part-tip").isVisible(), { timeout: 10_000 })
        .toBe(true);
      await page.close();
    }, 60_000);

    it("puts the tip under a small stage, says Tap on a touch screen, and leaves it out while presenting", async () => {
      const page = await browser.newPage({
        viewport: { width: 390, height: 800 },
        reducedMotion: "reduce",
        hasTouch: true,
        isMobile: true,
      });
      await page.goto(`${pathToFileURL(file).href}#step=3`);
      await page.waitForSelector("body[data-ready]");
      const tip = page.locator(".part-tip");
      await expect.poll(() => tip.isVisible()).toBe(true);
      expect((await tip.textContent())?.trim()).toBe("Tap a box for details");
      const [at, stage, bar] = await Promise.all(
        [".part-tip", ".viewport", ".progress"].map((s) => page.locator(s).boundingBox()),
      );
      if (!at || !stage || !bar) throw new Error("no box");
      expect(at.y).toBeGreaterThanOrEqual(stage.y + stage.height);
      expect(at.y + at.height).toBeLessThanOrEqual(bar.y);
      await page.close();

      const wide = await open("#step=3");
      await expect.poll(() => wide.locator(".part-tip").isVisible()).toBe(true);
      await wide.keyboard.press("p");
      await expect.poll(() => wide.locator(".controls").isVisible()).toBe(false);
      expect(await wide.locator(".part-tip").isVisible()).toBe(false);
      await wide.close();
    }, 60_000);

    it.each([
      ["whose title is at the bottom, with boxes drawn to the top", titled],
      ["that is vertical, with its words across the top", vertical],
    ])(
      "puts the tip under a stage %s, and nothing leaves the window",
      async (_, at) => {
        const page = await open("#step=3", at);
        const tip = page.locator(".part-tip");
        await expect.poll(() => tip.isVisible()).toBe(true);
        const [box, stage] = await Promise.all([
          tip.boundingBox(),
          page.locator(".viewport").boundingBox(),
        ]);
        if (!box || !stage) throw new Error("no box");
        expect(box.y).toBeGreaterThanOrEqual(stage.y + stage.height);
        expect(
          await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight),
        ).toBeLessThanOrEqual(0);
        // Presenting hides it, and gives the stage its row back.
        const stageHeight = async () => (await page.locator(".viewport").boundingBox())?.height;
        await page.keyboard.press("p");
        await expect.poll(() => page.locator(".controls").isVisible()).toBe(false);
        const presented = await stageHeight();
        await page.evaluate(() => document.querySelector("main")?.classList.remove("with-tip"));
        expect(presented).toBe(await stageHeight());
        await page.close();
      },
      60_000,
    );

    it("keeps the tip beside a project's own logo in that corner, not over it", async () => {
      const page = await open("#step=3", branded);
      const tip = page.locator(".part-tip");
      await expect.poll(() => tip.isVisible()).toBe(true);
      const [box, own] = await Promise.all([
        tip.boundingBox(),
        page.locator(".logo-layer .logo").boundingBox(),
      ]);
      if (!box || !own) throw new Error("no box");
      expect(own.width).toBeGreaterThan(0);
      expect(box.x + box.width).toBeLessThan(own.x);
      await page.close();
    }, 60_000);

    it("gives no tip where no box has a note to open", async () => {
      const page = await open("#step=3", bare);
      expect(await page.locator(".part-tip").isVisible()).toBe(false);
      await page.close();
    }, 60_000);

    it("tells its host which part a reader asks about, where the host offers to answer", async () => {
      const page = await open("#step=4", asking);
      await page.evaluate(() => {
        const w = window as unknown as { asked: unknown[] };
        w.asked = [];
        window.addEventListener("explain-it:ask", (e) => w.asked.push((e as CustomEvent).detail));
      });
      await page.locator(".controls .ask").click();
      await page.locator('.scene-layer[data-scene="sign_in"] .node[data-id="idp"]').click();
      const ask = page.locator(".part-details .ask-part");
      await expect.poll(() => ask.textContent()).toBe("Ask about it");
      await ask.click();
      expect(await page.evaluate(() => (window as unknown as { asked: unknown[] }).asked)).toEqual([
        { type: "explain-it:ask" },
        {
          type: "explain-it:ask",
          part: { kind: "node", id: "idp", label: "Identity provider" },
        },
      ]);
      expect(errors).toEqual([]);
      await page.close();
    }, 60_000);

    it("opens an edge's details from the keyboard, and Escape gives the focus back", async () => {
      const page = await open("#step=3");
      const edge = page.locator(
        '.scene-layer[data-scene="sign_in"] .edge[data-id="sign_in/login"]',
      );
      expect(await edge.getAttribute("role")).toBe("button");
      expect(await edge.getAttribute("aria-label")).toBe("GET /login: what it is");
      await edge.focus();
      await page.keyboard.press("Enter");
      const details = page.locator(".part-details");
      await expect.poll(() => details.isVisible()).toBe(true);
      expect(await details.locator(".part-what").textContent()).toBe("From Browser to Web app");
      // Enter opened the details, not the next step.
      expect(await page.locator(".count").textContent()).toMatch(/^3 \//);
      await page.keyboard.press("Escape");
      await expect.poll(() => details.isVisible()).toBe(false);
      expect(await page.evaluate(() => document.activeElement?.getAttribute("data-id"))).toBe(
        "sign_in/login",
      );
      expect(errors).toEqual([]);
      await page.close();
    }, 60_000);
  },
);
