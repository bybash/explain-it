import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../schema/config.ts";
import { stageOf } from "../../schema/stage.ts";
import {
  LINE_HEIGHT,
  logoBox,
  NARRATION_LINES,
  type Rect,
  safeArea,
  stageRegions,
  subtitleBox,
} from "./regions.ts";

const captions = DEFAULT_CONFIG.captions;
const bottom = (r: Rect) => r.y + r.height;
const inside = (inner: Rect, outer: Rect) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  bottom(inner) <= bottom(outer);

describe("stageRegions: a step caption on two lines at the top", () => {
  it("gives the step band two lines when a caption needs them, and one otherwise", () => {
    const one = stageRegions("landscape", captions);
    const two = stageRegions("landscape", captions, undefined, 2);
    if (!one.step || !two.step) throw new Error("the step captions are on by default");
    expect(two.step.height).toBeGreaterThanOrEqual(2 * two.fonts.step);
    expect(two.step.height).toBeGreaterThan(one.step.height);
    expect(two.content.y).toBeGreaterThan(one.content.y);
    expect(stageRegions("landscape", captions, undefined, 1)).toEqual(one);
    // At the top a caption shows two lines at most, however many it needs.
    expect(stageRegions("landscape", captions, undefined, 3)).toEqual(two);
  });
});

describe("stageRegions: titles at the bottom left", () => {
  const bottomLeft = { ...captions, place: "bottom" as const };

  it("puts the scene title and a two-line step caption in the bottom-left corner, above the narration", () => {
    const { title, step, narration, safe, fonts } = stageRegions("landscape", bottomLeft);
    if (!step || !narration) throw new Error("both captions are on by default");
    for (const rect of [title, step]) {
      expect(rect.x).toBe(safe.x);
      expect(rect.width).toBeLessThan(safe.width / 2);
    }
    expect(bottom(title)).toBeLessThanOrEqual(step.y);
    expect(bottom(step)).toBeLessThan(narration.y);
    expect(step.height).toBeGreaterThanOrEqual(2 * fonts.step);
  });

  it("gives the scene more height than the titles at the top do", () => {
    expect(stageRegions("landscape", bottomLeft).content.height).toBeGreaterThan(
      stageRegions("landscape", captions).content.height,
    );
  });

  it("gives the step band a third line when a caption needs it, and keeps two otherwise", () => {
    const two = stageRegions("landscape", bottomLeft);
    const three = stageRegions("landscape", bottomLeft, undefined, 3);
    if (!two.step || !three.step) throw new Error("the step captions are on by default");
    expect([two.stepLines, three.stepLines]).toEqual([2, 3]);
    expect(three.step.height).toBeGreaterThan(two.step.height);
    expect(three.title.y).toBeLessThan(two.title.y);
    expect(stageRegions("landscape", bottomLeft, undefined, 1)).toEqual(two);
  });

  it("frames the scene in the whole height, from the top of the safe area to the narration", () => {
    const { content, narration, safe } = stageRegions("landscape", bottomLeft);
    if (!narration) throw new Error("the narration is on by default");
    expect(content.y).toBe(safe.y);
    expect(content.width).toBe(safe.width);
    expect(bottom(content)).toBeLessThan(narration.y);
  });

  it("lists the beats above the scene title, filling from the bottom", () => {
    const { list, title, step, place } = stageRegions("landscape", { ...bottomLeft, list: true });
    if (!list) throw new Error("the list is on");
    expect(step).toBeUndefined();
    expect(place).toBe("bottom");
    expect(bottom(list)).toBeLessThanOrEqual(title.y);
  });
});

describe("stageRegions: the beat list", () => {
  it("puts the list down the left, below the title, moves the content to its right, and drops the step band", () => {
    const { title, step, list, content, safe } = stageRegions("landscape", {
      ...captions,
      list: true,
    });
    if (!list) throw new Error("the list is on");
    expect(step).toBeUndefined();
    expect(list.x).toBe(safe.x);
    expect(list.y).toBeGreaterThan(bottom(title));
    expect(content.x).toBeGreaterThan(list.x + list.width);
    expect(content.x + content.width).toBe(safe.x + safe.width);
    expect(content.y).toBeLessThanOrEqual(list.y);
  });
});

