import fc from "fast-check";
import { describe, expect, it } from "vitest";
import graphJson from "../../../examples/oauth-login/graph.json" with { type: "json" };
import storyboardJson from "../../../examples/oauth-login/storyboard.json" with { type: "json" };
import { DEFAULT_CONFIG, PACE_TIMINGS, PACES } from "../../schema/config.ts";
import { formatErrors, type Validated } from "../../schema/errors.ts";
import { parseGraph } from "../../schema/graph.ts";
import { parseStoryboard } from "../../schema/storyboard.ts";
import { EDGE_TIMING, edgeTarget } from "../edges/flow.ts";
import { dimOpacity, NODE_TIMING, nodeTarget, QUIET, zoneTarget } from "../iso/tweens.ts";
import { overlayTarget } from "../overlays/tweens.ts";
import { timeline } from "../timeline.ts";
import {
  type BeatPlan,
  beatOptions,
  buildBeats,
  cardTarget,
  SCENE_TIMING,
  sceneTarget,
  scoped,
} from "./build.ts";
import dimFocusFixture from "./dim-focus.fixture.json" with { type: "json" };
import { calloutReadingTime, estimateNarration, LEAD_IN } from "./timing.ts";

const unwrap = <T>(result: Validated<T>): T => {
  if (!result.ok) throw new Error(formatErrors(result.errors).join("\n"));
  return result.value;
};

const graph = unwrap(parseGraph(graphJson));
const storyboard = unwrap(parseStoryboard(storyboardJson, graph));
const { transition, tail } = SCENE_TIMING;

const seeker = (plan: BeatPlan) => {
  const tl = plan.tweens.reduce((b, t) => b.add(t), timeline()).build();
  return (t: number, target: string) => tl.seek(t)[target] ?? {};
};

const spanOf = <T extends { readonly id: string }>(spans: readonly T[], id: string): T => {
  const span = spans.find((s) => s.id === id);
  if (!span) throw new Error(`no span "${id}"`);
  return span;
};

describe("buildBeats: spans", () => {
  it("times each beat from its narration and actions, one after another", () => {
    const plan = buildBeats(storyboard, graph);
    // "A user opens the app and clicks Sign in." is 9 words: 3.6 s, after the
    // 0.3 s lead-in and before the relaxed pace's 1 s pause.
    expect(spanOf(plan.beats, "start")).toMatchObject({
      start: 0,
      end: expect.closeTo(4.9),
      scene: "sign_in",
    });
    const sceneOne = plan.beats.filter((b) => b.scene === "sign_in");
    for (const [i, beat] of sceneOne.entries())
      expect(beat.start).toBeCloseTo(sceneOne[i - 1]?.end ?? 0);
  });

  it("follows measured narration, longer or shorter than the estimate", () => {
    const longer = buildBeats(storyboard, graph, { narration: { start: 6 } });
    expect(spanOf(longer.beats, "start").end).toBeCloseTo(LEAD_IN + 6 + 1);
    // Shorter than its two appears and a flow (3.2 s): the beat waits for them at normal speed.
    const shorter = buildBeats(storyboard, graph, { narration: { start: 2.5 } });
    expect(spanOf(shorter.beats, "start").end).toBeCloseTo(LEAD_IN + 3.2 + 1);
  });

  it("takes its pace and whether the voice speaks from the project's config", () => {
    const brisk = buildBeats(
      storyboard,
      graph,
      beatOptions({ ...DEFAULT_CONFIG, pacing: "brisk" }),
    );
    expect(spanOf(brisk.beats, "start").end).toBeCloseTo(
      LEAD_IN + 3.6 + PACE_TIMINGS.brisk.pauseAfter,
    );
    const silent = buildBeats(
      storyboard,
      graph,
      beatOptions({ ...DEFAULT_CONFIG, voice: { ...DEFAULT_CONFIG.voice, enabled: false } }),
    );
    // Read, not spoken: 40 characters at 15 a second, so its 3.2 s of actions set the beat.
    expect(spanOf(silent.beats, "start").end).toBeCloseTo(LEAD_IN + 3.2 + 1);
    const long = buildBeats(storyboard, graph, {
      ...beatOptions({ ...DEFAULT_CONFIG, voice: { ...DEFAULT_CONFIG.voice, enabled: false } }),
      narration: { start: 9 },
    });
    // A measured length means nothing without a voice.
    expect(spanOf(long.beats, "start").end).toBeCloseTo(LEAD_IN + 3.2 + 1);
  });

  it("starts the next scene after a transition, and ends on a short hold of the empty background", () => {
    const plan = buildBeats(storyboard, graph);
    const [first, second] = plan.scenes;
    if (!first || !second) throw new Error("the example has two scenes");
    expect(first).toMatchObject({ id: "sign_in", index: 0, start: 0 });
    expect(first.end).toBeCloseTo(spanOf(plan.beats, "callback").end);
    expect(second.start).toBeCloseTo(first.end + transition);
    expect(spanOf(plan.beats, "swap").start).toBeCloseTo(second.start);
    expect(plan.duration).toBeCloseTo(second.end + transition + tail);
  });

  it("lists each scene's nodes, and the edges it flows in the order they first flow", () => {
    const [first] = buildBeats(storyboard, graph).scenes;
    expect(first?.nodes).toEqual(["user", "browser", "app", "idp"]);
    expect(first?.edges).toEqual(["click", "login", "authorize", "code", "callback"]);
  });

  it("labels a flowed edge with the flow's own label where it has one", () => {
    const relabelled = {
      ...storyboard,
      scenes: storyboard.scenes.map((scene, i) =>
        i > 0
          ? scene
          : {
              ...scene,
              beats: scene.beats.map((b) =>
                b.id === "start"
                  ? {
                      ...b,
                      actions: b.actions.map((a) =>
                        a.type === "flow" ? { ...a, label: "clicks" } : a,
                      ),
                    }
                  : b,
              ),
            },
      ),
    };
    const [first, second] = buildBeats(relabelled, graph).scenes;
    expect(first?.edgeLabels).toEqual({ click: "clicks" });
    expect(second?.edgeLabels).toEqual({});
  });

  it("crossfades from one scene to the next", () => {
    const plan = buildBeats(storyboard, graph);
    const [first, second] = plan.scenes;
    if (!first || !second) throw new Error("the example has two scenes");
    const at = seeker(plan);
    const one = sceneTarget("sign_in");
    const two = sceneTarget("exchange");
    expect(at(0, one).opacity ?? 1).toBe(1);
    expect(at(first.end, one).opacity).toBe(1);
    expect(at(first.end, two).opacity).toBe(0);
    const middle = first.end + transition / 2;
    expect(at(middle, one).opacity).toBeGreaterThan(0);
    expect(at(middle, two).opacity).toBeGreaterThan(0);
    expect(at(second.start, one).opacity).toBe(0);
    expect(at(second.start, two).opacity).toBe(1);
    expect(at(second.end, two).opacity).toBe(1);
    expect(at(second.end + transition, two).opacity).toBe(0);
  });
});

