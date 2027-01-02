import { createHash } from "node:crypto";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { EXPLAIN_GUIDE } from "../guidance/explain.ts";
import { FORMAT_URL, LAUNCHER_PACKAGE } from "../schema/address.ts";
import { formatErrors } from "../schema/errors.ts";
import {
  STORY_APP,
  STORY_SERVER_NAME,
  STORY_TITLE,
  STORY_TOOLS,
  StoryArgsSchema,
} from "../schema/story-mcp.ts";
import { VERSION } from "../version.ts";
import { titledStory } from "./story-file.ts";

/** What an agent is told when a user wants what only the app makes: how to get it, and that it is theirs to start. */
const THE_APP = `A spoken voice, music, an MP4 or a GIF need the full app: about 740 MB and Node 24. Say so and let the user start it with \`npx -y ${LAUNCHER_PACKAGE}\`. Never install or start it yourself, and offer the story meanwhile.`;

const INSTRUCTIONS = `Explains a flow, a request path or a code change as an animated walkthrough people play, pause and step through. Read ${STORY_TOOLS.format} once, trace the real flow in the source, write the story, fix what ${STORY_TOOLS.check} names, then ${STORY_TOOLS.show}. Where you can write files, keep the text as a .explain file; \`npx -y ${LAUNCHER_PACKAGE} play <file>\` plays it in the browser. ${THE_APP}`;

/** How many shown stories are kept for a page that asks for one again. */
const KEPT = 20;

const text = (said: string) => ({ content: [{ type: "text" as const, text: said }] });

/**
 * The MCP server the launcher runs for one agent (20.8, decision 139): the
 * format, a check, and the player in a chat that draws MCP Apps. It takes a
 * story's text and no path, so it reads no file, and it writes, fetches
 * and installs nothing. `page` is the player with no story in it.
 */
export const createStoryServer = ({ page }: { readonly page: string }): McpServer => {
  const server = new McpServer(
    { name: STORY_SERVER_NAME, title: STORY_TITLE, version: VERSION },
    { instructions: INSTRUCTIONS },
  );
  const shown = new Map<string, string>();
  /**
   * Keeps a story for the page that may ask for it, and gives its id: made of
   * the text, so a chat opened again never gets another story from a server
   * started since.
   */
  const keep = (story: string): string => {
    const id = createHash("sha256").update(story).digest("hex").slice(0, 16);
    shown.delete(id);
    shown.set(id, story);
    for (const old of [...shown.keys()].slice(0, -KEPT)) shown.delete(old);
    return id;
  };

  server.registerTool(
    STORY_TOOLS.format,
    {
      title: "How to write a story",
      description:
        "Returns how to write a .explain story: the lines, the limits and an example. Read it once, before writing one.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => text(`${EXPLAIN_GUIDE}\n\nThe whole format: ${FORMAT_URL}\n\n${THE_APP}`),
  );

  server.registerTool(
    STORY_TOOLS.check,
    {
      title: "Check a story",
      description:
        "Checks a .explain story and names each mistake by its line and column, or says what it holds. Fix what it names and check again before showing it.",
      inputSchema: StoryArgsSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ story }) => {
      const read = await titledStory(story);
      return read.ok
        ? text(`ok (${read.value.holds})`)
        : { ...text(formatErrors(read.errors).join("\n")), isError: true };
    },
  );

  server.registerTool(
    STORY_TOOLS.show,
    {
      title: "Show a story",
      description: `Plays a .explain story in the chat, where the chat can draw it (an MCP App, as Cursor, VS Code and Claude Desktop do). In one that cannot, save the text as a .explain file and run \`npx -y ${LAUNCHER_PACKAGE} play <file>\`. A story with a mistake, or with no step to play, comes back with what is wrong.`,
      inputSchema: StoryArgsSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
      _meta: { ui: { resourceUri: STORY_APP.uri } },
    },
    async ({ story }) => {
      const read = await titledStory(story, { toPlay: true });
      if (!read.ok) return { ...text(formatErrors(read.errors).join("\n")), isError: true };
      return {
        ...text(JSON.stringify({ id: keep(story), ...read.value })),
        // Kept from the model, which wrote the story and need not read it again.
        _meta: { [STORY_APP.metaKey]: story },
      };
    },
  );

  server.registerResource(
    "story-player",
    STORY_APP.uri,
    {
      description: `The player ${STORY_TOOLS.show} draws in the chat.`,
      mimeType: STORY_APP.mimeType,
    },
    async () => ({
      contents: [{ uri: STORY_APP.uri, mimeType: STORY_APP.mimeType, text: page }],
    }),
  );
  server.registerResource(
    "shown-story",
    new ResourceTemplate(`${STORY_APP.storyUri}{id}`, { list: undefined }),
    {
      description: `Only for the player: a story ${STORY_TOOLS.show} showed, by its id.`,
      mimeType: "text/plain",
    },
    async (uri, { id }) => {
      const story = shown.get(String(id));
      if (story === undefined) throw new Error(`no story ${String(id)} here: show it again`);
      return { contents: [{ uri: uri.href, mimeType: "text/plain", text: story }] };
    },
  );
  return server;
};
