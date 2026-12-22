// @vitest-environment jsdom
import { expect, it } from "vitest";
import { NODE_KINDS } from "../../../schema/graph.ts";
import { themeFor } from "../../theme/theme.ts";
import { drawObject } from "../object-svg.ts";
import { buildScene } from "../scene.ts";
import { nodeObject } from "./object.ts";
import { ICON_OBJECTS } from "./select.ts";

const COLUMN = 5;
const COLUMNS = 4;

/**
 * The sixteen designs the owner approved in 16.4A, on one page that opens in a
 * browser. A changed coordinate or tint fails here: look at the picture, then
 * run Vitest with `-u` to keep it.
 */
it("draws the approved objects", async () => {
  const nodes = [
    ...NODE_KINDS.map((kind) => ({ id: kind, label: kind, kind })),
    ...[...new Map([...ICON_OBJECTS].map(([icon, name]) => [name, icon]))].map(([name, icon]) => ({
      id: name,
      label: name,
      kind: "service" as const,
      icon,
    })),
  ];
  // Columns run along the screen and rows down it, so no object covers another.
  const positions = Object.fromEntries(
    nodes.map(({ id }, i) => {
      const [column, row] = [i % COLUMNS, Math.floor(i / COLUMNS)];
      return [id, { x: (row + column) * COLUMN, y: (row - column) * COLUMN }];
    }),
  );
  const view = { scale: 20, originX: 100, originY: 100 };
  const scene = buildScene(
    { version: 1, title: "Approved", nodes, edges: [], zones: [] },
    positions,
    view,
  );
  const theme = themeFor("sunset", "light");
  if (!scene.ok || !theme.ok) throw new Error("no scene");

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 720 480");
  svg.setAttribute(
    "style",
    `--cat:${theme.value.tokens["--cat-accent"]};--surface:${theme.value.tokens["--surface"]}`,
  );
  const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
  title.textContent = "The approved node objects";
  svg.append(title);
  for (const node of scene.value.nodes)
    drawObject(svg, nodeObject(node, { platform: true }), `ink-${node.id}`);

  const drawn = new XMLSerializer()
    .serializeToString(svg)
    .replace(/-?\d+\.\d+/g, (n) => String(Number(Number(n).toFixed(2))))
    .replaceAll("><", ">\n<");
  await expect(`${drawn}\n`).toMatchFileSnapshot("./approved.svg");
});
