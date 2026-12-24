import type { z } from "zod";
import type { TtsProvider } from "../audio/tts.ts";
import { narrationLengths, readCachedVoice } from "../audio/voice.ts";
import { coloursOf } from "../engine/theme/categories.ts";
import { makingWords, openChoices, voiceSettled } from "../guidance/choices.ts";
import { authoringGuide } from "../guidance/guide.ts";
import { graphToMermaid } from "../mermaid/generate.ts";
import type { RunChecks } from "../render/check.ts";
import type { MissingTool } from "../render/environment.ts";
import type { ExplainerPage } from "../render/page.ts";
import type { RenderQueue } from "../render/queue.ts";
import type { OpenedProject } from "../schema/api.ts";
import { type Config, DEFAULT_CONFIG, parseConfig } from "../schema/config.ts";
import { wantsReview } from "../schema/defaults.ts";
import { parseWith, under, type Validated, type ValidationError } from "../schema/errors.ts";
import { type Graph, parseGraph } from "../schema/graph.ts";
import { edited } from "../schema/json-patch.ts";
import {
  ApproveGateArgsSchema,
  CreateProjectArgsSchema,
  GetProjectArgsSchema,
  ImportExcalidrawArgsSchema,
  ImportExplainArgsSchema,
  ListProjectsArgsSchema,
  SetBriefArgsSchema,
  SetCardArgsSchema,
  SetNotesArgsSchema,
  SetStoryboardArgsSchema,
  SetStyleArgsSchema,
  UpdateGraphArgsSchema,
} from "../schema/mcp.ts";
import type { Narration } from "../schema/narration.ts";
import { type Gate, SOURCES_EXAMPLE } from "../schema/project.ts";
import { fail, ok } from "../schema/result.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { gateLine, type Log } from "../server/activity.ts";
import { applyDefaultLook, readDefaultLook, saveDefaultLook } from "../server/default-look.ts";
import { readDefaults } from "../server/defaults.ts";
import type { Events } from "../server/events.ts";
import { approveGate } from "../server/gates.ts";
import { laidOut, saveGraph } from "../server/graphs.ts";
import { importExcalidraw, importExplain } from "../server/import.ts";
import { listProjects, makeProject, projectDir } from "../server/projects.ts";
import { openProject, withProjectLock } from "../server/projects-sync.ts";
import { readHouseRules, readNotes, saveBrief, saveCard, saveNotes } from "../server/stories.ts";
import { saveStoryboard } from "../server/storyboards.ts";
import { saveStyle } from "../server/styles.ts";
import { goOn, nextStep, notApproved } from "./approval.ts";
import { allOf, timingOf } from "./edits.ts";

/** What the tools work with: the projects folder, the clock, the event hub and preview links. */
export type ToolContext = {
  readonly projectsDir: string;
  readonly now: () => Date;
  readonly events: Events;
  /** The web app's page for a project, for the agent to show its user. */
  readonly previewUrl: (slug: string) => string;
  /** The render jobs, shared with the web app. */
  readonly renders: RenderQueue;
  /** What a render needs from this machine and cannot find (see \`missingRenderTools\`). */
  readonly missingRenderTools: () => Promise<readonly MissingTool[]>;
  /** Runs the checks on a project, but those it is told to skip, and writes its `checks.json` (see `render/check.ts`). */
  readonly runChecks: RunChecks;
  /** Speaks the narration; Kokoro in the app, a fake in tests. */
  readonly tts: TtsProvider;
  /**
   * Set for an agent over MCP, whose user reviews the graph and the script
   * only when their defaults say so (decision 112). The in-app assistant's
   * user always approves them, in the panel beside the chat.
   */
  readonly overMcp?: true;
  /** Says what happens in the app's terminal (6.15); quiet when left out, as in tests. */
  readonly log?: Log;
  /**
   * The projects folder as the user's machine names it, when the app runs in
   * a container and sees it elsewhere: the paths in results use it (decision 063).
   */
  readonly hostProjectsDir?: string;
  /** The interactive page as built (decision 060); built with Vite when left out. */
  readonly explainerPage?: () => Promise<ExplainerPage>;
  /** The look picker as built (4.8); built with Vite when left out. */
  readonly lookPickerPage?: () => Promise<ExplainerPage>;
};

type Args = Readonly<Record<string, unknown>>;

/** The project at `slug`, or the error that names it as missing. */
export const openOrFail = async (
  context: ToolContext,
  slug: string,
): Promise<Validated<OpenedProject>> =>
  (await openProject(context.projectsDir, slug)) ??
  fail([{ path: "slug", message: `no project "${slug}"` }]);

