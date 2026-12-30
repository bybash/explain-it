import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import graphJson from "../../examples/oauth-login/graph.json" with { type: "json" };
import storyboardJson from "../../examples/oauth-login/storyboard.json" with { type: "json" };
import { fakeTts } from "../audio/fake-tts.testing.ts";
import { generateVoice } from "../audio/voice.ts";
import { CHANGE_GUIDE } from "../guidance/change.ts";
import { changeSummary } from "../guidance/change-summary.ts";
import { authoringGuide, graphSummary, storyboardSummary } from "../guidance/guide.ts";
import { explainerHtml } from "../render/explainer.ts";
import { loadProject } from "../render/load.ts";
import { RenderQueue } from "../render/queue.ts";
import type { ServerEvent } from "../schema/api.ts";
import { parseConfig } from "../schema/config.ts";
import { orThrow, parseWith } from "../schema/errors.ts";
import {
  EXPLAINER_APP,
  ExplainerDataSchema,
  explainerDataUri,
  VOICE_PREFIX,
} from "../schema/explainer.ts";
import { parseGraph } from "../schema/graph.ts";
import { parseLayout } from "../schema/layout.ts";
import { parseProject } from "../schema/project.ts";
import { MAX_HOUSE_RULES } from "../schema/story.ts";
import { parseStoryboard } from "../schema/storyboard.ts";
import { createEvents } from "../server/events.ts";
import { sharedMermaid } from "../share/mermaid.ts";
import { createMcpServer } from "./server.ts";

const NOW = "2026-11-20T10:00:00.000Z";
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const graph = orThrow(parseGraph(graphJson), "graph.json");
const { $schema: _graphSchema, ...graphFile } = graphJson;
const { $schema: _storyboardSchema, ...storyboardFile } = storyboardJson;
const preview = (slug: string) => `http://127.0.0.1:3000/#/projects/${slug}`;
/** The interactive page as a build gives it, small enough to read in a test. */
const PAGE = {
  html: '<html><head><link rel="stylesheet" crossorigin href="./page.css"></head><body><script type="application/json" id="explainer-project"></script><script type="module" crossorigin src="./page.js"></script></body></html>',
  script: "start()",
  style: "body{}",
};

let projectsDir: string;
let client: Client;
let published: ServerEvent[];
beforeEach(async () => {
  projectsDir = mkdtempSync(join(tmpdir(), "explain-it-mcp-"));
  published = [];
  const events = createEvents();
  events.subscribe((event) => published.push(event));
  client = await clientWith({ events });
});
afterEach(async () => {
  await client.close();
  rmSync(projectsDir, { recursive: true, force: true });
});

/** A client of a server on the test's projects folder, with `context` added to its own. */
const clientWith = async (context: Partial<Parameters<typeof createMcpServer>[0]> = {}) => {
  const server = createMcpServer({
    projectsDir,
    now: () => new Date(NOW),
    events: createEvents(),
    previewUrl: preview,
    missingRenderTools: async () => [],
    runChecks: async () => {
      throw new Error("not checking in these tests");
    },
    tts: fakeTts().tts,
    explainerPage: async () => PAGE,
    // These tests never render; render-tools.test.ts covers the render tools.
    renders: new RenderQueue({
      now: () => new Date(NOW),
      run: async () => {
        throw new Error("not rendering in these tests");
      },
    }),
    ...context,
  });
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  const made = new Client({ name: "test", version: "1.0.0" });
  await Promise.all([server.connect(serverSide), made.connect(clientSide)]);
  return made;
};

const parseWithSchema = (value: unknown) => parseWith(ExplainerDataSchema, value);

/** Calls a tool; a success is its JSON, a failure the lines of its message. */
const call = async (name: string, args: Record<string, unknown>) => {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as { type: string; text: string }[];
  const text = content.map((c) => c.text).join("\n");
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
const readProjectFile = (slug: string, file: string) =>
  JSON.parse(readFileSync(join(projectsDir, slug, file), "utf8"));

/** A project with the example's graph, which the user approved, as an agent would make it. */
const approvedGraph = async (args: Record<string, unknown> = { graph: graphFile }) => {
  const created = await succeeds("create_project", args);
  await succeeds("approve_gate", { slug: created.slug, gate: "graph" });
  return created;
};

/** The example's graph and storyboard, as an agent would send them once the user approves the graph. */
const exampleProject = async () => {
  const created = await approvedGraph();
  await succeeds("set_storyboard", { slug: created.slug, storyboard: storyboardFile });
  return created.slug as string;
};

describe("tools", () => {
  it("lists the project tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "approve_gate",
      "cancel_render",
      "check",
      "create_project",
      "explain_change",
      "explainer_data",
      "get_guide",
      "get_project",
      "import_excalidraw",
      "import_explain",
      "list_projects",
      "look_sample",
      "render",
      "render_status",
      "set_brief",
      "set_card",
      "set_defaults",
      "set_notes",
      "set_storyboard",
      "set_style",
      "show_explainer",
      "show_look_picker",
      "update_graph",
    ]);
    for (const tool of tools) expect(tool.description?.length, tool.name).toBeGreaterThan(40);
  });
});

describe("import_explain", () => {
  it("makes a project from an explain block, its graph and storyboard as the example's", async () => {
    const text = readFileSync(
      new URL("../explain/fixtures/oauth-login.explain", import.meta.url),
      "utf8",
    );
    const body = await succeeds("import_explain", { text, name: "Imported login" });
    expect(readProjectFile(body.slug, "graph.json")).toEqual(graphFile);
    expect(readProjectFile(body.slug, "storyboard.json")).toEqual(storyboardFile);
    expect(readProjectFile(body.slug, "project.json")).toMatchObject({
      name: "Imported login",
      gate: "graph",
      origin: "mcp",
    });
    expect(body.mermaid).toContain("flowchart");
  });

  it("keeps the block's look, and tells the agent what could not come along", async () => {
    const body = await succeeds("import_explain", {
      text: "title: T\npalette: forest\nlogo: brand.svg\nA -> B\n# S\n- One.\n  show A\n- Two.\n- Three.",
    });
    expect(readProjectFile(body.slug, "config.json").theme).toEqual({ palette: "forest" });
    expect(body.notes).toEqual([expect.stringMatching(/^the logo brand\.svg is left out/)]);
  });

  it("names the line and column of a block it cannot read", async () => {
    const lines = await fails("import_explain", { text: "Stock: databse" });
    expect(lines).toEqual([expect.stringContaining("line 1, column 8")]);
  });
});

