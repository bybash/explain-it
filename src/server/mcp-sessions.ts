import type { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

/** How long a session lasts with no request, before its server is let go. */
export const MCP_SESSION_IDLE_MS = 60 * 60 * 1000;

/**
 * The MCP sessions open on `/mcp` (4.7b, decision 080), each a transport
 * with its own server. A session nobody has used for an hour is closed when
 * the next request comes, so a client that went away without a DELETE
 * holds nothing for long. In memory: the app is one process (SPEC).
 */
export const mcpSessions = (now: () => Date) => {
  const open = new Map<
    string,
    { readonly transport: WebStandardStreamableHTTPServerTransport; seen: number }
  >();
  const sweep = () => {
    const stale = now().getTime() - MCP_SESSION_IDLE_MS;
    for (const [id, session] of open)
      if (session.seen < stale) {
        open.delete(id);
        void session.transport.close();
      }
  };
  return {
    add: (id: string, transport: WebStandardStreamableHTTPServerTransport) => {
      sweep();
      open.set(id, { transport, seen: now().getTime() });
    },
    remove: (id: string) => {
      open.delete(id);
    },
    /** The session's transport, marked as used now; none for an unknown or stale one. */
    get: (id: string) => {
      sweep();
      const session = open.get(id);
      if (!session) return undefined;
      session.seen = now().getTime();
      return session.transport;
    },
  };
};
