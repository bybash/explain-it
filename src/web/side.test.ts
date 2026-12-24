import { describe, expect, it } from "vitest";
import { readSide, sideKey } from "./side.ts";

describe("the panel beside the picture", () => {
  it("starts on the chat, and for a project made in the IDE on the editing, as the IDE has the chat (3.25)", () => {
    expect(readSide(null, "web")).toBe("chat");
    expect(readSide(null, "mcp")).toBe("edit");
  });

  it("reads back the tab chosen, and only one it knows", () => {
    expect(readSide("edit", "web")).toBe("edit");
    expect(readSide("chat", "mcp")).toBe("chat");
    expect(readSide("split", "web")).toBe("chat");
  });

  it("keeps the IDE's projects apart from the app's", () => {
    expect(sideKey("mcp")).not.toBe(sideKey("web"));
  });
});
