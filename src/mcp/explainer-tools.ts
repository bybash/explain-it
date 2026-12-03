import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeSoundtrack } from "../audio/soundtrack.ts";
import { narrationLengths, readWholeCachedVoice } from "../audio/voice.ts";
import { dataInPage, explainerData, explainerHtml } from "../render/explainer.ts";
import { loadProject, type ProjectFiles } from "../render/load.ts";
import { buildExplainerPage } from "../render/page.ts";
import { encodedVoice } from "../render/render.ts";
import { renderFilePath, rendersIn } from "../render/renders.ts";
import { withoutMusic } from "../render/run.ts";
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
  const voiced = await cachedVoice(context, dir, project);
  return ok({
    shown: {
      ...shown,
      from: voiced.voice
        ? "the project as it stands, with no rendered page, and the voice from the cache"
        : "the project as it stands, with no rendered page: silent, timed by estimate",
      file: null,
    },
    data: await explainerData(voiced.project, theme, voiced.voice),
  });
};

/**
 * The project timed by its voice, and the voice alone as the interactive page
 * carries it, made from the voice cache when every line is there (the
 * preview makes them): nothing is generated, so showing stays quick. Without
 * ffmpeg, or with a line missing, the page is silent.
 */
const cachedVoice = async (
  context: ToolContext,
  dir: string,
  project: ProjectFiles,
): Promise<{ readonly project: ProjectFiles; readonly voice?: Buffer }> => {
  if (!project.config.voice.enabled) return { project };
  const lines = await readWholeCachedVoice({
    projectDir: dir,
    storyboard: project.storyboard,
    voice: project.config.voice,
    tts: context.tts,
  });
  if (!lines || lines.length === 0) return { project };
  const timed = { ...project, narration: narrationLengths(lines) };
  const key = createHash("sha256")
    .update(JSON.stringify([lines, timed.storyboard, timed.config]))
    .digest("hex");
  const known = VOICES.get(key);
  if (known) return { project: timed, voice: known };
  const work = await mkdtemp(join(tmpdir(), "explain-it-voice-"));
  try {
    const mix = await makeSoundtrack({
      project: { ...timed, config: withoutMusic(timed.config) },
      lines,
      out: join(work, "voice.wav"),
    });
    if (!mix) return { project: timed };
    const voice = await encodedVoice(mix, work);
    VOICES.set(key, voice);
    for (const old of VOICES.keys()) if (VOICES.size > KEPT_VOICES) VOICES.delete(old);
    return { project: timed, voice };
  } catch {
    // No ffmpeg here: the page is timed by the voice, but silent.
    return { project: timed };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
};

/**
 * The last voices made, by what they are made from: a host that drops the
 * result's data has the page ask again straight away (Cursor), and mixing
 * takes seconds.
 */
const VOICES = new Map<string, Buffer>();
const KEPT_VOICES = 4;
