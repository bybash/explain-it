import { describe, expect, it } from "vitest";
import configJson from "../../examples/oauth-login/config.json" with { type: "json" };
import graphJson from "../../examples/oauth-login/graph.json" with { type: "json" };
import storyboardJson from "../../examples/oauth-login/storyboard.json" with { type: "json" };
import { projectBeats } from "../engine/beats/build.ts";
import { parseConfig } from "../schema/config.ts";
import { orThrow } from "../schema/errors.ts";
import { parseGraph } from "../schema/graph.ts";
import { LENGTH_LIMITS, NARRATION_STYLES, type NarrationStyle } from "../schema/story.ts";
import type { Beat, Storyboard } from "../schema/storyboard.ts";
import { scriptProblems, storyWarnings, subjectWarnings } from "./story.ts";

const graph = orThrow(parseGraph(graphJson), "graph.json");
const config = orThrow(parseConfig(configJson), "config.json");
const example = orThrow(
  (await import("../schema/storyboard.ts")).parseStoryboard(storyboardJson, graph),
  "storyboard.json",
);
const warnings = (storyboard: Storyboard) =>
  storyWarnings(projectBeats({ storyboard, graph, config }), storyboard);

/** The example with each beat changed by `change`, by its place in the whole script. */
const changed = (change: (beat: Beat, i: number, count: number) => Beat): Storyboard => {
  const count = example.scenes.flatMap((s) => s.beats).length;
  let i = 0;
  return {
    ...example,
    scenes: example.scenes.map((s) => ({ ...s, beats: s.beats.map((b) => change(b, i++, count)) })),
  };
};

describe("storyWarnings", () => {
  it("finds nothing in the example", () => {
    expect(warnings(example)).toEqual([]);
  });

  it("catches a first beat with no narration, or one too long for a hook", () => {
    const opening = example.scenes[0]?.beats[0];
    if (!opening) throw new Error("the example has no beat");
    const { say: _, ...silent } = opening;
    const quiet = changed((b, i) => (i === 0 ? silent : b));
    expect(warnings(quiet).map((w) => w.check)).toContain("hook");
    const long = changed((b, i) =>
      i === 0
        ? {
            ...b,
            say: "A user opens the app on their phone, taps Sign in, and waits while the app gets ready to send them to the provider.",
          }
        : b,
    );
    expect(warnings(long)).toContainEqual(
      expect.objectContaining({ check: "hook", beat: "start" }),
    );
  });

  it("catches a script that ends on another step, not on the outcome", () => {
    const lastFlow = example.scenes[0]?.beats.find((b) => b.actions.some((a) => a.type === "flow"));
    const flow = lastFlow?.actions.find((a) => a.type === "flow");
    const endsMidway = changed((b, i, count) =>
      i === count - 1 && flow ? { ...b, actions: [...b.actions, flow] } : b,
    );
    expect(warnings(endsMidway)).toContainEqual(
      expect.objectContaining({ check: "outcome", beat: "done" }),
    );
  });

  it("catches a narrated beat that does more than one thing", () => {
    const busy = changed((b, i) =>
      i === 2 ? { ...b, say: "First this. Then that. And then one more thing." } : b,
    );
    expect(warnings(busy)).toContainEqual(
      expect.objectContaining({ check: "one-thing", beat: "consent" }),
    );
  });

  it("counts flows that play together as one thing (decision 121)", () => {
    const three = (together: { together?: true }) =>
      changed((b, i) =>
        i === 2
          ? {
              ...b,
              actions: [
                { type: "flow", edge: "authorize" },
                { type: "flow", edge: "code", ...together },
                { type: "flow", edge: "callback", ...together },
              ],
            }
          : b,
      );
    const oneThing = (storyboard: Storyboard) =>
      warnings(storyboard).filter((w) => w.check === "one-thing");
    expect(oneThing(three({}))).toMatchObject([{ beat: "consent" }]);
    expect(oneThing(three({ together: true }))).toEqual([]);
  });

  it("catches more starting at once than can be followed, in a beat with no narration too", () => {
    const at = (count: number) =>
      changed((b, i) => {
        const { say: _, ...rest } = b;
        const badge = { type: "badge", node: "user", text: "x", tone: "info" } as const;
        return i === 2
          ? {
              ...rest,
              actions: Array.from({ length: count }, () => ({ ...badge, together: true as const })),
            }
          : b;
      });
    const said = (storyboard: Storyboard) =>
      warnings(storyboard).filter((w) => w.check === "one-thing");
    expect(said(at(4))).toEqual([]);
    expect(said(at(5))).toMatchObject([
      { beat: "consent", message: expect.stringContaining("5 actions start together") },
    ]);
  });

  it("catches two fades at one moment, where only the last shows", () => {
    const fades = (together: { together?: true }) =>
      changed((b, i) => {
        const except = ["user"];
        return i === 2
          ? {
              ...b,
              actions: [
                { type: "dim", except },
                { type: "dim", except, ...together },
              ],
            }
          : b;
      });
    const said = (storyboard: Storyboard) =>
      warnings(storyboard).filter((w) => w.check === "one-thing");
    expect(said(fades({}))).toEqual([]);
    expect(said(fades({ together: true }))).toMatchObject([
      { beat: "consent", message: expect.stringContaining("only the last") },
    ]);
  });

  it("catches a video too short to explain, or too long to be watched", () => {
    const short: Storyboard = {
      ...example,
      scenes: [
        {
          ...(example.scenes[0] as Storyboard["scenes"][number]),
          beats: example.scenes[0]?.beats.slice(0, 3) ?? [],
        },
      ],
    };
    expect(warnings(short)).toContainEqual(expect.objectContaining({ check: "length" }));
  });
});

