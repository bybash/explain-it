import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { parseWith, type Validated, type ValidationError } from "../schema/errors.ts";
import { fail, ok } from "../schema/result.ts";
import {
  EmaMetaSchema,
  type HubModel,
  HubModelSchema,
  type InstalledVoiceModel,
  InstalledVoiceModelSchema,
  LanguageSchema,
  ModelFileSchema,
  SupertonicConfigSchema,
  type VoiceModel,
  type VoiceModelFamily,
  VoiceModelRepoSchema,
  VoiceNameSchema,
} from "../schema/voice-model.ts";
import { EMA_FILES, EMA_NORMALIZER } from "./ema.ts";
import { SUPERTONIC_FILES, SUPERTONIC_GRAPHS, supertonicGraphFile } from "./supertonic.ts";

/**
 * Part of every voice-model line's cache key: change it when explAIn-it
 * changes how an installed model speaks, so old lines are made again.
 */
export const VOICE_MODEL_LINES = "voice-model-1";

const HUB = "https://huggingface.co";
/** What `explain-it voice add` writes last, beside a model's files. */
const MANIFEST = "explain-it-voice.json";
/** The most one model may download. */
export const MAX_VOICE_MODEL_BYTES = 2 * 1024 ** 3;

/** Where installed voice models are kept: `<cacheDir>/voices/<owner>/<name>/<revision>/`. */
export const voicesDir = (cacheDir: string): string => join(cacheDir, "voices");

export const voiceModelDir = (
  cacheDir: string,
  { repo, revision }: Pick<VoiceModel, "repo" | "revision">,
): string => join(voicesDir(cacheDir), ...repo.split("/"), revision);

const problem = (message: string, path = "model"): ValidationError => ({ path, message });

/** An installed model, or undefined when it is not installed (or its record is broken). */
export const readVoiceModel = async (
  cacheDir: string,
  model: Pick<VoiceModel, "repo" | "revision">,
): Promise<InstalledVoiceModel | undefined> => {
  const text = await readFile(join(voiceModelDir(cacheDir, model), MANIFEST), "utf8").catch(
    () => undefined,
  );
  if (text === undefined) return undefined;
  try {
    const parsed = parseWith(InstalledVoiceModelSchema, JSON.parse(text));
    return parsed.ok ? parsed.value : undefined;
  } catch {
    return undefined;
  }
};

/** Every installed voice model, by id and then revision. */
export const listVoiceModels = async (cacheDir: string): Promise<InstalledVoiceModel[]> => {
  const names = async (dir: string) =>
    (await readdir(dir, { withFileTypes: true }).catch(() => []))
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
  const found: InstalledVoiceModel[] = [];
  for (const owner of await names(voicesDir(cacheDir)))
    for (const name of await names(join(voicesDir(cacheDir), owner)))
      for (const revision of await names(join(voicesDir(cacheDir), owner, name))) {
        const installed = await readVoiceModel(cacheDir, { repo: `${owner}/${name}`, revision });
        if (installed) found.push(installed);
      }
  return found;
};

/**
 * The voice and language a project's model speaks in: those it names, or
 * the only one the model has. An error names what to set when the model
 * has several, or when a name is not one of the model's.
 */
export const chooseVoice = (
  installed: InstalledVoiceModel,
  model: VoiceModel,
): Validated<{ readonly voice?: string; readonly language?: string }> => {
  const errors: ValidationError[] = [];
  const pick = (
    field: "voice" | "language",
    named: string | undefined,
    known: readonly string[],
  ): string | undefined => {
    const list = known.join(", ");
    if (named !== undefined) {
      if (known.length > 0 && !known.includes(named))
        errors.push(problem(`"${named}" is not one of ${model.repo}'s: ${list}`, `model.${field}`));
      return named;
    }
    if (known.length > 1)
      errors.push(problem(`${model.repo} has several; set one of ${list}`, `model.${field}`));
    return known[0];
  };
  const voice = pick("voice", model.voice, installed.voices);
  const language = pick("language", model.language, installed.languages);
  if (errors.length > 0) return fail(errors);
  return ok({
    ...(voice !== undefined ? { voice } : {}),
    ...(language !== undefined ? { language } : {}),
  });
};

