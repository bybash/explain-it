import { describe, expect, it } from "vitest";
import type { ServerEvent } from "../schema/api.ts";
import { createEventHub, type HubMessage, type StreamHandlers } from "./event-hub.ts";

const updated = (slug: string): ServerEvent => ({ type: "project-updated", slug });

/** The server's event stream, as a fake: who opened it, and a way to send on it. */
const fakeServer = () => {
  const open: StreamHandlers[] = [];
  return {
    open,
    openStream: (handlers: StreamHandlers) => {
      open.push(handlers);
      return () => open.splice(open.indexOf(handlers), 1);
    },
  };
};

/** A browser: one BroadcastChannel between its tabs and one lock they take turns holding. */
const fakeBrowser = () => {
  const tabs = new Set<(message: HubMessage) => void>();
  const waiting: (() => void)[] = [];
  let held = false;
  const grant = () => {
    const next = waiting.shift();
    if (next) next();
  };
  return {
    channel: () => {
      let mine: ((message: HubMessage) => void) | undefined;
      return {
        post: (message: HubMessage) => {
          for (const tab of tabs) if (tab !== mine) tab(message);
        },
        listen: (listener: (message: HubMessage) => void) => {
          mine = listener;
          tabs.add(listener);
          return () => tabs.delete(listener);
        },
      };
    },
    holdLock: (acquired: () => () => void) => {
      let release: (() => void) | undefined;
      let gone = false;
      const take = () => {
        if (gone) return grant();
        held = true;
        const stop = acquired();
        release = () => {
          stop();
          held = false;
          grant();
        };
      };
      if (held) waiting.push(take);
      else take();
      return () => {
        gone = true;
        if (release) release();
        else waiting.splice(waiting.indexOf(take), 1);
      };
    },
  };
};

/** Lets queued callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A listener that records what reached it. */
const recorder = () => {
  const seen: string[] = [];
  return {
    seen,
    listener: {
      connected: () => seen.push("connected"),
      event: (event: ServerEvent) => seen.push(event.type === "project-updated" ? event.slug : ""),
    },
  };
};

/** Hands each scheduled stop to the test, to run when it likes. */
const manualLater = () => {
  const due: (() => void)[] = [];
  return {
    later: (run: () => void) => {
      due.push(run);
      return () => due.splice(due.indexOf(run), 1);
    },
    runAll: () => {
      for (const run of due.splice(0)) run();
    },
  };
};

describe("createEventHub, in one tab", () => {
  it("opens one stream for all its listeners, and passes each event to every one", async () => {
    const server = fakeServer();
    const hub = createEventHub({ openStream: server.openStream });
    const [a, b, c] = [recorder(), recorder(), recorder()];
    hub.subscribe(a.listener);
    hub.subscribe(b.listener);
    hub.subscribe(c.listener);
    expect(server.open).toHaveLength(1);

    server.open[0]?.ready();
    server.open[0]?.event(updated("oauth"));
    await settle();
    for (const { seen } of [a, b, c]) expect(seen).toEqual(["connected", "oauth"]);
  });

  it("tells a listener that joins an open stream that it is connected, so it reads what it shows", async () => {
    const server = fakeServer();
    const hub = createEventHub({ openStream: server.openStream });
    hub.subscribe(recorder().listener);
    server.open[0]?.ready();

    const late = recorder();
    hub.subscribe(late.listener);
    await settle();
    expect(late.seen).toEqual(["connected"]);
  });

  it("stops passing events to a listener that left", async () => {
    const server = fakeServer();
    const hub = createEventHub({ openStream: server.openStream });
    const [stays, leaves] = [recorder(), recorder()];
    hub.subscribe(stays.listener);
    hub.subscribe(leaves.listener)();
    server.open[0]?.event(updated("oauth"));
    expect(stays.seen).toEqual(["oauth"]);
    expect(leaves.seen).toEqual([]);
  });

  it("closes the stream a moment after its last listener leaves, unless another comes", () => {
    const server = fakeServer();
    const timer = manualLater();
    const hub = createEventHub({ openStream: server.openStream, later: timer.later });

    // A page changing panels: the old ones leave before the new ones come.
    hub.subscribe(recorder().listener)();
    const next = hub.subscribe(recorder().listener);
    timer.runAll();
    expect(server.open).toHaveLength(1);

    next();
    timer.runAll();
    expect(server.open).toHaveLength(0);
  });
});

describe("createEventHub, across tabs", () => {
  /** A tab of the app in `browser`, on `server`. */
  const tab = (
    browser: ReturnType<typeof fakeBrowser>,
    server: ReturnType<typeof fakeServer>,
    later?: ReturnType<typeof manualLater>["later"],
  ) =>
    createEventHub({
      openStream: server.openStream,
      channel: browser.channel(),
      holdLock: browser.holdLock,
      ...(later ? { later } : {}),
    });

  it("opens one stream for the whole browser: the other tabs hear it through the first", async () => {
    const server = fakeServer();
    const browser = fakeBrowser();
    const [first, second, third] = [recorder(), recorder(), recorder()];
    tab(browser, server).subscribe(first.listener);
    tab(browser, server).subscribe(second.listener);
    tab(browser, server).subscribe(third.listener);
    expect(server.open).toHaveLength(1);

    server.open[0]?.ready();
    server.open[0]?.event(updated("oauth"));
    await settle();
    for (const { seen } of [first, second, third]) expect(seen).toContain("oauth");
    // Each tab is told it is connected, so it reads what it shows; the leader's tab once more on ready.
    expect(second.seen.filter((s) => s === "connected").length).toBeGreaterThanOrEqual(1);
  });

  it("hands the stream on when the tab holding it closes, and the others read again", async () => {
    const server = fakeServer();
    const browser = fakeBrowser();
    const timer = manualLater();
    const leaving = tab(browser, server, timer.later).subscribe(recorder().listener);
    const staying = recorder();
    tab(browser, server, timer.later).subscribe(staying.listener);
    await settle();
    staying.seen.length = 0;

    leaving();
    timer.runAll();
    expect(server.open).toHaveLength(1);
    server.open[0]?.ready();
    server.open[0]?.event(updated("checkout"));
    await settle();
    expect(staying.seen).toEqual(["connected", "checkout"]);
  });

  it("opens a stream of its own where the browser has no locks or channels", () => {
    const server = fakeServer();
    createEventHub({ openStream: server.openStream }).subscribe(recorder().listener);
    createEventHub({ openStream: server.openStream }).subscribe(recorder().listener);
    expect(server.open).toHaveLength(2);
  });
});
