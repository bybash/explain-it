import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { InstalledVoiceModel } from "../schema/voice-model.ts";
import {
  chooseVoice,
  installVoiceModel,
  listVoiceModels,
  modelFiles,
  parseModelSpec,
  readVoiceModel,
  voiceModelDir,
} from "./voice-models.ts";

const SHA = "13c431db0356b2f7fafb1247cd823ec0d777c820";
const META = {
  vocab: ["<pad>", "<unk>", " ", "a"],
  times: [0, 0.5],
  latent_dim: 64,
  hop: 1920,
  sample_rate: 48000,
};
const EMA_LISTING = [
  "README.md",
  "meta.json",
  "text.onnx",
  "sound.onnx",
  "decoder.onnx",
  "normalizer.wasm",
  "export/export_onnx.py",
  "web/tts.js",
];

/** A Hub that knows one model, answers each file with its name, and records what was asked. */
const fakeHub = (
  listing: readonly string[],
  { meta = META, gated = false }: { meta?: unknown; gated?: boolean } = {},
) => {
  const asked: string[] = [];
  const get = (async (input: string | URL | Request) => {
    const url = String(input);
    asked.push(url);
    if (url.includes("/api/models/owner/voice/revision/"))
      return Response.json({
        sha: SHA,
        gated,
        siblings: listing.map((rfilename) => ({ rfilename, size: 1000 })),
        cardData: { license: "apache-2.0", language: ["tr", "not a code"] },
      });
    if (url.includes("/api/models/")) return new Response("no", { status: 401 });
    const file = url.split(`/resolve/${SHA}/`)[1] ?? "";
    return new Response(file === "meta.json" ? JSON.stringify(meta) : `bytes of ${file}`);
  }) as typeof fetch;
  return { fetch: get, asked };
};

let cacheDir: string;
beforeEach(() => {
  cacheDir = mkdtempSync(join(tmpdir(), "explain-it-voices-"));
});
afterEach(() => rmSync(cacheDir, { recursive: true, force: true }));

describe("parseModelSpec", () => {
  it("reads an id with or without a revision", () => {
    expect(parseModelSpec("owner/voice")).toEqual({
      ok: true,
      value: { repo: "owner/voice", revision: "main" },
    });
    expect(parseModelSpec(`owner/voice@${SHA}`)).toMatchObject({ value: { revision: SHA } });
  });

  it.each(["voice", "../x/y", "owner/voice@a@b", "owner/voice@../x", "a/b/c"])(
    "refuses %s",
    (spec) => {
      expect(parseModelSpec(spec).ok).toBe(false);
    },
  );
});

describe("modelFiles", () => {
  const hub = (files: readonly string[]) => ({
    sha: SHA,
    siblings: files.map((rfilename) => ({ rfilename })),
  });

  it("takes an EMA export's graphs, metadata and normalizer, and nothing else", () => {
    expect(modelFiles(hub(EMA_LISTING))).toEqual({
      ok: true,
      value: {
        family: "ema",
        files: ["meta.json", "text.onnx", "sound.onnx", "decoder.onnx", "normalizer.wasm"],
        voices: [],
      },
    });
  });

  it("takes a Supertonic model's 8-bit denoiser, full-precision graphs and voices", () => {
    const picked = modelFiles(
      hub([
        "config.json",
        "tokenizer.json",
        "tokenizer_config.json",
        "onnx/text_encoder.onnx",
        "onnx/text_encoder_fp16.onnx",
        "onnx/latent_denoiser.onnx",
        "onnx/latent_denoiser_quantized.onnx",
        "onnx/voice_decoder.onnx",
        "onnx/voice_decoder.onnx_data",
        "voices/F1.bin",
        "voices/M1.bin",
        "voices/notes.txt",
      ]),
    );
    expect(picked).toEqual({
      ok: true,
      value: {
        family: "supertonic",
        files: [
          "config.json",
          "tokenizer.json",
          "tokenizer_config.json",
          "onnx/text_encoder.onnx",
          "onnx/latent_denoiser_quantized.onnx",
          "onnx/voice_decoder.onnx",
          "onnx/voice_decoder.onnx_data",
          "voices/F1.bin",
          "voices/M1.bin",
        ],
        voices: ["F1", "M1"],
      },
    });
  });

  it("refuses a file name that could leave the model's folder", () => {
    const picked = modelFiles(
      hub([
        "config.json",
        "tokenizer.json",
        "tokenizer_config.json",
        "onnx/text_encoder.onnx",
        "onnx/latent_denoiser.onnx",
        "onnx/voice_decoder.onnx",
        "onnx/voice_decoder.onnx_data/../../../escape",
        "voices/F1.bin",
      ]),
    );
    expect(picked).toMatchObject({
      ok: false,
      errors: [{ message: expect.stringContaining("escape") }],
    });
  });

  it("refuses a model of another kind", () => {
    const picked = modelFiles(hub(["config.json", "model.safetensors", "kokoro.pth"]));
    expect(picked.ok).toBe(false);
  });
});

