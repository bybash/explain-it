/**
 * The MCP Apps extension (`io.modelcontextprotocol/ui`, SEP-1865) as the
 * interactive page speaks it with a host (decision 062): the protocol's
 * version, a UI resource's type, and the messages the page sends and reads.
 */
export const MCP_APPS = {
  protocolVersion: "2026-01-26",
  mimeType: "text/html;profile=mcp-app",
  initialize: "ui/initialize",
  initialized: "ui/notifications/initialized",
  toolInput: "ui/notifications/tool-input",
  toolResult: "ui/notifications/tool-result",
  toolCancelled: "ui/notifications/tool-cancelled",
  sizeChanged: "ui/notifications/size-changed",
  /** A message the page adds to the chat, as the user, for the agent to read (4.8). */
  message: "ui/message",
} as const;
