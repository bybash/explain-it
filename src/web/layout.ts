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
 * Where the browser keeps the layout chosen: one for the projects made in the
 * app, one for those an IDE's agent made (3.25), whose chat is in the IDE.
 */
export const layoutKey = (origin: Origin): string =>
  origin === "mcp" ? "explain-it-layout-mcp" : "explain-it-layout";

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

/**
 * The layout kept from before; else a split, or for a project an IDE's agent
 * made, the panel alone: its chat is the IDE's, beside the app (3.25).
 */
export const readLayout = (kept: string | null, origin: Origin): Layout =>
  kept === "chat" || kept === "panel" || kept === "split"
    ? kept
    : origin === "mcp"
      ? "panel"
      : "split";
