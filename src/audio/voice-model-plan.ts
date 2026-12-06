import { parseWith, type Validated, type ValidationError } from "../schema/errors.ts";
import { fail, ok } from "../schema/result.ts";
import {
  type HubModel,
  type InstalledVoiceModel,
  LanguageSchema,
  MAX_LICENSE_LENGTH,
  MAX_VOICE_MODEL_BYTES,
  ModelFileSchema,
  RevisionNameSchema,
  type VoiceModel,
  type VoiceModelFamily,
  VoiceModelRepoSchema,
} from "../schema/voice-model.ts";
import { VOICE_FAMILIES } from "./voice-families.ts";

// The pure half of voice models (decision 073): what to install, and which
// voice to speak in. `voice-models.ts` does the downloading and the files.

const problem = (message: string, path = "model"): ValidationError => ({ path, message });

/** `owner/name` or `owner/name@revision`, a branch, tag or commit; `main` when none is given. */
export const parseModelSpec = (
  spec: string,
): Validated<{ readonly repo: string; readonly revision: string }> => {
  const [repo = "", revision = "main", ...rest] = spec.split("@");
  if (rest.length > 0 || !RevisionNameSchema.safeParse(revision).success)
    return fail([problem(`"${spec}" is not owner/name or owner/name@revision`)]);
  const parsed = parseWith(VoiceModelRepoSchema, repo);
  return parsed.ok
    ? ok({ repo, revision })
    : fail(parsed.errors.map((e) => ({ ...e, path: "model" })));
};

/** A file to download, with the size and hash the Hub lists for it. */
export type PlannedFile = {
  readonly name: string;
  readonly size: number;
  /**
   * `sha256` of the bytes for a file in Git LFS; otherwise `git-sha1`, the
   * file's git blob id: the SHA-1 of `blob <size>\0` and its bytes.
   */
  readonly hash: { readonly algorithm: "sha256" | "git-sha1"; readonly hex: string };
};

/** What installing a model downloads and records. */
export type InstallPlan = {
  readonly repo: string;
  readonly revision: string;
  readonly family: VoiceModelFamily;
  readonly files: readonly PlannedFile[];
  readonly voices: readonly string[];
  readonly languages: readonly string[];
  /** The licence its model card names, if it names one. */
  readonly license?: string;
  readonly bytes: number;
};

/**
 * What to download of a model, from the Hub's answer about it, and only
 * what its family needs: no code, no PyTorch weights. Refuses, before
 * anything is downloaded, a private or gated model, a model of no family,
 * a file that would land outside the model's folder, a file listed without
 * a size or hash, and a model larger than `MAX_VOICE_MODEL_BYTES`.
 */
export const planInstall = (repo: string, hub: HubModel): Validated<InstallPlan> => {
  const refuse = (message: string) => fail([problem(`${repo}: ${message}`)]);
  if (hub.private || (hub.gated !== undefined && hub.gated !== false))
    return refuse("it is private or gated; explAIn-it installs public models only");
  const listed = hub.siblings.map((s) => s.rfilename);
  const found = Object.entries(VOICE_FAMILIES)
    .map(([family, f]) => ({ family: family as VoiceModelFamily, picked: f.pick(listed) }))
    .find((f) => f.picked !== undefined);
  if (!found?.picked)
    return refuse(
      `it is not a voice model explAIn-it can speak with: ${Object.values(VOICE_FAMILIES)
        .map((f) => f.looksLike)
        .join(", or ")}`,
    );
  if (!found.picked.ok)
    return fail(found.picked.errors.map((e) => ({ ...e, message: `${repo}: ${e.message}` })));
  const { files, voices } = found.picked.value;
  const unsafe = files.filter((f) => !ModelFileSchema.safeParse(f).success);
  if (unsafe.length > 0)
    return refuse(`it lists files explAIn-it will not write: ${unsafe.join(", ")}`);

  const planned: PlannedFile[] = [];
  const unchecked: string[] = [];
  for (const name of files) {
    const sibling = hub.siblings.find((s) => s.rfilename === name);
    const size = sibling?.lfs?.size ?? sibling?.size;
    const hash = sibling?.lfs
      ? ({ algorithm: "sha256", hex: sibling.lfs.sha256 } as const)
      : sibling?.blobId
        ? ({ algorithm: "git-sha1", hex: sibling.blobId } as const)
        : undefined;
    if (size === undefined || hash === undefined) unchecked.push(name);
    else planned.push({ name, size, hash });
  }
  if (unchecked.length > 0)
    return refuse(
      `the Hub lists no size or hash for ${unchecked.join(", ")}, so it cannot be checked`,
    );
  const bytes = planned.reduce((n, f) => n + f.size, 0);
  if (bytes > MAX_VOICE_MODEL_BYTES)
    return refuse(
      `it needs ${gigabytes(bytes)}; the most a voice model may take is ${gigabytes(MAX_VOICE_MODEL_BYTES)}`,
    );
  const license = hub.cardData?.license?.slice(0, MAX_LICENSE_LENGTH);
  return ok({
    repo,
    revision: hub.sha,
    family: found.family,
    files: planned,
    voices,
    languages: cardLanguages(hub),
    ...(license ? { license } : {}),
    bytes,
  });
};

/** The languages a model card lists that look like language codes. */
const cardLanguages = (hub: HubModel): string[] => {
  const language = hub.cardData?.language;
  const all = language === undefined ? [] : Array.isArray(language) ? language : [language];
  return all.filter((l) => LanguageSchema.safeParse(l).success);
};

const gigabytes = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;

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
