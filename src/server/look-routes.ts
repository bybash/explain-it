import type { Hono } from "hono";
import { type DefaultLookBody, SaveDefaultLookSchema } from "../schema/api.ts";
import { parseWith } from "../schema/errors.ts";
import { clearDefaultLook, readDefaultLook, saveDefaultLook } from "./default-look.ts";
import { projectExists } from "./projects.ts";
import { errorResponse, jsonBody, noProject } from "./responses.ts";

/**
 * The default look (4.7, decision 079): read it for Settings, keep a
 * project's look as it from the Style gate, or forget it.
 */
export const lookRoutes = (app: Hono, { projectsDir }: { readonly projectsDir: string }) => {
  app.get("/api/default-look", async (c) => {
    const look = await readDefaultLook(projectsDir);
    if (!look.ok) return errorResponse(c, 422, look.errors);
    const body: DefaultLookBody = { look: look.value };
    return c.json(body);
  });

  app.put("/api/default-look", async (c) => {
    const body = await jsonBody(c);
    if (!body.ok) return errorResponse(c, 400, body.errors);
    const asked = parseWith(SaveDefaultLookSchema, body.value);
    if (!asked.ok) return errorResponse(c, 400, asked.errors);
    const { slug } = asked.value;
    if (!(await projectExists(projectsDir, slug))) return noProject(c, slug);
    const saved = await saveDefaultLook(projectsDir, slug);
    if (!saved.ok) return errorResponse(c, 422, saved.errors);
    const kept: DefaultLookBody = { look: saved.value };
    return c.json(kept);
  });

  app.delete("/api/default-look", async (c) => {
    await clearDefaultLook(projectsDir);
    const body: DefaultLookBody = { look: null };
    return c.json(body);
  });
};
