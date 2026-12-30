import { type ChildProcess, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasChrome } from "../render/chrome.testing.ts";
import { isProjectOutput } from "../render/project-output.ts";
import { launchBrowser } from "../render/render.ts";
import { DEFAULT_HOST } from "../schema/address.ts";
import { MAX_PROJECT_NAME } from "../schema/project.ts";
import { RENDER_MANIFEST } from "../schema/render.ts";
import { SUGGESTED_MODEL } from "../schema/settings.ts";
import { linkPayload, MAKE_ROUTE } from "../share/link.ts";
import { clockTime } from "../web/preview-time.ts";
import { CONVERSATION, CONVERSATION_PROJECT } from "./assistant-conversation.ts";

// The web app in a real browser (AGENTS.md, Tests, layer 5): skipped without Chrome, as on CI.

/** The preview's soundtrack is mastered with ffmpeg, as the render's is. */
const hasFfmpeg = await new Promise<boolean>((done) =>
  spawn("ffmpeg", ["-version"], { stdio: "ignore" })
    .once("exit", (code) => done(code === 0))
    .once("error", () => done(false)),
);

const root = new URL("../../", import.meta.url).pathname;
const example = join(root, "examples", "oauth-login");
/** The example's graph, as an agent sends it to `create_project`. */
const { $schema: _graphSchema, ...exampleGraph } = JSON.parse(
  readFileSync(join(example, "graph.json"), "utf8"),
);
/** How long a step waits for the page: beside the rest of the suite, the first Mermaid parse is slow. */
const SOON = { timeout: 15_000 };

/** The page's parts, found by their roles and labels rather than by how they look. */
const GATES = "[aria-label=Gates]";
const CURRENT_GATE = `${GATES} [data-state=current]`;
const MESSAGES = "[aria-label=Messages] > li";
const MESSAGES_LIST = "[aria-label=Messages]";
const DIAGRAM = "[aria-label='The graph as a diagram']";
const PROJECTS = "[aria-label=Projects] > li";
const GRAPH_GATE = "[aria-label='Graph gate']";
/** The panel beside the picture, whose tabs are the chat and the gate's editing. */
const SIDE = "aside[aria-label='Chat and editing']";
const CHAT_TAB = `${SIDE} [role=tab]:has-text('Chat')`;
const EDIT_TAB = `${SIDE} [role=tab]:has-text('Edit')`;

/** Ports away from the defaults, so a developer's own app on 3000 and 3001 is left alone. */
const START_PORT = 3457;
const DEV_PORT = 3458;
const DEV_API = 3459;

/** Whether something already listens on a port. */
const inUse = (port: number) =>
  new Promise<boolean>((done) => {
    const socket = connect(port, DEFAULT_HOST);
    socket.once("connect", () => {
      socket.destroy();
      done(true);
    });
    socket.once("error", () => done(false));
  });

/** Fails, rather than skips, when a port the test needs is taken: a silent skip would pass the pre-push hook untested. */
const needFree = async (...ports: number[]) => {
  for (const port of ports)
    if (await inUse(port))
      throw new Error(`port ${port} is in use; the web app test needs it free`);
};

const waitUntilUp = async (url: string, output: () => string) => {
  // Up to a minute: beside the rest of the suite's browsers, a server can start slowly.
  for (let i = 0; i < 300; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${url} did not come up:\n${output()}`);
};

type Server = { readonly url: string; readonly stop: () => Promise<void> };

/** Every server the tests started, so each is stopped even when starting it failed. */
const running = new Set<ChildProcess>();

/** Starts a server; its error output is kept for when it fails to come up. */
const launch = (args: readonly string[], env: Record<string, string>) => {
  const child = spawn(process.execPath, args, {
    cwd: root,
    // The assistant answers from the recorded fixtures: no key, and the same answers every run.
    env: { ...process.env, LLM_FIXTURES: join(root, "src", "llm", "fixtures"), ...env },
    stdio: ["ignore", "ignore", "pipe"],
  });
  running.add(child);
  child.once("exit", () => running.delete(child));
  let errors = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    errors = (errors + chunk.toString()).slice(-4000);
  });
  return { child, output: () => errors };
};

/** Stops a server, and kills it if it has not stopped within five seconds. */
const stopped = (child: ChildProcess) =>
  new Promise<void>((done) => {
    if (child.exitCode !== null || child.signalCode !== null) return done();
    const kill = setTimeout(() => child.kill("SIGKILL"), 5_000);
    child.once("exit", () => {
      clearTimeout(kill);
      done();
    });
    child.kill("SIGTERM");
  });

/** `npm start`: the built web app and the API in one process. */
const startServer = async (projectsDir: string): Promise<Server> => {
  const { child, output } = launch(["src/server/main.ts"], {
    PORT: String(START_PORT),
    PROJECTS_DIR: projectsDir,
    VOICE: "tone",
    ENV_FILE: join(projectsDir, ".env"),
  });
  const url = `http://${DEFAULT_HOST}:${START_PORT}`;
  await waitUntilUp(`${url}/api/projects`, output);
  return { url, stop: () => stopped(child) };
};

/** `npm run dev`: Vite's dev server, passing /api through to the API. */
const devServer = async (projectsDir: string): Promise<Server> => {
  const { child, output } = launch(["scripts/dev.ts"], {
    PORT: String(DEV_PORT),
    DEV_API_PORT: String(DEV_API),
    PROJECTS_DIR: projectsDir,
    VOICE: "tone",
    ENV_FILE: join(projectsDir, ".env"),
  });
  const url = `http://${DEFAULT_HOST}:${DEV_PORT}`;
  await waitUntilUp(`${url}/api/projects`, output);
  await waitUntilUp(url, output);
  return { url, stop: () => stopped(child) };
};

/** The example under `slug`, moved back to `gate`. */
const exampleAt = (projectsDir: string, slug: string, gate: string) => {
  const dir = join(projectsDir, slug);
  cpSync(example, dir, { recursive: true, filter: (source) => !isProjectOutput(source) });
  const file = join(dir, "project.json");
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), gate }));
};

