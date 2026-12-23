import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "playwright-core";
import { stillAt } from "../checks/sheet.ts";
import { projectBeats } from "../engine/beats/build.ts";
import type { Picture, PictureClip } from "../engine/picture/draw.ts";
import type { ThemeMode } from "../engine/theme/palettes.ts";
import { PICTURE_DIR, PICTURE_FILES } from "../schema/render.ts";
import { pictureMarkdown } from "../share/picture-markdown.ts";
import { FPS, gifClip } from "./frames.ts";
import type { ProjectFiles } from "./load.ts";
import { pictureFont } from "./picture-font.ts";

/** How long the last frame holds before the clip starts again, in seconds. */
const HOLD = 1.5;

/** The clip a project's pictures play: the GIF's (decision 052), resting at the middle of its last beat. */
export const pictureClip = (project: ProjectFiles): PictureClip => {
  const plan = projectBeats(project);
  const { scene, start, end } = gifClip(plan);
  // A first beat longer than the clip is cut, so a beat counts when any of it is in the clip.
  const last = plan.beats.filter((b) => b.scene === scene && b.start < end - 1e-6).at(-1);
  const rest = Math.min(end, last ? stillAt(last) : end);
  return { start, end, rest, fps: FPS, hold: HOLD, title: project.graph.title };
};

/** What the button on a picture says, by whether the interactive page it opens carries the voice. */
const BUTTONS = { voice: "Play with sound", silent: "Play at your own pace" } as const;

/** A clip as two files' text: one that plays, and a still of it. */
export type PictureTexts = { readonly moving: string; readonly still: string };

/** Draws a project's clip on a render page of its own mode. */
export const pictureOn = async (
  page: Page,
  project: ProjectFiles,
  clip: PictureClip = pictureClip(project),
): Promise<PictureTexts> => {
  const { open, motion, rest, characters } = await page.evaluate(
    (asked) =>
      (window as unknown as { __picture: (clip: PictureClip) => Picture }).__picture(asked),
    clip,
  );
  const font = await pictureFont(project.config.font, characters);
  return { moving: open + font + motion + rest, still: open + font + rest };
};

/** The modes a render's pictures are made in, whichever themes its video has: a reader may use either. */
const MODES = ["light", "dark"] as const satisfies readonly ThemeMode[];

/**
 * Writes a render's pictures for GitHub (decision 113) into its folder of
 * their own in `outDir`, and returns that folder. `open` gives a render page
 * with the project on it in the mode asked for, which is closed afterwards.
 * With the address of the interactive page they open it: the Markdown links
 * them, and their button says whether that page has the voice.
 */
export const writePictures = async (
  project: ProjectFiles,
  outDir: string,
  open: (mode: ThemeMode) => Promise<Page>,
  { voice }: { readonly voice: boolean },
): Promise<string> => {
  const dir = join(outDir, PICTURE_DIR);
  await mkdir(dir, { recursive: true });
  const { explainerUrl } = project.config;
  const button = BUTTONS[voice ? "voice" : "silent"];
  const clip = { ...pictureClip(project), ...(explainerUrl ? { button } : {}) };
  const draw = async (mode: ThemeMode) => {
    const page = await open(mode);
    try {
      const { moving, still } = await pictureOn(page, project, clip);
      await writeFile(join(dir, PICTURE_FILES[mode]), moving);
      await writeFile(join(dir, PICTURE_FILES[`${mode}Still`]), still);
    } finally {
      await page.close();
    }
  };
  await Promise.all(MODES.map(draw));
  const { title } = project.graph;
  const { format } = project.config.output;
  await writeFile(
    join(dir, PICTURE_FILES.markdown),
    pictureMarkdown({ title, format, explainerUrl }),
  );
  return dir;
};
