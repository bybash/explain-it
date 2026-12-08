import { useEffect, useState } from "react";
import type { Origin } from "../schema/project.ts";
import {
  type Layout,
  layoutChoices,
  layoutKey,
  readLayout,
  shownLayout,
  WIDE,
  withPanel,
} from "./layout.ts";

/** What the browser kept, or nothing where it keeps nothing (private windows, blocked storage). */
const kept = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/**
 * The project page's layout: the one chosen here before for projects from
 * the same place (the app, or an IDE), as far as the screen has room for it.
 */
export const useLayout = (origin: Origin) => {
  const key = layoutKey(origin);
  const [chosen, setChosen] = useState<Layout>(() => readLayout(kept(key), origin));
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => {
    const media = matchMedia(WIDE);
    const changed = () => setWide(media.matches);
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, []);
  const choose = (layout: Layout) => {
    setChosen(layout);
    try {
      localStorage.setItem(key, layout);
    } catch {
      // Kept for this page only.
    }
  };
  const layout = shownLayout(chosen, { wide });
  return {
    layout,
    choices: layoutChoices({ wide }),
    choose,
    /** Shows the panel for now: going to a gate is not a choice of layout, so it is not kept. */
    showPanel: () => setChosen(withPanel(layout, { wide })),
  };
};