export const listProjectsTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(ListProjectsArgsSchema, input);
  if (!args.ok) return args;
  const { projects, broken: unreadable } = await listProjects(context.projectsDir);
  return ok({
    projects: projects.map((p) => ({ ...p, preview: context.previewUrl(p.slug) })),
    broken: unreadable,
  });
};

export const getProjectTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(GetProjectArgsSchema, input);
  if (!args.ok) return args;
  const opened = await openOrFail(context, args.value.slug);
  if (!opened.ok) return opened;
  const { graph, config } = opened.value;
  const houseRules = await readHouseRules(context.projectsDir);
  if (!houseRules.ok) return houseRules;
  const notes = await readNotes(context.projectsDir, opened.value);
  return ok({
    ...opened.value,
    // Only when there are some: most projects of the in-app agent, which writes none, have no notes.
    ...(notes.ok && notes.value ? { notes: notes.value } : {}),
    ...(notes.ok ? {} : { problems: [...opened.value.problems, ...notes.errors] }),
    houseRules: houseRules.value,
    mermaid: graph ? graphToMermaid(graph) : null,
    // What each category looks like here, so "make it green" picks the right one.
    colours: coloursOf(config),
    preview: context.previewUrl(args.value.slug),
  });
};

/** What the user settled for every new explainer: what to make, the look it starts from, and what is still asked. */
export const settledDefaults = async (context: ToolContext) => {
  const defaults = await readDefaults(context.projectsDir);
  if (!defaults.ok) return defaults;
  const kept = await readDefaultLook(context.projectsDir);
  if (!kept.ok) return kept;
  const look = kept.value?.config ?? {};
  const config = parseConfig(look);
  if (!config.ok) return config;
  const { make } = defaults.value;
  const decided = voiceSettled(kept.value?.decided, look);
  const open = openChoices({ make }, { raw: look, decided });
  return ok({
    make,
    review: wantsReview(defaults.value),
    look,
    // Said only once nothing is open: before that it would name a voice nobody chose.
    making: make && open.length === 0 ? makingWords(make, config.value) : undefined,
    open,
  });
};

/** The guide with the user's house rules and defaults, for `get_guide` and the `explain_flow` prompt. */
export const guideTool = async (context: ToolContext): Promise<Validated<string>> => {
  const houseRules = await readHouseRules(context.projectsDir);
  if (!houseRules.ok) return houseRules;
  // Defaults that do not read are asked about again: the guide is given either way, and Settings names them.
  const defaults = await settledDefaults(context);
  return ok(
    authoringGuide({
      houseRules: houseRules.value,
      ...(defaults.ok ? { defaults: defaults.value } : {}),
    }),
  );
};

/**
 * A tool that replaces one of a project's documents (brief.json, card.json,
 * notes.json) with the one sent under `key`: checked, saved under the
 * project's lock, and announced, with a preview link.
 */
const documentTool =
  <S extends z.ZodType<{ readonly slug: string }>, T>(
    schema: S,
    key: string & keyof z.output<S>,
    save: (
      projectsDir: string,
      opened: OpenedProject,
      data: unknown,
      now: Date,
    ) => Promise<Validated<T>>,
  ) =>
  async (context: ToolContext, input: Args) => {
    const args = parseWith(schema, input);
    if (!args.ok) return args;
    const { slug } = args.value;
    return withProjectLock(context.projectsDir, slug, async () => {
      const opened = await openOrFail(context, slug);
      if (!opened.ok) return opened;
      const saved = await save(context.projectsDir, opened.value, args.value[key], context.now());
      if (!saved.ok) return fail(under(key, saved.errors));
      context.events.publish({ type: "project-updated", slug });
      return ok({ [key]: saved.value, preview: context.previewUrl(slug) });
    });
  };

export const setBriefTool = documentTool(SetBriefArgsSchema, "brief", saveBrief);
export const setCardTool = documentTool(SetCardArgsSchema, "card", saveCard);
export const setNotesTool = documentTool(SetNotesArgsSchema, "notes", saveNotes);

/**
 * An agent with one commit for many files may send `sources` as one
 * object: when they are not a list, the error shows the shape they take.
 */
const sourcesShown = (error: ValidationError): ValidationError =>
  error.path === "sources" && error.message.startsWith("expected array")
    ? {
        ...error,
        message: `must be a list of { path, commit }, one per file, such as ${SOURCES_EXAMPLE}`,
      }
    : error;

