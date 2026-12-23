import { z } from "zod";
import { MakeSchema } from "./render.ts";
import { VOICE_IDS, type VoiceId } from "./voices.ts";

/** What an explainer sounds like, as its user is asked. The interactive page carries the voice, never the music. */
export const SOUNDS = ["voice and music", "voice", "silent"] as const;
export const SoundSchema = z.enum(SOUNDS);
export type Sound = z.output<typeof SoundSchema>;

/** The four voices to choose from in words, each the Kokoro voice that speaks for it. */
export const SPEAKERS = {
  "American woman": "af_heart",
  "American man": "am_michael",
  "British woman": "bf_emma",
  "British man": "bm_george",
} as const satisfies Readonly<Record<string, VoiceId>>;
export type SpeakerName = keyof typeof SPEAKERS;
export const SPEAKER_NAMES = Object.keys(SPEAKERS) as [SpeakerName, ...SpeakerName[]];

/** A voice as a user or an agent names it: in words, or by its Kokoro id. */
export const SpeakerSchema = z.enum([...SPEAKER_NAMES, ...VOICE_IDS]);
export type Speaker = z.output<typeof SpeakerSchema>;

/**
 * What the user wants made without being asked, in `.defaults.json` in the
 * projects folder. The sound and the voice are part of the default look
 * (decision 079), beside the palette and the logo, so they are kept once.
 */
export const DefaultsSchema = z.strictObject({
  version: z.literal(1),
  /** The interactive page, or a video too. */
  make: MakeSchema.optional(),
  /** Whether an agent shows the graph and the script and waits for a yes; it goes straight on without this. */
  review: z.boolean().optional(),
  /** Set once an agent was told to offer keeping the choices, so nobody is asked twice. */
  offered: z.literal(true).optional(),
});
export type Defaults = z.output<typeof DefaultsSchema>;

/** Whether the user wants to see the graph and the script first; not unless they said so. */
export const wantsReview = (defaults: Defaults): boolean => defaults.review === true;
