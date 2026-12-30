import { type IconNode, LUCIDE_GRID, LUCIDE_STROKE, lucideIcon } from "../../schema/icons.ts";
import { type PartStatus, STATUS_NAMES } from "../../schema/notes.ts";
import type { Rect } from "../overlays/regions.ts";
import { element } from "./element.ts";

/** Draws a Lucide icon of `size`, its top left at (x, y). */
const drawIcon = (parent: Element, icon: IconNode, x: number, y: number, size: number): void => {
  const g = element(
    "g",
    {
      class: "tag-icon",
      "stroke-width": LUCIDE_STROKE,
      transform: `translate(${x},${y}) scale(${size / LUCIDE_GRID})`,
    },
    parent,
  );
  for (const [tag, attributes] of icon) element(tag, attributes, g);
};

/** The space inside a tag, before and after what it holds, in pixels. */
const TAG_PADDING = 12;
/** The space over and under what it holds. */
const TAG_ENDS = 7;

/** The icon before a name on its tag, and the space between them, in pixels. */
const TAG_ICON = { size: 22, gap: 8 };

/** The status after a name on its tag, or an edge's words on their pill, on a chip of its own: the space beside its word, before it, to the tag's end and above it when it is under the name, in pixels. */
export const TAG_STATUS = { height: 24, padding: 7, gap: 8, end: 7, below: 4 };

/** Draws a status's chip, `width` wide, its left edge at x and its middle at y. */
export const statusChip = (parent: Element, status: PartStatus) => {
  const g = element("g", { class: "tag-status" }, parent);
  const { height, padding } = TAG_STATUS;
  const box = element("rect", { rx: 6, height }, g);
  const word = element("text", { "text-anchor": "middle" }, g) as SVGTextElement;
  word.textContent = STATUS_NAMES[status];
  const width = Math.ceil(word.getComputedTextLength()) + 2 * padding;
  box.setAttribute("width", String(width));
  const font = parseFloat(getComputedStyle(word).fontSize);
  return {
    width,
    height,
    place: (x: number, y: number): void => {
      box.setAttribute("x", String(x));
      box.setAttribute("y", String(y - height / 2));
      word.setAttribute("x", String(x + width / 2));
      word.setAttribute("y", String(y + font * 0.35));
    },
  };
};

/**
 * The label in one line, or two split at the space that keeps the longer
 * line shortest; `measure` gives a text's width at the current size.
 */
export const labelLines = (
  label: string,
  fits: number,
  measure: (text: string) => number,
): readonly string[] => {
  if (measure(label) <= fits) return [label];
  const words = label.split(" ");
  let best: readonly string[] = [label];
  let longest = Number.POSITIVE_INFINITY;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const wider = Math.max(...lines.map(measure));
    if (wider < longest) [best, longest] = [lines, wider];
  }
  return best;
};

/** Measure in the mounted SVG with the project's font, before any camera or timeline transform. */
export const tagFor = (
  owner: Element,
  text: string,
  category: string,
  zone: boolean,
  maxWidth: number,
  { icon: iconName, status }: { readonly icon?: string; readonly status?: PartStatus } = {},
) => {
  const icon = iconName === undefined ? undefined : lucideIcon(iconName);
  /** What the icon takes of the tag, before the name. */
  const lead = icon ? TAG_ICON.size + TAG_ICON.gap : 0;
  const tag = element(
    "g",
    {
      class: zone ? "zone-name" : "node-name",
      style: zone
        ? undefined
        : `--name-bg:var(--name-bg-${category},var(--name-bg-accent));--name-text:var(--name-text-${category},var(--name-text-accent));--name-solid-text:var(--name-solid-text-${category},var(--name-solid-text-accent))`,
    },
    owner,
  );
  const bg = element("rect", { rx: zone ? 6 : 10 }, tag);
  const label = element(
    "text",
    { class: zone ? "zone-label" : "label", "text-anchor": "middle" },
    tag,
  ) as SVGTextElement;
  const chip = status ? statusChip(tag, status) : undefined;
  const measure = (line: string) => {
    label.textContent = line;
    return label.getComputedTextLength();
  };
  const full = parseFloat(getComputedStyle(label).fontSize);
  /** The tag with its status after the name, or `under` it, for where that is too wide. */
  const arranged = (under: boolean) => {
    /** What the status takes beside the name: its end stands nearer the tag's than a name's does. */
    const trail = chip && !under ? TAG_STATUS.gap + chip.width + TAG_STATUS.end - TAG_PADDING : 0;
    /** What it takes below the name. */
    const below = chip && under ? chip.height + TAG_STATUS.below : 0;
    const fits = Math.min(zone ? 200 : 176, maxWidth - 2 * TAG_PADDING - lead - trail);
    const lines = labelLines(text, fits, measure);
    const widest = Math.max(...lines.map(measure));
    const font = full * Math.min(1, fits / Math.max(1, widest));
    const lineHeight = font * 1.25;
    const size = {
      width:
        Math.ceil(Math.max(Math.min(fits, widest), below ? (chip?.width ?? 0) : 0)) +
        2 * TAG_PADDING +
        lead +
        trail,
      height: Math.ceil(lineHeight * lines.length) + 2 * TAG_ENDS + below,
    };
    const place = ({ x, y, width, height }: Rect) => {
      label.style.fontSize = `${font}px`;
      for (const [key, value] of Object.entries({ x, y, width, height }))
        bg.setAttribute(key, String(value));
      if (icon)
        drawIcon(
          tag,
          icon,
          x + TAG_PADDING,
          y + (height - below - TAG_ICON.size) / 2,
          TAG_ICON.size,
        );
      const middle = x + (width + lead - trail) / 2;
      if (below) chip?.place(middle - chip.width / 2, y + height - TAG_ENDS - chip.height / 2);
      else chip?.place(x + width - TAG_STATUS.end - chip.width, y + height / 2);
      label.replaceChildren();
      lines.forEach((line, i) => {
        const el = lines.length === 1 ? label : element("tspan", {}, label);
        el.setAttribute("x", String(middle));
        el.setAttribute(
          "y",
          String(
            y + (height - below) / 2 + font * 0.35 + (i - (lines.length - 1) / 2) * lineHeight,
          ),
        );
        el.textContent = line;
      });
    };
    return { size, place };
  };
  return { beside: arranged(false), ...(chip ? { under: arranged(true) } : {}) };
};
