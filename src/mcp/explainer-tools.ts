import { readFile } from "node:fs/promises";
import { type McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { appAddress, dataInPage, explainerData, explainerHtml } from "../render/explainer.ts";
import { loadProject } from "../render/load.ts";
import { buildExplainerPage } from "../render/page.ts";
import { PageVoices } from "../render/page-voice.ts";
import { renderFilePath, rendersIn } from "../render/renders.ts";
import { formatErrors, parseWith } from "../schema/errors.ts";
import {
  EXPLAINER_APP,
  EXPLAINER_DATA_TEMPLATES,
  type ExplainerData,
  ExplainerDataSchema,
  pageTheme,
} from "../schema/explainer.ts";
import { ShowExplainerArgsSchema, TOOL_NAMES } from "../schema/mcp.ts";
import { RENDER_FILES } from "../schema/render.ts";
import { ok } from "../schema/result.ts";
import { projectDir } from "../server/projects.ts";
import { advertised, asContent, onHost, previewOf } from "./content.ts";
import { openOrFail, type ToolContext } from "./tools.ts";

type Args = Readonly<Record<string, unknown>>;

/** The voices made for pages before a render, shared by every request to this server. */
const voices = new PageVoices();

/** The interactive page with no project in it: the MCP App a host draws (decision 062). */
export const explainerAppHtml = async (context: ToolContext): Promise<string> =>
  explainerHtml(await (context.explainerPage ?? buildExplainerPage)());

/**
 * The newest render's interactive page in `theme`, read back, with when it
 * was made and where it is; undefined when no render has one that reads.
 */
const renderedPage = async (dir: string, theme: string) => {
  for (const render of await rendersIn(dir)) {
    const file = await renderFilePath(dir, render.stamp, theme, RENDER_FILES.explainer);
    if (!file) continue;
    let json: unknown;
    try {
      json = dataInPage(await readFile(file, "utf8"));
    } catch {
      // A page that does not read (cut short, edited) is passed over for an older one.
      continue;
    }
    const data = parseWith(ExplainerDataSchema, json);
    if (data.ok) return { data: data.value, file, createdAt: render.createdAt };
  }
  return undefined;
};

/** What the page is made from, in words for the agent and the user. */
const fromWords = (data: ExplainerData, createdAt?: string) => {
  const sound = data.voice ? "with its voice" : "silent";
  if (createdAt) return `the render of ${createdAt}, ${sound}`;
  return data.narration
    ? `the project as it stands, with no rendered page: ${sound}, timed by the voice in the cache`
    : `the project as it stands, with no rendered page: ${sound}, timed by estimate`;
};

/**
 * The `show_explainer` tool (decision 062): the project's interactive page,
 * for a host that draws MCP Apps to show in the chat. The page is the newest
 * render's in that theme, voice and all; before one, the project as it
 * stands, timed by its cached voice and carrying it when every line is in
 * the cache, else silent. The agent gets what is shown and where the file
 * is; the page's data goes in `data`, which the server sends to the page alone.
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
  const theme = args.value.theme ?? pageTheme(loaded.value.config.theme.mode);
  // The slug and the theme let the page fetch its data when the host does not say the tool's arguments.
  const shown = {
    slug,
    theme,
    title: loaded.value.graph.title,
    preview: context.previewUrl(slug),
  };
  const rendered = await renderedPage(dir, theme);
  if (rendered)
    return ok({
      shown: { ...shown, from: fromWords(rendered.data, rendered.createdAt), file: rendered.file },
      data: rendered.data,
    });
  const { project, voice } = await voices.of(dir, loaded.value, context.tts);
  const data = await explainerData(project, theme, voice, appAddress(process.env));
  return ok({ shown: { ...shown, from: fromWords(data), file: null }, data });
};

/**
 * `show_explainer`, which a host draws as the page (decision 062), and the
 * ways the page fetches its project where a host drops the result's `_meta`
 * (Cursor): `explainer_data`, an app-only tool, and a resource by slug and
 * theme. The agent's result is what was shown; the data goes in `_meta`,
 * which hosts keep from the model.
 */
export const registerExplainerApp = (server: McpServer, context: ToolContext): void => {
  server.registerTool(
    TOOL_NAMES.showExplainer,
    {
      description: `Shows a project's interactive page in the chat, where the host can draw it (an MCP App, as Cursor, VS Code and Claude Desktop do): the reader steps through the video with Next, Back and Play, the narration as subtitles. It is the newest render's page (${RENDER_FILES.explainer}) in that theme, with its voice; before a render, the project as it stands, with the voice when the preview has made every line, else silent. Use it to show the user the script when they want to see it first, or the result after ${TOOL_NAMES.render}. Returns the slug, theme, title, what is shown, the file's path (null before a render) and a preview link; hosts that cannot draw the page show only that.`,
      inputSchema: advertised(ShowExplainerArgsSchema),
      _meta: { ui: { resourceUri: EXPLAINER_APP.uri } },
    },
    async (args: Args) => {
      const result = await showExplainerTool(context, args);
      if (!result.ok) return asContent(onHost(context, result), previewOf(context, args));
      return {
        ...asContent(ok(onHost(context, result.value.shown)), undefined),
        _meta: { [EXPLAINER_APP.metaKey]: result.value.data },
      };
    },
  );
  server.registerTool(
    EXPLAINER_APP.dataTool,
    {
      description: `Only for the interactive page that ${TOOL_NAMES.showExplainer} draws: the page's project, which it fetches when the host does not pass it on. Agents never need it; use ${TOOL_NAMES.showExplainer}.`,
      inputSchema: advertised(ShowExplainerArgsSchema),
      _meta: { ui: { resourceUri: EXPLAINER_APP.uri, visibility: ["app"] } },
    },
    async (args: Args) => {
      const result = await showExplainerTool(context, args);
      if (!result.ok) return asContent(onHost(context, result), previewOf(context, args));
      // As text, not structuredContent: some hosts drop that too.
      return { content: [{ type: "text" as const, text: JSON.stringify(result.value.data) }] };
    },
  );
  server.registerResource(
    "explainer",
    EXPLAINER_APP.uri,
    {
      description: `The interactive page, which ${TOOL_NAMES.showExplainer} draws in the chat.`,
      mimeType: EXPLAINER_APP.mimeType,
    },
    async () => ({
      contents: [
        {
          uri: EXPLAINER_APP.uri,
          mimeType: EXPLAINER_APP.mimeType,
          text: await explainerAppHtml(context),
        },
      ],
    }),
  );
  // With a theme, then without: the SDK matches a template only with its query there, and
  // the plain one would read the query as part of the slug.
  for (const [i, template] of EXPLAINER_DATA_TEMPLATES.entries())
    server.registerResource(
      `explainer-data-${i + 1}`,
      new ResourceTemplate(template, { list: undefined }),
      {
        description: `Only for the interactive page that ${TOOL_NAMES.showExplainer} draws: a project's page data, by slug and, optionally, theme.`,
        mimeType: "application/json",
      },
      async (uri, { slug, theme }) => {
        const result = await showExplainerTool(context, { slug, ...(theme ? { theme } : {}) });
        // A resource read has no error result of its own: the host shows this message.
        if (!result.ok) throw new Error(formatErrors(result.errors).join("\n"));
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "application/json",
              text: JSON.stringify(result.value.data),
            },
          ],
        };
      },
    );
};
