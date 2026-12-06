import { describe, expect, it } from "vitest";
import {
  type HubModel,
  type InstalledVoiceModel,
  MAX_LICENSE_LENGTH,
  MAX_VOICE_MODEL_BYTES,
} from "../schema/voice-model.ts";
import { chooseVoice, parseModelSpec, planInstall } from "./voice-model-plan.ts";

const SHA = "0642207fc25f1a390cde0d7a4536de477d372b4a";
const SUPERTONIC = [
  "config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "onnx/text_encoder.onnx",
  "onnx/latent_denoiser.onnx",
  "onnx/latent_denoiser_quantized.onnx",
  "onnx/voice_decoder.onnx",
  "voices/F1.bin",
  "voices/M1.bin",
];

/** The Hub's answer for a listing: small files by blob id, `.onnx` and `.bin` files in LFS. */
const hub = (files: readonly string[], extra: Partial<HubModel> = {}): HubModel => ({
  sha: SHA,
  siblings: files.map((rfilename) =>
    /\.(onnx|bin)$/.test(rfilename)
      ? { rfilename, size: 1000, lfs: { sha256: "a".repeat(64), size: 1000 } }
      : { rfilename, size: 10, blobId: "b".repeat(40) },
  ),
  ...extra,
});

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

describe("planInstall", () => {
  it("takes a Supertonic model's 8-bit denoiser, full-precision graphs and voices, with their hashes", () => {
    const plan = planInstall(
      "owner/voice",
      hub([...SUPERTONIC, "onnx/text_encoder_fp16.onnx", "voices/notes.txt", "README.md"], {
        cardData: { license: "openrail", language: ["tr", "en", "not a code"] },
      }),
    );
    expect(plan).toMatchObject({
      ok: true,
      value: {
        repo: "owner/voice",
        revision: SHA,
        family: "supertonic",
        voices: ["F1", "M1"],
        languages: ["tr", "en"],
        license: "openrail",
        bytes: 3 * 10 + 5 * 1000,
      },
    });
    expect(plan.ok && plan.value.files.map((f) => f.name)).toEqual([
      "config.json",
      "tokenizer.json",
      "tokenizer_config.json",
      "onnx/text_encoder.onnx",
      "onnx/latent_denoiser_quantized.onnx",
      "onnx/voice_decoder.onnx",
      "voices/F1.bin",
      "voices/M1.bin",
    ]);
    expect(plan.ok && plan.value.files[0]).toEqual({
      name: "config.json",
      size: 10,
      hash: { algorithm: "git-sha1", hex: "b".repeat(40) },
    });
    expect(plan.ok && plan.value.files[3]?.hash).toEqual({
      algorithm: "sha256",
      hex: "a".repeat(64),
    });
  });

  it("takes a graph's external weights, and refuses a name that could leave the model's folder", () => {
    const external = planInstall(
      "owner/voice",
      hub([...SUPERTONIC, "onnx/voice_decoder.onnx_data"]),
    );
    expect(external.ok && external.value.files.map((f) => f.name)).toContain(
      "onnx/voice_decoder.onnx_data",
    );
    const escaping = planInstall(
      "owner/voice",
      hub([...SUPERTONIC, "onnx/voice_decoder.onnx_data/../../../escape"]),
    );
    expect(escaping).toMatchObject({
      ok: false,
      errors: [{ message: expect.stringContaining("escape") }],
    });
  });

  it("refuses a model of another kind, and a private or gated one", () => {
    expect(planInstall("owner/voice", hub(["config.json", "model.safetensors"]))).toMatchObject({
      ok: false,
      errors: [{ message: expect.stringContaining("not a voice model explAIn-it can speak with") }],
    });
    for (const extra of [{ gated: "auto" }, { private: true }])
      expect(planInstall("owner/voice", hub(SUPERTONIC, extra))).toMatchObject({
        ok: false,
        errors: [{ message: expect.stringContaining("private or gated") }],
      });
  });

  it("refuses a file listed without a size or a hash, which could not be checked", () => {
    const listing = hub(SUPERTONIC);
    const unsized = {
      ...listing,
      siblings: listing.siblings.map((s) =>
        s.rfilename === "config.json" ? { rfilename: s.rfilename, blobId: "b".repeat(40) } : s,
      ),
    };
    const unhashed = {
      ...listing,
      siblings: listing.siblings.map((s) =>
        s.rfilename === "voices/F1.bin" ? { rfilename: s.rfilename, size: 1000 } : s,
      ),
    };
    expect(planInstall("owner/voice", unsized)).toMatchObject({
      ok: false,
      errors: [{ message: expect.stringContaining("no size or hash for config.json") }],
    });
    expect(planInstall("owner/voice", unhashed)).toMatchObject({
      ok: false,
      errors: [{ message: expect.stringContaining("voices/F1.bin") }],
    });
  });

  it("refuses a model larger than the limit, and keeps a licence name within its limit", () => {
    const listing = hub(SUPERTONIC, { cardData: { license: "x".repeat(500) } });
    const large = {
      ...listing,
      siblings: listing.siblings.map((s) =>
        s.rfilename === "onnx/voice_decoder.onnx"
          ? { ...s, lfs: { sha256: "a".repeat(64), size: MAX_VOICE_MODEL_BYTES } }
          : s,
      ),
    };
    expect(planInstall("owner/voice", large)).toMatchObject({
      ok: false,
      errors: [{ message: expect.stringContaining("the most a voice model may take is 2.0 GB") }],
    });
    const plan = planInstall("owner/voice", listing);
    expect(plan.ok && plan.value.license).toHaveLength(MAX_LICENSE_LENGTH);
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