/** `owner/name` or `owner/name@revision`, a branch, tag or commit; `main` when none is given. */
export const parseModelSpec = (
  spec: string,
): Validated<{ readonly repo: string; readonly revision: string }> => {
  const [repo = "", revision = "main", ...rest] = spec.split("@");
  if (rest.length > 0 || !/^[A-Za-z0-9_.-]{1,100}$/.test(revision))
    return fail([problem(`"${spec}" is not owner/name or owner/name@revision`)]);
  const parsed = parseWith(VoiceModelRepoSchema, repo);
  return parsed.ok
    ? ok({ repo, revision })
    : fail(parsed.errors.map((e) => ({ ...e, path: "model" })));
};

/** What a model has that explAIn-it would download: its family, the files and its voices. */
export type ModelFiles = {
  readonly family: VoiceModelFamily;
  readonly files: readonly string[];
  readonly voices: readonly string[];
};

/**
 * Picks the files explAIn-it needs from a model's listing, by family, and
 * nothing else: no code, no PyTorch weights. A model of neither family is
 * an error, found before anything is downloaded.
 */
export const modelFiles = (hub: HubModel): Validated<ModelFiles> => {
  const picked = familyFiles(hub.siblings.map((s) => s.rfilename));
  if (!picked.ok) return picked;
  // Every file lands inside the model's folder: a name that could leave it is refused.
  const unsafe = picked.value.files.filter((f) => !ModelFileSchema.safeParse(f).success);
  return unsafe.length > 0
    ? fail([problem(`it lists files explAIn-it will not write: ${unsafe.join(", ")}`)])
    : picked;
};

const familyFiles = (listed: readonly string[]): Validated<ModelFiles> => {
  if (EMA_FILES.every((f) => listed.includes(f)))
    return ok({
      family: "ema",
      files: [...EMA_FILES, ...(listed.includes(EMA_NORMALIZER) ? [EMA_NORMALIZER] : [])],
      voices: [],
    });
  const graphs = SUPERTONIC_GRAPHS.map((g) => supertonicGraphFile(g, listed));
  const voiceFiles = listed.filter((f) => /^voices\/[^/]+\.bin$/.test(f));
  const voices = voiceFiles.map((f) => f.slice("voices/".length, -".bin".length));
  if (
    graphs.every((g) => g !== undefined) &&
    SUPERTONIC_FILES.every((f) => listed.includes(f)) &&
    voices.length > 0
  ) {
    if (!voices.every((v) => VoiceNameSchema.safeParse(v).success))
      return fail([problem(`its voice files are not named like F1.bin: ${voiceFiles.join(", ")}`)]);
    const external = listed.filter((f) => graphs.some((g) => g && f.startsWith(`${g}_data`)));
    return ok({
      family: "supertonic",
      files: [...SUPERTONIC_FILES, ...(graphs as string[]), ...external, ...voiceFiles],
      voices,
    });
  }
  return fail([
    problem(
      "it is not a voice model explAIn-it can speak with: a Supertonic model for transformers.js (onnx/ and voices/), or an EMA Lightning ONNX export (text.onnx, sound.onnx, decoder.onnx and meta.json)",
    ),
  ]);
};

/** The languages a model card lists that look like language codes. */
const cardLanguages = (hub: HubModel): string[] => {
  const language = hub.cardData?.language;
  const all = language === undefined ? [] : Array.isArray(language) ? language : [language];
  return all.filter((l) => LanguageSchema.safeParse(l).success);
};

/** The checks a family's own files must pass once downloaded. */
const checkFiles = async (family: VoiceModelFamily, dir: string): Promise<void> => {
  const json = async (file: string) => JSON.parse(await readFile(join(dir, file), "utf8"));
  if (family === "ema") EmaMetaSchema.parse(await json("meta.json"));
  else SupertonicConfigSchema.parse(await json("config.json"));
};

export type InstallOptions = {
  readonly cacheDir: string;
  /** `owner/name` or `owner/name@revision`. */
  readonly spec: string;
  readonly fetch?: typeof fetch;
  /** Told what is about to be downloaded, once it is known. */
  readonly onPlan?: (
    plan: ModelFiles & { readonly revision: string; readonly bytes: number },
  ) => void;
  readonly onFile?: (file: string) => void;
  readonly now?: () => Date;
};

