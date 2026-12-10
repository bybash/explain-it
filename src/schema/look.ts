import { z } from "zod";

/** The parts of a video's look the user is asked about before its render over MCP (4.7). */
export const LOOK_KEYS = [
  "format",
  "follow",
  "palette",
  "mode",
  "font",
  "logo",
  "voice",
  "music",
  "titleCard",
  "endCard",
] as const;
export const LookKeySchema = z.enum(LOOK_KEYS);
export type LookKey = (typeof LOOK_KEYS)[number];

/**
 * The default look (decision 079), in `.default-look/look.json` beside the
 * projects: the settings a new project's config.json starts from (checked
 * as a config), and the parts the user decided, kept or not ("no logo" has
 * no setting), so a new project is not asked them again.
 */
export const DefaultLookSchema = z.strictObject({
  version: z.literal(1),
  config: z.record(z.string(), z.unknown()),
  decided: z.array(LookKeySchema),
});
export type DefaultLook = z.output<typeof DefaultLookSchema>;
