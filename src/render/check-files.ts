import { createHash } from "node:crypto";
import type { ProjectFiles } from "./load.ts";

/** The checks' report, in the project's folder beside the contact sheet. */
export const CHECK_REPORT = "checks.json";

/** Bumped when the checks change what they find, so reports made before read as out of date. */
const CHECKS_VERSION = 2;

/**
 * A key of what the checks look at: the graph, the script, the layout, the
 * style, how the brief has the narration told, and each part's status, which
 * widens its name or its label (decisions 131 and 132). The voice's measured lengths follow from the script and the
 * voice settings, so they are left out, and a reader without the voice can
 * still tell whether a report is about the files as they are.
 */
export const checkedFilesKey = (
  project: Pick<
    ProjectFiles,
    "graph" | "storyboard" | "layout" | "config" | "narrationStyle" | "notes"
  >,
): string =>
  createHash("sha256")
    .update(
      JSON.stringify([
        CHECKS_VERSION,
        project.graph,
        project.storyboard,
        project.layout,
        project.config,
        project.narrationStyle,
        // Only when there is one, so a report on a project without any still holds.
        ...(project.notes?.status ? [project.notes.status] : []),
      ]),
    )
    .digest("hex")
    .slice(0, 32);
