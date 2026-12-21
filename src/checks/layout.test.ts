import { describe, expect, it } from "vitest";
import { safeArea } from "../engine/overlays/regions.ts";
import type { Shape } from "../schema/checks.ts";
import { layoutWarnings } from "./layout.ts";

const rect = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];
const where = { scene: "intro", beat: "start", at: 2.5 };
const node = (id: string, x: number, y: number, zone?: string): Shape => ({
  kind: "node",
  id,
  ...(zone ? { zone } : {}),
  faces: [rect(x, y, 200, 120)],
});
const messages = (shapes: Shape[]) =>
  layoutWarnings(shapes, where, "landscape").map((w) => w.message);

describe("layoutWarnings: overlaps", () => {
  it("names two boxes on top of each other, with the depth", () => {
    const warnings = layoutWarnings(
      [node("app", 500, 400), node("idp", 650, 400)],
      where,
      "landscape",
    );
    expect(warnings).toEqual([
      {
        check: "overlap",
        ...where,
        px: 50,
        // For a fix to lay them out again.
        nodes: ["app", "idp"],
        message: 'node "app" and node "idp" overlap by 50 px',
      },
    ]);
  });

  it("lets shapes come within 4 px of each other", () => {
    expect(messages([node("app", 500, 400), node("idp", 697, 400)])).toEqual([]);
  });

  it("finds a node moved onto a zone it is not in, and not one on its own zone", () => {
    const zone: Shape = { kind: "zone", id: "server", polygon: rect(400, 300, 500, 400) };
    expect(messages([zone, node("api", 450, 350, "server")])).toEqual([]);
    expect(messages([zone, node("user", 450, 350)])).toEqual([
      'node "user" sits on zone "server", which it is not in, by 120 px',
    ]);
  });

  it("warns if a heading falls back onto its own platform", () => {
    const zone: Shape = { kind: "zone", id: "server", polygon: rect(400, 300, 500, 400) };
    const label: Shape = { kind: "zone-label", zone: "server", polygon: rect(420, 310, 160, 24) };
    expect(messages([zone, label])).toHaveLength(1);
  });

  it("finds a zone's label covered by a node", () => {
    const label: Shape = { kind: "zone-label", zone: "server", polygon: rect(420, 300, 160, 24) };
    expect(messages([label, node("run", 450, 310, "server")])).toEqual([
      'zone "server"\'s label is covered by node "run" by 14 px',
    ]);
  });

  it("finds an edge through a node it does not connect", () => {
    const edge: Shape = {
      kind: "edge",
      id: "send",
      from: "a",
      to: "c",
      points: [
        { x: 300, y: 460 },
        { x: 1200, y: 460 },
      ],
    };
    expect(
      messages([edge, node("a", 100, 400), node("b", 500, 400), node("c", 1200, 400)]),
    ).toEqual(['edge "send" runs through node "b" for 200 px']);
  });

  it("finds overlays covering nodes or each other, but not a callout on its own node", () => {
    const callout: Shape = {
      kind: "overlay",
      role: "callout",
      node: "idp",
      polygon: rect(560, 380, 200, 80),
    };
    const badge: Shape = {
      kind: "overlay",
      role: "badge",
      node: "app",
      polygon: rect(560, 380, 60, 30),
    };
    expect(messages([node("idp", 500, 400), callout])).toEqual([]);
    expect(messages([node("idp", 500, 400), callout, badge])).toEqual([
      'badge on "app" covers node "idp" by 10 px',
      'callout on "idp" and badge on "app" overlap by 30 px',
    ]);
  });
});

describe("layoutWarnings: off frame", () => {
  it("is the 1920 × 1080 stage less a 5 % margin", () => {
    expect(safeArea("landscape")).toEqual({ x: 96, y: 54, width: 1728, height: 972 });
  });

  it("measures a vertical video against its own safe area (decision 067)", () => {
    const app = node("app", 900, 400);
    expect(layoutWarnings([app], where, "landscape")).toEqual([]);
    expect(layoutWarnings([app], where, "vertical").map((w) => w.message)).toEqual([
      'node "app" leaves the safe area by 150 px',
    ]);
  });

  it("leaves out what is past it by less than the tenth of a pixel it reports, as a shape clipped to its edge is", () => {
    const caption: Shape = { kind: "overlay", role: "step", polygon: rect(95.96, 100, 400, 40) };
    expect(messages([caption])).toEqual([]);
  });

  it("names anything that leaves the safe area, and by how much", () => {
    const caption: Shape = { kind: "overlay", role: "step", polygon: rect(60, 100, 400, 40) };
    expect(messages([node("app", 1700, 400), caption])).toEqual([
      'node "app" leaves the safe area by 76 px',
      "the step caption leaves the safe area by 36 px",
    ]);
  });

  it("allows a progress-aligned logo to rise into the top margin, and no further", () => {
    const logo: Shape = { kind: "overlay", role: "logo", polygon: rect(750, 185, 200, 64) };
    expect(layoutWarnings([logo], where, "vertical").map((w) => w.message)).toEqual([
      "the logo leaves the safe area by 26 px",
    ]);
    expect(layoutWarnings([logo], where, "vertical", 26)).toEqual([]);
    const higher: Shape = { kind: "overlay", role: "logo", polygon: rect(750, 175, 200, 64) };
    expect(layoutWarnings([higher], where, "vertical", 26).map((w) => w.message)).toEqual([
      "the logo leaves the safe area by 10 px",
    ]);
    const title: Shape = { kind: "overlay", role: "title", polygon: rect(80, 185, 400, 40) };
    expect(layoutWarnings([title], where, "vertical", 26).map((w) => w.message)).toEqual([
      "the scene title leaves the safe area by 26 px",
    ]);
  });
});

it("reports an upright name under a badge, a box or another name", () => {
  const tag: Shape = {
    kind: "overlay",
    role: "node-label",
    node: "app",
    polygon: rect(320, 300, 160, 36),
  };
  for (const cover of [
    node("other", 325, 290),
    { ...tag, role: "badge" as const },
    { ...tag, node: "other" },
  ]) {
    expect(messages([tag, cover]).join(" ")).toContain('name of node "app"');
  }
});
