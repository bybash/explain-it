import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { FACE_PATH, GLOWS } from "./logo.ts";

it("draws the app's and the plugin's icons as one file, with the logo's face and colours", () => {
  const app = readFileSync(new URL("../../web/favicon.svg", import.meta.url), "utf8");
  const plugin = readFileSync(new URL("../../../plugin/assets/logo.svg", import.meta.url), "utf8");
  expect(plugin).toBe(app);
  expect(app).toContain(FACE_PATH);
  for (const { colour, at } of GLOWS)
    expect(app).toContain(`gradientTransform="${at}"><stop stop-color="${colour}"/>`);
});
