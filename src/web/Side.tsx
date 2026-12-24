import type { ReactNode } from "react";
import { NarrowIcon, WidenIcon } from "./icons.tsx";
import type { SideTab } from "./side.ts";
import { IconButton, Tabs } from "./ui.tsx";
import type { useSide } from "./useSide.ts";

/**
 * The panel beside the picture: the chat, and the gate's own part where it
 * has one. Both stay in the page, so nothing typed in either is lost. It
 * widens for long replies and long lines of code.
 */
export const Side = ({
  side,
  shown,
  marked,
  chat,
  edit,
}: {
  side: ReturnType<typeof useSide>;
  shown: SideTab;
  /** The editing holds changes not saved. */
  marked: boolean;
  chat: ReactNode;
  /** The gate's own part, under the name it has there: its editing, or its checks. */
  edit: { readonly label: string; readonly content: ReactNode } | undefined;
}) => (
  <aside
    aria-label="Chat and editing"
    className="relative flex min-h-0 flex-col overflow-hidden rounded-card border border-line bg-surface pt-3"
  >
    <Tabs<SideTab>
      label="Chat and editing"
      fill
      beside={
        <IconButton
          label={side.wide ? "Narrow this panel" : "Widen this panel"}
          className="ml-auto max-[861px]:hidden"
          onClick={() => side.widen(!side.wide)}
        >
          {side.wide ? <NarrowIcon /> : <WidenIcon />}
        </IconButton>
      }
      selected={shown}
      select={side.choose}
      tabs={[
        { id: "chat", label: "Chat", content: chat },
        ...(edit ? [{ id: "edit" as const, marked, ...edit }] : []),
      ]}
    />
  </aside>
);
