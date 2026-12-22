import { edgeTarget } from "../../src/engine/edges/flow.ts";
import type { EdgeGeometry } from "../../src/engine/edges/geometry.ts";
import { edgeGeometry } from "../../src/engine/edges/geometry.ts";
import { renderEdges } from "../../src/engine/edges/svg.ts";
import { drawObject } from "../../src/engine/iso/object-svg.ts";
import { nodeObject } from "../../src/engine/iso/objects/object.ts";
import { buildScene } from "../../src/engine/iso/scene.ts";
import { positionOf } from "../../src/engine/iso/sizes.ts";
import { renderScene } from "../../src/engine/iso/svg.ts";
import { NODE_TIMING } from "../../src/engine/iso/tweens.ts";
import type { NodeKind } from "../../src/schema/graph.ts";
import { create, required } from "./drawing.ts";

type Sample = readonly [NodeKind, string, string?];
type Position = [number, number];
function $<T extends Element = HTMLInputElement>(selector: string) {
  return required(document.querySelector<T>(selector), selector);
}
const services = {
  email: ["service", "Email", "mail"],
  payments: ["service", "Payments", "credit-card"],
  web: ["service", "Web app", "app-window"],
  api: ["service", "API", "code-xml"],
  disk: ["service", "Storage", "hard-drive"],
  search: ["service", "Search", "search"],
  auth: ["service", "Authentication", "lock"],
  notify: ["service", "Notifications", "bell"],
  ai: ["service", "AI", "cpu"],
} as const;
const samples: Sample[] = [
  ["actor", "Actor"],
  ["service", "Service"],
  ["database", "Database"],
  ["queue", "Queue"],
  ["document", "Document"],
  ["decision", "Decision"],
  ["external", "External"],
  ...Object.values(services),
];
let serial = 0;
function paint(svg: SVGSVGElement, items: [Sample, number, number][], scale: number) {
  const nodes = items.map(([[kind, label, icon], x, y], i) => ({
    kind,
    label,
    icon,
    id: `n${i}`,
    x,
    y,
  }));
  const elevation = Number($("#angle").value);
  const cos = scale * Math.cos(Math.PI / 6);
  const positions = Object.fromEntries(
    nodes.map(({ kind, id, x, y }) => {
      const sum = y / (cos * Math.sin((elevation * Math.PI) / 180)),
        diff = x / cos;
      return [id, positionOf(kind, { x: (sum + diff) / 2, y: (sum - diff) / 2 })];
    }),
  );
  const view = { scale, originX: 0, originY: 0, elevation };
  const result = buildScene(
    { version: 1, title: "Study", nodes, edges: [], zones: [] },
    positions,
    view,
  );
  if (!result.ok) throw Error(`Invalid study scene: ${JSON.stringify(result.errors)}`);
  const scene = result.value;
  renderScene(svg, scene, { node: (id) => id, zone: (id) => id })({});
  required(svg.querySelector<SVGGElement>(".floor"), ".floor").remove();
  for (const node of scene.nodes) {
    const box = required(
      svg.querySelector<SVGGElement>(`[data-id="${node.id}"]`),
      `[data-id="${node.id}"]`,
    );
    for (const token of ["name-bg", "name-text", "name-solid-text"])
      box.style.setProperty(`--${token}`, `var(--${token}-${node.category})`);
    const centre = {
      x: node.footprint.x + node.footprint.w / 2,
      y: node.footprint.y + node.footprint.d / 2,
    };
    const object = nodeObject({ ...node, centre }, view, { platform: $("#base").value === "tile" });
    box.replaceChildren();
    drawObject(box, object, `ink${serial++}`);
  }
  return view;
}
function draw() {
  drawFlow();
  $("section").replaceChildren();
  for (const item of samples) {
    const card = document.createElement("article");
    $("section").append(card);
    const svg = create(card, "svg", { viewBox: "0 0 260 202", role: "img", "aria-label": item[1] });
    paint(svg, [[item, 130, 130]], 35);
    const name = document.createElement("strong");
    name.textContent = item[1];
    card.append(name);
  }
}

