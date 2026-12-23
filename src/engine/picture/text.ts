import { painted } from "./colour.ts";
import { round } from "./markup.ts";
import type { Pen } from "./pen.ts";

type Row = { readonly top: number; left: number; text: string };

let canvas: CanvasRenderingContext2D | null | undefined;
/** Measures text as the page draws it. */
export const ruler = (font: string): CanvasRenderingContext2D => {
  canvas ??= document.createElement("canvas").getContext("2d");
  if (!canvas) throw new Error("the picture has no canvas to measure text with");
  canvas.font = font;
  return canvas;
};

/** Where the page broke a text into lines: SVG breaks none itself. */
const rowsOf = (node: Text): Row[] => {
  const rows: Row[] = [];
  const range = document.createRange();
  let row: Row | undefined;
  let i = 0;
  for (const character of node.data) {
    range.setStart(node, i);
    i += character.length;
    range.setEnd(node, i);
    const box = range.getClientRects()[0];
    const written = /\s/.test(character) && character !== "\u00a0" ? " " : character;
    if (!box) {
      // An accent on the letter before has no box of its own; a space the page swallowed has none either.
      if (row && written !== " ") row.text += written;
    } else if (row && Math.abs(box.top - row.top) <= box.height / 2) {
      row.text += written;
      // Arabic and Hebrew run to the left, so a line's first letter is not where it starts.
      if (written !== " ") row.left = Math.min(row.left, box.left);
    }
    // SVG drops the space a line starts with, so a line starts at its first letter.
    else if (written !== " ") {
      row = { top: box.top, left: box.left, text: written };
      rows.push(row);
    }
  }
  return rows;
};

/** The element whose CSS cuts this one's text to a number of lines, if any does. */
const clampedBy = (el: HTMLElement): HTMLElement | null => {
  for (let at: HTMLElement | null = el; at; at = at.parentElement)
    if (getComputedStyle(at).webkitLineClamp !== "none") return at;
  return null;
};

/** An HTML element's own text, as a `<text>` for each line it wraps to. */
export const textPicture = (el: HTMLElement, pen: Pen): string => {
  const style = getComputedStyle(el);
  const ascent = ruler(`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`).measureText(
    "x",
  ).fontBoundingBoxAscent;
  const spacing = Number.parseFloat(style.letterSpacing) || 0;
  const look = [
    ` font-size="${round(Number.parseFloat(style.fontSize))}" font-weight="${style.fontWeight}"`,
    spacing ? ` letter-spacing="${spacing.toFixed(2)}"` : "",
    painted("fill", style.color),
  ].join("");
  // A caption cut to its lines ends in an ellipsis, and its other lines are not seen.
  const clamped = clampedBy(el);
  const bottom = clamped ? clamped.getBoundingClientRect().bottom - 1 : Number.POSITIVE_INFINITY;
  return [...el.childNodes]
    .filter((node) => node instanceof Text)
    .flatMap((node) => {
      const rows = rowsOf(node);
      const seen = rows.filter(({ top }) => top < bottom);
      const last = seen.at(-1);
      if (last && seen.length < rows.length) last.text = `${last.text.trimEnd()}…`;
      return seen;
    })
    .map(
      ({ top, left, text }) =>
        `<text x="${round(left - pen.stage.left)}" y="${Math.round(top - pen.stage.top) + ascent}"${look}>${pen.writer.write(text.trimEnd())}</text>`,
    )
    .join("");
};
