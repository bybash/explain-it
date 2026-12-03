import { describe, expect, it } from "vitest";
import { agentConnections } from "./connect.ts";

const MCP = "http://127.0.0.1:3000/mcp";

/** The value of a query parameter in a link, as the IDE reads it. */
const param = (link: string, name: string) =>
  new URLSearchParams(link.slice(link.indexOf("?") + 1)).get(name);

describe("connecting a coding agent", () => {
  const connections = agentConnections(MCP);
  /** What an agent's connection gives: the link, or the text to paste. */
  const of = (agent: string, connected = connections) => {
    const how = connected.find((c) => c.agent === agent)?.how;
    if (!how) throw new Error(`no connection for ${agent}`);
    return { kind: how.kind, value: how.kind === "link" ? how.href : how.text };
  };

  it("adds the server to Cursor in one click: its install link carries the URL", () => {
    const { kind, value: link } = of("Cursor");
    expect(kind).toBe("link");
    expect(link.startsWith("cursor://anysphere.cursor-deeplink/mcp/install?")).toBe(true);
    expect(param(link, "name")).toBe("explain-it");
    const config = atob(param(link, "config") ?? "");
    expect(JSON.parse(config)).toEqual({ url: "http://127.0.0.1:3000/mcp" });
  });

  it("adds the server to VS Code in one click", () => {
    const { kind, value: link } = of("VS Code");
    expect(kind).toBe("link");
    expect(link.startsWith("vscode:mcp/install?")).toBe(true);
    expect(JSON.parse(decodeURIComponent(link.slice("vscode:mcp/install?".length)))).toEqual({
      name: "explain-it",
      type: "http",
      url: "http://127.0.0.1:3000/mcp",
    });
  });

  it("gives Claude Code one line to paste", () => {
    expect(of("Claude Code")).toEqual({
      kind: "command",
      value: "claude mcp add --transport http --scope user explain-it http://127.0.0.1:3000/mcp",
    });
  });

  it("gives Claude Desktop its config, through the mcp-remote bridge", () => {
    const { kind, value } = of("Claude Desktop");
    expect(kind).toBe("config");
    expect(JSON.parse(value)).toEqual({
      mcpServers: {
        "explain-it": { command: "npx", args: ["-y", "mcp-remote", "http://127.0.0.1:3000/mcp"] },
      },
    });
  });

  it("uses the address the app is opened at", () => {
    const elsewhere = agentConnections("http://localhost:4000/mcp");
    expect(of("Claude Code", elsewhere).value).toContain("http://localhost:4000/mcp");
  });
});
