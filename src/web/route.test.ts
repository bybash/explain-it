import { describe, expect, it } from "vitest";
import { gateSteps, projectHref, route, staysAt } from "./route.ts";

describe("route", () => {
  it("names the page an address shows", () => {
    expect(route("")).toEqual({ page: "list" });
    expect(route("#/settings")).toEqual({ page: "settings" });
    expect(route("#/settings/story")).toEqual({ page: "settings", section: "story" });
    expect(route("#/settings/nonsense")).toEqual({ page: "settings" });
    expect(route("#/connect")).toEqual({ page: "connect" });
    expect(route("#/make?explain=abc_-1")).toEqual({ page: "make", payload: "abc_-1" });
    expect(route("#/projects/oauth-login")).toEqual({ page: "project", slug: "oauth-login" });
    expect(route("#/projects/oauth-login/style")).toEqual({
      page: "project",
      slug: "oauth-login",
      gate: "style",
    });
    expect(route("#/projects/oauth-login/script/code")).toEqual({
      page: "project",
      slug: "oauth-login",
      gate: "script",
      beat: "code",
    });
    expect(route("#/projects/oauth-login/nonsense")).toEqual({
      page: "project",
      slug: "oauth-login",
    });
  });
});

describe("projectHref", () => {
  it("links to a project, a gate, or a beat in the Script gate, and reads back as it", () => {
    expect(projectHref("oauth login")).toBe("#/projects/oauth%20login");
    expect(projectHref("oauth", "style")).toBe("#/projects/oauth/style");
    const toBeat = projectHref("oauth", "script", "code");
    expect(toBeat).toBe("#/projects/oauth/script/code");
    expect(route(toBeat)).toEqual({ page: "project", slug: "oauth", gate: "script", beat: "code" });
  });
});

describe("gateSteps", () => {
  it("opens every gate up to the one reached, and shows the one viewed", () => {
    expect(gateSteps("style", "graph")).toEqual([
      { gate: "graph", state: "done", open: true, viewed: true },
      { gate: "script", state: "done", open: true, viewed: false },
      { gate: "style", state: "current", open: true, viewed: false },
      { gate: "preview", state: "next", open: false, viewed: false },
      { gate: "render", state: "next", open: false, viewed: false },
    ]);
  });

  it("shows the gate reached when none is requested, or one not reached yet", () => {
    expect(gateSteps("script").find((s) => s.viewed)?.gate).toBe("script");
    expect(gateSteps("script", "render").find((s) => s.viewed)?.gate).toBe("script");
  });
});

describe("staysAt", () => {
  const script = { slug: "oauth", gate: "script", reached: "style" } as const;

  it("is so at the same gate, whichever beat is named", () => {
    expect(staysAt(script, route("#/projects/oauth/script"))).toBe(true);
    expect(staysAt(script, route("#/projects/oauth/script/beat-2"))).toBe(true);
  });

  it("is not at another gate, project or page", () => {
    for (const hash of ["#/projects/oauth/graph", "#/projects/other/script", "#/", "#/settings"])
      expect(staysAt(script, route(hash))).toBe(false);
  });

  it("takes a gate not reached yet as the one reached, where the page goes back to", () => {
    expect(staysAt({ ...script, reached: "script" }, route("#/projects/oauth/render"))).toBe(true);
    expect(staysAt(script, route("#/projects/oauth/render"))).toBe(false);
  });

  it("takes a project's own address as the gate it has reached", () => {
    expect(staysAt(script, route("#/projects/oauth"))).toBe(false);
    expect(staysAt({ ...script, reached: "script" }, route("#/projects/oauth"))).toBe(true);
  });
});