describe("storyWarnings: a narration style (decision 124)", () => {
  const plan = projectBeats({ storyboard: example, graph, config });
  const lengthAt = (duration: number, style?: NarrationStyle) =>
    storyWarnings({ ...plan, duration }, example, style).find((w) => w.check === "length")?.message;

  it("takes the length from the style", () => {
    for (const { id, label, seconds } of NARRATION_STYLES) {
      expect(lengthAt(seconds.min, id), id).toBeUndefined();
      expect(lengthAt(seconds.max, id), id).toBeUndefined();
      expect(lengthAt(seconds.max + 1, id), id).toContain(
        `the ${label} style is best kept to ${seconds.min} to ${seconds.max} s`,
      );
    }
    expect(lengthAt(100)).toMatch(/it is best kept to 45 to 90 s$/);
  });

  it("says never to go under 30 s or over 3 minutes, and no style does", () => {
    expect(lengthAt(29, "technical")).toMatch(/never make one under 30 s or over 180 s/);
    expect(lengthAt(181, "story")).toMatch(/never make one under 30 s or over 180 s/);
    expect(lengthAt(61, "technical")).not.toMatch(/never/);
    for (const { seconds } of NARRATION_STYLES) {
      expect(seconds.min).toBeGreaterThanOrEqual(LENGTH_LIMITS.min);
      expect(seconds.max).toBeLessThanOrEqual(LENGTH_LIMITS.max);
    }
  });

  it("lets a line of a story have a third sentence", () => {
    const three = changed((b, i) =>
      i === 1 ? { ...b, say: "The app asks. It waits. It hears." } : b,
    );
    const found = (style?: NarrationStyle) =>
      storyWarnings(projectBeats({ storyboard: three, graph, config }), three, style).filter(
        (w) => w.check === "one-thing" && /3 sentences/.test(w.message),
      );
    expect(found()).toHaveLength(1);
    expect(found("story")).toEqual([]);
  });
});