/** A 1 × 1 PNG: small, and an image the preview can draw. */
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

/** The flow 3.1 checked by hand, and 3.3's chat and gates, on one running app. */
const flow = (
  serve: (projectsDir: string) => Promise<Server>,
  { restart, ports }: { restart: boolean; ports: readonly number[] },
) => {
  let browser: Browser;
  let page: Page;
  let projectsDir: string;
  let server: Server;

  beforeAll(async () => {
    await needFree(...ports);
    projectsDir = mkdtempSync(join(tmpdir(), "explain-it-web-"));
    server = await serve(projectsDir);
    browser = await launchBrowser();
    page = await browser.newPage();
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
    await Promise.all([...running].map(stopped));
    if (projectsDir) rmSync(projectsDir, { recursive: true, force: true });
  }, 30_000);

  it("names the error for a name that is too long", async () => {
    await page.goto(`${server.url}/`);
    await page.fill("#new-project-name", "x".repeat(MAX_PROJECT_NAME + 1));
    await page.click("text=Create");
    await expect.poll(() => page.textContent("#new-project-errors"), SOON).toContain("name");
    // The box to put right is the one typed in next.
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("new-project-name");
  });

  it("creates a project and opens it at the graph gate", async () => {
    await page.fill("#new-project-name", "OAuth login");
    await page.click("text=Create");
    await page.waitForURL(/#\/projects\/oauth-login$/);
    await expect
      .poll(() => page.getAttribute(CURRENT_GATE, "href"), SOON)
      .toBe("#/projects/oauth-login/graph");
    // An address naming a gate not reached yet is corrected to the gate reached.
    await page.goto(`${server.url}/#/projects/oauth-login/render`);
    await page.waitForURL(/#\/projects\/oauth-login\/graph$/);
  });

  it("keeps the chat, with the assistant's reply, across a restart", async () => {
    await page.fill("#chat-text", "Explain how OAuth login works");
    await page.press("#chat-text", "Enter");
    await expect.poll(() => page.locator(MESSAGES).count(), SOON).toBe(2);
    // Nothing was recorded for this message, so the assistant says it cannot answer, and what works instead.
    await expect
      .poll(() => page.textContent(`${MESSAGES}[data-role=assistant]`), SOON)
      .toContain("I can't answer yet");
    if (restart) {
      await server.stop();
      server = await serve(projectsDir);
    }
    await page.reload();
    await expect.poll(() => page.locator(MESSAGES).count(), SOON).toBe(2);
    expect(await page.textContent(`${MESSAGES}[data-role=user]`)).toContain("Explain how OAuth");
    // A restart under the whole suite's load takes longer than the default 5 s.
  }, 60_000);

  it("makes a project from a 'make your own' link, only when asked (12.4)", async () => {
    const text = readFileSync(join(root, "src/explain/fixtures/checkout.explain"), "utf8");
    await page.goto(`${server.url}/${MAKE_ROUTE}${await linkPayload(text)}`);
    await expect.poll(() => page.textContent("main"), SOON).toContain("Checkout in our shop");
    await page.click("text=Make the project");
    await page.waitForURL(/#\/projects\/checkout-in-our-shop$/);
    await expect
      .poll(() => page.getAttribute(CURRENT_GATE, "href"), SOON)
      .toBe("#/projects/checkout-in-our-shop/graph");
    // A link that carries nothing says so.
    await page.goto(`${server.url}/${MAKE_ROUTE}broken`);
    await expect.poll(() => page.textContent("main"), SOON).toContain("not a link this app made");
  });

  it("edits the graph as Mermaid: drawn as it is typed, saved, and approved", async () => {
    await page.goto(`${server.url}/#/projects/oauth-login/graph`);
    await page.click(EDIT_TAB);
    await page.waitForSelector(".cm-content");
    // A new project starts from a small diagram, which must be saved before the gate is approved.
    // Mermaid loads with the first drawing, so it gets longer than the default wait.
    await expect.poll(() => page.textContent(DIAGRAM), { timeout: 30_000 }).toContain("Web app");
    await expect.poll(() => page.isDisabled("text=Approve and go to Script"), SOON).toBe(true);

    await page.click(".cm-content");
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.insertText(
      "flowchart LR\n  %% the user's own note\n  user([User]) -->|signs in| app[Photo app]\n  app --> photos[(Photos)]",
    );
    await expect.poll(() => page.textContent(DIAGRAM), SOON).toContain("Photo app");
    await expect
      .poll(() => page.getByRole("button", { name: "Save the graph" }).isEnabled(), SOON)
      .toBe(true);
    await page.getByRole("button", { name: "Save the graph" }).click();
    await expect
      .poll(() => page.locator(`${SIDE} [role=status]:visible`).textContent(), SOON)
      .toContain("Saved");
    // The code stays as written, the comment included: it is what was saved.
    expect(await page.textContent(".cm-content")).toContain("%% the user's own note");
    const graph = JSON.parse(readFileSync(join(projectsDir, "oauth-login", "graph.json"), "utf8"));
    expect(graph.nodes.map((n: { id: string; kind: string }) => [n.id, n.kind])).toEqual([
      ["user", "actor"],
      ["app", "service"],
      ["photos", "database"],
    ]);

    // A line Mermaid cannot read is marked, and nothing can be saved until it reads.
    await page.click(".cm-content");
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText("\n  photos -->");
    await page.waitForSelector(".cm-error-line");
    expect(await page.getByRole("button", { name: "Save the graph" }).isDisabled()).toBe(true);
    // The problem is said once, above the diagram: Mermaid adds no error drawing of its own to the page.
    expect(await page.getByText("Syntax error in text").count()).toBe(0);
    await page.keyboard.press("ControlOrMeta+Z");
    await expect.poll(() => page.locator(".cm-error-line").count(), SOON).toBe(0);

    await page.click("text=Approve and go to Script");
    await page.waitForURL(/#\/projects\/oauth-login\/script$/);
  }, 60_000);

  it("shows a project made elsewhere without a reload", async () => {
    await page.goto(`${server.url}/#/`);
    await page.waitForSelector(PROJECTS);
    // The two made by the tests before this one.
    await expect.poll(() => page.locator(PROJECTS).count(), SOON).toBe(2);
    const made = await fetch(`${server.url}/api/projects`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Made over MCP" }),
    });
    expect(made.status).toBe(201);
    await expect.poll(() => page.locator(PROJECTS).count(), SOON).toBe(3);
    // Longer than its wait, so a slow runner reports the step and the count rather than the test's time.
  }, 30_000);

  it("finds a project by its name, and shows them all again (3.26)", async () => {
    await page.goto(`${server.url}/#/`);
    await expect.poll(() => page.locator(PROJECTS).count(), SOON).toBeGreaterThan(1);
    const all = await page.locator(PROJECTS).count();
    await page.getByRole("searchbox", { name: "Search your projects" }).fill("login OAUTH");
    await expect.poll(() => page.locator(PROJECTS).count(), SOON).toBe(1);
    expect(await page.locator(PROJECTS).textContent()).toContain("OAuth login");
    await page.getByRole("searchbox", { name: "Search your projects" }).fill("no such project");
    await page.getByRole("button", { name: "Show them all" }).click();
    await expect.poll(() => page.locator(PROJECTS).count(), SOON).toBe(all);
  });

  it("follows the system's light or dark until one is chosen, which a reload keeps (3.26)", async () => {
    const dark = await browser.newPage({ colorScheme: "dark" });
    try {
      await dark.goto(`${server.url}/#/settings/look`);
      const paper = () =>
        dark.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
      await expect.poll(paper, SOON).toBe("rgb(18, 19, 22)");
      await dark.getByRole("button", { name: "Light", exact: true }).click();
      expect(await paper()).toBe("rgb(243, 240, 234)");
      // The browser's own bar takes the colour chosen, not the system's.
      expect(await dark.getAttribute("meta[name=theme-color]", "content")).toBe(
        "rgb(243, 240, 234)",
      );
      await dark.reload();
      await expect.poll(paper, SOON).toBe("rgb(243, 240, 234)");
      // The address names a part of the settings, which the page's menu marks.
      const marked = dark.locator("nav[aria-label=Settings] [aria-current=page]");
      await expect.poll(() => marked.textContent(), SOON).toBe("Default look");
    } finally {
      await dark.close();
    }
  });

  it("fits a small phone, with a tooltip shown (3.26)", async () => {
    const phone = await browser.newPage({ viewport: { width: 320, height: 640 } });
    try {
      for (const hash of ["#/", "#/connect", "#/settings"]) {
        await phone.goto(`${server.url}/${hash}`);
        await phone.getByRole("heading", { level: 1 }).waitFor();
        await phone.getByRole("button", { name: "Dark", exact: true }).hover();
        const wide = () => phone.evaluate(() => document.documentElement.scrollWidth);
        await expect.poll(wide, SOON).toBe(320);
      }
    } finally {
      await phone.close();
    }
  });

  it("stays live in more tabs of a project than Chrome has connections to a host, and a reload loads (3.23)", async () => {
    // Chrome opens at most six connections to a host, across all of a browser's tabs;
    // a project's page has several panels following the server's changes.
    exampleAt(projectsDir, "oauth-tabs", "graph");
    const context = await browser.newContext();
    try {
      const tabs = await Promise.all(Array.from({ length: 7 }, () => context.newPage()));
      for (const tab of tabs) {
        await tab.goto(`${server.url}/#/projects/oauth-tabs`);
        await expect.poll(() => tab.textContent(DIAGRAM), SOON).toMatch(/Browser/);
      }
      const approved = await fetch(`${server.url}/api/projects/oauth-tabs/approve`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ gate: "graph" }),
      });
      expect(approved.status).toBe(200);
      for (const tab of tabs)
        await expect
          .poll(() => tab.getAttribute(CURRENT_GATE, "href"), SOON)
          .toBe("#/projects/oauth-tabs/script");

      const last = tabs[tabs.length - 1];
      if (!last) throw new Error("no tabs");
      await last.reload();
      await expect
        .poll(() => last.getAttribute(CURRENT_GATE, "href"), SOON)
        .toBe("#/projects/oauth-tabs/script");
    } finally {
      await context.close();
    }
  }, 120_000);

  it("opens a project an IDE's agent made on its panel, without the app's chat; the tab has an icon (3.25)", async () => {
    const made = await fetch(`${server.url}/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "create_project", arguments: { graph: exampleGraph } },
      }),
    });
    const { slug } = JSON.parse((await made.json()).result.content[0].text);
    const context = await browser.newContext();
    try {
      const tab = await context.newPage();
      await tab.goto(`${server.url}/#/projects/${slug}`);
      await expect.poll(() => tab.getAttribute(CURRENT_GATE, "href"), SOON).toContain(slug);
      // The chat stays in the page, hidden, and is a click away.
      expect(await tab.isVisible("#chat-text")).toBe(false);
      await tab.click(CHAT_TAB);
      await tab.waitForSelector("#chat-text", { state: "visible", ...SOON });

      const icon = await tab.getAttribute("link[rel=icon]", "href");
      const served = await fetch(new URL(icon ?? "", server.url));
      expect(served.status).toBe(200);
      expect(served.headers.get("content-type")).toContain("image/svg+xml");
    } finally {
      await context.close();
    }
  }, 60_000);

  it("approves a gate, moves on, and can go back to it", async () => {
    exampleAt(projectsDir, "oauth-example", "graph");
    await page.goto(`${server.url}/#/projects/oauth-example`);
    await page.click("text=Approve and go to Script");
    await page.waitForURL(/#\/projects\/oauth-example\/script$/);
    await expect
      .poll(() => page.getAttribute(CURRENT_GATE, "href"), SOON)
      .toBe("#/projects/oauth-example/script");
    await page.click(`${GATES} a[href$="/graph"]`);
    await expect
      .poll(() => page.textContent(`${GRAPH_GATE} p:has(> a[href$="/script"])`), SOON)
      .toContain("Approved");
    // Later gates stay closed until the ones before them are approved.
    expect(await page.locator(`${GATES} [aria-disabled=true]`).count()).toBe(3);
  });

  it("styles the video: the preview follows the form, then it is saved and approved", async () => {
    exampleAt(projectsDir, "oauth-style", "style");
    writeFileSync(
      join(projectsDir, "oauth-style", "notes.json"),
      JSON.stringify({ version: 1, status: { user: "changed" } }),
    );
    await page.goto(`${server.url}/#/projects/oauth-style/style`);
    await page.click(EDIT_TAB);
    const preview = page.frameLocator("iframe[title='The video with this style']");
    const group = (name: string) =>
      page.locator("form[aria-label=Style] summary").filter({ hasText: name });
    // The player has drawn the video and offers its moments to jump to.
    await page.getByRole("button", { name: "Beat 1", exact: true }).waitFor(SOON);
    // The stage's own styles are on the page: the frame is the video's size, scaled to fit.
    const stage = preview.getByRole("img", { name: "The video at this moment" });
    expect(await stage.evaluate((frame) => getComputedStyle(frame).width)).toBe("1920px");
    // It draws the notes' statuses, as the render will.
    await expect
      .poll(() => preview.locator(".tag-status").first().textContent(), SOON)
      .toBe("Changed");
    const background = () =>
      preview.locator("html").evaluate((html) => getComputedStyle(html).getPropertyValue("--bg"));
    const before = await background();

    await page.getByLabel("Palette").selectOption("ocean");
    await expect.poll(background, SOON).not.toBe(before);
    // The group whose settings changed is marked, and says what it is set to; another is not marked.
    expect(await group("Theme").textContent()).toMatch(/•.*Ocean/);
    expect(await group("Music").textContent()).not.toContain("•");
    // At 1280 × 800 the page does not scroll, so the video is in sight whatever is being changed.
    await page.setViewportSize({ width: 1280, height: 800 });
    await group("Link from GitHub").click();
    await page.getByLabel("Address of the interactive page").scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(
      true,
    );
    const frame = await page.locator("iframe[title='The video with this style']").boundingBox();
    expect(frame && frame.y >= 0 && frame.y + frame.height <= 800).toBe(true);
    expect(await page.isDisabled("text=Approve and go to Preview")).toBe(true);

    await group("Logo").click();
    await page.getByLabel("Logo for the light video").setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });
    await page.getByLabel("Shown").selectOption("all");
    // A logo on every frame is drawn in the preview before it is saved.
    await expect
      .poll(
        () => preview.getByRole("img", { name: "The video at this moment" }).locator("img").count(),
        SOON,
      )
      .toBeGreaterThan(0);

    // A page readers cannot open is refused in the form, before it is saved.
    const address = page.getByLabel("Address of the interactive page");
    const refusal = page.getByText(/must be the https address/);
    await address.fill("http://localhost/checkout.html");
    await refusal.waitFor(SOON);
    // Until it is put right, the other groups still say what was picked, not what is saved.
    await page.getByLabel("Font").selectOption({ index: 1 });
    expect(await group("Theme").textContent()).toContain("Ocean");
    await address.fill("https://example.com/checkout.html");
    await refusal.waitFor({ ...SOON, state: "detached" });
    // One too long is refused as well: cut to fit, it would open another page.
    await address.fill(`https://example.com/${"p".repeat(500)}`);
    await page.getByText(/520 characters, max 500/).waitFor(SOON);
    await address.fill("https://example.com/checkout.html");

    // The sound: a brisker pace shortens the video in the preview straight away, and the music plays.
    await group("Pacing").click();
    await group("Music").click();
    const length = () => page.getByText(/^\d+:\d\d \/ \d+:\d\d$/).textContent();
    const relaxed = await length();
    await page.getByLabel("Brisk").check();
    await expect.poll(length, SOON).not.toBe(relaxed);
    const music = page.waitForResponse((r) => r.url().includes("/api/samples/music"));
    await page.getByRole("button", { name: "▶ Listen" }).click();
    expect((await music).headers()["content-type"]).toBe("audio/wav");

    await page.getByRole("button", { name: "Save the style" }).click();
    await expect
      .poll(() => page.locator(`${SIDE} form [role=status]`).allTextContents(), SOON)
      .toContain("Saved.");
    const config = JSON.parse(
      readFileSync(join(projectsDir, "oauth-style", "config.json"), "utf8"),
    );
    expect(config.theme.palette).toBe("ocean");
    expect(config.pacing).toBe("brisk");
    expect(config.explainerUrl).toBe("https://example.com/checkout.html");
    expect(config.logo).toMatchObject({ light: "logo-light.png", show: "all" });
    expect(readFileSync(join(projectsDir, "oauth-style", "assets", "logo-light.png"))).toEqual(
      TINY_PNG,
    );

    await page.click("text=Approve and go to Preview");
    await page.waitForURL(/#\/projects\/oauth-style\/preview$/);
  }, 60_000);

  it("lists the project's files from every gate (3.28)", async () => {
    exampleAt(projectsDir, "oauth-files", "render");
    for (const gate of ["graph", "render"]) {
      await page.goto(`${server.url}/#/projects/oauth-files/${gate}`);
      await page.getByRole("button", { name: "The project's files" }).click();
      const files = page.getByRole("dialog", { name: "The project's files" });
      expect(await files.textContent()).toContain("storyboard.json");
      await files.getByRole("button", { name: "Close" }).press("Enter");
      await files.waitFor({ ...SOON, state: "detached" });
      // The keyboard is where it was, not at the top of the page.
      await page.locator('button[aria-label="The project\'s files"]:focus').waitFor(SOON);
    }
  });

  it("says at Preview that there is nothing to check without a script (3.28)", async () => {
    exampleAt(projectsDir, "oauth-no-script", "preview");
    rmSync(join(projectsDir, "oauth-no-script", "storyboard.json"));
    await page.goto(`${server.url}/#/projects/oauth-no-script/preview`);
    await page.getByRole("tab", { name: "Checks" }).click();
    await page.getByText("there is nothing to check yet").waitFor(SOON);
  });

  it.skipIf(!hasFfmpeg)(
    "keeps the render being watched open when another is done (3.28)",
    async () => {
      exampleAt(projectsDir, "oauth-renders", "render");
      const rendered = (day: string) => {
        const folder = join(projectsDir, "oauth-renders", "out", `2026-12-${day}T10-00-00.000Z`);
        mkdirSync(join(folder, "light"), { recursive: true });
        writeFileSync(join(folder, "light", "video.mp4"), "");
        writeFileSync(
          join(folder, RENDER_MANIFEST),
          JSON.stringify({
            version: 1,
            createdAt: `2026-12-${day}T10:00:00.000Z`,
            resolution: "720p",
            themes: ["light"],
            seconds: 60,
          }),
        );
      };
      rendered("01");
      rendered("02");
      await page.goto(`${server.url}/#/projects/oauth-renders/render`);
      const open = () =>
        page
          .getByRole("article", { name: /^Render of / })
          .locator("> details")
          .evaluateAll((all) => all.map((d) => (d as HTMLDetailsElement).open));
      await expect.poll(open, SOON).toEqual([true, false]);

      // One is done meanwhile; a render asked for and cancelled has the page read them again.
      rendered("03");
      await page.getByRole("button", { name: "Render", exact: true }).click();
      await page.getByRole("button", { name: /^Cancel the render/ }).click();
      await expect.poll(open, SOON).toEqual([true, true, false]);
      // Only the newest has the page's main button.
      const downloads = page.getByRole("link", { name: "Download the video" });
      expect(await downloads.first().getAttribute("class")).not.toContain("btn-secondary");
      expect(await downloads.nth(1).getAttribute("class")).toContain("btn-secondary");
    },
    60_000,
  );

  it("has the assistant answer in the chat: it drafts the graph, which the panel shows, and asks", async () => {
    // The recorded conversation's project and first message, so the assistant's steps replay.
    const made = await fetch(`${server.url}/api/projects`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: CONVERSATION_PROJECT }),
    });
    expect(made.status).toBe(201);
    await page.goto(`${server.url}/#/projects/password-reset/graph`);
    await page.click(CHAT_TAB);
    await page.fill("#chat-text", CONVERSATION[0]);
    await page.press("#chat-text", "Enter");
    await expect
      .poll(() => page.locator(`${MESSAGES}[data-kind=step]`).allTextContents(), SOON)
      .toEqual(["✓ Drafted the graph."]);
    await expect
      .poll(() => page.locator(`${MESSAGES}[data-role=assistant]:not([data-kind])`).count(), SOON)
      .toBe(1);
    // The panel follows: the graph the assistant saved is drawn.
    // Not the starter, which has no email service.
    await expect.poll(() => page.textContent(DIAGRAM), SOON).toMatch(/Email/);
    expect(await page.textContent(MESSAGES_LIST)).not.toContain("flowchart");
  }, 60_000);

  it("picks the chat's model from the list, which Settings then shows", async () => {
    exampleAt(projectsDir, "model-pick", "graph");
    await page.goto(`${server.url}/#/projects/model-pick/graph`);
    await page.click(CHAT_TAB);
    const chatModel = page.locator("#chat-model");
    await expect.poll(() => chatModel.inputValue(), SOON).toBe(SUGGESTED_MODEL);
    await chatModel.selectOption("google/gemini-4-carbon");
    const savedModel = async () =>
      ((await (await fetch(`${server.url}/api/settings`)).json()) as { model: string }).model;
    await expect.poll(savedModel, SOON).toBe("google/gemini-4-carbon");
    await page.goto(`${server.url}/#/settings`);
    await expect
      .poll(() => page.locator("#settings-model").inputValue(), SOON)
      .toBe("google/gemini-4-carbon");
    // A model the list lacks is typed, and kept.
    await page.locator("#settings-model").selectOption("other");
    await page.getByLabel("Model id").fill("acme/house-model");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.goto(`${server.url}/#/projects/model-pick/graph`);
    await expect.poll(() => chatModel.inputValue(), SOON).toBe("other");
    expect(await page.getByLabel("Model id").inputValue()).toBe("acme/house-model");
  }, 60_000);

  it("keeps a project's look for new projects, shows it in Settings, and forgets it (4.7)", async () => {
    exampleAt(projectsDir, "oauth-look", "style");
    await page.goto(`${server.url}/#/projects/oauth-look/style`);
    await page.click(EDIT_TAB);
    await page.click("text=Use this look for new projects");
    await page.getByText("New projects start from this look").waitFor(SOON);

    await page.goto(`${server.url}/#/settings/look`);
    const kept = "[aria-label='The default look'] li";
    await expect
      .poll(() => page.locator(kept).allTextContents(), SOON)
      .toContain("Music: technical");

    const made = await fetch(`${server.url}/api/projects`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Looks like OAuth" }),
    });
    const { slug } = await made.json();
    const config = JSON.parse(readFileSync(join(projectsDir, slug, "config.json"), "utf8"));
    expect(config.music).toMatchObject({ mood: "technical" });

    await page.click("text=Forget the default look");
    await expect
      .poll(() => page.textContent("[aria-label='Default look']"), SOON)
      .toContain("None: new projects start");
  }, 60_000);

  it("sets what an agent makes without asking in Settings, the voice in the default look (4.9)", async () => {
    await page.goto(`${server.url}/#/settings/agent`);
    const agent = page.getByRole("region", { name: "Explainers from your agent" });
    const look = page.getByRole("region", { name: "Default look" });
    const select = (name: string) => agent.getByRole("combobox", { name, exact: true });
    const reads = (name: string, value: string) =>
      expect.poll(() => select(name).inputValue(), SOON).toBe(value);

    await select("What to make").selectOption("page");
    await reads("What to make", "page");
    await select("Sound").selectOption("voice");
    // A yes to a voice names nobody yet, so the agent still asks who speaks.
    await reads("Voice", "ask");
    await select("Voice").selectOption("British man");
    await reads("Voice", "British man");
    const menu = page.getByRole("navigation", { name: "Settings" });
    await menu.getByRole("link", { name: "Default look" }).click();
    await look.getByText("bm_george").waitFor();

    await look.getByRole("button", { name: "Forget the default look" }).click();
    await menu.getByRole("link", { name: "Explainers from your agent" }).click();
    await reads("Sound", "ask");
    await reads("What to make", "page");
    expect(await select("Voice").count()).toBe(0);
    await select("What to make").selectOption("ask");
    await reads("What to make", "ask");
  }, 60_000);

  it("edits one beat beside the video, which shows it once saved (3.27)", async () => {
    exampleAt(projectsDir, "oauth-beats", "script");
    const tab = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    try {
      await tab.goto(`${server.url}/#/projects/oauth-beats/script`);
      const beats = tab.getByRole("navigation", { name: "Story and beats" });
      const video = tab.frameLocator("iframe[title='The video']");
      // The chat is the tab it starts on; a beat picked shows the editing.
      await tab.waitForSelector("#chat-text", { state: "visible", ...SOON });
      await beats.locator("[data-beat]").nth(1).click();
      await tab.waitForURL(/\/script\/[^/]+$/);
      await tab.getByRole("heading", { name: "Beat 2" }).waitFor(SOON);
      expect(await tab.getByLabel("Caption", { exact: true }).count()).toBe(1);

      // Everything fits the window: the page itself does not scroll.
      const tall = () => tab.evaluate(() => document.documentElement.scrollHeight);
      expect(await tall()).toBe(800);
      for (const part of [tab.locator("iframe[title='The video']"), beats])
        expect(await part.evaluate((e) => e.getBoundingClientRect().bottom)).toBeLessThan(800);

      await tab.getByLabel("Caption", { exact: true }).fill("A caption of my own");
      const frame = video.getByRole("img", { name: "The video at this moment" });
      await expect.poll(() => frame.textContent(), SOON).not.toContain("A caption of my own");
      await tab.getByRole("button", { name: "Save the script" }).click();
      await expect.poll(() => frame.textContent(), SOON).toContain("A caption of my own");

      // A beat picked while the video plays takes it there, and so does picking the same one again.
      const time = async () => Number(await tab.getByLabel("Time in the video").inputValue());
      await tab.getByRole("button", { name: "Play", exact: true }).click();
      const last = beats.locator("[data-beat]").last();
      await last.click();
      await expect.poll(time, SOON).toBeGreaterThan(30);
      await tab.getByRole("button", { name: "Pause", exact: true }).click();
      await tab.getByLabel("Time in the video").fill("0");
      await last.click();
      await expect.poll(time, SOON).toBeGreaterThan(30);
    } finally {
      await tab.close();
    }
  }, 60_000);

  it("keeps a beat open as it moves, and says how to save the script from the story (3.27)", async () => {
    exampleAt(projectsDir, "oauth-moves", "script");
    const tab = await browser.newPage();
    try {
      // No beat in the address: the first one is open.
      await tab.goto(`${server.url}/#/projects/oauth-moves/script`);
      await tab.click(EDIT_TAB);
      const caption = tab.getByLabel("Caption", { exact: true });
      await caption.waitFor(SOON);
      const first = await caption.inputValue();
      await tab.getByRole("button", { name: "Move later" }).click();
      await tab.getByRole("heading", { name: "Beat 2" }).waitFor(SOON);
      expect(await caption.inputValue()).toBe(first);

      await tab.getByRole("button", { name: "The story" }).click();
      await tab.getByRole("button", { name: "Save the script" }).click();
      await expect.poll(() => tab.isDisabled("text=Approve and go to Style"), SOON).toBe(false);
    } finally {
      await tab.close();
    }
  }, 60_000);

  it("asks before edits not saved are lost, by a link or the back button (3.27)", async () => {
    exampleAt(projectsDir, "oauth-leave", "script");
    const tab = await browser.newPage();
    try {
      await tab.goto(`${server.url}/#/`);
      await tab.goto(`${server.url}/#/projects/oauth-leave/script`);
      await tab.locator("[data-beat]").first().click();
      const caption = tab.getByLabel("Caption", { exact: true });
      await caption.fill("Not saved yet");
      // Another beat is the same script, so nothing is lost and nothing is asked.
      await tab.locator("[data-beat]").nth(1).click();
      await tab.getByRole("heading", { name: "Beat 2" }).waitFor(SOON);
      expect(await tab.getByRole("dialog").count()).toBe(0);
      await tab.locator("[data-beat]").first().click();

      const asked = tab.getByRole("dialog", { name: "Leave without saving?" });
      await tab.click(`${GATES} a[href$="/graph"]`);
      await asked.getByRole("button", { name: "Keep editing" }).click();
      expect(await caption.inputValue()).toBe("Not saved yet");
      expect(tab.url()).toContain("/script");

      // Staying left the history as it was, so Back goes to the page before; so does leaving.
      await tab.goBack();
      await asked.getByRole("button", { name: "Leave without saving" }).click();
      await tab.getByRole("heading", { name: "What shall we explain?" }).waitFor(SOON);
      await tab.goForward();
      await tab.waitForURL(/\/script/);
      // Nothing is held any more.
      await tab.goto(`${server.url}/#/settings`);
      await tab.getByRole("heading", { level: 1, name: "Settings" }).waitFor(SOON);
    } finally {
      await tab.close();
    }
  }, 60_000);

  it("keeps the story: a brief at the Script gate and house rules in Settings, which an agent then reads", async () => {
    exampleAt(projectsDir, "oauth-story", "script");
    await page.goto(`${server.url}/#/projects/oauth-story/script`);
    await page.getByRole("button", { name: "The story" }).click();
    await page.getByLabel("Who it is for").fill("New backend developers");
    await page.getByLabel("The one thing to remember").fill("The app never sees the password.");
    await page.getByLabel("Shape").selectOption("before-after");
    await page.getByLabel("Narration", { exact: true }).selectOption("technical");
    await page.getByLabel("Hook").fill("Where does your password go?");
    await page.getByLabel("Notes and rules").fill("Leave out token refresh.");
    // Unsaved, the brief holds the gate.
    await expect.poll(() => page.isDisabled("text=Approve and go to Style"), SOON).toBe(true);
    await page.getByRole("button", { name: "Save the brief" }).click();
    await expect
      .poll(() => page.locator(`${SIDE} [role=status]:visible`).textContent(), SOON)
      .toContain("Saved");
    // The gate hears of the save a render later, through the Script gate's panel.
    await expect.poll(() => page.isDisabled("text=Approve and go to Style"), SOON).toBe(false);
    await page.reload();
    await page.getByRole("button", { name: "The story" }).click();
    await expect.poll(() => page.getByLabel("Shape").inputValue(), SOON).toBe("before-after");
    expect(await page.getByLabel("Who it is for").inputValue()).toBe("New backend developers");
    expect(await page.getByLabel("Narration", { exact: true }).inputValue()).toBe("technical");

    await page.goto(`${server.url}/#/settings/story`);
    const rules = "- No jargon.\n- End with a link to the docs.";
    await page.getByLabel("House rules").fill(rules);
    // Looking at another part of the settings keeps what is typed in this one.
    const menu = page.getByRole("navigation", { name: "Settings" });
    await menu.getByRole("link", { name: "AI model" }).click();
    await page.getByLabel("Provider").waitFor();
    await menu.getByRole("link", { name: "Storytelling" }).click();
    expect(await page.getByLabel("House rules").inputValue()).toBe(rules);
    await page.getByRole("button", { name: "Save the house rules" }).click();
    await expect
      .poll(() => page.textContent("[aria-label=Storytelling] [role=status]"), SOON)
      .toContain("Saved");
    await page.reload();
    await expect.poll(() => page.getByLabel("House rules").inputValue(), SOON).toBe(rules);

    // An agent reads both, as an IDE's MCP client would.
    const rpc = async (method: string, params: unknown) => {
      const response = await fetch(`${server.url}/mcp`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      return (await response.json()).result;
    };
    const opened = await rpc("tools/call", {
      name: "get_project",
      arguments: { slug: "oauth-story" },
    });
    const project = JSON.parse(opened.content[0].text);
    expect(project.brief).toEqual({
      version: 1,
      audience: "New backend developers",
      takeaway: "The app never sees the password.",
      shape: "before-after",
      narration: "technical",
      hook: "Where does your password go?",
      notes: "Leave out token refresh.",
    });
    expect(project.houseRules).toBe(rules);
    const prompt = await rpc("prompts/get", { name: "explain_flow", arguments: {} });
    expect(prompt.messages[0].content.text).toContain(rules);
  }, 60_000);

  it.skipIf(!hasFfmpeg)(
    "previews the video with its voice: the sound is made, a beat is jumped to, and it plays",
    async () => {
      // The tone voice (VOICE=tone) stands in for Kokoro, so no model is downloaded.
      exampleAt(projectsDir, "oauth-preview", "preview");
      await page.goto(`${server.url}/#/projects/oauth-preview/preview`);
      const status = page.locator("[aria-label='Preview gate'] [role=status]");
      await expect
        .poll(() => status.textContent(), { timeout: 60_000 })
        .toContain("The voice and the music are ready");

      const time = () => page.getByText(/^\d+:\d\d \/ \d+:\d\d$/).textContent();
      const third = page
        .getByRole("list", { name: /^Beats of / })
        .first()
        .getByRole("button")
        .nth(2);
      // The beat's start, read each time: the measured voice can still move it after "ready" shows.
      const startOfThird = async () =>
        clockTime(Number(await third.getAttribute("data-starts-at")));
      await third.click();
      await expect
        .poll(async () => (await time())?.startsWith(`${await startOfThird()} /`), SOON)
        .toBe(true);
      await expect.poll(() => third.getAttribute("aria-current"), SOON).toBe("true");
      const shown = await startOfThird();

      await page.getByRole("button", { name: "Play" }).click();
      await expect
        .poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => a.paused), SOON)
        .toBe(false);
      await expect.poll(time, SOON).not.toMatch(new RegExp(`^${shown} /`));
      await page.getByRole("button", { name: "Pause" }).click();
    },
    90_000,
  );

  it.skipIf(!hasFfmpeg)(
    "checks the video from the preview: a warning jumps to its beat, and the contact sheet shows",
    async () => {
      // The tone voice speaks faster than a reader reads, so the example's captions get warnings.
      // Opening the gate ran the checks, as their report was out of date (decision 038).
      await page.getByRole("tab", { name: /^Checks/ }).click();
      const warnings = page.getByRole("list", { name: "Warnings at beats" });
      await warnings.waitFor({ timeout: 120_000 });
      await expect.poll(() => page.getByRole("tab", { name: /^Checks \(\d+\)$/ }).count()).toBe(1);

      const warning = warnings.getByRole("button").last();
      const beat = await warning.getAttribute("data-beat");
      const at = Number(await warning.getAttribute("data-at"));
      await warning.click();
      const time = () => page.getByText(/^\d+:\d\d \/ \d+:\d\d$/).textContent();
      await expect.poll(time, SOON).toMatch(new RegExp(`^${clockTime(at)} /`));
      const jumpedTo = page.locator(`[data-beat="${beat}"][data-starts-at]`);
      await expect.poll(() => jumpedTo.getAttribute("aria-current"), SOON).toBe("true");
      // The beat carries its warnings' count in the strip.
      expect(await jumpedTo.getByText(/^\d+ warnings?$/).count()).toBe(1);
      // The checks stay beside the video, so the next warning is one click away.
      expect(await warning.isVisible()).toBe(true);
      expect(
        await page.getByRole("link", { name: "Edit this beat" }).getAttribute("href"),
      ).toContain(`/script/${beat}`);

      const sheet = page.getByRole("img", { name: /^The contact sheet/ });
      await expect
        .poll(
          () => sheet.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth),
          SOON,
        )
        .toBeGreaterThan(0);
    },
    150_000,
  );

  it.skipIf(!hasFfmpeg)(
    "renders the example from the render gate: it can be cancelled, then plays and downloads",
    async () => {
      await page.click("text=Approve and go to Render");
      await page.waitForURL(/#\/projects\/oauth-preview\/render$/);
      await page.getByLabel("Theme").selectOption("light");
      await page.getByLabel("Resolution").selectOption("720p");

      // A render under way says what it is doing, and stops when cancelled.
      await page.getByRole("button", { name: "Render", exact: true }).click();
      const jobs = page.getByRole("list", { name: "Render jobs" });
      await expect.poll(() => jobs.getByRole("status").textContent(), SOON).not.toBe("");
      await jobs.getByRole("button", { name: /^Cancel the render/ }).click();
      const ended = page.getByRole("list", { name: "Renders that did not finish" });
      await expect.poll(() => ended.textContent(), SOON).toContain("Cancelled.");

      await page.getByRole("button", { name: "Render", exact: true }).click();
      await expect
        .poll(() => jobs.getByRole("status").textContent(), { timeout: 60_000 })
        .toMatch(/^Capturing the light video: frame \d+ of \d+$/);
      const finished = page.getByRole("article", { name: /^Render of / });
      await finished.waitFor({ timeout: 240_000 });

      // The video plays: its clock moves on from where it starts.
      const video = finished.getByLabel("The light video", { exact: true });
      await expect
        .poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState >= 1 && v.duration), SOON)
        .toBeGreaterThan(30);
      await video.evaluate((v: HTMLVideoElement) => {
        v.muted = true;
        return v.play();
      });
      await expect
        .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), SOON)
        .toBeGreaterThan(0.2);
      await video.evaluate((v: HTMLVideoElement) => v.pause());

      // A file downloads as the browser saves it, named for its project, render and theme.
      const srt = finished
        .getByRole("list", { name: "Without captions, and sound, light" })
        .getByRole("link", { name: "Captions (.srt)" });
      // The video is one click away; the rest is folded under it.
      await finished.getByRole("link", { name: "Download the video" }).waitFor(SOON);
      expect(await srt.isVisible()).toBe(false);
      await finished.getByText("All files", { exact: true }).click();
      const [download] = await Promise.all([page.waitForEvent("download"), srt.click()]);
      expect(download.suggestedFilename()).toMatch(/^oauth-preview-[\dT.Z-]+-light-captions\.srt$/);
      expect(readFileSync((await download.path()) ?? "", "utf8")).toMatch(/^1\n00:00:/);
    },
    360_000,
  );
};

describe.skipIf(!hasChrome)("the web app (npm start)", () => {
  beforeAll(async () => {
    await build({ configFile: join(root, "vite.web.config.ts"), logLevel: "silent" });
  }, 120_000);
  flow(startServer, { restart: true, ports: [START_PORT] });
});

// npm run dev restarts the API itself when files change, so only npm start is restarted here.
describe.skipIf(!hasChrome)("the web app (npm run dev)", () => {
  flow(devServer, { restart: false, ports: [DEV_PORT, DEV_API] });
});
