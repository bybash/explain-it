import type { Browser } from "playwright-core";
import type { PaletteColours } from "../engine/theme/dark.ts";
import { STRIP_LIMITS, STRIP_SIDES } from "../schema/render.ts";
import type { Size } from "../schema/stage.ts";
import { type StripTile, stripHtml, stripLayout } from "../share/strip.ts";

/**
 * The storyboard strip as a JPEG (decision 075): Chrome lays out the strip's
 * page with `stills` (PNG frames, one per tile) and captures it, at the first
 * of `STRIP_SIDES` that comes in under `STRIP_LIMITS.bytes`; when none does,
 * the smallest, as the best to be had.
 */
export const drawStrip = async (
  browser: Browser,
  {
    title,
    tiles,
    stills,
    colours,
    stage,
  }: {
    readonly title: string;
    readonly tiles: readonly StripTile[];
    readonly stills: readonly Buffer[];
    readonly colours: PaletteColours;
    /** The video's frame, whose shape each tile keeps. */
    readonly stage: Size;
  },
): Promise<Buffer> => {
  const urls = stills.map((png) => `data:image/png;base64,${png.toString("base64")}`);
  let image: Buffer = Buffer.alloc(0);
  for (const side of STRIP_SIDES) {
    const layout = stripLayout({ count: tiles.length, side, stage });
    const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
    try {
      await page.setContent(stripHtml({ title, tiles, stills: urls, layout, colours }));
      await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
      image = await page.screenshot({
        type: "jpeg",
        quality: STRIP_LIMITS.quality,
        fullPage: true,
      });
    } finally {
      await page.close();
    }
    if (image.length <= STRIP_LIMITS.bytes) break;
  }
  return image;
};
