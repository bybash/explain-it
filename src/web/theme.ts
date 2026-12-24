import { useSyncExternalStore } from "react";

/** The app's own look: the system's, or one chosen here. The videos keep theirs. */
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

const KEY = "explain-it-theme";
const DARK = "(prefers-color-scheme: dark)";

/** The theme kept from before; the system's where nothing it knows was kept. */
export const readTheme = (kept: string | null): Theme => THEMES.find((t) => t === kept) ?? "system";

export const isDark = (theme: Theme, { systemDark }: { readonly systemDark: boolean }): boolean =>
  theme === "system" ? systemDark : theme === "dark";

/** What the browser kept, or nothing where it keeps nothing (private windows, blocked storage). */
const kept = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

let theme: Theme = "system";
const listeners = new Set<() => void>();

/** One of app.css's colours as it shows now, for what cannot name a CSS variable. */
export const shownColour = (name: string): string => {
  const probe = document.createElement("i");
  probe.style.color = `var(--color-${name})`;
  document.body.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
};

/** The browser's own bar, on a phone, takes the paper's colour. */
const colourBrowserBar = () =>
  document.querySelector("meta[name=theme-color]")?.setAttribute("content", shownColour("page"));

/** Puts a theme on the page: `color-scheme` picks each colour's light or dark value (app.css). */
const apply = (next: Theme) => {
  theme = next;
  document.documentElement.dataset.theme = next;
  colourBrowserBar();
  for (const listener of listeners) listener();
};

/** Called before the app is drawn, so nothing in it shows in the other theme first. */
export const applyKeptTheme = () => {
  apply(readTheme(kept()));
  matchMedia(DARK).addEventListener("change", colourBrowserBar);
};

const choose = (next: Theme) => {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Kept for this page only.
  }
  apply(next);
};

const subscribe = (listener: () => void) => {
  const media = matchMedia(DARK);
  listeners.add(listener);
  media.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", listener);
  };
};

/** The theme chosen, and how to choose another. */
export const useTheme = (): readonly [Theme, (next: Theme) => void] => [
  useSyncExternalStore(subscribe, () => theme),
  choose,
];

/** Whether the page is dark now, for what is drawn without its CSS colours. */
export const useDark = (): boolean =>
  useSyncExternalStore(subscribe, () => isDark(theme, { systemDark: matchMedia(DARK).matches }));
