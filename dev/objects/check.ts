import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1260, height: 920 } });
  page.setDefaultTimeout(5000);
  const errors: Error[] = [];
  page.on("pageerror", (err) => errors.push(err));
  await page.goto(new URL("../../shots/objects.html", import.meta.url).href);
  await page.evaluate(() => document.fonts.ready);
  const cards = page.locator("article svg .node");
  assert.equal(await cards.count(), 16);
  for (const kind of ["actor", "service", "database", "queue", "document", "decision", "external"])
    assert.equal(await page.locator(`article .kind-${kind}`).count(), kind === "service" ? 10 : 1);
  await page.locator("section").screenshot({ path: "shots/library.png" });
  const pictures = new Set();
  for (const drawing of await page.locator("article svg:has(.kind-service)").all()) {
    const picture = await drawing.screenshot();
    pictures.add(picture.toString("base64"));
  }
  assert.equal(pictures.size, 10, "Service drawings should differ even without their names");
  await page.evaluate(() => window.scrollTo(0, 0));
  const scene = page.locator("#scene");
  await page.getByRole("button", { name: "Pause" }).click();
  assert.ok(
    await scene
      .locator(".node-name")
      .evaluateAll(
        (tags) =>
          tags.length === 3 &&
          tags.every(
            (tag) =>
              getComputedStyle(tag.querySelector("text") ?? tag).fill !==
              getComputedStyle(tag.querySelector("rect") ?? tag).fill,
          ),
      ),
  );
  const receiver = () =>
    scene
      .locator(".receiver")
      .evaluate((el) => el.getBoundingClientRect().x + el.getBoundingClientRect().width / 2);
  const right = await receiver();
  await page.getByRole("button", { name: "Reply" }).click();
  assert.ok((await receiver()) < right);
  await page.locator("#flow").selectOption("arrow");
  assert.equal(await scene.locator(".edge-arrow").count(), 1);
  await page.locator("#flow").selectOption("line");
  assert.equal(await scene.locator(".edge-arrow").count(), 0);
  await page.locator("#flow").selectOption("pulse");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Still", exact: true }).waitFor();
  assert.equal(await scene.locator(".receiver").count(), 1);
  await scene.screenshot({ path: "shots/still-reply.png" });
  await page.getByRole("button", { name: "Request" }).click();
  await scene.screenshot({ path: "shots/still-request.png" });
  assert.ok(Math.abs((await receiver()) - right) < 1);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByRole("button", { name: "Request" }).click();
  await page.locator("#time").fill("610");
  await page.screenshot({ path: "shots/preview.png", fullPage: true });
  assert.equal(await scene.locator(".edges circle[stroke='var(--surface)']").count(), 0);
  const pulseX = () =>
    scene.locator(".edges .pulse-core").evaluate((el) => {
      const line = el.closest("svg")?.querySelector(".edges polyline");
      if (!line) throw Error("Missing line");
      if (Number(el.getAttribute("stroke-width")) > Number(line.getAttribute("stroke-width")))
        throw Error("Pulse exceeds line width");
      const r = el.getBoundingClientRect();
      return r.left + r.width / 2;
    });
  await scene.screenshot({ path: "shots/glow.png" });
  const at61 = await pulseX();
  await page.locator("#time").fill("440");
  assert.ok((await pulseX()) < at61);
  await page.getByRole("button", { name: "Reply" }).click();
  const earlyReply = await pulseX();
  await page.locator("#time").fill("610");
  assert.ok((await pulseX()) < earlyReply);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction(
    () => document.querySelector<HTMLInputElement>("#time")?.value !== "610",
  );
  await page.getByRole("button", { name: "Pause" }).click();
  await page.locator("#time").fill("610");
  await page.locator("#names").uncheck();
  assert.equal(await scene.locator(".node-name:visible").count(), 0);
  await page.locator("#names").check();
  await page.locator("#dark").click();
  await page.selectOption("#example", "approval");
  await scene.screenshot({ path: "shots/dark-reply.png" });
  await page.selectOption("#angle", "50");
  await page.locator("section").screenshot({ path: "shots/library-dark.png" });
  await page.locator("#dark").click();
  for (const example of ["alerts", "approval", "delivery", "checkout", "lookup"]) {
    await page.selectOption("#example", example);
    for (const theme of ["light", "dark"]) {
      if (
        ((await page.locator("#dark").getAttribute("aria-pressed")) === "true") !==
        (theme === "dark")
      )
        await page.locator("#dark").click();
      for (const base of ["tile", "bare", "box"]) {
        await page.selectOption("#base", base);
        for (const angle of ["25", "30", "50"]) {
          await page.selectOption("#angle", angle);
          for (const path of ["bent", "front", "short"]) {
            await page.selectOption("#path", path);
            for (const direction of ["Request", "Reply"]) {
              await page.getByRole("button", { name: direction }).evaluate((el) => {
                if (el instanceof HTMLButtonElement) el.click();
                else throw Error("Missing button");
              });
              const clear = await scene.locator(".receiver").evaluate((e) => {
                if (!(e instanceof SVGCircleElement)) throw Error("No receiver");
                const m = e.getScreenCTM();
                if (!m) throw Error("No camera");
                for (let i = 0; i < 32; i++) {
                  const a = (i * Math.PI) / 16;
                  const { x, y } = new DOMPoint(
                    Number(e.getAttribute("cx")) + 17 * Math.cos(a),
                    Number(e.getAttribute("cy")) + 17 * Math.sin(a),
                  ).matrixTransform(m);
                  if (document.elementsFromPoint(x, y).some((el) => el.closest(".node")))
                    return false;
                }
                return true;
              });
              assert.ok(clear, [example, base, angle, path, direction].join(" "));
              const cuts = await page.locator("svg .node, .receiver").evaluateAll((els) =>
                els
                  .filter((el) => {
                    const r = el.getBoundingClientRect(),
                      b = el.closest("svg")?.getBoundingClientRect();
                    if (!b) return true;
                    return r.x < b.x || r.y < b.y || r.right > b.right || r.bottom > b.bottom;
                  })
                  .map((e) => e.getAttribute("class")),
              );
              assert.deepEqual(cuts, [], [base, angle, path].join(" "));
            }
          }
        }
      }
    }
  }
  assert.deepEqual(errors, []);
  await page.setViewportSize({ width: 375, height: 780 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
} finally {
  await browser.close();
}
