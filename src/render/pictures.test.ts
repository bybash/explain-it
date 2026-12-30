import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { projectBeats } from "../engine/beats/build.ts";
import type { ThemeMode } from "../engine/theme/palettes.ts";
import { MADE_WITH } from "../schema/config.ts";
import { PICTURE_FILES } from "../schema/render.ts";
import { FORMATS, type Format, stageOf } from "../schema/stage.ts";
import { hasChrome } from "./chrome.testing.ts";
import { FPS } from "./frames.ts";
import { exampleNames } from "./golden.ts";
import { loadProject, type ProjectFiles } from "./load.ts";
import { buildRenderPage, type RenderPageBuild, serveRenderPage } from "./page.ts";
import { difference } from "./pictures.testing.ts";
import { type PictureTexts, pictureClip, pictureOn, writePictures } from "./pictures.ts";
import { launchBrowser, openPage } from "./render.ts";

/** How far a picture may be from the engine's frame: letters and edges are smoothed a little otherwise, nothing is missing. */
const TOLERANCE = { share: 0.01, worst: 0.3 } as const;
/** What a clip stays under, in KB: a GIF of the same is several hundred. */
const LARGEST = 100;

describe.skipIf(!hasChrome)("the pictures for GitHub (Chrome)", () => {
  const out = mkdtempSync(join(tmpdir(), "explain-it-pictures-"));
  let build: RenderPageBuild;
  let server: Awaited<ReturnType<typeof serveRenderPage>>;
  let browser: Browser;
  let tools: Page;
  beforeAll(async () => {
    build = await buildRenderPage();
    server = await serveRenderPage(build.dir);
    browser = await launchBrowser();
    tools = await browser.newPage();
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
    await server?.close();
    await build?.remove();
    rmSync(out, { recursive: true, force: true });
  }, 60_000);

  const example = async (name: string, format: Format = "landscape"): Promise<ProjectFiles> => {
    const loaded = await loadProject(new URL(`../../examples/${name}/`, import.meta.url).pathname);
    if (!loaded.ok) throw new Error(`${name} does not load`);
    const { config } = loaded.value;
    return { ...loaded.value, config: { ...config, output: { ...config.output, format } } };
  };
  const open = (project: ProjectFiles, mode: ThemeMode) =>
    openPage(browser, server.url, { ...project, mode });
  const drawn = async (project: ProjectFiles, mode: ThemeMode = "light") => {
    const page = await open(project, mode);
    try {
      return await pictureOn(page, project);
    } finally {
      await page.close();
    }
  };
  /** Opens a picture's text as a page of its own, so that its animation can be held at a moment. */
  const shown = async (svg: string, format: Format): Promise<Page> => {
    const file = join(out, `${crypto.randomUUID()}.svg`);
    writeFileSync(file, svg);
    const page = await browser.newPage({ viewport: stageOf(format) });
    await page.goto(`file://${file}`);
    return page;
  };

  /** Each beat of the clip at rest, and as its line is drawn, its pulse is sent and it lands. */
  const momentsOf = (project: ProjectFiles): number[] => {
    const { start, end } = pictureClip(project);
    const beats = projectBeats(project).beats.filter((b) => b.start < end && b.end > start);
    const moments = beats.flatMap((b) => [
      ...[0.4, 1.2, 2.2].map((after) => b.start + after),
      (b.start + b.end) / 2,
    ]);
    const frames = [start, ...moments, end - 0.1].map((t) => Math.round((t - start) * FPS));
    const last = Math.round((end - start) * FPS);
    return [...new Set(frames)].filter((f) => f >= 0 && f <= last).map((f) => f / FPS);
  };

  /** Where a project's clip and its still differ from the engine's own frames, in words; and the clip. */
  const compared = async (project: ProjectFiles, mode: ThemeMode) => {
    const { format } = project.config.output;
    const engine = await open(project, mode);
    const { moving, still } = await pictureOn(engine, project);
    const clip = pictureClip(project);
    const [picture, rested] = await Promise.all([shown(moving, format), shown(still, format)]);
    const off: string[] = [];
    const compare = async (page: Page, at: number, what: string) => {
      await engine.evaluate(
        (t) => (window as unknown as { __seek: (t: number) => void }).__seek(t),
        clip.start + at,
      );
      const [a, b] = [await engine.screenshot(), await page.screenshot()];
      const { share, worst } = await difference(tools, a, b);
      if (share > TOLERANCE.share || worst > TOLERANCE.worst)
        off.push(`${what}: ${(share * 100).toFixed(2)}% of it, ${worst.toFixed(2)} of a square`);
    };
    for (const at of momentsOf(project)) {
      // Just into the frame, past a jump's keyframe; any more, and a fast camera is a pixel on.
      await picture.evaluate(
        (ms) => {
          for (const animation of document.getAnimations()) {
            animation.pause();
            animation.currentTime = ms;
          }
        },
        at * 1000 + 0.1,
      );
      await compare(picture, at, `at ${at.toFixed(2)} s`);
    }
    await compare(rested, Math.round((clip.rest - clip.start) * FPS) / FPS, "the still");
    await Promise.all([engine, picture, rested].map((page) => page.close()));
    return { off, moving };
  };

  describe.each(FORMATS)("in a %s video", (format) => {
    it.each(
      exampleNames().flatMap((name) => (["light", "dark"] as const).map((m) => [name, m] as const)),
    )(
      "%s, %s, plays as the engine draws it",
      async (name, mode) => {
        const { off, moving } = await compared(await example(name, format), mode);
        expect(off).toEqual([]);
        expect(moving.length / 1000).toBeLessThan(LARGEST);
      },
      60_000,
    );
  });

  /** A project whose every text is `words`, which changes none of its ids. */
  const saying = (project: ProjectFiles, words: string): ProjectFiles => ({
    ...project,
    graph: {
      ...project.graph,
      nodes: project.graph.nodes.map((node) => ({ ...node, label: words })),
      zones: project.graph.zones.map((zone) => ({ ...zone, label: words })),
    },
    storyboard: {
      ...project.storyboard,
      scenes: project.storyboard.scenes.map((scene) => ({
        ...scene,
        title: words,
        beats: scene.beats.map((beat) => ({ ...beat, caption: words, say: words })),
      })),
    },
  });
  /** A logo wider than its box is high, so that its place in the corner shows. */
  const LOGO = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="90" height="60"><rect width="90" height="60" fill="#0a7"/></svg>')}`;

  it.each([
    ["Arabic, which runs to the left", (p: ProjectFiles) => saying(p, "يدفع المتسوق في التطبيق")],
    ["letters the font lacks", (p: ProjectFiles) => saying(p, "支払い 🛒 déjà ışık")],
    // Unassigned in Unicode, so that every computer has only the font's box for a missing letter.
    ["letters no font has", (p: ProjectFiles) => saying(p, "Pay \u0378\u0379 now")],
    [
      "a list of captions, a logo on every frame and another font and angle",
      (p: ProjectFiles): ProjectFiles => ({
        ...p,
        config: {
          ...p.config,
          angle: "wide",
          font: "barlow",
          captions: { ...p.config.captions, list: true, place: "bottom" },
          logo: { light: "logo.svg", show: "all", corner: "bottom-right", align: "corner" },
        },
        logo: { light: LOGO, dark: LOGO },
      }),
    ],
  ])(
    "plays %s as the engine draws it",
    async (_what, change) => {
      const { off } = await compared(change(await example("oauth-login")), "light");
      expect(off).toEqual([]);
    },
    60_000,
  );

  /** What the file holds, read as a browser reads it. */
  const contents = (svg: string) =>
    tools.evaluate((text) => {
      const file = new DOMParser().parseFromString(text, "image/svg+xml");
      const all = [...file.querySelectorAll("*")];
      const attributes = all.flatMap((el) => [...el.attributes]);
      return {
        broken: file.querySelector("parsererror")?.textContent ?? "",
        tags: [...new Set(all.map((el) => el.tagName))].sort(),
        texts: all.filter((el) => el.tagName === "text").map((el) => el.textContent ?? ""),
        title: file.querySelector("title")?.textContent ?? "",
        handlers: attributes.filter(({ name }) => name.startsWith("on")).length,
        links: attributes
          .filter(({ name }) => name.endsWith("href"))
          .map(({ value }) => value.slice(0, 5)),
        outside: [...text.matchAll(/url\((?:&quot;|["'])?([^)]{0,12})/g)]
          .map(([, target = ""]) => target)
          .filter((target) => !/^#|^data:font/.test(target)),
      };
    }, svg);

  const TAGS =
    "circle clipPath defs ellipse g image line linearGradient mask path polygon polyline radialGradient rect stop style svg text title tspan".split(
      " ",
    );

  it("shows a project's texts as words, whatever markup they hold", async () => {
    const project = await example("oauth-login");
    // One for each field, short enough not to wrap, that would end a text, an attribute or a style.
    const marked: string[] = [];
    const mark = (field: string, before = `</text>"'`) => {
      const text = `${before}<b>&lt;${field}`;
      marked.push(text);
      return text;
    };
    const { graph, storyboard } = project;
    const [first, ...others] = storyboard.scenes;
    const [opening, ...beats] = first?.beats ?? [];
    const node = graph.nodes[0]?.id ?? "";
    const edge = graph.edges[0];
    if (!first || !opening || !edge) throw new Error("the example has a beat and an edge");
    const evil: ProjectFiles = {
      ...project,
      graph: {
        ...graph,
        title: `${mark("title")}]]><svg onload=x>`,
        nodes: graph.nodes.map((n, i) => (i ? n : { ...n, label: mark("node") })),
        zones: graph.zones.map((z, i) => (i ? z : { ...z, label: mark("zone") })),
      },
      storyboard: {
        ...storyboard,
        scenes: [
          {
            ...first,
            title: mark("scene"),
            beats: [
              {
                ...opening,
                caption: mark("caption"),
                say: mark("say"),
                actions: [
                  ...first.nodes.map((id) => ({ type: "appear" as const, node: id })),
                  { type: "flow", edge: edge.id, label: mark("edge") },
                  { type: "callout", node, title: mark("callout"), text: mark("text") },
                  { type: "badge", node, text: mark("badge", `"`), tone: "ok" },
                ],
              },
              ...beats,
            ],
          },
          ...others,
        ],
      },
      config: {
        ...project.config,
        cards: {
          title: { title: mark("card"), description: mark("about") },
          end: { headline: mark("end") },
        },
      },
    };
    const page = await open(evil, "light");
    const { duration } = projectBeats(evil);
    const { moving } = await pictureOn(page, evil, {
      ...pictureClip(evil),
      start: 0,
      end: duration,
    });
    await page.close();
    const file = await contents(moving);
    expect(file.broken).toBe("");
    expect(file.tags.filter((tag) => !TAGS.includes(tag))).toEqual([]);
    expect(file.handlers).toBe(0);
    expect(file.outside).toEqual([]);
    expect(file.title).toBe(`${marked[0]}]]><svg onload=x>`);
    // A text that wraps is a line after another in the file, so spaces do not count.
    const words = file.texts.join("").replace(/\s/g, "");
    expect(marked.slice(1).filter((text) => !words.includes(text.replace(/\s/g, "")))).toEqual([]);
  }, 60_000);

  it("holds no script and asks for nothing from outside", async () => {
    const { moving } = await drawn(await example("oauth-login"));
    const file = await contents(moving);
    expect(file.tags.filter((tag) => !TAGS.includes(tag))).toEqual([]);
    expect(file.links.every((link) => link === "data:")).toBe(true);
    expect(file.outside).toEqual([]);
    // The one address in it is the name of SVG itself.
    expect(moving.replaceAll("data:image/svg+xml", "").match(/https?:\/\/[^"]+/g)).toEqual([
      "http://www.w3.org/2000/svg",
    ]);
  }, 60_000);

  it("says a node's and an edge's status, as the video does, and dashes a proposed line", async () => {
    const project = await example("checkout");
    const status = Object.fromEntries(
      project.graph.nodes.map(({ id }) => [id, "proposed"] as const),
    );
    const { moving, still } = await drawn({ ...project, notes: { version: 1, status } });
    for (const svg of [moving, still]) {
      expect(svg).toContain(">Proposed</text>");
      expect(svg).not.toContain('stroke-dasharray="18 10"');
    }
    const edges = Object.fromEntries(
      project.graph.edges.map(({ id }) => [id, "proposed"] as const),
    );
    const lines = await drawn({ ...project, notes: { version: 1, status: edges } });
    for (const svg of [lines.moving, lines.still]) {
      expect(svg).toContain(">Proposed</text>");
      // Each line says once how it is dashed.
      const dashed = [...svg.matchAll(/<polyline data-part="line"[^>]*>/g)].map(([line]) => line);
      expect(dashed.length).toBeGreaterThan(0);
      for (const line of dashed) {
        expect(line).toContain('stroke-dasharray="18 10"');
        expect(line.match(/stroke-dasharray/g)).toHaveLength(1);
        expect(line).not.toContain("stroke-linecap");
      }
    }
  }, 60_000);

  it("is signed with the mark, also when the video and the page are not", async () => {
    const project = await example("checkout");
    const unsigned = { ...project, config: { ...project.config, mark: false } };
    for (const svg of Object.values(await drawn(unsigned)) as PictureTexts[keyof PictureTexts][]) {
      expect(svg).toContain(`>${MADE_WITH.words}</text>`);
      expect(svg).toContain('aria-label="explain it"');
    }
  }, 60_000);

  it.each([
    ["the voice", true, "Play with sound"],
    ["no voice", false, "Play at your own pace"],
  ])(
    "says on its button what a page with %s offers",
    async (_, voice, words) => {
      const project = await example("checkout");
      const explainerUrl = "https://example.com/checkout.html";
      const linked = { ...project, config: { ...project.config, explainerUrl } };
      const dir = await writePictures(linked, out, (mode) => open(linked, mode), { voice });
      const read = (file: keyof typeof PICTURE_FILES) =>
        readFileSync(join(dir, PICTURE_FILES[file]), "utf8");
      for (const file of ["light", "dark", "lightStill", "darkStill"] as const) {
        expect(read(file)).toContain(`>${words}</text>`);
        // The link is around the image: an address inside one opens nothing.
        expect(read(file)).not.toContain(explainerUrl);
      }
      expect(read("markdown")).toContain(`<a href="${explainerUrl}">`);
    },
    60_000,
  );

  it("is the same file every time", async () => {
    const project = await example("checkout");
    expect(await drawn(project)).toEqual(await drawn(project));
  }, 60_000);

  it("stops with an error at something it cannot draw, instead of leaving it out", async () => {
    const project = await example("checkout");
    const page = await open(project, "light");
    await page.evaluate(() => {
      const video = document.createElement("video");
      document.querySelector(".scene-layer")?.append(video);
    });
    await expect(pictureOn(page, project)).rejects.toThrow("cannot draw a <video>");
    await page.close();
  }, 60_000);

  it("writes both modes, a still of each and the Markdown that names them", async () => {
    const project = await example("checkout");
    const dir = await writePictures(project, out, (mode) => open(project, mode), { voice: true });
    expect(readdirSync(dir).sort()).toEqual(Object.values(PICTURE_FILES).sort());
    const read = (file: keyof typeof PICTURE_FILES) =>
      readFileSync(join(dir, PICTURE_FILES[file]), "utf8");
    for (const file of ["light", "dark", "lightStill", "darkStill"] as const)
      expect(read("markdown")).toContain(PICTURE_FILES[file]);
    expect(read("light")).toContain("@keyframes");
    expect(read("lightStill")).not.toContain("@keyframes");
    // Nothing opens without an address, so nothing asks for a click.
    for (const file of ["light", "lightStill"] as const)
      expect(read(file)).not.toMatch(/Play (with|at)/);
    expect(read("markdown")).not.toContain("<a ");
    expect(read("light")).not.toBe(read("dark"));
  }, 60_000);
});