export const createProjectTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(CreateProjectArgsSchema, input);
  const graph = input.graph === undefined ? undefined : parseGraph(input.graph);
  const graphErrors = graph && !graph.ok ? under("graph", graph.errors) : [];
  if (!args.ok || !graph?.ok) return fail([...allOf(args).map(sourcesShown), ...graphErrors]);
  const layout = await laidOut(graph.value, null);
  if (!layout.ok) return layout;
  const { slug } = await makeProject(
    context.projectsDir,
    {
      name: args.value.name ?? graph.value.title,
      origin: "mcp",
      ...(args.value.sources ? { sources: args.value.sources } : {}),
    },
    context.now(),
    { "graph.json": graph.value, "layout.json": layout.value },
  );
  await applyDefaultLook(context.projectsDir, slug);
  return ok(await projectMade(context, { slug, graph: graph.value }, "made by the agent"));
};

/** A project from an `explain` block: its graph and its script at once, at the graph gate. */
export const importExplainTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(ImportExplainArgsSchema, input);
  if (!args.ok) return args;
  const imported = await importExplain(
    context.projectsDir,
    { text: args.value.text, name: args.value.name, origin: "mcp" },
    context.now(),
  );
  if (!imported.ok) return imported;
  const { notes } = imported.value;
  return ok({
    ...(await projectMade(context, imported.value, "imported by the agent", { hasScript: true })),
    ...(notes.length > 0 ? { notes } : {}),
  });
};

/** A project from an Excalidraw drawing: its graph alone, at the graph gate, with notes on what it skipped. */
export const importExcalidrawTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(ImportExcalidrawArgsSchema, input);
  if (!args.ok) return args;
  let drawing: unknown;
  try {
    drawing = JSON.parse(args.value.drawing);
  } catch {
    return fail([{ path: "drawing", message: "not valid JSON" }]);
  }
  const imported = await importExcalidraw(
    context.projectsDir,
    { drawing, name: args.value.name, origin: "mcp" },
    context.now(),
  );
  if (!imported.ok) return imported;
  return ok({
    ...(await projectMade(context, imported.value, "drawn in Excalidraw")),
    notes: imported.value.notes,
  });
};

/** Whether the user approves the graph and the script before a render: always in the app, over MCP when they asked to. */
const reviews = async (context: ToolContext): Promise<Validated<boolean>> => {
  if (!context.overMcp) return ok(true);
  const defaults = await readDefaults(context.projectsDir);
  return defaults.ok ? ok(wantsReview(defaults.value)) : defaults;
};

/** Whether a project says what any of its nodes is; notes that do not read are to be written again. */
const hasNotes = async (context: ToolContext, slug: string): Promise<boolean> => {
  const opened = await openOrFail(context, slug);
  if (!opened.ok) return false;
  const notes = await readNotes(context.projectsDir, opened.value);
  return notes.ok && Object.keys(notes.value?.nodes ?? {}).length > 0;
};

/** What the agent does next: shows its user what the gate shows, or goes straight on. */
const stepAfter = async (
  context: ToolContext,
  slug: string,
  gate: Gate,
  hasScript: boolean,
): Promise<string | undefined> => {
  const review = await reviews(context);
  // A broken defaults file is named by the render; until then, the careful way.
  const noted = await hasNotes(context, slug);
  return !review.ok || review.value ? nextStep(gate, hasScript && !noted) : goOn(hasScript, noted);
};

/** Tells the app a project was made, and what the agent does next. */
const projectMade = async (
  context: ToolContext,
  { slug, graph }: { readonly slug: string; readonly graph: Graph },
  how: string,
  { hasScript = false }: { readonly hasScript?: boolean } = {},
) => {
  context.log?.(`${slug}: project ${how}`);
  context.events.publish({ type: "project-created", slug });
  return {
    slug,
    mermaid: graphToMermaid(graph),
    nextStep: await stepAfter(context, slug, "graph", hasScript),
    preview: context.previewUrl(slug),
  };
};

export const updateGraphTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(UpdateGraphArgsSchema, input);
  if (!args.ok) return args;
  const { slug } = args.value;
  return withProjectLock(context.projectsDir, slug, async () => {
    const opened = await openOrFail(context, slug);
    if (!opened.ok) return opened;
    const before = opened.value;
    const next = edited("graph", before.graph, args.value.graph, args.value.patch);
    if (!next.ok) return next;
    const graph = parseGraph(next.value);
    if (!graph.ok) return fail(under("graph", graph.errors));
    const saved = await saveGraph(context.projectsDir, slug, before, graph.value, context.now());
    if (!saved.ok) return saved;
    const { staleBeats: staleNow, storyboardProblems, warnings } = saved.value;
    context.events.publish({ type: "project-updated", slug });
    return ok({
      mermaid: graphToMermaid(graph.value),
      staleBeats: staleNow,
      storyboardProblems,
      warnings,
      nextStep: await stepAfter(context, slug, before.project.gate, before.storyboard !== null),
      preview: context.previewUrl(slug),
    });
  });
};