describe("buildBeats: actions", () => {
  const plan = buildBeats(storyboard, graph);
  const at = seeker(plan);
  const [first, second] = plan.scenes;
  if (!first || !second) throw new Error("the example has two scenes");
  const node = (scene: string, id: string) => nodeTarget(scoped(scene, id));
  const edge = (scene: string, id: string) => edgeTarget(scoped(scene, id));
  const beat = (id: string) => spanOf(plan.beats, id);

  it("hides a node until it appears, then shows it", () => {
    const start = beat("start");
    expect(at(start.start, node("sign_in", "user")).shown).toBe(0);
    expect(at(start.end, node("sign_in", "user")).shown).toBe(1);
    expect(at(start.end, node("sign_in", "idp")).shown).toBe(0);
    expect(at(beat("hand_off").end, node("sign_in", "idp")).shown).toBe(1);
  });

  it("raises a zone's platform with the first of its nodes to appear", () => {
    const backend = zoneTarget(scoped("sign_in", "backend"));
    expect(at(beat("start").end, backend).shown).toBe(0);
    const hand = beat("hand_off");
    expect(at(hand.start, backend).shown).toBe(0);
    expect(at(hand.end, backend).shown).toBe(1);
    expect(at(hand.end, node("sign_in", "app")).shown).toBe(1);
  });

  it("shows a zone from the start when one of its nodes is there from the start", () => {
    expect(at(second.start, zoneTarget(scoped("exchange", "backend"))).shown).toBeUndefined();
  });

  it("shows a scene's other nodes from its start", () => {
    expect(at(second.start, node("exchange", "browser")).shown).toBeUndefined();
    expect(at(second.start, node("exchange", "sessions")).shown).toBe(0);
  });

  it("draws a flowed edge within its beat, and stops its arrows once the scene has gone", () => {
    expect(at(0, edge("sign_in", "click")).draw).toBe(0);
    expect(at(beat("start").end, edge("sign_in", "click")).draw).toBe(1);
    expect(at(beat("swap").start, edge("exchange", "exchange")).draw).toBe(0);
    const flowed = (t: number) => at(t, edge("sign_in", "click")).flow;
    expect(flowed(first.end)).toBeLessThan(flowed(second.start) ?? 0);
    expect(flowed(second.start)).toBeCloseTo(flowed(plan.duration) ?? 0);
  });

  it("presses the receiver as a flow's pulse lands, and only then", () => {
    // The start beat sends "click" from the user to the browser.
    const pressOf = (id: string, t: number) => at(t, node("sign_in", id)).press ?? 0;
    const { start, end } = beat("start");
    const times = Array.from({ length: 2000 }, (_, i) => start + (i / 2000) * (end - start));
    const landed = times.find((t) => at(t, edge("sign_in", "click")).sent === 1) ?? Number.NaN;
    const pressed = times.filter((t) => pressOf("browser", t) > 0);
    expect(pressed[0]).toBeCloseTo(landed, 1);
    expect(pressed[0]).toBeGreaterThanOrEqual(landed - 0.01);
    const landing = times.filter((t) => {
      const { land = 0 } = at(t, edge("sign_in", "click"));
      return land > 0 && land < 1;
    });
    expect(landing[0]).toBe(pressed[0]);
    expect(landing.at(-1)).toBe(pressed.at(-1));
    expect(Math.max(...times.map((t) => pressOf("browser", t)))).toBeGreaterThan(0.95);
    expect(times.every((t) => pressOf("user", t) === 0)).toBe(true);
  });

  it.each(PACES)(
    "has every object and pulse done moving by the end of its step, at a %s pace",
    (pacing) => {
      const paced = buildBeats(storyboard, graph, { pace: pacing });
      const state = seeker(paced);
      for (const { scene, end } of paced.beats) {
        for (const { id } of graph.edges) {
          const { sent = 0, land = 0 } = state(end, edge(scene, id));
          expect([0, 1]).toContain(land);
          expect(sent).toBe(land);
        }
        for (const { id } of graph.nodes) {
          const { press = 0, pulse = 0, shown = 1, subject = 0 } = state(end, node(scene, id));
          expect([press, pulse]).toEqual([0, 0]);
          expect([0, 1]).toContain(shown);
          expect([0, 1]).toContain(subject);
        }
      }
    },
  );

  it("presses for no longer than the shortest pause after a beat", () => {
    const pauses = PACES.map((pace) => PACE_TIMINGS[pace].pauseAfter);
    expect(NODE_TIMING.press + NODE_TIMING.spring).toBeLessThanOrEqual(Math.min(...pauses) + 1e-9);
  });

  it("pulses a highlighted node and lets it settle within the beat", () => {
    const consent = beat("consent");
    const pulse = (t: number) => at(t, node("sign_in", "idp")).pulse ?? 0;
    const peak = Math.max(
      ...Array.from({ length: 50 }, (_, i) =>
        pulse(consent.start + (i / 50) * (consent.end - consent.start)),
      ),
    );
    expect(peak).toBeGreaterThan(0.9);
    expect(pulse(consent.end)).toBe(0);
  });

  it("dims every node but the kept ones, and the edges that touch a dimmed node", () => {
    const end = plan.duration;
    expect(at(end, node("exchange", "idp")).dim).toBe(1);
    expect(at(end, node("exchange", "sessions")).dim).toBe(1);
    expect(at(end, node("exchange", "app")).dim ?? 0).toBe(0);
    expect(at(end, edge("exchange", "exchange")).dim).toBe(1);
    expect(at(end, edge("exchange", "fetch")).dim ?? 0).toBe(0);
    // Before its dim, the beat before it, about the app and the API, leaves the provider quieter, not faded (16.3).
    expect(at(beat("done").start, node("exchange", "idp")).dim).toBeCloseTo(QUIET);
  });

  it("numbers no scene when there is only one", () => {
    const one = { ...storyboard, scenes: storyboard.scenes.slice(0, 1) };
    const titles = buildBeats(one, graph).overlays.filter((o) => o.kind === "title");
    expect(titles.map((o) => o.text)).toEqual(["Sign in"]);
  });

  it("shows each scene's title for the scene, and each step caption for its beat", () => {
    const titles = plan.overlays.filter((o) => o.kind === "title");
    expect(titles.map((o) => [o.scene, o.text])).toEqual([
      ["sign_in", "1 · Sign in"],
      ["exchange", "2 · Token exchange"],
    ]);
    expect(titles[0]).toMatchObject({ at: 0, until: expect.closeTo(first.end + transition) });
    expect(titles[1]).toMatchObject({ until: expect.closeTo(second.end + transition) });
    const steps = plan.overlays.filter((o) => o.kind === "step");
    expect(steps).toHaveLength(plan.beats.length);
    expect(steps[0]).toMatchObject({
      text: "A user wants to sign in.",
      at: 0,
      until: beat("start").end,
    });
  });

  it("keeps a callout up until the narration ends", () => {
    const consent = beat("consent");
    const say = "The provider checks their password, then asks to share their photos with the app.";
    const narrationEnd = consent.start + LEAD_IN + estimateNarration(say);
    const callout = plan.overlays.find((o) => o.kind === "callout" && o.scene === "sign_in");
    expect(callout).toMatchObject({
      node: "idp",
      title: "One password",
      until: expect.closeTo(narrationEnd),
    });
    const opacity = (t: number) => at(t, overlayTarget(callout?.id ?? "")).opacity;
    expect(opacity(narrationEnd - 0.35)).toBe(1);
    expect(opacity(narrationEnd)).toBe(0);
  });

  it("keeps a callout up until it has been read when the narration is shorter", () => {
    const text =
      "A long card: the identity provider checks the password, the second factor and the consent screen before it sends the user back with a code.";
    const board = unwrap(
      parseStoryboard(
        {
          version: 1,
          scenes: [
            {
              id: "s",
              title: "One",
              nodes: ["browser", "idp"],
              beats: [
                {
                  id: "read",
                  caption: "A card to read.",
                  say: "The provider checks it.",
                  actions: [{ type: "callout", node: "idp", title: "Checks", text }],
                },
                { id: "two", caption: "Then this.", actions: [] },
                { id: "three", caption: "And this.", actions: [] },
              ],
            },
          ],
        },
        graph,
      ),
    );
    const held = buildBeats(board, graph);
    const callout = held.overlays.find((o) => o.kind === "callout");
    if (!callout) throw new Error("a callout");
    const read = calloutReadingTime({ title: "Checks", text });
    expect(callout.until - callout.at).toBeGreaterThanOrEqual(read - 1e-9);
    // The line is said well before then, and the beat waits for the card.
    const narrationEnd = held.cues.filter((c) => c.beat === "read").at(-1)?.end ?? 0;
    expect(narrationEnd).toBeLessThan(callout.until);
    expect(spanOf(held.beats, "read").end).toBeGreaterThanOrEqual(callout.until);
  });

  it("keeps a badge on its node for the rest of the scene", () => {
    const badges = plan.overlays.filter((o) => o.kind === "badge");
    expect(badges.map((o) => [o.node, o.text, o.tone])).toEqual([
      ["browser", "code", "info"],
      ["app", "token", "ok"],
    ]);
    expect(badges[0]?.until).toBeCloseTo(first.end + transition);
    expect(badges[1]?.until).toBeCloseTo(second.end + transition);
  });

  it("gives every overlay its own id", () => {
    const ids = plan.overlays.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("buildBeats: narration", () => {
  const plan = buildBeats(storyboard, graph);
  const beat = (id: string) => spanOf(plan.beats, id);

  it("shows a short narration line as one cue while it is said", () => {
    const start = beat("start");
    const cues = plan.cues.filter((c) => c.beat === "start");
    expect(cues).toEqual([
      {
        beat: "start",
        text: "A user opens the app and clicks Sign in.",
        start: LEAD_IN,
        end: expect.closeTo(start.start + LEAD_IN + 3.6),
      },
    ]);
  });

  it("keeps every cue inside its spoken line, whatever the line measured", () => {
    const said = storyboard.scenes.flatMap((scene) => scene.beats).filter((b) => b.say);
    // Lines spoken slower and faster than the estimate, in turn.
    const narration = Object.fromEntries(
      said.map((b, i) => [b.id, estimateNarration(b.say ?? "") * (i % 2 === 0 ? 1.4 : 0.7)]),
    );
    const measured = buildBeats(storyboard, graph, { narration });
    for (const b of said) {
      const span = spanOf(measured.beats, b.id);
      const spoken = {
        start: span.start + LEAD_IN,
        end: span.start + LEAD_IN + (narration[b.id] ?? 0),
      };
      const cues = measured.cues.filter((c) => c.beat === b.id);
      expect(cues.length).toBeGreaterThan(0);
      expect(cues[0]?.start).toBeCloseTo(spoken.start);
      expect(cues.at(-1)?.end).toBeCloseTo(spoken.end);
      for (const cue of cues) {
        expect(cue.start).toBeGreaterThanOrEqual(spoken.start - 1e-9);
        expect(cue.end).toBeLessThanOrEqual(spoken.end + 1e-9);
      }
    }
  });

  it("splits a long line into cues that follow each other through the narration", () => {
    const swap = beat("swap");
    const cues = plan.cues.filter((c) => c.beat === "swap");
    expect(cues.map((c) => c.text)).toEqual([
      "Now the app talks to the provider directly, server to server,",
      "and swaps the code for a token.",
    ]);
    const [one, two] = cues;
    expect(one?.start).toBeCloseTo(swap.start + LEAD_IN);
    expect(two?.start).toBeCloseTo(one?.end ?? 0);
    expect(two?.end).toBeCloseTo(swap.end - PACE_TIMINGS.relaxed.pauseAfter);
    // The longer cue is on screen for longer.
    expect((one?.end ?? 0) - (one?.start ?? 0)).toBeGreaterThan(
      (two?.end ?? 0) - (two?.start ?? 0),
    );
  });

  it("draws each cue as a narration caption on its scene's layer", () => {
    const captions = plan.overlays.filter((o) => o.kind === "narration");
    expect(captions.map((o) => [o.text, o.at, o.until])).toEqual(
      plan.cues.map((c) => [c.text, c.start, c.end]),
    );
    expect(captions.find((o) => o.text.startsWith("and swaps"))?.scene).toBe("exchange");
  });

  it("puts nothing outside the timeline and nothing out of order, for any narration lengths", () => {
    const ids = storyboard.scenes.flatMap((s) => s.beats.map((b) => b.id));
    const lengths = fc.dictionary(
      fc.constantFrom(...ids),
      fc.double({ min: 0.1, max: 30, noNaN: true }),
    );
    fc.assert(
      fc.property(lengths, (narration) => {
        const plan = buildBeats(storyboard, graph, { narration });
        expect(buildBeats(storyboard, graph, { narration })).toEqual(plan);
        const within = (t: number) => t >= 0 && t <= plan.duration + 1e-9;
        for (const [i, b] of plan.beats.entries()) {
          expect(b.end).toBeGreaterThan(b.start);
          expect(b.start).toBeGreaterThanOrEqual((plan.beats[i - 1]?.end ?? 0) - 1e-9);
        }
        for (const o of plan.overlays) {
          expect(within(o.at) && within(o.until)).toBe(true);
          expect(o.until).toBeGreaterThan(o.at);
        }
        for (const [i, c] of plan.cues.entries()) {
          const b = spanOf(plan.beats, c.beat);
          expect(c.start).toBeGreaterThanOrEqual(b.start);
          expect(c.end).toBeLessThanOrEqual(b.end + 1e-9);
          expect(c.start).toBeGreaterThanOrEqual((plan.cues[i - 1]?.end ?? 0) - 1e-9);
        }
        for (const t of plan.tweens)
          expect(within(Number(t.at)) && within(Number(t.at) + t.duration)).toBe(true);
      }),
    );
  });
});

describe("buildBeats: title card", () => {
  const short = { title: "Signing in with OAuth" };
  // 40 + 40 characters at 20 a second: 4 s, longer than the 3 s minimum.
  const longer = { title: "t".repeat(40), description: "d".repeat(40) };
  // 60 + 100 characters: 8 s at that speed, held 5 s at most.
  const long = { title: "t".repeat(60), description: "d".repeat(100) };
  const card = cardTarget("title");

  it("is fully shown from the first frame and held at least 3 s", () => {
    const plan = buildBeats(storyboard, graph, { titleCard: short });
    expect(plan.cards[0]).toEqual({ id: "title", start: 0, end: 3, until: 3 + transition });
    const at = seeker(plan);
    expect(at(0, card).opacity).toBe(1);
    expect(at(2.99, card).opacity).toBe(1);
  });

  it("holds longer when its text needs it, at 20 characters a second, and 5 s at most", () => {
    expect(
      spanOf(buildBeats(storyboard, graph, { titleCard: longer }).cards, "title").end,
    ).toBeCloseTo(4);
    expect(spanOf(buildBeats(storyboard, graph, { titleCard: long }).cards, "title").end).toBe(5);
  });

  it("holds the least it may in a vertical video, unless the user set it (decision 068)", () => {
    const tall = buildBeats(storyboard, graph, { titleCard: long, format: "vertical" });
    expect(spanOf(tall.cards, "title").end).toBe(2);
    expect(tall.format).toBe("vertical");
    const set = buildBeats(storyboard, graph, {
      titleCard: { ...long, seconds: 6 },
      format: "vertical",
    });
    expect(spanOf(set.cards, "title").end).toBe(6);
    expect(buildBeats(storyboard, graph, { titleCard: long }).format).toBe("landscape");
  });

  it("holds as long as the user set, whatever its text", () => {
    const set = buildBeats(storyboard, graph, { titleCard: { ...long, seconds: 8 } });
    expect(spanOf(set.cards, "title").end).toBe(8);
    const brief = buildBeats(storyboard, graph, { titleCard: { ...short, seconds: 2 } });
    expect(spanOf(brief.cards, "title").end).toBe(2);
  });

  it("fades out over the transition as the first scene fades in", () => {
    const plan = buildBeats(storyboard, graph, { titleCard: short });
    const at = seeker(plan);
    const first = sceneTarget("sign_in");
    expect(spanOf(plan.scenes, "sign_in").start).toBeCloseTo(3 + transition);
    expect(at(2.99, first).opacity).toBe(0);
    expect(at(3 + transition / 2, card).opacity).toBeCloseTo(0.5);
    expect(at(3 + transition / 2, first).opacity).toBeCloseTo(0.5);
    expect(at(3 + transition, card).opacity).toBe(0);
    expect(at(3 + transition, first).opacity).toBe(1);
  });

  it("moves every scene, beat, overlay and cue later by the card and its transition", () => {
    const without = buildBeats(storyboard, graph);
    const plan = buildBeats(storyboard, graph, { titleCard: short });
    const shift = 3 + transition;
    // Times add up in a different order, so compare them to 9 decimals.
    const rounded = (value: unknown) =>
      JSON.parse(JSON.stringify(value, (_, v) => (typeof v === "number" ? +v.toFixed(9) : v)));
    const moved = <T extends { start: number; end: number }>(spans: readonly T[]) =>
      spans.map((s) => ({ ...s, start: s.start + shift, end: s.end + shift }));
    expect(rounded(plan.scenes)).toEqual(rounded(moved(without.scenes)));
    expect(rounded(plan.beats)).toEqual(rounded(moved(without.beats)));
    expect(rounded(plan.cues)).toEqual(rounded(moved(without.cues)));
    expect(rounded(plan.overlays)).toEqual(
      rounded(without.overlays.map((o) => ({ ...o, at: o.at + shift, until: o.until + shift }))),
    );
    // Without an end card, the title card closes the video too, and holds as long.
    expect(plan.duration).toBeCloseTo(without.duration - tail + shift + 3);
  });

  it("is left out when there is none, and the first scene is shown from the start", () => {
    const plan = buildBeats(storyboard, graph);
    expect(plan.cards).toEqual([]);
    expect(seeker(plan)(0, sceneTarget("sign_in")).opacity ?? 1).toBe(1);
  });
});

describe("buildBeats: ending", () => {
  const title = { title: "Signing in with OAuth" };
  // 22 + 30 + 18 + 25 = 95 characters at 15 a second: about 6.33 s.
  const end = {
    headline: "Try it in your own app",
    link: "https://example.com/docs/oauth",
    where: "Settings › Sign-in",
    credit: "Made by the Identity team",
  };
  const lastScene = (plan: BeatPlan) => {
    const last = plan.scenes.at(-1);
    if (!last) throw new Error("no scenes");
    return last;
  };
  const closing = (plan: BeatPlan) => plan.cards.at(-1);

  it("closes on the end card, else the title card again, else the logo, else nothing", () => {
    expect(
      closing(buildBeats(storyboard, graph, { titleCard: title, endCard: end, logo: true }))?.id,
    ).toBe("end");
    expect(closing(buildBeats(storyboard, graph, { titleCard: title, logo: true }))?.id).toBe(
      "title-again",
    );
    expect(closing(buildBeats(storyboard, graph, { logo: true }))?.id).toBe("logo");
    expect(buildBeats(storyboard, graph).cards).toEqual([]);
  });

  it("fades the last scene out as the closing card fades in, then holds the card to the last frame", () => {
    const plan = buildBeats(storyboard, graph, { endCard: end });
    const at = seeker(plan);
    const last = lastScene(plan);
    const scene = sceneTarget(last.id);
    const card = cardTarget("end");
    expect(at(last.end, scene).opacity).toBe(1);
    expect(at(last.end, card).opacity).toBe(0);
    expect(at(last.end + transition / 2, card).opacity).toBeCloseTo(0.5);
    expect(at(last.end + transition, scene).opacity).toBe(0);
    expect(at(last.end + transition, card).opacity).toBe(1);
    expect(at(plan.duration, card).opacity).toBe(1);
    expect(closing(plan)).toEqual({
      id: "end",
      start: expect.closeTo(last.end + transition),
      end: plan.duration,
      until: plan.duration,
    });
  });

  it("holds the closing card at least 3 s, longer when its text needs it", () => {
    const hold = (options: Parameters<typeof buildBeats>[2]) => {
      const plan = buildBeats(storyboard, graph, options);
      const card = closing(plan);
      return card ? card.end - card.start : 0;
    };
    expect(hold({ endCard: end })).toBeCloseTo(95 / 15);
    expect(hold({ endCard: { headline: "Thanks" } })).toBeCloseTo(3);
    expect(hold({ logo: true })).toBeCloseTo(3);
    // The title card closing the video holds as it does at the start: 5 s at most, unless set.
    const long = { title: "t".repeat(60), description: "d".repeat(60) };
    expect(hold({ titleCard: long })).toBeCloseTo(5);
    expect(hold({ titleCard: { ...long, seconds: 7 } })).toBeCloseTo(7);
  });

  it("leaves nothing of the last scene on screen once its layer has faded", () => {
    const plan = buildBeats(storyboard, graph, { endCard: end });
    const last = lastScene(plan);
    const gone = last.end + transition;
    for (const overlay of plan.overlays.filter((o) => o.scene === last.id))
      expect(overlay.until).toBeLessThanOrEqual(gone + 1e-9);
  });
});

describe("buildBeats: a dim is its beat's focus", () => {
  const focusGraph = unwrap(
    parseGraph({
      version: 1,
      title: "Focus",
      nodes: [
        { id: "a", label: "A", kind: "service" },
        { id: "b", label: "B", kind: "service" },
        { id: "c", label: "C", kind: "service" },
      ],
      edges: [
        { id: "ab", from: "a", to: "b" },
        { id: "bc", from: "b", to: "c" },
      ],
      zones: [],
    }),
  );
  const focusBoard = unwrap(
    parseStoryboard(
      {
        version: 1,
        scenes: [
          {
            id: "s",
            title: "Focus",
            nodes: ["a", "b", "c"],
            beats: [
              {
                id: "one",
                caption: "A and B.",
                actions: [
                  { type: "dim", except: ["a", "b"] },
                  { type: "flow", edge: "ab" },
                ],
              },
              {
                id: "two",
                caption: "B and C.",
                actions: [
                  { type: "dim", except: ["b", "c"] },
                  { type: "flow", edge: "bc" },
                ],
              },
              { id: "three", caption: "All of it.", actions: [{ type: "highlight", node: "a" }] },
              { id: "four", caption: "Only A.", actions: [{ type: "dim", except: ["a"] }] },
            ],
          },
        ],
      },
      focusGraph,
    ),
  );
  const plan = buildBeats(focusBoard, focusGraph);
  const at = seeker(plan);
  const dim = (t: number, target: string) => at(t, target).dim ?? 0;
  const mid = (id: string) => {
    const b = spanOf(plan.beats, id);
    return (b.start + b.end) / 2;
  };
  const nodeOf = (id: string) => nodeTarget(scoped("s", id));
  const edgeOf = (id: string) => edgeTarget(scoped("s", id));

  it("fades what a beat does not keep, for that beat", () => {
    expect(dim(mid("one"), nodeOf("c"))).toBe(1);
    expect(dim(mid("one"), edgeOf("bc"))).toBe(1);
    expect(dim(mid("one"), nodeOf("a"))).toBe(0);
    expect(dim(mid("one"), edgeOf("ab"))).toBe(0);
  });

  it("brings back what a later dim keeps, so the focus moves", () => {
    expect(dim(mid("two"), nodeOf("c"))).toBe(0);
    expect(dim(mid("two"), edgeOf("bc"))).toBe(0);
    expect(dim(mid("two"), nodeOf("a"))).toBe(1);
    expect(dim(mid("two"), edgeOf("ab"))).toBe(1);
  });

  it("keeps a node both beats keep bright across the change, with no flash", () => {
    const one = spanOf(plan.beats, "one");
    const two = spanOf(plan.beats, "two");
    for (let t = one.start; t <= two.end; t += 0.05) expect(dim(t, nodeOf("b")), `at ${t}`).toBe(0);
  });

  it("lifts the dim for a beat without one: what it is about in full, the rest quieter (16.3)", () => {
    expect(dim(mid("three"), nodeOf("a"))).toBe(0);
    for (const target of [nodeOf("b"), nodeOf("c")])
      expect(dim(mid("three"), target), target).toBeCloseTo(QUIET);
  });

  it("keeps the lines already used brighter than the quieter nodes, until a dim (16.6)", () => {
    for (const target of [edgeOf("ab"), edgeOf("bc")]) {
      expect(dimOpacity(dim(mid("three"), target)), target).toBeCloseTo(EDGE_TIMING.used);
      expect(dim(mid("four"), target), target).toBe(1);
    }
    expect(EDGE_TIMING.used).toBeGreaterThan(NODE_TIMING.quieted);
  });

  it("moves the focus within a beat at each of its dims", () => {
    const twice = unwrap(
      parseStoryboard(
        {
          version: 1,
          scenes: [
            {
              id: "s",
              title: "Twice",
              nodes: ["a", "b", "c"],
              beats: [
                {
                  id: "both",
                  caption: "A, then C.",
                  actions: [
                    { type: "dim", except: ["a"] },
                    { type: "flow", edge: "ab" },
                    { type: "dim", except: ["c"] },
                  ],
                },
                { id: "after", caption: "All.", actions: [] },
                { id: "end", caption: "End.", actions: [] },
              ],
            },
          ],
        },
        focusGraph,
      ),
    );
    const built = buildBeats(twice, focusGraph);
    const seek = seeker(built);
    const span = spanOf(built.beats, "both");
    // Early in the beat only A is kept; by its end only C is.
    expect(seek(span.start + 0.9, nodeOf("c")).dim ?? 0).toBe(1);
    expect(seek(span.end - 0.01, nodeOf("c")).dim ?? 0).toBe(0);
    expect(seek(span.end - 0.01, nodeOf("a")).dim ?? 0).toBe(1);
  });

  it("holds a dim in the scene's last beat through the scene's fade-out", () => {
    expect(dim(mid("four"), nodeOf("b"))).toBe(1);
    expect(dim(plan.duration, nodeOf("b"))).toBe(1);
    expect(dim(plan.duration, nodeOf("a"))).toBe(0);
  });
});

describe("buildBeats: a dim fades what belongs to a faded node", () => {
  const layerGraph = unwrap(
    parseGraph({
      version: 1,
      title: "Layers",
      nodes: [
        { id: "a", label: "A", kind: "service" },
        { id: "b", label: "B", kind: "service", zone: "z" },
        { id: "c", label: "C", kind: "service", zone: "z" },
      ],
      edges: [
        { id: "ab", from: "a", to: "b" },
        { id: "ac", from: "a", to: "c" },
      ],
      zones: [{ id: "z", label: "Hidden layer" }],
    }),
  );
  const layerBoard = unwrap(
    parseStoryboard(
      {
        version: 1,
        scenes: [
          {
            id: "s",
            title: "Layers",
            nodes: ["a", "b", "c"],
            beats: [
              {
                id: "marked",
                caption: "B gets a value.",
                actions: [
                  { type: "badge", node: "b", text: "0.45", tone: "ok" },
                  { type: "callout", node: "c", text: "C weighs it." },
                ],
              },
              {
                id: "only_a",
                caption: "Only A.",
                actions: [
                  { type: "dim", except: ["a"] },
                  { type: "callout", node: "c", text: "C sits this one out." },
                ],
              },
              {
                id: "a_and_b",
                caption: "A and B.",
                actions: [{ type: "dim", except: ["a", "b"] }],
              },
              { id: "all", caption: "All of it.", actions: [{ type: "highlight", node: "a" }] },
              { id: "end_on_a", caption: "A again.", actions: [{ type: "dim", except: ["a"] }] },
            ],
          },
        ],
      },
      layerGraph,
    ),
  );
  const plan = buildBeats(layerBoard, layerGraph);
  const at = seeker(plan);
  const dim = (t: number, target: string) => at(t, target).dim ?? 0;
  const mid = (id: string) => {
    const b = spanOf(plan.beats, id);
    return (b.start + b.end) / 2;
  };
  const zone = zoneTarget(scoped("s", "z"));
  const overlayOn = (kind: string, node: string) => {
    const overlay = plan.overlays.find((o) => o.kind === kind && "node" in o && o.node === node);
    if (!overlay) throw new Error(`no ${kind} on "${node}"`);
    return overlayTarget(overlay.id);
  };
  const badge = overlayOn("badge", "b");

  it("fades a zone, its area and its label, when the focus keeps none of its nodes", () => {
    expect(dim(mid("only_a"), zone)).toBe(1);
    expect(dim(plan.duration, zone)).toBe(1);
  });

  it("keeps a zone bright while the focus keeps one of its nodes, and quiets it while a beat is about none (16.3)", () => {
    expect(dim(mid("marked"), zone)).toBe(0);
    expect(dim(mid("a_and_b"), zone)).toBe(0);
    expect(dim(mid("all"), zone)).toBeCloseTo(QUIET);
  });

  it("fades a badge with the node it sits on, and brings it back with it", () => {
    expect(dim(mid("marked"), badge)).toBe(0);
    expect(dim(mid("only_a"), badge)).toBe(1);
    expect(dim(mid("a_and_b"), badge)).toBe(0);
    expect(dim(plan.duration, badge)).toBe(1);
  });

  it("fades a callout with the node it points at, and not before the node fades", () => {
    const callouts = plan.overlays.filter((o) => o.kind === "callout");
    const [early, during] = callouts.map((o) => ({ target: overlayTarget(o.id), until: o.until }));
    if (!early || !during) throw new Error("two callouts");
    expect(dim(mid("marked"), early.target)).toBe(0);
    expect(dim(during.until - 0.01, during.target)).toBe(1);
  });
});

describe("buildBeats: a scene whose dims went semi-transparent", () => {
  const { graph: fixtureGraph, storyboard: fixtureBoard } = dimFocusFixture;
  const fixture = unwrap(parseGraph(fixtureGraph));
  const board = unwrap(parseStoryboard(fixtureBoard, fixture));
  const plan = buildBeats(board, fixture);
  const at = seeker(plan);
  const scene = board.scenes.find((s) => s.id === "backprop");
  if (!scene) throw new Error("no backprop scene");

  it("keeps bright, at each beat's middle, the nodes its dim keeps", () => {
    for (const beat of scene.beats) {
      const span = spanOf(plan.beats, beat.id);
      const t = (span.start + span.end) / 2;
      const focus = beat.actions.find((a) => a.type === "dim");
      const kept = focus?.type === "dim" ? focus.except : scene.nodes;
      for (const node of kept)
        expect(at(t, nodeTarget(scoped(scene.id, node))).dim ?? 0, `${beat.id}: ${node}`).toBe(0);
    }
  });

  it("has nothing faint in the beat that dims nothing", () => {
    const span = spanOf(plan.beats, "nudge");
    const t = (span.start + span.end) / 2;
    const scenePlan = spanOf(plan.scenes, "backprop");
    for (const node of scene.nodes)
      expect(at(t, nodeTarget(scoped(scene.id, node))).dim ?? 0, node).toBe(0);
    for (const edge of scenePlan.edges)
      expect(at(t, edgeTarget(scoped(scene.id, edge))).dim ?? 0, edge).toBe(0);
  });
});

describe("buildBeats: one subject a beat (16.3)", () => {
  const subjectGraph = unwrap(
    parseGraph({
      version: 1,
      title: "Subject",
      nodes: [
        { id: "a", label: "A", kind: "service" },
        { id: "b", label: "B", kind: "service" },
        { id: "c", label: "C", kind: "service" },
      ],
      edges: [
        { id: "ab", from: "a", to: "b" },
        { id: "bc", from: "b", to: "c" },
      ],
      zones: [],
    }),
  );
  const board = unwrap(
    parseStoryboard(
      {
        version: 1,
        scenes: [
          {
            id: "s",
            title: "Subject",
            nodes: ["a", "b", "c"],
            beats: [
              { id: "flow", caption: "A asks B.", actions: [{ type: "flow", edge: "ab" }] },
              { id: "talk", caption: "Nothing moves.", say: "Nothing moves.", actions: [] },
              { id: "only", caption: "Only C.", actions: [{ type: "dim", except: ["c"] }] },
              { id: "on", caption: "B asks C.", actions: [{ type: "flow", edge: "bc" }] },
              {
                id: "late",
                caption: "A asks B, then only they matter.",
                actions: [
                  { type: "flow", edge: "ab" },
                  { type: "dim", except: ["a", "b"] },
                ],
              },
            ],
          },
        ],
      },
      subjectGraph,
    ),
  );
  const plan = buildBeats(board, subjectGraph);
  const at = seeker(plan);
  const mid = (id: string) => {
    const b = spanOf(plan.beats, id);
    return (b.start + b.end) / 2;
  };
  const opacity = (id: string, target: string) => dimOpacity(at(mid(id), target).dim);
  const solid = (id: string, node: string) =>
    at(mid(id), nodeTarget(scoped("s", node))).subject ?? 0;
  const node = (id: string) => nodeTarget(scoped("s", id));
  const edge = (id: string) => edgeTarget(scoped("s", id));

  it("keeps what a beat is about in full colour and quiets the rest, edges that touch it included", () => {
    expect(opacity("flow", node("a"))).toBe(1);
    expect(opacity("flow", node("b"))).toBe(1);
    expect(opacity("flow", edge("ab"))).toBe(1);
    expect(opacity("flow", node("c"))).toBeCloseTo(NODE_TIMING.quieted);
    expect(opacity("flow", edge("bc"))).toBeCloseTo(EDGE_TIMING.used);
  });

  it("gives what a beat is about a solid name tag, for that beat only", () => {
    expect([solid("flow", "a"), solid("flow", "b"), solid("flow", "c")]).toEqual([1, 1, 0]);
    expect([solid("only", "a"), solid("only", "b"), solid("only", "c")]).toEqual([0, 0, 1]);
  });

  it("quiets nothing and marks nothing in a beat about nothing", () => {
    for (const target of [node("a"), node("b"), node("c"), edge("ab"), edge("bc")])
      expect(opacity("talk", target), target).toBe(1);
    expect([solid("talk", "a"), solid("talk", "b"), solid("talk", "c")]).toEqual([0, 0, 0]);
  });

  it("keeps what a beat is about in full from its start, before a dim later in it", () => {
    const late = spanOf(plan.beats, "late");
    // The beat before is about B and C, so A was quieter; the dim comes after the flow.
    expect(dimOpacity(at(late.start + NODE_TIMING.dim, node("a")).dim)).toBe(1);
  });

  it("still fades what a dim leaves out all the way back, below quiet", () => {
    expect(opacity("only", node("a"))).toBeCloseTo(NODE_TIMING.dimmed);
    expect(opacity("only", node("c"))).toBe(1);
  });
});

describe("buildBeats: the beat list", () => {
  const plan = buildBeats(storyboard, graph, { list: true });
  const at = seeker(plan);
  const items = plan.overlays.filter((o) => o.kind === "list");
  const scene = spanOf(plan.scenes, "sign_in");
  const firstBeats = storyboard.scenes[0]?.beats ?? [];

  it("lists each beat's caption from its start to its scene's end, in place of the step captions", () => {
    expect(plan.overlays.filter((o) => o.kind === "step")).toEqual([]);
    expect(items).toHaveLength(plan.beats.length);
    const first = items[0];
    expect(first).toMatchObject({
      scene: "sign_in",
      text: firstBeats[0]?.caption,
      index: 0,
      at: 0,
    });
    expect(first?.until).toBeCloseTo(scene.end + transition);
    expect(items[1]).toMatchObject({ index: 1 });
  });

  it("keeps the current beat's line solid and fades the ones before it", () => {
    const [first, second] = plan.beats;
    if (!first || !second) throw new Error("the example has beats");
    const line = overlayTarget("list:start");
    expect(at((first.start + first.end) / 2, line).faded ?? 0).toBe(0);
    expect(at(second.end, line).faded).toBe(1);
  });
});

describe("buildBeats: flows that play together (decision 121)", () => {
  const between = (id: string, from: string, to: string) => ({ id, from, to, label: id });
  const servers = unwrap(
    parseGraph({
      version: 1,
      title: "Calls",
      nodes: ["shop", "one", "two"].map((id) => ({ id, label: id, kind: "service" })),
      edges: [between("first", "shop", "one"), between("second", "shop", "two")],
      zones: [],
    }),
  );
  const flow = (edge: string, together?: true) => ({
    type: "flow",
    edge,
    ...(together ? { together } : {}),
  });
  const planOf = (actions: readonly unknown[]) =>
    buildBeats(
      unwrap(
        parseStoryboard(
          {
            version: 1,
            scenes: [
              {
                id: "calls",
                title: "Calls",
                nodes: ["shop", "one", "two"],
                beats: [
                  { id: "both", caption: "Both.", actions },
                  { id: "then", caption: "Then.", actions: [] },
                  { id: "done", caption: "Done.", actions: [] },
                ],
              },
            ],
          },
          servers,
        ),
      ),
      servers,
    );
  const target = (id: string) => edgeTarget(scoped("calls", id));

  it("draws, sends and lands them at every moment alike, and presses both receivers", () => {
    const plan = planOf([flow("first"), flow("second", true)]);
    const at = seeker(plan);
    let moving = 0;
    for (let t = 0; t <= plan.duration; t += 0.05) {
      const first = at(t, target("first"));
      expect(at(t, target("second"))).toEqual(first);
      const pressOf = (id: string) => at(t, nodeTarget(scoped("calls", id))).press;
      expect(pressOf("two")).toEqual(pressOf("one"));
      if ((first.draw ?? 0) > 0 && (first.sent ?? 0) < 1) moving++;
    }
    expect(moving).toBeGreaterThan(30);
  });

  it("plays the same flow twice together as one", () => {
    const once = planOf([flow("first")]);
    const twice = planOf([flow("first"), flow("first", true)]);
    expect(twice.duration).toBe(once.duration);
    const [one, two] = [seeker(once), seeker(twice)];
    for (let t = 0; t <= once.duration; t += 0.05)
      expect(two(t, target("first"))).toEqual(one(t, target("first")));
  });
});
