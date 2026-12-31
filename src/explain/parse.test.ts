import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseExplain } from "./parse.ts";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}.explain`, import.meta.url), "utf8");
const example = (name: string, file: string) => {
  const { $schema: _, ...rest } = JSON.parse(
    readFileSync(new URL(`../../examples/${name}/${file}.json`, import.meta.url), "utf8"),
  );
  return rest;
};

describe("parseExplain", () => {
  it.each(["checkout", "ci-pipeline", "oauth-login"])(
    "reads the %s example to its graph and storyboard",
    (name) => {
      const result = parseExplain(fixture(name));
      expect(result.ok ? [] : result.errors).toEqual([]);
      if (!result.ok) return;
      expect(result.value.graph).toEqual(example(name, "graph"));
      expect(result.value.storyboard).toEqual(example(name, "storyboard"));
    },
  );
});

const errorsOf = (text: string) => {
  const result = parseExplain(text);
  return result.ok ? [] : result.errors;
};

describe("parseExplain, a small block", () => {
  it("reads the arrows, the steps and the spoken lines, inside a code fence", () => {
    const result = parseExplain(
      [
        "```explain-it",
        "# Paying",
        "- The shopper pays.",
        "  show Shopper, Web app",
        "  Shopper -> Web app: pays",
        '  "The shopper pays in the web app."',
        "- The app charges the card.",
        "  show Payments",
        "  Web app -> Payments: charge",
        "- Done.",
        "  badge Payments: paid [tone ok]",
        "```",
      ].join("\n"),
    );
    expect(result.ok ? [] : result.errors).toEqual([]);
    if (!result.ok) return;
    const { graph, storyboard } = result.value;
    expect(graph.title).toBe("Paying");
    expect(graph.nodes.map((n) => [n.id, n.kind])).toEqual([
      ["shopper", "service"],
      ["web_app", "service"],
      ["payments", "service"],
    ]);
    expect(graph.edges).toEqual([
      { id: "pays", from: "shopper", to: "web_app", label: "pays" },
      { id: "charge", from: "web_app", to: "payments", label: "charge" },
    ]);
    const [scene] = storyboard?.scenes ?? [];
    expect(scene?.nodes).toEqual(["shopper", "web_app", "payments"]);
    expect(scene?.beats[0]).toEqual({
      id: "the_shopper_pays",
      caption: "The shopper pays.",
      say: "The shopper pays in the web app.",
      actions: [
        { type: "appear", node: "shopper" },
        { type: "appear", node: "web_app" },
        { type: "flow", edge: "pays" },
      ],
    });
  });

  it("joins spoken lines and notes that run over several lines", () => {
    const result = parseExplain(
      [
        "A: actor",
        "# S",
        "- One.",
        '  "First half."',
        '  "Second half."',
        "  notes: a",
        "  notes: b",
        "  show A",
        "- Two.",
        "- Three.",
      ].join("\n"),
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.value.storyboard?.scenes[0]?.beats[0]).toMatchObject({
      say: "First half. Second half.",
      notes: "a\nb",
    });
  });

  it("names the line of a line it cannot read", () => {
    expect(errorsOf("title: T\n\nthis is not anything")).toEqual([
      { path: "line 3, column 1", message: expect.stringContaining("not a line the format knows") },
    ]);
  });

  it("names the line and column of a kind it does not know", () => {
    expect(errorsOf("Stock: databse")).toEqual([
      { path: "line 1, column 8", message: expect.stringContaining('"databse" is not a kind') },
    ]);
  });

  it("names the column of an option it does not know", () => {
    expect(errorsOf("Stock: database [icon box, size 3]")).toEqual([
      { path: "line 1, column 28", message: 'unknown option "size": use id, icon, in, colour, at' },
    ]);
  });

  it("names a node a step uses but nothing declares", () => {
    expect(errorsOf("Stock: database\n# S\n- One.\n  highlight Stok\n- Two.\n- Three.")).toEqual([
      { path: "line 4, column 3", message: expect.stringContaining('no node "Stok"') },
    ]);
  });

  it("names a zone a node is in but nothing declares", () => {
    expect(errorsOf("Stock: database [in Shop]")).toEqual([
      { path: "line 1, column 18", message: 'no zone "Shop": declare it with "Shop: zone"' },
    ]);
  });

  it("says what the schema refuses at the line that wrote it", () => {
    const long = "A caption much longer than sixty characters, which is the most.";
    expect(errorsOf(`A: actor\n# S\n- ${long}\n  show A\n- Two.\n- Three.`)).toEqual([
      { path: "line 3, column 1", message: `caption: ${long.length} characters, max 60` },
    ]);
    expect(errorsOf("A: actor\n# S\n- One.\n  show A\n- Two.")).toEqual([
      { path: "line 2, column 1", message: "beats: 2 items, min 3" },
    ]);
  });

  it("asks for an id when an arrow could mean two edges", () => {
    expect(errorsOf("A -> B: x\nA -> B: y\n# S\n- One.\n  A -> B\n- Two.\n- Three.")).toEqual([
      { path: "line 5, column 3", message: '2 edges go from "A" to "B": name one with [id …]' },
    ]);
  });

  it("refuses a node declared twice without ids", () => {
    expect(errorsOf("A: service\nA: actor")).toEqual([
      { path: "line 2, column 1", message: '"A" is declared twice: give each its own [id …]' },
    ]);
  });

  it("asks for an id when a name could mean two nodes", () => {
    expect(
      errorsOf(
        "Web: service [id w1]\nWeb: service [id w2]\n# S\n- One.\n  show Web\n- Two.\n- Three.",
      ),
    ).toEqual([
      { path: "line 5, column 3", message: '"Web" could be w1 or w2: name it by its id' },
    ]);
  });

  it("finds a node by its id before another node's label", () => {
    const result = parseExplain(
      "Store: database [id user]\nUser: actor [id u1]\n# S\n- One.\n  show user\n- Two.\n- Three.",
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.value.storyboard?.scenes[0]?.beats[0]?.actions).toEqual([
      { type: "appear", node: "user" },
    ]);
  });

  it("reads `Notes: document` outside a step as a node, and notes: inside one as notes", () => {
    const result = parseExplain(
      "Notes: document\n# S\n- One.\n  notes: document\n  show Notes\n- Two.\n- Three.",
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.value.graph.nodes).toEqual([{ id: "notes", label: "Notes", kind: "document" }]);
    expect(result.value.storyboard?.scenes[0]?.beats[0]?.notes).toBe("document");
  });

  it("reads about: and link: under a declaration or an arrow as notes on that part", () => {
    const result = parseExplain(
      [
        "IdP: external",
        "  about: Google, Okta or any OpenID provider.",
        "  link: https://openid.net/developers/how-connect-works/",
        "App: service",
        "App -> IdP: redirect",
        "  about: The browser carries the user over.",
        "# S",
        "- One.",
        "  show App",
        "- Two.",
        "- Three.",
      ].join("\n"),
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.value.notes).toEqual({
      version: 1,
      nodes: { idp: "Google, Okta or any OpenID provider." },
      edges: { redirect: "The browser carries the user over." },
      links: { nodes: { idp: "https://openid.net/developers/how-connect-works/" } },
    });
    const plain = parseExplain("A: actor\n# S\n- One.\n  show A\n- Two.\n- Three.");
    expect(plain.ok && plain.value.notes).toBeUndefined();
  });

  it("names an about: with no part above it, a second one, one in a step, and a link that is not http", () => {
    const block = (lines: string) => `${lines}\n# S\n- One.\n  show A\n- Two.\n- Three.`;
    expect(
      errorsOf(block("title: T\n  about: Nothing.\nA: actor\n  about: One.\n  about: Two.")),
    ).toEqual([
      {
        path: "line 2, column 3",
        message: "about: describes a part: put it under a node's declaration or an arrow",
      },
      { path: "line 5, column 3", message: '"A" has one about: line' },
    ]);
    expect(
      errorsOf("A: actor\n# S\n- One.\n  show A\n  about: In a step.\n- Two.\n- Three."),
    ).toEqual([
      {
        path: "line 5, column 3",
        message:
          "about: describes a part: put it under the part's declaration or arrow, before the steps",
      },
    ]);
    expect(errorsOf(block("A: actor\n  link: ftp://x.org"))).toEqual([
      { path: "line 2, column 3", message: expect.stringMatching(/url|URL/) },
    ]);
  });

  it("reads an about: under a part as its description, even one that ends like a kind", () => {
    const result = parseExplain(
      "Shop: service\n  about: Its store: queue\n# S\n- One.\n  show Shop\n- Two.\n- Three.",
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.value.graph.nodes.map((n) => n.label)).toEqual(["Shop"]);
    expect(result.value.notes?.nodes).toEqual({ shop: "Its store: queue" });
  });

  it("reads code: and status: under a declaration, a class before the colon", () => {
    const result = parseExplain(
      [
        "Filler: service",
        "  about: Fills gaps.",
        "  code GapFiller: fill(gaps: Gap[], by?: A | B): Promise<void>",
        "  code: gaps_in(day: Day) -> list[Gap]",
        "  code std::vector: push_back(value: T)",
        "  status: proposed",
        "Code: document",
        "Status: queue",
        "Code -> Status: sent",
      ].join("\n"),
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.value.graph.nodes.map((n) => n.label)).toEqual(["Filler", "Code", "Status"]);
    expect(result.value.notes).toEqual({
      version: 1,
      nodes: { filler: "Fills gaps." },
      code: {
        filler: [
          { class: "GapFiller", signature: "fill(gaps: Gap[], by?: A | B): Promise<void>" },
          { signature: "gaps_in(day: Day) -> list[Gap]" },
          { class: "std::vector", signature: "push_back(value: T)" },
        ],
      },
      status: { filler: "proposed" },
    });
  });

  it("names a code: or status: that is misplaced, a second status, a fourth function and an unknown status", () => {
    expect(errorsOf("title: T\n  code: f()\nZ: zone\n  status: new\nA -> B")).toEqual([
      {
        path: "line 2, column 3",
        message: "code: describes a part: put it under a node's declaration or an arrow",
      },
      {
        path: "line 4, column 3",
        message: "status: describes a part: put it under a node's declaration or an arrow",
      },
    ]);
    expect(errorsOf("A -> B: call\n  status: new\n  status: changed")).toEqual([
      { path: "line 3, column 3", message: '"call" has one status: line' },
    ]);
    expect(errorsOf("A: actor\n  status: new\n  status: changed\nA -> B")).toEqual([
      { path: "line 3, column 3", message: '"A" has one status: line' },
    ]);
    expect(errorsOf(`A: actor\n${"  code: f()\n".repeat(4)}A -> B`)).toEqual([
      { path: "line 2, column 3", message: expect.stringContaining("3") },
    ]);
    expect(errorsOf("A: actor\n  code: f()\n  status: gone\nA -> B")).toEqual([
      { path: "line 3, column 3", message: expect.stringContaining("proposed") },
    ]);
    expect(errorsOf("A: actor\n# S\n- One.\n  show A\n  code: f()\n- Two.\n- Three.")).toEqual([
      {
        path: "line 5, column 3",
        message:
          "code: describes a part: put it under the part's declaration or arrow, before the steps",
      },
    ]);
  });

  it("reads code: and status: under an arrow, with its about: (decision 132)", () => {
    const result = parseExplain(
      [
        "Shop: service",
        "  status: changed",
        "Shop -> Mail: Order confirmed",
        "  about: One event an order.",
        "  code Events: publish(event: OrderConfirmed): void",
        "  code: retry(times: int)",
        "  status: proposed",
        "Mail -> Shop",
        "  status: removed",
      ].join("\n"),
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.value.notes).toEqual({
      version: 1,
      edges: { order_confirmed: "One event an order." },
      code: {
        order_confirmed: [
          { class: "Events", signature: "publish(event: OrderConfirmed): void" },
          { signature: "retry(times: int)" },
        ],
      },
      status: { shop: "changed", order_confirmed: "proposed", mail_to_shop: "removed" },
    });
  });

  it("reads `About: document` as a node, as it does `Notes: document`, even after another part", () => {
    const after = parseExplain(
      "A: actor\nAbout: document\n# S\n- One.\n  show About\n- Two.\n- Three.",
    );
    expect(after.ok && after.value.graph.nodes.map((n) => n.label)).toEqual(["A", "About"]);
    const result = parseExplain("About: document\n# S\n- One.\n  show About\n- Two.\n- Three.");
    expect(result.ok && result.value.graph.nodes[0]?.label).toBe("About");
  });

  it("refuses a title in a step, and a callout with two `|`", () => {
    expect(errorsOf("A: actor\n# S\n- One.\n  title: T\n  callout A: a | b | c")).toEqual([
      {
        path: "line 4, column 3",
        message: "the title belongs before the first scene, not in a step",
      },
      {
        path: "line 5, column 3",
        message: "a callout takes one `|`: `callout Node: title | text`",
      },
    ]);
  });

  it("never throws, whatever the text", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.oneof(
            fc.string(),
            fc.constantFrom(
              "# S",
              "- One.",
              "  show A",
              "A -> B: x",
              "A: zone",
              '  "hi"',
              "[id x]",
            ),
          ),
          { maxLength: 12 },
        ),
        (lines) => {
          const result = parseExplain(lines.join("\n"));
          if (!result.ok)
            for (const e of result.errors) expect(e.path).toMatch(/^line \d+, column \d+$/);
        },
      ),
    );
  });
});

