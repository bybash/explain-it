import {
  type Choice,
  choicesInWords,
  makingWords,
  openChoices,
  type Said,
  soundConfig,
  soundFrom,
  voiceSettled,
} from "../guidance/choices.ts";
import { loadProject, readJson } from "../render/load.ts";
import { rendersIn } from "../render/renders.ts";
import { wantsReview } from "../schema/defaults.ts";
import { parseWith } from "../schema/errors.ts";
import { RenderArgsSchema, SetDefaultsArgsSchema, TOOL_NAMES } from "../schema/mcp.ts";
import { asObject, merged, mergePatchBetween } from "../schema/merge-patch.ts";
import { type Make, RENDER_FILES, type RenderJob } from "../schema/render.ts";
import { fail, ok } from "../schema/result.ts";
import {
  changeDefaultLook,
  clearDefaultLook,
  readDefaultLook,
  saveDefaultLook,
} from "../server/default-look.ts";
import { changeDefaults, claimOffer, clearDefaults, readDefaults } from "../server/defaults.ts";
import { projectDir } from "../server/projects.ts";
import { notApproved } from "./approval.ts";
import { lookSettled } from "./look.ts";
import { renderStatusTool } from "./render-tools.ts";
import { openOrFail, setStyleTool, settledDefaults, type ToolContext } from "./tools.ts";

type Args = Readonly<Record<string, unknown>>;

/** How the agent puts the open questions to its user, and what it does with the answers; `said` is what it knows already. */
const askStep = (open: readonly Choice[], said: Said): string => {
  const known = Object.entries(said).flatMap(([k, v]) => (v ? [`${k} "${v}"`] : []));
  return `Ask the user these, all at once, and nothing else: with your question tool if you have one, else as this short list. Leave out what they already told you.\n${choicesInWords(open)}\nThen call ${TOOL_NAMES.render} again with ${known.length > 0 ? `${known.join(", ")} and ` : ""}their answers.`;
};

/** How much of what is made came from the user's defaults: the agent says so in passing. */
type FromDefaults = "all" | "rest" | "none";
const FROM_DEFAULTS: Readonly<Record<FromDefaults, string>> = {
  all: ", from their defaults",
  rest: ", the rest from their defaults",
  none: "",
};

/** What was queued, and what the agent says and does until it is done. */
const followStep = (making: string, from: FromDefaults): string =>
  `Tell the user in one line that you are making it (${making}${FROM_DEFAULTS[from]}), then follow the job with ${TOOL_NAMES.renderStatus}.`;

/** What a project was last asked to be made as: its newest job here, a cancelled one too, else its newest render. */
const lastMade = async (context: ToolContext, slug: string): Promise<Make | undefined> => {
  const last =
    context.renders.list().find((job) => job.slug === slug)?.request ??
    (await rendersIn(projectDir(context.projectsDir, slug)))[0];
  return last && (last.make ?? "video");
};

/**
 * `render` over MCP (decision 112): makes the page or the video from what
 * the user said, their defaults filling the rest. What neither answers comes
 * back as at most three questions, and nothing is queued until they are.
 * The graph and the script need no approval, unless the user asked to review them.
 */
export const makeTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(RenderArgsSchema, input);
  if (!args.ok) return args;
  const { slug, theme, resolution, ...said } = args.value;
  const opened = await openOrFail(context, slug);
  const defaults = await readDefaults(context.projectsDir);
  if (!defaults.ok) return defaults;
  const { project } = opened.ok ? opened.value : {};
  const waiting = wantsReview(defaults.value) && project ? notApproved(project.gate) : undefined;
  const dir = projectDir(context.projectsDir, slug);
  const loaded = opened.ok ? await loadProject(dir) : opened;
  if (waiting || !loaded.ok || !project)
    return fail([
      ...(waiting ? [{ path: "gate", message: waiting }] : []),
      ...(loaded.ok ? [] : loaded.errors),
    ]);
  // A project made once is made the same way again ("shorter"), whatever the defaults say.
  const last = await lastMade(context, slug);
  const make = said.make ?? last ?? defaults.value.make;
  const file = await readJson(dir, "config.json");
  const raw = (file.ok && asObject(file.data)) || {};
  const settled = lookSettled(project) || voiceSettled(project.lookDecided, raw);
  // A project made before the user set their defaults takes the sound and the voice from them now.
  // A look that does not read is left out, as it is for a new project: Settings names what is wrong.
  const kept = settled ? ok(null) : await readDefaultLook(context.projectsDir);
  const look = kept.ok ? kept.value : null;
  const sound = soundFrom(look?.config ?? {}, raw);
  const filled = sound ? { ...raw, ...sound } : raw;
  const open = openChoices(
    { ...said, make },
    {
      raw: filled,
      decided:
        settled || (raw.voice === undefined && voiceSettled(look?.decided, look?.config ?? {})),
    },
  );
  const preview = context.previewUrl(slug);
  if (open.length > 0 || !make)
    return ok({ questions: open, nextStep: askStep(open, said), preview });
  const next = merged(filled, soundConfig({ ...said, make }) ?? {});
  const change = asObject(mergePatchBetween(raw, next)) ?? {};
  let config = loaded.value.config;
  // Saved only when it changes something: a save marks the last render as out of date.
  if (Object.keys(change).length > 0) {
    const saved = await setStyleTool(context, { slug, config: change });
    if (!saved.ok) return saved;
    config = saved.value.config;
  }
  const job = context.renders.add({
    slug,
    make,
    ...(theme ? { theme } : {}),
    ...(resolution ? { resolution } : {}),
  });
  const making = makingWords(make, config);
  const soundByDefault =
    !said.sound &&
    !said.voice &&
    (filled !== raw || project.lookDecided?.includes("voice") === true);
  const saidSome = Object.values(said).some((value) => value !== undefined);
  const from =
    last || !(soundByDefault || said.make === undefined) ? "none" : saidSome ? "rest" : "all";
  return ok({
    job,
    making,
    nextStep: followStep(making, from),
    preview,
  });
};

