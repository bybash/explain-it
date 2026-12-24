import { useEffect } from "react";
import type { OpenedProject } from "../schema/api.ts";
import type { Gate } from "../schema/project.ts";
import { type Editing, type Route, staysAt } from "./route.ts";

/** The gates on the page with changes not saved, each as long as it has some. */
const held = new Set<Editing>();

const warn = (event: BeforeUnloadEvent) => event.preventDefault();

/**
 * Says that a gate's form holds changes not saved, so leaving it asks first:
 * the app does for its own pages (App.tsx), the browser for closing the tab.
 */
export const useUnsaved = (unsaved: boolean, { slug, project }: OpenedProject, gate: Gate) => {
  const reached = project.gate;
  useEffect(() => {
    if (!unsaved) return;
    const editing: Editing = { slug, gate, reached };
    held.add(editing);
    addEventListener("beforeunload", warn);
    return () => {
      held.delete(editing);
      removeEventListener("beforeunload", warn);
    };
  }, [unsaved, slug, gate, reached]);
};

/** Whether going to an address would drop changes not saved. */
export const losesEdits = (to: Route): boolean =>
  [...held].some((editing) => !staysAt(editing, to));
