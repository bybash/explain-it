import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dockerfile = readFileSync("Dockerfile", "utf8");
const lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as {
  packages: Record<string, { version?: string }>;
};

describe("the Dockerfile", () => {
  it("installs the headless shell that this playwright-core pins, so the image draws with the tests' Chromium", () => {
    const pinned = /^ARG PLAYWRIGHT_VERSION=(\S+)$/m.exec(dockerfile)?.[1];
    expect(pinned).toBe(lock.packages["node_modules/playwright-core"]?.version);
  });
});
