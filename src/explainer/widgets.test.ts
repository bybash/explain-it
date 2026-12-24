import { describe, expect, it } from "vitest";
import { blockNotes } from "./widgets.ts";

describe("blockNotes", () => {
  it("carries what a block has lines for, code and a status alone too, and never a step's notes", () => {
    const code = { app: [{ signature: "start(): void" }] };
    expect(blockNotes({ version: 1, code })).toEqual({ notes: { version: 1, code } });
    const status = { app: "new" as const };
    expect(blockNotes({ version: 1, status })).toEqual({ notes: { version: 1, status } });
    expect(blockNotes({ version: 1, beats: { one: { nodes: { app: "Here." } } } })).toEqual({});
    expect(blockNotes({ version: 1 })).toEqual({});
    expect(blockNotes(undefined)).toEqual({});
  });
});
