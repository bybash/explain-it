import { z } from "zod";
import { isThisMachine } from "./address.ts";
import { ApproveSchema } from "./api.ts";
import { SlugSchema } from "./common.ts";
import { LOGO_ALIGNS, LOGO_CORNERS, LOGO_SHOWS } from "./config.ts";
import { SOUNDS, SoundSchema, SPEAKER_NAMES, SpeakerSchema } from "./defaults.ts";
import { ProjectSchema, SOURCES_EXAMPLE } from "./project.ts";
import { JobIdSchema, MakeSchema, RenderedThemeModeSchema, RenderRequestSchema } from "./render.ts";

/**
 * The MCP tools' arguments. The documents they carry (graph, storyboard,
 * config) are checked by their own schemas inside the tools, so an error
 * names the place in the document: `graph.nodes[2].kind: …`.
 */

/** The name the MCP server gives itself, and coding agents list it under. */
export const MCP_SERVER_NAME = "explain-it";

/** Where the app serves MCP; IDE configs point at it. */
export const MCP_PATH = "/mcp";

/** The MCP prompts, by name. */
export const PROMPT_NAMES = {
  explainFlow: "explain_flow",
  explainChange: "explain_change",
} as const;

/** The MCP tools, by name: the server registers them and the guide refers to them. */
export const TOOL_NAMES = {
  getGuide: "get_guide",
  listProjects: "list_projects",
  getProject: "get_project",
  createProject: "create_project",
  importExplain: "import_explain",
  importExcalidraw: "import_excalidraw",
  updateGraph: "update_graph",
  setBrief: "set_brief",
  setCard: "set_card",
  setNotes: "set_notes",
  setStoryboard: "set_storyboard",
  setStyle: "set_style",
  check: "check",
  render: "render",
  setDefaults: "set_defaults",
  renderStatus: "render_status",
  cancelRender: "cancel_render",
  explainChange: "explain_change",
  approveGate: "approve_gate",
  showExplainer: "show_explainer",
  showLookPicker: "show_look_picker",
} as const;

/** A document argument: anything here, checked by its schema in the tool; but it must be there. */
const document = (what: string) =>
  z
    .unknown()
    .refine((value) => value !== undefined, { error: "required" })
    .describe(what);

/** An RFC 6902 JSON Patch: a list of steps applied in order to the current document. */
export const JsonPatchSchema = z
  .array(
    z.object({
      op: z.enum(["add", "remove", "replace", "move", "copy", "test"]),
      path: z.string().describe('A JSON Pointer, such as "/nodes/2/label".'),
      value: z.unknown().optional(),
      from: z.string().optional(),
    }),
  )
  .describe("An RFC 6902 JSON Patch applied to the current file.");

export const ListProjectsArgsSchema = z.strictObject({});
export const GetGuideArgsSchema = z.strictObject({});

export const GetProjectArgsSchema = z.strictObject({ slug: SlugSchema });

/** `approve_gate`: the gate the user approved, which must be the one the project is at. */
export const ApproveGateArgsSchema = ApproveSchema.extend({ slug: SlugSchema });

/** An http or https address readers of a posted summary can open: not one of this machine. */
const publicUrl = (what: string) =>
  z
    .url({ protocol: /^https?$/ })
    .refine((url) => !isThisMachine(new URL(url).hostname), {
      error: "is on this machine, where no reader of the summary can open it",
    })
    .optional()
    .describe(what);

export const ExplainChangeArgsSchema = z.strictObject({
  slug: SlugSchema,
  video_url: publicUrl(
    "Where the video was put for others to watch, such as an attachment on the pull request; the summary links it.",
  ),
  gif_url: publicUrl(
    "Where the GIF was put, such as an attachment on the pull request; the summary shows it, playing inline, under its title.",
  ),
});

export const CreateProjectArgsSchema = z.strictObject({
  name: ProjectSchema.shape.name
    .optional()
    .describe("The project's name; the graph's title by default."),
  graph: document("The whole graph.json."),
  sources: ProjectSchema.shape.sources.describe(
    `Files in your repository that the video explains: a list with one { path, commit } per file, such as ${SOURCES_EXAMPLE}.`,
  ),
});

export const ImportExplainArgsSchema = z.strictObject({
  text: z
    .string()
    .min(1)
    .describe(
      "The whole `explain` block: the graph and the story, with or without its code fence.",
    ),
  name: ProjectSchema.shape.name
    .optional()
    .describe("The project's name; the block's title by default."),
});

