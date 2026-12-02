import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { InferenceSession, Tensor } from "onnxruntime-node";
import { type EmaMeta, EmaMetaSchema } from "../schema/voice-model.ts";
import {
  frameWindows,
  lettersToWords,
  planFrames,
  seededNoise,
  toAlphabet,
  toPieces,
} from "./ema-timeline.ts";
import type { LoadedVoiceModel } from "./tts.ts";
import type { Audio } from "./wav.ts";

/** The files of an EMA Lightning ONNX export (decision 062); the normalizer is optional. */
export const EMA_FILES = ["meta.json", "text.onnx", "sound.onnx", "decoder.onnx"] as const;
export const EMA_NORMALIZER = "normalizer.wasm";

/** Frames decoded at a time, and decoded on each side of a window so its edges sound right. */
const WINDOW = 100;
const CONTEXT = 8;
/** One fixed seed: the same line always gives the same speech, as a cached line expects. */
const SEED = 0;
/** The longest text the normalizer is given at once, in bytes. */
const BLOCK_BYTES = 8 * 1024;

type Normalize = (text: string) => string;

/**
 * normalizer-tr as WebAssembly, when the export carries it: reads numbers,
 * dates and units aloud ("14:30" → "on dört otuz"). It is given no imports,
 * so it can touch nothing outside its own memory; one that asks for any is
 * refused.
 */
const loadNormalizer = async (bytes: Uint8Array<ArrayBuffer>): Promise<Normalize> => {
  const module = await WebAssembly.compile(bytes);
  const imports = WebAssembly.Module.imports(module);
  if (imports.length > 0)
    throw new Error(`${EMA_NORMALIZER} asks for imports (${imports[0]?.name}); it must need none`);
  const instance = await WebAssembly.instantiate(module, {});
  const { memory, alloc, dealloc, normalize, result_ptr, result_len } = instance.exports as Record<
    string,
    unknown
  >;
  if (
    !(memory instanceof WebAssembly.Memory) ||
    [alloc, dealloc, normalize, result_ptr, result_len].some((f) => typeof f !== "function")
  )
    throw new Error(`${EMA_NORMALIZER} does not export alloc, dealloc, normalize and its result`);
  const call = (f: unknown, ...args: number[]) => (f as (...a: number[]) => number)(...args);
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  return (text) => {
    const input = encoder.encode(text);
    const at = call(alloc, input.length);
    new Uint8Array(memory.buffer, at, input.length).set(input);
    call(normalize, at, input.length);
    call(dealloc, at, input.length);
    return decoder.decode(
      new Uint8Array(memory.buffer, call(result_ptr), call(result_len)).slice(),
    );
  };
};

/** Splits text at whitespace into blocks the normalizer takes in one call. */
const blocks = (text: string): string[] => {
  const out: string[] = [];
  let block: string[] = [];
  let size = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const bytes = Buffer.byteLength(word) + 1;
    if (block.length > 0 && size + bytes > BLOCK_BYTES) {
      out.push(block.join(" "));
      block = [];
      size = 0;
    }
    block.push(word);
    size += bytes;
  }
  if (block.length > 0) out.push(block.join(" "));
  return out;
};

/** Loads an installed EMA Lightning export from its folder, on the CPU. */
export const loadEma = async (dir: string): Promise<LoadedVoiceModel> => {
  const ort = await import("onnxruntime-node");
  const meta: EmaMeta = EmaMetaSchema.parse(
    JSON.parse(await readFile(join(dir, "meta.json"), "utf8")),
  );
  const normalizerBytes = await readFile(join(dir, EMA_NORMALIZER)).catch(() => undefined);
  const normalize: Normalize = normalizerBytes
    ? await loadNormalizer(new Uint8Array(normalizerBytes))
    : (text) => text;
  const options: InferenceSession.SessionOptions = { executionProviders: ["cpu"] };
  const [text, sound, decoder] = await Promise.all(
    ["text.onnx", "sound.onnx", "decoder.onnx"].map((f) =>
      ort.InferenceSession.create(join(dir, f), options),
    ),
  );
  if (!text || !sound || !decoder) throw new Error("an EMA graph did not load");
  const index = new Map(meta.vocab.map((ch, i) => [ch, i]));
  const alphabet = new Set(meta.vocab.filter((v) => [...v].length === 1));
  const steps = meta.times.length;
  const dim = meta.latent_dim;
  const longs = (values: ArrayLike<number>) =>
    new ort.Tensor("int64", BigInt64Array.from(Array.from(values), BigInt), [1, values.length]);
  const floats = (values: Float32Array, dims: readonly number[]) =>
    new ort.Tensor("float32", values, dims);
  const data = (tensor: Tensor | undefined, name: string): Float32Array => {
    if (!tensor || !(tensor.data instanceof Float32Array)) throw new Error(`EMA gave no ${name}`);
    return tensor.data;
  };

  const speakPiece = async (piece: string, k: number, speed: number): Promise<Float32Array> => {
    const ids = [...piece].map((ch) => index.get(ch) ?? 1);
    const { word, wordStart } = lettersToWords(piece);
    const encoded = await text.run({ ids: longs(ids) });
    const plan = planFrames(word, wordStart, data(encoded.dur, "durations"), speed);
    const { frames } = plan;
    const made = await sound.run({
      h: encoded.h as Tensor,
      cg: floats(plan.letterPosition, [1, word.length]),
      fg: floats(plan.framePosition, [1, frames]),
      cw: longs(word),
      fw: longs(plan.frameWord),
      noise: floats(seededNoise(SEED * 1000003 + k, steps * frames * dim), [1, steps, frames, dim]),
    });
    const latents = data(made.latents, "latents");
    const parts: Float32Array[] = [];
    for (const [start, end] of frameWindows(frames, WINDOW)) {
      const from = Math.max(0, start - CONTEXT);
      const to = Math.min(frames, end + CONTEXT);
      const n = to - from;
      const z = new Float32Array(dim * n);
      for (let f = 0; f < n; f++)
        for (let d = 0; d < dim; d++) z[d * n + f] = latents[(from + f) * dim + d] ?? 0;
      const { audio } = await decoder.run({ z: floats(z, [1, dim, n]) });
      parts.push(data(audio, "audio").slice((start - from) * meta.hop, (end - from) * meta.hop));
    }
    return concat(parts);
  };

  return {
    speak: async (line, { speed }): Promise<Audio> => {
      const spoken = toAlphabet(blocks(line).map(normalize).join(" "), alphabet);
      const parts: Float32Array[] = [];
      for (const [k, { text: piece, pause }] of toPieces(spoken, speed).entries()) {
        parts.push(await speakPiece(piece, k, speed));
        if (pause > 0) parts.push(new Float32Array(Math.round(pause * meta.sample_rate)));
      }
      return { samples: concat(parts), sampleRate: meta.sample_rate };
    },
    dispose: async () => {
      await Promise.all([text, sound, decoder].map((s) => s.release()));
    },
  };
};

const concat = (parts: readonly Float32Array[]): Float32Array => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};