describe("the documented examples", () => {
  const blocks = (file: string) =>
    [
      ...readFileSync(new URL(`../../${file}`, import.meta.url), "utf8").matchAll(
        /```explain-it\n([\s\S]*?)```/g,
      ),
    ].map((m) => m[1] ?? "");

  it.each(["SPEC.md", "ROADMAP.md", "README.md"])("every explain-it block in %s reads", (file) => {
    const found = blocks(file);
    expect(found.length).toBeGreaterThan(0);
    for (const block of found) expect(errorsOf(block)).toEqual([]);
  });
});

describe("parseExplain, boxes placed by hand", () => {
  it("reads `at x y` on a node as where it was placed, on the floor's grid", () => {
    const result = parseExplain(
      [
        "Shopper: actor [at 6 2]",
        "Stock: database [in Shop, at -1.5 0]",
        "Shop: zone",
        "Shopper -> Stock",
      ].join("\n"),
    );
    expect(result.ok ? [] : result.errors).toEqual([]);
    if (!result.ok) return;
    expect(result.value.placed).toEqual({ shopper: { x: 6, y: 2 }, stock: { x: -1.5, y: 0 } });
  });

  it("has nothing placed when no node says where it is", () => {
    const result = parseExplain(
      "Shopper: actor\n# Pay\n- The shopper pays.\n  show Shopper\n- It is held.\n- It is paid.",
    );
    expect(result.ok && result.value.placed).toBeUndefined();
  });

  it("names the column of an `at` that is not two numbers, or not on a node", () => {
    expect(errorsOf("Shopper: actor [at 6]")).toEqual([
      {
        path: "line 1, column 17",
        message: "at takes two numbers, across then down the floor's grid, such as at 6 2",
      },
    ]);
    expect(errorsOf("Shop: zone [at 1 2]")[0]?.message).toMatch(/unknown option "at"/);
  });
});

