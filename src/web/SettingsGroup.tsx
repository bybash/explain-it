import { createContext, type ReactNode, useContext } from "react";
import { ChevronIcon } from "./icons.tsx";
import type { StyleGroup } from "./style-groups.ts";

/** One group of settings, closed to its name and what it is set to; a dot marks changes not saved. */
export const Section = ({
  title,
  value,
  changed = false,
  open = false,
  children,
}: {
  title: string;
  value: string;
  changed?: boolean | undefined;
  /** Open when the form opens; the user opens and closes it from there. */
  open?: boolean;
  children: ReactNode;
}) => (
  <details className="group/section border-line border-t" open={open}>
    <summary className="flex list-none items-center gap-2 py-3 hover:text-ink [&::-webkit-details-marker]:hidden">
      <span className="shrink-0 text-muted transition-transform group-open/section:rotate-90 [&_svg]:size-4">
        <ChevronIcon />
      </span>
      <span className="shrink-0 font-semibold">{title}</span>
      {changed && <span title="Unsaved changes">•</span>}
      <span className="ml-auto truncate pl-3 text-muted text-sm group-open/section:invisible">
        {value}
      </span>
    </summary>
    <div className="pb-5 pl-6">{children}</div>
  </details>
);

/** What each group of the form is set to, and those with changes not saved. */
export const StyleGroups = createContext<{
  readonly values: Readonly<Record<StyleGroup, string>>;
  readonly changed: ReadonlySet<StyleGroup>;
} | null>(null);

/** A group of the config's settings, which says its own value. */
export const SettingsGroup = ({
  group,
  ...section
}: {
  group: StyleGroup;
  title: string;
  open?: boolean;
  children: ReactNode;
}) => {
  const groups = useContext(StyleGroups);
  return (
    <Section
      value={groups?.values[group] ?? ""}
      changed={groups?.changed.has(group)}
      {...section}
    />
  );
};
