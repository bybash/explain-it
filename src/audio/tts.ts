import type { Validated } from "../schema/errors.ts";
import type { InstalledVoiceModel, VoiceModel } from "../schema/voice-model.ts";
import type { VoiceId } from "../schema/voices.ts";
import type { Audio } from "./wav.ts";

/** How a line is spoken: by a Kokoro voice, or by an installed voice model when one is named. */
export type SpeakOptions = {
  readonly voice: VoiceId;
  readonly speed: number;
  readonly model?: VoiceModel;
};

/**
 * Text to speech: one of the five ports (AGENTS.md). `voice-provider.ts` is
 * the real one, Kokoro or an installed voice model; tests pass a fake.
 */
export type TtsProvider = {
  /** The Kokoro model and its settings. Part of every Kokoro line's cache key, so a new model regenerates. */
  readonly id: string;
  /** Speaks one line. Throws when the model cannot load or run: a broken environment. */
  readonly generate: (text: string, options: SpeakOptions) => Promise<Audio>;
  /** Lets the models go once the voice is done with, so a render that follows has their memory. */
  readonly close?: () => Promise<void>;
};

/** An installed voice model, loaded: one family's way of speaking a line (decision 062). */
export type LoadedVoiceModel = {
  readonly speak: (
    text: string,
    options: { readonly speed: number; readonly voice?: string; readonly language?: string },
  ) => Promise<Audio>;
  readonly dispose: () => Promise<void>;
};

/**
 * One family of voice models (decision 062): which of a model's files to
 * download, how to check them once downloaded, and how to load it. The
 * families are listed in `voice-families.ts`.
 */
export type VoiceFamily = {
  /** Its name, for people. */
  readonly name: string;
  /** What a model of the family has, for the error when a model is of no family. */
  readonly looksLike: string;
  /**
   * From the paths a model lists: the files to download and its voices,
   * or undefined when it is not of this family. Pure.
   */
  readonly pick: (
    listed: readonly string[],
  ) =>
    | Validated<{ readonly files: readonly string[]; readonly voices: readonly string[] }>
    | undefined;
  /** Checks the files downloaded into `dir`; errors name the file. */
  readonly check: (dir: string) => Promise<Validated<unknown>>;
  /** Loads an installed model from `dir`, never downloading. */
  readonly load: (options: {
    readonly voicesDir: string;
    readonly dir: string;
    readonly installed: InstalledVoiceModel;
  }) => Promise<LoadedVoiceModel>;
};
