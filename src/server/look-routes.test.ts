import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fakeTts } from "../audio/fake-tts.testing.ts";
import { createApp } from "./app.ts";
import { copyExample } from "./example.testing.ts";
import { settingsStore } from "./settings.ts";

let projectsDir: string;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  projectsDir = mkdtempSync(join(tmpdir(), "explain-it-look-routes-"));
  copyExample(projectsDir, "oauth");
  app = createApp({
    projectsDir,
    now: () => new Date("2026-12-07T10:00:00.000Z"),
    tts: fakeTts().tts,
    settings: settingsStore({ envFile: join(projectsDir, ".env"), environment: {} }),
  });
});
afterEach(() => rmSync(projectsDir, { recursive: true, force: true }));

const send = (method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const look = async () => (await (await app.request("/api/default-look")).json()).config;

describe("the default look (4.7)", () => {
  it("is none at first", async () => {
    expect(await look()).toBeNull();
  });

  it("keeps a project's look, but for its title card, and starts every new project from it", async () => {
    const saved = await send("PUT", "/api/default-look", { slug: "oauth" });
    expect(saved.status).toBe(200);
    const kept = await look();
    expect(kept).toMatchObject({
      theme: { palette: "default", mode: "both" },
      music: { mood: "technical" },
      cards: { end: { headline: "Add sign-in with OAuth to your app" } },
      logo: { light: "logo-light.svg", dark: "logo-dark.svg" },
    });
    expect(kept.cards.title).toBeUndefined();
    expect(kept.$schema).toBeUndefined();

    const made = await send("POST", "/api/projects", { name: "Checkout" });
    expect(made.status).toBe(201);
    const { slug } = await made.json();
    const config = JSON.parse(readFileSync(join(projectsDir, slug, "config.json"), "utf8"));
    expect(config).toEqual(kept);
    // The logo comes along, so the new project renders with it.
    expect(existsSync(join(projectsDir, slug, "assets", "logo-light.svg"))).toBe(true);
    // And the look's folder is not a project.
    const { projects, broken } = await (await app.request("/api/projects")).json();
    expect(projects.map((p: { slug: string }) => p.slug).sort()).toEqual([slug, "oauth"].sort());
    expect(broken).toEqual([]);
  });

  it("forgets it, so new projects start from the defaults again", async () => {
    await send("PUT", "/api/default-look", { slug: "oauth" });
    expect((await send("DELETE", "/api/default-look")).status).toBe(200);
    expect(await look()).toBeNull();
    const { slug } = await (await send("POST", "/api/projects", { name: "Plain" })).json();
    expect(existsSync(join(projectsDir, slug, "config.json"))).toBe(false);
  });

  it("names a project that is not there, or a request that is not one", async () => {
    expect((await send("PUT", "/api/default-look", { slug: "nope" })).status).toBe(404);
    expect((await send("PUT", "/api/default-look", { from: "oauth" })).status).toBe(400);
  });
});
