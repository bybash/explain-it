import { z } from "zod";
import { LAUNCHER_PACKAGE } from "./address.ts";
import { MCP_APPS } from "./mcp-apps.ts";

/**
 * The MCP server the launcher carries (20.8, decision 139), for a `.explain`
 * file and no app: its name, its tools and what they take. The app's own
 * server is in mcp.ts; an agent can have both, so no name is in both.
 */
export const STORY_SERVER_NAME = LAUNCHER_PACKAGE;

/** What a chat shows a person as the server's name. */
export const STORY_TITLE = "Explain It";

/** Its name in the MCP Registry, which the npm package repeats as `mcpName` to show they are one. */
export const STORY_REGISTRY_NAME = `io.github.openexplain/${LAUNCHER_PACKAGE}`;

export const STORY_TOOLS = {
  format: "explain_format",
  check: "check_story",
  show: "show_story",
} as const;

export const StoryArgsSchema = z.object({
  story: z.string().min(1).describe("The whole text of a .explain file, not its path."),
});

/** The player as an MCP App, and the ways a story reaches it. */
export const STORY_APP = {
  uri: "ui://openexplain/story.html",
  mimeType: MCP_APPS.mimeType,
  metaKey: "openexplain/story",
  /** Where the page reads a story the host passed no other way, before its id. */
  storyUri: "openexplain://story/",
} as const;
