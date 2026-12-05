import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { inFile, readJson } from "../render/load.ts";
import { orThrow, parseWith, type Validated } from "../schema/errors.ts";
import { fail, ok } from "../schema/result.ts";
import { SupertonicConfigSchema, VOICE_FILE_PATTERN } from "../schema/voice-model.ts";
import type { VoiceFamily } from "./tts.ts";

/** The graphs of a Supertonic model for transformers.js, under `onnx/`. */
const GRAPHS = ["text_encoder", "latent_denoiser", "voice_decoder"] as const;
/** The files beside them that it reads. */
const FILES = ["config.json", "tokenizer.json", "tokenizer_config.json"] as const;
/** Flow steps per line: the model card's own choice. */
const STEPS = 5;

/**
 * Which file to take for each graph: the 8-bit denoiser where there is one,
 * full precision otherwise. The vocoder stays full precision: its 8-bit
 * version makes speech unintelligible (the Supertonic-3 ONNX model card).
 */
const graphFile = (
  graph: (typeof GRAPHS)[number],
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

const readConfig = async (dir: string) => {
  const file = await readJson(dir, "config.json");
  if (!file.ok) return fail([file.error]);
  const parsed = parseWith(SupertonicConfigSchema, file.data);
  return parsed.ok ? parsed : fail(inFile("config.json", parsed.errors));
};

/** Supertonic models for transformers.js, such as Supertonic 3 (31 languages, ten voices). */
export const supertonic: VoiceFamily = {
  name: "Supertonic",
  looksLike: "a Supertonic model for transformers.js (config.json, onnx/ and voices/*.bin)",

  pick: (listed) => {
    const graphs = GRAPHS.map((g) => graphFile(g, listed));
    const voiceFiles = listed.filter((f) => f.startsWith("voices/") && f.endsWith(".bin"));
    if (
      !graphs.every((g) => g !== undefined) ||
      !FILES.every((f) => listed.includes(f)) ||
      voiceFiles.length === 0
    )
      return undefined;
    const voices = voiceFiles.map((f) => VOICE_FILE_PATTERN.exec(f)?.[1]);
    if (!voices.every((v) => v !== undefined))
      return fail([
        {
          path: "model",
          message: `its voice files are not named like F1.bin: ${voiceFiles.join(", ")}`,
        },
      ]);
    // A graph larger than 2 GB keeps its weights beside it, in `<graph>_data` files.
    const external = listed.filter((f) => graphs.some((g) => f.startsWith(`${g}_data`)));
    return ok({ files: [...FILES, ...graphs, ...external, ...voiceFiles], voices });
  },

  check: async (dir): Promise<Validated<unknown>> => readConfig(dir),

  load: async ({ voicesDir, dir, installed }) => {
    const { AutoTokenizer, SupertonicForConditionalGeneration, Tensor } = await import(
      "@huggingface/transformers"
    );
    const config = orThrow(await readConfig(dir), `the voice model ${installed.repo}`);
    const quantized = graphFile("latent_denoiser", installed.files)?.endsWith("_quantized.onnx");
    // transformers.js keeps models in `<cache_dir>/<repo>/<revision>/`, the folder the model was
    // installed in; `local_files_only` makes it refuse to download anything.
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
      if (bytes.byteLength % (4 * config.style_dim) !== 0)
        throw new Error(`voices/${voice}.bin is not a style of ${config.style_dim} values a row`);
      const values = new Float32Array(
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      );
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
  },
};
