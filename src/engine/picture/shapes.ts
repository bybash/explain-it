import { edgeTarget } from "../edges/flow.ts";
import { colourOf, painted } from "./colour.ts";
import { type EdgeMoment, edgePicture } from "./edge.ts";
import { floorPicture } from "./floor.ts";
import { logoPicture } from "./logo.ts";
import { round } from "./markup.ts";
import { motionOf, paintTrack } from "./motion.ts";
import type { Pen } from "./pen.ts";
import { escaped } from "./writing.ts";

/** How a shape is painted, by attribute; what SVG starts from, which the file need not say. */
type Paint = Readonly<Record<string, string>>;
const PLAIN: Paint = {
  fill: "#000000",
  "fill-opacity": "1",
  "fill-rule": "nonzero",
  stroke: "none",
  "stroke-opacity": "1",
  "stroke-width": "1",
  "stroke-dasharray": "none",
  "stroke-linecap": "butt",
  "stroke-linejoin": "miter",
};

/** What a shape's place and form are made of. */
const GEOMETRY: ReadonlySet<string> = new Set(
  "points d x y width height rx ry cx cy r x1 y1 x2 y2 text-anchor dominant-baseline".split(" "),
);
/** What is read from the computed style or the samples instead, or only the page uses. */
const READ_ELSEWHERE: ReadonlySet<string> = new Set([
  ...Object.keys(PLAIN),
  ...["class", "style", "opacity", "visibility", "transform", "aria-hidden", "shape-rendering"],
]);
const SHAPES: ReadonlySet<string> = new Set(
  "path polygon polyline line rect circle ellipse".split(" "),
);
/** Drawn for the checks and the keyboard only, never seen. */
const UNSEEN = ".node-outline";

/** Its decimals cut to a tenth of a pixel, like every place in the file. */
const shortened = (value: string): string =>
  value.replace(/-?\d+\.\d{2,}/g, (n) => round(Number(n)));

/** What an element looks like, whether from the page's CSS, an attribute or its parent. */
const paintOf = (el: Element, pen: Pen): Paint => {
  const style = getComputedStyle(el);
  const paint: Record<string, string> = {};
  for (const name of Object.keys(PLAIN))
    paint[name] = style.getPropertyValue(name).replaceAll("px", "").replaceAll(", ", " ");
  for (const name of ["fill", "stroke"]) {
    const value = style.getPropertyValue(name);
    if (value === "none") continue;
    const gradient = /^url\("?#(.+?)"?\)/.exec(value)?.[1];
    if (gradient) {
      paint[name] = `url(#${gradientOf(gradient, pen)})`;
      continue;
    }
    const { hex, alpha } = colourOf(value);
    paint[name] = hex;
    const opacity = alpha * Number(paint[`${name}-opacity`]);
    paint[`${name}-opacity`] = String(Number(opacity.toFixed(3)));
  }
  return paint;
};

/** Only what differs from what the element inherits in the file. */
const written = (paint: Paint, inherited: Paint): string =>
  Object.entries(paint)
    .filter(([name, value]) => value !== inherited[name])
    .map(([name, value]) => ` ${name}="${value}"`)
    .join("");

const gradientOf = (id: string, pen: Pen): string => {
  const before = pen.gradients.get(id);
  if (before) return before;
  const gradient = document.getElementById(id);
  if (!gradient) throw new Error(`the picture misses the gradient "${id}"`);
  const box = ["cx", "cy", "r", "x1", "y1", "x2", "y2"].flatMap((name) => {
    const value = gradient.getAttribute(name);
    return value === null ? [] : [` ${name}="${escaped(value)}"`];
  });
  const stops = [...gradient.children].map(
    (stop) =>
      `<stop offset="${escaped(stop.getAttribute("offset") ?? "0")}"${painted("stop", getComputedStyle(stop).stopColor)}/>`,
  );
  const { tagName } = gradient;
  const made = pen.defs.add(
    (name) => `<${tagName} id="${name}"${box.join("")}>${stops.join("")}</${tagName}>`,
  );
  pen.gradients.set(id, made);
  return made;
};

const geometryOf = (el: Element): string =>
  [...el.attributes]
    .map(({ name, value }) => {
      if (GEOMETRY.has(name)) return ` ${name}="${escaped(shortened(value))}"`;
      if (READ_ELSEWHERE.has(name) || name.startsWith("data-")) return "";
      throw new Error(`the picture cannot draw "${name}" of <${el.tagName}>`);
    })
    .join("");

