import { round } from "./markup.ts";

/** Our logo as the page or `drawLogo` made it, at a place in the picture: it carries its own colours, and its letters `colour`. */
export const logoPicture = (
  logo: SVGElement,
  at: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  colour: string,
): string => {
  const copy = logo.cloneNode(true) as SVGElement;
  for (const name of ["class", "role", "style"]) copy.removeAttribute(name);
  for (const [name, value] of Object.entries(at)) copy.setAttribute(name, round(value));
  copy.setAttribute("color", colour);
  return new XMLSerializer()
    .serializeToString(copy)
    .replace(' xmlns="http://www.w3.org/2000/svg"', "");
};
