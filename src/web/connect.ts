import { MCP_SERVER_NAME } from "../schema/mcp.ts";

/**
 * How to add explAIn-it to one coding agent: a link that installs it in one
 * click, a command to paste in a terminal, or a config to paste into the
 * agent's file.
 */
export type AgentConnection = {
  readonly agent: string;
  readonly how:
    | { readonly kind: "link"; readonly href: string }
    | { readonly kind: "command"; readonly text: string }
    | { readonly kind: "config"; readonly text: string };
  /** Where the config goes, or what to do after. */
  readonly note: string;
};

/**
 * How each coding agent connects to the MCP server at `mcpUrl` (decision
 * 063): Cursor and VS Code by their install links, which ask before they
 * add it; Claude Code by one command; Claude Desktop, which starts its
 * servers itself, through the `mcp-remote` bridge.
 */
export const agentConnections = (mcpUrl: string): readonly AgentConnection[] => [
  {
    agent: "Cursor",
    how: {
      kind: "link",
      href: `cursor://anysphere.cursor-deeplink/mcp/install?${new URLSearchParams({
        name: MCP_SERVER_NAME,
        config: btoa(JSON.stringify({ url: mcpUrl })),
      })}`,
    },
    note: "Cursor asks before it adds the server.",
  },
  {
    agent: "VS Code",
    how: {
      kind: "link",
      href: `vscode:mcp/install?${encodeURIComponent(
        JSON.stringify({ name: MCP_SERVER_NAME, type: "http", url: mcpUrl }),
      )}`,
    },
    note: "VS Code asks before it adds the server; use it in Copilot's agent mode.",
  },
  {
    agent: "Claude Code",
    how: {
      kind: "command",
      text: `claude mcp add --transport http --scope user ${MCP_SERVER_NAME} ${mcpUrl}`,
    },
    note: "Run it once in a terminal; every repository then has explAIn-it.",
  },
  {
    agent: "Claude Desktop",
    how: {
      kind: "config",
      text: JSON.stringify(
        {
          mcpServers: {
            [MCP_SERVER_NAME]: { command: "npx", args: ["-y", "mcp-remote", mcpUrl] },
          },
        },
        null,
        2,
      ),
    },
    note: "Paste it into Settings, Developer, Edit Config (it needs Node), then restart Claude Desktop.",
  },
];
