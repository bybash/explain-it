// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { sampleStage } from "./sample.ts";

let frame: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = `<div class="frame"><svg><g class="node"><circle class="dot" r="3"/></g></svg><p class="overlay">Hi</p><p class="list">Yes</p><svg><g class="floor"></g></svg></div>`;
  frame = document.querySelector(".frame") as HTMLElement;
});
const find = (selector: string) => frame.querySelector<HTMLElement>(selector) as HTMLElement;

describe("sampleStage", () => {
  it("notes how each element looks at every moment, and which ever show", () => {
    const seek = (t: number) => {
      find(".overlay").style.opacity = String(t / 2);
      find(".node").style.visibility = "hidden";
    };
    const samples = sampleStage(frame, seek, [0, 1, 2]);
    expect(samples.frames).toBe(3);
    expect(samples.of(find(".overlay")).map((s) => s.opacity)).toEqual([0, 0.5, 1]);
    expect(samples.seen(find(".overlay"))).toBe(true);
    expect(samples.seen(find(".node"))).toBe(false);
  });

  it("stops at a change it has no sample for, naming it", () => {
    const changing = (change: (t: number) => void) => () => sampleStage(frame, change, [0, 1]);
    expect(changing((t) => find(".dot").setAttribute("r", String(t)))).toThrow(
      'cannot animate "r" of <circle class="dot">',
    );
    expect(changing((t) => find(".overlay").style.setProperty("width", `${t}px`))).toThrow(
      'cannot animate "width" of <P class="overlay">',
    );
    expect(changing((t) => find(".overlay").replaceChildren(String(t)))).toThrow(
      "cannot animate the contents",
    );
    expect(
      changing((t) => {
        (find(".overlay").firstChild as Text).data = String(t);
      }),
    ).toThrow("cannot animate the contents");
  });

  it("stops at a change of something it samples elsewhere, but not there", () => {
    const changing = (change: (t: number) => void) => () => sampleStage(frame, change, [0, 1]);
    const top = (selector: string) => (t: number) =>
      find(selector).style.setProperty("top", `${t}px`);
    expect(changing(top(".overlay"))).not.toThrow();
    expect(changing(top(".list"))).toThrow('cannot animate "top" of <P class="list">');
    expect(changing((t) => find(".floor").setAttribute("opacity", String(t)))).toThrow(
      'cannot animate "opacity" of <g class="floor">',
    );
  });
});
