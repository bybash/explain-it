import { describe, expect, it } from "vitest";
import { isDark, readTheme } from "./theme.ts";

describe("the app's light or dark look", () => {
  it("follows the system until one is chosen", () => {
    expect(readTheme(null)).toBe("system");
    expect(isDark("system", { systemDark: true })).toBe(true);
    expect(isDark("system", { systemDark: false })).toBe(false);
  });

  it("keeps the one chosen, whatever the system says", () => {
    expect(readTheme("dark")).toBe("dark");
    expect(isDark("dark", { systemDark: false })).toBe(true);
    expect(isDark("light", { systemDark: true })).toBe(false);
  });

  it("reads only a theme it knows", () => {
    expect(readTheme("sepia")).toBe("system");
  });
});
