import { z } from "zod";
import { CAPTION_CHARS_PER_SECOND, WORDS_PER_SECOND } from "../engine/beats/timing.ts";
import { FONTS } from "../engine/theme/fonts.ts";
import { KIND_STYLES } from "../engine/theme/kinds.ts";
import { PALETTES } from "../engine/theme/palettes.ts";
import { CALLOUT_READING } from "../schema/checks.ts";
import { CATEGORIES } from "../schema/colours.ts";
import { ConfigSchema, TITLE_CARD_AUTO_TEXT, TITLE_CARD_HOLD } from "../schema/config.ts";
import { DRAFT_TOOL_NAMES } from "../schema/drafts.ts";
import {
  GraphEdgeSchema,
  GraphNodeSchema,
  GraphSchema,
  MAX_NODE_LABEL,
  MERMAID_EDGE_KEYWORDS,
  MERMAID_KEYWORDS,
  NODE_KINDS,
  ZoneSchema,
} from "../schema/graph.ts";
import { TOOL_NAMES } from "../schema/mcp.ts";
import { SOURCES_EXAMPLE } from "../schema/project.ts";
import { BriefSchema, HOOK_SECONDS, STORY_SHAPES, TARGET_SECONDS } from "../schema/story.ts";
import { ACTION_TYPES, BeatSchema, SceneSchema, StoryboardSchema } from "../schema/storyboard.ts";
import { EXAMPLE_BRIEF, EXAMPLE_GRAPH, EXAMPLE_STORYBOARD } from "./example.ts";
import { schemaShape } from "./shape.ts";

/**
 * The authoring guidance: what an agent or the in-app LLM needs to write a
 * good project. The file formats are generated from the schemas and every
 * list comes from the code, so the text cannot drift from what the tools
 * accept (AGENTS.md: one source of truth).
 */

/** `"a" | "b"`: the values a field takes. */
const union = (words: readonly string[]) => words.map((w) => `"${w}"`).join(" | ");
/** `"a", "b"`: a list in a sentence. */
const commaList = (words: readonly string[]) => words.map((w) => `"${w}"`).join(", ");
const json = (value: unknown) => JSON.stringify(value, null, 2);
const ts = (code: string) => `\`\`\`ts\n${code}\n\`\`\``;
const T = { ...TOOL_NAMES, ...DRAFT_TOOL_NAMES };

export const GRAPH_SHAPE_NAMES = { nodes: "Node", edges: "Edge", zones: "Zone" } as const;
export const STORYBOARD_SHAPE_NAMES = {
  scenes: "Scene",
  beats: "Beat",
  actions: "Action",
} as const;

/** A schema's top-level fields as `{ version: 1, a, b? }`, for the short summaries. */
const fieldsOf = (schema: z.ZodType): string => {
  const shape = z.toJSONSchema(schema, { io: "input" }) as {
    properties?: Record<string, { const?: unknown }>;
    required?: string[];
  };
  const required = new Set(shape.required ?? []);
  const fields = Object.entries(shape.properties ?? {})
    .filter(([key]) => key !== "$schema")
    .map(([key, field]) =>
      field.const !== undefined
        ? `${key}: ${JSON.stringify(field.const)}`
        : required.has(key)
          ? key
          : `${key}?`,
    );
  return `{ ${fields.join(", ")} }`;
};

/** What both sets of steps say of the check and the render. */
const CHECK_NOTE =
  "it also generates the narration voice, which can take a minute the first time, and lists problems by beat: shorter labels or fewer nodes in a scene fix most layout ones, and a shorter caption or line, or a slower pace, fixes reading speed";
const RENDER_NOTE = "Rendering takes about half a minute per minute of video, per theme.";

/** The rules every step shares, wherever the guide is read. */
const FIELDS_RULE =
  "Every object below takes exactly the fields shown: any other field, such as a `description` on a node, is an error.";

