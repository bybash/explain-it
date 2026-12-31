import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { copyExample } from "./example.testing.ts";
import { reachRender } from "./gates.ts";

let dir: string;
beforeEach(() => {
  dir = join(mkdtempSync(join(tmpdir(), "explain-it-gates-")), "oauth");
  copyExample(dirname(dir), "oauth");
});
afterEach(() => rmSync(dirname(dir), { recursive: true, force: true }));

const gateIn = () => JSON.parse(readFileSync(join(dir, "project.json"), "utf8")).gate;
const at = (gate: string) =>
  writeFileSync(
    join(dir, "project.json"),
    JSON.stringify({ ...JSON.parse(readFileSync(join(dir, "project.json"), "utf8")), gate }),
  );

describe("reachRender", () => {
  it("moves a project folder anywhere to Render, as `openexplain render <folder>` does after its render", async () => {
    at("style");
    expect(await reachRender(dirname(dir), basename(dir), new Date())).toBe(true);
    expect(gateIn()).toBe("render");
  });

  it("never moves one back, and leaves a folder that is no project alone", async () => {
    at("render");
    expect(await reachRender(dirname(dir), basename(dir), new Date())).toBe(false);
    expect(await reachRender(dirname(dir), "Not A Slug", new Date())).toBe(false);
  });
});
