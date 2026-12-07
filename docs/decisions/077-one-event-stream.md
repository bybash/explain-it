# 077: One event stream per browser

## Context

Slice 3.23, from the first run of 0.5.0 (ROADMAP, Feedback 2026-12-07).
Reloading a project's page hung, and sometimes the graph was never drawn.
The browser's network panel showed the page's own request waiting.

Every panel that follows the server's changes opened its own
`EventSource` on `/api/events`: the project list, the project view, the
chat, the preview, and each panel that reads with `useServerRead`. Each
stream holds a connection open. Chrome opens at most six HTTP/1.1
connections to one host, counted across all the browser's tabs, and the
app is served over plain HTTP on `127.0.0.1`. Two tabs of a project used
them up, and any further request waited for a connection that never
freed.

## Decision

- **One stream per tab.** `onServerEvents` keeps its signature, but all its
  listeners share one `EventSource` (`createEventHub`). Every listener is
  told it is connected when it starts listening, so it reads what it
  shows, as a new stream's `ready` used to tell it, and again each time
  the stream opens; at the start a panel may read twice, which is
  harmless. The stream closes a second after its last listener leaves, so
  changing panels does not reopen it.
- **One stream per browser.** The tabs take turns holding a Web Lock
  (`navigator.locks`). The tab holding it opens the stream and passes each
  event, and each `ready`, to the other tabs over a `BroadcastChannel`
  (`HubMessageSchema`, checked on arrival, as another tab may run an older
  version of the app).
  When that tab closes, its lock goes to a waiting tab, which opens the
  stream again; its `ready` makes every tab read again, so nothing missed
  in between stays missed.
- **Without either API**, a tab opens a stream of its own, as before.

## Alternatives

- **One stream per tab only.** Simpler, but seven tabs of the app (or six
  and a download) would hang again.
- **HTTP/2**, which carries many streams on one connection. Browsers speak
  it only over TLS, and the app serves plain HTTP on this machine.
- **Polling** instead of a stream: no open connection, but changes arrive
  late and every tab asks again and again.
- **A `SharedWorker`** holding the stream: one per browser too, but Safari
  only recently supports it, and it is a second script to build and serve.
