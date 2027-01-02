import {
  chmodSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fakeTts } from "../audio/fake-tts.testing.ts";
import { readFileText } from "../explain/file.ts";
import { parseGraph } from "../schema/graph.ts";
import { createApp } from "./app.ts";
import { EXPLAIN_FILE } from "./explain-file.ts";
import { laidOut } from "./graphs.ts";
import { settingsStore } from "./settings.ts";

const example = new URL("../../examples/oauth-login/", import.meta.url).pathname;
const NOW = "2026-12-20T10:00:00.000Z";
const SLUG = "oauth";
const JSON_FILES = ["graph.json", "storyboard.json", "config.json", "layout.json"] as const;

let projectsDir: string;
let app: ReturnType<typeof createApp>;
beforeEach(() => {
  projectsDir = mkdtempSync(join(tmpdir(), "explain-it-file-"));
  app = createApp({
    projectsDir,
    now: () => new Date(NOW),
    tts: fakeTts().tts,
    settings: settingsStore({ envFile: join(projectsDir, ".env"), environment: {} }),
  });
  // An old project: its JSON files, with no explain file yet.
  cpSync(example, join(projectsDir, SLUG), {
    recursive: true,
    filter: (source) => !source.includes("/out") && !source.endsWith(EXPLAIN_FILE),
  });
});
afterEach(() => rmSync(projectsDir, { recursive: true, force: true }));

const file = (name: string) => join(projectsDir, SLUG, name);
const text = () => readFileSync(file(EXPLAIN_FILE), "utf8");
/** Writes the explain file by hand, a moment later than the last change. */
const typeIn = (next: string) => {
  writeFileSync(file(EXPLAIN_FILE), next);
  const later = new Date("2026-12-20T11:00:00.000Z");
  utimesSync(file(EXPLAIN_FILE), later, later);
};
const open = async () => {
  const response = await app.request(`/api/projects/${SLUG}`);
  expect(response.status).toBe(200);
  return response.json();
};
const putStyle = (config: unknown) =>
  app.request(`/api/projects/${SLUG}/style`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ config }),
  });

describe("a project made before its explain file", () => {
  it("is moved over when it opens: the file says it, and its other files stay the same", async () => {
    const before = Object.fromEntries(JSON_FILES.map((f) => [f, readFileSync(file(f), "utf8")]));
    const opened = await open();
    expect(opened.problems).toEqual([]);
    expect(text()).toMatch(/^title: Signing in with OAuth$/m);
    expect(text()).toMatch(/^voice: /m);
    for (const f of JSON_FILES) expect(readFileSync(file(f), "utf8")).toBe(before[f]);
  });

  it("is moved over even where the text says it differently, naming what changed in the file", async () => {
    writeFileSync(
      file("notes.json"),
      JSON.stringify({ version: 1, nodes: { user: "Who signs in,\nwith a password." } }),
    );
    await open();
    expect(text()).toMatch(/^\/\/ .*the about: of node "user"/m);
    expect(JSON.parse(readFileSync(file("notes.json"), "utf8")).nodes.user).toBe(
      "Who signs in, with a password.",
    );
    // Said once: the file is the project's now, and opening it again changes nothing.
    const moved = text();
    await open();
    expect(text()).toBe(moved);
  });

  it("keeps a node's code and status in the file, and after an edit there (decision 122)", async () => {
    const notes = {
      version: 1,
      code: { user: [{ class: "Person", signature: "signIn(password: string): void" }] },
      status: { user: "changed" },
    };
    writeFileSync(file("notes.json"), JSON.stringify(notes));
    await open();
    expect(text()).toContain("  code Person: signIn(password: string): void\n  status: changed\n");
    writeFileSync(file("project.explain"), text().replace("status: changed", "status: removed"));
    await open();
    expect(JSON.parse(readFileSync(file("notes.json"), "utf8"))).toEqual({
      ...notes,
      status: { user: "removed" },
    });
  });
});

