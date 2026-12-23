import { element } from "../iso/element.ts";

/** The project's name as the logo writes it. */
export const LOGO_NAME = "explain it";

/** Dash's face, on a 120-unit square. The icon files (`src/web/favicon.svg`, `plugin/assets/logo.svg`) draw the same one. */
export const FACE_PATH =
  "M110 62C95 72 71 73 55 62C51 59 48 63 51 67C63 82 90 84 108 73C114 69 117 73 114 81C107 99 90 111 68 111C48 111 31 101 23 87C20 81 16 84 10 83C2 82 2 73 10 69L21 64C25 62 24 58 19 58H12C1 58 0 47 11 43L35 34C40 32 41 29 34 29C25 29 24 21 33 17C47 10 58 8 69 8C97 8 116 30 116 52Q116 58 110 62Z";

/** The outline and the eyes, the same on any background. */
const INK = "#141414";

const LIME = "#d9ea62";
const CORAL = "#f7a07e";
const MINT = "#a9dfc9";
const LILAC = "#c9b9f2";

/** Soft spots of colour over the face's base, each fading out: its colour, its strength half way, and where it lies. */
export const GLOWS = [
  { colour: CORAL, half: 0.98, at: "translate(108 27) scale(90 76)" },
  { colour: MINT, half: 0.97, at: "translate(9 78) scale(75 72)" },
  { colour: LIME, half: 0.9, at: "translate(32 7) scale(65 52)" },
  { colour: LILAC, half: 0.9, at: "translate(85 109) scale(72 50)" },
] as const;

/** The letters as shapes, so the logo needs no font, each with how far along it stands. */
const LETTERS: readonly (readonly [x: number, d: string])[] = [
  [
    0,
    "M73 70H20Q23 85 39 85Q50 85 55 77L71 84Q61 102 38 102C15 102 0 86 0 64C0 42 16 26 37 26C60 26 76 43 73 70ZM20 56H54Q51 42 37 42Q24 42 20 56Z",
  ],
  [73, "M0 28H23L37 49 51 28H73L48 63 74 100H51L36 78 21 100H-1L25 64Z"],
  [
    151,
    "M0 28H19V37Q27 26 43 26C63 26 77 42 77 64S63 102 43 102Q27 102 19 91V126H0ZM20 64C20 76 28 84 39 84S58 76 58 64S50 44 39 44S20 52 20 64Z",
  ],
  [236, "M0 0H19V100H0Z"],
  [380, "M0 28H19V37Q26 26 41 26C58 26 69 37 69 55V100H50V60Q50 44 36 44Q19 44 19 63V100H0Z"],
  [488, "M0 28H19V100H0Z M-1.5 9a11 11 0 1 0 22 0a11 11 0 1 0-22 0"],
  [515, "M12 9H31V28H49V45H31V74Q31 84 41 84H49V100H36Q12 100 12 77V45H0V28H12Z"],
];

/** The `ai` in the name, in its own colours on any background. */
const AI = {
  letters: [
    "M320 28H339V100H320V91Q312 102 296 102C276 102 262 86 262 64S276 26 296 26Q312 26 320 37ZM282 64C282 76 290 84 301 84S320 76 320 64S312 44 301 44S282 52 282 64Z",
    "M350 28H369V100H350ZM348.5 9a11 11 0 1 0 22 0a11 11 0 1 0-22 0",
  ],
  colours: ["#b7c843", "#e68360", "#ac96df", "#7ac5aa"],
} as const;

/** How many logos this page has drawn: SVG finds a gradient by an id, which must be unique on the page. */
let drawn = 0;

/** Draws the logo: Dash, then the name, its letters in the text's colour (`currentColor`). */
export const drawLogo = (): SVGElement => {
  drawn += 1;
  const id = (part: string | number) => `logo-${drawn}-${part}`;
  const paint = (part: string | number) => `url("#${id(part)}")`;
  const svg = element("svg", {
    class: "brand-logo",
    viewBox: "0 0 736 154",
    role: "img",
    "aria-label": LOGO_NAME,
  });

  const defs = element("defs", {}, svg);
  const gradient = (
    part: string | number,
    along: { x1: number; y1: number; x2: number; y2: number },
    colours: readonly string[],
  ) => {
    const el = element(
      "linearGradient",
      { id: id(part), gradientUnits: "userSpaceOnUse", ...along },
      defs,
    );
    for (const [i, colour] of colours.entries())
      element("stop", { offset: i / (colours.length - 1), "stop-color": colour }, el);
  };
  gradient("base", { x1: 54, y1: 6, x2: 70, y2: 112 }, [LIME, MINT, LILAC]);
  gradient("ai", { x1: 359, y1: 6, x2: 295, y2: 105 }, AI.colours);
  for (const [i, { colour, half, at }] of GLOWS.entries()) {
    const glow = element(
      "radialGradient",
      { id: id(i), gradientUnits: "userSpaceOnUse", cx: 0, cy: 0, r: 1, gradientTransform: at },
      defs,
    );
    for (const [offset, opacity] of [
      [0, 1],
      [0.5, half],
      [1, 0],
    ])
      element("stop", { offset, "stop-color": colour, "stop-opacity": opacity }, glow);
  }

  const face = element("g", { transform: "translate(0 1) scale(1.22) rotate(-7 60 60)" }, svg);
  for (const part of ["base", ...GLOWS.keys()])
    element("path", { d: FACE_PATH, fill: paint(part) }, face);
  element(
    "path",
    {
      d: FACE_PATH,
      fill: "none",
      stroke: INK,
      "stroke-width": 4.2,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
    },
    face,
  );
  for (const cx of [66, 88]) element("ellipse", { cx, cy: 41, rx: 6.5, ry: 10, fill: INK }, face);

  const name = element("g", { transform: "translate(170 16)", "fill-rule": "evenodd" }, svg);
  const letters = element("g", { fill: "currentColor" }, name);
  for (const [x, d] of LETTERS) element("path", { transform: `translate(${x} 0)`, d }, letters);
  for (const d of AI.letters) element("path", { fill: paint("ai"), d }, name);
  return svg;
};