describe("import_excalidraw", () => {
  it("makes a project from a drawing's graph, at the graph gate, with no script", async () => {
    const drawing = readFileSync(
      new URL("../excalidraw/fixtures/checkout.excalidraw", import.meta.url),
      "utf8",
    );
    const body = await succeeds("import_excalidraw", { drawing, name: "Drawn checkout" });
    expect(body.notes).toEqual([]);
    expect(readProjectFile(body.slug, "graph.json").nodes).toHaveLength(6);
    expect(readProjectFile(body.slug, "project.json")).toMatchObject({
      gate: "graph",
      origin: "mcp",
    });
    expect(existsSync(join(projectsDir, body.slug, "storyboard.json"))).toBe(false);
  });

  it("refuses a drawing that is not JSON", async () => {
    expect(await fails("import_excalidraw", { drawing: "{", name: "X" })).toEqual([
      "drawing: not valid JSON",
    ]);
  });
});

describe("create_project", () => {
  it("makes a project from a graph, laid out, with its Mermaid and a preview link", async () => {
    const body = await succeeds("create_project", {
      graph: graphFile,
      sources: [{ path: "src/auth/login.ts", commit: "abc1234" }],
    });
    expect(body.slug).toBe("signing-in-with-oauth");
    expect(body.preview).toBe(preview("signing-in-with-oauth"));
    expect(body.mermaid).toMatch(/^flowchart LR\n/);
    expect(body.mermaid).toContain('idp{{"Identity provider"}}');
    // What to do next, in the result itself: straight on to the script (decision 112).
    expect(body.nextStep).toMatch(/^Write the script next, with set_storyboard/);

    const project = orThrow(parseProject(readProjectFile(body.slug, "project.json")), "project");
    expect(project).toMatchObject({
      name: "Signing in with OAuth",
      origin: "mcp",
      gate: "graph",
      sources: [{ path: "src/auth/login.ts", commit: "abc1234" }],
      createdAt: NOW,
    });
    // The graph as sent, without the example file's $schema key.
    expect(parseGraph(readProjectFile(body.slug, "graph.json"))).toEqual(parseGraph(graphFile));
    const layout = parseLayout(readProjectFile(body.slug, "layout.json"), graph);
    expect(layout.ok).toBe(true);
    expect(published).toEqual([{ type: "project-created", slug: body.slug }]);
  });

  it("shows the shape of sources when they come in another", async () => {
    const lines = await fails("create_project", {
      graph: graphFile,
      sources: { commit: "abc1234", files: ["src/auth/login.ts"] },
    });
    expect(lines[0]).toMatch(/^sources: must be a list of \{ path, commit \}, one per file/);
    expect(lines[0]).toContain('[{"path":"src/auth/login.ts","commit":"abc1234"}]');
  });

  it("takes a name when one is given", async () => {
    const body = await succeeds("create_project", { name: "Login", graph: graphFile });
    expect(body.slug).toBe("login");
  });

  it("names each problem in the graph and arguments, and makes nothing", async () => {
    const lines = await fails("create_project", {
      graph: { ...graphFile, nodes: [{ id: "a", label: "A", kind: "robot" }] },
      sources: [{ path: "" }],
      extra: 1,
    });
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^graph\.nodes\[0\]\.kind: must be one of "actor", /),
        "sources[0].path: must not be empty",
        "extra: unknown key",
      ]),
    );
    expect((await succeeds("list_projects", {})).projects).toEqual([]);
  });
});