export const setStoryboardTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(SetStoryboardArgsSchema, input);
  if (!args.ok) return args;
  const { slug } = args.value;
  return withProjectLock(context.projectsDir, slug, async () => {
    const opened = await openOrFail(context, slug);
    if (!opened.ok) return opened;
    const before = opened.value;
    if (!before.graph)
      return fail([
        { path: "graph.json", message: "missing; call create_project or update_graph first" },
      ]);
    // A script would move the project past the graph's gate, so the user approves the graph first.
    const review = await reviews(context);
    // A broken defaults file does not stop the writing; the render names it.
    const waiting =
      review.ok && review.value && before.project.gate === "graph"
        ? notApproved("graph")
        : undefined;
    if (waiting) return fail([{ path: "gate", message: waiting }]);
    const next = edited("storyboard", before.storyboard, args.value.storyboard, args.value.patch);
    if (!next.ok) return next;
    const saved = await saveStoryboard(context.projectsDir, before, next.value, context.now());
    if (!saved.ok) return fail(under("storyboard", saved.errors));
    const { storyboard, staleBeats } = saved.value;
    context.events.publish({ type: "project-updated", slug });
    return ok({
      timing: timingOf(
        storyboard,
        before.graph,
        before.config,
        await cachedNarration(context, slug, storyboard, before.config ?? DEFAULT_CONFIG),
      ),
      staleBeats,
      nextStep: await stepAfter(context, slug, before.project.gate, true),
      preview: context.previewUrl(slug),
    });
  });
};

/**
 * The measured length of every line already in the voice cache, generating
 * none: editing the script stays quick, and timing is measured where it can be.
 */
const cachedNarration = async (
  context: ToolContext,
  slug: string,
  storyboard: Storyboard,
  config: Config,
): Promise<Narration> => {
  const lines = await readCachedVoice({
    projectDir: projectDir(context.projectsDir, slug),
    storyboard,
    voice: config.voice,
    tts: context.tts,
  });
  return narrationLengths(lines);
};

export const setStyleTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(SetStyleArgsSchema, input);
  if (!args.ok) return args;
  const { slug, config, logo, lookChosen, saveAsDefault } = args.value;
  const saved = await withProjectLock(context.projectsDir, slug, async () => {
    const opened = await openOrFail(context, slug);
    if (!opened.ok) return opened;
    return saveStyle(
      context.projectsDir,
      slug,
      opened.value,
      {
        ...(config ? { config } : {}),
        ...(logo ? { logo } : {}),
        ...(lookChosen ? { lookChosen } : {}),
      },
      context.now(),
    );
  });
  if (!saved.ok) return saved;
  context.events.publish({ type: "project-updated", slug });
  // After the project's lock, which keeping the look takes itself.
  if (saveAsDefault) {
    const kept = await saveDefaultLook(context.projectsDir, slug);
    if (!kept.ok)
      return fail([
        {
          path: "saveAsDefault",
          message: "the style was saved, but keeping it as the default look failed",
        },
        ...kept.errors,
      ]);
  }
  return ok({ ...saved.value, preview: context.previewUrl(slug) });
};

/**
 * Records that the user approved the gate the project is at, moving it to
 * the next (decision 059); the agent calls it only on the user's word.
 */
export const approveGateTool = async (context: ToolContext, input: Args) => {
  const args = parseWith(ApproveGateArgsSchema, input);
  if (!args.ok) return args;
  const { slug, gate } = args.value;
  const approval = await approveGate(context.projectsDir, slug, gate, context.now());
  if (approval.kind === "missing") return fail([{ path: "slug", message: `no project "${slug}"` }]);
  if (approval.kind !== "approved") return fail(approval.errors);
  context.log?.(gateLine(slug, gate, approval.project.gate));
  context.events.publish({ type: "project-updated", slug });
  const done = { approved: gate, gate: approval.project.gate, preview: context.previewUrl(slug) };
  // The in-app agent never sees this: its results leave `nextStep` out.
  if (gate !== "script" || !context.overMcp) return ok(done);
  return ok({ ...done, nextStep: goOn(true, await hasNotes(context, slug)) });
};
