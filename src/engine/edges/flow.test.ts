import { describe, expect, it } from "vitest";
import { NODE_TIMING } from "../iso/tweens.ts";
import { timelineOf } from "../timeline.ts";
import { EDGE_TIMING, edgeTarget, flowTweens } from "./flow.ts";

const { draw, send, land } = EDGE_TIMING;
const START = 2;
const FLOW_FOR = 4;

const tl = timelineOf(flowTweens("login", { at: START, flowFor: FLOW_FOR }));
const edgeAt = (t: number) => tl.seek(t)[edgeTarget("login")] ?? {};

describe("flowTweens", () => {
  it("shows nothing of the edge before the flow starts", () => {
    expect(edgeAt(0)).toEqual({ draw: 0, label: 0, sent: 0, land: 0, flow: 0 });
  });

  it("draws the edge in, then shows its label", () => {
    const halfway = edgeAt(START + draw / 2);
    expect(halfway.draw).toBeGreaterThan(0);
    expect(halfway.draw).toBeLessThan(1);
    expect(edgeAt(START + draw).draw).toBe(1);
    expect(edgeAt(START + draw + 1).label).toBe(1);
  });

  it("fades the label in only once the line beneath it is drawn", () => {
    for (let t = START; t <= START + draw; t += 0.01) {
      const edge = edgeAt(t);
      if ((edge.label ?? 0) > 0) expect(edge.draw).toBeGreaterThan(0.99);
    }
  });

  it("sends the pulse along the drawn edge, then lands it", () => {
    const sending = edgeAt(START + draw + send / 2);
    expect(sending.draw).toBe(1);
    expect(sending.land).toBe(0);
    expect(sending.sent).toBeGreaterThan(0.2);
    expect(sending.sent).toBeLessThan(0.8);
    const landing = edgeAt(START + draw + send + land / 2);
    expect(landing.sent).toBe(1);
    expect(landing.land).toBeGreaterThan(0);
    expect(landing.land).toBeLessThan(1);
    expect(edgeAt(START + draw + send + land).land).toBe(1);
  });

  it("sends and lands a second flow of the same edge as it did the first", () => {
    const later = START + 6;
    const twice = timelineOf([
      ...flowTweens("login", { at: START, flowFor: 6 }),
      ...flowTweens("login", { at: later, flowFor: FLOW_FOR }),
    ]);
    for (const into of [0.1, send / 2, send - 0.05, send + land / 2, send + land]) {
      const [first, second] = [START, later].map(
        (at) => twice.seek(at + draw + into)[edgeTarget("login")] ?? {},
      );
      expect(second?.sent, `${into} s in`).toBeCloseTo(first?.sent ?? Number.NaN, 9);
      expect(second?.land, `${into} s in`).toBeCloseTo(first?.land ?? Number.NaN, 9);
    }
  });

  it("lands within the time the receiver takes to go down and spring back", () => {
    expect(land).toBeCloseTo(NODE_TIMING.press + NODE_TIMING.spring, 9);
  });

  it("moves the arrows at a steady speed for `flowFor` seconds after the draw-in, then stops", () => {
    const flowAt = (t: number) => edgeAt(t).flow ?? Number.NaN;
    const quarter = flowAt(START + draw + FLOW_FOR / 4);
    expect(quarter).toBeGreaterThan(0);
    expect(flowAt(START + draw + FLOW_FOR / 2)).toBeCloseTo(2 * quarter, 9);
    expect(flowAt(START + draw + FLOW_FOR)).toBeCloseTo(4 * quarter, 9);
    expect(flowAt(START + draw + FLOW_FOR + 1)).toBe(flowAt(START + draw + FLOW_FOR));
  });
});
