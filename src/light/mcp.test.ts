import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TOOL_NAMES } from "../schema/mcp.ts";
import { STORY_APP, STORY_TOOLS } from "../schema/story-mcp.ts";
import { MAX_BLOCK_BYTES } from "../share/link.ts";
import { createStoryServer } from "./mcp.ts";

const STORY = `title: Paying
# Paying
- The shopper pays.
  Shopper -> Shop: pays
- The shop charges the card.
  Shop -> Bank: charge
- The card is charged.
`;
const PAGE = "<!doctype html><p>the player</p>";

let client: Client;
beforeEach(async () => {
  const [near, far] = InMemoryTransport.createLinkedPair();
  await createStoryServer({ page: PAGE }).connect(far);
  client = new Client({ name: "test", version: "1" });
  await client.connect(near);
});
afterEach(() => client.close());

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const result = await client.callTool({ name, arguments: args });
  const [first] = result.content as { text: string }[];
  return { said: first?.text ?? "", failed: result.isError === true, meta: result._meta };
};

describe("the launcher's MCP server", () => {
  it("has three tools that only read, none named as the app's", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(Object.values(STORY_TOOLS));
    expect(tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
    const apps: readonly string[] = Object.values(TOOL_NAMES);
    expect(tools.filter((t) => apps.includes(t.name))).toEqual([]);
  });

  it("teaches the format, and leaves the app's install to the user", async () => {
    const { said } = await call(STORY_TOOLS.format);
    expect(said).toContain("title: Checkout");
    expect(said).toMatch(/740 MB.*Never install/);
    expect(client.getInstructions()).toMatch(/740 MB.*Never install/);
  });

  it("checks a story, and names a mistake by its line", async () => {
    expect(await call(STORY_TOOLS.check, { story: STORY })).toMatchObject({
      said: "ok (3 parts, 1 scene, 3 steps)",
      failed: false,
    });
    const bad = await call(STORY_TOOLS.check, {
      story: STORY.replace("Shop -> Bank: charge", "charge the bank"),
    });
    expect(bad.failed).toBe(true);
    expect(bad.said).toContain("line 6, ");
  });

  it("shows a story: the page's address, the text for the page alone, and an id for it", async () => {
    const { tools } = await client.listTools();
    const show = tools.find((t) => t.name === STORY_TOOLS.show);
    expect(show?._meta).toEqual({ ui: { resourceUri: STORY_APP.uri } });
    const page = await client.readResource({ uri: STORY_APP.uri });
    expect(page.contents).toEqual([
      { uri: STORY_APP.uri, mimeType: "text/html;profile=mcp-app", text: PAGE },
    ]);

    const shown = await call(STORY_TOOLS.show, { story: STORY });
    expect(shown.failed).toBe(false);
    expect(shown.said).not.toContain("charge");
    expect(shown.meta).toEqual({ [STORY_APP.metaKey]: STORY });
    const { id, title } = JSON.parse(shown.said);
    expect(title).toBe("Paying");
    const kept = await client.readResource({ uri: `${STORY_APP.storyUri}${id}` });
    expect(kept.contents[0]).toMatchObject({ text: STORY });
  });

  it("keeps the last 20 stories it showed", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 21; i += 1) {
      const shown = await call(STORY_TOOLS.show, { story: `${STORY}// ${i}\n` });
      ids.push(JSON.parse(shown.said).id);
    }
    const read = (id = "") => client.readResource({ uri: `${STORY_APP.storyUri}${id}` });
    await expect(read(ids[0])).rejects.toThrow("show it again");
    await expect(read(ids[1])).resolves.toBeDefined();
    // The same story is the same one, whichever server showed it.
    const again = await call(STORY_TOOLS.show, { story: `${STORY}// 20\n` });
    expect(JSON.parse(again.said).id).toBe(ids[20]);
  });

  it.each([
    ["a mistake", STORY.replace("Shop -> Bank: charge", "charge the bank"), "line 6, "],
    ["no step to play", "Shop: service\n", ""],
    ["too much text", `// ${"x".repeat(MAX_BLOCK_BYTES)}\n${STORY}`, "larger than 256 KB"],
  ])("does not show a story with %s", async (_, story, why) => {
    const shown = await call(STORY_TOOLS.show, { story });
    expect(shown.failed).toBe(true);
    expect(shown.said).toContain(why);
    expect(shown.said).not.toBe("");
    expect(shown.meta).toBeUndefined();
  });

  it.each([{}, { story: "" }, { story: 3 }])(
    "refuses arguments that are no story: %j",
    async (args) => {
      expect((await call(STORY_TOOLS.check, args)).failed).toBe(true);
    },
  );
});
