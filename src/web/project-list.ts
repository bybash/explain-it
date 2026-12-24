import { GATES, type Gate } from "../schema/project.ts";

/** Text as a search compares it: no case, no accents. */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** The projects whose name or folder has every word typed, in the order they came. */
export const findProjects = <P extends { readonly name: string; readonly slug: string }>(
  projects: readonly P[],
  query: string,
): readonly P[] => {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return projects.filter((p) => {
    const text = plain(`${p.name} ${p.slug}`);
    return words.every((word) => text.includes(word));
  });
};

/** The gate a project is at, as a step of the way. */
export const gateProgress = (gate: Gate): { readonly step: number; readonly of: number } => ({
  step: GATES.indexOf(gate) + 1,
  of: GATES.length,
});

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "2 hours ago", in the app's English; the date itself, as the viewer writes one, once it is over a month ago. */
export const sinceLabel = (iso: string, now: Date, locale?: string): string => {
  const at = new Date(iso);
  const seconds = (now.getTime() - at.getTime()) / 1000;
  if (seconds > 30 * DAY)
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(at);
  if (seconds < MINUTE) return "just now";
  const [size, unit] =
    seconds < HOUR
      ? ([MINUTE, "minute"] as const)
      : seconds < DAY
        ? ([HOUR, "hour"] as const)
        : ([DAY, "day"] as const);
  return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(
    -Math.floor(seconds / size),
    unit,
  );
};
