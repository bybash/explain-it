import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type Config, DEFAULT_CONFIG, parseConfig } from "../schema/config.ts";
import { merged } from "../schema/merge-patch.ts";
import { changedParts, fileText, type InFile, readFileText, whatItSays } from "./file.ts";
import { HOW_TO_PLAY, saysHowToPlay } from "./how-to-play.ts";
import { configs } from "./look.testing.ts";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}.explain`, import.meta.url), "utf8");

const read = (text: string): InFile => {
  const result = readFileText(text);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.value;
};
const config = (patch: unknown): Config => {
  const parsed = parseConfig(merged(DEFAULT_CONFIG, patch));
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  return parsed.value;
};

const TYPED = `// Our checkout, as the team tells it
title: Checkout
palette: sunset, light
font: manrope

Shopper: actor
// the shop's own parts
Stock: database [at 6 2]
Shopper -> Stock: Reserve

# Paying
- The shopper pays.
  show Shopper
- The stock is held.
  Shopper -> Stock
- Done.
`;

describe("readFileText", () => {
  it("reads a project's file: its graph, story, places, and a config of what its header says", () => {
    const state = read(TYPED);
    expect(state.graph.nodes.map((n) => n.id)).toEqual(["shopper", "stock"]);
    expect(state.storyboard?.scenes).toHaveLength(1);
    expect(state.placed).toEqual({ stock: { x: 6, y: 2 } });
    expect(state.config.font).toBe("manrope");
    // A part the header does not say is explAIn-it's own default, not another project's.
    expect(state.config.pacing).toBe(DEFAULT_CONFIG.pacing);
  });

  it("names a file that does not read by its line", () => {
    const result = readFileText("Stock: databse");
    expect(result.ok ? [] : result.errors.map((e) => e.path)).toEqual(["line 1, column 8"]);
  });
});

describe("fileText", () => {
  it("writes a new file with every look line, so it says the whole project", () => {
    const state = read(fixture("checkout"));
    const text = fileText(undefined, state);
    expect(text).toMatch(/^voice: /m);
    expect(text).toMatch(/^logo: none$/m);
    expect(whatItSays(read(text))).toBe(whatItSays(state));
  });

  it("says how to play a new file at its very top, and leaves the comment out of one that dropped it", () => {
    const state = read(TYPED);
    const text = fileText(undefined, state);
    expect(text.startsWith(HOW_TO_PLAY)).toBe(true);
    const retitled = { ...state, graph: { ...state.graph, title: "Paying" } };
    expect(fileText(text, retitled).startsWith(HOW_TO_PLAY)).toBe(true);
    expect(fileText(text, retitled).split(HOW_TO_PLAY)).toHaveLength(2);
    expect(fileText(TYPED, retitled)).not.toContain(HOW_TO_PLAY);
    // A file with no title line keeps its comment above the title it is given.
    const renamed = { ...state, graph: { ...state.graph, title: "Renamed" } };
    const untitled = fileText(text.replace(/^title:.*\n/m, ""), renamed);
    expect(untitled.startsWith(`${HOW_TO_PLAY}title: Renamed\n`)).toBe(true);
  });

  it("knows the comment in a file with Windows line endings", () => {
    expect(saysHowToPlay(HOW_TO_PLAY.replaceAll("\n", "\r\n"))).toBe(true);
  });

  it("leaves the text as typed when it already says the project", () => {
    expect(fileText(TYPED, read(TYPED))).toBe(TYPED);
  });

  it("changes only the look lines that changed, keeping comments and the rest", () => {
    const before = read(TYPED);
    const text = fileText(TYPED, {
      ...before,
      config: config({ ...before.config, font: "inter" }),
    });
    expect(text).toBe(TYPED.replace("font: manrope", "font: inter"));
  });

  it("writes the graph and the story again when they change, keeping the header as typed", () => {
    const before = read(TYPED);
    const graph = {
      ...before.graph,
      nodes: [...before.graph.nodes, { id: "bank", label: "Bank", kind: "external" as const }],
    };
    const text = fileText(TYPED, { ...before, graph });
    expect(text.startsWith("// Our checkout, as the team tells it\ntitle: Checkout\n")).toBe(true);
    expect(text).toContain("palette: sunset, light\nfont: manrope\n");
    expect(text).toContain("Bank: external");
    expect(read(text)).toEqual({ ...before, graph });
  });

  it("writes a new title in the header's own title line", () => {
    const before = read(TYPED);
    const text = fileText(TYPED, { ...before, graph: { ...before.graph, title: "Paying" } });
    expect(text.split("\n").slice(0, 2)).toEqual([
      "// Our checkout, as the team tells it",
      "title: Paying",
    ]);
  });

  it("moves a box placed by hand on its own line", () => {
    const before = read(TYPED);
    const text = fileText(TYPED, { ...before, placed: { stock: { x: 1, y: 0.5 } } });
    expect(read(text).placed).toEqual({ stock: { x: 1, y: 0.5 } });
    expect(text).toContain("Stock: database [at 1 0.5]");
  });

  it("writes the project afresh over a text that does not read", () => {
    const state = read(TYPED);
    const text = fileText("Stock: databse\n", state);
    expect(whatItSays(read(text))).toBe(whatItSays(state));
  });
});

describe("fileText, any change of look", () => {
  it("says the project asked for, over a file that said another look", () => {
    // A scene the random looks give a camera to.
    const base = read(TYPED.replace("# Paying", "# The gate"));
    fc.assert(
      fc.property(configs, configs, (first, second) => {
        const before = fileText(undefined, { ...base, config: first });
        const after = fileText(before, { ...base, config: second });
        expect(whatItSays(read(after))).toBe(whatItSays({ ...base, config: second }));
      }),
      { numRuns: 50 },
    );
  });
});

describe("changedParts", () => {
  it("names the parts two projects say differently, and colours alone apart from the graph", () => {
    const before = read(TYPED);
    expect(changedParts(before, before)).toEqual(new Set());
    const recoloured = {
      ...before,
      graph: { ...before.graph, nodes: before.graph.nodes.map((n) => ({ ...n, category: "c3" })) },
    };
    expect(changedParts(before, recoloured)).toEqual(new Set(["colours"]));
    const moved = { ...before, placed: {}, config: config({ ...before.config, font: "inter" }) };
    expect(changedParts(before, moved)).toEqual(new Set(["placed", "look"]));
    const { storyboard: _, ...untold } = before;
    expect(changedParts(before, untold)).toEqual(new Set(["storyboard"]));
  });
});
