import type { Hono } from "hono";
import { ExplainTextSchema } from "../schema/api.ts";
import { parseWith } from "../schema/errors.ts";
import type { Events } from "./events.ts";
import { putFile, readFileOf } from "./explain-file.ts";
import { openProject, withProjectLock } from "./projects-sync.ts";
import { errorResponse, jsonBody, noProject } from "./responses.ts";

/**
 * A project's own explain file, out to an editor and back (20.11): the page
 * opens a copy of it in the online editor, and takes the file that comes
 * back in its place. One that does not read goes out too, as an editor is
 * where it is put right.
 */
export const explainRoutes = (
  app: Hono,
  { projectsDir, now, events }: { projectsDir: string; now: () => Date; events: Events },
) => {
  app.get("/api/projects/:slug/explain", async (c) => {
    const slug = c.req.param("slug");
    // Opening it writes the file of a project that has none yet.
    if (!(await openProject(projectsDir, slug))) return noProject(c, slug);
    return c.json({ text: (await readFileOf(projectsDir, slug)) ?? null });
  });

  app.put("/api/projects/:slug/explain", async (c) => {
    const slug = c.req.param("slug");
    const body = await jsonBody(c);
    if (!body.ok) return errorResponse(c, 400, body.errors);
    const sent = parseWith(ExplainTextSchema, body.value);
    if (!sent.ok) return errorResponse(c, 400, sent.errors);
    // Not read in first: the file this one replaces may be the one that does not read.
    const saved = await withProjectLock(
      projectsDir,
      slug,
      () => putFile(projectsDir, slug, sent.value.text, now()),
      { sync: false },
    );
    if (!saved) return noProject(c, slug);
    if (!saved.ok) return errorResponse(c, 400, saved.errors);
    events.publish({ type: "project-updated", slug });
    return c.json({ notes: saved.value });
  });
};