/** The steps for an agent in an IDE, whose user reads everything in its chat. */
const IDE_STEPS = `## Steps

The user makes the decisions: stop at each step that says wait, even when they asked for the finished video. Asking for a video is not approving its graph or its script, and \`${T.render}\` refuses a project until the user has approved both.

1. Read the code or the description the user gave you, and find the flow: who and what takes part, and what passes between them. If the user has not said who the video is for and the one thing they should remember, ask them now, in one short message, with your suggestion for each.
2. Write graph.json and call \`${T.createProject}\`. Pass \`sources\`, the files you read: a list with one \`{ path, commit }\` per file, such as \`${SOURCES_EXAMPLE}\`. Show the user the Mermaid from the result and the preview link, then wait for them to approve or ask for changes. Change it with \`${T.updateGraph}\` (a whole graph or a JSON Patch). When they say it is right, call \`${T.approveGate}\` with gate "graph".
3. Agree the story with the user before writing any beat: who the video is for, the one thing they should remember, the shape it takes and its hook (see Shaping the story). Wait for their approval, then call \`${T.setBrief}\` with it as brief.json, so the story is kept with the project. A brief may already be there (\`${T.getProject}\` returns it): start from it, and follow its notes.
4. Write storyboard.json and call \`${T.setStoryboard}\`. Show the user the script: each scene's title, then each beat's caption and narration, with the timing from the result (estimated until the voice is generated). Wait for their approval; change it with \`${T.setStoryboard}\` again. When they say it is right, call \`${T.approveGate}\` with gate "script".
5. Ask the user about the look. Where your client shows forms, \`${T.approveGate}\` asks them in one form when the script is approved, and its result says \`look: "chosen"\` (the form also asked whether to keep the look): then go on. Otherwise, where your chat draws MCP Apps, call \`${T.showLookPicker}\`: a picker in the chat (swatches, voices and music to hear, a logo to drop) that saves with \`${T.setStyle}\` and tells you; and elsewhere, its result lists what config.json leaves open (the format, whether to zoom to each step, the palette, font, logo, voice, music, title card and end card), each with its choices. Ask with your question tool if you have one (multiple choice, the suggestion first), else as a numbered list, and save their answers with \`${T.setStyle}\` and \`lookChosen: true\`; \`${T.render}\` waits until then. Ask whether to keep the look for new projects (\`saveAsDefault: true\`). Optionally \`${T.setCard}\` for the TL;DR card every render draws, a headline and up to three points (made from the script otherwise). Optionally \`${T.setNotes}\` for the interactive page: a short note on what each node and edge is, and on what it does in a beat where its role changes; a reader clicking a part sees them.
6. Point the user at the preview link to watch it. Where your chat can draw it, \`${T.showExplainer}\` shows the interactive page right in the chat, for the user to step through: before the script is approved, or after a render.
7. When the user wants the video, call \`${T.check}\` to see that the project is ready (${CHECK_NOTE}), then \`${T.render}\`. Follow the job with \`${T.renderStatus}\` until it is done, and give the user the paths of the files it wrote; \`${T.cancelRender}\` stops it. ${RENDER_NOTE}
8. For a video of a code change, \`${T.explainChange}\` then gives a short summary of it, made from the script, to post with the video where the change is discussed (the \`explain_change\` prompt has the steps).

Every tool result carries a preview link to the project in the web app, and the results of \`${T.createProject}\`, \`${T.updateGraph}\`, \`${T.setStoryboard}\`, \`${T.approveGate}\` and \`${T.check}\` say what to do next while the user has a step to take (\`nextStep\`). The user can also approve a gate in the web app. When a tool returns errors, each one names its place (\`graph.nodes[2].kind: …\`): fix those and call it again. Use \`${T.listProjects}\` and \`${T.getProject}\` to pick up a project you made before. When the user gives you an \`explain\` block, plain text that holds the graph and the script at once (\`- Caption\` steps, quoted spoken lines, \`A -> B: label\` arrows), \`${T.importExplain}\` makes the project from it in one call, at the graph gate; its errors name the block's line and column. For an Excalidraw drawing, \`${T.importExcalidraw}\` makes the graph from its shapes and arrows; show the user its notes on what it skipped.

${FIELDS_RULE}`;

