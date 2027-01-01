import { HOSTED_APP_URL } from "../schema/address.ts";
import type { Validated } from "../schema/errors.ts";
import { fail, ok } from "../schema/result.ts";

/**
 * "Make your own from this" (12.4, decision 094): the interactive page
 * carries its project to an app as an `explain` block in the link,
 * compressed, so no server holds it. The app's page that takes it, before
 * the payload.
 */
export const MAKE_ROUTE = "#/make?explain=";

const NOT_OURS = { path: "explain", message: "not a link this app made, or cut short" };

/**
 * The most a payload may open to, in bytes: far past the longest block the
 * schemas allow (36 nodes, 3 scenes of 10 steps), and short of a block that
 * would hang the page that reads it.
 */
export const MAX_BLOCK_BYTES = 256 * 1024;

const base64url = (bytes: Uint8Array): string =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

const fromBase64url = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

/** Bytes through a compression stream, which takes and gives bytes. */
const through = async (
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

/** A block as a link's payload: deflated, then base64url, so it fits an address as it is. */
export const linkPayload = async (text: string): Promise<string> =>
  base64url(await through(new TextEncoder().encode(text), new CompressionStream("deflate-raw")));

/** The opened bytes, read only up to `MAX_BLOCK_BYTES`; undefined past it. */
const opened = async (bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array | undefined> => {
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BLOCK_BYTES) {
      await reader.cancel();
      return undefined;
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.byteLength;
  }
  return all;
};

/**
 * The block a payload carries, or why it carries none. What a chat or a
 * tracker adds to a link (`&utm_source=…`, percent-encoding) is let go.
 */
export const textFromPayload = async (payload: string): Promise<Validated<string>> => {
  try {
    const bare = decodeURIComponent(payload.split("&")[0] ?? "").trim();
    if (bare === "") return fail([NOT_OURS]);
    const bytes = await opened(fromBase64url(bare));
    if (!bytes)
      return fail([{ path: "explain", message: `opens to more than ${MAX_BLOCK_BYTES} bytes` }]);
    return ok(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return fail([NOT_OURS]);
  }
};

/** The link that opens the app's make page with `payload`. */
export const makeOwnLink = (app: string, payload: string): string =>
  `${app.replace(/\/+$/, "")}/${MAKE_ROUTE}${payload}`;

/** The hosted editor's page that opens a file at once, before the payload (decision 138). */
export const EDIT_ROUTE = "#/edit?explain=";

/** The link that opens `payload` straight in the editor at `app`, which keeps it under the file's own name. */
export const editLink = (app: string, payload: string, file: string): string =>
  `${app.replace(/\/+$/, "")}/${EDIT_ROUTE}${payload}&file=${encodeURIComponent(file)}`;

/** The link that plays `payload` in the hosted app, for anyone who has it. */
export const hostedLink = (payload: string): string =>
  `${HOSTED_APP_URL}/watch${MAKE_ROUTE}${payload}`;
