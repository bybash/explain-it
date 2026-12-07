import type { Context, Hono } from "hono";
import { musicSample } from "../audio/music.ts";
import type { TtsProvider } from "../audio/tts.ts";
import { encodeWav } from "../audio/wav.ts";
import {
  MUSIC_SAMPLE_SECONDS,
  MusicSampleQuerySchema,
  VoiceSampleQuerySchema,
} from "../schema/api.ts";
import { parseWith } from "../schema/errors.ts";
import { errorResponse, noProject } from "./responses.ts";
import { voiceSample } from "./samples.ts";

const wav = (c: Context, bytes: Uint8Array) =>
  c.body(new Uint8Array(bytes), 200, { "content-type": "audio/wav", "cache-control": "no-store" });

/**
 * The style gate's samples (SPEC, User flow): the voice speaking the
 * script's first line, and a few seconds of the music. A voice sample is
 * cached as the video's lines are, so a line heard here is not spoken again
 * for the render; the first one may wait for the voice model to download.
 */
export const sampleRoutes = (
  app: Hono,
  { projectsDir, tts }: { projectsDir: string; tts: TtsProvider },
) => {
  app.get("/api/projects/:slug/samples/voice", async (c) => {
    const slug = c.req.param("slug");
    const query = parseWith(VoiceSampleQuerySchema, c.req.query());
    if (!query.ok) return errorResponse(c, 400, query.errors);
    const sample = await voiceSample({ projectsDir, slug, ...query.value, tts });
    switch (sample.kind) {
      case "missing":
        return noProject(c, slug);
      case "broken":
        return errorResponse(c, 422, sample.errors);
      case "failed":
        return errorResponse(c, 503, [{ path: "voice", message: sample.message }]);
      case "ok":
        return wav(c, sample.wav);
    }
  });

  app.get("/api/samples/music", (c) => {
    const query = parseWith(MusicSampleQuerySchema, c.req.query());
    if (!query.ok) return errorResponse(c, 400, query.errors);
    return wav(c, encodeWav(musicSample({ ...query.value, seconds: MUSIC_SAMPLE_SECONDS })));
  });
};
