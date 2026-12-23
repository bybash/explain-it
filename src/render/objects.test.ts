import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { layoutWarnings } from "../checks/layout.ts";
import { buildBeats } from "../engine/beats/build.ts";
import type { Diagram } from "../engine/diagram/draw.ts";
import { ICON_OBJECTS } from "../engine/iso/objects/select.ts";
import { timelineOf } from "../engine/timeline.ts";
import { layoutGraph } from "../layout/layout.ts";
import type { Shape } from "../schema/checks.ts";
import { ANGLES, type Angle, DEFAULT_CONFIG } from "../schema/config.ts";
import { orThrow } from "../schema/errors.ts";
import { type Graph, NODE_KINDS } from "../schema/graph.ts";
import { parseStoryboard } from "../schema/storyboard.ts";
import { buildRenderPage, type RenderPageBuild, serveRenderPage } from "./page.ts";
import { launchBrowser, openPage } from "./render.ts";

/** Every object there is, and a node whose icon goes on its tag. */
const graph: Graph = {
  version: 1,
  title: "Every object",
  nodes: [
    ...NODE_KINDS.map((kind) => ({ id: kind, label: kind, kind })),
    ...[...new Map([...ICON_OBJECTS].map(([icon, name]) => [name, icon]))].map(([name, icon]) => ({
      id: `a_${name}`,
      label: name,
      kind: "service" as const,
      icon,
    })),
    { id: "registry", label: "Registry", kind: "database", icon: "package" },
  ],
  edges: [{ id: "e", from: "actor", to: "service", label: "asks" }],
  zones: [],
};
/** The page wants a script; what is tested is the diagram, which draws the whole graph. */
const storyboard = {
  version: 1,
  scenes: [
    {
      id: "one",
      title: "One",
      nodes: ["actor", "service"],
      beats: [
        { id: "b", caption: "Go", actions: [{ type: "flow", edge: "e" }] },
        { id: "c", caption: "On", actions: [{ type: "highlight", node: "actor" }] },
        { id: "d", caption: "Done", actions: [{ type: "highlight", node: "service" }] },
      ],
    },
  ],
};

