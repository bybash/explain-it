import { describe, expect, it } from "vitest";
import { NewNotesSchema, parseNotes } from "./notes.ts";

const graph = {
  nodes: [
    { id: "filler", kind: "service" as const, label: "Gap filler" },
    { id: "store", kind: "database" as const, label: "Store" },
  ],
  edges: [{ id: "fill", from: "filler", to: "store" }],
};
const storyboard = { scenes: [] };
const read = (data: object, stale: "fail" | "drop" = "fail") =>
  parseNotes({ version: 1, ...data }, graph, storyboard, { stale });
const paths = (data: object) => {
  const result = read(data);
  return result.ok ? [] : result.errors.map((e) => e.path);
};
const fill = { class: "GapFiller", signature: "fill(gaps: Gap[]): Promise<void>" };

describe("the code behind a node, and its status (decision 122)", () => {
  it("reads up to three functions a node, with or without a class, and a status", () => {
    const code = { filler: [fill, { signature: "gapsIn(day: Day): Gap[]" }, fill] };
    const result = read({ code, status: { filler: "proposed", store: "changed" } });
    expect(result).toMatchObject({
      ok: true,
      value: { code, status: { filler: "proposed", store: "changed" } },
    });
  });

  it("refuses a fourth function, none, and what is too long or on several lines", () => {
    expect(paths({ code: { filler: [fill, fill, fill, fill] } })).toEqual(["code.filler"]);
    expect(paths({ code: { filler: [] } })).toEqual(["code.filler"]);
    const of = (signature: string) => paths({ code: { filler: [{ signature }] } });
    expect(of("a".repeat(300))).toEqual([]);
    expect(of("a".repeat(301))).toEqual(["code.filler[0].signature"]);
    expect(of("fill(\n  gaps: Gap[],\n)")).toEqual(["code.filler[0].signature"]);
    expect(of("fill(\u2028)")).toEqual(["code.filler[0].signature"]);
    expect(paths({ code: { filler: [{ ...fill, class: "C".repeat(81) }] } })).toEqual([
      "code.filler[0].class",
    ]);
    expect(paths({ code: { filler: [{ ...fill, class: "class GapFiller" }] } })).toEqual([
      "code.filler[0].class",
    ]);
    expect(paths({ status: { filler: "deleted" } })).toEqual(["status.filler"]);
  });

  it("reads both on an edge too, by its id (decision 132)", () => {
    const notes = { code: { fill: [fill] }, status: { fill: "proposed", filler: "new" } };
    expect(read(notes)).toEqual({ ok: true, value: { version: 1, ...notes } });
    expect(paths({ code: { fill: [fill, fill, fill, fill] } })).toEqual(["code.fill"]);
  });

  it("refuses code and a status on a part that is not there, and leaves a stale one out of a read", () => {
    const data = { code: { gone: [fill], filler: [fill] }, status: { gone: "new", fill: "new" } };
    expect(read(data)).toEqual({
      ok: false,
      errors: ["code.gone", "status.gone"].map((path) => ({
        path,
        message: "no such node or edge",
      })),
    });
    const kept = read(data, "drop");
    expect(kept).toEqual({
      ok: true,
      value: { version: 1, code: { filler: [fill] }, status: { fill: "new" } },
    });
  });

  it("lets an agent write both with its notes", () => {
    const notes = { version: 1, nodes: { filler: "Fills gaps." }, code: { filler: [fill] } };
    expect(NewNotesSchema.safeParse(notes).success).toBe(true);
  });
});