describe("approve_gate, for a user who asked to review", () => {
  beforeEach(async () => {
    await succeeds("set_defaults", { review: true });
  });

  it("approves the graph, then the script, when the user says so", async () => {
    const { slug, nextStep } = await succeeds("create_project", { graph: graphFile });
    expect(nextStep).toMatch(/^Show the user the graph \(its Mermaid/);
    expect(await succeeds("approve_gate", { slug, gate: "graph" })).toEqual({
      approved: "graph",
      gate: "script",
      preview: preview(slug),
    });
    const written = await succeeds("set_storyboard", { slug, storyboard: storyboardFile });
    expect(written.nextStep).toMatch(/^Show the user the script/);
    expect(written.nextStep).toMatch(/approve_gate/);
    expect(await succeeds("approve_gate", { slug, gate: "script" })).toMatchObject({
      approved: "script",
      gate: "style",
    });
    expect(published).toContainEqual({ type: "project-updated", slug });
  });

  it("approves only the gate the project is at, and a script only once there is one", async () => {
    const { slug } = await succeeds("create_project", { graph: graphFile });
    expect(await fails("approve_gate", { slug, gate: "script" })).toContain(
      "gate: the project is at the graph gate, not script",
    );
    await succeeds("approve_gate", { slug, gate: "graph" });
    expect(await fails("approve_gate", { slug, gate: "script" })).toContain(
      "storyboard.json: missing or broken: make the script before approving it",
    );
    expect(await fails("approve_gate", { slug: "nothing-here", gate: "graph" })).toContain(
      'slug: no project "nothing-here"',
    );
  });

  it("refuses a script before the user approves the graph", async () => {
    const { slug } = await succeeds("create_project", { graph: graphFile });
    const lines = await fails("set_storyboard", { slug, storyboard: storyboardFile });
    expect(lines[0]).toMatch(/^gate: the user has not approved the graph yet/);
    expect(readProjectFile(slug, "project.json")).toMatchObject({ gate: "graph" });
  });

  it("says in its description that only the user approves", async () => {
    const { tools } = await client.listTools();
    const approve = tools.find((t) => t.name === "approve_gate");
    expect(approve?.description).toMatch(/only after the user has said/);
    expect(approve?.description).toMatch(/asking for a video is not approving/i);
  });
});

describe("list_projects and get_project", () => {
  it("lists projects with a preview link each", async () => {
    const slug = await exampleProject();
    const body = await succeeds("list_projects", {});
    expect(body.projects).toEqual([
      {
        slug,
        name: "Signing in with OAuth",
        gate: "script",
        origin: "mcp",
        updatedAt: NOW,
        preview: preview(slug),
      },
    ]);
  });

  it("reads a project's files, its Mermaid and its preview link", async () => {
    const slug = await exampleProject();
    const body = await succeeds("get_project", { slug });
    expect(body.project.gate).toBe("script");
    expect(body.graph.title).toBe("Signing in with OAuth");
    expect(body.storyboard.scenes).toHaveLength(2);
    expect(body.layout.positions.user).toBeDefined();
    expect(body.config).toBeNull();
    expect(body.mermaid).toMatch(/^flowchart LR/);
    expect(body.preview).toBe(preview(slug));
  });

  it("says what each colour category looks like in the project's palette, to pick one by its colour", async () => {
    const slug = await exampleProject();
    expect((await succeeds("get_project", { slug })).colours.c2).toEqual({
      light: "#0f766e",
      dark: "#2dd4bf",
    });
    await succeeds("set_style", { slug, config: { theme: { palette: "ocean" } } });
    expect((await succeeds("get_project", { slug })).colours.c1.light).toBe("#7b3fe4");
  });

  it("names a project that does not exist", async () => {
    expect(await fails("get_project", { slug: "nope" })).toEqual(['slug: no project "nope"']);
    expect(await fails("get_project", {})).toEqual(["slug: required"]);
  });
});

describe("update_graph", () => {
  it("applies a JSON Patch, lays out again, and marks the beats that name what changed", async () => {
    const slug = await exampleProject();
    const at = graph.nodes.findIndex((n) => n.id === "idp");
    const body = await succeeds("update_graph", {
      slug,
      patch: [{ op: "replace", path: `/nodes/${at}/label`, value: "Google" }],
    });
    expect(body.mermaid).toContain('idp{{"Google"}}');
    expect(body.staleBeats.length).toBeGreaterThan(0);
    expect(readProjectFile(slug, "project.json").staleBeats).toEqual(body.staleBeats);
    expect(readProjectFile(slug, "graph.json").nodes[at].label).toBe("Google");
    expect(body.storyboardProblems).toEqual([]);
    expect(published.at(-1)).toEqual({ type: "project-updated", slug });
  });

  it("writes the change in the project's explain file, and refuses one while the file does not read", async () => {
    const slug = await exampleProject();
    const at = graph.nodes.findIndex((n) => n.id === "idp");
    await succeeds("update_graph", {
      slug,
      patch: [{ op: "replace", path: `/nodes/${at}/label`, value: "Google" }],
    });
    const file = join(projectsDir, slug, "project.explain");
    expect(readFileSync(file, "utf8")).toMatch(/^Google: /m);
    writeFileSync(file, "Stock: databse\n");
    const refused = await fails("update_graph", {
      slug,
      patch: [{ op: "replace", path: `/nodes/${at}/label`, value: "Okta" }],
    });
    expect(refused[0]).toMatch(/^project\.explain: line 1, column 8: .*fix project\.explain/);
    expect(readProjectFile(slug, "graph.json").nodes[at].label).toBe("Google");
  });

  it("replaces the whole graph, and says which storyboard lines no longer fit", async () => {
    const slug = await exampleProject();
    const smaller = { ...graphFile, nodes: graphFile.nodes.filter((n) => n.id !== "idp") };
    smaller.edges = graphFile.edges.filter((e) => e.from !== "idp" && e.to !== "idp");
    const body = await succeeds("update_graph", { slug, graph: smaller });
    expect(body.storyboardProblems.length).toBeGreaterThan(0);
    expect(body.storyboardProblems[0]).toMatch(/^storyboard\.json: scenes\[\d+\]/);
  });

  it("takes a graph or a patch, not both or neither, and names a failed patch step", async () => {
    const slug = await exampleProject();
    // An error about a project ends with its preview link.
    const link = `preview: ${preview(slug)}`;
    expect(await fails("update_graph", { slug })).toEqual([
      "(arguments): give graph or patch",
      link,
    ]);
    expect(await fails("update_graph", { slug, graph: graphFile, patch: [] })).toEqual([
      "(arguments): give graph or patch, not both",
      link,
    ]);
    const lines = await fails("update_graph", {
      slug,
      patch: [{ op: "test", path: "/title", value: "Something else" }],
    });
    expect(lines[0]).toMatch(/^patch\[0\]: /);
  });
});

describe("set_storyboard", () => {
  it("saves a storyboard that fits the graph and returns its estimated timing", async () => {
    const created = await approvedGraph({ graph: graphFile });
    const body = await succeeds("set_storyboard", {
      slug: created.slug,
      storyboard: storyboardFile,
    });
    expect(body.timing.scenes.map((s: { id: string }) => s.id)).toEqual(["sign_in", "exchange"]);
    expect(body.timing.duration).toBeGreaterThan(10);
    const [first, second] = body.timing.scenes;
    expect(first.start).toBe(0);
    expect(second.start).toBeGreaterThan(first.end);
    expect(body.preview).toBe(preview(created.slug));
  });

  it("names what does not fit the graph", async () => {
    const created = await approvedGraph({ graph: graphFile });
    const broken = structuredClone(storyboardFile);
    const [first] = broken.scenes;
    if (!first) throw new Error("the example has scenes");
    first.nodes = ["ghost"];
    const lines = await fails("set_storyboard", { slug: created.slug, storyboard: broken });
    expect(lines.some((l) => l.startsWith("storyboard.scenes[0].nodes[0]: "))).toBe(true);
  });

  it("clears a stale beat once the beat itself changes", async () => {
    const slug = await exampleProject();
    const at = graph.nodes.findIndex((n) => n.id === "idp");
    const { staleBeats } = await succeeds("update_graph", {
      slug,
      patch: [{ op: "replace", path: `/nodes/${at}/label`, value: "Google" }],
    });
    const [beat, ...rest] = staleBeats as string[];
    const sceneAt = storyboardFile.scenes.findIndex((s) => s.beats.some((b) => b.id === beat));
    const beatAt = storyboardFile.scenes[sceneAt]?.beats.findIndex((b) => b.id === beat);
    await succeeds("set_storyboard", {
      slug,
      patch: [
        {
          op: "replace",
          path: `/scenes/${sceneAt}/beats/${beatAt}/caption`,
          value: "Google asks the user to agree.",
        },
      ],
    });
    expect(readProjectFile(slug, "project.json").staleBeats).toEqual(rest);
  });

  it("needs the graph first", async () => {
    const { mkdirSync, writeFileSync } = await import("node:fs");
    mkdirSync(join(projectsDir, "bare"));
    writeFileSync(
      join(projectsDir, "bare", "project.json"),
      JSON.stringify({
        version: 1,
        name: "Bare",
        gate: "graph",
        staleBeats: [],
        origin: "mcp",
        createdAt: NOW,
        updatedAt: NOW,
      }),
    );
    expect(await fails("set_storyboard", { slug: "bare", storyboard: storyboardFile })).toEqual([
      "graph.json: missing; call create_project or update_graph first",
      `preview: ${preview("bare")}`,
    ]);
  });
});

describe("set_style", () => {
  it("sets the angle the scenes are seen from", async () => {
    const slug = await exampleProject();
    await succeeds("set_style", { slug, config: { angle: "wide" } });
    expect((await succeeds("get_project", { slug })).config.angle).toBe("wide");
    expect(await fails("set_style", { slug, config: { angle: "sideways" } })).toEqual(
      expect.arrayContaining([expect.stringMatching(/^config\.angle: /)]),
    );
  });

  it("sets the video's format, keeping its resolution (decision 067)", async () => {
    const slug = await exampleProject();
    await succeeds("set_style", { slug, config: { output: { format: "vertical" } } });
    expect((await succeeds("get_project", { slug })).config.output).toEqual({
      resolution: "1080p",
      format: "vertical",
    });
    expect(await fails("set_style", { slug, config: { output: { format: "square" } } })).toEqual(
      expect.arrayContaining([expect.stringMatching(/^config\.output\.format: /)]),
    );
  });

  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  it("merges settings into config.json, imports the logo and returns a preview link", async () => {
    const slug = await exampleProject();
    const body = await succeeds("set_style", {
      slug,
      config: { theme: { palette: "ocean" }, cards: { title: { title: "Sign in" } } },
      logo: {
        light: { dataUrl: `data:image/png;base64,${PNG.toString("base64")}` },
        corner: "bottom-right",
        align: "progress",
      },
    });
    expect(body.preview).toBe(preview(slug));
    const config = orThrow(parseConfig(readProjectFile(slug, "config.json")), "config");
    expect(config.theme).toEqual({ palette: "ocean", mode: "light" });
    expect(config.cards?.title).toEqual({ title: "Sign in" });
    expect(config.logo).toEqual({
      light: "logo-light.png",
      corner: "bottom-right",
      show: "both",
      align: "progress",
    });
    expect(body.config).toEqual(config);
    expect(readFileSync(join(projectsDir, slug, "assets", "logo-light.png"))).toEqual(PNG);
    // A style moves no gate: the script still waits for the user (decision 059).
    expect(readProjectFile(slug, "project.json").gate).toBe("script");

    // A second call keeps what the first set.
    await succeeds("set_style", { slug, config: { theme: { mode: "dark" } } });
    const again = orThrow(parseConfig(readProjectFile(slug, "config.json")), "config");
    expect(again.theme).toEqual({ palette: "ocean", mode: "dark" });
    expect(again.logo?.light).toBe("logo-light.png");
  });

  it("sets a scene's camera and how long the title card holds, and names what is out of range", async () => {
    const slug = await exampleProject();
    await succeeds("set_style", {
      slug,
      config: {
        camera: { sign_in: { zoom: 1.4, x: 0.1, y: -0.05 } },
        cards: { title: { title: "Sign in", seconds: 4 } },
      },
    });
    const { config } = await succeeds("get_project", { slug });
    expect(config.camera).toEqual({ sign_in: { zoom: 1.4, x: 0.1, y: -0.05 } });
    expect(config.cards.title.seconds).toBe(4);
    expect(
      await fails("set_style", {
        slug,
        config: {
          camera: { sign_in: { zoom: 3.5, x: 0, y: 0.9 } },
          cards: { title: { seconds: 1 } },
        },
      }),
    ).toEqual(
      expect.arrayContaining([
        "config.camera.sign_in.zoom: must be at most 3",
        "config.camera.sign_in.y: must be at most 0.5",
        "config.cards.title.seconds: must be at least 2",
      ]),
    );
  });

  it("names a bad setting or logo, and changes nothing", async () => {
    const slug = await exampleProject();
    const lines = await fails("set_style", {
      slug,
      config: { voice: { speed: 9 } },
      logo: { dark: { path: "relative.svg" } },
    });
    expect(lines).toEqual(
      expect.arrayContaining([
        "config.voice.speed: must be at most 2",
        "logo.dark.path: must be an absolute path",
      ]),
    );
    expect(() => readProjectFile(slug, "config.json")).toThrow();
  });
});

describe("review fixes", () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>';
  const dataUrl = (type: string, data: Buffer | string) =>
    `data:${type};base64,${Buffer.from(data).toString("base64")}`;

  it("ends an error about a project with that project's preview link", async () => {
    const slug = await exampleProject();
    const lines = await fails("update_graph", {
      slug,
      patch: [{ op: "test", path: "/title", value: "Something else" }],
    });
    expect(lines.at(-1)).toBe(`preview: ${preview(slug)}`);
  });

  it("checks a logo named in config like one sent as a file", async () => {
    const slug = await exampleProject();
    expect(await fails("set_style", { slug, config: { logo: { light: "nope.png" } } })).toEqual(
      expect.arrayContaining(["config.logo.light: assets/nope.png missing"]),
    );
  });

  it("removes a setting given as null", async () => {
    const slug = await exampleProject();
    await succeeds("set_style", { slug, config: { cards: { title: { title: "Sign in" } } } });
    await succeeds("set_style", { slug, config: { cards: { title: null } } });
    expect(readProjectFile(slug, "config.json").cards).toEqual({});
  });

  it("replaces a logo whose type changed, leaving no old file behind", async () => {
    const { existsSync } = await import("node:fs");
    const slug = await exampleProject();
    await succeeds("set_style", { slug, logo: { light: { dataUrl: dataUrl("image/png", PNG) } } });
    await succeeds("set_style", {
      slug,
      logo: { light: { dataUrl: dataUrl("image/svg+xml", SVG) } },
    });
    expect(existsSync(join(projectsDir, slug, "assets", "logo-light.png"))).toBe(false);
    expect(readProjectFile(slug, "config.json").logo.light).toBe("logo-light.svg");
  });

  it("warns when a broken layout.json or config.json is replaced", async () => {
    const { writeFileSync } = await import("node:fs");
    const slug = await exampleProject();
    writeFileSync(join(projectsDir, slug, "layout.json"), "{");
    const graphBody = await succeeds("update_graph", { slug, graph: graphFile });
    expect(graphBody.warnings).toEqual([
      "layout.json was broken, so the graph was laid out from scratch and any manual positions in it were dropped",
    ]);
    writeFileSync(join(projectsDir, slug, "config.json"), "{");
    const styleBody = await succeeds("set_style", { slug, config: { font: "inter" } });
    expect(styleBody.warnings).toEqual([
      "config.json was broken, so it was started again from these settings",
    ]);
  });

  it("keeps both of two edits made at the same time", async () => {
    const slug = await exampleProject();
    const label = (i: number, value: string) => ({
      slug,
      patch: [{ op: "replace", path: `/nodes/${i}/label`, value }],
    });
    await Promise.all([
      succeeds("update_graph", label(0, "First")),
      succeeds("update_graph", label(1, "Second")),
    ]);
    const nodes = readProjectFile(slug, "graph.json").nodes;
    expect([nodes[0].label, nodes[1].label]).toEqual(["First", "Second"]);
  });
});

