// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { madeWith } from "./mark.ts";

const mark = (): HTMLElement => {
  const parent = document.createElement("p");
  parent.append(...madeWith());
  return parent;
};

describe("madeWith", () => {
  it("says the words, then draws the logo, which is read out as its name", () => {
    const parent = mark();
    expect(parent.textContent).toBe("Made with ");
    const logo = parent.querySelector("svg");
    expect(logo?.getAttribute("role")).toBe("img");
    expect(logo?.getAttribute("aria-label")).toBe("explain it");
  });

  it("finds its own colours when several are on one page", () => {
    const logos = [mark(), mark()].map((parent) => {
      const ids = [...parent.querySelectorAll("[id]")].map((el) => el.id);
      const used = [...parent.querySelectorAll("[fill^=url]")].map((el) =>
        el.getAttribute("fill")?.slice('url("#'.length, -'")'.length),
      );
      return { ids, used };
    });
    for (const { ids, used } of logos) expect(new Set(used)).toEqual(new Set(ids));
    const all = logos.flatMap(({ ids }) => ids);
    expect(new Set(all).size).toBe(all.length);
  });

  it("takes the colour of the letters around `ai` from the page, so it reads in either mode", () => {
    expect(mark().querySelectorAll('[fill="currentColor"]').length).toBeGreaterThan(0);
  });
});
