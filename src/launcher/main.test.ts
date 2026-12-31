import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";
import { textFromPayload } from "../share/link.ts";

const MAIN = fileURLToPath(new URL("./main.ts", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "explain-it-launcher-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("the launcher, for a .explain file", () => {
  it("hands a long link over whole to a program that reads it late, and installs nothing", async () => {
    // Comments that do not compress, so the link is past the 64 KB a pipe holds.
    const noise = Array.from(
      { length: 2000 },
      (_, i) => `// ${createHash("sha256").update(`${i}`).digest("hex")}`,
    ).join("\n");
    const text = `${noise}\n# Paying\n- One.\n  Shopper -> Shop: pays\n- Two.\n- Three.\n`;
    const file = join(dir, "long.explain");
    writeFileSync(file, text);
    // A real pipe, whose reader takes nothing until the command has had time to end.
    const { stdout: link } = await promisify(execFile)(
      "/bin/sh",
      ["-c", '"$0" "$1" link "$2" | (sleep 1; cat)', process.execPath, MAIN, file],
      { env: { ...process.env, CACHE_DIR: join(dir, "cache") } },
    );
    expect(link.length).toBeGreaterThan(70_000);
    const payload = link.trim().split("#/make?explain=")[1] ?? "";
    expect(await textFromPayload(payload)).toEqual({ ok: true, value: text });
    expect(existsSync(join(dir, "cache", "app"))).toBe(false);
  }, 30_000);
});
