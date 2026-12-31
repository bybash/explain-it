import { createHash, randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { formatErrors, parseWith, type Validated } from "../schema/errors.ts";
import { fail, ok } from "../schema/result.ts";
import {
  type HubModel,
  HubModelSchema,
  type InstalledVoiceModel,
  InstalledVoiceModelSchema,
  type VoiceModel,
} from "../schema/voice-model.ts";
import { VOICE_FAMILIES } from "./voice-families.ts";
import {
  type InstallPlan,
  type PlannedFile,
  parseModelSpec,
  planInstall,
} from "./voice-model-plan.ts";

/**
 * Part of every voice-model line's cache key: change it when explAIn-it
 * changes how an installed model speaks, so old lines are made again.
 */
export const VOICE_MODEL_LINES = "voice-model-1";

const HUB = "https://huggingface.co";
/** What `openexplain voice add` writes last, beside a model's files. */
const MANIFEST = "explain-it-voice.json";

/** Where installed voice models are kept: `<cacheDir>/voices/<owner>/<name>/<revision>/`. */
export const voicesDir = (cacheDir: string): string => join(cacheDir, "voices");

export const voiceModelDir = (
  cacheDir: string,
  { repo, revision }: Pick<VoiceModel, "repo" | "revision">,
): string => join(voicesDir(cacheDir), ...repo.split("/"), revision);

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
 * Writes one file's bytes to `to`, counting and hashing them as they come:
 * more bytes than the Hub lists stop the download, and the bytes must match
 * the listed size and hash.
 */
const download = async (body: ReadableStream<Uint8Array>, to: string, file: PlannedFile) => {
  const hash = createHash(file.hash.algorithm === "sha256" ? "sha256" : "sha1");
  if (file.hash.algorithm === "git-sha1") hash.update(`blob ${file.size}\0`);
  let bytes = 0;
  const count = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      bytes += chunk.length;
      if (bytes > file.size)
        return done(new Error(`${file.name}: more than the ${file.size} bytes the Hub lists`));
      hash.update(chunk);
      done(null, chunk);
    },
  });
  await pipeline(
    Readable.fromWeb(body as WebReadableStream<Uint8Array>),
    count,
    createWriteStream(to),
  );
  if (bytes !== file.size)
    throw new Error(`${file.name}: ${bytes} bytes, not the ${file.size} the Hub lists`);
  if (hash.digest("hex") !== file.hash.hex)
    throw new Error(`${file.name}: its bytes do not match the Hub's ${file.hash.algorithm} hash`);
};

export type InstallOptions = {
  readonly cacheDir: string;
  /** `owner/name` or `owner/name@revision`. */
  readonly spec: string;
  readonly fetch: typeof fetch;
  readonly now: () => Date;
  /** Told what is about to be downloaded, once it is known. */
  readonly onPlan?: (plan: InstallPlan) => void;
  readonly onFile?: (file: string) => void;
};

/**
 * Installs a voice model from Hugging Face into the cache (decision 073):
 * resolves the revision to its commit, downloads only the files its family
 * needs, checks them, and writes its record last. A model already
 * installed at that commit is not downloaded again; one whose record is
 * broken is installed again. Nothing else ever downloads a voice model:
 * projects name installed models only.
 */
export const installVoiceModel = async ({
  cacheDir,
  spec,
  fetch: get,
  now,
  onPlan,
  onFile,
}: InstallOptions): Promise<Validated<InstalledVoiceModel>> => {
  const parsed = parseModelSpec(spec);
  if (!parsed.ok) return parsed;
  const { repo, revision } = parsed.value;
  const problem = (message: string) => fail([{ path: "model", message }]);
  let hub: HubModel;
  try {
    const response = await get(
      `${HUB}/api/models/${repo}/revision/${encodeURIComponent(revision)}?blobs=true`,
    );
    if (!response.ok)
      return problem(
        `Hugging Face has no public model ${repo} at ${revision} (HTTP ${response.status})`,
      );
    const read = parseWith(HubModelSchema, await response.json());
    if (!read.ok) return problem(`Hugging Face's answer about ${repo} was not understood`);
    hub = read.value;
  } catch (error) {
    return problem(`Hugging Face could not be reached: ${message(error)}`);
  }
  const already = await readVoiceModel(cacheDir, { repo, revision: hub.sha });
  if (already) return ok(already);
  const planned = planInstall(repo, hub);
  if (!planned.ok) return planned;
  const plan = planned.value;
  onPlan?.(plan);

  const dir = voiceModelDir(cacheDir, plan);
  const partial = `${dir}.${randomUUID()}.partial`;
  try {
    for (const file of plan.files) {
      onFile?.(file.name);
      const response = await get(`${HUB}/${repo}/resolve/${plan.revision}/${file.name}`);
      if (!response.ok || !response.body) throw new Error(`${file.name}: HTTP ${response.status}`);
      await mkdir(dirname(join(partial, file.name)), { recursive: true });
      await download(response.body, join(partial, file.name), file);
    }
    const checked = await VOICE_FAMILIES[plan.family].check(partial);
    if (!checked.ok) throw new Error(formatErrors(checked.errors).join("; "));
    const installed: InstalledVoiceModel = {
      version: 1,
      repo,
      revision: plan.revision,
      family: plan.family,
      voices: [...plan.voices],
      languages: [...plan.languages],
      files: plan.files.map((f) => f.name),
      ...(plan.license ? { license: plan.license } : {}),
      installedAt: now().toISOString(),
    };
    await writeFile(join(partial, MANIFEST), `${JSON.stringify(installed, null, 2)}\n`);
    await mkdir(dirname(dir), { recursive: true });
    // A folder there without a readable record is a broken install: it is replaced.
    if (await stat(dir).catch(() => undefined)) await rm(dir, { recursive: true, force: true });
    // Renamed whole: a cut download is never taken for an installed model.
    await rename(partial, dir).catch(async (error: unknown) => {
      if (!(await readVoiceModel(cacheDir, installed))) throw error;
    });
    return ok((await readVoiceModel(cacheDir, installed)) ?? installed);
  } catch (error) {
    return problem(`${repo} did not install: ${message(error)}`);
  } finally {
    await rm(partial, { recursive: true, force: true });
  }
};

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
