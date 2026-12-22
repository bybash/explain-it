const SVG_NS = "http://www.w3.org/2000/svg";

type Attributes = Readonly<Record<string, string | number | undefined>>;

/** Makes an SVG element inside `parent`; an undefined attribute is left out. */
export const element = (tag: string, attributes: Attributes, parent?: Element): SVGElement => {
  const el = document.createElementNS(SVG_NS, tag) as SVGElement;
  for (const [name, value] of Object.entries(attributes))
    if (value !== undefined) el.setAttribute(name, String(value));
  parent?.appendChild(el);
  return el;
};
