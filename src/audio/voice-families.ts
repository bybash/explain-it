import type { VoiceModelFamily } from "../schema/voice-model.ts";
import { supertonic } from "./supertonic.ts";
import type { VoiceFamily } from "./tts.ts";

/**
 * The model families explAIn-it speaks with (decision 073). A new family is
 * its own file, a line here and its name in `VOICE_MODEL_FAMILIES`.
 */
export const VOICE_FAMILIES: Readonly<Record<VoiceModelFamily, VoiceFamily>> = { supertonic };
