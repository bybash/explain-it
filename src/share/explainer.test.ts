import { describe, expect, it } from "vitest";
import exampleConfig from "../../examples/oauth-login/config.json" with { type: "json" };
import exampleGraph from "../../examples/oauth-login/graph.json" with { type: "json" };
import exampleStoryboard from "../../examples/oauth-login/storyboard.json" with { type: "json" };
import { projectBeats } from "../engine/beats/build.ts";
import { parseConfig } from "../schema/config.ts";
import { orThrow } from "../schema/errors.ts";
import { parseGraph } from "../schema/graph.ts";
import { parseStoryboard } from "../schema/storyboard.ts";
import {
  explainerSteps,
  moved,
  type Playback,
  type Step,
  speakerNote,
  startOf,
  stepFromHash,
  stepIndex,
  stepShare,
  subtitleAt,
  subtitleOpacity,
  transcriptOf,
  voiceSpan,
} from "./explainer.ts";

/** A title card, two beats in one scene, a crossfade, and a beat in the next. */
const STEPS: readonly Step[] = [
  { id: "title", kind: "card", start: 0, end: 2 },
  { id: "a", kind: "beat", scene: "one", start: 2, end: 5 },
  { id: "b", kind: "beat", scene: "one", start: 5, end: 8 },
  { id: "c", kind: "beat", scene: "two", start: 9, end: 12 },
];
const DURATION = 13;
const at = (t: number, playing = false, until = t): Playback => ({ t, playing, until });
const move = (state: Playback, m: Parameters<typeof moved>[1], reducedMotion = false) =>
  moved(state, m, { steps: STEPS, duration: DURATION, reducedMotion });

describe("the steps", () => {
  it("are the cards and the beats, in the order they play", () => {
    const graph = orThrow(parseGraph(exampleGraph), "graph");
    const plan = projectBeats({
      graph,
      storyboard: orThrow(parseStoryboard(exampleStoryboard, graph), "storyboard"),
      config: orThrow(parseConfig(exampleConfig), "config"),
    });
    const steps = explainerSteps(plan);
    expect(steps.map((s) => s.id)).toEqual([
      ...plan.cards.filter((c) => c.start === 0).map((c) => c.id),
      ...plan.beats.map((b) => b.id),
      ...plan.cards.filter((c) => c.start > 0).map((c) => c.id),
    ]);
    expect(steps.filter((s) => s.kind === "beat").map((s) => s.scene)).toEqual(
      plan.beats.map((b) => b.scene),
    );
    for (const [i, step] of steps.entries())
      expect(step.start).toBeGreaterThanOrEqual(steps[i - 1]?.start ?? 0);
  });

  it("names the step at a time: the one playing, or the last one played", () => {
    expect(stepIndex(STEPS, 0)).toBe(0);
    expect(stepIndex(STEPS, 3)).toBe(1);
    // Resting at a step's end, where the next one starts, is still that step.
    expect(stepIndex(STEPS, 5)).toBe(1);
    expect(stepIndex(STEPS, 8.5)).toBe(2);
    expect(stepIndex(STEPS, 13)).toBe(3);
  });

  it("opens on the first step, drawn", () => {
    expect(startOf(STEPS)).toEqual(at(2));
  });
});

