// What the panels at the player share to find their room (decision 119).

/** The narrowest stage, in the page's pixels, that anything opens over: a phone's is narrower. */
export const NARROW_STAGE = 700;

/** A length the stylesheet sets, in pixels: a size lives there, and the page reads it. */
export const pixels = (el: Element, property: string): number =>
  Number.parseFloat(getComputedStyle(el).getPropertyValue(property)) || 0;
