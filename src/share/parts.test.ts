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
  it("names a node, its kind and what it gets and sends, and says nothing more than its author wrote", () => {
    const idp = aboutPart({ kind: "node", id: "idp" }, { graph });
    expect(idp).toEqual({
      kind: "node",
      id: "idp",
      label: "Identity provider",
      what: "Outside service",
      flows: [
        { way: "gets", what: "authorize", other: "Browser" },
        { way: "gets", what: "code + client secret", other: "Web app" },
        { way: "sends", what: "authorization code", other: "Browser" },
        { way: "sends", what: "access token", other: "Web app" },
      ],
    });
  });

  it("names a node's zone, and an edge's ends", () => {
    expect(aboutPart({ kind: "node", id: "app" }, { graph })?.what).toBe("Service in Your backend");
    const login = aboutPart({ kind: "edge", id: "login" }, { graph });
    expect(login?.label).toBe("GET /login");
    expect(login?.what).toBe("From Browser to Web app");
  });

  it("names only the other end of an edge without a label, and lists no flows for an edge", () => {
    const edges = graph.edges.map(({ label: _, ...edge }) => edge);
    const user = aboutPart({ kind: "node", id: "user" }, { graph: { ...graph, edges } });
    expect(user?.flows).toEqual([{ way: "sends", other: "Browser" }]);
    expect(aboutPart({ kind: "edge", id: "login" }, { graph })?.flows).toBeUndefined();
  });

  it("adds the author's description, link, and note for the beat on screen", () => {
    const notes = unwrap(
      parseNotes(
        {
          version: 1,
          nodes: { idp: "Google, Okta or any OpenID provider." },
          links: { nodes: { idp: "https://openid.net/developers/how-connect-works/" } },
          beats: { consent: { nodes: { idp: "Asks for the password, once." } } },
        },
        graph,
        storyboard,
      ),
    );
    const idp = aboutPart({ kind: "node", id: "idp" }, { graph, notes }, "consent");
    expect(idp?.note).toBe("Google, Okta or any OpenID provider.");
    expect(idp?.link).toBe("https://openid.net/developers/how-connect-works/");
    expect(idp?.now).toBe("Asks for the password, once.");
    expect(aboutPart({ kind: "node", id: "idp" }, { graph, notes }, "code")?.now).toBeUndefined();
  });

  it("adds the code a node is, and whether it exists yet (decision 122)", () => {
    const code = [{ class: "IdP", signature: "authorize(client: string): Code" }];
    const notes = {
      version: 1 as const,
      code: { idp: code },
      status: { idp: "proposed" as const },
    };
    const idp = aboutPart({ kind: "node", id: "idp" }, { graph, notes });
    expect(idp).toMatchObject({ code, status: "proposed" });
    const app = aboutPart({ kind: "node", id: "app" }, { graph, notes });
    expect(app).not.toHaveProperty("code");
    expect(app).not.toHaveProperty("status");
  });

  it("adds the code an edge is, and whether it exists yet (decision 132)", () => {
    const code = [{ signature: "GET /login" }];
    const notes = {
      version: 1 as const,
      code: { login: code },
      status: { login: "removed" as const },
    };
    const login = aboutPart({ kind: "edge", id: "login" }, { graph, notes });
    expect(login).toMatchObject({ code, status: "removed" });
    const app = aboutPart({ kind: "node", id: "app" }, { graph, notes });
    expect(app).not.toHaveProperty("status");
  });

  it("says nothing of a node called constructor that nobody wrote of", () => {
    const node = { id: "constructor", kind: "service" as const, label: "Constructor" };
    const notes = {
      version: 1 as const,
      nodes: { idp: "Note." },
      code: { idp: [{ signature: "f()" }] },
      status: { idp: "new" as const },
      links: { nodes: { idp: "https://example.com" } },
    };
    const project = { graph: { nodes: [node], edges: [], zones: [] }, notes };
    expect(aboutPart({ kind: "node", id: "constructor" }, project)).toEqual({
      kind: "node",
      id: "constructor",
      label: "Constructor",
      what: "Service",
    });
  });

  it("knows nothing of a part the graph does not have", () => {
    expect(aboutPart({ kind: "node", id: "nope" }, { graph })).toBeUndefined();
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

  it("takes only http and https links, to parts the graph has", () => {
    const parsed = parseNotes(
      {
        version: 1,
        links: { nodes: { idp: "javascript:alert(1)", ghost: "https://example.com" } },
      },
      graph,
      storyboard,
    );
    expect(parsed.ok ? [] : formatErrors(parsed.errors).map((e) => e.split(":")[0])).toEqual([
      "links.nodes.idp",
    ]);
    const stale = parseNotes(
      {
        version: 1,
        links: { nodes: { idp: "https://example.com", ghost: "https://example.com" } },
      },
      graph,
      storyboard,
      { stale: "drop" },
    );
    expect(stale.ok && stale.value.links).toEqual({ nodes: { idp: "https://example.com" } });
  });

  it("keeps a note short enough to read at a glance", () => {
    const parsed = parseNotes({ version: 1, nodes: { idp: "x".repeat(281) } }, graph, storyboard);
    expect(parsed.ok).toBe(false);
  });
});
