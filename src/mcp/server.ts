import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { CHANGE_GUIDE } from "../guidance/change.ts";
import { graphSummary, storyboardSummary } from "../guidance/guide.ts";
import { CARD_LIMITS } from "../schema/card.ts";
import { THEME_MODES } from "../schema/config.ts";
import { formatErrors } from "../schema/errors.ts";
import { shapeKindsInWords } from "../schema/excalidraw.ts";
import {
  ApproveGateArgsSchema,
  CheckArgsSchema,
  CreateProjectArgsSchema,
  ExplainChangeArgsSchema,
  GetGuideArgsSchema,
  GetProjectArgsSchema,
  ImportExcalidrawArgsSchema,
  ImportExplainArgsSchema,
  ListProjectsArgsSchema,
  MCP_SERVER_NAME,
  PROMPT_NAMES,
  RenderArgsSchema,
  RenderJobArgsSchema,
  SetBriefArgsSchema,
  SetCardArgsSchema,
  SetDefaultsArgsSchema,
  SetNotesArgsSchema,
  SetStoryboardArgsSchema,
  SetStyleArgsSchema,
  TOOL_NAMES,
  UpdateGraphArgsSchema,
} from "../schema/mcp.ts";
import { CODE_LIMITS, NOTE_LIMITS, PART_STATUSES } from "../schema/notes.ts";
import { RENDER_STATES } from "../schema/render.ts";
import { fail } from "../schema/result.ts";
import { RESOLUTIONS } from "../schema/stage.ts";
import { FileDoesNotRead } from "../server/projects-sync.ts";
import { VERSION } from "../version.ts";
import { explainChangeTool } from "./change-tools.ts";
import { advertised, asContent, onHost, previewOf } from "./content.ts";
import { registerExplainerApp } from "./explainer-tools.ts";
import { registerLookPicker } from "./look-picker-tools.ts";
import { makeStatusTool, makeTool, setDefaultsTool } from "./make-tools.ts";
import { cancelRenderTool, checkImages, checkTool } from "./render-tools.ts";
import {
  approveGateTool,
  createProjectTool,
  getProjectTool,
  guideTool,
  importExcalidrawTool,
  importExplainTool,
  listProjectsTool,
  setBriefTool,
  setCardTool,
  setNotesTool,
  setStoryboardTool,
  setStyleTool,
  type ToolContext,
  updateGraphTool,
} from "./tools.ts";

/** A list of allowed values for a description, from the schema's own list. */
const oneOf = (values: readonly string[]) => values.join(", ");

