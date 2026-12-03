import { describe, expect, it } from "vitest";
import { agentConnections } from "./connect.ts";

const MCP = "http://127.0.0.1:3000/mcp";

/** The value of a query parameter in a link, as the IDE reads it. */
const param = (link: string, name: string) =>
  new URLSearchParams(link.slice(link.indexOf("?") + 1)).get(name);

describe("connecting a coding agent", () => {
  const connections = agentConnections(MCP);
  const of = (agent: string) => {
    const found = connections.find((c) => c.agent === agent);
    if (!found) throw new Error(`no connection for ${agent}`);
    return found;
  };

  it("adds the server to Cursor in one click: its install link carries the URL", () => {
    const cursor = of("Cursor");
    expect(cursor.link?.startsWith("cursor://anysphere.cursor-deeplink/mcp/install?")).toBe(true);
    expect(param(cursor.link ?? "", "name")).toBe("explain-it");
    const config = atob(param(cursor.link ?? "", "config") ?? "");
    expect(JSON.parse(config)).toEqual({ url: "http://127.0.0.1:3000/mcp" });
  });

  it("adds the server to VS Code in one click", () => {
    const link = of("VS Code").link ?? "";
    expect(link.startsWith("vscode:mcp/install?")).toBe(true);
    expect(JSON.parse(decodeURIComponent(link.slice("vscode:mcp/install?".length)))).toEqual({
      name: "explain-it",
      type: "http",
      url: "http://127.0.0.1:3000/mcp",
    });
  });

  it("gives Claude Code one line to paste", () => {
    expect(of("Claude Code").command).toBe(
      "claude mcp add --transport http --scope user explain-it http://127.0.0.1:3000/mcp",
    );
  });

  it("gives Claude Desktop its config, through the mcp-remote bridge", () => {
    expect(JSON.parse(of("Claude Desktop").config ?? "")).toEqual({
      mcpServers: {
        "explain-it": { command: "npx", args: ["-y", "mcp-remote", "http://127.0.0.1:3000/mcp"] },
      },
    });
  });

  it("uses the address the app is opened at", () => {
    const elsewhere = agentConnections("http://localhost:4000/mcp");
    expect(elsewhere.find((c) => c.agent === "Claude Code")?.command).toContain(
      "http://localhost:4000/mcp",
    );
  });
});
