import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { changeDefaults, claimOffer, DEFAULTS_FILE, readDefaults } from "./defaults.ts";

let projectsDir: string;
beforeEach(() => {
  projectsDir = mkdtempSync(join(tmpdir(), "explain-it-defaults-"));
});
afterEach(() => rmSync(projectsDir, { recursive: true, force: true }));

it("offers to keep the choices once, however many ask at the same moment", async () => {
  const offers = await Promise.all([1, 2, 3].map(() => claimOffer(projectsDir)));
  expect(offers.filter(Boolean)).toHaveLength(1);
  expect(await claimOffer(projectsDir)).toBe(false);
});

it("offers nothing to a user who said what to make, or whose file does not read", async () => {
  await changeDefaults(projectsDir, { make: "page" });
  expect(await claimOffer(projectsDir)).toBe(false);
  expect(await readDefaults(projectsDir)).toEqual({
    ok: true,
    value: { version: 1, make: "page" },
  });
  writeFileSync(join(projectsDir, DEFAULTS_FILE), "{");
  expect(await claimOffer(projectsDir)).toBe(false);
});
