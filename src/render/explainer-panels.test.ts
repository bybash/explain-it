import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser, Locator, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasChrome } from "./chrome.testing.ts";
import { explainerData, explainerHtml } from "./explainer.ts";
import { loadProject } from "./load.ts";
import { buildExplainerPage } from "./page.ts";
import { launchBrowser } from "./render.ts";

type Box = { x: number; y: number; width: number; height: number };

const boxOf = async (at: Locator): Promise<Box> => {
  const box = await at.boundingBox();
  if (!box) throw new Error("not on screen");
  return box;
};
const meets = (a: Box, b: Box) =>
  a.x < b.x + b.width - 1 &&
  b.x < a.x + a.width - 1 &&
  a.y < b.y + b.height - 1 &&
  b.y < a.y + a.height - 1;

describe.skipIf(!hasChrome)("what opens at the player (Chrome, decision 119)", () => {
  const dir = mkdtempSync(join(tmpdir(), "explain-it-panels-"));
  const file = join(dir, "explainer.html");
  const vertical = join(dir, "vertical.html");
  const unbranded = join(dir, "unbranded.html");
  const coded = join(dir, "coded.html");
  const errors: string[] = [];
  let browser: Browser;

  beforeAll(async () => {
    const loaded = await loadProject(
      new URL("../../examples/oauth-login/", import.meta.url).pathname,
    );
    if (!loaded.ok) throw new Error("the example does not load");
    const project = loaded.value;
    const said = "Checks the password and asks for consent. It sends back a one-time code.";
    const nodes = Object.fromEntries(project.graph.nodes.map(({ id }) => [id, said]));
    const [page, data] = await Promise.all([
      buildExplainerPage(),
      explainerData({ ...project, notes: { version: 1, nodes } }, "light"),
    ]);
    const { config } = project;
    writeFileSync(file, explainerHtml(page, data));
    writeFileSync(
      vertical,
      explainerHtml(page, {
        ...data,
        config: { ...config, output: { ...config.output, format: "vertical" } },
      }),
    );
    // With no logo of the project's own, the made-with mark has the top-right corner (decision 117).
    const { logo: _, ...plain } = config;
    const { logo: _images, ...bare } = project;
    const tall = { ...plain, output: { ...plain.output, format: "vertical" as const } };
    const own = { ...bare, config: tall, notes: { version: 1 as const, nodes } };
    writeFileSync(unbranded, explainerHtml(page, await explainerData(own, "light")));
    const long =
      "authorize(request: AuthorizeRequest, session?: Session): Promise<AuthorizationCode>";
    const notes = {
      version: 1 as const,
      nodes,
      code: {
        idp: [
          { class: "IdentityProvider", signature: long },
          { class: "IdentityProvider", signature: "ping(): void" },
          { signature: "verify(token: string): Claims" },
        ],
        browser: [{ signature: "<img src=x onerror=alert(1)>" }],
        authorize: [{ class: "OAuthClient", signature: long }],
      },
      status: {
        idp: "proposed" as const,
        browser: "changed" as const,
        authorize: "proposed" as const,
      },
    };
    writeFileSync(coded, explainerHtml(page, await explainerData({ ...project, notes }, "light")));
    browser = await launchBrowser();
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
    rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  const open = async (width: number, height: number, step = 4, at = file): Promise<Page> => {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${pathToFileURL(at).href}#step=${step}`);
    await page.waitForSelector("body[data-ready]");
    return page;
  };
  const idp = (page: Page) =>
    page.locator('.scene-layer[data-scene="sign_in"] .node[data-id="idp"]');
  const details = (page: Page) => page.locator(".part-details");
  const transcript = (page: Page) => page.locator(".transcript");
  const toggle = (page: Page) => page.locator(".controls .open-transcript");
  const count = (page: Page) => page.locator(".count").textContent();

  it("opens a box's details at the box, over no words, and the player keeps its size", async () => {
    const page = await open(1300, 900);
    const before = await boxOf(page.locator(".player"));
    // Every box of every step, opened in the page itself, as a browser test of each click takes minutes.
    const shown = await page.evaluate(async () => {
      const seen = (el: Element) => el.checkVisibility({ opacityProperty: true });
      const panel = document.querySelector<HTMLElement>(".part-details");
      const next = document.querySelector<HTMLButtonElement>(".controls .next");
      const stage = document.querySelector(".viewport");
      if (!panel || !next || !stage) throw new Error("no page");
      const all: { at: string; place: string; inside: boolean; far: number; over: string[] }[] = [];
      for (;;) {
        for (const node of document.querySelectorAll(".scene-layer .node")) {
          if (!seen(node)) continue;
          node.dispatchEvent(new MouseEvent("click", { bubbles: true }));
          const [a, s, n] = [panel, stage, node].map((el) => el.getBoundingClientRect());
          if (!a || !s || !n) throw new Error("no boxes");
          const over = [...document.querySelectorAll(".overlay, .subtitle > span")].filter((el) => {
            const b = el.getBoundingClientRect();
            return (
              seen(el) &&
              a.left < b.right &&
              b.left < a.right &&
              a.top < b.bottom &&
              b.top < a.bottom
            );
          });
          all.push({
            at: `${document.querySelector(".count")?.textContent} ${node.getAttribute("data-id")}`,
            place: panel.dataset.place ?? "",
            inside:
              a.left >= s.left && a.right <= s.right && a.top >= s.top && a.bottom <= s.bottom,
            far: Math.hypot(
              Math.max(n.left - a.right, a.left - n.right, 0),
              Math.max(n.top - a.bottom, a.top - n.bottom, 0),
            ),
            over: over.map((el) => el.className),
          });
        }
        if (next.disabled) return all;
        next.click();
        await new Promise(requestAnimationFrame);
      }
    });
    expect(shown.length).toBeGreaterThan(30);
    expect(shown.filter((one) => one.place !== "box")).toEqual([]);
    // Over a callout alone, and only one the step keeps at rest where there is no spot off it (decision 126).
    const overWords = (one: (typeof shown)[number]) =>
      one.over.some((name) => !name.includes("callout"));
    expect(shown.filter((one) => !one.inside || one.far > 90 || overWords(one))).toEqual([]);
    // Rare: only a box with something on every side.
    expect(shown.filter((one) => one.over.length > 0).length).toBeLessThanOrEqual(2);
    expect(await boxOf(page.locator(".player"))).toEqual(before);
    expect(errors).toEqual([]);
    await page.close();
  }, 60_000);

  it("keeps the details off the made-with mark in the stage's corner", async () => {
    const page = await open(1024, 640, 5, unbranded);
    const mark = page.locator(".made-with");
    await mark.waitFor();
    for (const id of ["browser", "app"]) {
      await page.evaluate((node) => {
        const at = [...document.querySelectorAll(`.scene-layer .node[data-id="${node}"]`)].find(
          (el) => el.checkVisibility({ opacityProperty: true }),
        );
        at?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      }, id);
      expect(await details(page).getAttribute("data-place")).toBe("box");
      expect(meets(await boxOf(details(page)), await boxOf(mark))).toBe(false);
    }
    await page.close();
  }, 60_000);

  it("closes the details on a click on the picture itself, not on one in them", async () => {
    const page = await open(1300, 900);
    await idp(page).click();
    await details(page).locator(".part-note").click();
    expect(await details(page).isVisible()).toBe(true);
    await page.locator(".viewport").click({ position: { x: 6, y: 6 } });
    expect(await details(page).isVisible()).toBe(false);
    await page.close();
  }, 60_000);

  it("hides the details while their box is not on screen, and brings them back with it", async () => {
    const page = await open(1300, 900);
    await idp(page).click();
    // The opening card has no boxes.
    for (let i = 0; i < 3; i += 1) await page.keyboard.press("ArrowLeft");
    expect(await count(page)).toMatch(/^1 \//);
    expect(await details(page).isVisible()).toBe(false);
    for (let i = 0; i < 3; i += 1) await page.keyboard.press("ArrowRight");
    expect(await details(page).isVisible()).toBe(true);
    await page.close();
  }, 60_000);

  it("never moves the details while their box moves, as a playing scene pans", async () => {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    await page.goto(`${pathToFileURL(file).href}#step=4`);
    await page.waitForSelector("body[data-ready]");
    await idp(page).click();
    await page.locator(".controls .play").click();
    const { chased, panned } = await page.evaluate(async () => {
      const panel = document.querySelector<HTMLElement>(".part-details");
      if (!panel) throw new Error("no details");
      const at = (el: Element | undefined) => {
        const r = el?.getBoundingClientRect();
        return r && `${r.x.toFixed(1)} ${r.y.toFixed(1)}`;
      };
      const seen = (el: Element) => el.checkVisibility({ visibilityProperty: true });
      let was: { box: string | undefined; panel: string | undefined } | undefined;
      const found = { chased: 0, panned: 0 };
      for (const end = performance.now() + 9000; performance.now() < end; ) {
        await new Promise(requestAnimationFrame);
        const box = [...document.querySelectorAll(".node.chosen")].find((el) =>
          el.checkVisibility({ opacityProperty: true }),
        );
        const now = { box: at(box), panel: seen(panel) ? at(panel) : undefined };
        if (now.box && was?.box && now.box !== was.box) {
          found.panned += 1;
          if (now.panel && was.panel && now.panel !== was.panel) found.chased += 1;
        }
        was = now;
      }
      return found;
    });
    expect(panned).toBeGreaterThan(10);
    expect(chased).toBe(0);
    await page.close();
  }, 60_000);

  it("keeps the details on screen when Play is pressed, and when another box is opened as it plays", async () => {
    const at = async (width: number, height: number, step: number, id: string) => {
      const page = await browser.newPage({ viewport: { width, height } });
      await page.goto(`${pathToFileURL(file).href}#step=${step}`);
      await page.waitForSelector("body[data-ready]");
      // In the page, in one go: each click and what is shown right after it, before the scene moves on.
      const shown = await page.evaluate(async (id) => {
        const panel = document.querySelector<HTMLElement>(".part-details");
        if (!panel) throw new Error("no details");
        const click = (selector: string) =>
          [...document.querySelectorAll(selector)]
            .find((el) => el.checkVisibility({ opacityProperty: true }))
            ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        const now = () => ({
          place: panel.dataset.place,
          seen: panel.checkVisibility({ visibilityProperty: true }),
          focus: document.activeElement?.className,
        });
        click(`.scene-layer .node[data-id="${id}"]`);
        const first = now();
        click(".controls .play");
        for (let i = 0; i < 3; i += 1) await new Promise(requestAnimationFrame);
        const playing = now();
        click('.scene-layer .node[data-id="app"]');
        return { first, playing, second: now() };
      }, id);
      await page.close();
      return shown;
    };
    const close = "icon close-part";
    const roomy = await at(1300, 900, 4, "idp");
    expect(roomy.second).toEqual({ place: "box", seen: true, focus: close });
    // This stage is wide enough, but has no spot left: they are under the player, and stay there.
    const { first, playing, second } = await at(1024, 640, 10, "browser");
    expect(first).toEqual({ place: "under", seen: true, focus: close });
    expect(playing).toEqual(first);
    expect(second.seen).toBe(true);
  }, 60_000);

  it("keeps the step in view and the panels in place through a resize, the theme and presenting", async () => {
    const page = await open(1300, 1100, 9);
    await toggle(page).click();
    const inView = async () => {
      const here = await boxOf(transcript(page).locator('[aria-current="step"]'));
      const list = await boxOf(transcript(page));
      return here.x >= list.x && here.x + here.width <= list.x + list.width;
    };
    expect(await inView()).toBe(true);
    await page.setViewportSize({ width: 390, height: 1100 });
    await expect.poll(inView).toBe(true);
    await page.setViewportSize({ width: 1300, height: 1100 });
    await page.evaluate(() => {
      [...document.querySelectorAll(".scene-layer .node")]
        .find((el) => el.checkVisibility({ opacityProperty: true }))
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await expect.poll(() => details(page).getAttribute("data-place")).toBe("box");
    const colour = () => details(page).evaluate((el) => getComputedStyle(el).borderTopColor);
    const light = await colour();
    await page.locator(".controls .mode").click();
    await expect.poll(colour).not.toBe(light);
    expect(await details(page).isVisible()).toBe(true);
    await page.evaluate(() => document.body.classList.add("presenting"));
    expect(await details(page).isVisible()).toBe(false);
    expect(await transcript(page).isVisible()).toBe(false);
    await page.evaluate(() => document.body.classList.remove("presenting"));
    expect(await details(page).isVisible()).toBe(true);
    expect(errors).toEqual([]);
    await page.close();
  }, 60_000);

  it("opens an edge's details at it by keyboard, over no words", async () => {
    const page = await open(1300, 900, 3);
    await page.locator('.scene-layer[data-scene="sign_in"] .edge[data-id="sign_in/login"]').focus();
    await page.keyboard.press("Enter");
    expect(await details(page).getAttribute("data-place")).toBe("box");
    expect(meets(await boxOf(details(page)), await boxOf(page.locator(".subtitle > span")))).toBe(
      false,
    );
    await page.close();
  }, 60_000);

  it("opens and closes the transcript and the details each on its own, by Escape too", async () => {
    for (const [width, height] of [
      [1300, 1100],
      [1536, 760],
    ] as const) {
      const page = await open(width, height);
      await idp(page).click();
      await toggle(page).click();
      expect(await details(page).isVisible()).toBe(true);
      expect(await transcript(page).isVisible()).toBe(true);
      expect(meets(await boxOf(details(page)), await boxOf(transcript(page)))).toBe(false);
      // Opening the transcript put the focus in it.
      await page.keyboard.press("Escape");
      expect(await transcript(page).isVisible()).toBe(false);
      expect(await details(page).isVisible()).toBe(true);
      await toggle(page).click();
      await page.locator(".close-part").focus();
      await page.keyboard.press("Escape");
      expect(await details(page).isVisible()).toBe(false);
      expect(await transcript(page).isVisible()).toBe(true);
      await page.close();
    }
    expect(errors).toEqual([]);
  }, 60_000);

  it("puts the transcript under the player as one row, left to right, with the step in view", async () => {
    const page = await open(1300, 1100, 1);
    const before = await boxOf(page.locator(".player .viewport"));
    await toggle(page).click();
    expect(await transcript(page).getAttribute("data-place")).toBe("under");
    const items = await transcript(page)
      .locator("li")
      .evaluateAll((all) => all.map((li) => li.getBoundingClientRect().toJSON() as DOMRect));
    items.slice(1).forEach((item, i) => {
      expect(item.top).toBe(items[0]?.top);
      expect(item.left).toBeGreaterThanOrEqual(items[i]?.right ?? Number.NaN);
    });
    const after = await boxOf(page.locator(".player .viewport"));
    expect([after.width, after.height]).toEqual([before.width, before.height]);
    const panel = await boxOf(transcript(page));
    expect(panel.y).toBeGreaterThan(after.y + after.height);
    expect(panel.y + panel.height).toBeLessThanOrEqual(1100);
    for (let step = 1; step <= items.length; step += 1) {
      const here = await boxOf(transcript(page).locator('[aria-current="step"]'));
      expect(here.x).toBeGreaterThanOrEqual(panel.x);
      expect(here.x + here.width).toBeLessThanOrEqual(panel.x + panel.width);
      await page.keyboard.press("ArrowRight");
    }
    await page.close();
  }, 60_000);

  it("puts it beside a player as tall as the window, else over the stage and above the spoken line", async () => {
    const wide = await open(1700, 760);
    const before = await boxOf(wide.locator(".viewport"));
    await toggle(wide).click();
    expect(await transcript(wide).getAttribute("data-place")).toBe("beside");
    const [stage, list] = [await boxOf(wide.locator(".viewport")), await boxOf(transcript(wide))];
    expect([stage.width, stage.height]).toEqual([before.width, before.height]);
    expect(list.x).toBeGreaterThan(stage.x + stage.width);
    expect(list.x + list.width).toBeLessThanOrEqual(1700);
    expect(stage.x).toBeGreaterThanOrEqual(0);
    await wide.close();

    const full = await open(1300, 850);
    await toggle(full).click();
    expect(await transcript(full).getAttribute("data-place")).toBe("over");
    const line = await boxOf(full.locator(".subtitle > span"));
    const over = await boxOf(transcript(full));
    expect(over.y + over.height).toBeLessThanOrEqual(line.y);
    // On a card no line is spoken: the list is as tall, for the steps that have one.
    for (let i = 0; i < 3; i += 1) await full.keyboard.press("ArrowLeft");
    await toggle(full).click();
    await toggle(full).click();
    expect((await boxOf(transcript(full))).height).toBe(over.height);
    await full.close();
  }, 60_000);

  it("opens both under the player on a phone, at the page's width", async () => {
    const page = await open(390, 720);
    await idp(page).click();
    await toggle(page).click();
    const player = await boxOf(page.locator(".player"));
    for (const panel of [details(page), transcript(page)]) {
      expect(await panel.getAttribute("data-place")).toBe("under");
      const box = await boxOf(panel);
      expect(box.width).toBeCloseTo(player.width, 0);
      expect(box.y).toBeGreaterThan((await boxOf(page.locator(".controls"))).y);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await page.close();
  }, 60_000);

  it("uses the empty window beside a vertical video", async () => {
    const page = await open(1300, 900, 4, vertical);
    await idp(page).click();
    expect(await details(page).getAttribute("data-place")).toBe("box");
    const box = await boxOf(details(page));
    expect(box.y + box.height).toBeLessThanOrEqual(900);
    await toggle(page).click();
    expect(await transcript(page).getAttribute("data-place")).toBe("beside");
    expect(meets(await boxOf(details(page)), await boxOf(transcript(page)))).toBe(false);
    expect(errors).toEqual([]);
    await page.close();
  }, 60_000);

  describe("the code behind a box (decision 122)", () => {
    const code = (page: Page) => details(page).locator(".part-code");
    const more = (page: Page) => code(page).getByRole("button", { name: "Show the whole" });
    const status = (page: Page) => details(page).locator(".part-status");
    const heightOf = async (at: Locator) => (await boxOf(at)).height;

    it("says a proposed box's functions are suggested, each with its class, and nothing on a box with none", async () => {
      const page = await open(1300, 900, 4, coded);
      await idp(page).click();
      expect(await status(page).textContent()).toBe("Proposed");
      // The picture says it too, without a click (decision 131).
      expect(await idp(page).locator(".tag-status").textContent()).toBe("Proposed");
      expect(await code(page).locator("h3").textContent()).toBe("Suggested code IdentityProvider");
      expect(await code(page).locator("li").allTextContents()).toEqual([
        expect.stringMatching(/^authorize\(/),
        "ping(): void",
        expect.stringMatching(/^In no class\s*verify\(token: string\): Claims$/),
      ]);
      const at = (id: string) =>
        page.locator(`.scene-layer[data-scene="sign_in"] .node[data-id="${id}"]`);
      await at("browser").dispatchEvent("click");
      expect(await status(page).textContent()).toBe("Changed");
      expect((await code(page).locator("h3").textContent())?.trim()).toBe("Code");
      // Words of the page's, never markup.
      expect(await code(page).locator("code").textContent()).toBe("<img src=x onerror=alert(1)>");
      await at("app").dispatchEvent("click");
      expect(await status(page).isVisible()).toBe(false);
      expect(await code(page).isVisible()).toBe(false);
      expect(errors).toEqual([]);
      await page.close();
    }, 60_000);

    it("says the same of an arrow, in its details and on its label (decision 132)", async () => {
      const page = await open(1300, 900, 4, coded);
      const arrow = page.locator('.scene-layer[data-scene="sign_in"] .edge[data-id$="/authorize"]');
      await arrow.dispatchEvent("click");
      expect(await details(page).locator(".part-what").textContent()).toMatch(/^From /);
      expect(await status(page).textContent()).toBe("Proposed");
      expect(await code(page).locator("h3").textContent()).toBe("Suggested code OAuthClient");
      expect(await more(page).count()).toBe(1);
      const label = page.locator(
        '.scene-layer[data-scene="sign_in"] .edge-label[data-id$="/authorize"]',
      );
      expect(await label.locator(".tag-status").textContent()).toBe("Proposed");
      // Round ends would close the gaps.
      const line = arrow.locator(".edge-dashed");
      expect(await line.evaluate((el) => getComputedStyle(el).strokeLinecap)).toBe("butt");
      // Another arrow has neither.
      expect(await page.locator(".edge-dashed").count()).toBe(
        await page.locator('.edge[data-id$="/authorize"]').count(),
      );
      expect(errors).toEqual([]);
      await page.close();
    }, 60_000);

    it.each([
      ["an arrow", "at it", 1300, 900, '.edge[data-id$="/authorize"]'],
      ["an arrow", "on a small stage", 1000, 700, '.edge[data-id$="/authorize"]'],
      ["an arrow", "on a phone", 390, 800, '.edge[data-id$="/authorize"]'],
      ["a box", "at it", 1300, 900, '.node[data-id="idp"]'],
      ["a box", "on a small stage", 1000, 700, '.node[data-id="idp"]'],
    ])(
      "says what %s is on a line of its own, clear of its name and status, %s",
      async (_, _where, width, height, part) => {
        const page = await open(width, height, 4, coded);
        await page.locator(`.scene-layer[data-scene="sign_in"] ${part}`).dispatchEvent("click");
        const header = (at: string) => boxOf(details(page).locator(at));
        const name = await header("h2");
        const what = await header(".part-what");
        const beside = [await header(".part-status"), await header(".close-part")];
        expect(what.y).toBeGreaterThanOrEqual(name.y + name.height);
        // One line, not a word on each.
        expect(what.height).toBeLessThan(24);
        for (const other of beside) {
          expect(meets(what, other)).toBe(false);
          expect(other.y).toBeLessThan(name.y + name.height);
        }
        expect(errors).toEqual([]);
        await page.close();
      },
      60_000,
    );

    it.each([
      ["at the box", 1300, 900],
      ["on a phone", 390, 800],
    ])(
      "trims a long signature to a line, and opens it by a click and by the keyboard, %s",
      async (_, width, height) => {
        const page = await open(width, height, 4, coded);
        await idp(page).dispatchEvent("click");
        const signature = code(page).locator("code").first();
        const line = await heightOf(signature);
        expect(line).toBeLessThan(24);
        // Only the trimmed one has a button.
        expect(await more(page).count()).toBe(1);
        await signature.click();
        expect(await more(page).getAttribute("aria-expanded")).toBe("true");
        expect(await heightOf(signature)).toBeGreaterThan(line * 1.9);
        await signature.click();
        expect(await heightOf(signature)).toBe(line);
        await more(page).focus();
        await page.keyboard.press("Enter");
        expect(await heightOf(signature)).toBeGreaterThan(line * 1.9);
        expect(await more(page).evaluate((el) => el === document.activeElement)).toBe(true);
        await page.keyboard.press("Enter");
        expect(await heightOf(signature)).toBe(line);
        // A step to the same box leaves it open.
        await page.keyboard.press("Escape");
        await page.close();
      },
      60_000,
    );

    it.each([
      [1300, 900],
      [1024, 640],
      [390, 800],
    ])(
      "keeps an opened signature open from step to step and in the dark, and the details off the words, at %i×%i",
      async (width, height) => {
        const page = await open(width, height, 4, coded);
        await idp(page).dispatchEvent("click");
        await more(page).click();
        const spoken = page.locator(".subtitle > span");
        const holds = async () => {
          expect(await more(page).getAttribute("aria-expanded")).toBe("true");
          const at = await boxOf(details(page));
          const stage = await boxOf(page.locator(".viewport"));
          if ((await details(page).getAttribute("data-place")) === "under")
            expect(at.y).toBeGreaterThanOrEqual(stage.y + stage.height);
          else {
            expect(at.y).toBeGreaterThanOrEqual(stage.y);
            expect(at.y + at.height).toBeLessThanOrEqual(stage.y + stage.height);
            expect(meets(at, await boxOf(spoken))).toBe(false);
          }
        };
        await holds();
        await page.keyboard.press("ArrowRight");
        await holds();
        await page.locator(".mode").click();
        await expect.poll(() => page.locator(".mode").isEnabled()).toBe(true);
        await holds();
        await page.close();
      },
      60_000,
    );

    it("never hides the details as a signature is opened while a step plays", async () => {
      const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
      await page.goto(`${pathToFileURL(coded).href}#step=3`);
      await page.waitForSelector("body[data-ready]");
      await page.keyboard.press("ArrowRight");
      await page.locator("body[data-playing]").waitFor();
      await idp(page).dispatchEvent("click");
      await more(page).dispatchEvent("click");
      expect(await details(page).isVisible()).toBe(true);
      expect(await more(page).getAttribute("aria-expanded")).toBe("true");
      await page.close();
    }, 60_000);
  });
});
