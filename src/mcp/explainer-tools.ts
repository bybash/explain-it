import { readFile } from "node:fs/promises";
import { dataInPage, explainerData, explainerHtml } from "../render/explainer.ts";
import { loadProject } from "../render/load.ts";
import { buildExplainerPage } from "../render/page.ts";
import { renderFilePath, rendersIn } from "../render/renders.ts";
import { parseWith } from "../schema/errors.ts";
import { ExplainerDataSchema } from "../schema/explainer.ts";
import { ShowExplainerArgsSchema } from "../schema/mcp.ts";
import { RENDER_FILES } from "../schema/render.ts";
import { ok } from "../schema/result.ts";
import { projectDir } from "../server/projects.ts";
import { openOrFail, type ToolContext } from "./tools.ts";

type Args = Readonly<Record<string, unknown>>;

/** The interactive page with no project in it: the MCP App a host draws (decision 062). */
export const explainerAppHtml = async (context: ToolContext): Promise<string> =>
  explainerHtml(await (context.explainerPage ?? buildExplainerPage)());

/**
 * The `show_explainer` tool (decision 062): the project's interactive page,
 * for a host that draws MCP Apps to show in the chat. The page is the newest
 * render's in that theme, voice and all, or else the project as it stands,
 * silent. The agent gets what is shown and where the file is; the page's data
 * goes in `data`, which the server sends to the page alone.
 */
export const showExplainerTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(ShowExplainerArgsSchema, input);
  if (!args.ok) return args;
  const { slug } = args.value;
  const opened = await openOrFail(context, slug);
  if (!opened.ok) return opened;
  const dir = projectDir(context.projectsDir, slug);
  const loaded = await loadProject(dir);
  if (!loaded.ok) return loaded;
  const project = loaded.value;
  const configured = project.config.theme.mode;
  const theme = args.value.theme ?? (configured === "both" ? "light" : configured);
  // The slug and the theme let the page fetch its data when the host does not say the tool's arguments.
  const shown = {
    slug,
    theme,
    title: project.graph.title,
    preview: context.previewUrl(slug),
  };

  const [newest] = await rendersIn(dir);
  const file = newest
    ? await renderFilePath(dir, newest.stamp, theme, RENDER_FILES.explainer)
    : undefined;
  if (newest && file) {
    const data = parseWith(ExplainerDataSchema, dataInPage(await readFile(file, "utf8")));
    if (data.ok)
      return ok({
        shown: { ...shown, from: `the render of ${newest.createdAt}`, file },
        data: data.value,
      });
  }
  return ok({
    shown: {
      ...shown,
      from: "the project as it stands, with no rendered page: silent, timed by estimate",
      file: null,
    },
    data: await explainerData(project, theme),
  });
};
