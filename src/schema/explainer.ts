import { z } from "zod";
import { RenderedThemeModeSchema } from "./render.ts";

/** The id of the script element that carries the interactive page's data, as JSON. */
export const EXPLAINER_DATA_ID = "explainer-project";

/**
 * What the interactive page is written with (decision 060): the project's
 * files as the render page gets them (each checked by its own schema when
 * the page opens), the theme it opens in, and the font's files as data
 * URLs, so the page needs nothing else.
 */
export const ExplainerDataSchema = z.object({
  graph: z.unknown(),
  storyboard: z.unknown(),
  layout: z.unknown(),
  config: z.unknown(),
  logo: z.unknown().optional(),
  narration: z.unknown().optional(),
  mode: RenderedThemeModeSchema,
  fonts: z.record(
    z.string().min(1),
    z.string().regex(/^data:font\/woff2;base64,[A-Za-z0-9+/]+=*$/, {
      error: "must be a WOFF2 font as a base64 data URL",
    }),
  ),
});

export type ExplainerData = z.output<typeof ExplainerDataSchema>;