const motion = matchMedia("(prefers-reduced-motion: reduce)");
let paused = false,
  reply = false,
  progress = 0.56,
  frame: (t: number) => void,
  previous: number;
const svg = $<SVGSVGElement>("#scene");
const clock = $("#time");
const toggle = $("#play");
const still = () => motion.matches || $("#still").checked;
function tag(index: number, x: number, active: boolean, name: string) {
  const group = required(
    svg.querySelector<SVGGElement>(`[data-id="n${index}"]`),
    `[data-id="n${index}"]`,
  );
  const top = group.getBBox().y;
  const badge = create(group, "g", {
    class: "node-name",
    transform: `translate(${x} ${top - 29})`,
    style: `--solid:${active ? "100%" : "0%"}`,
  });
  const label = create(badge, "text", { class: "label", "text-anchor": "middle", y: 7 });
  label.textContent = name;
  const width = label.getComputedTextLength() + 34;
  badge.prepend(create(badge, "rect", { x: -width / 2, y: -20, width, height: 40, rx: 11 }));
  group.setAttribute("opacity", String(active ? 1 : NODE_TIMING.quieted));
}
// Find the first painted face along a horizontal ray from outside the object.
// Test against the transformed silhouette, including the contact shadow.
function anchor(index: number, x: number, y: number, sign: number): Position {
  const group = required(
    svg.querySelector<SVGGElement>(`[data-id="n${index}"]`),
    `[data-id="n${index}"]`,
  );
  // Reserve a circle around the endpoint, including the arrival swell.
  // Sample its horizontal slices so a sloped face cannot cover the ring.
  const faces = [...group.querySelectorAll("*")]
    .filter((el) => el instanceof SVGGeometryElement)
    .map(
      (el) =>
        [
          el,
          required(el.getCTM(), "object transform")
            .inverse()
            .multiply(required(svg.getCTM(), "scene transform")),
        ] as const,
    );
  const bounds = group.getBBox();
  const outer = Math.ceil((sign > 0 ? bounds.x + bounds.width - x : x - bounds.x) + 6);
  const gap = 22;
  let anchorOffset = gap;
  for (let dy = -gap; dy <= gap; dy += 2) {
    const clearance = Math.sqrt(gap ** 2 - dy ** 2);
    for (let dx = outer; dx + clearance > anchorOffset && dx >= 0; dx -= 2) {
      const point = new DOMPoint(x + sign * dx, y + dy);
      if (
        faces.some(([face, m]) => {
          const local = point.matrixTransform(m);
          return face.isPointInFill(local) || face.isPointInStroke(local);
        })
      ) {
        anchorOffset = dx + clearance;
        break;
      }
    }
  }
  return [x + sign * anchorOffset, y];
}
// A narrow highlight follows the route around corners. Only the diffuse light
// extends past the line. At the receiver the tail drains into the ring.
function glowingStroke(parent: SVGGElement, geometry: EdgeGeometry) {
  const group = create(parent, "g", {
    fill: "none",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
  const gradients: SVGLinearGradientElement[] = [];
  const strokes: SVGPolylineElement[] = [];
  for (const [id, colour, width, blur] of [
    ["halo", "#ff7118", 15, 8],
    ["shine", "#ffad21", 8, 3],
    ["core", "#fffbd9", 4, 0],
  ] as const) {
    const grad = create(group, "linearGradient", { id, gradientUnits: "userSpaceOnUse" });
    for (const [offset, opacity] of [
      [0, 0],
      [0.34, 0.16],
      [0.68, 0.88],
      [0.8, 1],
      [0.91, 0.8],
      [1, 0],
    ] as const) {
      create(grad, "stop", { offset, "stop-color": colour, "stop-opacity": opacity });
    }
    gradients.push(grad);
    strokes.push(
      create(group, "polyline", {
        class: `pulse-${id}`,
        stroke: `url(#${id})`,
        "stroke-width": width,
        style: blur ? `filter:blur(${blur}px)` : "",
      }),
    );
  }
  const span = Math.min(100, geometry.length * 0.58);
  return (travel: number) => {
    const peak = travel * geometry.length;
    const from = peak - span * 0.8,
      to = peak + span * 0.2;
    const start = Math.max(0, from),
      end = Math.min(geometry.length, to);
    const visible = end > start && travel > 0 && travel < 1.2;
    group.setAttribute("visibility", String(visible ? "visible" : "hidden"));
    if (!visible) return;
    const a = geometry.pointAt(start).at,
      b = geometry.pointAt(end).at;
    const slope = (b.x - a.x) / (end - start);
    for (const grad of gradients) {
      grad.setAttribute("x1", String(a.x + (from - start) * slope));
      grad.setAttribute("x2", String(b.x + (to - end) * slope));
      grad.setAttribute("y1", String(0));
      grad.setAttribute("y2", String(0));
    }
    const points = [
      a,
      ...geometry.drawn(end / geometry.length).filter((p) => (p.x - a.x) * slope > 0),
    ];
    for (const stroke of strokes)
      stroke.setAttribute("points", String(points.map((p) => [p.x, p.y]).join(" ")));
    const fade = Math.min(1, travel * 9, (1.2 - travel) * 5);
    group.setAttribute("opacity", String(fade * (0.83 + 0.17 * Math.cos(4 * Math.PI * travel))));
  };
}
function drawFlow() {
  const path = $("#path").value;
  const short = path === "short";
  const x = short ? [264, 550, 926] : [160, 550, 940];
  const y = short ? [284, 284, 224] : [224, 284, 224];
  const examples: Record<string, Sample[]> = {
    checkout: [["actor", "Shopper"], services.web, ["database", "Orders"]],
    delivery: [
      ["document", "Receipt"],
      ["queue", "Outbox"],
      ["external", "Email", "mail"],
    ],
    lookup: [services.search, services.api, services.disk],
    alerts: [services.auth, services.ai, services.notify],
    approval: [services.payments, ["decision", "Approved?"], ["external", "Bank"]],
  };
  const samplesInScene = required(examples[$("#example").value], $("#example").value);
  svg.setAttribute("aria-label", String(samplesInScene.map((item) => item[1]).join(", ")));
  const view = paint(
    svg,
    samplesInScene.map((n, i) => [
      n,
      required(x[i], `x for node ${i}`),
      required(y[i], `y for node ${i}`),
    ]),
    40,
  );
  const left = path === "bent" ? 1 : 0;
  const lines = required(svg.querySelector<SVGGElement>(".edges"), ".edges");
  const routes = [0, 1].map((i) => {
    const start = anchor(
        i,
        required(x[i], `x for node ${i}`),
        required(y[i], `y for node ${i}`) - 16,
        1,
      ),
      end = anchor(
        i + 1,
        required(x[i + 1], `x for node ${i + 1}`),
        required(y[i + 1], `y for node ${i + 1}`) - 16,
        -1,
      );
    const mid = (start[0] + end[0]) / 2;
    const route: Position[] =
      short && i === 0 ? [start, end] : [start, [mid - 52, start[1]], [mid + 52, end[1]], end];
    create(lines, "polyline", {
      points: route.join(" "),
      fill: "none",
      stroke: "var(--muted)",
      "stroke-width": 5,
      opacity: 0.25,
      "stroke-linecap": "round",
    });
    return route;
  });
  const route = required(routes[left], `route ${left}`);
  if (reply) route.reverse();
  const receiver = left + (reply ? 0 : 1);
  for (const [i, v] of x.entries())
    tag(i, v, i === receiver, required(samplesInScene[i], `node ${i}`)[1]);
  // Invert the camera to reuse the engine's path sampling on these hand-placed routes.
  const geometry = edgeGeometry(
    route.map(([u, v]) => {
      const diff = u / (view.scale * Math.cos(Math.PI / 6)),
        sum = v / (view.scale * Math.cos(Math.PI / 6) * Math.sin((view.elevation * Math.PI) / 180));
      return { x: (sum + diff) / 2, y: (sum - diff) / 2 };
    }),
    view,
    [],
  );
  const style = $("#flow").value;
  const active = create(lines, "g", {});
  if (style === "arrow") {
    const apply = renderEdges(
      {
        lines: active,
        labels: required(svg.querySelector<SVGGElement>(".edge-labels"), ".edge-labels"),
      },
      [{ id: "flow", category: "accent", geometry }],
    );
    frame = (t) =>
      apply({
        [edgeTarget("flow")]: {
          draw: Math.min(1, t * 3),
          dot: Math.max(0, (t - 0.33) / 0.67),
          dotOpacity: t > 0.33 && t < 1 ? 1 : 0,
          dash: t * 92,
        },
      });
  } else {
    const accent = "var(--cat-accent)";
    const line = create(active, "polyline", {
      fill: "none",
      stroke: accent,
      "stroke-width": 6,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
    const dot = (cx: number, cy: number, r: number, fill: string, attrs = {}) =>
      create(active, "circle", { cx, cy, r, fill, ...attrs });
    dot(...required(route[0], "source point"), 5, accent);
    const target = required(route.at(-1), "receiver point");
    const ring = dot(...target, 10, "var(--surface)", {
      class: "receiver",
      stroke: accent,
      "stroke-width": 4,
    });
    dot(...target, 4, accent);
    const pulse = style === "pulse" ? glowingStroke(active, geometry) : undefined;
    frame = (t) => {
      const draw = Math.min(1, t * (pulse ? 3 : 1.25));
      line.setAttribute(
        "points",
        geometry
          .drawn(draw)
          .map((p) => [p.x, p.y])
          .join(" "),
      );
      const start = 0.33,
        arrival = 0.87;
      const travel = (t - start) / (arrival - start);
      pulse?.(travel);
      ring.setAttribute(
        "r",
        String(10 + (t > arrival ? 5 * Math.sin((Math.PI * (t - arrival)) / (1 - arrival)) : 0)),
      );
    };
  }
  update();
}
function update() {
  toggle.disabled = clock.disabled = still();
  toggle.textContent = still() ? "Still" : paused ? "Play" : "Pause";
  clock.valueAsNumber = still() ? Number(clock.max) : Math.round(progress * Number(clock.max));
  frame(still() ? 1 : progress);
}
function tick(now: number) {
  if (!paused && !still()) {
    progress = (progress + (now - previous) / 3400) % 1;
    update();
  }
  previous = now;
  requestAnimationFrame(tick);
}
toggle.onclick = () => {
  paused = !paused;
  update();
};
clock.oninput = () => {
  paused = true;
  progress = Number(clock.value) / Number(clock.max);
  update();
};
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-reply]")) {
  button.onclick = () => {
    reply = button.dataset.reply === "yes";
    for (const b of document.querySelectorAll<HTMLButtonElement>("[data-reply]"))
      b.setAttribute("aria-pressed", String(b === button));
    drawFlow();
  };
}
$("#dark").onclick = () =>
  $("#dark").setAttribute(
    "aria-pressed",
    String(document.documentElement.classList.toggle("dark")),
  );
$("#names").onchange = () => document.body.classList.toggle("hidden", !$("#names").checked);
$("#still").onchange = update;
motion.onchange = update;
for (const el of document.querySelectorAll("select"))
  el.onchange = ["base", "angle"].includes(el.id) ? draw : drawFlow;
document.fonts.load("750 20px Manrope").then(() => {
  draw();
  previous = performance.now();
  requestAnimationFrame(tick);
});
