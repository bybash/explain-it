import { useEffect, useState } from "react";
import type { OpenedProject } from "../schema/api.ts";
import { DEFAULT_CONFIG } from "../schema/config.ts";
import type { ValidationError } from "../schema/errors.ts";
import type { Graph } from "../schema/graph.ts";
import { parseStoryboard, type Storyboard } from "../schema/storyboard.ts";
import { getMeasuredLines, saveStoryboard } from "./api.ts";
import { beatHints } from "./script-model.ts";
import { problemsAt } from "./script-pick.ts";

const same = (a: Storyboard | null, b: Storyboard | null) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * The script being edited at the Script gate: the draft, what is wrong with
 * it and each beat's hints as it is written, the beats a graph edit made
 * stale, and Save, which saves as MCP's `set_storyboard` does.
 */
export const useScript = (opened: OpenedProject, graph: Graph) => {
  const { slug } = opened;
  const [saved, setSaved] = useState(opened.storyboard);
  const [draft, setDraft] = useState(opened.storyboard);
  const [errors, setErrors] = useState<readonly ValidationError[]>([]);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [measured, setMeasured] = useState<Readonly<Record<string, number>>>({});
  const unsaved = !same(draft, saved);

  // A script saved elsewhere (over MCP, or in another tab) shows here, unless this one has changes.
  const fromServer = JSON.stringify(opened.storyboard);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new script from the server resets the draft.
  useEffect(() => {
    setSaved(opened.storyboard);
    if (!unsaved) setDraft(opened.storyboard);
  }, [fromServer]);

  // The lines already spoken, so a beat's length and hints match the checks; read again after each save.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a save may change which lines are spoken.
  useEffect(() => {
    let open = true;
    void getMeasuredLines(slug).then((result) => {
      if (open && result.ok) setMeasured(result.value.seconds);
    });
    return () => {
      open = false;
    };
  }, [slug, saved]);

  const checked = draft && parseStoryboard(draft, graph);
  const valid = checked?.ok ?? false;

  const edit = (next: Storyboard) => {
    setDraft(next);
    setJustSaved(false);
    setErrors([]);
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    const result = await saveStoryboard(slug, draft);
    setSaving(false);
    if (!result.ok) return setErrors(result.errors);
    setErrors([]);
    setSaved(result.value.storyboard);
    setDraft(result.value.storyboard);
    setJustSaved(true);
  };

  return {
    draft,
    edit,
    save,
    unsaved,
    canSave: unsaved && valid && !saving,
    justSaved: justSaved && !unsaved,
    problems: problemsAt(checked && !checked.ok ? checked.errors : errors),
    hints: draft
      ? beatHints(draft, graph, opened.config ?? DEFAULT_CONFIG, measured, opened.brief?.narration)
      : undefined,
    stale: new Set(opened.project.staleBeats),
  };
};

export type Script = ReturnType<typeof useScript>;
