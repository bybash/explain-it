import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ElicitRequestSchema, type ElicitResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import graphJson from "../../examples/oauth-login/graph.json" with { type: "json" };
import storyboardJson from "../../examples/oauth-login/storyboard.json" with { type: "json" };
import { fakeTts } from "../audio/fake-tts.testing.ts";
import { createApp } from "./app.ts";
import { settingsStore } from "./settings.ts";

const { $schema: _g, ...graphFile } = graphJson;
const { $schema: _s, ...storyboardFile } = storyboardJson;

let projectsDir: string;
let app: ReturnType<typeof createApp>;
beforeEach(() => {
  projectsDir = mkdtempSync(join(tmpdir(), "explain-it-mcp-http-"));
  app = createApp({
    projectsDir,
    now: () => new Date("2026-11-20T10:00:00.000Z"),
    tts: fakeTts().tts,
    settings: settingsStore({ envFile: join(projectsDir, ".env"), environment: {} }),
  });
});
afterEach(() => rmSync(projectsDir, { recursive: true, force: true }));

/** One JSON-RPC request to /mcp, as an MCP client sends it over Streamable HTTP. */
const rpc = (method: string, params: unknown, headers: Record<string, string> = {}) =>
  app.request("http://127.0.0.1:3000/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });

const INITIALIZE = {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "test", version: "1.0.0" },
};

describe("/mcp", () => {
  it("answers an MCP client over Streamable HTTP", async () => {
    const init = await rpc("initialize", INITIALIZE);
    expect(init.status).toBe(200);
    // Initializing opens a session, whose answers come as a stream of events (4.7b).
    expect(init.headers.get("mcp-session-id")).toBeTruthy();
    const event = (await init.text()).split("\n").find((line) => line.startsWith("data: "));
    const body = JSON.parse(event?.slice("data: ".length) ?? "{}");
    expect(body.result.serverInfo.name).toBe("explain-it");

    const listed = await (await rpc("tools/list", {})).json();
    expect(listed.result.tools.map((t: { name: string }) => t.name)).toContain("create_project");

    const prompts = await (await rpc("prompts/list", {})).json();
    expect(prompts.result.prompts.map((p: { name: string }) => p.name)).toEqual([
      "explain_flow",
      "explain_change",
    ]);
    const prompt = await (
      await rpc("prompts/get", { name: "explain_flow", arguments: { topic: "how login works" } })
    ).json();
    expect(prompt.result.messages[0].content.text).toMatch(
      /^Make an explAIn-it video explaining how login works/,
    );
  });

  it("gives tool results with preview links on the address the client used", async () => {
    const created = await (
      await rpc("tools/call", {
        name: "create_project",
        arguments: {
          graph: {
            version: 1,
            title: "Tiny",
            nodes: [{ id: "a", label: "A", kind: "service" }],
            edges: [],
            zones: [],
          },
        },
      })
    ).json();
    const result = JSON.parse(created.result.content[0].text);
    expect(result.preview).toBe("http://127.0.0.1:3000/#/projects/tiny");
  });

  it("refuses requests addressed to another host name or from another site's page", async () => {
    const rebound = await app.request("http://evil.example:3000/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });
    expect(rebound.status).toBe(403);
    const crossSite = await rpc("tools/list", {}, { origin: "https://evil.example" });
    expect(crossSite.status).toBe(403);
  });

  it("answers GET and DELETE without a session with 405: only a session has a stream", async () => {
    for (const method of ["GET", "DELETE"]) {
      const response = await app.request("http://127.0.0.1:3000/mcp", {
        method,
        headers: { accept: "application/json, text/event-stream" },
      });
      expect(response.status, method).toBe(405);
    }
  });

  it("names a session it does not know, as one that ended or a server that restarted", async () => {
    const lost = await rpc("tools/list", {}, { "mcp-session-id": "not-a-session" });
    expect(lost.status).toBe(404);
  });

  it("builds preview links on the public address when the app sits behind a proxy", async () => {
    const proxied = createApp({
      projectsDir,
      now: () => new Date("2026-11-20T10:00:00.000Z"),
      publicUrl: "http://127.0.0.1:3000",
      tts: fakeTts().tts,
      settings: settingsStore({ envFile: join(projectsDir, ".env"), environment: {} }),
    });
    const response = await proxied.request("http://127.0.0.1:3001/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "create_project",
          arguments: {
            graph: {
              version: 1,
              title: "Tiny",
              nodes: [{ id: "a", label: "A", kind: "service" }],
              edges: [],
              zones: [],
            },
          },
        },
      }),
    });
    const body = await response.json();
    expect(JSON.parse(body.result.content[0].text).preview).toBe(
      "http://127.0.0.1:3000/#/projects/tiny",
    );
  });
});

