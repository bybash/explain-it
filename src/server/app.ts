import { join } from "node:path";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import type { Context, MiddlewareHandler } from "hono";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { streamSSE } from "hono/streaming";
import { makeSoundtrack } from "../audio/soundtrack.ts";
import type { TtsProvider } from "../audio/tts.ts";
import type { LlmClient } from "../llm/client.ts";
import { providerClient } from "../llm/provider.ts";
import { onHost } from "../mcp/content.ts";
import { createMcpServer } from "../mcp/server.ts";
import type { ToolContext } from "../mcp/tools.ts";
import { checkProjectFolder } from "../render/check.ts";
import {
  missingRenderTools as findMissingRenderTools,
  type MissingTool,
} from "../render/environment.ts";
import { RenderQueue, type RenderRun } from "../render/queue.ts";
import { renderFromFolder } from "../render/run.ts";
import { LOCAL_HOSTS } from "../schema/address.ts";
import { ApproveSchema, MAX_STYLE_BYTES } from "../schema/api.ts";
import { NewChatMessageSchema } from "../schema/chat.ts";
import { parseWith } from "../schema/errors.ts";
import { ImportExplainArgsSchema, MCP_PATH } from "../schema/mcp.ts";
import type { RenderJob } from "../schema/render.ts";
import { gateLine, type Log, oneLine, renderLines, stamped } from "./activity.ts";
import { runAssistant } from "./assistant.ts";
import { addChat, appendChat, readChat } from "./chat.ts";
import { checksChat } from "./checks-chat.ts";
import { colourRoutes } from "./colour-routes.ts";
import { contextRoutes } from "./context-routes.ts";
import { applyDefaultLook } from "./default-look.ts";
import { createEvents } from "./events.ts";
import { fixRoutes } from "./fix-routes.ts";
import { approveGate, reachRender } from "./gates.ts";
import { graphRoutes } from "./graph-routes.ts";
import { importExplain } from "./import.ts";
import { lookRoutes } from "./look-routes.ts";
import { mcpSessions } from "./mcp-sessions.ts";
import { previewChecks } from "./preview-checks.ts";
import { previewRoutes } from "./preview-routes.ts";
import { previewSound } from "./preview-sound.ts";
import { createProject, listProjects, projectDir, projectExists } from "./projects.ts";
import { openProject } from "./projects-sync.ts";
import { renderRoutes } from "./render-routes.ts";
import { errorResponse, jsonBody, noProject } from "./responses.ts";
import { sampleRoutes } from "./sample-routes.ts";
import type { SettingsStore } from "./settings.ts";
import { readNotes } from "./stories.ts";
import { storyRoutes } from "./story-routes.ts";
import { storyboardRoutes } from "./storyboard-routes.ts";
import { isStyleSave, styleRoutes } from "./style-routes.ts";

export type AppOptions = {
  /** The folder that holds one folder per project. */
  readonly projectsDir: string;
  /** The clock, passed in so tests can fix it. */
  readonly now: () => Date;
  /** Host names besides this machine's own that requests may be addressed to, such as a set HOST. */
  readonly hosts?: readonly string[];
  /**
   * Where users open the app, for preview links, when it is not where requests
   * arrive: behind `npm run dev`'s proxy, the API's own port serves no pages.
   */
  readonly publicUrl?: string;
  /** The projects folder as the user's machine names it, when the app runs in a container (decision 063). */
  readonly hostProjectsDir?: string;
  /** How a render job runs; the real renderer by default, a fake in tests. */
  readonly renderRun?: RenderRun;
  /** Speaks the narration: Kokoro in the app (see `main.ts`), a fake in tests. */
  readonly tts: TtsProvider;
  /** What a render needs and this machine lacks; probed for real by default. */
  readonly missingRenderTools?: () => Promise<readonly MissingTool[]>;
  /** Runs the layout checks and writes the report; the real ones by default, a fake in tests. */
  readonly runChecks?: ToolContext["runChecks"];
  /** Mixes the preview's soundtrack as the render does; the real one by default (it needs ffmpeg), a fake in tests. */
  readonly mixSoundtrack?: typeof makeSoundtrack;
  /** The LLM settings in `.env` (see `main.ts`); tests give each its own file. */
  readonly settings: SettingsStore;
  /** The assistant's LLM: the endpoint in Settings by default; recorded answers or a fake in tests. */
  readonly llm?: LlmClient;
  /** Says what happens, for the terminal the app runs in (6.15); quiet when left out. */
  readonly log?: Log;
};

