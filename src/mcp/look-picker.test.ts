import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import graphJson from "../../examples/oauth-login/graph.json" with { type: "json" };
import storyboardJson from "../../examples/oauth-login/storyboard.json" with { type: "json" };
import { fakeTts } from "../audio/fake-tts.testing.ts";
import { PALETTES } from "../engine/theme/palettes.ts";
import { RenderQueue } from "../render/queue.ts";
import { LOOK_KEYS } from "../schema/look.ts";
import { LOOK_PICKER_APP } from "../schema/look-picker.ts";
import { createEvents } from "../server/events.ts";
import { createMcpServer } from "./server.ts";

const NOW = "2026-12-07T10:00:00.000Z";
const { $schema: _g, ...graphFile } = graphJson;
const { $schema: _s, ...storyboardFile } = storyboardJson;
const PAGE = { html: "<!doctype html><title>picker</title>", script: "", style: "" };

let projectsDir: string;
let client: Client;
beforeEach(async () => {
  projectsDir = mkdtempSync(join(tmpdir(), "explain-it-look-picker-"));
  const server = createMcpServer({
    projectsDir,
    now: () => new Date(NOW),
    events: createEvents(),
    previewUrl: (slug) => `http://127.0.0.1:3975/#/projects/${slug}`,
    renders: new RenderQueue({ now: () => new Date(NOW), run: async () => [] }),
    missingRenderTools: async () => [],
    tts: fakeTts().tts,
    runChecks: async () => {
      throw new Error("not checking");
    },
    lookPickerPage: async () => PAGE,
  });
  client = new Client({ name: "test", version: "1.0.0" });
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
});
afterEach(async () => {
  await client.close();
  rmSync(projectsDir, { recursive: true, force: true });
});

const textOf = (result: Awaited<ReturnType<Client["callTool"]>>) =>
  JSON.parse((result.content as { type: string; text: string }[])[0]?.text ?? "{}");

/** A project whose graph and script the user approved. */
const scripted = async () => {
  const created = await client.callTool({
    name: "create_project",
    arguments: { graph: graphFile },
  });
  const { slug } = textOf(created);
  await client.callTool({ name: "approve_gate", arguments: { slug, gate: "graph" } });
  await client.callTool({
    name: "set_storyboard",
    arguments: { slug, storyboard: storyboardFile },
  });
  await client.callTool({ name: "approve_gate", arguments: { slug, gate: "script" } });
  return slug as string;
};

describe("the look picker (4.8)", () => {
  it("is a tool the chat draws as a page, from its own resource", async () => {
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === "show_look_picker");
    expect(tool?._meta).toMatchObject({ ui: { resourceUri: LOOK_PICKER_APP.uri } });
    const read = await client.readResource({ uri: LOOK_PICKER_APP.uri });
    expect(read.contents[0]).toMatchObject({ mimeType: LOOK_PICKER_APP.mimeType });
    expect((read.contents[0] as { text: string }).text).toContain("<title>picker</title>");
  });

  it("gives the page the open questions and each palette's colours, in its text and its _meta", async () => {
    const slug = await scripted();
    const result = await client.callTool({ name: "show_look_picker", arguments: { slug } });
    const data = textOf(result);
    expect(data.slug).toBe(slug);
    expect(data.questions.map((q: { key: string }) => q.key)).toContain("palette");
    expect(Object.keys(data.palettes)).toEqual(Object.keys(PALETTES));
    expect(data.palettes.ocean.light.accent).toBe(PALETTES.ocean?.light.accent);
    expect(result._meta?.[LOOK_PICKER_APP.metaKey]).toEqual(data);
  });

  it("asks every part again for a project whose look was chosen, so it can change", async () => {
    const slug = await scripted();
    await client.callTool({ name: "set_style", arguments: { slug, lookChosen: true } });
    const data = textOf(await client.callTool({ name: "show_look_picker", arguments: { slug } }));
    expect(data.questions).toHaveLength(LOOK_KEYS.length);
  });

  it("plays a few seconds of a music mood, and a voice reading the script, as WAV audio", async () => {
    const slug = await scripted();
    for (const args of [
      { slug, kind: "music", mood: "upbeat" },
      { slug, kind: "voice", voice: "bm_george" },
    ]) {
      const result = await client.callTool({ name: "look_sample", arguments: args });
      expect(result.isError).toBeFalsy();
      const [audio] = result.content as { type: string; mimeType: string; data: string }[];
      expect(audio).toMatchObject({ type: "audio", mimeType: "audio/wav" });
      expect(
        Buffer.from(audio?.data ?? "", "base64")
          .subarray(0, 4)
          .toString(),
      ).toBe("RIFF");
    }
  });

  it("names what a sample lacks: a mood, a voice, or a project", async () => {
    const slug = await scripted();
    const refused = async (args: Record<string, unknown>) => {
      const result = await client.callTool({ name: "look_sample", arguments: args });
      expect(result.isError).toBe(true);
      return (result.content as { text: string }[])[0]?.text ?? "";
    };
    expect(await refused({ slug, kind: "music" })).toContain("mood");
    expect(await refused({ slug, kind: "voice" })).toContain("voice");
    expect(await refused({ slug: "nope", kind: "voice", voice: "af_heart" })).toContain("nope");
  });
});
