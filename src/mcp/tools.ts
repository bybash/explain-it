import type { z } from "zod";
import type { TtsProvider } from "../audio/tts.ts";
import { narrationLengths, readCachedVoice } from "../audio/voice.ts";
import { coloursOf } from "../engine/theme/categories.ts";
import { authoringGuide } from "../guidance/guide.ts";
import type { LookQuestion } from "../guidance/look.ts";
import { type FormRequest, lookAnswers, lookForm } from "../guidance/look-form.ts";
import { graphToMermaid } from "../mermaid/generate.ts";
import type { RunChecks } from "../render/check.ts";
import type { MissingTool } from "../render/environment.ts";
import type { ExplainerPage } from "../render/page.ts";
import type { RenderQueue } from "../render/queue.ts";
import type { OpenedProject } from "../schema/api.ts";
import { type Config, DEFAULT_CONFIG } from "../schema/config.ts";
import {
  formatErrors,
  parseWith,
  under,
  type Validated,
  type ValidationError,
} from "../schema/errors.ts";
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
import { SOURCES_EXAMPLE } from "../schema/project.ts";
import { fail, ok } from "../schema/result.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { gateLine, type Log } from "../server/activity.ts";
import { applyDefaultLook, saveDefaultLook } from "../server/default-look.ts";
import type { Events } from "../server/events.ts";
import { approveGate } from "../server/gates.ts";
import { laidOut, saveGraph } from "../server/graphs.ts";
import { importExcalidraw, importExplain } from "../server/import.ts";
import { listProjects, makeProject, projectDir } from "../server/projects.ts";
import { openProject, withProjectLock } from "../server/projects-sync.ts";
import { readHouseRules, saveBrief, saveCard, saveNotes } from "../server/stories.ts";
import { saveStoryboard } from "../server/storyboards.ts";
import { saveStyle } from "../server/styles.ts";
import { lookStep, nextStep, notApproved } from "./approval.ts";
import { allOf, timingOf } from "./edits.ts";
import { openLookQuestions } from "./look.ts";

/** What the user did with a form: filled it in, or declined or closed it. */
export type FormAnswer =
  | { readonly action: "accept"; readonly content: Readonly<Record<string, unknown>> }
  | { readonly action: "decline" | "cancel" };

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
   * Asks the user in a form their client shows (MCP elicitation, 4.7b),
   * during the tool call that asks; missing where the client cannot, and for
   * the in-app agent, whose user picks the look in the Style gate.
   */
  readonly askUser?: (form: FormRequest) => Promise<FormAnswer>;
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
  return ok({
    ...opened.value,
    houseRules: houseRules.value,
    mermaid: graph ? graphToMermaid(graph) : null,
    // What each category looks like here, so "make it green" picks the right one.
    colours: coloursOf(config),
    preview: context.previewUrl(args.value.slug),
  });
};

/** The guide with the user's house rules, for `get_guide` and the `explain_flow` prompt. */
export const guideTool = async (context: ToolContext): Promise<Validated<string>> => {
  const houseRules = await readHouseRules(context.projectsDir);
  return houseRules.ok ? ok(authoringGuide({ houseRules: houseRules.value })) : houseRules;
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
  return ok(projectMade(context, { slug, graph: graph.value }, "made by the agent"));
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
    ...projectMade(context, imported.value, "imported by the agent"),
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
    ...projectMade(context, imported.value, "drawn in Excalidraw"),
    notes: imported.value.notes,
  });
};

/** Tells the app a project was made, and what the agent shows the user next. */
const projectMade = (
  context: ToolContext,
  { slug, graph }: { readonly slug: string; readonly graph: Graph },
  how: string,
) => {
  context.log?.(`${slug}: project ${how}`);
  context.events.publish({ type: "project-created", slug });
  return {
    slug,
    mermaid: graphToMermaid(graph),
    nextStep: nextStep("graph"),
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
      nextStep: nextStep(before.project.gate),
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
    const waiting = before.project.gate === "graph" ? notApproved("graph") : undefined;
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
      nextStep: nextStep(before.project.gate),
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
 * Asks the look in a form, where the client shows one (4.7b, decision 080),
 * and saves the answers as `set_style` with `lookChosen` would. Otherwise,
 * or when the user declines or the answers cannot be saved, the agent asks
 * in words (`nextStep`), told why.
 */
const askLookInForm = async (
  context: ToolContext,
  slug: string,
  questions: readonly LookQuestion[],
  title: string,
): Promise<{ readonly chosen: true } | { readonly chosen: false; readonly nextStep: string }> => {
  const inWords = (why?: readonly string[]) => ({
    chosen: false as const,
    nextStep: why
      ? `${lookStep(questions)}\nThe answers from the form could not be saved: ${why.join("; ")}.`
      : lookStep(questions),
  });
  if (!context.askUser) return inWords();
  // A client that answers out of turn, or not at all, leaves the agent to ask.
  const answer = await context.askUser(lookForm(questions, { title })).catch((error: unknown) => ({
    action: "failed" as const,
    why: error instanceof Error ? error.message : String(error),
  }));
  if (answer.action === "failed") return inWords([`the form failed: ${answer.why}`]);
  if (answer.action !== "accept") return inWords();
  const style = lookAnswers(questions, answer.content);
  if (!style.ok) return inWords(formatErrors(style.errors));
  const saved = await setStyleTool(context, { slug, ...style.value, lookChosen: true });
  return saved.ok ? { chosen: true } : inWords(formatErrors(saved.errors));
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
  // Once the script is approved, the look comes next (4.7); the in-app agent never sees this.
  const look =
    gate === "script" ? await openLookQuestions(context.projectsDir, slug, approval.project) : [];
  if (look.length === 0) return ok(done);
  const asked = await askLookInForm(context, slug, look, approval.project.name);
  return ok(asked.chosen ? { ...done, look: "chosen" } : { ...done, nextStep: asked.nextStep });
};
