import { useEffect, useRef, useState } from "react";
import type { OpenedProject } from "../schema/api.ts";
import type { Graph } from "../schema/graph.ts";
import type { Storyboard } from "../schema/storyboard.ts";
import { BeatEditor } from "./BeatEditor.tsx";
import { BeatStrip } from "./BeatStrip.tsx";
import { BriefPanel } from "./BriefPanel.tsx";
import { EditBody, InEditTab } from "./EditPlace.tsx";
import { Errors } from "./Errors.tsx";
import { projectHref } from "./route.ts";
import { SceneEditor } from "./SceneEditor.tsx";
import { ScriptStage } from "./ScriptStage.tsx";
import {
  addAction,
  addBeat,
  addScene,
  editBeat,
  editScene,
  moveBeat,
  removeAction,
  removeScene,
  starterScript,
} from "./script-model.ts";
import { type Asked, addedBeat, askedOf, pickOf, withoutBeat } from "./script-pick.ts";
import { Muted, Saved } from "./ui.tsx";
import { useUnsaved } from "./unsaved.ts";
import { type Script, useScript } from "./useScript.ts";

/**
 * The Script gate (SPEC, User flow): the video in the middle, the story and
 * the beats in a strip under it, and the one picked open in the Edit tab.
 * The story and the script each hold their own unsaved changes; the gate is
 * held while either has some. The address names the beat being edited, so
 * the chat and the checks can link to one.
 */
export const ScriptGate = ({
  opened,
  beat,
  blocked,
  showEdit,
}: {
  opened: OpenedProject;
  beat?: string | undefined;
  blocked: (reason: string | undefined) => void;
  showEdit: () => void;
}) =>
  opened.graph ? (
    <Opened
      opened={opened}
      graph={opened.graph}
      beat={beat}
      blocked={blocked}
      showEdit={showEdit}
    />
  ) : (
    <Muted>The script tells the graph's story: make the graph first.</Muted>
  );

