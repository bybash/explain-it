import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  editLink,
  linkPayload,
  MAKE_ROUTE,
  MAX_BLOCK_BYTES,
  makeOwnLink,
  textFromPayload,
} from "./link.ts";

describe("the make-your-own link", () => {
  it("carries any text and gives it back", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ unit: "grapheme", maxLength: 400 }), async (text) => {
        const back = await textFromPayload(await linkPayload(text));
        expect(back).toEqual({ ok: true, value: text });
      }),
      { numRuns: 50 },
    );
  });

  it("is short and safe in an address: compressed, base64url", async () => {
    const block = `title: T\n\n${"A -> B: says hello\n".repeat(40)}`;
    const payload = await linkPayload(block);
    expect(payload).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(payload.length).toBeLessThan(block.length / 4);
  });

  it("points at the app's make page, whatever its address ends with", async () => {
    expect(makeOwnLink("http://127.0.0.1:3975", "abc")).toBe(
      `http://127.0.0.1:3975/${MAKE_ROUTE}abc`,
    );
    expect(makeOwnLink("https://app.example/", "abc")).toBe(`https://app.example/${MAKE_ROUTE}abc`);
  });

  it("opens a file in the editor under its own name, whatever is in it", () => {
    expect(editLink("https://app.example/", "abc", "log in & out.explain")).toBe(
      "https://app.example/#/edit?explain=abc&file=log%20in%20%26%20out.explain",
    );
  });

  it("says when a payload is not one it made", async () => {
    for (const payload of ["", "not base64!", "AAAA"])
      expect(await textFromPayload(payload)).toEqual({
        ok: false,
        errors: [{ path: "explain", message: "not a link this app made, or cut short" }],
      });
  });

  it("lets go of what a chat or a tracker adds to a link", async () => {
    const payload = await linkPayload("title: T");
    for (const added of [`${payload}&utm_source=chat`, encodeURIComponent(payload), `${payload}\n`])
      expect(await textFromPayload(added)).toEqual({ ok: true, value: "title: T" });
  });

  it("opens no more than a block can be, however small the link", async () => {
    const bomb = await linkPayload("a".repeat(MAX_BLOCK_BYTES + 1));
    expect(bomb.length).toBeLessThan(2000);
    expect(await textFromPayload(bomb)).toEqual({
      ok: false,
      errors: [{ path: "explain", message: `opens to more than ${MAX_BLOCK_BYTES} bytes` }],
    });
  });
});