describe("set_card", () => {
  const CARD = {
    version: 1,
    title: "Sign in without sharing a password",
    bullets: ["The app hands off to the provider.", "The app gets a token, never the password."],
  };

  it("saves the TL;DR card, which get_project then shows", async () => {
    const slug = await exampleProject();
    expect(await succeeds("set_card", { slug, card: CARD })).toEqual({
      card: CARD,
      preview: preview(slug),
    });
    expect(published).toContainEqual({ type: "project-updated", slug });
    expect((await succeeds("get_project", { slug })).card).toEqual(CARD);
  });

  it("names what is wrong in the card, and saves nothing", async () => {
    const slug = await exampleProject();
    const lines = await fails("set_card", {
      slug,
      card: { ...CARD, bullets: ["a", "b", "c", "d"] },
    });
    expect(lines[0]).toMatch(/^card\.bullets: /);
    expect((await succeeds("get_project", { slug })).card).toBeNull();
  });
});

describe("set_notes", () => {
  const NOTES = {
    version: 1,
    nodes: { idp: "Any OpenID Connect provider." },
    beats: { consent: { nodes: { idp: "It asks for the password here." } } },
  };

  it("saves the notes as notes.json, which the project's page then carries (decision 088)", async () => {
    const slug = await exampleProject();
    expect(await succeeds("set_notes", { slug, notes: NOTES })).toEqual({
      notes: NOTES,
      preview: preview(slug),
    });
    expect(published).toContainEqual({ type: "project-updated", slug });
    const loaded = await loadProject(join(projectsDir, slug));
    expect(loaded.ok && loaded.value.notes).toEqual(NOTES);
  });

  it("names a note on a part the graph does not have, and saves nothing", async () => {
    const slug = await exampleProject();
    const lines = await fails("set_notes", {
      slug,
      notes: { version: 1, edges: { nowhere: "No such edge." } },
    });
    expect(lines[0]).toBe("notes.edges.nowhere: no such edge");
    const loaded = await loadProject(join(projectsDir, slug));
    expect(loaded.ok && loaded.value.notes).toBeUndefined();
  });

  it("refuses a note too long to read at a glance, on a part or in a beat, and takes one that just fits", async () => {
    const slug = await exampleProject();
    const long = "x".repeat(141);
    const lines = await fails("set_notes", {
      slug,
      notes: { version: 1, nodes: { idp: long }, beats: { consent: { nodes: { idp: long } } } },
    });
    expect(lines.slice(0, 2)).toEqual([
      "notes.nodes.idp: 141 characters, max 140",
      "notes.beats.consent.nodes.idp: 141 characters, max 140",
    ]);
    const fits = { version: 1, nodes: { idp: "x".repeat(140) } };
    expect((await succeeds("set_notes", { slug, notes: fits })).notes).toEqual(fits);
  });

  it("carry the code behind a part and its status, and are given back whole (decisions 122, 132)", async () => {
    const slug = await exampleProject();
    const signature = "authorize(client: string, scope: string[]): Promise<Code>";
    const notes = {
      ...NOTES,
      code: { idp: [{ class: "IdentityProvider", signature }], login: [{ signature }] },
      status: { idp: "proposed", login: "new" },
    };
    expect((await succeeds("set_notes", { slug, notes })).notes).toEqual(notes);
    expect((await succeeds("get_project", { slug })).notes).toEqual(notes);
    const long = await fails("set_notes", {
      slug,
      notes: { version: 1, code: { idp: [{ signature: "x".repeat(301) }] } },
    });
    expect(long[0]).toBe("notes.code.idp[0].signature: 301 characters, max 300");
    const four = Array(4).fill({ signature });
    expect(await fails("set_notes", { slug, notes: { version: 1, code: { idp: four } } })).toEqual(
      expect.arrayContaining([expect.stringMatching(/^notes\.code\.idp: .*3/)]),
    );
  });

  it("are given back by get_project, so the next agent keeps them; a project with none has no such field", async () => {
    const slug = await exampleProject();
    expect(await succeeds("get_project", { slug })).not.toHaveProperty("notes");
    await succeeds("set_notes", { slug, notes: NOTES });
    expect((await succeeds("get_project", { slug })).notes).toEqual(NOTES);
  });

  it("are still read when written longer, before the limit came down, and named when broken", async () => {
    const slug = await exampleProject();
    const file = join(projectsDir, slug, "notes.json");
    const older = { version: 1, nodes: { idp: "x".repeat(280) } };
    writeFileSync(file, JSON.stringify(older));
    expect((await succeeds("get_project", { slug })).notes).toEqual(older);
    const loaded = await loadProject(join(projectsDir, slug));
    expect(loaded.ok && loaded.value.notes).toEqual(older);
    writeFileSync(file, "{ not json");
    const body = await succeeds("get_project", { slug });
    expect(body).not.toHaveProperty("notes");
    expect(body.problems[0].path).toMatch(/^notes\.json/);
  });

  it("are the next step once the script is saved, and the render is once they are written", async () => {
    const slug = await exampleProject();
    const patch = [{ op: "replace", path: "/scenes/0/title", value: "Signing in" }];
    expect((await succeeds("set_storyboard", { slug, patch })).nextStep).toMatch(
      /^Call set_notes .*then call render/,
    );
    await succeeds("set_notes", { slug, notes: NOTES });
    expect((await succeeds("set_storyboard", { slug, patch })).nextStep).toMatch(
      /^Call render now/,
    );
  });
});