/** Where the app serves the job's interactive pages, for the user to open with a click. */
const pagesOf = (context: ToolContext, job: RenderJob): readonly string[] => {
  const { origin } = new URL(context.previewUrl(job.slug));
  return (job.outputs ?? []).map(
    ({ theme }) =>
      `${origin}/api/projects/${job.slug}/renders/${job.stamp}/${theme}/${RENDER_FILES.explainer}`,
  );
};

const offerStep = (job: RenderJob): string =>
  `Then ask once, in one line, whether to keep these choices for next time, so you make the next one without questions. If they say yes, call ${TOOL_NAMES.setDefaults} with slug "${job.slug}" and make "${job.request.make ?? "video"}".`;

/** How the page gets into a site, said by the agent only when its user wants that: nothing is put online by itself. */
const EMBED_STEP = `If they want it inside a website, docs or a wiki: ${RENDER_FILES.explainer} is one file with everything in it, so they can put it on any static host of theirs and show it in an <iframe>. Never upload it yourself unless they ask, and say first that anyone with the address can see it.`;

/**
 * `render_status` over MCP: the job, and once it is done the links to open.
 * After a user's first explainer it offers to keep their choices, once.
 */
export const makeStatusTool = async (context: ToolContext, input: Args) => {
  const read = await renderStatusTool(context, input);
  if (!read.ok || read.value.state !== "done") return read;
  const job = read.value;
  const offer = await claimOffer(context.projectsDir);
  return ok({
    ...job,
    ...(job.stamp ? { open: pagesOf(context, job) } : {}),
    preview: context.previewUrl(job.slug),
    nextStep: `Give the user the \`open\` link, and the preview link to change it in the app. Post it nowhere unless they asked. ${EMBED_STEP}${offer ? ` ${offerStep(job)}` : ""}`,
  });
};

/** The defaults in words an agent can read back to its user, and the values behind them. */
const defaultsShown = async (context: ToolContext) => {
  const settled = await settledDefaults(context);
  if (!settled.ok) return settled;
  const { make, look, review, making, open } = settled.value;
  return ok({
    make: make ?? null,
    review,
    look,
    ...(making ? { making } : {}),
    stillAsked: open.map((choice) => choice.ask),
  });
};

/**
 * `set_defaults` (decision 112): what new explainers are made with, without
 * asking. A project's look can be kept, and the parts named laid over it.
 */
export const setDefaultsTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(SetDefaultsArgsSchema, input);
  if (!args.ok) return args;
  const { projectsDir } = context;
  const { slug, make, review, forget, ...said } = args.value;
  if (slug !== undefined) {
    const opened = await openOrFail(context, slug);
    if (!opened.ok) return opened;
  }
  // Checked before anything is written, so a call that fails changes nothing.
  const before = forget ? ok(undefined) : await readDefaults(projectsDir);
  if (!before.ok) return before;
  const look = forget || slug !== undefined ? ok(null) : await readDefaultLook(projectsDir);
  if (!look.ok) return look;
  if (slug !== undefined) {
    // It takes the place of the whole look, so there is nothing of the old one to forget.
    const kept = await saveDefaultLook(projectsDir, slug);
    if (!kept.ok) return kept;
  } else if (forget) await clearDefaultLook(projectsDir);
  if (forget) await clearDefaults(projectsDir);
  const change = soundConfig(said);
  if (change) {
    const changed = await changeDefaultLook(projectsDir, change);
    if (!changed.ok) return changed;
  }
  if (make !== undefined || review !== undefined) {
    const changed = await changeDefaults(projectsDir, {
      ...(make !== undefined ? { make } : {}),
      ...(review !== undefined ? { review } : {}),
    });
    if (!changed.ok) return changed;
  }
  return defaultsShown(context);
};