describe("storyWarnings: a vertical video (decision 068)", () => {
  const vertical = { ...config, output: { ...config.output, format: "vertical" as const } };
  const planFor = (storyboard: Storyboard) => projectBeats({ storyboard, graph, config: vertical });

  it("wants the hook within 4 s, and the video within 30 to 60 s", () => {
    const plan = planFor(example);
    const found = storyWarnings(plan, example);
    expect(plan.duration).toBeGreaterThan(60);
    expect(found).toContainEqual(
      expect.objectContaining({
        check: "length",
        message: expect.stringMatching(/best kept to 30 to 60 s$/),
      }),
    );
    const hook = storyWarnings(
      { ...plan, beats: plan.beats.map((b, i) => (i === 0 ? { ...b, end: b.start + 4.5 } : b)) },
      example,
    );
    expect(hook).toContainEqual(
      expect.objectContaining({ check: "hook", message: expect.stringMatching(/within 4 s$/) }),
    );
  });

  it("says a video past 180 s is not shown as a Short", () => {
    const plan = planFor(example);
    expect(storyWarnings({ ...plan, duration: 200 }, example)).toContainEqual(
      expect.objectContaining({
        check: "length",
        message: expect.stringMatching(/as a Short only up to 180 s/),
      }),
    );
  });
});

describe("subjectWarnings: the narration names what its beat shows (16.3)", () => {
  const unnamed = (storyboard: Storyboard) =>
    subjectWarnings(projectBeats({ storyboard, graph, config }), storyboard, graph);
  const saying = (id: string, say: string) => changed((b) => (b.id === id ? { ...b, say } : b));

  it("hears 'the app' for the Web app, so every beat of the example names what it shows", () => {
    expect(unnamed(example)).toEqual([]);
  });

  it("is one of the things a drafted script is sent back for, by its place", () => {
    const swap = saying("swap", "Then the cache takes over, and nobody waits.");
    const [scene, beat] = swap.scenes.flatMap((s, i) =>
      s.beats.flatMap((b, j) => (b.id === "swap" ? [[i, j]] : [])),
    )[0] ?? [-1, -1];
    const problems = (storyboard: Storyboard) =>
      scriptProblems(projectBeats({ storyboard, graph, config }), storyboard, graph);
    expect(problems(example)).toEqual([]);
    expect(problems(swap)).toContainEqual({
      path: `scenes[${scene}].beats[${beat}]`,
      message: expect.stringMatching(/does not name what the beat shows \(.*Web app.*\)/),
    });
  });

  it("warns on a beat that talks about something it does not show", () => {
    // The swap flows between the Web app and the Identity provider.
    expect(unnamed(saying("swap", "Then the cache takes over, and nobody waits."))).toContainEqual(
      expect.objectContaining({
        check: "names-subject",
        beat: "swap",
        message: expect.stringMatching(/Web app.*Identity provider/),
      }),
    );
  });

  it("hears a name in any case, plural or possessive, but only as whole words", () => {
    const swap = (say: string) => unnamed(saying("swap", say)).filter((w) => w.beat === "swap");
    expect(swap("Both PROVIDERS' servers agree.")).toEqual([]);
    expect(swap("The happy path goes on.")).toHaveLength(1);
  });

  it("hears possessives and names in scripts written without spaces or with combining accents", () => {
    const named = (label: string, say: string) => {
      const relabelled = {
        ...graph,
        nodes: graph.nodes.map((n) => (n.id === "idp" ? { ...n, label } : n)),
      };
      const board = saying("consent", say);
      return subjectWarnings(
        projectBeats({ storyboard: board, graph: relabelled, config }),
        board,
        relabelled,
      ).every((w) => w.beat !== "consent");
    };
    expect(named("Identity provider", "The provider's page asks.")).toBe(true);
    expect(named("S", "The app's page asks.")).toBe(false);
    expect(named("数据库", "用户登录数据库很快。")).toBe(true);
    expect(named("Café", "The cafe\u0301 opens.".normalize("NFD"))).toBe(true);
    // A name with no letters cannot be said, so it is not asked for.
    expect(named("🔒", "The user signs in there.")).toBe(true);
  });

  it("leaves out the opening beat, a hook, and beats that say nothing", () => {
    const hook = saying("start", "Where does a password go?");
    expect(unnamed(hook).map((w) => w.beat)).not.toContain("start");
    const quiet = changed((b) => {
      if (b.id !== "swap") return b;
      const { say: _, ...silent } = b;
      return silent;
    });
    expect(unnamed(quiet).map((w) => w.beat)).not.toContain("swap");
  });
});
