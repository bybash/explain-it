import type { Hono } from "hono";
import { soundConfig, soundOf } from "../guidance/choices.ts";
import {
  type ChangeDefaults,
  ChangeDefaultsSchema,
  type DefaultLookBody,
  type DefaultsBody,
  SaveDefaultLookSchema,
} from "../schema/api.ts";
import { type Defaults, wantsReview } from "../schema/defaults.ts";
import { parseWith } from "../schema/errors.ts";
import {
  changeDefaultLook,
  clearDefaultLook,
  readDefaultLook,
  saveDefaultLook,
} from "./default-look.ts";
import { changeDefaults, readDefaults } from "./defaults.ts";
import { projectExists } from "./projects.ts";
import { errorResponse, jsonBody, noProject } from "./responses.ts";

/** The defaults as Settings shows them. A look that does not read leaves the sound open here; its own section names it. */
const defaultsBody = async (projectsDir: string, defaults: Defaults): Promise<DefaultsBody> => {
  const look = await readDefaultLook(projectsDir);
  const kept = look.ok ? look.value : null;
  return {
    make: defaults.make ?? null,
    ...soundOf(kept?.config ?? {}, kept?.decided.includes("voice")),
    review: wantsReview(defaults),
  };
};

/** A sound and a voice from Settings as a change to the default look: a null takes the setting out. */
const soundChange = ({ sound, voice }: ChangeDefaults) => {
  if (sound === null) return { voice: null, music: null };
  if (voice === null) return { voice: { enabled: true, id: null, model: null } };
  return soundConfig({ sound, voice });
};

/**
 * The default look (4.7, decision 079): read it for Settings, keep a
 * project's look as it from the Style gate, or forget it; and what an agent
 * makes without asking (decision 112).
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

  app.get("/api/defaults", async (c) => {
    const defaults = await readDefaults(projectsDir);
    if (!defaults.ok) return errorResponse(c, 422, defaults.errors);
    return c.json(await defaultsBody(projectsDir, defaults.value));
  });

  app.put("/api/defaults", async (c) => {
    const body = await jsonBody(c);
    if (!body.ok) return errorResponse(c, 400, body.errors);
    const asked = parseWith(ChangeDefaultsSchema, body.value);
    if (!asked.ok) return errorResponse(c, 400, asked.errors);
    const before = await readDefaults(projectsDir);
    if (!before.ok) return errorResponse(c, 422, before.errors);
    const change = soundChange(asked.value);
    if (change) {
      const changed = await changeDefaultLook(projectsDir, change);
      if (!changed.ok) return errorResponse(c, 422, changed.errors);
    }
    const { make, review } = asked.value;
    const saved = await changeDefaults(projectsDir, {
      ...(make !== undefined ? { make: make ?? undefined } : {}),
      ...(review !== undefined ? { review } : {}),
    });
    if (!saved.ok) return errorResponse(c, 422, saved.errors);
    return c.json(await defaultsBody(projectsDir, saved.value));
  });

  app.delete("/api/default-look", async (c) => {
    await clearDefaultLook(projectsDir);
    const body: DefaultLookBody = { look: null };
    return c.json(body);
  });
};