describe("/mcp with a session (4.7b)", () => {
  /** The SDK's own client over HTTP, through the app, as Claude Code and Cursor connect. */
  const connect = async (answer?: (params: unknown) => ElicitResult) => {
    const client = new Client(
      { name: "test", version: "1.0.0" },
      { capabilities: answer ? { elicitation: { form: {} } } : {} },
    );
    if (answer) client.setRequestHandler(ElicitRequestSchema, async (r) => answer(r.params));
    const transport = new StreamableHTTPClientTransport(new URL("http://127.0.0.1:3000/mcp"), {
      fetch: async (url, init) => app.request(String(url), init),
    });
    await client.connect(transport);
    return { client, transport };
  };
  const text = (result: Readonly<Record<string, unknown>>) =>
    JSON.parse((result.content as { text: string }[])[0]?.text ?? "{}");

  it("keeps a session from initialize on, and ends it on DELETE", async () => {
    const { client, transport } = await connect();
    expect(transport.sessionId).toMatch(/^[0-9a-f-]{36}$/);
    const tools = await client.listTools();
    expect(tools.tools.map((t) => t.name)).toContain("approve_gate");
    const id = transport.sessionId ?? "";
    await transport.terminateSession();
    const ended = await rpc("tools/list", {}, { "mcp-session-id": id });
    expect(ended.status).toBe(404);
  });

  it("asks the user in a form during a tool call, over HTTP, and the call waits for the answer", async () => {
    const asked: unknown[] = [];
    const { client } = await connect((params) => {
      asked.push(params);
      return { action: "decline" };
    });
    const { slug } = text(
      await client.callTool({ name: "create_project", arguments: { graph: graphFile } }),
    );
    await client.callTool({ name: "approve_gate", arguments: { slug, gate: "graph" } });
    await client.callTool({
      name: "set_storyboard",
      arguments: { slug, storyboard: storyboardFile },
    });
    const approved = text(
      await client.callTool({ name: "approve_gate", arguments: { slug, gate: "script" } }),
    );
    expect(asked).toHaveLength(1);
    expect(approved.nextStep).toMatch(/^Ask the user about the look/);
  });

  it("saves the answers of a form filled in over HTTP, in the project's config.json", async () => {
    const { client } = await connect(() => ({
      action: "accept",
      content: {
        format: "vertical",
        follow: "each scene whole",
        palette: "ocean",
        mode: "light",
        font: "inter",
        voice: "af_heart",
        music: "upbeat",
        titleCard: "no",
        endCard: "no",
      },
    }));
    const { slug } = text(
      await client.callTool({ name: "create_project", arguments: { graph: graphFile } }),
    );
    await client.callTool({ name: "approve_gate", arguments: { slug, gate: "graph" } });
    await client.callTool({
      name: "set_storyboard",
      arguments: { slug, storyboard: storyboardFile },
    });
    const approved = text(
      await client.callTool({ name: "approve_gate", arguments: { slug, gate: "script" } }),
    );
    expect(approved.look).toBe("chosen");
    const config = JSON.parse(readFileSync(join(projectsDir, slug, "config.json"), "utf8"));
    expect(config).toMatchObject({ output: { format: "vertical" }, music: { mood: "upbeat" } });
  });
});
