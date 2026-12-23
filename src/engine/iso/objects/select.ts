import type { NodeKind } from "../../../schema/graph.ts";
import { KIND_STYLES } from "../../theme/kinds.ts";

/** What an icon can turn a service or an external node into. */
export type SemanticObject =
  | "envelope"
  | "card"
  | "window"
  | "code"
  | "disk"
  | "magnifier"
  | "padlock"
  | "bell"
  | "chip";

/** What a node is drawn as: its kind's own shape, or the thing its icon shows. */
export type ObjectName = NodeKind | SemanticObject;

/** The Lucide icons that have an object. Any other keeps the kind's shape. */
export const ICON_OBJECTS: ReadonlyMap<string, SemanticObject> = new Map([
  ["mail", "envelope"],
  ["mail-open", "envelope"],
  ["credit-card", "card"],
  ["app-window", "window"],
  ["panels-top-left", "window"],
  ["code", "code"],
  ["code-xml", "code"],
  ["hard-drive", "disk"],
  ["search", "magnifier"],
  ["lock", "padlock"],
  ["lock-keyhole", "padlock"],
  ["shield-check", "padlock"],
  ["bell", "bell"],
  ["cpu", "chip"],
  ["brain-circuit", "chip"],
]);

/**
 * The object a node is drawn as. Only services and external nodes follow
 * their icon: the same thing can belong to the app or to an outside provider,
 * and the node's colour tells which. The other kinds mean something already.
 */
export const objectOf = (kind: NodeKind, icon: string): ObjectName =>
  kind === "service" || kind === "external" ? (ICON_OBJECTS.get(icon) ?? kind) : kind;

/**
 * Whether a node's drawing says what its icon says: a service carries its
 * icon on top, some icons are an object of their own, and a kind's own icon
 * is its shape. Any other goes beside the name.
 */
export const showsIcon = (kind: NodeKind, icon: string): boolean =>
  kind === "service" || objectOf(kind, icon) !== kind || icon === KIND_STYLES[kind].icon;
