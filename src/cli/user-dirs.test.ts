import { describe, expect, it } from "vitest";
import { userDirs } from "./user-dirs.ts";

describe("where the app keeps things when started as a command", () => {
  it("keeps projects in ~/explain-it, as the Docker line does", () => {
    for (const platform of ["darwin", "linux"])
      expect(userDirs({ platform, home: "/home/sam", env: {} }).PROJECTS_DIR).toBe(
        "/home/sam/explain-it",
      );
  });

  it("keeps the cache and the settings where macOS keeps them", () => {
    expect(userDirs({ platform: "darwin", home: "/Users/sam", env: {} })).toMatchObject({
      CACHE_DIR: "/Users/sam/Library/Caches/explain-it",
      ENV_FILE: "/Users/sam/Library/Application Support/explain-it/.env",
    });
  });

  it("keeps them where Linux keeps them, and where XDG says when it says", () => {
    expect(userDirs({ platform: "linux", home: "/home/sam", env: {} })).toMatchObject({
      CACHE_DIR: "/home/sam/.cache/explain-it",
      ENV_FILE: "/home/sam/.config/explain-it/.env",
    });
    expect(
      userDirs({
        platform: "linux",
        home: "/home/sam",
        env: { XDG_CACHE_HOME: "/x/cache", XDG_CONFIG_HOME: "/x/config" },
      }),
    ).toMatchObject({ CACHE_DIR: "/x/cache/explain-it", ENV_FILE: "/x/config/explain-it/.env" });
    // Set but empty is not set: the folder stays absolute.
    expect(
      userDirs({ platform: "linux", home: "/home/sam", env: { XDG_CACHE_HOME: "" } }).CACHE_DIR,
    ).toBe("/home/sam/.cache/explain-it");
  });
});
