import { type ButtonHTMLAttributes, type ReactNode, useEffect, useRef } from "react";

/** A part of the strip: what is current is lime, as the place one is at is everywhere. */
export const CELL =
  "group cursor-pointer border border-line bg-surface transition-colors hover:border-ink aria-[current=true]:border-ink aria-[current=true]:bg-lime aria-[current=true]:text-on-lime";

/** The row under the video. Its current part is kept in sight, moving only the row itself. */
export const Strip = ({
  label,
  current,
  children,
}: {
  label: string;
  /** Names what is current, so a new one is brought into sight. */
  current: string | undefined;
  children: ReactNode;
}) => {
  const strip = useRef<HTMLElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new current part is brought into sight.
  useEffect(() => {
    const row = strip.current;
    const cell = row?.querySelector("[aria-current=true]")?.getBoundingClientRect();
    if (!row || !cell) return;
    const { left, right } = row.getBoundingClientRect();
    if (cell.left < left) row.scrollLeft -= left - cell.left + 8;
    else if (cell.right > right) row.scrollLeft += cell.right - right + 8;
  }, [current]);
  return (
    <nav
      ref={strip}
      aria-label={label}
      className="mt-auto flex shrink-0 items-stretch gap-4 overflow-x-auto p-1 pb-3"
    >
      {children}
    </nav>
  );
};

/** One beat in the strip: its number, a time, what is to be known about it, and its caption. */
export const BeatCell = ({
  number,
  time,
  marks,
  caption,
  ...button
}: {
  number: number;
  time: string | undefined;
  marks?: ReactNode;
  caption: string;
} & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button
    type="button"
    className={`${CELL} flex h-20 w-36 flex-col rounded-box p-2.5 text-left text-sm data-[playing=true]:border-ink`}
    {...button}
  >
    <span className="flex w-full items-baseline gap-1.5 text-xs">
      <span className="font-semibold">Beat {number}</span>
      {time !== undefined && <span className="tabular-nums opacity-70">{time}</span>}
      <span className="ml-auto flex items-baseline gap-1.5">{marks}</span>
    </span>
    <span className="mt-1 line-clamp-2 leading-snug">
      {caption || <span className="opacity-70">No caption yet</span>}
    </span>
  </button>
);
