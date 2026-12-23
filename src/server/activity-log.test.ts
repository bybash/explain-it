import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fakeMix } from "../audio/fake-mix.testing.ts";
import { fakeTts } from "../audio/fake-tts.testing.ts";
import type { RenderRun } from "../render/queue.ts";
import { createApp } from "./app.ts";
import { copyExample } from "./example.testing.ts";
import { settingsStore } from "./settings.ts";

let projectsDir: string;
let app: ReturnType<typeof createApp>;
let lines: string[];
let finish: () => void;

/** A render that runs its steps, then waits for the test to let it finish. */
const render: RenderRun = (_request, { onStep, onFolder }) =>
  new Promise((resolve) => {
    onStep({ step: "mix" });
    onFolder("2026-12-07T10-00-00.000Z");
    finish = () => resolve([]);
  });

beforeEach(() => {
  projectsDir = mkdtempSync(join(tmpdir(), "explain-it-activity-"));
  copyExample(projectsDir, "oauth");
  lines = [];
  app = createApp({
    projectsDir,
    now: () => new Date(2026, 11, 7, 10, 0, 0),
    tts: fakeTts().tts,
    renderRun: render,
    missingRenderTools: async () => [],
    mixSoundtrack: fakeMix().mix,
    runChecks: async () => {
      throw new Error("not checking");
    },
    settings: settingsStore({ envFile: join(projectsDir, ".env"), environment: {} }),
    log: (line) => lines.push(line),
  });
});
afterEach(() => rmSync(projectsDir, { recursive: true, force: true }));

const post = (path: string, body: unknown) =>
  app.request(`http://127.0.0.1:3000${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify(body),
  });
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("what the app says in its terminal (6.15)", () => {
  it("says a project was made and a gate approved, each with the time", async () => {
    const made = await (await post("/api/projects", { name: "Checkout" })).json();
    const file = join(projectsDir, "oauth", "project.json");
    writeFileSync(
      file,
      JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), gate: "graph" }),
    );
    await post("/api/projects/oauth/approve", { gate: "graph" });
    expect(lines).toEqual([
      `10:00:00 ${made.slug}: project made in the app`,
      "10:00:00 oauth: graph approved, now at script",
    ]);
  });

  it("says which agent connected over MCP", async () => {
    await post("/mcp", {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "claude-code", version: "2.1.0" },
      },
    });
    expect(lines).toEqual(["10:00:00 claude-code connected over MCP"]);
  });

  it("follows a render from queued to done, with its folder", async () => {
    await post("/api/projects/oauth/renders", {});
    await settle();
    finish();
    await settle();
    expect(lines.filter((line) => line.includes("render") || line.includes("sound"))).toEqual([
      "10:00:00 oauth: render queued",
      "10:00:00 oauth: render started",
      "10:00:00 oauth: mixing the sound",
      `10:00:00 oauth: render done: ${join(projectsDir, "oauth", "out", "2026-12-07T10-00-00.000Z")}`,
    ]);
  });

  it("says the same of a render the agent starts over MCP, and of a tool it calls wrongly", async () => {
    const call = (name: string, args: unknown) =>
      post("/mcp", {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      });
    await call("render", { slug: "oauth", make: "video", voice: "British man" });
    await settle();
    expect(lines).toContain("10:00:00 oauth: render started");
    await call("set_style", { slug: "oauth", config: { font: 7 } });
    expect(lines.at(-1)).toMatch(/^10:00:00 set_style refused: config\.font: /);
  });

  it("says why checks could not run, and what failed on the server, by its first line", async () => {
    await post("/api/projects/oauth/renders", {});
    await settle();
    finish();
    await expect
      .poll(() => lines.find((line) => line.includes("checks")), { timeout: 15_000 })
      // Why depends on how far the checks got on a busy machine: only that it is said matters.
      .toMatch(/^10:00:00 oauth: the checks could not run: \S/);

    // A projects "folder" that is a file breaks listing it: a bug or a broken disk, not the user's input.
    writeFileSync(join(projectsDir, "broken"), "");
    const broken = createApp({
      projectsDir: join(projectsDir, "broken"),
      now: () => new Date(2026, 11, 7, 10, 0, 0),
      tts: fakeTts().tts,
      settings: settingsStore({ envFile: join(projectsDir, ".env"), environment: {} }),
      log: (line) => lines.push(line),
    });
    const failed = await broken.request("http://127.0.0.1:3975/api/projects");
    expect(failed.status).toBe(500);
    expect((await failed.json()).errors[0].message).toContain("terminal");
    expect(lines.at(-1)).toMatch(/^10:00:00 GET \/api\/projects failed: ENOTDIR/);
  }, 30_000);

  it("leaves an HTTP error a route chose as it is, not a server error", async () => {
    const big = await app.request("http://127.0.0.1:3975/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "x".repeat(20 * 1024 * 1024) }),
    });
    expect(big.status).toBe(413);
    expect(lines.filter((line) => line.includes("failed"))).toEqual([]);
  });
});
