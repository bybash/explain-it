import { describe, expect, it } from "vitest";
import type { Storyboard } from "../schema/storyboard.ts";
import { addedBeat, askedOf, pickOf, problemsAt, withoutBeat } from "./script-pick.ts";

const beat = (id: string) => ({ id, caption: id, actions: [] });
const script: Storyboard = {
  version: 1,
  scenes: [
    { id: "one", title: "One", nodes: [], beats: [beat("a"), beat("b")] },
    { id: "two", title: "Two", nodes: [], beats: [beat("c")] },
  ],
} as Storyboard;

describe("what the Script gate's editor shows", () => {
  it("is the beat, the scene or the story asked for", () => {
    expect(pickOf(script, { kind: "beat", id: "c" })).toEqual({ kind: "beat", scene: 1, beat: 0 });
    expect(pickOf(script, { kind: "scene", id: "two" })).toEqual({ kind: "scene", scene: 1 });
    expect(pickOf(script, { kind: "story" })).toEqual({ kind: "story" });
  });

  it("is the first beat when nothing is asked for, or what was asked for is gone", () => {
    const first = { kind: "beat", scene: 0, beat: 0 };
    expect(pickOf(script, undefined)).toEqual(first);
    expect(pickOf(script, { kind: "beat", id: "removed" })).toEqual(first);
    expect(pickOf(script, { kind: "scene", id: "removed" })).toEqual(first);
  });

  it("starts at a beat the graph has outdated, as that is the one to look at", () => {
    expect(pickOf(script, undefined, new Set(["c"]))).toEqual({ kind: "beat", scene: 1, beat: 0 });
  });

  it("is the story while there is no script, or no beat in it", () => {
    expect(pickOf(null, { kind: "beat", id: "a" })).toEqual({ kind: "story" });
    const empty = { ...script, scenes: [{ ...script.scenes[0], beats: [] }] } as Storyboard;
    expect(pickOf(empty, undefined)).toEqual({ kind: "story" });
  });
});

describe("the script's problems", () => {
  const problems = problemsAt([
    { path: "scenes[1].beats[0].caption", message: "too long" },
    { path: "scenes[1].beats[0]", message: "names nothing" },
    { path: "scenes[0].title", message: "missing" },
    { path: "scenes", message: "too many" },
  ]);

  it("are said where they are: at a beat, a scene, or the whole script", () => {
    expect(problems.beat(1, 0)).toEqual(["caption: too long", "names nothing"]);
    expect(problems.scene(0)).toEqual(["title: missing"]);
    expect(problems.whole).toEqual(["scenes: too many"]);
    expect(problems.beat(0, 0)).toEqual([]);
  });

  it("name the first place to put right, in the script's order", () => {
    expect(problems.first).toEqual({ kind: "scene", scene: 0 });
    expect(problemsAt([]).first).toBeUndefined();
  });
});

describe("what is opened after a change to the script", () => {
  const more = {
    ...script,
    scenes: script.scenes.map((s) =>
      s.id === "two" ? { ...s, beats: [...s.beats, beat("d")] } : s,
    ),
  } as Storyboard;

  it("is the beat added", () => {
    expect(addedBeat(script, more)).toEqual({ kind: "beat", id: "d" });
    expect(addedBeat(null, script)).toEqual({ kind: "beat", id: "a" });
    expect(addedBeat(script, script)).toBeUndefined();
  });

  it("is the beat after one removed, the one before at the end, and the scene once it is empty", () => {
    expect(withoutBeat(script, 0, 0).next).toEqual({ kind: "beat", id: "b" });
    expect(withoutBeat(script, 0, 1).next).toEqual({ kind: "beat", id: "a" });
    const { script: left, next } = withoutBeat(script, 1, 0);
    expect(next).toEqual({ kind: "scene", id: "two" });
    expect(left.scenes[1]?.beats).toEqual([]);
  });

  it("is asked for by its id, so it stays open when it moves", () => {
    expect(askedOf(script, { kind: "beat", scene: 0, beat: 1 })).toEqual({ kind: "beat", id: "b" });
    expect(askedOf(script, { kind: "scene", scene: 1 })).toEqual({ kind: "scene", id: "two" });
    expect(askedOf(script, { kind: "story" })).toEqual({ kind: "story" });
  });
});
