import { watch } from "node:fs";
import { realpath } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { basename, dirname } from "node:path";
import { DEFAULT_HOST } from "../schema/address.ts";

export type Watching = { readonly url: string; readonly close: () => Promise<void> };

/** Editors save in several steps: wait this long for the last one. */
const SETTLE_MS = 60;

const CHANGED = "data: changed\n\n";

/**
 * Serves a file's page on this machine alone, and tells the pages that show
 * it when the file changes. It watches the folder, as many editors save by
 * putting a new file in the old one's place. Each page is given the address to
 * listen at, which says how many changes it has seen: one that was still
 * loading when the file changed is told once it listens.
 */
export const servePage = async ({
  file,
  page,
  onChange,
}: {
  readonly file: string;
  readonly page: (listenAt: string) => Promise<string>;
  readonly onChange: () => void;
}): Promise<Watching> => {
  // Where the file really is, as its folder spells it: a link to it, or its name in another case, never changes.
  const real = await realpath(file);
  const listening = new Set<ServerResponse>();
  let host = "";
  let changes = 0;
  const server = createServer((request, response) => {
    // Another site's name made to point here must not read the file.
    if (request.headers.host !== host) {
      response.writeHead(403).end();
      return;
    }
    if (request.url?.startsWith("/changes?seen=")) {
      response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
      response.flushHeaders();
      if (request.url !== `/changes?seen=${changes}`) response.write(CHANGED);
      listening.add(response);
      response.on("close", () => listening.delete(response));
      return;
    }
    if (request.url !== "/") {
      response.writeHead(404).end();
      return;
    }
    page(`changes?seen=${changes}`).then(
      (html) =>
        response
          .writeHead(200, {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-store",
          })
          .end(html),
      () => response.writeHead(500).end(),
    );
  });
  await new Promise<void>((done, failed) => {
    server.once("error", failed).listen(0, DEFAULT_HOST, done);
  });
  host = `${DEFAULT_HOST}:${(server.address() as AddressInfo).port}`;

  let settle: NodeJS.Timeout | undefined;
  const watcher = watch(dirname(real), (_, name) => {
    if (name !== null && name !== basename(real)) return;
    clearTimeout(settle);
    settle = setTimeout(() => {
      changes += 1;
      onChange();
      for (const response of listening) response.write(CHANGED);
    }, SETTLE_MS);
  });
  return {
    url: `http://${host}/`,
    close: () => {
      clearTimeout(settle);
      watcher.close();
      return new Promise((done) => {
        server.close(() => done());
        server.closeAllConnections();
      });
    },
  };
};