const TOOLS = [
  {
    name: TOOL_NAMES.getGuide,
    schema: GetGuideArgsSchema,
    run: guideTool,
    text: true,
    description:
      "Returns the guide to making an explAIn-it video: the user's house rules, the steps and what to ask, the exact formats of graph.json and storyboard.json with their limits, how to shape the story and tell it in beats, the style options, and a worked example. Read it before writing a graph or a storyboard.",
  },
  {
    name: TOOL_NAMES.listProjects,
    schema: ListProjectsArgsSchema,
    run: listProjectsTool,
    description:
      "Lists the explAIn-it projects: each one's slug, name, gate and last update, with a link to preview it in the web app.",
  },
  {
    name: TOOL_NAMES.getProject,
    schema: GetProjectArgsSchema,
    run: getProjectTool,
    description:
      "Reads one project by its slug: project.json, graph.json, storyboard.json, brief.json, layout.json and config.json (null when missing), notes.json as `notes` when it has one, what is wrong with any broken file, the user's house rules for every video (null when none), the graph as Mermaid, and a preview link.",
  },
  {
    name: TOOL_NAMES.createProject,
    schema: CreateProjectArgsSchema,
    run: createProjectTool,
    description:
      `Creates a project from a graph.json (nodes, edges, zones), lays it out, and returns its slug, the graph as Mermaid, the next step and a preview link. Go on as \`nextStep\` says. Pass \`sources\` to record which files of the repository the video explains. ` +
      graphSummary(),
  },
  {
    name: TOOL_NAMES.importExplain,
    schema: ImportExplainArgsSchema,
    run: importExplainTool,
    description: `Creates a project from an \`explain\` block, the plain-text format that holds the graph and the story at once: \`Name: kind\` declarations, \`# Scene\` titles, \`- Caption\` steps with a spoken line in quotes, \`A -> B: label\` arrows, and \`show\`, \`highlight\`, \`callout A: title | text\`, \`badge A: text [tone ok]\` and \`dim all but A, B\`, where \`[together]\` at the end of any of these starts it with the line above: lays the graph out, saves the storyboard, and returns the slug, the graph as Mermaid, the next step and a preview link. Errors name the block's line and column. Go on as \`nextStep\` says: the quickest way from a flow to an explainer, in one call and then ${TOOL_NAMES.render}.`,
  },
  {
    name: TOOL_NAMES.importExcalidraw,
    schema: ImportExcalidrawArgsSchema,
    run: importExcalidrawTool,
    description: `Creates a project from an Excalidraw drawing (the .excalidraw file's JSON): shapes become nodes named by the text on them (a kind in brackets, \`Stock (database)\`, sets the kind, and so does a database's or a person's name; else ${shapeKindsInWords()}), arrows between them become edges labelled by their text, and frames and shapes around others become zones. Returns the slug, the graph as Mermaid, the next step, a preview link and \`notes\` saying what was left out, guessed or cut. The project has no script yet. Tell the user what the notes say, and go on as \`nextStep\` says.`,
  },
  {
    name: TOOL_NAMES.updateGraph,
    schema: UpdateGraphArgsSchema,
    run: updateGraphTool,
    description:
      "Replaces a project's graph.json with `graph`, or applies an RFC 6902 JSON Patch to it with `patch`; lays it out again keeping manual positions. Returns the Mermaid, the beats the change made stale, and any storyboard lines that no longer fit the graph. " +
      graphSummary(),
  },
  {
    name: TOOL_NAMES.setBrief,
    schema: SetBriefArgsSchema,
    run: setBriefTool,
    description:
      "Saves a project's story brief, brief.json, replacing the one before: who the video is for (`audience`), the one thing to remember (`takeaway`), its `shape`, how the lines are told and how long they run (`narration`), its `hook`, and the user's `notes` for this story; every field but `version` is optional. Choose it yourself from what the user asked, before writing the storyboard, and follow it when you do. Returns the brief and a preview link.",
  },
  {
    name: TOOL_NAMES.setCard,
    schema: SetCardArgsSchema,
    run: setCardTool,
    description: `Saves a project's TL;DR card, card.json, replacing the one before: a \`title\` of at most ${CARD_LIMITS.title} characters and ${CARD_LIMITS.bullets} \`bullets\` at most, of at most ${CARD_LIMITS.bullet} characters each, such as what changed, why, and what to look at. Every render draws it beside a still of the video as card.png; without one, the card is made from the script. Returns the card and a preview link.`,
  },
  {
    name: TOOL_NAMES.setNotes,
    schema: SetNotesArgsSchema,
    run: setNotesTool,
    description: `Saves a project's notes on its parts, notes.json, replacing the ones before: \`nodes\` and \`edges\`, a note of at most ${NOTE_LIMITS.note} characters each by id, on what the part is; and \`beats\`, by beat id, the same for what a part does in that beat, where its role changes. By node or edge id, \`code\` holds up to ${CODE_LIMITS.functions} functions it is in the code, each \`{ class?, signature }\`, and \`status\` whether it is ${PART_STATUSES.map((s) => `"${s}"`).join(", ")}: leave it out for what exists as it is. In the interactive page a reader clicks a node or an edge to open its details: what the project says of it, and these notes. Every id must be in the graph and the script. Write a note on every node once the script is saved, before the render, from what you found in the code: what it does, and a rule or a catch worth knowing. \`${TOOL_NAMES.getProject}\` returns the notes there are: keep what still holds. Returns the notes and a preview link.`,
  },
  {
    name: TOOL_NAMES.setStoryboard,
    schema: SetStoryboardArgsSchema,
    run: setStoryboardTool,
    description:
      `Replaces a project's storyboard.json with \`storyboard\`, or applies an RFC 6902 JSON Patch with \`patch\`. The storyboard is checked against the graph. Returns the length of each scene and of the video (measured from the voice for lines already generated, else estimated; the result says how many of each), the beats still stale, the next step and a preview link. Go on as \`nextStep\` says. ` +
      storyboardSummary(),
  },
  {
    name: TOOL_NAMES.approveGate,
    schema: ApproveGateArgsSchema,
    run: approveGateTool,
    description: `Only for a user whose defaults ask to review (${TOOL_NAMES.setDefaults}'s \`review\`): records that they approved what the project's gate shows, the graph and then the script, and moves the project to the next gate; ${TOOL_NAMES.render} then waits for both. Call it only after the user has said, in their own message, that they approve it (approving it in advance, in so many words, counts); never on your own. Asking for a video is not approving its graph or script: show them first. The user can also approve in the web app, at the preview link. Returns the gate approved, the gate the project is at now, and a preview link.`,
  },
  {
    name: TOOL_NAMES.setStyle,
    schema: SetStyleArgsSchema,
    run: setStyleTool,
    description:
      "Updates a project's config.json: `config` merges into it (theme, font, captions, output, cards and so on; objects merge, other values replace). The camera zooms in on each beat unless `follow` is false (a vertical video always zooms). `logo` copies a logo for light and dark from an absolute file path or a data URL into the project. Returns the config and a preview link.",
  },
  {
    name: TOOL_NAMES.check,
    schema: CheckArgsSchema,
    run: checkTool,
    images: checkImages,
    description:
      "Checks whether a project can render: every file it needs, read the way the renderer reads it, and Chrome and ffmpeg on this machine. Generates the narration voice for lines not cached yet; the first time, the voice model downloads, so it can take a minute or two. Returns whether it is ready to render, what is missing or broken, the voice (off, ready with its lines, how many were generated or cached and their total seconds, or failed with the reason), the checks (overlaps and anything off the safe area, reading speed and narration fit, by beat, and the loudness of the mix; also written to checks.json in the project folder; they do not stop a render), the contact sheet (one still per beat, beats with warnings outlined; its path, and the small one as an image after the report), the stale beats, the timing measured from the voice, what cannot be checked yet, and a preview link.",
  },
  {
    name: TOOL_NAMES.render,
    schema: RenderArgsSchema,
    run: makeTool,
    description: `Makes the explainer of a project with a graph and a script: \`make\` "page", the interactive page alone (explainer.html: one HTML file that opens offline, where a reader steps through with subtitles and the voice), the quickest; or "video", which adds a video with captions burned in (video.mp4), one without, the captions (.srt), the soundtrack, a poster, a GIF of one scene, a card and a diagram, and a github/ folder with that scene as animated SVGs that play in a README, light and dark, and scene.md, the Markdown to paste; into the project's out/<time>/ folder. Pass \`sound\` and \`voice\` when the user said them. What they did not say comes from their defaults (${TOOL_NAMES.setDefaults}); what neither answers comes back as \`questions\`, three at most, and nothing is made until you call again with the answers. \`theme\` (${oneOf(THEME_MODES)}) and \`resolution\` (${oneOf(RESOLUTIONS)}) default to the project's config. Returns the job, to follow with ${TOOL_NAMES.renderStatus}, and what is being made in words. Needs no approval of the graph or the script, unless the user's defaults ask for one.`,
  },
  {
    name: TOOL_NAMES.setDefaults,
    schema: SetDefaultsArgsSchema,
    run: setDefaultsTool,
    description:
      "Keeps what the user wants every new explainer made with, so you make the next one without asking: `make`, `sound`, `voice`, `review` (show the graph and the script first), and with `slug` the whole look of a project they like. Call it when they say to keep their choices or to change them; with nothing given it only reads them. Returns the defaults, and `stillAsked`: what a new explainer would still ask. The defaults are shared by every editor connected to this app.",
  },
  {
    name: TOOL_NAMES.renderStatus,
    schema: RenderJobArgsSchema,
    run: makeStatusTool,
    description: `Reads a render job by the id ${TOOL_NAMES.render} returned: its state (${oneOf(RENDER_STATES)}), its progress over the whole job, then the paths of the files it wrote and \`open\`, the links that open its interactive page in a browser, or why it failed.`,
  },
  {
    name: TOOL_NAMES.cancelRender,
    schema: RenderJobArgsSchema,
    run: cancelRenderTool,
    description: "Cancels a queued or running render job by its id, leaving no partial files.",
  },
  {
    name: TOOL_NAMES.explainChange,
    schema: ExplainChangeArgsSchema,
    run: explainChangeTool,
    description:
      "Returns a project's summary as Markdown, to post where a code change is discussed (a pull request, a chat): its name, the one thing to remember, each scene's title and captions, the files it covers, and a link to the video when you pass `video_url`. Pass `gif_url` too and the summary shows the GIF of one scene, which plays inline in a pull request. Also returns the graph as a Mermaid block (`mermaid`), which GitHub draws, and the newest render's video, poster, GIF, TL;DR card, storyboard strip (stills with their captions, one image to post where people read without sound), diagram and interactive page (`page`) paths on this machine (null before a render), for you to attach, and `outdated` when the project changed after that video was made; a render with make \"video\" brings it up to date. It is made from the script, so it says what the video says. Use it after render, as the explain_change prompt describes; post it only when the user says so.",
  },
];

