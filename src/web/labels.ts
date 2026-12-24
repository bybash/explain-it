import type { Angle, CaptionPlace, Logo, THEME_MODES } from "../schema/config.ts";
import type { Gate } from "../schema/project.ts";
import type { Format } from "../schema/stage.ts";
import type { SettingsSection } from "./route.ts";

/** How each gate is named in the app (SPEC, User flow). */
export const GATE_LABELS: Readonly<Record<Gate, string>> = {
  graph: "Graph",
  script: "Script",
  style: "Style",
  preview: "Preview",
  render: "Render",
};

/** What each gate is for, said beside its name (SPEC, User flow). */
export const GATE_PANELS: Readonly<Record<Gate, string>> = {
  graph: "The flow your video follows, drawn from its Mermaid code.",
  script: "Pick the story, a scene or a beat to edit it.",
  style:
    "How the video looks and sounds. Change it in the Edit tab: the video follows straight away.",
  preview:
    "The video with its voice and music, as the render will make it. The Checks tab says what to look at again.",
  render: "Make the video, then play it and download it here.",
};

/** "20 Nov 2026, 10:00" in the viewer's own time zone. */
export const dateTimeLabel = (iso: string): string =>
  new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** "Updated 20 Nov 2026, 10:00". */
export const updatedLabel = (iso: string): string => `Updated ${dateTimeLabel(iso)}`;

/** How each theme choice reads, at the style gate and the render gate. */
export const THEME_MODE_LABELS: Readonly<Record<(typeof THEME_MODES)[number], string>> = {
  light: "Light",
  dark: "Dark",
  both: "Both (two videos)",
};

/** A name as a label shows it: "ocean" as "Ocean". */
export const capitalised = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1);

/** "1 warning", "3 warnings": a count with its noun. */
export const counted = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${n === 1 ? one : many}`;

/** What each angle is for, as the style form offers it (decision 047). */
export const ANGLE_LABELS: Readonly<Record<Angle, string>> = {
  isometric: "Isometric",
  wide: "Wide: flatter, fills a 16:9 frame",
  high: "High: deeper, for a tall layout",
};

/** The video's frame, as the Output card offers it (decision 067). */
export const FORMAT_LABELS: Readonly<Record<Format, string>> = {
  landscape: "Landscape (16:9)",
  vertical: "Vertical (9:16): YouTube Shorts",
};

/** Where the scene title and the step captions go, as the Captions card offers it (decision 049). */
export const CAPTION_PLACE_LABELS: Readonly<Record<CaptionPlace, string>> = {
  top: "At the top",
  bottom: "Bottom left",
};

/** What each part of the settings is called, in the page's menu and over the part. */
export const SETTINGS_LABELS: Readonly<Record<SettingsSection, string>> = {
  model: "AI model",
  story: "Storytelling",
  agent: "Explainers from your agent",
  look: "Default look",
};

/** When the logo shows. */
export const LOGO_SHOW_LABELS: Readonly<Record<Logo["show"], string>> = {
  start: "On the title card",
  end: "On the end card",
  both: "On both cards",
  all: "On every frame",
};

/** "Checked 23 Nov 2026, 10:00" in the viewer's own time zone. */
export const checkedLabel = (iso: string): string => `Checked ${dateTimeLabel(iso)}`;
