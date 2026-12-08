import { describe, expect, it } from "vitest";
import { MCP_SESSION_IDLE_MS, mcpSessions } from "./mcp-sessions.ts";

/** A transport that only records that it was closed. */
const transport = () => {
  const closed = { yes: false };
  return {
    closed,
    transport: {
      close: async () => {
        closed.yes = true;
      },
    } as unknown as Parameters<ReturnType<typeof mcpSessions>["add"]>[1],
  };
};

describe("mcpSessions", () => {
  it("finds a session by its id while it is in use, and not once it is removed", () => {
    let now = 0;
    const sessions = mcpSessions(() => new Date(now));
    const one = transport();
    sessions.add("a", one.transport);
    now += MCP_SESSION_IDLE_MS - 1;
    expect(sessions.get("a")).toBe(one.transport);
    sessions.remove("a");
    expect(sessions.get("a")).toBeUndefined();
  });

  it("closes a session nobody used for an hour, when a request comes or a session opens", () => {
    let now = 0;
    const sessions = mcpSessions(() => new Date(now));
    const idle = transport();
    sessions.add("idle", idle.transport);
    now += MCP_SESSION_IDLE_MS + 1;
    sessions.add("new", transport().transport);
    expect(idle.closed.yes).toBe(true);
    expect(sessions.get("idle")).toBeUndefined();
    expect(sessions.get("new")).toBeDefined();
  });
});
