import {
  type HubMessage,
  HubMessageSchema,
  type ServerEvent,
  ServerEventSchema,
} from "../schema/api.ts";

/**
 * What a panel hears: `connected` when it starts listening and each time the
 * stream (re)opens, so it reads what it shows (at the start, possibly twice),
 * and every event.
 */
export type ServerListener = {
  readonly connected: () => void;
  readonly event: (event: ServerEvent) => void;
};

/** What the server's stream calls as it opens and as events arrive. */
export type StreamHandlers = {
  readonly ready: () => void;
  readonly event: (event: ServerEvent) => void;
};

export type HubChannel = {
  readonly post: (message: HubMessage) => void;
  /** Hears the other tabs' messages, never this tab's own. */
  readonly listen: (listener: (message: HubMessage) => void) => () => void;
};

export type EventHubDeps = {
  /** Opens the server's event stream; the returned function closes it. */
  readonly openStream: (handlers: StreamHandlers) => () => void;
  /** The browser's tabs, to share one stream between; without it (or `holdLock`) each tab opens its own. */
  readonly channel?: HubChannel;
  /**
   * Waits for the browser-wide lock, then calls `acquired`, holding the lock
   * until the returned function is called; that also stops the wait, or what
   * `acquired` started.
   */
  readonly holdLock?: (acquired: () => () => void) => () => void;
  /** Runs `run` a moment later, unless the returned function is called first. */
  readonly later?: (run: () => void) => () => void;
};

/** How long the stream stays open after its last panel leaves, for the next panel to take over. */
const LINGER_MS = 1000;

const defaultLater = (run: () => void) => {
  const timer = setTimeout(run, LINGER_MS);
  return () => clearTimeout(timer);
};

/**
 * The server's events for a tab's panels over one stream (3.23): Chrome
 * allows six open connections to a host across all its tabs, so a stream
 * per panel soon left a reload or a fetch waiting. With a channel and a lock,
 * one tab of the browser holds the stream and passes its events on; when it
 * closes, the next takes the lock and opens it again.
 */
export const createEventHub = ({
  openStream,
  channel,
  holdLock,
  later = defaultLater,
}: EventHubDeps) => {
  /** One entry per subscription, so a listener subscribed twice hears everything twice. */
  const subscriptions = new Set<{ readonly listener: ServerListener; told: boolean }>();
  let stop: (() => void) | undefined;
  let cancelLinger: (() => void) | undefined;

  const ready = () => {
    for (const subscription of subscriptions) {
      subscription.told = true;
      subscription.listener.connected();
    }
  };
  const deliver = (event: ServerEvent) => {
    for (const { listener } of [...subscriptions]) listener.event(event);
  };
  const lead = () =>
    openStream({
      ready: () => {
        ready();
        channel?.post({ kind: "ready" });
      },
      event: (event) => {
        deliver(event);
        channel?.post({ kind: "event", event });
      },
    });

  const start = () => {
    if (!(channel && holdLock)) return lead();
    // Another tab may run an older version of the app, so its messages are checked.
    const unlisten = channel.listen((message) => {
      const parsed = HubMessageSchema.safeParse(message);
      if (!parsed.success) return;
      if (parsed.data.kind === "ready") ready();
      else deliver(parsed.data.event);
    });
    const release = holdLock(lead);
    return () => {
      unlisten();
      release();
    };
  };

  return {
    /** Listens until the returned function is called. */
    subscribe: (listener: ServerListener): (() => void) => {
      const subscription = { listener, told: false };
      subscriptions.add(subscription);
      cancelLinger?.();
      cancelLinger = undefined;
      stop ??= start();
      // Read now, unless the stream opening has already said so.
      queueMicrotask(() => {
        if (subscriptions.has(subscription) && !subscription.told) listener.connected();
      });
      return () => {
        // Leaving twice is leaving once: a second linger would close a stream others still hear.
        if (!subscriptions.delete(subscription)) return;
        if (subscriptions.size > 0 || !stop) return;
        cancelLinger = later(() => {
          cancelLinger = undefined;
          stop?.();
          stop = undefined;
        });
      };
    },
  };
};

/** The hub on the browser's own `EventSource`, `BroadcastChannel` and Web Locks. */
export const browserEventHub = () => {
  const name = "explain-it-events";
  const openStream = ({ ready, event }: StreamHandlers) => {
    const source = new EventSource("/api/events");
    source.addEventListener("ready", ready);
    const handle = (message: MessageEvent<string>) => {
      try {
        const parsed = ServerEventSchema.safeParse(JSON.parse(message.data));
        if (parsed.success) event(parsed.data);
      } catch {
        // A message that is not JSON is not one of ours.
      }
    };
    for (const type of ServerEventSchema.options.map((o) => o.shape.type.value))
      source.addEventListener(type, handle);
    return () => source.close();
  };
  if (typeof BroadcastChannel === "undefined" || !navigator.locks)
    return createEventHub({ openStream });

  const broadcast = new BroadcastChannel(name);
  const channel: HubChannel = {
    post: (message) => broadcast.postMessage(message),
    listen: (listener) => {
      const handle = (message: MessageEvent<HubMessage>) => listener(message.data);
      broadcast.addEventListener("message", handle);
      return () => broadcast.removeEventListener("message", handle);
    },
  };
  const holdLock = (acquired: () => () => void) => {
    const waiting = new AbortController();
    let release: (() => void) | undefined;
    navigator.locks
      .request(name, { signal: waiting.signal }, () => {
        const close = acquired();
        return new Promise<void>((resolve) => {
          release = () => {
            close();
            resolve();
          };
        });
      })
      .catch(() => {
        // Aborted while waiting: this tab left before its turn.
      });
    return () => (release ? release() : waiting.abort());
  };
  return createEventHub({ openStream, channel, holdLock });
};
