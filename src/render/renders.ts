import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { parseWith } from "../schema/errors.ts";
import {
  PICTURE_DIR,
  PICTURE_FILES,
  type PictureFile,
  RENDER_FILES,
  RENDER_MANIFEST,
  type RenderedFolder,
  type RenderFile,
  RenderManifestSchema,
  RenderStampSchema,
} from "../schema/render.ts";

/** The size of a file, or undefined when it is not there. */
const sizeOf = (path: string): Promise<number | undefined> =>
  stat(path).then(
    (s) => (s.isFile() ? s.size : undefined),
    () => undefined,
  );

/** A finished render's manifest, read from its folder; undefined for anything else. */
const manifestIn = async (outDir: string, stamp: string) => {
  if (!RenderStampSchema.safeParse(stamp).success) return undefined;
  const text = await readFile(join(outDir, stamp, RENDER_MANIFEST), "utf8").catch(() => undefined);
  if (text === undefined) return undefined;
  try {
    const manifest = parseWith(RenderManifestSchema, JSON.parse(text));
    return manifest.ok ? manifest.value : undefined;
  } catch {
    return undefined;
  }
};

/**
 * The project's finished renders, newest first (SPEC, Rendering): every
 * `out/<time>/` with its manifest, each theme's files with their sizes, and
 * the pictures for GitHub.
 * A render still running, or one stopped part way, has no manifest yet and
 * is left out, as are folders that are not renders at all.
 */
export const rendersIn = async (projectDir: string): Promise<RenderedFolder[]> => {
  const outDir = join(projectDir, "out");
  const stamps = await readdir(outDir).catch(() => [] as string[]);
  const renders: RenderedFolder[] = [];
  for (const stamp of stamps.sort().reverse()) {
    const manifest = await manifestIn(outDir, stamp);
    if (!manifest) continue;
    const files: RenderedFolder["files"] = [];
    for (const theme of manifest.themes)
      for (const [file, name] of Object.entries(RENDER_FILES) as [RenderFile, string][]) {
        const bytes = await sizeOf(join(outDir, stamp, theme, name));
        if (bytes !== undefined) files.push({ theme, file, name, bytes });
      }
    const github: RenderedFolder["github"] = [];
    for (const [file, name] of Object.entries(PICTURE_FILES) as [PictureFile, string][]) {
      const bytes = await sizeOf(join(outDir, stamp, PICTURE_DIR, name));
      if (bytes !== undefined) github.push({ file, name, bytes });
    }
    const { version: _version, ...rest } = manifest;
    renders.push({ ...rest, stamp, files, github });
  }
  return renders;
};

/**
 * Where a finished render's file is, when the render, the folder (a theme,
 * or the pictures') and the name are one of its files; undefined for
 * anything else, so no path outside the project's renders is ever served.
 */
export const renderFilePath = async (
  projectDir: string,
  stamp: string,
  folder: string,
  name: string,
): Promise<string | undefined> => {
  const outDir = join(projectDir, "out");
  const manifest = await manifestIn(outDir, stamp);
  if (!manifest) return undefined;
  const files: Readonly<Record<string, string>> | undefined =
    folder === PICTURE_DIR
      ? PICTURE_FILES
      : manifest.themes.some((theme) => theme === folder)
        ? RENDER_FILES
        : undefined;
  if (!files || !Object.values(files).includes(name)) return undefined;
  const path = join(outDir, stamp, folder, name);
  return (await sizeOf(path)) === undefined ? undefined : path;
};
