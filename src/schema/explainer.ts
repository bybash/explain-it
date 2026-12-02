import { z } from "zod";
import { RenderedThemeModeSchema } from "./render.ts";

/** The id of the script element that carries the interactive page's data, as JSON. */
export const EXPLAINER_DATA_ID = "explainer-project";

/**
 * The interactive page's voice (decision 061): mono AAC at a rate that keeps
 * speech clear, about 0.36 MB a minute, and the most it may weigh; past it
 * the page is written without a voice.
 */
export const EXPLAINER_LIMITS = {
  voiceKbps: 48,
  voiceBytes: 4 * 1024 * 1024,
} as const;

/**
 * What the interactive page is written with (decision 060): the project's
 * files as the render page gets them (each checked by its own schema when
 * the page opens), the theme it opens in, and the font's files as data
 * URLs, so the page needs nothing else.
 */
/** The bytes a base64 text decodes to: three for every four characters, less its padding. */
const base64Bytes = (text: string): number =>
  (text.length / 4) * 3 - (text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0);

/** How the voice starts, as a data URL. */
export const VOICE_PREFIX = "data:audio/mp4;base64,";

export const ExplainerDataSchema = z.object({
  graph: z.unknown(),
  storyboard: z.unknown(),
  layout: z.unknown(),
  config: z.unknown(),
  logo: z.unknown().optional(),
  narration: z.unknown().optional(),
  mode: RenderedThemeModeSchema,
  /** The narration alone, no music, timed as the video's; none when the video has no voice. */
  voice: z
    .string()
    .regex(/^data:audio\/mp4;base64,[A-Za-z0-9+/]+=*$/, {
      error: "must be AAC in MP4 as a base64 data URL",
    })
    .refine((url) => base64Bytes(url.slice(VOICE_PREFIX.length)) <= EXPLAINER_LIMITS.voiceBytes, {
      error: `must be at most ${EXPLAINER_LIMITS.voiceBytes} bytes of audio`,
    })
    .optional(),
  fonts: z.record(
    z.string().min(1),
    z.string().regex(/^data:font\/woff2;base64,[A-Za-z0-9+/]+=*$/, {
      error: "must be a WOFF2 font as a base64 data URL",
    }),
  ),
});

export type ExplainerData = z.output<typeof ExplainerDataSchema>;
