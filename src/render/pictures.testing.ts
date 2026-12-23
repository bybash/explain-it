import type { Page } from "playwright-core";
import { GOLDEN_TOLERANCE } from "./golden.ts";

/** How a picture differs from the engine's own frame: over all of it, and in the square where most does. */
export type Difference = { readonly share: number; readonly worst: number };

/** The side of the squares looked at, in pixels: a pulse or an arrow missing changes most of one. */
const SQUARE = 40;

/** Compares two stills pixel by pixel on a page of its own; only the smaller one's part of each counts. */
export const difference = async (tools: Page, a: Buffer, b: Buffer): Promise<Difference> =>
  tools.evaluate(
    async ({ sources, channel, side }) => {
      const images = await Promise.all(
        sources.map(async (src) => {
          const image = new Image();
          image.src = src;
          await image.decode();
          return image;
        }),
      );
      const width = Math.min(...images.map((i) => i.width));
      const height = Math.min(...images.map((i) => i.height));
      const [first, second] = images.map((image) => {
        const context = Object.assign(document.createElement("canvas"), {
          width,
          height,
        }).getContext("2d");
        if (!context) throw new Error("no 2d canvas");
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, width, height).data;
      });
      if (!first || !second) throw new Error("two stills to compare");
      const columns = Math.ceil(width / side);
      const squares = new Array<number>(columns * Math.ceil(height / side)).fill(0);
      let changed = 0;
      for (let i = 0; i < first.length; i += 4) {
        const moved = [0, 1, 2].some(
          (c) => Math.abs((first[i + c] ?? 0) - (second[i + c] ?? 0)) > channel,
        );
        if (!moved) continue;
        changed++;
        const [x, y] = [(i / 4) % width, Math.floor(i / 4 / width)];
        const square = Math.floor(y / side) * columns + Math.floor(x / side);
        squares[square] = (squares[square] ?? 0) + 1;
      }
      return { share: changed / (width * height), worst: Math.max(...squares) / side ** 2 };
    },
    {
      sources: [a, b].map((png) => `data:image/png;base64,${png.toString("base64")}`),
      channel: GOLDEN_TOLERANCE.channel,
      side: SQUARE,
    },
  );
