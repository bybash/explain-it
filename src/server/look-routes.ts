import type { Hono } from "hono";
import { type DefaultLookBody, SaveDefaultLookSchema } from "../schema/api.ts";
import { parseWith } from "../schema/errors.ts";
import { clearDefaultLook, readDefaultLook, saveDefaultLook } from "./default-look.ts";
import { projectExists, withProjectLock } from "./projects.ts";
import { errorResponse, jsonBody, noProject } from "./responses.ts";

/**
 * The default look (4.7, decision 079): read it for Settings, keep a
 * project's look as it from the Style gate, or forget it.
 */
export const lookRoutes = (app: Hono, { projectsDir }: { readonly projectsDir: string }) => {
  const current = async (): Promise<DefaultLookBody> => ({
    config: await readDefaultLook(projectsDir),
  });

  app.get("/api/default-look", async (c) => c.json(await current()));

  app.put("/api/default-look", async (c) => {
    const body = await jsonBody(c);
    if (!body.ok) return errorResponse(c, 400, body.errors);
    const asked = parseWith(SaveDefaultLookSchema, body.value);
    if (!asked.ok) return errorResponse(c, 400, asked.errors);
    const { slug } = asked.value;
    if (!(await projectExists(projectsDir, slug))) return noProject(c, slug);
    await withProjectLock(projectsDir, slug, () => saveDefaultLook(projectsDir, slug));
    return c.json(await current());
  });

  app.delete("/api/default-look", async (c) => {
    await clearDefaultLook(projectsDir);
    return c.json(await current());
  });
};
