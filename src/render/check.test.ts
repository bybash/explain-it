import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sheetLayout, stillAt } from "../checks/sheet.ts";
import { beatOptions, buildBeats } from "../engine/beats/build.ts";
import type { Shape } from "../schema/checks.ts";
import { CheckReportSchema } from "../schema/checks.ts";
import { stageOf } from "../schema/stage.ts";
import { checkLayout, checkProjectFolder } from "./check.ts";
import { checkedFilesKey } from "./check-files.ts";
import { hasChrome } from "./chrome.testing.ts";
import { loadProject, type ProjectFiles } from "./load.ts";
import { buildRenderPage, serveRenderPage } from "./page.ts";
import { beatsOnPage, launchBrowser, openPage } from "./render.ts";

// The whole check also measures a soundtrack, so it needs ffmpeg too.
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

const example = async (): Promise<ProjectFiles> => {
  const loaded = await loadProject(resolve("examples/oauth-login"));
  if (!loaded.ok) throw new Error("the example does not load");
  return loaded.value;
};

/** The example with "browser" moved by hand onto "user", as a manual override would. */
const overlapping = async (): Promise<ProjectFiles> => {
  const project = await example();
  const user = project.layout.positions.user ?? { x: 0, y: 0 };
  const onto = { x: user.x + 1, y: user.y };
  // Moving a node by hand leaves its edges' routes to be found again, so they are cleared.
  const touching = project.graph.edges.filter((e) => e.from === "browser" || e.to === "browser");
  return {
    ...project,
    layout: {
      ...project.layout,
      positions: { ...project.layout.positions, browser: onto },
      overrides: { ...project.layout.overrides, browser: onto },
      routes: {
        ...project.layout.routes,
        ...Object.fromEntries(touching.map((e) => [e.id, null])),
      },
    },
  };
};

