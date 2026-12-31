import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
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
      `run \`openexplain voice add owner/voice@${"0".repeat(40)}\``,
    );
  });
});
