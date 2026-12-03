/** The name a coding agent lists the server under. */
const SERVER_NAME = "explain-it";

/**
 * One coding agent, and how to add explAIn-it to it: a link that installs it
 * in one click, a command to paste in a terminal, or a config to paste into
 * the agent's file.
 */
export type AgentConnection = {
  readonly agent: string;
  readonly link?: string;
  readonly command?: string;
  readonly config?: string;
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
    link: `cursor://anysphere.cursor-deeplink/mcp/install?${new URLSearchParams({
      name: SERVER_NAME,
      config: btoa(JSON.stringify({ url: mcpUrl })),
    })}`,
    note: "Cursor asks before it adds the server.",
  },
  {
    agent: "VS Code",
    link: `vscode:mcp/install?${encodeURIComponent(
      JSON.stringify({ name: SERVER_NAME, type: "http", url: mcpUrl }),
    )}`,
    note: "VS Code asks before it adds the server; use it in Copilot's agent mode.",
  },
  {
    agent: "Claude Code",
    command: `claude mcp add --transport http --scope user ${SERVER_NAME} ${mcpUrl}`,
    note: "Run it once in a terminal; every repository then has explAIn-it.",
  },
  {
    agent: "Claude Desktop",
    config: JSON.stringify(
      { mcpServers: { [SERVER_NAME]: { command: "npx", args: ["-y", "mcp-remote", mcpUrl] } } },
      null,
      2,
    ),
    note: "Paste it into Settings, Developer, Edit Config (it needs Node), then restart Claude Desktop.",
  },
];
