// The page's half of the animated SVG prototype (14.3): Playwright sends this
// one function to the render page, so it holds everything it uses. It samples
// the engine through `__seek` and returns the clip as an SVG without scripts.

/** What the page needs to know: the clip, and what the footer says. */
export type FlattenInput = {
  readonly start: number;
  readonly end: number;
  /** The moment a renderer without animation shows, and the still. */
  readonly rest: number;
  readonly fps: number;
  /** Seconds the last frame holds before the clip starts again. */
  readonly hold: number;
  readonly title: string;
  /** Left out when there is neither a mark nor a player to open. */
  readonly footer?: {
    /** The made-with mark: its words, and the logo as a data URL. */
    readonly mark?: { readonly text: string; readonly logo: string };
    readonly button?: { readonly text: string; readonly icon: "sound" | "play" };
  };
};

/** The SVG in the parts its file is put together from, so nothing is searched for in a project's own text. */
export type Flattened = {
  /** Up to and with `<style>`, where the font's rules go. */
  readonly head: string;
  /** The animation's rules, which a still leaves out. */
  readonly motion: string;
  /** The other rules, and the rest of the file. */
  readonly tail: string;
  /** Every character drawn, to cut the font down to. */
  readonly characters: string;
  readonly keyframes: number;
};

/** What every export passes: the last frame's hold, and the footer's height, a strip under the stage so it never covers a caption. */
export const FLATTEN_DEFAULTS = { hold: 1.5, footerHeight: 96 } as const;

type Seekable = { __seek: (t: number) => void };