/** One element of the stage's SVG, and all it holds, inside one painted as `inherited`. */
const part = (el: Element, inherited: Paint, pen: Pen): string => {
  if (el.matches(".floor")) return floorPicture(el, pen);
  if (el.tagName === "linearGradient" || el.tagName === "radialGradient") return "";
  if (el.matches(UNSEEN) || !pen.samples.seen(el)) return "";
  if (el.matches(".edge")) return edge(el, pen);
  const paint = paintOf(el, pen);
  const look = written(paint, inherited);
  if (el.tagName === "g") {
    const inner = [...el.children].map((child) => part(child, paint, pen)).join("");
    const own = look + motionOf(el, pen);
    return inner && (own ? `<g${own}>${inner}</g>` : inner);
  }
  const tracks = (["fill", "stroke"] as const).map((property) => paintTrack(el, property, pen));
  const own = `${geometryOf(el)}${look}${motionOf(el, pen, { also: tracks })}`;
  if (SHAPES.has(el.tagName)) return `<${el.tagName}${own}/>`;
  if (el.tagName !== "text") throw new Error(`the picture cannot draw a <${el.tagName}>`);
  const { fontSize, fontWeight } = getComputedStyle(el);
  const lines = el.children.length
    ? [...el.children]
        .map(
          (line) => `<tspan${geometryOf(line)}>${pen.writer.write(line.textContent ?? "")}</tspan>`,
        )
        .join("")
    : pen.writer.write(el.textContent ?? "");
  return `<text${own} font-size="${round(Number.parseFloat(fontSize))}" font-weight="${fontWeight}">${lines}</text>`;
};

const EDGE_PARTS = ".edge-line, .edge-arrows, .edge-wave, .edge-pulse";

/** A line with its arrows and pulse, drawn from the timeline's state (see edge.ts). */
const edge = (el: Element, pen: Pen): string => {
  const id = el.getAttribute("data-id") ?? "";
  const geometry = pen.edges.get(id);
  const strange = [...el.children].find((child) => !child.matches(EDGE_PARTS));
  if (!geometry || strange)
    throw new Error(
      `the picture cannot draw the line "${id}": the engine draws it another way now`,
    );
  const looked = (name: string, without?: string) => {
    const found = el.querySelector(`.${name}`);
    if (!found) throw new Error(`the picture misses the line's .${name}`);
    const paint = paintOf(found, pen);
    const { [without ?? ""]: _left, ...rest } = paint;
    return { look: written(rest, PLAIN), paint };
  };
  const moments = pen.states.map((state): EdgeMoment => {
    const { draw = 0, flow = 0, sent = 0, land = 0 } = state[edgeTarget(id)] ?? {};
    return { draw, flow, sent, land };
  });
  const wave = looked("edge-wave", "stroke-width");
  const inner = edgePicture(
    {
      geometry,
      moments,
      rest: pen.rest,
      dashed: el.querySelector(".edge-dashed") !== null,
      looks: {
        // How a dashed one is dashed is worked out for every moment.
        line: looked("edge-line", "stroke-dasharray").look,
        arrows: looked("edge-arrows").look,
        // Its strokes each have a width of their own.
        glow: looked("edge-pulse-glow", "stroke-width").look,
        core: looked("edge-pulse-core").look,
        wave: wave.look,
        waveWidth: Number(wave.paint["stroke-width"]),
      },
    },
    pen,
  );
  const own = motionOf(el, pen);
  return inner && (own ? `<g${own}>${inner}</g>` : inner);
};

/** An `<svg>` on the page: the scene's stage, a callout's lines, or a small drawing with a box of its own. */
export const svgPicture = (svg: SVGSVGElement, pen: Pen): string => {
  const at = svg.getBoundingClientRect();
  if (svg.matches(".brand-logo")) {
    const { width, height } = at;
    const place = { x: at.left - pen.stage.left, y: at.top - pen.stage.top, width, height };
    return logoPicture(svg, place, colourOf(getComputedStyle(svg).color).hex);
  }
  const inner = [...svg.children].map((child) => part(child, PLAIN, pen)).join("");
  if (!inner) return "";
  const [x, y] = [round(at.left - pen.stage.left), round(at.top - pen.stage.top)];
  const own = motionOf(svg, pen);
  const whole = at.width === pen.stage.width && at.height === pen.stage.height;
  const view = svg.getAttribute("viewBox");
  if (!whole && view) {
    const box = `x="${x}" y="${y}" width="${round(at.width)}" height="${round(at.height)}"`;
    const drawing = `<svg ${box} viewBox="${escaped(view)}">${inner}</svg>`;
    return own ? `<g${own}>${drawing}</g>` : drawing;
  }
  return own ? `<g${own}>${inner}</g>` : inner;
};
