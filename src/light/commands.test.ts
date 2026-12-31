import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { textFromPayload } from "../share/link.ts";
import { lightCommand } from "./commands.ts";
import { isLight } from "./is-light.ts";
import { opener } from "./opener.ts";

const STORY = `// A comment of mine.
title: Paying </script><b>
# Paying
- The shopper pays.
  Shopper -> Shop: pays
- The shop charges the card.
  Shop -> Bank: charge
- The card is charged.
`;

let dir = "";
let out: string[] = [];
let err: string[] = [];
let opened: string[] = [];
const run = (argv: readonly string[], env: Record<string, string> = {}) =>
  lightCommand(argv, {
    env,
    pagesDir: join(dir, "pages"),
    playerScript: join(dir, "player.js"),
    cwd: dir,
    ask: async () => undefined,
    log: (line) => out.push(line),
    error: (line) => err.push(line),
    open: (target) => opened.push(target),
  });
const file = (name: string, text: string) => {
  writeFileSync(join(dir, name), text);
  return join(dir, name);
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "explain-it-light-"));
  writeFileSync(join(dir, "player.js"), "/* the player, with </script> in it and a $& */");
  [out, err, opened] = [[], [], []];
});

describe("which commands need no app", () => {
  it.each([
    [["check", "a.explain"], true],
    [["check", "A.EXPLAIN"], true],
    [["play", "a.explain"], true],
    [["play"], true],
    [["link", "a.explain"], true],
    [["init"], true],
    [["--help"], true],
    [["check", "--help"], true],
    [["render", "--help"], false],
    [["check", "projects/checkout"], false],
    [["render", "projects/checkout"], false],
    [["import", "a.explain"], false],
    [[], false],
    [["start"], false],
  ])("%j: %s", (argv, light) => {
    expect(isLight(argv)).toBe(light);
  });
});

describe("openexplain check <file.explain>", () => {
  it("says what a good file holds", async () => {
    const good = file("pay.explain", STORY);
    expect(await run(["check", good])).toBe(0);
    expect(out).toEqual([`${good}: ok (3 parts, 1 scene, 3 steps)`]);
  });

  it("names each mistake by its line, and fails when any file has one", async () => {
    const good = file("pay.explain", STORY);
    const bad = file("bad.explain", STORY.replace("Shop -> Bank: charge", "charge the bank"));
    expect(await run(["check", bad, good])).toBe(1);
    expect(err[0]).toContain(`${bad}: line 7, column 3: not a step line`);
    expect(out).toHaveLength(1);
  });

  it("takes a parts-only file as good, and says there is nothing to play yet", async () => {
    expect(await run(["check", file("parts.explain", "Shop: service\n")])).toBe(0);
    expect(out[0]).toContain("no scene yet, so nothing to play");
  });

  it("answers --help with the usage", async () => {
    expect(await run(["check", "--help"])).toBe(0);
    expect(out[0]).toContain("openexplain play");
  });

  it.each([
    ["no file", ["check"], 2],
    ["a file that is not there", ["check", "/nowhere/a.explain"], 1],
    ["an option it does not know", ["check", "a.explain", "--fast"], 2],
  ])("%s", async (_, argv, code) => {
    expect(await run(argv)).toBe(code);
    expect(err.length).toBeGreaterThan(0);
  });

  it("refuses a file past the size a link may open to", async () => {
    expect(await run(["check", file("big.explain", `// ${"x".repeat(300_000)}\n${STORY}`)])).toBe(
      1,
    );
    expect(err[0]).toContain("256 KB");
  });
});

describe("openexplain play <file.explain>", () => {
  const page = () => readFileSync(out.at(-1) ?? "", "utf8");

  it("writes one page that holds the player and the story, and opens it", async () => {
    expect(await run(["play", file("pay.explain", STORY)])).toBe(0);
    expect(opened).toEqual(out);
    // Nothing in the player or the story may end its script early, or be read as HTML.
    expect(page().match(/<\/script>/g)).toHaveLength(2);
    expect(page()).toContain("<title>Paying &#60;/script&#62;&#60;b&#62;</title>");
    expect(page()).toContain("and a $& */");
    expect(page()).not.toMatch(/(?:src|href)=/);
  });

  it("writes the same page again for the same file, and another for one of the same name", async () => {
    mkdirSync(join(dir, "other"));
    await run(["play", file("pay.explain", STORY)]);
    await run(["play", join(dir, "pay.explain")]);
    await run(["play", file("other/pay.explain", STORY)]);
    expect(out[0]).toBe(out[1]);
    expect(out[2]).not.toBe(out[0]);
  });

  it("puts the page where --out says, and leaves the browser alone with --no-open", async () => {
    const to = join(dir, "page.html");
    expect(await run(["play", file("pay.explain", STORY), "--out", to, "--no-open"])).toBe(0);
    expect(out).toEqual([to]);
    expect(opened).toEqual([]);
  });

  it("never writes over the story, or over a file that is not a page", async () => {
    const story = file("pay.explain", STORY);
    expect(await run(["play", story, "--out", story])).toBe(2);
    expect(readFileSync(story, "utf8")).toBe(STORY);
    expect(await run(["play", story, "--out", file("notes.md", "mine")])).toBe(2);
  });

  it("says when the page cannot be written there", async () => {
    const story = file("pay.explain", STORY);
    expect(await run(["play", story, "--out", dir])).toBe(1);
    expect(await run(["play", story, "--out", join(story, "page.html")])).toBe(1);
    expect(err.join("\n").match(/cannot be written/g)).toHaveLength(2);
    expect(await run(["play", story, "--out", ""])).toBe(2);
    expect(opened).toEqual([]);
  });

  it("says what is wrong instead of opening a page that cannot play", async () => {
    expect(await run(["play", file("parts.explain", "Shop: service\n")])).toBe(1);
    expect(err[0]).toContain("no scene");
    expect(opened).toEqual([]);
  });

  it("says which of its look the page does not show", async () => {
    const story = `font: manrope\nlogo: logo.svg\n${STORY.replace(/^title.*\n/m, "")}`;
    expect(await run(["play", file("look.explain", story)])).toBe(0);
    expect(err.join("\n")).toMatch(/manrope[\s\S]*logo\.svg/);
  });
});

describe("opening the browser", () => {
  it.each(["darwin", "win32", "linux"])(
    "hands the address over as it is, with no shell: %s",
    (os) => {
      const target = "/tmp/a b & c.html";
      expect(opener(os, target).args.at(-1)).toBe(target);
      expect(opener(os, target).file).not.toMatch(/cmd|sh/);
    },
  );
});

describe("openexplain link <file.explain>", () => {
  it("prints only a link that carries the whole file, and says who can read it", async () => {
    expect(await run(["link", file("pay.explain", STORY)])).toBe(0);
    const [address = "", payload = ""] = (out[0] ?? "").split("#/make?explain=");
    expect(address).toBe("https://app.explain-it.dev/watch");
    expect(await textFromPayload(payload)).toEqual({ ok: true, value: STORY });
    expect(out).toHaveLength(1);
    expect(err.join(" ")).toMatch(/comments/);
  });

  it("points at another app when EXPLAIN_IT_APP_URL names one", async () => {
    await run(["link", file("pay.explain", STORY)], { EXPLAIN_IT_APP_URL: "https://x.test/" });
    expect(out[0]).toMatch(/^https:\/\/x\.test\/#\/make\?explain=/);
  });

  it("makes no link for a file that does not read", async () => {
    expect(await run(["link", file("bad.explain", "nonsense\n")])).toBe(1);
    expect(out).toEqual([]);
  });
});