describe("the explain file as the source", () => {
  it("takes code and a status typed under an arrow (decision 132)", async () => {
    await open();
    const arrow = /^Browser -> Identity provider: .*$/m.exec(text())?.[0];
    if (!arrow) throw new Error("no arrow to type under");
    typeIn(text().replace(arrow, `${arrow}\n  code: redirect(to: URL)\n  status: proposed`));
    expect((await open()).problems).toEqual([]);
    const notes = JSON.parse(readFileSync(file("notes.json"), "utf8"));
    expect(notes).toMatchObject({
      code: { authorize: [{ signature: "redirect(to: URL)" }] },
      status: { authorize: "proposed" },
    });
  });

  it("takes a change made in a panel, keeping what was typed around it", async () => {
    await open();
    typeIn(`// Our sign-in, as the team tells it\n${text()}`);
    await open();
    expect((await putStyle({ font: "manrope" })).status).toBe(200);
    expect(text()).toMatch(/^font: manrope$/m);
    expect(text().startsWith("// Our sign-in, as the team tells it\n")).toBe(true);
  });

  it("shows an edit made in the file, as a panel's edit would: the beats it touches go stale", async () => {
    await open();
    typeIn(text().replace(/^User: actor/m, "User: external"));
    const opened = await open();
    expect(opened.graph.nodes.find((n: { id: string }) => n.id === "user").kind).toBe("external");
    expect(opened.project.staleBeats).toContain("start");
    expect(JSON.parse(readFileSync(file("graph.json"), "utf8")).nodes[0].kind).toBe("external");
  });

  it("shows a box placed by hand in layout.json as `at` on its line", async () => {
    await open();
    // As the checks' layout fix places a box: laid out again with it where it was put.
    const graph = parseGraph(JSON.parse(readFileSync(file("graph.json"), "utf8")));
    if (!graph.ok) throw new Error("bad example graph");
    const place = { x: 12, y: 0.5 };
    const placed = await laidOut(graph.value, { overrides: { browser: place } });
    if (!placed.ok) throw new Error(JSON.stringify(placed.errors));
    writeFileSync(file("layout.json"), JSON.stringify(placed.value));
    await open();
    expect(text()).toMatch(new RegExp(`^Browser: .*at ${place.x} ${place.y}\\]$`, "m"));
  });

  it("places a box where the file says", async () => {
    await open();
    typeIn(text().replace(/^(Browser: [a-z]+)( \[(.*)\])?$/m, "$1 [at 30 30]"));
    const opened = await open();
    expect(opened.layout.overrides).toEqual({ browser: { x: 30, y: 30 } });
    expect(opened.layout.positions.browser).toEqual({ x: 30, y: 30 });
  });

  it("keeps a typed place the layout snaps, with the comments around it", async () => {
    await open();
    typeIn(
      `// placed by hand\n${text().replace(/^(Browser: [a-z]+)( \[(.*)\])?$/m, "$1 [at 30.3 30]")}`,
    );
    const opened = await open();
    expect(opened.layout.overrides).toEqual({ browser: { x: 30.5, y: 30 } });
    expect(text()).toMatch(/^\/\/ placed by hand$/m);
    expect(text()).toContain("[at 30.3 30]");
  });

  // Root writes anywhere, as in a Docker image, so there the folder is not read-only.
  it.skipIf(process.getuid?.() === 0)(
    "opens a project in a folder it cannot write to, as it is",
    async () => {
      chmodSync(join(projectsDir, SLUG), 0o555);
      try {
        const opened = await open();
        expect(opened.problems).toEqual([]);
        expect(existsSync(file(EXPLAIN_FILE))).toBe(false);
      } finally {
        chmodSync(join(projectsDir, SLUG), 0o755);
      }
    },
  );

  it("keeps the last good project while the file does not read, and refuses changes until it does", async () => {
    await open();
    const graph = readFileSync(file("graph.json"), "utf8");
    typeIn(`${text()}\nStock: databse\n`);
    const opened = await open();
    expect(opened.graph).not.toBeNull();
    expect(opened.problems).toEqual([
      expect.objectContaining({ path: expect.stringMatching(/^project\.explain: line \d+/) }),
    ]);
    const refused = await putStyle({ font: "manrope" });
    expect(refused.status).toBe(409);
    expect((await refused.json()).errors[0].path).toMatch(/^project\.explain: line \d+/);
    expect(readFileSync(file("graph.json"), "utf8")).toBe(graph);
    expect(text()).toContain("Stock: databse");
  });

  it("writes no file for a project with no graph yet", async () => {
    const created = await app.request("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Empty" }),
    });
    const { slug } = await created.json();
    await app.request(`/api/projects/${slug}`);
    expect(existsSync(join(projectsDir, slug, EXPLAIN_FILE))).toBe(false);
  });
});

