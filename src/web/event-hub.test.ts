import { describe, expect, it } from "vitest";
import type { HubMessage, ServerEvent } from "../schema/api.ts";
import { createEventHub, type StreamHandlers } from "./event-hub.ts";

const updated = (slug: string): ServerEvent => ({ type: "project-updated", slug });

/** The server's event stream, as a fake: who opened it, and a way to send on it. */
const fakeServer = () => {
  const open: StreamHandlers[] = [];
  return {
    open,
    openStream: (handlers: StreamHandlers) => {
      open.push(handlers);
      return () => {
        if (open.includes(handlers)) open.splice(open.indexOf(handlers), 1);
      };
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
        else if (waiting.includes(take)) waiting.splice(waiting.indexOf(take), 1);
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
      return () => {
        if (due.includes(run)) due.splice(due.indexOf(run), 1);
      };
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
  it("takes leaving twice as leaving once, so the stream stays open for the panels still there", () => {
    const server = fakeServer();
    const timer = manualLater();
    const hub = createEventHub({ openStream: server.openStream, later: timer.later });
    const leave = hub.subscribe(recorder().listener);
    leave();
    leave();
    const staying = recorder();
    hub.subscribe(staying.listener);
    timer.runAll();
    expect(server.open).toHaveLength(1);
    server.open[0]?.event(updated("oauth"));
    expect(staying.seen).toContain("oauth");
  });

  it("passes each event to the same listener as often as it subscribed", () => {
    const server = fakeServer();
    const hub = createEventHub({ openStream: server.openStream });
    const twice = recorder();
    hub.subscribe(twice.listener);
    const once = hub.subscribe(twice.listener);
    once();
    server.open[0]?.event(updated("oauth"));
    expect(twice.seen).toEqual(["oauth"]);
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
    // Each tab reads once the stream opens, and hears each event once.
    for (const { seen } of [first, second, third]) expect(seen).toEqual(["connected", "oauth"]);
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

  it("gives up its turn when a waiting tab closes first", async () => {
    const server = fakeServer();
    const browser = fakeBrowser();
    const timer = manualLater();
    const holding = tab(browser, server, timer.later).subscribe(recorder().listener);
    tab(browser, server, timer.later).subscribe(recorder().listener)();
    timer.runAll();
    holding();
    timer.runAll();
    expect(server.open).toHaveLength(0);
  });

  it("ignores a message from another tab that is not one of its own, as from an older version", async () => {
    const server = fakeServer();
    const browser = fakeBrowser();
    const heard = recorder();
    tab(browser, server).subscribe(heard.listener);
    await settle();
    heard.seen.length = 0;
    browser
      .channel()
      .post({ kind: "event", event: { type: "renamed-later" } } as unknown as HubMessage);
    expect(heard.seen).toEqual([]);
  });

  it("opens a stream of its own where the browser has no locks or channels", () => {
    const server = fakeServer();
    createEventHub({ openStream: server.openStream }).subscribe(recorder().listener);
    createEventHub({ openStream: server.openStream }).subscribe(recorder().listener);
    expect(server.open).toHaveLength(2);
  });
});
