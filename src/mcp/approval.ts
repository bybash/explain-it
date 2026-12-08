import type { LookQuestion } from "../guidance/look.ts";
import { TOOL_NAMES } from "../schema/mcp.ts";
import type { Gate } from "../schema/project.ts";

/**
 * Over MCP, the user approves the graph and the script before a render
 * (decision 059): what to show them at each gate, the step a tool's result
 * names, and why `render` refuses a project before them.
 */
const GATE_REVIEW: Partial<Record<Gate, { readonly what: string; readonly show: string }>> = {
  graph: { what: "the graph", show: "the graph (its Mermaid and the preview link)" },
  script: {
    what: "the script",
    show: "the script (each scene's title, then each beat's caption and narration, with the timing)",
  },
};

const approveWith = (gate: Gate) =>
  `when they say it is right, call ${TOOL_NAMES.approveGate} with gate "${gate}"`;

/** What the agent does next at `gate`, for a tool's result; none past the script. */
export const nextStep = (gate: Gate): string | undefined => {
  const at = GATE_REVIEW[gate];
  if (!at) return undefined;
  return `Show the user ${at.show}, and wait for them. Asking for a video is not approving ${at.what}: ${approveWith(gate)}, or change it as they ask. ${TOOL_NAMES.render} refuses until then.`;
};

/** Why a project at `gate` cannot render yet, or none once the user approved its script. */
export const notApproved = (gate: Gate): string | undefined => {
  const at = GATE_REVIEW[gate];
  if (!at) return undefined;
  return `the user has not approved ${at.what} yet: show them ${at.show}, and wait; ${approveWith(gate)} (or they approve it in the web app, at the preview link)`;
};

/**
 * What the agent asks once the script is approved (4.7): every part of the
 * look config.json leaves open, each with its choices and the suggestion
 * first, as the multiple-choice questions of the agent's own client.
 */
export const lookStep = (questions: readonly LookQuestion[]): string =>
  [
    `Ask the user about the look before the render, and before ${TOOL_NAMES.check}, which makes the voice chosen. Where your chat draws MCP Apps, call ${TOOL_NAMES.showLookPicker} for a picker in the chat instead, and wait for it. Otherwise use your question tool if you have one (multiple choice, the suggestion first, with room for another answer); otherwise ask in one message as a numbered list. Do not answer for them, and leave out only what they have already told you.`,
    ...questions.map(
      (q, i) =>
        `${i + 1}. ${q.question} Choices: ${q.choices.map((c) => (c === q.suggestion ? `${c} (suggested)` : c)).join(", ")}.`,
    ),
    `Save their answers with ${TOOL_NAMES.setStyle} and \`lookChosen: true\` (a logo as \`logo\` with the image's path; "no" as \`enabled: false\` or by leaving it out); when they take every suggestion, send \`lookChosen: true\` alone. Ask too whether to keep this look for their new projects: if so, add \`saveAsDefault: true\`. ${TOOL_NAMES.render} waits until \`lookChosen\`.`,
  ].join("\n");

/** Why a render waits for the look, naming what is still open; on one line, as errors are. */
export const lookNotChosen = (questions: readonly LookQuestion[]): string =>
  `the user has not chosen the look yet: ask them, with the choices, ${questions.map((q) => `${q.question} (${q.choices.slice(0, 6).join(", ")}${q.choices.length > 6 ? ", …" : ""}; suggested: ${q.suggestion})`).join(" ")} Then call ${TOOL_NAMES.setStyle} with their answers and \`lookChosen: true\`.`;