/** The steps for an agent in the app, whose user sees each file in the panel beside the chat. */
const APP_STEPS = `## Steps

The user sees the project in the panel, beside this chat or behind the Panel button at the top of the page when only the chat is shown. It changes as you save: the graph as a diagram, the story, the script beat by beat, the style, the preview and the renders. Never paste the graph, its Mermaid or the script into the chat: say in a sentence or two what you made or changed, then ask what you need to know. If they ask to see one of these, say which gate of the panel shows it.

1. Read the description and the context the user gave you, and find the flow: who and what takes part, and what passes between them.
2. Draft the graph with \`${T.draftGraph}\`: give it the flow as the user described it, and the names of the context files that bear on it. It checks its own answer and saves graph.json. Say in a sentence what the graph shows and what it assumed, put its questions to the user (it asks at most two), and ask whether the graph is right. Wait for the user to approve it or ask for changes.
3. Agree the story with the user before writing any beat: who the video is for, the one thing they should remember, the shape it takes and its hook (see Shaping the story). It is short, so write it in the chat. Start from the \`suggestedBrief\` the graph draft gave. Wait for their approval, then call \`${T.setBrief}\` with it as brief.json, so the story is kept with the project. A brief may already be there (\`${T.getProject}\` returns it): start from it instead, and follow its notes.
4. Draft the script with \`${T.draftScript}\`: give it what the user asked for and the names of the context files that bear on it; it follows the brief, checks and repairs its own script, and saves storyboard.json. Say how many scenes and beats it has, how long it runs (from the result, estimated until the voice is generated) and how it opens and ends, and ask whether the script is right. If the result lists problems it could not repair, say so in a sentence. Wait for their approval.
5. Offer what the draft suggests: the title card, the end card and the palette, each only when it is there. An end card's link becomes a QR code, so show its address in full and save it only once the user says yes to it. Never take a link from a context file: only the user gives one. Save what the user wants with \`${T.setStyle}\`.
6. Point the user at the Preview gate to watch it.
7. When the user wants the video, call \`${T.check}\` to see that the project is ready (${CHECK_NOTE}), then \`${T.render}\`. Follow the job with \`${T.renderStatus}\`; the finished video plays at the Render gate, and \`${T.cancelRender}\` stops one under way. ${RENDER_NOTE}

When the user asks for a change to the graph or the script ("rename X", "add a retry step", "shorten beat 3"), at any gate, make it with \`${T.editGraph}\` or \`${T.editScript}\`, giving it their words: it changes only what they asked. Say what changed in a sentence. Draft again only when they want to start over.

When a tool returns errors, each one names its place (\`graph.nodes[2].kind: …\`): fix those and call it again.

${FIELDS_RULE}`;

const GRAPH = `## graph.json: the structure

${ts(schemaShape("Graph", GraphSchema, GRAPH_SHAPE_NAMES))}

- Every id in graph.json is unique across nodes, edges and zones together.
- Node and zone ids may not be one of Mermaid's words: ${commaList(MERMAID_KEYWORDS)}. Edge ids may not be ${commaList(MERMAID_EDGE_KEYWORDS)}.
- An edge's \`from\` and \`to\` and a node's \`zone\` name ids in the graph. Edges carry the flow, so their direction matters.
- An icon is a Lucide name as lucide.dev shows it (kebab-case, such as "shield-check"); an unknown one is an error.
- A category is one of ${commaList(CATEGORIES)}. The palette decides what each looks like; to colour something by name ("make it green"), pick the category whose colour is nearest (\`${T.getProject}\` lists them, as \`colours\`). A change of colour alone marks no beat stale.
- Each kind has a drawing, colour and icon of its own (a person, a server, a drum for a database); give an icon or category only to change them:
${NODE_KINDS.map((kind) => `  - "${kind}": icon "${KIND_STYLES[kind].icon}", category "${KIND_STYLES[kind].category}"`).join("\n")}

- A node is something that takes part in the flow. A link to read, a site to visit or a call to action is not one: it goes on the end card.
- An edge's label says what passes or what happens ("one-time code"), never the name of the node it points to.

Keep ids stable across edits: the storyboard refers to them. Keep labels short; put the detail in the storyboard.`;

const STORYBOARD = `## storyboard.json: the story

${ts(schemaShape("Storyboard", StoryboardSchema, STORYBOARD_SHAPE_NAMES))}

- Scene and beat ids are unique across the whole storyboard.
- A scene's \`nodes\` are graph node ids. Its beats' actions may only name those nodes, and a flow's edge must join two of them.
- A node without an \`appear\` is there from the scene's start.`;

