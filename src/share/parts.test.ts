import { describe, expect, it } from "vitest";
import graphJson from "../../examples/oauth-login/graph.json" with { type: "json" };
import storyboardJson from "../../examples/oauth-login/storyboard.json" with { type: "json" };
import { formatErrors, type Validated } from "../schema/errors.ts";
import { parseGraph } from "../schema/graph.ts";
import { parseNotes } from "../schema/notes.ts";
import { parseStoryboard } from "../schema/storyboard.ts";
import { aboutPart } from "./parts.ts";

const unwrap = <T>(result: Validated<T>): T => {
  if (!result.ok) throw new Error(formatErrors(result.errors).join("\n"));
  return result.value;
};
const graph = unwrap(parseGraph(graphJson));
const storyboard = unwrap(parseStoryboard(storyboardJson, graph));

describe("aboutPart", () => {
  it("says what a node is and what each beat it is in does with it, in story order", () => {
    const idp = aboutPart({ kind: "node", id: "idp" }, { graph, storyboard });
    expect(idp?.label).toBe("Identity provider");
    expect(idp?.what).toBe("An outside service.");
    const beats = idp?.beats.map((b) => b.beat);
    expect(beats?.slice(0, 3)).toEqual(["hand_off", "consent", "code"]);
    const consent = idp?.beats.find((b) => b.beat === "consent");
    expect(consent?.doing).toContain("It is highlighted.");
    expect(consent?.doing.some((d) => d.startsWith("It shows a card:"))).toBe(true);
    expect(idp?.beats.find((b) => b.beat === "code")?.doing[0]).toMatch(/^It sends/);
  });

  it("names a node's zone, and a beat that keeps it in focus", () => {
    const app = aboutPart({ kind: "node", id: "app" }, { graph, storyboard });
    expect(app?.what).toBe("A service, in Your backend.");
    expect(app?.beats.find((b) => b.beat === "done")?.doing).toContain(
      "The beat keeps it in focus.",
    );
  });

  it("says where an edge goes and the beat that flows it, with its label", () => {
    const login = aboutPart({ kind: "edge", id: "login" }, { graph, storyboard });
    expect(login?.label).toBe("GET /login");
    expect(login?.what).toBe("From Browser to Web app.");
    expect(login?.beats).toEqual([
      {
        beat: "hand_off",
        caption: "The app hands off to the identity provider.",
        doing: ['It carries "GET /login" from Browser to Web app.'],
      },
    ]);
  });

  it("adds the notes from notes.json, on the part and for a beat", () => {
    const notes = unwrap(
      parseNotes(
        {
          version: 1,
          nodes: { idp: "Google, Okta or any OpenID provider." },
          beats: { consent: { nodes: { idp: "Asks for the password, once." } } },
        },
        graph,
        storyboard,
      ),
    );
    const idp = aboutPart({ kind: "node", id: "idp" }, { graph, storyboard, notes });
    expect(idp?.note).toBe("Google, Okta or any OpenID provider.");
    expect(idp?.beats.find((b) => b.beat === "consent")?.note).toBe("Asks for the password, once.");
  });

  it("has something to say of every node and edge of the example, in a beat it is in", () => {
    const refs = [
      ...graph.nodes.map((n) => ({ kind: "node" as const, id: n.id })),
      ...graph.edges.map((e) => ({ kind: "edge" as const, id: e.id })),
    ];
    for (const ref of refs) {
      const about = aboutPart(ref, { graph, storyboard });
      expect(about?.beats.length, `${ref.kind} ${ref.id}`).toBeGreaterThan(0);
      expect(
        about?.beats.some((b) => b.doing.length > 0),
        `${ref.kind} ${ref.id}`,
      ).toBe(true);
    }
  });

  it("knows nothing of a part the graph does not have", () => {
    expect(aboutPart({ kind: "node", id: "nope" }, { graph, storyboard })).toBeUndefined();
  });
});

describe("parseNotes", () => {
  it("names a note on a part or a beat that is not there", () => {
    const parsed = parseNotes(
      {
        version: 1,
        nodes: { ghost: "Not in the graph." },
        beats: { nowhere: {}, consent: { edges: { nope: "No such edge." } } },
      },
      graph,
      storyboard,
    );
    expect(parsed.ok ? [] : formatErrors(parsed.errors)).toEqual([
      "nodes.ghost: no such node",
      "beats.nowhere: no such beat",
      "beats.consent.edges.nope: no such edge",
    ]);
  });

  it("leaves out a stale note when reading, so a renamed part never stops a render", () => {
    const parsed = parseNotes(
      {
        version: 1,
        nodes: { idp: "Kept.", ghost: "Gone." },
        beats: { nowhere: { nodes: { idp: "Gone." } }, consent: { edges: { nope: "Gone." } } },
      },
      graph,
      storyboard,
      { stale: "drop" },
    );
    expect(parsed).toEqual({
      ok: true,
      value: { version: 1, nodes: { idp: "Kept." }, beats: { consent: { edges: {} } } },
    });
  });

  it("keeps a note short enough to read at a glance", () => {
    const parsed = parseNotes({ version: 1, nodes: { idp: "x".repeat(281) } }, graph, storyboard);
    expect(parsed.ok).toBe(false);
  });
});
