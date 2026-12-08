import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { musicSample } from "../audio/music.ts";
import { encodeWav } from "../audio/wav.ts";
import { PALETTES } from "../engine/theme/palettes.ts";
import { lookQuestions } from "../guidance/look.ts";
import { inlinedPage } from "../render/explainer.ts";
import { buildLookPickerPage } from "../render/page.ts";
import { DEFAULT_CONFIG } from "../schema/config.ts";
import { parseWith, type Validated } from "../schema/errors.ts";
import {
  LOOK_PICKER_APP,
  type LookPickerData,
  LookSampleArgsSchema,
  PICKER_MUSIC_SECONDS,
  ShowLookPickerArgsSchema,
} from "../schema/look-picker.ts";
import { TOOL_NAMES } from "../schema/mcp.ts";
import { fail, ok } from "../schema/result.ts";
import { voiceSample } from "../server/samples.ts";
import { advertised, asContent, previewOf } from "./content.ts";
import { openLookQuestions } from "./look.ts";
import { openOrFail, type ToolContext } from "./tools.ts";

type Args = Readonly<Record<string, unknown>>;

/** The colours a swatch is drawn with, from each palette in both modes. */
const SWATCH = ["background", "surface", "accent", "text"] as const;
const swatches = (): LookPickerData["palettes"] =>
  Object.fromEntries(
    Object.entries(PALETTES).map(([name, preset]) => [
      name,
      {
        light: Object.fromEntries(SWATCH.map((key) => [key, preset.light[key]])),
        dark: Object.fromEntries(SWATCH.map((key) => [key, preset.dark[key]])),
      } as LookPickerData["palettes"][string],
    ]),
  );

/**
 * What the picker shows for a project (4.8): the questions about the look
 * still open, or every one when its look was chosen, so it can change; and
 * each palette's colours, to draw as swatches.
 */
export const showLookPickerTool = async (
  context: ToolContext,
  input: Args,
): Promise<Validated<LookPickerData>> => {
  const args = parseWith(ShowLookPickerArgsSchema, input);
  if (!args.ok) return args;
  const { slug } = args.value;
  const opened = await openOrFail(context, slug);
  if (!opened.ok) return opened;
  const { project } = opened.value;
  const open = await openLookQuestions(context.projectsDir, slug, project);
  const questions = open.length > 0 ? open : lookQuestions({}, { title: project.name });
  return ok({
    slug,
    title: project.name,
    questions: questions.map((q) => ({ ...q, choices: [...q.choices] })),
    palettes: swatches(),
  });
};

/** A few seconds of a voice reading the script, or of a music mood, as WAV. */
export const lookSampleTool = async (
  context: ToolContext,
  input: Args,
): Promise<Validated<Buffer>> => {
  const args = parseWith(LookSampleArgsSchema, input);
  if (!args.ok) return args;
  const { slug, kind, voice, mood } = args.value;
  if (kind === "music")
    return mood === undefined
      ? fail([{ path: "mood", message: "required for a music sample" }])
      : ok(
          Buffer.from(
            encodeWav(
              musicSample({
                mood,
                seed: DEFAULT_CONFIG.music.seed,
                volumeDb: DEFAULT_CONFIG.music.volumeDb,
                seconds: PICKER_MUSIC_SECONDS,
              }),
            ),
          ),
        );
  if (voice === undefined) return fail([{ path: "voice", message: "required for a voice sample" }]);
  const sample = await voiceSample({
    projectsDir: context.projectsDir,
    slug,
    voice,
    tts: context.tts,
  });
  switch (sample.kind) {
    case "ok":
      return ok(sample.wav);
    case "missing":
      return fail([{ path: "slug", message: `no project "${slug}"` }]);
    case "broken":
      return fail(sample.errors);
    case "failed":
      return fail([{ path: "voice", message: sample.message }]);
  }
};

/** The picker with no project in it: the MCP App a host draws, its script and stylesheet inlined. */
const pickerHtml = async (context: ToolContext): Promise<string> =>
  inlinedPage(await (context.lookPickerPage ?? buildLookPickerPage)());

/** Registers the picker: the tool that shows it, the samples it plays, and its page. */
export const registerLookPicker = (server: McpServer, context: ToolContext): void => {
  server.registerTool(
    TOOL_NAMES.showLookPicker,
    {
      description: `Shows a picker for the project's look in the chat, where the host draws MCP Apps (Cursor, VS Code, Claude Desktop): the format, the palettes as swatches, light or dark, the font, a logo to drop, the voices and the music to listen to, and the title and end cards. The user picks and saves there; the picker saves with ${TOOL_NAMES.setStyle} and \`lookChosen\`, and tells you in the chat. Use it after the script is approved, in place of asking about the look in words, where the chat can draw it. Returns the questions it shows; hosts that cannot draw it show only that, so ask in words there.`,
      inputSchema: advertised(ShowLookPickerArgsSchema),
      _meta: { ui: { resourceUri: LOOK_PICKER_APP.uri } },
    },
    async (args: Args) => {
      const result = await showLookPickerTool(context, args);
      if (!result.ok) return asContent(result, previewOf(context, args));
      return {
        ...asContent(result, undefined),
        _meta: { [LOOK_PICKER_APP.metaKey]: result.value },
      };
    },
  );
  server.registerTool(
    LOOK_PICKER_APP.sampleTool,
    {
      description: `Only for the look picker that ${TOOL_NAMES.showLookPicker} draws: a few seconds of a voice reading the script, or of a music mood, as audio. Agents never need it.`,
      inputSchema: advertised(LookSampleArgsSchema),
    },
    async (args: Args) => {
      const result = await lookSampleTool(context, args);
      if (!result.ok) return asContent(result, previewOf(context, args));
      return {
        content: [
          { type: "audio" as const, mimeType: "audio/wav", data: result.value.toString("base64") },
        ],
      };
    },
  );
  server.registerResource(
    "look-picker",
    LOOK_PICKER_APP.uri,
    {
      description: `The look picker, which ${TOOL_NAMES.showLookPicker} draws in the chat.`,
      mimeType: LOOK_PICKER_APP.mimeType,
    },
    async () => ({
      contents: [
        {
          uri: LOOK_PICKER_APP.uri,
          mimeType: LOOK_PICKER_APP.mimeType,
          text: await pickerHtml(context),
        },
      ],
    }),
  );
};
