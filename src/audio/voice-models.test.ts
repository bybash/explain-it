import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  installVoiceModel,
  listVoiceModels,
  readVoiceModel,
  voiceModelDir,
} from "./voice-models.ts";

const SHA = "0642207fc25f1a390cde0d7a4536de477d372b4a";
const CONFIG = JSON.stringify({ model_type: "supertonic", style_dim: 2, sampling_rate: 44100 });
const NOW = () => new Date("2026-12-02T10:00:00.000Z");

/** What the fake Hub serves: small files in git, graphs and voices in LFS. */
const FILES: Readonly<Record<string, string>> = {
  "config.json": CONFIG,
  "tokenizer.json": "{}",
  "tokenizer_config.json": "{}",
  "onnx/text_encoder.onnx": "text encoder",
  "onnx/latent_denoiser_quantized.onnx": "denoiser",
  "onnx/voice_decoder.onnx": "decoder",
  "voices/F1.bin": "12345678",
  "README.md": "# a model",
  "convert.py": "print('code')",
};

const listed = (name: string, body: string) => {
  const bytes = Buffer.from(body);
  return /\.(onnx|bin)$/.test(name)
    ? {
        rfilename: name,
        size: bytes.length,
        lfs: { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length },
      }
    : {
        rfilename: name,
        size: bytes.length,
        blobId: createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex"),
      };
};

/**
 * A Hub that knows one model, lists its files with their true sizes and
 * hashes, serves `served` (what it really sends, by default the same), and
 * records what was asked.
 */
const fakeHub = ({
  files = FILES,
  served = files,
  gated = false,
}: {
  files?: Readonly<Record<string, string>>;
  served?: Readonly<Record<string, string>>;
  gated?: boolean;
} = {}) => {
  const asked: string[] = [];
  const get = (async (input: string | URL | Request) => {
    const url = String(input);
    asked.push(url);
    if (url.includes("/api/models/owner/voice/revision/"))
      return Response.json({
        sha: SHA,
        gated,
        siblings: Object.entries(files).map(([name, body]) => listed(name, body)),
        cardData: { license: "openrail", language: ["tr", "en"] },
      });
    if (url.includes("/api/models/")) return new Response("no", { status: 401 });
    return new Response(served[url.split(`/resolve/${SHA}/`)[1] ?? ""] ?? "");
  }) as typeof fetch;
  return { fetch: get, asked };
};

const downloads = (asked: readonly string[]) => asked.filter((u) => u.includes("/resolve/"));
const install = (hub: ReturnType<typeof fakeHub>, spec = "owner/voice") =>
  installVoiceModel({ cacheDir, spec, fetch: hub.fetch, now: NOW });
const modelDir = () => voiceModelDir(cacheDir, { repo: "owner/voice", revision: SHA });

let cacheDir: string;
beforeEach(() => {
  cacheDir = mkdtempSync(join(tmpdir(), "explain-it-voices-"));
});
afterEach(() => rmSync(cacheDir, { recursive: true, force: true }));

describe("installVoiceModel", () => {
  it("downloads only the files it needs, at the commit, and records the model last", async () => {
    const hub = fakeHub();
    const installed = await install(hub);
    expect(installed).toEqual({
      ok: true,
      value: {
        version: 1,
        repo: "owner/voice",
        revision: SHA,
        family: "supertonic",
        voices: ["F1"],
        languages: ["tr", "en"],
        files: [
          "config.json",
          "tokenizer.json",
          "tokenizer_config.json",
          "onnx/text_encoder.onnx",
          "onnx/latent_denoiser_quantized.onnx",
          "onnx/voice_decoder.onnx",
          "voices/F1.bin",
        ],
        license: "openrail",
        installedAt: "2026-12-02T10:00:00.000Z",
      },
    });
    expect(downloads(hub.asked).every((u) => u.includes(`/owner/voice/resolve/${SHA}/`))).toBe(
      true,
    );
    expect(downloads(hub.asked).some((u) => u.endsWith(".py") || u.endsWith(".md"))).toBe(false);
    expect(existsSync(join(modelDir(), "voices", "F1.bin"))).toBe(true);
    expect(await listVoiceModels(cacheDir)).toEqual([installed.ok && installed.value]);
  });

  it("does not download a model that is already installed again", async () => {
    await install(fakeHub());
    const again = fakeHub();
    expect((await install(again)).ok).toBe(true);
    expect(downloads(again.asked)).toEqual([]);
  });

  it("installs again over a model whose record is broken", async () => {
    await install(fakeHub());
    writeFileSync(join(modelDir(), "explain-it-voice.json"), "{ broken");
    expect(await readVoiceModel(cacheDir, { repo: "owner/voice", revision: SHA })).toBeUndefined();
    expect((await install(fakeHub())).ok).toBe(true);
    expect(await readVoiceModel(cacheDir, { repo: "owner/voice", revision: SHA })).toMatchObject({
      family: "supertonic",
    });
  });

  it("downloads nothing for a gated model", async () => {
    const hub = fakeHub({ gated: true });
    expect((await install(hub)).ok).toBe(false);
    expect(downloads(hub.asked)).toEqual([]);
  });

  it("says when the Hub has no such model", async () => {
    expect(await install(fakeHub(), "nobody/nothing")).toMatchObject({
      ok: false,
      errors: [{ path: "model" }],
    });
  });

  it.each([
    [
      "more bytes than the Hub lists",
      "onnx/voice_decoder.onnx",
      "decoder and then some",
      "more than the 7 bytes",
    ],
    ["fewer bytes than the Hub lists", "onnx/voice_decoder.onnx", "deco", "4 bytes, not the 7"],
    ["bytes that do not match the LFS hash", "voices/F1.bin", "87654321", "sha256 hash"],
    ["bytes that do not match the git blob id", "tokenizer.json", "[]", "git-sha1 hash"],
  ])("refuses %s, and leaves nothing installed", async (_what, file, body, said) => {
    const installed = await install(fakeHub({ served: { ...FILES, [file]: body } }));
    expect(installed).toMatchObject({
      ok: false,
      errors: [{ message: expect.stringContaining(`${file}: `) }],
    });
    expect(installed.ok || installed.errors[0]?.message).toContain(said);
    expect(readdirSync(join(cacheDir, "voices", "owner", "voice"))).toEqual([]);
  });

  it("checks the family's files once downloaded, naming the file and field", async () => {
    const broken = { ...FILES, "config.json": JSON.stringify({ model_type: "supertonic" }) };
    const installed = await install(fakeHub({ files: broken }));
    expect(installed.ok || installed.errors[0]?.message).toMatch(/config\.json: style_dim/);
    expect(readdirSync(join(cacheDir, "voices", "owner", "voice"))).toEqual([]);
  });
});