/**
 * Installs a voice model from Hugging Face into the cache (decision 062):
 * resolves the revision to its commit, downloads only the files its family
 * needs, checks them, and writes its record last. A model already
 * installed at that commit is not downloaded again. Nothing else ever
 * downloads a voice model: projects name installed models only.
 */
export const installVoiceModel = async ({
  cacheDir,
  spec,
  fetch: get = fetch,
  onPlan,
  onFile,
  now = () => new Date(),
}: InstallOptions): Promise<Validated<InstalledVoiceModel>> => {
  const parsed = parseModelSpec(spec);
  if (!parsed.ok) return parsed;
  const { repo, revision } = parsed.value;
  let hub: HubModel;
  try {
    const response = await get(
      `${HUB}/api/models/${repo}/revision/${encodeURIComponent(revision)}?blobs=true`,
    );
    if (!response.ok)
      return fail([
        problem(
          `Hugging Face has no public model ${repo} at ${revision} (HTTP ${response.status})`,
        ),
      ]);
    const read = parseWith(HubModelSchema, await response.json());
    if (!read.ok) return fail([problem(`Hugging Face's answer about ${repo} was not understood`)]);
    hub = read.value;
  } catch (error) {
    return fail([problem(`Hugging Face could not be reached: ${message(error)}`)]);
  }
  if (hub.private || (hub.gated !== undefined && hub.gated !== false))
    return fail([problem(`${repo} is private or gated; explAIn-it installs public models only`)]);
  const already = await readVoiceModel(cacheDir, { repo, revision: hub.sha });
  if (already) return ok(already);
  const picked = modelFiles(hub);
  if (!picked.ok)
    return fail(picked.errors.map((e) => ({ ...e, message: `${repo}: ${e.message}` })));
  const { family, files, voices } = picked.value;
  const sizes = new Map(hub.siblings.map((s) => [s.rfilename, s.size ?? 0]));
  const bytes = files.reduce((n, f) => n + (sizes.get(f) ?? 0), 0);
  if (bytes > MAX_VOICE_MODEL_BYTES)
    return fail([
      problem(
        `${repo} needs ${gigabytes(bytes)}; the most a voice model may take is ${gigabytes(MAX_VOICE_MODEL_BYTES)}`,
      ),
    ]);
  onPlan?.({ ...picked.value, revision: hub.sha, bytes });

  const dir = voiceModelDir(cacheDir, { repo, revision: hub.sha });
  const partial = `${dir}.${randomUUID()}.partial`;
  try {
    for (const file of files) {
      onFile?.(file);
      const response = await get(`${HUB}/${repo}/resolve/${hub.sha}/${file}`);
      if (!response.ok || !response.body) throw new Error(`${file}: HTTP ${response.status}`);
      await mkdir(dirname(join(partial, file)), { recursive: true });
      await pipeline(
        Readable.fromWeb(response.body as WebReadableStream<Uint8Array>),
        createWriteStream(join(partial, file)),
      );
    }
    await checkFiles(family, partial);
    const license = hub.cardData?.license?.slice(0, 200);
    const installed: InstalledVoiceModel = {
      version: 1,
      repo,
      revision: hub.sha,
      family,
      voices: [...voices],
      languages: cardLanguages(hub),
      files: [...files],
      ...(license ? { license } : {}),
      installedAt: now().toISOString(),
    };
    await writeFile(join(partial, MANIFEST), `${JSON.stringify(installed, null, 2)}\n`);
    await mkdir(dirname(dir), { recursive: true });
    // Renamed whole: a cut download is never taken for an installed model.
    await rename(partial, dir).catch(async (error: unknown) => {
      if (!(await readVoiceModel(cacheDir, installed))) throw error;
    });
    return ok((await readVoiceModel(cacheDir, installed)) ?? installed);
  } catch (error) {
    return fail([problem(`${repo} did not install: ${message(error)}`)]);
  } finally {
    await rm(partial, { recursive: true, force: true });
  }
};

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
const gigabytes = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;