describe("the notes for a user who reviews", () => {
  it("are named when a project is imported with its script, as the user may approve both in the app", async () => {
    await succeeds("set_defaults", { review: true });
    const text = readFileSync(
      new URL("../explain/fixtures/oauth-login.explain", import.meta.url),
      "utf8",
    );
    const imported = (about: string) =>
      succeeds("import_explain", { text: text.replace(/^(Browser: service.*)$/m, `$1${about}`) });
    const next = (await imported("")).nextStep;
    expect(next).toMatch(/^Show the user the graph .*Once it is approved, call set_notes/);
    expect((await imported("\n  about: What the buyer sees.")).nextStep).not.toContain("set_notes");
    // Before there is a script, the script is the next thing to write.
    const bare = await succeeds("create_project", { graph: graphFile });
    expect(bare.nextStep).not.toContain("set_notes");
  });
});

describe("set_brief and the house rules", () => {
  const BRIEF = {
    version: 1,
    audience: "Product managers",
    takeaway: "Sign-in never shows the app your password.",
    shape: "problem",
    hook: "Where does your password go when you sign in?",
    notes: "Leave out token refresh.",
  };

  it("saves the brief, which get_project then returns, and leaves the gate where it was", async () => {
    const { slug } = await succeeds("create_project", { graph: graphFile });
    const saved = await succeeds("set_brief", { slug, brief: BRIEF });
    expect(saved).toEqual({ brief: BRIEF, preview: preview(slug) });
    expect(published).toContainEqual({ type: "project-updated", slug });
    const body = await succeeds("get_project", { slug });
    expect(body.brief).toEqual(BRIEF);
    expect(body.project.gate).toBe("graph");
  });

  it("names what is wrong in the brief, and saves nothing", async () => {
    const { slug } = await succeeds("create_project", { graph: graphFile });
    expect(await fails("set_brief", { slug, brief: { version: 1, shape: "saga" } })).toEqual([
      'brief.shape: must be one of "problem", "before-after", "failure", "zoom"',
      `preview: ${preview(slug)}`,
    ]);
    expect((await succeeds("get_project", { slug })).brief).toBeNull();
  });

  it("gives the house rules in get_project, get_guide and the prompt", async () => {
    const { slug } = await succeeds("create_project", { graph: graphFile });
    expect((await succeeds("get_project", { slug })).houseRules).toBeNull();
    const rules = "- No jargon.\n- End with a link to the docs.";
    writeFileSync(join(projectsDir, "house-rules.md"), rules);
    expect((await succeeds("get_project", { slug })).houseRules).toBe(rules);
    const guide = await client.callTool({ name: "get_guide", arguments: {} });
    expect(guide.content).toEqual([{ type: "text", text: authoringGuide({ houseRules: rules }) }]);
    const { messages } = await client.getPrompt({ name: "explain_flow", arguments: {} });
    expect(messages[0]?.content).toEqual({
      type: "text",
      text: authoringGuide({ houseRules: rules }),
    });
  });
});

