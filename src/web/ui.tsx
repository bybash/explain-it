import { type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode, useId } from "react";

/** The pieces every page repeats, so their look is said once. */

export const PageTitle = ({ children }: { children: ReactNode }) => (
  <h1 className="mb-2 font-display font-semibold text-2xl leading-tight tracking-tight">
    {children}
  </h1>
);

/** What a page is for, under its title. */
export const Lede = ({ children }: { children: ReactNode }) => (
  <p className="max-w-[68ch] text-muted">{children}</p>
);

/** A panel on the paper: a page's part, with its name and what it is for. */
export const Card = ({
  title,
  about,
  children,
}: {
  title: string;
  about?: ReactNode;
  children: ReactNode;
}) => (
  <section aria-label={title} className="rounded-card border border-line bg-surface p-6 max-sm:p-4">
    <h2 className="font-semibold text-lg leading-snug">{title}</h2>
    {about && <p className="mt-1 max-w-[62ch] text-muted">{about}</p>}
    {children}
  </section>
);

/** A field's name, over it. */
export const LABEL = "font-semibold text-sm";
/** A line of help under a field. */
export const HINT = "text-muted text-sm";

/** In place of a gate's picture, before there is one: what is missing, and how to make it. */
export const EmptyGate = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="grid min-h-60 flex-1 place-items-center rounded-box border border-line bg-surface p-6 text-center">
    <div className="max-w-[44ch]">
      <h3 className="font-semibold text-lg">{title}</h3>
      <p className="mt-1 text-muted">{children}</p>
    </div>
  </div>
);

/** A paragraph of secondary text: loading, empty states, what a panel will show. */
export const Muted = ({ children }: { children: ReactNode }) => (
  <p className="my-4 text-muted">{children}</p>
);

/** Said beside a Save once it has saved. */
export const Saved = ({ children }: { children?: ReactNode }) => (
  <span className="text-muted" role="status">
    Saved.{children}
  </span>
);

/** A bordered box of rows, one per item: projects, a project's files. */
export const BoxList = ({ label, children }: { label?: string; children: ReactNode }) => (
  <ul
    className="divide-y divide-line overflow-hidden rounded-box border border-line bg-surface"
    aria-label={label}
  >
    {children}
  </ul>
);

/** A small rounded button for a secondary action: a moment in the preview, a sample, another take. */
export const Pill = ({ className = "", ...button }: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button
    type="button"
    className={`rounded-full border border-line bg-surface px-3 py-1 font-medium text-sm transition-colors hover:border-ink disabled:opacity-50 ${className}`}
    {...button}
  />
);

export type Tab<Id extends string> = {
  readonly id: Id;
  readonly label: string;
  /** Marked beside the label, such as changes not saved yet. */
  readonly marked?: boolean;
  readonly content: ReactNode;
};

/**
 * Tabs, as the ARIA pattern has them: the arrow keys move between tabs, and
 * every panel stays mounted (hidden when not chosen), so what a panel holds,
 * such as a picked file, is kept across a switch.
 */
export const Tabs = <Id extends string>({
  label,
  tabs,
  selected,
  select,
  fill = false,
  beside,
}: {
  label: string;
  tabs: readonly Tab<Id>[];
  selected: Id;
  select: (id: Id) => void;
  /** The panels take the height there is, and scroll within themselves. */
  fill?: boolean;
  /** Shown in line with the tabs. */
  beside?: ReactNode;
}) => {
  const base = useId();
  const tabId = (id: Id) => `${base}-tab-${id}`;
  const panelId = (id: Id) => `${base}-panel-${id}`;
  const step = (event: KeyboardEvent, by: number) => {
    const at = tabs.findIndex((t) => t.id === selected);
    const next = tabs[(at + by + tabs.length) % tabs.length];
    if (!next) return;
    event.preventDefault();
    select(next.id);
    document.getElementById(tabId(next.id))?.focus();
  };
  return (
    <div className={fill ? "flex min-h-0 flex-1 flex-col" : undefined}>
      <div className={`flex items-center gap-2 ${fill ? "border-line border-b px-3 pb-3" : ""}`}>
        <div
          role="tablist"
          aria-label={label}
          className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-sunk p-1"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              id={tabId(tab.id)}
              type="button"
              role="tab"
              aria-selected={tab.id === selected}
              aria-controls={panelId(tab.id)}
              tabIndex={tab.id === selected ? 0 : -1}
              className="rounded-full px-4 py-1.5 font-semibold text-muted text-sm transition-colors hover:text-ink aria-selected:bg-lime aria-selected:text-on-lime"
              onClick={() => select(tab.id)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") step(e, 1);
                if (e.key === "ArrowLeft") step(e, -1);
              }}
            >
              {tab.label}
              {tab.marked && (
                <span className="ml-1.5" title="Unsaved changes">
                  •
                </span>
              )}
            </button>
          ))}
        </div>
        {beside}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={panelId(tab.id)}
          role="tabpanel"
          aria-labelledby={tabId(tab.id)}
          hidden={tab.id !== selected}
          className={fill ? "flex min-h-0 flex-1 flex-col" : "pt-4"}
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
};

/** A square button that shows an icon; `label` says what it does, to a pointer and a screen reader. */
export const IconButton = ({
  label,
  small = false,
  className = "",
  ...button
}: { label: string; small?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button
    type="button"
    aria-label={label}
    data-tip={label}
    className={`inline-flex ${small ? "size-7 [&_svg]:size-4" : "size-9"} shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink transition-colors hover:border-ink disabled:opacity-50 ${className}`}
    {...button}
  />
);
