import { TOOL_NAMES } from "../schema/mcp.ts";
import type { Gate } from "../schema/project.ts";

/**
 * In the app, and over MCP for a user who asked to review (decision 112), the
 * user approves the graph and the script before a render (decision 059): what to show them at each gate, the step a tool's result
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
 * What the agent does next when its user asked for no review (decision 112):
 * straight on to the script, then the render, with nothing to wait for.
 */
export const goOn = (hasScript: boolean): string =>
  hasScript
    ? `Call ${TOOL_NAMES.render} now, with what the user already said (make, sound, voice). Do not stop to show the graph or the script: the user sees the result, and asks for changes there.`
    : `Write the script next, with ${TOOL_NAMES.setStoryboard}. Do not stop to show the graph: the user sees the result, and asks for changes there.`;