const SHAPE = `## Shaping the story

A video is watched once, often without sound at first, by someone who did not ask for it. Settle the story before the beats:

- **Who it is for.** A new developer, the product team, a reviewer: it sets what they already know and which words need explaining.
- **The one thing to remember.** One sentence. Every beat serves it; leave out what does not, however true.
- **The shape.** One of:
${STORY_SHAPES.map((s) => `  - ${s.label} ("${s.id}"): ${s.beats}. For ${s.suits}.`).join("\n")}
- **The example.** An idea (how attention works, why prices rise) stays vague until it happens to something: pick one concrete, familiar example, such as a real sentence or one person's shopping, and follow it from the first beat to the last.
- **The hook.** The first beat's line says the problem or the question the video answers, so the viewer wants the rest: in under ${HOOK_SECONDS.landscape} seconds (about ${Math.floor(HOOK_SECONDS.landscape * WORDS_PER_SECOND)} words), or under ${HOOK_SECONDS.vertical} (about ${Math.floor(HOOK_SECONDS.vertical * WORDS_PER_SECOND)} words) in a vertical video (\`output.format\`).
- **The length.** Aim for ${TARGET_SECONDS.landscape.min} to ${TARGET_SECONDS.landscape.max} seconds; ${TARGET_SECONDS.vertical.min} to ${TARGET_SECONDS.vertical.max} in a vertical video, which YouTube shows as a Short only up to ${TARGET_SECONDS.vertical.shortsLimit} seconds. Longer is fine for a longer landscape flow, split into scenes.`;

const BRIEF = `## brief.json: the story brief (\`${T.setBrief}\`)

${ts(schemaShape("Brief", BriefSchema))}

- Every field but \`version\` is optional; \`${T.setBrief}\` replaces the whole brief.
- \`notes\` are the user's own rules for this project's story. Follow them as you follow the house rules.`;

const STORY = `## Telling the story

- One idea per beat: one step of the flow, said once.
- The caption names the step; the narration adds what it does not say: why it matters, what it is like, what would go wrong without it. Never the caption again in other words. Write narration as you would say it, in short sentences. It is read at about ${WORDS_PER_SECOND} words a second, and that sets the beat's length; a beat without narration lasts at least its caption's length at ${CAPTION_CHARS_PER_SECOND} characters a second.
- Name what the beat shows: its narration names at least one node its actions are about, in full or by the last word of its label ("the app" for Web app), not "it" or "there". The first beat, a hook, may ask a question instead.
- Show before you tell: \`appear\` a node or \`flow\` an edge in the beat that first talks about it.
- Use \`callout\` for the one detail a viewer must remember (keep it short: a card stays until it is read, at about ${CALLOUT_READING.wordsPerMinute} words a minute plus ${CALLOUT_READING.extra} s, and holds its beat that long), \`badge\` for a result, \`highlight\` to point, and \`dim\` to focus a beat on a few nodes (the focus lasts that beat; dim again in the next beat to keep it).
- Use scenes for the parts of a longer story, each with the nodes it needs. One scene is often enough.
- End on the outcome: show what the user has at the end of the flow. Where to go next, such as a link, goes on the end card (\`cards.end\` in config.json), which draws it with a QR code: never in a caption or a line.`;

const STYLE = `## config.json: style (optional, \`${T.setStyle}\`)

${ts(schemaShape("Config", ConfigSchema))}

- Settings merge into config.json: objects merge, \`null\` removes a setting, anything else replaces it.
- A scene's \`camera\` (by scene id) zooms in and moves it from where it fits, so a scene with room around it can fill the frame; the layout checks (overlap, off-frame) say whether it still fits. Leave it out to fit the scene. \`follow\` zooms the video in on each beat, and is on unless you set it: \`false\` shows each scene of a landscape video whole, for when the user asks for that. A vertical video always zooms, and a landscape scene with its own \`camera\` keeps that framing. A title card holds ${TITLE_CARD_AUTO_TEXT} by its text (${TITLE_CARD_HOLD.vertical} s in a vertical video), or \`seconds\` when set.
- A palette is one of ${union(Object.keys(PALETTES))}, or your own colours. A font is one of ${union(FONTS.map((f) => f.id))}.
- Send a logo in \`${T.setStyle}\`'s \`logo\` argument, \`{ light?, dark?, corner?, show?, align? }\`, each image as \`{ path }\` (an absolute path) or \`{ dataUrl }\`. \`align\` is \`corner\` (the default) or \`progress\`, which centres a vertical top-right logo on the progress bar. It is checked and copied into the project; config.json then names its file.`;

