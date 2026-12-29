import { z } from "zod";
import type { NodeKind } from "./graph.ts";

/**
 * The parts of an Excalidraw element the graph reads (SPEC, Excalidraw);
 * everything else is let through and left alone, as Excalidraw adds fields
 * often.
 */
export const ExcalidrawElementSchema = z.looseObject({
  id: z.string(),
  type: z.string(),
  isDeleted: z.boolean().optional(),
  frameId: z.string().nullish(),
  containerId: z.string().nullish(),
  text: z.string().optional(),
  originalText: z.string().optional(),
  name: z.string().nullish(),
  startBinding: z.looseObject({ elementId: z.string() }).nullish(),
  endBinding: z.looseObject({ elementId: z.string() }).nullish(),
  startArrowhead: z.string().nullish(),
  endArrowhead: z.string().nullish(),
  x: z.number().optional(),
  y: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  /** An arrow's or a line's points, from its own x and y. */
  points: z.array(z.array(z.number())).optional(),
});
export type ExcalidrawElement = z.output<typeof ExcalidrawElementSchema>;

/** An Excalidraw drawing: its file, or what it copies to the clipboard. */
export const ExcalidrawFileSchema = z.looseObject({
  type: z.enum(["excalidraw", "excalidraw/clipboard"]),
  elements: z.array(ExcalidrawElementSchema),
});

/** The shapes that become nodes, and the kind each is when its text names none. */
export const SHAPE_KINDS = {
  rectangle: "service",
  ellipse: "actor",
  diamond: "decision",
} as const satisfies Readonly<Record<string, NodeKind>>;

export const isShape = (type: string): type is keyof typeof SHAPE_KINDS =>
  Object.hasOwn(SHAPE_KINDS, type);

/** An element's text as it was written, without the breaks a shape's width gives it. */
export const textOf = (element: ExcalidrawElement): string | undefined =>
  (element.originalText ?? element.text)?.trim() || undefined;

/** The element types that become edges. */
export const LINE_TYPES: readonly string[] = ["arrow", "line"];

/** The element types that become zones. */
export const FRAME_TYPES: readonly string[] = ["frame", "magicframe"];

/** The shapes and their kinds, in words: "rectangles are services, …". */
export const shapeKindsInWords = (): string =>
  Object.entries(SHAPE_KINDS)
    .map(([shape, kind]) => `${shape}s are ${kind === "actor" ? "actors" : `${kind}s`}`)
    .join(", ");
