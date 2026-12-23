import { changeSummary } from "../guidance/change-summary.ts";
import { renderFilePath, rendersIn } from "../render/renders.ts";
import { parseWith } from "../schema/errors.ts";
import { ExplainChangeArgsSchema, TOOL_NAMES } from "../schema/mcp.ts";
import { RENDER_FILES, type RenderFile } from "../schema/render.ts";
import { fail, ok } from "../schema/result.ts";
import { projectDir } from "../server/projects.ts";
import { sharedMermaid } from "../share/mermaid.ts";
import { openOrFail, type ToolContext } from "./tools.ts";

type Args = Readonly<Record<string, unknown>>;

/**
 * The `explain_change` tool (decision 051): a project's summary to post where
 * a change is discussed, made from its script and linking `video_url` when
 * given (and showing `gif_url`), and the newest render's video, poster, GIF,
 * card, storyboard strip (decision 075), diagram and interactive page on this machine (light first), or null before one is made,
 * with the graph as a Mermaid block to paste (decision 057). A local path is never linked: no one
 * the summary is posted to could open it. `outdated` says the project changed
 * after that render, so the video may not show what the summary says.
 */
export const explainChangeTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(ExplainChangeArgsSchema, input);
  if (!args.ok) return args;
  const { slug } = args.value;
  const opened = await openOrFail(context, slug);
  if (!opened.ok) return opened;
  const { project, storyboard, brief, graph } = opened.value;
  if (!storyboard)
    return fail([
      {
        path: "storyboard",
        message: `there is no script yet: write it with ${TOOL_NAMES.setStoryboard} first`,
      },
    ]);
  const dir = projectDir(context.projectsDir, slug);
  const renders = await rendersIn(dir);
  // A page made since the video leaves the video the one to post.
  const newest = renders.find((r) => r.files.some((f) => f.file === "video")) ?? renders[0];
  const fileOf = async (file: RenderFile, render = newest) => {
    if (!render) return null;
    const themes = [
      ...render.themes.filter((t) => t === "light"),
      ...render.themes.filter((t) => t !== "light"),
    ];
    for (const theme of themes) {
      const path = await renderFilePath(dir, render.stamp, theme, RENDER_FILES[file]);
      if (path) return path;
    }
    return null;
  };
  return ok({
    summary: changeSummary({
      name: project.name,
      storyboard,
      brief,
      sources: project.sources,
      videoUrl: args.value.video_url,
      gifUrl: args.value.gif_url,
    }),
    video: await fileOf("video"),
    poster: await fileOf("poster"),
    gif: await fileOf("gif"),
    card: await fileOf("card"),
    strip: await fileOf("strip"),
    diagram: await fileOf("diagramPng"),
    page: await fileOf("explainer", renders[0]),
    mermaid: graph ? sharedMermaid(graph) : null,
    outdated: newest !== undefined && newest.createdAt < project.updatedAt,
    preview: context.previewUrl(slug),
  });
};
