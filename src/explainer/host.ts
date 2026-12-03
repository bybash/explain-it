// The interactive page as an MCP App (decision 062). Written with no project
// in it, the page is drawn in the chat by a host (Claude, Cursor, VS Code),
// and gets its project from the result of the tool that showed it, over the
// MCP Apps protocol: JSON-RPC by postMessage with the host.

import { EXPLAINER_APP } from "../schema/explainer.ts";

/** The MCP Apps protocol version the page speaks. */
const PROTOCOL = "2026-01-26";

/** The id of the page's one request, `ui/initialize`. */
const INITIALIZE = 1;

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

/** The project `show_explainer` put in its result's `_meta`, or undefined. */
const projectIn = (result: unknown): unknown => {
  if (typeof result !== "object" || result === null || !("_meta" in result)) return undefined;
  const meta = result._meta;
  return typeof meta === "object" && meta !== null && EXPLAINER_APP.metaKey in meta
    ? (meta as Record<string, unknown>)[EXPLAINER_APP.metaKey]
    : undefined;
};

/**
 * Greets the host, then waits for the tool's result and gives the project in
 * it. While the page is open it answers the host's requests (a ping, or the
 * notice before the host removes it) and tells the host its height, so the
 * chat makes room for it.
 */
export const projectFromHost = (): Promise<unknown> =>
  new Promise((resolve, reject) => {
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
      if (message.method === "ui/notifications/tool-result") {
        const project = projectIn(message.params);
        if (project === undefined) reject(new Error("the tool's result has no project"));
        else resolve(project);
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