/**
 * An MCP server with explAIn-it's project tools, working on `context`'s
 * projects folder, and the `explain_flow` and `explain_change` prompts.
 */
export const createMcpServer = (given: ToolContext): McpServer => {
  const context: ToolContext = { ...given, overMcp: true };
  const server = new McpServer({ name: MCP_SERVER_NAME, version: VERSION });
  for (const tool of TOOLS)
    server.registerTool(
      tool.name,
      { description: tool.description, inputSchema: advertised(tool.schema) },
      async (args: Readonly<Record<string, unknown>>) => {
        const result = onHost(
          context,
          await tool
            .run(context, args)
            // A project whose explain file does not read takes no change until it does (15.3).
            .catch((error: unknown) => {
              if (error instanceof FileDoesNotRead) return fail(error.errors);
              throw error;
            }),
        );
        // An agent's call refused says why in the terminal too, by its first reason.
        if (!result.ok)
          context.log?.(`${tool.name} refused: ${formatErrors(result.errors)[0] ?? ""}`);
        // The guide is prose for the agent to read, not data, so it goes out as plain text.
        if ("text" in tool && result.ok && typeof result.value === "string")
          return { content: [{ type: "text" as const, text: result.value }] };
        const content = asContent(result, previewOf(context, args));
        // A tool can show the agent images after its JSON, as check does with the contact sheet.
        if (!("images" in tool) || !result.ok) return content;
        return { ...content, content: [...content.content, ...(await tool.images(result.value))] };
      },
    );
  registerExplainerApp(server, context);
  registerLookPicker(server, context);
  server.registerPrompt(
    PROMPT_NAMES.explainFlow,
    {
      description:
        "Make an explainer video of a flow with explAIn-it: your house rules, the steps, the file formats, and how to shape and tell the story.",
      argsSchema: {
        topic: z
          .string()
          .optional()
          .describe('What to explain, such as "how login works in this repository".'),
      },
    },
    async ({ topic }) => {
      const read = await guideTool(context);
      // A prompt has no error result of its own; the client shows this message.
      if (!read.ok) throw new Error(formatErrors(read.errors).join("\n"));
      const guide = read.value;
      return {
        messages: [
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text: topic
                ? `Make an explAIn-it video explaining ${topic}. Follow this guide.\n\n${guide}`
                : guide,
            },
          },
        ],
      };
    },
  );
  server.registerPrompt(
    PROMPT_NAMES.explainChange,
    {
      description:
        "Explain a code change with explAIn-it (decision 051): the parts it touches as the graph, then before, after and what to review as the script, and a summary to post with the video.",
      argsSchema: {
        change: z
          .string()
          .optional()
          .describe('The change to explain, such as "pull request #105" or "this branch".'),
      },
    },
    async ({ change }) => {
      const read = await guideTool(context);
      if (!read.ok) throw new Error(formatErrors(read.errors).join("\n"));
      const opening = `Make an explAIn-it video explaining ${change ?? "this change"}, for the people who review it.`;
      return {
        messages: [
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text: `${opening}\n\n${CHANGE_GUIDE}\n\n${read.value}`,
            },
          },
        ],
      };
    },
  );
  return server;
};
