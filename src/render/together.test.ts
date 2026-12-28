import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseExplain } from "../explain/parse.ts";
import { layoutGraph } from "../layout/layout.ts";
import { DEFAULT_CONFIG } from "../schema/config.ts";
import { orThrow } from "../schema/errors.ts";
import { hasChrome } from "./chrome.testing.ts";
import { buildRenderPage, type RenderPageBuild, serveRenderPage } from "./page.ts";
import { launchBrowser, openPage } from "./render.ts";

const SERVERS = ["Orders", "Payments", "Stock", "Emails"];

/** A shop that calls four servers in one step, each arrow after the first ending in `mark`. */
const calls = (mark: string) =>
  [
    "title: Four calls",
    "Shop: service",
    ...SERVERS.map((name) => `${name}: service`),
    "# Calls",
    "- The shop calls all four.",
    ...SERVERS.map((name, i) => `  Shop -> ${name}: Ask ${name}${i > 0 ? mark : ""}`),
    "- They all answer.",
    "- Done.",
  ].join("\n");

/** What plays together (decisions 121 and 127), as the video draws it. */
describe.skipIf(!hasChrome)("actions that play together (Chrome)", () => {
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
  }, 60_000);

  const open = async (mark: string, block = calls): Promise<Page> => {
    const { graph, storyboard } = orThrow(parseExplain(block(mark)), "the block");
    return openPage(browser, server.url, {
      graph,
      storyboard,
      layout: orThrow(await layoutGraph(graph, {}), "the layout"),
      config: DEFAULT_CONFIG,
      mode: "light",
    });
  };

  /** Which arrows can be seen at each tenth of a second of the first step, and how long each line is. */
  const drawnOver = (page: Page) =>
    page.evaluate(() => {
      const { __seek } = window as unknown as { __seek: (t: number) => void };
      return Array.from({ length: 80 }, (_, i) => {
        __seek(i / 10);
        return [...document.querySelectorAll<SVGGElement>(".edge")].map((edge) =>
          edge.getAttribute("visibility") === "visible"
            ? (edge.querySelector<SVGPolylineElement>(".edge-line")?.getTotalLength() ?? 0)
            : 0,
        );
      });
    });

  it("draws them at the same moments, where unmarked arrows wait for each other", async () => {
    const page = await open(" [together]");
    const together = await drawnOver(page);
    await page.close();
    const whole = together.at(-1) ?? [];
    expect(whole).toHaveLength(4);
    const partly = together.filter((lengths) =>
      lengths.every((l, i) => l > 0 && l < (whole[i] ?? 0) * 0.99),
    );
    expect(partly.length).toBeGreaterThan(4);
    for (const lengths of together) {
      const seen = lengths.filter((l) => l > 0).length;
      expect([0, 4]).toContain(seen);
      const shares = lengths.map((l, i) => l / (whole[i] ?? 1));
      expect(Math.max(...shares) - Math.min(...shares)).toBeLessThan(0.02);
    }

    const apart = await open("");
    const oneByOne = await drawnOver(apart);
    await apart.close();
    expect(oneByOne.some((lengths) => lengths.filter((l) => l > 0).length === 1)).toBe(true);
  }, 60_000);

  it("keeps their labels clear of each other and of the boxes", async () => {
    const page = await open(" [together]");
    const { labels, boxes } = await page.evaluate(() => {
      const { __seek } = window as unknown as { __seek: (t: number) => void };
      __seek(2.2);
      const rects = (selector: string) =>
        [...document.querySelectorAll<SVGGElement>(selector)].map((el) => {
          const { left, right, top, bottom } = el.getBoundingClientRect();
          return { left, right, top, bottom, opacity: Number(el.getAttribute("opacity") ?? 1) };
        });
      return { labels: rects(".edge-label"), boxes: rects(".node-name") };
    });
    await page.close();
    expect(labels).toHaveLength(4);
    expect(labels.every((l) => l.opacity === 1)).toBe(true);
    const overlaps = labels.flatMap((a, i) =>
      [...labels.slice(i + 1), ...boxes].filter(
        (b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom,
      ),
    );
    expect(overlaps).toEqual([]);
  }, 60_000);

  it("starts a node, an arrow, a callout and a badge at the same moment (decision 127)", async () => {
    const block = (mark: string) =>
      [
        "title: Mixed",
        "Shop: service",
        "Stock: database",
        "# Calls",
        "nodes: Shop, Stock",
        "- The shop asks.",
        "  show Stock",
        `  Shop -> Stock: Ask${mark}`,
        `  callout Stock: New | It holds the stock.${mark}`,
        `  badge Shop: open${mark}`,
        "- It answers.",
        "- Done.",
      ].join("\n");
    /** When each is first seen, in tenths of a second. */
    const firstSeen = async (mark: string) => {
      const page = await open(mark, block);
      const seen = await page.evaluate(() => {
        const { __seek } = window as unknown as { __seek: (t: number) => void };
        const shown = (selector: string) => {
          const el = document.querySelector(selector);
          if (!el) return false;
          const { opacity, visibility } = getComputedStyle(el);
          return (
            visibility === "visible" &&
            Number(opacity) > 0 &&
            Number(el.getAttribute("opacity") ?? 1) > 0
          );
        };
        const all = ['.node[data-id$="stock"]', ".edge", ".callout", ".badge"];
        const first = all.map(() => -1);
        for (let i = 0; i < 100; i++) {
          __seek(i / 10);
          all.forEach((selector, k) => {
            if (first[k] === -1 && shown(selector)) first[k] = i;
          });
        }
        return first;
      });
      await page.close();
      return seen;
    };
    const together = await firstSeen(" [together]");
    expect(Math.min(...together)).toBeGreaterThan(0);
    expect(Math.max(...together) - Math.min(...together)).toBeLessThanOrEqual(1);
    const apart = await firstSeen("");
    expect(apart).toEqual([...apart].sort((a, b) => a - b));
    expect(new Set(apart).size).toBe(4);
  }, 60_000);
});
