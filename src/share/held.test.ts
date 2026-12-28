import { describe, expect, it } from "vitest";
import type { PlannedOverlay } from "../engine/beats/build.ts";
import { fadeOutStart, OVERLAY_TIMING } from "../engine/overlays/tweens.ts";
import type { Step } from "./explainer.ts";
import { heldAt } from "./held.ts";

const STEPS: readonly Step[] = [
  { id: "title", kind: "card", start: 0, end: 2 },
  { id: "a", kind: "beat", scene: "one", start: 2, end: 8 },
  { id: "b", kind: "beat", scene: "one", start: 8, end: 12 },
];
const caption = (beat: string, at: number, until: number): PlannedOverlay => ({
  kind: "step",
  id: `step:${beat}`,
  scene: "one",
  text: "A caption.",
  at,
  until,
});
const callout = (id: string, beat: string, at: number, until: number): PlannedOverlay => ({
  kind: "callout",
  id,
  scene: "one",
  beat,
  node: "app",
  text: "A card.",
  at,
  until,
});
const note = callout("note", "a", 4, 7);
const OVERLAYS = [
  caption("a", 2, 8),
  note,
  caption("b", 8, 12),
  callout("later", "b", 9, 12),
  { kind: "narration", id: "say:a:0", scene: "one", text: "Said.", at: 3, until: 6 } as const,
];
const rest = (t: number) => ({ t, playing: false, until: t });
const play = (t: number, until: number) => ({ t, playing: true, until });
const ids = (held: ReturnType<typeof heldAt>) => held.map((h) => h.id);

describe("what a page keeps on screen at rest (decision 126)", () => {
  it("keeps the step's caption and its callout, though the callout went before the step's end", () => {
    expect(heldAt(OVERLAYS, STEPS, rest(8))).toEqual([
      { id: "step:a", opacity: 1 },
      { id: "note", opacity: 1 },
    ]);
  });

  it("never fades them while the step plays to rest, and leaves their entrance alone", () => {
    expect(heldAt(OVERLAYS, STEPS, play(4.1, 8))).toEqual([]);
    expect(ids(heldAt(OVERLAYS, STEPS, play(fadeOutStart(note), 8)))).toEqual(["note"]);
    expect(ids(heldAt(OVERLAYS, STEPS, play(7.9, 8)))).toEqual(["step:a", "note"]);
  });

  it("keeps them when a step on its way to rest is paused, and lets them fade as the whole plays on", () => {
    const paused = { t: 7.5, playing: false, until: 8 };
    expect(ids(heldAt(OVERLAYS, STEPS, paused))).toEqual(["note"]);
    const half = heldAt(OVERLAYS, STEPS, play(7.5 + OVERLAY_TIMING.exit / 2, 14), paused);
    expect(ids(half)).toEqual(["note"]);
    expect(half[0]?.opacity).toBeCloseTo(0.5);
    // Played on to the same rest, they never went.
    expect(heldAt(OVERLAYS, STEPS, play(7.6, 8), paused)).toEqual([{ id: "note", opacity: 1 }]);
  });

  it("keeps nothing while the page plays on through the step, or is paused doing so", () => {
    expect(heldAt(OVERLAYS, STEPS, play(7.5, 14))).toEqual([]);
    expect(heldAt(OVERLAYS, STEPS, { t: 7.5, playing: false, until: 14 })).toEqual([]);
    expect(heldAt(OVERLAYS, STEPS, rest(7.5))).toEqual([]);
    expect(heldAt(OVERLAYS, STEPS, rest(2))).toEqual([]);
  });

  it("keeps the last step's, where every play stops", () => {
    expect(ids(heldAt(OVERLAYS, STEPS, play(11.95, 14)))).toEqual(["step:b", "later"]);
  });

  it("lets them fade as the page plays on from its rest", () => {
    const soon = 8 + OVERLAY_TIMING.exit / 2;
    const noNext = OVERLAYS.filter((o) => o.id !== "step:b");
    const half = heldAt(noNext, STEPS, play(soon, 12), rest(8));
    expect(ids(half)).toEqual(["step:a", "note"]);
    for (const { opacity } of half) expect(opacity).toBeCloseTo(0.5);
    expect(heldAt(noNext, STEPS, play(8 + OVERLAY_TIMING.exit, 12), rest(8))).toEqual([]);
    expect(heldAt(noNext, STEPS, play(8.1, 12))).toEqual([]);
    // The next step's caption comes up in the same place: the one before makes way at once.
    expect(ids(heldAt(OVERLAYS, STEPS, play(soon, 12), rest(8)))).toEqual(["note"]);
  });

  it("brings back no callout that went before the last came up, which may have its spot", () => {
    const overlays = [
      callout("first", "a", 2.5, 4),
      callout("second", "a", 5, 7),
      callout("third", "a", 6, 8),
    ];
    expect(ids(heldAt(overlays, STEPS, rest(8)))).toEqual(["second", "third"]);
  });
});
