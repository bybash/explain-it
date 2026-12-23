import { colourOf, painted } from "./colour.ts";
import { round } from "./markup.ts";
import { motionOf } from "./motion.ts";
import type { Pen } from "./pen.ts";
import { svgPicture } from "./shapes.ts";
import { textPicture } from "./text.ts";
import { escaped } from "./writing.ts";

/** The classes that give a card and a badge their shadows. */
const SHADOWS = { card: "s1", badge: "s2" } as const;
/** The style of those classes, in the theme's text colour. */
export const shadowStyle = (text: string): string => {
  const shadow = (name: string, y: number, blur: number) =>
    `.${name}{filter:drop-shadow(0 ${y}px ${blur}px ${text}24)}`;
  return shadow(SHADOWS.card, 10, 14) + shadow(SHADOWS.badge, 4, 8);
};

/** The page's elements the picture knows how to draw. */
const KNOWN = "div, p, h1, span";
/** What would show on the page and not in the picture. */
const UNDRAWN = { "background-image": "none", "mix-blend-mode": "normal", "outline-style": "none" };

/** An element of the page's HTML with all it holds, as SVG in the same place. */
export const htmlPicture = (el: Element, pen: Pen): string => {
  if (!pen.samples.seen(el)) return "";
  if (el instanceof SVGSVGElement) return svgPicture(el, pen);
  if (el instanceof HTMLImageElement) return imagePicture(el, pen);
  if (!(el instanceof HTMLElement) || !el.matches(KNOWN))
    throw new Error(`the picture cannot draw a <${el.tagName.toLowerCase()}>`);
  const style = getComputedStyle(el);
  for (const [name, plain] of Object.entries(UNDRAWN))
    if (style.getPropertyValue(name) !== plain)
      throw new Error(`the picture cannot draw the ${name} of .${el.className}`);
  const at = onPixels(el.getBoundingClientRect());
  const place = { x: at.left - pen.stage.left, y: at.top - pen.stage.top };
  const inner = [
    boxPicture(style, at, place),
    ...[...el.children].map((child) => htmlPicture(child, pen)),
    dotPicture(el, style, at, place),
    textPicture(el, pen),
  ].join("");
  if (!inner) return "";
  const [ox = 0, oy = 0] = style.transformOrigin.split(" ").map(Number.parseFloat);
  const shadow = shadowOf(el, style);
  const own = motionOf(el, pen, { origin: { x: place.x + ox, y: place.y + oy }, extra: shadow });
  const seen = windowed(style, roundedOff(el, style, at, place, inner, pen), pen);
  return own ? `<g${own}>${seen}</g>` : seen;
};

/** A box as the page paints it: its edges on whole pixels. */
const onPixels = ({ left, top, right, bottom }: DOMRect): DOMRect => {
  const [x, y] = [Math.round(left), Math.round(top)];
  return new DOMRect(x, y, Math.round(right) - x, Math.round(bottom) - y);
};

type Place = { readonly x: number; readonly y: number };

const shadowOf = (el: Element, style: CSSStyleDeclaration): string => {
  if (style.boxShadow !== "none") return SHADOWS.card;
  return el.matches(".badge") ? SHADOWS.badge : "";
};

const radiusOf = (style: CSSStyleDeclaration, at: DOMRect): number =>
  Math.min(Number.parseFloat(style.borderTopLeftRadius) || 0, at.height / 2);

