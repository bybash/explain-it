// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../schema/config.ts";
import { captionWriter } from "./caption.ts";
import { type OverlayDrawing, renderOverlays } from "./html.ts";
import { stageRegions } from "./regions.ts";
import { overlayTarget } from "./tweens.ts";

const regions = stageRegions("landscape", { ...DEFAULT_CONFIG.captions, list: true });
const lines: OverlayDrawing[] = [
  "A user signs in.",
  "The app hands off.",
  "The code comes back.",
].map((text, index) => ({ kind: "list", id: `list-${index}`, text, scene: "sign_in", index }));
const on = (...ids: number[]) =>
  Object.fromEntries(ids.map((i) => [overlayTarget(`list-${i}`), { opacity: 1 }]));

const stage = () => {
  const root = document.createElement("div");
  return { pose: renderOverlays(root, lines, regions, []), markup: () => root.innerHTML };
};

describe("renderOverlays", () => {
  it("draws the beat list the same however the player got to a moment", () => {
    const seeked = stage();
    seeked.pose(on(0, 1, 2));
    seeked.pose(on(0));
    const fresh = stage();
    fresh.pose(on(0));
    expect(seeked.markup()).toBe(fresh.markup());
  });
});

it("colours the longest whole scene name in steps, narration and lists without changing the words", () => {
  const text = "GitHub Actions, github's İSTANBUL. GitHubber, app and C++ <i>.";
  const nodes = [
    { label: "GitHub", category: "c1" },
    { label: "GitHub Actions", category: "c2" },
    { label: "İstanbul", category: "c3" },
    { label: "App", category: "c4" },
    { label: "app", category: "c5" },
    { label: "C++", category: "accent" },
  ];
  for (const kind of ["step", "narration", "list"] as const) {
    const root = document.createElement("div");
    renderOverlays(
      root,
      [{ kind, id: "a", text, scene: "s", index: 0 }],
      kind === "list" ? regions : stageRegions("landscape", DEFAULT_CONFIG.captions),
      [],
      captionWriter(nodes),
    );
    const caption = root.querySelector(".caption-text");
    expect(caption?.textContent).toBe(text);
    expect([...root.querySelectorAll("span")].map((s) => [s.textContent, s.style.color])).toEqual([
      ["GitHub Actions", "var(--mention-c2)"],
      ["github", "var(--mention-c1)"],
      ["İSTANBUL", "var(--mention-c3)"],
      ["C++", "var(--mention-accent)"],
    ]);
  }
});