describe("the objects in Chrome", () => {
  let build: RenderPageBuild;
  let server: Awaited<ReturnType<typeof serveRenderPage>>;
  let browser: Browser;
  beforeAll(async () => {
    build = await buildRenderPage();
    server = await serveRenderPage(build.dir);
    browser = await launchBrowser();
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
    await server?.close();
    await build?.remove();
    // Beside the rest of the suite Chrome can take longer than the default 10 s to close.
  }, 60_000);

  /** The render page with the project on it, seen from `angle`. */
  const openWith = async (angle: Angle): Promise<Page> => {
    const layout = await layoutGraph(graph, {});
    if (!layout.ok) throw new Error(JSON.stringify(layout.errors));
    // A camera that follows the beats would crop what is measured.
    const config = { ...DEFAULT_CONFIG, angle, follow: false };
    return openPage(browser, server.url, {
      graph,
      storyboard,
      layout: layout.value,
      config,
      mode: "light",
    });
  };

  /** The whole graph drawn as the diagram, still on the page, and as its file. */
  const diagramAt = async (angle: Angle): Promise<{ page: Page; svg: string }> => {
    const page = await openWith(angle);
    const { svg } = await page.evaluate(() =>
      (window as unknown as { __diagram: () => Diagram }).__diagram(),
    );
    return { page, svg };
  };

  it.each(ANGLES)(
    "keeps every drawing inside its outline, closely, seen from %s",
    async (angle) => {
      const { page } = await diagramAt(angle);
      const fits = await page.evaluate(() =>
        [...document.querySelectorAll<SVGGElement>(".stage .node")].map((node) => {
          const outline = node.querySelector<SVGPolygonElement>(".node-outline");
          const stage = node.ownerSVGElement;
          if (!outline || !stage) throw new Error("no outline");
          const drawn = [...node.querySelectorAll<SVGGeometryElement>("*")].filter(
            (el) => el instanceof SVGGeometryElement && el !== outline && !el.closest(".node-name"),
          );
          const toOutline = outline.getScreenCTM()?.inverse();
          let out = 0;
          const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
          for (const el of drawn) {
            const own = el.getScreenCTM();
            if (!own || !toOutline) throw new Error("no place");
            const place = toOutline.multiply(own);
            const length = el.getTotalLength();
            for (let i = 0; i <= 48; i++) {
              const at = el.getPointAtLength((length * i) / 48);
              const p = new DOMPoint(at.x, at.y).matrixTransform(place);
              if (!outline.isPointInFill(p)) out++;
              box.left = Math.min(box.left, p.x);
              box.right = Math.max(box.right, p.x);
              box.top = Math.min(box.top, p.y);
              box.bottom = Math.max(box.bottom, p.y);
            }
          }
          const o = outline.getBBox();
          const slack = Math.max(
            box.left - o.x,
            o.x + o.width - box.right,
            box.top - o.y,
            o.y + o.height - box.bottom,
          );
          const unit = new DOMPoint(1, 0).matrixTransform(drawn[0]?.getCTM() ?? undefined);
          const zero = new DOMPoint(0, 0).matrixTransform(drawn[0]?.getCTM() ?? undefined);
          return {
            id: node.dataset.id,
            out,
            slack: slack / Math.hypot(unit.x - zero.x, unit.y - zero.y),
          };
        }),
      );
      await page.close();
      expect(fits).toHaveLength(graph.nodes.length);
      for (const { id, out, slack } of fits) {
        expect(out, `${id}: points outside its outline`).toBe(0);
        // At most half the widest stroke, the padlock's 9 units, and a little sampling.
        expect(slack, `${id}: loose outline, in the object's units`).toBeLessThan(5);
      }
    },
  );

  it("runs a pulse from the sender to the receiver, and leaves a still line that meets both platforms", async () => {
    const page = await openWith("isometric");
    const { beats, tweens } = buildBeats(
      orThrow(parseStoryboard(storyboard, graph), "storyboard"),
      graph,
    );
    const sent = timelineOf(tweens).tweens.find((t) => t.to.sent === 1);
    const [first, second] = beats;
    if (!sent || !first || !second) throw new Error("no flow");
    const sceneAt = (t: number) =>
      page.evaluate((at) => {
        (window as unknown as { __seek: (t: number) => void }).__seek(at);
        const middle = (selector: string) => {
          const box = document.querySelector(`.stage ${selector}`)?.getBoundingClientRect();
          return {
            x: (box?.x ?? 0) + (box?.width ?? 0) / 2,
            y: (box?.y ?? 0) + (box?.height ?? 0) / 2,
          };
        };
        const pulse = document.querySelector(".stage .edge-pulse");
        return {
          pulse: middle(".edge-pulse-core:last-child"),
          shown: pulse !== null && getComputedStyle(pulse).visibility === "visible",
          wave: getComputedStyle(document.querySelector(".stage .edge-wave") as Element).visibility,
          line: document.querySelector(".stage .edge-line")?.getAttribute("points"),
          sender: middle('.node[data-id="actor"] .node-base'),
          receiver: middle('.node[data-id="service"] .node-base'),
        };
      }, t);
    const early = await sceneAt(sent.start + 0.3 * sent.duration);
    const late = await sceneAt(sent.start + 0.7 * sent.duration);
    const done = await sceneAt(first.end);
    const after = await sceneAt(second.end);
    await page.close();
    type Spot = { readonly x: number; readonly y: number };
    const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
    expect([early.shown, late.shown, done.shown]).toEqual([true, true, false]);
    expect(apart(late.pulse, late.receiver)).toBeLessThan(apart(early.pulse, early.receiver));
    expect(apart(late.pulse, late.sender)).toBeGreaterThan(apart(early.pulse, early.sender));
    expect([done.wave, after.wave]).toEqual(["hidden", "hidden"]);
    expect(after.line).toBe(done.line);
  });

  it("moves only the object, and has it at rest or lifted when each step ends", async () => {
    const page = await openWith("isometric");
    const { beats, tweens } = buildBeats(
      orThrow(parseStoryboard(storyboard, graph), "storyboard"),
      graph,
    );
    const pressed = timelineOf(tweens).tweens.find((t) => t.to.press === 1);
    if (!pressed) throw new Error("no flow lands");
    const poseAt = (t: number) =>
      page.evaluate((at) => {
        (window as unknown as { __seek: (t: number) => void }).__seek(at);
        const part = document.querySelector('.stage .node[data-id="service"]');
        const top = (selector: string) =>
          part?.querySelector(selector)?.getBoundingClientRect().top;
        return { base: top(".node-base"), object: top(".node-object"), name: top(".node-name") };
      }, t);
    const [first, second, third] = beats;
    if (!first || !second || !third) throw new Error("three beats");
    const lifted = await poseAt(first.end);
    const down = await poseAt(pressed.start + pressed.duration);
    const rest = await poseAt(second.end);
    const highlighted = await poseAt(third.end);
    await page.close();
    expect(down.object).toBeGreaterThan((lifted.object ?? 0) + 2);
    expect(rest.object).toBeCloseTo(down.object ?? 0, 1);
    expect(highlighted.object).toBeCloseTo(lifted.object ?? 0, 1);
    for (const pose of [down, rest, highlighted]) {
      expect(pose.base).toBe(lifted.base);
      expect(pose.name).toBe(lifted.name);
    }
  });

  it("measures each object by its outline, one shape a node, and finds no overlap", async () => {
    const page = await openWith("isometric");
    const shapes = await page.evaluate(() => {
      const { __seek, __shapes } = window as unknown as {
        __seek: (t: number) => void;
        __shapes: () => Shape[];
      };
      __seek(8);
      return __shapes();
    });
    const outlines = await page.evaluate(() =>
      [...document.querySelectorAll(".node-outline")].map(
        (el) => el.getAttribute("points")?.split(" ").length,
      ),
    );
    await page.close();
    const nodes = shapes.flatMap((shape) => (shape.kind === "node" ? [shape] : []));
    expect(nodes.map(({ id }) => id).sort()).toEqual(["actor", "service"]);
    expect(nodes.map(({ faces }) => faces.map((face) => face.length))).toEqual(
      outlines.map((points) => [points]),
    );
    expect(layoutWarnings(shapes, { scene: "one", beat: "b", at: 8 }, "landscape")).toEqual([]);
  });

  it("writes a diagram that keeps its shading with no page around it", async () => {
    const { page, svg } = await diagramAt("isometric");
    await page.close();
    expect(svg).not.toMatch(/var\(|color\(|color-mix|class=|node-outline/);
    const used = [...svg.matchAll(/url\((?:&quot;|")?#([^)"&]+)/g)].map((m) => m[1]);
    expect(new Set(used).size).toBeGreaterThan(3);
    for (const id of used) expect(svg).toContain(`id="${id}"`);
    const stops = [...svg.matchAll(/<stop [^>]*>/g)].map((m) => m[0]);
    expect(stops.length).toBeGreaterThan(8);
    for (const stop of stops) expect(stop).toMatch(/stop-color="rgb\(/);
  });
});
