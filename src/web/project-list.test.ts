import { describe, expect, it } from "vitest";
import { findProjects, gateProgress, sinceLabel } from "./project-list.ts";

const named = (...names: string[]) => names.map((name) => ({ name, slug: name.toLowerCase() }));
const names = (found: readonly { readonly name: string }[]) => found.map((p) => p.name);

describe("finding a project", () => {
  const projects = named("OAuth login", "Photo upload", "Login with a café card");

  it("lists every project, in its order, until something is typed", () => {
    expect(names(findProjects(projects, "  "))).toEqual(names(projects));
  });

  it("matches every word typed, in any order and case", () => {
    expect(names(findProjects(projects, "LOGIN oauth"))).toEqual(["OAuth login"]);
    expect(names(findProjects(projects, "login"))).toEqual([
      "OAuth login",
      "Login with a café card",
    ]);
  });

  it("matches with or without accents", () => {
    expect(names(findProjects(projects, "cafe"))).toEqual(["Login with a café card"]);
  });

  it("finds a renamed project by its folder's name", () => {
    expect(names(findProjects([{ name: "Sign-in video", slug: "oauth-render" }], "oauth"))).toEqual(
      ["Sign-in video"],
    );
  });
});

describe("how far a project has got", () => {
  it("counts the gate it is at", () => {
    expect(gateProgress("graph")).toEqual({ step: 1, of: 5 });
    expect(gateProgress("render")).toEqual({ step: 5, of: 5 });
  });
});

describe("when a project was last changed", () => {
  const now = new Date("2026-11-21T12:00:00.000Z");
  const since = (iso: string) => sinceLabel(iso, now, "en");

  it("says it in the largest unit that fits", () => {
    expect(since("2026-11-21T11:59:40.000Z")).toBe("just now");
    expect(since("2026-11-21T11:45:00.000Z")).toBe("15 minutes ago");
    expect(since("2026-11-21T09:10:00.000Z")).toBe("2 hours ago");
    expect(since("2026-11-20T09:30:00.000Z")).toBe("yesterday");
    expect(since("2026-11-18T12:00:00.000Z")).toBe("3 days ago");
  });

  it("gives the date once it is over a month ago", () => {
    expect(since("2026-09-02T12:00:00.000Z")).toBe("Sep 2, 2026");
  });

  it("does not speak of the future when a clock is a little ahead", () => {
    expect(since("2026-11-21T12:00:30.000Z")).toBe("just now");
  });
});