describe("stageRegions", () => {
  it("keeps everything inside the 1920×1080 frame's 5% safe area", () => {
    const regions = stageRegions("landscape", captions);
    expect(regions.safe).toEqual({ x: 96, y: 54, width: 1728, height: 972 });
    for (const rect of [regions.title, regions.step, regions.narration, regions.content])
      expect(rect && inside(rect, regions.safe)).toBe(true);
  });

  it("stacks the title, then the step caption, then the content, then the narration", () => {
    const { title, step, narration, content } = stageRegions("landscape", captions);
    if (!step || !narration) throw new Error("both captions are on by default");
    expect(bottom(title)).toBeLessThanOrEqual(step.y);
    expect(bottom(step)).toBeLessThan(content.y);
    expect(bottom(content)).toBeLessThan(narration.y);
  });

  it("gives a disabled caption's band back to the content", () => {
    const both = stageRegions("landscape", captions);
    const noStep = stageRegions("landscape", { ...captions, step: false });
    const noNarration = stageRegions("landscape", { ...captions, narration: false });
    expect(noStep.step).toBeUndefined();
    expect(noStep.content.y).toBeLessThan(both.content.y);
    expect(noNarration.narration).toBeUndefined();
    expect(bottom(noNarration.content)).toBe(1026);
  });

  it("makes caption bands taller as the caption size grows", () => {
    const heights = (["S", "M", "L"] as const).map((size) => {
      const { step, narration } = stageRegions("landscape", { ...captions, size });
      return [step?.height ?? 0, narration?.height ?? 0];
    });
    const [s, m, l] = heights;
    expect(s?.[0]).toBeLessThan(m?.[0] ?? 0);
    expect(m?.[0]).toBeLessThan(l?.[0] ?? 0);
    expect(s?.[1]).toBeLessThan(m?.[1] ?? 0);
    expect(m?.[1]).toBeLessThan(l?.[1] ?? 0);
  });

  it("puts the logo inside 200×64 px in a corner of the safe area", () => {
    expect(logoBox("landscape", "top-right")).toEqual({ x: 1624, y: 54, width: 200, height: 64 });
    expect(logoBox("landscape", "bottom-right")).toEqual({
      x: 1624,
      y: 962,
      width: 200,
      height: 64,
    });
  });

  it("changes nothing when the logo is not on every frame", () => {
    expect(stageRegions("landscape", captions, undefined)).toEqual(
      stageRegions("landscape", captions),
    );
  });

  it("keeps the bands and the content clear of a logo shown on every frame", () => {
    const overlaps = (a: Rect, b: Rect) =>
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < bottom(b) && b.y < bottom(a);
    for (const corner of ["top-right", "bottom-right"] as const)
      for (const step of [true, false])
        for (const narration of [true, false]) {
          const regions = stageRegions("landscape", { ...captions, step, narration }, corner);
          const logo = logoBox("landscape", corner);
          for (const rect of [regions.title, regions.step, regions.narration, regions.content])
            if (rect) expect(overlaps(rect, logo)).toBe(false);
        }
  });

  it("narrows only the bands beside the logo, and keeps the narration centred", () => {
    const plain = stageRegions("landscape", captions);
    const top = stageRegions("landscape", captions, "top-right");
    expect(top.title.width).toBeLessThan(plain.title.width);
    expect(top.title.x).toBe(plain.title.x);
    expect(top.narration).toEqual(plain.narration);
    expect(top.content).toEqual(plain.content);

    const low = stageRegions("landscape", captions, "bottom-right");
    expect(low.title).toEqual(plain.title);
    const centre = (r?: Rect) => (r ? r.x + r.width / 2 : 0);
    expect(low.narration?.width).toBeLessThan(plain.narration?.width ?? 0);
    expect(centre(low.narration)).toBe(centre(plain.narration));
  });
});