describe("the examples' explain files", () => {
  it.each(["checkout", "ci-pipeline", "oauth-login"])(
    "say what %s's other files say, so opening it changes nothing",
    async (name) => {
      const folder = new URL(`../../examples/${name}/`, import.meta.url).pathname;
      const files = [EXPLAIN_FILE, ".explain-hash", ...JSON_FILES, "project.json"];
      const before = files.map((f) => readFileSync(join(folder, f), "utf8"));
      cpSync(folder, join(projectsDir, name), { recursive: true });
      const response = await app.request(`/api/projects/${name}`);
      expect((await response.json()).problems).toEqual([]);
      expect(files.map((f) => readFileSync(join(projectsDir, name, f), "utf8"))).toEqual(before);
      // Its notes are said twice too: a change to one alone would be lost when the file is next read in.
      const said = readFileText(readFileSync(join(folder, EXPLAIN_FILE), "utf8"));
      const notes = join(folder, "notes.json");
      const { $schema: _, ...kept } = existsSync(notes)
        ? JSON.parse(readFileSync(notes, "utf8"))
        : {};
      expect(said.ok && (said.value.notes ?? {})).toEqual(kept);
    },
  );
});

describe("/api/projects/:slug/explain, a file out to an editor and back (20.11)", () => {
  const put = (next: string, slug = SLUG) =>
    app.request(`/api/projects/${slug}/explain`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: next }),
    });
  const get = async () => (await app.request(`/api/projects/${SLUG}/explain`)).json();

  it("gives the project's file, and takes an edited copy in its place", async () => {
    const { text: out } = await get();
    expect(out).toBe(text());
    const edited = out.replace("title: Signing in with OAuth", "title: Signing in, again");
    const response = await put(edited);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ notes: [] });
    const opened = await open();
    expect(opened.graph.title).toBe("Signing in, again");
    expect(opened.problems).toEqual([]);
    // The comments and lines are as they came, not written again.
    expect(text()).toBe(edited);
  });

  it("refuses text that does not read, by line, and leaves the project as it was", async () => {
    const before = (await get()).text;
    const response = await put(`${before}\nnonsense here\n`);
    expect(response.status).toBe(400);
    expect((await response.json()).errors[0].path).toMatch(/line \d+/i);
    expect(text()).toBe(before);
  });

  it("gives out a file that does not read, and takes the one that puts it right", async () => {
    const good = (await get()).text;
    typeIn(`${good}\nnonsense here\n`);
    expect((await open()).problems).not.toEqual([]);
    expect((await get()).text).toContain("nonsense here");
    expect((await put(good)).status).toBe(200);
    expect((await open()).problems).toEqual([]);
  });

  it("takes a graph alone in place of a graph and a script", async () => {
    const { text: out } = await get();
    expect((await put(out.slice(0, out.indexOf("\n# ")))).status).toBe(200);
    const opened = await open();
    expect(opened.graph).not.toBeNull();
    expect(opened.storyboard).toBeNull();
    expect(opened.problems).toEqual([]);
  });

  it("leaves out a logo the project has no picture of, and says so", async () => {
    const before = (await get()).text;
    const response = await put(before.replace(/^logo: .*$/m, "logo: elsewhere.svg"));
    expect(response.status).toBe(200);
    expect((await response.json()).notes).toEqual([
      expect.stringMatching(/elsewhere\.svg.*Style gate/),
    ]);
    const opened = await open();
    expect(opened.config.logo).toBeUndefined();
    expect(opened.problems).toEqual([]);
    expect(text()).not.toContain("elsewhere.svg");
  });

  it("says which of the project's files is broken, rather than saving over part of it", async () => {
    const before = (await get()).text;
    writeFileSync(file("notes.json"), "{ not json");
    const response = await put(before.replace(/^title: .*$/m, "title: Another"));
    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).toContain("notes.json");
    expect(text()).toBe(before);
  });

  it("gives a new project its first graph and script", async () => {
    const good = (await get()).text;
    await app.request("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Brought" }),
    });
    expect(await (await app.request("/api/projects/brought/explain")).json()).toEqual({
      text: null,
    });
    expect((await put(good, "brought")).status).toBe(200);
    const brought = await (await app.request("/api/projects/brought")).json();
    const from = await open();
    // The example's own files also name their schema, for editors.
    const { $schema: _graph, ...graph } = from.graph;
    const { $schema: _script, ...storyboard } = from.storyboard;
    expect(brought.graph).toEqual(graph);
    expect(brought.storyboard).toEqual(storyboard);
    expect(brought.project.name).toBe("Brought");
  });

  it("answers 404 for a project that does not exist, and 400 for no text", async () => {
    expect((await put("title: x", "nobody")).status).toBe(404);
    expect((await app.request("/api/projects/nobody/explain")).status).toBe(404);
    expect((await put("")).status).toBe(400);
  });
});
