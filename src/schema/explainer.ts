import { z } from "zod";
import type { THEME_MODES } from "./config.ts";
import { MCP_APPS } from "./mcp-apps.ts";
import { RenderedThemeModeSchema } from "./render.ts";

/**
 * The interactive page as an MCP App (decision 062): the page a host such as
 * Claude Desktop or Cursor draws in the chat, the type that marks it as one,
 * the key of the tool result's `_meta` that carries the project to it, out
 * of the agent's context, and the tool only the page calls, to fetch the
 * project where a host drops `_meta`.
 */
export const EXPLAINER_APP = {
  uri: "ui://explain-it/explainer.html",
  mimeType: MCP_APPS.mimeType,
  metaKey: "explain-it/explainer",
  dataTool: "explainer_data",
} as const;

/**
 * Where a host reads a project's page data as a resource, the last way the
 * page asks for it (decision 062); without a theme, the project's own.
 */
export const EXPLAINER_DATA_TEMPLATES = [
  "explain-it://explainer/{slug}{?theme}",
  "explain-it://explainer/{slug}",
] as const;
export const explainerDataUri = (slug: string, theme?: string): string =>
  `explain-it://explainer/${encodeURIComponent(slug)}${theme ? `?theme=${encodeURIComponent(theme)}` : ""}`;

/** The theme a page opens in when none is asked for: the project's, or light when it has both. */
export const pageTheme = (
  mode: (typeof THEME_MODES)[number],
): z.output<typeof RenderedThemeModeSchema> => (mode === "both" ? "light" : mode);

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
  /** The ceiling for uncompressed browser voices, decoded. */
  voiceWavBytes: 16 * 1024 * 1024,
  /** A host's question button's label: a word or two, as a control's tooltip and the details' button. */
  askLabel: 24,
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
export const VOICE_WAV_PREFIX = "data:audio/wav;base64,";

/** Inspect only the canonical 44-byte header before handing the data to the browser. */
const isPcmWav = (base64: string, bytes: number): boolean => {
  if (bytes <= 44 || bytes % 2 || base64.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64))
    return false;
  const raw = atob(base64.slice(0, 60));
  if (raw.slice(0, 4) !== "RIFF" || raw.slice(8, 16) !== "WAVEfmt " || raw.slice(36, 40) !== "data")
    return false;
  const header = new DataView(Uint8Array.from(raw, (character) => character.charCodeAt(0)).buffer);
  const rate = header.getUint32(24, true);
  return (
    header.getUint32(4, true) === bytes - 8 &&
    header.getUint32(16, true) === 16 &&
    header.getUint16(20, true) === 1 &&
    header.getUint16(22, true) === 1 &&
    rate >= 8000 &&
    rate <= 48000 &&
    header.getUint32(28, true) === rate * 2 &&
    header.getUint16(32, true) === 2 &&
    header.getUint16(34, true) === 16 &&
    header.getUint32(40, true) === bytes - 44
  );
};

const voiceProblem = (url: string): string | undefined => {
  if (url.startsWith(VOICE_PREFIX)) {
    const encoded = url.slice(VOICE_PREFIX.length);
    if (!/^[A-Za-z0-9+/]+=*$/.test(encoded)) return "must be AAC in MP4 as a base64 data URL";
    if (base64Bytes(encoded) > EXPLAINER_LIMITS.voiceBytes)
      return `AAC voice must be at most ${EXPLAINER_LIMITS.voiceBytes} bytes`;
    return;
  }
  if (!url.startsWith(VOICE_WAV_PREFIX)) return "must be embedded AAC in MP4 or mono PCM WAV";
  const encoded = url.slice(VOICE_WAV_PREFIX.length);
  const bytes = base64Bytes(encoded);
  if (bytes > EXPLAINER_LIMITS.voiceWavBytes)
    return `WAV voice is ${bytes} bytes, max ${EXPLAINER_LIMITS.voiceWavBytes}`;
  if (!isPcmWav(encoded, bytes))
    return "must be a mono 16-bit PCM WAV with the correct file length";
};

export const ExplainerDataSchema = z.object({
  graph: z.unknown(),
  storyboard: z.unknown(),
  layout: z.unknown(),
  config: z.unknown(),
  logo: z.unknown().optional(),
  narration: z.unknown().optional(),
  /** Notes on the graph's parts (decision 088), checked against the graph and script when the page opens. */
  notes: z.unknown().optional(),
  mode: RenderedThemeModeSchema,
  /** Where "Make your own from this" opens the project (12.4); the online editor when none is named. */
  app: z
    .url({ protocol: /^https?$/ })
    .refine(
      (url) => !URL.canParse(url) || (new URL(url).search === "" && new URL(url).hash === ""),
      {
        error: "must be an http or https address with no query or #",
      },
    )
    .optional(),
  /**
   * A host's question button (decision 095): shown in the controls and on a
   * part's details only when the host offers it; a press tells the host.
   */
  ask: z
    .strictObject({ label: z.string().trim().min(1).max(EXPLAINER_LIMITS.askLabel) })
    .optional(),
  /** The narration alone, no music, timed as the video's; none when the video has no voice. */
  voice: z
    .string()
    .superRefine((url, context) => {
      const message = voiceProblem(url);
      if (message) context.addIssue({ code: "custom", message });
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
