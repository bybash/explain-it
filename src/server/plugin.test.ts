import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MCP_PATH, MCP_SERVER_NAME, PROMPT_NAMES, TOOL_NAMES } from "../schema/mcp.ts";
import { DEFAULT_HOST, DEFAULT_PORT } from "./listen.ts";

/** Where the plugin finds the app's MCP endpoint: the app started with its defaults. */
const MCP_URL = `http://${DEFAULT_HOST}:${DEFAULT_PORT}${MCP_PATH}`;
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const json = (path: string) => JSON.parse(read(path)) as Record<string, unknown>;
/** The Agent Plugins version the plugin's manifests follow. */
const SPEC = "https://agent-plugins.org/schemas/1.0.0";

describe("the plugin for Cursor and Claude Code (7.8)", () => {
  it("is an Agent Plugin, which Cursor reads, named for the MCP server", () => {
    expect(json("plugin/plugin.json")).toMatchObject({
      $schema: `${SPEC}/plugin.schema.json`,
      name: MCP_SERVER_NAME,
    });
    expect(json("plugin/mcp.json")).toEqual({
      $schema: `${SPEC}/mcp.schema.json`,
      mcpServers: { [MCP_SERVER_NAME]: { type: "streamable-http", url: MCP_URL } },
    });
  });

  it("is a Claude Code plugin of the same name, connecting as the repository's .mcp.json does", () => {
    expect(json("plugin/.claude-plugin/plugin.json")).toMatchObject({ name: MCP_SERVER_NAME });
    expect(json("plugin/.mcp.json")).toEqual({
      mcpServers: { [MCP_SERVER_NAME]: { type: "http", url: MCP_URL } },
    });
    expect(json("plugin/.mcp.json")).toEqual(json(".mcp.json"));
  });

  it("is of the app's version in both manifests, so an update reaches it", () => {
    const { version } = json("package.json");
    expect(json("plugin/plugin.json").version).toBe(version);
    expect(json("plugin/.claude-plugin/plugin.json").version).toBe(version);
  });

  it("installs from this repository: each marketplace lists it, in plugin/", () => {
    expect(json(".claude-plugin/marketplace.json")).toMatchObject({
      name: MCP_SERVER_NAME,
      plugins: [{ name: MCP_SERVER_NAME, source: "./plugin" }],
    });
    expect(json(".cursor-plugin/marketplace.json")).toMatchObject({
      name: MCP_SERVER_NAME,
      plugins: [{ name: MCP_SERVER_NAME, source: "plugin" }],
    });
  });

  it("has one skill per folder, each named for its folder, with a description of when to use it", () => {
    const skills = readdirSync(new URL("../../plugin/skills", import.meta.url));
    expect(skills).toEqual([MCP_SERVER_NAME]);
    for (const skill of skills) {
      const text = read(`plugin/skills/${skill}/SKILL.md`);
      const front = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? "";
      expect(front).toMatch(new RegExp(`^name: ${skill}$`, "m"));
      expect(front).toMatch(/^description: \S.{40,}$/m);
    }
  });

  it("names only tools and prompts the server has", () => {
    const text = read(`plugin/skills/${MCP_SERVER_NAME}/SKILL.md`);
    const named = new Set([...text.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)].map((m) => m[1]));
    const known = new Set<string>([...Object.values(TOOL_NAMES), ...Object.values(PROMPT_NAMES)]);
    expect([...named].filter((name) => name && !known.has(name))).toEqual([]);
    expect(named.size).toBeGreaterThan(5);
  });
});
