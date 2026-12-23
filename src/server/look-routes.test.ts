import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
const look = async () =>
  (await (await app.request("/api/default-look")).json()).look?.config ?? null;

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

  it("refuses a project whose logo file is missing, and keeps the default look it had", async () => {
    await send("PUT", "/api/default-look", { slug: "oauth" });
    copyExample(projectsDir, "checkout");
    const config = join(projectsDir, "checkout", "config.json");
    writeFileSync(config, JSON.stringify({ logo: { light: "gone.svg" } }));
    const refused = await send("PUT", "/api/default-look", { slug: "checkout" });
    expect(refused.status).toBe(422);
    expect((await refused.json()).errors[0].path).toContain("gone.svg");
    expect(await look()).toMatchObject({ music: { mood: "technical" } });
  });

  it("checks a default look edited by hand: a broken one is named, and new projects start without it", async () => {
    mkdirSync(join(projectsDir, ".default-look"), { recursive: true });
    writeFileSync(
      join(projectsDir, ".default-look", "look.json"),
      JSON.stringify({ version: 1, config: { font: 7 }, decided: [] }),
    );
    const read = await app.request("/api/default-look");
    expect(read.status).toBe(422);
    expect((await read.json()).errors[0].path).toMatch(/^\.default-look\/look\.json/);
    const made = await send("POST", "/api/projects", { name: "Still made" });
    expect(made.status).toBe(201);
    const { slug } = await made.json();
    expect(existsSync(join(projectsDir, slug, "config.json"))).toBe(false);
  });

  it("never copies a logo from outside the projects folder, whatever a file names", async () => {
    writeFileSync(join(projectsDir, "secret.svg"), "<svg/>");
    mkdirSync(join(projectsDir, ".default-look", "assets"), { recursive: true });
    writeFileSync(
      join(projectsDir, ".default-look", "look.json"),
      JSON.stringify({ version: 1, config: { logo: { light: "../../secret.svg" } }, decided: [] }),
    );
    const { slug } = await (await send("POST", "/api/projects", { name: "Safe" })).json();
    expect(existsSync(join(projectsDir, slug, "config.json"))).toBe(false);

    const config = join(projectsDir, "oauth", "config.json");
    writeFileSync(config, JSON.stringify({ logo: { light: "../../secret.svg" } }));
    expect((await send("PUT", "/api/default-look", { slug: "oauth" })).status).toBe(422);
  });

  it("names a project that is not there, or a request that is not one", async () => {
    expect((await send("PUT", "/api/default-look", { slug: "nope" })).status).toBe(404);
    expect((await send("PUT", "/api/default-look", { from: "oauth" })).status).toBe(400);
  });
});

describe("what an agent makes without asking (decision 112)", () => {
  const defaults = async () => (await app.request("/api/defaults")).json();

  it("is asked each time at first, then as Settings saved it", async () => {
    const none = { make: null, sound: null, voice: null, review: false };
    expect(await defaults()).toEqual(none);
    const saved = await send("PUT", "/api/defaults", { make: "page", review: true });
    expect(saved.status).toBe(200);
    expect(await defaults()).toEqual({ ...none, make: "page", review: true });
    // Back to being asked, and the rest stays.
    await send("PUT", "/api/defaults", { make: null });
    expect(await defaults()).toEqual({ ...none, review: true });
  });

  it("keeps the sound and the voice in the default look, and asks again when told to", async () => {
    const saved = await send("PUT", "/api/defaults", { sound: "voice" });
    expect(await saved.json()).toMatchObject({ sound: "voice", voice: null });
    await send("PUT", "/api/defaults", { voice: "British man" });
    expect(await defaults()).toMatchObject({ sound: "voice", voice: "British man" });
    const { look } = await (await app.request("/api/default-look")).json();
    expect(look.config).toMatchObject({ voice: { id: "bm_george" }, music: { enabled: false } });
    await send("PUT", "/api/defaults", { voice: null });
    expect(await defaults()).toMatchObject({ sound: "voice", voice: null });
    await send("PUT", "/api/defaults", { sound: null });
    expect(await defaults()).toMatchObject({ sound: null, voice: null });
    expect((await (await app.request("/api/default-look")).json()).look).toBeNull();
  });

  it("refuses what it does not know, and names a file that does not read", async () => {
    expect((await send("PUT", "/api/defaults", { make: "gif", review: false })).status).toBe(400);
    writeFileSync(join(projectsDir, ".defaults.json"), "{");
    const broken = await app.request("/api/defaults");
    expect(broken.status).toBe(422);
    expect((await broken.json()).errors[0].path).toBe(".defaults.json");
  });
});
