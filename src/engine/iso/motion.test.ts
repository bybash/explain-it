import { describe, expect, it } from "vitest";
import { MAX_LIFT, objectPose } from "./motion.ts";

describe("objectPose", () => {
  const rest = { platform: 1, object: 1, lift: 0, scale: 1 };

  it("rests on its platform when nothing happens to it", () => {
    expect(objectPose({})).toEqual(rest);
    expect(objectPose({ shown: 1, subject: 0, pulse: 0, press: 0 })).toEqual(rest);
  });

  it("shows the platform first, then grows the object up from it", () => {
    const hidden = objectPose({ shown: 0 });
    expect([hidden.platform, hidden.object]).toEqual([0, 0]);
    const early = objectPose({ shown: 0.4 });
    expect(early.platform).toBe(0.4);
    expect(early.object).toBe(0);
    const late = objectPose({ shown: 0.8 });
    expect(late.object).toBeGreaterThan(0);
    expect(late.scale).toBeGreaterThan(early.scale);
    expect(late.scale).toBeLessThan(1);
  });

  it("lifts the subject, and a highlighted one a little more, never past the room kept for it", () => {
    const subject = objectPose({ subject: 1 }).lift;
    const both = objectPose({ subject: 1, pulse: 1 }).lift;
    expect(subject).toBeGreaterThan(0);
    expect(both).toBeGreaterThan(subject);
    expect(both).toBe(MAX_LIFT);
  });

  it("presses a lifted object down to its platform, and no lower", () => {
    expect(objectPose({ subject: 1, press: 0.5 }).lift).toBe(objectPose({ subject: 1 }).lift / 2);
    expect(objectPose({ subject: 1, pulse: 1, press: 1 }).lift).toBe(0);
    expect(objectPose({ press: 1 }).lift).toBe(0);
  });
});
