import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { makeSoundtrack } from "../audio/soundtrack.ts";
import type { TtsProvider } from "../audio/tts.ts";
import { narrationLengths, readWholeCachedVoice } from "../audio/voice.ts";
import { FFMPEG } from "./ffmpeg-path.ts";
import type { ProjectFiles } from "./load.ts";
import { encodedVoice } from "./render.ts";
import { withoutMusic } from "./run.ts";

/** A project timed by its voice, and the voice alone as the interactive page carries it. */
export type PageVoice = { readonly project: ProjectFiles; readonly voice?: Buffer };

/**
 * The interactive page's voice before a render (decision 062), made from the
 * voice cache when every line is there (the preview makes them): nothing is
 * generated, so showing a project stays quick. The last few voices are kept,
 * by what they are made from, as a host that drops the result's data has the
 * page ask again straight away (Cursor) and mixing takes seconds. Without
 * ffmpeg the page is timed by the voice, but silent.
 */
export class PageVoices {
  readonly #kept = new Map<string, Buffer>();
  readonly #size: number;
  #ffmpeg: Promise<boolean> | undefined;

  constructor(size = 4) {
    this.#size = size;
  }

  async of(dir: string, project: ProjectFiles, tts: TtsProvider): Promise<PageVoice> {
    if (!project.config.voice.enabled) return { project };
    const lines = await readWholeCachedVoice({
      projectDir: dir,
      storyboard: project.storyboard,
      voice: project.config.voice,
      tts,
    });
    if (!lines || lines.length === 0) return { project };
    const timed = { ...project, narration: narrationLengths(lines) };
    if (!(await this.#hasFfmpeg())) return { project: timed };
    // The look (the theme, the logo) does not change the voice; the script, the cards and the lines do.
    const { theme: _theme, logo: _logo, ...sounding } = timed.config;
    const key = createHash("sha256")
      .update(JSON.stringify([lines, timed.storyboard, sounding]))
      .digest("hex");
    const known = this.#kept.get(key);
    if (known) return { project: timed, voice: known };
    const work = await mkdtemp(join(tmpdir(), "explain-it-voice-"));
    try {
      const mix = await makeSoundtrack({
        project: { ...timed, config: withoutMusic(timed.config) },
        lines,
        out: join(work, "voice.wav"),
      });
      if (!mix) return { project: timed };
      const voice = await encodedVoice(mix, work);
      this.#kept.set(key, voice);
      for (const old of this.#kept.keys()) if (this.#kept.size > this.#size) this.#kept.delete(old);
      return { project: timed, voice };
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  }

  #hasFfmpeg(): Promise<boolean> {
    this.#ffmpeg ??= promisify(execFile)(FFMPEG, ["-version"]).then(
      () => true,
      () => false,
    );
    return this.#ffmpeg;
  }
}
