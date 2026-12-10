import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ElicitRequestSchema, type ElicitResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it } from "vitest";
import graphJson from "../../examples/oauth-login/graph.json" with { type: "json" };
import storyboardJson from "../../examples/oauth-login/storyboard.json" with { type: "json" };
import { fakeTts } from "../audio/fake-tts.testing.ts";
import { RenderQueue } from "../render/queue.ts";
import { createEvents } from "../server/events.ts";
import { createMcpServer } from "./server.ts";

const NOW = "2026-12-07T10:00:00.000Z";
const { $schema: _g, ...graphFile } = graphJson;
const { $schema: _s, ...storyboardFile } = storyboardJson;
const LOGO = join(import.meta.dirname, "../../examples/oauth-login/assets/logo-light.svg");

let projectsDir: string;
/** Every client a test connected and its folder, closed and removed after it. */
const opened: { client: Client; dir: string }[] = [];
afterEach(async () => {
  for (const { client, dir } of opened.splice(0)) {
    await client.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * An MCP client of the app's server, answering its forms with `answer`,
 * or one that says it cannot show forms when there is none.
 */
const connect = async (
  answer?: (params: unknown) => ElicitResult,
  forms: Record<string, unknown> = { form: {} },
) => {
  projectsDir = mkdtempSync(join(tmpdir(), "explain-it-elicit-"));
  const server = createMcpServer({
    projectsDir,
    now: () => new Date(NOW),
    events: createEvents(),
    previewUrl: (slug) => `http://127.0.0.1:3000/#/projects/${slug}`,
    renders: new RenderQueue({ now: () => new Date(NOW), run: async () => [] }),
    missingRenderTools: async () => [],
    tts: fakeTts().tts,
    runChecks: async () => {
      throw new Error("not checking");
    },
  });
  const client = new Client(
    { name: "test", version: "1.0.0" },
    { capabilities: answer ? { elicitation: forms } : {} },
  );
  const asked: unknown[] = [];
  if (answer)
    client.setRequestHandler(ElicitRequestSchema, async (request) => {
      asked.push(request.params);
      return answer(request.params);
    });
  opened.push({ client, dir: projectsDir });
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    const text = (result.content as { type: string; text?: string }[])
      .flatMap((c) => (c.type === "text" ? [c.text ?? ""] : []))
      .join("\n");
    if (result.isError) throw new Error(`${name}: ${text}`);
    return JSON.parse(text);
  };
  return { call, asked };
};

/** A project whose graph and script the user approved; the result of approving the script. */
const scripted = async (call: Awaited<ReturnType<typeof connect>>["call"]) => {
  const { slug } = await call("create_project", { graph: graphFile });
  await call("approve_gate", { slug, gate: "graph" });
  await call("set_storyboard", { slug, storyboard: storyboardFile });
  return { slug: slug as string, approved: await call("approve_gate", { slug, gate: "script" }) };
};

describe("the look, asked by the server in a form (4.7b)", () => {
  it("asks the user in a form when the script is approved, and saves the answers", async () => {
    const { call, asked } = await connect(() => ({
      action: "accept",
      content: {
        format: "vertical",
        follow: "each scene whole",
        palette: "ocean",
        mode: "light",
        font: "inter",
        logo: LOGO,
        voice: "af_heart",
        music: "upbeat",
        titleCard: "yes",
        titleCardText: "Signing in",
        endCard: "no",
      },
    }));
    const { slug, approved } = await scripted(call);
    expect(asked).toHaveLength(1);
    expect(approved.look).toBe("chosen");
    expect(approved.nextStep).toBeUndefined();

    const { config } = await call("get_project", { slug });
    expect(config).toMatchObject({
      output: { format: "vertical" },
      theme: { palette: "ocean" },
      music: { mood: "upbeat" },
      cards: { title: { title: "Signing in" } },
    });
    expect(existsSync(join(projectsDir, slug, "assets", config.logo.light))).toBe(true);
    const project = JSON.parse(readFileSync(join(projectsDir, slug, "project.json"), "utf8"));
    expect(project.lookChosen).toBe(true);
    await call("render", { slug });
  });

  it("leaves the agent to ask when the user declines the form", async () => {
    const { call, asked } = await connect(() => ({ action: "decline" }));
    const { approved } = await scripted(call);
    expect(asked).toHaveLength(1);
    expect(approved.look).toBeUndefined();
    expect(approved.nextStep).toMatch(/^Ask the user about the look/);
  });

  const filled = {
    format: "landscape",
    follow: "zoom to each step",
    palette: "default",
    mode: "light",
    font: "inter",
    voice: "af_heart",
    music: "calm",
    titleCard: "no",
    endCard: "no",
  };

  it("asks again in words when the answers cannot be saved, naming why", async () => {
    const { call } = await connect(() => ({
      action: "accept",
      content: { ...filled, endCard: "yes" },
    }));
    const { approved } = await scripted(call);
    expect(approved.nextStep).toMatch(/^Ask the user about the look/);
    expect(approved.nextStep).toContain("endCardHeadline");

    const { call: again } = await connect(() => ({
      action: "accept",
      content: { ...filled, logo: "/nowhere/logo.png" },
    }));
    const missingLogo = await scripted(again);
    expect(missingLogo.approved.nextStep).toContain("could not be saved");
  });

  it("asks in words when the client's answer does not fit the form", async () => {
    const { call } = await connect(() => ({ action: "accept", content: { palette: "ocean" } }));
    const { approved } = await scripted(call);
    expect(approved.nextStep).toMatch(/^Ask the user about the look/);
    expect(approved.nextStep).toContain("the form failed");
  });

  it("asks nothing of a client that cannot show forms: the agent asks, as before", async () => {
    const { call, asked } = await connect();
    const { approved } = await scripted(call);
    expect(asked).toHaveLength(0);
    expect(approved.nextStep).toMatch(/^Ask the user about the look/);
  });

  it("asks a client that says only `elicitation: {}`, from before the form and URL modes", async () => {
    const { call, asked } = await connect(() => ({ action: "decline" }), {});
    await scripted(call);
    expect(asked).toHaveLength(1);
  });

  it("keeps the look for new projects when the user says so in the form, and asks them nothing", async () => {
    const { call, asked } = await connect(() => ({
      action: "accept",
      content: { ...filled, palette: "ocean", saveAsDefault: "yes" },
    }));
    await scripted(call);
    const second = await scripted(call);
    expect(asked).toHaveLength(1);
    expect(second.approved.nextStep).toBeUndefined();
    const { config } = await call("get_project", { slug: second.slug });
    expect(config.theme).toMatchObject({ palette: "ocean" });
    // Zooming to each step is part of the look kept (decision 087).
    expect(config.follow).toBe(true);
  });
});
