import { z } from "zod";
import { SlugSchema } from "./common.ts";
import { MUSIC_MOODS } from "./config.ts";
import { LookKeySchema } from "./look.ts";
import { MCP_APPS } from "./mcp-apps.ts";
import { VOICE_IDS } from "./voices.ts";

/**
 * The look picker (4.8, decision 084): an MCP App, as the interactive page
 * is, for choosing a project's look in the chat, with the palettes as
 * swatches, the voices and the music to hear, and a logo to drop.
 */
export const LOOK_PICKER_APP = {
  uri: "ui://explain-it/look-picker.html",
  mimeType: MCP_APPS.mimeType,
  metaKey: "explain-it/look-picker",
  /** The picker's own tool for samples: an ordinary one, as some hosts keep app-only tools from a page. */
  sampleTool: "look_sample",
} as const;

/** How long a music sample in the picker runs: long enough to hear the mood, light enough to send. */
export const PICKER_MUSIC_SECONDS = 6;

export const ShowLookPickerArgsSchema = z.strictObject({ slug: SlugSchema });

/** `look_sample`: a few seconds of a voice reading the script (`voice`), or of a music mood (`mood`). */
export const LookSampleArgsSchema = z.strictObject({
  slug: SlugSchema,
  kind: z.enum(["voice", "music"]),
  voice: z.enum(VOICE_IDS).optional(),
  mood: z.enum(MUSIC_MOODS).optional(),
});

const ColoursSchema = z.strictObject({
  background: z.string(),
  surface: z.string(),
  accent: z.string(),
  text: z.string(),
});

/** What the picker shows: the questions still open, and each palette's colours to draw. */
export const LookPickerDataSchema = z.strictObject({
  slug: SlugSchema,
  title: z.string(),
  questions: z.array(
    z.strictObject({
      key: LookKeySchema,
      question: z.string(),
      choices: z.array(z.string()),
      suggestion: z.string(),
    }),
  ),
  palettes: z.record(z.string(), z.strictObject({ light: ColoursSchema, dark: ColoursSchema })),
});
export type LookPickerData = z.output<typeof LookPickerDataSchema>;
