import { useState } from "react";
import type { Origin } from "../schema/project.ts";
import { keep, kept } from "./kept.ts";
import { readSide, type SideTab, sideKey, WIDE_KEY } from "./side.ts";

/** The panel beside the picture: its tab, as last chosen for projects from the same place, and whether it is wide. */
export const useSide = (origin: Origin) => {
  const [tab, setTab] = useState<SideTab>(() => readSide(kept(sideKey(origin)), origin));
  const [wide, setWide] = useState(() => kept(WIDE_KEY) === "true");
  return {
    tab,
    choose: (next: SideTab) => {
      setTab(next);
      keep(sideKey(origin), next);
    },
    /** Shows the editing for now: opening a beat is not a choice of tab, so it is not kept. */
    showEdit: () => setTab("edit"),
    wide,
    widen: (next: boolean) => {
      setWide(next);
      keep(WIDE_KEY, String(next));
    },
  };
};