describe.skipIf(!hasChrome)("the layout checks on the render page (Chrome)", () => {
  let page: Awaited<ReturnType<typeof buildRenderPage>>;
  let server: Awaited<ReturnType<typeof serveRenderPage>>;
  beforeAll(async () => {
    page = await buildRenderPage();
    server = await serveRenderPage(page.dir);
  }, 60_000);
  afterAll(async () => {
    await server?.close();
    await page?.remove();
  });
  it("keeps manual landscape scenes still and follows the other scenes by default", async () => {
    const project = await example();
    const first = project.storyboard.scenes[0];
    if (!first) throw new Error("Missing first scene");
    const browser = await launchBrowser();
    try {
      const view = await openPage(browser, server.url, {
        ...project,
        mode: "light",
        config: { ...project.config, camera: { [first.id]: { zoom: 1.15, x: 0, y: 0 } } },
      });
      const layers = view.locator(".scene-layer");
      expect(await layers.first().locator(".shot").count()).toBe(0);
      expect(await layers.nth(1).locator(".shot").count()).toBe(1);
    } finally {
      await browser.close();
    }
  }, 60000);

  it("fades the old payment edge label before the camera cuts it, even on reverse seeks", async () => {
    const loaded = await loadProject(resolve("examples/checkout"));
    if (!loaded.ok) throw new Error("Missing checkout");
    const browser = await launchBrowser();
    try {
      const view = await openPage(browser, server.url, { ...loaded.value, mode: "light" });
      const beats = await beatsOnPage(view);
      const read = async (id: string) => {
        const beat = beats.find((b) => b.id === id);
        if (!beat) throw new Error(id);
        return view.evaluate((t) => {
          const api = window as unknown as { __seek: (t: number) => void; __shapes: () => Shape[] };
          api.__seek(t);
          return [...document.querySelectorAll(".edge-label")]
            .filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
            .map((el) => el.textContent);
        }, stillAt(beat));
      };
      expect(await read("take_payment")).toContain("Take payment");
      expect(await read("email")).not.toContain("Take payment");
      expect(await read("take_payment")).toContain("Take payment");
    } finally {
      await browser.close();
    }
  }, 60000);

  it("keeps a vertical badge whole until it leaves the shot", async () => {
    const loaded = await loadProject(resolve("examples/checkout"));
    if (!loaded.ok) throw new Error("Missing checkout");
    const browser = await launchBrowser();
    try {
      const { config } = loaded.value;
      const view = await openPage(browser, server.url, {
        ...loaded.value,
        config: { ...config, output: { ...config.output, format: "vertical" } },
        mode: "light",
      });
      const beats = await beatsOnPage(view);
      const showsHeld = async (id: string) => {
        const beat = beats.find((b) => b.id === id);
        if (!beat) throw new Error(id);
        return view.evaluate((t) => {
          (window as unknown as { __seek(t: number): void }).__seek(t);
          return [...document.querySelectorAll(".badge")].some(
            (el) =>
              el.textContent === "Held" &&
              el.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
          );
        }, beat.end - 0.1);
      };
      expect(await showsHeld("hold_stock")).toBe(true);
      expect(await showsHeld("confirm")).toBe(false);
    } finally {
      await browser.close();
    }
  }, 60000);

  it("draws a horizontal name with the node, stable across seeks", async () => {
    const project = await example();
    const graph = {
      ...project.graph,
      nodes: project.graph.nodes.map((n) =>
        n.id === "browser" ? { ...n, label: "İstanbul Ödeme Hizmeti" } : n,
      ),
    };
    const browser = await launchBrowser();
    try {
      const view = await openPage(browser, server.url, { ...project, graph, mode: "light" });
      const beats = await beatsOnPage(view);
      const read = async (t?: number) =>
        view.evaluate((at) => {
          const api = window as unknown as { __seek: (t: number) => void; __shapes: () => Shape[] };
          if (at !== undefined) api.__seek(at);
          return api
            .__shapes()
            .filter((s) => s.kind === "overlay" && s.role === "node-label" && s.node === "browser");
        }, t);
      const first = beats.find((b) => b.scene === beats[0]?.scene);
      if (!first) throw new Error("No beat");
      const last = beats.filter((b) => b.scene === first.scene).at(-1) ?? first;
      const names = await read(stillAt(last));
      expect(names).toHaveLength(1);
      const label = view.locator('.node[data-id="browser"] .label').first();
      expect(await label.evaluate((el) => el.querySelectorAll("tspan").length)).toBe(2);
      expect(await label.evaluate((el) => (el as SVGTextElement).getScreenCTM()?.b)).toBe(0);
      await read(0);
      expect(await read(stillAt(last))).toEqual(names);
      await label.evaluate((el) => {
        const tag = el.closest<SVGGElement>(".node-name");
        if (tag) tag.style.opacity = "0";
      });
      expect(await read()).toEqual([]);
      expect(await read(stillAt(last))).toEqual(names);
    } finally {
      await browser.close();
    }
  }, 60000);

  it("looks at every beat, at its midpoint, telling how far it is", async () => {
    const project = await example();
    const told: [number, number][] = [];
    const { beats } = await checkLayout({
      project,
      pageUrl: server.url,
      onProgress: (checked, total) => told.push([checked, total]),
    });
    expect(beats).toBe(
      buildBeats(project.storyboard, project.graph, beatOptions(project.config)).beats.length,
    );
    expect(told).toEqual(Array.from({ length: beats }, (_, i) => [i + 1, beats]));
  }, 60_000);

  it("stops when asked to", async () => {
    const stop = new AbortController();
    const checking = checkLayout({
      project: await example(),
      pageUrl: server.url,
      signal: stop.signal,
      onProgress: () => stop.abort(),
    });
    await expect(checking).rejects.toThrow(/stopped/);
  }, 60_000);

  it("measures a vertical video through its camera's window: what the shot cuts off is not off frame (decision 069)", async () => {
    const project = await example();
    const vertical = {
      ...project,
      config: {
        ...project.config,
        output: { ...project.config.output, format: "vertical" as const },
      },
    };
    const { warnings } = await checkLayout({ project: vertical, pageUrl: server.url });
    expect(warnings.filter((w) => w.check === "off-frame")).toEqual([]);
  }, 60_000);

  it("passes the example in landscape with the camera following the beats, measured through its window (decision 087)", async () => {
    const project = await example();
    const following = { ...project, config: { ...project.config, follow: true } };
    const { warnings } = await checkLayout({ project: following, pageUrl: server.url });
    expect(warnings).toEqual([]);
  }, 60_000);

  it("reports a box an override moved onto another, at the beats it shows in", async () => {
    const { warnings } = await checkLayout({ project: await overlapping(), pageUrl: server.url });
    const caught = warnings.filter((w) =>
      w.message.startsWith('node "user" and node "browser" overlap by'),
    );
    expect(caught.length).toBeGreaterThan(0);
    expect(caught[0]).toMatchObject({ check: "overlap", scene: "sign_in" });
    expect(caught[0] && "px" in caught[0] ? caught[0].px : 0).toBeGreaterThan(4);
  }, 60_000);
});

