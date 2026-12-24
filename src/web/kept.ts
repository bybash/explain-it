/** What the browser kept, or nothing where it keeps nothing (private windows, blocked storage). */
export const kept = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** Keeps a choice in the browser; where it cannot, the choice lasts as long as the page. */
export const keep = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Kept for this page only.
  }
};
