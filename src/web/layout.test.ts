import { describe, expect, it } from "vitest";
import { layoutChoices, layoutKey, readLayout, shownLayout, withPanel } from "./layout.ts";

describe("the project page's layout", () => {
  it("is what was chosen, while it fits", () => {
    for (const layout of ["chat", "split", "panel"] as const)
      expect(shownLayout(layout, { wide: true })).toBe(layout);
    expect(shownLayout("panel", { wide: false })).toBe("panel");
  });

  it("has no split on a narrow screen: the chat stands in, and the choice is kept", () => {
    expect(layoutChoices({ wide: true })).toEqual(["chat", "split", "panel"]);
    expect(layoutChoices({ wide: false })).toEqual(["chat", "panel"]);
    expect(shownLayout("split", { wide: false })).toBe("chat");
  });

  it("shows a gate's panel beside the chat where there is room, else in its place", () => {
    expect(withPanel("chat", { wide: true })).toBe("split");
    expect(withPanel("chat", { wide: false })).toBe("panel");
    expect(withPanel("panel", { wide: true })).toBe("panel");
  });

  it("starts split, and reads only a layout it knows", () => {
    expect(readLayout(null, "web")).toBe("split");
    expect(readLayout("sideways", "web")).toBe("split");
    expect(readLayout("chat", "web")).toBe("chat");
  });

  it("starts a project made in the IDE on its panel, as the IDE's chat is beside it (3.25)", () => {
    expect(readLayout(null, "mcp")).toBe("panel");
    expect(readLayout("sideways", "mcp")).toBe("panel");
    expect(readLayout("split", "mcp")).toBe("split");
  });

  it("keeps the layout chosen for the IDE's projects apart from the app's", () => {
    expect(layoutKey("mcp")).not.toBe(layoutKey("web"));
  });
});
