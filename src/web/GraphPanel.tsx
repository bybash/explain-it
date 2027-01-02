import { useState } from "react";
import { graphToMermaid } from "../mermaid/generate.ts";
import type { OpenedProject } from "../schema/api.ts";
import { ChangeStory } from "./ChangeStory.tsx";
import { DiagramDialog } from "./DiagramDialog.tsx";
import { InEditTab } from "./EditPlace.tsx";
import { ExpandIcon } from "./icons.tsx";
import { MermaidDiagram } from "./MermaidDiagram.tsx";
import { EmptyGate, IconButton } from "./ui.tsx";

/**
 * The graph gate (SPEC, User flow): the graph as a diagram, or full screen;
 * the Edit tab says how to change it.
 */
export const GraphPanel = ({ opened }: { opened: OpenedProject }) => {
  const text = opened.graph ? graphToMermaid(opened.graph) : undefined;
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      {text === undefined ? (
        <EmptyGate title="No graph yet">
          Describe your flow in the chat, and the graph is drawn here. Or bring a .explain file, in
          the Edit tab.
        </EmptyGate>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col max-[861px]:h-[56vw] max-[861px]:min-h-64 max-[861px]:flex-none">
          <MermaidDiagram
            text={text}
            label="The graph as a diagram"
            className="min-h-0 w-full flex-1"
          />
          <div className="absolute top-3 right-3">
            <IconButton label="Show the diagram full screen" onClick={() => setExpanded(true)}>
              <ExpandIcon />
            </IconButton>
          </div>
        </div>
      )}
      {expanded && text !== undefined && (
        <DiagramDialog text={text} close={() => setExpanded(false)} />
      )}
      <InEditTab>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <ChangeStory opened={opened} />
        </div>
      </InEditTab>
    </>
  );
};