describe("installVoiceModel", () => {
  it("downloads only the files it needs, at the commit, and records the model last", async () => {
    const hub = fakeHub(EMA_LISTING);
    const installed = await installVoiceModel({
      cacheDir,
      spec: "owner/voice",
      fetch: hub.fetch,
      now: () => new Date("2026-12-02T10:00:00.000Z"),
    });
    expect(installed).toEqual({
      ok: true,
      value: {
        version: 1,
        repo: "owner/voice",
        revision: SHA,
        family: "ema",
        voices: [],
        languages: ["tr"],
        files: ["meta.json", "text.onnx", "sound.onnx", "decoder.onnx", "normalizer.wasm"],
        license: "apache-2.0",
        installedAt: "2026-12-02T10:00:00.000Z",
      },
    });
    const downloaded = hub.asked.filter((u) => u.includes("/resolve/"));
    expect(downloaded.every((u) => u.includes(`/owner/voice/resolve/${SHA}/`))).toBe(true);
    expect(downloaded.some((u) => u.endsWith(".py") || u.endsWith(".js"))).toBe(false);
    expect(
      existsSync(
        join(voiceModelDir(cacheDir, { repo: "owner/voice", revision: SHA }), "text.onnx"),
      ),
    ).toBe(true);
    expect(await listVoiceModels(cacheDir)).toEqual([installed.ok && installed.value]);
  });

  it("does not download a model that is already installed again", async () => {
    await installVoiceModel({ cacheDir, spec: "owner/voice", fetch: fakeHub(EMA_LISTING).fetch });
    const again = fakeHub(EMA_LISTING);
    expect(
      (await installVoiceModel({ cacheDir, spec: "owner/voice", fetch: again.fetch })).ok,
    ).toBe(true);
    expect(again.asked.filter((u) => u.includes("/resolve/"))).toEqual([]);
  });

  it("downloads nothing for a model it cannot speak with, or a gated one", async () => {
    for (const hub of [fakeHub(["model.safetensors"]), fakeHub(EMA_LISTING, { gated: true })]) {
      const installed = await installVoiceModel({
        cacheDir,
        spec: "owner/voice",
        fetch: hub.fetch,
      });
      expect(installed.ok).toBe(false);
      expect(hub.asked.filter((u) => u.includes("/resolve/"))).toEqual([]);
    }
  });

  it("says when the Hub has no such model", async () => {
    const installed = await installVoiceModel({
      cacheDir,
      spec: "nobody/nothing",
      fetch: fakeHub(EMA_LISTING).fetch,
    });
    expect(installed).toMatchObject({ ok: false, errors: [{ path: "model" }] });
  });

  it("leaves nothing installed when a file does not check out", async () => {
    const hub = fakeHub(EMA_LISTING, { meta: { vocab: "broken" } });
    const installed = await installVoiceModel({ cacheDir, spec: "owner/voice", fetch: hub.fetch });
    expect(installed.ok).toBe(false);
    expect(await readVoiceModel(cacheDir, { repo: "owner/voice", revision: SHA })).toBeUndefined();
    expect(readdirSync(join(cacheDir, "voices", "owner", "voice"))).toEqual([]);
  });
});

describe("chooseVoice", () => {
  const installed = (voices: string[], languages: string[]): InstalledVoiceModel => ({
    version: 1,
    repo: "owner/voice",
    revision: SHA,
    family: "supertonic",
    voices,
    languages,
    files: ["config.json"],
    installedAt: "2026-12-02T10:00:00.000Z",
  });
  const model = { repo: "owner/voice", revision: SHA };

  it("takes the only voice and language when there is one", () => {
    expect(chooseVoice(installed(["F1"], ["tr"]), model)).toEqual({
      ok: true,
      value: { voice: "F1", language: "tr" },
    });
  });

  it("asks for a voice and a language when there are several, naming them", () => {
    const chosen = chooseVoice(installed(["F1", "M1"], ["en", "tr"]), model);
    expect(chosen).toMatchObject({
      ok: false,
      errors: [
        { path: "model.voice", message: expect.stringContaining("F1, M1") },
        { path: "model.language", message: expect.stringContaining("en, tr") },
      ],
    });
  });

  it("refuses a voice the model does not have", () => {
    expect(chooseVoice(installed(["F1", "M1"], []), { ...model, voice: "X9" })).toMatchObject({
      ok: false,
      errors: [{ path: "model.voice" }],
    });
  });
});
