import type { Origin } from "../schema/project.ts";

/** The tabs of the panel beside the picture: the chat, or the gate's own editing. */
export type SideTab = "chat" | "edit";

/**
 * By where a project was made: where the browser keeps the tab chosen, and
 * the one to start on. A project an IDE's agent made starts on its editing,
 * its chat being the IDE's beside the app (3.25), and its choice is kept
 * apart from the app's own projects'.
 */
const BY_ORIGIN: Readonly<Record<Origin, { readonly key: string; readonly start: SideTab }>> = {
  web: { key: "explain-it-side", start: "chat" },
  mcp: { key: "explain-it-side-mcp", start: "edit" },
};

export const sideKey = (origin: Origin): string => BY_ORIGIN[origin].key;

/** Where the browser keeps whether the panel is wide. */
export const WIDE_KEY = "explain-it-side-wide";

/** The tab kept from before, or the one a project from that place starts on. */
export const readSide = (was: string | null, origin: Origin): SideTab =>
  was === "chat" || was === "edit" ? was : BY_ORIGIN[origin].start;
