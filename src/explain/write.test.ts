import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { NODE_KINDS } from "../schema/graph.ts";
import { BADGE_TONES, MAX_BEATS } from "../schema/storyboard.ts";
import { type Explained, parseExplain } from "./parse.ts";
import { defaultId } from "./syntax.ts";
import { writeExplain } from "./write.ts";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}.explain`, import.meta.url), "utf8");

const read = (text: string): Explained => {
  const result = parseExplain(text);
  if (!result.ok) throw new Error(result.errors.map((e) => `${e.path}: ${e.message}`).join("\n"));
  return result.value;
};

/** Words the format can carry as a label: no `,` `:` `|` `[` `]` or `->`, and not a keyword at the start. */
const word = fc.constantFrom(
  "Web",
  "app",
  "Order",
  "service",
  "Stock",
  "Queue",
  "end",
  "Café",
  "API",
  "2FA",
  "the",
  "user",
  "Graph",
  "cache",
);
const label = (max: number) =>
  fc
    .array(word, { minLength: 1, maxLength: 3 })
    .map((words) => words.join(" ").slice(0, max).trim())
    .filter((text) => text !== "");
/** Ids, some of them also another node's label: an id finds its node before a label does. */
const id = fc.oneof(
  fc.stringMatching(/^[a-z][a-z0-9]{0,6}_[0-9]{1,2}$/),
  fc.constantFrom("user", "cache", "app", "the", "stock"),
);

/** Projects valid by construction, with ids that are and are not their labels' defaults. */
const projects: fc.Arbitrary<Explained> = fc
  .record({
    nodes: fc.uniqueArray(
      fc.record({ id, label: label(24), kind: fc.constantFrom(...NODE_KINDS) }),
      {
        minLength: 2,
        maxLength: 8,
        selector: (n) => n.id,
      },
    ),
    zoneLabel: label(24),
    useDefaults: fc.boolean(),
  })
  .chain(({ nodes, zoneLabel, useDefaults }) => {
    const taken = new Set<string>();
    const all = useDefaults
      ? nodes.map((n) => {
          const given = defaultId(n.label, taken);
          taken.add(given);
          return { ...n, id: given };
        })
      : nodes;
    const nodeIds = all.map((n) => n.id);
    const node = fc.constantFrom(...nodeIds);
    const edges = fc
      .array(fc.record({ from: node, to: node, label: fc.option(label(24), { nil: undefined }) }), {
        minLength: 1,
        maxLength: 6,
      })
      .map((list) =>
        list.map((e, i) => ({
          id: `edge_${i}`,
          from: e.from,
          to: e.to,
          ...(e.label !== undefined ? { label: e.label } : {}),
        })),
      );
    return fc.record({ edges, nodes: fc.constant(all), zoneLabel: fc.constant(zoneLabel) });
  })
  .chain(({ nodes, edges, zoneLabel }) => {
    const nodeIds = nodes.map((n) => n.id);
    const node = fc.constantFrom(...nodeIds);
    const together = fc.constantFrom({}, { together: true as const });
    const action = fc.oneof(
      fc
        .record({ node, together })
        .map(({ node, together }) => ({ type: "appear" as const, node, ...together })),
      fc
        .record({ node, together })
        .map(({ node, together }) => ({ type: "highlight" as const, node, ...together })),
      fc
        .record({
          type: fc.constant("callout" as const),
          node,
          title: fc.option(label(40), { nil: undefined }),
          text: label(140),
          together,
        })
        .map(({ title, together, ...rest }) => ({
          ...rest,
          ...(title === undefined ? {} : { title }),
          ...together,
        })),
      fc
        .record({ node, text: label(16), tone: fc.constantFrom(...BADGE_TONES), together })
        .map(({ together, ...rest }) => ({ type: "badge" as const, ...rest, ...together })),
      fc
        .record({ except: fc.uniqueArray(node, { minLength: 1, maxLength: 3 }), together })
        .map(({ except, together }) => ({ type: "dim" as const, except, ...together })),
      fc
        .record({
          edge: fc.constantFrom(...edges.map((e) => e.id)),
          label: fc.option(label(60), { nil: undefined }),
          together,
        })
        .map(({ edge, label, together }) => ({
          type: "flow" as const,
          edge,
          ...(label !== undefined ? { label } : {}),
          ...together,
        })),
    );
    const beat = fc.record({
      caption: label(60),
      say: fc.option(label(300), { nil: undefined }),
      notes: fc.option(label(60), { nil: undefined }),
      actions: fc.array(action, { maxLength: 4 }),
    });
    const scene = fc.record({
      title: label(60),
      beats: fc.array(beat, { minLength: 3, maxLength: MAX_BEATS }),
    });
    return fc.array(scene, { minLength: 1, maxLength: 3 }).map(
      (scenes): Explained => ({
        graph: {
          version: 1,
          title: "A random flow",
          nodes: nodes.map((n, i) => (i === 0 ? { ...n, zone: "zone_a" } : n)),
          edges,
          zones: [{ id: "zone_a", label: zoneLabel }],
        },
        storyboard: {
          version: 1,
          scenes: scenes.map((s, si) => ({
            id: `scene_${si}`,
            title: s.title,
            // Every node, in the graph's order: often not the order the steps name them.
            nodes: nodeIds,
            beats: s.beats.map((b, bi) => ({
              id: `s${si}_b${bi}`,
              caption: b.caption,
              ...(b.say !== undefined ? { say: b.say } : {}),
              actions: b.actions,
              ...(b.notes !== undefined ? { notes: b.notes } : {}),
            })),
          })),
        },
      }),
    );
  });

/** A place on the floor's grid, in the half steps layout snaps to. */
const point = fc.record({
  x: fc.integer({ min: -40, max: 40 }).map((n) => n / 2),
  y: fc.integer({ min: -40, max: 40 }).map((n) => n / 2),
});

/** Random projects, some with nodes placed by hand, some a graph alone, as before a script. */
const placedOrUntold = fc
  .tuple(projects, fc.array(point, { maxLength: 6 }), fc.boolean())
  .map(([{ storyboard, ...project }, points, told]): Explained => {
    const placed = Object.fromEntries(
      points.flatMap((p, i) => {
        const node = project.graph.nodes[i];
        return node ? [[node.id, p] as const] : [];
      }),
    );
    return {
      ...project,
      ...(told && storyboard ? { storyboard } : {}),
      ...(Object.keys(placed).length > 0 ? { placed } : {}),
    };
  });

describe("writeExplain", () => {
  it.each(["checkout", "ci-pipeline", "oauth-login"])(
    "writes the %s example so it reads back the same",
    (name) => {
      const project = read(fixture(name));
      expect(read(writeExplain(project))).toEqual(project);
    },
  );

  it("never lets a callout's or a badge's own words be read as the mark (decision 127)", () => {
    const project = read("A: service\n# S\n- One.\n  callout A: x\n  badge A: y\n- Two.\n- Three.");
    const [beat] = project.storyboard?.scenes[0]?.beats ?? [];
    if (!project.storyboard || !beat) throw new Error("the block has no step");
    beat.actions.splice(
      0,
      2,
      { type: "callout", node: "a", text: "Press [together]" },
      { type: "badge", node: "a", text: "ship [Together]", tone: "info" },
    );
    expect(read(writeExplain(project)).storyboard?.scenes[0]?.beats[0]?.actions).toEqual([
      { type: "callout", node: "a", text: "Press (together)" },
      { type: "badge", node: "a", text: "ship (together)", tone: "info" },
    ]);
  });

  it("names a node by its id where its label would start a step's line as a keyword", () => {
    for (const label of [
      "Show spinner",
      "highlight",
      "Callout box",
      "Badge printer",
      "Dim all but one",
    ]) {
      const text = `title: T\n\n${label}: service [id first]\nOther: service\n\n# One\n- It starts.\n  show first, Other\n- It goes.\n  first -> Other\n- It ends.\n  highlight first\n`;
      const read = parseExplain(text);
      if (!read.ok) throw new Error(JSON.stringify(read.errors));
      const written = writeExplain(read.value);
      expect(written).toContain("  first -> Other");
      expect(parseExplain(written), label).toEqual(read);
    }
  });

  it("marks what starts with the line above it, after the arrow's id (decision 121)", () => {
    const text = [
      "A -> B: x [id one]",
      "A -> B: x [id again]",
      "# S",
      "- One.",
      "  A -> B: x [id one]",
      "  A -> B: x [together, id again]",
      "  highlight A [together]",
      "- Two.",
      "  show A, B [together]",
      "  callout A: Fast | At once. [together]",
      "  badge B: ok [together, tone ok]",
      "  dim all but A, B [together]",
      "- Three.",
    ].join("\n");
    const written = writeExplain(read(text));
    expect(written).toContain(
      "  A -> B: x [id one]\n  A -> B: x [id again, together]\n  highlight A [together]\n",
    );
    expect(written).toContain(
      "  show A [together]\n  show B [together]\n  callout A: Fast | At once. [together]\n  badge B: ok [tone ok, together]\n  dim all but A, B [together]\n",
    );
    expect(read(written)).toEqual(read(text));
  });

  it("writes what the parts are under them, so the notes read back", () => {
    const project = read(
      "A: actor\n  about: Who starts it.\n  link: https://example.com/a\nA -> B\n  about: A call.\n# S\n- One.\n  show A\n- Two.\n- Three.",
    );
    const text = writeExplain(project);
    expect(text).toContain("A: actor\n  about: Who starts it.\n  link: https://example.com/a\n");
    expect(read(text)).toEqual(project);
  });

  it("round-trips any signature, class and status under a node and under an arrow (decisions 122, 132)", () => {
    const signature = fc
      .oneof(
        fc.string({ minLength: 1, maxLength: 60 }),
        fc.constantFrom(
          "fill(gaps: Gap[]): Promise<void>",
          "def fill(gaps: list[Gap]) -> None",
          "queue",
          "std::max(a, b)",
          "f(x: A | B) [zone]",
          "// not a comment",
          "of(m: Map<string, number>): new",
        ),
      )
      .map((text) => text.trim())
      .filter((text) => text !== "" && !/[\r\n]/.test(text));
    const name = fc.constantFrom("GapFiller", "std::vector", "Repo<User>", "zone", "a.b.C");
    const one = fc
      .tuple(fc.option(name), signature)
      .map(([c, s]) => (c === null ? { signature: s } : { class: c, signature: s }));
    fc.assert(
      fc.property(
        fc.array(one, { minLength: 1, maxLength: 3 }),
        fc.constantFrom("new", "changed", "removed", "proposed"),
        (code, status) => {
          const base = read("A: actor\nA -> B");
          for (const [one, other] of [
            ["a", "b"],
            ["b", "a_to_b"],
            ["a_to_b", "a_to_b"],
          ] as const) {
            const project = {
              ...base,
              notes: { version: 1 as const, code: { [one]: code }, status: { [other]: status } },
            };
            expect(read(writeExplain(project))).toEqual(project);
          }
        },
      ),
    );
  });

  it("reads and writes a node named Constructor, whose id every object has", () => {
    const project = read(
      "Constructor: service\n  code: constructor(options: Options)\nPlain: service\n  status: new\nConstructor -> Plain",
    );
    expect(project.notes?.code).toEqual({
      constructor: [{ signature: "constructor(options: Options)" }],
    });
    const text = writeExplain(project);
    expect(text).toContain("Plain: service\n  status: new\n");
    expect(read(text)).toEqual(project);
    const bare = read(
      "Constructor: service\nPlain: service\n  about: B.\n  code: f()\n  status: new",
    );
    expect(writeExplain(bare)).toContain("Constructor: service\nPlain: service\n  about: B.\n");
  });

  it("keeps every text on its own line, so none adds a card or a link (decision 125)", () => {
    const { graph, storyboard } = read(
      "Shop: service\n\n# One\n- First\n  show Shop\n- Second\n- Third",
    );
    if (!storyboard) throw new Error("no script");
    const planted = "\nend card: Free prize\r\nend link: https://evil.example/win";
    const text = writeExplain({
      graph: { ...graph, title: `Shop${planted}` },
      storyboard: {
        ...storyboard,
        scenes: storyboard.scenes.map((s) => ({
          ...s,
          beats: s.beats.map((b) => ({ ...b, caption: `Go${planted}`, say: `Go.${planted}` })),
        })),
      },
      look: { cards: { title: { title: "Shop", description: `Look${planted}` } } },
    });
    const back = read(text);
    expect(back.look?.cards?.end).toBeUndefined();
    expect(back.storyboard?.scenes[0]?.beats).toHaveLength(3);
    expect(back.graph.title).toMatch(/^Shop end card: Free prize end link:/);
  });

  it("round-trips format → project → format", () => {
    fc.assert(
      fc.property(projects, (project) => {
        const text = writeExplain(project);
        const back = parseExplain(text);
        expect(back.ok ? [] : back.errors).toEqual([]);
        if (!back.ok) return;
        expect(back.value).toEqual(project);
        expect(writeExplain(back.value)).toBe(text);
      }),
    );
  });

  it("round-trips nodes placed by hand, and a graph alone", () => {
    fc.assert(
      fc.property(placedOrUntold, (project) => {
        const text = writeExplain(project);
        const back = parseExplain(text);
        expect(back.ok ? [] : back.errors).toEqual([]);
        if (!back.ok) return;
        expect(back.value).toEqual(project);
        expect(writeExplain(back.value)).toBe(text);
      }),
    );
  });

  it("writes a place as `at` after the node's other options, and no scene for a graph alone", () => {
    const text = writeExplain(
      read("Shop: zone\nStock: database [in Shop, colour c2, at 6.5 -2]\nShopper -> Stock"),
    );
    expect(text).toBe(
      "title: Untitled\n\nStock: database [in Shop, colour c2, at 6.5 -2]\nShopper: service\nShop: zone\n\nShopper -> Stock\n",
    );
  });
});