export const flatten = (input: FlattenInput & { footerHeight: number }) => {
  type Matrix = [number, number, number, number, number, number];
  type Sample = {
    opacity: number;
    matrix: Matrix;
    /** An overlay's own `top`, which the engine moves as a list grows. */
    top: number;
    fill?: string;
    points?: string;
    dash?: number;
    at?: [number, number];
    glow?: number;
  };
  const { start, end, rest, fps, hold } = input;
  const seek = (window as unknown as Seekable).__seek;
  const frame = document.querySelector<HTMLElement>(".frame");
  if (!frame) throw new Error("missing .frame");
  const { width: W, height: H } = frame.getBoundingClientRect();

  const round = (n: number) => String(Math.round(n * 10) / 10);
  const escaped = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  /** A computed colour as `#rrggbb` and its alpha. */
  const colour = (css: string): { hex: string; rgb: readonly number[]; alpha: number } => {
    const srgb = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)/.exec(css);
    const parts = srgb
      ? srgb.slice(1, 4).map((v) => Math.round(Number(v) * 255))
      : (css.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const alpha = srgb ? srgb[4] : css.match(/[\d.]+/g)?.[3];
    return {
      rgb: parts,
      hex: `#${parts.map((v) => v.toString(16).padStart(2, "0")).join("")}`,
      alpha: alpha === undefined ? 1 : Number(alpha),
    };
  };
  const paint = (property: "fill" | "stroke", css: string): string => {
    if (!css || css === "none") return ` ${property}="none"`;
    const { hex, alpha } = colour(css);
    return ` ${property}="${hex}"${alpha < 1 ? ` ${property}-opacity="${alpha.toFixed(2)}"` : ""}`;
  };

  // 1. Sample every element that may move, frame by frame.
  const named = (el: Element, name: string) => el.classList.contains(name);
  const elements = [...frame.querySelectorAll("*")].filter(
    (el) => !el.closest(".floor") && el.tagName !== "tspan",
  );
  const samples = new Map<Element, Sample[]>(elements.map((el) => [el, []]));
  const glowColours = new Map<Element, string>();
  const count = Math.round((end - start) * fps) + 1;
  for (let i = 0; i < count; i++) {
    seek(Math.min(end, start + i / fps));
    for (const [el, list] of samples) {
      const style = getComputedStyle(el);
      const hidden = style.visibility === "hidden" || style.display === "none";
      const sample: Sample = {
        opacity: hidden ? 0 : Number(style.opacity),
        top: named(el, "overlay") ? Number.parseFloat(style.top) || 0 : 0,
        matrix: (style.transform === "none"
          ? [1, 0, 0, 1, 0, 0]
          : (style.transform.match(/-?[\d.]+(?:e[+-]?\d+)?/g) ?? []).map(Number)) as Matrix,
      };
      if (el.closest(".node-name")) sample.fill = style.fill;
      if (named(el, "edge-line") || named(el, "edge-dashes") || named(el, "edge-arrow")) {
        sample.points = el.getAttribute("points") ?? "";
        sample.dash = Number(el.getAttribute("stroke-dashoffset") ?? 0);
      }
      if (named(el, "edge-dot"))
        sample.at = [Number(el.getAttribute("cx") ?? 0), Number(el.getAttribute("cy") ?? 0)];
      if (named(el, "node")) {
        const glow = /drop-shadow\((.*\)) 0px 0px ([\d.]+)px/.exec(style.filter);
        sample.glow = glow ? Number(glow[2]) : 0;
        if (glow?.[1]) glowColours.set(el, glow[1]);
      }
      list.push(sample);
    }
  }
  const of = (el: Element): readonly Sample[] => samples.get(el) ?? [];
  const seen = (el: Element) => of(el).some((s) => s.opacity > 0);
  const restIndex = Math.min(count - 1, Math.max(0, Math.round((rest - start) * fps)));
  const atRest = <T>(list: readonly T[]): T => {
    const value = list[restIndex];
    if (value === undefined) throw new Error("no sample at rest");
    return value;
  };

  // 2. Turn each track into the few keyframes that keep it within a tolerance.
  const total = end - start + hold;
  const sheets = new Map<string, string>();
  const rules = new Map<string, string>();
  let keyframes = 0;
  /** Ramer-Douglas-Peucker over all of a track's channels; "" when nothing moves. */
  const track = (
    values: readonly (readonly number[])[],
    tolerance: readonly number[],
    css: (v: readonly number[]) => string,
  ): string => {
    const distance = (a: readonly number[], b: readonly number[]) =>
      Math.max(...tolerance.map((t, k) => Math.abs((a[k] ?? 0) - (b[k] ?? 0)) / t));
    const first = values[0] ?? [];
    if (values.every((v) => distance(v, first) < 0.5)) return "";
    const keep = new Set([0, values.length - 1]);
    const spans: [number, number][] = [[0, values.length - 1]];
    for (let span = spans.pop(); span; span = spans.pop()) {
      const [a, b] = span;
      const from = values[a] ?? [];
      const to = values[b] ?? [];
      let worst = 1;
      let at = -1;
      for (let i = a + 1; i < b; i++) {
        const line = from.map((v, k) => v + (((to[k] ?? 0) - v) * (i - a)) / (b - a));
        const away = distance(values[i] ?? [], line);
        if (away > worst) [worst, at] = [away, i];
      }
      if (at >= 0) {
        keep.add(at);
        spans.push([a, at], [at, b]);
      }
    }
    const order = [...keep].sort((a, b) => a - b);
    keyframes += order.length;
    const body = order
      .map((i, n) => {
        const percent = `${Number(((i / fps / total) * 100).toFixed(3))}%`;
        return `${n === order.length - 1 ? `${percent},to` : percent}{${css(values[i] ?? [])}}`;
      })
      .join("");
    const id = sheets.get(body) ?? `k${sheets.size.toString(36)}`;
    sheets.set(body, id);
    return id;
  };
  /** One class for a set of tracks, shared by the elements that move alike. */
  const classOf = (tracks: readonly string[], extra = ""): string => {
    const used = tracks.filter(Boolean);
    const value = used.map((id) => `${id} var(--d) linear infinite`).join(",");
    const rule = value ? (rules.get(value) ?? `a${rules.size.toString(36)}`) : "";
    if (value) rules.set(value, rule);
    const names = [rule, extra].filter(Boolean).join(" ");
    return names ? ` class="${names}"` : "";
  };
  const transform = (m: readonly number[]): string => {
    const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = m;
    if (Math.abs(b) > 1e-4 || Math.abs(c) > 1e-4)
      return `matrix(${[a, b, c, d].map((v) => Number(v.toFixed(4)))},${round(e)},${round(f)})`;
    const scaled = Math.abs(a - 1) + Math.abs(d - 1) > 1e-4;
    return `translate(${round(e)}px,${round(f)}px)${scaled ? ` scale(${Number(a.toFixed(4))},${Number(d.toFixed(4))})` : ""}`;
  };
  const attribute = (css: string) => ` transform="${css.replaceAll(/px|deg/g, "")}"`;
  const fade = (list: readonly Sample[]) =>
    track(
      list.map((s) => [s.opacity]),
      [0.012],
      ([o = 0]) => `opacity:${Number(o.toFixed(2))}`,
    );
  /** `inner` in a group that fades, moves and glows as `el` does; bare when it does none. */
  const group = (el: Element, inner: string, shadow = "", origin = { x: 0, y: 0 }): string => {
    const list = of(el);
    const { x, y } = origin;
    const { top: drawnAt } = atRest(list);
    const moves = list.map(({ top, matrix: [a, b, c, d, e, f] }) => [
      ...[a, b, c, d],
      ...[e + x - a * x - c * y, f + y - b * x - d * y + top - drawnAt],
    ]);
    const glow = colour(glowColours.get(el) ?? "").hex;
    const animated = classOf(
      [
        fade(list),
        track(moves, [5e-4, 5e-4, 5e-4, 5e-4, 0.4, 0.4], (v) => `transform:${transform(v)}`),
        track(
          list.map((s) => [s.glow ?? 0]),
          [0.8],
          ([r = 0]) => `filter:drop-shadow(0 0 ${round(r)}px ${glow})`,
        ),
      ],
      shadow,
    );
    const { opacity, glow: glowing = 0 } = atRest(list);
    const still = atRest(moves);
    const moved = still.some((v, k) => Math.abs(v - (k === 0 || k === 3 ? 1 : 0)) > 0.01);
    const own = `${animated}${opacity < 1 ? ` opacity="${Number(opacity.toFixed(2))}"` : ""}${moved ? attribute(transform(still)) : ""}${glowing > 0 ? ` style="filter:drop-shadow(0 0 ${round(glowing)}px ${glow})"` : ""}`;
    return own ? `<g${own}>${inner}</g>` : inner;
  };
  /** A fill, moving when the element's does: a name tag takes its node's colour as the subject. */
  const fill = (el: Element): { attributes: string; id: string } => {
    const fills = of(el).map((s) => s.fill);
    const now = fills[restIndex] ?? getComputedStyle(el).fill;
    if (now === "none" || fills.some((f) => f === undefined || f === "none"))
      return { attributes: paint("fill", now), id: "" };
    const channels = fills.map((f) => colour(f ?? "").rgb);
    const id = track(channels, [4, 4, 4], (v) => `fill:rgb(${v.join(",")})`);
    return { attributes: paint("fill", now), id };
  };

  // 3. Draw each element at rest, measured with the HTML's own transforms off.
  seek(rest);
  const untransformed = document.createElement("style");
  untransformed.textContent = ".frame :is(div,p,h1,span,img){transform:none!important}";
  document.head.append(untransformed);
  const ruler = document.createElement("canvas").getContext("2d");
  if (!ruler) throw new Error("no canvas to measure text with");
  const origin = frame.getBoundingClientRect();
  const characters = new Set<string>();
  const written = (s: string) => {
    for (const c of s) characters.add(c);
    return escaped(s);
  };
  let masks = "";
  let maskCount = 0;

  /** The element's own text, a `<text>` for each line it wraps to. */
  const textLines = (el: HTMLElement): string => {
    const style = getComputedStyle(el);
    ruler.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const ascent = ruler.measureText("x").fontBoundingBoxAscent;
    const spacing = Number.parseFloat(style.letterSpacing);
    const look = ` font-size="${Number.parseFloat(style.fontSize)}" font-weight="${style.fontWeight}"${spacing ? ` letter-spacing="${spacing.toFixed(2)}"` : ""}${paint("fill", style.color)}`;
    const rows: { top: number; left: number; text: string }[] = [];
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      let row: (typeof rows)[number] | undefined;
      const range = document.createRange();
      let i = 0;
      for (const character of node.textContent ?? "") {
        range.setStart(node, i);
        i += character.length;
        range.setEnd(node, i);
        const box = range.getClientRects()[0];
        if (!box) continue;
        if (row && Math.abs(box.top - row.top) <= box.height / 2) row.text += character;
        else if (character.trim()) {
          // SVG drops a line's leading space, so a line starts at its first letter.
          row = { top: box.top, left: box.left, text: character };
          rows.push(row);
        }
      }
    }
    return rows
      .map(
        ({ top, left, text }) =>
          `<text x="${round(left - origin.left)}" y="${round(top - origin.top + ascent)}"${look}>${written(text.trimEnd())}</text>`,
      )
      .join("");
  };

  /** A box's background, border and thicker left edge, or a badge's pointed tag. */
  const box = (el: HTMLElement, style: CSSStyleDeclaration, at: DOMRect): string => {
    const x = at.left - origin.left;
    const y = at.top - origin.top;
    if (style.clipPath.startsWith("polygon")) {
      const point = named(el, "badge-shape") ? 14 : 13;
      const across = round(at.width - 2 * point);
      const half = round(at.height / 2);
      return `<path d="M${round(x + point)} ${round(y)}h${across}l${point} ${half}l-${point} ${half}h-${across}l-${point}-${half}z"${paint("fill", style.backgroundColor)}/>`;
    }
    const radius = Math.min(Number.parseFloat(style.borderRadius) || 0, at.height / 2);
    const border = Number.parseFloat(style.borderTopWidth);
    const left = Number.parseFloat(style.borderLeftWidth);
    let drawn = "";
    if (colour(style.backgroundColor).alpha > 0) {
      const inset = border / 2;
      const line = border
        ? `${paint("stroke", style.borderTopColor)} stroke-width="${border}"`
        : "";
      drawn = `<rect x="${round(x + inset)}" y="${round(y + inset)}" width="${round(at.width - border)}" height="${round(at.height - border)}"${radius ? ` rx="${round(radius)}"` : ""}${paint("fill", style.backgroundColor)}${line}/>`;
    }
    if (left > border) {
      const down = round(at.height - 2 * radius);
      const inner = Math.max(0, radius - left);
      drawn += `<path d="M${round(x + radius)} ${round(y)}a${radius} ${radius} 0 0 0-${radius} ${radius}v${down}a${radius} ${radius} 0 0 0 ${radius} ${radius}${radius ? `a${inner} ${radius} 0 0 1-${inner}-${radius}v-${down}a${inner} ${radius} 0 0 1 ${inner}-${radius}` : `h${left}v-${down}`}z"${paint("fill", style.borderLeftColor)}/>`;
    }
    return drawn;
  };

  /** The camera's window: its CSS gradients as SVG masks, one group in another, as they intersect. */
  const windowed = (el: HTMLElement, inner: string): string => {
    const image = getComputedStyle(el).maskImage;
    if (!image || image === "none") return inner;
    return image.split(/,\s*(?=linear-gradient)/).reduce((drawn, gradient) => {
      const across = gradient.includes("to right");
      const stops = [...gradient.matchAll(/(rgba?\([^)]*\)) ([\d.]+)px/g)].map(
        ([, css = "", at = "0"]) =>
          `<stop offset="${(Number(at) / (across ? W : H)).toFixed(4)}" stop-color="#fff" stop-opacity="${colour(css).alpha}"/>`,
      );
      const id = `m${(maskCount++).toString(36)}`;
      masks += `<linearGradient id="g${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${across ? W : 0}" y2="${across ? 0 : H}">${stops.join("")}</linearGradient><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#g${id})"/></mask>`;
      return `<g mask="url(#${id})">${drawn}</g>`;
    }, inner);
  };

  const html = (el: Element): string => {
    if (!seen(el)) return "";
    if (el instanceof SVGSVGElement) return svgRoot(el);
    const at = el.getBoundingClientRect();
    const x = at.left - origin.left;
    const y = at.top - origin.top;
    if (el instanceof HTMLImageElement)
      return group(
        el,
        `<image x="${round(x)}" y="${round(y)}" width="${round(at.width)}" height="${round(at.height)}" href="${escaped(el.src)}"/>`,
      );
    if (!(el instanceof HTMLElement)) return "";
    const style = getComputedStyle(el);
    // A badge's dot is a pseudo-element, over the tag and beside its text.
    const before = getComputedStyle(el, "::before");
    const dot =
      before.content !== "none" && Number.parseFloat(before.width) > 0
        ? `<circle cx="${round(x + Number.parseFloat(style.paddingLeft) + 5)}" cy="${round(y + at.height / 2)}" r="5"${paint("fill", before.backgroundColor)}/>`
        : "";
    const inner = box(el, style, at) + [...el.children].map(html).join("") + dot + textLines(el);
    if (!inner) return "";
    const [ox = 0, oy = 0] = style.transformOrigin.split(" ").map(Number.parseFloat);
    const shadow = style.boxShadow !== "none" ? "s1" : named(el, "badge") ? "s2" : "";
    return group(el, windowed(el, inner), shadow, { x: x + ox, y: y + oy });
  };

  const STROKES: Readonly<Record<string, string>> = {
    "stroke-width": "1px",
    "stroke-opacity": "1",
    "stroke-dasharray": "none",
    "stroke-linecap": "butt",
    "stroke-linejoin": "miter",
  };
  const strokes = (el: Element): string => {
    const style = getComputedStyle(el);
    if (style.stroke === "none") return "";
    const set = Object.entries(STROKES).flatMap(([property, initial]) => {
      const value = style.getPropertyValue(property);
      return value === initial
        ? []
        : [` ${property}="${value.replaceAll("px", "").replaceAll(", ", " ")}"`];
    });
    return paint("stroke", style.stroke) + set.join("");
  };
  const look = (el: Element) => paint("fill", getComputedStyle(el).fill) + strokes(el);
  const GEOMETRY =
    "points d x y width height rx ry cx cy r x1 y1 x2 y2 transform text-anchor dominant-baseline";
  const rounded = (value: string) => value.replace(/-?\d+\.\d{2,}/g, (n) => round(Number(n)));
  const geometry = (el: Element): string =>
    GEOMETRY.split(" ")
      .map((name) => {
        const value = el.getAttribute(name);
        if (value === null) return "";
        return ` ${name}="${name === "transform" ? escaped(value) : escaped(rounded(value))}"`;
      })
      .join("");

  /**
   * An edge, whose line, dashes and arrowhead are redrawn as it grows. Here the
   * line is whole and one long dash uncovers it, the flowing dashes sit behind
   * a mask that grows the same way, and the arrowhead is one shape that moves.
   */
  const edge = (el: Element): string => {
    const part = (name: string): Element => {
      const found = el.querySelector(`.${name}`);
      if (!found)
        throw new Error(`an edge has no .${name}: the engine draws edges another way now`);
      return found;
    };
    const line = part("edge-line");
    const dashes = part("edge-dashes");
    const arrow = part("edge-arrow");
    const dot = part("edge-dot");
    const points = (s: string) =>
      s
        .split(" ")
        .filter(Boolean)
        .map((p) => p.split(",").map(Number));
    const lengths = of(line).map((s) =>
      points(s.points ?? "").reduce(
        (sum, [x = 0, y = 0], i, all) =>
          i === 0 ? 0 : sum + Math.hypot(x - (all[i - 1]?.[0] ?? 0), y - (all[i - 1]?.[1] ?? 0)),
        0,
      ),
    );
    const longest = Math.max(...lengths);
    if (longest === 0) return "";
    const whole = rounded(of(line)[lengths.indexOf(longest)]?.points ?? "");
    const offset = ([v = 0]: readonly number[]) => `stroke-dashoffset:${round(v)}`;
    const grows = track(
      lengths.map((l) => [longest - l]),
      [1.5],
      offset,
    );
    const reach = Math.ceil(longest) + 2;
    const growing = grows
      ? `${classOf([grows])} stroke-dasharray="${reach} ${reach}" stroke-dashoffset="${round(longest - atRest(lengths))}"`
      : "";
    let mask = "";
    if (grows) {
      const id = `m${(maskCount++).toString(36)}`;
      masks += `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><polyline points="${whole}" fill="none" stroke="#fff" stroke-width="10"${growing}/></mask>`;
      mask = ` mask="url(#${id})"`;
    }
    const flows = track(
      of(dashes).map((s) => [s.dash ?? 0]),
      [0.7],
      offset,
    );
    // Where the tip is and which way it points, without a jump past a half turn.
    let tip: [number, number, number] | undefined;
    const tips = of(arrow).map((s) => {
      const [p, q, r] = points(s.points ?? "");
      if (!p || !q || !r) return tip;
      const [x = 0, y = 0] = p;
      const base = [((q[0] ?? 0) + (r[0] ?? 0)) / 2, ((q[1] ?? 0) + (r[1] ?? 0)) / 2] as const;
      let angle = (Math.atan2(y - base[1], x - base[0]) * 180) / Math.PI;
      if (tip) angle += 360 * Math.round((tip[2] - angle) / 360);
      tip = [x, y, angle];
      return tip;
    });
    const first = tips.find((t) => t !== undefined) ?? [0, 0, 0];
    const heads = tips.map((t) => t ?? first);
    const turned = ([x = 0, y = 0, a = 0]: readonly number[]) =>
      `translate(${round(x)}px,${round(y)}px) rotate(${round(a)}deg)`;
    const head = `${classOf([track(heads, [0.6, 0.6, 1], (v) => `transform:${turned(v)}`)])} transform="${turned(atRest(heads)).replaceAll(/px|deg/g, "")}"`;
    const spots = of(dot).map((s) => s.at ?? [0, 0]);
    const spot = (v: readonly number[]) => `translate(${round(v[0] ?? 0)}px,${round(v[1] ?? 0)}px)`;
    const travels = classOf([
      fade(of(dot)),
      track(spots, [0.8, 0.8], (v) => `transform:${spot(v)}`),
    ]);
    return group(
      el,
      `<polyline points="${whole}"${look(line)}${growing}/>` +
        `<g${mask}><polyline points="${whole}"${look(dashes)}${classOf([flows])} stroke-dashoffset="${round(atRest(of(dashes)).dash ?? 0)}"/></g>` +
        `<path d="M0 0L-26 12V-12z"${look(arrow)}${head}/>` +
        (seen(dot)
          ? `<circle r="11"${look(dot)}${travels} opacity="${atRest(of(dot)).opacity}"${attribute(spot(atRest(spots)))}/>`
          : ""),
    );
  };

  /** The floor's many dots as one path for each size and opacity. */
  const floor = (el: Element): string => {
    const paths = new Map<string, string>();
    for (const dot of el.children) {
      const opacity = Math.round(Number(dot.getAttribute("opacity")) * 8) / 8;
      if (opacity <= 0) continue;
      const key = ` stroke-width="${2 * Number(dot.getAttribute("r"))}" opacity="${opacity}"`;
      const at = ["cx", "cy"].map((name) => Math.round(Number(dot.getAttribute(name))));
      paths.set(key, `${paths.get(key) ?? ""}M${at.join(" ")}h0`);
    }
    const first = el.firstElementChild;
    const ink = first ? paint("stroke", getComputedStyle(first).fill) : "";
    const drawn = [...paths].map(([key, d]) => `<path${key} d="${d}"/>`).join("");
    return `<g fill="none"${ink} stroke-linecap="round">${drawn}</g>`;
  };

  const svgPart = (el: Element): string => {
    if (named(el, "floor")) return floor(el);
    if (!seen(el)) return "";
    if (named(el, "edge")) return edge(el);
    if (el.tagName === "g") {
      const inner = [...el.children].map(svgPart).join("");
      return inner && group(el, inner);
    }
    const { attributes, id } = fill(el);
    const own = `${geometry(el)}${attributes}${classOf([id])}`;
    if (el.tagName !== "text") return `<${el.tagName}${own}${strokes(el)}/>`;
    const style = getComputedStyle(el);
    const lines = el.children.length
      ? [...el.children]
          .map((t) => `<tspan${geometry(t)}>${written(t.textContent ?? "")}</tspan>`)
          .join("")
      : written(el.textContent ?? "");
    return `<text${own} font-size="${round(Number.parseFloat(style.fontSize))}" font-weight="${style.fontWeight}">${lines}</text>`;
  };
  const svgRoot = (el: SVGSVGElement): string => {
    const inner = [...el.children].map(svgPart).join("");
    if (!inner) return "";
    const at = el.getBoundingClientRect();
    const [x, y] = [round(at.left - origin.left), round(at.top - origin.top)];
    const view = el.getAttribute("viewBox");
    if (view && !named(el, "stage"))
      return `<svg x="${x}" y="${y}" width="${round(at.width)}" height="${round(at.height)}" viewBox="${escaped(view)}">${inner}</svg>`;
    return x === "0" && y === "0" ? inner : `<g transform="translate(${x} ${y})">${inner}</g>`;
  };

  const token = (name: string) => {
    const probe = document.createElement("i");
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const found = colour(getComputedStyle(probe).color);
    probe.remove();
    return found;
  };
  const stage = document.querySelector(".stage");
  if (!stage) throw new Error("missing .stage");
  const family = getComputedStyle(stage).fontFamily.split(",")[0]?.replaceAll('"', "").trim() ?? "";

  const footer = ({ mark, button }: NonNullable<FlattenInput["footer"]>): string => {
    const middle = H + input.footerHeight / 2;
    const accent = token("--accent");
    const [surface, ink] = [token("--surface").hex, token("--text").hex];
    const line = `<rect y="${H}" width="${W}" height="${input.footerHeight}" fill="${surface}"/><path d="M0 ${H + 1}H${W}" stroke="${ink}" stroke-opacity=".14" stroke-width="2"/>`;
    const made = mark
      ? `<image x="44" y="${middle - 30}" width="60" height="60" href="${escaped(mark.logo)}"/><text x="118" y="${middle + 10}" font-size="30" font-weight="600" fill="${ink}">${written(mark.text)}</text>`
      : "";
    if (!button) return line + made;
    ruler.font = `700 30px "${family}"`;
    const width = ruler.measureText(button.text).width + 98;
    const x = W - 48 - width;
    // Dark or light words, whichever reads better on the accent.
    const [r = 0, g = 0, b = 0] = accent.rgb.map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const on = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "#141414" : "#ffffff";
    const icon =
      button.icon === "sound"
        ? `<path d="M${round(x + 28)} ${middle - 5}h6l9-8v26l-9-8h-6z" fill="${on}" stroke="${on}" stroke-width="2" stroke-linejoin="round"/><path d="M${round(x + 48)} ${middle - 6}a8 8 0 0 1 0 12M${round(x + 52)} ${middle - 12}a16 16 0 0 1 0 24" fill="none" stroke="${on}" stroke-width="3" stroke-linecap="round"/>`
        : `<path d="M${round(x + 34)} ${middle - 11}l19 11-19 11z" fill="${on}" stroke="${on}" stroke-width="3" stroke-linejoin="round"/>`;
    return `${line}${made}<rect x="${round(x)}" y="${middle - 30}" width="${round(width)}" height="60" rx="30" fill="${accent.hex}"/>${icon}<text x="${round(x + 68)}" y="${middle + 10}" font-size="30" font-weight="700" fill="${on}">${written(button.text)}</text>`;
  };

  const body = [...frame.children].map(html).join("") + (input.footer ? footer(input.footer) : "");
  const height = H + (input.footer ? input.footerHeight : 0);
  const shade = `${token("--text").hex}24`;
  const motion =
    `svg{--d:${Number(total.toFixed(4))}s}` +
    [...rules].map(([value, name]) => `.${name}{animation:${value}}`).join("") +
    [...sheets].map(([frames, id]) => `@keyframes ${id}{${frames}}`).join("");
  const shadows = `.s1{filter:drop-shadow(0 10px 14px ${shade})}.s2{filter:drop-shadow(0 4px 8px ${shade})}`;
  // The page is left as it was, for whoever looks at it next.
  untransformed.remove();
  const background = colour(getComputedStyle(document.body).backgroundColor).hex;
  return {
    head: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${height}" width="${W}" height="${height}" font-family="F,system-ui,sans-serif" role="img"><title>${escaped(input.title)}</title><style>`,
    motion,
    tail: `${shadows}</style><defs>${masks}</defs><rect width="${W}" height="${H}" fill="${background}"/>${body}</svg>`,
    characters: [...characters].join(""),
    keyframes,
  } satisfies Flattened;
};
