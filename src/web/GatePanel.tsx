import { lazy, Suspense } from "react";
import type { OpenedProject } from "../schema/api.ts";
import type { Gate } from "../schema/project.ts";
import { GATE_LABELS, GATE_PANELS } from "./labels.ts";
import { BrokenFiles } from "./ProjectFiles.tsx";
import { projectHref } from "./route.ts";
import { ScriptGate } from "./ScriptGate.tsx";
import { Muted } from "./ui.tsx";

/** The graph editor, loaded with the graph gate: CodeMirror and Mermaid are large, and only it needs them. */
const GraphPanel = lazy(() => import("./GraphPanel.tsx").then((m) => ({ default: m.GraphPanel })));
/** The player, loaded with the preview gate. */
const PreviewPanel = lazy(() =>
  import("./PreviewPanel.tsx").then((m) => ({ default: m.PreviewPanel })),
);
/** The renders and their downloads, loaded with the render gate. */
const RenderPanel = lazy(() =>
  import("./RenderPanel.tsx").then((m) => ({ default: m.RenderPanel })),
);
/** The style form, loaded with the style gate: it carries the palettes and fonts. */
const StylePanel = lazy(() => import("./StylePanel.tsx").then((m) => ({ default: m.StylePanel })));

/** A gate's part of the page: what it shows, its editing going into the panel beside it. `blocked` is told why it cannot be approved yet. */
export const GatePanel = ({
  opened,
  gate,
  beat,
  blocked,
  showEdit,
  nameTab,
}: {
  opened: OpenedProject;
  gate: Gate;
  beat: string | undefined;
  blocked: (reason: string | undefined) => void;
  /** Shows the Edit tab, where something was picked to edit. */
  showEdit: () => void;
  /** Names the panel's tab for the gate's own part, where its name tells something. */
  nameTab: (label: string) => void;
}) => {
  const { slug, project } = opened;
  return (
    <section
      aria-label={`${GATE_LABELS[gate]} gate`}
      className="relative -m-1 flex min-h-0 flex-col overflow-y-auto p-1 max-[861px]:overflow-visible"
    >
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-semibold text-lg">{GATE_LABELS[gate]}</h2>
        {gate !== project.gate && (
          <p className="text-muted text-sm">
            Approved. The project is at the{" "}
            <a className="underline" href={projectHref(slug, project.gate)}>
              {GATE_LABELS[project.gate]}
            </a>{" "}
            gate.
          </p>
        )}
        <p className="text-muted text-sm">{GATE_PANELS[gate]}</p>
      </div>
      <BrokenFiles problems={opened.problems} />
      {gate === "graph" ? (
        <Suspense fallback={<Muted>Opening the graph editor…</Muted>}>
          <GraphPanel opened={opened} blocked={blocked} />
        </Suspense>
      ) : gate === "preview" ? (
        <Suspense fallback={<Muted>Opening the preview…</Muted>}>
          <PreviewPanel opened={opened} nameTab={nameTab} />
        </Suspense>
      ) : gate === "render" ? (
        <Suspense fallback={<Muted>Opening the renders…</Muted>}>
          <RenderPanel opened={opened} />
        </Suspense>
      ) : gate === "style" ? (
        <Suspense fallback={<Muted>Opening the style…</Muted>}>
          <StylePanel opened={opened} blocked={blocked} />
        </Suspense>
      ) : (
        <ScriptGate opened={opened} beat={beat} blocked={blocked} showEdit={showEdit} />
      )}
    </section>
  );
};
