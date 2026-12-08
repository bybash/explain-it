import type { Origin } from "../schema/project.ts";

/** How a project's page shares the screen: the chat, the gate's panel, or both side by side. */
export type Layout = "chat" | "split" | "panel";

export const LAYOUT_LABELS: Readonly<Record<Layout, string>> = {
  chat: "Chat",
  split: "Split",
  panel: "Panel",
};

/** The width from which the chat and the panel fit side by side; `useLayout` watches it. */
export const WIDE = "(min-width: 861px)";
/**
 * By where a project was made: where the browser keeps the layout chosen,
 * and the layout to start with. A project an IDE's agent made starts on its
 * panel alone, its chat being the IDE's beside the app (3.25), and its
 * choice is kept apart from the app's own projects'.
 */
const BY_ORIGIN: Readonly<Record<Origin, { readonly key: string; readonly start: Layout }>> = {
  web: { key: "explain-it-layout", start: "split" },
  mcp: { key: "explain-it-layout-mcp", start: "panel" },
};

export const layoutKey = (origin: Origin): string => BY_ORIGIN[origin].key;

type Screen = { readonly wide: boolean };

/** The layouts a screen has room for. */
export const layoutChoices = ({ wide }: Screen): readonly Layout[] =>
  wide ? ["chat", "split", "panel"] : ["chat", "panel"];

/** The layout shown: the one chosen, or the chat where a split does not fit. */
export const shownLayout = (chosen: Layout, screen: Screen): Layout =>
  layoutChoices(screen).includes(chosen) ? chosen : "chat";

/** The layout that shows a gate's panel when only the chat is shown: beside it, where there is room. */
export const withPanel = (shown: Layout, screen: Screen): Layout =>
  shown === "chat" ? (screen.wide ? "split" : "panel") : shown;

/** The layout kept from before, or the one a project from that place starts with. */
export const readLayout = (kept: string | null, origin: Origin): Layout =>
  kept === "chat" || kept === "panel" || kept === "split" ? kept : BY_ORIGIN[origin].start;
