// The interactive page as an MCP App (decision 062). Written with no project
// in it, the page is drawn in the chat by a host (Claude, Cursor, VS Code),
// and gets its project from the result of the tool that showed it, over the
// MCP Apps protocol: JSON-RPC by postMessage with the host.

import { EXPLAINER_APP, explainerDataUri } from "../schema/explainer.ts";
import { TOOL_NAMES } from "../schema/mcp.ts";
import { MCP_APPS } from "../schema/mcp-apps.ts";

/**
 * How long the page waits for the host to answer a request. A fetch can mix
 * the voice first, which takes seconds; a host that never answers gets the
 * page's error instead of a blank frame.
 */
const ANSWER_WITHIN_MS = 30_000;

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

/** The first item of a list field, or undefined. */
const firstOf = (value: unknown, key: string): unknown => {
  const list = field(value, key);
  return Array.isArray(list) ? list[0] : undefined;
};

/** JSON text as a value, or undefined when it is not JSON. */
const parsed = (text: unknown): unknown => {
  if (typeof text !== "string") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** The project `show_explainer` put in a result's `_meta`, or undefined. */
const projectIn = (result: unknown): unknown =>
  field(field(result, "_meta"), EXPLAINER_APP.metaKey);

/** A tool result's first text as JSON, or undefined. */
const textOf = (result: unknown): unknown => parsed(field(firstOf(result, "content"), "text"));

type Named = { readonly slug?: string; readonly theme?: string };

/**
 * The project to fetch: the arguments the host said the tool had, or else
 * the slug and theme the tool's own result names.
 */
const namedBy = (args: unknown, result: unknown): Named => {
  const named = (key: string) => {
    const value = field(args, key) ?? field(textOf(result), key);
    return typeof value === "string" ? { [key]: value } : {};
  };
  return { ...named("slug"), ...named("theme") };
};

/** What went wrong in a host's answer, in words. */
const failure = (message: Message): string => {
  const said = field(message.error, "message") ?? message.error;
  if (typeof said === "string") return said;
  const text = field(firstOf(message.result, "content"), "text");
  return typeof text === "string" ? text.slice(0, 200) : "no project in the answer";
};

/** The page's requests to the host waiting for their answers, by id. */
const waiting = new Map<number, (message: Message) => void>();
let lastId = 0;

/** Sends a request to the host and waits for its answer, or for the time to run out. */
const ask = (method: string, params: unknown): Promise<Message> => {
  lastId += 1;
  const id = lastId;
  return new Promise((resolve) => {
    const late = setTimeout(() => {
      waiting.delete(id);
      resolve({ error: { message: `no answer in ${ANSWER_WITHIN_MS / 1000} s` } });
    }, ANSWER_WITHIN_MS);
    waiting.set(id, (message) => {
      clearTimeout(late);
      resolve(message);
    });
    post({ id, method, params });
  });
};

/**
 * The ways the page asks for its project when the host passed none, each read
 * from its answer, in order; the first that gives one wins. Hosts differ:
 * Cursor drops a result's `_meta`, and keeps app-only tools from the page too.
 */
const FETCHES = [
  {
    name: EXPLAINER_APP.dataTool,
    ask: (named: Named) => ask("tools/call", { name: EXPLAINER_APP.dataTool, arguments: named }),
    read: (answer: Message) => textOf(answer.result),
  },
  {
    name: TOOL_NAMES.showExplainer,
    ask: (named: Named) => ask("tools/call", { name: TOOL_NAMES.showExplainer, arguments: named }),
    read: (answer: Message) => projectIn(answer.result),
  },
  {
    name: "resources/read",
    ask: (named: Named) =>
      ask("resources/read", { uri: explainerDataUri(named.slug ?? "", named.theme) }),
    read: (answer: Message) => parsed(field(firstOf(answer.result, "contents"), "text")),
  },
] as const;

/** Asks for the project each way in turn; the reason each one failed, when none gave it. */
const fetchProject = async (named: Named): Promise<unknown> => {
  const reasons: string[] = [];
  for (const way of FETCHES) {
    const answer = await way.ask(named);
    const failed = answer.error !== undefined || field(answer.result, "isError") === true;
    const project = failed ? undefined : way.read(answer);
    if (project !== undefined) return project;
    reasons.push(`${way.name}: ${failure(answer)}`);
  }
  throw new Error(`the chat could not fetch the project (${reasons.join("; ")})`);
};

/**
 * Greets the host, then waits for the tool's result and gives the project in
 * it, or fetches it where the host passed none. While the page is open it
 * answers the host's requests (a ping, or the notice before the host removes
 * it) and tells the host its height, so the chat makes room for it.
 */
export const projectFromHost = (): Promise<unknown> =>
  new Promise((resolve, reject) => {
    let args: unknown = {};
    window.addEventListener("message", (event: MessageEvent<Message>) => {
      if (event.source !== window.parent) return;
      const message = event.data;
      if (typeof message !== "object" || message === null || message.jsonrpc !== "2.0") return;
      const answered = typeof message.id === "number" ? waiting.get(message.id) : undefined;
      if (answered && message.method === undefined) {
        waiting.delete(message.id as number);
        answered(message);
        return;
      }
      if (message.method === MCP_APPS.toolInput) {
        args = field(message.params, "arguments") ?? {};
        return;
      }
      if (message.method === MCP_APPS.toolResult) {
        const project = projectIn(message.params);
        if (project !== undefined) resolve(project);
        else fetchProject(namedBy(args, message.params)).then(resolve, reject);
        return;
      }
      if (message.method === MCP_APPS.toolCancelled) reject(new Error("the tool was cancelled"));
      // The host's requests (ping, ui/resource-teardown) need only an answer.
      else if (message.id !== undefined && typeof message.method === "string")
        post({ id: message.id, result: {} });
    });
    ask(MCP_APPS.initialize, {
      appInfo: { name: "explain-it", version: "1" },
      appCapabilities: { availableDisplayModes: ["inline"] },
      protocolVersion: MCP_APPS.protocolVersion,
    }).then((answer) => {
      if (answer.error !== undefined) {
        reject(new Error(`the chat did not accept the page: ${failure(answer)}`));
        return;
      }
      post({ method: MCP_APPS.initialized, params: {} });
      reportHeight();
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
    post({ method: MCP_APPS.sizeChanged, params: size });
  };
  new ResizeObserver(report).observe(document.documentElement);
  report();
};
