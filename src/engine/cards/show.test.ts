import { describe, expect, it } from "vitest";
import type { CardPlan } from "../beats/build.ts";
import { closingCardOf, logoBottomRightOn, logoPlaceOf, logoShowsOn } from "./show.ts";

describe("logoShowsOn", () => {
  it("draws the logo on the cards that `show` names, or on every frame", () => {
    const where = (show: Parameters<typeof logoShowsOn>[0]) =>
      (["title", "end", "frames"] as const).filter((place) => logoShowsOn(show, place));
    expect(where("start")).toEqual(["title"]);
    expect(where("end")).toEqual(["end"]);
    expect(where("both")).toEqual(["title", "end"]);
    expect(where("all")).toEqual(["frames"]);
  });

  it("treats the title card closing the video as the end card", () => {
    expect(logoPlaceOf("title")).toBe("title");
    expect(logoPlaceOf("title-again")).toBe("end");
    expect(logoPlaceOf("end")).toBe("end");
  });
});

describe("closingCardOf (12.2)", () => {
  const card = (id: CardPlan["id"], start: number, end: number) => ({
    id,
    start,
    end,
    until: end,
  });

  it("is the card that closes the video, whichever it is: the end card, the title card again, or the logo", () => {
    expect(closingCardOf([card("title", 0, 4), card("end", 30, 36)])?.id).toBe("end");
    expect(closingCardOf([card("title", 0, 4), card("title-again", 30, 36)])?.id).toBe(
      "title-again",
    );
    expect(closingCardOf([card("logo", 30, 36)])?.id).toBe("logo");
  });

  it("is none when the video ends on its last scene, or opens on a title card alone", () => {
    expect(closingCardOf([])).toBeUndefined();
    expect(closingCardOf([card("title", 0, 4)])).toBeUndefined();
  });
});

describe("logoBottomRightOn (12.2)", () => {
  it("is true where a bottom-right logo shows on the card, or on every frame", () => {
    expect(logoBottomRightOn({ corner: "bottom-right", show: "both" }, "end")).toBe(true);
    expect(logoBottomRightOn({ corner: "bottom-right", show: "end" }, "title-again")).toBe(true);
    expect(logoBottomRightOn({ corner: "bottom-right", show: "all" }, "logo")).toBe(true);
  });

  it("is false for a top-right logo, one shown only at the start, or the logo-alone card's middle logo", () => {
    expect(logoBottomRightOn({ corner: "top-right", show: "all" }, "end")).toBe(false);
    expect(logoBottomRightOn({ corner: "bottom-right", show: "start" }, "end")).toBe(false);
    expect(logoBottomRightOn({ corner: "bottom-right", show: "end" }, "logo")).toBe(false);
  });
});
