/** Fills that leave a node as the paper is. */
const NO_COLOUR: ReadonlySet<string> = new Set(["none", "transparent", "white", "#ffffff"]);

/**
 * The colour a node with these styles (`fill:#f00`, or several with commas)
 * ends up filled with: the last one's, as in CSS. White and none are no
 * colour, and `#F00` is `#ff0000`.
 */
export const fillOf = (styles: readonly string[]): string | undefined => {
  const last = [...styles.join(",").matchAll(/\bfill\s*:\s*([^,;\s!]+)/gi)].at(-1)?.[1];
  const fill = last?.toLowerCase().replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3");
  return fill === undefined || NO_COLOUR.has(fill) ? undefined : fill;
};
