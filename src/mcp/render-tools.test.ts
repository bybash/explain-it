import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import graphJson from "../../examples/oauth-login/graph.json" with { type: "json" };
import storyboardJson from "../../examples/oauth-login/storyboard.json" with { type: "json" };
import { fakeTts } from "../audio/fake-tts.testing.ts";
import type { TtsProvider } from "../audio/tts.ts";
import type { MissingTool } from "../render/environment.ts";
import { RenderQueue } from "../render/queue.ts";
import type { CheckReport } from "../schema/checks.ts";
import { RENDER_MANIFEST, type RenderJob, type RenderRequest } from "../schema/render.ts";
import { createEvents } from "../server/events.ts";
import { createMcpServer } from "./server.ts";

const NOW = "2026-11-20T10:00:00.000Z";
const { $schema: _g, ...graphFile } = graphJson;
const { $schema: _s, ...storyboardFile } = storyboardJson;
const preview = (slug: string) => `http://127.0.0.1:3000/#/projects/${slug}`;

let projectsDir: string;
let client: Client;
let requests: RenderRequest[];
/** What the fake machine lacks for a render; nothing unless a test says so. */
let missing: MissingTool[];
/** The voice provider; a test that needs it to fail sets one that does. */
let tts: TtsProvider;
/** The folder every render here says it writes. */
const STAMP = "2026-11-23T10-00-00.000Z";
/** What the checks find, and the projects they were asked about. */
let reportedWarnings: CheckReport["warnings"];
let checked: { dir: string; narration: unknown }[];
/** When set, the checks fail with this message. */
let failChecks: string | undefined;
/** Renders wait on this; a test that needs a job to stay running holds it shut. */
let gate: Promise<void> = Promise.resolve();
beforeEach(async () => {
  gate = Promise.resolve();
  projectsDir = mkdtempSync(join(tmpdir(), "explain-it-render-tools-"));
  requests = [];
  missing = [];
  tts = fakeTts().tts;
  reportedWarnings = [];
  checked = [];
  failChecks = undefined;
  // A renderer that finishes at once, writing nothing: the tools are under test, not the render.
  const renders = new RenderQueue({
    now: () => new Date(NOW),
    newId: () => `job-${requests.length + 1}`,
    run: async (request, { onProgress, onStep, onFolder }) => {
      requests.push(request);
      onFolder(STAMP);
      onStep({ step: "voice", spoken: 4, total: 10 });
      await gate;
      onProgress({ theme: "light", done: 1, total: 1, themeIndex: 0, themes: 1 });
      return (["light"] as const).map((theme) => ({
        theme,
        video: join(projectsDir, request.slug, "out", theme, "video.mp4"),
        clean: join(projectsDir, request.slug, "out", theme, "video-clean.mp4"),
        captions: join(projectsDir, request.slug, "out", theme, "captions.srt"),
        poster: join(projectsDir, request.slug, "out", theme, "poster.png"),
        contactSheet: join(projectsDir, request.slug, "out", theme, "contact-sheet.png"),
        gif: join(projectsDir, request.slug, "out", theme, "scene.gif"),
        card: join(projectsDir, request.slug, "out", theme, "card.png"),
        strip: join(projectsDir, request.slug, "out", theme, "storyboard.jpg"),
        diagramSvg: join(projectsDir, request.slug, "out", theme, "diagram.svg"),
        diagramPng: join(projectsDir, request.slug, "out", theme, "diagram.png"),
        diagramMermaid: join(projectsDir, request.slug, "out", theme, "diagram.md"),
        explainer: join(projectsDir, request.slug, "out", theme, "explainer.html"),
        github: join(projectsDir, request.slug, "out", "github"),
      }));
    },
  });
  const server = createMcpServer({
    projectsDir,
    now: () => new Date(NOW),
    events: createEvents(),
    previewUrl: preview,
    renders,
    missingRenderTools: async () => missing,
    tts: { id: "fake", generate: (text, options) => tts.generate(text, options) },
    runChecks: async ({ dir, project, skip = [] }) => {
      if (failChecks) throw new Error(failChecks);
      checked.push({ dir, narration: project.narration });
      // A stand-in for the small contact sheet the real checks write beside the report.
      writeFileSync(join(dir, "contact-sheet.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
      return {
        version: 1,
        checkedAt: NOW,
        beats: 10,
        warnings: reportedWarnings,
        skipped: [...skip],
        contactSheet: { full: "contact-sheet.png", small: "contact-sheet.jpg" },
      };
    },
  });
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "test", version: "1.0.0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
});
afterEach(async () => {
  await client.close();
  rmSync(projectsDir, { recursive: true, force: true });
});

const call = async (name: string, args: Record<string, unknown>) => {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as { type: string; text?: string }[])
    .flatMap((c) => (c.type === "text" ? [c.text ?? ""] : []))
    .join("\n");
  return result.isError
    ? { ok: false as const, lines: text.split("\n") }
    : { ok: true as const, body: JSON.parse(text) };
};
const succeeds = async (name: string, args: Record<string, unknown>) => {
  const result = await call(name, args);
  if (!result.ok) throw new Error(`${name} failed:\n${result.lines.join("\n")}`);
  return result.body;
};
const fails = async (name: string, args: Record<string, unknown>) => {
  const result = await call(name, args);
  if (result.ok) throw new Error(`${name} succeeded: ${JSON.stringify(result.body)}`);
  return result.lines;
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

/** A project with a graph and a storyboard, as an agent makes it without stopping; or with a graph only. */
const project = async (withStoryboard = true) => {
  const { slug } = await succeeds("create_project", { graph: graphFile });
  if (withStoryboard) await succeeds("set_storyboard", { slug, storyboard: storyboardFile });
  return slug as string;
};

/** What a user said who left nothing open. */
const SAID = { make: "video", sound: "voice and music", voice: "British man" };
/** A finished render of a project, as the renderer leaves it: only its manifest is read here. */
const rendered = (slug: string, stamp: string, make: "page" | "video") => {
  const dir = join(projectsDir, slug, "out", stamp);
  mkdirSync(join(dir, "light"), { recursive: true });
  writeFileSync(join(dir, "light", "explainer.html"), "<!doctype html>");
  if (make === "video") writeFileSync(join(dir, "light", "video.mp4"), "video");
  writeFileSync(
    join(dir, RENDER_MANIFEST),
    JSON.stringify({
      version: 1,
      createdAt: NOW,
      resolution: "1080p",
      themes: ["light"],
      seconds: 65,
      ...(make === "page" ? { make } : {}),
    }),
  );
};
const configOf = async (slug: string) => (await succeeds("get_project", { slug })).config;
const asked = (body: { questions?: { ask: string }[] }) => body.questions?.map((q) => q.ask);

describe("render", () => {
  it("queues a render of a ready project and returns the job and a preview link", async () => {
    const slug = await project();
    const body = await succeeds("render", { slug, ...SAID });
    expect(body.preview).toBe(preview(slug));
    expect(body.job).toMatchObject({
      id: "job-1",
      slug,
      state: expect.stringMatching(/queued|running/),
    });
    await settle();
    expect(requests).toEqual([{ slug, make: "video" }]);
  });

  it("passes on the theme and resolution asked for; the config fills the rest when it starts", async () => {
    const slug = await project();
    await succeeds("render", { slug, ...SAID, theme: "both", resolution: "720p" });
    await settle();
    expect(requests[0]).toEqual({ slug, make: "video", theme: "both", resolution: "720p" });
  });

  it("names what stops a project from rendering, and queues nothing", async () => {
    const slug = await project(false);
    const lines = await fails("render", { slug });
    expect(lines).toContain("storyboard.json: missing");
    expect(lines.at(-1)).toBe(`preview: ${preview(slug)}`);
    expect(await fails("render", { slug, theme: "sepia" })).toEqual(
      expect.arrayContaining(['theme: must be one of "light", "dark", "both"']),
    );
    await settle();
    expect(requests).toEqual([]);
  });
});

describe("what render still asks (decision 112)", () => {
  it("asks three questions when the user said nothing, with choices, and makes nothing yet", async () => {
    const slug = await project();
    const body = await succeeds("render", { slug });
    expect(asked(body)).toEqual(["make", "sound", "voice"]);
    expect(body.questions[2].choices.map((c: { value: string }) => c.value)).toEqual([
      "American woman",
      "American man",
      "British woman",
      "British man",
    ]);
    expect(body.nextStep).toMatch(/^Ask the user these, all at once/);
    expect(body.job).toBeUndefined();
    await settle();
    expect(requests).toEqual([]);
  });

  it("asks only what the request left open", async () => {
    const slug = await project();
    expect(asked(await succeeds("render", { slug, make: "page" }))).toEqual(["sound", "voice"]);
    expect(asked(await succeeds("render", { slug, sound: "voice" }))).toEqual(["make", "voice"]);
    expect(asked(await succeeds("render", { slug, voice: "British man" }))).toEqual(["make"]);
    expect(asked(await succeeds("render", { slug, sound: "silent" }))).toEqual(["make"]);
  });

  it("makes the page with the voice asked for, without any approval", async () => {
    const slug = await project();
    const body = await succeeds("render", { slug, make: "page", voice: "British man" });
    expect(body.making).toBe("an interactive page, voice: British man");
    expect(await configOf(slug)).toMatchObject({ voice: { enabled: true, id: "bm_george" } });
    await settle();
    expect(requests).toEqual([{ slug, make: "page" }]);
  });

  it("turns the voice and the music off for a silent one, and leaves the music out when asked", async () => {
    const silent = await project();
    await succeeds("render", { slug: silent, make: "video", sound: "silent" });
    expect(await configOf(silent)).toMatchObject({
      voice: { enabled: false },
      music: { enabled: false },
    });
    const spoken = await project();
    await succeeds("render", { slug: spoken, make: "video", sound: "voice", voice: "bf_emma" });
    expect(await configOf(spoken)).toMatchObject({
      voice: { enabled: true, id: "bf_emma" },
      music: { enabled: false },
    });
  });

  it("asks for a voice again when the sound comes back on after a silent one", async () => {
    const slug = await project();
    await succeeds("render", { slug, make: "page", sound: "silent" });
    const body = await succeeds("render", { slug, make: "page", sound: "voice" });
    expect(asked(body)).toEqual(["voice"]);
  });

  it("does not ask what the project's own config answers", async () => {
    const slug = await project();
    await succeeds("set_style", { slug, config: { voice: { id: "am_puck" } } });
    expect(asked(await succeeds("render", { slug }))).toEqual(["make"]);
  });

  it("repeats what was said beside the questions, so the answers do not lose it", async () => {
    const slug = await project();
    const body = await succeeds("render", { slug, make: "video", sound: "voice" });
    expect(asked(body)).toEqual(["voice"]);
    expect(body.nextStep).toContain('again with make "video", sound "voice" and their answers');
  });

  it("makes a project the way it was made before, without asking again", async () => {
    const slug = await project();
    await succeeds("render", { slug, make: "page", voice: "British man" });
    rendered(slug, "2026-11-23T10-00-00.000Z", "page");
    await succeeds("set_defaults", { make: "video" });
    const again = await succeeds("render", { slug });
    expect(again.job.request).toEqual({ slug, make: "page" });
    expect(again.nextStep).not.toContain("from their defaults");
  });

  it("remembers a render that was cancelled, or is still going", async () => {
    let open = () => {};
    gate = new Promise((resolve) => {
      open = resolve;
    });
    const slug = await project();
    const { job } = await succeeds("render", { slug, make: "page", voice: "British man" });
    expect((await succeeds("render", { slug })).job.request).toEqual({ slug, make: "page" });
    await succeeds("cancel_render", { job: job.id });
    open();
    expect((await succeeds("render", { slug })).job.request).toEqual({ slug, make: "page" });
  });

  it("keeps the music for a later video when a page was asked for with a voice alone", async () => {
    const slug = await project();
    await succeeds("render", { slug, make: "page", sound: "voice", voice: "British man" });
    const video = await succeeds("render", { slug, make: "video" });
    expect(video.making).toBe("a video, voice: British man, music");
  });

  it("leaves the project as it was when what is said is already so", async () => {
    const slug = await project();
    const file = join(projectsDir, slug, "project.json");
    await succeeds("render", { slug, ...SAID });
    const saved = {
      ...JSON.parse(readFileSync(file, "utf8")),
      updatedAt: "2026-11-19T10:00:00.000Z",
    };
    writeFileSync(file, JSON.stringify(saved));
    await succeeds("render", { slug, ...SAID });
    expect(JSON.parse(readFileSync(file, "utf8")).updatedAt).toBe(saved.updatedAt);
  });

  it("replaces an installed voice with the one asked for", async () => {
    const slug = await project();
    writeFileSync(
      join(projectsDir, slug, "config.json"),
      JSON.stringify({
        voice: { model: { repo: "owner/name", revision: "a".repeat(40) }, speed: 1.1 },
      }),
    );
    await succeeds("render", { slug, make: "page", voice: "British man" });
    const { voice } = JSON.parse(readFileSync(join(projectsDir, slug, "config.json"), "utf8"));
    expect(voice).toEqual({ enabled: true, id: "bm_george", speed: 1.1 });
  });

  it("names a choice it does not know", async () => {
    const slug = await project();
    const lines = await fails("render", { slug, make: "gif", voice: "Scottish man" });
    expect(lines.join("\n")).toMatch(/make: .*"page", "video"/);
    expect(lines.join("\n")).toMatch(/voice: /);
  });
});

describe("set_defaults (decision 112)", () => {
  it("makes the next one without a question, from the project the user liked", async () => {
    const first = await project();
    await succeeds("set_style", { slug: first, config: { theme: { palette: "ocean" } } });
    await succeeds("render", { slug: first, make: "page", sound: "voice", voice: "British man" });
    const kept = await succeeds("set_defaults", { slug: first, make: "page" });
    expect(kept).toMatchObject({
      make: "page",
      review: false,
      making: "an interactive page, voice: British man",
      stillAsked: [],
    });

    const second = await project();
    const body = await succeeds("render", { slug: second });
    expect(body.job).toMatchObject({ slug: second, request: { make: "page" } });
    expect(body.nextStep).toContain("from their defaults");
    expect(await configOf(second)).toMatchObject({
      theme: { palette: "ocean" },
      voice: { id: "bm_george" },
    });
  });

  it("sets the sound and the voice without a project, and keeps the rest of the look", async () => {
    const first = await project();
    await succeeds("set_style", {
      slug: first,
      config: { theme: { palette: "ocean" } },
      saveAsDefault: true,
    });
    await succeeds("set_defaults", { make: "video", sound: "voice", voice: "American man" });
    const slug = await project();
    expect(await configOf(slug)).toMatchObject({
      theme: { palette: "ocean" },
      voice: { id: "am_michael" },
      music: { enabled: false },
    });
    expect((await succeeds("render", { slug })).job).toBeDefined();
  });

  it("puts what the user says now before their defaults", async () => {
    await succeeds("set_defaults", { make: "page", sound: "voice", voice: "American man" });
    const slug = await project();
    await succeeds("render", { slug, make: "video", voice: "British woman" });
    expect(await configOf(slug)).toMatchObject({ voice: { id: "bf_emma" } });
    await settle();
    expect(requests).toEqual([{ slug, make: "video" }]);
  });

  it("reach a project made before they were set, but not one with a voice of its own", async () => {
    const early = await project();
    const own = await project();
    await succeeds("set_style", { slug: own, config: { voice: { id: "am_puck" } } });
    await succeeds("set_defaults", { make: "page", sound: "voice", voice: "British man" });
    expect((await succeeds("render", { slug: early })).making).toBe(
      "an interactive page, voice: British man",
    );
    expect(await configOf(early)).toMatchObject({ voice: { id: "bm_george" } });
    expect((await succeeds("render", { slug: own })).making).toContain("am_puck");
  });

  it("ask who speaks when they only say that there is a voice", async () => {
    const kept = await succeeds("set_defaults", { make: "page", sound: "voice" });
    expect(kept.stillAsked).toEqual(["voice"]);
    const slug = await project();
    expect(asked(await succeeds("render", { slug }))).toEqual(["voice"]);
  });

  it("are said for the part that came from them", async () => {
    await succeeds("set_defaults", { make: "page", sound: "voice", voice: "British man" });
    const step = async (said: Record<string, unknown>) =>
      (await succeeds("render", { slug: await project(), ...said })).nextStep;
    expect(await step({})).toContain("British man, from their defaults)");
    expect(await step({ make: "video" })).toContain(", the rest from their defaults)");
    expect(await step(SAID)).not.toContain("defaults");
  });

  it("names no voice nobody chose while it is still asked about", async () => {
    const shown = await succeeds("set_defaults", { make: "video" });
    expect(shown.stillAsked).toEqual(["sound", "voice"]);
    expect(shown.making).toBeUndefined();
  });

  it("changes nothing when it fails, and never stops the writing", async () => {
    writeFileSync(join(projectsDir, ".defaults.json"), "{");
    await fails("set_defaults", { make: "page", sound: "silent" });
    expect(existsSync(join(projectsDir, ".default-look"))).toBe(false);
    const slug = await project();
    expect(slug).toBeTruthy();
    // Nor does a look that does not read let the rest be saved halfway.
    rmSync(join(projectsDir, ".defaults.json"));
    mkdirSync(join(projectsDir, ".default-look"));
    writeFileSync(join(projectsDir, ".default-look", "look.json"), "{");
    await fails("set_defaults", { make: "page" });
    expect(existsSync(join(projectsDir, ".defaults.json"))).toBe(false);
    expect(await succeeds("set_defaults", { forget: true, make: "page" })).toMatchObject({
      make: "page",
    });
  });

  it("reads them with nothing given, and forgets them", async () => {
    expect(await succeeds("set_defaults", {})).toMatchObject({
      make: null,
      stillAsked: ["make", "sound", "voice"],
    });
    await succeeds("set_defaults", { make: "page", sound: "silent" });
    expect(await succeeds("set_defaults", {})).toMatchObject({ make: "page", stillAsked: [] });
    expect(await succeeds("set_defaults", { forget: true })).toMatchObject({
      make: null,
      look: {},
    });
  });

  it("tells the agent in the guide, so it knows before it starts", async () => {
    const guide = async () => {
      const result = await client.callTool({ name: "get_guide", arguments: {} });
      return (result.content as { text: string }[])[0]?.text ?? "";
    };
    expect(await guide()).toContain("What should I make?");
    await succeeds("set_defaults", { make: "page", sound: "voice", voice: "British man" });
    expect(await guide()).toContain("**Ask nothing.**");
    // Defaults that do not read never keep the guide from an agent: it asks again.
    writeFileSync(join(projectsDir, ".default-look", "look.json"), "{");
    expect(await guide()).toContain("What should I make?");
  });

  it("names a defaults file that does not read, and makes nothing", async () => {
    const slug = await project();
    writeFileSync(join(projectsDir, ".defaults.json"), '{ "version": 1, "make": "poster" }');
    expect((await fails("render", { slug, ...SAID }))[0]).toMatch(/^\.defaults\.json: make/);
    await settle();
    expect(requests).toEqual([]);
  });
});

describe("a user who asked to review", () => {
  it("holds the script back until the graph is approved, and the render until the script is", async () => {
    await succeeds("set_defaults", { review: true });
    const slug = await project(false);
    const early = await fails("set_storyboard", { slug, storyboard: storyboardFile });
    expect(early[0]).toMatch(/^gate: the user has not approved the graph yet: show them/);
    await succeeds("approve_gate", { slug, gate: "graph" });
    const saved = await succeeds("set_storyboard", { slug, storyboard: storyboardFile });
    // The user may approve it in the app, where no tool's result can name the notes after it.
    expect(saved.nextStep).toMatch(
      /^Show the user the script .*Once it is approved, call set_notes/,
    );
    const lines = await fails("render", { slug, ...SAID });
    expect(lines[0]).toMatch(/^gate: the user has not approved the script yet: show them/);
    const approved = await succeeds("approve_gate", { slug, gate: "script" });
    expect(approved.nextStep).toMatch(/^Call set_notes .*then call render/);
    expect((await succeeds("render", { slug, ...SAID })).job).toBeDefined();
  });
});

describe("render_status and cancel_render", () => {
  it("reads a job's progress, then its files", async () => {
    const slug = await project();
    const { job } = await succeeds("render", { slug, ...SAID });
    await settle();
    const status: RenderJob = await succeeds("render_status", { job: job.id });
    expect(status).toMatchObject({
      state: "done",
      progress: { theme: "light", done: 1, total: 1, themeIndex: 0, themes: 1, percent: 100 },
      outputs: [{ theme: "light", video: join(projectsDir, slug, "out", "light", "video.mp4") }],
    });
  });

  it("links the finished page, and offers to keep the choices after the first explainer only", async () => {
    const slug = await project();
    const first = await succeeds("render", { slug, make: "page", voice: "British man" });
    await settle();
    const done = await succeeds("render_status", { job: first.job.id });
    expect(done.preview).toBe(preview(slug));
    expect(done.open).toEqual([
      `http://127.0.0.1:3000/api/projects/${slug}/renders/${STAMP}/light/explainer.html`,
    ]);
    expect(done.nextStep).toContain(`set_defaults with slug "${slug}" and make "page"`);

    const second = await succeeds("render", { slug, make: "page" });
    await settle();
    const again = await succeeds("render_status", { job: second.job.id });
    expect(again.nextStep).not.toContain("set_defaults");
  });

  it("offers nothing to a user whose defaults are set", async () => {
    await succeeds("set_defaults", { make: "page", sound: "silent" });
    const slug = await project();
    const { job } = await succeeds("render", { slug });
    await settle();
    expect((await succeeds("render_status", { job: job.id })).nextStep).not.toContain(
      "set_defaults",
    );
  });

  it("says what a running job is doing", async () => {
    const slug = await project();
    let release = () => {};
    gate = new Promise((resolve) => {
      release = resolve;
    });
    const { job } = await succeeds("render", { slug, ...SAID });
    await settle();
    const running: RenderJob = await succeeds("render_status", { job: job.id });
    expect(running).toMatchObject({
      state: "running",
      step: { step: "voice", spoken: 4, total: 10 },
    });
    release();
    await settle();
  });

  it("names a job that does not exist, or one that cannot be cancelled", async () => {
    expect(await fails("render_status", { job: "nope" })).toEqual(['job: no render job "nope"']);
    const slug = await project();
    const { job } = await succeeds("render", { slug, ...SAID });
    await settle();
    expect(await fails("cancel_render", { job: job.id })).toEqual([
      `job: job "${job.id}" is done; only a queued or running job can be cancelled`,
    ]);
  });

  it("cancels a job that has not started", async () => {
    const slug = await project();
    let release = () => {};
    gate = new Promise((resolve) => {
      release = resolve;
    });
    const first = await succeeds("render", { slug, ...SAID });
    const second = await succeeds("render", { slug, ...SAID });
    const cancelled = await succeeds("cancel_render", { job: second.job.id });
    expect(cancelled.state).toBe("cancelled");
    release();
    await settle();
    expect(requests).toHaveLength(1);
    expect((await succeeds("render_status", { job: first.job.id })).state).toBe("done");
  });
});

describe("check", () => {
  it("reports a ready project, its timing, and that nothing is left unchecked", async () => {
    const slug = await project();
    const report = await succeeds("check", { slug });
    expect(report).toMatchObject({
      ready: true,
      problems: [],
      staleBeats: [],
      preview: preview(slug),
    });
    expect(report.timing.scenes.map((s: { id: string }) => s.id)).toEqual(["sign_in", "exchange"]);
    expect(report.notChecked).toEqual([]);
  });

  it("names what is missing or broken", async () => {
    const slug = await project(false);
    expect(await succeeds("check", { slug })).toMatchObject({
      ready: false,
      problems: ["storyboard.json: missing"],
      timing: null,
    });
    missing = [{ tool: "ffmpeg", message: "not found on PATH; install ffmpeg" }];
    expect((await succeeds("check", { slug })).problems).toEqual([
      "storyboard.json: missing",
      "ffmpeg: not found on PATH; install ffmpeg",
    ]);
    writeFileSync(join(projectsDir, slug, "graph.json"), "{");
    const broken = await succeeds("check", { slug });
    expect(broken.ready).toBe(false);
    expect(broken.problems[0]).toMatch(/^graph\.json: not valid JSON/);
  });

  it("generates the narration voice, then reads it from the cache", async () => {
    const slug = await project();
    const lines = storyboardFile.scenes.reduce(
      (n, scene) => n + scene.beats.filter((beat) => "say" in beat).length,
      0,
    );
    expect(lines).toBeGreaterThan(0);
    const first = await succeeds("check", { slug });
    expect(first.voice).toMatchObject({
      state: "ready",
      id: "af_heart",
      lines,
      generated: lines,
      cached: 0,
    });
    expect(first.voice.seconds).toBeGreaterThan(0);
    expect(first.notChecked.join("\n")).not.toMatch(/voice/);
    const second = await succeeds("check", { slug });
    expect(second.voice).toMatchObject({ lines, generated: 0, cached: lines });
  });

  it("reports a voice that is off, and one that fails, by name", async () => {
    const slug = await project();
    await succeeds("set_style", { slug, config: { voice: { enabled: false } } });
    expect((await succeeds("check", { slug })).voice).toEqual({ state: "off" });
    await succeeds("set_style", { slug, config: { voice: { enabled: true } } });
    tts = fakeTts({ failWith: "the Kokoro voice model did not load" }).tts;
    const report = await succeeds("check", { slug });
    // A render generates the voice too, so it would fail the same way.
    expect(report).toMatchObject({
      ready: false,
      problems: [
        "voice: the Kokoro voice model did not load. Turn the voice off (voice.enabled: false) to render without it",
      ],
      voice: { state: "failed", error: "the Kokoro voice model did not load" },
    });
  });

  it("times the video by its measured voice, and says so", async () => {
    const slug = await project();
    const said = storyboardFile.scenes.reduce(
      (n, scene) => n + scene.beats.filter((beat) => "say" in beat).length,
      0,
    );
    // Before any voice exists, set_storyboard can only estimate.
    const estimated = await succeeds("set_storyboard", { slug, storyboard: storyboardFile });
    expect(estimated.timing.narration).toEqual({
      lines: said,
      measured: 0,
      estimated: said,
      read: 0,
      unseen: 0,
    });
    // The fake voice speaks a tenth of a second a word, far quicker than the estimate.
    const report = await succeeds("check", { slug });
    expect(report.timing.narration).toEqual({
      lines: said,
      measured: said,
      estimated: 0,
      read: 0,
      unseen: 0,
    });
    expect(report.timing.duration).toBeLessThan(estimated.timing.duration);
    // Now the lines are cached, set_storyboard measures them too, without generating any.
    const again = await succeeds("set_storyboard", { slug, storyboard: storyboardFile });
    expect(again.timing).toEqual(report.timing);
  });

  it("times lines by reading them when the voice is off", async () => {
    const slug = await project();
    await succeeds("set_style", { slug, config: { voice: { enabled: false } } });
    const report = await succeeds("check", { slug });
    expect(report.timing.narration).toMatchObject({ measured: 0, estimated: 0 });
    expect(report.timing.narration.read).toBeGreaterThan(0);
  });

  it("runs the checks at the voice's timing and reports what they find, by beat", async () => {
    const slug = await project();
    reportedWarnings = [
      {
        check: "overlap",
        scene: "sign_in",
        beat: "start",
        at: 2.4,
        px: 12,
        message: 'node "a" and node "b" overlap by 12 px',
      },
    ];
    const report = await succeeds("check", { slug });
    expect(report.checks).toEqual({
      state: "checked",
      beats: 10,
      warnings: reportedWarnings,
      skipped: [],
      report: join(projectsDir, slug, "checks.json"),
      contactSheet: {
        full: join(projectsDir, slug, "contact-sheet.png"),
        small: join(projectsDir, slug, "contact-sheet.jpg"),
      },
    });
    expect(report.ready).toBe(true);
    expect(checked).toHaveLength(1);
    expect(Object.keys(checked[0]?.narration ?? {}).length).toBeGreaterThan(0);
  });

  it("says why the checks did not run, or which of them could not", async () => {
    const slug = await project(false);
    expect((await succeeds("check", { slug })).checks).toEqual({
      state: "not run",
      reason: "the project does not load (see problems)",
    });
    const ready = await project();
    missing = [
      {
        tool: "chrome",
        message: "not found; install Google Chrome, or set CHROME_PATH to a Chromium",
      },
      { tool: "ffmpeg", message: "not found on PATH; install ffmpeg" },
    ];
    // Reading speed and narration fit need neither, so they still run.
    expect((await succeeds("check", { slug: ready })).checks).toMatchObject({
      state: "checked",
      skipped: [
        { checks: ["overlap", "off-frame"], reason: "Chrome is not available" },
        { checks: ["loudness"], reason: "ffmpeg is not available" },
      ],
    });
    missing = [];
    // A project with no lines cached yet, so the failing voice is asked.
    const unvoiced = await project();
    tts = fakeTts({ failWith: "the voice model did not load" }).tts;
    expect((await succeeds("check", { slug: unvoiced })).checks).toMatchObject({
      state: "checked",
      skipped: [{ checks: ["narration-fit", "loudness"], reason: "the voice did not generate" }],
    });
  });

  it("reports checks that fail to run, and still returns the rest", async () => {
    const slug = await project();
    failChecks = "the render page is not built";
    const report = await succeeds("check", { slug });
    expect(report.checks).toEqual({ state: "failed", error: "the render page is not built" });
    expect(report.voice.state).toBe("ready");
  });

  it("returns the small contact sheet as an image, after the report", async () => {
    const slug = await project();
    const result = await client.callTool({ name: "check", arguments: { slug } });
    const content = result.content as { type: string; data?: string; mimeType?: string }[];
    expect(content.map((c) => c.type)).toEqual(["text", "image"]);
    expect(content[1]).toEqual({
      type: "image",
      mimeType: "image/jpeg",
      data: Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64"),
    });
    const report = JSON.parse((content[0] as unknown as { text: string }).text);
    expect(report.checks.contactSheet).toEqual({
      full: join(projectsDir, slug, "contact-sheet.png"),
      small: join(projectsDir, slug, "contact-sheet.jpg"),
    });
    expect(report.notChecked).toEqual([]);
  });
});
