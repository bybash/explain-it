import { plainColour } from "../diagram/colour.ts";

/** A colour as every SVG viewer reads it, its transparency apart. */
export type Colour = {
  readonly hex: string;
  readonly rgb: readonly [number, number, number];
  readonly alpha: number;
};

/** Reads a computed colour: `rgb()`, `rgba()`, or what Chrome makes of a `color-mix()`. */
export const colourOf = (computed: string): Colour => {
  const match = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.e-]+))?\)$/.exec(
    plainColour(computed),
  );
  if (!match) throw new Error(`the picture cannot read the colour "${computed}"`);
  const [, r, g, b, alpha = "1"] = match;
  const rgb = [Number(r), Number(g), Number(b)] as const;
  return {
    rgb: [...rgb],
    hex: `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`,
    alpha: Number(alpha),
  };
};

/** A computed colour as an attribute of its own, and one for its transparency when it has any. */
export const painted = (name: "fill" | "stroke" | "stop", computed: string): string => {
  const { hex, alpha } = colourOf(computed);
  const clear = alpha < 1 ? ` ${name}-opacity="${Number(alpha.toFixed(3))}"` : "";
  return ` ${name === "stop" ? "stop-color" : name}="${hex}"${clear}`;
};