describe("stageRegions: a vertical frame (decision 067)", () => {
  it("keeps clear of what YouTube Shorts lays over a video: more at the top, right and bottom", () => {
    expect(safeArea("vertical")).toEqual({ x: 65, y: 211, width: 885, height: 1306 });
    expect(safeArea("landscape")).toEqual({ x: 96, y: 54, width: 1728, height: 972 });
  });

  it("lays every band inside the vertical frame's safe area, and says which frame it is", () => {
    for (const place of ["top", "bottom"] as const) {
      const regions = stageRegions("vertical", { ...captions, place });
      expect(regions.stage).toEqual({ width: 1080, height: 1920 });
      for (const rect of [regions.title, regions.step, regions.narration, regions.content])
        expect(rect && inside(rect, regions.safe)).toBe(true);
    }
    expect(stageRegions("landscape", captions).stage).toEqual({ width: 1920, height: 1080 });
  });

  it("draws larger captions, for a phone held at arm's length (decision 068)", () => {
    const wide = stageRegions("landscape", captions).fonts;
    const tall = stageRegions("vertical", captions).fonts;
    expect(tall.step).toBeGreaterThan(wide.step);
    expect(tall.narration).toBeGreaterThan(wide.narration);
    expect(tall.title).toBeGreaterThan(wide.title);
  });

  it("puts the logo in a corner of the vertical safe area", () => {
    expect(logoBox("vertical", "top-right")).toEqual({ x: 750, y: 211, width: 200, height: 64 });
  });

  it("centres a progress-aligned logo on the vertical progress bar", () => {
    const logo = logoBox("vertical", "top-right", "progress");
    const bar = stageRegions("vertical", captions, "top-right", 1, "progress").progress;
    if (!bar) throw new Error("a vertical video has a progress bar");
    expect(logo).toEqual({ x: 750, y: 185, width: 200, height: 64 });
    expect(logo.y + logo.height / 2).toBe(bar.y + bar.height / 2);
    expect(logoBox("landscape", "top-right", "progress")).toEqual(
      logoBox("landscape", "top-right"),
    );
    expect(logoBox("vertical", "bottom-right", "progress")).toEqual(
      logoBox("vertical", "bottom-right"),
    );
  });
});

describe("stageRegions: the vertical column (decision 070)", () => {
  const column = (c = captions, lines = 2, logo?: "top-right" | "bottom-right") =>
    stageRegions("vertical", c, logo, lines);

  it("puts the words at the top in reading order, and the scene under them to the safe area's foot", () => {
    const { progress, title, step, narration, content, safe } = column();
    if (!progress) throw new Error("a vertical video has a progress bar");
    const order: Rect[] = [progress, title, step, narration, content].filter(
      (r): r is Rect => r !== undefined,
    );
    expect(order).toHaveLength(5);
    for (const [i, r] of order.entries()) {
      expect(inside(r, safe)).toBe(true);
      const before = order[i - 1];
      if (before) expect(bottom(before)).toBeLessThanOrEqual(r.y);
    }
    expect(progress.y).toBe(safe.y);
    expect(bottom(content)).toBe(bottom(safe));
  });

  it("draws the titles at the top whatever the captions' place, and lists no steps", () => {
    const listed = column({ ...captions, place: "bottom", list: true });
    expect(listed.place).toBe("top");
    expect(listed.list).toBeUndefined();
    expect(listed.step).toBeDefined();
  });

  it("gives the scene the room a caption turned off leaves", () => {
    const both = column().content;
    expect(column({ ...captions, narration: false }).content.height).toBeGreaterThan(both.height);
    expect(column({ ...captions, step: false }).content.height).toBeGreaterThan(both.height);
  });

  it("leaves the scene a third of the safe area at least, with three lines of the largest step caption", () => {
    for (const size of ["S", "M", "L"] as const) {
      const regions = column({ ...captions, size }, 3, "top-right");
      expect(regions.content.height).toBeGreaterThan(regions.safe.height / 3);
    }
  });

  it("has no progress bar in landscape", () => {
    expect(stageRegions("landscape", captions).progress).toBeUndefined();
  });
});

describe("subtitleBox: the interactive page's subtitle on the stage (12.8)", () => {
  it("is the narration band when the stage keeps one", () => {
    const regions = stageRegions("landscape", captions);
    expect(regions.narration).toBeDefined();
    expect(subtitleBox(regions, "landscape")).toEqual(regions.narration);
  });

  it("is two lines under the safe area of a vertical stage, which keeps no band", () => {
    const regions = stageRegions("vertical", { ...captions, narration: false, step: false });
    const box = subtitleBox(regions, "vertical");
    const safe = safeArea("vertical");
    expect(box.y).toBe(bottom(safe));
    expect(box.height).toBe(Math.ceil(NARRATION_LINES * regions.fonts.narration * LINE_HEIGHT));
    expect(bottom(box)).toBeLessThanOrEqual(stageOf("vertical").height);
    expect(box).toMatchObject({ x: safe.x, width: safe.width });
  });

  it("rests on the safe area's bottom edge of a landscape stage without a band, whose margin is too small", () => {
    const regions = stageRegions("landscape", { ...captions, narration: false });
    const box = subtitleBox(regions, "landscape");
    expect(bottom(box)).toBe(bottom(safeArea("landscape")));
    expect(box.height).toBe(Math.ceil(NARRATION_LINES * regions.fonts.narration * LINE_HEIGHT));
  });
});