describe("moving through them", () => {
  it("plays the next step from where the last one rests, then stops", () => {
    expect(move(at(2), { type: "next" })).toEqual(at(2, true, 5));
    // Paused partway through a step: Next finishes it at once and plays the next.
    expect(move(at(3), { type: "next" })).toEqual(at(5, true, 8));
    // Through the crossfade to the next scene's first beat.
    expect(move(at(8), { type: "next" })).toEqual(at(8, true, 12));
    expect(move(at(12), { type: "next" })).toEqual(at(12));
  });

  it("skips the rest of a step that is playing when Next is pressed again", () => {
    expect(move(at(3, true, 5), { type: "next" })).toEqual(at(5, true, 8));
  });

  it("goes back to the step before, drawn, and stops", () => {
    expect(move(at(8), { type: "prev" })).toEqual(at(5));
    expect(move(at(6, true, 8), { type: "prev" })).toEqual(at(5));
    expect(move(at(2), { type: "prev" })).toEqual(at(2));
  });

  it("jumps to a step by playing it from the step before", () => {
    expect(move(at(12), { type: "jump", to: 2 })).toEqual(at(5, true, 8));
    expect(move(at(12), { type: "jump", to: 0 })).toEqual(at(0, true, 2));
  });

  it("plays to the end, from the start again once there, and pauses", () => {
    expect(move(at(5), { type: "play" })).toEqual(at(5, true, DURATION));
    expect(move(at(DURATION), { type: "play" })).toEqual(at(0, true, DURATION));
    expect(move(at(6, true, 8), { type: "pause" })).toEqual(at(6, false, 8));
  });

  it("moves time on while playing, and stops where it was going", () => {
    expect(move(at(2, true, 5), { type: "tick", seconds: 1 })).toEqual(at(3, true, 5));
    expect(move(at(4.5, true, 5), { type: "tick", seconds: 1 })).toEqual(at(5));
    expect(move(at(4), { type: "tick", seconds: 1 })).toEqual(at(4));
  });

  it("rests on the last step, drawn, rather than on the empty stage a video without a closing card fades to", () => {
    expect(move(at(11.5, true, DURATION), { type: "tick", seconds: 1 })).toEqual(at(12));
  });

  it("goes straight to each step's end when motion is reduced, Play too", () => {
    expect(move(at(2), { type: "next" }, true)).toEqual(at(5));
    expect(move(at(12), { type: "jump", to: 1 }, true)).toEqual(at(5));
    expect(move(at(5), { type: "play" }, true)).toEqual(at(8));
  });

  it("steps from the step on screen while the whole video plays", () => {
    // Playing to the end, partway through the second beat.
    expect(move(at(6, true, DURATION), { type: "next" })).toEqual(at(8, true, 12));
    expect(move(at(6, true, DURATION), { type: "prev" })).toEqual(at(5));
  });

  it("plays from the start again once the last step has played, before the video's very end", () => {
    expect(move(at(12), { type: "play" })).toEqual(at(0, true, DURATION));
  });
});

describe("the subtitle", () => {
  it("keeps cards silent when their ID is also an authored beat ID", () => {
    const steps: Step[] = [
      { id: "end", kind: "beat", scene: "checkout", start: 0, end: 4 },
      { id: "end", kind: "card", start: 4.5, end: 6 },
    ];
    const cues = [{ beat: "end", text: "Payment accepted.", start: 1, end: 3 }];
    expect(subtitleAt(cues, steps, 4)).toBe("Payment accepted.");
    expect(subtitleAt(cues, steps, 6)).toBeUndefined();
  });

  const cues = [
    { beat: "a", text: "First line.", start: 2.2, end: 3.5 },
    { beat: "a", text: "Second line.", start: 3.6, end: 4.8 },
    { beat: "c", text: "Next scene.", start: 9.2, end: 11 },
  ];

  it("is the line being said", () => {
    expect(subtitleAt(cues, STEPS, 3)).toBe("First line.");
    expect(subtitleAt(cues, STEPS, 10)).toBe("Next scene.");
  });

  it("shows every line the step has said once it rests, and nothing for a step with none", () => {
    expect(subtitleAt(cues, STEPS, 3.55)).toBe("First line.");
    expect(subtitleAt(cues, STEPS, 5)).toBe("First line. Second line.");
    expect(subtitleAt(cues, STEPS, 12)).toBe("Next scene.");
    expect(subtitleAt(cues, STEPS, 8)).toBeUndefined();
    expect(subtitleAt(cues, STEPS, 2)).toBeUndefined();
  });
});

describe("the subtitle's opacity", () => {
  const closed: readonly Step[] = [...STEPS, { id: "end", kind: "card", start: 13, end: 16 }];

  it("goes as the last beat ends, before the closing card has faded in", () => {
    expect(subtitleOpacity(closed, 12)).toBe(1);
    expect(subtitleOpacity(closed, 12.1)).toBeCloseTo(0.5);
    expect(subtitleOpacity(closed, 12.2)).toBeCloseTo(0);
    expect(subtitleOpacity(closed, 12.9)).toBe(0);
  });

  it("stays through a crossfade between scenes, and at rest on the last step", () => {
    expect(subtitleOpacity(closed, 8.5)).toBe(1);
    expect(subtitleOpacity(STEPS, 12)).toBe(1);
  });
});

describe("a link to a step", () => {
  it("names it from 1 in the address's hash", () => {
    expect(stepFromHash("#step=2", STEPS)).toBe(1);
    expect(stepFromHash("#step=4", STEPS)).toBe(3);
    for (const hash of ["", "#step=0", "#step=5", "#step=two", "#other=1"])
      expect(stepFromHash(hash, STEPS)).toBeUndefined();
  });
});