/** An element's background and border: a badge's pointed tag, or a box with a thicker left edge when it has one. */
const boxPicture = (style: CSSStyleDeclaration, at: DOMRect, { x, y }: Place): string => {
  const background = colourOf(style.backgroundColor);
  if (style.clipPath.startsWith("polygon")) {
    // The tag's points, which the page's CSS gives as `--point`: where its top edge starts.
    const point = Number.parseFloat(/^polygon\(([\d.]+)px/.exec(style.clipPath)?.[1] ?? "");
    if (Number.isNaN(point)) throw new Error(`the picture cannot cut "${style.clipPath}"`);
    const [across, half] = [round(at.width - 2 * point), round(at.height / 2)];
    return `<path d="M${round(x + point)} ${round(y)}h${across}l${point} ${half}l-${point} ${half}h-${across}l-${point}-${half}z"${painted("fill", style.backgroundColor)}/>`;
  }
  if (style.clipPath !== "none") throw new Error(`the picture cannot cut "${style.clipPath}"`);
  const radius = radiusOf(style, at);
  const border = Number.parseFloat(style.borderTopWidth);
  const left = Number.parseFloat(style.borderLeftWidth);
  const drawn: string[] = [];
  if (background.alpha > 0 || border > 0) {
    const line = border
      ? `${painted("stroke", style.borderTopColor)} stroke-width="${border}"`
      : "";
    const size = `width="${round(at.width - border)}" height="${round(at.height - border)}"`;
    const paint = background.alpha > 0 ? painted("fill", style.backgroundColor) : ` fill="none"`;
    const corner = radius ? ` rx="${round(Math.max(0, radius - border / 2))}"` : "";
    drawn.push(
      `<rect x="${round(x + border / 2)}" y="${round(y + border / 2)}" ${size}${corner}${paint}${line}/>`,
    );
  }
  if (left > border) {
    const down = round(at.height - 2 * radius);
    const inner = Math.max(0, radius - left);
    const back = radius
      ? `a${inner} ${radius} 0 0 1-${inner}-${radius}v-${down}a${inner} ${radius} 0 0 1 ${inner}-${radius}`
      : `h${left}v-${down}`;
    drawn.push(
      `<path d="M${round(x + radius)} ${round(y)}a${radius} ${radius} 0 0 0-${radius} ${radius}v${down}a${radius} ${radius} 0 0 0 ${radius} ${radius}${back}z"${painted("fill", style.borderLeftColor)}/>`,
    );
  }
  return drawn.join("");
};

/** The dot before a badge's text, which the page makes with `::before`. */
const dotPicture = (
  el: Element,
  style: CSSStyleDeclaration,
  at: DOMRect,
  { x, y }: Place,
): string => {
  const before = getComputedStyle(el, "::before");
  if (before.content === "none" || before.content === "normal") return "";
  if (!el.matches(".badge"))
    throw new Error(`the picture cannot draw ::before of .${el.className}`);
  const radius = Number.parseFloat(before.width) / 2;
  const cx = x + Number.parseFloat(style.paddingLeft) + radius;
  return `<circle cx="${round(cx)}" cy="${round(y + at.height / 2)}" r="${radius}"${painted("fill", before.backgroundColor)}/>`;
};

/** What a rounded box hides of a moving part inside it, as the progress bar's segments do. */
const roundedOff = (
  el: Element,
  style: CSSStyleDeclaration,
  at: DOMRect,
  { x, y }: Place,
  inner: string,
  pen: Pen,
): string => {
  const radius = radiusOf(style, at);
  // A caption's lines are cut whole instead (see text.ts).
  if (style.overflow !== "hidden" || !radius || el.textContent) return inner;
  const id = pen.defs.add(
    (name) =>
      `<clipPath id="${name}"><rect x="${round(x)}" y="${round(y)}" width="${round(at.width)}" height="${round(at.height)}" rx="${round(radius)}"/></clipPath>`,
  );
  return `<g clip-path="url(#${id})">${inner}</g>`;
};

/** The camera's window: the page's fading edges as masks, one group inside another where they cross. */
const windowed = (style: CSSStyleDeclaration, inner: string, pen: Pen): string => {
  const image = style.maskImage;
  if (!image || image === "none") return inner;
  const { width, height } = pen.stage;
  return image.split(/,\s*(?=linear-gradient)/).reduce((drawn, gradient) => {
    const across = gradient.includes("to right");
    const stops = [...gradient.matchAll(/(rgba?\([^)]*\)) (-?[\d.]+)px/g)].map(
      ([, css = "", at = "0"]) =>
        `<stop offset="${Number((Number(at) / (across ? width : height)).toFixed(4))}" stop-color="#fff" stop-opacity="${colourOf(css).alpha}"/>`,
    );
    if (stops.length === 0) throw new Error(`the picture cannot draw the mask "${gradient}"`);
    const end = across ? `x2="${width}" y2="0"` : `x2="0" y2="${height}"`;
    const fade = pen.defs.add(
      (id) =>
        `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" ${end}>${stops.join("")}</linearGradient>`,
    );
    const mask = pen.defs.add(
      (id) =>
        `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="url(#${fade})"/></mask>`,
    );
    return `<g mask="url(#${mask})">${drawn}</g>`;
  }, inner);
};

/**
 * An uploaded logo: it is a data URL already, so the picture loads nothing.
 * The page fits it in its box and moves it to a side; the picture is given
 * the place it ends up in, as an SVG logo would centre itself in the box.
 */
const imagePicture = (el: HTMLImageElement, pen: Pen): string => {
  if (!el.src.startsWith("data:")) throw new Error("the picture cannot load an image from outside");
  const at = el.getBoundingClientRect();
  const [across = 0.5, down = 0.5] = getComputedStyle(el)
    .objectPosition.split(" ")
    .map((side) => Number.parseFloat(side) / 100);
  const fits = Math.min(at.width / el.naturalWidth, at.height / el.naturalHeight);
  const [width, height] = [el.naturalWidth * fits, el.naturalHeight * fits];
  const x = at.left - pen.stage.left + (at.width - width) * across;
  const y = at.top - pen.stage.top + (at.height - height) * down;
  const box = `x="${round(x)}" y="${round(y)}" width="${round(width)}" height="${round(height)}"`;
  return `<image${motionOf(el, pen)} ${box} href="${escaped(el.src)}"/>`;
};