const Opened = ({
  opened,
  graph,
  beat,
  blocked,
  showEdit,
}: {
  opened: OpenedProject;
  graph: Graph;
  beat: string | undefined;
  blocked: (reason: string | undefined) => void;
  showEdit: () => void;
}) => {
  const { slug } = opened;
  const script = useScript(opened, graph);
  const { draft, edit, problems, stale } = script;
  /** The story or a scene, when that is what is open: only a beat has an address. */
  const [unaddressed, setUnaddressed] = useState<Asked>();
  /** What was open last, which stays open while nothing else is asked for, wherever it moves in the script. */
  const last = useRef<Asked>(undefined);
  const addressed: Asked | undefined = beat ? { kind: "beat", id: beat } : undefined;
  const picked = pickOf(draft, unaddressed ?? addressed ?? last.current, stale);
  useEffect(() => {
    if (draft) last.current = askedOf(draft, picked);
  });
  /** How often something was picked: picking what is open already shows it in the video again. */
  const [picks, setPicks] = useState(0);

  const editor = useRef<HTMLDivElement>(null);
  /** A beat picked in the strip leaves the focus there; one come to by a link, or just added, is ready to write. */
  const fromStrip = useRef(false);
  useEffect(() => {
    if (beat === undefined) return;
    setUnaddressed(undefined);
    if (fromStrip.current) {
      fromStrip.current = false;
      return;
    }
    // After the Edit tab is shown, so the caption can take the focus.
    const frame = requestAnimationFrame(() => editor.current?.querySelector("input")?.focus());
    return () => cancelAnimationFrame(frame);
  }, [beat]);

  const open = (asked: Asked) => {
    if (asked.kind === "beat") {
      setUnaddressed(undefined);
      if (asked.id !== beat) location.replace(projectHref(slug, "script", asked.id));
    } else {
      setUnaddressed(asked);
      if (beat !== undefined) location.replace(projectHref(slug, "script"));
    }
  };
  const pick = (asked: Asked) => {
    fromStrip.current = asked.kind === "beat" && asked.id !== beat;
    showEdit();
    setPicks((n) => n + 1);
    open(asked);
  };

  const [storyHeld, setStoryHeld] = useState<string | undefined>();
  const reason = storyHeld ?? (script.unsaved ? "Save the script first." : undefined);
  useEffect(() => blocked(reason), [blocked, reason]);
  useEffect(() => () => blocked(undefined), [blocked]);
  useUnsaved(reason !== undefined, opened, "script");

  /** Makes a change that adds a beat, and opens it. */
  const editWithNew = (next: Storyboard) => {
    edit(next);
    const added = addedBeat(draft, next);
    if (added) open(added);
  };

  const scene = picked.kind === "story" ? undefined : draft?.scenes[picked.scene];
  const editing = picked.kind === "beat" ? scene?.beats[picked.beat] : undefined;
  const strip = (playing: string | undefined) => (
    <BeatStrip
      script={script}
      picked={picked}
      playing={playing}
      pick={pick}
      addScene={() => draft && editWithNew(addScene(draft))}
    />
  );
  const staleHere =
    draft?.scenes.flatMap((s) => s.beats).filter((b) => stale.has(b.id)).length ?? 0;

  return (
    <>
      {staleHere > 0 && (
        <p className="mb-3 text-sm text-warn">
          {staleHere === 1 ? "One beat names" : `${staleHere} beats name`} a part of the graph that
          changed. Check {staleHere === 1 ? "it" : "them"}, then save: a beat you change is no
          longer stale.
        </p>
      )}
      {opened.storyboard ? (
        <ScriptStage
          opened={opened}
          beat={(editing ?? scene?.beats[0])?.id}
          picks={picks}
          unsaved={script.unsaved}
          strip={strip}
        />
      ) : (
        <>
          <div className="grid min-h-60 flex-1 place-items-center rounded-box border border-line bg-surface p-6 text-center">
            <div className="max-w-[44ch]">
              <h3 className="font-semibold text-lg">
                {draft ? "Save the script to see it drawn" : "No script yet"}
              </h3>
              <p className="mt-1 text-muted">
                {draft
                  ? "Go through the beats and write their words, then save."
                  : "Start from the graph: a beat for each step of the flow, with its captions from the labels. Then write each beat's words."}
              </p>
              {!draft && (
                <button
                  className="btn mt-4"
                  type="button"
                  onClick={() => editWithNew(starterScript(graph))}
                >
                  Start from the graph
                </button>
              )}
            </div>
          </div>
          {strip(undefined)}
        </>
      )}

      <InEditTab>
        <BriefPanel opened={opened} blocked={setStoryHeld} hidden={picked.kind !== "story"}>
          {script.unsaved && (
            <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 border-line border-t pt-3">
              <SaveScript script={script} show={open} beside />
            </div>
          )}
        </BriefPanel>
        {draft && scene && picked.kind !== "story" && (
          <div ref={editor} className="flex min-h-0 flex-1 flex-col">
            <EditBody footer={<SaveScript script={script} show={open} />}>
              {picked.kind === "scene" ? (
                <SceneEditor
                  number={picked.scene + 1}
                  graph={graph}
                  scene={scene}
                  errors={problems.scene(picked.scene)}
                  canRemove={draft.scenes.length > 1}
                  title={(title) => edit(editScene(draft, picked.scene, { title }))}
                  nodes={(nodes) => edit(editScene(draft, picked.scene, { nodes }))}
                  remove={() => {
                    const next = removeScene(draft, picked.scene);
                    edit(next);
                    open(askedOf(next, { kind: "scene", scene: Math.max(0, picked.scene - 1) }));
                  }}
                  addBeat={() => editWithNew(addBeat(draft, picked.scene, scene.beats.length - 1))}
                />
              ) : (
                editing && (
                  <BeatEditor
                    key={editing.id}
                    number={picked.beat + 1}
                    beat={editing}
                    count={scene.beats.length}
                    sceneNumber={picked.scene + 1}
                    scene={scene}
                    graph={graph}
                    hint={script.hints?.get(editing.id)}
                    stale={stale.has(editing.id)}
                    errors={problems.beat(picked.scene, picked.beat)}
                    controls={{
                      change: (next) =>
                        edit(editBeat(draft, picked.scene, picked.beat, () => next)),
                      addAction: (type) =>
                        edit(addAction(draft, graph, picked.scene, picked.beat, type)),
                      removeAction: (a) => edit(removeAction(draft, picked.scene, picked.beat, a)),
                      move: (by) => edit(moveBeat(draft, picked.scene, picked.beat, by)),
                      remove: () => {
                        const left = withoutBeat(draft, picked.scene, picked.beat);
                        edit(left.script);
                        open(left.next);
                      },
                      addAfter: () => editWithNew(addBeat(draft, picked.scene, picked.beat)),
                    }}
                  />
                )
              )}
            </EditBody>
          </div>
        )}
      </InEditTab>
    </>
  );
};

/** Saves the script, and says what stands in the way. `beside` the story's own Save, it is the second button. */
const SaveScript = ({
  script: { draft, canSave, save, justSaved, problems },
  show,
  beside = false,
}: {
  script: Script;
  show: (asked: Asked) => void;
  beside?: boolean;
}) => (
  <>
    <button
      className={beside ? "btn btn-secondary" : "btn"}
      type="button"
      onClick={save}
      disabled={!canSave}
    >
      Save the script
    </button>
    {justSaved && <Saved />}
    {draft && problems.first && (
      <span className="text-error text-sm">
        Something is to put right before it saves.{" "}
        <button
          type="button"
          className="cursor-pointer underline"
          onClick={() => problems.first && show(askedOf(draft, problems.first))}
        >
          Show it
        </button>
      </span>
    )}
    <Errors
      className="w-full"
      errors={problems.whole.map((message) => ({ path: "script", message }))}
    />
  </>
);
