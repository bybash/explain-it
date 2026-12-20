import { readFile } from "node:fs/promises";
import type { TtsProvider } from "../audio/tts.ts";
import { speakLine } from "../audio/voice.ts";
import { SAMPLE_LINE } from "../schema/api.ts";
import { DEFAULT_CONFIG, type VoiceConfig } from "../schema/config.ts";
import type { ValidationError } from "../schema/errors.ts";
import { projectDir } from "./projects.ts";
import { openProject } from "./projects-sync.ts";

/** A voice sample as WAV, or why there is none: no project, a broken script, or a voice that failed. */
export type VoiceSample =
  | { readonly kind: "ok"; readonly wav: Buffer }
  | { readonly kind: "missing" }
  | { readonly kind: "broken"; readonly errors: readonly ValidationError[] }
  | { readonly kind: "failed"; readonly message: string };

/**
 * A voice reading the script's first line, as the Style gate and the look
 * picker play it. It is cached as the video's lines are, so a line heard here
 * is not spoken again for the render; the first may wait for the voice model.
 */
export const voiceSample = async ({
  projectsDir,
  slug,
  voice,
  speed = DEFAULT_CONFIG.voice.speed,
  tts,
}: {
  readonly projectsDir: string;
  readonly slug: string;
  readonly voice: VoiceConfig["id"];
  readonly speed?: number;
  readonly tts: TtsProvider;
}): Promise<VoiceSample> => {
  const opened = await openProject(projectsDir, slug);
  if (!opened) return { kind: "missing" };
  if (!opened.ok) return { kind: "broken", errors: opened.errors };
  const { storyboard, config, problems } = opened.value;
  // A project that speaks with a voice model is sampled in it, whatever Kokoro voice is picked.
  const model = config?.voice.model;
  // A script that did not read has no line to speak; a sentence of our own would hide that.
  const broken = problems.filter((p) => p.path.startsWith("storyboard.json"));
  if (broken.length > 0) return { kind: "broken", errors: broken };
  const text = storyboard?.scenes.flatMap((s) => s.beats).find((b) => b.say)?.say ?? SAMPLE_LINE;
  try {
    const line = await speakLine({
      projectDir: projectDir(projectsDir, slug),
      text,
      voice: { ...DEFAULT_CONFIG.voice, id: voice, speed, ...(model ? { model } : {}) },
      tts,
    });
    return { kind: "ok", wav: await readFile(line.file) };
  } catch (error) {
    // The model could not load or run: its message says what to do (the network, a cut download).
    return { kind: "failed", message: error instanceof Error ? error.message : String(error) };
  }
};