/** How often an idle event stream sends a comment, so proxies and browsers keep it open. */
const KEEP_ALIVE_MS = 15_000;
/** The largest request bodies: projects' own files are far smaller; MCP can carry a 2 MB logo as base64. */
const MAX_API_BYTES = 1024 * 1024;
const MAX_MCP_BYTES = 4 * 1024 * 1024;
/** Whether a request was addressed to this machine's own name, so it never left it. */
const fromThisMachine = (url: string) =>
  (LOCAL_HOSTS as readonly string[]).includes(new URL(url).hostname);

/** Whether a settings update carries a new key. */
const sendsKey = (body: unknown) =>
  typeof body === "object" &&
  body !== null &&
  typeof (body as { apiKey?: unknown }).apiKey === "string";

/**
 * The API: projects over the folders in `projectsDir`, and server-sent events.
 * Request bodies go through their zod schemas; errors name the field, and the
 * file when it is a project file that is wrong.
 *
 * There is no login (SPEC, App and stack), so the API only answers its own
 * pages: a request addressed to another host name, as DNS rebinding sends,
 * or from another site's page, is refused, and bodies must be JSON, which a
 * cross-site form or simple fetch cannot send.
 */
export const createApp = ({
  projectsDir,
  now,
  hosts = [],
  publicUrl,
  hostProjectsDir,
  tts,
  renderRun,
  missingRenderTools = findMissingRenderTools,
  runChecks = (run) => checkProjectFolder({ ...run, now: now() }),
  settings,
  mixSoundtrack = makeSoundtrack,
  llm = providerClient({ settings: settings.current }),
  log: say = () => {},
}: AppOptions) => {
  /** A line for the terminal, with the time it happened. */
  const log: Log = (line) => say(stamped(now(), oneLine(line)));
  const app = new Hono();
  // A request that fails on a bug or a broken disk: said in the terminal, where whoever
  // started the app looks, and answered as an error the page can show (6.15).
  app.onError((error, c) => {
    // An HTTP error a route or middleware chose (a 403, a 413) is its answer, as Hono's own handler does.
    if (error instanceof HTTPException) return error.getResponse();
    log(`${c.req.method} ${c.req.path} failed: ${error.message.split("\n")[0]}`);
    // The whole stack too, as Hono printed before: a bug needs it, and it holds no request data.
    console.error(error);
    return errorResponse(c, 500, [
      { path: "(server)", message: "something went wrong in the app; its terminal says what" },
    ]);
  });
  const events = createEvents();
  // The preview's sound: the Preview gate's, and the soundtrack a render takes when it is the same mix.
  const sound = previewSound({
    projectsDir,
    tts,
    mix: mixSoundtrack,
    missingTools: missingRenderTools,
    events,
  });
  // One queue for the app: MCP and, from 3.9, the web app's render gate share it.
  /** A finished render moves its project to the Render gate (decision 078); the app follows. */
  const renderDone = (slug: string) =>
    reachRender(projectsDir, slug, now()).then(
      (moved) => {
        if (moved) events.publish({ type: "project-updated", slug });
      },
      (error: unknown) => console.error(`Moving "${slug}" to the render gate failed:`, error),
    );
  /** Each job as it last was, to say only what changed (`renderLines`). */
  const lastSeen = new Map<string, RenderJob>();
  const where = (slug: string, stamp: string) =>
    onHost(
      { projectsDir, ...(hostProjectsDir ? { hostProjectsDir } : {}) },
      join(projectsDir, slug, "out", stamp),
    );
  const renders = new RenderQueue({
    run:
      renderRun ?? renderFromFolder(projectsDir, now, tts, { soundtrackFor: sound.soundtrackFor }),
    now,
    onChange: (job) => {
      for (const line of renderLines(lastSeen.get(job.id), job, where)) log(line);
      // A job that ended changes no more.
      if (job.finishedAt) lastSeen.delete(job.id);
      else lastSeen.set(job.id, job);
      events.publish({
        type: "render",
        job: job.id,
        slug: job.slug,
        state: job.state,
        ...(job.progress ? { percent: job.progress.percent } : {}),
      });
      if (job.state === "done") void renderDone(job.slug);
    },
  });
  // What the checks find is said in the chat, with fixes (decision 038).
  const inChat = checksChat({ projectsDir, tts, llm, events, now });
  const checks = previewChecks({
    projectsDir,
    sound,
    tts,
    run: runChecks,
    missingTools: missingRenderTools,
    events,
    reported: (slug, report) => void inChat.full(slug, report),
    failed: (slug, why) => log(`${slug}: the checks could not run: ${why.split("\n")[0]}`),
  });
  // The in-app assistant works with the same tools as MCP, on the same projects and queue.
  const assistantContext: ToolContext = {
    projectsDir,
    now,
    log,
    events,
    renders,
    missingRenderTools,
    runChecks,
    tts,
    // The assistant's tools leave links out; one is still needed to make them.
    previewUrl: (slug) =>
      `${publicUrl ? new URL(publicUrl).origin : "http://127.0.0.1"}/#/projects/${slug}`,
  };
  /** The projects whose last message the assistant is still answering. */
  const answering = new Set<string>();
  const allowed = new Set([...LOCAL_HOSTS, ...hosts]);

  const guard: MiddlewareHandler = async (c, next) => {
    const host = new URL(c.req.url).hostname;
    if (!allowed.has(host) && !allowed.has(`[${host}]`))
      return errorResponse(c, 403, [{ path: "host", message: `"${host}" is not this app` }]);
    const origin = c.req.header("origin");
    if (origin !== undefined) {
      let originHost: string | undefined;
      try {
        originHost = new URL(origin).hostname;
      } catch {
        originHost = undefined;
      }
      if (originHost === undefined || !allowed.has(originHost))
        return errorResponse(c, 403, [{ path: "origin", message: `"${origin}" is not this app` }]);
    }
    if (["POST", "PUT", "PATCH"].includes(c.req.method)) {
      const type = c.req.header("content-type") ?? "";
      if (!/^application\/json\b/i.test(type))
        return errorResponse(c, 415, [
          { path: "content-type", message: "must be application/json" },
        ]);
    }
    return next();
  };
  const limit = (bytes: number) =>
    bodyLimit({
      maxSize: bytes,
      onError: (c) =>
        errorResponse(c, 413, [
          { path: "(body)", message: `larger than ${bytes / 1024 / 1024} MB` },
        ]),
    });
  // A style edit carries logo files, so it may be larger than the rest of the API's requests.
  const apiLimit = limit(MAX_API_BYTES);
  const styleLimit = limit(MAX_STYLE_BYTES);
  app.use("/api/*", guard, (c, next) => (isStyleSave(c.req.path) ? styleLimit : apiLimit)(c, next));
  app.use(MCP_PATH, guard, limit(MAX_MCP_BYTES));

  // MCP over Streamable HTTP. A client that initializes gets a session (4.7b, decision 080):
  // its own server and a stream of events. Nothing is asked on it since decision 112. A request
  // without one is answered by a fresh server with JSON, as before. Preview links use the
  // address the client reached the app on, which is the one its user's browser can open.
  const mcpServer = (c: Context) => {
    const origin = publicUrl ? new URL(publicUrl).origin : new URL(c.req.url).origin;
    return createMcpServer({
      projectsDir,
      now,
      events,
      renders,
      missingRenderTools,
      runChecks,
      tts,
      previewUrl: (slug) => `${origin}/#/projects/${slug}`,
      ...(hostProjectsDir ? { hostProjectsDir } : {}),
      log,
    });
  };
  const sessions = mcpSessions(now);
  app.all(MCP_PATH, async (c) => {
    const id = c.req.header("mcp-session-id");
    if (id) {
      const session = sessions.get(id);
      if (!session)
        return errorResponse(c, 404, [
          {
            path: "mcp-session-id",
            message: "no such session: it ended, or the app restarted; initialize again",
          },
        ]);
      return session.handleRequest(c.req.raw);
    }
    if (c.req.method !== "POST")
      return errorResponse(c, 405, [
        { path: "method", message: "only a session has a stream: initialize one, or send a POST" },
      ]);
    const body = await jsonBody(c);
    if (!body.ok) return errorResponse(c, 400, body.errors);
    if (isInitializeRequest(body.value)) {
      log(`${body.value.params.clientInfo.name} connected over MCP`);
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: () => crypto.randomUUID(),
        onsessioninitialized: (sessionId) => sessions.add(sessionId, transport),
        onsessionclosed: (sessionId) => sessions.remove(sessionId),
      });
      await mcpServer(c).connect(transport);
      return transport.handleRequest(c.req.raw, { parsedBody: body.value });
    }
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
    await mcpServer(c).connect(transport);
    return transport.handleRequest(c.req.raw, { parsedBody: body.value });
  });

  app.get("/api/projects", async (c) => c.json(await listProjects(projectsDir)));

  app.post("/api/projects", async (c) => {
    const body = await jsonBody(c);
    if (!body.ok) return errorResponse(c, 400, body.errors);
    const created = await createProject(projectsDir, body.value, now());
    if (!created.ok) return errorResponse(c, 400, created.errors);
    await applyDefaultLook(projectsDir, created.value.slug);
    log(`${created.value.slug}: project made in the app`);
    events.publish({ type: "project-created", slug: created.value.slug });
    return c.json(created.value, 201);
  });

  // A project from an `explain` block, as a "make your own" link carries it (12.4).
  app.post("/api/projects/import", async (c) => {
    const body = await jsonBody(c);
    if (!body.ok) return errorResponse(c, 400, body.errors);
    const args = parseWith(ImportExplainArgsSchema, body.value);
    if (!args.ok) return errorResponse(c, 400, args.errors);
    const imported = await importExplain(projectsDir, { ...args.value, origin: "web" }, now());
    if (!imported.ok) return errorResponse(c, 400, imported.errors);
    const { slug, notes } = imported.value;
    log(`${slug}: project made in the app from a link`);
    for (const note of notes) log(`${slug}: ${note}`);
    events.publish({ type: "project-created", slug });
    return c.json({ slug }, 201);
  });

  app.get("/api/projects/:slug", async (c) => {
    const slug = c.req.param("slug");
    const opened = await openProject(projectsDir, slug);
    if (!opened) return noProject(c, slug);
    if (!opened.ok) return errorResponse(c, 422, opened.errors);
    const notes = await readNotes(projectsDir, opened.value);
    return c.json({
      ...opened.value,
      ...(notes.ok && notes.value ? { notes: notes.value } : {}),
      ...(notes.ok ? {} : { problems: [...opened.value.problems, ...notes.errors] }),
    });
  });

  // The key goes in and never comes back out: the page sees only its last characters.
  app.get("/api/settings", async (c) => c.json(await settings.view()));

  app.put("/api/settings", async (c) => {
    const body = await jsonBody(c);
    if (!body.ok) return errorResponse(c, 400, body.errors);
    // Plain HTTP to another machine's address crosses a network unencrypted: a key may not.
    if (sendsKey(body.value) && !fromThisMachine(c.req.url))
      return errorResponse(c, 403, [
        {
          path: "apiKey",
          message:
            "this page is reached over the network, which would send the key unencrypted: open it on this machine, or set the key in .env",
        },
      ]);
    const saved = await settings.update(body.value);
    if (!saved.ok) return errorResponse(c, 400, saved.errors);
    return c.json(saved.value);
  });

  app.get("/api/projects/:slug/chat", async (c) => {
    const slug = c.req.param("slug");
    if (!(await projectExists(projectsDir, slug))) return noProject(c, slug);
    // Asked before the file is read: once the assistant is done, its reply is already in the file.
    const working = answering.has(slug);
    return c.json({ ...(await readChat(projectDir(projectsDir, slug))), working });
  });

  // The assistant answers each message in the background, one at a time per project (SPEC, LLM: the assistant).
  app.post("/api/projects/:slug/chat", async (c) => {
    const slug = c.req.param("slug");
    const body = await jsonBody(c);
    if (!body.ok) return errorResponse(c, 400, body.errors);
    const sent = parseWith(NewChatMessageSchema, body.value);
    if (!sent.ok) return errorResponse(c, 400, sent.errors);
    if (answering.has(slug))
      return errorResponse(c, 409, [
        { path: "chat", message: "the assistant is still answering the last message" },
      ]);
    // Marked before the message is saved, so a second message sent meanwhile waits its turn.
    answering.add(slug);
    const added = await addChat(projectsDir, slug, sent.value, now());
    if (!added) {
      answering.delete(slug);
      return noProject(c, slug);
    }
    events.publish({ type: "chat", slug });
    const { gate } = sent.value;
    inChat.busy(slug);
    void runAssistant({ context: assistantContext, client: llm, slug, gate })
      // A broken environment still leaves the user an answer, not a chat that stops.
      .catch(async (error: unknown) => {
        console.error(`the assistant failed on "${slug}":`, error);
        await appendChat(projectDir(projectsDir, slug), [
          {
            role: "assistant",
            text: "Something went wrong while I was working; the server's log says what. Try again, or carry on by hand, in the Edit tab.",
            gate,
            at: now().toISOString(),
          },
        ]);
      })
      .finally(() => {
        answering.delete(slug);
        inChat.idle(slug);
        events.publish({ type: "chat", slug });
      });
    return c.json({ messages: added }, 201);
  });

  graphRoutes(app, { projectsDir, now, events });
  styleRoutes(app, { projectsDir, now, events });
  colourRoutes(app, { projectsDir, now, events });
  storyRoutes(app, { projectsDir, now, events });
  lookRoutes(app, { projectsDir });
  contextRoutes(app, { projectsDir, events });
  storyboardRoutes(app, { projectsDir, now, events, tts });
  fixRoutes(app, { projectsDir, now, events });
  sampleRoutes(app, { projectsDir, tts });
  // The checks run before a render too, unless their report is up to date; the render does not wait for them.
  renderRoutes(app, {
    projectsDir,
    renders,
    beforeRender: (slug) =>
      void checks.status(slug).then((now) => {
        if (!now.upToDate && now.run.state !== "waiting" && now.run.state !== "checking")
          return checks.start(slug);
      }),
  });
  previewRoutes(app, { projectsDir, sound, checks });

  app.post("/api/projects/:slug/approve", async (c) => {
    const slug = c.req.param("slug");
    const body = await jsonBody(c);
    if (!body.ok) return errorResponse(c, 400, body.errors);
    const asked = parseWith(ApproveSchema, body.value);
    if (!asked.ok) return errorResponse(c, 400, asked.errors);
    const approval = await approveGate(projectsDir, slug, asked.value.gate, now());
    switch (approval.kind) {
      case "missing":
        return noProject(c, slug);
      case "broken":
        return errorResponse(c, 422, approval.errors);
      case "refused":
        return errorResponse(c, 409, approval.errors);
      case "approved":
        log(gateLine(slug, asked.value.gate, approval.project.gate));
        events.publish({ type: "project-updated", slug });
        return c.json({ project: approval.project });
    }
  });

  app.get("/api/events", (c) =>
    streamSSE(c, async (stream) => {
      const unsubscribe = events.subscribe((event) => {
        void stream.writeSSE({ event: event.type, data: JSON.stringify(event) });
      });
      stream.onAbort(unsubscribe);
      await stream.writeSSE({ event: "ready", data: "{}" });
      while (!stream.aborted) {
        await stream.sleep(KEEP_ALIVE_MS);
        if (!stream.aborted) await stream.write(": keep-alive\n\n");
      }
    }),
  );

  // Last, so only paths no route above took land here, with any method.
  app.all("/api", (c) => errorResponse(c, 404, [{ path: "url", message: "no such API" }]));
  app.all("/api/*", (c) => errorResponse(c, 404, [{ path: "url", message: "no such API" }]));

  return app;
};
