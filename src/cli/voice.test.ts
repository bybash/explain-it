import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { voiceCommand } from "./voice.ts";

let cacheDir: string;
let out: string[];
let errors: string[];
beforeEach(() => {
  cacheDir = mkdtempSync(join(tmpdir(), "explain-it-voice-cli-"));
  out = [];
  errors = [];
});
afterEach(() => rmSync(cacheDir, { recursive: true, force: true }));

const run = (...argv: string[]) =>
  voiceCommand(argv, {
    cacheDir,
    fetch: () => Promise.reject(new Error("no network in tests")),
    now: () => new Date("2026-01-01T00:00:00Z"),
    log: (line) => out.push(line),
    error: (line) => errors.push(line),
  });

describe("openexplain voice", () => {
  it("lists no models in an empty cache", async () => {
    expect(await run("list")).toBe(0);
    expect(out).toEqual(["No voice models are installed."]);
  });

  it("shows its usage for anything else, with exit code 2", async () => {
    for (const argv of [[], ["add"], ["remove", "owner/voice"], ["add", "a/b", "c/d"]]) {
      errors = [];
      expect(await run(...argv)).toBe(2);
      expect(errors.join("\n")).toContain("openexplain voice add");
    }
  });

  it("names a model id that is not one, with exit code 1", async () => {
    expect(await run("add", "not-a-model")).toBe(1);
    expect(errors).toEqual(["model: must be a Hugging Face model id such as owner/name"]);
  });
});
