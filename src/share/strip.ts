import { stillAt } from "../checks/sheet.ts";
import type { PaletteColours } from "../engine/theme/dark.ts";
import type { BeatSpan } from "../schema/checks.ts";
import { STRIP_LIMITS } from "../schema/render.ts";
import type { Size } from "../schema/stage.ts";
import type { Storyboard } from "../schema/storyboard.ts";

/** One still of the strip: the beat it shows, the moment taken, and its step caption. */
export type StripTile = {
  readonly beat: string;
  readonly scene: string;
  /** The beat's midpoint, where the contact sheet looks too. */
  readonly at: number;
  readonly caption: string;
};

/**
 * The beats the storyboard strip shows (decision 075): every beat of a video
 * with up to `STRIP_LIMITS.stills.max`, else that many spread evenly from the
 * first beat to the last, so the strip tells the whole video.
 */
export const stripTiles = (
  beats: readonly BeatSpan[],
  storyboard: Storyboard,
): readonly StripTile[] => {
  const { max } = STRIP_LIMITS.stills;
  const picked =
    beats.length <= max
      ? beats
      : Array.from(
          { length: max },
          (_, i) => beats[Math.round((i * (beats.length - 1)) / (max - 1))] as BeatSpan,
        );
  const captionOf = (beat: BeatSpan) =>
    storyboard.scenes.find((s) => s.id === beat.scene)?.beats.find((b) => b.id === beat.id)
      ?.caption ?? "";
  return picked.map((beat) => ({
    beat: beat.id,
    scene: beat.scene,
    at: stillAt(beat),
    caption: captionOf(beat),
  }));
};

/** Tiles to a row at most; more go on a second row, split evenly. */
const MAX_COLUMNS = 4;

export type StripLayout = {
  readonly columns: number;
  readonly rows: number;
  readonly tile: Size;
};

/**
 * The strip's grid: up to four tiles in one row, five to eight in two; each
 * tile the frame's shape, with `side` as its longer side, so a vertical
 * video's tiles cover the area a landscape one's do.
 */
export const stripLayout = ({
  count,
  side,
  stage,
}: {
  readonly count: number;
  readonly side: number;
  readonly stage: Size;
}): StripLayout => {
  const rows = count <= MAX_COLUMNS ? 1 : 2;
  const columns = Math.max(1, Math.ceil(count / rows));
  const scale = side / Math.max(stage.width, stage.height);
  return {
    columns,
    rows,
    tile: { width: Math.round(stage.width * scale), height: Math.round(stage.height * scale) },
  };
};

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The space around the strip and between its tiles, in pixels. */
const GAP = 24;

/**
 * The strip as a page for Chrome to capture at its own size: the video's
 * title, then each still (a data URL) numbered above its caption, in the
 * video's palette in its theme. A caption takes up to three lines.
 */
export const stripHtml = ({
  title,
  tiles,
  stills,
  layout,
  colours,
}: {
  readonly title: string;
  readonly tiles: readonly StripTile[];
  readonly stills: readonly string[];
  readonly layout: StripLayout;
  readonly colours: PaletteColours;
}): string => {
  const width = GAP + layout.columns * (layout.tile.width + GAP);
  const items = tiles
    .map(
      (tile, i) => `<figure><img src="${escapeHtml(stills[i] ?? "")}" alt="">
<figcaption><b>${i + 1}</b><span>${escapeHtml(tile.caption)}</span></figcaption></figure>`,
    )
    .join("\n");
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
  html, body { margin: 0; background: ${colours.background}; }
  body { width: ${width}px; box-sizing: border-box; padding: ${GAP}px;
    font: 500 18px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif; color: ${colours.text}; }
  h1 { margin: 0 0 ${GAP}px; font-size: 28px; line-height: 1.2; font-weight: 800; }
  main { display: grid; grid-template-columns: repeat(${layout.columns}, ${layout.tile.width}px);
    gap: ${GAP}px; align-items: start; }
  figure { margin: 0; }
  img { display: block; width: ${layout.tile.width}px; height: ${layout.tile.height}px;
    border-radius: 10px; outline: 1px solid ${colours.surface}; object-fit: cover; }
  figcaption { margin-top: 10px; display: flex; gap: 10px; align-items: baseline; }
  figcaption b { flex: none; min-width: 1.6em; height: 1.6em; border-radius: 50%; display: inline-grid;
    place-items: center; background: ${colours.accent}; color: ${colours.background}; font-size: 15px; }
  figcaption span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
</style></head><body>
<h1>${escapeHtml(title)}</h1>
<main>
${items}
</main>
</body></html>`;
};
