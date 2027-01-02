import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HOW_TO_PLAY } from "../explain/how-to-play.ts";
import { EXPLAIN_GUIDE } from "../guidance/explain.ts";
import { DEFAULT_HOST, DEFAULT_PORT, FORMAT_URL, LAUNCHER_PACKAGE } from "../schema/address.ts";
import { MCP_PATH, MCP_SERVER_NAME, PROMPT_NAMES, TOOL_NAMES } from "../schema/mcp.ts";
import { RENDER_FILES } from "../schema/render.ts";
import { STORY_SERVER_NAME, STORY_TOOLS } from "../schema/story-mcp.ts";
import { PORT_VARIABLE } from "./listen.ts";

/** Where the plugin finds the app's MCP endpoint: the app started with its defaults. */
const MCP_URL = `http://${DEFAULT_HOST}:${DEFAULT_PORT}${MCP_PATH}`;
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const skill = read(`plugin/skills/${MCP_SERVER_NAME}/SKILL.md`);
const json = (path: string) => JSON.parse(read(path)) as Record<string, unknown>;
/** The chat's own server (decision 139), which the agent starts itself: no app, so no address. */
const STORY_SERVER = {
  [STORY_SERVER_NAME]: { type: "stdio", command: "npx", args: ["-y", LAUNCHER_PACKAGE, "mcp"] },
};
/** The Agent Plugins schemas the plugin's manifests follow. */
const AGENT_PLUGINS_SCHEMAS = "https://agent-plugins.org/schemas/1.0.0";

describe("the plugin for Cursor and Claude Code (7.8)", () => {
  it("is an Agent Plugin, in the open format, named for the MCP server", () => {
    expect(json("plugin/plugin.json")).toMatchObject({
      $schema: `${AGENT_PLUGINS_SCHEMAS}/plugin.schema.json`,
      name: MCP_SERVER_NAME,
    });
    expect(json("plugin/mcp.json")).toEqual({
      $schema: `${AGENT_PLUGINS_SCHEMAS}/mcp.schema.json`,
      mcpServers: {
        ...STORY_SERVER,
        [MCP_SERVER_NAME]: { type: "streamable-http", url: MCP_URL },
      },
    });
  });

  it("is a Claude Code plugin of the same name, connecting to the app as the repository's .mcp.json does", () => {
    // The same manifest but for the open format's schema: nothing can drift between the two.
    const { $schema, ...open } = json("plugin/plugin.json");
    expect(json("plugin/.claude-plugin/plugin.json")).toEqual(open);
    // As the repository's own .mcp.json, but on the port the user set, as the app is (6.14).
    expect(json("plugin/.mcp.json")).toEqual({
      mcpServers: {
        ...STORY_SERVER,
        [MCP_SERVER_NAME]: {
          type: "http",
          url: `http://${DEFAULT_HOST}:\${${PORT_VARIABLE}:-${DEFAULT_PORT}}${MCP_PATH}`,
        },
      },
    });
  });

  it("is a Cursor plugin too, in Cursor's own manifest, connecting as Claude Code's does (7.8b)", () => {
    // Cursor reads `.cursor-plugin/plugin.json`, with a server's type "http", as its own plugins do.
    // It names its servers itself: Cursor's default, `mcp.json`, is the open format's `streamable-http`.
    const { $schema, author, ...open } = json("plugin/plugin.json");
    expect(json("plugin/.cursor-plugin/plugin.json")).toEqual({
      ...open,
      displayName: "explAIn-it",
      author: { name: (author as { name: string }).name },
      logo: "assets/logo.svg",
      category: "integrations",
      skills: "./skills/",
      // Inline, at the default address: Cursor has not been shown to read `${VAR:-default}`.
      mcpServers: { ...STORY_SERVER, [MCP_SERVER_NAME]: { type: "http", url: MCP_URL } },
    });
    expect(existsSync(new URL("../../plugin/assets/logo.svg", import.meta.url))).toBe(true);
  });

  it("is of the app's version in every manifest, so an update reaches it", () => {
    const { version } = json("package.json");
    expect(json("plugin/plugin.json").version).toBe(version);
    expect(json("plugin/.claude-plugin/plugin.json").version).toBe(version);
    expect(json("plugin/.cursor-plugin/plugin.json").version).toBe(version);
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

  it("has one skill, named for its folder, with a description of when to use it", () => {
    expect(readdirSync(new URL("../../plugin/skills", import.meta.url))).toEqual([MCP_SERVER_NAME]);
    const front = /^---\n([\s\S]*?)\n---\n/.exec(skill)?.[1] ?? "";
    expect(front).toMatch(new RegExp(`^name: ${MCP_SERVER_NAME}$`, "m"));
    expect(front).toMatch(/^description: \S.{40,}$/m);
  });

  it("teaches the format with the guide's own words, and starts a file as the writer does (20.4)", () => {
    expect(skill).toContain(EXPLAIN_GUIDE);
    expect(skill).toContain(HOW_TO_PLAY);
    expect(skill).toContain(FORMAT_URL);
    const commands = [...skill.matchAll(/npx -y (\S+) (check|play|link) /g)];
    expect(new Set(commands.map((m) => m[2]))).toEqual(new Set(["check", "play", "link"]));
    expect(new Set(commands.map((m) => m[1]))).toEqual(new Set([LAUNCHER_PACKAGE]));
  });

  it("gives the app's own address and the page's file name", () => {
    const addresses = [...skill.matchAll(/https?:\/\/[\d.]+:\d+[^\s`)]*/g)].map((m) => m[0]);
    expect(new Set(addresses)).toEqual(new Set([MCP_URL]));
    expect(skill).toContain(`\`${RENDER_FILES.explainer}\``);
  });

  it("names only tools and prompts the two servers have", () => {
    const named = new Set([...skill.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)].map((m) => m[1]));
    const known = new Set<string>([
      ...Object.values(TOOL_NAMES),
      ...Object.values(PROMPT_NAMES),
      ...Object.values(STORY_TOOLS),
    ]);
    expect([...named].filter((name) => name && !known.has(name))).toEqual([]);
    expect(named.size).toBeGreaterThan(5);
    expect(named).toContain(STORY_TOOLS.show);
  });
});
