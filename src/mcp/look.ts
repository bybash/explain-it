import { type LookQuestion, lookQuestions } from "../guidance/look.ts";
import { readJson } from "../render/load.ts";
import { asObject } from "../schema/merge-patch.ts";
import type { Project } from "../schema/project.ts";
import { projectDir } from "../server/projects.ts";

/** Whether the user settled a project's look: answered its questions, or approved the Style gate in the web app. */
export const lookSettled = ({ lookChosen, gate }: Project): boolean =>
  lookChosen === true || gate === "preview" || gate === "render";

/**
 * The questions about the look still open for a project over MCP (4.7):
 * none once the user answered them (`lookChosen`) or approved the Style gate
 * in the web app; otherwise those config.json, as written, leaves open.
 */
export const openLookQuestions = async (
  projectsDir: string,
  slug: string,
  project: Project,
): Promise<readonly LookQuestion[]> => {
  if (lookSettled(project)) return [];
  const file = await readJson(projectDir(projectsDir, slug), "config.json");
  const raw = (file.ok && asObject(file.data)) || {};
  return lookQuestions(raw, { title: project.name, decided: project.lookDecided ?? [] });
};
