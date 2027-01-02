import { useCallback, useState } from "react";
import type { OpenedProject } from "../schema/api.ts";
import { BriefPanel } from "./BriefPanel.tsx";
import { ChangeStory } from "./ChangeStory.tsx";
import { InEditTab } from "./EditPlace.tsx";
import { ScriptStage } from "./ScriptStage.tsx";
import { EmptyGate, Muted } from "./ui.tsx";
import { useUnsaved } from "./unsaved.ts";

/**
 * The Script gate (SPEC, User flow): the script as a video, over a strip of
 * its beats; in the Edit tab how to change it, and the story's brief, which
 * the beats are written to follow. The address may name a beat to show, so
 * the chat and the checks can link to one.
 */
export const ScriptGate = ({
  opened,
  beat,
  blocked,
}: {
  opened: OpenedProject;
  beat?: string | undefined;
  blocked: (reason: string | undefined) => void;
}) => {
  const { graph, storyboard } = opened;
  const [unsaved, setUnsaved] = useState(false);
  const holdBrief = useCallback(
    (why: string | undefined) => {
      setUnsaved(why !== undefined);
      blocked(why);
    },
    [blocked],
  );
  useUnsaved(unsaved, opened, "script");
  if (!graph) return <Muted>The script tells the graph's story: make the graph first.</Muted>;

  const staleBeats = new Set(opened.project.staleBeats);
  const stale =
    storyboard?.scenes.flatMap((s) => s.beats).filter((b) => staleBeats.has(b.id)).length ?? 0;
  return (
    <>
      {stale > 0 && (
        <p className="mb-3 text-sm text-warn">
          {stale === 1 ? "One beat names" : `${stale} beats name`} a part of the graph that changed.
          Ask in the chat to go through {stale === 1 ? "it" : "them"}, or change the words yourself:
          a beat you change is no longer stale.
        </p>
      )}
      {storyboard ? (
        <ScriptStage opened={opened} storyboard={storyboard} beat={beat} stale={staleBeats} />
      ) : (
        <EmptyGate title="No script yet">
          Ask for it in the chat, or write its steps in the project's .explain file: the Edit tab
          says how.
        </EmptyGate>
      )}
      <InEditTab>
        <BriefPanel opened={opened} blocked={holdBrief}>
          <ChangeStory opened={opened} />
        </BriefPanel>
      </InEditTab>
    </>
  );
};
