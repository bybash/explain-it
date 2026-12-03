import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { listVoiceModels } from "./voice-models.ts";
import { voiceProvider } from "./voice-provider.ts";

const model = { repo: "owner/voice", revision: "0".repeat(40) };

describe("voiceProvider", () => {
  const cacheDir = mkdtempSync(join(tmpdir(), "explain-it-provider-"));
  afterAll(() => rmSync(cacheDir, { recursive: true, force: true }));

  it("keeps Kokoro's id, so Kokoro lines keep their cache keys", () => {
    expect(voiceProvider({ cacheDir }).id).toMatch(/^onnx-community\/Kokoro-82M-v1\.0-ONNX:q8:/);
  });

  it("says how to install a model that is not installed, and downloads nothing", async () => {
    const tts = voiceProvider({ cacheDir });
    await expect(tts.generate("Merhaba.", { voice: "af_heart", speed: 1, model })).rejects.toThrow(
      `run \`explain-it voice add owner/voice@${"0".repeat(40)}\``,
    );
  });
});

// Real lines need an installed model. They run where `explain-it voice add`
// has put one in the cache, and are skipped elsewhere, CI included. A model
// loads with `local_files_only`, so transformers.js refuses to download.
const found = (await listVoiceModels(resolve(process.env.CACHE_DIR ?? "cache"))).find(
  (m) => m.family === "supertonic",
);

describe("a real line with Supertonic", () => {
  it.skipIf(!found)(
    "speaks Turkish from the cache, at the speed asked",
    { timeout: 120_000 },
    async () => {
      if (!found) return;
      const tts = voiceProvider({ cacheDir: resolve(process.env.CACHE_DIR ?? "cache") });
      const spoken = {
        repo: found.repo,
        revision: found.revision,
        ...(found.voices.length > 1 ? { voice: found.voices[0] ?? "" } : {}),
        ...(found.languages.length > 1 ? { language: "tr" } : {}),
      };
      try {
        const a = await tts.generate("Fiyat çok düşerse teminat yetmeyebilir.", {
          voice: "af_heart",
          speed: 1,
          model: spoken,
        });
        const seconds = a.samples.length / a.sampleRate;
        expect(seconds).toBeGreaterThan(1.5);
        expect(seconds).toBeLessThan(8);
        expect(a.samples.every(Number.isFinite)).toBe(true);
        expect(a.samples.reduce((m, s) => Math.max(m, Math.abs(s)), 0)).toBeGreaterThan(0.05);
        const faster = await tts.generate("Fiyat çok düşerse teminat yetmeyebilir.", {
          voice: "af_heart",
          speed: 1.5,
          model: spoken,
        });
        expect(faster.samples.length).toBeLessThan(a.samples.length);
      } finally {
        await tts.close?.();
      }
    },
  );
});
