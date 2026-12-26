import { scriptProblems } from "../checks/story.ts";
import { projectBeats } from "../engine/beats/build.ts";
import { graphGuide, narrationGuide, storyboardGuide } from "../guidance/guide.ts";
import type { Config } from "../schema/config.ts";
import {
  type GraphDraft,
  GraphDraftSchema,
  MAX_ASSUMPTIONS,
  MAX_NOTE,
  type ScriptDraft,
  ScriptDraftSchema,
} from "../schema/drafts.ts";
import { under, type Validated, type ValidationError } from "../schema/errors.ts";
import { type Graph, parseGraph } from "../schema/graph.ts";
import { fail, ok } from "../schema/result.ts";
import type { Brief } from "../schema/story.ts";
import { parseStoryboard } from "../schema/storyboard.ts";
import type { LlmClient } from "./client.ts";
import { addressesWithin, chosenLink, sameAddress, untypedAddresses } from "./links.ts";
import { prompt, promptParts } from "./prompts.ts";
import { structuredCall, structuredDraft } from "./structured.ts";

/** A file of context the user gave, by name, with its text. */
export type ContextText = { readonly name: string; readonly text: string };

/** What a draft is made from: the user's description, the context it names, and the house rules. */
export type DraftInput = {
  readonly request: string;
  readonly context: readonly ContextText[];
  readonly houseRules?: string | null;
  /**
   * The user's own words, when something else wrote the request (the app's
   * assistant does, from files it read): a draft may carry only the web
   * addresses in these words and in the house rules. The request when left out.
   */
  readonly typed?: string;
};

/** A drafted graph, with its brief as the script call takes it. */
export type DraftedGraph = Omit<GraphDraft, "brief"> & { readonly brief: Brief };

/** What the user wrote themselves: never a context file, which may be someone else's. */
const typedBy = ({ typed, request, houseRules }: DraftInput) =>
  [typed ?? request, houseRules ?? ""].join("\n");

/** A file a draft holds, without the address of its format: the model has no say in what an editor opens. */
const unaddressed = <T extends { $schema?: string | undefined }>({ $schema: _, ...file }: T) =>
  file;

/** A problem for each web address in a draft that the user did not type. */
const strayAddresses = (draft: unknown, input: DraftInput): ValidationError[] =>
  untypedAddresses(draft, typedBy(input)).map(({ path, address }) => ({
    path,
    message: `holds the web address ${address}, which the user did not give; take it out`,
  }));

/** The user's message to the drafting call: the context first, then what to draft. */
const asked = ({ request, context }: DraftInput) =>
  promptParts([
    ...context.map((c) => `Context file "${c.name}":\n\n${c.text}`),
    `Draft graph.json for this:\n\n${request}`,
  ]);

/**
 * Drafts graph.json (5.3) in one structured call, with the repair loop: an
 * answer whose graph does not hold together (a reference to nothing, a
 * duplicate id) is sent back with its errors, as one that asks more than
 * `MAX_QUESTIONS` is, or one with a web address the user did not type (5.9).
 * The prompt is built from the authoring guide.
 */
export const draftGraph = async (
  client: LlmClient,
  input: DraftInput,
): Promise<Validated<DraftedGraph>> => {
  const drafted = await structuredCall(client, {
    name: "draft-graph",
    system: prompt("draft-graph", { guide: graphGuide(input.houseRules ?? null) }),
    prompt: asked(input),
    schema: GraphDraftSchema,
    check: (draft) => {
      const graph = parseGraph(draft.graph);
      if (!graph.ok) return fail(under("graph", graph.errors));
      const clean = { ...draft, graph: unaddressed(graph.value) };
      const stray = strayAddresses(clean, input);
      return stray.length ? fail(stray) : ok(clean);
    },
  });
  return drafted.ok
    ? ok({ ...drafted.value, brief: { version: 1, ...drafted.value.brief } })
    : drafted;
};

