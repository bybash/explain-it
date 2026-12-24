import { lazy, type ReactNode, Suspense, useCallback, useEffect, useState } from "react";
import type { OpenedProject } from "../schema/api.ts";
import type { ValidationError } from "../schema/errors.ts";
import { type Gate, nextGate, type Project } from "../schema/project.ts";
import { approveGate, onServerEvents, openProject } from "./api.ts";
import { Chat } from "./Chat.tsx";
import { EditPlace } from "./EditPlace.tsx";
import { Errors } from "./Errors.tsx";
import { GateSteps } from "./GateSteps.tsx";
import { BackIcon } from "./icons.tsx";
import { GATE_LABELS, GATE_PANELS, updatedLabel } from "./labels.ts";
import { ProjectFiles } from "./ProjectFiles.tsx";
import { gateSteps, projectHref, route } from "./route.ts";
import { ScriptGate } from "./ScriptGate.tsx";
import { Side } from "./Side.tsx";
import { Muted, PageTitle } from "./ui.tsx";
import { useSide } from "./useSide.ts";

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

/**
 * An opened project (SPEC, User flow): its gates and Approve across the top,
 * what the gate viewed shows in the middle, and beside it one panel with the
 * chat and the gate's editing.
 */
export const ProjectView = ({
  slug,
  gate,
  beat,
}: {
  slug: string;
  gate?: Gate | undefined;
  /** A beat to open in the Script gate's editor. */
  beat?: string | undefined;
}) => {
  const [opened, setOpened] = useState<OpenedProject | undefined>();
  const [errors, setErrors] = useState<readonly ValidationError[]>([]);

  useEffect(() => {
    let current = true;
    setOpened(undefined);
    setErrors([]);
    const load = () =>
      void openProject(slug).then((result) => {
        if (!current) return;
        if (result.ok) {
          setOpened(result.value);
          setErrors([]);
        } else setErrors(result.errors);
      });
    load();
    // An agent working over MCP changes the project while its user watches this page.
    const stop = onServerEvents({
      connected: load,
      // Chat messages change only the chat column, which listens for them itself.
      event: (event) => {
        if (event.slug === slug && event.type !== "chat") load();
      },
    });
    return () => {
      current = false;
      stop();
    };
  }, [slug]);

  // Until the project the address names has opened, the one before it is not shown: its gates
  // would be checked against the new address, and the address corrected back to it.
  const addressed = opened?.slug === slug ? opened : undefined;
  return (
    <section>
      {!addressed && (
        <a className="mb-4 inline-block text-muted" href="#/">
          ← All projects
        </a>
      )}
      {errors.length > 0 && (
        <>
          <PageTitle>{slug}</PageTitle>
          <p className="my-4">This project could not be opened:</p>
          <Errors errors={errors} />
        </>
      )}
      {!addressed && errors.length === 0 && <Muted>Opening…</Muted>}
      {addressed && (
        <Opened
          opened={addressed}
          requested={gate}
          beat={beat}
          approved={(project) => setOpened({ ...addressed, project })}
        />
      )}
    </section>
  );
};

/** The gates with an Edit tab of their own; the others' forms are in the middle of the page. */
const EDITED_BESIDE: ReadonlySet<Gate> = new Set(["graph", "script"]);