export const ImportExcalidrawArgsSchema = z.strictObject({
  drawing: z
    .string()
    .min(1)
    .describe("The .excalidraw file's text, or what Excalidraw copies to the clipboard: JSON."),
  name: ProjectSchema.shape.name
    .optional()
    .describe("The project's name, also the graph's title; \"Drawn in Excalidraw\" by default."),
});

/** Exactly one of the whole file or a patch; the tool says which is missing or doubled. */
export const UpdateGraphArgsSchema = z.strictObject({
  slug: SlugSchema,
  graph: z.unknown().optional().describe("The whole new graph.json."),
  patch: JsonPatchSchema.optional(),
});

export const SetBriefArgsSchema = z.strictObject({
  slug: SlugSchema,
  brief: document("The whole brief.json: it replaces the one before."),
});

export const SetCardArgsSchema = z.strictObject({
  slug: SlugSchema,
  card: document("The whole card.json: it replaces the one before."),
});

export const SetNotesArgsSchema = z.strictObject({
  slug: SlugSchema,
  notes: document("The whole notes.json: it replaces the one before."),
});

export const SetStoryboardArgsSchema = z.strictObject({
  slug: SlugSchema,
  storyboard: z.unknown().optional().describe("The whole new storyboard.json."),
  patch: JsonPatchSchema.optional(),
});

const LogoSourceSchema = z.union([
  z.strictObject({
    path: z.string().min(1).describe("An absolute path to a .png, .jpg, .jpeg or .svg file."),
  }),
  z.strictObject({ dataUrl: z.string().describe("The image as a base64 data URL.") }),
]);

export const SetStyleArgsSchema = z.strictObject({
  slug: SlugSchema,
  config: z
    .record(z.string(), z.unknown())
    .optional()
    .describe("Settings merged into config.json: objects merge, everything else replaces."),
  logo: z
    .strictObject({
      light: LogoSourceSchema.optional(),
      dark: LogoSourceSchema.optional(),
      corner: z.enum(LOGO_CORNERS).optional(),
      show: z.enum(LOGO_SHOWS).optional(),
      align: z.enum(LOGO_ALIGNS).optional(),
    })
    .optional()
    .describe("A logo to copy into the project's assets/, for light and dark."),
  lookChosen: z
    .literal(true)
    .optional()
    .describe(
      "The user has settled the whole look, so no part of it is asked again; the look picker sends it.",
    ),
  saveAsDefault: z
    .literal(true)
    .optional()
    .describe(
      "Keep this project's look (all but its title card, its scenes' cameras and its page's address) as the default every new project starts from; only when the user says so.",
    ),
});

export const CheckArgsSchema = z.strictObject({ slug: SlugSchema });

/** `show_explainer`: the project whose interactive page to show, and in which theme. */
export const ShowExplainerArgsSchema = z.strictObject({
  slug: SlugSchema,
  theme: RenderedThemeModeSchema.optional().describe(
    "light or dark; the project's theme when left out (light when it has both).",
  ),
});

/** Values as a description lists them: "a", "b". */
const quoted = (values: readonly string[]) => values.map((v) => `"${v}"`).join(", ");

/** \`render\`: what to make, and what the user said of its sound; what they left open comes back as questions. */
export const RenderArgsSchema = RenderRequestSchema.extend({
  make: MakeSchema.optional().describe(
    '"page": the interactive page alone, the quickest; "video": a video with every other file, the page and a GIF among them. Pass what the user asked for.',
  ),
  sound: SoundSchema.optional().describe(
    `What the user said of the sound: ${quoted(SOUNDS)}. The page never has music.`,
  ),
  voice: SpeakerSchema.optional().describe(
    `The voice the user asked for: ${quoted(SPEAKER_NAMES)}, or a Kokoro voice id.`,
  ),
});

/** \`set_defaults\`: what to make without asking, each part optional; none of them only reads. */
export const SetDefaultsArgsSchema = z.strictObject({
  slug: SlugSchema.optional().describe(
    "Keep this project's look, sound and voice (its palette, font, logo and so on) for new projects.",
  ),
  make: MakeSchema.optional().describe('"page" or "video", as in `render`.'),
  sound: SoundSchema.optional().describe(quoted(SOUNDS)),
  voice: SpeakerSchema.optional().describe(`${quoted(SPEAKER_NAMES)}, or a Kokoro voice id.`),
  review: z
    .boolean()
    .optional()
    .describe(
      "true: show the user the graph and the script and wait for a yes before a render; false: go straight on, as without it.",
    ),
  forget: z
    .literal(true)
    .optional()
    .describe("Forget every default, the look among them, before setting the others given."),
});

/** \`render_status\` and \`cancel_render\`: the job id \`render\` returned. */
export const RenderJobArgsSchema = z.strictObject({ job: JobIdSchema });