/** What a script is drafted from, besides the request: the approved graph, the brief, and the style that times it. */
export type ScriptInput = DraftInput & {
  readonly graph: Graph;
  /** The brief agreed with the user: a script is drafted only once there is one (5.4). */
  readonly brief: Brief;
  readonly config: Config;
};

const END_LINK = "endCard.link";

/** The end card without its link. */
const unlinked = ({ endCard, ...draft }: ScriptDraft): ScriptDraft => {
  if (!endCard) return draft;
  const { link: _, ...rest } = endCard;
  return { ...draft, endCard: rest };
};

/** What is wrong with the end card's link: one the user did not type, or one the words say too. */
const linkProblems = (draft: ScriptDraft, typed: string): ValidationError[] => {
  const link = draft.endCard?.link;
  if (link === undefined) return [];
  if (chosenLink(link, typed) === undefined)
    return [{ path: END_LINK, message: "is not a link the user gave; leave the link out" }];
  const { storyboard, titleCard, endCard } = unlinked(draft);
  return addressesWithin({ storyboard, titleCard, endCard })
    .filter(({ address }) => sameAddress(address, link))
    .map(({ path }) => ({
      path,
      message: "holds the end card's link; the end card shows it, so take it out here",
    }));
};

/** The draft with the user's own words for its link, or without a link they did not type. */
const withTypedLink = (draft: ScriptDraft, typed: string): ScriptDraft => {
  const link = draft.endCard?.link && chosenLink(draft.endCard.link, typed);
  return draft.endCard && link
    ? { ...draft, endCard: { ...draft.endCard, link } }
    : unlinked(draft);
};

/**
 * Drafts storyboard.json (5.4) for the graph, following the brief, in one
 * structured call. An answer that does not fit the graph is sent back, as
 * is one the story checks (2.8) or the quick checks find fault with; when
 * the repairs run out, the last script that fits the graph is kept, with
 * what is left, so the agent can say it or fix it. The end card's link is
 * always one the user typed, in their own words (5.9): another is sent back,
 * then left out, and a script that says one is refused.
 */
export const draftScript = async (
  client: LlmClient,
  input: ScriptInput,
): Promise<Validated<{ draft: ScriptDraft; remaining: readonly ValidationError[] }>> => {
  const { graph, brief, config } = input;
  const typed = typedBy(input);
  const drafted = await structuredDraft(client, {
    name: "draft-script",
    system: prompt("draft-script", {
      guide: storyboardGuide(input.houseRules ?? null),
      assumptions: `${MAX_ASSUMPTIONS}`,
      note: `${MAX_NOTE}`,
    }),
    prompt: promptParts([
      ...input.context.map((c) => `Context file "${c.name}":\n\n${c.text}`),
      `The approved graph.json:\n\n${JSON.stringify(graph)}`,
      `The approved brief.json:\n\n${JSON.stringify(brief)}`,
      ...narrationGuide(brief.narration),
      `Write storyboard.json for this:\n\n${input.request}`,
    ]),
    schema: ScriptDraftSchema,
    check: (draft) => {
      const storyboard = parseStoryboard(draft.storyboard, graph);
      if (!storyboard.ok) return fail(under("storyboard", storyboard.errors));
      const clean = { ...draft, storyboard: unaddressed(storyboard.value) };
      const stray = strayAddresses(unlinked(clean), input);
      return stray.length ? fail(stray) : ok(clean);
    },
    improve: (draft) => [
      ...under(
        "storyboard",
        scriptProblems(
          projectBeats({ storyboard: draft.storyboard, graph, config }),
          draft.storyboard,
          graph,
          brief.narration,
        ),
      ),
      ...linkProblems(draft, typed),
    ],
  });
  if (!drafted.ok) return drafted;
  const { value, remaining } = drafted.value;
  return ok({
    draft: withTypedLink(value, typed),
    // A link left out is no longer a problem.
    remaining: remaining.filter((e) => e.path !== END_LINK),
  });
};
