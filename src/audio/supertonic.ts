import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type InstalledVoiceModel, SupertonicConfigSchema } from "../schema/voice-model.ts";
import type { LoadedVoiceModel } from "./tts.ts";

/** The graphs of a Supertonic model for transformers.js, under `onnx/`. */
export const SUPERTONIC_GRAPHS = ["text_encoder", "latent_denoiser", "voice_decoder"] as const;
/** The files beside them that it reads. */
export const SUPERTONIC_FILES = ["config.json", "tokenizer.json", "tokenizer_config.json"] as const;
/** Flow steps per line: the model card's own choice. */
const STEPS = 5;

/**
 * Which file to take for each graph: the 8-bit denoiser where there is one,
 * full precision otherwise. The vocoder stays full precision: its 8-bit
 * version makes speech unintelligible (the Supertonic-3 ONNX model card).
 */
export const supertonicGraphFile = (
  graph: (typeof SUPERTONIC_GRAPHS)[number],
  files: readonly string[],
): string | undefined => {
  const quantized = `onnx/${graph}_quantized.onnx`;
  if (graph === "latent_denoiser" && files.includes(quantized)) return quantized;
  const full = `onnx/${graph}.onnx`;
  return files.includes(full) ? full : undefined;
};

/** The structure of the speech call transformers.js has for Supertonic, which its types do not list. */
type SupertonicModel = {
  readonly generate_speech: (inputs: Record<string, unknown>) => Promise<{
    readonly waveform: { readonly data: Float32Array };
  }>;
  readonly dispose: () => Promise<unknown>;
};

/**
 * Loads an installed Supertonic model with transformers.js, from the files
 * `explain-it voice add` put in `voicesDir` and nowhere else: it never
 * downloads.
 */
export const loadSupertonic = async (
  voicesDir: string,
  dir: string,
  installed: InstalledVoiceModel,
): Promise<LoadedVoiceModel> => {
  const { AutoTokenizer, SupertonicForConditionalGeneration, Tensor } = await import(
    "@huggingface/transformers"
  );
  const config = SupertonicConfigSchema.parse(
    JSON.parse(await readFile(join(dir, "config.json"), "utf8")),
  );
  const quantized = supertonicGraphFile("latent_denoiser", installed.files)?.endsWith(
    "_quantized.onnx",
  );
  // transformers.js keeps models in `<cache_dir>/<repo>/<revision>/`, the folder the model was installed in.
  const options = {
    revision: installed.revision,
    cache_dir: voicesDir,
    local_files_only: true,
  } as const;
  const tokenizer = await AutoTokenizer.from_pretrained(installed.repo, options);
  const model = (await SupertonicForConditionalGeneration.from_pretrained(installed.repo, {
    ...options,
    device: "cpu",
    dtype: {
      text_encoder: "fp32",
      latent_denoiser: quantized ? "q8" : "fp32",
      voice_decoder: "fp32",
    },
  })) as unknown as SupertonicModel;
  const styles = new Map<string, Float32Array>();
  const style = async (voice: string): Promise<Float32Array> => {
    const known = styles.get(voice);
    if (known) return known;
    const bytes = await readFile(join(dir, "voices", `${voice}.bin`));
    const values = new Float32Array(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );
    if (bytes.byteLength % 4 !== 0 || values.length % config.style_dim !== 0)
      throw new Error(`voices/${voice}.bin is not a style of ${config.style_dim} values a row`);
    styles.set(voice, values);
    return values;
  };
  return {
    speak: async (text, { speed, voice, language }) => {
      if (voice === undefined) throw new Error("a Supertonic model needs a voice");
      const values = await style(voice);
      const inputs = tokenizer(language ? `<${language}>${text}</${language}>` : text, {
        padding: true,
        truncation: true,
      });
      const { waveform } = await model.generate_speech({
        ...inputs,
        style: new Tensor("float32", values, [
          1,
          values.length / config.style_dim,
          config.style_dim,
        ]),
        num_inference_steps: STEPS,
        speed,
      });
      return { samples: Float32Array.from(waveform.data), sampleRate: config.sampling_rate };
    },
    dispose: async () => {
      await model.dispose();
    },
  };
};