describe("house rules over the limit", () => {
  it("are named as the broken file by get_project and get_guide, not passed on", async () => {
    const { slug } = await succeeds("create_project", { graph: graphFile });
    writeFileSync(join(projectsDir, "house-rules.md"), "x".repeat(MAX_HOUSE_RULES + 1));
    expect((await fails("get_project", { slug }))[0]).toMatch(/^house-rules\.md/);
    const guide = await client.callTool({ name: "get_guide", arguments: {} });
    expect(guide.isError).toBe(true);
  });
});

describe("explaining a change", () => {
  it("sums up a change's video from its script, with the files it covers", async () => {
    const sources = [{ path: "src/auth/login.ts", commit: "9a4df3c2b1" }];
    const created = await approvedGraph({ graph: graphFile, sources });
    await succeeds("set_storyboard", { slug: created.slug, storyboard: storyboardFile });
    const body = await succeeds("explain_change", { slug: created.slug });
    expect(body).toEqual({
      summary: changeSummary({
        name: "Signing in with OAuth",
        storyboard: orThrow(parseStoryboard(storyboardJson, graph), "storyboard.json"),
        brief: null,
        sources,
      }),
      video: null,
      poster: null,
      gif: null,
      card: null,
      strip: null,
      diagram: null,
      // The graph as Mermaid needs no render: it is there to paste into the pull request.
      page: null,
      mermaid: sharedMermaid(graph),
      outdated: false,
      preview: preview(created.slug),
    });
  });

  it("links the video where it was put for readers, never a path on this machine", async () => {
    const slug = await exampleProject();
    const url = "https://github.com/acme/app/assets/video.mp4";
    const gif = "https://github.com/acme/app/assets/scene.gif";
    const linked = await succeeds("explain_change", { slug, video_url: url, gif_url: gif });
    expect(linked.summary).toContain(`[Watch the video](<${url}>)`);
    // The GIF plays inline where the summary is posted, under its name.
    expect(linked.summary.split("\n\n")[1]).toBe(`![A scene of the video](<${gif}>)`);
    for (const local of ["file:///Users/me/video.mp4", "http://127.0.0.1:3000/video.mp4"])
      for (const field of ["video_url", "gif_url"])
        expect(await fails("explain_change", { slug, [field]: local }), local).toEqual(
          expect.arrayContaining([expect.stringMatching(new RegExp(`^${field}: `))]),
        );
  });

  it("gives the newest render's light video, poster, GIF, card and diagram, and says when the script changed since", async () => {
    const slug = await exampleProject();
    const render = (stamp: string, createdAt: string) => {
      const dir = join(projectsDir, slug, "out", stamp);
      for (const theme of ["dark", "light"]) mkdirSync(join(dir, theme), { recursive: true });
      for (const file of [
        "dark/video.mp4",
        "light/video.mp4",
        "light/poster.png",
        "light/scene.gif",
        "dark/card.png",
        "light/storyboard.jpg",
        "light/diagram.png",
      ])
        writeFileSync(join(dir, file), "x");
      writeFileSync(
        join(dir, "render.json"),
        JSON.stringify({
          version: 1,
          createdAt,
          resolution: "1080p",
          themes: ["dark", "light"],
          seconds: 60,
        }),
      );
      return dir;
    };
    render("2026-11-20T09-00-00.000Z", "2026-11-20T09:00:00.000Z");
    const newest = render("2026-11-20T11-00-00.000Z", "2026-11-20T11:00:00.000Z");
    const body = await succeeds("explain_change", { slug });
    expect(body).toMatchObject({
      video: join(newest, "light", "video.mp4"),
      poster: join(newest, "light", "poster.png"),
      gif: join(newest, "light", "scene.gif"),
      // Only the dark theme has a card here, so the dark one is given.
      card: join(newest, "dark", "card.png"),
      strip: join(newest, "light", "storyboard.jpg"),
      diagram: join(newest, "light", "diagram.png"),
      outdated: false,
    });

    // A page made alone since is the page to share; the video is still the newest video.
    const stamp = "2026-11-20T12-00-00.000Z";
    const alone = join(projectsDir, slug, "out", stamp);
    mkdirSync(join(alone, "light"), { recursive: true });
    writeFileSync(join(alone, "light", "explainer.html"), "x");
    writeFileSync(
      join(alone, "render.json"),
      JSON.stringify({
        version: 1,
        createdAt: "2026-11-20T12:00:00.000Z",
        resolution: "1080p",
        themes: ["light"],
        seconds: 60,
        make: "page",
      }),
    );
    expect(await succeeds("explain_change", { slug })).toMatchObject({
      page: join(alone, "light", "explainer.html"),
      gif: join(newest, "light", "scene.gif"),
    });
    rmSync(alone, { recursive: true });
    // The project was last changed at 10:00 (NOW); a render from before then shows an older script.
    rmSync(newest, { recursive: true });
    expect((await succeeds("explain_change", { slug })).outdated).toBe(true);
  });

  it("asks for the script first, as the summary is made from it", async () => {
    const created = await approvedGraph({ graph: graphFile });
    expect(await fails("explain_change", { slug: created.slug })).toContain(
      "storyboard: there is no script yet: write it with set_storyboard first",
    );
  });

  it("offers the explain_change prompt: the change, how to tell it, then the guide", async () => {
    const { messages } = await client.getPrompt({
      name: "explain_change",
      arguments: { change: "pull request #105" },
    });
    const text = messages.map((m) => (m.content.type === "text" ? m.content.text : "")).join("\n");
    expect(text.split("\n")[0]).toContain("pull request #105");
    expect(text).toContain(CHANGE_GUIDE);
    expect(text).toContain(authoringGuide());
  });
});