describe("parseExplain, a graph alone", () => {
  it("reads a block with no scene as a graph without a storyboard", () => {
    const result = parseExplain(
      "title: Checkout\nShopper: actor\nStock: database\nShopper -> Stock: Reserve",
    );
    expect(result.ok ? [] : result.errors).toEqual([]);
    if (!result.ok) return;
    expect(result.value.graph.nodes.map((n) => n.id)).toEqual(["shopper", "stock"]);
    expect(result.value.storyboard).toBeUndefined();
  });
});

describe("parseExplain, actions that start together (decision 121)", () => {
  const step = (...lines: string[]) =>
    ["Shop: service", "# Calls", "- The shop calls both.", ...lines, "- Two.", "- Three."].join(
      "\n",
    );
  const actionsOf = (text: string) => {
    const result = parseExplain(text);
    expect(result.ok ? [] : result.errors).toEqual([]);
    return result.ok ? result.value.storyboard?.scenes[0]?.beats[0]?.actions : undefined;
  };

  it("reads [together] on an arrow and on a highlight, in any case", () => {
    expect(
      actionsOf(
        step(
          "  Shop -> Server 1: Ask",
          "  Shop -> Server 2: Ask | Order [together]",
          "  highlight Shop [Together]",
        ),
      ),
    ).toEqual([
      { type: "flow", edge: "ask" },
      { type: "flow", edge: "ask_2", label: "Order", together: true },
      { type: "highlight", node: "shop", together: true },
    ]);
  });

  it("reads it beside an arrow's other options", () => {
    expect(actionsOf(step("  show Shop", "  Shop -> A: Call [id c, together, colour c2]"))).toEqual(
      [
        { type: "appear", node: "shop" },
        { type: "flow", edge: "c", together: true },
      ],
    );
  });

  it("reads it on every kind of action, and on each node of one show (decision 127)", () => {
    expect(
      actionsOf(
        step(
          "  Shop -> A: Ask",
          "  show Shop, A [together]",
          "  callout A: Fast | It answers at once. [together]",
          "  callout Shop: No title [TOGETHER]",
          "  badge A: ok [tone ok, together]",
          "  badge Shop: new [together]",
          "  dim all but Shop, A [together]",
        ),
      ),
    ).toEqual([
      { type: "flow", edge: "ask" },
      { type: "appear", node: "shop", together: true },
      { type: "appear", node: "a", together: true },
      { type: "callout", node: "a", title: "Fast", text: "It answers at once.", together: true },
      { type: "callout", node: "shop", text: "No title", together: true },
      { type: "badge", node: "a", text: "ok", tone: "ok", together: true },
      { type: "badge", node: "shop", text: "new", tone: "info", together: true },
      { type: "dim", except: ["shop", "a"], together: true },
    ]);
  });

  it("leaves other brackets at a callout's end in its words, and wants a node beside the mark", () => {
    expect(actionsOf(step("  callout Shop: Held [for now]"))).toEqual([
      { type: "callout", node: "shop", text: "Held [for now]" },
    ]);
    for (const line of ["  show [together]", "  dim all but [together]", "  highlight [together]"])
      expect(errorsOf(step(line)), line).toHaveLength(1);
    expect(errorsOf(step("  badge Shop: new [together now]"))).toEqual([
      { path: "line 4, column 20", message: "together takes no value: write [together]" },
    ]);
  });

  it("still finds a node whose own name ends in brackets", () => {
    expect(
      actionsOf(
        step("  highlight Stock [main]").replace("Shop: service", "Stock [main]: database"),
      ),
    ).toEqual([{ type: "highlight", node: "stock_main" }]);
  });

  it("refuses it on an arrow outside a step, and with a value", () => {
    expect(errorsOf("A -> B: call [together]")).toEqual([
      {
        path: "line 1, column 15",
        message: "together belongs to a step: put the arrow under a `- ` line",
      },
    ]);
    expect(errorsOf(step("  Shop -> A [together now]"))).toEqual([
      { path: "line 4, column 14", message: "together takes no value: write [together]" },
    ]);
  });
});