describe("the transcript", () => {
  it("lists each step with its scene's title where a scene starts, its caption and what is said", () => {
    const storyboard = {
      version: 1 as const,
      scenes: [
        {
          id: "one",
          title: "Sign in",
          nodes: [],
          beats: [
            { id: "a", caption: "The user signs in", say: "First line.", actions: [] },
            { id: "b", caption: "The app checks", actions: [] },
          ],
        },
        {
          id: "two",
          title: "Tokens",
          nodes: [],
          beats: [{ id: "c", caption: "A token comes back", actions: [] }],
        },
      ],
    };
    const cards = { title: { title: "Signing in" } };
    expect(transcriptOf(STEPS, storyboard, cards)).toEqual([
      { caption: "Signing in" },
      { scene: "Sign in", caption: "The user signs in", say: "First line." },
      { caption: "The app checks" },
      { scene: "Tokens", caption: "A token comes back" },
    ]);
  });
});

describe("the voice", () => {
  const span = (
    before: Playback,
    after: Playback,
    reducedMotion = false,
    m: Parameters<typeof moved>[1] = { type: "next" },
  ) => voiceSpan(before, after, m, { steps: STEPS, duration: DURATION, reducedMotion });

  it("plays what the clock plays, and nothing at rest", () => {
    expect(span(at(2), at(2, true, 5))).toEqual({ from: 2, to: 5 });
    expect(span(at(5), at(5, true, DURATION))).toEqual({ from: 5, to: DURATION });
    expect(span(at(8), at(5))).toBeUndefined();
    expect(span(at(6, true, 8), at(6, false, 8))).toBeUndefined();
  });

  it("says a step shown drawn, with less motion, wherever it is, but not on Back", () => {
    expect(span(at(2), at(5), true)).toEqual({ from: 2, to: 5 });
    // Through the crossfade, as the step plays from where the one before rests.
    expect(span(at(5), at(12), true)).toEqual({ from: 8, to: 12 });
    // A step chosen in the transcript, before the one on screen, is said too.
    expect(span(at(12), at(5), true, { type: "jump", to: 1 })).toEqual({ from: 2, to: 5 });
    expect(span(at(8), at(5), true, { type: "prev" })).toBeUndefined();
    expect(span(at(5), at(5), true)).toBeUndefined();
  });

  it("says the current step again when explicitly replayed with less motion", () => {
    const settled = at(5);
    const replay = { type: "jump", to: 1 } as const;
    const replayed = move(settled, replay, true);
    expect(replayed).toEqual(settled);
    expect(span(settled, replayed, true, replay)).toEqual({ from: 2, to: 5 });
    expect(span(at(12), at(12), true, { type: "next" })).toBeUndefined();
    expect(span(at(12), at(12), true, { type: "play" })).toBeUndefined();
  });
});

describe("speakerNote", () => {
  const lines = [
    { caption: "Title" },
    { scene: "Signing in", caption: "The user signs in.", say: "The user opens the app." },
    { caption: "The app asks for a code." },
    { scene: "Tokens", caption: "Tokens come back.", say: "Tokens come back." },
  ];

  it("gives the step's count, its scene, what to say, and the next step's caption", () => {
    expect(speakerNote(lines, 2)).toEqual({
      count: "3 / 4",
      scene: "Signing in",
      caption: "The app asks for a code.",
      next: "Tokens come back.",
    });
    expect(speakerNote(lines, 1)).toEqual({
      count: "2 / 4",
      scene: "Signing in",
      caption: "The user signs in.",
      say: "The user opens the app.",
      next: "The app asks for a code.",
    });
  });

  it("has no scene before the first and no next step after the last", () => {
    expect(speakerNote(lines, 0)).toEqual({
      count: "1 / 4",
      caption: "Title",
      next: "The user signs in.",
    });
    expect(speakerNote(lines, 3)).toEqual({
      count: "4 / 4",
      scene: "Tokens",
      caption: "Tokens come back.",
      say: "Tokens come back.",
    });
  });
});

describe("stepShare (12.9)", () => {
  it("is how much of a step has played: none at its start, all from its end on, the rest in between", () => {
    const [, a] = STEPS;
    if (!a) throw new Error("no step");
    expect(stepShare(a, 2)).toBe(0);
    expect(stepShare(a, 3.5)).toBe(0.5);
    expect(stepShare(a, 5)).toBe(1);
    // Resting past its end, in a crossfade to the next scene, it stays full.
    expect(stepShare(a, 5.5)).toBe(1);
    expect(stepShare(a, 1)).toBe(0);
  });

  it("is full for a step with no length", () => {
    expect(stepShare({ id: "x", kind: "card", start: 4, end: 4 }, 4)).toBe(1);
  });
});