describe("the interactive page in the chat (MCP Apps)", () => {
  /** A finished render with one theme's interactive page, carrying `data`. */
  const rendered = (slug: string, theme: string, data: unknown, hour = "11") => {
    const dir = join(projectsDir, slug, "out", `2026-11-20T${hour}-00-00.000Z`);
    mkdirSync(join(dir, theme), { recursive: true });
    writeFileSync(
      join(dir, "render.json"),
      JSON.stringify({
        version: 1,
        createdAt: `2026-11-20T${hour}:00:00.000Z`,
        resolution: "1080p",
        themes: [theme],
        seconds: 60,
      }),
    );
    writeFileSync(join(dir, theme, "explainer.html"), explainerHtml(PAGE, data as never));
    return join(dir, theme, "explainer.html");
  };
  const show = async (args: Record<string, unknown>) => {
    const result = await client.callTool({ name: "show_explainer", arguments: args });
    const content = result.content as { type: string; text: string }[];
    return { result, body: JSON.parse(content.map((c) => c.text).join("\n")) };
  };

  it("links show_explainer to the page, which the host reads as an MCP App", async () => {
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === "show_explainer");
    expect(tool?._meta).toEqual({ ui: { resourceUri: EXPLAINER_APP.uri } });
    const { contents } = await client.readResource({ uri: EXPLAINER_APP.uri });
    expect(contents).toHaveLength(1);
    expect(contents[0]).toMatchObject({ uri: EXPLAINER_APP.uri, mimeType: EXPLAINER_APP.mimeType });
    const html = (contents[0] as { text: string }).text;
    // The page with its script and stylesheet inlined, and no project: the tool's result brings it.
    expect(html).toContain('<script type="module">start()</script>');
    expect(html).toContain("<style>body{}</style>");
    expect(html).toContain('<script type="application/json" id="explainer-project"></script>');
  });

  it("shows a project before it is rendered, silent, in its theme", async () => {
    const slug = await exampleProject();
    const { result, body } = await show({ slug });
    expect(body).toEqual({
      slug,
      theme: "light",
      title: "Signing in with OAuth",
      from: "the project as it stands, with no rendered page: silent, timed by estimate",
      file: null,
      preview: preview(slug),
    });
    // The page's data goes to the page alone, in _meta, never into the agent's context.
    const data = orThrow(
      parseWithSchema((result._meta as Record<string, unknown>)[EXPLAINER_APP.metaKey]),
      "data",
    );
    expect(data.mode).toBe("light");
    expect(data.voice).toBeUndefined();
    expect(Object.keys(data.fonts).length).toBeGreaterThan(0);
  });

  it("names its files where the user's machine has them, when the app runs in a container", async () => {
    const slug = await exampleProject();
    const { result: first } = await show({ slug });
    const data = (first._meta as Record<string, unknown>)[EXPLAINER_APP.metaKey] as object;
    rendered(slug, "light", data);
    const inDocker = await clientWith({ hostProjectsDir: "/Users/someone/explain-it/" });
    const result = await inDocker.callTool({ name: "show_explainer", arguments: { slug } });
    await inDocker.close();
    const body = JSON.parse((result.content as { text: string }[])[0]?.text ?? "");
    expect(body.file).toBe(
      `/Users/someone/explain-it/${slug}/out/2026-11-20T11-00-00.000Z/light/explainer.html`,
    );
    // The page's data is the same wherever the files are.
    expect((result._meta as Record<string, unknown>)[EXPLAINER_APP.metaKey]).toEqual(data);
  });

  it("leaves alone what only mentions the folder, or names another beside it", async () => {
    const slug = await exampleProject();
    const inDocker = await clientWith({ hostProjectsDir: "/Users/someone/explain-it" });
    const notes = `Not ${projectsDir}/x, nor ${projectsDir}-old.`;
    const sibling = `${projectsDir}-old/logo.png`;
    const result = await inDocker.callTool({
      name: "set_brief",
      arguments: { slug, brief: { version: 1, notes, takeaway: sibling } },
    });
    await inDocker.close();
    const body = JSON.parse((result.content as { text: string }[])[0]?.text ?? "");
    expect(body.brief).toMatchObject({ notes, takeaway: sibling });
  });

  it("shows the newest render's page, voice and all, in the theme asked for", async () => {
    const slug = await exampleProject();
    const { result: first } = await show({ slug });
    const data = (first._meta as Record<string, unknown>)[EXPLAINER_APP.metaKey] as object;
    const voiced = { ...data, mode: "dark", voice: `${VOICE_PREFIX}AAAA` };
    const file = rendered(slug, "dark", voiced);
    const { result, body } = await show({ slug, theme: "dark" });
    expect(body).toMatchObject({
      from: "the render of 2026-11-20T11:00:00.000Z, with its voice",
      file,
    });
    expect((result._meta as Record<string, unknown>)[EXPLAINER_APP.metaKey]).toEqual(voiced);
    // Asked for a theme the render does not have, it shows the project in that theme.
    expect((await show({ slug, theme: "light" })).body.file).toBeNull();
  });

  it("looks past a newer render without the theme, or whose page does not read, to an older one", async () => {
    const slug = await exampleProject();
    const { result: first } = await show({ slug });
    const data = (first._meta as Record<string, unknown>)[EXPLAINER_APP.metaKey] as object;
    const older = rendered(slug, "light", data, "09");
    rendered(slug, "dark", { ...data, mode: "dark" }, "11");
    const { body } = await show({ slug });
    expect(body).toMatchObject({
      from: "the render of 2026-11-20T09:00:00.000Z, silent",
      file: older,
    });
    // A page cut short is passed over too.
    const broken = rendered(slug, "light", data, "10");
    writeFileSync(broken, readFileSync(broken, "utf8").slice(0, 400));
    expect((await show({ slug })).body.file).toBe(older);
  });

  it.skipIf(!hasFfmpeg)(
    "carries the voice before a render, once every line is in the voice cache (ffmpeg)",
    async () => {
      const slug = await exampleProject();
      const project = orThrow(await loadProject(join(projectsDir, slug)), "project");
      const voice = { projectDir: join(projectsDir, slug), voice: project.config.voice };
      const silent = await show({ slug });
      expect(
        (silent.result._meta as Record<string, unknown>)[EXPLAINER_APP.metaKey],
      ).not.toHaveProperty("voice");
      await generateVoice({ ...voice, storyboard: project.storyboard, tts: fakeTts().tts });
      const { result, body } = await show({ slug });
      expect(body.from).toBe(
        "the project as it stands, with no rendered page: with its voice, timed by the voice in the cache",
      );
      const data = orThrow(
        parseWithSchema((result._meta as Record<string, unknown>)[EXPLAINER_APP.metaKey]),
        "data",
      );
      expect(data.voice).toMatch(/^data:audio\/mp4;base64,/);
      // Timed by the voice, as the video would be.
      expect(Object.keys(data.narration as object).length).toBeGreaterThan(0);
    },
    60_000,
  );

  it("gives the page its project by a tool of its own, for hosts that drop _meta", async () => {
    const slug = await exampleProject();
    const { tools } = await client.listTools();
    // Only the page calls it: a host that draws MCP Apps keeps it from the agent.
    expect(tools.find((t) => t.name === "explainer_data")?._meta).toEqual({
      ui: { resourceUri: EXPLAINER_APP.uri, visibility: ["app"] },
    });
    const { result: shown } = await show({ slug, theme: "dark" });
    const fetched = await client.callTool({
      name: "explainer_data",
      arguments: { slug, theme: "dark" },
    });
    // As text: a host may drop structuredContent too, and the agent never sees this tool's result.
    expect(JSON.parse((fetched.content as { text: string }[])[0]?.text ?? "")).toEqual(
      (shown._meta as Record<string, unknown>)[EXPLAINER_APP.metaKey],
    );
    expect(await fails("explainer_data", { slug: "nope" })).toContain('slug: no project "nope"');
    // And as a resource, for hosts that keep app-only tools from the page as well (Cursor).
    const { contents } = await client.readResource({ uri: explainerDataUri(slug, "dark") });
    expect(JSON.parse((contents[0] as { text: string }).text)).toEqual(
      (shown._meta as Record<string, unknown>)[EXPLAINER_APP.metaKey],
    );
    // Without a theme, in the project's own.
    const plain = await client.readResource({ uri: explainerDataUri(slug) });
    expect(JSON.parse((plain.contents[0] as { text: string }).text).mode).toBe("light");
  });

  it("names what stops a project from showing", async () => {
    expect(await fails("show_explainer", { slug: "nope" })).toContain('slug: no project "nope"');
    const created = await approvedGraph({ graph: graphFile });
    expect((await fails("show_explainer", { slug: created.slug }))[0]).toMatch(/^storyboard/);
  });
});

