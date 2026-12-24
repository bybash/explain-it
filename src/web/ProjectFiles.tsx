import { useState } from "react";
import type { OpenedProject } from "../schema/api.ts";
import { Dialog } from "./Dialog.tsx";
import { Errors } from "./Errors.tsx";
import { FilesIcon } from "./icons.tsx";
import { BoxList, IconButton } from "./ui.tsx";

/** What of the project's files is broken, said at every gate, as it can keep the gate from working. */
export const BrokenFiles = ({ problems }: Pick<OpenedProject, "problems">) =>
  problems.length > 0 && (
    <div className="mb-3 rounded-box border border-line bg-surface p-4">
      <p>Some files are broken:</p>
      <Errors errors={problems} />
    </div>
  );

/** A button that lists the project's files and what each holds. */
export const ProjectFiles = ({ opened }: { opened: OpenedProject }) => {
  const [shown, setShown] = useState(false);
  const { graph, storyboard, layout, config, problems } = opened;
  const files = [
    {
      file: "graph.json",
      summary: graph && `${graph.nodes.length} nodes, ${graph.edges.length} edges`,
    },
    {
      file: "storyboard.json",
      summary:
        storyboard &&
        `${storyboard.scenes.length} scenes, ${storyboard.scenes.flatMap((s) => s.beats).length} beats`,
    },
    { file: "brief.json", summary: opened.brief && "the story brief" },
    { file: "card.json", summary: opened.card && "the TL;DR card" },
    { file: "layout.json", summary: layout && `${Object.keys(layout.positions).length} positions` },
    { file: "config.json", summary: config && "style and output set" },
  ];
  return (
    <>
      <IconButton label="The project's files" onClick={() => setShown(true)}>
        <FilesIcon />
      </IconButton>
      {shown && (
        <Dialog title="The project's files" close={() => setShown(false)}>
          <p className="mt-1 mb-4 text-muted">
            What this project is made of, in its folder on this computer.
          </p>
          <BoxList>
            {files.map(({ file, summary }) => (
              <li key={file} className="flex justify-between gap-3 px-4 py-3">
                <code className={summary ? undefined : "text-muted"}>{file}</code>
                <span className="text-muted">
                  {summary ||
                    (problems.some((p) => p.path.startsWith(file)) ? "broken" : "not made yet")}
                </span>
              </li>
            ))}
          </BoxList>
          <div className="mt-6 flex justify-end">
            <button type="button" className="btn" onClick={() => setShown(false)}>
              Close
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
};
