const SRGB = /^color\(srgb ([-\d.e]+) ([-\d.e]+) ([-\d.e]+)(?: \/ ([\d.e]+))?\)$/;

/** A channel of 0 to 1 as 0 to 255. */
const byte = (channel: string): number =>
  Math.round(Math.min(1, Math.max(0, Number(channel))) * 255);

/**
 * A computed colour as SVG viewers read it (decision 057): Chrome reports a
 * `color-mix()` as `color(srgb r g b / a)`, which many viewers do not know,
 * so it becomes `rgb()` or `rgba()`. Anything else is kept.
 */
export const plainColour = (value: string): string => {
  const match = SRGB.exec(value);
  if (!match) return value;
  const [, r = "0", g = "0", b = "0", alpha] = match;
  const rgb = [r, g, b].map(byte).join(", ");
  return alpha === undefined ? `rgb(${rgb})` : `rgba(${rgb}, ${Number(alpha)})`;
};