describe("guidance", () => {
  it("offers the explain_flow and explain_change prompts, each with an optional subject", async () => {
    const { prompts } = await client.listPrompts();
    expect(prompts).toEqual([
      expect.objectContaining({
        name: "explain_flow",
        arguments: [expect.objectContaining({ name: "topic", required: false })],
      }),
      expect.objectContaining({
        name: "explain_change",
        arguments: [expect.objectContaining({ name: "change", required: false })],
      }),
    ]);
  });

  it("opens the prompt with the topic, then the whole guide", async () => {
    const { messages } = await client.getPrompt({
      name: "explain_flow",
      arguments: { topic: "how login works" },
    });
    const text = messages.map((m) => (m.content.type === "text" ? m.content.text : "")).join("\n");
    expect(text.split("\n")[0]).toContain("how login works");
    expect(text).toContain(authoringGuide());
    const plain = await client.getPrompt({ name: "explain_flow", arguments: {} });
    expect(plain.messages[0]?.content).toEqual({ type: "text", text: authoringGuide() });
  });

  it("gives the same guide to an agent through get_guide, as plain text", async () => {
    const result = await client.callTool({ name: "get_guide", arguments: {} });
    expect(result.content).toEqual([{ type: "text", text: authoringGuide() }]);
  });

  it("describes the formats in the graph and storyboard tools, and points at the guide", async () => {
    const { tools } = await client.listTools();
    const description = (name: string) => tools.find((t) => t.name === name)?.description ?? "";
    expect(description("create_project")).toContain(graphSummary());
    expect(description("update_graph")).toContain(graphSummary());
    expect(description("set_storyboard")).toContain(storyboardSummary());
  });
});