describe.skipIf(!hasChrome || !hasFfmpeg)("checkProjectFolder (Chrome and ffmpeg)", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "explain-it-check-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("writes the report as checks.json in the project's folder", async () => {
    const report = await checkProjectFolder({
      dir,
      project: await overlapping(),
      lines: [],
      now: new Date("2026-11-22T10:00:00.000Z"),
    });
    const written = CheckReportSchema.parse(
      JSON.parse(readFileSync(join(dir, "checks.json"), "utf8")),
    );
    expect(written).toEqual(report);
    expect(written.checkedAt).toBe("2026-11-22T10:00:00.000Z");
    expect(written.warnings.some((w) => w.message.includes('node "browser"'))).toBe(true);
    // The contact sheet beside it: one tile per beat, its beats with warnings marked.
    expect(written.contactSheet).toEqual({ full: "contact-sheet.png", small: "contact-sheet.jpg" });
    const png = readFileSync(join(dir, "contact-sheet.png"));
    const size = sheetLayout({
      beats: Array.from({ length: written.beats }, (_, i) => ({
        id: `b${i}`,
        scene: "s",
        start: i,
        end: i + 1,
      })),
      warnings: [],
      tileWidth: 480,
      stage: stageOf("landscape"),
    });
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size.width, size.height]);
    const jpeg = readFileSync(join(dir, "contact-sheet.jpg"));
    expect(jpeg.subarray(0, 2).toString("hex")).toBe("ffd8");
    expect(jpeg.length).toBeLessThan(png.length);
  }, 120_000);
});

describe("checkProjectFolder, with only the checks that need no tools", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "explain-it-check-key-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const skipAll = [
    { checks: ["overlap", "off-frame"] as const, reason: "Chrome is not available" },
    { checks: ["narration-fit", "loudness"] as const, reason: "the voice did not generate" },
  ].map((s) => ({ ...s, checks: [...s.checks] }));

  it("names the files it checked, so a reader can tell when they have changed", async () => {
    const project = await example();
    const report = await checkProjectFolder({
      dir,
      project,
      lines: [],
      skip: skipAll,
      now: new Date("2026-11-22T10:00:00.000Z"),
    });
    expect(report.filesKey).toBe(checkedFilesKey(project));
    expect(
      CheckReportSchema.parse(JSON.parse(readFileSync(join(dir, "checks.json"), "utf8"))).filesKey,
    ).toBe(report.filesKey);
  });

  it("warns at a beat whose narration names nothing it shows (16.3)", async () => {
    const project = await example();
    const say = "The user signs in there, and agrees to share their photos.";
    const scenes = project.storyboard.scenes.map((scene) => ({
      ...scene,
      beats: scene.beats.map((b) => (b.id === "consent" ? { ...b, say } : b)),
    }));
    const report = await checkProjectFolder({
      dir,
      project: { ...project, storyboard: { ...project.storyboard, scenes } },
      lines: [],
      skip: skipAll,
      now: new Date("2026-12-22T10:00:00.000Z"),
    });
    expect(report.warnings.filter((w) => w.check === "names-subject")).toEqual([
      expect.objectContaining({
        beat: "consent",
        message: expect.stringMatching(/Identity provider/),
      }),
    ]);
  });

  it("keys the graph, the script, the layout and the style, and not the measured voice", async () => {
    const project = await example();
    const key = checkedFilesKey(project);
    const voiced: ProjectFiles = { ...project, narration: { start: 3 } };
    expect(checkedFilesKey(voiced)).toBe(key);
    const [scene, ...rest] = project.storyboard.scenes;
    if (!scene) throw new Error("the example has no scene");
    const retitled = { ...project.storyboard, scenes: [{ ...scene, title: "Another" }, ...rest] };
    expect(checkedFilesKey({ ...project, storyboard: retitled })).not.toBe(key);
    expect(checkedFilesKey({ ...project, narrationStyle: "story" })).not.toBe(key);
    // Of the notes, only a status is drawn.
    const noted = (notes: object) =>
      checkedFilesKey({ ...project, notes: { version: 1, ...notes } });
    expect(noted({ status: { user: "proposed" } })).not.toBe(key);
    expect(noted({ status: { authorize: "proposed" } })).not.toBe(key);
    expect(noted({ nodes: { user: "Who signs in." } })).toBe(key);
    expect(
      checkedFilesKey({
        ...project,
        layout: { ...project.layout, overrides: { user: { x: 1, y: 1 } } },
      }),
    ).not.toBe(key);
    expect(
      checkedFilesKey({ ...project, config: { ...project.config, font: "manrope" } }),
    ).not.toBe(key);
  });
});
