import { CheckIcon } from "./icons.tsx";
import { GATE_LABELS } from "./labels.ts";
import { type GateStep, projectHref } from "./route.ts";

/** The five gates, in order: those done are ticked, and the one on the page is lime. */
export const GateSteps = ({ slug, steps }: { slug: string; steps: readonly GateStep[] }) => (
  <ol
    className="flex max-w-full overflow-x-auto rounded-full border border-line bg-surface p-1"
    aria-label="Gates"
  >
    {steps.map((step, i) => {
      const inside = (
        <>
          {step.state === "done" ? (
            <span className="[&_svg]:size-3.5">
              <CheckIcon />
              <span className="sr-only">Approved: </span>
            </span>
          ) : (
            <span className="tabular-nums">{i + 1}</span>
          )}
          {GATE_LABELS[step.gate]}
        </>
      );
      return (
        <li key={step.gate}>
          {step.open ? (
            <a
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-sm transition-colors hover:bg-sunk data-[viewed=true]:bg-lime data-[viewed=true]:font-semibold data-[viewed=true]:text-on-lime"
              href={projectHref(slug, step.gate)}
              data-state={step.state}
              data-viewed={step.viewed}
              aria-current={step.viewed ? "step" : undefined}
            >
              {inside}
            </a>
          ) : (
            <span
              className="flex items-center gap-1.5 px-3 py-1.5 text-muted text-sm opacity-70"
              data-state={step.state}
              aria-disabled="true"
            >
              {inside}
            </span>
          )}
        </li>
      );
    })}
  </ol>
);
