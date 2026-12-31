import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type Config, DEFAULT_CONFIG, parseConfig } from "../schema/config.ts";
import { merged } from "../schema/merge-patch.ts";
import { changeLook, removeLook } from "./edit.ts";
import { configs } from "./look.testing.ts";
import { parseExplain } from "./parse.ts";
import { wholeLook, writeExplain } from "./write.ts";

const STORY = `
// the parts
A -> B:  calls

# The gate
- One.
    show A   
- Two.
- Three.
`;

const config = (value: unknown): Config => {
  const parsed = parseConfig(value);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  return parsed.value;
};
/** The config a text makes over a default look, as an app reads it. */
const configOf = (text: string, base: Config = DEFAULT_CONFIG): Config => {
  const read = parseExplain(text);
  if (!read.ok) throw new Error(JSON.stringify(read.errors));
  return config(merged(base, read.value.look ?? {}));
};
/** The text after a panel sets a part of its config. */
const changed = (text: string, patch: unknown, base: Config = DEFAULT_CONFIG): string => {
  const before = configOf(text, base);
  const result = changeLook(text, before, config(merged(before, patch)));
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.value;
};

describe("changing the look in a text", () => {
  it("rewrites only the line that changed, where it is, and keeps the rest as typed", () => {
    const text = `title:  T\n\n  // our colours\n  Palette:sunset , dark\nmusic:   calm\n${STORY}`;
    expect(changed(text, { theme: { mode: "light" } })).toBe(
      text.replace("Palette:sunset , dark", "palette: sunset, light"),
    );
    expect(changed(text, {})).toBe(text);
  });

  it("puts a new line among the look lines, in the order an export writes them", () => {
    const text = `title: T\npalette: ocean\nmusic: calm\n${STORY}`;
    expect(changed(text, { font: "barlow" })).toBe(
      `title: T\npalette: ocean\nfont: barlow\nmusic: calm\n${STORY}`,
    );
    expect(changed(`title: T\nmusic: calm\n${STORY}`, { font: "barlow" })).toBe(
      `title: T\nfont: barlow\nmusic: calm\n${STORY}`,
    );
  });

  it("starts a header under the title, or at the top, inside a fence and under its comments", () => {
    expect(changed(`title: T\n${STORY}`, { font: "barlow" })).toBe(
      `title: T\nfont: barlow\n${STORY}`,
    );
    expect(
      changed("```explain-it\n// mine\nA -> B\n# S\n- 1\n  show A\n- 2\n- 3\n```\n", {
        mark: false,
      }),
    ).toBe("```explain-it\n// mine\nmark: off\nA -> B\n# S\n- 1\n  show A\n- 2\n- 3\n```\n");
  });

  it("writes a card, a logo or a palette whole, and takes out the lines it no longer has", () => {
    const text = `title: T\npalette: light\ncolours: background #000000, surface #111111, text #ffffff, muted #aaaaaa, accent #ff0000, categories #00ff00\nend card: See\nend link: https://example.com\n${STORY}`;
    expect(changed(text, { theme: { palette: "ocean" }, cards: { end: { link: null } } })).toBe(
      `title: T\npalette: ocean, light\nend card: See\n${STORY}`,
    );
    expect(changed(text, { cards: { end: null } })).toContain("\nend card: none\n");
  });

  it("says what a default look has, when a part of it changes", () => {
    const base = config({
      captions: { list: true },
      voice: { speed: 1.5, model: { repo: "o/n", revision: "a".repeat(40) } },
      logo: { light: "logo.svg" },
    });
    const text = `title: T\n${STORY}`;
    const out = changed(
      changed(text, { captions: { step: false }, voice: { model: null } }, base),
      { logo: null },
      base,
    );
    expect(out).toBe(
      `title: T\nvoice: af_heart 1.5\ncaptions: narration, list, size M, top\nlogo: none\n${STORY}`,
    );
    expect(configOf(out, base).voice.model).toBeUndefined();
  });

  it("sets, changes and clears a scene's camera on its title line, beside its other options", () => {
    const text =
      `title: T\nA -> B\n  # The gate  [id gate,colour x]\n- 1\n  show A\n- 2\n- 3\n`.replace(
        ",colour x",
        "",
      );
    const zoomed = changed(text, { camera: { gate: { zoom: 1.5, x: 0, y: 0 } } });
    expect(zoomed).toBe(text.replace("  [id gate]", " [id gate, zoom 1.5]"));
    const moved = changed(zoomed, { camera: { gate: { zoom: 1, x: 0.1 } } });
    expect(moved).toContain("\n  # The gate [id gate, move 0.1 0]\n");
    expect(changed(moved, { camera: null })).toContain("\n  # The gate [id gate]\n");
  });

  it("keeps Windows line ends", () => {
    const text = `title: T\npalette: ocean\n${STORY}`.replaceAll("\n", "\r\n");
    const out = changed(text, { theme: { mode: "dark" }, font: "barlow" });
    expect(out).toBe(text.replace("palette: ocean", "palette: ocean, dark\r\nfont: barlow"));
  });

  it("changes a look line while another line of the text is wrong, also the look line that is", () => {
    const broken = `title: T\npalette: sunsett\n${STORY}- Four\n  shwo A\n`;
    const after = config({ theme: { palette: "ocean" } });
    const out = changeLook(broken, DEFAULT_CONFIG, after);
    expect(out).toEqual({ ok: true, value: broken.replace("sunsett", "ocean, light") });
  });

  it("says why a scene's camera cannot be set: the text does not read, or the scene has no title line", () => {
    const after = config({ camera: { the_gate: { zoom: 2, x: 0, y: 0 } } });
    const broken = changeLook(`${STORY}  shwo A\n`, DEFAULT_CONFIG, after);
    expect(broken.ok ? [] : broken.errors).toEqual([
      { path: "line 10, column 3", message: expect.stringMatching(/^not a step line/) },
    ]);
    const bare = "title: T\nA -> B\n- 1\n  show A\n- 2\n- 3\n";
    const read = parseExplain(bare);
    const id = read.ok ? (read.value.storyboard?.scenes[0]?.id ?? "") : "";
    const untitled = changeLook(
      bare,
      DEFAULT_CONFIG,
      config({ camera: { [id]: { zoom: 2, x: 0, y: 0 } } }),
    );
    expect(untitled.ok ? [] : untitled.errors).toEqual([
      { path: `camera.${id}`, message: expect.stringContaining("# Title") },
    ]);
    // A camera left from a scene that is gone changes nothing, as it draws nothing.
    expect(
      changeLook(bare, DEFAULT_CONFIG, config({ camera: { gone: { zoom: 2, x: 0, y: 0 } } })),
    ).toEqual({
      ok: true,
      value: bare,
    });
  });

  it("makes the text say any config, over any default look, and leaves every other line", () => {
    const parts = fc.subarray(
      Object.keys(DEFAULT_CONFIG).concat("cards", "logo", "follow", "camera", "explainerUrl"),
    );
    fc.assert(
      fc.property(configs, configs, configs, parts, parts, (base, own, next, said, set) => {
        const { camera: _, explainerUrl: _page, ...over } = base;
        const start = parseExplain(`title: T\n${STORY}`);
        if (!start.ok) throw new Error("the story does not read");
        const whole = wholeLook(own) as Record<string, unknown>;
        const look = Object.fromEntries(said.flatMap((k) => (whole[k] ? [[k, whole[k]]] : [])));
        const head = writeExplain({ ...start.value, look }).split("\n\n")[0];
        const text = `${head}\n// kept\n${STORY}`;
        const before = configOf(text, over);
        const after = config({
          ...before,
          ...Object.fromEntries(set.map((k) => [k, next[k as keyof Config]])),
        });
        const out = changeLook(text, before, after);
        if (!out.ok) throw new Error(JSON.stringify(out.errors));
        const settled = (c: Config) => wholeLook({ ...c, camera: c.camera ?? {} });
        expect(settled(configOf(out.value, over))).toEqual(settled(after));
        const story = out.value.slice(out.value.indexOf("// the parts"));
        expect(story.replace(/^# The gate.*$/m, "# The gate")).toBe(STORY.trimStart());
        expect(out.value).toContain("\n// kept\n");
        const again = changeLook(out.value, after, after);
        expect(again).toEqual(out);
      }),
    );
  });
});

describe("removing look lines from a text", () => {
  it("takes out the named lines and those that need them, and nothing else", () => {
    const colours =
      "background #000000, surface #111111, text #ffffff, muted #aaaaaa, accent #ff0000, categories #00ff00";
    const text = `title: T\n// ours\npalette: dark\nColors: ${colours}\ndark colours: ${colours}\nlogo: a.svg\nstart card: Hi\nstart time: 4 s\nfont: inter\n${STORY}`;
    expect(removeLook(text, ["colours", "logo", "start card"])).toBe(
      `title: T\n// ours\npalette: dark\nfont: inter\n${STORY}`,
    );
    expect(removeLook(text, [])).toBe(text);
  });

  it("leaves a node whose name is a look line's word", () => {
    const text = `Logo: document\nLogo -> B\n# S\n- 1\n  show B\n- 2\n- 3\n`;
    expect(removeLook(text, ["logo"])).toBe(text);
  });
});
