// The interactive page as an MCP App (decision 062). Written with no project
// in it, the page is drawn in the chat by a host (Claude, Cursor, VS Code),
// and gets its project from the result of the tool that showed it, over the
// MCP Apps protocol: JSON-RPC by postMessage with the host.

import { EXPLAINER_APP } from "../schema/explainer.ts";
import { TOOL_NAMES } from "../schema/mcp.ts";

/** The MCP Apps protocol version the page speaks. */
const PROTOCOL = "2026-01-26";

/** The ids of the page's requests: its greeting, and asking for its project. */
const INITIALIZE = 1;
const FETCH = 2;

type Message = {
  readonly jsonrpc?: unknown;
  readonly id?: unknown;
  readonly method?: unknown;
  readonly params?: unknown;
  readonly result?: unknown;
  readonly error?: unknown;
};

/** Whether the page sits in another page, where a host could be. */
export const inHost = (): boolean => window.parent !== window;

const post = (message: Record<string, unknown>): void =>
  window.parent.postMessage({ jsonrpc: "2.0", ...message }, "*");

/** A field of an object, or undefined for anything else. */
const field = (value: unknown, key: string): unknown =>
  typeof value === "object" && value !== null && key in value
    ? (value as Record<string, unknown>)[key]
    : undefined;

/** The project `show_explainer` put in its result's `_meta`, or undefined. */
const projectIn = (result: unknown): unknown =>
  field(field(result, "_meta"), EXPLAINER_APP.metaKey);

/** A tool result's first text as JSON, or undefined. */
const textOf = (result: unknown): unknown => {
  const [first] = Array.isArray(field(result, "content"))
    ? (field(result, "content") as unknown[])
    : [];
  const text = field(first, "text");
  if (typeof text !== "string") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/**
 * The arguments to fetch the project with: those the host said the tool had,
 * or else the slug and theme the tool's own result names.
 */
const argumentsFor = (args: unknown, result: unknown): Record<string, unknown> => {
  const slug = field(args, "slug") ?? field(textOf(result), "slug");
  const theme = field(args, "theme") ?? field(textOf(result), "theme");
  return { ...(slug === undefined ? {} : { slug }), ...(theme === undefined ? {} : { theme }) };
};

/** What went wrong in a host's answer, in words. */
const failure = (message: Message): string => {
  const said =
    field(message.error, "message") ??
    (typeof message.error === "string" ? message.error : undefined);
  if (typeof said === "string") return said;
  const [first] = Array.isArray(field(message.result, "content"))
    ? (field(message.result, "content") as unknown[])
    : [];
  const text = field(first, "text");
  return typeof text === "string" ? text.slice(0, 300) : "no answer";
};

/**
 * Greets the host, then waits for the tool's result and gives the project in
 * it. A host that drops the result's `_meta` (Cursor does) gets asked for it
 * with `explainer_data`, called with the arguments the host said the tool
 * had. While the page is open it answers the host's requests (a ping, or the
 * notice before the host removes it) and tells the host its height, so the
 * chat makes room for it.
 */
export const projectFromHost = (): Promise<unknown> =>
  new Promise((resolve, reject) => {
    let args: unknown = {};
    window.addEventListener("message", (event: MessageEvent<Message>) => {
      if (event.source !== window.parent) return;
      const message = event.data;
      if (typeof message !== "object" || message === null || message.jsonrpc !== "2.0") return;
      if (message.id === INITIALIZE && message.method === undefined) {
        if (message.error !== undefined) reject(new Error("the chat did not accept the page"));
        else {
          post({ method: "ui/notifications/initialized", params: {} });
          reportHeight();
        }
        return;
      }
      if (message.id === FETCH && message.method === undefined) {
        const project =
          message.error === undefined && field(message.result, "isError") !== true
            ? textOf(message.result)
            : undefined;
        if (project === undefined)
          reject(new Error(`the chat could not fetch the project: ${failure(message)}`));
        else resolve(project);
        return;
      }
      if (message.method === "ui/notifications/tool-input") {
        args = field(message.params, "arguments") ?? {};
        return;
      }
      if (message.method === "ui/notifications/tool-result") {
        const project = projectIn(message.params);
        if (project !== undefined) resolve(project);
        else
          post({
            id: FETCH,
            method: "tools/call",
            params: {
              name: TOOL_NAMES.explainerData,
              arguments: argumentsFor(args, message.params),
            },
          });
        return;
      }
      if (message.method === "ui/notifications/tool-cancelled")
        reject(new Error("the tool was cancelled"));
      // The host's requests (ping, ui/resource-teardown) need only an answer.
      else if (message.id !== undefined && typeof message.method === "string")
        post({ id: message.id, result: {} });
    });
    post({
      id: INITIALIZE,
      method: "ui/initialize",
      params: {
        appInfo: { name: "explain-it", version: "1" },
        appCapabilities: { availableDisplayModes: ["inline"] },
        protocolVersion: PROTOCOL,
      },
    });
  });

/** Tells the host the page's size whenever it changes. */
const reportHeight = (): void => {
  let last = "";
  const report = () => {
    const { width, height } = document.documentElement.getBoundingClientRect();
    const size = { width: Math.ceil(width), height: Math.ceil(height) };
    const key = `${size.width}x${size.height}`;
    if (key === last) return;
    last = key;
    post({ method: "ui/notifications/size-changed", params: size });
  };
  new ResizeObserver(report).observe(document.documentElement);
  report();
};