const EXAMPLE = `## A worked example

The example follows the "${EXAMPLE_BRIEF.shape}" shape: the first beat names the problem, the middle beats walk through the flow, and the last shows the outcome.

brief.json:

\`\`\`json
${json(EXAMPLE_BRIEF)}
\`\`\`

graph.json:

\`\`\`json
${json(EXAMPLE_GRAPH)}
\`\`\`

storyboard.json:

\`\`\`json
${json(EXAMPLE_STORYBOARD)}
\`\`\``;

/** The user's house rules, above the advice they override; nothing when there are none. */
const houseRulesSection = (rules: string | null) =>
  rules === null || rules.trim() === ""
    ? []
    : [
        `## House rules

The user's own rules for every video. Follow them, over any advice below.

${rules.trim()}`,
      ];

/**
 * The whole guide: the MCP prompt \`explain_flow\`, the \`get_guide\` tool, and
 * later the in-app LLM's prompts; with the user's house rules when they have
 * written any (\`house-rules.md\`).
 */
export const authoringGuide = ({
  houseRules = null,
  where = "ide",
}: {
  readonly houseRules?: string | null;
  /** Who reads it: an IDE's agent over MCP, or the app's own, whose user sees the files beside the chat. */
  readonly where?: "ide" | "app";
} = {}): string =>
  [
    "# Making an explAIn-it video",
    "explAIn-it turns a flow into a short isometric explainer video. You describe the flow as a graph, then tell its story in scenes and beats; explAIn-it lays it out, animates it and renders it.",
    ...houseRulesSection(houseRules),
    where === "app" ? APP_STEPS : IDE_STEPS,
    GRAPH,
    STORYBOARD,
    SHAPE,
    BRIEF,
    STORY,
    STYLE,
    EXAMPLE,
  ].join("\n\n");

const SEE_GUIDE = `Call ${T.getGuide} first for the full formats, how to tell the story, and a worked example.`;

/**
 * The guide's part on graph.json, with the worked example's graph and the
 * user's house rules: what a graph-drafting call reads (5.3), so its prompt
 * is built from the guide and never written again.
 */
export const graphGuide = (houseRules: string | null = null): string =>
  [
    ...houseRulesSection(houseRules),
    GRAPH,
    `An example graph.json:

\`\`\`json
${json(EXAMPLE_GRAPH)}
\`\`\``,
  ].join("\n\n");

/**
 * The guide's parts on the script (the story's shape, storyboard.json, and
 * telling it in beats), with the worked example's script and the house
 * rules: what a script-drafting call reads (5.4).
 */
export const storyboardGuide = (houseRules: string | null = null): string =>
  [
    ...houseRulesSection(houseRules),
    SHAPE,
    STORYBOARD,
    STORY,
    `An example storyboard.json, for the example graph.json:

\`\`\`json
${json(EXAMPLE_GRAPH)}
\`\`\`

\`\`\`json
${json(EXAMPLE_STORYBOARD)}
\`\`\``,
  ].join("\n\n");

/** A few lines on graph.json for the tool descriptions; the guide has the rest. */
export const graphSummary = (): string =>
  `graph.json is ${fieldsOf(GraphSchema)}; a node ${fieldsOf(GraphNodeSchema)} with kind ${union(NODE_KINDS)}; an edge ${fieldsOf(GraphEdgeSchema)}; a zone ${fieldsOf(ZoneSchema)}. No other fields. Labels ≤ ${MAX_NODE_LABEL} characters. Ids are unique across nodes, edges and zones, and a node or zone id may not be a Mermaid word such as "end". ${SEE_GUIDE}`;

/** A few lines on storyboard.json for the tool descriptions; the guide has the rest. */
export const storyboardSummary = (): string =>
  `storyboard.json is ${fieldsOf(StoryboardSchema)}; a scene ${fieldsOf(SceneSchema)}; a beat ${fieldsOf(BeatSchema)}. No other fields. Actions: ${ACTION_TYPES.join(", ")}; they may only name the scene's own nodes. ${SEE_GUIDE}`;