const Opened = ({
  opened,
  requested,
  beat,
  approved,
}: {
  opened: OpenedProject;
  requested: Gate | undefined;
  beat: string | undefined;
  approved: (project: Project) => void;
}) => {
  const { slug, project } = opened;
  const steps = gateSteps(project.gate, requested);
  const viewed = steps.find((s) => s.viewed)?.gate ?? project.gate;
  // An address naming a gate not reached yet shows the gate reached, and then names it.
  useEffect(() => {
    if (requested !== undefined && requested !== viewed)
      location.replace(projectHref(slug, viewed));
  }, [requested, viewed, slug]);
  const side = useSide(project.origin);
  const hasEdit = EDITED_BESIDE.has(viewed);
  const shown = hasEdit ? side.tab : "chat";
  const [editPlace, setEditPlace] = useState<HTMLElement | null>(null);
  // An address with a beat, as the strip's and the checks' are, shows the tab it opens in.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new beat asks for the tab.
  useEffect(() => {
    if (beat !== undefined) side.showEdit();
  }, [beat]);
  /** Why a gate cannot be approved yet, as its panel says, and what approving it came to; said only at that gate. */
  const [blocked, setBlocked] = useState<{ gate: Gate; reason: string | undefined }>();
  const [failed, setFailed] = useState<{ gate: Gate; errors: readonly ValidationError[] }>();
  const [approving, setApproving] = useState(false);
  const reason = blocked?.gate === viewed ? blocked.reason : undefined;
  const block = useCallback(
    (why: string | undefined) => setBlocked({ gate: viewed, reason: why }),
    [viewed],
  );
  const next = nextGate(viewed);
  // Leaving a gate drops what approving it came to.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `viewed` is what leaving means.
  useEffect(() => setFailed(undefined), [viewed]);

  const approve = async () => {
    setApproving(true);
    const result = await approveGate(slug, viewed);
    setApproving(false);
    if (!result.ok) return setFailed({ gate: viewed, errors: result.errors });
    setFailed(undefined);
    // The approved project first, so the next gate is open before the address names it.
    approved(result.value.project);
    location.hash = projectHref(slug, result.value.project.gate);
  };

  // The page fills the window, and its parts scroll in themselves; on a narrow screen they stack.
  return (
    <div className="flex h-[calc(100dvh-32px)] min-h-[600px] flex-col gap-3 max-[861px]:h-auto">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex min-w-0 items-center gap-2">
          <a
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink"
            href="#/"
            aria-label="All projects"
            data-tip="All projects"
            data-tip-side="right"
          >
            <BackIcon />
          </a>
          <div className="min-w-0">
            <h1 className="max-w-72 truncate font-display font-semibold text-lg leading-tight">
              {project.name}
            </h1>
            <p className="truncate text-muted text-xs">
              {project.origin === "mcp" ? "Made over MCP" : "Made in the app"} ·{" "}
              {updatedLabel(project.updatedAt)}
            </p>
          </div>
        </div>
        <GateSteps slug={slug} steps={steps} />
        {viewed === project.gate && next && (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
            {reason && <span className="text-muted text-sm">{reason}</span>}
            <button
              className="btn"
              type="button"
              onClick={approve}
              disabled={approving || reason !== undefined}
            >
              Approve and go to {GATE_LABELS[next]}
            </button>
          </div>
        )}
        <Errors className="w-full" errors={failed?.gate === viewed ? failed.errors : []} />
      </header>
      <div
        className={`grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-4 max-[861px]:grid-cols-[minmax(0,1fr)] max-[861px]:grid-rows-none ${side.wide ? "grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]" : "grid-cols-[minmax(0,1fr)_clamp(320px,34vw,420px)]"}`}
      >
        <EditPlace value={editPlace}>
          <GatePanel
            key={viewed}
            opened={opened}
            gate={viewed}
            beat={beat}
            blocked={block}
            showEdit={side.showEdit}
            showFiles={!hasEdit || opened.problems.length > 0}
          />
        </EditPlace>
        <Side
          side={side}
          shown={shown}
          marked={reason !== undefined}
          chat={
            <OpensBeats open={side.showEdit}>
              <Chat key={slug} slug={slug} gate={viewed} hidden={shown !== "chat"} />
            </OpensBeats>
          }
          edit={hasEdit && <div ref={setEditPlace} className="flex min-h-0 flex-1 flex-col" />}
        />
      </div>
    </div>
  );
};

/**
 * Around the chat: a link in it to a beat shows the Edit tab, also when the
 * address already names that beat and following the link changes nothing.
 */
const OpensBeats = ({ open, children }: { open: () => void; children: ReactNode }) => (
  // biome-ignore lint/a11y/noStaticElementInteractions: it hears the links inside it, which the keyboard follows too.
  // biome-ignore lint/a11y/useKeyWithClickEvents: see above.
  <div
    className="flex min-h-0 flex-1 flex-col"
    onClick={(event) => {
      const link = (event.target as Element).closest<HTMLAnchorElement>("a[href^='#']");
      const to = link && route(link.hash);
      if (to?.page === "project" && to.beat !== undefined) open();
    }}
  >
    {children}
  </div>
);

/** A gate's part of the page: what it shows, and the files so far. `blocked` is told why it cannot be approved yet. */
const GatePanel = ({
  opened,
  gate,
  beat,
  blocked,
  showEdit,
  showFiles,
}: {
  opened: OpenedProject;
  gate: Gate;
  beat: string | undefined;
  blocked: (reason: string | undefined) => void;
  /** Shows the Edit tab, where something was picked to edit. */
  showEdit: () => void;
  /** The files are listed: not where the picture needs the room, unless one is broken. */
  showFiles: boolean;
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
      {gate === "graph" ? (
        <Suspense fallback={<Muted>Opening the graph editor…</Muted>}>
          <GraphPanel opened={opened} blocked={blocked} />
        </Suspense>
      ) : gate === "preview" ? (
        <Suspense fallback={<Muted>Opening the preview…</Muted>}>
          <PreviewPanel opened={opened} />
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
      {showFiles && <ProjectFiles opened={opened} />}
    </section>
  );
};
